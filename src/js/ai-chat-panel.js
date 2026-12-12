// ---- AI 채팅 창 (노션 AI 채팅처럼) -------------------------------------------------------
// · 오른쪽 아래 둥근 단추(또는 Ctrl+J)로 연다. 떠 있는 창(오른쪽 아래) ↔ 오른쪽 고정 창(본문이 좁아진다, 끌어서 너비 조절).
// · 머리: 대화 제목(누르면 최근 대화 · 새 채팅 · 삭제) · 새 채팅 · 고정/띄우기 · 닫기.
// · 빈 대화: 인사와 제안(요약 · 질문 · 번역 · 할 일 찾기 · 인사이트). 키가 없으면 프로바이더 설정으로 안내한다.
// · 입력: 맥락 칩(지금 페이지 · @로 더한 페이지, ×로 뺀다) · 여러 줄 입력(Enter 보내기, Shift+Enter 줄바꿈, @ 페이지 추가)
//   · 모델 단추(키가 있는 프로바이더 사이 바꾸기, 설정 열기) · 보내기/중지.
// · 응답: 받는 대로 그린다. 복사 · 다시 생성 · 페이지에 추가(편집 모드, 마지막으로 글을 고치던 블록 뒤 또는 페이지 끝).
// 창을 닫아도 받던 응답은 이어서 받는다. 창 모양(띄움/고정, 너비)만 이 브라우저에 기억한다.
const AC = { fab: null, el: null, open: false, mode: 'float', w: 400, chat: null, cur: true, extra: [], busy: null, lastBlock: null, live: null, frame: 0, pinned: true, p: {} }

/** renderAll 끝에서 부른다: 처음이면 단추를 만들고, 열려 있으면 맥락 칩과 "페이지에 추가" 상태를 맞춘다 */
function aiChatSync() {
  if (!AC.fab) aiChatInit()
  if (!AC.el || !AC.open) return
  if (!AC.chat || !AC.chat.messages.length) aiRender() // 빈 대화의 제안은 지금 페이지를 따른다
  else { aiPaintChips(); aiPaintInsert() }
}
function aiChatInit() {
  AC.fab = h('button', { class: 'ai-fab', type: 'button', 'aria-label': tt('AI 채팅 열기'), onclick: () => aiChatOpen() }, svgIcon('sparkles'))
  hoverTip(AC.fab, tt('<b>AI에게 묻기</b><br>이 페이지에 대해 채팅 · Ctrl+J'))
  document.body.append(AC.fab)
  const u = lsGet(AI_UI_KEY, {})
  AC.mode = isObj(u) && u.mode === 'side' ? 'side' : 'float'
  AC.w = isObj(u) && u.w >= 320 && u.w <= 900 ? u.w : 400
  // "페이지에 추가"의 자리: 마지막으로 글을 고치던 블록
  ui.page.addEventListener('focusin', (e) => { const row = e.target.closest && e.target.closest('.blk[data-id]'); if (row) AC.lastBlock = { page: S.pageId, id: row.dataset.id } })
}
const aiSaveUi = () => lsSet(AI_UI_KEY, { mode: AC.mode, w: Math.round(AC.w) })
function aiChatToggle() { if (AC.open) aiChatClose(); else aiChatOpen() }
function aiChatOpen() {
  if (!AC.fab) aiChatInit()
  if (!AC.el) aiBuildPanel()
  if (!AC.open) { AC.open = true; aiMount() }
  aiRender()
  AC.p.input.focus()
}
function aiChatClose() {
  if (!AC.open) return
  AC.open = false
  closePop(); closeMenu()
  AC.el.remove()
  document.body.classList.remove('ai-open', 'ai-docked')
}
/** 지금 모양(띄움/고정)대로 창을 붙인다 */
function aiMount() {
  const side = AC.mode === 'side'
  AC.el.classList.toggle('ai-side', side)
  AC.el.classList.toggle('ai-float', !side)
  AC.el.style.setProperty('--ai-w', AC.w + 'px')
  if (side) $('#app').append(AC.el); else document.body.append(AC.el)
  document.body.classList.add('ai-open')
  document.body.classList.toggle('ai-docked', side)
  AC.p.dock.replaceChildren(side ? svgIcon('picture-in-picture-2') : svgIcon('panel-right'))
  AC.p.dock.title = side ? tt('떠 있는 창으로') : tt('오른쪽에 고정')
}
function aiSetMode(mode) {
  AC.mode = mode
  aiSaveUi()
  const had = document.activeElement === AC.p.input
  aiMount()
  if (had) AC.p.input.focus()
}

