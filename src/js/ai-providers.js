// ---- AI 프로바이더: OpenAI · OpenRouter API 키 -------------------------------------------
// AI 기능이 부를 프로바이더, API 키, 기본 모델을 정한다(⋯ 메뉴 › 설정 › AI 프로바이더).
// 키는 비밀이라 문서(이 HTML 파일의 #offidia-doc)에는 넣지 않고 이 브라우저의 localStorage에만 둔다.
// 그래서 파일을 저장 · 내보내기 · 사본 다운로드 · 공유해도 키는 따라가지 않는다(테마 설정과 같은 자리).
// 저장 모양: { active: 'openai'|'openrouter', openai: { key, model }, openrouter: { key, model } } (빈 값은 빼고 적는다)
// 두 곳 모두 OpenAI 호환 API(…/chat/completions, …/models)여서 주소(base)만 다르다.
// 다른 기능은 aiProvider()로 지금 쓸 설정을, aiHeaders()로 요청 머리글을 얻는다.
const AI_KEY = 'offidia:ai-providers'
const AI_PROVIDERS = {
  openai: { name: 'OpenAI', base: 'https://api.openai.com/v1', keyUrl: 'https://platform.openai.com/api-keys', keyHint: 'sk-…' },
  openrouter: { name: 'OpenRouter', base: 'https://openrouter.ai/api/v1', keyUrl: 'https://openrouter.ai/settings/keys', keyHint: 'sk-or-…' },
}
const AI_IDS = Object.keys(AI_PROVIDERS)
const AI_TIMEOUT = 15000

/** 저장된 설정(모양을 맞춰서). 키 · 모델은 늘 문자열 */
function aiSettings() {
  const raw = lsGet(AI_KEY, null), s = { active: '' }
  for (const id of AI_IDS) {
    const v = isObj(raw) && isObj(raw[id]) ? raw[id] : {}
    s[id] = { key: str(v.key).trim(), model: str(v.model).trim() }
  }
  if (isObj(raw) && AI_IDS.includes(raw.active)) s.active = raw.active
  return s
}
function aiSaveSettings(s) {
  const out = {}
  for (const id of AI_IDS) {
    const v = s[id] || {}, key = str(v.key).trim(), model = str(v.model).trim()
    if (key || model) out[id] = { ...(key ? { key } : null), ...(model ? { model } : null) }
  }
  if (AI_IDS.includes(s.active) && Object.keys(out).length) out.active = s.active
  lsSet(AI_KEY, Object.keys(out).length ? out : null)
}
/** 지금 쓸 프로바이더 { id, name, base, key, model } — 고른 곳에 키가 없으면 키가 있는 다른 곳, 아무 데도 없으면 null.
 *  id를 주면 그곳만 본다. */
function aiProvider(id) {
  const s = aiSettings()
  const pick = id ? [id] : [s.active, ...AI_IDS].filter(Boolean)
  for (const k of pick) {
    if (!AI_PROVIDERS[k] || !s[k].key) continue
    const p = AI_PROVIDERS[k]
    return { id: k, name: p.name, base: p.base, key: s[k].key, model: s[k].model }
  }
  return null
}
/** 프로바이더 요청 머리글 */
function aiHeaders(p, json = true) {
  return { Authorization: 'Bearer ' + p.key, ...(json ? { 'Content-Type': 'application/json' } : null) }
}
/** 키 끝 네 자리만 보인다 */
const aiMask = (key) => (key ? '…' + key.slice(-4) : '')
/** ⋯ 메뉴의 한 줄 상태 */
function aiStatusHint() {
  const p = aiProvider()
  return p ? tt('{name} 사용 중', { name: p.name }) + (p.model ? ' · ' + p.model : '') : tt('키를 넣지 않음')
}
/** 키 모양이 다른 곳의 것처럼 보이면 알려 줄 글(확인만 돕는다. 저장은 막지 않는다) */
function aiKeyWarn(id, key) {
  if (!key) return ''
  if (/\s/.test(key)) return tt('키 가운데에 빈칸이 있습니다')
  if (id === 'openai' && key.startsWith('sk-or-')) return tt('{name} 키처럼 보입니다', { name: 'OpenRouter' })
  if (id === 'openrouter' && key.startsWith('sk-') && !key.startsWith('sk-or-')) return tt('{name} 키처럼 보입니다', { name: 'OpenAI' })
  return ''
}

