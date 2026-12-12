// ===================================================================
// E. 팝업: 메뉴, 슬래시 명령, 서식 도구, 블록 메뉴, 드래그 이동, 이미지, 이모지
// ===================================================================
let menu = null
function placePopup(el, rect) {
  el.style.left = '-9999px'; el.style.top = '0px'
  document.body.append(el)
  const w = el.offsetWidth, ht = el.offsetHeight
  const x = Math.max(8, Math.min(rect.left, innerWidth - w - 8))
  let y = rect.bottom + 6
  if (y + ht > innerHeight - 8) y = Math.max(8, rect.top - ht - 6)
  el.style.left = x + 'px'; el.style.top = y + 'px'
  moOrigin(el, rect) // 연 자리에서 펼쳐지게
}
function openMenu(rect, items, { onClose, keyboard = false, cls = '', minWidth = 0 } = {}) {
  closeMenu()
  menu = { el: h('div', { class: 'menu' + (cls ? ' ' + cls : ''), role: 'menu' }), items: [], active: 0, onClose, keyboard }
  if (minWidth) menu.el.style.minWidth = Math.round(minWidth) + 'px'
  fillMenu(items)
  placePopup(menu.el, rect)
  return menu
}
function fillMenu(items) {
  const m = menu
  if (m.items.length) m.el.classList.remove('mo-in') // 걸러 다시 채우면 차례 등장 없이 바로
  m.el.textContent = ''
  m.items = []
  for (const it of items) {
    if (it.section) { m.el.append(h('div', { class: 'sec' }, it.section)); continue }
    const idx = m.items.length
    // 고른 상태는 오른쪽 ✓ 아이콘으로: it.checked, 또는 글 끝의 '  ✓'(예전 표기)
    let label = it.label, checked = !!it.checked
    if (typeof label === 'string' && /\s+✓$/.test(label)) { label = label.replace(/\s+✓$/, ''); checked = true }
    const row = h('div', { class: 'item' + (it.danger ? ' danger' : '') + (it.off ? ' off' : ''), role: 'menuitem', 'aria-checked': checked ? 'true' : null,
      onmousedown: (e) => e.preventDefault(), onclick: () => { if (!it.off) pickMenu(idx) }, onmousemove: () => { if (m.active !== idx) setActive(idx) } },
    it.icon != null ? h('span', { class: 'ic' }, uiIcon(it.icon)) : null,
    h('span', { class: 'lb' }, label, it.hint ? h('small', null, it.hint) : null),
    checked ? h('span', { class: 'mk' }, svgIcon('check')) : null)
    m.items.push({ ...it, row })
    m.el.append(row)
  }
  if (!m.items.length) m.el.append(h('div', { class: 'empty' }, tt('결과 없음')))
  setActive(0)
}
function setActive(i) {
  if (!menu) return
  menu.items.forEach((it, k) => it.row.classList.toggle('active', k === i))
  menu.active = i
  const row = menu.items[i] && menu.items[i].row
  if (row) row.scrollIntoView({ block: 'nearest' })
}
function pickMenu(i) {
  const it = menu && menu.items[i]
  if (!it || it.off) return
  closeMenu()
  if (it.action) it.action()
}
function closeMenu() {
  if (!menu) return
  const m = menu
  menu = null
  m.el.remove()
  if (m.onClose) m.onClose()
}
function menuKeydown(e) {
  if (!menu || !menu.keyboard) return false
  const n = menu.items.length
  if (e.key === 'ArrowDown') { e.preventDefault(); if (n) setActive((menu.active + 1) % n); return true }
  if (e.key === 'ArrowUp') { e.preventDefault(); if (n) setActive((menu.active - 1 + n) % n); return true }
  if (e.key === 'Enter' || e.key === 'Tab') { if (!n) { closeMenu(); return false } e.preventDefault(); pickMenu(menu.active); return true }
  if (e.key === 'Escape') { e.preventDefault(); closeMenu(); return true }
  return false
}