// ---- 창 만들기 ----
function aiBuildPanel() {
  const btn = (icon, title, onclick, cls = '') => h('button', { type: 'button', class: 'ai-ib ' + cls, title, 'aria-label': title, onclick }, icon)
  const P = AC.p
  P.title = h('button', { type: 'button', class: 'ai-title', title: tt('최근 대화'), onclick: (e) => aiHistoryMenu(e.currentTarget) }, h('span', null), svgIcon('chevron-down'))
  P.dock = btn(svgIcon('panel-right'), tt('오른쪽에 고정'), () => aiSetMode(AC.mode === 'side' ? 'float' : 'side'))
  P.list = h('div', { class: 'ai-list', role: 'log', 'aria-live': 'polite' })
  P.list.addEventListener('scroll', () => { AC.pinned = P.list.scrollHeight - P.list.scrollTop - P.list.clientHeight < 40 }, { passive: true })
  P.chips = h('div', { class: 'ai-chips' })
  P.input = h('textarea', { class: 'ai-input', rows: '1', spellcheck: 'false', 'aria-label': tt('AI에게 보낼 메시지'), placeholder: tt('AI에게 무엇이든 물어보세요. @로 페이지 추가') })
  P.model = h('button', { type: 'button', class: 'ai-model-btn', title: tt('프로바이더 · 모델'), onclick: (e) => aiModelMenu(e.currentTarget) })
  P.send = h('button', { type: 'button', class: 'ai-send', onclick: () => (AC.busy ? aiStop() : aiSend(P.input.value)) })
  const rz = h('div', { class: 'ai-rz', title: tt('끌어서 너비 조절'), onpointerdown: aiResizeStart })
  AC.el = h('section', { class: 'ai-panel', role: 'dialog', 'aria-label': tt('AI 채팅') }, rz,
    h('header', { class: 'ai-top' }, P.title, h('span', { class: 'ai-grow' }),
      btn(svgIcon('square-pen'), tt('새 채팅'), () => aiStartChat()), P.dock, btn(svgIcon('x'), tt('닫기 (Esc)'), aiChatClose)),
    P.list,
    h('div', { class: 'ai-compose', onmousedown: (e) => { if (e.target === e.currentTarget) { e.preventDefault(); P.input.focus() } } },
      P.chips, P.input, h('div', { class: 'ai-cbar' }, P.model, h('span', { class: 'ai-grow' }), P.send)))
  P.input.addEventListener('input', (e) => {
    aiAutosize()
    aiPaintSend()
    // 줄 처음이나 빈칸 뒤의 @ → 페이지 고르기. 고르면 그 @는 지운다
    const at = P.input.selectionStart
    if (e.data === '@' && (at < 2 || /\s/.test(P.input.value[at - 2]))) aiPickPage(P.input, at - 1)
  })
  AC.el.addEventListener('keydown', aiPanelKeydown)
  AC.el.addEventListener('focusin', aiPaintModel) // ⋯ 메뉴에서 설정을 바꾼 뒤에도 맞게
  // 맥락 칩의 페이지 이름을 누르면 그 페이지로
  AC.el.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href^="#p/"]')
    if (a && AC.el.contains(a) && !(e.ctrlKey || e.metaKey)) { e.preventDefault(); location.hash = a.getAttribute('href') }
  })
}
function aiPanelKeydown(e) {
  const t = e.target, mod = e.ctrlKey || e.metaKey
  if (menu && menu.keyboard) return // 모델 · 기록 메뉴의 화살표 · Enter · Esc는 메뉴가 받는다
  if (e.key === 'Escape' && !e.isComposing) { e.preventDefault(); e.stopPropagation(); if (pop) closePop(); else aiChatClose(); return }
  if (t === AC.p.input) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); if (!AC.busy) aiSend(AC.p.input.value) }
    // 입력칸의 키는 문서 쪽(실행 취소 · 블록 전체 선택 · 행 삭제 …)으로 보내지 않는다. Ctrl 단축키(검색 · 저장 · Ctrl+J)만 통과
    if (!mod || /^[zya]$/i.test(e.key)) e.stopPropagation()
  }
}
function aiAutosize() {
  const el = AC.p.input
  el.style.height = 'auto'
  el.style.height = Math.min(el.scrollHeight, 200) + 'px'
}
function aiResizeStart(e) {
  if (e.button !== 0 || AC.mode !== 'side') return
  e.preventDefault()
  const x0 = e.clientX, w0 = AC.el.offsetWidth, max = Math.max(320, Math.min(900, innerWidth - 360))
  const move = (ev) => { AC.w = Math.max(320, Math.min(max, w0 + x0 - ev.clientX)); AC.el.style.setProperty('--ai-w', AC.w + 'px') }
  const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); document.body.classList.remove('db-resizing'); aiSaveUi() }
  document.body.classList.add('db-resizing')
  addEventListener('pointermove', move); addEventListener('pointerup', up)
}

