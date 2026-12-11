// 머지 교차 점검(w12): 하위 항목 · 종속성 × 휴지통/복원/영구 삭제, 템플릿 복제, 페이지 복제, 가져오기, 링크된 보기, 옆 창, 내보내기
const H = require('./lib/harness'), { chromium, ok } = H
H.prep({'test-ev.html':'empty+hook'})
const fs = require('fs'), path = require('path'), os = require('os')
const R = (id, title, props) => ({ id, title, icon: '', parent: 'D', blocks: [], props })
const DOC = { format: 'offidia/notes', version: 1, docId: 'm10', title: 'T', home: 'H', pages: [
  { id: 'H', title: 'Host', icon: '', parent: null, blocks: [{ id: 'b1', type: 'p', html: 'hello' }, { id: 'b2', type: 'database', db: 'D' }] },
  { id: 'D', title: 'Tasks', icon: '', parent: 'H', blocks: [], db: {
    subitems: { parent: 'pp', children: 'cp' }, deps: { blockedBy: 'bp', blocking: 'sp', shift: 'overlap', weekends: false },
    props: [{ id: 'title', name: '이름', type: 'title' }, { id: 'ck', name: '완료', type: 'checkbox' }, { id: 'dt', name: '날짜', type: 'date' },
      { id: 'pp', name: '상위 항목', type: 'relation', db: 'D', pair: 'cp' }, { id: 'cp', name: '하위 항목', type: 'relation', db: 'D', pair: 'pp' },
      { id: 'bp', name: '선행 항목', type: 'relation', db: 'D', pair: 'sp' }, { id: 'sp', name: '후행 항목', type: 'relation', db: 'D', pair: 'bp' }],
    views: [{ id: 'v1', name: '표', type: 'table', subOpen: ['r1', 'r2'] }, { id: 'v2', name: '타임라인', type: 'timeline', date: 'dt', timeline: { unit: 'day', cols: [] } }] } },
  R('r1', 'A', { dt: '2026-12-01/2026-12-02', cp: ['r2'] }),
  R('r2', 'B', { dt: '2026-12-03', pp: ['r1'], cp: ['r3'] }),
  R('r3', 'C', { dt: '2026-12-04', pp: ['r2'] }),
  R('r4', 'D', { dt: '2026-12-07/2026-12-08', sp: ['r5'] }),
  R('r5', 'E', { dt: '2026-12-09/2026-12-10', bp: ['r4'], sp: ['r6'] }),
  R('r6', 'F', { dt: '2026-12-11', bp: ['r5'] }),
  { id: 'L', title: 'Linked', icon: '', parent: null, blocks: [{ id: 'lb', type: 'database', db: 'D', views: [{ id: 'lv1', name: '링크 표', type: 'table', subOpen: ['r1'] }] }] },
] }
;(async () => {
  const br = await chromium.launch()
  const ctx = await br.newContext({ viewport: { width: 1600, height: 1000 } })
  await ctx.addInitScript(() => { delete window.showOpenFilePicker; try { delete Window.prototype.showOpenFilePicker } catch {} })
  const page = await ctx.newPage(); page.setDefaultTimeout(6000)
  const errs = []
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message + ' @ ' + (e.stack || '').split('\n').slice(1, 4).join(' | ')))
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR|favicon|CORS/i.test(m.text())) errs.push('console: ' + m.text()) })
  await page.goto('file:///' + path.join(H.dir, 'test-ev.html').replace(/\\/g, '/'))
  const ev = (f, a) => page.evaluate(f, a)
  const E = (s) => page.evaluate((x) => window.__ev(x), s)
  const J = async (s) => JSON.parse(await E(`JSON.stringify(${s} ?? null)`))
  const w = (ms = 250) => page.waitForTimeout(ms)
  const doc = () => ev(() => offidia.doc())
  const row = async (id) => (await doc()).pages.find((p) => p.id === id)
  const goTo = async (id) => { await ev((i) => { location.hash = '#p/' + i }, id); await w(350) }
  const order = (sel = '.db[data-db="D"]') => ev((s) => [...document.querySelectorAll(s + ' .db-body .db-tr[data-row], ' + s + ' .db-body .tl-row[data-row]')].map((e) => (e.querySelector('.tv') || e).textContent.replace(/[^A-Z]/g, '').slice(0, 1) + (e.dataset.depth || '0')).join(' '), sel)
  const trash = async (...ids) => { await E(`trashRows(${JSON.stringify(ids)})`); await w() }
  const restoreTop = async () => { await ev(() => offidia.trash.restore(offidia.trash.list()[0].id)); await w(300) }
  const ids = (id, p) => J(`relIds(pageById('${id}'), propById(dbPageOf(pageById('${id}').parent), '${p}'))`)
  const arrows = () => ev(() => [...document.querySelectorAll('.tl-deps .tl-dep')].map((g) => g.dataset.from + '>' + g.dataset.to + (g.classList.contains('bad') ? '!' : '')).sort().join(' '))
  try {
    ok(await ev((d) => offidia.loadDoc(JSON.stringify(d)), DOC), 'loadDoc')
    await ev(() => offidia.setMode('edit')); await w()
    await goTo('H')
    ok(await order() === 'A0 B1 C2 D0 E0 F0', 'nested table', await order())

    // --- 하위 항목 × 휴지통 ---
    await trash('r1')
    ok(await order() === 'B0 C1 D0 E0 F0', 'parent trashed: child shown at top level', await order())
    ok(JSON.stringify((await row('r2')).props.pp) === '["r1"]' && (await ids('r2', 'pp')).length === 0, 'raw parent value kept, relIds hides it', (await row('r2')).props)
    ok(await J(`subAncestors(dbPageOf('D'), 'r3')`).then((a) => a.join() === 'r2'), 'ancestors skip trashed row')
    ok(typeof await E(`csvOf('D', 'v1')`) === 'string' && (await J(`dbTable(dbPageOf('D')).rows.map((r) => r[0])`)).join('|') === 'B|└ C|D|E|F', 'csv/table export with trashed parent', await J(`dbTable(dbPageOf('D')).rows.map((r) => r[0])`))
    await restoreTop()
    ok(await order() === 'A0 B1 C2 D0 E0 F0', 'restore parent: nested again', await order())
    ok((await ids('r1', 'cp')).join() === 'r2' && (await ids('r2', 'pp')).join() === 'r1', 'both sides after restore')
    await ev(() => offidia.undo ? offidia.undo() : null); await E('undo()'); await w()
    await E('redo()'); await E('redo()'); await w()
    // 부모가 휴지통에 있는 사이 다른 상위를 얻은 행
    await trash('r1')
    await E(`commit(() => subSetParent(dbPageOf('D'), pageById('r2'), 'r4'))`); await w()
    ok(JSON.stringify((await row('r2')).props.pp) === '["r4"]', 'new parent replaces trashed one (single value)', (await row('r2')).props)
    await restoreTop()
    ok((await ids('r2', 'pp')).join() === 'r4' && (await ids('r4', 'cp')).join() === 'r2' && (await ids('r1', 'cp')).length === 0 && !(await row('r1')).props.cp, 'restored old parent does not steal the child', [(await row('r1')).props, (await row('r2')).props, (await row('r4')).props])
    await E(`commit(() => subSetParent(dbPageOf('D'), pageById('r2'), 'r1'))`); await w()
    ok(await order() === 'A0 B1 C2 D0 E0 F0', 'back under A', await order())
    // 가운데 행을 지웠다 복원
    await trash('r2')
    ok(await order() === 'A0 C0 D0 E0 F0', 'middle trashed: grandchild at top', await order())
    ok(await ev(() => document.querySelectorAll('.db[data-db="D"] .db-tr[data-row="r1"] .db-sub-tg:not(.none)').length) === 0, 'parent without live kids shows no count toggle')
    await restoreTop()
    ok(await order() === 'A0 B1 C2 D0 E0 F0', 'middle restored: chain back', await order())
    // 부모와 자식을 같이 지우고 자식만 복원 → 최상위, 부모 복원 → 다시 중첩
    await trash('r2', 'r3')
    await ev(() => { const l = offidia.trash.list(); const e = l.find((t) => t.root === 'r3' || (t.pages && t.pages[0] && t.pages[0].id === 'r3')) || l[0]; offidia.trash.restore(e.id) }); await w(300)
    const o1 = await order()
    await ev(() => offidia.trash.restore(offidia.trash.list()[0].id)); await w(300)
    ok(/C0/.test(o1) && await order() === 'A0 B1 C2 D0 E0 F0', 'child restored first sits at top, then re-nests when parent returns', [o1, await order()])
    // 영구 삭제: 관계 값 정리
    await trash('r3')
    await ev(() => offidia.trash.purge ? offidia.trash.purge(offidia.trash.list()[0].id) : null); await w()
    if ((await doc()).trash && (await doc()).trash.length) { await E(`purgeTrash([trashOf()[0].id])`); await w(); const b = page.locator('.modal button.danger, .modal .danger'); if (await b.count()) { await b.first().click(); await w() } }
    ok(!(await row('r2')).props.cp && !((await doc()).trash || []).length, 'purge clears child reference', [(await row('r2')).props, ((await doc()).trash || []).length])
    ok(await order() === 'A0 B1 D0 E0 F0', 'after purge', await order())

    // --- 종속성 × 휴지통 ---
    await E(`commit(() => { dbPageOf('D').db.views.reverse() })`); await w(400)
    ok(await arrows() === 'r4>r5 r5>r6', 'timeline arrows', await arrows())
    await trash('r5')
    ok(await arrows() === '', 'arrows skip trashed row', await arrows())
    await E(`commit(() => { pageById('r4').props.dt = '2026-12-07/2026-12-12' })`); await w()
    ok((await row('r6')).props.dt === '2026-12-11', 'cascade does not jump over a trashed row', (await row('r6')).props.dt)
    await restoreTop()
    ok((await row('r5')).props.dt === '2026-12-09/2026-12-10' && (await row('r6')).props.dt === '2026-12-11', 'restore keeps dates (no cascade on restore)', [(await row('r5')).props.dt, (await row('r6')).props.dt])
    ok(await arrows() === 'r4>r5! r5>r6', 'arrows back, overlap flagged', await arrows())
    ok(await ev(() => document.querySelectorAll('.tl-row[data-row="r5"] .db-blocked').length) === 1, 'blocked mark back after restore')
    await E(`commit(() => { pageById('r4').props.dt = '2026-12-07/2026-12-13' })`); await w()
    ok((await row('r5')).props.dt === '2026-12-14/2026-12-15' && (await row('r6')).props.dt === '2026-12-16', 'next date change cascades through restored row', [(await row('r5')).props.dt, (await row('r6')).props.dt])
    await E('undo()'); await w()
    ok((await row('r4')).props.dt === '2026-12-07/2026-12-12' && (await row('r5')).props.dt === '2026-12-09/2026-12-10', 'cascade undone in one step', [(await row('r4')).props.dt, (await row('r5')).props.dt])
    await trash('r4')
    ok(await ev(() => document.querySelectorAll('.tl-row[data-row="r5"] .db-blocked').length) === 0 && await arrows() === 'r5>r6', 'trashed predecessor does not block', await arrows())
    ok(await E(`depReaches(dbPageOf('D'), depCfg(dbPageOf('D')), 'r4', 'r6')`) === false, 'reach check ignores trashed row')
    await restoreTop()
    ok(await arrows() === 'r4>r5! r5>r6', 'pred restored', await arrows())
    await E(`commit(() => { dbPageOf('D').db.views.reverse(); pageById('r4').props.dt = '2026-12-07/2026-12-08' })`); await w(300)

    // --- 옆 창 ---
    await E(`openRow('r1', 'peek')`); await w(400)
    const peekKids = () => ev(() => [...document.querySelectorAll('.db-hier.kids a.db-rel')].map((a) => a.textContent.replace(/[^A-Z]/g, '')).join(''))
    ok(await peekKids() === 'B', 'peek shows sub-items panel', await peekKids())
    await trash('r2'); await w(200)
    ok(await peekKids() === '', 'peek panel drops trashed child', await peekKids())
    await restoreTop()
    ok(await peekKids() === 'B', 'peek panel after restore', await peekKids())
    await E(`closePeek()`); await w()

    // --- 링크된 보기 ---
    await goTo('L')
    ok(await order() === 'A0 B1 D0 E0 F0', 'linked view nests with its own open state', await order())
    await page.click('.db-tr[data-row="r1"] .db-sub-tg'); await w(300)
    const lb = (await doc()).pages.find((p) => p.id === 'L').blocks[0]
    ok(await order() === 'A0 D0 E0 F0' && !lb.views[0].subOpen && ((await doc()).pages.find((p) => p.id === 'D').db.views[0].subOpen || []).includes('r1'), 'toggle in linked view is stored in the block view only', lb.views[0])
    await page.click('.db-tr[data-row="r1"] .db-sub-tg'); await w(300) // 펼침 토글은 실행 취소 단계가 아니다: 다시 눌러 되돌린다
    ok(await order() === 'A0 B1 D0 E0 F0', 'toggle again re-expands the linked view', await order())

    // --- 템플릿 복제 ---
    const before = JSON.stringify((await doc()).pages)
    const tpl = await J(`saveAsTemplate('H')`); await w()
    { const now = (await doc()).pages, was = JSON.parse(before); const nu = (l) => JSON.stringify(l.map((p) => ({ ...p, updated: '' }))); ok(tpl && nu(now) === nu(was), 'saving a template leaves live pages untouched', [!!tpl, now.length, was.length, now.map((p, i) => JSON.stringify(p) === JSON.stringify(was[i]) ? null : [JSON.stringify(was[i]).slice(0, 300), JSON.stringify(p).slice(0, 300)]).filter(Boolean).slice(0, 2)]) }
    const nid = await E(`newPageFromTemplate(templatesOf()[0])`); await w(500)
    let d = await doc()
    const nD = d.pages.find((p) => p.parent === nid && p.db), nr = d.pages.filter((p) => p.parent === nD.id), byT = (t) => nr.find((r) => r.title === t)
    ok(nD.db.subitems.parent === 'pp' && nD.db.deps.blockedBy === 'bp' && nD.db.props.find((p) => p.id === 'pp').db === nD.id && nD.db.props.find((p) => p.id === 'pp').pair === 'cp', 'template copy keeps subitems/deps config on its own DB', nD.db)
    ok(JSON.stringify(byT('B').props.pp) === JSON.stringify([byT('A').id]) && JSON.stringify(byT('A').props.cp) === JSON.stringify([byT('B').id]) && JSON.stringify(byT('E').props.bp) === JSON.stringify([byT('D').id]), 'template copy: relations point at copied rows', [byT('A').props, byT('B').props])
    ok(nD.db.views.find((v) => v.type === 'table').subOpen.join() === [byT('A').id, byT('B').id].join(), 'template copy: subOpen remapped', nD.db.views)
    ok(await order(`.db[data-db="${nD.id}"]`) === 'A0 B1 D0 E0 F0', 'template copy renders nested', await order(`.db[data-db="${nD.id}"]`))
    ok(JSON.stringify(d.pages.filter((p) => p.parent === 'D').map((p) => p.props)) === JSON.stringify(JSON.parse(before).filter((p) => p.parent === 'D').map((p) => p.props)), 'originals untouched by template copy')

    // --- 페이지 복제 ---
    const dupId = await E(`(() => { const r = duplicatePage('H'); return typeof r === 'string' ? r : r && r.id })()`); await w(500)
    d = await doc()
    const hs = d.pages.filter((p) => p.title && /^Host/.test(p.title) && p.id !== 'H' && p.id !== nid)
    const dD = d.pages.find((p) => p.db && hs.some((x) => x.id === p.parent)), dr = dD ? d.pages.filter((p) => p.parent === dD.id) : [], dT = (t) => dr.find((r) => r.title === t)
    ok(dD && dr.length === 5 && JSON.stringify(dT('B').props.pp) === JSON.stringify([dT('A').id]) && dD.db.views.find((v) => v.type === 'table').subOpen.includes(dT('A').id) && dD.db.subitems.parent === 'pp', 'duplicate page: sub-items remapped', dD && [dD.db.views, dT('B') && dT('B').props])
    // 행 복제: 하위 항목도 함께 복제되고(사본 아래로), 사본이 원본의 하위 항목을 빼앗지 않는다
    await E(`duplicateRow('r1')`); await w(300)
    d = await doc()
    const a2 = d.pages.filter((p) => p.parent === 'D' && p.title.startsWith('A') && p.id !== 'r1')[0]
    const b2 = a2 && d.pages.find((p) => p.id === (a2.props.cp || [])[0])
    ok(a2 && JSON.stringify(d.pages.find((p) => p.id === 'r2').props.pp) === '["r1"]' && JSON.stringify(d.pages.find((p) => p.id === 'r1').props.cp) === '["r2"]', 'duplicated parent row does not take children', a2 && a2.props)
    ok(a2 && (a2.props.cp || []).length === 1 && b2 && b2.id !== 'r2' && b2.title === 'B' && b2.parent === 'D' && JSON.stringify(b2.props.pp) === JSON.stringify([a2.id]), 'duplicated parent row gets its own copy of the child', [a2 && a2.props, b2 && b2.props])

    // --- 가져오기(문서 합치기) ---
    const n0 = d.pages.length
    await ev((src) => { window.__src = src }, JSON.stringify(DOC))
    await E(`commit(() => { const l = importMergeDoc(normalizeDoc(JSON.parse(window.__src)), null); S.doc.pages.push(...l); window.__imp = l.map((p) => p.id) })`); await w(400)
    d = await doc()
    const imp = new Set(await J('window.__imp')), ip = d.pages.filter((p) => imp.has(p.id)), iD = ip.find((p) => p.db), ir = ip.filter((p) => p.parent === iD.id), iT = (t) => ir.find((r) => r.title === t), iL = ip.find((p) => p.title === 'Linked')
    ok(d.pages.length === n0 + DOC.pages.length && iD.id !== 'D' && iD.db.props.find((p) => p.id === 'pp').db === iD.id && iD.db.subitems && iD.db.deps, 'import: DB config and relation target remapped', iD.db)
    ok(JSON.stringify(iT('B').props.pp) === JSON.stringify([iT('A').id]) && JSON.stringify(iT('C').props.pp) === JSON.stringify([iT('B').id]) && JSON.stringify(iT('F').props.bp) === JSON.stringify([iT('E').id]), 'import: row relations remapped', [iT('B').props, iT('F').props])
    ok(iD.db.views[0].subOpen.join() === [iT('A').id, iT('B').id].join() && iL.blocks[0].db === iD.id && iL.blocks[0].views[0].subOpen.join() === iT('A').id, 'import: subOpen remapped (DB views + linked view)', [iD.db.views[0], iL.blocks[0]])
    await goTo(iL.id)
    ok(await order(`.db[data-db="${iD.id}"]`) === 'A0 B1 D0 E0 F0', 'imported linked view renders nested', await order(`.db[data-db="${iD.id}"]`))

    // --- 저장 왕복 · 전체 값 평가 ---
    await trash('r1')
    const ser = await ev(() => offidia.serialize())
    ok(await ev((a) => { const st = (v) => Array.isArray(v) ? v.map(st) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, k === 'updated' ? '' : st(v[k])])) : v; const b = st(JSON.parse(JSON.stringify(offidia.doc()))); const m = a.match(/id="offidia-doc">([\s\S]*?)<\/script>/); offidia.loadDoc(m[1]); const x = st(JSON.parse(JSON.stringify(offidia.doc()))); const df = x.pages.map((p, i) => JSON.stringify(p) === JSON.stringify(b.pages[i]) ? null : [JSON.stringify(b.pages[i]).slice(0, 400), JSON.stringify(p).slice(0, 400)]).filter(Boolean).slice(0, 2); return JSON.stringify(x.pages) === JSON.stringify(b.pages) && JSON.stringify(x.trash) === JSON.stringify(b.trash) ? true : [x.pages.length, b.pages.length, df, JSON.stringify(x.trash) === JSON.stringify(b.trash)] }, ser).then((r) => { if (r !== true) console.log('DIFF ' + JSON.stringify(r).slice(0, 1500)); return r === true }), 'save/load roundtrip keeps pages and trash (with hidden parent refs)')
    ok(JSON.stringify((await row('r2')).props.pp) === '["r1"]', 'hidden parent ref survives reload', (await row('r2')).props)
    ok(await E(`(() => { try { for (const d of S.doc.pages) if (d.db) for (const v of d.db.views) { const rs = viewRows(d, v); subSeq(d, v, rs, true, { all: true }); for (const r of dbRows(d)) for (const p of d.db.props) valText(r, p) } return true } catch (e) { return String(e.stack) } })()`) === true, 'all DB values/sequences evaluate')
  } catch (e) { H.bump(); console.log('EXC ' + (e.stack || e.message).slice(0, 900)) }
  ok(errs.length === 0, 'no console errors', errs.slice(0, 6))
  console.log(H.fails() ? `FAILS ${H.fails()}` : 'ALL OK')
  await br.close(); process.exit(0)
})()
