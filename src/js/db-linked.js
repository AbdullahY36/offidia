// ---- 링크된 데이터베이스 보기 -------------------------------------------------------------
// 링크된 보기 = views 배열을 가진 database 블록: { type: 'database', db: 원본 DB 페이지 id, views: [...] }.
// 속성 구조와 행은 원본과 함께 쓰고, 보기 묶음(보기 종류·필터·정렬·숨김·열 너비·순서)만 이 블록의 것이다.
// 보기 id는 문서 전체에서 유일해야 한다(viewOf가 id로 찾는다) — 블록을 복제하면 linkedFix가 새 id를 준다.
function linkedBlock(lk) {
  if (!lk) return null
  for (const p of S.doc.pages) for (const b of p.blocks) if (b.id === lk) return b.type === 'database' && Array.isArray(b.views) ? b : null
  return null
}
function linkedBlocksOf(dbId) {
  const out = []
  for (const p of S.doc.pages) for (const b of p.blocks) if (b.type === 'database' && b.db === dbId && Array.isArray(b.views)) out.push(b)
  return out
}
function linkedView(dbId, viewId) {
  for (const b of linkedBlocksOf(dbId)) { const v = b.views.find((x) => x.id === viewId); if (v) return v }
  return null
}
/** 이 자리(lk: 링크된 블록 id, 없으면 원본)의 보기 목록 */
function dbViews(dbp, lk) {
  const b = linkedBlock(lk)
  return b && b.db === dbp.id && b.views.length ? b.views : dbp.db.views
}
/** 원본의 보기 + 모든 링크된 보기(속성을 지우거나 바꿀 때 함께 손본다) */
const dbAllViews = (dbp) => [...dbp.db.views, ...linkedBlocksOf(dbp.id).flatMap((b) => b.views)]
/** 이 보기가 들어 있는 보기 목록(배열) */
function viewList(dbId, viewId) {
  const d = dbPageOf(dbId)
  if (!d) return []
  if (d.db.views.some((v) => v.id === viewId)) return d.db.views
  for (const b of linkedBlocksOf(dbId)) if (b.views.some((v) => v.id === viewId)) return b.views
  return d.db.views
}
/** 그 목록의 "지금 보기" 열쇠(DBUI.view): 링크된 블록 id 또는 DB id */
function viewKey(dbId, viewId) {
  const d = dbPageOf(dbId)
  if (d && !d.db.views.some((v) => v.id === viewId)) for (const b of linkedBlocksOf(dbId)) if (b.views.some((v) => v.id === viewId)) return b.id
  return dbId
}
/** 그 보기를 그린 DB 화면의 선택자(같은 DB가 원본·링크된 보기로 여러 군데 있을 수 있다) */
const dbRootSel = (dbId, viewId) => `.db[data-db="${CSS.escape(dbId)}"]` + (viewId ? `[data-view="${CSS.escape(viewId)}"]` : '')
const lkOf = (el) => { const r = el && el.closest && el.closest('.db'); return r ? r.dataset.lk || '' : '' }
/** database 블록을 그릴 때: 링크된 보기면 블록 id(아니면 ''). 문서는 바꾸지 않는다(보기 id 손질은 linkedFix가 변경·정규화 때 한다). */
const linkedKey = (b) => (Array.isArray(b.views) ? b.id : '')
/**
 * 링크된 보기의 보기 묶음을 손본다: 비었으면 표 보기 하나를 넣고, 같은 DB의 원본·다른 링크된 블록과 보기 id가 겹치면(블록 복제·붙여넣기)
 * 뒤에 오는 쪽에 새 id를 준다. 새 id는 '원래id~번호'로 문서 내용에서 결정된다(같은 문서를 다시 정규화해도 같은 결과).
 * 그릴 때가 아니라 문서가 바뀔 때(changeHooks)와 정규화(normalizeDoc) 때 부른다 — 읽기만 하는 화면이 문서를 바꾸지 않게. 반환: 바꿨는지
 */