// ---- 그리기 ----
function aiRender() {
  if (!AC.el) return
  const P = AC.p, chat = AC.chat
  const had = AC.el.contains(document.activeElement) // 누른 단추가 다시 그려져 사라지면 초점은 입력칸으로
  P.title.firstChild.textContent = (chat && chat.title) || tt('새 AI 채팅')
  AC.live = null
  if (!chat || !chat.messages.length) P.list.replaceChildren(aiHelloEl())
  else P.list.replaceChildren(...chat.messages.map((m, i) => (m.role === 'user' ? aiUserEl(m) : aiBotEl(m, i))))
  aiPaintChips(); aiPaintModel(); aiPaintSend(); aiPaintInsert()
  P.list.scrollTop = P.list.scrollHeight
  AC.pinned = true
  if (had && AC.open && !AC.el.contains(document.activeElement)) P.input.focus({ preventScroll: true })
}
function aiHelloEl() {
  const p = aiProvider(), cur = AC.cur && curPage()
  const hasText = !!cur && (cur.db || (cur.blocks || []).some((b) => blockPlain(b).trim()))
  const sug = (icon, label, run) => h('button', { type: 'button', class: 'ai-sug', onclick: run }, icon, h('span', null, label))
  const ask = (q) => () => aiSend(q)
  const fill = (q) => () => { AC.p.input.value = q; aiAutosize(); aiPaintSend(); AC.p.input.focus(); AC.p.input.setSelectionRange(q.length, q.length) }
  // 페이지가 대부분 한국어면 영어로, 아니면 한국어로 옮기자고 한다(언어 이름과 요청 문장은 화면 언어로)
  const lang = cur && aiMostlyKorean((cur.title || '') + ' ' + (cur.blocks || []).map(blockPlain).join(' ')) ? tt('영어') : tt('한국어')
  const list = hasText ? [
    sug(svgIcon('text'), tt('이 페이지 요약하기'), ask(tt('이 페이지를 요약해 줘.'))),
    sug(svgIcon('message-circle-question-mark'), tt('이 페이지에 대해 질문하기'), () => AC.p.input.focus()),
    sug(svgIcon('languages'), tt('이 페이지를 {lang}로 번역하기', { lang }), ask(tt('이 페이지를 {lang}로 번역해 줘.', { lang }))),
    sug(svgIcon('list-checks'), tt('할 일 찾기'), ask(tt('이 페이지에서 해야 할 일(액션 아이템)을 찾아 담당자 · 기한이 있으면 함께 체크리스트로 정리해 줘.'))),
    sug(svgIcon('lightbulb'), tt('인사이트 분석하기'), ask(tt('이 페이지의 핵심 인사이트, 빠진 점, 다음 단계를 분석해 줘.'))),
  ] : [
    sug(svgIcon('pen-line'), tt('초안 쓰기'), fill(tt('다음 주제로 초안을 써 줘: '))),
    sug(svgIcon('lightbulb'), tt('아이디어 브레인스토밍'), fill(tt('다음 주제로 아이디어를 10개 내 줘: '))),
    sug(svgIcon('list-checks'), tt('계획 세우기'), fill(tt('다음 목표를 위한 단계별 계획을 세워 줘: '))),
  ]
  return h('div', { class: 'ai-hello' },
    h('div', { class: 'ai-avatar' }, svgIcon('sparkles')),
    h('h3', null, tt('무엇을 도와드릴까요?')),
    p ? null : h('div', { class: 'ai-nokey' },
      h('p', null, tt('AI를 쓰려면 OpenAI 또는 OpenRouter API 키가 필요합니다. 키는 이 브라우저에만 저장됩니다.')),
      h('button', { type: 'button', class: 'ai-pill', onclick: aiOpenSettings }, svgIcon('key-round'), tt('AI 프로바이더 설정'))),
    h('div', { class: 'ai-sugs' }, list))
}
const aiMostlyKorean = (t) => { const ko = (t.match(/[가-힯]/g) || []).length, en = (t.match(/[a-z]/gi) || []).length; return ko * 2 >= en }
function aiUserEl(m) {
  const ctx = Array.isArray(m.ctx) && m.ctx.length ? h('div', { class: 'ai-uctx' }, m.ctx.map((c) => h('span', null, svgIcon('file-text'), c.title || tt('제목 없음')))) : null
  return h('div', { class: 'ai-u' }, h('div', { class: 'ai-bubble' }, m.content), ctx)
}
function aiBotEl(m, i) {
  const busy = AC.busy && AC.busy.msg === m
  const md = h('div', { class: 'ai-md' })
  if (m.content) aiFillMd(md, m.content)
  const el = h('div', { class: 'ai-a' + (busy ? ' busy' : '') }, h('div', { class: 'ai-who' }, svgIcon('sparkles'), h('span', null, m.model || 'AI')), md)
  if (busy) { AC.live = { el, md, msg: m }; if (!m.content) md.append(aiDots()) }
  if (m.error) el.append(h('div', { class: 'ai-err', role: 'alert' }, svgIcon('triangle-alert'), h('span', null, m.error),
    // 오류 글은 기록(localStorage)에 남으므로 예전 한국어 글과 영어 글을 모두 알아본다
    /키가 맞지|권한|모델|API key|permission|model name/i.test(m.error) ? h('button', { type: 'button', class: 'ai-link-btn', onclick: aiOpenSettings }, tt('설정 열기')) : null))
  if (m.stopped) el.append(h('div', { class: 'ai-note' }, tt('응답을 멈췄습니다')))
  if (!busy) el.append(aiBotActs(m, i))
  return el
}
const aiDots = () => h('span', { class: 'ai-dots', 'aria-label': tt('응답을 기다리는 중') }, h('i'), h('i'), h('i'))
function aiBotActs(m, i) {
  const last = i === AC.chat.messages.length - 1
  const act = (icon, label, onclick, cls = '') => h('button', { type: 'button', class: 'ai-act ' + cls, title: label, 'aria-label': label, onclick }, icon)
  return h('div', { class: 'ai-acts' },
    m.content ? act(svgIcon('copy'), tt('복사'), () => copyText(m.content, tt('응답을 복사했습니다'))) : null,
    last ? act(svgIcon('refresh-cw'), tt('다시 생성'), aiRetry) : null,
    m.content ? h('button', { type: 'button', class: 'ai-act ai-ins', dataset: { i: String(i) }, onclick: () => aiInsert(m) }, svgIcon('list-plus'), h('span', null, tt('페이지에 추가'))) : null)
}
/** 받는 중인 응답만 다시 그린다(한 프레임에 한 번) */
function aiPaintLive() {
  if (AC.frame) return
  AC.frame = requestAnimationFrame(() => {
    AC.frame = 0
    const L = AC.live
    if (!L || !L.md.isConnected) return
    aiFillMd(L.md, L.msg.content)
    if (!L.msg.content) L.md.append(aiDots())
    if (AC.pinned) AC.p.list.scrollTop = AC.p.list.scrollHeight
  })
}
function aiPaintChips() {
  const P = AC.p
  if (!P.chips) return
  const cur = curPage()
  const chip = (p, onx, isCur) => h('span', { class: 'ai-chip' + (isCur ? ' cur' : ''), title: isCur ? tt('지금 페이지(페이지를 옮기면 따라갑니다)') : pathHint(p) || p.title || '' },
    h('a', { href: '#p/' + p.id }, h('span', { class: 'ai-pi' }, pageIcon(p)), h('span', { class: 'ai-pt' }, p.title || tt('제목 없음'))),
    h('button', { type: 'button', class: 'ai-x', title: tt('맥락에서 빼기'), 'aria-label': tt('맥락에서 빼기'), onclick: onx }, svgIcon('x')))
  AC.extra = AC.extra.filter((id) => pageById(id) && !(AC.cur && cur && id === cur.id))
  P.chips.replaceChildren(
    ...(AC.cur && cur ? [chip(cur, () => { AC.cur = false; aiPaintChips(); P.input.focus() }, true)] : []),
    ...AC.extra.map((id) => chip(pageById(id), () => { AC.extra = AC.extra.filter((x) => x !== id); aiPaintChips(); P.input.focus() })),
    h('button', { type: 'button', class: 'ai-add', title: tt('맥락에 페이지 추가 (@)'), onclick: (e) => aiPickPage(e.currentTarget) }, svgIcon('at-sign'),
      AC.cur || AC.extra.length ? null : h('span', null, tt('페이지 추가'))))
}
function aiPaintModel() {
  const p = aiProvider()
  AC.p.model.replaceChildren(svgIcon('sparkles'), h('span', null, p ? `${p.name} · ${aiModelOf(p)}` : tt('프로바이더 설정 필요')), svgIcon('chevron-down'))
}
function aiPaintSend() {
  const P = AC.p
  if (!P.send) return
  const busy = !!AC.busy
  P.send.replaceChildren(busy ? svgIcon('square') : svgIcon('arrow-up'))
  P.send.title = busy ? tt('응답 멈추기') : tt('보내기 (Enter)')
  P.send.setAttribute('aria-label', P.send.title)
  P.send.classList.toggle('stop', busy)
  P.send.disabled = !busy && !P.input.value.trim()
}
function aiPaintInsert() {
  if (!AC.el) return
  const why = aiInsertBlocked()
  for (const b of AC.el.querySelectorAll('.ai-ins')) { b.disabled = !!why; b.title = why || tt('응답을 페이지에 블록으로 추가 (실행 취소 가능)') }
}