/** 시간 제한이 있는 fetch. 응답 JSON(읽지 못하면 null)과 상태를 돌려준다 */
async function aiFetchJson(url, opt = {}) {
  const ctl = typeof AbortController === 'function' ? new AbortController() : null
  const timer = ctl && setTimeout(() => ctl.abort(), AI_TIMEOUT)
  try {
    const r = await fetch(url, { ...opt, signal: ctl ? ctl.signal : undefined, credentials: 'omit', referrerPolicy: 'no-referrer' })
    let data = null
    try { data = await r.json() } catch { /* 본문이 JSON이 아님 */ }
    return { status: r.status, ok: r.ok, data }
  } finally { clearTimeout(timer) }
}
/** 오류 응답의 사람이 읽을 메시지. OpenRouter는 원래 프로바이더의 말을 error.metadata.raw에 담는다(앞부분만 붙인다) */
function aiErrorMsg(data) {
  const e = data && isObj(data.error) ? data.error : null
  if (!e) return ''
  let m = str(e.message)
  const md = isObj(e.metadata) ? e.metadata : {}
  let raw = typeof md.raw === 'string' ? md.raw : md.raw != null ? JSON.stringify(md.raw) : ''
  try { const j = JSON.parse(raw); const x = j && (isObj(j.error) ? j.error.message : j.message); if (typeof x === 'string' && x) raw = x } catch { /* 글 그대로 */ }
  raw = raw.replace(/\s+/g, ' ').trim()
  if (raw && !m.includes(raw)) m += (m ? ' — ' : '') + (md.provider_name ? str(md.provider_name) + ': ' : '') + (raw.length > 400 ? raw.slice(0, 400) + '…' : raw)
  return m
}
function aiErrorText(res) {
  const m = aiErrorMsg(res.data)
  if (res.status === 401 || res.status === 403) return tt('키가 맞지 않거나 권한이 없습니다') + (m ? ` (${m})` : '')
  if (res.status === 429) return tt('요청이 너무 많거나 한도를 넘었습니다') + (m ? ` (${m})` : '')
  return `HTTP ${res.status}` + (m ? ` · ${m}` : '')
}
const aiNetText = (e) => (e && e.name === 'AbortError' ? tt('응답이 없습니다(시간 초과)') : navigator.onLine === false ? tt('오프라인입니다') : tt('연결하지 못했습니다(네트워크 · 방화벽 · 확장 프로그램을 확인하세요)'))
/** 키를 실제로 써 본다 → { ok, msg }. 받은 모델 목록은 aiModelCache에 둔다(모델 칸의 고르기 목록 · 도구 지원 표시).
 *  키는 그 프로바이더 주소로만 보낸다 */
async function aiVerify(id, key) {
  const p = AI_PROVIDERS[id]
  key = str(key).trim()
  if (!p) return { ok: false, msg: tt('모르는 프로바이더입니다') }
  if (!key) return { ok: false, msg: tt('키를 넣으세요') }
  if (navigator.onLine === false) return { ok: false, msg: tt('오프라인입니다') }
  const tools = (list) => list.filter((m) => aiToolSupport(id, m).tools === 'yes').length
  const counts = (list) => tt('모델 {n}개', { n: list.length }) + (list.length ? ` (${tt('도구를 쓰는 모델 {n}개', { n: tools(list) })})` : '')
  try {
    if (id === 'openai') {
      const res = await aiFetchModels(id, key)
      if (!res.ok) return { ok: false, msg: aiErrorText(res) }
      return { ok: true, msg: tt('연결됨') + ' · ' + counts(res.ids) }
    }
    // OpenRouter: /key 가 키를 확인한다(/models 는 키 없이도 열린다)
    const res = await aiFetchJson(p.base + '/key', { headers: aiHeaders({ key }, false) })
    if (!res.ok) return { ok: false, msg: aiErrorText(res) }
    const d = res.data && isObj(res.data.data) ? res.data.data : {}
    const usd = (v) => '$' + (Math.round(v * 100) / 100).toLocaleString(UI_LOCALE)
    const left = typeof d.limit_remaining === 'number' ? ' · ' + tt('남은 한도 {amount}', { amount: usd(d.limit_remaining) })
      : typeof d.usage === 'number' ? ' · ' + tt('사용 {amount}', { amount: usd(d.usage) }) : ''
    let ids = []
    try { const list = await aiFetchModels(id); if (list.ok) ids = list.ids } catch { /* 목록은 없어도 된다 */ }
    return { ok: true, msg: tt('연결됨') + (d.is_free_tier ? ' · ' + tt('무료 등급') : '') + left + (ids.length ? ' · ' + counts(ids) : '') }
  } catch (e) {
    return { ok: false, msg: aiNetText(e) }
  }
}

