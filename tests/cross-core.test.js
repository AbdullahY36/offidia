// 머지 교차 점검: 댓글 × Ctrl+/ 명령 메뉴 × 단축키 도움말 × 블록 링크
const H = require('./lib/harness'), { chromium, ok } = H
H.prep({'test-w08.html':'empty'})
const fs = require('fs'), path = require('path'), os = require('os')
const DOC = { format: 'offidia/notes', version: 1, docId: 'test-doc', title: 'T', home: 'pA', pages: [
  { id: 'pA', title: 'Alpha', icon: '', parent: null, fav: 1, comments: [{ id: 'cm1', block: 'b5', items: [{ id: 'ci1', text: 'zebracomment on kid', created: '2026-01-01T00:00:00.000Z' }] }, { id: 'cm2', block: 'b3', items: [{ id: 'ci2', text: 'giraffenote hidden', created: '2026-01-01T00:00:00.000Z' }] }], blocks: [
    { id: 'b1', type: 'p', html: 'hello world' },
    { id: 'b2', type: 'toggle', html: 'tog' },
    { id: 'b3', type: 'p', html: 'hidden child', indent: 1 },
    { id: 'b4', type: 'bullet', html: 'parent item' },
    { id: 'b5', type: 'bullet', html: 'kid one', indent: 1 },
    { id: 'b7', type: 'p', html: 'last one' },
  ] },
  { id: 'pB', title: 'Beta', icon: '', parent: null, comments: [{ id: 'cm3', items: [{ id: 'ci3', text: 'pagelevel hippo', created: '2026-01-01T00:00:00.000Z' }] }], blocks: [{ id: 'c1', type: 'p', html: 'beta text' }] },
] }
;(async () => {   const br = await chromium.launch()
  const ctx = await br.newContext({ viewport: { width: 1300, height: 900 } })
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {})
  await ctx.addInitScript(() => { delete window.showOpenFilePicker; try { delete Window.prototype.showOpenFilePicker } catch {} })
  const page = await ctx.newPage(); page.setDefaultTimeout(5000)
  const errs = []
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message))
  page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()) })
  await page.goto('file:///' + path.join(H.dir, 'test-w08.html').replace(/\\/g, '/'))
  const ev = (f, a) => page.evaluate(f, a)
  ok(await ev((d) => offidia.loadDoc(JSON.stringify(d)), DOC), 'loadDoc')
  await ev(() => { location.hash = '#p/pA' }); await page.waitForTimeout(150)
  const doc = () => ev(() => offidia.doc())
  // comments via model
  await ev(() => offidia.setMode('edit')); await page.waitForTimeout(100)
  // search finds comment text, reveals block inside closed toggle
  await page.keyboard.press('Control+p'); await page.keyboard.type('giraffenote'); await page.waitForTimeout(100)
  let r = await ev(() => [...document.querySelectorAll('.search .res')].map((e) => e.textContent))
  ok(r.length === 1 && r[0].includes('Alpha') && r[0].includes('giraffenote'), 'search hits comment text', r)
  await page.keyboard.press('Enter'); await page.waitForTimeout(150)
  ok(await ev(() => { const f = document.querySelector('.blk.blk-flash'); return !!f && f.textContent.includes('hidden child') }), 'comment hit opens toggle + flashes block')
  await page.keyboard.press('Control+p'); await page.keyboard.type('hippo'); await page.waitForTimeout(100)
  r = await ev(() => [...document.querySelectorAll('.search .res')].map((e) => e.textContent))
  ok(r.length === 1 && r[0].includes('Beta'), 'search hits page discussion', r)
  await page.keyboard.press('Enter'); await page.waitForTimeout(150)
  ok(await ev(() => location.hash) === '#p/pB', 'page-level comment hit navigates')
  await ev(() => { location.hash = '#p/pA' }); await page.waitForTimeout(150)
  // in-page scope
  await page.keyboard.press('Control+p')
  await ev(() => { const s = document.querySelector('.search .sf select'); s.value = 'page'; s.dispatchEvent(new Event('change')) })
  await page.keyboard.type('zebracomment'); await page.waitForTimeout(100)
  r = await ev(() => [...document.querySelectorAll('.search .res')].map((e) => e.textContent))
  ok(r.length === 1 && r[0].includes('zebracomment'), 'in-page search hits comment', r)
  await page.keyboard.press('Enter'); await page.waitForTimeout(150)
  ok(await ev(() => { const f = document.querySelector('.blk.blk-flash'); return !!f && f.textContent.includes('kid one') }), 'in-page comment hit flashes block')
  // Ctrl+/ menu: w04 items
  await page.click('[data-edit="b1"]'); await page.keyboard.press('Control+/'); await page.waitForTimeout(100)
  const labels = await ev(() => [...document.querySelectorAll('.menu .item .lb')].map((e) => e.firstChild.textContent))
  ok(['댓글', '블록 링크 복사', '옮기기', '페이지'].every((l) => labels.includes(l)), 'block command menu has w04 items', labels)
  await page.keyboard.type('링크 복사'); await page.waitForTimeout(80); await page.keyboard.press('Enter'); await page.waitForTimeout(150)
  const clip = await ev(() => navigator.clipboard.readText()).catch((e) => 'ERR ' + e.message)
  ok(/#p\/pA\/b\/b1$/.test(clip), 'block cmd: copy block link', clip)
  ok(await ev(() => !!document.activeElement.closest('[data-edit="b1"]')), 'caret back after copy link')
  await page.keyboard.press('Control+/'); await page.keyboard.type('댓글'); await page.waitForTimeout(80); await page.keyboard.press('Enter'); await page.waitForTimeout(200)
  ok(await ev(() => !!document.querySelector('.cm-pop .cm-input') && document.activeElement.classList.contains('cm-input')), 'block cmd: comment popover focused', await ev(() => document.activeElement.className))
  await page.keyboard.type('from cmd'); await page.keyboard.press('Enter'); await page.waitForTimeout(150)
  ok((await doc()).pages[0].comments.some((t) => t.block === 'b1' && t.items[0].text === 'from cmd'), 'comment saved via block cmd')
  await page.keyboard.press('Escape'); await page.waitForTimeout(100)
  await page.click('[data-edit="b7"]'); await page.keyboard.press('Control+/'); await page.keyboard.type('옮기기'); await page.waitForTimeout(80); await page.keyboard.press('Enter'); await page.waitForTimeout(200)
  ok(await ev(() => !!document.querySelector('.dbpop .pq') && document.activeElement.classList.contains('pq')), 'block cmd: move-to popover', await ev(() => document.activeElement.className))
  await page.keyboard.type('Beta'); await page.waitForTimeout(80); await page.keyboard.press('Enter'); await page.waitForTimeout(200)
  let d = await doc()
  ok(d.pages.find((p) => p.id === 'pB').blocks.some((b) => b.id === 'b7') && !d.pages[0].blocks.some((b) => b.id === 'b7'), 'moved via block cmd')
  // Ctrl+Shift+9 from caret: page with kids, comments follow, selection
  await page.click('[data-edit="b4"]'); await page.keyboard.press('Control+Shift+9'); await page.waitForTimeout(200)
  d = await doc()
  const b4 = d.pages[0].blocks.find((b) => b.id === 'b4'), np = d.pages.find((p) => p.id === b4.page)
  ok(b4.type === 'page' && np && np.title === 'parent item' && np.parent === 'pA' && np.blocks.map((b) => b.id).join() === 'b5', 'Ctrl+Shift+9 -> subpage with kids', [b4, np])
  ok(np && (np.comments || []).some((t) => t.block === 'b5') && !(d.pages[0].comments || []).some((t) => t.block === 'b5'), 'comments follow kids into new page')
  ok(await ev(() => [...document.querySelectorAll('.blk.bsel')].map((e) => e.dataset.id).join()) === 'b4', 'converted block selected')
  await page.keyboard.press('Control+z'); await page.waitForTimeout(150)
  d = await doc()
  ok(d.pages[0].blocks.find((b) => b.id === 'b4').type === 'bullet' && d.pages[0].blocks.some((b) => b.id === 'b5') && d.pages[0].comments.some((t) => t.block === 'b5'), 'undo restores block, kids, comments')
  // Ctrl+Shift+M
  await page.click('[data-edit="b1"]'); await page.keyboard.press('Control+Shift+M'); await page.waitForTimeout(150)
  ok(await ev(() => !!document.querySelector('.cm-pop')), 'Ctrl+Shift+M opens comment')
  await page.keyboard.press('Escape')
  // help lists it
  await page.keyboard.press('Control+Shift+/'); await page.waitForTimeout(100)
  ok(await ev(() => document.querySelector('.keys')?.textContent.includes('Ctrl+Shift+M')), 'help lists Ctrl+Shift+M')
  await page.keyboard.press('Escape'); await page.waitForTimeout(100)
  // more menu has both
  await page.click('.tb-btn[title="더 보기"]'); await page.waitForTimeout(80)
  const mm = await ev(() => [...document.querySelectorAll('.menu .item .lb')].map((e) => e.firstChild.textContent))
  ok(mm.includes('댓글 보기') && mm.includes('테마') && mm.includes('단축키') && mm.some((l) => l.includes('즐겨찾기')), 'more menu has both sets', mm)
  await page.keyboard.press('Escape')
  // duplicate page: no comments, no fav
  await page.click('.tree .tnode[data-id="pA"]', { button: 'right' }); await page.click('.menu .item:has-text("복제")'); await page.waitForTimeout(100)
  d = await doc()
  const cp = d.pages.find((p) => p.title === 'Alpha (사본)')
  ok(cp && !cp.comments && !cp.fav && d.pages[0].fav && d.pages[0].comments.length, 'duplicate strips comments and fav', cp && [cp.comments, cp.fav])
  // block link via hash still works
  await ev(() => { location.hash = '#p/pA/b/b3' }); await page.waitForTimeout(250)
  ok(await ev(() => document.querySelector('.blk.blk-flash')?.dataset.id) === 'b3', 'block link hash jump')
  // theme + back/forward
  await page.keyboard.press('Control+Shift+L')
  // 움직임을 켜면 테마는 화면 전환(startViewTransition)의 콜백에서 바뀐다(비동기) — 바뀔 때까지 잠깐 기다린다
  await page.waitForFunction(() => getComputedStyle(document.body).backgroundColor === 'rgb(25, 25, 25)', null, { timeout: 2000 }).catch(() => {})
  ok(await ev(() => getComputedStyle(document.body).backgroundColor) === 'rgb(25, 25, 25)', 'theme toggle')
  // round trip
  const rt = await ev(() => { const srt = (v) => (Array.isArray(v) ? v.map(srt) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).filter((k) => k !== 'updated').sort().map((k) => [k, srt(v[k])])) : v); const T = () => JSON.stringify(srt(offidia.doc().pages)); const a = T(); const html = offidia.serialize(); const m = html.indexOf(' id="offidia-doc"'), s = html.indexOf('>', m) + 1, e = html.indexOf('</scr' + 'ipt>', s); const ok1 = offidia.loadDoc(html.slice(s, e)); const b = T(); let k = 0; while (k < a.length && a[k] === b[k]) k++; return ok1 && a === b ? true : a.slice(Math.max(0, k - 150), k + 100) + ' ---- ' + b.slice(Math.max(0, k - 150), k + 100) })
  ok(rt === true, 'serialize round trip', rt)
  console.log('errors:', JSON.stringify(errs)); console.log(H.fails() || errs.length ? 'FAILS ' + H.fails() : 'ALL OK')
  await br.close(); process.exit(0)
})()