// ---- 동작 ----
function aiContextPages() {
  const cur = curPage(), out = []
  if (AC.cur && cur) out.push(cur)
  for (const id of AC.extra) { const p = pageById(id); if (p && !out.includes(p)) out.push(p) }
  return out
}
function aiStartChat() {
  aiStop()
  AC.chat = null
  AC.cur = true; AC.extra = []
  AC.p.input.value = ''; aiAutosize()
  aiRender()
  AC.p.input.focus()
}
function aiSend(text) {
  text = str(text).trim()
  if (!text || AC.busy) return
  const p = aiProvider()
  if (!p) { aiRender(); toast(tt('먼저 AI 프로바이더 키를 설정하세요')); aiOpenSettings(); return }
  if (!AC.chat) AC.chat = aiNewChat()
  const pages = aiContextPages()
  AC.chat.messages.push({ role: 'user', content: text, at: nowIso(), ...(pages.length ? { ctx: pages.map((q) => ({ id: q.id, title: q.title || tt('제목 없음') })) } : null) })
  if (!AC.chat.title) AC.chat.title = text.replace(/\s+/g, ' ').slice(0, 60)
  AC.p.input.value = ''; aiAutosize()
  void aiRun(p, pages)
}
async function aiRun(p, pages) {
  const chat = AC.chat, model = aiModelOf(p)
  const msg = { role: 'assistant', content: '', at: nowIso(), model: `${p.name} · ${model}` }
  const history = chat.messages.filter((m) => !m.error && m.content).slice(-AI_HISTORY).map((m) => ({ role: m.role, content: m.content }))
  chat.messages.push(msg)
  const ctl = typeof AbortController === 'function' ? new AbortController() : null
  AC.busy = { ctl, msg, chat }
  aiRender()
  try {
    await aiChatStream(p, model, [{ role: 'system', content: aiSystemPrompt(pages) }, ...history], { signal: ctl ? ctl.signal : undefined, onDelta: (t) => { msg.content += t; if (AC.chat === chat) aiPaintLive() } })
    if (!msg.content.trim()) msg.error = tt('빈 응답을 받았습니다')
  } catch (e) {
    if (ctl && ctl.signal.aborted) msg.stopped = true
    else msg.error = (e && e.message) || tt('응답을 받지 못했습니다')
  } finally {
    AC.busy = null
    chat.updated = nowIso()
    aiSaveChat(chat)
    if (AC.chat === chat) aiRender(); else aiPaintSend()
  }
}
function aiStop() { if (AC.busy && AC.busy.ctl) AC.busy.ctl.abort() }
/** 마지막 응답을 지우고 그 질문을 그때의 맥락으로 다시 보낸다 */
function aiRetry() {
  const chat = AC.chat
  if (!chat || AC.busy) return
  const p = aiProvider()
  if (!p) { aiOpenSettings(); return }
  while (chat.messages.length && chat.messages[chat.messages.length - 1].role === 'assistant') chat.messages.pop()
  const q = chat.messages[chat.messages.length - 1]
  if (!q) return
  const pages = (q.ctx || []).map((c) => pageById(c.id)).filter(Boolean)
  void aiRun(p, pages)
}
function aiInsert(m) {
  const r = aiInsertToPage(m.content, AC.lastBlock)
  if (!r) return
  AC.lastBlock = { page: r.page, id: r.id } // 이어서 넣으면 그 아래로
  toast(tt('블록 {n}개를 페이지에 추가했습니다 (Ctrl+Z로 되돌리기)', { n: r.count }))
}
function aiOpenSettings() {
  Promise.resolve(openAiSettings()).then(() => { if (AC.el) aiRender() })
}
function aiLoadChat(id) {
  const c = aiLoadChats().find((x) => x.id === id)
  if (!c) return
  if (!(AC.chat && AC.chat.id === id)) { aiStop(); AC.chat = c } // 다른 대화로 가면 받던 응답은 멈춘다(멈춘 데까지 저장)
  aiRender()
  AC.p.input.focus()
}

