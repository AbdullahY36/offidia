// ---- 페이지 조작 --------------------------------------------------------------
function addPage(parentId, { link = false, afterBlock = null } = {}) {
  const np = newPage('', parentId)
  commit(() => {
    const pages = S.doc.pages
    let at = pages.length
    if (parentId) { const desc = pageDescendants(parentId); const last = desc.length ? desc[desc.length - 1] : pageById(parentId); at = pages.indexOf(last) + 1 }
    pages.splice(at, 0, np)
    if (parentId) { S.expanded.add(parentId); lsSet(expandKey(), [...S.expanded]) }
    if (link && afterBlock) insertAfter(afterBlock, newBlock('page', { page: np.id }))
  }, { render: false })
  go(np.id, { focusTitle: true })
}
async function deletePage(id) {
  const p = pageById(id)
  if (!p) return
  if (pageLocked(p)) { // 잠긴 페이지는 한 번 묻는다
    const ok = await modal({ title: '잠긴 페이지 삭제', body: `“${p.title || '제목 없음'}”은(는) 잠긴 ${p.db ? '데이터베이스' : '페이지'}입니다. 휴지통으로 옮길까요? 휴지통에서 복원하면 잠긴 채로 돌아옵니다.`,
      actions: [{ label: '취소' }, { label: '휴지통으로', value: true, danger: true }] })
    if (!ok) return
  }
  trashPage(id) // 휴지통으로. 묻지 않는다(알림의 "되돌리기"나 휴지통에서 복원)
}
function movePage(id, dir) {
  const pages = S.doc.pages, p = pageById(id)
  const sibs = pages.filter((q) => q.parent === p.parent)
  const k = sibs.indexOf(p), other = sibs[k + dir]
  if (!other) return
  commit(() => { const a = pages.indexOf(p), b = pages.indexOf(other); pages[a] = other; pages[b] = p })
}
function duplicatePage(id) {
  const src = pageById(id)
  const clone = (p, parent, extra = {}) => {
    const c = { ...JSON.parse(JSON.stringify(p)), id: uid('p'), parent, created: nowIso(), ...extra }
    c.blocks = (c.blocks || []).map((b) => ({ ...b, id: uid('b') }))
    cmStripPage(c)
    delete c.fav // 사본은 즐겨찾기가 아니다
    idMap.set(p.id, c.id)
    return c
  }
  const idMap = new Map() // 원본 id → 사본 id (데이터베이스의 관계형·ID 속성 뒤처리에 쓴다)
  const copy = clone(src, src.parent, { title: (src.title || '제목 없음') + ' (사본)' })
  const extra = []
  const copyRows = (from, to) => { for (const r of dbRows(from)) extra.push(clone(r, to.id)) }
  if (src.db) copyRows(src, copy)
  for (const b of copy.blocks) { // 이 페이지에 딸린 인라인 데이터베이스는 함께 복제한다
    const d = b.type === 'database' && dbPageOf(b.db)
    if (!d || d.parent !== src.id) continue
    const dc = clone(d, copy.id)
    extra.push(dc)
    copyRows(d, dc)
    b.db = dc.id
  }
  commit(() => { S.doc.pages.splice(S.doc.pages.indexOf(src) + 1, 0, copy, ...extra); dbFixCopies(idMap) }, { render: false })
  go(copy.id)
}

