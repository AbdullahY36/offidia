// db-prop-cleanup / db-subopen-dup-deps / db-lock-view-mode / db-peek-host / db-scroll-keep 공통:
// 모든 속성 유형 × 모든 보기를 담은 문서(full), 행이 많은 문서(big), 앱 스코프에서 식을 돌리는 E()/J() 등 조작 도우미.
'use strict'
const H = require('./harness')
const ok = H.ok
const info = (m, x) => console.log('INFO ' + m + ' ' + JSON.stringify(x === undefined ? '' : x))
const ST = [{ id: 'o1', name: '할 일', color: 'default', group: 'todo' }, { id: 'o2', name: '진행', color: 'blue', group: 'doing' }, { id: 'o3', name: '완료', color: 'green', group: 'done' }]
const TAGS = [{ id: 't1', name: '빨강', color: 'red' }, { id: 't2', name: '파랑', color: 'blue' }, { id: 't3', name: '초록', color: 'green' }]
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mNk+M9Qz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC'
const R = (id, title, props, extra = {}) => ({ id, title, icon: '', parent: 'D', blocks: [{ id: 'bb' + id, type: 'p', html: 'body of ' + title }], props, ...extra })
// 시험 문서: 모든 속성 유형 × 모든 보기
const full = () => ({ format: 'offidia/notes', version: 1, docId: 'qa3', title: 'T', home: 'H', assets: { img1: PNG },
  pages: [
    { id: 'H', title: 'Host', icon: '', parent: null, blocks: [{ id: 'b1', type: 'p', html: 'hello' }, { id: 'b2', type: 'database', db: 'D' }, { id: 'b3', type: 'p', html: 'after' }] },
    { id: 'D', title: 'Tasks', icon: '', parent: 'H', blocks: [], db: {
      subitems: { parent: 'pp', children: 'cp' }, deps: { blockedBy: 'bp', blocking: 'sp', shift: 'overlap', weekends: false },
      props: [{ id: 'title', name: '이름', type: 'title' }, { id: 'st', name: '상태', type: 'status', options: ST }, { id: 'dt', name: '날짜', type: 'date' }, { id: 'num', name: '점수', type: 'number' },
        { id: 'tag', name: '태그', type: 'multi_select', options: TAGS }, { id: 'sel', name: '선택', type: 'select', options: TAGS.map((o) => ({ ...o, id: 's' + o.id })) }, { id: 'ck', name: '체크', type: 'checkbox' },
        { id: 'fx', name: '수식', type: 'formula', expr: 'prop("점수") * 2' }, { id: 'fxd', name: '수식날짜', type: 'formula', expr: 'dateAdd(prop("날짜"), 1, "days")' }, { id: 'fxt', name: '수식글', type: 'formula', expr: 'prop("이름") + "!"' },
        { id: 'rel', name: '관계', type: 'relation', db: 'P', pair: 'back' }, { id: 'ru', name: '롤업', type: 'rollup', rel: 'rel', target: 'pn', calc: 'sum' }, { id: 'rus', name: '롤업표시', type: 'rollup', rel: 'rel', target: 'title', calc: 'show' },
        { id: 'fl', name: '파일', type: 'files' }, { id: 'btn', name: '버튼', type: 'button', label: '완료 처리', action: { kind: 'set', sets: [{ prop: 'st', value: 'o3' }], url: '' } }, { id: 'uid', name: 'ID', type: 'unique_id', prefix: 'T', next: 7 },
        { id: 'url', name: 'URL', type: 'url' }, { id: 'ct', name: '생성', type: 'created_time' },
        { id: 'pp', name: '상위 항목', type: 'relation', db: 'D', pair: 'cp' }, { id: 'cp', name: '하위 항목', type: 'relation', db: 'D', pair: 'pp' },
        { id: 'bp', name: '선행 항목', type: 'relation', db: 'D', pair: 'sp' }, { id: 'sp', name: '후행 항목', type: 'relation', db: 'D', pair: 'bp' }],
      views: [{ id: 'v1', name: '표', type: 'table', subOpen: ['r1'] }, { id: 'v2', name: '보드', type: 'board', group: 'st' }, { id: 'v3', name: '갤러리', type: 'gallery', cover: 'fl' }, { id: 'v4', name: '목록', type: 'list' },
        { id: 'v5', name: '캘린더', type: 'calendar', date: 'dt' }, { id: 'v6', name: '타임라인', type: 'timeline', date: 'dt', timeline: { unit: 'day', cols: ['st', 'fx', 'btn'] } },
        { id: 'v7', name: '차트', type: 'chart', chart: { kind: 'bar', x: 'st', y: 'num', agg: 'sum', group: 'sel' } }, { id: 'v8', name: '양식', type: 'form' },
        { id: 'v9', name: '그룹표', type: 'table', group: 'st', calc: { num: 'sum' } }] } },
    R('r1', 'A 부모', { st: 'o1', dt: '2026-12-01/2026-12-03', num: 1, tag: ['t1', 't2'], sel: 'st1', ck: true, rel: ['q1', 'q2'], fl: [{ name: 'pic.png', src: 'asset:img1', type: 'image/png', size: 90 }, { name: 'doc.pdf', src: 'https://example.com/doc.pdf' }], uid: 1, url: 'https://example.com', cp: ['r2', 'r3'], sp: ['r4'] }),
    R('r2', 'B 자식', { st: 'o2', dt: '2026-12-04/2026-12-05', num: 2, tag: ['t3'], uid: 2, pp: ['r1'] }),
    R('r3', 'C 자식', { st: 'o3', dt: '2026-12-07', num: 3, uid: 3, pp: ['r1'], ck: true }),
    R('r4', 'D', { st: 'o1', dt: '2026-12-08/2026-12-09', num: 4, uid: 4, bp: ['r1'], sp: ['r5'], sel: 'st2' }),
    R('r5', 'E', { st: 'o1', dt: '2026-12-10', num: 5, uid: 5, bp: ['r4'], rel: ['q2'] }),
    R('r6', '', { num: 6, uid: 6 }),
    { id: 'P', title: 'Projects', icon: '', parent: null, blocks: [], db: { props: [{ id: 'title', name: '이름', type: 'title' }, { id: 'pn', name: '예산', type: 'number' }, { id: 'back', name: 'Tasks', type: 'relation', db: 'D', pair: 'rel' }], views: [{ id: 'pv1', name: '표', type: 'table' }] } },
    { id: 'q1', title: 'P1', icon: '', parent: 'P', blocks: [], props: { pn: 10, back: ['r1'] } },
    { id: 'q2', title: 'P2', icon: '', parent: 'P', blocks: [], props: { pn: 20, back: ['r1', 'r5'] } },
    { id: 'L', title: 'Linked', icon: '', parent: null, blocks: [{ id: 'lb', type: 'database', db: 'D', views: [
      { id: 'lv1', name: '링크 표', type: 'table', subOpen: ['r1'], sorts: [{ prop: 'num', desc: true }], filters: [{ prop: 'num', op: 'gt', value: 0 }, { group: 'or', items: [{ prop: 'num', op: 'lt', value: 100 }, { prop: 'st', op: 'is', value: 'o1' }] }], group: 'sel', subGroup: 'st', calc: { num: 'sum' }, colCalc: { prop: 'num', fn: 'sum' }, order: ['title', 'num', 'st'] },
      { id: 'lv2', name: '링크 차트', type: 'chart', chart: { kind: 'bar', x: 'st', y: 'num', group: 'sel' } },
      { id: 'lv3', name: '링크 타임라인', type: 'timeline', date: 'dt', timeline: { unit: 'day', cols: ['num'], end: 'dt2' } },
      { id: 'lv4', name: '링크 양식', type: 'form', form: { title: 'F', fields: [{ prop: 'title', required: true }, { prop: 'num' }, { prop: 'st' }] } },
      { id: 'lv5', name: '링크 갤러리', type: 'gallery', cover: 'fl' }] }] },
  ] })
