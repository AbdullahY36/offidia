// ---- 끌기: 표 행, 보드 카드, 캘린더 일정 ---------------------------------------------------
/** 포인터로 끌기. 5px 넘게 움직이지 않고 떼면 click. locate(x, y, line)이 놓을 곳을 돌려주고 표시도 한다. */
function dbDrag(e, { ghost, locate, drop, click }) {
  if (e.button !== 0 || e.target.closest('input,a,button:not(.db-rh)')) return
  e.preventDefault()
  const x0 = e.clientX, y0 = e.clientY, scroller = e.target.closest('.scroller') // 끌기가 시작된 쪽(옆 창이 열려 있으면 뒤 화면일 수 있다)
  let on = false, gh = null, target = null, lx = x0, ly = y0
  const line = h('div', { class: 'db-drop-line', hidden: true })
  const relocate = () => { target = locate(lx, ly, line) }
  const move = (ev) => {
    lx = ev.clientX; ly = ev.clientY
    if (!on) {
      if (Math.abs(lx - x0) + Math.abs(ly - y0) < 5) return
      on = true
      closePop(); closeMenu()
      gh = h('div', { class: 'db-ghost' }, ghost())
      document.body.append(gh, line)
      document.body.classList.add('db-dragging')
    }
    gh.style.transform = `translate(${lx + 10}px, ${ly + 6}px)`
    relocate()
    autoScrollAt(ly, relocate, scroller)
  }
  const end = () => {
    window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('keydown', key, true)
    stopAutoScroll()
    if (gh) gh.remove()
    line.remove()
    document.body.classList.remove('db-dragging')
    for (const el of document.querySelectorAll('.db .drop-on')) el.classList.remove('drop-on')
  }
  const up = (ev) => { end(); if (!on) { if (click) click(ev); return } if (target) drop(target) }
  const key = (ev) => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); target = null; on = true; end() } }
  window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('keydown', key, true)
}
function showLine(line, rect, y) { line.hidden = false; Object.assign(line.style, { left: rect.left + 'px', top: Math.round(y - 1) + 'px', width: rect.width + 'px' }) }
function onRowHandle(e, dbId, viewId, rowId, tr) {
  const table = tr.closest('.db-table')
  if (subDragOn(dbId, viewId)) return onSubRowDrag(e, dbId, viewId, rowId, tr) // 하위 항목: 행 위에 놓으면 그 행의 하위로
  if (tr.closest('.db-grp')) return onGroupDrag(e, dbId, viewId, rowId, tr, () => rowMenu(rowId, tr.querySelector('.db-rh')))
  dbDrag(e, {
    ghost: () => (pageById(rowId) || {}).title || tt('제목 없음'),
    click: () => rowMenu(rowId, tr.querySelector('.db-rh')),
    locate: (x, y, line) => {
      const view = viewOf(dbId, viewId)
      if (!view || view.sorts.length) { line.hidden = true; return null }
      const rows = Array.from(table.querySelectorAll('.db-tr[data-row]'))
      if (!rows.length) return null
      let ref = rows[rows.length - 1], after = true
      for (const r of rows) { const b = r.getBoundingClientRect(); if (y < b.top + b.height / 2) { ref = r; after = false; break } }
      const b = ref.getBoundingClientRect(), tb = table.getBoundingClientRect()
      showLine(line, { left: tb.left + 26, width: Math.min(tb.width, b.width) - 26 }, after ? b.bottom : b.top)
      return { ref: ref.dataset.row, after }
    },
    drop: (t) => { if (t.ref !== rowId) dbCommit(() => moveRowPage(rowId, t.ref, t.after)) },
  })
}
function onCardDown(e, dbId, viewId, rowId, cardEl) {
  const board = cardEl.closest('.db-board'), col0 = cardEl.closest('.db-col'), from = { g: col0.dataset.col, s: col0.dataset.sub }
  dbDrag(e, {
    ghost: () => (pageById(rowId) || {}).title || tt('제목 없음'),
    click: (ev) => rowClick(ev, rowId, cardEl),
    locate: (x, y, line) => {
      const bb = board.getBoundingClientRect() // 칸 끝으로 끌면 보드를 가로로 스크롤
      if (x > bb.right - 40) board.scrollLeft += 16; else if (x < bb.left + 40) board.scrollLeft -= 16
      for (const c of board.querySelectorAll('.drop-on')) c.classList.remove('drop-on')
      const col = Array.from(board.querySelectorAll('.db-col:not(.hd)')).find((c) => { const b = c.getBoundingClientRect(), lb = c.dataset.sub === undefined ? null : c.closest('.db-lane').getBoundingClientRect(); return x >= b.left && x <= b.right && (!lb || (y >= lb.top && y <= lb.bottom)) })
      if (!col) { line.hidden = true; return null }
      col.classList.add('drop-on')
      const view = viewOf(dbId, viewId)
      const cards = Array.from(col.querySelectorAll('.db-card')).filter((c) => c.dataset.row !== rowId)
      let ref = null, after = false
      for (const c of cards) { const b = c.getBoundingClientRect(); if (y < b.top + b.height / 2) { ref = c; break } }
      if (!ref && cards.length) { ref = cards[cards.length - 1]; after = true }
      if (ref && view && !view.sorts.length) { const b = ref.getBoundingClientRect(); showLine(line, b, after ? b.bottom + 4 : b.top - 4) } else line.hidden = true
      return { col: col.dataset.col, sub: col.dataset.sub, ref: ref ? ref.dataset.row : null, after }
    },
    drop: (t) => dbCommit(() => {
      const dbp = dbPageOf(dbId), view = viewOf(dbId, viewId), gp = dbp && propById(dbp, view.group), row = pageById(rowId)
      if (!gp || !row) return
      groupDrop(dbp, view, row, { g: t.col, s: t.sub }, from)
      if (t.ref && !view.sorts.length) moveRowPage(rowId, t.ref, t.after)
    }),
  })
}
function onEventDown(e, dbId, viewId, rowId, evEl) {
  const cal = evEl.closest('.db-cal')
  dbDrag(e, {
    ghost: () => (pageById(rowId) || {}).title || tt('제목 없음'),
    click: (ev) => rowClick(ev, rowId, evEl),
    locate: (x, y, line) => {
      line.hidden = true
      for (const c of cal.querySelectorAll('.drop-on')) c.classList.remove('drop-on')
      const day = Array.from(cal.querySelectorAll('.day')).find((d) => { const b = d.getBoundingClientRect(); return x >= b.left && x < b.right && y >= b.top && y < b.bottom })
      if (!day) return null
      day.classList.add('drop-on')
      return { date: day.dataset.date }
    },
    drop: (t) => dbCommit(() => {
      const dbp = dbPageOf(dbId), view = viewOf(dbId, viewId), dp = dbp && propById(dbp, view.date), row = pageById(rowId)
      if (!dp || !row) return
      const old = str(propVal(row, dp)), from = (evEl.closest('.day') || {}).dataset
      // 잡은 날에서 놓은 날까지의 차이만큼 옮긴다(기간이면 길이와 시각을 그대로)
      if (dateRange(old) && from && from.date) setPropVal(row, dp, shiftDateVal(old, dayDiff(t.date, from.date)))
      else setPropVal(row, dp, t.date)
    }),
  })
}

