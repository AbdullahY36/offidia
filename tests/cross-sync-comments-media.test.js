// 머지 교차 점검: 동기화 블록 × 댓글, 미디어 × 블록 링크/검색, 버튼
const H = require('./lib/harness'), { chromium, ok } = H
H.prep({'test-w08.html':'empty'})
const fs = require('fs'), path = require('path'), os = require('os')
const C = '2026-01-01T00:00:00.000Z'
const DOC = { format: 'offidia/notes', version: 1, docId: 'test-doc', title: 'T', home: 'pA', pages: [
  { id: 'pA', title: 'Alpha', icon: '', parent: null, comments: [{ id: 'cmI', block: 's1k', inline: true, quote: 'shared', items: [{ id: 'ci1', text: 'inline on synced', created: C }] }, { id: 'cmB', block: 's1k', items: [{ id: 'ci2', text: 'block on synced', created: C }] }], blocks: [
    { id: 'a1', type: 'p', html: 'alpha text' },
    { id: 's1', type: 'synced', sync: 'g1', orig: true },
    { id: 's1k', type: 'p', html: 'some <span data-comment="cmI">shared</span> words', indent: 1 },
    { id: 'bm', type: 'bookmark', url: 'https://example.com/whale', title: 'walrusbookmark', src: 'https://example.com/whale' },
    { id: 'bt', type: 'button', label: 'pressme', actions: [] },
  ] },
  { id: 'pB', title: 'Beta', icon: '', parent: null, blocks: [{ id: 'c1', type: 'p', html: 'beta text' }, { id: 's2', type: 'synced', sync: 'g1' }] },
] }
;(async () => {
  const br = await chromium.launch()
  const ctx = await br.newContext({ viewport: { width: 1300, height: 900 } })
  await ctx.addInitScript(() => { delete window.showOpenFilePicker; try { delete Window.prototype.showOpenFilePicker } catch {} })
  const page = await ctx.newPage(); page.setDefaultTimeout(5000)
  const errs = []
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message))
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR|favicon|CORS/i.test(m.text())) errs.push('console: ' + m.text()) })
  await page.goto('file:///' + path.join(H.dir, 'test-w08.html').replace(/\\/g, '/'))
  const ev = (f, a) => page.evaluate(f, a)
  ok(await ev((d) => offidia.loadDoc(JSON.stringify(d)), DOC), 'loadDoc')
  await ev(() => offidia.setMode('edit')); await page.waitForTimeout(100)
  const pg = async (id) => (await ev(() => offidia.doc())).pages.find((p) => p.id === id)
  const go = async (id) => { await ev((i) => { location.hash = '#p/' + i }, id); await page.waitForTimeout(200) }
  await go('pB')
  let B = await pg('pB')
  const kid = B.blocks.find((b) => b.id.startsWith('s1k'))
  ok(kid && kid.html.includes('data-comment="cmI"'), 'copy filled with marked text', B.blocks)
  await page.click('[data-edit="c1"]'); await page.keyboard.type('x'); await page.waitForTimeout(700)
  await page.keyboard.type('y'); await page.waitForTimeout(700)
  B = await pg('pB')
  ok(B.blocks.find((b) => b.id.startsWith('s1k')).html.includes('data-comment="cmI"'), 'copy keeps mark after edits on its page')
  let A = await pg('pA')
  ok(A.blocks.find((b) => b.id === 's1k').html.includes('data-comment="cmI"') && A.comments.length === 2, 'original keeps mark and threads', A)
  await go('pA')
  await page.click('[data-edit="a1"]'); await page.keyboard.type('z'); await page.waitForTimeout(700)
  A = await pg('pA')
  ok(A.blocks.find((b) => b.id === 's1k').html.includes('data-comment="cmI"') && A.comments.length === 2, 'threads survive edit on original page', A.comments)
  // 스레드를 지우면 사본의 표시도 사라진다
  await page.click('.txt span[data-comment="cmI"]'); await page.waitForTimeout(200)
  ok(await ev(() => !!document.querySelector('.cm-pop .cm-thread')), 'inline thread opens in synced block')
  await page.click('.cm-pop .cm-btn.danger'); await page.waitForTimeout(300)
  A = await pg('pA'); B = await pg('pB')
  ok(A.comments.length === 1 && !A.blocks.find((b) => b.id === 's1k').html.includes('data-comment') && !B.blocks.find((b) => b.id.startsWith('s1k')).html.includes('data-comment'), 'deleting thread clears marks in all copies', [A.comments, B.blocks])
  await page.keyboard.press('Escape')
  // 검색: 미디어·버튼 글
  for (const [q, what] of [['walrusbookmark', 'bookmark'], ['pressme', 'button']]) {
    await page.keyboard.press('Control+p'); await page.keyboard.type(q); await page.waitForTimeout(120)
    const r = await ev(() => [...document.querySelectorAll('.search .res')].map((e) => e.textContent))
    ok(r.length === 1 && r[0].includes('Alpha'), 'search finds ' + what + ' text', r)
    await page.keyboard.press('Escape'); await page.waitForTimeout(80)
  }
  // 블록 메뉴에 양쪽 항목
  { const box = await page.locator('.blk[data-id="bm"]').boundingBox(); await page.mouse.move(box.x + 30, box.y + 8); await page.mouse.move(box.x + 20, box.y + 10)
    const g = await page.locator('.gutter .g-handle').boundingBox(); await page.mouse.click(g.x + g.width / 2, g.y + g.height / 2); await page.waitForTimeout(150) }
  const labels = await ev(() => [...document.querySelectorAll('.menu .item .lb')].map((e) => e.firstChild.textContent))
  ok(labels.includes('댓글') && labels.includes('옮기기') && labels.includes('동기화 블록으로 묶기') && labels.length > 12, 'block menu on media block has all sets', labels)
  await page.keyboard.press('Escape')
  const rt = await ev(() => { const srt = (v) => (Array.isArray(v) ? v.map(srt) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).filter((k) => k !== 'updated').sort().map((k) => [k, srt(v[k])])) : v); const T = () => JSON.stringify(srt(offidia.doc().pages)); const a = T(); const html = offidia.serialize(); const m = html.indexOf(' id="offidia-doc"'), s = html.indexOf('>', m) + 1, e = html.indexOf('</scr' + 'ipt>', s); const ok1 = offidia.loadDoc(html.slice(s, e)); const b = T(); let k = 0; while (k < a.length && a[k] === b[k]) k++; return ok1 && a === b ? true : a.slice(Math.max(0, k - 150), k + 100) + ' ---- ' + b.slice(Math.max(0, k - 150), k + 100) })
  ok(rt === true, 'serialize round trip', rt)
  console.log('errors:', JSON.stringify(errs)); console.log(H.fails() || errs.length ? 'FAILS ' + H.fails() : 'ALL OK')
  await br.close(); process.exit(0)
})().catch((e) => { console.log('EXC ' + e.message.slice(0, 600)); process.exit(1) })
