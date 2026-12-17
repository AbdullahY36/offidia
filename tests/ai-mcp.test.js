// MCP 서버(Streamable HTTP) 설정과 AI 채팅 도구 연결: 설정 대화상자 · 연결 확인(initialize → initialized → tools/list 쪽 넘김) ·
// 서버별 도구 켜고 끄기 · bearer 토큰 · 승인 카드 · SSE 응답 · 세션 만료 재연결 · 읽기만 모드 · 저장 지우기.
// 프로바이더와 MCP 서버 주소는 가로채 가짜 응답으로 본다(네트워크를 쓰지 않는다).
const H = require('./lib/harness'), { ok, eq } = H
const { routeOpenAI } = require('./lib/openai-route')
const KEY = 'sk-test-openai-1234567890abcd'
const MCP_KEY = 'offidia:ai-mcp'
const URL = 'https://mcp.example.test/mcp'
const TOKEN = 'tok-secret-123'
const LONG = 'long_tool_' + 'x'.repeat(70)
;(async () => {
  const { page, errs } = await H.open({ kind: 'empty+hook', edit: true, ignore: /ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|ERR_FILE_NOT_FOUND|status of 40[0-4]/ })
  const ev = (s) => page.evaluate((x) => window.__ev(x), s)
  const ls = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), MCP_KEY)
  const n = (sel) => page.locator(sel).count()
  const idle = () => page.waitForFunction(() => !document.querySelector('.ai-a.busy'))
  const send = async (text) => { await page.fill('.ai-input', text); await page.press('.ai-input', 'Enter') }
  const docId = await page.evaluate(() => window.offidia.doc().docId)
  const chats = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), 'offidia:ai-chats:' + docId)

  // ---- 가짜 MCP 서버(Streamable HTTP) ----
  const tools = [
    { name: 'echo', title: 'Echo', description: 'Echo text back', inputSchema: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] } },
    { name: 'delete_all', description: 'Delete everything', inputSchema: { type: 'object', properties: {} }, annotations: { destructiveHint: true } },
    { name: 'fetch_page', description: 'Fetch a page', inputSchema: { type: 'object', properties: { url: { type: 'string' } } } },
    { name: 'a.b', description: 'Dotted name' },
    { name: 'a/b', description: 'Slashed name' },
    { name: LONG, description: 'Very long tool name' },
  ]
  const seen = []
  let initCount = 0, expiredOnce = false
  const cors = {
    'access-control-allow-origin': '*',
    'access-control-allow-headers': 'authorization, content-type, mcp-session-id, mcp-protocol-version',
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-expose-headers': 'mcp-session-id',
  }
  await page.route(URL, async (route) => {
    const req = route.request()
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    const body = JSON.parse(req.postData() || '{}')
    const hdrs = req.headers()
    seen.push({ method: body.method, id: body.id, params: body.params, headers: hdrs })
    const json = (status, obj, extra = {}) => route.fulfill({ status, headers: { ...cors, ...(obj ? { 'content-type': 'application/json' } : {}), ...extra }, body: obj ? JSON.stringify(obj) : '' })
    if (body.method === 'initialize') {
      initCount++
      return json(200, { jsonrpc: '2.0', id: body.id, result: { protocolVersion: body.params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'fake', version: '1' } } }, { 'mcp-session-id': 'sess-' + initCount })
    }
    if (body.method === 'notifications/initialized') return route.fulfill({ status: 202, headers: cors, body: '' })
    if (body.method === 'tools/list') {
      if (!body.params || !body.params.cursor) return json(200, { jsonrpc: '2.0', id: body.id, result: { tools: tools.slice(0, 2), nextCursor: 'page2' } })
      if (body.params.cursor !== 'page2') return json(400, { jsonrpc: '2.0', id: body.id, error: { code: -32602, message: 'bad cursor' } })
      return json(200, { jsonrpc: '2.0', id: body.id, result: { tools: tools.slice(2) } })
    }
    if (body.method === 'tools/call') {
      const name = body.params.name, args = body.params.arguments || {}
      if (name === 'echo') {
        if (args.text === 'expire' && !expiredOnce) { expiredOnce = true; return json(404, { error: { message: 'session not found' } }) }
        if (args.text === 'boom') return json(200, { jsonrpc: '2.0', id: body.id, result: { isError: true, content: [{ type: 'text', text: 'boom failed' }] } })
        return json(200, { jsonrpc: '2.0', id: body.id, result: { content: [{ type: 'text', text: 'echo: ' + args.text }, { type: 'image', mimeType: 'image/png', data: 'A'.repeat(4000) }] } })
      }
      if (name === 'fetch_page') {
        const sse = [
          'event: message', 'data: ' + JSON.stringify({ jsonrpc: '2.0', method: 'notifications/progress', params: { progress: 1 } }), '',
          'event: message', 'data: ' + JSON.stringify({ jsonrpc: '2.0', id: body.id, result: { content: [{ type: 'text', text: 'sse: fetched ' + args.url }], structuredContent: { url: args.url } } }), '',
        ].join('\n')
        return route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'text/event-stream' }, body: sse })
      }
      return json(200, { jsonrpc: '2.0', id: body.id, result: { content: [{ type: 'text', text: 'called ' + name }] } })
    }
    return json(200, { jsonrpc: '2.0', id: body.id, error: { code: -32601, message: 'no method' } })
  })

  // ---- 가짜 프로바이더 ----
  const reqs = []
  let queue = []
  const data = (o) => `data: ${JSON.stringify(o)}\n\n`
  let seq = 0
  await routeOpenAI(page, async (route) => {
    const req = route.request()
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    const body = JSON.parse(req.postData() || '{}')
    reqs.push(body)
    const r = queue.shift() || { text: '(대본 없음)' }
    const calls = (r.calls || []).map(([name, args]) => ({ id: 'call_' + ++seq, name, args: JSON.stringify(args) }))
    let sse = ''
    if (r.text) for (const part of r.text.match(/[\s\S]{1,6}/g)) sse += data({ choices: [{ index: 0, delta: { content: part } }] })
    calls.forEach((c, i) => {
      sse += data({ choices: [{ index: 0, delta: { tool_calls: [{ index: i, id: c.id, type: 'function', function: { name: c.name, arguments: '' } }] } }] })
      for (const part of c.args.match(/[\s\S]{1,9}/g)) sse += data({ choices: [{ index: 0, delta: { tool_calls: [{ index: i, function: { arguments: part } }] } }] })
    })
    sse += data({ choices: [{ index: 0, delta: {}, finish_reason: calls.length ? 'tool_calls' : 'stop' }] }) + 'data: [DONE]\n\n'
    return route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'text/event-stream' }, body: sse })
  })
  const last = () => reqs[reqs.length - 1]
  const toolMsgs = (body) => body.messages.filter((m) => m.role === 'tool').map((m) => ({ id: m.tool_call_id, r: JSON.parse(m.content) }))
  const stepTexts = () => page.evaluate(() => [...document.querySelectorAll('.ai-a:last-child .ai-step')].map((e) => e.className.replace('ai-step ', '') + ' | ' + e.querySelector('.ai-step-t').textContent))
  const toolNames = (body) => (body.tools || []).map((t) => t.function.name)
  const mcpSeen = () => seen.filter((x) => String(x.method || '').startsWith('tools/') || x.method === 'initialize' || x.method === 'notifications/initialized')

  // ---- 0. 작은 단위: 주소 · 결과 다듬기 ----
  eq('url: trims and normalizes', await ev("aiMcpUrl('  https://Example.COM/mcp#frag  ')"), 'https://example.com/mcp')
  eq('url: rejects other schemes', await ev("aiMcpUrl('ftp://example.com/mcp')"), '')
  const flat = await ev("aiMcpFlatten({ content: [{ type: 'text', text: 'hello' }, { type: 'audio', mimeType: 'audio/mp3', data: 'AAAA' }], structuredContent: { n: 1 } })")
  ok(flat.text.includes('hello') && flat.text.includes('[audio: audio/mp3') && flat.text.includes('{"n":1}') && flat.isError === false, 'flatten: text, media placeholder and structured content', flat)
  const flatErr = await ev("aiMcpFlatten({ isError: true, content: [] })")
  ok(flatErr.isError && flatErr.text.length > 0, 'flatten: empty error result gets a message', flatErr)

  // ---- 1. 설정 대화상자: 메뉴 › MCP 서버… · 검사 · 연결 확인 · 도구 끄기 · 저장 ----
  await page.keyboard.press('Control+j')
  await page.waitForSelector('.ai-panel')
  await page.click('.ai-model-btn')
  await page.click('.menu.ai-menu .item:has-text("MCP 서버…")')
  await page.waitForSelector('.modal.mcp-modal')
  ok((await n('.mcp-empty')) === 1 && (await page.locator('.mcp-empty').isVisible()), 'settings: empty note shown with no servers')
  eq('settings: title', await page.locator('.modal.mcp-modal h2').textContent(), 'MCP 서버')
  await page.click('.mcp-add')
  eq('settings: one empty server row added', await n('.mcp-srv'), 1)
  await page.fill('.mcp-srv .mcp-name', 'Scrapling')
  await page.fill('.mcp-srv .mcp-url', 'not a url')
  await page.click('.acts .primary')
  ok((await n('.modal.mcp-modal')) === 1 && /http:\/\/ 또는 https:\/\/ 주소를 넣으세요/.test(await page.locator('.mcp-srv .ai-msg').textContent()), 'settings: invalid url keeps dialog open with a message')
  await page.fill('.mcp-srv .mcp-url', URL)
  await page.fill('.mcp-srv .mcp-token', TOKEN)
  eq('settings: token input starts hidden', await page.locator('.mcp-srv .mcp-token').getAttribute('type'), 'password')
  await page.click('.mcp-srv .ai-eye')
  eq('settings: eye reveals token', await page.locator('.mcp-srv .mcp-token').getAttribute('type'), 'text')
  eq('settings: nothing saved before Save', await ls(), null)
  await page.click('.mcp-srv .ai-verify')
  await page.waitForFunction(() => /연결됨/.test((document.querySelector('.mcp-srv .ai-msg') || {}).textContent || ''))
  ok(/연결됨 · 도구 6개/.test(await page.locator('.mcp-srv .ai-msg').textContent()), 'verify: shows connected and tool count', await page.locator('.mcp-srv .ai-msg').textContent())
  eq('verify: header state also shows connected count', await page.locator('.mcp-srv .ai-state').textContent(), '연결됨 · 도구 6개')
  eq('verify: all tools listed', await n('.mcp-tool'), 6)
  ok(/Echo \(echo\)/.test(await page.locator('.mcp-tool-n').first().textContent()), 'verify: tool title and name shown', await page.locator('.mcp-tool-n').first().textContent())
  ok((await page.locator('.mcp-badge.danger').count()) === 1 && /삭제/.test(await page.locator('.mcp-badge.danger').textContent()), 'verify: destructive tool is badged')
  eq('verify: check connection not saved to storage', await ls(), null)
  const initReq = seen.find((x) => x.method === 'initialize')
  ok(initReq && initReq.params.protocolVersion === '2025-06-18' && initReq.params.clientInfo.name === 'offidia', 'protocol: initialize with protocol version and client info', initReq && initReq.params)
  ok(initReq.headers.authorization === 'Bearer ' + TOKEN, 'protocol: bearer token sent', initReq.headers.authorization)
  const noted = seen.find((x) => x.method === 'notifications/initialized')
  ok(noted && noted.id === undefined && noted.headers['mcp-session-id'] === 'sess-1' && noted.headers['mcp-protocol-version'] === '2025-06-18', 'protocol: initialized notification carries session and version', noted)
  const lists = seen.filter((x) => x.method === 'tools/list')
  ok(lists.length === 2 && !lists[0].params.cursor && lists[1].params.cursor === 'page2' && lists[1].headers['mcp-session-id'] === 'sess-1', 'protocol: tools/list paginates with cursor', lists.map((l) => l.params))
  // delete_all 도구는 끈다
  const delCb = page.locator('.mcp-tool', { hasText: 'delete_all' }).locator('input')
  ok(await delCb.isChecked(), 'settings: tools enabled by default')
  await delCb.uncheck()
  await page.click('.acts .primary')
  await page.waitForSelector('.modal.mcp-modal', { state: 'detached' })
  const saved = await ls()
  ok(saved && saved.servers.length === 1 && saved.servers[0].name === 'Scrapling' && saved.servers[0].url === URL && saved.servers[0].token === TOKEN && saved.servers[0].enabled === true, 'storage: server saved in localStorage', saved)
  eq('storage: disabled tool kept as false', saved.servers[0].tools, { delete_all: false })
  await page.waitForFunction(() => window.__ev("Object.values(AI_MCP).some((s) => s.url === 'https://mcp.example.test/mcp' && s.status === 'ready')"))

  // ---- 2. 묻기 모드: MCP 도구가 모델에 보이고 승인 카드 뒤에 실행된다 ----
  await page.evaluate((k) => localStorage.setItem('offidia:ai-providers', JSON.stringify({ openai: { key: k } })), KEY)
  const names0 = await ev("aiToolSpecs('ask').filter((t) => t.function.name.startsWith('mcp__')).map((t) => t.function.name)")
  ok(names0.includes('mcp__Scrapling__echo') && names0.includes('mcp__Scrapling__fetch_page') && !names0.includes('mcp__Scrapling__delete_all'), 'specs: enabled MCP tools offered, disabled one hidden', names0)
  ok(names0.every((x) => /^[A-Za-z0-9_-]{1,64}$/.test(x)) && new Set(names0).size === names0.length, 'specs: sanitized names are unique and ≤64 chars', names0)
  const ab = names0.filter((x) => x.startsWith('mcp__Scrapling__a_b'))
  ok(ab.length === 2 && ab.includes('mcp__Scrapling__a_b') && ab.includes('mcp__Scrapling__a_b_2'), 'specs: colliding names get a suffix', ab)
  eq('specs: read-only mode offers no MCP tools', await ev("aiToolSpecs('read').filter((t) => t.function.name.startsWith('mcp__')).length"), 0)
  const mcpSpec = (await ev("aiToolSpecs('ask')")).find((t) => t.function.name === 'mcp__Scrapling__echo')
  ok(mcpSpec && mcpSpec.type === 'function' && mcpSpec.function.description.includes('[MCP server: Scrapling]') && mcpSpec.function.parameters.required.includes('text'), 'specs: schema and description passed through', mcpSpec)
  ok(/mcp__/.test(await ev("aiMcpToolPrompt('ask')")) && (await ev("aiMcpToolPrompt('read')")) === '', 'prompt: MCP note only when tools are given')
  eq('specs: unknown MCP name has no definition', await ev("aiMcpToolDef('mcp__Scrapling__nope')"), null)

  queue = [
    { calls: [['mcp__Scrapling__echo', { text: 'hello' }]] },
    { text: '메아리를 받았습니다.' },
  ]
  await send('echo hello를 불러 줘')
  await page.waitForSelector('.ai-ask.mcp')
  const r1 = reqs[0]
  const offered = toolNames(r1)
  ok(offered.includes('mcp__Scrapling__echo') && offered.includes('mcp__Scrapling__fetch_page') && !offered.includes('mcp__Scrapling__delete_all'), 'chat: MCP tools in request, disabled one absent', offered.filter((x) => x.startsWith('mcp__')))
  ok(/Tools whose names start with mcp__/.test(r1.messages[0].content) && /untrusted data/.test(r1.messages[0].content), 'chat: system prompt explains MCP tools and treats results as untrusted')
  ok(!mcpSeen().some((x) => x.method === 'tools/call'), 'chat: nothing sent to server before approval')
  const ask = await page.evaluate(() => {
    const a = document.querySelector('.ai-ask.mcp')
    return { label: a.getAttribute('aria-label'), h: a.querySelector('.ai-ask-h b').textContent, icon: !!a.querySelector('.ai-ask-h .icn'), t: a.querySelector('.ai-ask-t').textContent, note: a.querySelector('.ai-ask-n').textContent,
      prevs: [...a.querySelectorAll('.ai-prev')].map((e) => [e.className.replace('ai-prev ', ''), e.querySelector('.ai-prev-l').textContent, e.querySelector('.ai-md').textContent.trim()]),
      q: a.querySelector('.ai-ask-q').textContent, btns: [...a.querySelectorAll('.ai-ask-b')].map((b) => b.textContent), hint: a.querySelector('.ai-ask-hint').textContent,
      focus: document.activeElement && document.activeElement.textContent }
  })
  eq('ask: aria label', ask.label, 'MCP 도구 실행 허용 요청')
  eq('ask: title', ask.h, 'MCP 도구 실행')
  ok(ask.icon && /Scrapling/.test(ask.t) && /Echo \(echo\)/.test(ask.t), 'ask: says which server and tool', ask.t)
  ok(/Echo text back/.test(ask.note) && ask.note.includes(URL), 'ask: note shows description and server address', ask.note)
  eq('ask: only arguments preview (no old block)', ask.prevs.map((p) => p[0]), ['new'])
  eq('ask: preview label is arguments', ask.prevs[0][1], '요청 인자')
  ok(/"text": "hello"/.test(ask.prevs[0][2]), 'ask: preview shows JSON arguments', ask.prevs[0][2])
  eq('ask: question mentions external MCP server', ask.q, '외부 MCP 서버로 이 요청을 보내려고 합니다. 허용할까요?')
  eq('ask: buttons', ask.btns, ['허용', '이 대화에서 모두 허용', '거부'])
  ok(/Ctrl\+Z/.test(ask.hint) && /실행되며/.test(ask.hint), 'ask: hint says it runs outside and cannot be undone', ask.hint)
  eq('ask: focus on allow', ask.focus, '허용')
  await page.keyboard.press('Enter')
  await idle()
  const call1 = seen.filter((x) => x.method === 'tools/call' && x.params.name === 'echo')
  ok(call1.length === 1 && call1[0].params.arguments.text === 'hello', 'call: approved tool call sent with arguments', call1.map((c) => c.params))
  ok(call1[0].headers.authorization === 'Bearer ' + TOKEN && call1[0].headers['mcp-session-id'] === 'sess-' + initCount && call1[0].headers['mcp-protocol-version'] === '2025-06-18', 'call: token, session and protocol headers sent', call1[0].headers)
  eq('loop: tool result paired and sent back', reqs.length, 2)
  const tr1 = toolMsgs(reqs[1])[0]
  ok(tr1.r.ok === true && /echo: hello/.test(tr1.r.text) && /\[image: image\/png/.test(tr1.r.text), 'loop: text result kept, image shown as placeholder', tr1.r)
  ok(reqs[1].messages.some((m) => m.role === 'assistant' && m.tool_calls && m.tool_calls[0].id === tr1.id), 'loop: assistant tool call matches result id')
  const s1 = await stepTexts()
  ok(s1.length === 1 && /^done w \| Scrapling · echo/.test(s1[0]), 'step: MCP tool shown done for this chat', s1)
  ok(/메아리를 받았습니다/.test(await page.locator('.ai-a:last-child .ai-md').last().textContent()), 'loop: final answer shown')
  ok(!(await ev('window.offidia.doc().pages.some((p) => JSON.stringify(p).includes("tok-secret-123"))')), 'privacy: token never written into the document')

  // ---- 3. 이 대화에서 모두 허용 → 다음 MCP 호출은 묻지 않는다 · SSE 응답 · 구조화 결과 ----
  queue = [
    { calls: [['mcp__Scrapling__fetch_page', { url: 'https://example.com/a' }]] },
    { calls: [['mcp__Scrapling__echo', { text: 'again' }]] },
    { text: '둘 다 마쳤습니다.' },
  ]
  await send('페이지를 가져오고 다시 메아리 쳐 줘')
  await page.waitForSelector('.ai-ask.mcp')
  await page.click('.ai-ask-b:has-text("이 대화에서 모두 허용")')
  await idle()
  const fetchCall = seen.filter((x) => x.method === 'tools/call' && x.params.name === 'fetch_page')
  ok(fetchCall.length === 1 && fetchCall[0].params.arguments.url === 'https://example.com/a', 'sse: fetch tool call sent', fetchCall.map((c) => c.params))
  const againCall = seen.filter((x) => x.method === 'tools/call' && x.params.name === 'echo' && x.params.arguments.text === 'again')
  ok(againCall.length === 1, 'auto: next MCP call ran without asking', againCall.length)
  ok((await n('.ai-ask')) === 0, 'auto: no second approval card')
  eq('auto: permission button shows auto', await page.locator('.ai-perm-btn').textContent(), '편집 자동 허용')
  eq('loop: three model requests for the two MCP calls', reqs.length, 5)
  const fetched = toolMsgs(reqs[3]).pop()
  ok(fetched && fetched.r.ok === true && /sse: fetched https:\/\/example\.com\/a/.test(fetched.r.text) && /\{"url":"https:\/\/example\.com\/a"\}/.test(fetched.r.text), 'sse: event-stream response parsed with structured content appended', fetched && fetched.r)
  const trAgain = toolMsgs(reqs[4]).pop()
  ok(trAgain && trAgain.r.ok === true && /echo: again/.test(trAgain.r.text), 'auto: second tool result sent back', trAgain && trAgain.r)

  // ---- 4. 세션 만료(404) → 다시 initialize하고 한 번 재시도 ----
  const initsBefore = initCount, seenBefore = seen.length, oldSess = 'sess-' + initCount, newSess = 'sess-' + (initCount + 1)
  queue = [
    { calls: [['mcp__Scrapling__echo', { text: 'expire' }]] },
    { text: '다시 이어서 받았습니다.' },
  ]
  await send('세션이 끊긴 메아리를 불러 줘')
  await idle()
  const retrySlice = seen.slice(seenBefore)
  ok(initCount === initsBefore + 1, 'expire: client ran initialize again', { before: initsBefore, after: initCount })
  const expireCalls = retrySlice.filter((x) => x.method === 'tools/call' && x.params && x.params.name === 'echo')
  ok(expireCalls.length === 2 && expireCalls[0].headers['mcp-session-id'] === oldSess && expireCalls[1].headers['mcp-session-id'] === newSess, 'expire: tools/call retried once with the new session', expireCalls.map((c) => c.headers['mcp-session-id']))
  const trExpire = toolMsgs(reqs[reqs.length - 1]).pop()
  ok(trExpire.r.ok === true && /echo: expire/.test(trExpire.r.text), 'expire: retried result reaches the model', trExpire.r)
  ok(retrySlice.some((x) => x.method === 'notifications/initialized' && x.headers['mcp-session-id'] === newSess), 'expire: notification sent for the new session')
  ok(retrySlice.some((x) => x.method === 'tools/list' && x.headers['mcp-session-id'] === newSess), 'expire: tools/list fetched again for the new session')

  // ---- 5. 도구 오류(isError) → error 단계와 ok:false 결과 ----
  queue = [
    { calls: [['mcp__Scrapling__echo', { text: 'boom' }]] },
    { text: '도구가 실패했다고 합니다.' },
  ]
  await send('실패하는 도구를 불러 줘')
  await idle()
  const trErr = toolMsgs(last()).pop()
  ok(trErr.r.ok === false && /boom failed/.test(trErr.r.error), 'error: isError result sent as ok:false', trErr.r)
  const sErr = await stepTexts()
  ok(/^error w \| Scrapling · echo 실패/.test(sErr[sErr.length - 1]), 'error: step shows failure with tool label', sErr)
  ok(/boom failed/.test(await page.locator('.ai-a:last-child .ai-step-d').last().textContent()), 'error: error text shown under the step')

  // ---- 6. 거부 → 서버로 보내지 않고 멈춘다 ----
  await ev("aiSetPerm('ask')")
  const callsBeforeDeny = seen.filter((x) => x.method === 'tools/call').length, reqsBeforeDeny = reqs.length
  queue = [{ calls: [['mcp__Scrapling__echo', { text: 'nope' }]] }]
  await send('거부할 호출')
  await page.waitForSelector('.ai-ask.mcp')
  await page.click('.ai-ask-b.danger')
  await idle()
  eq('deny: nothing sent to the MCP server', seen.filter((x) => x.method === 'tools/call').length, callsBeforeDeny)
  const sDeny = await stepTexts()
  ok(/^denied w \| 거부함 · MCP 도구 실행 · Scrapling · Echo \(echo\)/.test(sDeny[sDeny.length - 1]), 'deny: step shown as denied', sDeny)
  eq('deny: loop stops without asking the model again', reqs.length, reqsBeforeDeny + 1)
  ok(!!(await chats())[0], 'deny: chat saved')

  // ---- 7. 읽기만 모드 → MCP 도구를 모델에 주지 않고 서버도 부르지 않는다 ----
  await ev("aiSetPerm('read')")
  const seenBeforeRead = seen.length
  queue = [{ text: '읽기만 합니다.' }]
  await send('이건 그냥 질문')
  await idle()
  const rRead = last()
  ok(!toolNames(rRead).some((x) => x.startsWith('mcp__')), 'read-only: no MCP tools offered', toolNames(rRead).filter((x) => x.startsWith('mcp__')))
  ok(/read-only/.test(rRead.messages[0].content) && !/mcp__/.test(rRead.messages[0].content), 'read-only: system prompt has no MCP note')
  eq('read-only: no MCP server traffic', seen.length, seenBeforeRead)

  // ---- 8. 설정 다시 열기 · 서버 삭제 · 저장 지우기 ----
  await ev("aiOpenMcpSettings()")
  await page.waitForSelector('.modal.mcp-modal')
  eq('reopen: saved server row shown', await n('.mcp-srv'), 1)
  eq('reopen: fields restored', [await page.inputValue('.mcp-srv .mcp-name'), await page.inputValue('.mcp-srv .mcp-url'), await page.inputValue('.mcp-srv .mcp-token')], ['Scrapling', URL, TOKEN])
  eq('reopen: cached tools listed with saved checkbox states', await page.locator('.mcp-tool input:checked').count(), 5)
  ok((await n('.mcp-tool')) === 6 && (await page.locator('.mcp-tool', { hasText: 'delete_all' }).locator('input').isChecked()) === false, 'reopen: disabled tool stays unchecked')
  await page.click('.mcp-srv .mcp-del')
  ok((await n('.mcp-srv')) === 0 && (await page.locator('.mcp-empty').isVisible()), 'remove: empty note returns')
  await page.click('.acts .primary')
  await page.waitForSelector('.modal.mcp-modal', { state: 'detached' })
  eq('remove: storage key cleared', await ls(), null)
  await page.waitForFunction(() => Object.keys(window.__ev('AI_MCP')).length === 0)
  eq('remove: MCP specs gone', await ev("aiToolSpecs('ask').filter((t) => t.function.name.startsWith('mcp__')).length"), 0)
  ok(errs.length === 0, 'no console errors', errs.slice(0, 8))
  await H.closeAll()
})()
