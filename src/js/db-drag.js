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


// ---- 페이지의 블록을 끌어 데이터베이스에 놓기 ---------------------------------------------
// 블록 손잡이로 끌어 인라인 데이터베이스의 본문(행이 보이는 곳)이나 사이드바의 데이터베이스에 놓으면 블록마다 행 하나가 된다(노션과 같다).
// 글이 있는 블록은 그 글이 제목, 하위 블록이 본문이 되고, 하위 페이지 블록은 그 페이지가 그대로 행이 된다.
// 그 밖의 블록(이미지·표·구분선 등)은 제목 없는 행의 본문으로 들어간다.
// 표·목록·갤러리·보드는 놓은 자리(정렬이 없을 때)와 그룹·칸을, 캘린더는 놓은 날을 따른다. 보기의 단순 필터는 행의 값으로 채워 바로 보이게 한다.
function clearBlockDbDrop() {
  for (const el of document.querySelectorAll('.db.block-drop')) el.classList.remove('block-drop')
  for (const el of document.querySelectorAll('.db .drop-on')) el.classList.remove('drop-on')
}
/** 옮기는 블록에 딸린 하위 페이지·인라인 DB가 그 DB 자신이거나 그 DB를 품고 있으면 넣을 수 없다(페이지 트리가 고리가 된다). */
function blocksCanEnterDb(moved, dbp) {
  const page = curPage()
  return !!page && !moved.some((b) => {
    const c = pageById(b.type === 'page' ? b.page : b.type === 'database' && !Array.isArray(b.views) ? b.db : '')
    return c && c.parent === page.id && (c === dbp || pageDescendants(c.id).includes(dbp))
  })
}
/** 블록 끌기 중 DB 본문(.db > .db-body) 위: 놓을 곳을 찾아 표시한다(line = 블록 끌기의 놓을 선).
 *  반환 { db, view, g?, s?, date?, ref, after } 또는 null(보기를 찾을 수 없음). ref가 없으면 맨 끝에 놓는다. */
