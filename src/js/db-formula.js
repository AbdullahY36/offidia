// ---- 수식: 직접 만든 파서와 평가기 --------------------------------------------------------
// eval/Function을 쓰지 않는다. 식 → 토큰 → 구문 트리(['lit', v] · ['name', n] · ['list', 항목] · ['call', n, 인자] · ['bin', 연산, a, b] · ['neg'|'not', a] · ['if', c, a, b]) → 평가.
// 값: 숫자 · 글자 · 참/거짓 · 날짜(Date에 hasTime, end를 붙인다) · 목록(배열) · 빈 값(null)
//   · 페이지(FxPage: 관계형의 행 — current.prop("이름")으로 그 행의 속성을 읽는다) · 사람(FxPerson) · 꾸민 글자(FxRich: style · link).
// 노션 수식 2.0 문법을 따른다: [1, 2] 목록, let · lets 변수, map · filter · find · some · every 안의 current · index, /* 주석 */.
class FxError extends Error {}
class FxCycle extends FxError {}
const fxFail = (msg) => { throw new FxError(msg) }
/** 관계형의 행(페이지). 글자로는 제목, 같은지는 id로 본다. */
class FxPage { constructor(row) { this.row = row } }
/** 사람(구성원 id). 글자로는 이름. name() · email() */
class FxPerson { constructor(id) { this.id = id } }
/** 꾸민 글자: 조각 [{ t: 글자, b · i · u · s · c: 참, color · bg: 색 이름, href: 링크 }] */
class FxRich { constructor(parts) { this.parts = parts } }
const fxIsRef = (v) => v instanceof FxPage || v instanceof FxPerson
/** 목록을 도는 함수: 둘째 인자(식)를 항목마다 current · index(0부터)를 두고 계산한다. sort는 둘째 인자(기준 식)가 있을 때만. */
const FX_EACH = ['map', 'filter', 'find', 'findindex', 'some', 'every']
function fxTokens(src) {
  const out = [], n = src.length
  let i = 0
  while (i < n) {
    const c = src[i]
    if (/\s/.test(c)) { i++; continue }
    if (c === '/' && src[i + 1] === '*') { const e = src.indexOf('*/', i + 2); if (e < 0) fxFail(tt('주석 /* … */이 닫히지 않았습니다')); i = e + 2; continue }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] || ''))) {
      const m = /^(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?/.exec(src.slice(i))
      out.push({ t: 'num', v: parseFloat(m[0]), at: i }); i += m[0].length; continue
    }
    if (c === '"' || c === "'" || c === '“' || c === '”') {
      const close = c === '“' ? '”' : c
      let j = i + 1, s = ''
      for (;;) {
        if (j >= n) fxFail(tt('따옴표가 닫히지 않았습니다'))
        const d = src[j]
        if (d === '\\' && j + 1 < n) { const e = src[j + 1]; s += e === 'n' ? '\n' : e === 't' ? '\t' : e; j += 2; continue }
        if (d === close) break
        s += d; j++
      }
      out.push({ t: 'str', v: s, at: i, end: j + 1 }); i = j + 1; continue
    }
    if (/[\p{L}_$]/u.test(c)) {
      const m = /^[\p{L}_$][\p{L}\p{N}_$]*/u.exec(src.slice(i))
      out.push({ t: 'id', v: m[0], at: i }); i += m[0].length; continue
    }
    const three = src.slice(i, i + 3), two = src.slice(i, i + 2)
    if (three === '===' || three === '!==') { out.push({ t: 'op', v: two, at: i }); i += 3; continue } // 노션 도움말에도 나오는 꼴: == · != 와 같다
    if (['==', '!=', '>=', '<=', '&&', '||'].includes(two)) { out.push({ t: 'op', v: two, at: i }); i += 2; continue }
    if ('+-*/%^<>!(),.?:[]'.includes(c)) { out.push({ t: 'op', v: c, at: i }); i++; continue }
    fxFail(c === '=' ? tt('같은지 비교는 == 로 씁니다') : tt('쓸 수 없는 글자 “{ch}” ({pos}번째)', { ch: c, pos: i + 1 }))
  }
  return out
}
function fxParse(src) {
  const toks = fxTokens(src)
  let k = 0
  const isOp = (v) => !!toks[k] && toks[k].t === 'op' && toks[k].v === v
  const where = () => ' (' + (toks[k] ? tt('{pos}번째 글자 “{tok}” 근처', { pos: toks[k].at + 1, tok: toks[k].v }) : tt('식의 끝')) + ')'
  const eat = (v) => { if (!isOp(v)) fxFail(tt('“{tok}”가 필요합니다', { tok: v }) + where()); k++ }
  const args = () => {
    const a = []
    eat('(')
    if (!isOp(')')) for (;;) { a.push(cond()); if (isOp(',')) k++; else break }
    eat(')')
    return a
  }
  function primary() {
    const t = toks[k]
    if (!t) fxFail(tt('식이 끝나지 않았습니다'))
    k++
    if (t.t === 'num' || t.t === 'str') return ['lit', t.v]
    if (t.t === 'op' && t.v === '(') { const a = cond(); eat(')'); return a }
    if (t.t === 'op' && t.v === '[') { // 목록: [1, 2, 3]
      const items = []
      if (!isOp(']')) for (;;) { items.push(cond()); if (isOp(',')) k++; else break }
      eat(']')
      return ['list', items]
    }
    if (t.t === 'id') {
      if (isOp('(')) return ['call', t.v, args()]
      const low = t.v.toLowerCase()
      return low === 'true' ? ['lit', true] : low === 'false' ? ['lit', false] : ['name', t.v]
    }
    k--
    fxFail(tt('여기에 올 수 없는 “{tok}”', { tok: t.v }) + where())
  }
  function postfix() { // a.함수(b) = 함수(a, b)
    let a = primary()
    while (isOp('.')) {
      k++
      const t = toks[k]
      if (!t || t.t !== 'id') fxFail(tt('“.” 뒤에는 함수 이름이 와야 합니다') + where())
      k++
      a = ['call', t.v, [a, ...(isOp('(') ? args() : [])]]
    }
    return a
  }
  function unary() {
    if (isOp('-')) { k++; return ['neg', unary()] }
    if (isOp('+')) { k++; return unary() }
    if (isOp('!') || (toks[k] && toks[k].t === 'id' && toks[k].v.toLowerCase() === 'not')) { k++; return ['not', unary()] }
    const a = postfix()
    if (isOp('^')) { k++; return ['bin', '^', a, unary()] }
    return a
  }
  const level = (next, ops, words = {}) => () => {
    let a = next()
    for (;;) {
      const t = toks[k]
      const op = !t ? null : t.t === 'op' && ops.includes(t.v) ? t.v : t.t === 'id' && Object.hasOwn(words, t.v.toLowerCase()) ? words[t.v.toLowerCase()] : null
      if (!op) return a
      k++
      a = ['bin', op, a, next()]
    }
  }
  const mul = level(unary, ['*', '/', '%'])
  const add = level(mul, ['+', '-'])
  const cmp = level(add, ['<', '>', '<=', '>='])
  const eq = level(cmp, ['==', '!='])
  const and = level(eq, ['&&'], { and: '&&' })
  const or = level(and, ['||'], { or: '||' })
  function cond() {
    const a = or()
    if (!isOp('?')) return a
    k++
    const b = cond()
    eat(':')
    return ['if', a, b, cond()]
  }
  const ast = cond()
  if (k < toks.length) fxFail(tt('여기에 올 수 없는 “{tok}”', { tok: toks[k].v }) + where())
  return ast
}
/** 속성 이름이 바뀌면 그 이름을 쓰던 식도 따라 고친다: prop("옛 이름") → prop("새 이름"), 맨이름은 prop("새 이름")으로. 못 읽는 식은 그대로.
 *  current.prop("…")은 다른 DB의 속성이라 그대로 둔다. */
