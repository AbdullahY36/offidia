// ---- AI 에이전트: 데이터베이스 도구 (만들기 · 속성 · 행 · 보기) -------------------------------------
// ai-agent.js의 도구 목록에 더한다(aiAddTools). DB 모듈(DB_TYPES · VIEW_TYPES …) 뒤에 읽힌다.
// · 바꾸기는 앱의 편집 함수를 그대로 쓴다: 값 setPropVal · setRelation, 속성 renameProp · convertProp · deleteProp · pairRelation ·
//   assignUniqueIds, 보기 makeView · ensureViewDeps, 행 insertRowPage · trashRows. 그래서 양방향 관계 · ID 번호 · 자동화 · 하위 항목이
//   사용자가 화면에서 바꾼 것과 같게 맞춰진다.
// · 모델이 쓰는 모양: 속성은 이름(또는 id), 선택 · 상태 값은 옵션 이름, 다중 선택은 이름 배열, 관계형은 대상 행 id나 제목 배열,
//   날짜는 'YYYY-MM-DD' · 'YYYY-MM-DDTHH:mm' · '시작/끝', 체크박스는 true/false, 파일은 링크 배열.
// · 잠긴 데이터베이스는 앱과 같이 행(값)은 바꿀 수 있고 속성 · 보기 구조는 바꾸지 않는다. 잠긴 행 페이지는 바꾸지 않는다.
// · prep은 문서를 바꾸지 않는다(새 DB는 초안 객체로 만들어 두고 apply에서 문서에 넣는다. 새 선택 옵션도 apply에서 만든다).
const AI_DB_PROP_TYPES = Object.keys(DB_TYPES).filter((t) => t !== 'title' && t !== 'button')
const AI_VIEW_TYPES = Object.keys(VIEW_TYPES)
const AI_DB_ROW_MAX = 200 // 한 번에 더하거나 고치는 행 수

// ---- 찾기 · 읽기 ----
function aiDb(id, { structure = false } = {}) {
  const p = aiLivePage(id)
  if (!p.db) throw aiErr(`Page "${titleOf(p)}" is not a database.` + (isRowPage(p) ? ` It is a row of database ${p.parent}.` : ''))
  if (p.tpl) throw aiErr('This is a template, not a database.')
  if (structure && dbLocked(p.id)) throw aiErr(`Database "${titleOf(p)}" is locked: its rows can change but not its properties or views. Ask the user to unlock it.`)
  return p
}
/** 속성: id, 이름, 대소문자를 무시한 이름 순으로 찾는다 */
function aiFindProp(props, key) {
  const k = str(key).trim()
  return props.find((x) => x.id === k) || props.find((x) => x.name === k) || props.find((x) => x.name.toLowerCase() === k.toLowerCase()) || null
}
function aiProp(dbp, key) {
  const p = aiFindProp(dbp.db.props, key)
  if (!p) throw aiErr(`Database "${titleOf(dbp)}" has no property ${JSON.stringify(str(key))}. Its properties: ${dbp.db.props.map((x) => x.name).join(', ')}.`)
  return p
}
const aiOptNames = (p) => (p.options || []).map((o) => o.name).join(', ') || '(none)'
function aiPropInfo(p, dbp) {
  const o = { id: p.id, name: p.name, type: p.type }
  if (p.options) o.options = p.options.map((x) => (p.type === 'status' ? { name: x.name, group: statusGroup(x) } : x.name))
  if (p.format && p.format !== 'number') o.number_format = p.format
  if (p.type === 'formula') o.expression = p.expr
  if (p.type === 'relation') { const t = dbPageOf(p.db); o.relation_database_id = p.db; if (t) o.relation_database = t.title || ''; o.two_way = !!pairOf(p) }
  if (p.type === 'rollup') {
    const rel = dbp && propById(dbp, p.rel), t = rel && dbPageOf(rel.db), tp = t && propById(t, p.target)
    o.rollup_relation = rel ? rel.name : p.rel; o.rollup_property = tp ? tp.name : p.target; o.rollup_calc = p.calc
  }
  if (p.type === 'unique_id' && p.prefix) o.prefix = p.prefix
  if (READONLY_TYPES.has(p.type) || p.type === 'button') o.read_only = true
  return o
}
/** 행 값 → 모델이 읽을 값(비었으면 undefined) */
function aiRowValue(row, p) {
  if (p.type === 'button' || isEmptyVal(row, p)) return undefined
  const v = propVal(row, p)
  switch (p.type) {
    case 'number': return typeof v === 'number' ? v : parseNum(v)
    case 'checkbox': return !!v
    case 'select': case 'status': return (optOf(p, v) || {}).name
    case 'multi_select': return (Array.isArray(v) ? v : []).map((id) => (optOf(p, id) || {}).name).filter(Boolean)
    case 'date': return normDateVal(v) || str(v)
    case 'relation': return relRows(row, p).filter(Boolean).map((r) => ({ id: r.id, title: r.title || '' }))
    case 'files': return v.map((f) => (f.src.startsWith('asset:') ? { name: f.name } : { name: f.name, url: f.src }))
    case 'created_time': case 'last_edited_time': return str(v)
    case 'title': case 'text': case 'url': case 'email': case 'phone': return str(v)
    default: return valText(row, p) // 수식 · 롤업 · ID: 보이는 글자
  }
}
function aiRowInfo(dbp, row) {
  const values = {}
  if (dbp) for (const p of dbp.db.props) { if (p.type === 'title') continue; const v = aiRowValue(row, p); if (v !== undefined && v !== '') values[p.name] = v }
  return { id: row.id, title: row.title || '', values }
}
function aiFilterInfo(dbp, list) {
  return list.map((n) => {
    if (isFilterGroup(n)) return { group: n.group, filters: aiFilterInfo(dbp, n.items) }
    const p = propById(dbp, n.prop)
    let value = n.value
    if (p && OPTION_TYPES.has(p.type) && value) value = str(value).startsWith('g:') ? str(value).slice(2) : (optOf(p, value) || {}).name || value
    return { property: p ? p.name : n.prop, operator: n.op, ...(value !== '' && value != null ? { value } : null) }
  })
}
function aiViewInfo(dbp, v) {
  const name = (id) => (propById(dbp, id) || {}).name || id
  const o = { id: v.id, name: v.name, type: v.type }
  if (v.filters.length) { o.filters = aiFilterInfo(dbp, v.filters); if (v.filterOp === 'or') o.filter_operator = 'or' }
  if (v.sorts.length) o.sorts = v.sorts.map((s) => ({ property: name(s.prop), direction: s.desc ? 'desc' : 'asc' }))
  if (v.group) o.group_by = name(v.group)
  if (v.date) o.date_property = name(v.date)
  if (v.hidden.length) o.hidden_properties = v.hidden.map(name)
  return o
}
/** read_page가 데이터베이스에 돌려주는 것: 속성 · 보기 · 행(문서 순서, 넘치면 next_offset) */
function aiDbInfo(dbp, offset) {
  const rows = dbRows(dbp), from = Math.max(0, Math.floor(Number(offset)) || 0), out = []
  let used = 0, i = from
  for (; i < rows.length; i++) {
    const r = aiRowInfo(dbp, rows[i]), n = JSON.stringify(r).length
    if (out.length && used + n > AI_READ_CHARS) break
    used += n
    out.push(r)
  }
  return {
    note: 'This is a database: its rows are child pages (read_page on a row id shows its body). Change it with the database tools.',
    ...(dbLocked(dbp.id) ? { locked: true } : null),
    properties: dbp.db.props.map((p) => aiPropInfo(p, dbp)), views: dbp.db.views.map((v) => aiViewInfo(dbp, v)),
    row_count: rows.length, rows: out, ...(i < rows.length ? { next_offset: i } : null),
  }
}

