// db-subitems / db-dependencies 공통: 작업 DB 문서와, 앱 스코프에서 함수를 돌리는 ev() 등 조작 도우미.
'use strict'
const H = require('./harness')
const ok = H.ok
const ST = [{ id: 'o1', name: '할 일', color: 'default', group: 'todo' }, { id: 'o2', name: '진행', color: 'blue', group: 'doing' }, { id: 'o3', name: '완료', color: 'green', group: 'done' }]
const mkDoc = () => ({ format: 'offidia/notes', version: 1, docId: 'test-doc', title: 'T', home: 'pH', pages: [
  { id: 'pH', title: 'Host', icon: '', parent: null, blocks: [{ id: 'b1', type: 'p', html: 'hello' }, { id: 'b2', type: 'database', db: 'pD' }] },
  { id: 'pD', title: 'Tasks', icon: '', parent: 'pH', blocks: [], db: {
    props: [{ id: 'title', name: '이름', type: 'title' }, { id: 'st', name: '상태', type: 'status', options: ST }, { id: 'dt', name: '날짜', type: 'date' }, { id: 'num', name: '점수', type: 'number' }],
    views: [{ id: 'v1', name: '표', type: 'table' }, { id: 'v2', name: '목록', type: 'list' }, { id: 'v3', name: '보드', type: 'board', group: 'st' }, { id: 'v4', name: '타임라인', type: 'timeline', date: 'dt', timeline: { unit: 'day', cols: [] } }, { id: 'v5', name: '갤러리', type: 'gallery' }] } },
  { id: 'r1', title: 'A', icon: '', parent: 'pD', blocks: [], props: { st: 'o1', dt: '2026-12-01/2026-12-03', num: 1 } },
  { id: 'r2', title: 'B', icon: '', parent: 'pD', blocks: [], props: { st: 'o2', dt: '2026-12-04/2026-12-05', num: 2 } },
  { id: 'r3', title: 'C', icon: '', parent: 'pD', blocks: [], props: { st: 'o3', dt: '2026-12-07', num: 3 } },
  { id: 'r4', title: 'D', icon: '', parent: 'pD', blocks: [], props: { st: 'o1', dt: '2026-12-08/2026-12-09', num: 4 } },
  { id: 'r5', title: 'E', icon: '', parent: 'pD', blocks: [], props: { st: 'o1', dt: '2026-12-10', num: 5 } },
  { id: 'r6', title: 'F', icon: '', parent: 'pD', blocks: [], props: { num: 6 } },
] })
async function boot() {
  const { browser: br, page, errs } = await H.open({ kind: 'empty+hook', name: 'test.html', viewport: { width: 1500, height: 1000 }, timeout: 5000, ignore: null })
  const ev = (f, a) => page.evaluate(([src, x]) => window.__x('(' + src + ')')(x), [f.toString(), a])
  const load = async (doc, hash = '#p/pD') => {
    ok(await ev((d) => offidia.loadDoc(JSON.stringify(d)), doc), 'loadDoc')
    await ev((hh) => { location.hash = hh }, hash); await page.waitForTimeout(150)
    await ev(() => offidia.setMode('edit')); await page.waitForTimeout(100)
  }
  const doc = () => ev(() => offidia.doc())
  const db = async () => (await doc()).pages.find((p) => p.id === 'pD').db
  const row = async (id) => (await doc()).pages.find((p) => p.id === id)
  const view = (id) => ev(async (v) => { DBUI.view.set('pD', v); refreshDb('pD') }, id).then(() => page.waitForTimeout(120))
  const center = async (sel) => { const b = await page.locator(sel).first().boundingBox(); return b && { x: b.x + b.width / 2, y: b.y + b.height / 2, b } }
  const drag = async (from, to, steps = 8) => {
    await page.mouse.move(from.x, from.y); await page.mouse.down()
    await page.mouse.move(from.x + 3, from.y + 8, { steps: 2 })
    await page.mouse.move(to.x, to.y, { steps }); await page.waitForTimeout(60)
    await page.mouse.up(); await page.waitForTimeout(200)
  }
  const done = async () => { ok(!errs.length, 'no console errors', errs.slice(0, 5)); await br.close(); process.exit(H.fails() ? 1 : 0) }
  return { br, page, ev, load, doc, db, row, view, center, drag, done, errs }
}
module.exports = { H, ok, mkDoc, boot }