// ---- 모델이 도구(함수 호출)를 쓰는지 ----
// AI 채팅은 도구로 페이지를 읽고 바꾸므로, 도구를 못 쓰는 모델은 질문에 답만 한다. 모델을 고를 때 이것을 보인다.
// 아는 길은 차례로:
//  1. 써 본 결과: 채팅에서 tools를 받아 주었는지 · 거절했는지, 설정의 "직접 확인"(도구를 붙인 짧은 요청 한 번) — 이 브라우저에 기억한다
//  2. OpenRouter 모델 목록의 supported_parameters('tools')
//  3. OpenAI 목록에는 능력이 없어 모델 이름으로 짐작한다(확실한 것만. 나머지는 모름 → 직접 확인)
const AI_MODELS_KEY = 'offidia:ai-models' // { openai: { at, ids }, openrouter: { at, ids, notools, noimage } } 받은 모델 목록(비밀 아님)
const AI_TOOLS_KEY = 'offidia:ai-tool-support' // { 'openai:gpt-x': 1 도구 씀 | 0 못 씀 | -1 채팅 모델이 아님 } 써 보고 안 것
const AI_MODELS_TTL = 7 * 864e5 // 목록이 이보다 오래되었으면 설정을 열 때 다시 받는다
// 도구를 못 쓰는 모델이 돌려주는 오류. "도구를 지원하지 않는다"고 분명히 말할 때만 본다: 도구 정의(스키마)가 틀렸다거나
// 이전 도구 호출의 생각 서명이 빠졌다는 오류도 'tools'라는 말을 담고 있어, 넓게 잡으면 그런 오류를 "도구를 못 쓰는 모델"로 잘못 읽는다
const AI_NOTOOLS_RE = /no endpoints found that support tool|\b(tools?|tool[ _-]?(use|calls?|calling|choice)|function[ _-]?call\w*)['"]?\s+(is |are )?(not supported|unsupported)|\b(does not|doesn't|do not|cannot|can't) (support|use) (the )?['"]?(tools?|tool[ _-]?(use|calls?|calling)|function[ _-]?call\w*)|unsupported parameter:?\s*['"]?tools\b/i
const AI_NOCHAT_RE = /not a chat model|v1\/responses|only supported in|not supported in the v1\/chat/i // 채팅(chat/completions)에 못 쓰는 모델
const AI_NO_RESPONSES_RE = /responses api|not supported (with|by|in|for) (the )?(v1\/)?responses|(use|only supported in|supported only in) (the )?(v1\/)?chat[ /]completions/i // Responses API를 받지 않는 OpenAI 모델
const AI_TOOLS_UI = {
  yes: { icon: 'check', short: tt('도구 사용'), text: tt('도구를 씁니다 · 페이지를 읽고 바꾸는 일을 맡길 수 있습니다') },
  no: { icon: 'ban', short: tt('도구 못 씀'), text: tt('도구를 못 씁니다 · 질문에 답만 하고 페이지를 읽거나 바꾸지 못합니다') },
  nochat: { icon: 'ban', short: tt('채팅 불가'), text: tt('채팅 모델이 아닙니다(음성 · 이미지 · 임베딩 등)') },
  '': { icon: 'triangle-alert', short: tt('도구 확인 안 됨'), text: tt('도구를 쓰는지 아직 모릅니다') },
}
const AI_TOOLS_FROM = { tried: tt('써 보고 확인함'), list: tt('프로바이더의 모델 정보'), name: tt('모델 이름으로 짐작') }

