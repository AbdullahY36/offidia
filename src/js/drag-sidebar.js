// ---- 사이드바에서 페이지 끌어 옮기기 ---------------------------------------------
// 페이지 줄의 위쪽·아래쪽에 놓으면 그 앞·뒤로, 가운데에 놓으면 그 페이지의 하위 페이지로.
let treeDragEnd = 0
function onTreePointerDown(e) {
  if (S.mode !== 'edit' || e.button !== 0) return
  const node = e.target.closest('.tnode')
  if (!node || e.target.closest('.ta, .tw')) return
  const st = { id: node.dataset.id, x0: e.clientX, y0: e.clientY, started: false, target: null }
  const move = (ev) => {
    if (!st.started) {
      if (Math.hypot(ev.clientX - st.x0, ev.clientY - st.y0) < 5) return
      st.started = true
      st.ghost = h('div', { class: 'drag-ghost tree-ghost' }, `${node.querySelector('.ti').textContent} ${node.querySelector('.tt').textContent}`)
      st.line = h('div', { class: 'drop-line', hidden: true })
      document.body.append(st.ghost, st.line)
      document.body.classList.add('block-dragging')
      closeMenu()
    }
    st.ghost.style.transform = `translate(${ev.clientX + 12}px, ${ev.clientY + 8}px)`
    treeDragUpdate(st, ev.clientX, ev.clientY)
  }
  const done = (ok) => {
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', up)
    window.removeEventListener('pointercancel', cancel)
    window.removeEventListener('keydown', key, true)
    if (!st.started) return
    treeDragEnd = Date.now()
    st.ghost.remove()
    st.line.remove()
    setTreeDrop(null)
    document.body.classList.remove('block-dragging')
    if (ok && st.target) movePageTo(st.id, st.target.id, st.target.zone)
  }
  const up = () => done(true)
  const cancel = () => done(false)
  const key = (ev) => { if (ev.key === 'Escape' && st.started) { ev.preventDefault(); ev.stopPropagation(); done(false) } }
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
  window.addEventListener('pointercancel', cancel)
  window.addEventListener('keydown', key, true)
}
function treeDragUpdate(st, x, y) {
  st.target = null
  st.line.hidden = true
  setTreeDrop(null)
  const hit = document.elementFromPoint(x, y), node = hit && hit.closest ? hit.closest('.tnode') : null
  if (!node) return
  const tid = node.dataset.id
  if (tid === st.id || pageDescendants(st.id).some((p) => p.id === tid)) return // 자기 아래로는 못 옮긴다
  const r = node.getBoundingClientRect(), f = (y - r.top) / r.height
  const zone = f < 0.28 ? 'before' : f > 0.72 ? 'after' : 'in'
  st.target = { id: tid, zone }
  if (zone === 'in') { setTreeDrop(node); return }
  const inset = (parseFloat(node.style.getPropertyValue('--d')) || 0) * 14 + 24
  Object.assign(st.line.style, { top: (zone === 'before' ? r.top - 2 : r.bottom - 2) + 'px', left: r.left + inset + 'px', width: Math.max(30, r.width - inset) + 'px' })
  st.line.hidden = false
}
function movePageTo(id, targetId, zone) {
  const p = pageById(id), t = pageById(targetId)
  if (!p || !t || id === targetId || pageDescendants(id).some((q) => q.id === targetId)) return
  if (zone === 'after' && S.expanded.has(t.id) && childPages(t.id).some((q) => q.id !== id)) zone = 'first' // 펼친 페이지 바로 밑 = 첫 하위 페이지
  const from = p.parent
  commit(() => {
    const pages = S.doc.pages
    pages.splice(pages.indexOf(p), 1)
    if (zone === 'in' || zone === 'first') {
      p.parent = t.id
      const first = zone === 'first' && childPages(t.id)[0]
      if (first) pages.splice(pages.indexOf(first), 0, p); else pages.push(p)
      S.expanded.add(t.id)
      lsSet(expandKey(), [...S.expanded])
    } else {
      p.parent = t.parent
      pages.splice(pages.indexOf(t) + (zone === 'after' ? 1 : 0), 0, p)
    }
    const d = p.parent !== from && dbPageOf(p.parent)
    if (d) afterRowInsert(d, p) // 데이터베이스 안으로 옮겨 행이 됐다: ID 번호를 매긴다
  })
}

