// 시작 문서(데모)의 언어: 배포본 그대로인 문서(src/doc.json)는 화면 언어로 옮겨 보이고(demo-<언어>.js),
// 파일에 연결해도 다른 문서로 보지 않으며, 저장하면 옮긴 글이 들어간다. 한 글자라도 고친 문서는 옮기지 않는다.
const H = require('./lib/harness'), { chromium, ok, eq } = H
const fs = require('fs'), path = require('path')
const HANGUL = /[가-힣]/
const DOC = fs.readFileSync(path.join(H.ROOT, 'src', 'doc.json'), 'utf8')
const DOC_OPEN = 'id="offidia-doc">'
// 빌드한 앱에 문서 블록만 바꿔 넣는다(빌드가 시작 문서를 넣는 모양 그대로: 여는 태그 다음 줄부터)
function withDoc(name, doc) {
  const s = H.targetHtml({ hook: true })
  const i = s.indexOf(DOC_OPEN) + DOC_OPEN.length, j = s.indexOf('</script>', i)
  fs.writeFileSync(H.tmp(name), s.slice(0, i) + '\n' + doc + s.slice(j))
}
withDoc('demo.html', DOC)
withDoc('demo-edited.html', DOC.replace('단순한 것이 오래 간다.', '단순한 것이 오래 간다!'))

