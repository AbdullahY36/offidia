// 구성원(people.js): 문서의 구성원 목록과 그것을 가리키는 것들.
// 확인하는 것: 정규화(잘못된 항목 · 겹친 id는 빠진다), 사람 속성(칸 표시 · 고르기 창 · 이름으로 새 사람 더하기 · 실행 취소로 구성원도 돌아감),
// 생성자 · 최종 편집자(페이지의 by · editor — 이 앱에서 고치면 최종 편집자가 빠진다), 필터 · 그룹 · 수식 · 글자 값, 유형 바꾸기(다중 선택 → 사람),
// 글 안 사람 멘션(정화 · 지금 이름으로 그리기 · "@" 메뉴로 넣기), 댓글 쓴 사람, 페이지 정보의 만든 사람, 저장 글에 구성원 · 얼굴 자산이 남는다,
// 다른 문서와 합치기(노션 id가 같으면 같은 구성원, id가 겹치는 다른 사람은 새 id로 — 가리키는 곳도 따라간다).
const H = require('./lib/harness'), { ok, eq } = H
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
const T0 = '2026-01-02T03:04:05.000Z', T1 = '2026-05-05T00:00:00.000Z'
const DOC = {
  format: 'offidia/notes', version: 1, docId: 'people-test', title: 'People', home: 'home',
  people: [
    { id: 'u-kim', name: 'Kim', email: 'kim@example.com', avatar: 'asset:img-face', notion: 'n1' },
    { id: 'u-lee', name: 'Lee' },
    { id: 'u-kim', name: 'Dup' }, // 겹친 id
    { id: 'bad id!', name: 'X' }, // 잘못된 id
    'junk',
  ],
  assets: { 'img-face': PNG },
  pages: [
    { id: 'home', title: 'Home', parent: null, created: T0, updated: T0, by: 'u-kim', editor: { id: 'u-lee', at: T0 },
      comments: [{ id: 'cm1', items: [{ id: 'ci1', text: 'Hello', created: T0, by: 'u-lee' }, { id: 'ci2', text: 'mine', created: T0 }] }],
      blocks: [{ id: 'b1', type: 'p', html: 'Hi <span data-person="u-kim" onclick="x()">@Old name</span> and <span data-person="u-gone">@Gone</span> <span data-person="bad id">@Bad</span>' },
        { id: 'b2', type: 'p', html: 'Ping ' }, { id: 'b3', type: 'database', db: 'db1' }] },
    { id: 'db1', title: 'Tasks', parent: 'home', created: T0, blocks: [], db: { props: [
      { id: 'title', name: 'Name', type: 'title' },
      { id: 'c-who', name: 'Owner', type: 'person' },
      { id: 'c-by', name: 'Author', type: 'created_by' },
      { id: 'c-ed', name: 'Editor', type: 'last_edited_by' },
      { id: 'c-tag', name: 'Tags', type: 'multi_select', options: [{ id: 'o1', name: 'Kim', color: 'red' }, { id: 'o2', name: 'Park', color: 'blue' }] },
      { id: 'c-fx', name: 'Fx', type: 'formula', expr: 'join(prop("Owner"), "+")' },
    ], views: [{ id: 'v1', name: 'All', type: 'table' }, { id: 'v2', name: 'Kim only', type: 'table', filters: [{ prop: 'c-who', op: 'has', value: 'u-kim' }] },
      { id: 'v3', name: 'Author Lee', type: 'table', filters: [{ prop: 'c-by', op: 'has', value: 'u-lee' }] }, { id: 'v4', name: 'By owner', type: 'table', group: 'c-who' }] } },
    { id: 'r1', title: 'One', parent: 'db1', created: T0, updated: T0, by: 'u-kim', editor: { id: 'u-lee', at: T0 }, props: { 'c-who': ['u-kim', 'u-lee'], 'c-tag': ['o1'] }, blocks: [] },
    { id: 'r2', title: 'Two', parent: 'db1', created: T0, updated: T1, by: 'u-lee', editor: { id: 'u-kim', at: T0 }, props: { 'c-who': ['u-lee'], 'c-tag': ['o2'] }, blocks: [] },
    { id: 'r3', title: 'Three', parent: 'db1', created: T0, blocks: [] },
  ],
}

