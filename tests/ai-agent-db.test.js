// AI 에이전트의 데이터베이스 도구: 만들기(인라인) · 읽기 · 행 추가/고치기/삭제 · 속성 추가/변환/삭제 · 보기 · 페이지 옮기기.
// 프로바이더는 가로채 미리 적어 둔 도구 호출을 차례로 돌려준다(네트워크를 쓰지 않는다).
const H = require('./lib/harness'), { ok, eq } = H
const { routeOpenAI } = require('./lib/openai-route')
const KEY = 'sk-test-openai-1234567890abcd'
;(async () => {
  const { page, errs } = await H.open({ kind: 'empty+hook', edit: true, ignore: /ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|ERR_FILE_NOT_FOUND|ai-rollback-test/ })
  const ev = (s) => page.evaluate((x) => window.__ev(x), s)
  const pages = () => page.evaluate(() => window.offidia.doc().pages)
  const pageOf = async (id) => (await pages()).find((p) => p.id === id)
  await page.evaluate((k) => localStorage.setItem('offidia:ai-providers', JSON.stringify({ openai: { key: k } })), KEY)

  const reqs = []
  let queue = [], seq = 0
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'GET, POST, OPTIONS' }
  await routeOpenAI(page, async (route) => {
    const req = route.request()
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    reqs.push(JSON.parse(req.postData() || '{}'))
    const r = queue.shift() || { text: '끝' }
    const message = r.calls
      ? { role: 'assistant', content: null, tool_calls: r.calls.map(([name, args]) => ({ id: 'call_' + ++seq, type: 'function', function: { name, arguments: JSON.stringify(args) } })) }
      : { role: 'assistant', content: r.text }
    return route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify({ choices: [{ index: 0, message }] }) })
  })
  const idle = () => page.waitForFunction(() => !document.querySelector('.ai-a.busy'))
  const send = async (text) => { await page.fill('.ai-input', text); await page.press('.ai-input', 'Enter') }
  /** 도구 호출들을 한 단계씩 돌리고 끝낸 뒤, 그 호출들의 결과를 돌려준다 */
  const run = async (steps, text = '해 줘') => {
    const s0 = seq // 이번에 만든 호출 id(call_<s0+1>…)의 결과만 고른다(긴 대화는 앞 기록이 잘린다)
    queue = [...steps.map((calls) => ({ calls })), { text: '했습니다.' }]
    await send(text)
    await idle()
    const last = reqs[reqs.length - 1]
    return last.messages.filter((m) => m.role === 'tool' && Number(m.tool_call_id.slice(5)) > s0).map((m) => JSON.parse(m.content))
  }
  const rowsOf = async (dbId) => (await pages()).filter((p) => p.parent === dbId)

  await page.keyboard.press('Control+j')
  await page.waitForSelector('.ai-panel')
  ok((await page.evaluate(() => 0)) === 0, 'panel open')

  // ---- 1. 만들기: 인라인 DB · 속성 · 보기 · 첫 행 (허용 카드) ----
  queue = [{ calls: [['create_database', {
    title: '작업', parent_id: 'p-start', inline: true, icon: '✅',
    properties: [
      { name: '상태', type: 'status' },
      { name: '우선순위', type: 'select', options: ['높음', { name: '중간', color: 'yellow' }, '낮음'] },
      { name: '마감', type: 'date' }, { name: '담당', type: 'text' }, { name: '점수', type: 'number' },
      { name: '완료', type: 'checkbox' }, { name: '태그', type: 'multi_select' },
      { name: '두배', type: 'formula', expression: 'prop("점수") * 2' },
    ],
    views: [{ name: '전체', type: 'table' }, { name: '보드', type: 'board', group_by: '상태' }],
    rows: [
      { title: '기획', values: { 상태: '진행 중', 우선순위: '높음', 마감: '2026-12-20', 점수: 3, 태그: ['A', 'B'], 담당: '김' } },
      { title: '개발', values: { 상태: '시작 전', 우선순위: '긴급', 완료: true, 점수: '4' } },
    ] }]] }, { text: '만들었습니다.' }]
  await send('작업 데이터베이스를 만들어 줘')
  await page.waitForSelector('.ai-ask')
  const card = await page.locator('.ai-ask').textContent()
  await page.screenshot({ path: H.tmp('shot-agent-db-ask.png') })
  ok(/데이터베이스 만들기/.test(card) && /작업/.test(card) && /우선순위 \(선택: 높음, 중간, 낮음\)/.test(card) && /두배 \(수식/.test(card) && /기획/.test(card) && /긴급/.test(card), 'create: card lists properties, views and rows', card.slice(0, 300))
  await page.click('.ai-ask-b:has-text("이 대화에서 모두 허용")')
  await idle()
  const all1 = await pages()
  const db = all1.find((p) => p.db && p.title === '작업')
  ok(db && db.parent === 'p-start' && db.icon === '✅', 'create: database page under the parent', db && { parent: db.parent, icon: db.icon })
  const start = all1.find((p) => p.id === 'p-start')
  ok(start.blocks[start.blocks.length - 1].type === 'database' && start.blocks[start.blocks.length - 1].db === db.id, 'create: inline block at the end of the parent page')
  eq('create: properties', db.db.props.map((p) => [p.name, p.type]), [['이름', 'title'], ['상태', 'status'], ['우선순위', 'select'], ['마감', 'date'], ['담당', 'text'], ['점수', 'number'], ['완료', 'checkbox'], ['태그', 'multi_select'], ['두배', 'formula']])
  const P = (name) => db.db.props.find((p) => p.name === name)
  eq('create: status gets default statuses', P('상태').options.map((o) => [o.name, o.group]), [['시작 전', 'todo'], ['진행 중', 'doing'], ['완료', 'done']])
  eq('create: select options (new value adds an option)', P('우선순위').options.map((o) => o.name), ['높음', '중간', '낮음', '긴급'])
  eq('create: option color kept', P('우선순위').options[1].color, 'yellow')
  eq('create: views', db.db.views.map((v) => [v.name, v.type, v.group ? db.db.props.find((p) => p.id === v.group).name : '']), [['전체', 'table', ''], ['보드', 'board', '상태']])
  const rows1 = await rowsOf(db.id)
  eq('create: rows in order', rows1.map((r) => r.title), ['기획', '개발'])
  const val = (r, name) => r.props[P(name).id]
  const optName = (name, id) => (P(name).options.find((o) => o.id === id) || {}).name
  ok(optName('상태', val(rows1[0], '상태')) === '진행 중' && val(rows1[0], '마감') === '2026-12-20' && val(rows1[0], '점수') === 3 && val(rows1[0], '태그').length === 2 && val(rows1[1], '완료') === true && val(rows1[1], '점수') === 4,
    'create: typed values stored like the app does', rows1.map((r) => r.props))
  const made = (await (async () => { const last = reqs[reqs.length - 1]; return JSON.parse(last.messages.filter((m) => m.role === 'tool').pop().content) })())
  ok(made.ok && made.database_id === db.id && made.row_ids.length === 2, 'create: result has database and row ids', made)
  ok(/데이터베이스 만듦 · “작업” · 행 2개/.test(await page.locator('.ai-a:last-child .ai-step').last().textContent()), 'create: step summary')
  ok(await page.evaluate((id) => !!document.querySelector(`.db[data-db="${id}"]`), db.id), 'create: inline database rendered on the page')

  // ---- 2. 읽기: 속성 · 보기 · 행 값(이름으로) ----
  const [read] = await run([[['read_page', { page_id: db.id }]]])
  eq('read: rows with readable values', read.rows.map((r) => [r.title, r.values]), [
    ['기획', { 상태: '진행 중', 우선순위: '높음', 마감: '2026-12-20', 담당: '김', 점수: 3, 태그: ['A', 'B'], 두배: '6' }],
    ['개발', { 상태: '시작 전', 우선순위: '긴급', 점수: 4, 완료: true, 두배: '8' }]])
  ok(read.properties.find((p) => p.name === '상태').options.some((o) => o.name === '완료' && o.group === 'done') && read.properties.find((p) => p.name === '두배').expression === 'prop("점수") * 2', 'read: properties with options, groups and formula', read.properties)
  ok(read.views.find((v) => v.name === '보드').group_by === '상태' && read.row_count === 2, 'read: views and row count', read.views)
  const [rowRead] = await run([[['read_page', { page_id: rows1[0].id }]]])
  ok(rowRead.kind === 'row' && rowRead.database_id === db.id && rowRead.values.우선순위 === '높음', 'read: a row page shows its values', rowRead)

  // ---- 3. 행 고치기: 잘못된 값은 묻지 않고 실패 · 바른 값은 바뀐다 ----
  const r3 = await run([
    [['update_database_rows', { database_id: db.id, rows: [{ row_id: rows1[1].id, values: { 상태: '없는 상태' } }] }]],
    [['update_database_rows', { database_id: db.id, rows: [{ row_id: rows1[1].id, title: '개발하기', values: { 상태: '완료', 점수: '5', 마감: '2026-12-01/2026-12-05', 완료: null } }] }]],
  ])
  ok(r3[0].ok === false && /not a status/.test(r3[0].error), 'update rows: unknown status rejected with the reason', r3[0])
  const dev = await pageOf(rows1[1].id)
  ok(dev.title === '개발하기' && optName('상태', val(dev, '상태')) === '완료' && val(dev, '점수') === 5 && val(dev, '마감') === '2026-12-01/2026-12-05' && val(dev, '완료') === undefined, 'update rows: title and values changed, null clears', dev.props)

  // ---- 4. 속성: 추가(양방향 관계형 · ID) · 이름 · 유형 변환 · 옵션 목록 · 형식 · 삭제 ----
  const r4 = await run([[['update_database_properties', { database_id: db.id,
    add: [{ name: '관련', type: 'relation', relation_database_id: 'self', two_way: true }, { name: '번호', type: 'unique_id', prefix: 'T' }],
    update: [{ property: '담당', name: '담당자', type: 'select', options: ['김', '이'] }, { property: '우선순위', options: ['높음', '낮음', '긴급'] }, { property: '점수', number_format: 'comma' }],
    delete: ['완료'] }]]])
  ok(r4[0].ok, 'properties: changed', r4[0])
  const db4 = await pageOf(db.id), P4 = (n) => db4.db.props.find((p) => p.name === n)
  eq('properties: names after', db4.db.props.map((p) => p.name), ['이름', '상태', '우선순위', '마감', '담당자', '점수', '태그', '두배', '관련', '번호', '관련 (역방향)'])
  ok(P4('관련').pair === P4('관련 (역방향)').id && P4('관련 (역방향)').db === db.id, 'properties: two-way relation adds the reverse property')
  const rows4 = await rowsOf(db.id)
  eq('properties: unique ids numbered', rows4.map((r) => r.props[P4('번호').id]), [1, 2])
  eq('properties: text → select keeps the value as an option', P4('담당자').options.find((o) => o.id === rows4[0].props[P4('담당자').id]).name, '김')
  eq('properties: options list replaced (unused one removed)', P4('우선순위').options.map((o) => o.name), ['높음', '낮음', '긴급'])
  ok(P4('점수').format === 'comma' && !P4('완료') && !rows4.some((r) => P('완료').id in r.props), 'properties: format set, deleted property and its values gone')

  // ---- 5. 행 추가: 관계형은 제목으로 · 양방향으로 맞춰진다 · 본문 ----
  const r5 = await run([[['add_database_rows', { database_id: db.id, rows: [{ title: '테스트', values: { 관련: ['개발하기'], 태그: 'B, C' }, markdown: '## 메모\n\n- 확인' }] }]]])
  const added = await pageOf(r5[0].row_ids[0])
  const dev5 = await pageOf(rows1[1].id)
  ok(added.props[P4('관련').id][0] === rows1[1].id && dev5.props[P4('관련 (역방향)').id].includes(added.id), 'add rows: relation by title, reverse side updated', { a: added.props, d: dev5.props })
  ok(added.props[P4('번호').id] === 3 && added.blocks.map((b) => b.type).join() === 'h2,bullet', 'add rows: next id number, Markdown body', added)
  const tags5 = (await pageOf(db.id)).db.props.find((p) => p.name === '태그')
  eq('add rows: multi_select from a comma list (new option made)', added.props[tags5.id].map((id) => (tags5.options.find((o) => o.id === id) || {}).name), ['B', 'C'])

  // ---- 6. 보기: 추가(캘린더) · 필터 · 정렬 · 숨기기 · 삭제 ----
  const r6 = await run([[['update_database_views', { database_id: db.id,
    add: [{ name: '달력', type: 'calendar', date_property: '마감' }],
    update: [{ view: '전체', filters: [{ property: '상태', operator: 'is', value: 'done' }, { group: 'or', filters: [{ property: '점수', operator: 'ge', value: 5 }, { property: '우선순위', operator: 'is', value: '높음' }] }], sorts: [{ property: '점수', direction: 'desc' }], hidden_properties: ['태그'] }],
    delete: ['보드'] }]]])
  ok(r6[0].ok, 'views: changed', r6[0])
  const db6 = await pageOf(db.id), P6 = (n) => db6.db.props.find((p) => p.name === n), v6 = (n) => db6.db.views.find((v) => v.name === n)
  eq('views: list', db6.db.views.map((v) => [v.name, v.type]), [['전체', 'table'], ['달력', 'calendar']])
  ok(v6('달력').date === P6('마감').id, 'views: calendar uses the date property')
  const f = v6('전체').filters
  ok(f[0].prop === P6('상태').id && f[0].op === 'is' && f[0].value === 'g:done' && f[1].group === 'or' && f[1].items[1].value === P6('우선순위').options.find((o) => o.name === '높음').id, 'views: filters (status group, nested or-group with option ids)', f)
  ok(v6('전체').sorts[0].prop === P6('점수').id && v6('전체').sorts[0].desc && v6('전체').hidden[0] === P6('태그').id, 'views: sort and hidden property')
  const [rv] = await run([[['read_page', { page_id: db.id }]]])
  eq('views: read back by names', rv.views[0].filters[1], { group: 'or', filters: [{ property: '점수', operator: 'ge', value: 5 }, { property: '우선순위', operator: 'is', value: '높음' }] })

  // ---- 7. 행 삭제 → 휴지통 · 실행 취소 한 번 ----
  const r7 = await run([[['delete_database_rows', { database_id: db.id, row_ids: [rows1[0].id] }]]])
  ok(r7[0].ok && r7[0].deleted === 1 && !(await pageOf(rows1[0].id)) && await ev(`isTrashed(${JSON.stringify(rows1[0].id)})`), 'delete rows: moved to the trash')
  await page.evaluate(() => document.querySelector('.page-title').focus())
  await page.keyboard.press('Control+z')
  ok(!!(await pageOf(rows1[0].id)), 'delete rows: one undo brings it back')

  // ---- 8. 잠긴 DB: 구조는 못 바꾸고 행은 바꾼다 ----
  await ev(`pageById(${JSON.stringify(db.id)}).locked = true`)
  const r8 = await run([
    [['update_database_views', { database_id: db.id, delete: ['달력'] }]],
    [['update_database_rows', { database_id: db.id, rows: [{ row_id: rows1[1].id, values: { 점수: 7 } }] }]],
  ])
  ok(r8[0].ok === false && /locked/.test(r8[0].error) && r8[1].ok, 'locked database: structure refused, rows still editable', r8)
  await ev(`pageById(${JSON.stringify(db.id)}).locked = false`)

  // ---- 9. 도중에 실패하면 되돌린다(반쯤 바뀐 문서를 남기지 않는다) ----
  await ev('window.__renameProp = renameProp; renameProp = () => { throw new Error("ai-rollback-test") }')
  const before9 = JSON.stringify((await pageOf(db.id)).db.props)
  const rev9 = await page.evaluate(() => window.offidia.status().rev)
  const r9 = await run([[['update_database_properties', { database_id: db.id, add: [{ name: '추가될뻔', type: 'text' }], update: [{ property: '마감', name: '기한' }] }]]])
  await ev('renameProp = window.__renameProp')
  ok(r9[0].ok === false && /ai-rollback-test/.test(r9[0].error), 'rollback: failure reported to the model', r9[0])
  eq('rollback: properties untouched', JSON.stringify((await pageOf(db.id)).db.props), before9)
  ok(await page.evaluate((r) => window.offidia.status().rev >= r, rev9), 'rollback: app still consistent')

  // ---- 10. 페이지 옮기기: 다른 페이지 아래 · 데이터베이스 안(행이 된다) · 맨 위 ----
  const r10 = await run([
    [['move_page', { page_id: 'p-start', parent_id: 'p-demo' }]],
    [['move_page', { page_id: 'p-demo', parent_id: 'p-start' }]],
  ])
  ok(r10[0].ok === false && /inside itself/.test(r10[0].error), 'move: cannot move into its own sub-page', r10[0])
  ok(r10[1].ok && (await pageOf('p-demo')).parent === 'p-start', 'move: page moved under another page', r10[1])
  const kids = (await pages()).filter((p) => p.parent === 'p-start').map((p) => p.id)
  ok(kids[kids.length - 1] === 'p-demo', 'move: placed last among the new siblings', kids)
  const r10b = await run([[['move_page', { page_id: 'p-demo', parent_id: db.id }]]])
  const asRow = await pageOf('p-demo')
  ok(r10b[0].ok && r10b[0].kind === 'row' && asRow.parent === db.id && asRow.props && asRow.props[P4('번호').id] === 4, 'move: into a database it becomes a row (with the next ID number)', { r: r10b[0], props: asRow.props })
  const r10c = await run([[['move_page', { page_id: 'p-demo', parent_id: 'root', position: 'first' }]]])
  ok(r10c[0].ok && (await pageOf('p-demo')).parent === null && (await pages()).filter((p) => !p.parent)[0].id === 'p-demo', 'move: back to the top level, first', r10c[0])

  await page.screenshot({ path: H.tmp('shot-agent-db.png') })
  ok(reqs.length > 0 && reqs.map((r) => r._api).every((a) => a === 'responses'), 'OpenAI requests go through the Responses API', [...new Set(reqs.map((r) => r._api))])
  ok(!errs.length, 'no console errors', errs.slice(0, 5))
  await H.closeAll(); process.exit(H.fails() ? 1 : 0)
})()