function fxRenameProp(expr, old, name) {
  let toks
  try { toks = fxTokens(str(expr)) } catch { return expr }
  // A let/lets variable (or `current` inside a list operation) shadows a property of the same
  // name, so bare occurrences of that name must not be rewritten to prop("...").
  const shadowed = new Set()
  try {
    const collect = (n) => {
      if (!Array.isArray(n)) return
      if (n[0] === 'call') {
        const low = n[1].toLowerCase()
        if (low === 'let' || low === 'lets') for (let i = 0; i + 1 < n[2].length; i += 2) if (n[2][i][0] === 'name') shadowed.add(n[2][i][1])
        if (FX_EACH.includes(low) || low === 'sort') shadowed.add('current').add('index')
      }
      for (const x of n) if (Array.isArray(x)) { if (typeof x[0] === 'string') collect(x); else x.forEach(collect) }
    }
    collect(fxParse(str(expr)))
  } catch { /* unparseable: fall through with token rewriting as before */ }
  const lit = `"${name.replace(/(["\\])/g, '\\$1')}"`, edits = []
  toks.forEach((t, i) => {
    const prev = toks[i - 1], prev2 = toks[i - 2], next = toks[i + 1]
    const other = toks[i - 3] && toks[i - 3].t === 'op' && toks[i - 3].v === '.' // current.prop("…"): 관계형으로 이은 다른 DB의 속성
    if (t.t === 'str' && t.v === old && prev && prev.t === 'op' && prev.v === '(' && prev2 && prev2.t === 'id' && prev2.v.toLowerCase() === 'prop' && !other) edits.push([t.at, t.end, lit])
    else if (!shadowed.has(old) && t.t === 'id' && t.v === old && !(next && next.t === 'op' && next.v === '(') && !(prev && prev.t === 'op' && prev.v === '.')) edits.push([t.at, t.at + t.v.length, `prop(${lit})`])
  })
  for (const [a, b, text] of edits.reverse()) expr = expr.slice(0, a) + text + expr.slice(b)
  return expr
}
/** 속성 이름 바꾸기(속성 메뉴). 같은 DB의 수식과 버튼의 {{이름}} · 수식이 새 이름을 따라간다. */
function renameProp(dbp, p, name) {
  const old = p.name
  p.name = name
  if (old === name || dbp.db.props.some((x) => x !== p && x.name === old)) return // 같은 이름의 다른 속성이 있으면 식은 그 속성을 가리킨다
  for (const x of dbp.db.props) {
    if (x.type === 'formula' && str(x.expr).includes(old)) x.expr = fxRenameProp(x.expr, old, name)
  }
  btnRenameProp(dbp, old, name) // 버튼의 {{이름}} · 수식
  dbCacheClear()
}
const FX_CACHE = new Map()
/** 식 → { ast } 또는 { err: 오류 글 }. 같은 식은 한 번만 푼다. */
function fxCompile(expr) {
  expr = str(expr)
  let f = FX_CACHE.get(expr)
  if (f) return f
  try { f = { ast: fxParse(expr) } } catch (e) { f = { err: e instanceof FxError ? e.message : tt('식을 읽을 수 없습니다') } }
  if (FX_CACHE.size > 400) FX_CACHE.clear()
  FX_CACHE.set(expr, f)
  return f
}
const fxDate = (d, time = false, end = null) => { d.hasTime = !!time; d.end = end; return d }
function fxParseLocal(s) { const m = str(s).match(DATE_RE); return m ? fxDate(new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)), !!m[4]) : null }
function fxFromDateVal(v) { const r = dateRange(v); if (!r) return null; const d = fxParseLocal(r.start); d.end = r.end ? fxParseLocal(r.end) : null; return d }
const fxOkDate = (d) => d instanceof Date && !Number.isNaN(+d)
/** 수식 값 → 저장 값과 같은 모양(숫자 · 글자 · 참/거짓 · 날짜 글자 · null). 목록은 ", "로 잇는다. */
function fxOut(v) {
  if (v == null) return null
  if (v instanceof Date) return fxOkDate(v) ? dateStr(v, v.hasTime) + (fxOkDate(v.end) ? '/' + dateStr(v.end, v.end.hasTime) : '') : null
  if (Array.isArray(v)) return v.map(fxStr).join(', ')
  if (typeof v === 'number') return Number.isFinite(v) ? +v.toPrecision(15) : null
  return typeof v === 'object' ? fxStr(v) : v // 페이지 · 사람 · 꾸민 글자는 글자로(정렬 · 필터 · 검색 · CSV). 칸에는 fxNode가 그린다
}
function fxStr(v) {
  if (v == null) return ''
  if (typeof v === 'string') return v
  if (typeof v === 'number') return Number.isFinite(v) ? String(+v.toPrecision(15)) : ''
  if (typeof v === 'boolean') return v ? 'true' : 'false'
  if (v instanceof Date) return fxOkDate(v) ? fmtDateRange(fxOut(v)) : ''
  if (Array.isArray(v)) return v.map(fxStr).join(', ')
  if (v instanceof FxPage) return v.row.title || ''
  if (v instanceof FxPerson) return personName(v.id)
  if (v instanceof FxRich) return v.parts.map((p) => p.t).join('')
  return ''
}
function fxNum(v) {
  if (typeof v === 'number') return v
  if (v == null || v === '') return 0
  if (typeof v === 'boolean') return v ? 1 : 0
  if (v instanceof Date) return v.getTime()
  if (v instanceof FxRich) v = fxStr(v)
  if (typeof v === 'string') { const n = Number(v.replace(/,/g, '')); if (!Number.isNaN(n)) return n }
  fxFail(tt('숫자가 아닙니다: {value}', { value: fxStr(v).slice(0, 20) }))
}
const fxBool = (v) => (typeof v === 'boolean' ? v : v == null ? false : typeof v === 'number' ? v !== 0 && !Number.isNaN(v) : typeof v === 'string' ? v !== '' : Array.isArray(v) ? v.length > 0 : v instanceof FxRich ? fxStr(v) !== '' : true)
const fxEmpty = (v) => v == null || v === '' || v === 0 || v === false || (Array.isArray(v) && !v.length) || (typeof v === 'number' && Number.isNaN(v)) || (v instanceof FxRich && fxStr(v) === '')
function fxD(v) {
  if (v == null || v === '') return null
  if (v instanceof Date) return fxOkDate(v) ? v : null
  if (typeof v === 'number') return fxDate(new Date(v), true)
  if (v instanceof FxRich) v = fxStr(v)
  if (typeof v === 'string') { const d = fxFromDateVal(parseDateRangeLoose(v)); if (d) return d }
  fxFail(tt('날짜가 아닙니다: {value}', { value: fxStr(v).slice(0, 20) }))
}
function fxEq(a, b) {
  if (a instanceof FxRich) a = fxStr(a)
  if (b instanceof FxRich) b = fxStr(b)
  if (fxEmptyish(a) && fxEmptyish(b)) return true
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime()
  if (a instanceof FxPage && b instanceof FxPage) return a.row.id === b.row.id
  if (a instanceof FxPerson && b instanceof FxPerson) return a.id === b.id
  if (Array.isArray(a) || Array.isArray(b) || fxIsRef(a) || fxIsRef(b)) return fxStr(a) === fxStr(b) // 페이지는 제목, 사람은 이름과 견준다
  if (typeof a === 'number' && typeof b === 'string') return String(a) === b
  if (typeof a === 'string' && typeof b === 'number') return a === String(b)
  return a === b
}
const fxEmptyish = (v) => v == null || v === '' || (Array.isArray(v) && !v.length)
function fxCmp(a, b) {
  if (a instanceof FxRich || fxIsRef(a)) a = fxStr(a)
  if (b instanceof FxRich || fxIsRef(b)) b = fxStr(b)
  if (a instanceof Date || b instanceof Date) { const x = fxD(a), y = fxD(b); return (x ? x.getTime() : 0) - (y ? y.getTime() : 0) }
  if (typeof a === 'string' && typeof b === 'string') return a.localeCompare(b, 'ko', { numeric: true }) // 수식 결과가 화면 언어에 따라 달라지지 않게 비교 규칙은 고정한다
  return fxNum(a) - fxNum(b)
}
function fxBin(op, x, y, cx) {
  if (op === '&&') return fxBool(fxEval(x, cx)) && fxBool(fxEval(y, cx))
  if (op === '||') return fxBool(fxEval(x, cx)) || fxBool(fxEval(y, cx))
  return fxOp(op, fxEval(x, cx), fxEval(y, cx))
}
/** 계산된 두 값의 연산(add · subtract · multiply · divide 함수도 이것을 쓴다) */
function fxOp(op, a, b) {
  switch (op) {
    case '+': return a instanceof FxRich || b instanceof FxRich ? fxCat([a, b]) : typeof a === 'string' || typeof b === 'string' || Array.isArray(a) || Array.isArray(b) || fxIsRef(a) || fxIsRef(b) ? fxStr(a) + fxStr(b) : fxNum(a) + fxNum(b)
    case '-': return fxNum(a) - fxNum(b)
    case '*': return fxNum(a) * fxNum(b)
    case '/': return fxNum(a) / fxNum(b)
    case '%': return fxNum(a) % fxNum(b)
    case '^': return Math.pow(fxNum(a), fxNum(b))
    case '==': return fxEq(a, b)
    case '!=': return !fxEq(a, b)
    case '<': return fxCmp(a, b) < 0
    case '>': return fxCmp(a, b) > 0
    case '<=': return fxCmp(a, b) <= 0
    case '>=': return fxCmp(a, b) >= 0
  }
  fxFail(tt('연산 “{op}”을 알 수 없습니다', { op }))
}
// 단위 이름: 식에 쓰는 입력 낱말(영어 · 한국어 모두 받는다)이라 번역하지 않는다.
const FX_UNITS = { year: ['years', 'year', 'y', '년'], quarter: ['quarters', 'quarter', 'q', '분기'], month: ['months', 'month', '월', '개월', '달'], week: ['weeks', 'week', 'w', '주'], // i18n-ignore
  day: ['days', 'day', 'd', '일'], hour: ['hours', 'hour', 'h', '시간'], minute: ['minutes', 'minute', 'min', 'm', '분'], second: ['seconds', 'second', 'sec', 's', '초'], millisecond: ['milliseconds', 'millisecond', 'ms'] } // i18n-ignore
