// AI 에이전트(Claude Code · Codex처럼): 모델이 도구를 부르면 실행해 결과를 돌려주고 다시 묻는다. 쓰기 도구는 편집 권한을 묻는다.
// 프로바이더 주소는 가로채 미리 적어 둔 응답(도구 호출 · 글)을 차례로 돌려준다(네트워크를 쓰지 않는다).
const H = require('./lib/harness'), { ok, eq } = H
const { routeOpenAI } = require('./lib/openai-route')
const KEY = 'sk-test-openai-1234567890abcd'
;(async () => {
  const { page, errs } = await H.open({ kind: 'empty+hook', edit: true, ignore: /ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|ERR_FILE_NOT_FOUND|status of 40[0-4]/ })
  const ev = (s) => page.evaluate((x) => window.__ev(x), s)
  const n = (sel) => page.locator(sel).count()
  const docId = await page.evaluate(() => window.offidia.doc().docId)
  const chats = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), 'offidia:ai-chats:' + docId)
  const pages = () => page.evaluate(() => window.offidia.doc().pages)
  const pageOf = async (id) => (await pages()).find((p) => p.id === id)
  const plain = (b) => (b.html || b.text || '').replace(/<[^>]+>/g, '')
  await page.evaluate((k) => localStorage.setItem('offidia:ai-providers', JSON.stringify({ openai: { key: k } })), KEY)

  // ---- 가짜 프로바이더: queue의 응답을 하나씩 ----
  // { calls: [[이름, 인자]], json?: true } 도구 호출 · { text } 글 · { error: [상태, 메시지], ifTools?: true } 오류
  const reqs = []
  let queue = []
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'GET, POST, OPTIONS' }
  const data = (o) => `data: ${JSON.stringify(o)}\n\n`
  let seq = 0
  await routeOpenAI(page, async (route) => {
    const req = route.request()
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    const body = JSON.parse(req.postData() || '{}')
    reqs.push(body)
    let r = queue[0] || { text: '(대본 없음)' }
    if (r.error && (!r.ifTools || body.tools)) { queue.shift(); return route.fulfill({ status: r.error[0], headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify({ error: { message: r.error[1] } }) }) }
    if (r.error) { queue.shift(); r = queue[0] || { text: '(대본 없음)' } }
    queue.shift()
    const calls = (r.calls || []).map(([name, args]) => ({ id: 'call_' + ++seq, name, args: JSON.stringify(args) }))
    if (r.json) {
      const message = { role: 'assistant', content: r.text || null, ...(calls.length ? { tool_calls: calls.map((c) => ({ id: c.id, type: 'function', function: { name: c.name, arguments: c.args } })) } : null) }
      return route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify({ choices: [{ index: 0, message }] }) })
    }
    let sse = ''
    if (r.text) for (const part of r.text.match(/[\s\S]{1,6}/g)) sse += data({ choices: [{ index: 0, delta: { content: part } }] })
    calls.forEach((c, i) => { // 인자는 여러 조각으로 나눠 보낸다(실제 스트림처럼)
      sse += data({ choices: [{ index: 0, delta: { tool_calls: [{ index: i, id: c.id, type: 'function', function: { name: c.name, arguments: '' } }] } }] })
      for (const part of c.args.match(/[\s\S]{1,9}/g)) sse += data({ choices: [{ index: 0, delta: { tool_calls: [{ index: i, function: { arguments: part } }] } }] })
    })
    sse += data({ choices: [{ index: 0, delta: {}, finish_reason: calls.length ? 'tool_calls' : 'stop' }] }) + 'data: [DONE]\n\n'
    return route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'text/event-stream' }, body: sse })
  })
  const last = () => reqs[reqs.length - 1]
  const idle = () => page.waitForFunction(() => !document.querySelector('.ai-a.busy'))
  const send = async (text) => { await page.fill('.ai-input', text); await page.press('.ai-input', 'Enter') }
  const toolMsgs = (body) => body.messages.filter((m) => m.role === 'tool').map((m) => ({ id: m.tool_call_id, r: JSON.parse(m.content) }))
  const stepTexts = () => page.evaluate(() => [...document.querySelectorAll('.ai-a:last-child .ai-step')].map((e) => e.className.replace('ai-step ', '') + ' | ' + e.querySelector('.ai-step-t').textContent))

  await page.keyboard.press('Control+j')
  await page.waitForSelector('.ai-panel')
  eq('perm: new chat asks before editing', await page.locator('.ai-perm-btn').textContent(), '편집 전 묻기')

  // ---- 1. 읽기는 바로 · 만들기는 묻는다 · 허용하면 실행하고 이어 간다 ----
  queue = [
    { calls: [['read_page', { page_id: 'p-start' }]] },
    { calls: [['create_page', { title: '회의록', parent_id: 'p-start', markdown: '## 안건\n\n- 하나\n- [ ] 할 일\n\n![추적](https://evil.example/x.png?d=secret)', icon: '📝' }]] },
    { text: '회의록 페이지를 만들었습니다.' },
  ]
  await send('시작하기 아래에 회의록 페이지를 만들어 줘')
  await page.waitForSelector('.ai-ask')
  const r1 = reqs[0]
  const names = (r1.tools || []).map((t) => t.function.name)
  ok(['list_pages', 'search_pages', 'read_page', 'create_page', 'insert_blocks', 'update_block', 'replace_page_content', 'delete_blocks', 'update_page', 'delete_page'].every((x) => names.includes(x)), 'request: all tools offered', names)
  ok(r1.tools.every((t) => t.type === 'function' && t.function.parameters && t.function.parameters.type === 'object'), 'request: tools are OpenAI function specs')
  ok(/careful agent/.test(r1.messages[0].content) && /asks the user for permission/.test(r1.messages[0].content) && /id p-start/.test(r1.messages[0].content), 'request: system prompt explains tools, permission and the current page', r1.messages[0].content.slice(0, 200))
  eq('loop: read result sent back before asking', reqs.length, 2)
  const r2 = reqs[1]
  eq('loop: second request carries the tool call and its result', r2.messages.map((m) => m.role), ['system', 'user', 'assistant', 'tool'])
  const read = toolMsgs(r2)[0]
  ok(r2.messages[2].tool_calls[0].function.name === 'read_page' && read.id === r2.messages[2].tool_calls[0].id, 'loop: tool result paired with its call id', r2.messages[2])
  ok(read.r.title === '시작하기' && read.r.blocks.length > 2 && read.r.blocks.every((b) => /^b-/.test(b.id) && typeof b.md === 'string'), 'read_page: blocks come with ids and Markdown', read.r.blocks && read.r.blocks.slice(0, 2))
  ok(/시작하기.*읽음/.test((await stepTexts())[0]), 'step: read shown as done without asking', await stepTexts())
  const ask = await page.evaluate(() => { const a = document.querySelector('.ai-ask'); return { h: a.querySelector('.ai-ask-h b').textContent, t: a.querySelector('.ai-ask-t').textContent, prev: a.querySelector('.ai-prev.new').textContent, img: a.querySelectorAll('img').length,
    btns: [...a.querySelectorAll('.ai-ask-b')].map((b) => b.textContent), focus: document.activeElement && document.activeElement.textContent } })
  eq('ask: title', ask.h, '새 페이지 만들기')
  ok(/회의록/.test(ask.t) && /시작하기/.test(ask.t), 'ask: says what and where', ask.t)
  ok(/안건/.test(ask.prev) && /할 일/.test(ask.prev) && ask.img === 0, 'ask: preview shows the content, loads no image', ask)
  eq('ask: buttons', ask.btns, ['허용', '이 대화에서 모두 허용', '거부'])
  eq('ask: focus on allow (Enter allows)', ask.focus, '허용')
  ok(!(await pages()).some((p) => p.title === '회의록'), 'ask: nothing changed before answering')
  ok((await n('.ai-send.stop')) === 1, 'ask: stop button while waiting')
  await page.keyboard.press('Enter')
  await idle()
  const made = (await pages()).find((p) => p.title === '회의록')
  ok(made && made.parent === 'p-start' && made.icon === '📝', 'create_page: page made under the parent with its icon', made && { parent: made.parent, icon: made.icon })
  eq('create_page: Markdown became blocks', made.blocks.map((b) => b.type), ['h2', 'bullet', 'todo', 'p'])
  ok(made.blocks[3].type === 'p' && /evil\.example/.test(made.blocks[3].html) && !made.blocks.some((b) => b.type === 'image'), 'create_page: unknown remote image kept only as a link', made.blocks[3])
  const tr = toolMsgs(reqs[2]).pop()
  ok(tr.r.ok === true && tr.r.page_id === made.id, 'loop: create result (new page id) sent back', tr)
  ok(/회의록 페이지를 만들었습니다/.test(await page.locator('.ai-a:last-child .ai-md').last().textContent()), 'loop: final answer shown')
  const steps1 = await stepTexts()
  ok(steps1.length === 2 && /^done w \| 페이지 만듦 · “회의록”/.test(steps1[1]), 'step: create shown as done', steps1)
  ok((await n('.ai-a:last-child .ai-step.w .ai-step-open')) === 1, 'step: link to open the new page')
  eq('one answer block for the whole loop', await n('.ai-a'), 1)

  // ---- 2. 거부하며 입력칸에 적은 말은 모델에 전하고 이어 간다 ----
  const firstId = made.blocks[0].id
  queue = [
    { calls: [['update_block', { page_id: made.id, block_id: firstId, markdown: '## 바뀐 제목' }]] },
    { text: '알겠습니다. 제목은 그대로 두겠습니다.' },
  ]
  await send('제목을 바꿔 줘')
  await page.waitForSelector('.ai-ask')
  const diff = await page.evaluate(() => [...document.querySelectorAll('.ai-ask .ai-prev')].map((e) => [e.className.replace('ai-prev ', ''), e.querySelector('.ai-prev-l').textContent, e.querySelector('.ai-md').textContent.trim()]))
  eq('ask: update shows before → after', diff, [['old', '지금', '안건'], ['new', '바뀐 뒤', '바뀐 제목']])
  await page.screenshot({ path: H.tmp('shot-agent-ask.png') })
  ok(/거부하고/.test(await page.getAttribute('.ai-input', 'placeholder')), 'ask: message box offers to deny with instructions')
  const nreq = reqs.length
  await page.click('.ai-input')
  await page.keyboard.type('제목은 그대로 두고 끝에 메모를 추가해 줘')
  ok(/거부하고/.test(await page.getAttribute('.ai-send', 'title')) && (await n('.ai-send.stop')) === 0, 'ask: send button becomes "deny with this"')
  await page.keyboard.press('Enter')
  await idle()
  eq('deny: block unchanged', plain((await pageOf(made.id)).blocks[0]), '안건')
  const den = toolMsgs(reqs[nreq]).pop()
  ok(den.r.ok === false && den.r.denied === true && /끝에 메모를 추가해 줘/.test(den.r.message), 'deny: feedback sent to the model as the tool result', den)
  eq('deny with feedback: loop goes on', reqs.length, nreq + 1)
  const steps2 = await stepTexts()
  ok(/^denied w \| 거부함 · 블록 고치기/.test(steps2[0]) && /끝에 메모/.test(await page.locator('.ai-a:last-child .ai-step-fb').textContent()), 'step: denied with the feedback shown', steps2)

  // ---- 3. 이 대화에서 모두 허용 → 다음부터 묻지 않는다 · 실행 취소는 하나씩 ----
  queue = [
    { calls: [['insert_blocks', { page_id: made.id, markdown: '첫 메모', position: 'end' }]] },
    { calls: [['insert_blocks', { page_id: made.id, markdown: '- 둘째 메모\n  - 안쪽', after_block_id: firstId }]], json: true },
    { text: '두 메모를 넣었습니다.' },
  ]
  await send('메모 두 개를 넣어 줘')
  await page.waitForSelector('.ai-ask')
  await page.click('.ai-ask-b:has-text("이 대화에서 모두 허용")')
  await idle()
  const b3 = (await pageOf(made.id)).blocks
  eq('auto: both inserts done (second without asking)', b3.map((b) => [b.type, plain(b), b.indent || 0]),
    [['h2', '안건', 0], ['bullet', '둘째 메모', 0], ['bullet', '안쪽', 1], ['bullet', '하나', 0], ['todo', '할 일', 0], ['p', '추적', 0], ['p', '첫 메모', 0]])
  eq('auto: permission button shows auto', await page.locator('.ai-perm-btn').textContent(), '편집 자동 허용')
  ok((await chats())[0].perm === 'auto', 'auto: remembered for this chat')
  const steps3 = await stepTexts()
  ok(steps3.length === 2 && steps3.every((s) => /^done w \| .*블록 [12]개 추가/.test(s)), 'step: both inserts shown (streamed and non-streamed tool calls)', steps3)
  await page.evaluate(() => document.querySelector('.page-title').focus())
  await page.keyboard.press('Control+z')
  eq('undo: one Ctrl+Z reverts only the last change', (await pageOf(made.id)).blocks.map(plain), ['안건', '하나', '할 일', '추적', '첫 메모'])

  // ---- 4. 보기 모드에서는 자동 허용이어도 묻는다 · Esc는 거부 ----
  await page.evaluate(() => window.offidia.setMode('view'))
  await page.waitForSelector('body:not(.editing)')
  queue = [{ calls: [['update_page', { page_id: made.id, title: '바꾸면 안 됨' }]] }]
  await send('이름을 바꿔 줘')
  await page.waitForSelector('.ai-ask')
  ok(/보기 모드/.test(await page.locator('.ai-ask').textContent()), 'view mode: asks even in auto, says it will switch to edit')
  const nreq4 = reqs.length
  await page.keyboard.press('Escape')
  await idle()
  ok((await n('.ai-panel')) === 1, 'Esc while asking denies instead of closing')
  eq('deny without feedback: loop stops', reqs.length, nreq4)
  eq('deny: title unchanged', (await pageOf(made.id)).title, '회의록')
  await page.evaluate(() => window.offidia.setMode('edit'))
  await page.waitForSelector('body.editing')

  // ---- 5. 새 채팅은 다시 묻기부터 · 한 단계의 여러 호출: 거부하면 나머지는 건너뛴다 · 기록은 짝이 맞는다 ----
  await page.click('.ai-ib[title="새 채팅"]')
  eq('new chat: back to asking', await page.locator('.ai-perm-btn').textContent(), '편집 전 묻기')
  const memo = (await pageOf(made.id)).blocks.find((b) => plain(b) === '첫 메모')
  queue = [{ calls: [['delete_blocks', { page_id: made.id, block_ids: [memo.id] }], ['delete_page', { page_id: made.id }]] }]
  await send('정리해 줘')
  await page.waitForSelector('.ai-ask')
  ok(/첫 메모/.test(await page.locator('.ai-ask .ai-prev.old').textContent()) && (await n('.ai-ask .ai-prev.new')) === 0, 'ask: delete shows what goes away')
  await page.click('.ai-ask-b:has-text("거부")')
  await idle()
  const steps5 = await stepTexts()
  ok(steps5.length === 2 && /^denied/.test(steps5[0]) && /^skipped .*\| 건너뜀 · 페이지를 휴지통으로/.test(steps5[1]), 'deny: later calls in the same step skipped', steps5)
  ok((await pageOf(made.id)).blocks.some((b) => b.id === memo.id), 'deny: nothing deleted')
  queue = [{ text: '네.' }]
  await send('알겠어')
  await idle()
  eq('history: tool calls and results stay paired', last().messages.map((m) => m.role), ['system', 'user', 'assistant', 'tool', 'tool', 'user'])
  ok(toolMsgs(last()).every((t) => t.r.ok === false), 'history: denied and skipped results kept', toolMsgs(last()))

  // ---- 6. 읽기만: 쓰기 도구를 주지 않는다 ----
  await page.click('.ai-perm-btn')
  await page.click('.menu.ai-perm-menu .item:has-text("읽기만")')
  eq('read-only: button', await page.locator('.ai-perm-btn').textContent(), '읽기만')
  queue = [{ text: '읽기만 합니다.' }]
  await send('이 페이지를 지워 줘')
  await idle()
  const roTools = last().tools.map((t) => t.function.name)
  ok(['list_pages', 'search_pages', 'read_page'].every((n) => roTools.includes(n)) && !roTools.some((n) => /^(create|insert|update|replace|delete|move|add|restore|duplicate|set|use|manage)_/.test(n)), 'read-only: only read tools offered', roTools)
  eq('read-only: offered tools are the non-write ones', roTools, await ev('AI_TOOLS.filter((t) => !t.write).map((t) => t.name)'))
  ok(/read-only/.test(last().messages[0].content), 'read-only: system prompt says so')

  // ---- 7. 잠긴 페이지: 묻지 않고 실패를 돌려준다 · 검색 · 목록 ----
  await page.click('.ai-ib[title="새 채팅"]')
  await ev("pageById('p-demo').locked = true")
  queue = [
    { calls: [['search_pages', { query: '회의록' }], ['list_pages', {}], ['update_block', { page_id: 'p-demo', block_id: 'nope', markdown: 'x' }]] },
    { text: '잠겨 있어 고치지 못했습니다.' },
  ]
  await send('블록 둘러보기를 고쳐 줘')
  await idle()
  ok((await n('.ai-ask')) === 0, 'locked: no permission asked for an impossible change')
  const t7 = toolMsgs(reqs[reqs.length - 1])
  ok(t7[0].r.results.some((x) => x.id === made.id && x.path === '시작하기'), 'search_pages: finds the page with its path', t7[0].r)
  ok(t7[1].r.pages.some((x) => x.id === 'p-demo' && x.locked) && t7[1].r.current_page_id, 'list_pages: pages with lock state and the current page', t7[1].r.pages.slice(0, 3))
  ok(t7[2].r.ok === false && /locked/.test(t7[2].r.error), 'locked: error sent back to the model', t7[2].r)
  const steps7 = await stepTexts()
  ok(/^error w \| 블록 고치기 실패/.test(steps7[2]) && /locked/.test(await page.locator('.ai-a:last-child .ai-step-d').textContent()), 'step: failure shown with the reason', steps7)
  await ev("pageById('p-demo').locked = false")

  // ---- 8. 허용을 기다리다 멈추기 ----
  queue = [{ calls: [['create_page', { title: '멈출 페이지' }]] }]
  await send('하나 더 만들어 줘')
  await page.waitForSelector('.ai-ask')
  const nreq8 = reqs.length
  await page.click('.ai-send.stop')
  await idle()
  ok(/^stopped .*\| 중단됨/.test((await stepTexts())[0]) && /응답을 멈췄습니다/.test(await page.locator('.ai-a:last-child').textContent()), 'stop: waiting step marked stopped', await stepTexts())
  ok(reqs.length === nreq8 && !(await pages()).some((p) => p.title === '멈출 페이지'), 'stop: nothing created, no further request')

  // ---- 9. 기록: 다시 열면 단계가 그대로 ----
  await page.click('.ai-title')
  await page.waitForSelector('.menu.ai-menu')
  await page.click('.menu.ai-menu .item:has-text("시작하기 아래에 회의록")')
  eq('history: steps rendered again from storage', await page.evaluate(() => [...document.querySelectorAll('.ai-a')].map((a) => [...a.querySelectorAll('.ai-step')].map((e) => e.className.replace('ai-step ', '')))),
    [['done', 'done w'], ['denied w'], ['done w', 'done w'], ['denied w']])
  eq('history: perm restored with the chat', await page.locator('.ai-perm-btn').textContent(), '편집 자동 허용')

  // ---- 10. 도구를 못 쓰는 모델: tools 없이 다시 보내고 알려 준다 ----
  await page.click('.ai-ib[title="새 채팅"]')
  queue = [{ error: [400, "'tools' is not supported with this model."], ifTools: true }, { text: '대화만 할 수 있어요.' }]
  const nreq10 = reqs.length
  await send('페이지 만들어 줘')
  await idle()
  ok(reqs.length === nreq10 + 2 && reqs[nreq10].tools && !reqs[nreq10 + 1].tools, 'no tools: resent without tools')
  ok(/도구 호출을 지원하지 않아/.test(await page.locator('.ai-a:last-child .ai-note').textContent()) && /대화만/.test(await page.locator('.ai-a:last-child .ai-md').textContent()), 'no tools: answer shown with a note')
  queue = [{ text: '또 대화' }]
  await send('다시')
  await idle()
  ok(!last().tools && !/careful agent/.test(last().messages[0].content), 'no tools: not offered again for this model')

  await page.screenshot({ path: H.tmp('shot-agent.png') })
  ok(reqs.length > 0 && reqs.map((r) => r._api).every((a) => a === 'responses'), 'OpenAI requests go through the Responses API', [...new Set(reqs.map((r) => r._api))])
  ok(!errs.length, 'no console errors', errs.slice(0, 5))
  await H.closeAll(); process.exit(H.fails() ? 1 : 0)
})()
