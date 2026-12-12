// 마무리 점검: 그리기는 문서를 바꾸지 않는다(링크된 보기의 보기 id 손질은 변경·정규화 때만), 읽기 모드로 열어 돌아다니기만 하면
// serialize() 결과가 그대로다, 시작 문서(src/doc.json)의 정규화는 한 번의 형식 올림이고 멱등이다
const fs = require('fs'), path = require('path')
const H = require('./lib/harness'), { ok } = H
const V = (id, name) => ({ id, name, type: 'table', sorts: [], filters: [], hidden: [], widths: {} })
const DOC = { format: 'offidia/notes', version: 1, docId: 'qa7r', title: 'T', home: 'H', pages: [
  { id: 'H', title: 'Home', icon: '', parent: null, blocks: [{ id: 'h1', type: 'p', html: 'home' }, { id: 'hd', type: 'database', db: 'D' }] },
  { id: 'D', title: 'Tasks', icon: '', parent: 'H', blocks: [], db: { props: [{ id: 'title', name: '이름', type: 'title' }, { id: 'n', name: '수', type: 'number' }], views: [V('v1', '표'), V('v2', '둘째')] } },
  { id: 'r1', title: 'one', icon: '', parent: 'D', blocks: [], props: { n: 1 } },
  { id: 'L', title: 'Linked', icon: '', parent: null, blocks: [{ id: 'lb', type: 'database', db: 'D', views: [V('lv1', '링크 표'), V('lv2', '링크 둘')] }, { id: 'l2', type: 'p', html: 'x' }] },
  // 복제된 링크 블록(보기 id가 lb와 겹친다), 원본 DB와 겹치는 id, 빈 보기 묶음
  { id: 'M', title: 'More', icon: '', parent: null, blocks: [
    { id: 'dup', type: 'database', db: 'D', views: [V('lv1', '링크 표'), V('lv2', '링크 둘')] },
    { id: 'same', type: 'database', db: 'D', views: [V('v1', '원본과 같은 id')] },
    { id: 'none', type: 'database', db: 'D', views: [] }] },
] }
;(async () => {
  // ---- 시험 문서: 읽기 모드 ----
  const T = await H.open({ kind: 'empty+hook', name: 'ro.html' })
  const { page } = T
  const E = (s) => page.evaluate((x) => window.__ev(x), s)
  const J = async (s) => JSON.parse(await E(`JSON.stringify((${s}) ?? null)`))
  const w8 = (ms = 200) => page.waitForTimeout(ms)
  const go = async (id) => { await page.evaluate((i) => { location.hash = '#p/' + i }, id); await w8(200) }
  const tour = async (ids) => { for (const id of ids) await go(id) }
  ok(await page.evaluate((d) => window.offidia.loadDoc(JSON.stringify(d)), DOC), 'loadDoc')
  ok(await J(`S.mode`) === 'view', 'view mode')
  const ids = () => J(`Object.fromEntries(S.doc.pages.flatMap((p) => p.blocks).filter((b) => Array.isArray(b.views)).map((b) => [b.id, b.views.map((v) => v.id)]))`)
  const n1 = await ids()
  ok(JSON.stringify(n1.lb) === '["lv1","lv2"]', 'first holder keeps its view ids', n1)
  ok(n1.dup.length === 2 && !n1.dup.includes('lv1') && !n1.dup.includes('lv2') && n1.same[0] !== 'v1' && n1.none.length === 1, 'normalize: duplicate view ids renamed, empty view list filled', n1)
  const all = [...n1.lb, ...n1.dup, ...n1.same, ...n1.none, 'v1', 'v2']
  ok(new Set(all).size === all.length, 'all view ids of the database are unique', all)
  // 같은 문서를 다시 정규화해도 같은 결과(결정적)
  const again = await J(`(() => { const d = normalizeDoc(${JSON.stringify(DOC)}); return Object.fromEntries(d.pages.flatMap((p) => p.blocks).filter((b) => Array.isArray(b.views)).map((b) => [b.id, b.views.map((v) => v.id)])) })()`)
  ok(JSON.stringify(again) === JSON.stringify(n1), 'the renaming is deterministic', [n1, again])
  const idem = await J(`(() => { const a = JSON.stringify(S.doc.pages), b = JSON.stringify(normalizeDoc(JSON.parse(JSON.stringify(S.doc))).pages); return a === b })()`)
  ok(idem, 'normalize is idempotent on the fixed document')
  const t0 = await page.evaluate(() => window.offidia.docText()), s0 = await page.evaluate(() => window.offidia.serialize()), rev0 = await J(`S.rev`)
  await tour(['L', 'M', 'D', 'H', 'r1', 'M', 'L'])
  ok(await page.locator('.db.linked').count() > 0, 'linked view rendered')
  ok(await page.evaluate(() => window.offidia.docText()) === t0 && await J(`S.rev`) === rev0, 'view mode: visiting pages leaves the document untouched')
  ok(await page.evaluate(() => window.offidia.serialize()) === s0, 'view mode: serialize() identical after visiting pages')
  // 정규화를 거치지 않고 겹친 id가 문서에 들어와도(그리기 직전 상태) 그리기는 고치지 않는다
  await go('M')
  await E(`curPage().blocks.push({ id: 'raw', type: 'database', db: 'D', views: JSON.parse(JSON.stringify(blockById('lb', pageById('L')).views)) }, { id: 'raw0', type: 'database', db: 'D', views: [] })`)
  const t1 = await page.evaluate(() => window.offidia.docText())
  await E(`renderAll()`); await w8(200); await tour(['L', 'M'])
  ok(await page.locator('.blk[data-id="raw"] .db').count() === 1 && await page.locator('.blk[data-id="raw0"] .db').count() === 1, 'blocks with clashing/empty views still render')
  ok(await page.evaluate(() => window.offidia.docText()) === t1, 'rendering does not rewrite view ids or fill views', await ids())

  // ---- 편집 모드: 변경 때 고친다 ----
  await page.evaluate(() => window.offidia.setMode('edit')); await w8(200)
  await E(`commit(() => {})`); await w8(150)
  const n2 = await ids()
  ok(n2.raw.length === 2 && !n2.raw.some((x) => ['lv1', 'lv2'].includes(x)) && n2.raw0.length === 1, 'on the next change the clashing ids are fixed', n2)
  await go('L')
  await E(`selectBlocks(['lb'])`); await page.keyboard.press('Control+d'); await w8(300)
  const L = await J(`pageById('L').blocks.filter((b) => b.type === 'database').map((b) => [b.id, b.views.map((v) => v.id)])`)
  ok(L.length === 2 && JSON.stringify(L[0][1]) === '["lv1","lv2"]' && L[1][1].length === 2 && !L[1][1].some((x) => ['lv1', 'lv2'].includes(x)), 'Ctrl+D on a linked view: the copy gets its own view ids', L)
  const allIds = Object.values(await ids()).flat().concat(['v1', 'v2'])
  ok(new Set(allIds).size === allIds.length, 'view ids unique after duplicating', allIds)
  ok(await J(`(() => { const b = pageById('L').blocks.filter((x) => x.type === 'database')[1]; return viewOf('D', b.views[1].id) === b.views[1] && viewKey('D', b.views[0].id) === b.id })()`), 'the copy\'s views resolve to the copy')
  // 사본의 보기를 바꿔도 원본 링크 블록은 그대로
  await E(`(() => { const b = pageById('L').blocks.filter((x) => x.type === 'database')[1]; dbCommit(() => { viewOf('D', b.views[0].id).name = '사본 보기' }) })()`); await w8(200)
  ok(await J(`blockById('lb', pageById('L')).views[0].name`) === '링크 표', 'editing the copy leaves the original linked block alone')
  const t2 = await page.evaluate(() => window.offidia.docText())
  await E(`renderAll()`); await tour(['M', 'L'])
  ok(JSON.stringify(JSON.parse(await page.evaluate(() => window.offidia.docText())).pages) === JSON.stringify(JSON.parse(t2).pages), 'edit mode: re-rendering and visiting pages changes nothing')
  await E(`undo(); undo()`); await w8(200)
  ok(await J(`pageById('L').blocks.filter((b) => b.type === 'database').length`) === 1, 'duplicate undone')
  ok(!T.errs.length, 'no console errors', T.errs.slice(0, 6))
  await T.browser.close()

  // ---- 시작 문서 ----
  const S2 = await H.open({ kind: 'full+hook', name: 'start.html' })
  const p2 = S2.page
  const J2 = async (s) => JSON.parse(await p2.evaluate((x) => window.__ev(x), `JSON.stringify((${s}) ?? null)`))
  await p2.waitForTimeout(300)
  const a0 = await p2.evaluate(() => window.offidia.serialize()), d0 = await p2.evaluate(() => window.offidia.docText())
  const pageIds = await J2(`S.doc.pages.map((p) => p.id)`)
  for (const id of pageIds) { await p2.evaluate((i) => { location.hash = '#p/' + i }, id); await p2.waitForTimeout(120) }
  await p2.waitForTimeout(300)
  ok(pageIds.length > 5 && await J2(`S.mode`) === 'view', 'start doc opened read-only', pageIds.length)
  ok(await p2.evaluate(() => window.offidia.docText()) === d0, 'start doc: opening every page read-only leaves docText unchanged')
  ok(await p2.evaluate(() => window.offidia.serialize()) === a0, 'start doc: serialize() unchanged')
  const raw = JSON.parse(fs.readFileSync(path.join(H.ROOT, 'src', 'doc.json'), 'utf8'))
  const r = await p2.evaluate((raw) => {
    const N = window.__ev('normalizeDoc')
    const diff = (A, B) => { const out = []; const walk = (x, y, p) => { if (JSON.stringify(x) === JSON.stringify(y)) return; if (x && y && typeof x === 'object' && typeof y === 'object') { for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) walk(x[k], y[k], p + '/' + ((x[k] && x[k].id) || k)) } else out.push(p + ' :: ' + JSON.stringify(x) + ' -> ' + JSON.stringify(y)) }; walk(A, B, ''); return out }
    const n1 = JSON.parse(JSON.stringify(N(JSON.parse(JSON.stringify(raw)))))
    const n2 = JSON.parse(JSON.stringify(N(JSON.parse(JSON.stringify(n1)))))
    // 동기화 블록의 사본은 파일에 내용 없이 저장되고 정규화가 원본 내용으로 펼친다. 형식 올림이 아니므로 저장 모양(syncStripped)으로 견준다.
    const stored = JSON.parse(JSON.stringify(window.__ev('syncStripped')(n1)))
    return { d01: diff(raw, stored), d12: diff(n1, n2), same12: JSON.stringify(n1) === JSON.stringify(n2) }
  }, raw)
  ok(r.same12 && !r.d12.length, 'start doc: normalize is idempotent (second pass changes nothing)', r.d12.slice(0, 10))
  // 첫 정규화가 바꾸는 것: 상태 옵션에 그룹(todo/doing/done)을 채우는 형식 올림과 빈 assets뿐
  const other = r.d01.filter((x) => !/\/options\/[^/]+\/group :: undefined -> "(todo|doing|done)"$/.test(x) && x !== '/assets :: undefined -> {}')
  ok(!other.length, 'start doc: first normalize only upgrades status option groups (old format → new)', other.slice(0, 10))
  console.log('INFO first-normalize changes ' + JSON.stringify(r.d01))
  ok(!S2.errs.length, 'start doc: no console errors', S2.errs.slice(0, 6))
  await H.closeAll()
  process.exit(H.fails() ? 1 : 0)
})()
