// ---- 색 ---------------------------------------------------------------------
const COLOR_LABEL = { gray: '회색', brown: '갈색', orange: '주황', yellow: '노랑', green: '초록', blue: '파랑', purple: '보라', pink: '분홍', red: '빨강' }
function colorItems(apply) {
  const swatch = (style) => h('span', { style: 'font-weight:600;border-radius:3px;padding:0 5px;' + style }, 'A')
  return [
    { section: '글자 색' },
    { label: '기본', icon: swatch(''), action: () => apply('') },
    ...COLOR_NAMES.map((c) => ({ label: COLOR_LABEL[c], icon: swatch(`color:var(--t-${c})`), action: () => apply(c) })),
    { section: '배경 색' },
    ...COLOR_NAMES.map((c) => ({ label: COLOR_LABEL[c] + ' 배경', icon: swatch(`background:var(--b-${c})`), action: () => apply(c + '_bg') })),
  ]
}
function setBlockColor(ids, c) {
  commit(() => { for (const id of ids) { const b = blockById(id); if (!b) continue; if (c) b.color = c; else delete b.color } })
  if (BS.ids.length) focusSink()
}
/** node를 조상 anc 밖으로 빼낸다: anc를 앞·뒤 조각으로 나누고 node를 감싼 가운데 껍데기만 벗긴다. */
function liftOut(node, anc) {
  const r = document.createRange()
  r.setStart(anc, 0)
  r.setEndBefore(node)
  const before = r.extractContents()
  r.setStartAfter(node)
  r.setEnd(anc, anc.childNodes.length)
  const after = r.extractContents()
  const keep = (f) => f.textContent || f.querySelector('br')
  if (keep(before)) { const x = anc.cloneNode(false); x.append(before); anc.before(x) }
  if (keep(after)) { const x = anc.cloneNode(false); x.append(after); anc.after(x) }
  anc.replaceWith(...anc.childNodes)
}
/** 고른 글자에 색을 준다. 한 글자에는 색이 하나: 안팎의 다른 색은 걷어낸다. ''이면 색을 지운다. */
function applyInlineColor(c) {
  const el = selectionEditable(), sel = getSelection()
  if (!el || !sel.rangeCount || sel.isCollapsed) return
  const r = sel.getRangeAt(0)
  domEdit(el, () => {
    const w = document.createElement('span')
    w.append(r.extractContents())
    for (const x of w.querySelectorAll('span[data-color]')) x.replaceWith(...x.childNodes)
    r.insertNode(w)
    for (let a = w.parentElement.closest('span[data-color]'); a && el.contains(a); a = w.parentElement.closest('span[data-color]')) liftOut(w, a)
    const nr = document.createRange()
    if (c) { w.setAttribute('data-color', c); nr.selectNodeContents(w) }
    else {
      const first = w.firstChild, last = w.lastChild
      w.replaceWith(...w.childNodes)
      if (!first) return
      nr.setStartBefore(first)
      nr.setEndAfter(last)
    }
    sel.removeAllRanges()
    sel.addRange(nr)
  })
  updateFmt()
}
function openTurnMenu(id, anchor) {
  const b = blockById(id)
  if (!b) return
  openMenu(anchor.getBoundingClientRect(), [{ section: '전환' }, ...SLASH_ITEMS.filter((it) => TEXT_TYPES.has(it.t) || it.t === 'code')
    .map((it) => ({ label: it.label + (it.t === b.type && !b.toggle ? '  ✓' : ''), icon: it.icon, action: () => turnInto([id], it.t, { focusText: true }) })),
  ...TOGGLE_TURNS.map((it) => ({ label: it.label + (it.t === b.type && b.toggle ? '  ✓' : ''), icon: it.icon, action: () => turnIntoToggleHeading([id], it.t, { focusText: true }) })), pageTurnItem(() => [id])], { keyboard: true })
}
/** 블록 종류를 바꾼다. 하나를 글 편집 중에 바꿀 때만 캐럿을 그 블록에 둔다. */
function turnInto(ids, t, { focusText = false } = {}) {
  const list = ids.map((id) => blockById(id)).filter((b) => b && b.type !== t)
  if (!list.length) return
  commit(() => { for (const b of list) convertBlock(b, t) },
    { focus: focusText && ids.length === 1 && (isRich(t) || t === 'code') ? [ids[0], 'end'] : null })
}
/** 전환 목록(블록 메뉴 · Ctrl+/ · 전환 메뉴)에 덧붙는 종류: 토글 제목 1~3 */
const TOGGLE_TURNS = [1, 2, 3].map((n) => ({ t: 'h' + n, label: `토글 제목 ${n}`, icon: '▸H' + n, kw: `toggle heading h${n} 토글 제목 접기 헤딩` }))
function turnIntoToggleHeading(ids, t, { focusText = false } = {}) {
  const list = ids.map((id) => blockById(id)).filter((b) => b && (isRich(b.type) || b.type === 'code') && !(b.type === t && b.toggle))
  if (!list.length) return
  commit(() => { for (const b of list) { if (b.type !== t) convertBlock(b, t); b.toggle = true; b.open = true } },
    { focus: focusText && ids.length === 1 ? [ids[0], 'end'] : null })
}