;(async () => {
  const br = await chromium.launch()
  const open = async (file, locale, init) => {
    const ctx = await br.newContext({ locale, viewport: { width: 1300, height: 900 } })
    await ctx.addInitScript(H.noPicker)
    if (init) await ctx.addInitScript(init)
    const page = await ctx.newPage(); page.setDefaultTimeout(8000)
    const errs = H.watchErrors(page)
    await page.goto(H.url(file))
    await page.waitForFunction(() => !!window.offidia)
    return { ctx, page, errs, ev: (s) => page.evaluate((s) => window.__ev(s), s) }
  }
  // 수식 열의 값(행 다섯 개씩): 언어가 달라도 숫자는 같고 글은 옮겨져야 한다
  const FX = `JSON.stringify(S.doc.pages.filter((p) => p.db).flatMap((dbp) => dbp.db.props.filter((p) => p.type === 'formula').map((p) =>
    S.doc.pages.filter((r) => r.parent === dbp.id && !r.db).slice(0, 5).map((r) => { const v = formulaRaw(r, p, dbp); return v == null ? null : String(v) }))))`
  try {
    let fxKo
    {
      const T = await open('demo.html', 'ko-KR')
      eq('ko: 시작 문서는 한국어 그대로', await T.ev('[S.doc.title, S.doc.pages[0].title, docText(S.doc) === docText(normalizeDoc(JSON.parse(BOOT_BLOCK)))]'), ['offidia 데모', '시작하기', true])
      fxKo = JSON.parse(await T.ev(FX))
      ok(fxKo.flat().length > 5 && fxKo.flat().every((v) => v != null), 'ko: 수식 값이 나온다', fxKo)
      ok(!T.errs.length, 'ko: no console errors', T.errs)
      await T.ctx.close()
    }
    {
      const T = await open('demo.html', 'en-US')
      eq('en: 데모를 영어로 옮긴다', await T.ev('[S.doc.title, S.doc.pages[0].title, document.title, dirty()]'), ['offidia demo', 'Getting started', 'Getting started — offidia demo', false])
      const left = await T.ev('(docText(S.doc).match(/.{0,30}[가-힣]+.{0,30}/g) || []).slice(0, 8)')
      ok(!left.length, 'en: 옮긴 문서 전체(제목 · 블록 · DB · 휴지통 · 템플릿 · 기록)에 한글이 없다', left)
      eq('en: 같은 원문도 자리(id)마다 옮긴다', await T.ev(`[pageById('p-dm-tasks').title, pageById('p-dm-tasks').db.props[0].name, blockById('b-dm-k16', pageById('p-dm-kickoff')).html, blockById('b-dm-p06', pageById('p-dm-proj')).html]`),
        ['Tasks', 'Task', 'Action items', 'Tasks'])
      const fxEn = JSON.parse(await T.ev(FX))
      eq('en: 수식(prop 이름을 옮긴 식)의 숫자는 한국어와 같다', fxEn.map((col) => col.map((v) => (v != null && /^[\d.]+$/.test(v) ? v : typeof v))), fxKo.map((col) => col.map((v) => (v != null && /^[\d.]+$/.test(v) ? v : typeof v))))
      ok(fxEn.flat().some((v) => /Past halfway|Approved/.test(v)), 'en: 수식의 글도 옮긴다', fxEn)
      const asset = await T.ev(`[atob(S.doc.assets['img-hero'].split(',')[1]), atob(S.doc.assets['avatar-1'].split(',')[1]).includes('>H<')]`)
      ok(asset[0].includes('Notes in a single file') && asset[1], 'en: 글자가 든 그림도 영어판으로 바꾼다', asset[0].slice(-120))
      // 페이지를 열어 보아도 본문에 한글이 없다
      const bad = []
      for (const id of ['p-start', 'p-demo', 'p-dm-proj', 'p-dm-tasks', 'p-help-page', 'p-help-db', 'p-help-keys']) {
        await T.page.evaluate((id) => { location.hash = '#p/' + id }, id)
        await T.page.waitForTimeout(250)
        const lines = (await T.page.evaluate(() => document.body.innerText)).split('\n').filter((l) => HANGUL.test(l))
        if (lines.length) bad.push([id, lines.slice(0, 3)])
      }
      ok(!bad.length, 'en: 데모 페이지 화면에 한글이 없다', bad)
      // 파일에 연결: 디스크의 문서(한국어 배포본)를 읽어도 같은 문서 → 묻지도 덮어쓰지도 않는다. 고치면 옮긴 글이 저장된다.
      const conn = await T.ev(`(async () => {
        let cur = '<!DOCTYPE html><html><head><title>t</title><script type="application/offidia+json" id="offidia-doc">\\n' + BOOT_BLOCK + '\\n</' + 'script></head><body></body></html>', mod = 1000, writes = 0
        const handle = { kind: 'file', name: 'demo.html', queryPermission: async () => 'granted', getFile: async () => new File([cur], 'demo.html', { lastModified: mod }),
          createWritable: async () => { let buf = ''; return { write: async (d) => { buf = typeof d === 'string' ? d : await d.text() }, close: async () => { cur = buf; mod++; writes++ }, abort: async () => {} } } }
        const same = docText(parseDocText(BOOT_BLOCK)) === docText(S.doc)
        const adopted = await adopt(handle, false)
        const before = { same, adopted, writes, title: S.doc.title, dirty: dirty() }
        checkpoint(); S.doc.pages[0].title = 'Getting started!'; touched()
        await flush()
        const body = extractDocBlock(cur)
        disconnect(false)
        return { ...before, after: writes, saved: body.includes('"title":"Getting started!"') && body.includes('"title": "offidia demo"'), hangul: /[가-힣]/.test(body) }
      })()`)
      eq('en: 파일에 연결해도 다른 문서로 보지 않고, 저장하면 영어 문서가 들어간다', conn,
        { same: true, adopted: true, writes: 0, title: 'offidia demo', dirty: false, after: 1, saved: true, hangul: false })
      ok(!T.errs.length, 'en: no console errors', T.errs)
      await T.ctx.close()
    }
    {
      const T = await open('demo.html', 'ko-KR', () => localStorage.setItem('offidia:lang', '"en"'))
      eq('저장한 언어 설정(영어)을 따른다', await T.ev('[S.doc.title, S.doc.pages[0].title]'), ['offidia demo', 'Getting started'])
      await T.ctx.close()
    }
    {
      const T = await open('demo-edited.html', 'en-US')
      eq('고친 문서는 옮기지 않는다', await T.ev(`[S.doc.title, S.doc.pages[0].title, blockById('b-f8h7dqwz', pageById('p-demo')).html]`), ['offidia 데모', '시작하기', '단순한 것이 오래 간다!'])
      ok(!T.errs.length, 'edited: no console errors', T.errs)
      await T.ctx.close()
    }
  } finally {
    await br.close()
  }
  process.exit(H.fails() ? 1 : 0)
})()
