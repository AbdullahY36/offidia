// ---- 가져오기 실행(공통): 진행 창 · 접기 · 실시간 미리 보기 · 넣기 전 확인 · 결과 ----------------------------------------
// 모든 가져오기(파일 · zip · 옵시디언 볼트 · Word · Evernote · CSV · offidia 문서(통째로 · 골라서), 노션 API)가 같은 틀로 돈다.
//  - importStart(제목, o)     한 번에 하나(IMPORT_RUN). 진행 창의 "접기"로 화면 구석의 막대가 되고, 그동안 문서를 편집할 수 있다.
//                             o.source(): 미리 보기 원본 — "미리 보기"로 지금까지 읽은 페이지를 읽기 전용으로 본다(importPreview)
//                             o.onCancel · o.label · o.stopping: 취소 단추(importProgress)
//  - importBusy()             이미 가져오는 중이면 그 창을 펼치고 알린 뒤 true(새 가져오기는 시작하지 않는다)
//  - importReady(run, 부모)   넣기 직전 확인: 같은 문서인가 · 편집 모드인가(아니면 들어간다) · 넣을 부모가 아직 있는가(없으면 맨 위로)
//  - importFinish(run, r)     끝: 접혀 있으면 자리를 옮기지 않고 막대를 "끝남"으로(결과 보기), 펼쳐 있으면 첫 페이지로 가서 결과 창
//  - importStop(run)          실패 · 취소: 진행 창과 미리 보기를 닫는다
// 미리 보기 원본(source): {
//   list()           → [{ id, up(부모 id | ''), title, icon, kind: 'page' | 'db' | 'row' | 'folder', done(다 읽음), n(바뀌면 다시 그린다),
//                         rows?(데이터베이스의 행 수 — 없으면 하위 항목 수) }] 읽은 순서
//   view(항목)       → 본문 블록 목록(읽기 전용으로 그린다. _pv: 누르면 갈 항목 id). 데이터베이스 · 폴더는 아래에 하위 항목 목록이 붙는다
//   jump(항목, 요소) → 본문에서 누른 링크가 가리키는 항목 id | ''
//   assets           → 아직 문서에 넣지 않은 자산(열쇠 → 데이터) | null }
let IMPORT_RUN = null

/** 진행 창. onCancel을 주면 취소 단추가 생긴다(누르면 한 번 부르고, 그 뒤의 글은 바꾸지 않는다).
 *  o.label · o.stopping: 단추 이름과 누른 뒤의 글(기본 "취소" · "취소하는 중…"). set(글, 비율, 보조 줄): 보조 줄은 막대 아래(남은 시간 등).
 *  o.collapse: "접기" 단추 — 창을 화면 구석의 작은 막대로 줄여, 가져오는 동안 문서를 편집할 수 있게 한다(막대를 누르면 다시 펼친다).
 *  o.preview(): "미리 보기" 단추가 부를 함수. finish(글, 단추 이름, 누르면 할 일): 접혀 있을 때 막대를 "끝남" 모양으로 바꾸고 true(펼쳐 있으면 false) */
