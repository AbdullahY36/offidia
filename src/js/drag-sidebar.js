// ---- 사이드바에서 페이지 끌어 옮기기 ---------------------------------------------
// 페이지 줄의 위쪽·아래쪽에 놓으면 그 앞·뒤로, 가운데에 놓으면 그 페이지의 하위 페이지로.
// 지금 페이지의 본문에 놓으면 노션처럼 그 자리에 하위 페이지 블록이 서고 페이지는 지금 페이지 아래로 온다(dropPageInBody).
let treeDragEnd = 0
function onTreePointerDown(e) {
  if (S.mode !== 'edit' || e.button !== 0) return
  const node = e.target.closest('.tnode[data-id]') // 보기 줄(.tview)은 페이지가 아니라 끌지 않는다
  if (!node || e.target.closest('.ta, .tw')) return
  const st = { id: node.dataset.id, x0: e.clientX, y0: e.clientY, started: false, target: null }
  const move = (ev) => {
    if (!st.started) {
      if (Math.hypot(ev.clientX - st.x0, ev.clientY - st.y0) < 5) return
      st.started = true
      st.ghost = h('div', { class: 'drag-ghost tree-ghost' }, node.querySelector('.ti').cloneNode(true), node.querySelector('.tt').cloneNode(true))
      st.line = h('div', { class: 'drop-line', hidden: true })
      document.body.append(st.ghost, st.line)
      document.body.classList.add('block-dragging')
      closeMenu()
    }
    st.x = ev.clientX; st.y = ev.clientY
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
    stopAutoScroll()
    st.ghost.remove()
    st.line.remove()
    setTreeDrop(null)
    document.body.classList.remove('block-dragging')
    if (ok && st.target && st.target.body) dropPageInBody(st.id, st.target.body)
    else if (ok && st.target) movePageTo(st.id, st.target.id, st.target.zone)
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
  const hit = document.elementFromPoint(x, y), node = hit && hit.closest ? hit.closest('.tnode[data-id]') : null
  if (!node) { treeBodyDragUpdate(st, x, y, hit); return }
  stopAutoScroll()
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
/** 이 블록이 서 있는 하위 페이지(하위 페이지 블록 · 원본 인라인 데이터베이스). 링크된 보기는 원본을 품지 않는다. */
const heldPage = (b) => pageById(b.type === 'page' ? b.page : b.type === 'database' && !Array.isArray(b.views) ? b.db : '')
const holdsPage = (id) => (b) => (b.type === 'page' && b.page === id) || (b.type === 'database' && b.db === id && !Array.isArray(b.views))
/** 페이지 p를 page의 본문에 놓을 수 있는가: 자기 자신이나 자기 아래 페이지, 데이터베이스 · 템플릿 편집 · 잠긴 페이지, 행 창이 열린 때는 안 된다. */
function treeCanDropInBody(p, page) {
  return !!p && !!page && S.mode === 'edit' && !PEEK && !!ui.blocks && p.id !== page.id && !page.db && !page.tplEdit && !pageLocked(page)
    && !pageDescendants(p.id).some((q) => q.id === page.id)
}
/** 사이드바의 페이지를 본문 위로 끌어 왔을 때: 블록 끌기와 같은 선으로 놓을 자리(블록 사이 · 블록 옆 새 열)를 보인다.
 *  들여쓰기는 위 블록을 따르고, 왼쪽 바깥은 사이드바에서 오는 길이라 따로 왼쪽으로 끌지 않아도 왼쪽 열 자리가 된다. */
function treeBodyDragUpdate(st, x, y, hit) {
  const page = curPage(), p = pageById(st.id)
  if (!hit || hit.closest('.scroller') !== ui.scroller || !treeCanDropInBody(p, page)) { stopAutoScroll(); return }
  const i = page.blocks.findIndex(holdsPage(p.id))
  const own = i < 0 ? [] : page.blocks.slice(i, subtreeEnd(page.blocks, i))
  const bst = { x, y, x0: x, fromSide: true, moved: new Set(own.map((b) => b.id)), hasBox: false, line: st.line, target: null }
  blockDropAt(bst, hit, () => { if (st.x != null) treeDragUpdate(st, st.x, st.y) })
  if (bst.target) st.target = { body: bst.target }
}
/** 사이드바의 페이지를 지금 페이지의 본문에 놓는다(노션처럼): 그 페이지는 지금 페이지의 하위 페이지가 되고, 놓은 자리에 하위 페이지 블록이 선다.
 *  이 페이지에 그 페이지의 블록이 이미 있으면 그 블록을 옮기고, 없으면 원래 부모 본문의 하위 페이지 블록을 데려온다(그것도 없으면 새로 만든다).
 *  사이드바에서의 순서도 본문의 하위 페이지 블록 순서를 따른다. 실행 취소 한 번. */
function dropPageInBody(id, t) {
  const page = curPage(), p = pageById(id)
  if (!treeCanDropInBody(p, page)) return
  const blocks = page.blocks, from = p.parent ? pageById(p.parent) : null
  const span = (list) => { const i = list.findIndex(holdsPage(id)); return i < 0 ? null : list.slice(i, subtreeEnd(list, i)) }
  const own = span(blocks)
  const away = !own && from && from !== page && !pageLocked(from) ? span(from.blocks) : null
  const moved = own || away || [newBlock('page', { page: id })]
  const set = new Set(moved), rest = blocks.filter((b) => !set.has(b))
  if (t.side || t.cols ? !rest.some((b) => b.id === (t.side || t.cols))
    : own && p.parent === page.id && t.indent === indentOf(own[0]) && blockMoveOrder(rest, own, t).every((b, k) => b === blocks[k])) return // 제자리
  BS.ids = []
  commit(() => {
    if (away) { // 원래 부모 본문에서 빼 온다
      const fb = from.blocks, gone = new Set(away)
      fb.splice(0, fb.length, ...fb.filter((b) => !gone.has(b)))
      if (!fb.length) fb.push(newBlock('p'))
      cmMoveThreads(from, page, away)
      from.updated = nowIso()
    }
    placeBlocks(blocks, moved, rest, t)
    const pages = S.doc.pages, moves = p.parent !== page.id
    pages.splice(pages.indexOf(p), 1)
    p.parent = page.id
    const at = blocks.indexOf(moved[0])
    const next = blocks.slice(at + 1).map(heldPage).find((q) => q && q !== p && q.parent === page.id)
    if (next) pages.splice(pages.indexOf(next), 0, p); else pages.push(p)
    if (moves) p.updated = nowIso()
    page.updated = nowIso()
    S.expanded.add(page.id)
    lsSet(expandKey(), [...S.expanded])
  })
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

