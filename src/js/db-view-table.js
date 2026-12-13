// ---- 표 ----------------------------------------------------------------------
const colW = (view, p) => view.widths[p.id] || (p.type === 'title' ? 260 : 170)
let resizedAt = 0
function tableView(dbp, view, rows, edit) {
  const props = visibleProps(dbp, view)
  const wrap = h('div', { class: 'db-body db-table' })
  if (props.some((p) => view.wrapCols?.includes(p.id))) wrap.classList.add('has-wrap')
  const head = h('div', { class: 'db-tr db-thead' }, h('div', { class: 'db-gut' }))
  for (const p of props) {
    const th = h('div', { class: 'db-th', style: `width:${colW(view, p)}px`, dataset: { prop: p.id }, title: edit ? tt('눌러서 속성 편집') : p.name,
      onclick: (e) => { if (edit && Date.now() - resizedAt > 300 && !e.target.classList.contains('rz')) openPropMenu(dbp.id, p.id, e.currentTarget, view.id) } },
    h('span', { class: 'pi' }, typeIcon(p.type)), h('span', { class: 'pn' }, p.name))
    if (edit) th.append(h('div', { class: 'rz', onpointerdown: (e) => startResize(e, dbp.id, view.id, p.id, th) }))
    if (edit) bindColDrag(th, dbp.id, view.id, p.id)
    head.append(th)
  }
  if (edit) head.append(h('div', { class: 'db-th add', title: tt('속성 추가'), onclick: (e) => addProp(dbp.id, e.currentTarget, view.id) }, svgIcon('plus')))
  wrap.append(head)
  const mkRow = (r) => {
    // 왼쪽 손잡이 칸은 가로로 스크롤해도 제자리에 붙어 있다(sticky)
    const tr = h('div', { class: 'db-tr', dataset: { row: r.id } },
      edit ? h('div', { class: 'db-gut db-rh', title: tt('끌어서 옮기기\n클릭해서 메뉴 열기'), onpointerdown: (e) => onRowHandle(e, dbp.id, view.id, r.id, tr) }, '⋮⋮') : h('div', { class: 'db-gut' }))
    for (const p of props) {
      const td = h('div', { class: 'db-td' + (p.type === 'title' ? ' title' : '') + (edit && editableProp(p) ? ' ed' : '') + (view.wrapCols?.includes(p.id) ? ' wrapped' : '') + ' t-' + p.type, style: `width:${colW(view, p)}px` }, renderValue(r, p))
      if (p.type === 'title') td.append(h('button', { class: 'db-open', title: tt('페이지로 열기'), onclick: (e) => { e.stopPropagation(); openRow(r.id, e.currentTarget) } }, tt('열기')))
      bindValueCell(td, dbp.id, r.id, p.id)
      tr.append(td)
    }
    return tr
  }
  const grouped = groupedBody(dbp, view, rows, edit, wrap, mkRow, { foot: (rs) => hasCalc(view) && calcRow(dbp, view, props, rs, edit, 'grp') })
  if (!rows.length) wrap.append(h('div', { class: 'db-empty' }, dbRows(dbp).length ? tt('조건에 맞는 행이 없습니다') : tt('행이 없습니다')))
  if (edit && !groupHasAdd(wrap, grouped)) wrap.append(h('div', { class: 'db-add-row', onclick: () => addRow(dbp.id, view.id, { edit: true }) }, ico(tt('+ 새로 만들기')))) // 그룹화했으면 그룹마다 있다
  wrap.append(calcRow(dbp, view, props, rows, edit))
  const lastFrozen = orderedProps(dbp, view).findIndex((p) => p.id === view.freezeCol)
  if (lastFrozen >= 0) {
    const frozen = new Set(orderedProps(dbp, view).slice(0, lastFrozen + 1).map((p) => p.id))
    const frozenCount = props.filter((p) => frozen.has(p.id)).length
    let left = 0
    const offsets = props.slice(0, frozenCount).map((p) => {
      const offset = left
      left += colW(view, p)
      return offset
    })
    for (const tr of wrap.querySelectorAll('.db-tr')) {
      const cells = Array.from(tr.children).filter((el) => el.matches('.db-td, .db-th, .db-tf'))
      for (const [index, offset] of offsets.entries()) {
        const cell = cells[index]
        if (!cell) break
        cell.classList.add('frozen')
        cell.style.setProperty('--freeze-left', offset + 'px')
      }
    }
  }
  if (!hasCalc(view)) wrap.append(h('div', { class: 'db-count' }, tt('개수 {n}', { n: rows.length })))
  const title = props.find((p) => p.type === 'title')
  const titleHead = title && Array.from(head.children).find((th) => th.dataset.prop === title.id)
  if (titleHead) {
    let clip = 0
    const alignOpen = () => {
      const cell = titleHead.getBoundingClientRect()
      const right = wrap.getBoundingClientRect().left + wrap.clientWidth
      const next = right - cell.left >= 60 ? Math.max(0, Math.ceil(cell.right - right)) : 0
      if (next === clip) return
      clip = next
      wrap.style.setProperty('--db-title-clip', `${clip}px`)
    }
    wrap.addEventListener('scroll', alignOpen, { passive: true })
    onSized(wrap, alignOpen)
    onSized(head, alignOpen)
  }
  return wrap
}
function startResize(e, dbId, viewId, propId, th) {
  if (e.button !== 0) return
  if (viewLocked(dbId, viewId)) return
  e.preventDefault(); e.stopPropagation()
  const x0 = e.clientX, w0 = th.offsetWidth, root = th.closest('.db-table')
  const cells = root.querySelectorAll(`:is(.db-th, .db-td, .db-tf)[data-prop="${CSS.escape(propId)}"]`)
  let w = w0
  const move = (ev) => { w = Math.max(60, Math.min(800, w0 + ev.clientX - x0)); for (const c of cells) c.style.width = w + 'px' }
  const up = () => {
    window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up)
    document.body.classList.remove('db-resizing')
    resizedAt = Date.now()
    if (w !== w0) dbCommit(() => { const v = viewOf(dbId, viewId); if (v) v.widths[propId] = Math.round(w) })
  }
  document.body.classList.add('db-resizing')
  window.addEventListener('pointermove', move); window.addEventListener('pointerup', up)
}