function fxUnit(u, fallback) {
  const s = fxStr(u).trim().toLowerCase()
  if (!s && fallback) return fallback
  for (const [k, names] of Object.entries(FX_UNITS)) if (names.includes(s)) return k
  fxFail(tt('단위 “{unit}”을 알 수 없습니다 (years · months · weeks · days · hours · minutes)', { unit: s }))
}
function fxAddMonths(d, n) {
  const r = new Date(d.getTime()), day = r.getDate()
  r.setDate(1)
  r.setMonth(r.getMonth() + n)
  r.setDate(Math.min(day, new Date(r.getFullYear(), r.getMonth() + 1, 0).getDate()))
  return r
}
function fxShift(d, n, unit) {
  if (!d) return null
  const u = fxUnit(unit)
  let r = new Date(d.getTime())
  switch (u) {
    case 'year': r = fxAddMonths(d, Math.trunc(n) * 12); break
    case 'quarter': r = fxAddMonths(d, Math.trunc(n) * 3); break
    case 'month': r = fxAddMonths(d, Math.trunc(n)); break
    case 'week': r.setDate(r.getDate() + Math.trunc(n) * 7); break
    case 'day': r.setDate(r.getDate() + Math.trunc(n)); break
    case 'hour': r.setTime(r.getTime() + n * 36e5); break
    case 'minute': r.setTime(r.getTime() + n * 6e4); break
    case 'second': r.setTime(r.getTime() + n * 1000); break
    default: r.setTime(r.getTime() + n)
  }
  return fxDate(r, d.hasTime || ['hour', 'minute', 'second', 'millisecond'].includes(u))
}
/** a − b 를 단위로(소수는 버린다). 벽시계 기준이라 서머타임에 흔들리지 않는다. */
function fxBetween(a, b, unit) {
  if (!a || !b) return null
  const u = fxUnit(unit, 'day')
  const wall = (d) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds(), d.getMilliseconds())
  const ms = wall(a) - wall(b)
  if (u === 'year' || u === 'quarter' || u === 'month') {
    let m = (a.getFullYear() - b.getFullYear()) * 12 + a.getMonth() - b.getMonth()
    const anchor = fxAddMonths(b, m)
    if (m > 0 && anchor > a) m--; else if (m < 0 && anchor < a) m++
    return Math.trunc(m / (u === 'year' ? 12 : u === 'quarter' ? 3 : 1)) + 0
  }
  return Math.trunc(ms / { week: 6048e5, day: 864e5, hour: 36e5, minute: 6e4, second: 1000, millisecond: 1 }[u]) + 0
}
/** formatDate의 MMMM: 긴 달 이름(12월 · December). MMM은 fmtMonth(12월 · Dec) */
const fxMonthLong = (m) => (UI_LANG === 'ko' ? fmtMonth(m) : uiFmt({ month: 'long' }, 2000, m))
function fxFormatDate(d, fmt) {
  if (!d) return ''
  const H = d.getHours(), Mo = d.getMonth() + 1, W = d.getDay()
  const T = { YYYY: d.getFullYear(), YY: pad2(d.getFullYear() % 100), MMMM: fxMonthLong(Mo), MMM: fmtMonth(Mo), MM: pad2(Mo), M: Mo,
    DD: pad2(d.getDate()), D: d.getDate(), dddd: fmtDow(W, 'long'), ddd: fmtDow(W, 'short'), dd: fmtDow(W, 'short'), d: W,
    HH: pad2(H), H, hh: pad2(H % 12 || 12), h: H % 12 || 12, mm: pad2(d.getMinutes()), m: d.getMinutes(), ss: pad2(d.getSeconds()), s: d.getSeconds(), A: H < 12 ? 'AM' : 'PM', a: H < 12 ? 'am' : 'pm' }
  return fmt.replace(/\[([^\]]*)\]|YYYY|YY|MMMM|MMM|MM|M|DD|D|dddd|ddd|dd|d|HH|H|hh|h|mm|m|ss|s|A|a/g, (t, lit) => (lit != null ? lit : String(T[t])))
}
function fxRe(v, flags = '') { const s = fxStr(v); try { return new RegExp(s, flags) } catch { return new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), flags) } }
/** 인자들(목록은 펼쳐서)에서 숫자만 */
const fxNums = (a) => a.flat(Infinity).filter((v) => v != null && v !== '' && typeof v !== 'boolean').map(fxNum).filter((n) => !Number.isNaN(n))
const fxList = (v) => (Array.isArray(v) ? v : v == null || v === '' ? [] : [v])
const fxRound = (x, d = 0) => { const f = Math.pow(10, Math.max(-10, Math.min(10, Math.trunc(d)))); return Math.round((x + Number.EPSILON) * f) / f }
const fxDatePart = (fn) => (a) => { const d = fxD(a[0]); return d ? fn(d) : null }
/** 같은 값 가리기(unique): 페이지 · 사람은 id, 날짜는 시각, 나머지는 유형과 글자 */
const fxKey = (v) => (v instanceof FxPage ? 'p:' + v.row.id : v instanceof FxPerson ? 'u:' + v.id : v instanceof Date ? 'd:' + fxOut(v) : (v == null ? '' : typeof v) + ':' + fxStr(v))
/** 글자 잇기. 꾸민 글자가 하나라도 있으면 꾸밈을 지킨 꾸민 글자로 */
function fxCat(list) {
  if (!list.some((x) => x instanceof FxRich)) return list.map(fxStr).join('')
  return new FxRich(list.flatMap((x) => (x instanceof FxRich ? x.parts : [{ t: fxStr(x) }])).filter((p) => p.t !== ''))
}
/** 글자를 바꾸는 함수(upper · lower)는 꾸밈을 지킨다 */
const fxText = (v, fn) => (v instanceof FxRich ? new FxRich(v.parts.map((p) => ({ ...p, t: fn(p.t) }))) : fn(fxStr(v)))
/** style · unstyle의 꾸밈 이름: "b" 굵게 · "i" 기울임 · "u" 밑줄 · "s" 취소선 · "c" 코드 · 색 이름 · "색_background" → [키, 값] */
function fxStyleKey(v) {
  const s = fxStr(v).trim().toLowerCase(), m = /^([a-z]+?)(_background|_bg)?$/.exec(s)
  if (['b', 'i', 'u', 's', 'c'].includes(s)) return [s, true]
  if (m && COLOR_NAMES.includes(m[1])) return [m[2] ? 'bg' : 'color', m[1]]
  return fxFail(tt('꾸밈 “{style}”을 알 수 없습니다 (b · i · u · s · c · 색 이름 · 색_background)', { style: s }))
}
/** on: style(값, 꾸밈…) — 꾸밈을 더한다. 아니면 unstyle — 고른 꾸밈만, 꾸밈을 안 주면 모두 빼고 글자로. 목록은 항목마다. */
function fxStyle(v, styles, on) {
  if (Array.isArray(v)) return v.map((x) => fxStyle(x, styles, on))
  const keys = styles.flat().map(fxStyleKey)
  if (!on && !keys.length) return fxStr(v)
  const parts = (v instanceof FxRich ? v.parts : [{ t: fxStr(v) }]).map((p) => {
    const q = { ...p }
    for (const [k, val] of keys) { if (on) q[k] = val; else if (val === true || q[k] === val) delete q[k] }
    return q
  })
  return new FxRich(parts)
}
/** ISO 주 번호(1~53, 월요일 시작) */
function fxWeek(d) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7))
  return Math.ceil(((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7)
}
// 함수 표(이름은 소문자). if · ifs · and · or · let · lets와 목록을 도는 함수는 필요한 인자만 계산하므로 fxEval이 직접 다룬다.
const FX = Object.assign(Object.create(null), {
  prop: (a, cx) => {
    if (a[0] instanceof FxPage) { // current.prop("이름"): 관계형으로 이은 행의 속성
      const row = a[0].row, dbp = dbPageOf(row.parent), name = fxStr(a[1]), p = dbp && dbp.db.props.find((x) => x.name === name)
      if (!p) fxFail(tt('“{page}”에 속성 “{name}”이 없습니다', { page: dbp ? dbp.title || tt('제목 없음') : '?', name }))
      return fxProp({ row, dbp }, p)
    }
    if (a.length > 1) fxFail(tt('prop()은 속성 이름 하나를 받습니다. 관계형 행의 속성은 current.prop("이름")으로 씁니다.'))
    const name = fxStr(a[0]), p = cx.dbp.db.props.find((x) => x.name === name); if (!p) fxFail(tt('속성 “{name}”이 없습니다', { name })); return fxProp(cx, p)
  },
  empty: (a) => fxEmpty(a[0]),
  not: (a) => !fxBool(a[0]),
  concat: (a) => (a.some(Array.isArray) ? a.flatMap(fxList) : fxCat(a)),
  join: (a) => { const [l, sep] = Array.isArray(a[0]) ? [a[0], a.length > 1 ? a[1] : ', '] : [a.slice(1).flatMap(fxList), a[0]]; return fxCat(l.flatMap((x, i) => (i ? [sep, x] : [x]))) },
  split: (a) => { const s = fxStr(a[0]), sep = a.length > 1 ? fxStr(a[1]) : ''; return s === '' ? [] : sep === '' ? [...s] : s.split(sep) },
  format: (a) => (a[0] instanceof FxRich ? a[0] : fxStr(a[0])),
  length: (a) => (Array.isArray(a[0]) ? a[0].length : [...fxStr(a[0])].length),
  contains: (a) => (Array.isArray(a[0]) && a[0].some((x) => fxStr(x) === fxStr(a[1]))) || fxStr(a[0]).includes(fxStr(a[1])),
  test: (a) => fxRe(a[1]).test(fxStr(a[0])),
  match: (a) => fxStr(a[0]).match(fxRe(a[1], 'g')) || [],
  replace: (a) => fxStr(a[0]).replace(fxRe(a[1]), fxStr(a[2])),
  replaceall: (a) => fxStr(a[0]).replace(fxRe(a[1], 'g'), fxStr(a[2])),
  lower: (a) => fxText(a[0], (s) => s.toLowerCase()),
  upper: (a) => fxText(a[0], (s) => s.toUpperCase()),
  style: (a) => fxStyle(a[0], a.slice(1), true),
  unstyle: (a) => fxStyle(a[0], a.slice(1), false),
  link: (a) => { const href = safeHref(fxStr(a.length > 1 ? a[1] : a[0])) || undefined; return new FxRich((a[0] instanceof FxRich ? a[0].parts : [{ t: fxStr(a[0]) }]).map((p) => ({ ...p, href }))) },
  equal: (a) => fxEq(a[0], a[1]), unequal: (a) => !fxEq(a[0], a[1]),
  add: (a) => fxOp('+', a[0], a[1]), subtract: (a) => fxOp('-', a[0], a[1]), multiply: (a) => fxOp('*', a[0], a[1]), divide: (a) => fxOp('/', a[0], a[1]),
  trim: (a) => fxStr(a[0]).trim(),
  startswith: (a) => fxStr(a[0]).startsWith(fxStr(a[1])),
  endswith: (a) => fxStr(a[0]).endsWith(fxStr(a[1])),
  repeat: (a) => fxStr(a[0]).repeat(Math.max(0, Math.min(1000, Math.trunc(fxNum(a[1]))))).slice(0, 10000),
  slice: (a) => { const s = Array.isArray(a[0]) ? a[0] : [...fxStr(a[0])], r = s.slice(fxNum(a[1]), a[2] == null ? undefined : fxNum(a[2])); return Array.isArray(a[0]) ? r : r.join('') },
  substring: (a) => FX.slice(a),
  first: (a) => { const l = fxList(a[0]); return l.length ? l[0] : null },
  last: (a) => { const l = fxList(a[0]); return l.length ? l[l.length - 1] : null },
  at: (a) => { const l = fxList(a[0]), v = l.at(Math.trunc(fxNum(a[1]))); return v === undefined ? null : v }, // -1은 끝에서 첫째
  unique: (a) => { const seen = new Set(); return fxList(a[0]).filter((x) => { const k = fxKey(x); if (seen.has(k)) return false; seen.add(k); return true }) },
  flat: (a) => fxList(a[0]).flat(a[1] == null ? Infinity : Math.max(0, Math.trunc(fxNum(a[1])))),
  includes: (a) => (Array.isArray(a[0]) ? a[0].some((x) => fxEq(x, a[1])) : FX.contains(a)),
  reverse: (a) => fxList(a[0]).slice().reverse(),
  tonumber: (a) => { const v = a[0]; return typeof v === 'number' ? v : typeof v === 'boolean' ? (v ? 1 : 0) : v instanceof Date ? v.getTime() : parseNum(fxStr(v)) },
  abs: (a) => Math.abs(fxNum(a[0])), ceil: (a) => Math.ceil(fxNum(a[0])), floor: (a) => Math.floor(fxNum(a[0])),
  round: (a) => fxRound(fxNum(a[0]), a[1] == null ? 0 : fxNum(a[1])),
  sqrt: (a) => Math.sqrt(fxNum(a[0])), cbrt: (a) => Math.cbrt(fxNum(a[0])), pow: (a) => Math.pow(fxNum(a[0]), fxNum(a[1])),
  exp: (a) => Math.exp(fxNum(a[0])), ln: (a) => Math.log(fxNum(a[0])), log10: (a) => Math.log10(fxNum(a[0])), log2: (a) => Math.log2(fxNum(a[0])),
  sign: (a) => Math.sign(fxNum(a[0])), mod: (a) => fxNum(a[0]) % fxNum(a[1]),
  min: (a) => { const x = fxNums(a); return x.length ? Math.min(...x) : null },
  max: (a) => { const x = fxNums(a); return x.length ? Math.max(...x) : null },
  sum: (a) => fxNums(a).reduce((s, x) => s + x, 0),
  mean: (a) => { const x = fxNums(a); return x.length ? x.reduce((s, v) => s + v, 0) / x.length : null },
  average: (a) => FX.mean(a),
  median: (a) => { const x = fxNums(a).sort((p, q) => p - q); return !x.length ? null : x.length % 2 ? x[(x.length - 1) / 2] : (x[x.length / 2 - 1] + x[x.length / 2]) / 2 },
  pi: () => Math.PI, e: () => Math.E,
  now: () => fxDate(new Date(), true),
  today: () => { const d = new Date(); return fxDate(new Date(d.getFullYear(), d.getMonth(), d.getDate())) },
  dateadd: (a) => fxShift(fxD(a[0]), fxNum(a[1]), a[2]),
  datesubtract: (a) => fxShift(fxD(a[0]), -fxNum(a[1]), a[2]),
  datebetween: (a) => fxBetween(fxD(a[0]), fxD(a[1]), a[2]),
  formatdate: (a) => fxFormatDate(fxD(a[0]), a[1] == null ? 'YYYY-MM-DD' : fxStr(a[1])),
  parsedate: (a) => { try { return fxD(fxStr(a[0])) } catch { return null } },
  datestart: (a) => { const d = fxD(a[0]); return d ? fxDate(new Date(d.getTime()), d.hasTime) : null },
  dateend: (a) => { const d = fxD(a[0]); if (!d) return null; const e = fxOkDate(d.end) ? d.end : d; return fxDate(new Date(e.getTime()), e.hasTime) },
  daterange: (a) => { const s = fxD(a[0]), e = fxD(a[1]); if (!s || !e) return s || e; return fxDate(new Date(s.getTime()), s.hasTime, fxDate(new Date(e.getTime()), e.hasTime)) },
  year: fxDatePart((d) => d.getFullYear()), month: fxDatePart((d) => d.getMonth() + 1), date: fxDatePart((d) => d.getDate()), day: fxDatePart((d) => d.getDay()),
  hour: fxDatePart((d) => d.getHours()), minute: fxDatePart((d) => d.getMinutes()), timestamp: fxDatePart((d) => d.getTime()), week: fxDatePart(fxWeek),
  fromtimestamp: (a) => fxDate(new Date(fxNum(a[0])), true),
  id: (a, cx) => (!a.length ? cx.row.id : a[0] instanceof FxPage ? a[0].row.id : a[0] == null ? null : fxFail(tt('id()에는 페이지(관계형 행)를 줍니다'))),
  // 사람: 목록이면 항목마다
  name: (a) => (Array.isArray(a[0]) ? a[0].map((x) => fxStr(x)) : fxStr(a[0])),
  email: (a) => { const one = (x) => (x instanceof FxPerson ? str((personById(x.id) || {}).email) : ''); return Array.isArray(a[0]) ? a[0].map(one) : one(a[0]) },
})
FX.start = FX.datestart; FX.end = FX.dateend
// 수식 편집기에 보여 주는 도움말: [보여 줄 꼴, 설명]. 누르면 꼴의 "(" 앞(함수 이름)만 넣으므로, 번역도 함수 이름과 "("로 시작해야 한다.
const FX_HELP = [
  [tt('prop("이름")'), tt('속성 값')], [tt('if(조건, 참, 거짓)'), tt('조건에 따라 고르기')], [tt('ifs(조건1, 값1, …, 그 밖)'), tt('여러 조건')], ['and(a, b)', tt('모두 참 (a and b)')], ['or(a, b)', tt('하나라도 참 (a or b)')], ['not(a)', tt('반대')], [tt('empty(값)'), tt('비었는가')],
  [tt('let(이름, 값, 식)'), tt('변수 하나에 이름 붙이기')], [tt('lets(이름1, 값1, …, 식)'), tt('변수 여럿에 이름 붙이기')],
  [tt('map(목록, 식)'), tt('항목마다 계산 (current · index)')], [tt('filter(목록, 조건)'), tt('조건에 맞는 항목만')], [tt('find(목록, 조건)'), tt('처음 맞는 항목')], [tt('findIndex(목록, 조건)'), tt('처음 맞는 항목의 자리 (없으면 -1)')],
  [tt('some(목록, 조건)'), tt('하나라도 맞는가')], [tt('every(목록, 조건)'), tt('모두 맞는가')], [tt('includes(목록, 값)'), tt('목록에 있는가')], [tt('sort(목록)'), tt('정렬 (둘째 인자는 기준 식)')], [tt('reverse(목록)'), tt('순서 뒤집기')],
  [tt('unique(목록)'), tt('겹치는 항목 빼기')], [tt('flat(목록)'), tt('목록 속 목록 펼치기')], [tt('join(목록, ", ")'), tt('목록을 글자로 잇기')], [tt('split(글자, ",")'), tt('글자를 목록으로 나누기')],
  [tt('current.prop("이름")'), tt('관계형 행의 속성 (map · filter 안에서)')], [tt('style(글자, "b", "red")'), tt('꾸미기: b · i · u · s · c · 색 · 색_background')], [tt('link(글자, 주소)'), tt('링크')],
  ['concat(a, b, …)', tt('글자 잇기')], [tt('format(값)'), tt('글자로 바꾸기')], [tt('length(글자)'), tt('글자 수')], [tt('contains(글자, 찾을 글자)'), tt('포함하는가')], [tt('replace(글자, 찾을 것, 바꿀 것)'), tt('처음 하나 바꾸기')], [tt('replaceAll(글자, 찾을 것, 바꿀 것)'), tt('모두 바꾸기')],
  [tt('lower(글자)'), tt('소문자')], [tt('upper(글자)'), tt('대문자')], [tt('slice(글자, 시작, 끝)'), tt('일부 자르기')], [tt('toNumber(값)'), tt('숫자로 바꾸기')],
  [tt('round(수, 자릿수)'), tt('반올림')], [tt('floor(수)'), tt('내림')], [tt('ceil(수)'), tt('올림')], [tt('abs(수)'), tt('절댓값')], ['min(a, b, …)', tt('가장 작은 수')], ['max(a, b, …)', tt('가장 큰 수')], ['sum(a, b, …)', tt('합계')], ['mean(a, b, …)', tt('평균')],
  ['now()', tt('지금')], ['today()', tt('오늘')], [tt('dateAdd(날짜, 수, "days")'), tt('날짜 더하기')], [tt('dateSubtract(날짜, 수, "days")'), tt('날짜 빼기')], [tt('dateBetween(날짜1, 날짜2, "days")'), tt('날짜1 − 날짜2')],
  [tt('formatDate(날짜, "YYYY-MM-DD")'), tt('날짜를 글자로')], [tt('dateStart(날짜)'), tt('기간의 시작')], [tt('dateEnd(날짜)'), tt('기간의 끝')], [tt('year(날짜)'), tt('연 · month · week · date · day(요일 0~6) · hour · minute')],
]
const fxWithVars = (cx, vars) => ({ ...cx, vars: Object.assign(Object.create(null), cx.vars, vars) })
const fxWithVar = (cx, name, value) => fxWithVars(cx, { [name]: value })
/** 변수도 속성도 함수도 아닌 이름 */
const fxUnknownName = (name) => (name === 'current' || name === 'index' ? tt('{name}은 map · filter 같은 목록 함수의 식 안에서만 씁니다', { name }) : tt('“{name}”을 알 수 없습니다. 속성은 prop("이름")으로 씁니다.', { name }))
function fxEval(n, cx) {
  switch (n[0]) {
    case 'lit': return n[1]
    case 'list': return n[1].map((x) => fxEval(x, cx))
    case 'name': {
      if (cx.vars && Object.hasOwn(cx.vars, n[1])) return cx.vars[n[1]]
      const p = cx.dbp.db.props.find((x) => x.name === n[1])
      if (p) return fxProp(cx, p)
      const low = n[1].toLowerCase()
      if (low in FX && FX[low].length === 0) return FX[low]([], cx)
      return fxFail(fxUnknownName(n[1]))
    }
    case 'neg': return -fxNum(fxEval(n[1], cx))
    case 'not': return !fxBool(fxEval(n[1], cx))
    case 'if': return fxBool(fxEval(n[1], cx)) ? fxEval(n[2], cx) : fxEval(n[3], cx)
    case 'bin': return fxBin(n[1], n[2], n[3], cx)
    case 'call': {
      const low = n[1].toLowerCase(), a = n[2]
      if (low === 'if') { if (a.length < 2) fxFail(tt('if(조건, 참일 때, 거짓일 때)처럼 씁니다')); return fxBool(fxEval(a[0], cx)) ? fxEval(a[1], cx) : a[2] ? fxEval(a[2], cx) : null }
      if (low === 'ifs') { for (let i = 0; i + 1 < a.length; i += 2) if (fxBool(fxEval(a[i], cx))) return fxEval(a[i + 1], cx); return a.length % 2 ? fxEval(a[a.length - 1], cx) : null }
      if (low === 'and') { for (const x of a) if (!fxBool(fxEval(x, cx))) return false; return true }
      if (low === 'or') { for (const x of a) if (fxBool(fxEval(x, cx))) return true; return false }
      // let(name, value, expression) / lets(name1, value1, …, expression): the name is a bare
      // identifier, later lets values may use earlier names, and the variable shadows a
      // property of the same name inside the expression.
      if (low === 'let' || low === 'lets') {
        if (a.length < 3 || a.length % 2 === 0) fxFail(low === 'let' ? tt('let(이름, 값, 식)처럼 씁니다') : tt('lets(이름1, 값1, …, 식)처럼 씁니다'))
        let scope = cx
        for (let i = 0; i + 1 < a.length; i += 2) {
          if (a[i][0] !== 'name') fxFail(low === 'let' ? tt('let(이름, 값, 식)처럼 씁니다') : tt('lets(이름1, 값1, …, 식)처럼 씁니다'))
          scope = fxWithVar(scope, a[i][1], fxEval(a[i + 1], scope))
        }
        return fxEval(a[a.length - 1], scope)
      }
      // map/filter/find/findIndex/some/every(list, expression) and sort(list[, keyExpression]):
      // the expression is evaluated per item with `current` bound to that item and `index` to its position (from 0).
      if (FX_EACH.includes(low) || (low === 'sort' && a.length > 1)) {
        if (a.length !== 2) fxFail(tt('“{name}”은(는) 목록과 식이 필요합니다', { name: n[1] }))
        const list = fxList(fxEval(a[0], cx)), run = (item, index) => fxEval(a[1], fxWithVars(cx, { current: item, index }))
        if (low === 'map') return list.map(run)
        if (low === 'filter') return list.filter((item, i) => fxBool(run(item, i)))
        if (low === 'find') { const hit = list.find((item, i) => fxBool(run(item, i))); return hit === undefined ? null : hit }
        if (low === 'findindex') return list.findIndex((item, i) => fxBool(run(item, i)))
        if (low === 'some') return list.some((item, i) => fxBool(run(item, i)))
        if (low === 'every') return list.every((item, i) => fxBool(run(item, i)))
        return list.map((item, i) => [run(item, i), i, item]).sort((x, y) => fxCmp(x[0], y[0]) || x[1] - y[1]).map((x) => x[2])
      }
      if (low === 'sort') { if (a.length !== 1) fxFail(tt('“{name}”은(는) 목록과 식이 필요합니다', { name: n[1] })); return fxList(fxEval(a[0], cx)).slice().sort(fxCmp) }
      if (!(low in FX)) fxFail(tt('함수 “{name}”을 알 수 없습니다', { name: n[1] }))
      return FX[low](a.map((x) => fxEval(x, cx)), cx)
    }
  }
  return null
}
/** prop("…")가 돌려주는 값: 속성 유형 → 수식 값 */
function fxProp(cx, p) {
  const row = cx.row, raw = row.props ? row.props[p.id] : undefined
  switch (p.type) {
    case 'title': return row.title || ''
    case 'number': { const n = Number(raw); return raw === '' || raw == null || !Number.isFinite(n) ? null : n }
    case 'checkbox': return !!raw
    case 'select': case 'status': { const o = optOf(p, raw); return o ? o.name : '' }
    case 'multi_select': return (Array.isArray(raw) ? raw : []).map((id) => (optOf(p, id) || {}).name).filter(Boolean)
    case 'date': return fxFromDateVal(raw)
    case 'created_time': case 'last_edited_time': { const v = propVal(row, p), d = v ? new Date(v) : null; return fxOkDate(d) ? fxDate(d, true) : null }
    case 'person': return (Array.isArray(raw) ? raw : []).map((id) => new FxPerson(id)) // 노션처럼 사람 목록(글자로는 이름)
    case 'created_by': case 'last_edited_by': { const ids = propVal(row, p); return ids.length ? new FxPerson(ids[0]) : null }
    case 'formula': return formulaRaw(row, p, cx.dbp)
    case 'rollup': { const r = rollupRaw(row, p, cx.dbp); return r.kind === 'date' ? fxFromDateVal(r.value) : r.value }
    case 'relation': return relRows(row, p).map((r) => new FxPage(r)) // 페이지 목록: current.prop("이름") · id() · 글자로는 제목
    case 'files': return fileList(row, p).map((f) => f.name)
    case 'button': return null
    default: return valText(row, p)
  }
}
/** 수식 값(날짜는 Date, 목록은 배열 그대로). 오류·순환은 null. */
function formulaRaw(row, p, dbp = dbPageOf(row.parent)) {
  const c = dbCache(), key = row.id + '|' + p.id
  if (c.vals.has(key)) return c.vals.get(key)
  let out = null
  if (c.stack.has(key)) throw new FxCycle(tt('순환 참조: “{name}”이 자기 자신을 다시 참조합니다', { name: p.name }))
  if (dbp && str(p.expr).trim()) {
    c.stack.add(key)
    try { const f = fxCompile(p.expr); if (f.ast) out = fxEval(f.ast, { row, dbp }) }
    catch (e) { if (e instanceof FxCycle && c.stack.size > 1) throw e; out = null } // 순환은 고리 전체를 빈 값으로
    finally { c.stack.delete(key) }
    if (typeof out === 'number' && !Number.isFinite(out)) out = null
    c.vals.set(key, out)
  }
  return out
}
/** 수식의 결과 유형: 값이 처음 나오는 행으로 정한다 */
function formulaKind(p) {
  const c = dbCache()
  if (c.kinds.has(p)) return c.kinds.get(p)
  let kind = 'text'
  c.kinds.set(p, kind)
  const dbp = S.doc.pages.find((d) => d.db && d.db.props.includes(p))
  if (dbp) for (const r of dbRows(dbp)) {
    const v = formulaRaw(r, p, dbp)
    if (v == null || v === '') continue
    kind = v instanceof Date ? 'date' : typeof v === 'number' ? 'number' : typeof v === 'boolean' ? 'checkbox' : 'text'
    break
  }
  c.kinds.set(p, kind)
  return kind
}
/** 편집 중인 식 검사 → { error } 또는 { sample: 첫 행의 결과 글 } */
function formulaCheck(dbp, expr) {
  if (!str(expr).trim()) return { sample: '' }
  const f = fxCompile(expr)
  if (f.err) return { error: f.err }
  const names = new Set(dbp.db.props.map((p) => p.name))
  let bad = null
  const walk = (n, vars = new Set()) => {
    if (!Array.isArray(n) || bad) return
    if (n[0] === 'name') {
      if (!vars.has(n[1]) && !names.has(n[1]) && !(n[1].toLowerCase() in FX)) bad = fxUnknownName(n[1])
      return
    }
    if (n[0] !== 'call') { for (const x of n) if (Array.isArray(x)) walk(x, vars); return }
    const low = n[1].toLowerCase(), a = n[2]
    if (low === 'prop' && a[0] && a[0][0] === 'lit' && !names.has(fxStr(a[0][1]))) { bad = tt('속성 “{name}”이 없습니다', { name: fxStr(a[0][1]) }); return }
    if (low === 'let' || low === 'lets') {
      if (a.length < 3 || a.length % 2 === 0 || a.some((x, i) => i % 2 === 0 && i + 1 < a.length && x[0] !== 'name')) { bad = low === 'let' ? tt('let(이름, 값, 식)처럼 씁니다') : tt('lets(이름1, 값1, …, 식)처럼 씁니다'); return }
      const scope = new Set(vars)
      for (let i = 0; i + 1 < a.length; i += 2) { walk(a[i + 1], scope); scope.add(a[i][1]) }
      walk(a[a.length - 1], scope)
      return
    }
    if (FX_EACH.includes(low) || low === 'sort') {
      if (!a.length || a.length > 2 || (low !== 'sort' && a.length < 2)) { bad = tt('“{name}”은(는) 목록과 식이 필요합니다', { name: n[1] }); return }
      walk(a[0], vars)
      if (a[1]) walk(a[1], new Set([...vars, 'current', 'index']))
      return
    }
    if (!(low in FX) && !['if', 'ifs', 'and', 'or'].includes(low)) { bad = tt('함수 “{name}”을 알 수 없습니다', { name: n[1] }); return }
    for (const x of a) walk(x, vars)
  }
  walk(f.ast)
  if (bad) return { error: bad }
  const row = dbRows(dbp)[0]
  if (!row) return { sample: tt('행이 없어 미리 볼 수 없습니다') }
  try {
    const v = fxEval(f.ast, { row, dbp })
    return { sample: tt('첫 행: {value}', { value: v == null || v === '' ? tt('(빈 값)') : typeof v === 'boolean' ? (v ? tt('✓ 참') : tt('거짓')) : typeof v === 'string' ? `"${v}"` : fxStr(v) }) }
  } catch (e) { return { error: e instanceof FxError ? e.message : tt('계산할 수 없습니다') } }
}

/** 칸에 그릴 수식 값: 페이지 · 사람 · 꾸민 글자가 들었으면 노드, 아니면 null(글자로 그린다).
 *  페이지는 관계형 칸처럼 눌러 여는 칩, 사람은 얼굴과 이름, 꾸민 글자는 문서의 인라인 서식과 같은 태그로. */
function fxNode(v) {
  const odd = (x) => x instanceof FxRich || fxIsRef(x)
  if (!(odd(v) || (Array.isArray(v) && v.some(odd)))) return null
  const list = Array.isArray(v) ? v : [v]
  const one = (x) => (x instanceof FxPage ? h('a', { class: 'db-rel', href: '#p/' + x.row.id, title: tt('이 행 열기'), onclick: (e) => relChipClick(e, x.row.id) }, pageIcon(x.row), ' ', x.row.title || tt('제목 없음'))
    : x instanceof FxPerson ? personChip(x.id)
    : x instanceof FxRich ? x.parts.map(fxPartNode)
    : fxStr(x))
  if (list.every(fxIsRef)) return h('span', { class: 'pills' + (list.every((x) => x instanceof FxPerson) ? ' people' : '') }, list.map(one))
  return h('span', { class: 'fxr' }, list.flatMap((x, i) => (i ? [', ', one(x)] : [one(x)])).flat())
}
function fxPartNode(p) {
  let el = p.c ? h('code', null, p.t) : document.createTextNode(p.t)
  for (const tag of ['b', 'i', 'u', 's']) if (p[tag]) el = h(tag, null, el)
  if (p.color) el = h('span', { dataset: { color: p.color } }, el)
  if (p.bg) el = h('span', { dataset: { color: p.bg + '_bg' } }, el)
  if (p.href) el = h('a', p.href.startsWith('#') ? { href: p.href } : { href: p.href, target: '_blank', rel: 'noopener' }, el)
  return el
}
