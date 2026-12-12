// ---- 단축키: 전역 분기와 도움말 ---------------------------------------------------
// 물리 키(e.code)로 가린다: Shift와 함께 누른 숫자·기호, 한글 입력 상태에서도 같은 키로 잡힌다.
const TURN_KEYS_SHIFT = { ...TURN_KEYS, 9: 'page' } // Ctrl+Shift+숫자 (노션 Windows)
function globalShortcut(e) {
  if (!(e.ctrlKey || e.metaKey)) return false
  const c = e.code, plain = !e.altKey && !e.shiftKey, shift = e.shiftKey && !e.altKey, alt = e.altKey && !e.shiftKey
  const composing = e.isComposing || e.keyCode === 229
  const hit = (fn, leave) => {
    e.preventDefault()
    // 조합 중인 한글은 먼저 확정한다(페이지가 다시 그려지면 조합 중인 글자가 엉킨다)
    if (leave && composing && document.activeElement && document.activeElement !== document.body) document.activeElement.blur()
    fn()
    return true
  }
  if (plain && (c === 'BracketLeft' || c === 'BracketRight')) return hit(() => navStep(c === 'BracketLeft' ? -1 : 1), true)
  if (shift && c === 'KeyU') return hit(goParent, true)
  if ((shift || alt) && c === 'KeyL') return hit(toggleTheme) // Ctrl+Alt+L: Edge가 Ctrl+Shift+L(붙여넣고 검색)을 가져갈 때
  if (shift && c === 'Slash') return hit(openShortcutHelp, true)
  if (alt && c === 'KeyT') return hit(toggleAllToggles, true)
  if (alt && X_SHORTCUT[c]) return hit(X_SHORTCUT[c], true) // 버전 기록 · 지금 버전 저장
  if (plain && c === 'KeyJ') return hit(aiChatToggle, true) // AI 채팅 (노션과 같은 키)
  if (S.mode !== 'edit' || composing || pageLocked()) return false
  if (plain && c === 'Slash') return hit(openBlockCmd)
  if (shift && /^Digit\d$/.test(c)) {
    const tg = shortcutTarget(), t = TURN_KEYS_SHIFT[c.slice(5)]
    if (!tg || !t) return false
    return hit(() => {
      if (t === 'page') turnIntoPage(tg.ids)
      else { turnInto(tg.ids, t, { focusText: !!tg.caret }); if (!tg.caret) focusSink() }
    })
  }
  return false
}
const SHORTCUTS = [
  ['이동 · 보기', [
    ['페이지 검색', 'Ctrl+P · Ctrl+K(고른 글자가 없을 때)'], ['뒤로 / 앞으로', 'Ctrl+[ / Ctrl+]'], ['상위 페이지로', 'Ctrl+Shift+U'],
    ['사이드바 열기/닫기', 'Ctrl+\\'], ['다크 모드 전환', 'Ctrl+Shift+L · Ctrl+Alt+L'], ['모든 토글 펼치기/접기', 'Ctrl+Alt+T'],
    ['바로 저장', 'Ctrl+S'], ['단축키 도움말', 'Ctrl+Shift+/'],
    ['버전 기록', 'Ctrl+Alt+H'], ['지금 버전 저장', 'Ctrl+Alt+S'], ['AI 채팅 열기/닫기', 'Ctrl+J'],
  ]],
  ['블록', [
    ['블록 명령(전환 · 색 · 삭제…) 걸러 고르기', 'Ctrl+/'], ['슬래시 명령', '/'], ['페이지 링크', '[[ 또는 @'],
    ['색 바꾸기', '/빨강 · /파랑 배경 · /기본'], ['날짜 · 알림', '@오늘 · @내일 · @2026-12-25'], ['이모지', ': + 이름 (예: :smile:)'],
    ['텍스트로', 'Ctrl+Shift+0 · Ctrl+Alt+0'], ['제목 1 · 2 · 3', 'Ctrl+Shift+1~3 · Ctrl+Alt+1~3'], ['할 일', 'Ctrl+Shift+4 · Ctrl+Alt+4'],
    ['글머리 기호 목록', 'Ctrl+Shift+5 · Ctrl+Alt+5'], ['번호 매기기 목록', 'Ctrl+Shift+6 · Ctrl+Alt+6'], ['토글', 'Ctrl+Shift+7 · Ctrl+Alt+7'],
    ['코드', 'Ctrl+Shift+8 · Ctrl+Alt+8'], ['하위 페이지로', 'Ctrl+Shift+9'],
    ['들여쓰기 / 내어쓰기', 'Tab / Shift+Tab'], ['블록 위·아래로 옮기기', 'Ctrl+Shift+↑ / ↓'], ['블록 복제', 'Ctrl+D'], ['댓글', 'Ctrl+Shift+M'],
    ['할 일 체크 · 토글(목록·제목) 펼치기', 'Ctrl+Enter'], ['지금 블록 선택', 'Esc'], ['선택을 위·아래로 늘리기', 'Shift+↑ / ↓'], ['모든 블록 선택', 'Ctrl+A 두 번'],
    ['표: 다음 칸 / 이전 칸 · 아래 칸', 'Tab / Shift+Tab · Enter'],
  ]],
  ['데이터베이스', [
    ['행 선택 / 범위 선택', 'Ctrl+클릭 / Shift+클릭'], ['고른 행 삭제', 'Delete'], ['행 선택 해제 · 열린 창 닫기', 'Esc'],
    ['창에서 이전 / 다음 행', 'Ctrl+Shift+K / Ctrl+Shift+J'],
  ]],
  ['글자', [
    ['굵게 · 기울임 · 밑줄', 'Ctrl+B · I · U'], ['취소선', 'Ctrl+Shift+S · Ctrl+Shift+X'], ['코드', 'Ctrl+E'], ['형광펜', 'Ctrl+Shift+H'], ['링크', 'Ctrl+K'],
    ['수식(고른 글자를 TeX 수식으로 · 수식 편집)', 'Ctrl+Shift+E · $$식$$'],
    ['실행 취소 / 다시 실행', 'Ctrl+Z / Ctrl+Shift+Z · Ctrl+Y'],
    ['자동 바꿈 (→ ← ↔ ⇒ —)', '->  <-  <->  =>  --'], ['자동 바꿈 되돌리기', '바로 Backspace 또는 Ctrl+Z'],
  ]],
]
function openShortcutHelp() {
  if ($('.modal-back')) return
  closePop()
  // Mac에서는 ⌘ · ⌥로 적는다(동작은 같은 물리 키)
  const mac = /Mac|iPhone|iPad/i.test(navigator.platform || '')
  const show = (keys) => (mac ? keys.replace(/Ctrl\+/g, '⌘').replace(/Alt\+/g, '⌥').replace(/Shift\+/g, '⇧') : keys)
  modal({ title: '단축키', body: h('div', { class: 'keys' }, SHORTCUTS.flatMap(([name, rows]) => [h('h3', null, name),
    ...rows.map(([what, keys]) => h('div', { class: 'kr' }, h('span', null, what), h('span', null, show(keys))))]),
  mac ? null : h('p', { class: 'keys-note' }, 'Windows 입력기가 Ctrl+Shift+0을, Edge가 Ctrl+Shift+L · Ctrl+Shift+S를 먼저 가져가면 함께 적힌 다른 키(Ctrl+Alt+0 · Ctrl+Alt+L · Ctrl+Shift+X)를 쓰세요.')),
  actions: [{ label: '닫기', value: true, primary: true }] })
}
/** ⋯ 메뉴에 덧붙는 항목: 즐겨찾기(페이지 묶음) / 테마, 단축키, AI 프로바이더(설정 묶음). */
function moreMenuFav() {
  const p = curPage()
  return S.mode === 'edit' && p ? { label: isFav(p) ? '즐겨찾기에서 제거' : '즐겨찾기에 추가', icon: isFav(p) ? '★' : '☆', action: () => toggleFav(p.id) } : null
}
function moreMenuExtra(anchor) {
  const rect = anchor.getBoundingClientRect()
  return [
    { label: '테마', icon: isDark() ? '🌙' : '☀', hint: THEME_LABEL[getTheme()] + ' · Ctrl+Shift+L', action: () => openThemeMenu(rect) },
    { label: '단축키', icon: '⌨', hint: 'Ctrl+Shift+/', action: openShortcutHelp },
    { label: 'AI 프로바이더', icon: 'key-round', hint: aiStatusHint(), action: openAiSettings },
  ].filter(Boolean)
}