/** 받아 둔 모델 목록 { at, ids, notools } | null */
function aiModelCache(id) {
  const all = lsGet(AI_MODELS_KEY, null), v = isObj(all) && isObj(all[id]) ? all[id] : null
  if (!v || !Array.isArray(v.ids)) return null
  const strs = (a) => (Array.isArray(a) ? a.filter((x) => typeof x === 'string' && x) : [])
  return { at: Number(v.at) || 0, ids: strs(v.ids), notools: strs(v.notools), noimage: strs(v.noimage) }
}
/** 모델 목록을 받아 둔다 → { ok, status, data, ids }. OpenAI는 키가 있어야 하고, OpenRouter 목록은 키 없이 받는다 */
async function aiFetchModels(id, key) {
  const p = AI_PROVIDERS[id]
  const res = await aiFetchJson(p.base + '/models', id === 'openai' ? { headers: aiHeaders({ key }, false) } : {})
  if (!res.ok) return { ...res, ids: [] }
  const list = res.data && Array.isArray(res.data.data) ? res.data.data.filter((m) => isObj(m) && typeof m.id === 'string' && m.id) : []
  const ids = list.map((m) => m.id).sort()
  // OpenRouter는 모델마다 받는 매개변수를 알려 준다(없으면 모른다고 보고 도구를 쓴다고 두지 않는다)
  const notools = id === 'openrouter' ? list.filter((m) => !Array.isArray(m.supported_parameters) || !m.supported_parameters.includes('tools')).map((m) => m.id).sort() : []
  // 받는 입력의 종류(architecture.input_modalities)를 알려 주는 모델 중 이미지를 받지 않는 것
  const noimage = list.filter((m) => isObj(m.architecture) && Array.isArray(m.architecture.input_modalities) && !m.architecture.input_modalities.includes('image')).map((m) => m.id).sort()
  const all = lsGet(AI_MODELS_KEY, null)
  lsSet(AI_MODELS_KEY, { ...(isObj(all) ? all : null), [id]: { at: Date.now(), ids, ...(notools.length ? { notools } : null), ...(noimage.length ? { noimage } : null) } })
  return { ...res, ids }
}
/** OpenAI 모델 이름으로 짐작 → 'yes' | 'no' | 'nochat' | ''(모름). 미세 조정 모델(ft:기반:…)은 기반 이름으로 본다 */
function aiGuessOpenAi(model) {
  const m = model.toLowerCase().replace(/^ft:/, '').split(':')[0]
  // deep-research는 웹 검색 도구를 붙여야만, computer-use는 컴퓨터 도구로만 부를 수 있다
  if (/embedding|whisper|tts|transcribe|dall-e|image|moderation|^davinci|^babbage|instruct|realtime|^sora|computer-use|deep-research/.test(m)) return 'nochat'
  if (/^(o1-mini|o1-preview|chatgpt-4o)/.test(m)) return 'no'
  if (/search|audio|chat-latest/.test(m)) return '' // 도구를 받는지 갈리는 갈래(-pro · codex는 Responses API로 부르므로 쓴다)
  return /^(gpt-\d|o\d)/.test(m) ? 'yes' : ''
}
/** 모델이 도구를 쓰는지 → { tools: 'yes'|'no'|'nochat'|'', from: 'tried'|'list'|'name'|'' } */
function aiToolSupport(id, model) {
  model = str(model).trim()
  if (!model || !AI_PROVIDERS[id]) return { tools: '', from: '' }
  const tried = lsGet(AI_TOOLS_KEY, null), v = isObj(tried) ? tried[id + ':' + model] : undefined
  if (v === 1 || v === 0 || v === -1) return { tools: v === 1 ? 'yes' : v === 0 ? 'no' : 'nochat', from: 'tried' }
  if (id === 'openrouter') {
    const c = aiModelCache(id)
    // '모델:free' · ':online' 같은 갈래가 목록에 없으면 바탕 모델로 본다
    if (c) for (const m of [model, model.replace(/:[^/]*$/, '')]) if (c.ids.includes(m)) return { tools: c.notools.includes(m) ? 'no' : 'yes', from: 'list' }
    return { tools: '', from: '' }
  }
  const g = aiGuessOpenAi(model)
  return { tools: g, from: g ? 'name' : '' }
}
/** 써 보고 안 것을 기억한다. tools: 'yes' | 'no' | 'nochat' */
function aiLearnTools(id, model, tools) {
  const k = id + ':' + str(model).trim(), v = tools === 'yes' ? 1 : tools === 'no' ? 0 : tools === 'nochat' ? -1 : null
  const all = lsGet(AI_TOOLS_KEY, null), next = isObj(all) ? { ...all } : {}
  if (v == null || next[k] === v) return
  next[k] = v
  const keys = Object.keys(next)
  if (keys.length > 200) for (const x of keys.slice(0, keys.length - 200)) delete next[x] // 오래된 것부터 덜어 낸다
  lsSet(AI_TOOLS_KEY, next)
}
// ---- 모델이 이미지를 읽는지 ----
// 첨부 · view_images가 쓴다. 못 읽는 줄 알면 이미지를 글 표시로 바꿔 보내고 view_images를 주지 않는다. 아는 길은 차례로:
//  써 본 결과(이미지를 받아 주었는지 · 오류로 거절했는지) → OpenRouter 목록의 input_modalities → OpenAI 모델 이름(확실한 것만)
const AI_VISION_KEY = 'offidia:ai-vision' // { 'openai:gpt-x': 1 읽음 | 0 못 읽음 }
// 이미지를 못 읽는 모델이 돌려주는 오류(이미지를 보냈을 때만 본다). 그림 자체가 잘못되었다는 오류(형식 · 크기)는 넣지 않는다
const AI_NOIMAGE_RE = /no endpoints found that support image|image_url is only supported by certain models|invalid value:?\s*['"]?input_image|image inputs? (is |are )?not supported|\b(does not|doesn't|do not|cannot|can't) (support|accept|process|handle) (images?|image inputs?|image content|vision)\b|\b(images?|vision) (is |are )?(not supported|unsupported)\b|not a (vision|multimodal) model|only (supports|accepts) text( input)?\b/i
/** OpenAI 모델 이름으로 짐작 → 'yes' | 'no' | ''(모름) */
function aiGuessVisionOpenAi(model) {
  const m = model.toLowerCase().replace(/^ft:/, '').split(':')[0]
  if (/^gpt-3\.5|^gpt-4(-0314|-0613|-32k\S*|-1106-preview|-0125-preview|-turbo-preview)?$|^o1-(mini|preview)|^o3-mini|^gpt-oss|audio|realtime|transcribe|tts|embedding|moderation|^davinci|^babbage|instruct/.test(m)) return 'no'
  return /^(gpt-4o|gpt-4\.1|gpt-4\.5|gpt-4-turbo|gpt-5|chatgpt-4o|o1|o3|o4)/.test(m) ? 'yes' : ''
}
/** 모델이 이미지를 읽는지 → 'yes' | 'no' | ''(모름) */
function aiVisionSupport(id, model) {
  model = str(model).trim()
  if (!model || !AI_PROVIDERS[id]) return ''
  const tried = lsGet(AI_VISION_KEY, null), v = isObj(tried) ? tried[id + ':' + model] : undefined
  if (v === 1 || v === 0) return v ? 'yes' : 'no'
  if (id === 'openrouter') {
    const c = aiModelCache(id)
    if (c) for (const m of [model, model.replace(/:[^/]*$/, '')]) if (c.ids.includes(m)) return c.noimage.includes(m) ? 'no' : ''
    return ''
  }
  return aiGuessVisionOpenAi(model)
}
/** 써 보고 안 것을 기억한다. v: 'yes' | 'no' */
function aiLearnVision(id, model, v) {
  const k = id + ':' + str(model).trim(), n = v === 'yes' ? 1 : v === 'no' ? 0 : null
  const all = lsGet(AI_VISION_KEY, null), next = isObj(all) ? { ...all } : {}
  if (n == null || next[k] === n) return
  next[k] = n
  const keys = Object.keys(next)
  if (keys.length > 200) for (const x of keys.slice(0, keys.length - 200)) delete next[x]
  lsSet(AI_VISION_KEY, next)
}

/** 도구를 붙인 짧은 요청을 한 번 보내 모델이 도구를 받는지 본다 → { tools: 'yes'|'no'|'nochat'|'', msg }.
 *  채팅과 같은 길로 보낸다(OpenAI는 Responses API, 받지 않는 모델이면 Chat Completions).
 *  받아 주면(200) 곧바로 끊는다(스트림이라 답을 기다리지 않는다). 결과는 aiLearnTools로 기억한다 */
async function aiProbeTools(id, key, model) {
  const p = AI_PROVIDERS[id]
  key = str(key).trim(); model = str(model).trim()
  if (!p || !key || !model) return { tools: '', msg: tt('키와 모델이 있어야 합니다') }
  if (navigator.onLine === false) return { tools: '', msg: tt('오프라인입니다') }
  // 속성이 빈 객체 스키마를 받지 않는 프로바이더가 있어 선택 인자 하나를 둔다
  const fn = { name: 'ping', description: 'Checks that tool calling works.', parameters: { type: 'object', properties: { note: { type: 'string', description: 'Optional.' } } } }
  const learn = (tools, msg) => { aiLearnTools(id, model, tools); return { tools, msg } }
  let api = id === 'openai' ? 'responses' : 'chat'
  const body = (stream) => JSON.stringify(api === 'responses'
    ? { model, stream, store: false, input: 'Call the ping tool.', tools: [{ type: 'function', ...fn }] }
    : { model, stream, messages: [{ role: 'user', content: 'Call the ping tool.' }], tools: [{ type: 'function', function: fn }] })
  for (let stream = true, tries = 0; tries < 3; tries++) {
    const ctl = typeof AbortController === 'function' ? new AbortController() : null
    const timer = ctl && setTimeout(() => ctl.abort(), stream ? AI_TIMEOUT : 4 * AI_TIMEOUT)
    try {
      const r = await fetch(p.base + (api === 'responses' ? '/responses' : '/chat/completions'), { method: 'POST', headers: aiHeaders({ key }), credentials: 'omit', referrerPolicy: 'no-referrer',
        signal: ctl ? ctl.signal : undefined, body: body(stream) })
      if (r.ok) { if (ctl) ctl.abort(); return learn('yes', tt('{model}은(는) 도구를 씁니다', { model })) }
      let data = null
      try { data = await r.json() } catch { /* 본문이 JSON이 아님 */ }
      const m = aiErrorMsg(data)
      if ((r.status === 400 || r.status === 404) && AI_NOTOOLS_RE.test(m)) return learn('no', tt('{model}은(는) 도구를 못 씁니다', { model }) + ` (${m})`)
      if (stream && r.status === 400 && /stream/i.test(m)) { stream = false; continue } // 스트리밍을 막아 둔 모델
      if (api === 'responses' && (r.status === 400 || r.status === 404) && AI_NO_RESPONSES_RE.test(m)) { api = 'chat'; continue } // Responses API를 받지 않는 모델
      if ((r.status === 400 || r.status === 404) && AI_NOCHAT_RE.test(m)) return learn('nochat', tt('{model}은(는) 채팅에 쓸 수 없는 모델입니다', { model }) + ` (${m})`)
      return { tools: '', msg: aiErrorText({ status: r.status, data }) }
    } catch (e) {
      return { tools: '', msg: aiNetText(e) }
    } finally { clearTimeout(timer) }
  }
  return { tools: '', msg: tt('확인하지 못했습니다') }
}

// ---- 설정 대화상자 ----
/** 설정 대화상자. 닫히면 저장했는지(true/false)로 풀리는 약속을 돌려준다(이미 대화상자가 떠 있으면 undefined) */
function openAiSettings() {
  if ($('.modal-back')) return
  closePop()
  const s = aiSettings()
  const active = h('select', { class: 'ai-active' }, AI_IDS.map((id) => h('option', { value: id }, AI_PROVIDERS[id].name)))
  active.value = s.active || (aiProvider() || { id: AI_IDS[0] }).id
  const rows = AI_IDS.map((id) => aiProviderRow(id, s[id]))
  const body = h('div', { class: 'x-form ai-form' },
    h('label', { class: 'x-row' }, h('span', null, tt('기본 프로바이더')), active),
    rows.map((r) => r.el),
    h('p', { class: 'x-note' }, tt('키는 이 브라우저에만 저장되고 HTML 파일 · 내보내기 · 사본에는 들어가지 않습니다. 로컬 파일로 열면 같은 브라우저로 연 다른 HTML 파일도 이 저장소를 함께 쓰므로, 공용 컴퓨터에서는 다 쓴 뒤 키를 지우세요.')))
  body.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing || !e.target.classList.contains('ai-key')) return // 모델 칸의 Enter는 목록 고르기에 둔다
    e.preventDefault()
    const btn = body.closest('.modal') && body.closest('.modal').querySelector('.acts .primary')
    if (btn) btn.click()
  })
  const done = modal({ title: tt('AI 프로바이더'), body, actions: [{ label: tt('취소') }, { label: tt('저장'), primary: true, run: () => {
    const next = { active: active.value }
    for (const r of rows) next[r.id] = r.value()
    // 고른 곳에 키가 없고 다른 한 곳에만 있으면 그곳을 기본으로
    if (!next[next.active].key) { const other = AI_IDS.find((id) => next[id].key); if (other) next.active = other }
    aiSaveSettings(next)
    return true
  } }] })
  const modalEl = body.closest('.modal')
  if (modalEl) modalEl.classList.add('ai-modal')
  const first = rows.find((r) => !r.value().key) || rows[0]
  first.focus()
  return done.then((saved) => {
    for (const r of rows) r.dispose()
    if (saved) toast(aiProvider() ? tt('AI 프로바이더: {status}', { status: aiStatusHint() }) : tt('AI 프로바이더 키를 모두 지웠습니다'))
    return !!saved
  })
}
/** 프로바이더 한 곳의 칸들 → { id, el, value(), focus(), dispose() } */
function aiProviderRow(id, cur) {
  const p = AI_PROVIDERS[id], dl = 'ai-models-' + id
  let seq = 0 // 확인 중에 키를 바꾸면 늦게 온 결과는 버린다
  const key = h('input', { type: 'password', class: 'ai-key', value: cur.key, placeholder: p.keyHint, autocomplete: 'off', spellcheck: 'false',
    'aria-label': tt('{name} API 키', { name: p.name }), 'data-lpignore': 'true', 'data-1p-ignore': 'true' })
  const eye = h('button', { type: 'button', class: 'ai-eye', title: tt('키 보이기'), 'aria-pressed': 'false', onclick: () => {
    const show = key.type === 'password'
    key.type = show ? 'text' : 'password'
    eye.replaceChildren(show ? svgIcon('eye-off') : svgIcon('eye'))
    eye.title = show ? tt('키 가리기') : tt('키 보이기')
    eye.setAttribute('aria-pressed', String(show))
  } }, svgIcon('eye'))
  const model = h('input', { type: 'text', class: 'ai-model', value: cur.model, list: dl, autocomplete: 'off', spellcheck: 'false',
    placeholder: tt('비워 두면 {model}', { model: AI_DEFAULT_MODEL[id] }), 'aria-label': tt('{name} 기본 모델', { name: p.name }) })
  const models = h('datalist', { id: dl })
  // 고르기 목록: 받아 둔 모델마다 도구를 쓰는지 붙인다. 채팅에 못 쓰는 모델(음성 · 임베딩 …)은 뺀다
  const fillModels = () => {
    const c = aiModelCache(id)
    models.replaceChildren(...(c ? c.ids : []).map((m) => [m, aiToolSupport(id, m).tools]).filter(([, t]) => t !== 'nochat')
      .map(([m, t]) => h('option', { value: m, label: AI_TOOLS_UI[t].short })))
  }
  // 모델 칸 아래 한 줄: 지금 고른(비우면 기본) 모델이 도구를 쓰는지 · 어떻게 알았는지 · 직접 확인
  let pseq = 0
  const cap = h('div', { class: 'ai-cap' })
  const probe = h('button', { type: 'button', class: 'ai-probe', title: tt('이 모델에 도구를 붙인 짧은 요청을 한 번 보내 봅니다(요금이 아주 조금 들 수 있습니다)') }, tt('직접 확인'))
  const modelNow = () => model.value.trim() || AI_DEFAULT_MODEL[id]
  const paintCap = () => {
    const s = aiToolSupport(id, modelNow()), u = AI_TOOLS_UI[s.tools]
    cap.dataset.tools = s.tools || 'unknown'
    cap.replaceChildren(...[svgIcon(u.icon), h('span', { class: 'ai-cap-t' }, u.text), s.from && h('span', { class: 'ai-cap-from' }, AI_TOOLS_FROM[s.from]), probe].filter(Boolean))
    probe.textContent = s.from === 'tried' ? tt('다시 확인') : tt('직접 확인')
    probe.disabled = !key.value.trim() || probe.classList.contains('busy')
  }
  const state = h('span', { class: 'ai-state' })
  const msg = h('span', { class: 'ai-msg', role: 'status' })
  const verify = h('button', { type: 'button', class: 'ai-verify' }, tt('연결 확인'))
  const clear = h('button', { type: 'button', class: 'ai-clear' }, tt('지우기'))
  const say = (text, kind = '') => { msg.textContent = text; msg.className = 'ai-msg' + (kind ? ' ' + kind : '') }
  const paint = () => {
    const k = key.value.trim()
    state.textContent = k ? (k === cur.key ? tt('저장된 키 {key}', { key: aiMask(k) }) : tt('새 키 {key}', { key: aiMask(k) })) : cur.key ? tt('저장하면 키를 지웁니다') : tt('키 없음')
    state.classList.toggle('on', !!k)
    verify.disabled = !k
    clear.hidden = !k && !model.value
  }
  key.addEventListener('input', () => { seq++; verify.classList.remove('busy'); say(aiKeyWarn(id, key.value.trim()), 'warn'); paint(); paintCap() })
  model.addEventListener('input', () => { paint(); paintCap() })
  verify.addEventListener('click', async () => {
    const my = ++seq
    verify.classList.add('busy'); verify.disabled = true; say(tt('확인하는 중…'))
    const r = await aiVerify(id, key.value)
    if (my !== seq || !el.isConnected) return
    verify.classList.remove('busy'); paint()
    say(r.msg, r.ok ? 'ok' : 'err')
    fillModels(); paintCap()
  })
  probe.addEventListener('click', async () => {
    const my = ++pseq, m = modelNow()
    probe.classList.add('busy'); probe.disabled = true; say(tt('{model}에 도구를 붙인 요청을 보내 보는 중…', { model: m }))
    const r = await aiProbeTools(id, key.value, m)
    if (my !== pseq || !el.isConnected) return
    probe.classList.remove('busy')
    say(r.msg, r.tools === 'yes' ? 'ok' : r.tools ? 'warn' : 'err')
    fillModels(); paintCap()
  })
  clear.addEventListener('click', () => { seq++; pseq++; probe.classList.remove('busy'); key.value = ''; model.value = ''; say(''); paint(); paintCap(); key.focus() })
  const el = h('section', { class: 'ai-prov', dataset: { provider: id } },
    h('div', { class: 'ai-head' }, h('b', null, p.name), state,
      h('a', { href: p.keyUrl, target: '_blank', rel: 'noopener noreferrer', class: 'ai-link' }, tt('키 발급') + ' ', svgIcon('arrow-up-right'))),
    h('label', { class: 'ai-field' }, h('span', null, tt('API 키')), h('div', { class: 'ai-keybox' }, key, eye)),
    h('label', { class: 'ai-field' }, h('span', null, tt('기본 모델')), model, models), cap,
    h('div', { class: 'ai-tools' }, verify, clear, msg))
  paint(); fillModels(); paintCap()
  // 저장된 키가 있는데 받아 둔 목록이 없거나 오래되었으면 조용히 다시 받는다(그 프로바이더 주소로만)
  const c = aiModelCache(id)
  if (cur.key && (!c || Date.now() - c.at > AI_MODELS_TTL) && navigator.onLine !== false) {
    const my = seq
    aiFetchModels(id, cur.key).then(() => { if (my === seq && el.isConnected) { fillModels(); paintCap() } }, () => { /* 목록은 없어도 된다 */ })
  }
  return { id, el, value: () => ({ key: key.value.trim(), model: model.value.trim() }), focus: () => key.focus(), dispose: () => { seq++; pseq++ } }
}