;(async () => {
  const T = await H.open({ kind: 'empty+hook' })
  const { page } = T
  const ev = (s) => page.evaluate((x) => window.__ev(x), s)
  const D = () => page.evaluate(() => window.offidia.doc())
  ok(await page.evaluate((d) => window.offidia.loadDoc(d), DOC), 'loadDoc')
  let d = await D()
  eq('normalize: bad ids · duplicate ids · non-objects are dropped, fields kept', d.people, [{ id: 'u-kim', name: 'Kim', email: 'kim@example.com', avatar: 'asset:img-face', notion: 'n1' }, { id: 'u-lee', name: 'Lee' }])
  const b1 = d.pages[0].blocks[0].html
  eq('sanitize: person mention keeps only its id (bad id → text)', b1, 'Hi <span data-person="u-kim">@Old name</span> and <span data-person="u-gone">@Gone</span> @Bad')

  // ---- 값 ----
  eq('values: person · created by · last edited by (stale stamp → none) as text', await ev(`dbRows(dbPageOf('db1')).map((r) => ['c-who', 'c-by', 'c-ed', 'c-fx'].map((id) => valText(r, propById(dbPageOf('db1'), id))))`),
    [['Kim, Lee', 'Kim', 'Lee', 'Kim+Lee'], ['Lee', 'Lee', '', 'Lee'], ['', '', '', '']])
  eq('filters: person has · created by has', await ev(`[viewRows(dbPageOf('db1'), viewOf('db1', 'v2')).map((r) => r.id), viewRows(dbPageOf('db1'), viewOf('db1', 'v3')).map((r) => r.id)]`), [['r1'], ['r2']])
  eq('group: one group per person (rows with two people in both)', await ev(`buildGroups(propById(dbPageOf('db1'), 'c-who'), {}, dbRows(dbPageOf('db1'))).map((g) => [g.label, g.rows.map((r) => r.id)])`),
    [['Kim', ['r1']], ['Lee', ['r1', 'r2']], ['Owner 없음', ['r3']]])

  // ---- 화면 ----
  await page.evaluate(() => { location.hash = '#p/home' })
  await page.waitForSelector('.db-table')
  eq('render: mention shows the current name · missing person marked', await page.$$eval('.blk[data-id="b1"] span[data-person]', (els) => els.map((e) => [e.textContent, e.classList.contains('missing')])), [['@Kim', false], ['@Gone', true]])
  eq('render: person cells (face + name) for person · created by · last edited by', await page.$$eval('.db-tr[data-row="r1"] .person .pn', (els) => els.map((e) => e.textContent)), ['Kim', 'Lee', 'Kim', 'Lee'])
  ok(await page.$eval('.db-tr[data-row="r1"] .person .pf', (e) => /url\("data:image\/png/.test(e.style.backgroundImage)), 'render: avatar asset as the face')
  eq('render: comment author · own comment has none', await page.$$eval('.cm-page .cm-item', (els) => els.map((e) => (e.querySelector('.person .pn') || {}).textContent || '')), ['Lee', ''])
  await page.evaluate(() => { location.hash = '#p/r1' }) // (loadDoc가 지금 페이지 Home의 고친 시각을 새로 찍으므로 다른 페이지로)
  await page.waitForSelector('.page-meta')
  eq('render: page meta shows who last edited', await page.$eval('.page-meta', (e) => (e.querySelector('.person .pn') || {}).textContent), 'Lee')
  await page.evaluate(() => { location.hash = '#p/home' })
  await page.waitForSelector('.db-table')

  // ---- 고르기 창: 사람 속성 칸 ----
  await page.evaluate(() => window.offidia.setMode('edit'))
  await page.waitForSelector('body.editing')
  await page.click('.db-tr[data-row="r3"] [data-prop="c-who"]')
  await page.waitForSelector('.ppop')
  eq('picker: lists the members', await page.$$eval('.ppop .olist .oi .pn', (els) => els.map((e) => e.textContent)), ['Kim', 'Lee'])
  await page.click('.ppop .olist .oi:has-text("Lee")')
  await page.waitForTimeout(80)
  await page.fill('.ppop .oq', 'Park')
  await page.keyboard.press('Enter')
  await page.waitForTimeout(80)
  await page.keyboard.press('Escape')
  d = await D()
  const park = d.people.find((x) => x.name === 'Park')
  ok(park && /^u/.test(park.id), 'picker: typing a new name adds a member', d.people)
  eq('picker: picked people are the value', d.pages.find((p) => p.id === 'r3').props['c-who'], ['u-lee', park && park.id])
  await page.keyboard.press('Control+z'); await page.waitForTimeout(150)
  d = await D()
  eq('undo: the new member goes away with the value', [d.people.map((x) => x.name), d.pages.find((p) => p.id === 'r3').props['c-who']], [['Kim', 'Lee'], ['u-lee']])
  await page.keyboard.press('Control+z'); await page.waitForTimeout(150)

  // ---- 이 앱에서 고치면 최종 편집자가 빠진다 ----
  await ev(`commit(() => setPropVal(pageById('r1'), propById(dbPageOf('db1'), 'c-tag'), ['o2']))`)
  eq('edit here: last edited by is no longer shown · created by stays', await ev(`[pageEditor(pageById('r1')), pageCreator(pageById('r1'))]`), ['', 'u-kim'])

  // ---- 유형 바꾸기: 다중 선택 → 사람(이름이 같으면 그 구성원, 없으면 더한다) ----
  await ev(`commit(() => convertProp(dbPageOf('db1'), propById(dbPageOf('db1'), 'c-tag'), 'person'))`)
  d = await D()
  const park2 = d.people.find((x) => x.name === 'Park')
  eq('convert: multi-select names → members', d.pages.filter((p) => p.parent === 'db1').map((r) => (r.props || {})['c-tag'] || []), [[park2 && park2.id], [park2 && park2.id], []])
  await page.keyboard.press('Control+z'); await page.waitForTimeout(150)

  // ---- "@" 메뉴로 사람 멘션 넣기 ----
  await page.click('.blk[data-id="b2"] .txt')
  await page.keyboard.press('End')
  await page.keyboard.type('@Le')
  await page.waitForSelector('.menu .item:has-text("Lee")')
  await page.keyboard.press('Enter')
  await page.waitForTimeout(150)
  d = await D()
  ok(d.pages[0].blocks[1].html.includes('<span data-person="u-lee">@Lee</span>'), '@ menu: inserts a person mention', d.pages[0].blocks[1].html)

  // ---- 저장 글 · 페이지 정보 ----
  const text = await page.evaluate(() => window.offidia.docText())
  ok(/"people": \[\{"id":"u-kim"/.test(text) && /"img-face"/.test(text), 'save: members and their face asset are written', text.slice(0, 300))

  // ---- 다른 문서와 합치기 ----
  const other = { format: 'offidia/notes', version: 1, docId: 'other', title: 'Other', home: 'x1',
    people: [{ id: 'u-k2', name: 'Kim (other)', notion: 'n1' }, { id: 'u-lee', name: 'Somebody else' }, { id: 'u-new', name: 'New' }],
    pages: [{ id: 'x1', title: 'From other', parent: null, created: T0, by: 'u-k2', blocks: [{ id: 'xb1', type: 'p', html: '<span data-person="u-lee">@Somebody else</span> <span data-person="u-k2">@K</span>' }],
      comments: [{ id: 'xc', items: [{ id: 'xi', text: 'hey', created: T0, by: 'u-new' }] }] }] }
  await page.evaluate(() => { window.__t = setInterval(() => { const b = [...document.querySelectorAll('.modal .acts button')].find((x) => x.textContent === '확인'); if (b) b.click() }, 50) }) // 요약 창 닫기
  const r = await page.evaluate((t) => window.offidia.importOffidia(t).then((x) => x, (e) => String(e)).finally(() => clearInterval(window.__t)), JSON.stringify(other))
  ok(r && r.pages === 1, 'merge: import another document', r)
  d = await D()
  const x1 = d.pages.find((p) => p.title === 'From other')
  const same = d.people.find((x) => x.name === 'Somebody else'), nw = d.people.find((x) => x.name === 'New')
  ok(x1 && same && nw, 'merge: page and members came in', [d.people, !!x1])
  if (x1 && same && nw) {
    eq('merge: same Notion id → existing member · clashing id → new id · references follow', [x1.by, x1.blocks[0].html, x1.comments[0].items[0].by, same.id !== 'u-lee', nw.id],
      ['u-kim', `<span data-person="${same.id}">@Somebody else</span> <span data-person="u-kim">@K</span>`, 'u-new', true, 'u-new'])
    eq('merge: no duplicate of the same person', d.people.filter((x) => x.notion === 'n1').length, 1)
  }
  ok(!T.errs.length, 'no console errors', T.errs.slice(0, 10))
  await T.browser.close()
})()
