// ---- 사이드바 트리 ----------------------------------------------------------
const expandKey = () => 'offidia:expanded:' + S.doc.docId
function expandAncestors(id) {
  const p = pageById(id)
  if (!p) return
  for (const a of ancestors(p)) S.expanded.add(a.id)
}
function toggleExpand(id, anchor) {
  if (S.expanded.has(id)) S.expanded.delete(id); else S.expanded.add(id)
  lsSet(expandKey(), [...S.expanded])
  if (anchor) moTreeFold(anchor, () => renderTree(false))
  else renderTree()
}
function renderTree(animate = true) {
  const mo = animate ? moTreeBefore() : null // 움직임: 줄들의 이전 자리
  ui.tree.textContent = ''
  const dbIds = new Set(S.doc.pages.filter((p) => p.db).map((p) => p.id))
  const cur = curPage(), curDb = cur && dbIds.has(cur.parent) ? cur.parent : null
  const kids = new Map()
  for (const p of S.doc.pages) {
    if (dbIds.has(p.parent)) continue // 데이터베이스의 행은 데이터베이스 안에서 보인다
    if (p.tplEdit && tplById(p.tplEdit)) continue // 템플릿 편집용 페이지는 트리에 넣지 않는다(하위 페이지도 함께 빠진다)
    const k = p.parent || ''
    if (!kids.has(k)) kids.set(k, [])
    kids.get(k).push(p)
  }
  const walk = (key, depth) => {
    for (const p of kids.get(key) || []) {
      const has = kids.has(p.id), open = S.expanded.has(p.id)
      ui.tree.append(h('div', { class: 'tnode' + (p.id === S.pageId || p.id === curDb ? ' on' : ''), style: `--d:${depth}`, dataset: { id: p.id },
        onclick: () => { if (Date.now() - treeDragEnd > 300) go(p.id) } },
        h('span', { class: 'tw' + (open ? ' open' : ''), onclick: (e) => { e.stopPropagation(); if (has) toggleExpand(p.id, e.currentTarget.parentElement) } }, has ? svgIcon('chevron-right') : ''),
        h('span', { class: p.icon ? 'ti' : 'ti default-icon' }, pageIcon(p)),
        h('span', { class: 'tt' }, p.title || tt('제목 없음')),
        h('span', { class: 'ta' },
          h('button', { class: 'edit-only', title: tt('하위 페이지 추가'), onclick: (e) => { e.stopPropagation(); addPage(p.id) } }, svgIcon('plus')),
          h('button', { title: tt('페이지 메뉴'), onclick: (e) => { e.stopPropagation(); openPageMenu(p.id, e.currentTarget) } }, svgIcon('ellipsis')))))
      if (has && open) walk(p.id, depth + 1)
    }
  }
  walk('', 0)
  renderSideTop()
  markReminderTree()
  moTreeAfter(mo)
}
const pageIcon = (p) => iconNode(p.icon || defaultPageIcon(p))
function renderCrumbs() {
  const p = curPage()
  ui.crumbs.textContent = ''
  const trail = [...ancestors(p), p]
  trail.forEach((q, i) => {
    if (i) ui.crumbs.append(h('span', { class: 'sep' }, '/'))
    ui.crumbs.append(h('a', { href: '#p/' + q.id }, q.icon ? [iconNode(q.icon), ' '] : null, q.title || tt('제목 없음')))
  })
}

