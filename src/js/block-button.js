// ---- 버튼·동기화 블록 공통 -------------------------------------------------------
// 두 블록 모두 "머리 블록 + 자식(더 깊이 들여쓴 뒤따르는 블록)" 모양이다. 자식은 페이지의 보통 블록이라
// 편집기의 기존 조작(입력·들여쓰기·끌기·선택·붙여넣기)이 그대로 통한다.
const XTYPE_INIT = {
  button: (b) => { b.label = ''; b.icon = ''; b.actions = [] },
  synced: (b) => { b.sync = uid('s'); b.orig = true },
}
const XTYPE_FIELDS = ['label', 'actions', 'editing', 'sync', 'orig', 'mview']
/** 머리 블록의 자식 구간 [시작, 끝). 페이지에 없으면 null. */
function kidRange(blocks, head) {
  const i = blocks.indexOf(head)
  return i < 0 ? null : [i + 1, subtreeEnd(blocks, i)]
}
/** 슬래시 메뉴에서 버튼·동기화 블록 만들기 */
function slashExtra(t, b, el, empty) {
  let id = null
  commit(() => {
    syncEditable(el)
    const nb = empty ? convertBlock(b, t) : insertAfter(b.id, newBlock(t))
    id = nb.id
    if (t === 'synced') id = insertAfter(nb.id, newBlock('p'), { asChild: true }).id
  })
  if (t === 'button') openButtonConfig(id)
  else focusEditable(id, 0)
}
/** 화면의 묶음 테두리: 동기화 블록과 편집 중인 버튼 템플릿의 머리·자식 줄에 표시를 단다. */
function decorateGroups() {
  if (!ui.blocks) return
  const p = curPage(), edit = S.mode === 'edit'
  for (const f of $$('.grp-frame', ui.blocks)) f.remove()
  let cur = null
  const mark = (row, cls) => {
    row.classList.add(cls, cur.kind)
    if (cur.kind === 'grp-sync') row.dataset.grp = cur.id // 마우스·캐럿에 따라 테두리와 막대를 보인다(syncUiApply)
    row.style.setProperty('--gi', cur.vis) // 화면에서의 들여쓰기(다단의 열 안에서는 모델과 다르다)
    row.append(h('span', { class: 'grp-frame', 'aria-hidden': 'true' }))
    cur.last = row
  }
  const close = () => { if (cur) cur.last.classList.add('grp-last'); cur = null }
  for (const row of blockRows()) { // 다단의 열 안에 든 줄까지 문서 순서로
    row.classList.remove('grp-head', 'grp-in', 'grp-last', 'grp-sync', 'grp-tpl', 'grp-hot', 'grp-on')
    delete row.dataset.grp
    const b = blockById(row.dataset.id, p)
    if (!b) continue
    const ind = indentOf(b)
    if (cur && ind <= cur.ind) close()
    if (cur) { if (!row.parentElement.closest('.blk.grp-in')) mark(row, 'grp-in'); continue } // 묶음 안의 다단: 다단 줄 하나에만 테두리
    const kind = b.type === 'synced' ? 'grp-sync' : b.type === 'button' && b.editing != null && edit ? 'grp-tpl' : null
    if (kind) { cur = { id: b.id, ind, vis: parseFloat(row.style.getPropertyValue('--indent')) || 0, kind, last: row }; mark(row, 'grp-head') }
  }
  close()
  syncUiApply()
}
/** 내보내기·복사용: 동기화 머리 블록은 빼고 자식을 한 단계 내어쓴다. 편집 중인 버튼 템플릿(버튼의 자식)은 뺀다. */
function exportFlatten(list) {
  if (!list.some((b) => b.type === 'synced' || (b.type === 'button' && b.editing != null))) return list
  const out = [], heads = []
  let skip = -1
  for (const b of list) {
    const ind = indentOf(b)
    if (skip >= 0) { if (ind > skip) continue; skip = -1 }
    while (heads.length && ind <= heads[heads.length - 1]) heads.pop()
    if (b.type === 'synced') { heads.push(ind); continue }
    if (b.type === 'button' && b.editing != null) skip = ind
    out.push(heads.length ? { ...b, indent: ind - heads.length } : b)
  }
  return out
}

