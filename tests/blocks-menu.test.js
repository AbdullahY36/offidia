// 블록 메뉴(⋮⋮): 종류 바꾸기 · 색 · 복제 · 옮기기 · 링크 복사 · 댓글 등 메뉴 항목과 여러 블록 선택
const H = require('./lib/harness'), { chromium, ok } = H
const path = require('path'), fs = require('fs'), os = require('os')
const SRC = H.TARGET
const copy = path.join(H.dir, 'test-w04-1.html')
fs.copyFileSync(SRC, copy)
const DOC = { format: 'offidia/notes', version: 1, docId: 'test-doc', title: 'T', home: 'pA', pages: [
  { id: 'pA', title: 'Alpha', icon: '', parent: null, blocks: [
    { id: 'b1', type: 'p', html: 'hello <b>world</b> foo' },
    { id: 'b2', type: 'toggle', html: 'tog' },
    { id: 'b3', type: 'p', html: 'hidden child', indent: 1 },
    { id: 'b4', type: 'bullet', html: 'parent item' },
    { id: 'b5', type: 'bullet', html: 'kid one', indent: 1 },
    { id: 'b6', type: 'bullet', html: 'kid two', indent: 2 },
    { id: 'b7', type: 'p', html: 'last one' },
    { id: 'b8', type: 'p', html: 'to be moved' },
    { id: 'b9', type: 'p', html: 'moved child', indent: 1 },
  ] },
  { id: 'pB', title: 'Beta', icon: '', parent: null, blocks: [{ id: 'c1', type: 'p', html: 'beta text' }] },
] }
;(async () => {
  const browser = await chromium.launch()
  const ctx = await browser.newContext({ viewport: { width: 1300, height: 900 } })
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {})
  const page = await ctx.newPage()
  const errors = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
  await page.addInitScript(() => { delete window.showOpenFilePicker; let clip = ''; window.__clip = () => clip
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: (t) => { clip = t; return Promise.resolve() } }, configurable: true }) })
  const url = 'file:///' + copy.replace(/\\/g, '/')
  await page.goto(url)
  ok(await page.evaluate(() => !!window.offidia), 'boot')
  ok(await page.evaluate((d) => window.offidia.loadDoc(d), DOC), 'loadDoc')
  await page.evaluate(() => window.offidia.setMode('edit'))
  await page.waitForTimeout(100)
  const doc = () => page.evaluate(() => window.offidia.doc())
  const pg = async (id) => (await doc()).pages.find((p) => p.id === id)
  const mod = 'Control'
  const hoverHandle = async (bid) => {
    const box = await page.locator(`.blk[data-id="${bid}"]`).boundingBox()
    await page.mouse.move(box.x + 30, box.y + 8)
    await page.mouse.move(box.x + 20, box.y + 10)
    const g = await page.locator('.gutter .g-handle').boundingBox()
    await page.mouse.click(g.x + g.width / 2, g.y + g.height / 2)
  }
  const menuPick = async (label) => { await page.locator('.menu .item', { has: page.locator(`text="${label}"`) }).first().click() }
  const menuLabels = () => page.$$eval('.menu .item .lb', (els) => els.map((e) => e.firstChild.textContent))

  // ---- 블록 메뉴 항목 ----
  await hoverHandle('b1')
  const labels = await menuLabels()
  ok(['댓글', '블록 링크 복사', '옮기기', '페이지로 전환', '페이지'].every((l) => labels.includes(l)), 'block menu has new items', labels)

  // ---- 블록 링크 복사 ----
  await menuPick('블록 링크 복사')
  await page.waitForTimeout(50)
  const link = await page.evaluate(() => window.__clip())
  ok(link === url.split('#')[0].replace(/ /g, '%20') + '#p/pA/b/b1' || link.endsWith('#p/pA/b/b1'), 'block link copied', link)

  // 링크로 이동: 다른 페이지에서 → pA의 b3(닫힌 토글 안)
  await page.evaluate(() => { location.hash = '#p/pB' })
  await page.waitForTimeout(100)
  await page.evaluate(() => { location.hash = '#p/pA/b/b3' })
  await page.waitForTimeout(200)
  ok(await page.evaluate(() => location.hash) === '#p/pA', 'hash normalized after jump', await page.evaluate(() => location.hash))
  ok(await page.locator('.blk[data-id="b3"].blk-flash').count() === 1, 'block b3 shown (toggle opened) and flashed')
  // 새로 열 때도
  const p2 = await ctx.newPage()
  await p2.addInitScript(() => { delete window.showOpenFilePicker })
  await p2.goto(url + '#p/p-demo/b/b-1g7j4a71')
  await p2.waitForTimeout(300)
  ok(await p2.locator('.blk.blk-flash').count() === 1, 'boot with block link flashes')
  await p2.close()

  // 붙여넣기 → 멘션
  await page.evaluate(() => { location.hash = '#p/pB' })
  await page.waitForTimeout(100)
  await page.locator('.blk[data-id="c1"] .txt').click()
  await page.keyboard.press('End')
  await page.evaluate((link) => {
    const el = document.querySelector('.blk[data-id="c1"] .txt')
    const dt = new DataTransfer(); dt.setData('text/plain', link)
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }))
  }, link)
  await page.waitForTimeout(50)
  let c1 = (await pg('pB')).blocks[0].html
  ok(/<a href="#p\/pA\/b\/b1" data-page="pA" data-block="b1">hello world foo<\/a>/.test(c1), 'pasted block link becomes mention', c1)
  ok(await page.locator('.blk[data-id="c1"] a.mention.blockref').count() === 1, 'mention decorated')
  // 직렬화 왕복
  const rt = await page.evaluate(() => { const t = window.offidia.docText(); const d = JSON.parse(t); return d.pages.find((p) => p.id === 'pB').blocks[0].html })
  ok(rt.includes('data-block="b1"'), 'mention survives docText')
  // 멘션 클릭 → 이동
  await page.locator('.blk[data-id="c1"] a.mention.blockref').click()
  await page.waitForTimeout(200)
  ok(await page.evaluate(() => location.hash) === '#p/pA' && await page.locator('.blk[data-id="b1"].blk-flash').count() === 1, 'mention click jumps to block')
  // 백링크
  ok(await page.locator('.page-tools .bl-tool').count() === 1, 'backlink from block mention')

  // ---- 옮기기 ----
  await hoverHandle('b8')
  await menuPick('옮기기')
  await page.waitForTimeout(50)
  ok(await page.locator('.dbpop .pq').count() === 1, 'move popover open')
  await page.keyboard.type('bet')
  await page.waitForTimeout(50)
  const opts = await page.$$eval('.dbpop .oi', (els) => els.map((e) => e.textContent))
  ok(opts.length === 1 && opts[0].includes('Beta'), 'move search filters', opts)
  await page.keyboard.press('Enter')
  await page.waitForTimeout(100)
  let A = await pg('pA'), B = await pg('pB')
  ok(!A.blocks.some((b) => b.id === 'b8' || b.id === 'b9') && B.blocks.slice(-2).map((b) => b.id).join() === 'b8,b9' && B.blocks[B.blocks.length - 1].indent === 1 && !B.blocks[B.blocks.length - 2].indent, 'blocks moved with children to end of Beta', B.blocks)
  await page.keyboard.press('Control+z')
  await page.waitForTimeout(100)
  A = await pg('pA'); B = await pg('pB')
  ok(A.blocks.some((b) => b.id === 'b8') && !B.blocks.some((b) => b.id === 'b8'), 'move undone')

  // ---- 댓글: 블록 ----
  await hoverHandle('b7')
  await menuPick('댓글')
  await page.waitForTimeout(50)
  ok(await page.locator('.cm-pop .cm-input').count() === 1, 'comment composer open')
  await page.keyboard.type('first note')
  await page.keyboard.press('Enter')
  await page.waitForTimeout(100)
  A = await pg('pA')
  ok(A.comments && A.comments.length === 1 && A.comments[0].block === 'b7' && A.comments[0].items[0].text === 'first note', 'block comment saved', A.comments)
  ok(await page.locator('.cm-pop .cm-text').count() === 1, 'pop still open showing thread')
  ok(await page.locator('.blk[data-id="b7"] .cm-badge').innerText() === '💬1' || (await page.locator('.blk[data-id="b7"] .cm-badge').innerText()).includes('1'), 'badge shows 1')
  await page.keyboard.type('reply two')
  await page.keyboard.press('Shift+Enter')
  await page.keyboard.type('line2')
  await page.keyboard.press('Enter')
  await page.waitForTimeout(100)
  A = await pg('pA')
  ok(A.comments[0].items.length === 2 && A.comments[0].items[1].text === 'reply two\nline2', 'reply added', A.comments[0].items)
  ok((await page.locator('.blk[data-id="b7"] .cm-badge').innerText()).includes('2'), 'badge shows 2')
  // 편집
  await page.locator('.cm-pop .cm-item').nth(1).hover()
  await page.locator('.cm-pop .cm-item').nth(1).locator('text=편집').click()
  await page.waitForTimeout(50)
  await page.keyboard.press('Control+a')
  await page.keyboard.type('edited')
  await page.keyboard.press('Enter')
  await page.waitForTimeout(100)
  A = await pg('pA')
  ok(A.comments[0].items[1].text === 'edited' && A.comments[0].items[1].edited, 'comment edited', A.comments[0].items)
  // 삭제
  await page.locator('.cm-pop .cm-item').nth(1).hover()
  await page.locator('.cm-pop .cm-item').nth(1).locator('text=삭제').click()
  await page.waitForTimeout(100)
  A = await pg('pA')
  ok(A.comments[0].items.length === 1, 'comment deleted')
  // 닫고 말풍선으로 다시 열기
  await page.keyboard.press('Escape')
  await page.waitForTimeout(50)
  ok(await page.locator('.cm-pop').count() === 0, 'pop closed by Esc')
  await page.locator('.blk[data-id="b7"] .cm-badge').click()
  await page.waitForTimeout(50)
  ok(await page.locator('.cm-pop .cm-text').count() === 1, 'badge opens thread')
  // 해결
  await page.locator('.cm-pop button:has-text("해결")').click()
  await page.waitForTimeout(100)
  A = await pg('pA')
  ok(!!A.comments[0].resolved && await page.locator('.cm-badge').count() === 0 && await page.locator('.cm-pop').count() === 0, 'resolved hides badge and closes pop')

  // ---- Ctrl+Shift+M (블록) ----
  await page.locator('.blk[data-id="b4"] .txt').click()
  await page.keyboard.press('Control+Shift+M')
  await page.waitForTimeout(50)
  ok(await page.locator('.cm-pop .cm-input').count() === 1, 'Ctrl+Shift+M opens composer')
  await page.keyboard.type('on parent')
  await page.keyboard.press('Enter')
  await page.waitForTimeout(100)
  await page.keyboard.press('Escape')

  // ---- 글 일부 댓글 ----
  await page.locator('.blk[data-id="b1"] .txt').click()
  await page.evaluate(() => {
    const el = document.querySelector('.blk[data-id="b1"] .txt')
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); const nodes = []; while (w.nextNode()) nodes.push(w.currentNode)
    const r = document.createRange(); r.setStart(nodes[0], 3); r.setEnd(nodes[2], 2) // "lo world f"
    const s = getSelection(); s.removeAllRanges(); s.addRange(r)
  })
  await page.waitForTimeout(150)
  ok(await page.locator('.fmtbar button[title^="댓글"]').count() === 1, 'fmtbar has comment button')
  await page.locator('.fmtbar button[title^="댓글"]').click()
  await page.waitForTimeout(80)
  ok(await page.locator('.cm-pop .cm-quote').innerText() === 'lo world f', 'inline composer with quote', await page.locator('.cm-pop .cm-quote').innerText().catch(() => null))
  await page.keyboard.type('inline note')
  await page.keyboard.press('Enter')
  await page.waitForTimeout(100)
  A = await pg('pA')
  const b1 = A.blocks.find((b) => b.id === 'b1'), it = A.comments.find((t) => t.inline)
  ok(it && b1.html === `hel<span data-comment="${it.id}">lo </span><b><span data-comment="${it.id}">world</span></b><span data-comment="${it.id}"> f</span>oo`, 'inline marks in html', b1.html)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(50)
  // 표시 클릭 → 스레드
  await page.locator('.blk[data-id="b1"] span[data-comment]').nth(1).click()
  await page.waitForTimeout(80)
  ok(await page.locator('.cm-pop .cm-text').innerText() === 'inline note', 'click mark opens thread')
  await page.keyboard.press('Escape')
  await page.mouse.click(700, 850)
  // 글 입력해도 표시 유지
  await page.locator('.blk[data-id="b1"] .txt').click()
  await page.keyboard.press('End')
  await page.keyboard.type('!!')
  await page.waitForTimeout(50)
  A = await pg('pA')
  ok(A.blocks[0].html.includes('data-comment') && A.blocks[0].html.endsWith('oo!!') && A.comments.some((t) => t.inline), 'typing keeps marks', A.blocks[0].html)

  // ---- 페이지 토론: 제목 위 "댓글 추가" → 제목 아래 칸이 열리고 초점이 간다 ----
  ok(await page.locator('.cm-page').count() === 0, 'page discussion: no composer until asked')
  await page.hover('.page-title')
  await page.click('.page-tools button:has-text("댓글 추가")')
  ok(await page.evaluate(() => !!document.activeElement.closest('.cm-page > .cm-compose')), 'page discussion: composer opens focused')
  await page.keyboard.type('page talk')
  await page.keyboard.press('Enter')
  await page.waitForTimeout(100)
  A = await pg('pA')
  ok(A.comments.some((t) => !t.block && t.items[0].text === 'page talk'), 'page discussion added', A.comments)
  ok(await page.locator('.cm-page .cm-thread').count() === 1, 'page discussion rendered')
  // Ctrl+Z in doc → 댓글 취소
  await page.locator('.blk[data-id="b7"] .txt').click()
  await page.keyboard.press('Control+z')
  await page.waitForTimeout(100)
  A = await pg('pA')
  ok(!A.comments.some((t) => !t.block), 'undo removes page comment')
  await page.keyboard.press('Control+Shift+z')
  await page.waitForTimeout(100)
  A = await pg('pA')
  ok(A.comments.some((t) => !t.block), 'redo restores page comment')

  // ---- 패널 ----
  await page.locator('.topbar button[title="더 보기"]').click()
  await menuPick('댓글 보기')
  await page.waitForTimeout(80)
  let tabs = await page.$$eval('.cm-panel .cm-tab', (e) => e.map((x) => x.textContent))
  ok(tabs[0] === '열린 댓글 3' && tabs[1] === '해결된 댓글 1', 'panel tabs', tabs)
  await page.locator('.cm-panel .cm-tab').nth(1).click()
  await page.waitForTimeout(50)
  ok((await page.locator('.cm-panel .cm-where').innerText()).includes('last one'), 'resolved thread listed with location')
  await page.locator('.cm-panel button:has-text("다시 열기")').click()
  await page.waitForTimeout(100)
  A = await pg('pA')
  ok(!A.comments.find((t) => t.block === 'b7').resolved && await page.locator('.blk[data-id="b7"] .cm-badge').count() === 1, 'reopen from panel')
  ok(await page.locator('.cm-panel').count() === 1, 'panel stays open after reopen')
  await page.locator('.cm-panel .cm-tab').nth(0).click()
  await page.waitForTimeout(50)
  const wheres = await page.$$eval('.cm-panel .cm-where', (e) => e.map((x) => x.textContent))
  ok(wheres.length === 4 && wheres[0].includes('페이지 토론') && wheres[1].includes('lo world f'), 'open list ordered', wheres)
  await page.locator('.cm-panel .cm-where').nth(3).click()
  await page.waitForTimeout(100)
  ok(await page.locator('.cm-panel').count() === 0 && await page.locator('.blk[data-id="b7"].blk-flash').count() === 1, 'panel jump to block')

  // 인라인 해결 → 밑줄 숨김
  await page.locator('.blk[data-id="b1"] span[data-comment]').first().click()
  await page.waitForTimeout(80)
  await page.locator('.cm-pop button:has-text("해결")').click()
  await page.waitForTimeout(100)
  A = await pg('pA')
  ok(/data-resolved/.test(A.blocks[0].html), 'inline resolve marks data-resolved', A.blocks[0].html)
  const bg = await page.locator('.blk[data-id="b1"] span[data-comment]').first().evaluate((e) => getComputedStyle(e).borderBottomWidth)
  ok(bg === '0px', 'resolved mark not underlined', bg)

  // ---- 검색에 댓글 ----
  await page.keyboard.press('Control+p')
  await page.keyboard.type('first note')
  await page.waitForTimeout(80)
  ok((await page.locator('.search .res').first().innerText()).includes('Alpha'), 'search finds comment text')
  await page.keyboard.press('Escape')

  // ---- Markdown 제외 ----
  await page.locator('.topbar button[title="더 보기"]').click()
  await menuPick('이 페이지를 Markdown으로 복사')
  await page.waitForTimeout(50)
  const md = await page.evaluate(() => window.__clip())
  ok(md.includes('hello **world** foo!!') && !md.includes('note') && !md.includes('data-comment'), 'markdown excludes comments', md)

  // ---- 복제: 댓글 안 따라감 ----
  await page.locator('.blk[data-id="b1"] .txt').click()
  await page.keyboard.press('Control+d')
  await page.waitForTimeout(100)
  A = await pg('pA')
  ok(A.blocks[1].html === 'hello <b>world</b> foo!!', 'duplicate strips marks', A.blocks[1].html)
  await page.keyboard.press('Control+z')
  await page.waitForTimeout(80)

  // ---- 옮기기: 댓글 따라감 ----
  await hoverHandle('b7')
  await menuPick('옮기기')
  await page.keyboard.type('Beta')
  await page.waitForTimeout(50)
  await page.keyboard.press('Enter')
  await page.waitForTimeout(100)
  A = await pg('pA'); B = await pg('pB')
  ok(!A.comments.some((t) => t.block === 'b7') && B.comments && B.comments[0].block === 'b7', 'comments follow moved block', B.comments)
  await page.keyboard.press('Control+z')
  await page.waitForTimeout(100)
  A = await pg('pA'); B = await pg('pB')
  ok(A.comments.some((t) => t.block === 'b7') && !B.comments, 'undo move restores comments')

  // ---- 삭제: 댓글도 삭제, 실행 취소 ----
  await hoverHandle('b7')
  await menuPick('삭제')
  await page.waitForTimeout(100)
  A = await pg('pA')
  ok(!A.comments.some((t) => t.block === 'b7'), 'delete block prunes thread')
  await page.keyboard.press('Control+z')
  await page.waitForTimeout(100)
  A = await pg('pA')
  ok(A.comments.some((t) => t.block === 'b7'), 'undo delete restores thread')

  // ---- 페이지로 전환 ----
  const nPages = (await doc()).pages.length
  await hoverHandle('b4')
  await menuPick('페이지로 전환')
  await page.waitForTimeout(100)
  let d = await doc()
  A = d.pages.find((p) => p.id === 'pA')
  const pb = A.blocks.find((b) => b.id === 'b4'), np = d.pages.find((p) => p.id === pb.page)
  ok(d.pages.length === nPages + 1 && pb.type === 'page' && np && np.title === 'parent item' && np.parent === 'pA' && np.blocks.map((b) => b.id + ':' + (b.indent || 0)).join() === 'b5:0,b6:1', 'turned into page', np)
  ok(A.comments.some((t) => t.block === 'b4'), 'block comment stays on page block')
  await page.keyboard.press('Control+z')
  await page.waitForTimeout(100)
  d = await doc()
  ok(d.pages.length === nPages && d.pages[0].blocks.find((b) => b.id === 'b4').type === 'bullet', 'turn into page undone')
  // 전환 메뉴의 "페이지"
  await hoverHandle('b7')
  await menuPick('페이지')
  await page.waitForTimeout(100)
  d = await doc()
  ok(d.pages.length === nPages + 1 && d.pages[0].blocks.find((b) => b.id === 'b7').type === 'page', 'turn menu 페이지 item')
  await page.keyboard.press('Control+z')
  await page.waitForTimeout(100)

  // ---- 직렬화 왕복 ----
  const round = await page.evaluate(() => {
    const T = () => window.offidia.docText().replace(/"(updated|modified)": ?"[^"]*",? ?/g, '')
    const before = T()
    const html = window.offidia.serialize()
    const m = html.indexOf(' id="offidia-doc"'); const s = html.indexOf('>', m) + 1; const e = html.indexOf('</scr' + 'ipt>', s)
    const ok1 = window.offidia.loadDoc(html.slice(s, e))
    return { ok1, same: T() === before, hasCm: before.includes('"comments"') }
  })
  ok(round.ok1 && round.same && round.hasCm, 'serialize round trip keeps comments', round)

  // ---- 보기 모드 ----
  await page.evaluate(() => window.offidia.setMode('view'))
  await page.waitForTimeout(400) // 움직임을 켜면 머리가 줄어든 만큼 블록이 미끄러진다. 움직이는 중에 누르면 스크롤이 생겨 팝오버가 닫힌다
  ok(await page.locator('.cm-badge').count() >= 1 && await page.locator('.cm-page .cm-compose').count() === 0, 'view mode shows badges, no composer')
  await page.locator('.cm-badge').first().click()
  await page.waitForTimeout(80)
  ok(await page.locator('.cm-pop .cm-text').count() >= 1 && await page.locator('.cm-pop .cm-input').count() === 0, 'view mode thread read-only')
  await page.screenshot({ path: path.join(H.dir, 'shot-view.png') })

  // ---- 하위 호환: comments 없는 문서, 이상한 comments ----
  const norm = await page.evaluate(() => {
    window.offidia.loadDoc({ format: 'offidia/notes', pages: [{ id: 'x', title: 'X', blocks: [{ id: 'y', type: 'p', html: 'a<span data-comment="zz">b</span><span data-comment="bad id!">c</span>' }], comments: [{ id: 'zz', inline: true, items: [{ text: 'hi' }] }, { id: 'bad', items: [] }, 'junk'] }, { id: 'w', title: 'W', blocks: [] }] })
    return window.offidia.doc().pages
  })
  ok(norm[0].comments.length === 1 && norm[0].blocks[0].html === 'a<span data-comment="zz">b</span>c' && !('comments' in norm[1]), 'normalize comments', norm[0])

  console.log('console errors:', errors)
  ok(errors.length === 0, 'no console errors')
  await browser.close()
  console.log(H.fails() ? `FAILED ${H.fails()}` : 'ALL PASS')
})().catch((e) => { console.error('CRASH', e); process.exit(1) })