// ---- 값 ----
/** 모델이 준 값 → 속성 값. dry면 확인만 하고 문서를 바꾸지 않는다(새 선택 옵션을 만들지 않는다). 빈 값은 지우기(null) */
function aiValue(p, v, ctx, dry) {
  if (p.type === 'button' || READONLY_TYPES.has(p.type)) throw aiErr(`"${p.name}" is a ${p.type} property; its value is computed and cannot be set.`)
  if (v == null || v === '' || (Array.isArray(v) && !v.length)) return p.type === 'checkbox' ? false : null
  const bad = (want) => aiErr(`"${p.name}" (${p.type}) needs ${want}; got ${aiClip(JSON.stringify(v), 80)}.`)
  const one = (x) => (typeof x === 'string' || typeof x === 'number' ? String(x).trim() : isObj(x) && typeof x.name === 'string' ? x.name.trim() : '')
  switch (p.type) {
    case 'title': if (typeof v !== 'string' && typeof v !== 'number') throw bad('a string'); return String(v).replace(/\s*\n\s*/g, ' ').slice(0, 2000)
    case 'text': case 'url': case 'email': case 'phone': if (typeof v !== 'string' && typeof v !== 'number') throw bad('a string'); return String(v).slice(0, 20000)
    case 'number': { const n = typeof v === 'number' ? v : typeof v === 'string' ? parseNum(v) : null; if (n == null || !Number.isFinite(n)) throw bad('a number'); return n }
    case 'checkbox':
      if (typeof v === 'boolean') return v
      if (typeof v === 'string' || typeof v === 'number') return /^(yes|true|y|✓|✔|o|예|1|checked|on)$/i.test(String(v).trim())
      throw bad('true or false')
    case 'date': {
      const r = typeof v === 'string' ? parseDateRangeLoose(v) : isObj(v) || Array.isArray(v) ? normDateVal(v) : ''
      if (!r) throw bad('a date like "2026-12-12", "2026-12-12T09:30" or "2026-12-01/2026-12-05"')
      return r
    }
    case 'select': case 'status': {
      const n = one(v)
      if (!n) throw bad('an option name')
      if (p.type === 'status' && !optionByName(p, n, false)) throw aiErr(`"${n}" is not a status of "${p.name}" (statuses: ${aiOptNames(p)}). Add it with update_database_properties first.`)
      return dry ? n : optionByName(p, n, true).id
    }
    case 'multi_select': {
      const list = Array.isArray(v) ? v.map(one) : typeof v === 'string' ? v.split(/\s*,\s*/) : null
      if (!list || list.some((x) => !x)) throw bad('a list of option names')
      return dry ? list : [...new Set(list)].map((n) => optionByName(p, n, true).id)
    }
    case 'relation': {
      const t = dbPageOf(p.db)
      if (!t) throw aiErr(`The database that "${p.name}" relates to no longer exists.`)
      const rows = dbRows(t)
      return (Array.isArray(v) ? v : [v]).map((x) => {
        const k = isObj(x) ? str(x.id) || str(x.title) : String(x).trim()
        const r = rows.find((q) => q.id === k) || rows.find((q) => (q.title || '') === k)
        if (!r) throw aiErr(`"${p.name}": no row ${JSON.stringify(k)} in the related database "${titleOf(t)}". Use its row ids or exact titles.`)
        return r.id
      })
    }
    case 'files': {
      const allowed = aiAllowedUrls(ctx && ctx.chat)
      return (Array.isArray(v) ? v : [v]).map((x) => {
        const src = typeof x === 'string' ? x.trim() : isObj(x) ? str(x.url || x.src).trim() : ''
        if (!/^https?:\/\//i.test(src)) throw bad('links (https URLs) to files')
        if (!allowed.has(src)) throw aiErr(`"${p.name}": the assistant can attach only links the user wrote in this chat or that are already in the notes (${aiClip(src, 80)}).`)
        return { src, ...(isObj(x) && str(x.name) ? { name: str(x.name) } : null) }
      })
    }
  }
  throw aiErr(`"${p.name}" (${p.type}) cannot be set.`)
}
/** commit 안에서: 값들을 행에 넣는다. fresh(새 행)면 화면의 "새로 만들기"처럼 바로 넣고(편집 자동화 없이), 아니면 setPropVal */
function aiSetValues(dbp, row, values, ctx, fresh) {
  for (const [k, v] of Object.entries(values)) {
    const p = aiProp(dbp, k)
    let val = aiValue(p, v, ctx, false)
    if (p.type === 'files') val = normFiles(val || [])
    if (!fresh) { setPropVal(row, p, val); continue }
    if (p.type === 'title') row.title = str(val)
    else if (p.type === 'relation') setRelation(row, p, val || [])
    else {
      if (p.type === 'date') val = normDateVal(val)
      if (val == null || val === '' || val === false || (Array.isArray(val) && !val.length)) delete row.props[p.id]; else row.props[p.id] = val
    }
  }
}
/** 미리보기의 값 글자 */
function aiShow(p, v) {
  if (v == null || v === '' || (Array.isArray(v) && !v.length)) return tt('(비움)')
  if (typeof v === 'boolean') return v ? '✓' : '✗'
  if (p && p.type === 'relation') return (Array.isArray(v) ? v : [v]).map((x) => { const k = isObj(x) ? str(x.id) || str(x.title) : String(x); const r = pageById(k); return r ? r.title || tt('제목 없음') : k }).join(', ')
  if (Array.isArray(v)) return v.map((x) => (isObj(x) ? str(x.name) || str(x.url) || str(x.title) : String(x))).join(', ')
  if (isObj(v)) return str(v.start) + (v.end ? ' → ' + str(v.end) : '')
  return String(v)
}
const aiCell = (s) => aiClip(String(s), 60).replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ')
const aiPrev = (md) => mdToBlocks(md, { join: true })
/** 행 목록 → 미리보기 표(Markdown) */
function aiRowsTable(dbp, specs) {
  const tp = propById(dbp, 'title'), cols = []
  for (const s of specs) for (const k of Object.keys(s.values)) { const p = aiProp(dbp, k); if (p.type !== 'title' && !cols.includes(p)) cols.push(p) }
  const shown = cols.slice(0, 6)
  const lines = [`| ${[tp.name, ...shown.map((p) => p.name)].map(aiCell).join(' | ')} |`, `| ${['---', ...shown.map(() => '---')].join(' | ')} |`]
  for (const s of specs.slice(0, 30)) {
    const tk = Object.keys(s.values).find((k) => aiProp(dbp, k) === tp)
    lines.push(`| ${[tk ? s.values[tk] : '', ...shown.map((p) => { const k = Object.keys(s.values).find((x) => aiProp(dbp, x) === p); return k == null ? '' : aiShow(p, s.values[k]) })].map(aiCell).join(' | ')} |`)
  }
  return lines.join('\n') + (specs.length > 30 ? '\n\n' + tt('…외 {n}개 행', { n: specs.length - 30 }) : '') + (cols.length > shown.length ? '\n\n' + tt('(속성 {n}개 더)', { n: cols.length - shown.length }) : '')
}
/** 모델이 준 행들 확인(dry). update면 row_id로 기존 행을 찾는다 */
function aiRowSpecs(dbp, rows, ctx, update) {
  if (!Array.isArray(rows) || !rows.length) throw aiErr('rows is empty.')
  if (rows.length > AI_DB_ROW_MAX) throw aiErr(`At most ${AI_DB_ROW_MAX} rows per call.`)
  return rows.map((r, i) => {
    if (!isObj(r)) throw aiErr(`rows[${i}] must be an object.`)
    if (r.values != null && !isObj(r.values)) throw aiErr(`rows[${i}].values must be an object of property name → value.`)
    let row = null
    if (update) {
      row = pageById(str(r.row_id))
      if (!row || row.parent !== dbp.id || row.tpl) throw aiErr(`rows[${i}]: no row ${JSON.stringify(str(r.row_id))} in database "${titleOf(dbp)}".`)
      if (pageLocked(row)) throw aiErr(`Row "${titleOf(row)}" is locked. Ask the user to unlock it.`)
    }
    const values = { ...(r.values || {}) }
    if (r.title != null) values.title = r.title
    for (const [k, v] of Object.entries(values)) aiValue(aiProp(dbp, k), v, ctx, true)
    if (update && !Object.keys(values).length) throw aiErr(`rows[${i}] changes nothing (give title or values).`)
    if (update && r.markdown != null) throw aiErr('update_database_rows does not change row bodies; edit the row page with the block tools.')
    return { row, values, markdown: str(r.markdown) }
  })
}
/** commit 안에서: 새 행들을 DB 끝에 넣는다(기본 템플릿 · ID 번호 · 양방향 관계 · 추가 자동화) */
function aiInsertRows(dbp, specs, ctx) {
  const ids = []
  let after = null
  for (const s of specs) {
    const row = newRowPage(dbp.id)
    templateForNewRow(dbp, row, null)
    if (s.markdown.trim()) row.blocks = cloneJson(aiMdBlocks(s.markdown, ctx))
    insertRowPage(dbp.id, row, after)
    aiSetValues(dbp, row, s.values, ctx, true)
    autoOnAdd(dbp.id, row)
    after = row.id
    ids.push(row.id)
  }
  dbCacheClear()
  return ids
}

// ---- 속성 정의 ----
/** 옵션 목록(이름 또는 {name, color, group}) → 옵션 객체들. 있던 옵션(같은 이름)은 id를 이어받는다 */
function aiOptions(list, p, keep = []) {
  if (!Array.isArray(list)) throw aiErr(`options of "${p.name}" must be a list.`)
  const seen = new Set()
  const out = list.map((o, i) => {
    const x = typeof o === 'string' ? { name: o } : isObj(o) ? o : null
    const name = x ? str(x.name).trim().slice(0, 100) : ''
    if (!name) throw aiErr(`Options of "${p.name}" must be names or {"name", "color", "group"}.`)
    if (seen.has(name)) throw aiErr(`Option "${name}" appears twice in "${p.name}".`)
    seen.add(name)
    if (x.color != null && !OPT_COLORS.includes(x.color)) throw aiErr(`Option color must be one of ${OPT_COLORS.join(', ')}.`)
    if (x.group != null && (p.type !== 'status' || !STATUS_GROUPS[x.group])) throw aiErr('group applies only to status options and must be todo, doing or done.')
    const old = keep.find((k) => k.name === name)
    const o2 = old ? { ...old } : { id: uid('o'), name, color: COLOR_NAMES[i % COLOR_NAMES.length] }
    if (x.color != null) o2.color = x.color
    if (p.type === 'status' && x.group != null) o2.group = x.group
    return o2
  })
  if (p.type === 'status') { if (!out.length) throw aiErr(`A status property needs at least one option.`); fixStatusGroups(out) }
  return out
}
const AI_PROP_PARAMS = {
  name: { type: 'string' },
  type: { type: 'string', enum: AI_DB_PROP_TYPES },
  options: { type: 'array', description: 'For select, multi_select and status: option names, or {"name", "color", "group"} (group for status: todo | doing | done). On update this is the complete new list: options left out are deleted.', items: { type: ['string', 'object'] } },
  number_format: { type: 'string', enum: Object.keys(NUM_FORMATS) },
  expression: { type: 'string', description: 'Formula, e.g. prop("Price") * prop("Qty") or if(prop("Done"), "✓", "")' },
  relation_database_id: { type: 'string', description: 'For relation: the database it links to ("self" for this database).' },
  two_way: { type: 'boolean', description: 'For relation: also add a matching property on the other database.' },
  rollup_relation: { type: 'string', description: 'For rollup: a relation property of this database.' },
  rollup_property: { type: 'string', description: 'For rollup: the property of the related database to roll up (default its title).' },
  rollup_calc: { type: 'string', enum: Object.keys(ROLLUP_CALCS) },
  prefix: { type: 'string', description: 'For unique_id: text before the number, e.g. "TASK".' },
}
/** 새 속성 하나(초안 객체). c = { dbId, props: 지금까지의 속성(새로 만든 것 포함), names: 쓰는 이름 Set } */
function aiNewProp(s, c) {
  if (!isObj(s)) throw aiErr('Each property must be an object like {"name": "...", "type": "..."}.')
  const name = str(s.name).trim().slice(0, 100)
  if (!name) throw aiErr('A property needs a name.')
  if (c.names.has(name)) throw aiErr(`There is already a property named "${name}".`)
  const type = str(s.type)
  if (!AI_DB_PROP_TYPES.includes(type)) throw aiErr(`Unknown property type ${JSON.stringify(type)} for "${name}". Use one of: ${AI_DB_PROP_TYPES.join(', ')}.`)
  const p = { id: uid('c'), name, type }
  aiPropFields(p, s, c, true)
  c.names.add(name)
  return p
}
/** 속성의 유형별 필드를 s대로 채운다(p는 초안 또는 바꿀 속성의 사본). fresh: 새 속성(유형별 기본값을 넣는다) */
function aiPropFields(p, s, c, fresh) {
  const type = p.type
  if (s.options != null) { if (!OPTION_TYPES.has(type)) throw aiErr(`options apply only to select, multi_select and status ("${p.name}" is ${type}).`); p.options = aiOptions(s.options, p, p.options || []) }
  else if (fresh && OPTION_TYPES.has(type)) p.options = type === 'status' ? statusDefault() : []
  if (s.number_format != null) {
    if (!['number', 'formula', 'rollup'].includes(type) || !NUM_FORMATS[s.number_format]) throw aiErr(`number_format applies to number, formula and rollup and must be one of ${Object.keys(NUM_FORMATS).join(', ')}.`)
    p.format = s.number_format
  } else if (fresh && ['number', 'formula', 'rollup'].includes(type)) p.format = 'number'
  if (s.expression != null || (fresh && type === 'formula')) {
    if (type !== 'formula') throw aiErr(`expression applies only to formula properties ("${p.name}" is ${type}).`)
    p.expr = str(s.expression).trim()
    if (!p.expr) throw aiErr(`Formula "${p.name}" needs an expression, e.g. prop("Price") * 2.`)
  }
  if (s.relation_database_id != null || (fresh && type === 'relation')) {
    if (type !== 'relation') throw aiErr(`relation_database_id applies only to relation properties.`)
    const raw = str(s.relation_database_id)
    if (!raw || raw === 'self' || raw === c.dbId) p.db = c.dbId
    else if (dbPageOf(raw)) p.db = raw
    else throw aiErr(`relation_database_id ${JSON.stringify(raw)} is not a database. Use list_pages to find database ids.`)
  }
  if (s.two_way != null && type !== 'relation') throw aiErr('two_way applies only to relation properties.')
  if (s.rollup_relation != null || s.rollup_property != null || s.rollup_calc != null || (fresh && type === 'rollup')) {
    if (type !== 'rollup') throw aiErr('rollup_* fields apply only to rollup properties.')
    const rel = s.rollup_relation != null ? aiFindProp(c.props, s.rollup_relation) : c.props.find((x) => x.id === p.rel)
    if (!rel || rel.type !== 'relation') throw aiErr(`Rollup "${p.name}" needs rollup_relation: a relation property of this database (${c.props.filter((x) => x.type === 'relation').map((x) => x.name).join(', ') || 'none yet'}).`)
    const tprops = rel.db === c.dbId ? c.props : (dbPageOf(rel.db) || { db: { props: [] } }).db.props
    const tp = s.rollup_property != null ? aiFindProp(tprops, s.rollup_property) : tprops.find((x) => x.id === p.target) || tprops.find((x) => x.type === 'title')
    if (!tp) throw aiErr(`rollup_property ${JSON.stringify(str(s.rollup_property))} is not a property of the related database (${tprops.map((x) => x.name).join(', ')}).`)
    const calc = s.rollup_calc != null ? str(s.rollup_calc) : p.calc || 'show'
    if (!ROLLUP_CALCS[calc]) throw aiErr(`rollup_calc must be one of ${Object.keys(ROLLUP_CALCS).join(', ')}.`)
    p.rel = rel.id; p.target = tp.id; p.calc = calc
  }
  if (s.prefix != null) { if (type !== 'unique_id') throw aiErr('prefix applies only to unique_id properties.'); p.prefix = cleanPrefix(s.prefix) }
  else if (fresh && type === 'unique_id') { p.prefix = ''; p.next = 1 }
}
/** 식들이 지금 속성 이름으로 읽히는지(행 없이 확인) */
function aiCheckFormulas(props, list) {
  for (const p of list) {
    if (p.type !== 'formula' || !p.expr) continue
    const r = formulaCheck({ id: '\u0000ai-check', db: { props } }, p.expr)
    if (r.error) throw aiErr(`Formula "${p.name}" is invalid: ${r.error}. Refer to properties as prop("Name").`)
  }
}
const aiTypeLabel = (t) => (DB_TYPES[t] || {}).label || t
function aiPropLine(p, extra = '') {
  const opts = p.options && p.options.length ? `: ${p.options.map((o) => o.name).join(', ')}` : ''
  const fx = p.type === 'formula' ? `: \`${p.expr}\`` : ''
  return `${p.name} (${aiTypeLabel(p.type)}${opts}${fx})${extra}`
}
/** 보기 정의 확인 → 보기에 넣을 필드. base가 있으면 그 보기를 고친다. props: 속성 목록(새 DB면 초안) */
function aiViewSpec(dbp, s, base) {
  if (!isObj(s)) throw aiErr('Each view must be an object.')
  const out = {}
  const prop = (k, what) => { const p = aiFindProp(dbp.db.props, k); if (!p) throw aiErr(`${what}: no property ${JSON.stringify(str(k))} (${dbp.db.props.map((x) => x.name).join(', ')}).`); return p }
  if (s.type != null) { if (!AI_VIEW_TYPES.includes(s.type)) throw aiErr(`View type must be one of ${AI_VIEW_TYPES.join(', ')}.`); out.type = s.type }
  if (s.name != null) { const n = str(s.name).trim().slice(0, 100); if (n) out.name = n }
  if (s.filters != null) out.filters = aiFilters(dbp, s.filters, 1)
  if (s.filter_operator != null) { if (!['and', 'or'].includes(s.filter_operator)) throw aiErr('filter_operator must be and or or.'); out.filterOp = s.filter_operator }
  if (s.sorts != null) {
    if (!Array.isArray(s.sorts)) throw aiErr('sorts must be a list of {"property", "direction"}.')
    out.sorts = s.sorts.map((x) => { if (!isObj(x)) throw aiErr('sorts must be a list of {"property", "direction"}.'); const p = prop(x.property, 'sorts'); return { prop: p.id, desc: x.direction === 'desc' } })
  }
  const type = out.type || (base && base.type) || 'table'
  if (s.group_by !== undefined) {
    if (s.group_by === null || s.group_by === '') out.group = null
    else {
      const p = prop(s.group_by, 'group_by')
      if (type === 'board' && !groupableProp(p)) throw aiErr(`A board groups by a select or status property; "${p.name}" is ${p.type}.`)
      if (p.type === 'button') throw aiErr('Cannot group by a button.')
      out.group = p.id
    }
  }
  if (s.date_property != null) { const p = prop(s.date_property, 'date_property'); if (p.type !== 'date') throw aiErr(`date_property must be a date property; "${p.name}" is ${p.type}.`); out.date = p.id }
  if (s.hidden_properties != null) {
    if (!Array.isArray(s.hidden_properties)) throw aiErr('hidden_properties must be a list of property names.')
    out.hidden = s.hidden_properties.map((k) => prop(k, 'hidden_properties')).filter((p) => p.type !== 'title').map((p) => p.id)
  }
  return out
}
function aiFilters(dbp, list, depth) {
  if (!Array.isArray(list)) throw aiErr('filters must be a list.')
  return list.map((f) => {
    if (!isObj(f)) throw aiErr('Each filter must be {"property", "operator", "value"} or {"group": "and"|"or", "filters": [...]}.')
    if (Array.isArray(f.filters)) {
      if (depth >= FILTER_DEPTH) throw aiErr(`Filter groups can be nested at most ${FILTER_DEPTH - 1} levels.`)
      return { group: f.group === 'or' ? 'or' : 'and', items: aiFilters(dbp, f.filters, depth + 1) }
    }
    const p = aiProp(dbp, f.property)
    if (p.type === 'button') throw aiErr('Cannot filter by a button.')
    const kind = opKind(p), ops = FILTER_OPS[kind].map((x) => x[0]), op = str(f.operator)
    if (!ops.includes(op)) throw aiErr(`Filter on "${p.name}" (${p.type}): operator must be one of ${ops.join(', ')}.`)
    let value = ''
    if (!NO_VALUE_OPS.has(op)) {
      const raw = f.value
      if (raw == null || raw === '') throw aiErr(`Filter on "${p.name}" with ${op} needs a value.`)
      if (kind === 'number') { const n = typeof raw === 'number' ? raw : parseNum(raw); if (n == null) throw aiErr(`Filter on "${p.name}" needs a number.`); value = n }
      else if (kind === 'option' || kind === 'multi') {
        const n = String(raw).trim()
        if (p.type === 'status' && STATUS_GROUPS[n] && !optionByName(p, n, false)) value = 'g:' + n // 상태 그룹으로 거르기
        else { const o = optionByName(p, n, false); if (!o) throw aiErr(`"${n}" is not an option of "${p.name}" (${aiOptNames(p)}).`); value = o.id }
      } else if (kind === 'date') { const d = String(raw).trim(); value = d === 'today' ? 'today' : parseDateLoose(d); if (!value) throw aiErr(`Filter on "${p.name}" needs a date (YYYY-MM-DD or "today").`) }
      else value = String(raw)
    }
    return { prop: p.id, op, value }
  })
}
/** commit 안에서: 보기 필드를 넣고 보기에 필요한 속성을 맞춘다 */
function aiApplyView(dbp, v, s) {
  if (s.type && s.type !== v.type) { if (!s.name && v.name === VIEW_TYPES[v.type].label) v.name = VIEW_TYPES[s.type].label; v.type = s.type }
  if (s.name) v.name = s.name
  if (s.filters) v.filters = s.filters
  if (s.filterOp) { if (s.filterOp === 'or') v.filterOp = 'or'; else delete v.filterOp }
  if (s.sorts) v.sorts = s.sorts
  if (s.group !== undefined) { if (s.group) v.group = s.group; else delete v.group; delete v.groupCfg }
  if (s.date) v.date = s.date
  if (s.hidden) v.hidden = s.hidden
  ensureViewDeps(dbp.db, v)
}
/** 보기 한 줄 설명: 이름 — 종류 · 필터 · 정렬 · 그룹 … (v: 고치는 보기, 없으면 새 보기) */
function aiViewLine(dbp, v, s) {
  const bits = []
  const pn = (id) => (aiFindProp(dbp.db.props, id) || {}).name || id
  if (v && s.name && s.name !== v.name) bits.push(tt('이름 → {name}', { name: s.name }))
  if (s.type && (!v || s.type !== v.type)) bits.push(v ? tt('종류 → {type}', { type: VIEW_TYPES[s.type].label }) : VIEW_TYPES[s.type].label)
  if (s.filters) bits.push(s.filters.length ? tt('필터 {n}개', { n: s.filters.length }) + (s.filterOp === 'or' ? tt('(또는)') : '') : tt('필터 없음'))
  if (s.sorts) bits.push(s.sorts.length ? tt('정렬: {list}', { list: s.sorts.map((x) => pn(x.prop) + (x.desc ? ' ↓' : ' ↑')).join(', ') }) : tt('정렬 없음'))
  if (s.group !== undefined) bits.push(s.group ? tt('그룹: {prop}', { prop: pn(s.group) }) : tt('그룹 없음'))
  if (s.date) bits.push(tt('날짜: {prop}', { prop: pn(s.date) }))
  if (s.hidden) bits.push(s.hidden.length ? tt('숨김: {list}', { list: s.hidden.map(pn).join(', ') }) : tt('숨긴 속성 없음'))
  const name = v ? v.name : s.name || VIEW_TYPES[s.type || 'table'].label
  return `${name}${bits.length ? ' — ' + bits.join(' · ') : ''}`
}
const aiCountRows = (dbp, test) => dbRows(dbp).filter(test).length

// ---- 도구 ----
const AI_ROW_ITEM = { type: 'object', properties: {
  title: { type: 'string' },
  values: { type: 'object', description: 'Property name → value. select/status: option name; multi_select: list of names; date: "YYYY-MM-DD", "YYYY-MM-DDTHH:mm" or "start/end"; checkbox: true/false; number: number; relation: list of row ids or titles; files: list of links. null clears a value.' } } }
const AI_VIEW_ITEM = { type: 'object', properties: {
  name: { type: 'string' }, type: { type: 'string', enum: AI_VIEW_TYPES },
  filters: { type: 'array', description: 'Each {"property", "operator", "value"} or {"group": "and"|"or", "filters": [...]}. Operators — text: contains, not_contains, is, is_not, starts, empty, not_empty; number: eq, ne, gt, lt, ge, le, empty, not_empty; select/status: is, is_not, empty, not_empty (value = option name; status also todo/doing/done); multi_select: has, has_not, empty, not_empty; date: is, before, after, on_before, on_after, empty, not_empty (value YYYY-MM-DD or "today"); checkbox: checked, unchecked.', items: { type: 'object' } },
  filter_operator: { type: 'string', enum: ['and', 'or'] },
  sorts: { type: 'array', items: { type: 'object', properties: { property: { type: 'string' }, direction: { type: 'string', enum: ['asc', 'desc'] } } } },
  group_by: { type: ['string', 'null'], description: 'Property to group by (a board needs select or status); null removes grouping.' },
  date_property: { type: 'string', description: 'Date property for calendar and timeline views.' },
  hidden_properties: { type: 'array', items: { type: 'string' } } } }

aiAddTools([
  {
    name: 'create_database', label: tt('데이터베이스 만들기'), icon: 'database', write: true,
    description: 'Create a database (a table of rows with typed properties), as its own page or inline on a page, optionally with its first rows and views.',
    parameters: { type: 'object', required: ['title'], properties: {
      title: { type: 'string' },
      parent_id: { type: 'string', description: 'Put it under this page (default: top level).' },
      inline: { type: 'boolean', description: 'Show it as a block at the end of the parent page (needs parent_id).' },
      icon: { type: 'string', description: 'Optional single emoji.' },
      title_property: { type: 'string', description: `Name of the title column (default ${JSON.stringify(tt('이름'))}).` },
      properties: { type: 'array', description: 'Columns besides the title.', items: { type: 'object', required: ['name', 'type'], properties: AI_PROP_PARAMS } },
      views: { type: 'array', description: 'Views to create (default: one table).', items: AI_VIEW_ITEM },
      rows: { type: 'array', items: AI_ROW_ITEM } } },
    prep(a, ctx) {
      const title = str(a.title).trim().slice(0, 300)
      const parent = str(a.parent_id) && str(a.parent_id) !== 'root' ? aiLivePage(a.parent_id) : null
      if (parent && (parent.db || parent.tpl)) throw aiErr('parent_id must be a normal page (not a database or template).')
      if (a.inline && !parent) throw aiErr('inline needs parent_id.')
      if (a.inline && pageLocked(parent)) throw aiErr(`Page "${titleOf(parent)}" is locked.`)
      if (a.properties != null && !Array.isArray(a.properties)) throw aiErr('properties must be a list.')
      // 초안 DB: 문서에 넣지 않고 만들어 확인한다(apply가 이 객체를 넣는다)
      const page = newPage(title, parent ? parent.id : null)
      page.blocks = []
      const icon = aiIcon(a.icon)
      if (icon) page.icon = icon
      const tname = str(a.title_property).trim().slice(0, 100) || tt('이름')
      const props = [{ id: 'title', name: tname, type: 'title' }]
      const c = { dbId: page.id, props, names: new Set([tname]) }
      const pairs = []
      for (const s of a.properties || []) { const p = aiNewProp(s, c); props.push(p); if (p.type === 'relation' && s.two_way) pairs.push(p) }
      aiCheckFormulas(props, props)
      page.db = normalizeDb({ props: cloneJson(props), views: [] })
      if (Array.isArray(a.views) && a.views.length) page.db.views = a.views.map((s) => { const sp = aiViewSpec(page, s, null), v = makeView(sp.type || 'table', page.db.props); aiApplyView(page, v, sp); return v })
      else if (a.views != null && !Array.isArray(a.views)) throw aiErr('views must be a list.')
      // 행 값은 초안 DB의 속성으로 확인한다(관계형은 이미 있는 DB의 행만)
      const rowSpecs = a.rows != null ? aiRowSpecs(page, a.rows, ctx, false) : []
      const lines = ['**' + tt('속성', null, 'props') + '**', '', ...page.db.props.map((p) => '- ' + (p.type === 'title' ? tt('{name} (제목)', { name: p.name }) : aiPropLine(p, pairs.some((q) => q.id === p.id) ? ' · ' + tt('양방향') : ''))), '', '**' + tt('보기', null, 'views') + '**: ' + page.db.views.map((v) => aiViewLine(page, null, { name: v.name, type: v.type })).join(', ')]
      if (rowSpecs.length) lines.push('', '**' + tt('행 {n}개', { n: rowSpecs.length }) + '**', '', aiRowsTable(page, rowSpecs))
      return {
        title: tt('데이터베이스 만들기'), target: `“${aiClip(title || tt('제목 없음'), 50)}” · ` + (parent ? (a.inline ? tt('{page} 안(인라인)', { page: aiQuote(parent) }) : tt('{page} 아래', { page: aiQuote(parent) })) : tt('맨 위', null, 'place')), blocks: aiPrev(lines.join('\n')),
        apply() {
          let rows = []
          aiCommit(() => {
            S.doc.pages.splice(aiPageSlot(parent && parent.id), 0, page)
            if (a.inline) parent.blocks.push(newBlock('database', { db: page.id }))
            if (parent) { S.expanded.add(parent.id); lsSet(expandKey(), [...S.expanded]) }
            dbCacheClear()
            for (const p of pairs) pairRelation(page, propById(page, p.id))
            if (rowSpecs.length) rows = aiInsertRows(page, rowSpecs, ctx)
            if (parent && a.inline) aiStamp(parent)
          })
          return { ok: true, database_id: page.id, title: page.title, properties: page.db.props.map((p) => ({ id: p.id, name: p.name, type: p.type })), views: page.db.views.map((v) => ({ id: v.id, name: v.name, type: v.type })), row_ids: rows }
        },
        done: (r) => tt('데이터베이스 만듦 · {title}', { title: `“${aiClip(r.title || tt('제목 없음'), 30)}”` }) + (r.row_ids.length ? ' · ' + tt('행 {n}개', { n: r.row_ids.length }) : ''),
        page: (r) => r.database_id,
      }
    },
  },
  {
    name: 'add_database_rows', label: tt('행 추가'), icon: 'rows-3', write: true,
    description: 'Add rows to a database. Unknown select / multi_select options are created; status values must be existing statuses. Each row can also get a Markdown body.',
    parameters: { type: 'object', required: ['database_id', 'rows'], properties: {
      database_id: { type: 'string' },
      rows: { type: 'array', items: { ...AI_ROW_ITEM, properties: { ...AI_ROW_ITEM.properties, markdown: { type: 'string', description: 'Optional page body of the row.' } } } } } },
    prep(a, ctx) {
      const dbp = aiDb(a.database_id), specs = aiRowSpecs(dbp, a.rows, ctx, false)
      return {
        title: tt('행 추가'), target: `${aiQuote(dbp)} · ` + tt('{n}개', { n: specs.length }, 'rows'), blocks: aiPrev(aiRowsTable(dbp, specs)),
        apply() {
          let ids = []
          aiCommit(() => { ids = aiInsertRows(dbp, specs, ctx) })
          return { ok: true, database_id: dbp.id, row_ids: ids }
        },
        done: (r) => tt('{db}에 행 {n}개 추가', { db: aiQuote(dbp), n: r.row_ids.length }),
        page: () => dbp.id,
      }
    },
  },
  {
    name: 'update_database_rows', label: tt('행 고치기'), icon: 'pencil', write: true,
    description: 'Change titles and property values of existing rows (row ids come from read_page). Only the given values change. To edit a row body, use the block tools on the row page.',
    parameters: { type: 'object', required: ['database_id', 'rows'], properties: {
      database_id: { type: 'string' },
      rows: { type: 'array', items: { ...AI_ROW_ITEM, required: ['row_id'], properties: { row_id: { type: 'string' }, ...AI_ROW_ITEM.properties } } } } },
    prep(a, ctx) {
      const dbp = aiDb(a.database_id), specs = aiRowSpecs(dbp, a.rows, ctx, true)
      const lines = specs.slice(0, 40).map((s) => `- **${aiCell(titleOf(s.row))}**: ` + Object.entries(s.values).map(([k, v]) => { const p = aiProp(dbp, k); return `${p.name} ${aiCell(valText(s.row, p) || tt('(비움)'))} → ${aiCell(aiShow(p, v))}` }).join(' · '))
      if (specs.length > 40) lines.push('- ' + tt('…외 {n}개 행', { n: specs.length - 40 }))
      return {
        title: tt('행 고치기'), target: `${aiQuote(dbp)} · ` + tt('{n}개', { n: specs.length }, 'rows'), blocks: aiPrev(lines.join('\n')),
        apply() {
          aiCommit(() => { for (const s of specs) aiSetValues(dbp, s.row, s.values, ctx, false); dbCacheClear() })
          return { ok: true, database_id: dbp.id, updated: specs.length }
        },
        done: (r) => tt('{db}의 행 {n}개 고침', { db: aiQuote(dbp), n: r.updated }),
        page: () => dbp.id,
      }
    },
  },
  {
    name: 'delete_database_rows', label: tt('행 삭제'), icon: 'eraser', write: true,
    description: 'Move rows of a database to the trash (the user can restore them).',
    parameters: { type: 'object', required: ['database_id', 'row_ids'], properties: { database_id: { type: 'string' }, row_ids: { type: 'array', items: { type: 'string' } } } },
    prep(a) {
      const dbp = aiDb(a.database_id), ids = [...new Set(aiStrs(a.row_ids))]
      if (!ids.length) throw aiErr('row_ids is empty.')
      const rows = ids.map((id) => { const r = pageById(id); if (!r || r.parent !== dbp.id || r.tpl) throw aiErr(`No row ${JSON.stringify(id)} in database "${titleOf(dbp)}".`); if (pageLocked(r)) throw aiErr(`Row "${titleOf(r)}" is locked.`); return r })
      return {
        title: tt('행 삭제'), target: `${aiQuote(dbp)} · ` + tt('{n}개', { n: rows.length }, 'rows'), old: aiPrev(rows.slice(0, 40).map((r) => '- ' + aiCell(titleOf(r))).join('\n') + (rows.length > 40 ? '\n- ' + tt('…외 {n}개', { n: rows.length - 40 }) : '')),
        apply() {
          const e = trashRows(rows.map((r) => r.id))
          return { ok: true, database_id: dbp.id, deleted: e.length }
        },
        done: (r) => tt('{db}에서 행 {n}개 삭제', { db: aiQuote(dbp), n: r.deleted }),
        page: () => dbp.id,
      }
    },
  },
  {
    name: 'update_database_properties', label: tt('속성 바꾸기'), icon: 'columns-3', write: true,
    description: 'Add, change or delete properties (columns) of a database. Changing a type converts the existing values like the app does. Deleting a property or an option deletes its values.',
    parameters: { type: 'object', required: ['database_id'], properties: {
      database_id: { type: 'string' },
      add: { type: 'array', items: { type: 'object', required: ['name', 'type'], properties: AI_PROP_PARAMS } },
      update: { type: 'array', items: { type: 'object', required: ['property'], properties: { property: { type: 'string', description: 'Current name or id.' }, ...AI_PROP_PARAMS, name: { type: 'string', description: 'New name.' } } } },
      delete: { type: 'array', items: { type: 'string' }, description: 'Names or ids of properties to delete.' } } },
    prep(a) {
      const dbp = aiDb(a.database_id, { structure: true })
      for (const k of ['add', 'update', 'delete']) if (a[k] != null && !Array.isArray(a[k])) throw aiErr(`${k} must be a list.`)
      const adds = a.add || [], ups = a.update || [], dels = a.delete || []
      if (!adds.length && !ups.length && !dels.length) throw aiErr('Nothing to change: give add, update or delete.')
      // 바꾼 뒤의 모습을 사본에 만들어 확인한다(속성 이름 · 식 · 롤업이 서로를 가리킬 수 있다)
      const after = cloneJson(dbp.db.props)
      const c = { dbId: dbp.id, props: after, names: new Set(after.map((p) => p.name)) }
      const lines = [], ops = []
      const gone = dels.map((k) => { const p = aiProp(dbp, k); if (p.type === 'title') throw aiErr('The title property cannot be deleted.'); return p })
      const upd = ups.map((s) => {
        if (!isObj(s)) throw aiErr('Each update must be an object with "property".')
        const p = aiProp(dbp, s.property), x = after.find((q) => q.id === p.id)
        if (gone.includes(p)) throw aiErr(`"${p.name}" is both updated and deleted.`)
        const name = s.name != null ? str(s.name).trim().slice(0, 100) : null
        if (name != null) { if (!name) throw aiErr('name cannot be empty.'); if (name !== p.name && c.names.has(name)) throw aiErr(`There is already a property named "${name}".`); c.names.delete(p.name); c.names.add(name); x.name = name }
        if (s.type != null && s.type !== p.type) {
          if (p.type === 'title') throw aiErr('The title property keeps its type.')
          if (!AI_DB_PROP_TYPES.includes(s.type)) throw aiErr(`Unknown property type ${JSON.stringify(s.type)}. Use one of: ${AI_DB_PROP_TYPES.join(', ')}.`)
          x.type = s.type
          for (const k of ['format', 'options', ...PROP_EXTRA_KEYS]) delete x[k]
          if (OPTION_TYPES.has(s.type) && OPTION_TYPES.has(p.type)) x.options = cloneJson(p.options)
        }
        aiPropFields(x, s, c, s.type != null && s.type !== p.type && !(OPTION_TYPES.has(s.type) && OPTION_TYPES.has(p.type) && s.options == null))
        if (s.type != null && s.type !== p.type && OPTION_TYPES.has(s.type) && !x.options) x.options = s.type === 'status' ? statusDefault() : []
        return { p, s, x, name }
      })
      const added = adds.map((s) => { const p = aiNewProp(s, c); after.push(p); return { p, s } })
      for (const g of gone) { const i = after.findIndex((q) => q.id === g.id); after.splice(i, 1) }
      aiCheckFormulas(after, after.filter((p) => added.some((x) => x.p === p) || upd.some((u) => u.x === p)))
      for (const { p } of added) lines.push('- ' + tt('추가: {item}', { item: aiPropLine(p) }))
      for (const { p, s, x, name } of upd) {
        const bits = []
        if (name != null && name !== p.name) bits.push(tt('이름 → {name}', { name }))
        if (x.type !== p.type) bits.push(tt('유형 {from} → {to} (값 변환)', { from: aiTypeLabel(p.type), to: aiTypeLabel(x.type) }))
        if (s.options != null && p.options) {
          const lost = p.options.filter((o) => !x.options.some((n) => n.name === o.name))
          const fresh = x.options.filter((o) => !p.options.some((n) => n.name === o.name))
          if (fresh.length) bits.push(tt('옵션 추가: {list}', { list: fresh.map((o) => o.name).join(', ') }))
          if (lost.length) bits.push(tt('옵션 삭제: {list}', { list: lost.map((o) => tt('{name}(값 {n}개)', { name: o.name, n: aiCountRows(dbp, (r) => { const v = r.props && r.props[p.id]; return Array.isArray(v) ? v.includes(o.id) : v === o.id }) })).join(', ') }))
        } else if (s.options != null) bits.push(tt('옵션: {list}', { list: x.options.map((o) => o.name).join(', ') }))
        if (s.number_format != null) bits.push(tt('형식 → {format}', { format: NUM_FORMATS[x.format] }))
        if (s.expression != null) bits.push(tt('식 → {expr}', { expr: '`' + x.expr + '`' }))
        if (s.relation_database_id != null && x.db !== p.db) bits.push(tt('연결 대상 → {db} (지금 값 지워짐)', { db: aiQuote(dbPageOf(x.db) || { title: x.db }) }))
        if (s.two_way != null) bits.push(s.two_way ? tt('양방향') : tt('한쪽 방향(상대 속성 삭제)'))
        if (x.type === 'rollup' && (s.rollup_relation != null || s.rollup_property != null || s.rollup_calc != null)) bits.push(tt('롤업 → {calc}', { calc: ROLLUP_CALCS[x.calc] }))
        if (s.prefix != null) bits.push(tt('접두사 → {prefix}', { prefix: x.prefix || tt('(없음)') }))
        lines.push('- ' + tt('고침: {item}', { item: p.name + (bits.length ? ' — ' + bits.join(' · ') : '') }))
      }
      for (const g of gone) lines.push('- ' + tt('삭제: {name} (값 {n}개 지워짐)', { name: g.name, n: aiCountRows(dbp, (r) => !isEmptyVal(r, g)) }))
      const pairs = added.filter(({ p, s }) => p.type === 'relation' && s.two_way).map(({ p }) => p)
      return {
        title: tt('속성 바꾸기'), target: aiQuote(dbp), blocks: aiPrev(lines.join('\n')),
        apply() {
          aiCommit(() => {
            for (const { p } of added) dbp.db.props.push(p)
            for (const p of pairs) pairRelation(dbp, p)
            for (const { p } of added) if (p.type === 'unique_id') assignUniqueIds(dbp, dbRows(dbp), p)
            for (const { p, s, x, name } of upd) {
              if (name != null && name !== p.name) renameProp(dbp, p, name)
              if (x.type !== p.type) { convertProp(dbp, p, x.type); viewsAfterConvert(dbp, p) }
              if (s.options != null) { // 이름으로 맞춘다(유형을 바꾸며 값에서 만든 옵션도 이어받게). 색 · 그룹은 준 것만 바꾼다
                const cur = p.options || [], want = new Map(s.options.map((o) => (isObj(o) ? [str(o.name).trim(), o] : [str(o).trim(), {}])))
                const next = x.options.map((o) => {
                  const m = cur.find((n) => n.name === o.name), w = want.get(o.name) || {}
                  return m ? { ...m, ...(w.color != null ? { color: w.color } : null), ...(w.group != null ? { group: w.group } : null) } : { ...o }
                })
                const lost = cur.filter((n) => !next.some((o) => o.id === n.id))
                p.options = next
                if (p.type === 'status') fixStatusGroups(p.options)
                for (const o of lost) deleteOption(dbp.id, p.id, o.id)
              }
              if (s.number_format != null) p.format = x.format
              if (s.expression != null) p.expr = x.expr
              if (s.relation_database_id != null && x.db !== p.db) setRelationTarget(dbp, p, x.db)
              if (s.two_way === true) pairRelation(dbp, p)
              if (s.two_way === false) unpairRelation(dbp, p, true)
              if (x.type === 'rollup') { p.rel = x.rel; p.target = x.target; p.calc = x.calc }
              if (s.prefix != null) p.prefix = x.prefix
            }
            for (const g of gone) deleteProp(dbp.id, g.id)
            dbCacheClear()
            for (const v of dbAllViews(dbp)) dbViewFix(dbp.db, v)
          })
          return { ok: true, database_id: dbp.id, properties: dbp.db.props.map((p) => aiPropInfo(p, dbp)) }
        },
        done: () => tt('{db}의 속성 바꿈', { db: aiQuote(dbp) }) + ' · ' + [added.length && tt('추가 {n}', { n: added.length }), upd.length && tt('고침 {n}', { n: upd.length }), gone.length && tt('삭제 {n}', { n: gone.length })].filter(Boolean).join(' · '),
        page: () => dbp.id,
      }
    },
  },
  {
    name: 'update_database_views', label: tt('보기 바꾸기'), icon: 'layout-template', write: true,
    description: `Add, change or delete views of a database (types: ${AI_VIEW_TYPES.join(', ')}). A view keeps its own filters, sorts, grouping and hidden properties. Fields you leave out stay as they are; filters and sorts given replace the old ones.`,
    parameters: { type: 'object', required: ['database_id'], properties: {
      database_id: { type: 'string' },
      add: { type: 'array', items: AI_VIEW_ITEM },
      update: { type: 'array', items: { ...AI_VIEW_ITEM, required: ['view'], properties: { view: { type: 'string', description: 'View id or name.' }, ...AI_VIEW_ITEM.properties } } },
      delete: { type: 'array', items: { type: 'string' }, description: 'View ids or names.' } } },
    prep(a) {
      const dbp = aiDb(a.database_id, { structure: true }), views = dbp.db.views
      for (const k of ['add', 'update', 'delete']) if (a[k] != null && !Array.isArray(a[k])) throw aiErr(`${k} must be a list.`)
      const adds = a.add || [], ups = a.update || [], dels = a.delete || []
      if (!adds.length && !ups.length && !dels.length) throw aiErr('Nothing to change: give add, update or delete.')
      const findView = (k) => { const s = str(k).trim(), v = views.find((x) => x.id === s) || views.find((x) => x.name === s); if (!v) throw aiErr(`No view ${JSON.stringify(s)} in "${titleOf(dbp)}". Views: ${views.map((x) => `${x.name} (${x.id})`).join(', ')}.`); return v }
      const gone = dels.map(findView)
      if (views.length - new Set(gone).size + adds.length < 1) throw aiErr('A database keeps at least one view.')
      const upd = ups.map((s) => { if (!isObj(s)) throw aiErr('Each update must be an object with "view".'); const v = findView(s.view); if (gone.includes(v)) throw aiErr(`View "${v.name}" is both updated and deleted.`); return { v, sp: aiViewSpec(dbp, s, v) } })
      const add = adds.map((s) => aiViewSpec(dbp, s, null))
      const lines = [...add.map((sp) => '- ' + tt('추가: {item}', { item: aiViewLine(dbp, null, { type: 'table', ...sp }) })), ...upd.map(({ v, sp }) => '- ' + tt('고침: {item}', { item: aiViewLine(dbp, v, sp) })), ...gone.map((v) => '- ' + tt('삭제: {item}', { item: v.name }))]
      return {
        title: tt('보기 바꾸기'), target: aiQuote(dbp), blocks: aiPrev(lines.join('\n')),
        apply() {
          const made = []
          aiCommit(() => {
            for (const { v, sp } of upd) aiApplyView(dbp, v, sp)
            for (const sp of add) { const v = makeView(sp.type || 'table', dbp.db.props); aiApplyView(dbp, v, sp); dbp.db.views.push(v); made.push(v) }
            if (gone.length) dbp.db.views = dbp.db.views.filter((v) => !gone.includes(v))
          })
          if (gone.length) for (const v of gone) if (DBUI.view.get(dbp.id) === v.id) DBUI.view.delete(dbp.id)
          return { ok: true, database_id: dbp.id, views: dbp.db.views.map((v) => aiViewInfo(dbp, v)), added_view_ids: made.map((v) => v.id) }
        },
        done: () => tt('{db}의 보기 바꿈', { db: aiQuote(dbp) }) + ' · ' + [add.length && tt('추가 {n}', { n: add.length }), upd.length && tt('고침 {n}', { n: upd.length }), gone.length && tt('삭제 {n}', { n: gone.length })].filter(Boolean).join(' · '),
        page: () => dbp.id,
      }
    },
  },
])
