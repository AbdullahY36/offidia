// ===================================================================
// C. 렌더링: 앱 셸, 사이드바 트리, 경로, 페이지, 블록 / 내비게이션
// ===================================================================
const ui = {}
const PH = { p: tt("'/'를 입력해 명령어 사용"), h1: tt('제목 1'), h2: tt('제목 2'), h3: tt('제목 3'), bullet: tt('목록'), number: tt('목록'),
  todo: tt('할 일'), toggle: tt('토글'), quote: tt('인용'), callout: tt('내용을 입력하세요') }
const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v) } catch { return d } }
const lsSet = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)) } catch { /* 용량 초과 등 */ } }

function buildShell() {
  ui.wsName = h('div', { class: 'ws-name', spellcheck: 'false', title: tt('작업 공간 이름') })
  ui.wsIcon = h('button', { class: 'ws-icon', type: 'button', onclick: (e) => pickDocIcon(e.currentTarget) })
  ui.tree = h('div', { class: 'tree' })
  ui.sideTop = h('div', { class: 'side-top' }) // 즐겨찾기 · 최근
  ui.favBtn = h('button', { class: 'tb-btn fav-btn', onclick: () => toggleFav(S.pageId) }, svgIcon('star'))
  ui.sidebar = h('aside', { class: 'sidebar' },
    h('div', { class: 'ws' }, ui.wsIcon, ui.wsName),
    h('button', { class: 'side-btn', onclick: openSearch }, sideIcon('🔍'), tt('검색'), h('span', { style: 'margin-left:auto;font-size:12px;color:var(--faint)' }, 'Ctrl+P')),
    (ui.remindBtn = h('button', { class: 'side-btn remind-btn', hidden: true, onclick: (e) => openReminderList(e.currentTarget) })),
    ui.sideTop,
    h('div', { class: 'side-label' }, tt('페이지')),
    ui.tree,
    h('div', { class: 'side-foot edit-only' }, h('button', { class: 'side-btn', onclick: () => addPage(null) }, sideIcon('＋'), tt('새 페이지'))))
  ui.crumbs = h('nav', { class: 'crumbs' })
  ui.status = h('div', { class: 'status edit-only', onclick: onStatusClick })
  ui.modeBtn = h('button', { class: 'mode-btn', onclick: () => (S.mode === 'edit' ? exitEdit() : enterEdit()) })
  ui.banner = h('div', { class: 'banner', hidden: true })
  ui.page = h('article', { class: 'page' })
  ui.gutter = h('div', { class: 'gutter', hidden: true },
    h('button', { class: 'g-add', tabindex: '-1', title: tt('클릭: 아래에 블록 추가\nAlt+클릭: 위에 추가'), onmousedown: (e) => e.preventDefault(), onclick: onGutterAdd }, svgIcon('plus')),
    h('div', { class: 'g-handle', title: tt('끌어서 옮기기\n클릭해서 메뉴 열기'), onpointerdown: onHandleDown }, svgIcon('grip-vertical')))
  ui.scroller = h('div', { class: 'scroller' }, ui.page, ui.gutter)
  ui.main = h('main', { class: 'main' },
    h('div', { class: 'topbar' },
      h('button', { class: 'tb-btn', title: tt('사이드바 (Ctrl+\\)'), onclick: toggleSidebar }, svgIcon('panel-left')),
      ui.crumbs,
      (ui.updBadge = h('button', { class: 'upd-badge', type: 'button', hidden: true, onclick: () => openUpdateDialog() })), // 새 버전 알림(app-update.js)
      ui.status,
      ui.favBtn,
      h('button', { class: 'tb-btn', title: tt('더 보기'), onclick: (e) => openMoreMenu(e.currentTarget) }, svgIcon('ellipsis')),
      ui.modeBtn),
    ui.banner, ui.scroller)
  $('#app').append(ui.sidebar, ui.main)
  ui.banner.after((ui.remindBanner = h('div', { class: 'banner remind-banner', hidden: true })))
  if (lsGet('offidia:side-hidden', false)) document.body.classList.add('side-hidden')
  sideNarrowInit()
  $('.side-foot', ui.sidebar).append(h('button', { class: 'side-btn', onclick: openImportDialog }, sideIcon('⤒'), tt('가져오기')))
  $('.side-foot', ui.sidebar).append(...sideExtras()) // 🧩 템플릿 · 🗑 휴지통

  ui.wsName.addEventListener('input', () => { beginRun('ws'); S.doc.title = ui.wsName.textContent.replace(/\n/g, ' '); noteInput('ws'); updateDocTitle() })
  ui.wsName.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); ui.wsName.blur() } })
}
/** 사이드바 단추의 아이콘: 글리프마다 너비가 달라도 글자가 한 줄로 맞게 자리를 고정한다 */
const sideIcon = (ch) => h('span', { class: 'si' }, uiIcon(ch))
/** 좁은 창(760px 이하)에서는 사이드바가 본문을 덮는다: 처음에는 접어 두고, 본문을 누르거나 페이지를 고르면 닫는다. */
const sideNarrow = () => innerWidth <= 760
function toggleSidebar() {
  let hidden = false
  moSide(() => { hidden = document.body.classList.toggle('side-hidden') }) // 움직임: 사이드바가 미끄러지고 본문은 따라 넓어진다
  if (!sideNarrow()) lsSet('offidia:side-hidden', hidden || null)
}
function sideNarrowInit() {
  if (sideNarrow()) document.body.classList.add('side-hidden')
  const shut = () => { if (sideNarrow()) moSide(() => document.body.classList.add('side-hidden')) }
  ui.main.addEventListener('pointerdown', (e) => {
    if (!sideNarrow() || document.body.classList.contains('side-hidden')) return
    e.preventDefault(); e.stopPropagation(); shut()
  }, true)
  ui.sidebar.addEventListener('click', (e) => { if (e.target.closest('.tnode') && !e.target.closest('.tw, .ta')) shut() })
}
/** 문서 아이콘(작업 공간 이름 앞). 페이지 아이콘과 같은 형식이고 같은 고르기 창을 쓴다. 기본은 📒(normalizeDoc).
 *  제거하면(""), 보기 모드에서는 자리를 비우고 편집 모드에서는 줄에 마우스를 올렸을 때 "추가" 자리표시를 보인다. */
