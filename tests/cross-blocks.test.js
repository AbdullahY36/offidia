// 머지 교차 점검(블록 쪽): ab1의 새 블록(표·다단·토글 제목·목차·이동 경로·수식) × main(댓글·블록 링크·옮기기·동기화·버튼·잠금·옆 창·검색·내보내기·가져오기·단축키)
const H = require('./lib/harness'), { chromium, ok } = H
H.prep({'test-ev.html':'empty+hook'})
const fs = require('fs'), path = require('path'), os = require('os')
const C = '2026-01-01T00:00:00.000Z'
const V = (id, type, extra = {}) => ({ id, name: id, type, sorts: [], filters: [], hidden: [], widths: {}, ...extra })
const DOC = { format: 'offidia/notes', version: 1, docId: 'm6', title: 'X', home: 'home', pages: [
  { id: 'home', title: '홈', parent: null,
    comments: [{ id: 'cmT', block: 'tb', inline: true, quote: 'zebra', items: [{ id: 'ci1', text: 'cell comment', created: C }] }, { id: 'cmK', block: 'ck1', items: [{ id: 'ci2', text: 'in column', created: C }] }],
    blocks: [
      { id: 'bc', type: 'breadcrumb' },
      { id: 'toc', type: 'toc' },
      { id: 'h1', type: 'h1', html: '첫 제목', toggle: true },
      { id: 'h1k', type: 'p', html: 'hidden kid kiwi', indent: 1 },
      { id: 'tb', type: 'table', hrow: true, rows: [['이름', '값'], ['<span data-comment="cmT">zebra</span> cell', '<a href="#p/other" data-page="other">다른 곳</a> <span data-tex="x^2">x^2</span>'], ['<a href="#p/other/b/o1" data-page="other" data-block="o1">o</a>', 'plain']] },
      { id: 'cs', type: 'columns' },
      { id: 'c1', type: 'column', indent: 1 },
      { id: 'ck1', type: 'p', html: 'left col', indent: 2 },
      { id: 'ck2', type: 'bookmark', url: 'https://example.com/x', title: 'BM', indent: 2 },
      { id: 'c2', type: 'column', indent: 1 },
      { id: 'ck3', type: 'h2', html: '오른쪽 제목', indent: 2 },
      { id: 'ck4', type: 'todo', html: 'right todo', indent: 2 },
      { id: 'eq', type: 'equation', tex: '\\frac{a}{b}' },
      { id: 's1', type: 'synced', sync: 'g1', orig: true },
      { id: 'scs', type: 'columns', indent: 1 },
      { id: 'sc1', type: 'column', indent: 2 },
      { id: 'sk1', type: 'p', html: 'sync left', indent: 3 },
      { id: 'sc2', type: 'column', indent: 2 },
      { id: 'sk2', type: 'table', rows: [['s-a', 's-b']], indent: 3 },
      { id: 'st', type: 'p', html: 'sync tail', indent: 1 },
      { id: 's2', type: 'synced', sync: 'g1' },
      { id: 'btn', type: 'button', label: '넣기', icon: '', actions: [{ type: 'insert', where: 'below', blocks: [{ id: 'tpl1', type: 'table', rows: [['t1', 't2']] }, { id: 'tpl2', type: 'equation', tex: 'e=mc^2' }] }] },
      { id: 'pz', type: 'p', html: 'last para' },
      { id: 'dbb', type: 'database', db: 'db1' },
    ] },
  { id: 'other', title: '다른 곳', parent: null, blocks: [{ id: 'o1', type: 'p', html: 'other text' }, { id: 's3', type: 'synced', sync: 'g1' }] },
  { id: 'lockp', title: '잠금', parent: null, locked: true, blocks: [{ id: 'lt', type: 'table', rows: [['L1', 'L2']] }, { id: 'lp', type: 'p', html: 'math <span data-tex="y">y</span>' }, { id: 'lh', type: 'h2', html: '잠긴 토글', toggle: true }, { id: 'lhk', type: 'p', html: 'locked kid', indent: 1 }, { id: 'ltoc', type: 'toc' }] },
  { id: 'db1', title: 'DB', parent: 'home', blocks: [], db: { props: [{ id: 'title', name: '이름', type: 'title' }], views: [V('v1', 'table')] } },
  { id: 'r1', title: '행1', parent: 'db1', props: {}, blocks: [{ id: 'rt', type: 'table', rows: [['peekcell', 'b']] }, { id: 'rcs', type: 'columns' }, { id: 'rc1', type: 'column', indent: 1 }, { id: 'rk1', type: 'p', html: 'peek left', indent: 2 }, { id: 'rc2', type: 'column', indent: 1 }, { id: 'rk2', type: 'equation', tex: 'z', indent: 2 }] },
] }
;(async () => {
  const br = await chromium.launch()
  const ctx = await br.newContext({ viewport: { width: 1500, height: 1000 } })
  await ctx.addInitScript(() => { delete window.showOpenFilePicker; try { delete Window.prototype.showOpenFilePicker } catch {} })
  const page = await ctx.newPage(); page.setDefaultTimeout(6000)
  const errs = []
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message + ' @ ' + (e.stack || '').split('\n').slice(1, 4).join(' | ')))
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR|favicon|CORS/i.test(m.text())) errs.push('console: ' + m.text()) })
  await page.goto('file:///' + path.join(H.dir, 'test-ev.html').replace(/\\/g, '/'))
  const ev = (f, a) => page.evaluate(f, a)
  const E = (s) => page.evaluate((x) => window.__ev(x), s)
  const w = (ms = 200) => page.waitForTimeout(ms)
  const doc = () => ev(() => offidia.doc())
  const pg = async (id) => (await doc()).pages.find((p) => p.id === id)
  const goTo = async (id) => { await ev((i) => { location.hash = '#p/' + i }, id); await w(300) }
  try {
    ok(await ev((d) => offidia.loadDoc(JSON.stringify(d)), DOC), 'loadDoc')
    await ev(() => offidia.setMode('edit')); await w()
    await goTo('home')
    // ---- 1. 그리기
    const shape = await ev(() => ({ rows: document.querySelectorAll('.blocks .blk, #blocks .blk').length, tbl: !!document.querySelector('.blk[data-id="tb"] table'), cols: document.querySelectorAll('.blk[data-id="cs"] > .cols > .col').length,
      bm: !!document.querySelector('.blk[data-id="cs"] .col .blk[data-id="ck2"]'), eq: !!document.querySelector('.blk[data-id="eq"] math'), imath: !!document.querySelector('.blk[data-id="tb"] .imath math'), toc: document.querySelectorAll('.blk[data-id="toc"] .toc-i').length,
      crumb: !!document.querySelector('.blk[data-id="bc"] .bcrumb'), tgl: document.querySelector('.blk[data-id="h1"]').hasAttribute('data-toggle'), hiddenKid: !document.querySelector('.blk[data-id="h1k"]') }))
    ok(shape.tbl && shape.cols === 2 && shape.bm && shape.eq && shape.imath && shape.toc >= 2 && shape.crumb && shape.tgl && shape.hiddenKid, 'render: table·columns(bookmark inside)·equation·inline math·toc·breadcrumb·toggle heading(closed hides kid)', shape)
    const ed = await ev(() => ({ ce: document.querySelector('[data-edit="tb:c:0:0"]').isContentEditable, handles: document.querySelectorAll('.blk[data-id="tb"] .tbl-h').length, rz: document.querySelectorAll('.blk[data-id="cs"] .col-rz').length }))
    ok(ed.ce && ed.handles > 0 && ed.rz > 0, 'edit mode: table cell editable, table handles + column resizer present', ed)
    // 표 칸의 멘션·블록 링크·댓글 표시·수식이 정화를 통과
    const tb = (await pg('home')).blocks.find((b) => b.id === 'tb')
    ok(tb.rows[1][0].includes('data-comment="cmT"') && tb.rows[1][1].includes('data-page="other"') && tb.rows[1][1].includes('data-tex="x^2"') && tb.rows[2][0].includes('data-block="o1"'), 'sanitize: comment mark · mention · block link · tex survive in table cells', tb.rows)
    ok(await E(`sanitizeInline('<span data-comment="c1">a <span data-tex="q">junk</span> <a href="#p/other" data-page="other">x</a></span><span data-tex="">e</span>')`) === '<span data-comment="c1">a <span data-tex="q">q</span> <a href="#p/other" data-page="other">x</a></span>', 'cleanTree: nested comment/tex/mention', await E(`sanitizeInline('<span data-comment="c1">a <span data-tex="q">junk</span> <a href="#p/other" data-page="other">x</a></span><span data-tex="">e</span>')`))
    // ---- 2. 댓글: 표 칸의 글 일부 댓글이 변경 뒤에도 남는다, 다단 안 블록의 말풍선
    await page.click('[data-edit="pz"]'); await page.keyboard.type(' x'); await w(1200)
    let home = await pg('home')
    ok((home.comments || []).some((t) => t.id === 'cmT') && home.blocks.find((b) => b.id === 'tb').rows[1][0].includes('data-comment="cmT"'), 'cmPrune keeps inline thread whose mark lives in a table cell', home.comments)
    ok(await ev(() => !!document.querySelector('.blk[data-id="ck1"] .cm-badge')), 'comment badge on a block inside a column')
    ok(await ev(() => { const s = document.querySelector('.blk[data-id="tb"] span[data-comment="cmT"]'); s.click(); return !!document.querySelector('.cm-pop') }), 'click comment mark in cell opens thread')
    await page.keyboard.press('Escape'); await w(100)
    ok((await E(`backlinksOf('other').map((p) => p.id).join()`)).includes('home'), 'backlinks see mention inside table cell', await E(`backlinksOf('other').map((p) => p.id).join()`))
    // 표 칸에서 글 일부 댓글 새로 달기
    await ev(() => { const el = document.querySelector('[data-edit="tb:c:2:1"]'); const r = document.createRange(); r.selectNodeContents(el); const s = getSelection(); s.removeAllRanges(); s.addRange(r) })
    await E('cmStartInline()'); await w(150)
    const hasComposer = await ev(() => !!document.querySelector('.cm-pop .cm-input'))
    if (hasComposer) { await page.fill('.cm-pop .cm-input', 'new cell comment'); await page.keyboard.press('Enter'); await w(300) }
    home = await pg('home')
    const nt = (home.comments || []).find((t) => t.items.some((c) => c.text === 'new cell comment'))
    ok(hasComposer && nt && nt.inline && home.blocks.find((b) => b.id === 'tb').rows[2][1].includes(`data-comment="${nt.id}"`), 'new inline comment inside a table cell', [hasComposer, nt, home.blocks.find((b) => b.id === 'tb').rows[2]])
    await page.keyboard.press('Escape'); await w(100)
    // ---- 3. 동기화 블록 안의 다단·표
    const grp = await ev(() => ({ head: document.querySelector('.blk[data-id="s1"]').classList.contains('grp-head'), colsIn: document.querySelector('.blk[data-id="scs"]').classList.contains('grp-in'), nested: !!document.querySelector('.blk[data-id="sk1"].grp-in'), last: document.querySelector('.blk[data-id="st"]').classList.contains('grp-last'),
      copyKids: [...document.querySelectorAll('.blk')].filter((r) => r.dataset.id.endsWith('@s2')).length, copyCols: document.querySelectorAll('.blk[data-id="scs@s2"] > .cols > .col').length }))
    ok(grp.head && grp.colsIn && !grp.nested && grp.last && grp.copyKids >= 4 && grp.copyCols === 2, 'synced group frame with columns inside (frame on columns row only) + copy on same page renders columns', grp)
    await page.click('[data-edit="sk1"]'); await page.keyboard.press('End'); await page.keyboard.type('ZZ'); await w(900)
    const cp = await ev(() => ({ same: (document.querySelector('[data-edit="sk1@s2"]') || {}).textContent, cols: document.querySelectorAll('.blk[data-id="scs@s2"] > .cols > .col').length, tbl: !!document.querySelector('.blk[data-id="sk2@s2"] table'), focus: document.activeElement && document.activeElement.dataset.edit }))
    const oth = (await pg('other')).blocks
    ok(cp.same === 'sync leftZZ' && cp.cols === 2 && cp.tbl && cp.focus === 'sk1' && oth.some((b) => b.html === 'sync leftZZ') && oth.filter((b) => b.type === 'column').length === 2, 'typing in synced original (inside column) repaints same-page copy incl. columns/table, other page copy follows', [cp, oth.map((b) => b.type)])
    // 사본의 표 칸을 고치면 원본도 따라온다
    await page.click('[data-edit="sk2@s2:c:0:1"]'); await page.keyboard.press('End'); await page.keyboard.type('Q'); await w(900)
    ok((await pg('home')).blocks.find((b) => b.id === 'sk2').rows[0][1] === 's-bQ', 'editing table cell in a synced copy updates the original', (await pg('home')).blocks.find((b) => b.id === 'sk2'))
    // ---- 4. 버튼 블록: 템플릿(표·수식) 삽입
    await page.click('.blk[data-id="btn"] .ubtn'); await w(400)
    home = await pg('home')
    const bi = home.blocks.findIndex((b) => b.id === 'btn')
    ok(home.blocks[bi + 1].type === 'table' && home.blocks[bi + 1].rows[0][0] === 't1' && home.blocks[bi + 2].type === 'equation' && await ev(() => document.querySelectorAll('.blk[data-type=equation] math').length >= 2), 'button template inserts table + equation', home.blocks.slice(bi, bi + 3))
    await page.keyboard.press('Control+z'); await w(300)
    ok((await pg('home')).blocks[bi + 1].type !== 'table', 'undo button insert')
    // ---- 5. 토글 제목: jumpToBlock이 펼친다, Ctrl+Alt+T, Ctrl+Enter
    ok(await E(`jumpToBlock('h1k')`) && await ev(() => !!document.querySelector('.blk[data-id="h1k"]')), 'jumpToBlock opens closed toggle heading')
    await page.click('[data-edit="pz"]'); await page.keyboard.press('Control+Alt+t'); await w(300)
    const t1 = (await pg('home')).blocks.find((b) => b.id === 'h1').open
    await page.keyboard.press('Control+Alt+t'); await w(300)
    const t2 = (await pg('home')).blocks.find((b) => b.id === 'h1').open
    ok(!!t1 !== !!t2, 'Ctrl+Alt+T toggles toggle headings too', [t1, t2])
    // Ctrl+/ 블록 명령에 토글 제목 전환
    await page.click('[data-edit="pz"]'); await page.keyboard.press('Control+/'); await w(200)
    await page.keyboard.type('토글 제목 2'); await w(200)
    const cmdItems = await ev(() => [...document.querySelectorAll('.menu .mi, .menu [role=menuitem], .menu .item')].map((x) => x.textContent))
    await page.keyboard.press('Enter'); await w(300)
    const pz = (await pg('home')).blocks.find((b) => b.id === 'pz')
    ok(pz.type === 'h2' && pz.toggle === true, 'Ctrl+/ → 토글 제목 2 turns block into toggle heading', [cmdItems, pz])
    await page.keyboard.press('Control+z'); await w(300)
    // Ctrl+Shift+E: 인라인 수식
    await page.click('[data-edit="pz"]')
    await ev(() => { const el = document.querySelector('[data-edit="pz"]'); const r = document.createRange(); r.selectNodeContents(el); const s = getSelection(); s.removeAllRanges(); s.addRange(r) })
    await page.keyboard.press('Control+Shift+E'); await w(300)
    const texPop = await ev(() => !!document.querySelector('.texpop') || !!document.querySelector('.blk[data-id="pz"] .imath'))
    await page.keyboard.press('Escape'); await w(200)
    const pzm = (await pg('home')).blocks.find((b) => b.id === 'pz').html
    ok(texPop && pzm.includes('data-tex='), 'Ctrl+Shift+E turns selection into inline math (no clash with global shortcuts)', pzm)
    await page.keyboard.press('Control+z'); await w(200)
    // 단축키 도움말
    await page.keyboard.press('Control+Shift+/'); await w(300)
    ok(await ev(() => { const t = (document.querySelector('.keys') || {}).textContent || ''; return t.includes('Ctrl+Shift+E') && t.includes('토글(목록·제목)') }), 'shortcut help lists inline math + toggle heading')
    await page.keyboard.press('Escape'); await w(200)
    // ---- 6. 슬래시 메뉴: 구획과 양쪽 항목
    await page.click('[data-edit="pz"]'); await page.keyboard.press('End'); await page.keyboard.press('Enter'); await page.keyboard.type('/'); await w(300)
    const sl = await ev(() => document.querySelector('.menu') ? document.querySelector('.menu').innerText : '')
    ok(['기본 블록', '미디어', '고급 블록', '데이터베이스', '웹 북마크', '버튼', '동기화 블록', '토글 제목 1', '표', '2열', '목차', '이동 경로', '블록 수식', '타임라인 보기', '링크된 데이터베이스 보기'].every((x) => sl.includes(x)), 'slash menu: sections + items from both sides', sl.replace(/\n+/g, ' | ').slice(0, 1200))
    await page.keyboard.type('표'); await w(200); await page.keyboard.press('Escape'); await w(100)
    await page.keyboard.press('Control+z'); await page.keyboard.press('Control+z'); await w(300)
    // ---- 7. 블록 옮기기(다른 페이지로): 열 안의 블록, 다단 전체 / 페이지로 전환
    await E(`(() => { const b = curPage().blocks, i = b.findIndex((x) => x.id === 'ck4'); moveBlocksToPage([[i, i + 1]], 'other') })()`); await w(300)
    home = await pg('home'); let other = await pg('other')
    ok(other.blocks.some((b) => b.id === 'ck4' && !b.indent) && home.blocks.filter((b) => b.type === 'column' && ['c1', 'c2'].includes(b.id)).length === 2 && !!home.blocks.find((b) => b.id === 'ck3'), 'move a block out of a column to another page', [home.blocks.map((b) => b.id + ':' + b.type), other.blocks.map((b) => b.id)])
    await E(`(() => { const b = curPage().blocks, i = b.findIndex((x) => x.id === 'cs'); moveBlocksToPage([[i, subtreeEnd(b, i)]], 'other') })()`); await w(300)
    home = await pg('home'); other = await pg('other')
    const oc = other.blocks.filter((b) => b.type === 'column')
    ok(!home.blocks.some((b) => b.id === 'cs') && other.blocks.some((b) => b.id === 'cs') && oc.length >= 2 && (other.comments || []).some((t) => t.id === 'cmK') && !(home.comments || []).some((t) => t.id === 'cmK'), 'move whole columns block to another page (structure + block comment follow)', [other.blocks.map((b) => b.id + ':' + (b.indent || 0)), other.comments, home.comments])
    await page.keyboard.press('Control+z'); await w(200); await page.keyboard.press('Control+z'); await w(300)
    ok((await pg('home')).blocks.some((b) => b.id === 'ck4') , 'undo moves')
    // 열 하나만 남기고 옮기면(다른 페이지에 홀로 간 열) 양쪽 모두 구조가 바로잡힌다
    await E(`(() => { const b = curPage().blocks, i = b.findIndex((x) => x.id === 'c2'); moveBlocksToPage([[i, subtreeEnd(b, i)]], 'other') })()`); await w(300)
    home = await pg('home'); other = await pg('other')
    ok(!home.blocks.some((b) => b.type === 'columns' && b.id === 'cs') && !other.blocks.some((b) => b.id === 'c2') && other.blocks.some((b) => b.id === 'ck3'), 'moving one of two columns away: both pages are tidied (no lone column)', [home.blocks.map((b) => b.id + ':' + b.type), other.blocks.map((b) => b.id + ':' + b.type)])
    await page.keyboard.press('Control+z'); await w(300)
    // 토글 제목을 페이지로 전환: 자식(숨은 블록)이 그 페이지의 본문
    await E(`blocksToPage(['h1'])`); await w(300)
    home = await pg('home')
    const hb = home.blocks.find((b) => b.id === 'h1'), np = (await doc()).pages.find((p) => p.id === hb.page)
    ok(hb.type === 'page' && !('toggle' in hb) && np && np.title === '첫 제목' && np.blocks.some((b) => b.id === 'h1k'), 'toggle heading → page (kids become body)', [hb, np && np.blocks])
    await page.keyboard.press('Control+z'); await w(300)
    // ---- 8. 검색·단어 수
    ok((await E(`blockPlain(blockById('tb'))`)).includes('zebra') && (await E(`blockPlain(blockById('eq'))`)).includes('frac'), 'blockPlain: table cells + equation tex', await E(`blockPlain(blockById('tb'))`))
    await page.keyboard.press('Control+p'); await w(300)
    await page.keyboard.type('zebra'); await w(500)
    const sr = await ev(() => (document.querySelector('.results') || {}).innerText || '')
    await page.keyboard.press('Escape'); await w(200)
    ok(sr.includes('zebra'), 'search finds text in a table cell', sr.slice(0, 300))
    await page.keyboard.press('Control+p'); await w(300)
    await page.keyboard.type('frac'); await w(500)
    const sr2 = await ev(() => (document.querySelector('.results') || {}).innerText || '')
    await page.keyboard.press('Escape'); await w(200)
    ok(sr2.includes('frac'), 'search finds equation TeX', sr2.slice(0, 300))
    // ---- 9. Markdown/HTML 변환
    const md1 = await E(`JSON.stringify(mdToBlocks('| a | b |\\n|---|---|\\n| 1 | $x^2$ |\\n\\n$$\\n\\\\frac{1}{2}\\n$$\\n\\n|  |  |\\n|---|---|\\n| p | q |\\n\\ntext $a+b$ and $5 or $6', { join: true }).map((b) => ({ t: b.type, rows: b.rows, hrow: b.hrow, tex: b.tex, html: b.html })))`)
    const m1 = JSON.parse(md1)
    ok(m1[0].t === 'table' && m1[0].hrow && m1[0].rows[1][1].includes('data-tex="x^2"') && m1[1].t === 'equation' && m1[1].tex === '\\frac{1}{2}' && m1[2].t === 'table' && !m1[2].hrow && m1[2].rows.length === 1 && m1[3].html.includes('data-tex="a+b"') && m1[3].html.includes('$5 or $6'), 'mdToBlocks(import): pipe table → table block, $$ → equation, $…$ → inline math, headless table, currency untouched', m1)
    const h1 = JSON.parse(await E(`JSON.stringify(htmlToBlocks('<table><tr><th>h</th><th>i</th></tr><tr><td>1</td><td><b>2</b></td></tr></table>').map((b) => ({ t: b.type, rows: b.rows, hrow: b.hrow })))`))
    ok(h1.length === 1 && h1[0].t === 'table' && h1[0].hrow && h1[0].rows[1][1] === '<b>2</b>', 'htmlToBlocks: <table> → table block', h1)
    const mdOut = await E(`blocksToMarkdown(curPage().blocks)`)
    ok(mdOut.includes('| 이름 | 값 |') && mdOut.includes('$$') && mdOut.includes('$x^2$') && mdOut.includes('left col') && mdOut.includes('sync left') && !mdOut.includes('undefined'), 'blocksToMarkdown: table, equation, inline math, column content, synced content', mdOut.slice(0, 700))
    const htOut = await E(`blocksToHtml(curPage().blocks)`)
    ok(htOut.includes('<table>') && htOut.includes('<math') && htOut.includes('left col') && !htOut.includes('undefined'), 'blocksToHtml', htOut.slice(0, 400))
    const xh = await E(`exportBlocksHtml(curPage().blocks, { images: true, link: () => null, page: curPage() })`)
    ok(xh.includes('class="simple-table"') && xh.includes('class="column-list"') && (xh.match(/class="column"/g) || []).length >= 2 && xh.includes('<details class="toggle-heading"') && xh.includes('class="table_of_contents"') && xh.includes('href="#b-ck3"') && xh.includes('id="b-ck3"') && xh.includes('class="equation"') && xh.includes('<math') && xh.includes('class="imath"') && xh.includes('xcrumb-block') && !xh.includes('undefined'), 'exportBlocksHtml: simple table, columns layout, toggle heading, toc anchors, equation + inline MathML, breadcrumb', xh.slice(0, 1500))
    const css = await E(`exportCss()`)
    ok(css.includes('.column-list') && css.includes('simple-table') && css.includes('.equation'), 'export CSS covers new blocks')
    const exFiles = await E(`JSON.stringify(exportBuild({ format: 'md', scope: 'page', images: true, csv: false }).map((f) => [f.name, typeof f.data === 'string' ? f.data.slice(0, 2000) : 'bin']))`)
    ok(exFiles.includes('| 이름 | 값 |') && exFiles.includes('홈') , 'export build (md) includes table', exFiles.slice(0, 500))
    // ---- 10. 가져오기: 표 칸 안 멘션·블록 링크 id 재매핑, 다단 구조 유지
    const imp = JSON.parse(await E(`JSON.stringify(importMergeDoc(normalizeDoc({ format: 'offidia/notes', version: 1, pages: [
      { id: 'home', title: '겹침', parent: null, blocks: [{ id: 'tb', type: 'table', rows: [['<a href="#p/home" data-page="home">me</a>', '<a href="#p/home/b/ck1" data-page="home" data-block="ck1">blk</a>']] }, { id: 'cs', type: 'columns' }, { id: 'c1', type: 'column', indent: 1 }, { id: 'ck1', type: 'p', html: 'L', indent: 2 }, { id: 'c2', type: 'column', indent: 1 }, { id: 'zz9', type: 'p', html: 'R', indent: 2 }] }] }), null))`))
    const ip = imp[0], it = ip.blocks[0]
    const nck = ip.blocks.find((b) => b.html === 'L')
    ok(ip.id !== 'home' && it.id !== 'tb' && it.rows[0][0].includes(`data-page="${ip.id}"`) && it.rows[0][1].includes(`#p/${ip.id}/b/${nck.id}`) && nck.id !== 'ck1' && ip.blocks.map((b) => b.type).join() === 'table,columns,column,p,column,p' && ip.blocks.map((b) => b.indent || 0).join() === '0,0,1,2,1,2', 'importMergeDoc: ids remapped inside table cells, columns structure kept', ip.blocks)
    // ---- 11. 직렬화 왕복
    const rt = await ev(() => { const a = offidia.serialize(); const before = JSON.stringify(offidia.doc().pages); offidia.loadDoc(a); return before === JSON.stringify(offidia.doc().pages) })
    ok(rt, 'serialize → loadDoc roundtrip identical')
    await ev(() => offidia.setMode('edit')); await goTo('home')
    // ---- 12. 옆 창(peek) 안의 표·다단·수식
    await page.hover('.db[data-db="db1"] .db-tr[data-row="r1"] .db-td.title'); await page.click('.db[data-db="db1"] .db-tr[data-row="r1"] .db-open'); await w(400)
    const pk = await ev(() => ({ peek: !!document.querySelector('.peek'), tbl: !!document.querySelector('.peek .blk[data-id="rt"] table'), cols: document.querySelectorAll('.peek .blk[data-id="rcs"] > .cols > .col').length, eq: !!document.querySelector('.peek .blk[data-id="rk2"] math'), hostTbl: !!document.querySelector('.peek-host .blk[data-id="tb"] table'), hostEditable: !!document.querySelector('.peek-host [contenteditable="true"]') }))
    ok(pk.peek && pk.tbl && pk.cols === 2 && pk.eq && pk.hostTbl, 'peek renders table/columns/equation; host keeps its own', pk)
    await page.click('.peek [data-edit="rt:c:0:0"]'); await page.keyboard.press('End'); await page.keyboard.type('!'); await w(900)
    ok((await pg('r1')).blocks[0].rows[0][0] === 'peekcell!', 'edit table cell inside peek')
    await page.keyboard.press('Escape'); await w(100); await page.keyboard.press('Escape'); await w(300)
    if (await page.$('.peek')) { await E('closePeek()'); await w(300) }
    // ---- 13. 잠긴 페이지
    await goTo('lockp')
    const lk = await ev(() => ({ cellEditable: document.querySelector('[data-edit="lt:c:0:0"]').isContentEditable, handles: document.querySelectorAll('.blk[data-id="lt"] .tbl-h, .blk[data-id="lt"] .tbl-add, .col-rz').length, kidHidden: !document.querySelector('.blk[data-id="lhk"]') }))
    await page.click('.blk[data-id="lp"] .imath'); await w(200)
    const lkPop = await ev(() => !!document.querySelector('.texpop'))
    await page.click('.blk[data-id="lh"] > .marker'); await w(200)
    const lkOpen = await ev(() => !!document.querySelector('.blk[data-id="lhk"]'))
    const undoLen = await E('S.undo.length')
    await page.click('.blk[data-id="ltoc"] .toc-i'); await w(200)
    ok(!lk.cellEditable && lk.handles === 0 && !lkPop && lkOpen && (await E('S.undo.length')) === undoLen, 'locked page: table not editable, no handles, inline math not editable, toggle heading opens (screen only), toc click makes no commit', [lk, lkPop, lkOpen])
    // 보기 모드
    await ev(() => offidia.setMode('view')); await goTo('home'); await w(200)
    const vw = await ev(() => ({ tbl: !!document.querySelector('.blk[data-id="tb"] table'), cols: document.querySelectorAll('.blk[data-id="cs"] > .cols > .col').length, synHead: getComputedStyle(document.querySelector('.blk[data-id="s1"]')).display, synKid: !!document.querySelector('.blk[data-id="sk2"] table') }))
    ok(vw.tbl && vw.cols === 2 && vw.synHead === 'none' && vw.synKid, 'view mode: blocks render, synced head hidden, synced columns/table visible', vw)
  } catch (e) { H.bump(); console.log('EXC ' + (e.stack || e.message).slice(0, 700)) }
  ok(errs.length === 0, 'no console errors', errs.slice(0, 6))
  console.log(H.fails() ? `FAILS ${H.fails()}` : 'ALL OK')
  await br.close(); process.exit(0)
})()
