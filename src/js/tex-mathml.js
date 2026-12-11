// ---- TeX → MathML ---------------------------------------------------------------
// 외부 라이브러리 없이 쓰는 가벼운 변환기. 지원: 위·아래 첨자, \frac \binom \sqrt[n], 그리스 문자, 연산·관계·화살표 기호,
// \sum \int \lim 같은 큰 연산자(블록 수식에서는 위아래 한계), \left…\right, 강세(\hat \vec \bar …), \text \mathrm \mathbf \mathbb \mathcal,
// 행렬·경우 나누기 환경(matrix pmatrix bmatrix vmatrix cases aligned array). 모르는 명령은 빨간 글자로 그대로 보인다.
const TEX_GREEK = { alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ϵ', varepsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ', vartheta: 'ϑ', iota: 'ι', kappa: 'κ',
  lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', varpi: 'ϖ', rho: 'ρ', varrho: 'ϱ', sigma: 'σ', varsigma: 'ς', tau: 'τ', upsilon: 'υ', phi: 'ϕ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
  Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Upsilon: 'Υ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω' }
const TEX_SYM = { times: '×', cdot: '⋅', div: '÷', pm: '±', mp: '∓', ast: '∗', star: '⋆', circ: '∘', bullet: '∙', oplus: '⊕', ominus: '⊖', otimes: '⊗', odot: '⊙',
  leq: '≤', le: '≤', geq: '≥', ge: '≥', neq: '≠', ne: '≠', approx: '≈', equiv: '≡', sim: '∼', simeq: '≃', cong: '≅', propto: '∝', ll: '≪', gg: '≫', prec: '≺', succ: '≻',
  to: '→', rightarrow: '→', leftarrow: '←', gets: '←', leftrightarrow: '↔', Rightarrow: '⇒', Leftarrow: '⇐', Leftrightarrow: '⇔', implies: '⟹', iff: '⟺', mapsto: '↦',
  uparrow: '↑', downarrow: '↓', longrightarrow: '⟶', longleftarrow: '⟵',
  in: '∈', notin: '∉', ni: '∋', subset: '⊂', subseteq: '⊆', supset: '⊃', supseteq: '⊇', cup: '∪', cap: '∩', setminus: '∖', land: '∧', wedge: '∧', lor: '∨', vee: '∨', neg: '¬', lnot: '¬',
  forall: '∀', exists: '∃', nexists: '∄', perp: '⊥', parallel: '∥', mid: '∣', angle: '∠', triangle: '△', therefore: '∴', because: '∵',
  cdots: '⋯', ldots: '…', dots: '…', vdots: '⋮', ddots: '⋱', prime: '′', colon: ':',
  langle: '⟨', rangle: '⟩', lfloor: '⌊', rfloor: '⌋', lceil: '⌈', rceil: '⌉', lbrace: '{', rbrace: '}', vert: '|', Vert: '‖', backslash: '\\',
  '{': '{', '}': '}', '|': '‖', '%': '%', '$': '$', '#': '#', '&': '&', _: '_' }
