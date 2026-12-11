// ===================================================================
// E3. 코드 문법 색칠, 페이지 링크([[ · @ · /페이지 링크), 백링크
// ===================================================================
// ---- 코드 문법 색칠 ----------------------------------------------------------------
// 정규식 토크나이저. 규칙은 [끈끈한(y) 정규식, 분류] — 분류는 이름(tk-이름), null(색 없음),
// 또는 (일치, 글, 끝, 상태) → 이름 | null | { html } 함수. 위치마다 규칙을 차례로 시도한다.
const HL_ALIAS = { js: 'javascript', jsx: 'javascript', mjs: 'javascript', cjs: 'javascript', node: 'javascript', ts: 'typescript', tsx: 'typescript',
  py: 'python', python3: 'python', sh: 'bash', shell: 'bash', zsh: 'bash', console: 'bash', shellscript: 'bash', ps: 'powershell', ps1: 'powershell', pwsh: 'powershell',
  'c#': 'csharp', cs: 'csharp', 'c++': 'cpp', cc: 'cpp', hpp: 'cpp', h: 'c', kt: 'kotlin', kts: 'kotlin', rs: 'rust', golang: 'go', yml: 'yaml', md: 'markdown',
  xml: 'html', svg: 'html', vue: 'html', htm: 'html', xhtml: 'html', scss: 'css', less: 'css', sass: 'css', jsonc: 'json', json5: 'json',
  postgres: 'sql', postgresql: 'sql', mysql: 'sql', sqlite: 'sql', plsql: 'sql', tsql: 'sql' }
