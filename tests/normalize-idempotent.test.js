// 정규화 멱등: 여러 블록·데이터베이스가 든 문서를 loadDoc → doc → loadDoc → doc, serialize 왕복(타임스탬프와 버전 기록은 빼고 비교)
const { open } = require('./lib/core-env')
const fix = require('./lib/doc-trash-relations')
const X = fix.pages.find((p) => p.id === 'X')
X.blocks.push(
  { id: 'q1', type: 'callout', html: 'call <b>out</b>', icon: '🔥', color: 'red' },
  { id: 'q2', type: 'toggle', html: 'tg', open: true }, { id: 'q3', type: 'todo', html: 'td', checked: true, indent: 1 },
  { id: 'q4', type: 'mermaid', text: 'graph TD\nA-->B' }, { id: 'q5', type: 'toc' }, { id: 'q6', type: 'breadcrumb' },
  { id: 'q7', type: 'bookmark', src: 'https://example.com', title: 'Ex', desc: 'd' }, { id: 'q8', type: 'video', src: 'https://youtu.be/abc' },
  { id: 'q9', type: 'embed', src: 'https://example.com/e' }, { id: 'q10', type: 'file', src: 'asset:a1', name: 'f.png' },
  { id: 'q11', type: 'p', html: 'a <span data-tex="x_1">x_1</span> <mark>m</mark> <u>u</u> <span data-color="red">r</span> <span data-comment="t1">c</span> &amp; &lt; "q"' },
  { id: 'q12', type: 'image', src: 'https://example.com/a.png', caption: 'cap', width: 50, align: 'right' },
  { id: 'q13', type: 'divider' }, { id: 'q14', type: 'quote', html: 'q<br>r' }, { id: 'q15', type: 'number', html: 'n' },
  { id: 'q16', type: 'h1', html: 'H', toggle: true, open: true })
X.comments = [{ id: 't1', inline: true, block: 'q11', items: [{ id: 'c1', text: 'hi', at: '2026-01-01T00:00:00.000Z' }] }]
X.cover = 'linear-gradient(90deg,#f00,#00f)'; X.font = 'serif'; X.small = true; X.wide = true; X.locked = false
;(async () => {
  const { page, ok, done } = await open()
  const r = await page.evaluate((fix) => {
    const strip = (s) => JSON.stringify(JSON.parse(s), (k, v) => (k === 'updated' || k === 'modified' || k === 'history' ? undefined : v))
    const diff = (a, b) => { const A = JSON.parse(a), B = JSON.parse(b), out = []; const walk = (x, y, p) => { if (JSON.stringify(x) === JSON.stringify(y)) return; if (x && y && typeof x === 'object' && typeof y === 'object') { for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) walk(x[k], y[k], p + '/' + ((x[k] && x[k].id) || k)) } else out.push(p + ' :: ' + JSON.stringify(x) + ' -> ' + JSON.stringify(y)) }; walk(A, B, ''); return out.slice(0, 40) }
    const ok0 = window.offidia.loadDoc(fix)
    const d1 = strip(JSON.stringify(window.offidia.doc()))
    const ok1 = window.offidia.loadDoc(JSON.parse(d1))
    const d2 = strip(JSON.stringify(window.offidia.doc()))
    const t1 = strip(window.offidia.docText())
    const html = window.offidia.serialize()
    const m = html.indexOf(' id="offidia-doc"'), s = html.indexOf('>', m) + 1, e = html.indexOf('</scr' + 'ipt>', s)
    const ok2 = window.offidia.loadDoc(html.slice(s, e))
    const t2 = strip(window.offidia.docText())
    const d3 = strip(JSON.stringify(window.offidia.doc()))
    return { ok0, ok1, ok2, same12: d1 === d2, diff12: d1 === d2 ? [] : diff(d1, d2), sameT: t1 === t2, diffT: d2 === d3 ? [] : diff(d2, d3) }
  }, fix)
  ok(r.ok0 && r.ok1 && r.ok2, 'loads')
  ok(r.same12, 'normalize idempotent (doc→loadDoc→doc)', r.diff12)
  ok(r.sameT, 'serialize → loadDoc → docText identical', r.diffT)
  await done()
})()
