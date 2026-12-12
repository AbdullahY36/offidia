// ---- 백링크 ----------------------------------------------------------------------
/** 이 페이지를 가리키는 다른 페이지: 글 안의 링크·멘션, 페이지 링크 블록(부모가 가진 하위 페이지 블록은 빼고) */
function backlinksOf(id) {
  const target = pageById(id)
  if (!target) return []
  const needle = `href="#p/${id}"`
  const tplEd = tplEditIds() // 템플릿 편집용 페이지의 링크는 세지 않는다
  return S.doc.pages.filter((p) => p.id !== id && !tplEd.has(p.id) && (p.blocks || []).some((b) =>
    (b.type === 'page' && b.page === id && target.parent !== p.id) ||
    blockHtmls(b).some((s) => s.includes(needle) || s.includes(`href="#p/${id}/b/`))))
}
const BL_OPEN = new Set()
function renderBacklinks(p) {
  if (p.backlinks === 'off') return null
  const list = backlinksOf(p.id)
  if (!list.length) return null
  const fixed = p.backlinks === 'open', open = fixed || BL_OPEN.has(p.id)
  const box = h('div', { class: 'backlinks' + (open ? ' open' : '') },
    h('button', { class: 'bl-toggle', title: tt('이 페이지를 링크한 페이지'), onclick: () => {
      if (fixed) return
      if (BL_OPEN.has(p.id)) BL_OPEN.delete(p.id); else BL_OPEN.add(p.id)
      const nb = renderBacklinks(p)
      if (nb) box.replaceWith(nb)
    } }, h('span', { class: 'bl-ic' }, svgIcon('arrow-down-left')), tt('백링크 {n}개', { n: list.length }), fixed ? null : h('span', { class: 'bl-tw' }, svgIcon(open ? 'chevron-down' : 'chevron-right'))))
  if (open) {
    box.append(h('div', { class: 'bl-list' }, list.map((q) => h('a', { class: 'bl', href: '#p/' + q.id },
      h('span', { class: 'bl-i' }, pageIcon(q)), h('span', { class: 'bl-t' }, q.title || tt('제목 없음')),
      pathHint(q) ? h('small', null, pathHint(q)) : null))))
  }
  return box
}
