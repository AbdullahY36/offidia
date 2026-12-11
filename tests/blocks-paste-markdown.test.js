// 표 붙여넣기(HTML · Markdown) · 수식 · Markdown 내보내기와 다시 붙여넣기 왕복 · 블록 선택 · 노션 HTML
const { open, check, fails } = require('./lib/blocks-env')
;(async () => {
  const { browser, page, errors, blocks, load } = await open({ dark: true })
  const types = (bl) => bl.map((b) => b.type + (b.indent ? ':' + b.indent : '')).join(' ')
  const paste = (data) => page.evaluate((d) => { const dt = new DataTransfer(); for (const [k, v] of Object.entries(d)) dt.setData(k, v); document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })) }, data)
  const copySel = () => page.evaluate(() => { const dt = new DataTransfer(); document.activeElement.dispatchEvent(new ClipboardEvent('copy', { clipboardData: dt, bubbles: true, cancelable: true })); const o = {}; for (const t of dt.types) o[t] = dt.getData(t); return o })
  try {
    // HTML 표 붙여넣기
    await load([{ id: 'a', type: 'p', html: '' }])
    await page.click('[data-edit="a"]')
    await paste({ 'text/html': '<table><thead><tr><th>이름</th><th>값</th></tr></thead><tbody><tr><td><b>a</b></td><td><p>1</p><p>2</p></td></tr><tr><td colspan="2" style="background:#fdebec">merged</td></tr></tbody></table><p>tail</p>', 'text/plain': 'x' })
    let bl = await blocks()
    check('paste html table', bl[0].type === 'table' && bl[0].hrow && JSON.stringify(bl[0].rows) === JSON.stringify([['이름', '값'], ['<b>a</b>', '1<br>2'], ['merged', '']]) && bl[0].bg[2][0] === 'red_bg' && bl[1].html === 'tail', bl)
    // Markdown 표 + 수식 붙여넣기
    await load([{ id: 'a', type: 'p', html: '' }])
    await page.click('[data-edit="a"]')
    await paste({ 'text/plain': '# T\n\n| A | B |\n|---|:-:|\n| **x** | y \\| z |\n| $a_1$ | `c` |\n\n$$\n\\frac{1}{2}\n$$\n\ninline $$x^2$$ and $y*z*w$ costs $5 and $10\n' })
    bl = await blocks()
    check('paste md table', bl[1].type === 'table' && bl[1].hrow && JSON.stringify(bl[1].rows) === JSON.stringify([['A', 'B'], ['<b>x</b>', 'y | z'], ['<span data-tex="a_1">a_1</span>', '<code>c</code>']]), bl[1])
    check('paste md equation', bl[2].type === 'equation' && bl[2].tex === '\\frac{1}{2}', bl[2])
    check('paste md inline math', bl[3].html === 'inline <span data-tex="x^2">x^2</span> and <span data-tex="y*z*w">y*z*w</span> costs $5 and $10', bl[3].html)
    // Markdown 내보내기
    const md = await page.evaluate(() => { const els = [...document.querySelectorAll('.menu')]; return null })
    await page.click('.tb-btn[title="더 보기"]'); await page.click('.menu .item:has-text("Markdown으로 복사")')
    await page.waitForTimeout(100)
    const clipRaw = await page.evaluate(() => navigator.clipboard.readText()).catch((e) => 'ERR ' + e.message)
    const clip = clipRaw.replace(/\r\n/g, '\n') // Windows 클립보드는 줄 끝을 CRLF 로 돌려준다
    console.log('--- md export ---\n' + clip + '\n-----')
    check('md export table', clip.includes('| A | B |\n| --- | --- |\n| **x** | y \\| z |\n| $a_1$ | `c` |') && clip.includes('$$\n\\frac{1}{2}\n$$') && clip.includes('$x^2$'), clip)
    // md 왕복: 내보낸 것을 다시 붙여넣기
    await load([{ id: 'a', type: 'p', html: '' }])
    await page.click('[data-edit="a"]'); await paste({ 'text/plain': clip })
    // 복사한 Markdown 은 맨 위에 페이지 제목(# 테스트)이 붙으므로 붙여 넣으면 블록이 하나 앞에 더 생긴다
    const same = (x) => x[0].type === 'h1' && x[0].html === '테스트' && x.length === bl.length + 1 && x[1].type === 'h1' && x[1].html === bl[0].html && x[2].type === 'table' && JSON.stringify(x[2].rows) === JSON.stringify(bl[1].rows) && x[2].hrow === bl[1].hrow && x[3].type === 'equation' && x[3].tex === bl[2].tex && x[4].html === bl[3].html
    const bl2 = await blocks()
    check('md roundtrip', same(bl2), bl2)
    // 같은 글을 CRLF 줄 끝으로(Windows 에서 다른 프로그램이 복사한 글) 붙여 넣어도 같아야 한다
    await load([{ id: 'a', type: 'p', html: '' }])
    await page.click('[data-edit="a"]'); await paste({ 'text/plain': clip.replace(/\n/g, '\r\n') })
    const bl3 = await blocks()
    check('md roundtrip (CRLF text)', same(bl3), bl3)
    // 머리글 없는 표 md 왕복
    await load([{ id: 't', type: 'table', rows: [['1', '2'], ['3', '4']] }, { id: 'a', type: 'p', html: '' }])
    await page.click('[data-edit="t:c:0:0"]'); await page.keyboard.press('Escape')
    let c = await copySel()
    check('copy table plain', c['text/plain'] === '|   |   |\n| --- | --- |\n| 1 | 2 |\n| 3 | 4 |', c['text/plain'])
    check('copy table html', c['text/html'] === '<table><tr><td>1</td><td>2</td></tr><tr><td>3</td><td>4</td></tr></table>', c['text/html'])
    await page.click('[data-edit="a"]'); await paste({ 'text/plain': c['text/plain'] })
    bl = await blocks(); check('headless md table roundtrip', bl[1].type === 'table' && !bl[1].hrow && JSON.stringify(bl[1].rows) === '[["1","2"],["3","4"]]', bl[1])
    // 자체 클립보드 왕복(다단 포함) + 복제 + 삭제
    await load([{ id: 'c0', type: 'columns' }, { id: 'c1', type: 'column', indent: 1, w: 1.5 }, { id: 'x', type: 'p', html: 'L', indent: 2 }, { id: 'c2', type: 'column', indent: 1, w: 0.5 }, { id: 'y', type: 'table', rows: [['q']], indent: 2 }, { id: 'e', type: 'equation', tex: 'x', indent: 2 }, { id: 'z', type: 'p', html: 'end' }])
    bl = await blocks(); check('load columns kept', types(bl) === 'columns column:1 p:2 column:1 table:2 equation:2 p' && bl[1].w === 1.5, types(bl))
    await page.click('[data-edit="z"]'); await page.keyboard.press('Control+a'); await page.keyboard.press('Control+a')
    c = await copySel()
    console.log('   plain:', JSON.stringify(c['text/plain'])); console.log('   html:', c['text/html'])
    check('copy flatten columns', c['text/plain'].startsWith('L\n\n|') && c['text/plain'].includes('$$\nx\n$$') && c['text/plain'].endsWith('end'), c['text/plain'])
    await page.keyboard.press('Escape'); await page.click('[data-edit="z"]'); await page.keyboard.press('End'); await page.keyboard.press('Enter')
    await paste(c)
    bl = await blocks(); check('own clip paste with columns', types(bl) === 'columns column:1 p:2 column:1 table:2 equation:2 p columns column:1 p:2 column:1 table:2 equation:2 p', types(bl))
    // 블록 선택: 사각형 대신 Esc로 다단 안 블록 선택 → 삭제
    await page.click('[data-edit="x"]'); await page.keyboard.press('Escape')
    check('bsel in column', await page.$$eval('.blk.bsel', (e) => e.map((x) => x.dataset.id).join()) === 'x')
    await page.keyboard.press('Delete')
    bl = await blocks(); check('delete only block of column → unwrap', types(bl).startsWith('table equation p columns'), types(bl))
    await page.keyboard.press('Control+z')
    bl = await blocks(); check('undo unwrap', types(bl).startsWith('columns column:1 p:2 column:1 table:2'), types(bl))
    // Backspace 뒤 표: 선택만
    await load([{ id: 't', type: 'table', rows: [['1']] }, { id: 'a', type: 'p', html: 'text' }])
    await page.click('[data-edit="a"]'); await page.keyboard.press('Home'); await page.keyboard.press('Backspace')
    bl = await blocks(); check('backspace after table selects', bl.length === 2 && await page.$$eval('.blk.bsel', (e) => e.length) === 1, bl)
    await page.keyboard.press('Backspace'); bl = await blocks(); check('second backspace deletes table', bl.length === 1 && bl[0].id === 'a', bl)
    // 표 방향키: 표 밖 → 안 → 밖
    await load([{ id: 'a', type: 'p', html: 'top' }, { id: 't', type: 'table', rows: [['1', '2'], ['3', '4']] }, { id: 'b', type: 'p', html: 'bottom' }])
    await page.click('[data-edit="t:c:0:1"]'); await page.keyboard.press('ArrowDown')
    check('arrow down in table', await page.evaluate(() => document.activeElement.dataset.edit) === 't:c:1:1')
    await page.keyboard.press('ArrowDown'); check('arrow down out of table', await page.evaluate(() => document.activeElement.dataset.edit) === 'b')
    await page.click('[data-edit="t:c:0:1"]'); await page.keyboard.press('ArrowUp'); check('arrow up out of table', await page.evaluate(() => document.activeElement.dataset.edit) === 'a')
    await page.click('[data-edit="t:c:0:0"]'); await page.keyboard.press('End'); await page.keyboard.press('ArrowRight'); check('arrow right next cell', await page.evaluate(() => document.activeElement.dataset.edit) === 't:c:0:1')
    // 노션 details 제목 + katex
    await load([{ id: 'a', type: 'p', html: '' }])
    await page.click('[data-edit="a"]')
    await paste({ 'text/html': '<details open><summary><h2>Toggle H</h2></summary><p>inside</p></details><p>has <span class="katex"><span class="katex-mathml"><math><semantics><mrow><mi>x</mi></mrow><annotation encoding="application/x-tex">x+1</annotation></semantics></math></span><span class="katex-html">x+1</span></span> math</p><p><math display="block"><semantics><mi>y</mi><annotation encoding="application/x-tex">y^2</annotation></semantics></math></p>', 'text/plain': 'x' })
    bl = await blocks()
    check('paste toggle heading', bl[0].type === 'h2' && bl[0].toggle && bl[0].open && bl[1].indent === 1, bl)
    check('paste katex inline', bl[2].html === 'has <span data-tex="x+1">x+1</span> math', bl[2].html)
    check('paste block math', bl[3].type === 'equation' && bl[3].tex === 'y^2', bl[3])
    // 검색
    await load([{ id: 't', type: 'table', rows: [['findme-cell']] }, { id: 'e', type: 'equation', tex: '\\findmetex' }])
    await page.keyboard.press('Control+p'); await page.keyboard.type('findme-cell'); await page.waitForTimeout(50)
    check('search table cell', (await page.$$eval('.search .res', (e) => e.map((x) => x.textContent).join())).includes('findme-cell'))
    await page.keyboard.press('Control+a'); await page.keyboard.type('findmetex'); await page.waitForTimeout(50)
    check('search equation', (await page.$$eval('.search .res', (e) => e.map((x) => x.textContent).join())).includes('findmetex'))
    await page.keyboard.press('Escape')
    // 블록 메뉴: 토글 제목 전환
    await load([{ id: 'h', type: 'h1', html: 'Head' }, { id: 'c', type: 'p', html: 'child', indent: 1 }])
    await page.click('[data-edit="h"]'); await page.keyboard.press('Escape')
    await page.hover('.blk[data-id="h"]'); await page.waitForSelector('.gutter:not([hidden])'); await page.click('.g-handle')
    await page.click('.menu .item:has-text("토글 제목으로")')
    bl = await blocks(); check('menu → toggle heading', bl[0].toggle && bl[0].open, bl[0])
    // 종류 전환: 토글 제목 h1 → h3 유지
    await page.click('[data-edit="h"]'); await page.keyboard.press('Control+Alt+3')
    bl = await blocks(); check('turn h1→h3 keeps toggle', bl[0].type === 'h3' && bl[0].toggle && bl[0].open, bl[0])
    await page.keyboard.press('Control+Alt+0'); bl = await blocks(); check('turn → p drops toggle', bl[0].type === 'p' && !bl[0].toggle && !bl[0].open, bl[0])
    // 보기 모드 + 다크 스크린샷
    await load([{ id: 'bc', type: 'breadcrumb' }, { id: 'toc', type: 'toc' }, { id: 'h', type: 'h1', html: '제목 하나', toggle: true, open: true }, { id: 'c', type: 'p', html: '토글 제목의 자식 <span data-tex="e^{i\\pi}+1=0">e^{i\\pi}+1=0</span>', indent: 1 },
      { id: 'h2', type: 'h2', html: '둘째', toggle: true }, { id: 'hid', type: 'p', html: 'hidden', indent: 1 },
      { id: 't', type: 'table', hrow: true, hcol: true, rows: [['', '월', '화'], ['오전', '<b>회의</b>', ''], ['오후', '', '<i>코딩</i>']], bg: [['', '', ''], ['', 'yellow_bg', ''], ['', '', 'red']] },
      { id: 'c0', type: 'columns' }, { id: 'c1', type: 'column', indent: 1, w: 1.4 }, { id: 'x', type: 'callout', html: '왼쪽 열', indent: 2, icon: '💡' }, { id: 'x2', type: 'bullet', html: '목록', indent: 2 }, { id: 'x3', type: 'bullet', html: '중첩', indent: 3 },
      { id: 'c2', type: 'column', indent: 1, w: 0.6 }, { id: 'y', type: 'number', html: '하나', indent: 2 }, { id: 'y2', type: 'number', html: '둘', indent: 2 }, { id: 'e', type: 'equation', tex: '\\sum_{k=1}^{n} k^2 = \\frac{n(n+1)(2n+1)}{6}', indent: 2 },
      { id: 'z', type: 'p', html: '끝' }])
    await page.screenshot({ path: 'all-edit-dark.png' })
    await page.evaluate(() => window.offidia.setMode('view')); await page.waitForTimeout(100)
    check('view: no contenteditable in table', await page.$$eval('.tbl [contenteditable="true"]', (e) => e.length) === 0)
    check('view: no table handles', await page.$$eval('.tbl-h,.tbl-add', (e) => e.length) === 0)
    await page.click('.blk[data-id="h2"] .marker'); check('view: toggle heading opens', !!(await page.$('.blk[data-id="hid"]')))
    await page.screenshot({ path: 'all-view-dark.png' })
  } catch (e) { console.log('EXC', e.stack); check('no exception', false) }
  check('no console errors', errors.length === 0, errors)
  await browser.close()
  process.exit(fails() ? 1 : 0)
})()
