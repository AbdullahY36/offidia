// 연결 안내의 "파일 선택…"에서 offidia 문서가 아닌 파일을 골랐을 때(GitHub 이슈 #2: Markdown을 열려고 편집 단추의 선택 창에서 .md를 고른다)
// - 쓰기 권한을 묻지 않는다(문서가 아닌 파일에 쓰기를 허락받지 않는다)
// - Markdown · 보통 HTML이면 "페이지로 가져오기"를 권하고, 고르면 연결 없이 편집으로 들어가 페이지로 가져온다
// - 취소하면 아무것도 바뀌지 않는다(보기 모드 그대로) · 가져올 수 없는 파일은 이 HTML 파일을 고르라고만 알린다
// - Ctrl+S에서 골라 가져와도 사본을 내려받지 않는다 · 이 HTML 파일을 고르면 예전처럼 연결한다
// - 보기 모드에서 .md · 폴더 · 보통 HTML을 끌어다 놓으면 알림만 띄우지 않고 가져오기로 이어진다(연결 안내 → 연결 없이 편집)
const H = require('./lib/harness'), { ok, eq } = H
const fs = require('fs'), path = require('path')

const SRC = H.tmp('pick-src')
const put = (rel, data) => { const p = path.join(SRC, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, data); return p }
const MD = '# 创新平台设计\n\n- 第一项\n- 第二项\n'
put('笔记/创新平台设计.md', MD)
put('笔记/子目录/子页面.md', '# 子页面\n\n返回 [上级](../创新平台设计.md)\n')
const MDFILE = put('单个.md', '# 单个文件\n\n正文\n')
const WEB = put('web.html', '<html><head><title>Web page</title></head><body><p>web body</p></body></html>')

// 선택 창 대신: window.__pick = { name, text }를 고른 것으로 돌려준다(없으면 취소). 권한 요청은 __perm에 남긴다
const PICK = () => {
  window.__perm = []
  window.__pick = null
  window.showOpenFilePicker = async () => {
    const p = window.__pick
    if (!p) { const e = new Error('The user aborted a request.'); e.name = 'AbortError'; throw e }
    return [{ kind: 'file', name: p.name,
      queryPermission: async () => (p.granted ? 'granted' : 'prompt'),
      requestPermission: async (o) => { window.__perm.push(o.mode); return 'granted' },
      getFile: async () => new File([p.text], p.name, { lastModified: 1000 }),
      isSameEntry: async () => false,
      createWritable: async () => ({ write: async () => {}, close: async () => {}, abort: async () => {} }) }]
  }
}

