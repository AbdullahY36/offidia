// 머지 교차 점검(DB 쪽): ab1의 새 속성(수식·관계형·롤업·파일·버튼·ID·기간·상태 그룹) × main(그룹·계산·차트·폼·타임라인·캘린더·일괄 편집·템플릿·CSV·링크된 보기·잠금·옆 창·내보내기·가져오기)
const H = require('./lib/harness'), { chromium, ok } = H
H.prep({'test-ev.html':'empty+hook'})
const fs = require('fs'), path = require('path'), os = require('os')
const V = (id, type, extra = {}) => ({ id, name: id, type, sorts: [], filters: [], hidden: [], widths: {}, ...extra })
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
const DOC = { format: 'offidia/notes', version: 1, docId: 'm7', title: 'X', home: 'home', assets: { a1: PNG, f1: 'data:application/pdf;base64,JVBERi0xLjQK' }, pages: [
  { id: 'home', title: '홈', parent: null, blocks: [{ id: 'b1', type: 'database', db: 'A' }, { id: 'b2', type: 'database', db: 'A', views: [V('lv1', 'table', { filters: [{ prop: 'fx', op: 'gt', value: '5' }], calc: { fx: 'sum' } }), V('lv2', 'gallery', { cover: 'fl' })] }, { id: 'b3', type: 'database', db: 'P' }] },
  { id: 'A', title: '작업', parent: 'home', blocks: [], db: {
    props: [{ id: 'title', name: '이름', type: 'title' },
      { id: 'st', name: '상태', type: 'status', options: [{ id: 'o1', name: '대기', color: 'default', group: 'todo' }, { id: 'o2', name: '진행', color: 'blue', group: 'doing' }, { id: 'o3', name: '검토', color: 'yellow', group: 'doing' }, { id: 'o4', name: '끝', color: 'green', group: 'done' }] },
      { id: 'dt', name: '기간', type: 'date' }, { id: 'n', name: '수', type: 'number' },
      { id: 'fx', name: '두배', type: 'formula', expr: 'prop("수") * 2' },
      { id: 'fd', name: '끝날', type: 'formula', expr: 'dateEnd(prop("기간"))' },
      { id: 'fc', name: '큰가', type: 'formula', expr: 'prop("수") >= 3' },
      { id: 'rel', name: '프로젝트', type: 'relation', db: 'P', pair: 'back' },
      { id: 'ru', name: '예산', type: 'rollup', rel: 'rel', target: 'bud', calc: 'sum' },
      { id: 'fl', name: '첨부', type: 'files' }, { id: 'bt', name: '완료하기', type: 'button', action: { kind: 'set', sets: [{ prop: 'st', value: 'o4' }] } },
      { id: 'bo', name: '열기', type: 'button', action: { kind: 'open' } },
      { id: 'uid', name: 'ID', type: 'unique_id', prefix: 'T', next: 4 }],
    views: [V('v1', 'table'), V('vb', 'board', { group: 'st', byGroup: true }), V('vg', 'gallery'), V('vt', 'timeline', { date: 'dt' }), V('vc', 'calendar', { date: 'dt' }), V('vf', 'form'), V('vch', 'chart', { chart: { kind: 'bar', x: 'st', byGroup: true } }), V('vl', 'list', { group: 'rel' })] } },
  { id: 'r1', title: '하나', parent: 'A', cover: 'asset:a1', props: { st: 'o1', dt: '2026-03-01/2026-03-05', n: 1, rel: ['p1'], fl: [{ name: 'doc.pdf', src: 'asset:f1' }, { name: 'pic.png', src: 'asset:a1' }], uid: 1 }, blocks: [] },
  { id: 'r2', title: '둘', parent: 'A', props: { st: 'o2', dt: '2026-03-10', n: 3, rel: ['p1', 'p2'], uid: 2 }, blocks: [{ id: 'r2b', type: 'p', html: 'body text' }] },
  { id: 'r3', title: '셋', parent: 'A', props: { st: 'o3', dt: { start: '2026-04-01', end: '2026-04-03' }, n: 5, uid: 3 }, blocks: [] },
  { id: 'tp', title: '틀', parent: 'A', tpl: true, props: { st: 'o2', n: 9, rel: ['p2'], uid: 77, fl: [{ name: 'pic.png', src: 'asset:a1' }] }, blocks: [{ id: 'tpb', type: 'p', html: 'from template' }] },
  { id: 'P', title: '프로젝트', parent: 'home', blocks: [], db: { props: [{ id: 'title', name: '이름', type: 'title' }, { id: 'bud', name: '예산', type: 'number' }, { id: 'back', name: '작업', type: 'relation', db: 'A', pair: 'rel' }], views: [V('pv', 'table')] } },
  { id: 'p1', title: '알파', parent: 'P', props: { bud: 100, back: ['r1', 'r2'] }, blocks: [] },
  { id: 'p2', title: '베타', parent: 'P', props: { bud: 50, back: ['r2'] }, blocks: [] },
  { id: 'L', title: '잠금 DB', parent: 'home', locked: true, blocks: [], db: { props: [{ id: 'title', name: '이름', type: 'title' }, { id: 'ck', name: '체크', type: 'checkbox' }, { id: 'bt', name: '체크하기', type: 'button', action: { kind: 'set', sets: [{ prop: 'ck', value: 'true' }] } }, { id: 'lr', name: '관계', type: 'relation', db: 'P' }], views: [V('lv', 'table')] } },
  { id: 'l1', title: '잠긴 행', parent: 'L', props: {}, blocks: [] },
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
  const J = async (s) => JSON.parse(await E(`JSON.stringify(${s})`))
  const w = (ms = 200) => page.waitForTimeout(ms)
  const doc = () => ev(() => offidia.doc())
  const pg = async (id) => (await doc()).pages.find((p) => p.id === id)
  const goTo = async (id) => { await ev((i) => { location.hash = '#p/' + i }, id); await w(300) }
  const setView = async (db, v) => { await E(`(DBUI.view.set('${db}', '${v}'), refreshDb('${db}', true))`); await w(250) }
  const P = (id) => `propById(dbPageOf('A'), '${id}')`
  try {
    ok(await ev((d) => offidia.loadDoc(JSON.stringify(d)), DOC), 'loadDoc')
    await ev(() => offidia.setMode('edit')); await w()
    await goTo('A')
    // ---- 정규화: 기간 모양, 템플릿의 ID 번호, byGroup → groupCfg
    const r3 = await pg('r3'), tp = await pg('tp'), A0 = await pg('A')
    ok(r3.props.dt === '2026-04-01/2026-04-03', 'normalize: {start,end} date → "s/e" string', r3.props)
    ok(!('uid' in tp.props) && tp.props.n === 9, 'normalize: template has no unique id number', tp.props)
    const vb = A0.db.views.find((v) => v.id === 'vb')
    ok(vb.groupCfg && vb.groupCfg.by === 'group' && !('byGroup' in vb), 'normalize: board byGroup → groupCfg.by=group (one setting)', vb)
    // ---- 6. opKind / effType 규약
    ok(await E(`opKind(${P('fx')})`) === 'number' && await E(`opKind(${P('fd')})`) === 'date' && await E(`opKind(${P('fc')})`) === 'checkbox' && await E(`opKind(${P('ru')})`) === 'number' && await E(`opKind(${P('rel')})`) === 'text' && await E(`opKind('number')`) === 'number', 'opKind(p) uses effective type (formula/rollup); string form still works')
    ok(await E(`valNum(pageById('r2'), ${P('fx')})`) === 6 && await E(`numOf(pageById('r2'), ${P('ru')})`) === 150 && await E(`dateOf(pageById('r1'), ${P('dt')}) === valDate(pageById('r1'), ${P('dt')}).start && dateEndOf(pageById('r1'), ${P('dt')}) === '2026-03-05' && dateOf(pageById('r1'), ${P('fd')}) === '2026-03-05'`), 'numOf/valNum · dateOf/valDate agree', [await E(`valNum(pageById('r2'), ${P('fx')})`), await E(`numOf(pageById('r2'), ${P('ru')})`)])
    // 링크된 보기의 수식 필터·계산이 유지되고 동작
    const b2 = (await pg('home')).blocks.find((b) => b.id === 'b2')
    ok(b2.views[0].filters.length === 1 && b2.views[0].calc.fx === 'sum', 'linked view keeps formula(number) filter + calc through dbViewFix', b2.views[0])
    ok((await J(`viewRows(dbPageOf('A'), viewOf('A', 'lv1')).map((r) => r.id)`)).join() === 'r2,r3', 'formula filter (gt) filters rows in linked view')
    ok(await E(`String(calcValue(${P('fx')}, dbRows(dbPageOf('A')), 'sum'))`) === '18' && (await J(`calcsFor(${P('bt')})`)).length === 0 && (await J(`calcsFor(${P('fc')})`)).includes('checked'), 'calc: formula sum, checkbox-formula offers checked, button has none', await E(`String(calcValue(${P('fx')}, dbRows(dbPageOf('A')), 'sum'))`))
    ok(await E(`calcValue(${P('dt')}, dbRows(dbPageOf('A')), 'latest')`) !== await E(`calcValue(${P('dt')}, [pageById('r1')], 'earliest')`) && String(await E(`calcValue(${P('dt')}, [pageById('r1')], 'date_range')`)).includes('4'), 'calc on date ranges uses both ends', [await E(`calcValue(${P('dt')}, [pageById('r1')], 'date_range')`), await E(`calcValue(${P('dt')}, dbRows(dbPageOf('A')), 'latest')`)])
    // ---- 9. 기간: 필터·정렬·타임라인·캘린더·CSV 키
    ok(await E(`matchFilter(pageById('r1'), ${P('dt')}, { op: 'is', value: '2026-03-03' }) || matchFilter(pageById('r1'), ${P('dt')}, { op: 'after', value: '2026-02-28' })`), 'matchFilter on date range')
    ok(typeof (await E(`sortKey(pageById('r1'), ${P('dt')})`)) !== 'undefined' && (await J(`[...dbRows(dbPageOf('A'))].sort((a, b) => (sortKey(a, ${P('dt')}) < sortKey(b, ${P('dt')}) ? -1 : 1)).map((r) => r.id)`)).join() === 'r1,r2,r3', 'sortKey on date range')
    const sp = await J(`(() => { const s = tlSpan(pageById('r1'), ${P('dt')}, null), t = tlSpan(pageById('r2'), ${P('dt')}, null); return [s.e - s.s, s.resizable, t.e - t.s, t.resizable] })()`)
    ok(sp[0] === 4 && sp[1] && sp[2] === 0 && sp[3], 'timeline span from "s/e" range; single day is stretchable', sp)
    await E(`commit(() => { const r = pageById('r2'), s = tlSpan(r, ${P('dt')}, null); tlSetSpan(r, ${P('dt')}, null, s.s, s.s + 2) })`)
    ok((await pg('r2')).props.dt === '2026-03-10/2026-03-12', 'timeline stretch writes "s/e" string', (await pg('r2')).props.dt)
    await E(`commit(() => { const r = pageById('r2'), s = tlSpan(r, ${P('dt')}, null); tlSetSpan(r, ${P('dt')}, null, s.s, s.s) })`)
    ok((await pg('r2')).props.dt === '2026-03-10', 'timeline shrink to one day drops the end', (await pg('r2')).props.dt)
    ok(await E(`withDateRange('2026-01-01/2026-01-02', '2026-02-01', '2026-02-05')`) === '2026-02-01/2026-02-05' && (await J(`dateRangeOf('2026-01-01/2026-01-02')`)).end === '2026-01-02' && await E(`shiftDateVal('2026-03-01/2026-03-05', 2)`) === '2026-03-03/2026-03-07', 'dateRangeOf/withDateRange/shiftDateVal share the string shape')
    await setView('A', 'vt'); const tlBars = await ev(() => document.querySelectorAll('.db[data-db="A"] .tl-barx').length)
    await E(`commit(() => setPropVal(pageById('r3'), ${P('dt')}, ymd(new Date()) + '/' + addDays(ymd(new Date()), 1)))`)
    await setView('A', 'vc'); const calEv = await ev(() => document.querySelectorAll('.db[data-db="A"] .db-cal [data-row="r3"]').length)
    await E(`commit(() => setPropVal(pageById('r3'), ${P('dt')}, '2026-04-01/2026-04-03'))`)
    ok(tlBars >= 1 && calEv >= 1, 'timeline + calendar render rows with ranges', [tlBars, calEv])
    ok(await E(`csvKeyOfRow(pageById('r1'), ${P('dt')})`) === await E(`csvKeyOfRaw(${P('dt')}, '2026-03-01 → 2026-03-05')`), 'CSV merge key: date range row value == raw "s → e"', [await E(`csvKeyOfRow(pageById('r1'), ${P('dt')})`), await E(`csvKeyOfRaw(${P('dt')}, '2026-03-01 → 2026-03-05')`)])
    // 날짜 그룹 끌기: 기간 길이 유지
    const gv = await E(`groupValueFor(pageById('r1'), ${P('dt')}, { by: 'month' }, groupKeys(pageById('r3'), ${P('dt')}, { by: 'month' })[0], groupKeys(pageById('r1'), ${P('dt')}, { by: 'month' })[0])`)
    ok(typeof gv === 'string' && /^2026-04-\d\d\/2026-04-\d\d$/.test(gv) && (Date.parse(gv.split('/')[1]) - Date.parse(gv.split('/')[0])) / 864e5 === 4, 'group drag by month keeps range length', gv)
    // ---- 10/11. 그룹: 관계형(대상마다)·상태 그룹
    const rg = await J(`buildGroups(${P('rel')}, {}, dbRows(dbPageOf('A')), { none: true }).map((g) => [g.label || g.name || g.key, g.rows.map((r) => r.id).join('+')])`)
    ok(rg.some((g) => g[0].includes('알파') && g[1] === 'r1+r2') && rg.some((g) => g[0].includes('베타') && g[1] === 'r2') && rg.some((g) => g[1] === 'r3'), 'group by relation: one group per target row (+ none)', rg)
    const sg = await J(`buildGroups(${P('st')}, { by: 'group' }, dbRows(dbPageOf('A')), {}).map((g) => [g.key, g.rows.length])`)
    ok(sg.map((g) => g[0]).join() === 'g:todo,g:doing,g:done' && sg[1][1] === 2, 'group by status group', sg)
    await setView('A', 'vb')
    const bd = await ev(() => ({ cols: [...document.querySelectorAll('.db[data-db="A"] .db-col')].map((c) => c.dataset.col), heads: [...document.querySelectorAll('.db[data-db="A"] .db-col .db-col-h')].map((x) => x.textContent), pill: !!document.querySelector('.db[data-db="A"] .db-card .cp.t-status .pill') }))
    ok(bd.cols.filter(Boolean).join() === 'g:todo,g:doing,g:done' && bd.heads.length >= 3 && bd.heads.some((x) => x.includes('할 일')) && bd.heads.some((x) => x.includes('진행 중')) && bd.pill && true || false, 'board v2', bd)
    ok(bd.heads.length >= 3 && bd.pill, 'board by status group: 3 columns, card shows the status option', bd)
    await E(`dbCommit(() => groupDrop(dbPageOf('A'), viewOf('A', 'vb'), pageById('r1'), { g: 'g:done' }, { g: 'g:todo' }))`)
    ok((await pg('r1')).props.st === 'o4', 'board drop into status group sets first option of that group', (await pg('r1')).props)
    await E(`dbCommit(() => groupDrop(dbPageOf('A'), viewOf('A', 'vb'), pageById('r2'), { g: 'g:doing' }, { g: 'g:doing' }))`)
    ok((await pg('r2')).props.st === 'o2', 'drop into own status group keeps the option')
    // 읽기 전용 속성으로 묶인 그룹에 끌어도 쓰지 않는다
    await E(`dbCommit(() => groupDrop(dbPageOf('A'), { group: 'fx' }, pageById('r1'), { g: '999' }, { g: '2' }))`)
    const r1a = await pg('r1'); ok(!('fx' in r1a.props) && !('uid2' in r1a.props), 'group drag on formula group writes nothing', r1a.props)
    // 차트: 상태 그룹·관계형·파일
    const ck = await J(`[chartKeys(pageById('r2'), ${P('st')}, 'month', true), chartKeys(pageById('r2'), ${P('rel')}, 'month').length, chartKeys(pageById('r1'), ${P('fl')}, 'month').length, chartKeys(pageById('r3'), ${P('fc')}, 'month').length]`)
    ok(JSON.stringify(ck[0]).includes('진행 중') && ck[1] === 2 && ck[2] >= 1 && ck[3] === 1, 'chartKeys: status group, relation per target, files, checkbox formula', ck)
    await setView('A', 'vch'); ok(await ev(() => !!document.querySelector('.db[data-db="A"] svg')) , 'chart view renders (status group X)')
    // ---- 갤러리 미리보기: 페이지 커버 / 파일 속성 하나의 설정
    await setView('A', 'vg')
    const g1 = await ev(() => [...document.querySelectorAll('.db[data-db="A"] .db-gcard[data-row="r1"]')].map((c) => !!c.querySelector('.prev') && (!!c.querySelector('.prev img') || getComputedStyle(c.querySelector('.prev')).backgroundImage !== 'none' || c.querySelector('.prev').innerHTML.length > 0)))
    await E(`commit(() => { viewOf('A', 'vg').cover = 'fl' })`); await w(300)
    const g2 = await ev(() => { const c = document.querySelector('.db[data-db="A"] .db-gcard[data-row="r1"]'); return c ? !!c.querySelector('.prev img') : null })
    await E(`commit(() => { viewOf('A', 'vg').cover = 'none' })`); await w(300)
    const g3 = await ev(() => document.querySelectorAll('.db[data-db="A"] .db-gcard .prev').length)
    ok(g1[0] === true && g2 === true && g3 === 0, 'gallery preview: page cover (default) / files prop / none', [g1, g2, g3])
    // ---- 10. 값 안전: valText / isEmptyVal / renderValue, 관계 칩 → 옆 창
    ok(await E(`valText(pageById('r2'), ${P('rel')})`) === '알파, 베타' && await E(`valText(pageById('r1'), ${P('fl')})`) === 'doc.pdf, pic.png' && await E(`isEmptyVal(pageById('r3'), ${P('rel')})`) && await E(`isEmptyVal(pageById('r3'), ${P('fl')})`) && await E(`valText(pageById('r1'), ${P('uid')})`) === 'T-1', 'valText/isEmptyVal for relation·files·unique id')
    await setView('A', 'v1')
    await page.click('.db[data-db="A"] .db-tr[data-row="r2"] a.db-rel'); await w(400)
    const pk = await ev(() => ({ peek: !!document.querySelector('.peek'), title: (document.querySelector('.peek [data-edit="title"], .peek .title') || {}).textContent, hash: location.hash }))
    ok(pk.peek && /알파/.test(pk.title || '') && pk.hash === '#p/A', 'relation chip click opens the row in peek (page stays)', pk)
    await E('closePeek()'); await w(300)
    // DB 버튼: 값 바꾸기 / 페이지 열기(옆 창)
    await page.click('.db[data-db="A"] .db-tr[data-row="r2"] .db-td[data-prop="bt"] button'); await w(300)
    ok((await pg('r2')).props.st === 'o4', 'DB button sets value')
    await page.click('.db[data-db="A"] .db-tr[data-row="r3"] .db-td[data-prop="bo"] button'); await w(400)
    ok(await ev(() => !!document.querySelector('.peek')) && await E('PEEK && PEEK.hostId') === 'A' && await E('PEEK.rowId') === 'r3', 'DB button "open" opens peek')
    await E('closePeek()'); await w(300)
    // ---- 8. 행 만들기 경로 → afterRowInsert (ID 번호·관계 짝), 템플릿 제외
    await E(`addRow('A', 'v1', {})`); await w(200)
    let rows = await J(`dbRows(dbPageOf('A')).map((r) => [r.id, r.props.uid])`)
    ok(rows.length === 4 && rows[3][1] === 4, 'addRow: next unique id (template number ignored)', rows)
    await E(`addRow('A', 'v1', { tpl: 'tp' })`); await w(200)
    rows = await J(`dbRows(dbPageOf('A')).map((r) => [r.id, r.props.uid, r.props.n, (r.props.rel || []).join(), r.blocks.length, (r.props.fl || []).length])`)
    const nr = rows[4]
    ok(nr[1] === 5 && nr[2] === 9 && nr[3] === 'p2' && nr[4] === 1 && nr[5] === 1 && (await pg('p2')).props.back.includes(nr[0]), 'template apply: values copied, own unique id, relation pair written on the other side, files copied', [rows, (await pg('p2')).props])
    ok(!(await pg('p2')).props.back.includes('tp') && !(await J(`relRows(pageById('p2'), propById(dbPageOf('P'), 'back')).map((r) => r.id)`)).includes('tp') && await E(`String(propVal(pageById('tp'), ${P('uid')}) ?? '')`) === '', 'template row: not a relation target, no id', (await pg('p2')).props)
    await E(`duplicateRow('r1')`); await w(200)
    rows = await J(`dbRows(dbPageOf('A')).map((r) => [r.id, r.props.uid, (r.props.rel || []).join()])`)
    const dup = rows.find((r) => r[1] === 6)
    ok(dup && dup[2] === 'p1' && (await pg('p1')).props.back.includes(dup[0]), 'duplicateRow: new id number + pair updated', [rows, (await pg('p1')).props])
    // 폼: 읽기 전용 속성은 질문이 아니다, 관계형·파일·기간 위젯, 제출 → afterRowInsert
    const fq = await J(`formCfg(dbPageOf('A'), viewOf('A', 'vf')).fields.map((q) => q.prop)`)
    ok(!fq.some((x) => ['fx', 'fd', 'fc', 'ru', 'bt', 'bo', 'uid'].includes(x)) && fq.includes('rel') && fq.includes('fl') && fq.includes('dt'), 'form questions exclude read-only types, include relation/files/date', fq)
    await setView('A', 'vf'); await w(200)
    const fw = await ev(() => ({ rel: !!document.querySelector('.db[data-db="A"] .fm-rel'), files: !!document.querySelector('.db[data-db="A"] .fm-files'), range: !!document.querySelector('.db[data-db="A"] .fm-range') }))
    ok(fw.rel && fw.files && fw.range, 'form widgets for relation/files/date range render', fw)
    await E(`(() => { const st = formState('A', 'vf'); st.vals = { title: '폼행', dt: '2026-05-01/2026-05-03', rel: ['p1'], fl: [{ name: 'x.png', src: 'https://example.com/x.png' }] }; submitForm('A', 'vf') })()`); await w(300)
    const fr = (await doc()).pages.find((p) => p.title === '폼행')
    ok(fr && fr.props.dt === '2026-05-01/2026-05-03' && fr.props.rel.join() === 'p1' && fr.props.fl.length === 1 && fr.props.uid === 7 && (await pg('p1')).props.back.includes(fr.id), 'form submit: range/relation/files stored, id assigned, pair written', fr && fr.props)
    // 일괄 편집 목록·CSV 합치기 대상에 읽기 전용이 없다
    ok(!(await J(`dbPageOf('A').db.props.filter(editableProp).map((p) => p.type)`)).some((t) => ['formula', 'rollup', 'button', 'unique_id'].includes(t)), 'bulk edit / CSV merge targets exclude read-only types')
    await E(`commit(() => { for (const id of ['fx', 'ru', 'uid', 'bt']) setPropVal(pageById('r1'), ${'propById(dbPageOf("A"), id)'}, 123) })`)
    const r1b = (await pg('r1')).props; ok(!('fx' in r1b) && !('ru' in r1b) && !('bt' in r1b) && r1b.uid === 1, 'setPropVal never writes read-only types', r1b)
    // ---- 삭제 경로 → purgeRelations
    await E(`(DBSEL.db = 'A', DBSEL.ids = new Set(['${dup[0]}', '${nr[0]}']), deleteSelRows())`); await w(300)
    const shown = (id) => J(`relIds(pageById('${id}'), propById(dbPageOf('P'), 'back'))`)
    ok(!(await shown('p1')).includes(dup[0]) && !(await shown('p2')).includes(nr[0]) && (await pg('p1')).props.back.includes(dup[0]), 'bulk delete → trash: links hidden on the other side, raw value kept for restore', [(await pg('p1')).props, (await pg('p2')).props])
    await E(`deleteRow('${fr.id}')`); await w(200)
    ok(!(await shown('p1')).includes(fr.id), 'deleteRow → trash: link hidden')
    await ev(() => offidia.trash.empty()); await w(300)
    ok(!(await pg('p1')).props.back.includes(dup[0]) && !(await pg('p1')).props.back.includes(fr.id) && !((await pg('p2')).props.back || []).includes(nr[0]), 'emptying the trash purges relation ids', [(await pg('p1')).props, (await pg('p2')).props])
    // ---- 12. 속성 삭제·이름 바꾸기: 링크된 보기·수식
    await E(`commit(() => renameProp(dbPageOf('A'), ${P('n')}, '수량'))`)
    ok((await pg('A')).db.props.find((p) => p.id === 'fx').expr.includes('prop("수량")') && await E(`valNum(pageById('r3'), ${P('fx')})`) === 10, 'renameProp rewrites formula prop("이름")', (await pg('A')).db.props.find((p) => p.id === 'fx'))
    await E(`deleteProp('A', 'fl')`); await w(300)
    const lv2 = (await pg('home')).blocks.find((b) => b.id === 'b2').views[1]
    ok(!('cover' in lv2) && !(await pg('r1')).props.fl && !((await pg('tp')).props || {}).fl, 'deleteProp: linked view cover cleared, values removed (rows + templates)', [lv2, (await pg('tp')).props])
    await page.keyboard.press('Control+z'); await w(300)
    await E(`deleteProp('A', 'fx')`); await w(300)
    const lv1 = (await pg('home')).blocks.find((b) => b.id === 'b2').views[0]
    ok(lv1.filters.length === 0 && !(lv1.calc && lv1.calc.fx), 'deleteProp: linked view filter + calc on that prop dropped', lv1)
    await page.keyboard.press('Control+z'); await w(300)
    // 수식의 결과 유형이 바뀌면 링크된 보기의 필터도 맞춘다
    await E(`commit(() => { ${P('fx')}.expr = 'concat("a", "b")'; fixViewsOf(dbPageOf('A')) })`)
    const lv1b = (await pg('home')).blocks.find((b) => b.id === 'b2').views[0]
    ok(!lv1b.filters.some((f) => f.op === 'gt') && !(lv1b.calc && lv1b.calc.fx === 'sum'), 'formula result type change fixes linked view filter/calc', lv1b)
    await page.keyboard.press('Control+z'); await w(300)
    // 관계형 삭제 → 짝 속성도
    await E(`deleteProp('A', 'rel')`); await w(300)
    const Pp = (await pg('P')).db.props
    ok(!Pp.some((p) => p.id === 'back' && p.pair) , 'deleteProp(relation): pair on the other DB is removed or unpaired', Pp)
    await page.keyboard.press('Control+z'); await w(300)
    // ---- 잠금
    await goTo('L')
    await page.click('.db[data-db="L"] .db-tr[data-row="l1"] .db-td[data-prop="bt"] button'); await w(300)
    ok((await pg('l1')).props.ck === true, 'DB button works in a locked DB (edit mode)')
    await E(`openPropMenu('L', 'lr', document.querySelector('.db[data-db="L"] .db-th[data-prop="lr"]'), 'lv')`); await w(200)
    const lockedPop = await ev(() => !!document.querySelector('.ppop'))
    await E(`openPropMenu('A', 'rel', document.body, 'v1')`); await w(200)
    const openPop2 = await ev(() => !!document.querySelector('.ppop'))
    await E('closePop()')
    ok(!lockedPop && openPop2, 'locked DB: property settings (incl. relation/rollup/formula/button settings) do not open', [lockedPop, openPop2])
    await ev(() => offidia.setMode('view')); await w(200)
    await E(`commit(() => { delete pageById('l1').props.ck })`)
    await E(`runDbButton('L', 'l1', 'bt')`); await w(200)
    ok(!(await pg('l1')).props.ck, 'view mode: DB button that changes values is blocked')
    await ev(() => offidia.setMode('edit')); await w(200)
    // ---- 13. 내보내기·가져오기
    await goTo('A')
    const csv = await E(`csvOf('A', 'v1')`), csvAll = await E(`exportCsvAll(dbPageOf('A'))`)
    ok(csv.includes('2026-03-01 → 2026-03-05') && csv.includes('"알파, 베타"') && csv.includes('T-1') && !csv.split('\r\n')[0].includes('완료하기') && csvAll.includes('2026-03-01 → 2026-03-05') && !csvAll.split('\r\n')[0].includes('완료하기') && csvAll.includes('doc.pdf'), 'CSV export: range, relation titles, unique id, files; no button column', [csv.slice(0, 400), csvAll.slice(0, 300)])
    const xh = await E(`exportPageHtml(dbPageOf('A'), { images: true, link: (id) => '#x-' + id })`)
    ok(xh.includes('href="#x-p1"') && xh.includes('data:application/pdf') && !xh.includes('완료하기') && !xh.includes('[object'), 'HTML export of DB: relation links, file-prop asset embedded, no button column', xh.slice(0, 600))
    const xr = await E(`exportPageHtml(pageById('r1'), { images: true, link: () => null })`)
    ok(xr.includes('doc.pdf') && xr.includes('T-1') && !xr.includes('[object'), 'HTML export of a row: properties incl. files/id', xr.slice(0, 500))
    const zip = await J(`exportBuild({ format: 'md', scope: 'subtree', images: true, csv: false }).map((f) => [f.name, typeof f.data === 'string' ? f.data.slice(0, 600) : 'bin'])`)
    ok(zip.some((f) => f[1] === 'bin' && /\.pdf$/.test(f[0])) && zip.some((f) => typeof f[1] === 'string' && /\[doc\.pdf\]\(/.test(f[1])), 'MD export zip includes file-property asset and links it', zip.map((f) => f[0]))
    // importMergeDoc: 관계 id·대상 DB·자산 키 재매핑
    const imp = await J(`(() => { const src = JSON.parse(JSON.stringify(S.doc)); const before = Object.keys(S.doc.assets).length; const out = importMergeDoc(normalizeDoc(src), null); return { pages: out.map((p) => ({ id: p.id, title: p.title, parent: p.parent, props: p.props, db: p.db && p.db.props.filter((x) => x.type === 'relation').map((x) => [x.id, x.db, x.pair]) })), assets: Object.keys(S.doc.assets).length - before } })()`)
    const iA = imp.pages.find((p) => p.title === '작업'), iP = imp.pages.find((p) => p.title === '프로젝트'), ir1 = imp.pages.find((p) => p.title === '하나'), ip1 = imp.pages.find((p) => p.title === '알파')
    ok(iA.id !== 'A' && iA.db[0][1] === iP.id && iP.db[0][1] === iA.id && ir1.parent === iA.id && ir1.props.rel.join() === ip1.id && ip1.props.back.includes(ir1.id) && ir1.props.fl.every((f) => f.src.startsWith('asset:')), 'importMergeDoc: relation target DB + row ids remapped; file assets resolved', [iA, iP, ir1, ip1, imp.assets])
    // 직렬화 왕복
    ok(await ev(() => { const a = offidia.serialize(); const before = JSON.stringify(offidia.doc().pages); offidia.loadDoc(a); return before === JSON.stringify(offidia.doc().pages) }), 'serialize → loadDoc roundtrip identical')
  } catch (e) { H.bump(); console.log('EXC ' + (e.stack || e.message).slice(0, 900)) }
  ok(errs.length === 0, 'no console errors', errs.slice(0, 6))
  console.log(H.fails() ? `FAILS ${H.fails()}` : 'ALL OK')
  await br.close(); process.exit(0)
})()