// ---- 메뉴 · 고르기 ----
function aiHistoryMenu(anchor) {
  const chats = aiLoadChats(), curId = AC.chat && AC.chat.id
  const items = [{ label: tt('새 채팅'), icon: 'square-pen', action: aiStartChat }]
  if (chats.length) items.push({ section: tt('최근 대화') }, ...chats.map((c) => ({ label: c.title || tt('제목 없는 대화'), hint: cmTime(c.updated || c.created), checked: c.id === curId, action: () => aiLoadChat(c.id) })))
  if (AC.chat && AC.chat.messages.length) items.push({ section: tt('이 대화') }, { label: tt('이 대화 삭제'), icon: '🗑', danger: true, action: () => {
    const id = AC.chat.id
    aiStop(); aiDeleteChat(id); aiStartChat(); toast(tt('대화를 삭제했습니다'))
  } })
  openMenu(anchor.getBoundingClientRect(), items, { keyboard: true, cls: 'ai-menu' })
}
function aiModelMenu(anchor) {
  const s = aiSettings(), cur = aiProvider()
  const items = [{ section: tt('프로바이더 · 모델') }]
  for (const id of AI_IDS) {
    const p = aiProvider(id)
    if (!p) continue
    items.push({ label: `${p.name} · ${aiModelOf(p)}`, hint: p.model ? tt('설정한 모델') : tt('기본 모델'), icon: 'sparkles', checked: cur && cur.id === id,
      action: () => { aiSaveSettings({ ...s, active: id }); aiPaintModel(); if (!AC.chat || !AC.chat.messages.length) aiRender() } })
  }
  if (items.length === 1) items.push({ label: tt('키가 있는 프로바이더가 없습니다'), off: true })
  items.push({ section: tt('설정') }, { label: tt('모델 · 키 설정…'), icon: 'key-round', action: aiOpenSettings })
  openMenu(anchor.getBoundingClientRect(), items, { keyboard: true, cls: 'ai-menu' })
}
/** 맥락에 넣을 페이지 고르기. atPos: 입력칸의 @ 자리(고르면 그 @를 지운다) */
function aiPickPage(anchor, atPos = -1) {
  const input = h('input', { type: 'text', class: 'pq', placeholder: tt('맥락에 넣을 페이지 검색'), spellcheck: 'false', 'aria-label': tt('페이지 검색') })
  const listEl = h('div', { class: 'olist' })
  let found = [], active = 0
  const pick = (p) => {
    closePop()
    if (!p) return
    const cur = curPage()
    if (cur && p.id === cur.id) AC.cur = true
    else if (!AC.extra.includes(p.id)) AC.extra.push(p.id)
    const ta = AC.p.input
    if (atPos >= 0 && ta.value[atPos] === '@') { ta.value = ta.value.slice(0, atPos) + ta.value.slice(atPos + 1); ta.setSelectionRange(atPos, atPos) }
    aiPaintChips(); aiPaintSend()
    ta.focus()
  }
  const paint = () => Array.from(listEl.children).forEach((el, i) => el.classList.toggle('active', i === active))
  const fill = () => {
    const q = input.value.trim().toLowerCase(), cur = curPage()
    const inCtx = new Set(aiContextPages().map((p) => p.id))
    found = S.doc.pages.filter((p) => !p.tpl && !inCtx.has(p.id) && (!q || (p.title || tt('제목 없음')).toLowerCase().includes(q)))
      .sort((a, b) => (cur && a.id === cur.id ? -1 : cur && b.id === cur.id ? 1 : str(b.updated || b.created).localeCompare(str(a.updated || a.created)))).slice(0, 30)
    active = 0
    listEl.replaceChildren(...found.map((p, i) => h('div', { class: 'oi', onmousedown: (e) => e.preventDefault(), onclick: () => pick(p), onmousemove: () => { if (active !== i) { active = i; paint() } } },
      h('span', null, pageIcon(p)),
      h('span', { style: 'min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap' }, p.title || tt('제목 없음'),
        cur && p.id === cur.id ? h('small', { style: 'color:var(--faint);margin-left:6px' }, tt('지금 페이지'))
          : pathHint(p) ? h('small', { style: 'color:var(--faint);margin-left:6px' }, pathHint(p)) : null))))
    if (!found.length) listEl.append(h('div', { class: 'pad', style: 'color:var(--faint)' }, tt('더할 페이지가 없습니다')))
    paint()
  }
  input.addEventListener('input', fill)
  input.addEventListener('keydown', (e) => {
    if (e.isComposing || e.keyCode === 229) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!found.length) return
      active = (active + (e.key === 'ArrowDown' ? 1 : -1) + found.length) % found.length
      paint()
      listEl.children[active].scrollIntoView({ block: 'nearest' })
    } else if (e.key === 'Enter') { e.preventDefault(); pick(found[active]) }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closePop(); AC.p.input.focus() }
  })
  fill()
  const rect = anchor.getBoundingClientRect()
  openPop({ getBoundingClientRect: () => rect }, () => h('div', null, h('div', { class: 'sec' }, tt('맥락에 페이지 추가')), input, listEl), { focus: '.pq', cls: 'ai-pick' })
}
