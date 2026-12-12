// ---- 슬래시 명령 -------------------------------------------------------------
const SLASH_ITEMS = [
  { t: 'p', label: '텍스트', hint: '일반 문단', icon: 'T', kw: 'text paragraph 텍스트 문단 본문' },
  { t: 'h1', label: '제목 1', hint: '큰 제목', icon: 'H1', kw: 'h1 heading title 제목 헤딩' },
  { t: 'h2', label: '제목 2', hint: '중간 제목', icon: 'H2', kw: 'h2 heading title 제목 헤딩' },
  { t: 'h3', label: '제목 3', hint: '작은 제목', icon: 'H3', kw: 'h3 heading title 제목 헤딩' },
  { t: 'bullet', label: '글머리 기호 목록', hint: '- 로도 만들 수 있어요', icon: '•', kw: 'bullet list ul 목록 글머리' },
  { t: 'number', label: '번호 매기기 목록', hint: '1. 로도 만들 수 있어요', icon: '1.', kw: 'number numbered ordered ol 번호 목록' },
  { t: 'todo', label: '할 일 목록', hint: '[] 로도 만들 수 있어요', icon: '☑', kw: 'todo check task checkbox 할일 체크' },
  { t: 'toggle', label: '토글 목록', hint: '>> 로도 만들 수 있어요', icon: '▶', kw: 'toggle collapse 토글 접기' },
  { t: 'quote', label: '인용', hint: '> 로도 만들 수 있어요', icon: '❝', kw: 'quote blockquote 인용' },
  { t: 'callout', label: '콜아웃', hint: '눈에 띄는 상자', icon: '💡', kw: 'callout note 콜아웃 강조 상자' },
  { t: 'code', label: '코드', hint: '``` 로도 만들 수 있어요', icon: '{ }', kw: 'code snippet 코드' },
  { t: 'divider', label: '구분선', hint: '--- 로도 만들 수 있어요', icon: '—', kw: 'divider hr line separator 구분선 줄' },
  { t: 'image', label: '이미지', hint: '파일에서 올리기 (붙여넣기·끌어놓기도 가능)', icon: '🖼', kw: 'image picture photo img 이미지 사진 그림' },
  { t: 'bookmark', label: '웹 북마크', hint: '주소를 제목·설명·썸네일 카드로', icon: '🔖', kw: 'bookmark web link url 북마크 링크 주소 웹' },
  { t: 'video', label: '동영상', hint: '파일 또는 주소 (YouTube 주소는 임베드로)', icon: '🎬', kw: 'video movie mp4 youtube 동영상 비디오 영상' },
  { t: 'audio', label: '오디오', hint: '파일 또는 주소', icon: '🎵', kw: 'audio sound music mp3 오디오 소리 음악 녹음' },
  { t: 'file', label: '파일', hint: '첨부 파일 카드와 다운로드', icon: '📎', kw: 'file attach attachment upload 파일 첨부' },
  { t: 'pdf', label: 'PDF', hint: 'PDF 문서를 페이지 안에서 보기', icon: '📄', kw: 'pdf document 문서 피디에프' },
  { t: 'embed', label: '임베드', hint: 'YouTube · Vimeo · Figma · Google 지도 · CodePen · 웹 페이지', icon: '🌐', kw: 'embed iframe youtube vimeo figma google maps map codepen 임베드 유튜브 비메오 피그마 지도 구글 코드펜 삽입' },
  { t: 'page', label: '하위 페이지', hint: '이 페이지 아래 새 페이지', icon: '📄', kw: 'page subpage 페이지 하위' },
  { t: 'link', label: '페이지 링크', hint: '이미 있는 페이지로 가는 링크', icon: '↗', kw: 'link page mention 링크 페이지 연결 바로가기 멘션' },
  { t: 'template', label: '템플릿', hint: '페이지 템플릿의 내용을 여기에 넣기', icon: '🧩', kw: 'template page 템플릿 서식 양식 틀 회의록 일기' },
  { t: 'button', label: '버튼', hint: '누르면 정해 둔 동작을 실행 (블록 삽입·페이지 열기…)', icon: '🔘', kw: 'button template action 버튼 템플릿 동작 자동화' },
  { t: 'synced', label: '동기화 블록', hint: '여러 곳에서 함께 바뀌는 블록 묶음', icon: '🔄', kw: 'synced sync block 동기화 싱크 블록' },
]
const DB_SLASH = [
  { t: 'db-table', label: '표 보기', hint: '인라인 데이터베이스', icon: '▦', kw: 'database table db 데이터베이스 표 테이블 디비' },
  { t: 'db-board', label: '보드 보기', hint: '상태별 칸반 보드', icon: '▥', kw: 'database board kanban db 데이터베이스 보드 칸반' },
  { t: 'db-list', label: '목록 보기', hint: '페이지 목록 데이터베이스', icon: '☰', kw: 'database list db 데이터베이스 목록 리스트' },
  { t: 'db-gallery', label: '갤러리 보기', hint: '카드로 보는 데이터베이스', icon: '▣', kw: 'database gallery card db 데이터베이스 갤러리 카드' },
  { t: 'db-calendar', label: '캘린더 보기', hint: '날짜별 달력', icon: '🗓', kw: 'database calendar db 데이터베이스 캘린더 달력 일정' },
  { t: 'db-timeline', label: '타임라인 보기', hint: '날짜 막대(간트)', icon: '▤', kw: 'database timeline gantt db 데이터베이스 타임라인 간트 일정' },
  { t: 'db-chart', label: '차트 보기', hint: '막대·선·도넛 차트', icon: '◔', kw: 'database chart graph bar line donut db 데이터베이스 차트 그래프 막대 도넛' },
  { t: 'db-form', label: '양식 보기', hint: '입력 양식으로 행 추가', icon: '✎', kw: 'database form survey db 데이터베이스 양식 폼 설문' },
  { t: 'db-page', label: '데이터베이스 - 전체 페이지', hint: '새 페이지로 만드는 표', icon: '🗂️', kw: 'database full page db 데이터베이스 전체 페이지 표' },
  { t: 'db-csv', label: 'CSV 가져오기', hint: 'CSV 파일로 표 만들기', icon: '⤒', kw: 'csv import 가져오기 데이터베이스 표' },
  { t: 'db-linked', label: '링크된 데이터베이스 보기', hint: '기존 데이터베이스를 이 자리에 따로 필터·정렬해 보기', icon: '↗', kw: 'linked database view db 링크된 데이터베이스 보기 연결 링크 디비' },
]
const SLASH_MEDIA = new Set(['image', 'bookmark', 'video', 'audio', 'file', 'pdf', 'embed'])
const SLASH_ADV = new Set(['button', 'synced', 'template'])
let slash = null // { el, id, start, miss }
function openSlash(el, id, start, fromPlus = false) {
  const ctx = { el, id, start, miss: 0 }
  openMenu(caretRect() || el.getBoundingClientRect(), slashItems('', ctx), { keyboard: true, cls: 'menu-slash', onClose: () => {
    if (slash === ctx) slash = null
    // ＋로 연 메뉴를 고르지 않고 닫으면 임시로 넣은 "/"를 지운다
    if (fromPlus && document.contains(el) && el.textContent === '/') {
      el.textContent = ''
      syncEditable(el)
      touched()
      if (document.activeElement === el) setCaret(el, 0)
    }
  } })
  slash = ctx
}
function closeSlash() { if (slash) closeMenu() }
function slashItems(q, ctx) {
  q = q.trim().toLowerCase()
  const pick = (items) => items.filter((it) => !q || (it.label + ' ' + it.kw + ' ' + it.t).toLowerCase().includes(q))
    .map((it) => ({ label: it.label, hint: it.hint, icon: it.icon, action: () => applySlash(it.t, ctx) }))
  const list = pick(SLASH_ITEMS), more = pick(MORE_SLASH), dbs = pick(DB_SLASH)
  if (q) return withColorSlash(q, ctx, [...list, ...more, ...dbs])
  // 걸러 찾지 않을 때는 구획으로 나눈다: 기본 블록 · 미디어 · 고급 블록(표·다단·수식·버튼·동기화…) · 데이터베이스
  const part = (set) => pick(SLASH_ITEMS.filter((it) => set.has(it.t)))
  return withColorSlash(q, ctx, [{ section: '기본 블록' }, ...pick(SLASH_ITEMS.filter((it) => !SLASH_MEDIA.has(it.t) && !SLASH_ADV.has(it.t))),
    { section: '미디어' }, ...part(SLASH_MEDIA), { section: '고급 블록' }, ...more, ...part(SLASH_ADV), { section: '데이터베이스' }, ...dbs])
}
function updateSlash() {
  const ctx = slash
  if (!ctx || !document.contains(ctx.el)) return closeMenu()
  const off = caretOffset(ctx.el), text = ctx.el.textContent
  if (off <= ctx.start || text[ctx.start] !== '/') return closeMenu()
  const q = text.slice(ctx.start + 1, off)
  if (q.length > 24) return closeMenu()
  const items = slashItems(q, ctx)
  ctx.miss = items.length ? 0 : ctx.miss + 1
  if (ctx.miss > 3) return closeMenu()
  fillMenu(items)
}
function applySlash(t, ctx) {
  const b = blockById(ctx.id), el = ctx.el
  if (!b || !document.contains(el)) return
  const end = Math.max(caretOffset(el), ctx.start + 1)
  rangeOf(el, ctx.start, end).deleteContents()
  const empty = !el.textContent.trim()
  if (t.startsWith('db-')) { createDbFromSlash(t.slice(3), b, el, empty); return }
  if (XTYPE_INIT[t]) { slashExtra(t, b, el, empty); return }
  if (t === 'link') { syncEditable(el); touched(); openLinkMenu(el, b.id, caretOffset(el), '', true); return }
  if (t === 'template') { commit(() => syncEditable(el), { render: false }); openTemplates({ mode: 'insert', blockId: b.id }); return }
  const more = MORE_SLASH.find((it) => it.t === t)
  if (more) { runSlashItem(more, b, el, empty); return }
  if (t === 'page') {
    const np = newPage('', S.pageId)
    commit(() => {
      syncEditable(el)
      const pages = S.doc.pages, desc = pageDescendants(S.pageId)
      pages.splice(pages.indexOf(desc.length ? desc[desc.length - 1] : curPage()) + 1, 0, np)
      if (empty) { convertBlock(b, 'page'); b.page = np.id } else insertAfter(b.id, newBlock('page', { page: np.id }))
    }, { render: false })
    go(np.id, { focusTitle: true })
    return
  }
  let focusId = null
  commit(() => {
    syncEditable(el)
    if (t === 'divider') {
      if (empty) convertBlock(b, 'divider'); else insertAfter(b.id, newBlock('divider'))
      const dv = empty ? b : curPage().blocks[blockIndex(b.id) + 1]
      const np = insertAfter(dv.id, newBlock('p'))
      focusId = np.id
    } else if (empty) { convertBlock(b, t); focusId = b.id }
    else { const nb = insertAfter(b.id, convertBlock(newBlock('p'), t)); focusId = nb.id }
  })
  if (MEDIA_TYPES.has(t)) { openMediaDialog(focusId); return }
  if (t === 'image') pickImages((files) => files[0] && setImage(focusId, files[0]))
  else focusEditable(focusId, 'end')
}

