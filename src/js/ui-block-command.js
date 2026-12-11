// ---- 블록 명령 (Ctrl+/): 지금 블록이나 고른 블록의 메뉴를 열고, 입력으로 걸러 고른다 -------------
let blockCmd = null // 열려 있는 동안 { input }
/** 단축키의 대상 블록: 고른 블록이 있으면 그것들, 없으면 캐럿이 있는 블록. */
function shortcutTarget() {
  const heads = selHeads()
  if (heads.length) return { ids: heads, caret: null }
  const c = captureCaret()
  const id = c && c.key !== 'title' ? c.key.split(':')[0] : null
  return id && blockById(id) ? { ids: [id], caret: c } : null
}
function openBlockCmd() {
  if (blockCmd) { closeMenu(); return }
  if (S.mode !== 'edit' || pageLocked()) return
  const tg = shortcutTarget()
  const row = tg && rowEl(tg.ids[0])
  if (!row) return
  const { ids, caret } = tg
  const covered = caret ? new Set(ids) : selCovered()
  closeSlash(); hideFmt()
  const reselect = () => selectBlocks(ids, { scroll: false })
  const back = () => { if (caret) focusEditable(caret.key, caret.offset) }
  const all = [
    { section: '전환' },
    ...SLASH_ITEMS.filter((it) => TEXT_TYPES.has(it.t) || it.t === 'code')
      .map((it) => ({ label: it.label, icon: it.icon, kw: it.kw + ' 전환 turn', action: () => { turnInto(ids, it.t, { focusText: !!caret }); if (!caret) focusSink() } })),
    ...TOGGLE_TURNS.map((it) => ({ label: it.label, icon: it.icon, kw: it.kw + ' 전환 turn', action: () => { turnIntoToggleHeading(ids, it.t, { focusText: !!caret }); if (!caret) focusSink() } })),
    { label: '페이지', icon: '📄', hint: '하위 블록은 그 페이지의 본문으로', kw: 'page 페이지로 전환 하위 turn', action: () => turnIntoPage(ids) },
    { section: '동작' },
    { label: '삭제', icon: '🗑', hint: 'Delete', kw: 'delete remove 지우기', danger: true, action: () => { reselect(); deleteSelection() } },
    { label: '복제', icon: '⧉', hint: 'Ctrl+D', kw: 'duplicate copy 복사', action: () => { reselect(); duplicateSelection() } },
    { label: '위로 이동', icon: '↑', hint: 'Ctrl+Shift+↑', kw: 'move up', action: () => { reselect(); moveSelection(-1) } },
    { label: '아래로 이동', icon: '↓', hint: 'Ctrl+Shift+↓', kw: 'move down', action: () => { reselect(); moveSelection(1) } },
    { label: '댓글', icon: '💬', hint: 'Ctrl+Shift+M', kw: 'comment 댓글 토론 메모', action: () => cmOpenForBlock(ids[0]) },
    { label: '블록 링크 복사', icon: '🔗', kw: 'link copy 링크 복사', action: () => copyText(blockLinkUrl(S.pageId, ids[0]), '블록 링크를 복사했습니다') },
    { label: '옮기기', icon: '↪', hint: '다른 페이지로', kw: 'move to 옮기기 이동 다른 페이지', action: () => { reselect(); openMoveTo(rect) } },
    ...(ids.length === 1 ? [...imageMenuItems(blockById(ids[0])), ...codeMenuItems(blockById(ids[0]))].map((it) => ({ ...it, kw: 'image code 이미지 코드' })) : []),
    ...colorItems((c) => { setBlockColor(ids, c); back() }).map((it) => (it.section ? it : { ...it, kw: 'color 색 ' + (it.label === '기본' ? 'default 기본 색' : '') })),
  ]
  const rect = row.getBoundingClientRect()
  const input = h('input', { class: 'menu-filter', placeholder: '블록 명령 걸러 찾기…', spellcheck: 'false', 'aria-label': '블록 명령' })
  input.style.left = Math.max(8, Math.min(rect.left, innerWidth - 256)) + 'px'
  input.style.top = Math.max(8, Math.min(rect.bottom + 4, innerHeight - 48)) + 'px'
  document.body.append(input)
  const ctx = { input }
  const m = openMenu(input.getBoundingClientRect(), all, { keyboard: true, onClose: () => {
    if (blockCmd === ctx) blockCmd = null
    input.remove()
    paintBlockSel()
    if (!document.contains(row)) return
    if (caret) back(); else reselect()
  } })
  blockCmd = ctx
  input.addEventListener('input', () => {
    if (menu !== m) return
    const q = input.value.trim().toLowerCase()
    fillMenu(q ? all.filter((it) => !it.section && (it.label + ' ' + (it.kw || '')).toLowerCase().includes(q)) : all)
  })
  input.addEventListener('blur', () => setTimeout(() => { if (menu === m && document.activeElement !== input) closeMenu() }, 0))
  input.focus({ preventScroll: true })
  // 포커스가 입력 칸으로 가면 블록 선택이 풀린다: 닫을 때 되돌리고, 그동안은 표시만 남긴다
  setTimeout(() => { if (menu === m) for (const r of blockRows()) if (covered.has(r.dataset.id)) r.classList.add('bsel') }, 0)
}
/** 블록을 하위 페이지로(Ctrl+Shift+9, 블록 명령): 블록 메뉴의 "페이지로 전환"과 같은 동작. */
const turnIntoPage = (ids) => blocksToPage(ids)
/** 페이지의 토글을 한꺼번에: 닫힌 것이 하나라도 있으면 모두 펼치고, 아니면 모두 접는다. */
function toggleAllToggles() {
  const p = curPage()
  const tgs = p && !p.db ? p.blocks.filter(isToggle) : [] // 토글 목록과 토글 제목
  if (!tgs.length) return
  const open = tgs.some((b) => !b.open)
  const apply = () => { for (const b of tgs) { if (open) b.open = true; else delete b.open } }
  if (S.mode === 'edit' && !pageLocked(p)) {
    const c = captureCaret(), had = BS.ids.length > 0
    commit(apply, { focus: c ? [c.key, c.offset] : null })
    if (had) { const keep = BS.ids.filter((id) => rowEl(id)); if (keep.length) selectBlocks(keep, { scroll: false }); else clearBlockSel() }
  } else { apply(); renderBlocks() } // 보기 모드: 화면 상태만
  toast(open ? '토글을 모두 펼쳤습니다' : '토글을 모두 접었습니다', 1400)
}