const hlLang = (l) => { l = str(l).toLowerCase().trim(); return HL_ALIAS[l] || LANG_ALIAS[l] || l }
const words = (s) => new Set(s.split(/\s+/).filter(Boolean))
const IDENT = /[A-Za-z_$\u00C0-\uFFFF][\w$\u00C0-\uFFFF]*/y
const CALL_AFTER = /\s*\(/y
const C_COMMENT = [[/\/\/.*/y, 'comment'], [/\/\*[\s\S]*?(?:\*\/|$)/y, 'comment']]
const DQ = [/"(?:\\.|[^"\\\n])*"?/y, 'string'], SQ = [/'(?:\\.|[^'\\\n])*'?/y, 'string'], BT = [/`(?:\\[\s\S]|[^`\\])*`?/y, 'string']
const NUM = [/(?:0[xX][\da-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|(?:\d[\d_]*(?:\.[\d_]+)?|\.\d[\d_]*)(?:[eE][+-]?\d+)?)[a-zA-Z]*/y, 'number']
/** 식별자: 키워드·리터럴·내장 이름·함수 호출·(대문자로 시작하는) 타입 */
function identRule({ kw, lit = '', bi = '', types = false, ci = false }) {
  const K = words(ci ? kw.toLowerCase() : kw), L = words(ci ? lit.toLowerCase() : lit), B = words(ci ? bi.toLowerCase() : bi)
  return [IDENT, (w, text, end) => {
    const k = ci ? w.toLowerCase() : w
    if (K.has(k)) return 'keyword'
    if (L.has(k)) return 'literal'
    if (B.has(k)) return 'builtin'
    CALL_AFTER.lastIndex = end
    if (CALL_AFTER.test(text)) return 'function'
    if (types && /^[A-Z][a-z0-9]/.test(w)) return 'type'
    return null
  }]
}
const JS_KW = 'break case catch class const continue debugger default delete do else export extends finally for from function if import in instanceof let new of return static super switch this throw try typeof var void while with yield async await get set'
const JS_BI = 'console window document Math JSON Object Array String Number Boolean Promise Map Set WeakMap Date Error RegExp Symbol BigInt globalThis require module exports process Reflect Proxy Intl fetch setTimeout setInterval clearTimeout'
const C_KW = 'auto break case char const continue default do double else enum extern float for goto if inline int long register restrict return short signed sizeof static struct switch typedef union unsigned void volatile while bool _Bool'
const span = (c, s) => `<span class="tk-${c}">${escapeHtml(s)}</span>`
function htmlTagHtml(m) {
  const head = m.match(/^<\/?[A-Za-z][\w:.-]*/)[0]
  let out = span('tag', head)
  const re = /(\s+)([^\s=>/]+)(?:(\s*=\s*)("[^"]*"?|'[^']*'?|[^\s>]+))?|(\s*\/?>)|([\s\S])/g
  const rest = m.slice(head.length)
  let x
  while ((x = re.exec(rest))) {
    if (x[2] !== undefined) out += escapeHtml(x[1]) + span('attr', x[2]) + (x[3] !== undefined ? escapeHtml(x[3]) + span('string', x[4]) : '')
    else if (x[5] !== undefined) out += span('tag', x[5])
    else out += escapeHtml(x[6])
  }
  return { html: out }
}
const HL = {
  javascript: [...C_COMMENT, BT, DQ, SQ, NUM, identRule({ kw: JS_KW, lit: 'true false null undefined NaN Infinity', bi: JS_BI })],
  typescript: [...C_COMMENT, BT, DQ, SQ, [/@[\w.]+/y, 'meta'], NUM, identRule({ kw: JS_KW + ' type interface enum implements declare namespace abstract private protected public readonly keyof infer is as satisfies module override', lit: 'true false null undefined NaN Infinity', bi: JS_BI + ' string number boolean any unknown never void object bigint symbol Record Partial Readonly Pick Omit', types: true })],
  python: [[/[rRbBuUfF]{0,2}(?:"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$))/y, 'string'], [/[rRbBuUfF]{1,2}(?=["'])/y, 'string'], [/#.*/y, 'comment'], DQ, SQ, [/@[\w.]+/y, 'meta'], NUM,
    identRule({ kw: 'and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case', lit: 'True False None', bi: 'print len range str int float list dict set tuple open type isinstance super self cls enumerate zip map filter sorted sum min max abs any all input object Exception bool bytes', types: true })],
  java: [...C_COMMENT, [/"""[\s\S]*?(?:"""|$)/y, 'string'], DQ, SQ, [/@\w+/y, 'meta'], NUM, identRule({ kw: 'abstract assert break case catch class const continue default do else enum extends final finally for goto if implements import instanceof interface native new package private protected public return static strictfp super switch synchronized this throw throws transient try volatile while var record yield sealed permits boolean byte char double float int long short void', lit: 'true false null', types: true })],
  kotlin: [...C_COMMENT, [/"""[\s\S]*?(?:"""|$)/y, 'string'], DQ, SQ, [/@\w+/y, 'meta'], NUM, identRule({ kw: 'as break class continue do else for fun if in interface is object package return super this throw try typealias typeof val var when while by catch constructor init companion data sealed override open private public protected internal lateinit suspend import enum annotation inline reified out vararg', lit: 'true false null', bi: 'println print listOf mutableListOf mapOf setOf arrayOf require check', types: true })],
  c: [...C_COMMENT, [/#\s*\w+/y, 'meta', true], DQ, SQ, NUM, identRule({ kw: C_KW, lit: 'true false NULL', bi: 'printf scanf malloc free memcpy memset strlen strcpy size_t' })],
  cpp: [...C_COMMENT, [/#\s*\w+/y, 'meta', true], [/R"\(([\s\S]*?)\)"/y, 'string'], DQ, SQ, NUM, identRule({ kw: C_KW + ' class namespace template typename public private protected virtual override final new delete this using try catch throw noexcept constexpr consteval static_cast dynamic_cast reinterpret_cast const_cast friend operator explicit decltype mutable co_await co_return', lit: 'true false nullptr NULL', bi: 'std cout cin endl string vector map set unique_ptr shared_ptr make_unique make_shared size_t', types: true })],
  csharp: [...C_COMMENT, [/\$?@"(?:""|[^"])*"?/y, 'string'], [/\$"(?:\\.|[^"\\\n])*"?/y, 'string'], DQ, SQ, NUM, identRule({ kw: 'abstract as base bool break byte case catch char checked class const continue decimal default delegate do double else enum event explicit extern finally fixed float for foreach goto if implicit in int interface internal is lock long namespace new object operator out override params private protected public readonly ref return sbyte sealed short sizeof stackalloc static string struct switch this throw try typeof uint ulong unchecked unsafe ushort using virtual void volatile while var async await get set record init when where yield', lit: 'true false null', types: true })],
  go: [...C_COMMENT, BT, DQ, SQ, NUM, identRule({ kw: 'break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var', lit: 'true false nil iota', bi: 'append cap close copy delete len make new panic print println recover string int int8 int16 int32 int64 uint uint8 uint32 uint64 float32 float64 bool byte rune error any', types: true })],
  rust: [...C_COMMENT, [/r#*"[\s\S]*?"#*/y, 'string'], [/b?"(?:\\.|[^"\\])*"?/y, 'string'], [/b?'(?:\\.|[^'\\\n])'/y, 'string'], [/'[A-Za-z_]\w*/y, 'meta'], [/#!?\[[^\]\n]*\]?/y, 'meta'], NUM,
    [/[A-Za-z_]\w*!/y, 'function'], identRule({ kw: 'as async await break const continue crate dyn else enum extern fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait type unsafe use where while', lit: 'true false None Some Ok Err', bi: 'i8 i16 i32 i64 i128 isize u8 u16 u32 u64 u128 usize f32 f64 bool char str String Vec Option Result Box', types: true })],
  swift: [...C_COMMENT, [/"""[\s\S]*?(?:"""|$)/y, 'string'], DQ, [/@\w+/y, 'meta'], [/#\w+/y, 'meta'], NUM, identRule({ kw: 'associatedtype class deinit enum extension fileprivate func import init inout internal let open operator private protocol public rethrows static struct subscript typealias var break case continue default defer do else fallthrough for guard if in repeat return switch where while as catch is super self Self throw throws try async await some any mutating override final lazy weak', lit: 'true false nil', bi: 'print String Int Double Float Bool Array Dictionary Set Optional', types: true })],
  sql: [[/--.*/y, 'comment'], [/\/\*[\s\S]*?(?:\*\/|$)/y, 'comment'], [/'(?:''|[^'])*'?/y, 'string'], [/"(?:""|[^"])*"?/y, 'property'], [/`[^`]*`?/y, 'property'], NUM,
    identRule({ ci: true, kw: 'select from where insert into values update set delete create table alter drop index view join left right inner outer full cross on as and or not is in between like ilike order by group having limit offset distinct union all case when then else end primary key foreign references default exists with returning asc desc if replace trigger function procedure begin commit rollback transaction grant revoke database schema column add constraint unique check cascade over partition window', lit: 'null true false', bi: 'count sum avg min max coalesce nullif now cast concat lower upper substring substr length round date datetime int integer varchar text char boolean bigint decimal numeric serial timestamp' })],
  bash: [[/(?<=^|[\s;|&(])#.*/my, 'comment'], [/\$\{[^}\n]*\}?|\$\(|\$[A-Za-z_]\w*|\$[\d@#?*!$-]/y, 'variable'], DQ, SQ, [/(?<=\s)--?[A-Za-z][\w-]*/y, 'attr'], NUM,
    identRule({ kw: 'if then else elif fi for while until do done case esac in function return local export readonly declare unset shift break continue exit select time', lit: 'true false', bi: 'echo cd ls cat grep sed awk find mkdir rm cp mv chmod chown sudo source curl wget git npm npx node python python3 pip docker kubectl tar ssh printf read test set alias which touch head tail sort uniq xargs make' })],
  powershell: [[/<#[\s\S]*?(?:#>|$)/y, 'comment'], [/#.*/y, 'comment'], [/\$\{[^}\n]*\}?|\$[\w:?]+/y, 'variable'], [/@"[\s\S]*?(?:"@|$)/y, 'string'], [/@'[\s\S]*?(?:'@|$)/y, 'string'], DQ, [/'(?:''|[^'])*'?/y, 'string'],
    [/[A-Za-z]+-[A-Za-z]+\w*/y, 'function'], [/(?<=\s)-[A-Za-z]\w*/y, 'attr'], NUM,
    identRule({ ci: true, kw: 'begin break catch class continue data define do dynamicparam else elseif end exit filter finally for foreach from function if in param process return switch throw trap try until using var while' })],
  json: [[/"(?:\\.|[^"\\\n])*"(?=\s*:)/y, 'property'], DQ, [/-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/y, 'number'], [/\/\/.*/y, 'comment'], identRule({ kw: '', lit: 'true false null' })],
  yaml: [[/(?<=^|\s)#.*/my, 'comment'], [/---|\.\.\./y, 'meta', true], [/[ \t]*(?:-[ \t]+)?[^\s:#'"\-][^:#\n]*?(?=[ \t]*:(?:[ \t]|$))/my, 'property', true], DQ, SQ, [/[&*][\w-]+/y, 'variable'], NUM,
    identRule({ kw: '', lit: 'true false null yes no on off True False Null' })],
  markdown: [[/#{1,6}[ \t].*/y, 'keyword', true], [/```.*/y, 'meta', true], [/[ \t]*>.*/y, 'comment', true], [/[ \t]*(?:[-*+]|\d+[.)])(?=[ \t])/y, 'keyword', true],
    [/`[^`\n]+`/y, 'string'], [/\*\*[^*\n]+\*\*|__[^_\n]+__/y, 'type'], [/!?\[[^\]\n]*\]\([^)\n]*\)/y, 'function']],
  html: [[/<!--[\s\S]*?(?:-->|$)/y, 'comment'], [/<!DOCTYPE[^>]*>?/yi, 'meta'], [/<\/?[A-Za-z][\w:.-]*(?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"?|'[^']*'?|[^\s>]+))?)*\s*\/?>?/y, htmlTagHtml], [/&[#\w]+;/y, 'literal']],
  css: [[/\/\*[\s\S]*?(?:\*\/|$)/y, 'comment'], DQ, SQ, [/@[\w-]+/y, 'keyword'],
    [/[{}]/y, (m, t, e, st) => { st.d = Math.max(0, st.d + (m === '{' ? 1 : -1)); return null }],
    [/!important\b/y, 'keyword'], [/#[\w-]+/y, (m, t, e, st) => (st.d ? 'number' : 'tag')], [/\.[A-Za-z_-][\w-]*/y, (m, t, e, st) => (st.d ? null : 'type')],
    [/-?(?:\d+\.?\d*|\.\d+)(?:%|[a-zA-Z]+)?/y, 'number'], [/[\w-]+(?=\()/y, 'function'],
    [/-*[A-Za-z_][\w-]*/y, (m, t, e, st) => { if (!st.d) return 'tag'; CSS_PROP.lastIndex = e; return CSS_PROP.test(t) ? 'property' : null }]],
}
const CSS_PROP = /\s*:(?!:)/y
const atLineStart = (text, i) => { for (let k = i - 1; k >= 0; k--) { const c = text[k]; if (c === '\n') return true; if (c !== ' ' && c !== '\t') return false } return true }
function tokenize(text, rules) {
  const st = { d: 0 }
  let out = '', plain = '', i = 0
  outer: while (i < text.length) {
    for (const [re, cls, bol] of rules) {
      if (bol && !atLineStart(text, i)) continue
      re.lastIndex = i
      const m = re.exec(text)
      if (!m || !m[0].length) continue
      if (plain) { out += escapeHtml(plain); plain = '' }
      const c = typeof cls === 'function' ? cls(m[0], text, i + m[0].length, st) : cls
      out += !c ? escapeHtml(m[0]) : typeof c === 'object' ? c.html : span(c, m[0])
      i += m[0].length
      continue outer
    }
    plain += text[i++]
  }
  return out + escapeHtml(plain)
}
/** 코드 블록의 HTML. 끝이 줄바꿈이면 마지막 빈 줄이 보이게 <br>을 붙인다(readCodeText가 걷어 낸다). */
function hlHtml(text, lang) {
  text = str(text)
  const rules = HL[hlLang(lang)]
  const out = rules && text.length < 200000 ? tokenize(text, rules) : escapeHtml(text)
  return text.endsWith('\n') ? out + '<br>' : out
}
/** readCodeText와 같은 규칙으로 (node, offset)까지의 글자 수 */
function codeOffsetAt(el, node, offset) {
  const r = document.createRange()
  r.selectNodeContents(el)
  try { r.setEnd(node, offset) } catch { return 0 }
  let out = ''
  const walk = (n) => {
    for (const c of n.childNodes) {
      if (c.nodeType === 3) out += c.data
      else if (c.nodeName === 'BR') out += '\n'
      else { if (/^(DIV|P)$/.test(c.nodeName) && out && !out.endsWith('\n')) out += '\n'; walk(c) }
    }
  }
  const d = document.createElement('div')
  d.append(r.cloneContents())
  walk(d)
  return out.length
}
/** 입력 중인 코드 블록을 다시 색칠하고 캐럿·선택을 되돌린다(한글 조합 중에는 부르지 않는다). */
let composing = false
function highlightLive(el, b) {
  if (!HL[hlLang(b.lang)]) return
  const sel = getSelection()
  const has = sel.rangeCount > 0 && el.contains(sel.anchorNode) && el.contains(sel.focusNode)
  const max = str(b.text).length
  const a = has ? Math.min(max, codeOffsetAt(el, sel.anchorNode, sel.anchorOffset)) : 0
  const f = has ? Math.min(max, codeOffsetAt(el, sel.focusNode, sel.focusOffset)) : 0
  el.innerHTML = hlHtml(b.text, b.lang)
  if (has) { const [n1, o1] = pointAt(el, a), [n2, o2] = pointAt(el, f); sel.setBaseAndExtent(n1, o1, n2, o2) }
}
/**
 * 코드 블록에 글자를 넣는다(Enter · Tab · 붙여넣기). 브라우저에 맡기면 줄이 <div>로 나뉘어 줄바꿈이 잘못 읽히므로
 * 모델 글자를 직접 바꾸고 다시 그린 뒤 캐럿을 놓는다. indent: 지금 줄의 앞 공백을 새 줄에도.
 */
function codeInsert(el, b, s, { indent = false } = {}) {
  const sel = getSelection(), text = readCodeText(el), max = text.length
  let x = max, y = max
  if (sel.rangeCount && el.contains(sel.anchorNode) && el.contains(sel.focusNode)) {
    const a = Math.min(max, codeOffsetAt(el, sel.anchorNode, sel.anchorOffset)), f = Math.min(max, codeOffsetAt(el, sel.focusNode, sel.focusOffset))
    x = Math.min(a, f)
    y = Math.max(a, f)
  }
  if (indent) s += text.slice(text.lastIndexOf('\n', x - 1) + 1, x).match(/^[ \t]*/)[0]
  domEdit(el, () => {
    el.innerHTML = hlHtml(text.slice(0, x) + s + text.slice(y), b.lang)
    const [n, o] = pointAt(el, x + s.length)
    const r = document.createRange()
    r.setStart(n, o)
    r.collapse(true)
    sel.removeAllRanges()
    sel.addRange(r)
  })
  const cr = caretRect(), box = ui.scroller.getBoundingClientRect()
  if (cr && cr.bottom > box.bottom - 24) ui.scroller.scrollTop += cr.bottom - box.bottom + 48
}
const LAST_LANG_KEY = 'offidia.lastCodeLang'
const lastCodeLang = () => { const l = lsGet(LAST_LANG_KEY, ''); return LANGS.includes(l) && l !== 'plain text' ? l : '' }