function importProgress(title, onCancel = null, o = {}) {
  const msg = h('p', { class: 'x-msg' }, tt('준비 중…')), fill = h('i'), sub = h('p', { class: 'x-note x-eta', hidden: true })
  let stopped = false, folded = false, lastFrac = 0, lastNote = ''
  const pillText = h('span', { class: 'imp-n' }), pillFill = h('i'), pillTitle = h('span', { class: 'imp-t' }, title)
  const pvBtn = (cls) => (o.preview ? h('button', { type: 'button', class: cls, title: tt('가져오는 중인 페이지 미리 보기'), onclick: () => o.preview() }, svgIcon('eye'), cls === 'imp-pv' ? null : ' ' + tt('미리 보기')) : null)
  const pillMain = h('button', { type: 'button', class: 'imp-main', title: tt('진행 창 펼치기'), onclick: () => unfold() }, pillTitle, pillText, h('span', { class: 'imp-bar' }, pillFill))
  const pill = h('div', { class: 'imp-pill', role: 'status' }, pillMain, pvBtn('imp-pv'))
  const acts = onCancel || o.collapse || o.preview ? h('div', { class: 'acts' },
    pvBtn('imp-pv-wide'),
    o.collapse ? h('button', { type: 'button', class: 'imp-fold', title: tt('창을 접고 가져오는 동안 문서를 편집합니다'), onclick: () => fold() }, svgIcon('minimize-2'), ' ' + tt('접기')) : null,
    onCancel ? h('button', { type: 'button', onclick: (e) => {
      if (stopped) return
      stopped = true; e.currentTarget.disabled = true; msg.textContent = o.stopping || tt('취소하는 중…'); onCancel()
    } }, o.label || tt('취소')) : null) : null
  const back = h('div', { class: 'modal-back' }, h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true' }, h('h2', null, title), msg, h('div', { class: 'x-bar' }, fill), sub, acts))
  document.body.append(back)
  const paintPill = () => {
    const pct = Math.round(lastFrac * 100) + '%', eta = lastNote.split(' · ').filter((x) => !/\d+ \/ \d/.test(x)).join(' · ') // "n / 전체개"는 빼고 남은 시간만
    pillText.textContent = eta ? pct + ' · ' + eta : pct
    pillFill.style.width = pct
  }
  const fold = () => { if (folded) return; folded = true; back.remove(); paintPill(); document.body.append(pill) }
  const unfold = () => { if (!folded) return; folded = false; pill.remove(); document.body.append(back) }
  let last = 0
  return {
    async set(text, frac, note) {
      if (!stopped) msg.textContent = text
      if (note !== undefined) { sub.textContent = note || ''; sub.hidden = !note; lastNote = note || '' }
      lastFrac = Math.max(0, Math.min(1, frac))
      fill.style.width = Math.round(lastFrac * 100) + '%'
      if (folded) paintPill()
      // 화면이 그려질 틈. 숨은 탭에서는 그릴 것이 없고, 연달아 건 타이머는 Chrome이 1분에 한 번으로 늦춰 가져오기가 거의 멈춘다(intensive throttling)
      if (!document.hidden && performance.now() - last > 50) { await new Promise((r) => setTimeout(r)); last = performance.now() }
    },
    get folded() { return folded },
    unfold: () => unfold(),
    finish(text, label, run) {
      if (!folded) return false
      pill.textContent = ''
      pill.classList.add('done')
      pill.append(h('button', { type: 'button', class: 'imp-main', onclick: () => { pill.remove(); run() } }, h('span', { class: 'imp-t' }, svgIcon('check'), ' ', text), h('span', { class: 'imp-n' }, label)),
        h('button', { type: 'button', class: 'imp-pv', title: tt('닫기'), onclick: () => pill.remove() }, svgIcon('x')))
      return true
    },
    close: () => { back.remove(); if (!pill.classList.contains('done')) pill.remove() },
  }
}

function importBusy() {
  if (!IMPORT_RUN) return false
  IMPORT_RUN.prog.unfold()
  toast(tt('이미 가져오는 중입니다'))
  return true
}
function importStart(title, o = {}) {
  const run = { docId: S.doc.docId, pv: null, source: o.source || null }
  run.prog = importProgress(title, o.onCancel || null, { label: o.label, stopping: o.stopping, collapse: true, preview: run.source ? () => importPreview(run) : null })
  IMPORT_RUN = run
  return run
}
/** 넣기 직전 확인(접고 편집하는 사이에 바뀌었을 수 있다: 다른 문서를 열었거나, 보기 모드로 바꿨거나, 넣을 곳을 지웠거나). 넣을 부모 id | null. 넣을 수 없으면 오류 */
async function importReady(run, parent) {
  const stale = (msg) => Object.assign(new Error(msg), { quiet: true }) // 사용자가 한 일 때문: 알림만(콘솔 오류로 남기지 않는다)
  if (S.doc.docId !== run.docId) throw stale(tt('가져오는 동안 다른 문서를 열어 넣지 않았습니다'))
  if (S.mode !== 'edit') { await enterEdit(); if (S.mode !== 'edit') throw stale(tt('편집 모드가 아니어서 문서에 넣지 못했습니다')) }
  if (run.pv) run.pv.close()
  const at = pageById(parent)
  return parent && at && !at.db ? parent : null
}
function importStop(run) {
  if (IMPORT_RUN === run) IMPORT_RUN = null
  if (run.pv) run.pv.close()
  run.prog.close()
}
/** r: { title(결과 창 제목), first(넣은 첫 페이지 id), parent(넣은 곳), summary(접혀 있었나) → 결과 창 Promise } */
async function importFinish(run, r) {
  if (IMPORT_RUN === run) IMPORT_RUN = null
  if (run.pv) run.pv.close()
  // 접어 두고 편집하던 중이면 자리를 옮기지 않는다: 사이드바만 다시 그리고(넣을 곳이 지금 페이지면 페이지도), 구석의 막대에서 결과를 본다
  if (run.prog.finish(r.title, tt('결과 보기'), () => r.summary(true))) {
    if (r.parent && r.parent === S.pageId) renderAll(); else renderTree()
    return
  }
  run.prog.close()
  if (r.first && pageById(r.first)) go(r.first); else renderAll()
  await r.summary(false)
}
/** 결과 창: 접혀 있었으면 "열기"(넣은 첫 페이지로)를 함께 둔다 */
function importSummary(title, body, first, folded) {
  return modal({ title, body, actions: folded && first && pageById(first) ? [{ label: tt('닫기') }, { label: tt('열기'), primary: true, run: () => { if (pageById(first)) go(first); return true } }] : undefined })
}

// ---- 가져오는 중 미리 보기(읽기 전용): 지금까지 읽은 페이지 나무와 본문. 1초마다 새로 읽은 것을 반영한다 ----
/** 본문에서 하위 페이지 · 데이터베이스를 가리키는 줄(누르면 그 항목으로) */
const ipvLine = (b, text, id) => ({ id: b.id, type: 'p', html: escapeHtml(text), ...(b.indent ? { indent: b.indent } : {}), _pv: id || '' })
function importPreview(run) {
  if (run.pv || !run.source) return
  const src = run.source()
  const P = openPanel(tt('가져오는 중인 페이지'), 'ipv')
  const tree = h('div', { class: 'ipv-tree' }), view = h('div', { class: 'ipv-view' })
  P.body.append(h('p', { class: 'x-note ipv-note' }, tt('지금까지 읽은 페이지를 읽기 전용으로 보여 줍니다. 다 읽으면 문서에 한꺼번에 넣습니다.')), h('div', { class: 'ipv-split' }, tree, view))
  EXTRA_ASSETS = src.assets || null // 아직 문서에 넣지 않은 그림 · 파일
  let sel = '', sigT = '', sigV = '', items = [], byId = new Map(), kids = new Map(), tops = []
  const open = new Map() // 나무에서 펼친 것(데이터베이스는 처음에 접혀 있다)
  const isOpen = (it) => (open.has(it.id) ? open.get(it.id) : it.kind !== 'db')
  const icon = (it) => h('span', { class: 'ipv-ic' }, it.icon ? iconNode(it.icon) : it.kind === 'db' ? '🗃️' : it.kind === 'folder' ? '📁' : '📄')
  const busy = (it) => (it.done ? null : h('span', { class: 'ipv-busy' }, tt('읽는 중')))
  const name = (it) => it.title || tt('제목 없음')
  const pick = (id) => { sel = id; sigT = sigV = ''; view.scrollTop = 0; paint() }
  const load = () => {
    items = src.list()
    byId = new Map(items.map((it) => [it.id, it]))
    kids = new Map(); tops = []
    for (const it of items) {
      if (!it.up || !byId.has(it.up)) { tops.push(it); continue }
      if (!kids.has(it.up)) kids.set(it.up, [])
      kids.get(it.up).push(it)
    }
  }
  const paintTree = () => {
    const sig = [items.length, items.filter((it) => it.done).length, sel, [...open].join()].join('|')
    if (sig === sigT) return
    sigT = sig
    const top = tree.scrollTop
    tree.textContent = ''
    const walk = (it, depth) => {
      const list = kids.get(it.id) || [], shut = !isOpen(it)
      tree.append(h('div', { class: 'ipv-item' + (it.id === sel ? ' on' : ''), style: `--d:${depth}`, onclick: () => pick(it.id) },
        list.length ? h('button', { type: 'button', class: 'ipv-tw', 'aria-label': shut ? tt('펼치기') : tt('접기'), onclick: (e) => { e.stopPropagation(); open.set(it.id, shut); paint() } }, svgIcon(shut ? 'chevron-right' : 'chevron-down')) : h('span', { class: 'ipv-tw' }),
        icon(it), h('span', { class: 'ipv-name' }, name(it)),
        it.kind === 'db' ? h('span', { class: 'ipv-kind' }, tt('행 {n}개', { n: it.rows != null ? it.rows : list.length })) : null, busy(it)))
      if (!shut) for (const c of list) walk(c, depth + 1)
    }
    for (const it of tops) walk(it, 0)
    if (!tops.length) tree.append(h('p', { class: 'x-note' }, tt('아직 읽은 페이지가 없습니다')))
    tree.scrollTop = top
  }
  const paintView = () => {
    const it = byId.get(sel) || items[0]
    const list = it ? kids.get(it.id) || [] : []
    const sig = it ? [it.id, it.n, !!it.done, list.length, list.filter((c) => c.done).length].join('|') : ''
    if (sig === sigV) return
    const keep = it && sigV.split('|')[0] === it.id ? view.scrollTop : 0
    sigV = sig
    view.textContent = ''
    if (!it) { view.append(h('p', { class: 'x-note' }, tt('아직 읽은 페이지가 없습니다'))); return }
    const up = it.up && byId.get(it.up)
    view.append(h('div', { class: 'ipv-head' },
      up ? h('button', { type: 'button', class: 'ipv-up', onclick: () => pick(up.id) }, svgIcon('arrow-left'), ' ', name(up)) : null,
      h('h1', null, icon(it), ' ', h('span', { class: 'ipv-h' }, name(it)), busy(it))))
    const blocks = src.view(it) || []
    if (blocks.length) view.append(roBlocks(blocks, (el, b) => { if (b._pv) { el.dataset.pv = b._pv; el.classList.add('ipv-link') } }))
    const lists = it.kind === 'db' || it.kind === 'folder'
    if (lists && list.length) view.append(h('div', { class: 'ipv-rows' }, list.map((c) => h('button', { type: 'button', class: 'ipv-row', onclick: () => pick(c.id) }, icon(c), h('span', { class: 'ipv-name' }, name(c)), busy(c)))))
    if (!blocks.length && !(lists && list.length)) {
      view.append(h('p', { class: 'x-note' }, it.kind === 'db' ? (it.done ? tt('행이 없습니다') : tt('행을 읽는 중…')) : it.done ? tt('본문이 비어 있습니다') : tt('본문을 읽는 중…')))
    }
    view.scrollTop = keep
  }
  // 하위 페이지 · 데이터베이스 줄과 링크 · 멘션을 누르면 그 항목으로(읽기 전용 목록은 클릭을 막으므로 그보다 먼저 받는다)
  view.addEventListener('click', (e) => {
    const it = byId.get(sel) || items[0], el = e.target.closest('[data-pv]')
    const id = el ? el.dataset.pv : it && e.target.closest('a') ? src.jump(it, e.target) : ''
    if (id && byId.has(id)) { e.preventDefault(); e.stopPropagation(); pick(id) }
  }, true)
  const paint = () => { load(); paintTree(); paintView() }
  paint()
  const timer = setInterval(paint, 1000)
  const close0 = P.close
  P.close = () => { clearInterval(timer); EXTRA_ASSETS = null; run.pv = null; close0() }
  run.pv = P
}
