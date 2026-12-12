// 가짜 OpenAI: 테스트는 Chat Completions 모양으로 요청을 보고 답을 만든다. 앱은 OpenAI를 Responses API(/v1/responses)로 부르므로
// 그 요청을 Chat Completions 모양으로 바꿔 같은 처리기에 넘기고, 처리기가 준 답(JSON · SSE)을 Responses 모양으로 바꿔 돌려준다.
// Responses API를 받지 않는 모델로 Chat Completions에 바로 오는 요청은 그대로 넘긴다.
//   routeOpenAI(page, handler)   handler(route): route.request().postData()는 Chat Completions 본문, route.fulfill은 Chat Completions 답
//   요청 본문에는 _api: 'responses' | 'chat'이 붙는다(어느 길로 왔는지)

const textOf = (c) => (typeof c === 'string' ? c : Array.isArray(c) ? c.map((x) => (x && (x.text || '')) || '').join('') : '')

/** Responses 요청 본문 → Chat Completions 본문 */
function toChat(body) {
  const messages = []
  const input = typeof body.input === 'string' ? [{ role: 'user', content: body.input }] : Array.isArray(body.input) ? body.input : []
  let open = null // 도구 호출을 받는 중인 assistant 메시지
  for (const it of input) {
    if (!it || typeof it !== 'object') continue
    if (it.type === 'function_call') {
      if (!open) { open = { role: 'assistant', content: null, tool_calls: [] }; messages.push(open) }
      open.tool_calls.push({ id: it.call_id, type: 'function', function: { name: it.name, arguments: it.arguments } })
      continue
    }
    if (it.type === 'reasoning') continue
    if (it.type === 'function_call_output') { open = null; messages.push({ role: 'tool', tool_call_id: it.call_id, content: it.output }); continue }
    const role = it.role === 'developer' ? 'system' : it.role
    if (role === 'assistant') { open = { role: 'assistant', content: textOf(it.content) || null, tool_calls: [] }; messages.push(open); continue }
    open = null
    messages.push({ role, content: textOf(it.content) })
  }
  for (const m of messages) if (m.tool_calls && !m.tool_calls.length) delete m.tool_calls
  const tools = Array.isArray(body.tools) ? body.tools.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.parameters } })) : undefined
  return { model: body.model, stream: !!body.stream, messages, ...(tools ? { tools } : null), _api: 'responses', _raw: body }
}

const ev = (o) => `event: ${o.type}\ndata: ${JSON.stringify(o)}\n\n`
/** Chat Completions 답(JSON 또는 SSE 글) → Responses 답 */
function toResponses(opts) {
  if ((opts.status || 200) !== 200) return opts
  const headers = { ...(opts.headers || {}) }
  const ct = String(headers['content-type'] || '')
  const out = (text, calls) => [
    ...(text ? [{ type: 'message', id: 'msg_1', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text, annotations: [] }] }] : []),
    ...calls.map((c, i) => ({ type: 'function_call', id: 'fc_' + (i + 1), call_id: c.id, name: c.name, arguments: c.args, status: 'completed' })),
  ]
  if (!/event-stream/.test(ct)) {
    const j = JSON.parse(opts.body || '{}')
    if (j.error) return opts
    const m = (j.choices && j.choices[0] && j.choices[0].message) || {}
    const calls = (m.tool_calls || []).map((c) => ({ id: c.id, name: c.function.name, args: c.function.arguments }))
    return { ...opts, body: JSON.stringify({ id: 'resp_1', object: 'response', status: 'completed', output: out(m.content || '', calls) }) }
  }
  let text = '', body = ''
  const calls = []
  for (const line of String(opts.body || '').split('\n')) {
    if (!line.startsWith('data:')) continue
    const d = line.slice(5).trim()
    if (!d || d === '[DONE]') continue
    const j = JSON.parse(d)
    if (j.error) { body += ev({ type: 'error', message: j.error.message || String(j.error) }); continue }
    const delta = j.choices && j.choices[0] && j.choices[0].delta
    if (!delta) continue
    if (typeof delta.content === 'string' && delta.content) { text += delta.content; body += ev({ type: 'response.output_text.delta', item_id: 'msg_1', output_index: 0, content_index: 0, delta: delta.content }) }
    for (const t of delta.tool_calls || []) {
      const i = Number.isInteger(t.index) ? t.index : calls.length
      const c = calls[i] || (calls[i] = { id: '', name: '', args: '' })
      if (t.id) c.id = t.id
      if (t.function && t.function.name) c.name += t.function.name
      if (t.function && typeof t.function.arguments === 'string') c.args += t.function.arguments
    }
  }
  const output = out(text, calls.filter(Boolean))
  output.forEach((item, i) => { body += ev({ type: 'response.output_item.done', output_index: i, item }) })
  body += ev({ type: 'response.completed', response: { id: 'resp_1', object: 'response', status: 'completed', output } })
  return { ...opts, headers, body }
}

async function routeOpenAI(page, handler) {
  await page.route('https://api.openai.com/v1/chat/completions', async (route) => {
    const req = route.request()
    if (req.method() !== 'POST') return handler(route)
    const body = JSON.parse(req.postData() || '{}')
    const fake = { method: () => req.method(), headers: () => req.headers(), url: () => req.url(), postData: () => JSON.stringify({ ...body, _api: 'chat' }) }
    return handler({ request: () => fake, fulfill: (o) => route.fulfill(o), abort: (e) => route.abort(e) })
  })
  await page.route('https://api.openai.com/v1/responses', async (route) => {
    const req = route.request()
    if (req.method() !== 'POST') return handler(route)
    const body = toChat(JSON.parse(req.postData() || '{}'))
    const fake = { method: () => req.method(), headers: () => req.headers(), url: () => req.url(), postData: () => JSON.stringify(body) }
    return handler({ request: () => fake, fulfill: (o) => route.fulfill(toResponses(o)), abort: (e) => route.abort(e) })
  })
}

module.exports = { routeOpenAI, toChat, toResponses }
