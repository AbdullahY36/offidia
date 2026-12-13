// ---- 내비게이션 --------------------------------------------------------------
function pageFromHash() {
  const m = location.hash.match(/^#p\/(.+)$/)
  if (!m) return null
  const id = decodeURIComponent(m[1])
  return pageById(id) || isTrashed(id) ? id : blockLinkFromHash(id)
}
function setHash(id, replace) {
  const hash = '#p/' + id
  if (location.hash === hash) return
  try { if (replace) history.replaceState(null, '', hash); else history.pushState(null, '', hash) } catch { location.hash = hash }
}
function go(id, { replace = false, focusTitle = false } = {}) {
  if (!pageById(id) && !isTrashed(id)) id = S.doc.home
  endRun()
  closeMenu()
  closePop()
  BS.ids = []
  S.pageId = id
  expandAncestors(id)
  setHash(id, replace)
  renderAll()
  ui.scroller.scrollTop = 0
  if (focusTitle) focusEditable('title', 'end')
  if (focusTitle === 'select') {
    const title = editableEl('title')
    if (title?.isContentEditable) getSelection().selectAllChildren(title)
  }
}
function onHashChange() {
  const id = pageFromHash()
  // 행을 창으로 열어 둔 동안 주소는 뒤 페이지다: 그 주소로 온 알림(한 번의 이동에 popstate·hashchange가 잇달아 온다)에 창을 닫지 않는다
  if (PEEK && id === PEEK.hostId && !pendingJump) return
  if (id && id !== S.pageId) { endRun(); BS.ids = []; S.pageId = id; expandAncestors(id); renderAll(); ui.scroller.scrollTop = 0 }
  flushBlockJump(id)
}
// ---- 방문 기록 (Ctrl+[ · Ctrl+]) · 최근 페이지 ------------------------------------
// 방문 기록은 이 탭 안에서만, 최근 페이지는 문서(docId)별로 이 브라우저에 기억한다(파일은 바뀌지 않는다).
const NAV = { stack: [], idx: -1, last: null, moving: false }
const recentKey = () => 'offidia:recent:' + S.doc.docId
function recentIds() {
  const v = lsGet(recentKey(), [])
  return (Array.isArray(v) ? v : []).filter((id) => typeof id === 'string' && pageById(id))
}
/** renderAll이 부른다: 보는 페이지가 바뀌었으면 방문 기록과 최근 페이지에 적는다. */
function noteVisit() {
  const id = S.pageId
  if (!id || !pageById(id) || (id === NAV.last && NAV.doc === S.doc.docId)) return
  NAV.last = id
  NAV.doc = S.doc.docId
  window.offidiaMobile?.visit(id)
  if (!NAV.moving) {
    NAV.stack.length = NAV.idx + 1
    NAV.stack.push(id)
    if (NAV.stack.length > 100) NAV.stack.shift()
    NAV.idx = NAV.stack.length - 1
  }
  lsSet(recentKey(), [id, ...recentIds().filter((x) => x !== id)].slice(0, 30))
}
function navStep(d) {
  let i = NAV.idx + d
  while (NAV.stack[i] && (!pageById(NAV.stack[i]) || NAV.stack[i] === S.pageId)) i += d
  if (!NAV.stack[i]) return false
  NAV.idx = i
  NAV.moving = true
  try { go(NAV.stack[i]) } finally { NAV.moving = false }
  return true
}
function goParent() {
  const p = curPage()
  if (p && p.parent && pageById(p.parent)) go(p.parent)
}