// ---- 버튼 블록 ----------------------------------------------------------------
// { type: 'button', label, icon, actions: [단계…], editing?: 템플릿을 펼쳐 편집 중인 단계 번호 }
// 단계: { type: 'insert', where: 'below'|'above', blocks: [블록…] } 버튼 위/아래에 블록 묶음 넣기(노션의 템플릿 버튼)
//       { type: 'open', page } · { type: 'newpage', title, parent, open } · { type: 'url', url } · { type: 'addrow', db, title, open }
// 누르면 단계를 차례로 실행한다(문서를 바꾸는 단계는 모두 합쳐 실행 취소 한 번). 페이지 이동은 맨 끝에 한 번.
// 삽입 템플릿은 "템플릿 편집" 동안 버튼의 자식 블록으로 펼쳐 두고(editing), 완료하면 단계의 blocks로 접어 넣는다.
const BTN_ACTIONS = {
  insert: { label: tt('블록 삽입'), make: () => ({ type: 'insert', where: 'below', blocks: [] }) },
  open: { label: tt('페이지 열기'), make: () => ({ type: 'open', page: '' }) },
  newpage: { label: tt('새 하위 페이지 만들기'), make: () => ({ type: 'newpage', title: '', parent: '', open: true }) },
  url: { label: tt('URL 열기'), make: () => ({ type: 'url', url: '' }) },
  addrow: { label: tt('데이터베이스에 행 추가'), make: () => ({ type: 'addrow', db: '', title: '', open: false }) },
}
/** 제목 틀에 쓰는 날짜 자리 표시(btnFill은 한국어·영어 둘 다 알아듣는다). 안내에는 화면 언어의 것을 보인다. */
const BTN_DATE_TAG = UI_LANG === 'ko' ? '{{날짜}}' : '{{date}}' // i18n-ignore — 입력 키워드
function normalizeButton(out) {
  delete out.html
  out.label = str(out.label)
  out.icon = str(out.icon)
  out.actions = (Array.isArray(out.actions) ? out.actions : []).filter((a) => isObj(a) && BTN_ACTIONS[a.type]).map((a) => {
    const n = { ...a }
    if (a.type === 'insert') {
      n.where = a.where === 'above' ? 'above' : 'below'
      n.blocks = (Array.isArray(a.blocks) ? a.blocks : []).filter(isObj).map((t) => normalizeBlock(t, str(t.id) || uid('b')))
    } else if (a.type === 'open') n.page = str(a.page)
    else if (a.type === 'newpage') { n.title = str(a.title); n.parent = str(a.parent); n.open = a.open !== false }
    else if (a.type === 'url') n.url = safeHref(a.url) || ''
    else if (a.type === 'addrow') { n.db = str(a.db); n.title = str(a.title); n.open = !!a.open }
    return n
  })
  const e = out.editing
  if (Number.isInteger(e) && out.actions[e] && out.actions[e].type === 'insert') out.editing = e; else delete out.editing
}
const buttonText = (b) => (b.icon ? b.icon + ' ' : '') + (b.label || tt('새 버튼'))
/** 보기 모드에서는 펼쳐 둔 템플릿(버튼의 자식)을 숨긴다. */
const tplHidden = (b, edit) => !edit && b.type === 'button' && b.editing != null
/** 제목 틀의 {{날짜}} · {{시간}} 을 지금 값으로 */
const btnFill = (s) => str(s).replace(/\{\{\s*(날짜|date|시간|time)\s*\}\}/gi, (m0, k) => {
  const d = new Date(), z = (n) => String(n).padStart(2, '0')
  return /날짜|date/i.test(k) ? `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}` : `${z(d.getHours())}:${z(d.getMinutes())}`
})
function buttonRender(el, b, edit) {
  const body = h('div', { class: 'body' },
    h('button', { class: 'ubtn', title: (b.actions || []).map((a, i) => `${i + 1}. ${BTN_ACTIONS[a.type].label}`).join('\n') || null, onclick: () => runButton(b.id) },
      b.icon ? h('span', null, emojiNode(b.icon)) : null, h('span', null, b.label || tt('새 버튼'))))
  if (edit) body.append(h('button', { class: 'ubtn-cfg', title: tt('버튼 설정'), onclick: () => openButtonConfig(b.id) }, svgIcon('settings')))
  if (edit && b.editing != null) body.append(h('span', { class: 'ubtn-tpl' }, tt('{step}단계의 템플릿 편집 중 — 아래 블록들이 버튼을 누를 때 삽입됩니다', { step: b.editing + 1 }),
    h('button', { onclick: () => commit(() => tplFinish(curPage(), b)) }, tt('완료'))))
  el.append(body)
}
/** 펼쳐 둔 템플릿(버튼의 자식)을 단계에 담을 모양으로. 동기화 블록은 참조(머리 블록)만 담는다. */
function tplPack(page, b) {
  const blocks = page.blocks, r = kidRange(blocks, b), base = indentOf(b) + 1
  const slice = blocks.slice(r[0], r[1]), inSlice = new Set(slice), out = []
  let skip = -1, lift = -1
  for (const s of slice) {
    const ind = indentOf(s)
    if (skip >= 0) { if (ind > skip) continue; skip = -1 }
    if (lift >= 0 && ind <= lift) lift = -1
    const c = JSON.parse(JSON.stringify(s))
    setIndent(c, ind - base - (lift >= 0 ? 1 : 0))
    if (s.type === 'synced') {
      // 다른 곳에도 있는 동기화 블록이면 참조만, 이 템플릿에만 있으면 보통 블록으로 풀어 담는다(내용을 잃지 않게)
      if (syncFind(S.doc, s.sync).some((x) => !inSlice.has(x.head))) { delete c.orig; out.push(c); skip = ind } else lift = ind
      continue
    }
    out.push(c)
  }
  return out.length === 1 && out[0].type === 'p' && !out[0].html ? [] : out
}
function tplStart(page, b, idx) {
  if (b.editing != null) tplFinish(page, b)
  const a = b.actions[idx]
  if (!a || a.type !== 'insert') return null
  const kids = cloneBlocks(a.blocks && a.blocks.length ? a.blocks : [newBlock('p')])
  for (const k of kids) setIndent(k, indentOf(k) + indentOf(b) + 1)
  page.blocks.splice(page.blocks.indexOf(b) + 1, 0, ...kids)
  b.editing = idx
  return kids[0].id
}
function tplFinish(page, b) {
  const a = b.actions && b.actions[b.editing], r = kidRange(page.blocks, b)
  if (!r) return
  if (a && a.type === 'insert') a.blocks = tplPack(page, b)
  page.blocks.splice(r[0], r[1] - r[0])
  delete b.editing
}
function runButton(id) {
  const page = curPage(), b = blockById(id)
  if (!b || b.type !== 'button') return
  const acts = b.actions || [], edit = S.mode === 'edit'
  if (!acts.length) { if (edit) openButtonConfig(id); else toast(tt('아직 동작이 없는 버튼입니다')); return }
  const changes = acts.some((a) => a.type === 'insert' || a.type === 'newpage' || a.type === 'addrow')
  if (changes && !edit) { toast(tt('문서를 바꾸는 버튼입니다. 편집 모드에서 눌러 주세요.'), 3500); return }
  if (changes && pageLocked(page)) { toast(tt('잠긴 페이지입니다. 문서를 바꾸는 버튼을 쓰려면 잠금을 해제하세요'), 3500); return }
  let goTo = null, focusId = null, skipped = 0, rows = 0, below = 0 // below: 이번 실행에서 버튼 아래에 이미 넣은 블록 수(단계 순서대로 쌓이게)
  const urls = []
  const steps = () => acts.forEach((a, idx) => {
    const blocks = page.blocks, at = blocks.indexOf(b)
    if (a.type === 'insert') {
      const list = cloneBlocks(b.editing === idx ? tplPack(page, b) : a.blocks || [])
      if (!list.length) { skipped++; return }
      for (const nb of list) setIndent(nb, indentOf(nb) + indentOf(b))
      if (a.where === 'above') blocks.splice(at, 0, ...list)
      else { blocks.splice(subtreeEnd(blocks, at) + below, 0, ...list); below += list.length }
      const first = list.find((x) => isRich(x.type) || x.type === 'code')
      if (first && !focusId) focusId = first.id
    } else if (a.type === 'open') {
      if (pageById(a.page)) goTo = a.page; else skipped++
    } else if (a.type === 'newpage') {
      const parentId = a.parent && pageById(a.parent) ? a.parent : page.id
      const np = dbPageOf(parentId) ? newRowPage(parentId) : newPage('', parentId)
      np.title = btnFill(a.title)
      insertRowPage(parentId, np)
      if (parentId === page.id) { const lb = newBlock('page', { page: np.id }); setIndent(lb, indentOf(b)); blocks.splice(subtreeEnd(blocks, at) + below++, 0, lb) }
      S.expanded.add(parentId); lsSet(expandKey(), [...S.expanded])
      if (a.open !== false) goTo = np.id
    } else if (a.type === 'url') {
      const href = safeHref(a.url)
      if (href) urls.push(href); else skipped++
    } else if (a.type === 'addrow') {
      if (!dbPageOf(a.db)) { skipped++; return }
      const row = newRowPage(a.db)
      row.title = btnFill(a.title)
      insertRowPage(a.db, row)
      autoOnAdd(a.db, row)
      rows++
      if (a.open) goTo = row.id
    }
  })
  if (changes) { clearBlockSel(); commit(steps) } else steps()
  for (const u of urls) window.open(u, '_blank', 'noopener')
  if (goTo) go(goTo)
  else if (focusId) focusEditable(focusId, 'end')
  if (skipped) toast(tt('{n}개 단계는 대상이 없거나 비어 있어 건너뛰었습니다', { n: skipped }), 3500)
  else if (rows && !goTo) toast(tt('행 {n}개를 추가했습니다', { n: rows }))
}
/** 버튼 설정: 이름 · 아이콘 · 단계(추가 · 순서 · 삭제) */
function openButtonConfig(id) {
  const b0 = blockById(id)
  if (!b0 || b0.type !== 'button' || S.mode !== 'edit' || $('.modal-back')) return
  closeMenu(); hideFmt(); clearBlockSel()
  if (b0.editing != null) commit(() => tplFinish(curPage(), b0))
  const draft = { label: b0.label || '', icon: b0.icon || '', actions: JSON.parse(JSON.stringify(b0.actions || [])) }
  const pathName = (p) => [...ancestors(p), p].map((q) => q.title || tt('제목 없음')).join(' / ')
  const pages = S.doc.pages.filter((p) => !isRowPage(p)).map((p) => [p.id, pathName(p)])
  const dbs = S.doc.pages.filter((p) => p.db).map((p) => [p.id, pathName(p)])
  const types = Object.entries(BTN_ACTIONS).filter(([t]) => t !== 'addrow' || dbs.length || draft.actions.some((a) => a.type === 'addrow')).map(([t, d]) => [t, d.label])
  const sel = (value, opts, on) => {
    const s = h('select', { onchange: () => on(s.value) }, opts.map(([v, t]) => h('option', { value: v }, t)))
    s.value = opts.some(([v]) => v === value) ? value : opts[0] ? opts[0][0] : ''
    return s
  }
  const inp = (value, ph, on, grow = true) => {
    const i = h('input', { type: 'text', placeholder: ph, spellcheck: 'false', style: grow ? 'flex:1;min-width:140px' : null, oninput: () => on(i.value) })
    i.value = value || ''
    return i
  }
  const chk = (value, label, on) => {
    const c = h('input', { type: 'checkbox', onchange: () => on(c.checked) })
    c.checked = !!value
    return h('label', { class: 'chk' }, c, label)
  }
  const list = h('div')
  const stepEl = (a, i) => {
    const args = h('div', { class: 'args' })
    if (a.type === 'insert') args.append(sel(a.where, [['below', tt('버튼 아래에')], ['above', tt('버튼 위에')]], (v) => { a.where = v }),
      h('span', null, tt('템플릿 블록 {n}개', { n: (a.blocks || []).length })),
      h('button', { class: 'mini lnk', onclick: () => finish(i) }, tt('저장하고 템플릿 편집…')))
    else if (a.type === 'open') args.append(sel(a.page, [['', tt('페이지 선택…')], ...pages], (v) => { a.page = v }))
    else if (a.type === 'newpage') args.append(inp(a.title, tt('제목 (비워 두면 제목 없음 · {tag} 사용 가능)', { tag: BTN_DATE_TAG }), (v) => { a.title = v }),
      sel(a.parent, [['', tt('이 페이지 아래')], ...pages], (v) => { a.parent = v }), chk(a.open !== false, tt('만든 뒤 열기'), (v) => { a.open = v }))
    else if (a.type === 'url') args.append(inp(a.url, 'https://…', (v) => { a.url = v }))
    else if (a.type === 'addrow') args.append(sel(a.db, [['', tt('데이터베이스 선택…')], ...dbs], (v) => { a.db = v }),
      inp(a.title, tt('행 제목 ({tag} 사용 가능)', { tag: BTN_DATE_TAG }), (v) => { a.title = v }), chk(a.open, tt('만든 뒤 열기'), (v) => { a.open = v }))
    const move = (d) => { const j = i + d; if (j < 0 || j >= draft.actions.length) return; draft.actions.splice(j, 0, draft.actions.splice(i, 1)[0]); paint() }
    return h('div', { class: 'bcfg-step' },
      h('div', { class: 'hd' }, h('span', { class: 'no' }, String(i + 1)),
        sel(a.type, types, (v) => { draft.actions[i] = BTN_ACTIONS[v].make(); paint() }),
        h('span', { style: 'flex:1' }),
        h('button', { class: 'mini', title: tt('위로'), onclick: () => move(-1) }, svgIcon('arrow-up')),
        h('button', { class: 'mini', title: tt('아래로'), onclick: () => move(1) }, svgIcon('arrow-down')),
        h('button', { class: 'mini', title: tt('단계 삭제'), onclick: () => { draft.actions.splice(i, 1); paint() } }, svgIcon('x'))),
      args)
  }
  const paint = () => {
    list.replaceChildren(...draft.actions.map(stepEl))
    if (!draft.actions.length) list.append(h('p', null, tt('아직 동작이 없습니다. 아래에서 단계를 추가하세요. 단계는 위에서부터 차례로 실행됩니다.')))
  }
  const close = () => back.remove()
  /** 저장. tpl이 숫자면 그 단계의 템플릿을 페이지에 펼쳐 편집을 시작한다. */
  const finish = (tpl = null) => {
    const b = blockById(id)
    close()
    if (!b) return
    const n = { label: draft.label.trim(), icon: draft.icon.trim(), actions: draft.actions }
    normalizeButton(n)
    let focusId = null
    commit(() => {
      Object.assign(b, n)
      if (tpl != null) focusId = tplStart(curPage(), b, tpl)
    })
    if (focusId) focusEditable(focusId, 'end')
  }
  const iconIn = inp(draft.icon, '🙂', (v) => { draft.icon = v }, false)
  iconIn.style.width = '56px'
  iconIn.maxLength = 8
  const nameIn = inp(draft.label, tt('새 버튼'), (v) => { draft.label = v })
  const back = h('div', { class: 'modal-back', onmousedown: (e) => { if (e.target === back) close() },
    onkeydown: (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close() } } },
  h('div', { class: 'modal bcfg', role: 'dialog', 'aria-modal': 'true' }, h('h2', null, tt('버튼 설정')),
    h('div', { class: 'bcfg-row' }, iconIn, nameIn),
    h('div', { class: 'bcfg-row emo' }, ['', '▶️', '➕', '✅', '📝', '📄', '🔗', '⭐', '🚀', '🗓️', '📌'].map((em) =>
      h('button', { class: 'mini', title: em ? null : tt('아이콘 없음'), onclick: () => { draft.icon = em; iconIn.value = em } }, em || '∅'))),
    h('div', { class: 'bcfg-sec' }, tt('누르면 실행할 동작')),
    list,
    h('div', { class: 'bcfg-row' }, types.map(([t, label]) => h('button', { class: 'mini add', onclick: () => { draft.actions.push(BTN_ACTIONS[t].make()); paint() } }, '＋ ' + label))),
    h('div', { class: 'acts' }, h('button', { onclick: close }, tt('취소')), h('button', { class: 'primary', onclick: () => finish() }, tt('저장')))))
  paint()
  document.body.append(back)
  nameIn.focus()
  nameIn.select()
}