// 행 N개: 10개마다 부모(자식 3), 20개 단위 종속성 사슬
const big = (N) => {
const pages = [
  { id: 'H', title: 'Host', icon: '', parent: null, blocks: [{ id: 'b1', type: 'p', html: 'hello world' }, { id: 'b2', type: 'p', html: 'two' }] },
  { id: 'D', title: 'Big', icon: '', parent: 'H', blocks: [], db: {
    subitems: { parent: 'pp', children: 'cp' }, deps: { blockedBy: 'bp', blocking: 'sp', shift: 'overlap', weekends: false },
    props: [{ id: 'title', name: '이름', type: 'title' }, { id: 'st', name: '상태', type: 'status', options: ST }, { id: 'dt', name: '날짜', type: 'date' }, { id: 'num', name: '점수', type: 'number' },
      { id: 'fx', name: '수식', type: 'formula', expr: 'prop("점수") * 2 + length(prop("이름"))' },
      { id: 'pp', name: '상위 항목', type: 'relation', db: 'D', pair: 'cp' }, { id: 'cp', name: '하위 항목', type: 'relation', db: 'D', pair: 'pp' },
      { id: 'bp', name: '선행 항목', type: 'relation', db: 'D', pair: 'sp' }, { id: 'sp', name: '후행 항목', type: 'relation', db: 'D', pair: 'bp' },
      { id: 'ru', name: '롤업', type: 'rollup', rel: 'cp', target: 'num', calc: 'sum' }],
    views: [{ id: 'v1', name: '표', type: 'table' }, { id: 'v2', name: '보드', type: 'board', group: 'st' }, { id: 'v3', name: '타임라인', type: 'timeline', date: 'dt', timeline: { unit: 'month', cols: [] } },
      { id: 'v4', name: '정렬필터', type: 'table', sorts: [{ prop: 'fx', desc: true }], filters: [{ prop: 'num', op: 'gt', value: 100 }] }, { id: 'v5', name: '그룹표', type: 'table', group: 'st' }, { id: 'v6', name: '목록', type: 'list' }] } },
]
const d0 = Date.UTC(2026, 0, 1)
const ds = (n) => new Date(d0 + n * 864e5).toISOString().slice(0, 10)
for (let i = 0; i < N; i++) {
  const props = { st: ST[i % 3].id, dt: ds(i % 400) + '/' + ds(i % 400 + 2), num: i }
  // 10개마다 부모, 나머지는 그 자식 일부. 종속성 사슬: i → i+1 (20개 단위)
  if (i % 10 === 0) props.cp = [1, 2, 3].filter((k) => i + k < N).map((k) => 'r' + (i + k)); else if (i % 10 <= 3) props.pp = ['r' + (i - i % 10)]
  if (i % 20 >= 5 && i % 20 < 19 && i + 1 < N) props.sp = ['r' + (i + 1)]
  if (i % 20 > 5 && i % 20 <= 19) props.bp = ['r' + (i - 1)]
  pages.push({ id: 'r' + i, title: 'Row ' + i, icon: '', parent: 'D', blocks: [], props })
}
const DOC = { format: 'offidia/notes', version: 1, docId: 'perf', title: 'T', home: 'H', pages }
return DOC
}
async function boot({ w = 1500, h = 1000 } = {}) {
  const { browser: br, page, errs } = await H.open({ kind: 'empty+hook', name: 'test.html', viewport: { width: w, height: h }, timeout: 6000, ignore: /Failed to load resource|net::ERR|favicon|CORS/i })
  const E = (s) => page.evaluate((x) => window.__ev(x), s)
  const J = async (s) => JSON.parse(await E(`JSON.stringify((${s}) ?? null)`))
  const w8 = (ms = 200) => page.waitForTimeout(ms)
  const load = async (doc, hash, mode = 'edit') => {
    ok(await page.evaluate((d) => offidia.loadDoc(JSON.stringify(d)), doc), 'loadDoc')
    await page.evaluate((hh) => { location.hash = hh }, hash || '#p/' + doc.home); await w8(150)
    await page.evaluate((m) => offidia.setMode(m), mode); await w8(150)
  }
  const doc = () => page.evaluate(() => offidia.doc())
  const pg = async (id) => (await doc()).pages.find((p) => p.id === id)
  const center = async (sel) => { const b = await page.locator(sel).first().boundingBox(); return b && { x: b.x + b.width / 2, y: b.y + b.height / 2, b } }
  const drag = async (from, to, steps = 8) => {
    await page.mouse.move(from.x, from.y); await page.mouse.down()
    await page.mouse.move(from.x + 3, from.y + 8, { steps: 2 })
    await page.mouse.move(to.x, to.y, { steps }); await w8(60)
    await page.mouse.up(); await w8(200)
  }
  const done = async () => { ok(!errs.length, 'no console errors', errs.slice(0, 6)); await br.close(); process.exit(H.fails() ? 1 : 0) }
  return { br, page, E, J, w8, load, doc, pg, center, drag, done, errs }
}
module.exports = { H, ok, info, full, big, boot }