;(async () => {
  const file = H.copy('pick.html', 'empty+hook')
  const shellText = fs.readFileSync(file, 'utf8')
  const br = await H.chromium.launch()
  const ctx = await br.newContext({ viewport: { width: 1300, height: 900 } })
  await ctx.addInitScript(PICK)
  const page = await ctx.newPage(); page.setDefaultTimeout(8000)
  const errs = H.watchErrors(page)
  let downloads = 0
  page.on('download', () => { downloads++ })
  const reset = async () => {
    await page.evaluate(() => { if (window.__ev) window.__ev('S.reloading = true') })
    await page.goto(H.url(file)); await page.waitForFunction(() => !!window.offidia)
  }
  await reset()
  const ev = (s) => page.evaluate((x) => window.__ev(x), s)
  const title = (t) => page.waitForSelector(`.modal h2:text-is("${t}")`)
  const buttons = () => page.evaluate(() => [...document.querySelectorAll('.modal .acts button')].map((b) => b.textContent + (b.classList.contains('primary') ? '*' : '')))
  const press = (label) => page.click(`.modal .acts button:text-is("${label}")`)
  const state = () => page.evaluate(() => ({ mode: window.__ev('S.mode'), connected: window.offidia.status().connected, perm: window.__perm, modal: !!document.querySelector('.modal-back') }))
  const pick = (p) => page.evaluate((x) => { window.__pick = x }, p)
  const titles = async () => (await page.evaluate(() => window.offidia.doc())).pages.map((p) => p.title)
  const done = async () => { await title('가져오기 완료'); const s = await page.textContent('.modal'); await press('확인'); return s }

  ok(await page.evaluate(() => typeof window.showOpenFilePicker === 'function'), 'setup: file access is available')
  eq('setup: view mode', await ev('S.mode'), 'view')

  // ---- 1. 편집 → 파일 선택… → .md: 쓰기 권한을 묻지 않고 가져오기를 권한다 ----
  await page.click('.mode-btn')
  await title('이 파일에 실시간 저장')
  await pick({ name: '创新平台设计.md', text: MD })
  await press('파일 선택…')
  await title('offidia 문서가 아닙니다')
  eq('md: offers import, no write permission asked', [await buttons(), (await state()).perm], [['취소', '페이지로 가져오기*'], []])
  ok(/创新平台设计\.md은\(는\) 편집 내용을 저장할 offidia 문서가 아닙니다/.test(await page.textContent('.modal')), 'md: says the file is not an offidia document', await page.textContent('.modal'))
  await press('페이지로 가져오기')
  const sum = await done()
  ok(/페이지 1개/.test(sum), 'md: imported one page', sum)
  const d1 = await page.evaluate(() => window.offidia.doc())
  const pg = d1.pages.find((p) => p.title === '创新平台设计')
  ok(pg && pg.blocks.filter((b) => b.type === 'bullet').length === 2, 'md: the page has the Markdown content', pg && pg.blocks)
  eq('md: edit mode without connecting, still no write permission', await state(), { mode: 'edit', connected: false, perm: [], modal: false })

  // ---- 2. 취소: 아무것도 바뀌지 않는다 ----
  await reset()
  const n0 = (await titles()).length
  await page.click('.mode-btn'); await title('이 파일에 실시간 저장')
  await pick({ name: 'notes.md', text: MD })
  await press('파일 선택…'); await title('offidia 문서가 아닙니다')
  await press('취소')
  await page.waitForFunction(() => !document.querySelector('.modal-back'))
  eq('cancel: still view mode, nothing imported, no permission asked', [await state(), (await titles()).length], [{ mode: 'view', connected: false, perm: [], modal: false }, n0])

  // ---- 3. 보통 HTML: 가져오기를 권한다 ----
  await page.click('.mode-btn'); await title('이 파일에 실시간 저장')
  await pick({ name: 'web.html', text: fs.readFileSync(WEB, 'utf8') })
  await press('파일 선택…'); await title('offidia 문서가 아닙니다')
  eq('plain html: offers import', await buttons(), ['취소', '페이지로 가져오기*'])
  await press('페이지로 가져오기'); await done()
  ok((await titles()).includes('Web page') && (await state()).perm.length === 0, 'plain html: imported as a page without asking for write permission')

  // ---- 4. 가져올 수 없는 파일: 이 HTML 파일을 고르라고만 알린다 ----
  await reset()
  await page.click('.mode-btn'); await title('이 파일에 실시간 저장')
  await pick({ name: 'report.pdf', text: '%PDF-1.4' })
  await press('파일 선택…'); await title('offidia 문서가 아닙니다')
  eq('pdf: only OK, no write permission asked', [await buttons(), (await state()).perm], [['확인*'], []])
  await press('확인')
  await page.waitForFunction(() => !document.querySelector('.modal-back'))
  eq('pdf: stays in view mode', (await state()).mode, 'view')

  // ---- 5. Ctrl+S → 파일 선택… → .md: 가져오고, 사본을 내려받지 않는다 ----
  await page.keyboard.press('Control+s')
  await title('이 파일에 실시간 저장')
  await pick({ name: 'save.md', text: '# 저장 대신\n\n내용\n' })
  await press('파일 선택…'); await title('offidia 문서가 아닙니다')
  await press('페이지로 가져오기'); await done()
  await page.waitForTimeout(300)
  eq('ctrl+s: imported, edit mode, no download', [(await titles()).includes('저장 대신'), (await state()).mode, downloads], [true, 'edit', 0])

  // ---- 6. 이 HTML 파일을 고르면 예전처럼 연결한다 ----
  await reset()
  await page.click('.mode-btn'); await title('이 파일에 실시간 저장')
  await pick({ name: 'pick.html', text: shellText })
  await press('파일 선택…')
  await page.waitForFunction(() => window.offidia.status().connected)
  eq('own html: connects (write permission asked as before)', await state(), { mode: 'edit', connected: true, perm: ['readwrite'], modal: false })

  // ---- 7. 보기 모드에서 끌어다 놓기: 가져오기로 이어진다 ----
  const drop = async (files) => {
    const cdp = await page.context().newCDPSession(page)
    const data = { items: [], files: files.map((f) => path.resolve(f)), dragOperationsMask: 1 }
    for (const type of ['dragEnter', 'dragOver', 'drop']) await cdp.send('Input.dispatchDragEvent', { type, x: 640, y: 420, data })
    await cdp.detach()
  }
  const viaGuide = async () => { await title('이 파일에 실시간 저장'); await press('연결 없이 편집') }
  for (const [what, target, expect] of [['md file', MDFILE, ['单个文件']], ['folder', path.join(SRC, '笔记'), ['笔记', '子页面', '创新平台设计']], ['plain html', WEB, ['Web page']]]) {
    await reset()
    eq(`drop ${what}: starts in view mode`, await ev('S.mode'), 'view')
    await drop([target])
    await viaGuide()
    await done()
    const t = await titles()
    ok(expect.every((x) => t.includes(x)), `drop ${what} (view mode): imported after the connect guide`, t)
    eq(`drop ${what}: edit mode, not connected, no permission asked`, await state(), { mode: 'edit', connected: false, perm: [], modal: false })
  }

  ok(!errs.length, 'no console errors', errs.slice(0, 5))
  await br.close(); process.exit(H.fails() ? 1 : 0)
})().catch(async (e) => { console.log('FAIL unhandled: ' + (e && e.stack || e)); await H.closeAll(); process.exit(1) })
