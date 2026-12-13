// 사이드바: 데이터베이스를 펼치면 행 대신 보기가 나온다(노션처럼). 보기 줄을 누르면 그 보기로 열리고, 탭을 바꾸면 표시가 따라간다
const H = require('./lib/harness'), { chromium, ok } = H
H.prep({ 'test-sbv.html': 'empty' })
const URL = H.url('test-sbv.html')
const errs = []
;(async () => {
  const br = await chromium.launch()
  const ctx = await br.newContext({ viewport: { width: 1300, height: 900 }, colorScheme: 'light' })
  await ctx.addInitScript(() => { delete window.showOpenFilePicker; try { delete Window.prototype.showOpenFilePicker } catch {} })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message))
  page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()) })
  await page.goto(URL)
  const ev = (f, a) => page.evaluate(f, a)
  const cur = () => ev(() => decodeURIComponent(location.hash.slice(3)))
  const tree = () => ev(() => [...document.querySelectorAll('.tree .tnode')].map((n) => ({ id: n.dataset.id || '', view: n.dataset.view || '', db: n.dataset.db || '',
    on: n.classList.contains('on'), d: Number(n.style.getPropertyValue('--d')), t: n.querySelector('.tt').textContent, tw: !!n.querySelector('.tw svg') })))
  const views = async () => (await tree()).filter((n) => n.view)
  const onTab = () => ev(() => { const t = document.querySelector('.page .db .db-tab.on'); return t ? t.dataset.view : '' })
  await ev(() => offidia.setMode('edit'))
  await page.waitForFunction(() => offidia.status().mode === 'edit')

  // 데이터베이스(읽을 책: 표 · 보드 · 캘린더)로 가면 조상이 펼쳐지고, 데이터베이스 줄에 펼침 단추가 생긴다. 아직 접혀 있어 보기 줄은 없다
  await ev(() => { location.hash = '#p/p-books' }); await page.waitForTimeout(100)
  let t = await tree(), books = t.find((n) => n.id === 'p-books')
  ok(!!books && books.tw, 'database row has an expand chevron', JSON.stringify(books))
  ok(books.on, 'database row is current while folded')
  ok((await views()).length === 0, 'views hidden while folded')
  ok(!t.some((n) => n.id === 'p-book1'), 'rows stay out of the tree')

  // 펼치면 보기 3개가 한 단계 안쪽에 나온다. 지금 보기(첫 보기) 줄이 켜지고 데이터베이스 줄은 꺼진다
  await page.click('.tree .tnode[data-id="p-books"] .tw')
  t = await tree(); books = t.find((n) => n.id === 'p-books')
  let vs = await views()
  ok(vs.map((n) => n.t).join() === '표,보드,캘린더', 'views listed under the database', vs.map((n) => n.t).join())
  ok(vs.every((n) => n.db === 'p-books' && n.d === books.d + 1 && !n.id && !n.tw), 'view rows are one level in, no page id', JSON.stringify(vs))
  ok(t.findIndex((n) => n.id === 'p-books') + 1 === t.findIndex((n) => n.view === 'v-table'), 'views follow the database row')
  ok(vs.filter((n) => n.on).map((n) => n.view).join() === 'v-table' && !books.on, 'current view marked, database row not', JSON.stringify(t.filter((n) => n.on)))
  ok(await ev(() => { const d = document.querySelector('.tree .tview .tv-dot'); const r = d && d.getBoundingClientRect(); return !!r && r.width > 0 && r.width <= 6 }), 'view row shows a small dot')

  // 보기 줄을 누르면 같은 페이지에서 그 탭으로 바뀌고 표시도 옮겨 간다
  await page.click('.tree .tview[data-view="v-board"]')
  ok(await cur() === 'p-books', 'stays on the database')
  ok(await onTab() === 'v-board', 'board tab opened from the sidebar', await onTab())
  vs = await views()
  ok(vs.filter((n) => n.on).map((n) => n.view).join() === 'v-board', 'board row marked', JSON.stringify(vs))
  // 페이지에서 탭을 바꾸면 사이드바 표시가 따라간다
  await page.click('.page .db .db-tab[data-view="v-cal"]')
  ok(await onTab() === 'v-cal', 'calendar tab clicked in the page')
  vs = await views()
  ok(vs.filter((n) => n.on).map((n) => n.view).join() === 'v-cal', 'sidebar follows the tab change', JSON.stringify(vs))

  // 다른 페이지에 있을 때: 보기 줄은 꺼져 있고, 누르면 그 데이터베이스를 그 보기로 연다
  await page.click('.tree .tnode[data-id="p-demo"]')
  ok(await cur() === 'p-demo', 'went to another page')
  ok((await views()).every((n) => !n.on), 'no view marked on another page')
  await page.click('.tree .tview[data-view="v-board"]')
  ok(await cur() === 'p-books', 'view row navigates to the database')
  ok(await onTab() === 'v-board', 'database opens on that view', await onTab())
  ok((await views()).filter((n) => n.on).map((n) => n.view).join() === 'v-board', 'that view row marked')

  // 행 페이지를 보는 동안에는 (예전처럼) 데이터베이스 줄이 켜진다
  await ev(() => { location.hash = '#p/p-book1' }); await page.waitForTimeout(100)
  t = await tree()
  ok(t.find((n) => n.id === 'p-books').on && t.filter((n) => n.view).every((n) => !n.on), 'row page marks the database row', JSON.stringify(t.filter((n) => n.on)))
  await ev(() => { location.hash = '#p/p-books' }); await page.waitForTimeout(100)

  // 보기 줄은 페이지가 아니라 끌리지 않는다(문서가 바뀌지 않는다)
  const before = await ev(() => JSON.stringify(offidia.doc().pages.map((p) => [p.id, p.parent])))
  const vb = await page.locator('.tree .tview[data-view="v-cal"]').boundingBox(), db = await page.locator('.tree .tnode[data-id="p-demo"]').boundingBox()
  await page.mouse.move(vb.x + 60, vb.y + 15); await page.mouse.down()
  await page.mouse.move(vb.x + 60, vb.y + 30, { steps: 3 })
  ok(await ev(() => !document.querySelector('.tree-ghost') && !document.body.classList.contains('block-dragging')), 'dragging a view row does not start a page drag')
  await page.mouse.move(db.x + 60, db.y + 15, { steps: 4 }); await page.mouse.up()
  ok(await ev(() => JSON.stringify(offidia.doc().pages.map((p) => [p.id, p.parent]))) === before, 'document unchanged after dragging a view row')
  // 페이지를 끌어 보기 줄 위에 놓아도 아무 일도 없다
  const pd = await page.locator('.tree .tnode[data-id="p-demo"]').boundingBox(), vt = await page.locator('.tree .tview[data-view="v-table"]').boundingBox()
  await page.mouse.move(pd.x + 60, pd.y + 15); await page.mouse.down()
  await page.mouse.move(pd.x + 60, pd.y + 25, { steps: 3 }); await page.mouse.move(vt.x + 60, vt.y + 15, { steps: 5 })
  ok(await ev(() => !document.querySelector('.tree .tview.drop-in')), 'view row is not a drop target')
  await page.mouse.up()
  ok(await ev(() => JSON.stringify(offidia.doc().pages.map((p) => [p.id, p.parent]))) === before, 'document unchanged after dropping on a view row')
  // 보기 줄의 오른쪽 클릭은 페이지 메뉴를 열지 않는다
  await page.click('.tree .tview[data-view="v-table"]', { button: 'right' })
  ok(await ev(() => !document.querySelector('.menu')), 'no page menu on a view row')
  await page.keyboard.press('Escape')

  // 보기를 더하면(문서 변경) 사이드바에도 바로 나온다
  await page.click('.page .db .db-tab.add')
  await page.locator('.menu .item').filter({ hasText: /^\s*목록\s*$/ }).click()
  await page.waitForTimeout(100)
  vs = await views()
  ok(vs.length === 4 && vs[3].on && vs[3].view === await onTab(), 'added view appears and is marked', JSON.stringify(vs))
  await page.keyboard.press('Escape')
  await page.keyboard.press('Control+z')
  await page.waitForTimeout(100)
  ok((await views()).length === 3, 'undo removes the view row')

  // 접으면 보기 줄이 사라지고 데이터베이스 줄이 다시 켜진다
  await page.click('.tree .tnode[data-id="p-books"] .tw')
  t = await tree()
  ok(!t.some((n) => n.view) && t.find((n) => n.id === 'p-books').on, 'fold hides views and marks the database row again')

  // 즐겨찾기도 같다: 데이터베이스를 펼치면 보기가 나온다
  await page.click('.fav-btn')
  await page.click('.side-top .tnode[data-fav][data-id="p-books"] .tw')
  const fv = await ev(() => [...document.querySelectorAll('.side-top .tview')].map((n) => [n.dataset.view, n.classList.contains('on')]))
  ok(fv.map((x) => x[0]).join() === 'v-table,v-board,v-cal' && fv.filter((x) => x[1]).length === 1, 'favorites expand a database into its views', JSON.stringify(fv))
  ok(await ev(() => !document.querySelector('.side-top .tnode[data-fav][data-id="p-books"]').classList.contains('on')), 'favorite database row not marked while its views show')
  await page.click('.side-top .tview[data-view="v-table"]')
  ok(await onTab() === 'v-table', 'favorite view row switches the tab')
  ok(await ev(() => [...document.querySelectorAll('.tview.on')].every((n) => n.dataset.view === 'v-table')), 'every marked view row is the current view')

  // 보기 모드에서도 보기 줄로 탭을 바꿀 수 있다
  await ev(() => offidia.setMode('view'))
  await page.waitForFunction(() => offidia.status().mode === 'view')
  await page.click('.side-top .tview[data-view="v-board"]')
  ok(await onTab() === 'v-board', 'view mode: view row switches the tab')
  await ev(() => offidia.setMode('edit'))

  ok(errs.length === 0, 'no page errors', errs.join(' | '))
  console.log(H.fails() ? `FAILS ${H.fails()}` : 'ALL OK')
  await br.close()
})().catch((e) => { console.error(e); process.exit(1) })