function blockDropOnDb(body, x, y, line) {
  const root = body.parentElement, dbId = root.dataset.db, viewId = root.dataset.view, view = viewOf(dbId, viewId)
  line.hidden = true
  if (!dbPageOf(dbId) || !view) return null
  root.classList.add('block-drop')
  const t = { db: dbId, view: viewId, ref: null, after: false }
  let items = [], grid = false
  if (body.classList.contains('db-board')) {
    const bb = body.getBoundingClientRect() // 칸 끝으로 끌면 보드를 가로로 스크롤(오른쪽 끝 40px은 블록 끌기가 새 열 자리로 쓰므로 그 안쪽에서)
    if (x > bb.right - 80) body.scrollLeft += 16; else if (x < bb.left + 40) body.scrollLeft -= 16
    const col = Array.from(body.querySelectorAll('.db-col:not(.hd)')).find((c) => { const b = c.getBoundingClientRect(), lb = c.dataset.sub === undefined ? null : c.closest('.db-lane').getBoundingClientRect(); return x >= b.left && x <= b.right && (!lb || (y >= lb.top && y <= lb.bottom)) })
    if (!col) return t
    col.classList.add('drop-on')
    t.g = col.dataset.col; t.s = col.dataset.sub
    items = Array.from(col.querySelectorAll('.db-card[data-row]'))
  } else if (view.type === 'calendar') {
    const day = Array.from(body.querySelectorAll('.day[data-date]')).find((d) => { const b = d.getBoundingClientRect(); return x >= b.left && x < b.right && y >= b.top && y < b.bottom })
    if (day) { day.classList.add('drop-on'); t.date = day.dataset.date }
    return t
  } else if (view.type === 'table' || view.type === 'list' || view.type === 'gallery') {
    const leaves = Array.from(body.querySelectorAll('.db-grp.leaf'))
    const grp = leaves.find((c) => { const b = c.getBoundingClientRect(); return y >= b.top && y <= b.bottom })
    if (leaves.length && !grp) return t
    if (grp) { grp.classList.add('drop-on'); t.g = grp.dataset.g; t.s = grp.dataset.s }
    items = Array.from((grp || body).querySelectorAll('.db-tr[data-row], .db-li[data-row], .db-gcard[data-row]'))
    grid = view.type === 'gallery'
  }
  // 정렬된 보기는 자리가 값으로 정해지고, 하위 항목(중첩) 표는 행 사이가 곧 단계라 자리를 고르지 않는다(맨 끝에 놓는다)
  if (!items.length || view.sorts.length || subDragOn(dbId, viewId)) return t
  let ref = null
  for (const c of items) { const b = c.getBoundingClientRect(); if (grid ? y < b.top || (y <= b.bottom && x < b.left + b.width / 2) : y < b.top + b.height / 2) { ref = c; break } }
  if (!ref) { ref = items[items.length - 1]; t.after = true }
  t.ref = ref.dataset.row
  const b = ref.getBoundingClientRect(), bb = body.getBoundingClientRect()
  if (grid) Object.assign(line.style, { left: Math.round(t.after ? b.right + 6 : b.left - 8) + 'px', top: b.top + 'px', width: '4px', height: b.height + 'px' })
  else {
    const left = Math.max(b.left, bb.left) + (ref.classList.contains('db-tr') ? 26 : 0)
    Object.assign(line.style, { left: left + 'px', top: Math.round((t.after ? b.bottom : b.top) - 2) + 'px', width: Math.max(40, Math.min(b.right, bb.right) - left) + 'px', height: '' })
  }
  line.hidden = false
  return t
}
/** 지금 페이지의 블록(ranges = [시작, 끝) 구간들)을 DB의 행으로 옮긴다. t = blockDropOnDb의 결과, 또는 사이드바에서 { db }. 실행 취소 한 번. */
function moveBlocksToDb(ranges, t) {
  const page = curPage(), dbp = dbPageOf(t.db)
  if (!page || !dbp) return
  if (pageLocked()) { toast(tt('잠긴 페이지입니다. 블록을 옮기려면 잠금을 해제하세요')); return }
  const blocks = page.blocks, groups = [] // 맨 위 블록마다 [머리, ...하위 블록]
  for (const [a, b] of ranges) for (let i = a; i < b;) { const j = Math.min(subtreeEnd(blocks, i), b); groups.push(blocks.slice(i, j)); i = j }
  if (!groups.length) return
  if (!blocksCanEnterDb(groups.flat(), dbp)) { toast(tt('데이터베이스를 자기 안으로 옮길 수 없습니다')); return }
  const view = t.view ? viewOf(t.db, t.view) : null, ref = t.ref && view && !view.sorts.length ? t.ref : null
  DBUI.query.delete(t.db) // 검색어가 남아 있으면 새 행이 가려진다
  BS.ids = []
  const rows = []
  dbCommit(() => {
    const pages = S.doc.pages, gone = new Set(groups.flat())
    const keep = blocks.filter((b) => !gone.has(b))
    blocks.splice(0, blocks.length, ...(keep.length ? keep : [newBlock('p')]))
    for (const [head, ...kids] of groups) {
      const ind = indentOf(head), sub = head.type === 'page' ? pageById(head.page) : null
      let row, body
      if (sub && sub.parent === page.id && !sub.db) { // 하위 페이지: 그 페이지가 그대로 행이 된다. 하위 블록은 그 페이지 끝으로
        row = sub
        body = kids
        for (const k of body) setIndent(k, indentOf(k) - ind - 1)
        pages.splice(pages.indexOf(row), 1)
        row.parent = dbp.id
        if (!isObj(row.props)) row.props = {}
        if (body.length) {
          if (row.blocks.length === 1 && row.blocks[0].type === 'p' && !htmlToText(row.blocks[0].html)) row.blocks.length = 0
          row.blocks.push(...body)
        }
      } else {
        const titled = isRich(head.type) || head.type === 'code'
        row = newRowPage(dbp.id)
        if (titled) row.title = blockTitleText(head)
        body = titled ? kids : [head, ...kids]
        for (const k of body) setIndent(k, indentOf(k) - ind - (titled ? 1 : 0))
        row.blocks = body
      }
      afterBlocksMoved(page, row, body)
      if (view) {
        fillRowFromFilters(dbp, view, row)
        Object.assign(row.props, groupPreset(dbp, view, t.g, t.s))
        const dp = t.date ? propById(dbp, view.date) : null
        if (dp && dp.type === 'date') row.props[dp.id] = t.date
        for (const [k, v] of Object.entries(barPreset(dbp.id, view.id))) if (row.props[k] == null) row.props[k] = v // 캘린더·타임라인: 날짜가 없으면 오늘
      }
      // 여러 블록은 놓은 자리에서 차례대로 이어 놓는다
      const prev = rows[rows.length - 1], refPage = !prev && ref ? pageById(ref) : null
      const at = prev ? pages.indexOf(prev) + 1 : refPage ? pages.indexOf(refPage) + (t.after ? 1 : 0) : -1
      if (at >= 0) { pages.splice(at, 0, row); afterRowInsert(dbp, row) } else insertRowPage(dbp.id, row)
      autoOnAdd(dbp.id, row)
      rows.push(row)
    }
  })
  const title = dbp.title || tt('제목 없음')
  toast(rows.length > 1 ? tt('블록 {n}개를 “{title}” 데이터베이스의 행으로 옮겼습니다', { n: rows.length, title }) : tt('블록을 “{title}” 데이터베이스의 행으로 옮겼습니다', { title }))
}