// ---- 슬래시 색 명령 ------------------------------------------------------------
// /빨강 · /파랑 배경 · /red · /red background · /기본 — 지금 블록의 글자 색·배경 색을 바꾼다.
// 항목은 블록 메뉴·블록 명령(Ctrl+/)과 같은 colorItems()에서 얻고, 여기서는 이름으로 찾는 법만 더한다.
const COLOR_ALIAS = { gray: '회색 그레이 grey', brown: '갈색 브라운', orange: '주황 주황색 오렌지', yellow: '노랑 노란색 노란 옐로', green: '초록 초록색 녹색 그린',
  blue: '파랑 파란색 파란 블루', purple: '보라 보라색 퍼플', pink: '분홍 분홍색 핑크', red: '빨강 빨간색 빨간 레드' }
/** 슬래시 메뉴 항목에 색 명령을 붙인다. 색 이름을 정확히 쳤으면(/빨강, /red) 색을 맨 위에 둔다. */
function withColorSlash(q, ctx, base) {
  q = q.trim().toLowerCase().replace(/\s+/g, ' ')
  const all = []
  colorItems((c) => applyColorSlash(c, ctx)).filter((it) => !it.section).forEach((it, i) => {
    // colorItems의 순서: 기본, 글자 색 9개, 배경 색 9개
    const name = i ? COLOR_NAMES[(i - 1) % COLOR_NAMES.length] : '', bg = i > COLOR_NAMES.length
    const own = name ? [name, ...COLOR_ALIAS[name].split(' ')] : ['기본', '기본 색', 'default', 'none', '색 지우기', '색 없음']
    const names = bg ? [...own.flatMap((n) => [n + ' 배경', n + '배경', n + ' background', n + ' bg']), name + '_bg'] : own
    all.push({ item: { ...it, hint: name ? (bg ? '배경 색' : '글자 색') : '글자 색 · 배경 색 지우기' }, names, generic: bg ? ['색', 'color', '배경', 'background', 'bg'] : ['색', 'color', '글자 색'] })
  })
  const hit = q ? all.filter((x) => x.names.some((n) => n.includes(q)) || x.generic.some((g) => g.startsWith(q))) : all
  if (!hit.length) return base
  if (!q) return [...base, { section: '색' }, ...hit.map((x) => x.item)]
  const exact = hit.filter((x) => x.names.includes(q))
  return exact.length ? [...exact, ...hit.filter((x) => !exact.includes(x))].map((x) => x.item).concat(base) : [...base, ...hit.map((x) => x.item)]
}
function applyColorSlash(c, ctx) {
  const b = blockById(ctx.id), el = ctx.el
  if (!b || !document.contains(el) || pageLocked()) return
  const end = Math.max(caretOffset(el), ctx.start + 1)
  if (el.textContent[ctx.start] === '/') rangeOf(el, ctx.start, end).deleteContents()
  commit(() => { syncEditable(el); if (c) b.color = c; else delete b.color }, { focus: [b.id, ctx.start] })
}

