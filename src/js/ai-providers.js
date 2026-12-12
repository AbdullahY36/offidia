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
function aiErrorText(res) {
  const m = res.data && isObj(res.data.error) ? str(res.data.error.message) : ''
  if (res.status === 401 || res.status === 403) return tt('키가 맞지 않거나 권한이 없습니다') + (m ? ` (${m})` : '')
  if (res.status === 429) return tt('요청이 너무 많거나 한도를 넘었습니다') + (m ? ` (${m})` : '')
  return `HTTP ${res.status}` + (m ? ` · ${m}` : '')
}
/** 키를 실제로 써 본다 → { ok, msg, models? }. 키는 그 프로바이더 주소로만 보낸다 */
async function aiVerify(id, key) {
  const p = AI_PROVIDERS[id]
  key = str(key).trim()
  if (!p) return { ok: false, msg: tt('모르는 프로바이더입니다') }
  if (!key) return { ok: false, msg: tt('키를 넣으세요') }
  if (navigator.onLine === false) return { ok: false, msg: tt('오프라인입니다') }
  const ids = (data) => (data && Array.isArray(data.data) ? data.data.map((m) => isObj(m) ? str(m.id) : '').filter(Boolean).sort() : [])
  try {
    if (id === 'openai') {
      const res = await aiFetchJson(p.base + '/models', { headers: aiHeaders({ key }, false) })
      if (!res.ok) return { ok: false, msg: aiErrorText(res) }
      const models = ids(res.data)
      return { ok: true, msg: tt('연결됨') + ' · ' + tt('모델 {n}개', { n: models.length }), models }
    }
    // OpenRouter: /key 가 키를 확인한다(/models 는 키 없이도 열린다)
    const res = await aiFetchJson(p.base + '/key', { headers: aiHeaders({ key }, false) })
    if (!res.ok) return { ok: false, msg: aiErrorText(res) }
    const d = res.data && isObj(res.data.data) ? res.data.data : {}
    const usd = (v) => '$' + (Math.round(v * 100) / 100).toLocaleString(UI_LOCALE)
    const left = typeof d.limit_remaining === 'number' ? ' · ' + tt('남은 한도 {amount}', { amount: usd(d.limit_remaining) })
      : typeof d.usage === 'number' ? ' · ' + tt('사용 {amount}', { amount: usd(d.usage) }) : ''
    let models = []
    try { const list = await aiFetchJson(p.base + '/models'); if (list.ok) models = ids(list.data) } catch { /* 목록은 없어도 된다 */ }
    return { ok: true, msg: tt('연결됨') + (d.is_free_tier ? ' · ' + tt('무료 등급') : '') + left + (models.length ? ' · ' + tt('모델 {n}개', { n: models.length }) : ''), models }
  } catch (e) {
    return { ok: false, msg: e && e.name === 'AbortError' ? tt('응답이 없습니다(시간 초과)') : tt('연결하지 못했습니다(네트워크 · 방화벽 · 확장 프로그램을 확인하세요)') }
  }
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
    placeholder: tt('비워 두면 기능마다 정한 모델'), 'aria-label': tt('{name} 기본 모델', { name: p.name }) })
  const models = h('datalist', { id: dl })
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
  key.addEventListener('input', () => { seq++; verify.classList.remove('busy'); say(aiKeyWarn(id, key.value.trim()), 'warn'); paint() })
  model.addEventListener('input', paint)
  verify.addEventListener('click', async () => {
    const my = ++seq
    verify.classList.add('busy'); verify.disabled = true; say(tt('확인하는 중…'))
    const r = await aiVerify(id, key.value)
    if (my !== seq || !el.isConnected) return
    verify.classList.remove('busy'); paint()
    say(r.msg, r.ok ? 'ok' : 'err')
    if (r.models && r.models.length) models.replaceChildren(...r.models.map((m) => h('option', { value: m })))
  })
  clear.addEventListener('click', () => { seq++; key.value = ''; model.value = ''; say(''); paint(); key.focus() })
  const el = h('section', { class: 'ai-prov', dataset: { provider: id } },
    h('div', { class: 'ai-head' }, h('b', null, p.name), state,
      h('a', { href: p.keyUrl, target: '_blank', rel: 'noopener noreferrer', class: 'ai-link' }, tt('키 발급') + ' ', svgIcon('arrow-up-right'))),
    h('label', { class: 'ai-field' }, h('span', null, tt('API 키')), h('div', { class: 'ai-keybox' }, key, eye)),
    h('label', { class: 'ai-field' }, h('span', null, tt('기본 모델')), model, models),
    h('div', { class: 'ai-tools' }, verify, clear, msg))
  paint()
  return { id, el, value: () => ({ key: key.value.trim(), model: model.value.trim() }), focus: () => key.focus(), dispose: () => { seq++ } }
}
