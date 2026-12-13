// ---- 즐겨찾기 ------------------------------------------------------------------
// 페이지의 "fav" 필드(양수 = 즐겨찾기 안에서의 순서)로 문서에 저장한다. 없으면 즐겨찾기가 아니다.
const isFav = (p) => !!p && Number(p.fav) > 0
const favPages = () => { const tplEd = tplEditIds(); return S.doc.pages.filter((p) => isFav(p) && !tplEd.has(p.id)).sort((a, b) => a.fav - b.fav) }
function toggleFav(id) {
  const p = pageById(id)
  if (!p) return
  if (S.mode !== 'edit') { toast(tt('즐겨찾기는 편집 모드에서 바꿀 수 있습니다')); return }
  const c = captureCaret()
  const on = !isFav(p)
  commit(() => { if (on) p.fav = favPages().reduce((m, q) => Math.max(m, q.fav), 0) + 1; else delete p.fav }, { focus: c ? [c.key, c.offset] : null })
  toast(on ? tt('즐겨찾기에 추가했습니다') : tt('즐겨찾기에서 제거했습니다'), 1600)
}
/** 즐겨찾기 id를 목록의 k번째 자리(끌기 전 기준) 앞으로 옮긴다. */
function reorderFav(id, k) {
  const ids = favPages().map((p) => p.id), from = ids.indexOf(id)
  if (from < 0 || k === from || k === from + 1) return
  ids.splice(from, 1)
  ids.splice(k > from ? k - 1 : k, 0, id)
  commit(() => ids.forEach((pid, i) => { pageById(pid).fav = i + 1 }))
}
const SIDE_FOLD_KEY = 'offidia:side-fold' // { fav: true, recent: true } = 접힘
const favOpenKey = () => 'offidia:fav-open:' + S.doc.docId
let favOpen = null // 즐겨찾기 구획 안에서 펼친 페이지
function renderSideTop() {
  if (!ui.sideTop) return
  if (!favOpen || favOpen.doc !== S.doc.docId) { favOpen = new Set(lsGet(favOpenKey(), [])); favOpen.doc = S.doc.docId }
  const fold = lsGet(SIDE_FOLD_KEY, {}) || {}
  const out = []
  const label = (key, text) => h('div', { class: 'side-label', title: fold[key] ? tt('펼치기') : tt('접기'), onclick: (e) => {
    const f = lsGet(SIDE_FOLD_KEY, {}) || {}
    if (f[key]) delete f[key]; else f[key] = true
    lsSet(SIDE_FOLD_KEY, Object.keys(f).length ? f : null)
    moTreeFold(e.currentTarget, renderSideTop)
  } }, text, h('span', { class: 'fold' + (fold[key] ? ' shut' : '') }, svgIcon('chevron-down')))
  const cur = curPage()
  const node = (p, depth, top) => {
    const views = p.db ? p.db.views : null, kids = p.db ? [] : childPages(p.id) // 데이터베이스는 행 대신 보기를 펼친다(트리와 같게)
    const has = top !== null && (views ? views.length : kids.length) > 0, open = has && favOpen.has(p.id)
    out.push(h('div', { class: 'tnode' + (p.id === S.pageId && !(views && open) ? ' on' : ''), style: `--d:${depth}`, dataset: top ? { id: p.id, fav: '1' } : { id: p.id },
      onclick: () => { if (Date.now() - treeDragEnd > 300) go(p.id) } },
      h('span', { class: 'tw' + (open ? ' open' : ''), onclick: (e) => {
        if (!has) return
        e.stopPropagation()
        if (favOpen.has(p.id)) favOpen.delete(p.id); else favOpen.add(p.id)
        lsSet(favOpenKey(), favOpen.size ? [...favOpen] : null)
        moTreeFold(e.currentTarget.parentElement, renderSideTop)
      } }, has ? svgIcon('chevron-right') : ''),
      h('span', { class: 'ti' }, pageIcon(p)),
      h('span', { class: 'tt' }, p.title || tt('제목 없음')),
      h('span', { class: 'ta' },
        h('button', { title: tt('페이지 메뉴'), onclick: (e) => { e.stopPropagation(); openPageMenu(p.id, e.currentTarget) } }, svgIcon('ellipsis')))))
    if (open && views) out.push(...treeViewRows(p, depth + 1))
    else if (open && depth < 12) for (const k of kids) node(k, depth + 1, false)
  }
  const favs = favPages()
  if (favs.length) {
    out.push(label('fav', tt('즐겨찾기')))
    if (!fold.fav) for (const p of favs) node(p, 0, true)
  }
  const tplEd = tplEditIds()
  const rec = recentIds().filter((id) => id !== S.pageId && !(pageById(id) || {}).tpl && !tplEd.has(id)).slice(0, 5).map(pageById)
  if (rec.length) {
    out.push(label('recent', tt('최근')))
    if (!fold.recent) for (const p of rec) node(p, 0, null)
  }
  const top = ui.sideTop.scrollTop
  ui.sideTop.replaceChildren(...out)
  ui.sideTop.scrollTop = top
  if (ui.favBtn) {
    const on = isFav(cur)
    ui.favBtn.classList.toggle('on', on)
    ui.favBtn.title = on ? tt('즐겨찾기에서 제거') : tt('즐겨찾기에 추가')
  }
}
/** 즐겨찾기 줄을 위아래로 끌어 순서를 바꾼다. */
function onFavPointerDown(e) {
  if (S.mode !== 'edit' || e.button !== 0) return
  const node = e.target.closest('.tnode[data-fav]')
  if (!node || e.target.closest('.ta, .tw')) return
  const st = { id: node.dataset.id, x0: e.clientX, y0: e.clientY, started: false, to: -1, line: null }
  const move = (ev) => {
    if (!st.started) {
      if (Math.hypot(ev.clientX - st.x0, ev.clientY - st.y0) < 5) return
      st.started = true
      st.line = h('div', { class: 'drop-line' })
      document.body.append(st.line)
      document.body.classList.add('block-dragging')
      closeMenu()
    }
    const rows = $$('.tnode[data-fav]', ui.sideTop)
    let k = rows.findIndex((r) => { const b = r.getBoundingClientRect(); return ev.clientY < b.top + b.height / 2 })
    if (k < 0) k = rows.length
    st.to = k
    const ref = (rows[k] || rows[rows.length - 1]).getBoundingClientRect()
    Object.assign(st.line.style, { top: (k < rows.length ? ref.top - 2 : ref.bottom - 2) + 'px', left: ref.left + 24 + 'px', width: Math.max(30, ref.width - 24) + 'px' })
  }
  const done = (ok) => {
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', up)
    window.removeEventListener('pointercancel', cancel)
    window.removeEventListener('keydown', key, true)
    if (!st.started) return
    treeDragEnd = Date.now()
    st.line.remove()
    document.body.classList.remove('block-dragging')
    if (ok && st.to >= 0) reorderFav(st.id, st.to)
  }
  const up = () => done(true)
  const cancel = () => done(false)
  const key = (ev) => { if (ev.key === 'Escape' && st.started) { ev.preventDefault(); ev.stopPropagation(); done(false) } }
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
  window.addEventListener('pointercancel', cancel)
  window.addEventListener('keydown', key, true)
}
/** 사이드바 항목을 오른쪽 클릭하면 페이지 메뉴. 보기 모드에서는 문서를 바꾸지 않는 항목만. */
function onSideContext(e) {
  const node = e.target.closest('.tnode')
  const id = node && node.dataset.id
  if (!id || !pageById(id)) return
  e.preventDefault()
  const at = { getBoundingClientRect: () => ({ left: e.clientX, right: e.clientX, top: e.clientY, bottom: e.clientY, width: 0, height: 0 }) }
  openPageMenu(id, at)
}
function bindSideEvents() {
  ui.sideTop.addEventListener('pointerdown', onFavPointerDown)
  ui.sidebar.addEventListener('contextmenu', onSideContext)
  window.addEventListener('storage', (e) => { if (e.key === THEME_KEY) applyTheme() })
  if (window.matchMedia) matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme)
}