function linkedFix(doc) {
  let changed = false
  const pages = new Map(doc.pages.map((p) => [p.id, p])), byDb = new Map()
  const base = (id) => str(id).split('@')[0] // 동기화 사본의 블록 id는 '원본id@머리id'
  for (const p of doc.pages) for (const b of p.blocks || []) {
    if (b.type !== 'database' || !Array.isArray(b.views)) continue
    const d = pages.get(b.db)
    if (!d || !d.db) continue
    if (!b.views.length) { b.views.push(makeView('table', d.db.props, 'v0')); changed = true }
    let seen = byDb.get(d.id) // 보기 id → 그 id를 먼저 가진 링크된 블록(원본 DB의 보기면 null)
    if (!seen) { seen = new Map(d.db.views.map((v) => [v.id, null])); byDb.set(d.id, seen) }
    for (const v of b.views) {
      if (!seen.has(v.id)) { seen.set(v.id, b); continue }
      const owner = seen.get(v.id)
      // 동기화 블록의 같은 자리(원본·사본)는 보기도 같은 것이다: id를 그대로 둔다(새로 주면 사본끼리 id를 주고받으며 계속 바뀐다)
      if (owner === b || (owner && base(owner.id) === base(b.id))) continue
      let n = 1
      while (seen.has(`${v.id}~${n}`)) n++
      v.id = `${v.id}~${n}`
      seen.set(v.id, b)
      changed = true
    }
  }
  return changed
}
changeHooks.push(() => { linkedFix(S.doc) }) // 동기화 맞춤(맨 앞 훅) 뒤, 다시 그리기 전
function tagDbRoot(root, opts, view) {
  root.dataset.view = view.id
  if (opts.lk) { root.dataset.lk = opts.lk; root.classList.add('linked') }
}
function linkedTitle(dbp) {
  return h('a', { class: 'db-title db-linked-title', href: '#p/' + dbp.id, title: tt('원본 데이터베이스로 이동 — 이 블록은 링크된 보기입니다(행과 속성은 원본과 같고, 필터·정렬·보기는 따로)') },
    h('span', { class: 'lk' }, svgIcon('arrow-up-right')), dbp.title || tt('제목 없음'))
}
/** 슬래시 "링크된 데이터베이스 보기": 기존 DB를 골라 이 자리에 자체 보기 묶음으로 보여 준다. */
function linkedFromSlash(b, el, empty) {
  const blockId = b.id, rect = caretRect() || el.getBoundingClientRect()
  syncEditable(el); touched()
  const dbs = S.doc.pages.filter((p) => p.db)
  if (!dbs.length) { toast(tt('링크할 데이터베이스가 없습니다. 먼저 /표 로 데이터베이스를 만드세요.')); return }
  openMenu(rect, [{ section: tt('링크할 데이터베이스 고르기') }, ...dbs.map((d) => ({
    label: d.title || tt('제목 없음'), icon: pageIcon(d), hint: ancestors(d).map((a) => a.title || tt('제목 없음')).join(' / ') || null,
    action: () => {
      const blk = blockById(blockId), src = dbPageOf(d.id)
      if (!blk || !src) return
      const views = [makeView('table', src.db.props)]
      commit(() => {
        if (empty && isRich(blk.type) && !htmlToText(blk.html)) { convertBlock(blk, 'database'); blk.db = src.id; blk.views = views }
        else insertAfter(blk.id, newBlock('database', { db: src.id, views }))
      })
    } }))], { keyboard: true })
}
/** normalizeDoc에서: 링크된 보기(블록의 views)와 템플릿 표시(tpl, defaultTemplate)를 정규화한다. */
function normalizeDbExtras(doc, byId) {
  for (const p of doc.pages) {
    const owner = byId.get(p.parent)
    if (p.tpl && owner && owner.db) p.tpl = true; else delete p.tpl
    for (const b of p.blocks) {
      if (b.type !== 'database' || !('views' in b)) continue
      if (!Array.isArray(b.views)) { delete b.views; continue }
      const d = byId.get(b.db) || trashedIn(doc, b.db) // 원본이 휴지통에 있어도 보기 설정을 잃지 않게
      b.views = normalizeDb({ props: d && d.db ? d.db.props : [], views: b.views }).views
    }
  }
  for (const p of doc.pages) {
    if (!p.db || !('defaultTemplate' in p.db)) continue
    const t = byId.get(p.db.defaultTemplate)
    if (!(t && t.tpl && t.parent === p.id)) delete p.db.defaultTemplate
  }
}