const TEX_FENCE = new Set(['langle', 'rangle', 'lfloor', 'rfloor', 'lceil', 'rceil', 'lbrace', 'rbrace', 'vert', 'Vert', '{', '}', '|'])
const TEX_ID = { infty: '∞', partial: '∂', nabla: '∇', emptyset: '∅', varnothing: '∅', hbar: 'ℏ', ell: 'ℓ', Re: 'ℜ', Im: 'ℑ', aleph: 'ℵ', imath: 'ı', jmath: 'ȷ', degree: '°' }
const TEX_BIG = { sum: '∑', prod: '∏', coprod: '∐', int: '∫', iint: '∬', iiint: '∭', oint: '∮', bigcup: '⋃', bigcap: '⋂', bigoplus: '⨁', bigotimes: '⨂', bigvee: '⋁', bigwedge: '⋀' }
const TEX_FN = new Set(['sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'arcsin', 'arccos', 'arctan', 'sinh', 'cosh', 'tanh', 'log', 'ln', 'lg', 'exp', 'det', 'dim', 'ker', 'deg', 'arg', 'gcd', 'hom', 'Pr'])
const TEX_LIMFN = new Set(['lim', 'max', 'min', 'sup', 'inf', 'limsup', 'liminf', 'argmax', 'argmin'])
const TEX_ACCENT = { hat: '^', widehat: '^', bar: '¯', overline: '¯', vec: '→', overrightarrow: '→', dot: '˙', ddot: '¨', tilde: '~', widetilde: '~', check: 'ˇ', breve: '˘' }
const TEX_SPACE = { ',': '0.167em', ':': '0.222em', '>': '0.222em', ';': '0.278em', '!': '-0.167em', ' ': '0.25em', quad: '1em', qquad: '2em' }
const TEX_ENV = { matrix: ['', ''], pmatrix: ['(', ')'], bmatrix: ['[', ']'], Bmatrix: ['{', '}'], vmatrix: ['|', '|'], Vmatrix: ['‖', '‖'], cases: ['{', ''] }
const TEX_IGNORE = new Set(['displaystyle', 'textstyle', 'scriptstyle', 'scriptscriptstyle', 'limits', 'nolimits', 'nonumber', 'notag', 'hline', 'rm', 'it', 'bf'])
const TEX_SIZED = new Set(['big', 'Big', 'bigg', 'Bigg', 'bigl', 'bigr', 'Bigl', 'Bigr', 'biggl', 'biggr', 'Biggl', 'Biggr', 'bigm', 'Bigm'])
function texAlphabet(kind, s) {
  const BB = { C: 'ℂ', H: 'ℍ', N: 'ℕ', P: 'ℙ', Q: 'ℚ', R: 'ℝ', Z: 'ℤ' }, CAL = { B: 'ℬ', E: 'ℰ', F: 'ℱ', H: 'ℋ', I: 'ℐ', L: 'ℒ', M: 'ℳ', R: 'ℛ' }, FRAK = { C: 'ℭ', H: 'ℌ', I: 'ℑ', R: 'ℜ', Z: 'ℨ' }
  const [ex, up, low] = kind === 'mathbb' ? [BB, 0x1D538, 0x1D552] : kind === 'mathfrak' ? [FRAK, 0x1D504, 0x1D51E] : [CAL, 0x1D49C, 0x1D4B6]
  return Array.from(s).map((c) => ex[c] || (/[A-Z]/.test(c) ? String.fromCodePoint(up + c.charCodeAt(0) - 65) : /[a-z]/.test(c) ? String.fromCodePoint(low + c.charCodeAt(0) - 97) : c)).join('')
}
function texTokens(src) {
  const out = [], re = /\\([a-zA-Z]+|[\s\S])|(\d+(?:\.\d+)?)|(\s+)|([\s\S])/gu
  let m
  while ((m = re.exec(src))) {
    if (m[1] !== undefined) out.push({ t: 'cmd', v: m[1], raw: m[0] })
    else if (m[2] !== undefined) out.push({ t: 'num', v: m[2], raw: m[0] })
    else if (m[3] !== undefined) out.push({ t: 'sp', raw: ' ' })
    else out.push({ t: 'ch', v: m[4], raw: m[0] })
  }
  return out
}
/** TeX 원문 → MathML 문자열(<math>…</math>). display: 블록 수식이면 true. 원문은 <annotation>에 남긴다. */
function texToMathML(src, display = false) {
  src = str(src)
  const toks = texTokens(src), esc = escapeHtml, EMPTY = '<mrow></mrow>'
  let i = 0
  const peek = () => toks[i]
  const skipSp = () => { while (toks[i] && toks[i].t === 'sp') i++ }
  const isCh = (tk, c) => !!tk && tk.t === 'ch' && tk.v === c
  const isCmd = (tk, c) => !!tk && tk.t === 'cmd' && tk.v === c
  const row = (list) => (list.length === 1 ? list[0] : `<mrow>${list.join('')}</mrow>`)
  const fence = (d) => (d ? `<mo fence="true" stretchy="true">${esc(d)}</mo>` : '')
  /** stop(토큰)이 참이 되거나 끝날 때까지의 식들 */
  const seq = (stop) => {
    const out = []
    for (;;) {
      skipSp()
      const tk = peek()
      if (!tk || stop(tk)) break
      out.push(scripted())
    }
    return out
  }
  /** { … } 묶음 또는 토큰 하나 */
  const group = () => {
    skipSp()
    if (!peek()) return EMPTY
    if (!isCh(peek(), '{')) return atom()
    i++
    const list = seq((tk) => isCh(tk, '}'))
    if (isCh(peek(), '}')) i++
    return row(list)
  }
  /** { … } 안의 글자 그대로 (\text, 환경 이름) */
  const rawGroup = () => {
    skipSp()
    if (!isCh(peek(), '{')) { const tk = toks[i++]; return tk ? tk.raw : '' }
    i++
    let depth = 1, s = ''
    while (i < toks.length) {
      const tk = toks[i++]
      if (isCh(tk, '{')) depth++
      else if (isCh(tk, '}') && --depth === 0) break
      s += tk.raw
    }
    return s
  }
  const delim = () => {
    skipSp()
    const tk = toks[i++]
    if (!tk) return ''
    if (tk.t !== 'cmd') return tk.v === '.' ? '' : tk.raw
    return TEX_SYM[tk.v] !== undefined ? TEX_SYM[tk.v] : ''
  }
  /** 식 하나와 그 뒤의 첨자(_ ^ ') */
  const scripted = () => {
    skipSp()
    const head = peek()
    const base = atom()
    const cmd = head && head.t === 'cmd' ? head.v : ''
    const limits = display && ((TEX_BIG[cmd] && !/int$/.test(cmd)) || TEX_LIMFN.has(cmd)) // 블록 수식의 합·극한은 한계를 위아래에
    let sub = null, sup = null, primes = ''
    for (;;) {
      skipSp()
      const tk = peek()
      if (isCh(tk, '_') && sub == null) { i++; sub = group() }
      else if (isCh(tk, '^') && sup == null) { i++; sup = group() }
      else if (isCh(tk, "'")) { i++; primes += '′' }
      else if (isCmd(tk, 'limits') || isCmd(tk, 'nolimits')) i++
      else break
    }
    if (primes) sup = sup == null ? `<mo>${primes}</mo>` : `<mrow><mo>${primes}</mo>${sup}</mrow>`
    let out = base
    if (sub != null && sup != null) out = limits ? `<munderover>${base}${sub}${sup}</munderover>` : `<msubsup>${base}${sub}${sup}</msubsup>`
    else if (sub != null) out = limits ? `<munder>${base}${sub}</munder>` : `<msub>${base}${sub}</msub>`
    else if (sup != null) out = limits ? `<mover>${base}${sup}</mover>` : `<msup>${base}${sup}</msup>`
    return TEX_FN.has(cmd) || TEX_LIMFN.has(cmd) ? out + '<mspace width="0.167em"></mspace>' : out // 함수 이름 뒤의 좁은 틈
  }
  const atom = () => {
    skipSp()
    const tk = toks[i++]
    if (!tk) return EMPTY
    if (tk.t === 'num') return `<mn>${tk.v}</mn>`
    if (tk.t === 'cmd') return command(tk.v)
    const c = tk.v
    if (c === '{') { i--; return group() }
    if (c === '}' || c === '&') return '' // 짝 없는 괄호, 환경 밖의 칸 구분
    if (/[\p{L}]/u.test(c)) return `<mi>${esc(c)}</mi>`
    if (c === '-') return '<mo>−</mo>'
    if (c === '*') return '<mo>∗</mo>'
    if (c === '~') return '<mspace width="0.25em"></mspace>'
    if ('()[]|'.includes(c)) return `<mo stretchy="false">${c}</mo>`
    return `<mo>${esc(c)}</mo>`
  }
  const command = (n) => {
    if (TEX_GREEK[n]) return `<mi${/^[A-Z]/.test(n) ? ' mathvariant="normal"' : ''}>${TEX_GREEK[n]}</mi>`
    if (TEX_ID[n]) return `<mi mathvariant="normal">${TEX_ID[n]}</mi>`
    if (TEX_BIG[n]) return `<mo${display ? ' movablelimits="false"' : ''}>${TEX_BIG[n]}</mo>`
    if (TEX_SYM[n] !== undefined) return `<mo${TEX_FENCE.has(n) ? ' stretchy="false"' : ''}>${esc(TEX_SYM[n])}</mo>`
    if (TEX_FN.has(n) || TEX_LIMFN.has(n)) return `<mi mathvariant="normal">${n}</mi>`
    if (TEX_SPACE[n] !== undefined) return `<mspace width="${TEX_SPACE[n]}"></mspace>`
    if (TEX_ACCENT[n]) return `<mover accent="true">${group()}<mo stretchy="${/^(wide|over)/.test(n)}">${TEX_ACCENT[n]}</mo></mover>`
    if (TEX_IGNORE.has(n)) return ''
    if (TEX_SIZED.has(n)) return `<mo stretchy="false">${esc(delim())}</mo>`
    switch (n) {
      case 'frac': case 'dfrac': case 'tfrac': case 'cfrac': { const a = group(), b = group(); return `<mfrac>${a}${b}</mfrac>` }
      case 'binom': case 'dbinom': case 'tbinom': { const a = group(), b = group(); return `<mrow><mo>(</mo><mfrac linethickness="0">${a}${b}</mfrac><mo>)</mo></mrow>` }
      case 'sqrt': {
        skipSp()
        if (!isCh(peek(), '[')) return `<msqrt>${group()}</msqrt>`
        i++
        const idx = row(seq((tk) => isCh(tk, ']')))
        if (isCh(peek(), ']')) i++
        return `<mroot>${group()}${idx}</mroot>`
      }
      case 'underline': return `<munder>${group()}<mo stretchy="true">_</mo></munder>`
      case 'overbrace': return `<mover>${group()}<mo stretchy="true">⏞</mo></mover>`
      case 'underbrace': return `<munder>${group()}<mo stretchy="true">⏟</mo></munder>`
      case 'overset': case 'stackrel': { const a = group(), b = group(); return `<mover>${b}${a}</mover>` }
      case 'underset': { const a = group(), b = group(); return `<munder>${b}${a}</munder>` }
      case 'text': case 'textrm': case 'textnormal': case 'mbox': case 'textit': return `<mtext>${esc(rawGroup())}</mtext>`
      case 'textbf': return `<mtext style="font-weight:bold">${esc(rawGroup())}</mtext>`
      case 'mathrm': case 'operatorname': case 'mathsf': case 'mathtt': return `<mi mathvariant="normal">${esc(rawGroup().trim())}</mi>` + (n === 'operatorname' ? '<mspace width="0.167em"></mspace>' : '')
      case 'mathbf': case 'boldsymbol': case 'bm': case 'pmb': return `<mrow style="font-weight:bold">${group()}</mrow>`
      case 'mathit': case 'mathnormal': return group()
      case 'mathbb': case 'mathcal': case 'mathfrak': case 'mathscr': return `<mi mathvariant="normal">${esc(texAlphabet(n, rawGroup().trim()))}</mi>`
      case 'left': {
        const open = delim(), list = seq((tk) => isCmd(tk, 'right'))
        let close = ''
        if (isCmd(peek(), 'right')) { i++; close = delim() }
        return `<mrow>${fence(open)}${list.join('')}${fence(close)}</mrow>`
      }
      case 'right': delim(); return ''
      case 'middle': return `<mo stretchy="true">${esc(delim())}</mo>`
      case 'not': return atom().replace(/<\/(mo|mi)>$/, '̸</$1>')
      case 'pmod': return `<mrow><mo>(</mo><mi mathvariant="normal">mod</mi><mspace width="0.3em"></mspace>${group()}<mo>)</mo></mrow>`
      case 'bmod': case 'mod': return '<mo>mod</mo>'
      case 'begin': return environment()
      case 'end': rawGroup(); return ''
      case '\\': return '<mspace linebreak="newline"></mspace>'
    }
    return `<mtext class="tex-err">\\${esc(n)}</mtext>`
  }
  /** \begin{이름} … \end{이름}: 행은 \\, 칸은 & */
  const environment = () => {
    const name = rawGroup().trim().replace(/\*$/, '')
    const [open, close] = TEX_ENV[name] || ['', '']
    skipSp()
    if (name === 'array' && isCh(peek(), '{')) rawGroup() // 열 정렬 지정은 무시
    const rows = [[]]
    let cell = []
    const endCell = () => { rows[rows.length - 1].push(cell.length ? row(cell) : EMPTY); cell = [] }
    for (;;) {
      skipSp()
      const tk = peek()
      if (!tk) break
      if (isCmd(tk, 'end')) { i++; rawGroup(); break }
      if (isCh(tk, '&')) { i++; endCell(); continue }
      if (isCmd(tk, '\\')) { i++; endCell(); rows.push([]); continue }
      cell.push(scripted())
    }
    endCell()
    if (rows.length > 1 && rows[rows.length - 1].every((c) => c === EMPTY)) rows.pop() // 마지막 \\ 뒤의 빈 행
    const align = /^(align|aligned|split|eqnarray)$/.test(name)
    const cellAlign = (k) => (align ? ` style="text-align:${k % 2 ? 'left' : 'right'}${k % 2 ? ';padding-left:0' : ';padding-right:0'}"` : name === 'cases' ? ' style="text-align:left"' : '')
    const table = `<mtable>${rows.map((r) => `<mtr>${r.map((c, k) => `<mtd${cellAlign(k)}>${c}</mtd>`).join('')}</mtr>`).join('')}</mtable>`
    return open || close ? `<mrow>${fence(open)}${table}${fence(close)}</mrow>` : table
  }
  const body = seq(() => false).join('')
  return `<math xmlns="http://www.w3.org/1998/Math/MathML" display="${display ? 'block' : 'inline'}"><semantics><mrow>${body}</mrow><annotation encoding="application/x-tex">${esc(src)}</annotation></semantics></math>`
}