function renderWsIcon() {
  const icon = str(S.doc.icon), edit = S.mode === 'edit', el = ui.wsIcon
  el.hidden = !icon && !edit
  el.disabled = !edit
  el.classList.toggle('empty', !icon)
  el.title = !edit ? '' : icon ? tt('문서 아이콘 바꾸기') : tt('문서 아이콘 추가')
  el.setAttribute('aria-label', el.title || tt('문서 아이콘'))
  if (el.dataset.icon === icon && el.firstChild) return // 같은 아이콘이면 그림을 다시 만들지 않는다
  el.dataset.icon = icon
  el.replaceChildren(icon ? iconNode(icon) : svgIcon('smile-plus'))
}
function pickDocIcon(anchor) {
  if (S.mode !== 'edit') return
  openEmojiPicker(anchor, (em) => commit(() => { S.doc.icon = em }), { onRemove: S.doc.icon ? () => commit(() => { S.doc.icon = '' }) : null }) // 필드를 지우면 다시 불러올 때 기본 아이콘이 되므로 ""로 남긴다
}
function updateDocTitle() {
  const p = curPage()
  document.title = `${(p && p.title) || tt('제목 없음')} — ${S.doc.title}`
  updateFavicon(p)
}

function renderAll() {
  moBeforeRender() // 움직임: 그리기 전 자리(사이드바 표시, 창 상태)
  syncPeek() // 행을 옆 창·가운데 창으로 열어 둔 상태 맞추기
  if (!curPage()) S.pageId = S.doc.home
  document.body.classList.toggle('editing', S.mode === 'edit')
  ui.wsName.textContent = S.doc.title
  ui.wsName.contentEditable = S.mode === 'edit' ? 'plaintext-only' : 'false'
  renderWsIcon()
  ui.modeBtn.textContent = S.mode === 'edit' ? tt('완료') : tt('✏️ 편집')
  ui.modeBtn.title = S.mode === 'edit' ? tt('보기 모드로 (편집 내용은 이미 저장 중)') : tt('편집 모드 — 이 파일에 실시간 저장')
  noteVisit()
  renderTree()
  renderCrumbs()
  renderPage()
  renderStatus()
  updateDocTitle()
  moAfterRender() // 움직임: 페이지 들어오기, 사이드바 표시 이동, 단추 이름
  aiChatSync() // AI 채팅: 오른쪽 아래 단추, 열린 창의 맥락 칩
}

