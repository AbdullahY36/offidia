// 다단(열) 블록: 손잡이 · 블록 메뉴 · 선택 복제 · 열 사이 합치기 · 끌어 옮기기
const { open, check, fails } = require('./lib/blocks-env')
;(async () => {
  const { browser, page, errors, blocks, load } = await open()
  const types = (bl) => bl.map((b) => b.type + (b.indent ? ':' + b.indent : '')).join(' ')
  const sel = () => page.$$eval('.blk.bsel', (e) => e.map((x) => x.dataset.id).join())
  try {
    await load([{ id: 'top', type: 'p', html: 'top' }, { id: 'c0', type: 'columns' }, { id: 'c1', type: 'column', indent: 1 }, { id: 'x1', type: 'p', html: 'x1', indent: 2 }, { id: 'x2', type: 'p', html: 'x2', indent: 2 }, { id: 'x3', type: 'p', html: 'x3', indent: 2 },
      { id: 'c2', type: 'column', indent: 1 }, { id: 'y1', type: 'p', html: 'y1', indent: 2 }, { id: 'y2', type: 'toggle', html: 'y2', indent: 2, open: true }, { id: 'y3', type: 'p', html: 'y3', indent: 3 },
      { id: 't', type: 'table', hrow: true, rows: [['a', 'b'], ['c', 'd']] }, { id: 'end', type: 'p', html: 'end' }])
    // gutter in col 2
    const y1 = await (await page.$('.blk[data-id="y1"]')).boundingBox()
    await page.mouse.move(y1.x + 40, y1.y + y1.height / 2); await page.waitForSelector('.gutter:not([hidden])')
    let g = await (await page.$('.gutter')).boundingBox()
    check('gutter left of col2 row', g.x + g.width <= y1.x && g.x > y1.x - 60 && Math.abs(g.y + 12 - (y1.y + y1.height / 2)) < 8, { g, y1 })
    await page.screenshot({ path: 'gutter-col.png' })
    // move mouse onto the gutter (in the gap) → still same row
    await page.mouse.move(g.x + 30, g.y + 12, { steps: 3 })
    check('gutter stays when hovered', await page.$eval('.gutter', (e) => !e.hidden))
    // + adds block below in col 2
    await page.click('.g-add'); await page.keyboard.press('Escape')
    let bl = await blocks(); check('+ in column', bl[8].type === 'p' && bl[8].indent === 2 && bl[7].id === 'y1', types(bl))
    await page.keyboard.press('Control+z')
    // handle click → menu → delete
    await page.mouse.move(y1.x + 40, y1.y + y1.height / 2); await page.waitForSelector('.gutter:not([hidden])')
    await page.click('.g-handle'); check('handle selects col block', await sel() === 'y1')
    await page.click('.menu .item:has-text("복제")')
    bl = await blocks(); check('dup via menu in col', bl[8].html === 'y1' && bl[8].indent === 2, types(bl))
    await page.keyboard.press('Control+z'); await page.keyboard.press('Escape')
    // rubber: from left margin across x1..x2 (partial) → inner rows of col1 only
    const x1 = await (await page.$('.blk[data-id="x1"]')).boundingBox(), x2 = await (await page.$('.blk[data-id="x2"]')).boundingBox(), cb = await (await page.$('.blk[data-id="c0"]')).boundingBox()
    await page.mouse.move(x1.x - 80, x1.y + 4); await page.mouse.down(); await page.mouse.move(x1.x + 60, x2.y + x2.height - 4, { steps: 6 }); await page.mouse.up()
    check('rubber partial → col1 rows', await sel() === 'x1,x2', await sel())
    await page.keyboard.press('Escape')
    // rubber covering whole columns
    const top = await (await page.$('.blk[data-id="top"]')).boundingBox(), tb = await (await page.$('.blk[data-id="t"]')).boundingBox()
    await page.mouse.move(x1.x - 80, top.y + 4); await page.mouse.down(); await page.mouse.move(x1.x + 60, tb.y + 8, { steps: 6 }); await page.mouse.up()
    const s = await sel(); check('rubber whole → columns + table', s.startsWith('top,c0,x1') && s.endsWith('y3,t'), s)
    // Ctrl+D duplicates selection (top, columns, table)
    await page.keyboard.press('Control+d'); bl = await blocks()
    check('dup selection incl. columns', bl.filter((b) => b.type === 'columns').length === 2 && bl.filter((b) => b.type === 'table').length === 2, types(bl))
    await page.keyboard.press('Control+z'); await page.keyboard.press('Escape')
    // Ctrl+Shift+Down on top block: jumps past whole columns
    await page.click('[data-edit="top"]'); await page.keyboard.press('Control+Shift+ArrowDown')
    bl = await blocks(); check('move past columns', bl[0].id === 'c0' && bl[9].id === 'top', types(bl))
    await page.keyboard.press('Control+z')
    // first block in column can't move up; last can't move down
    await page.click('[data-edit="x1"]'); await page.keyboard.press('Control+Shift+ArrowUp'); bl = await blocks(); check('first in col stays', bl[3].id === 'x1', types(bl))
    await page.click('[data-edit="x3"]'); await page.keyboard.press('Control+Shift+ArrowDown'); bl = await blocks(); check('last in col stays', bl[5].id === 'x3' && bl[6].type === 'column', types(bl))
    await page.click('[data-edit="x2"]'); await page.keyboard.press('Control+Shift+ArrowDown'); bl = await blocks(); check('move within col', bl[5].id === 'x2', types(bl))
    // backspace at start of first block in col 2 merges to last of col 1
    await page.click('[data-edit="y1"]'); await page.keyboard.press('Home'); await page.keyboard.press('Backspace')
    bl = await blocks(); check('backspace merges across columns', bl.find((b) => b.id === 'x2').html === 'x2y1', types(bl))
    await page.keyboard.press('Control+z')
    // arrow navigation col1 last → col2 first
    await page.click('[data-edit="x2"]'); await page.keyboard.press('ArrowDown'); check('arrow down col1→col2', await page.evaluate(() => document.activeElement.dataset.edit) === 'y1')
    // table handles screenshot
    await page.hover('[data-edit="t:c:1:1"]'); await page.screenshot({ path: 'table-handles.png' })
    const rh = await (await page.$('.tbl-rh')).boundingBox(), cell = await (await page.$('.tbl tr:nth-child(2) td')).boundingBox()
    check('row handle at row', Math.abs(rh.y + rh.height / 2 - (cell.y + cell.height / 2)) < 3, { rh, cell })
    await page.click('.tbl-ch'); const ml = await page.$$eval('.menu .sec', (e) => e.map((x) => x.textContent)); check('col handle menu', ml[0] === '2번째 열', ml)
    await page.keyboard.press('Escape')
    // drag block into table? (no) drag column handle to reorder cols
    await page.hover('[data-edit="t:c:0:1"]'); const ch = await (await page.$('.tbl-ch')).boundingBox(), c0 = await (await page.$('.tbl th')).boundingBox()
    await page.mouse.move(ch.x + 10, ch.y + 6); await page.mouse.down(); await page.mouse.move(c0.x + 5, ch.y + 6, { steps: 6 }); await page.mouse.up()
    bl = await blocks(); check('drag col', JSON.stringify(bl.find((b) => b.id === 't').rows) === '[["b","a"],["d","c"]]', bl.find((b) => b.id === 't').rows)
    // closed toggle heading: Enter makes sibling after hidden children
    await load([{ id: 'h', type: 'h2', html: 'H', toggle: true }, { id: 'k', type: 'p', html: 'kid', indent: 1 }, { id: 'z', type: 'p', html: 'z' }])
    await page.click('[data-edit="h"]'); await page.keyboard.press('End'); await page.keyboard.press('Enter'); await page.keyboard.type('new')
    bl = await blocks(); check('enter on closed toggle heading', bl[2].html === 'new' && !bl[2].indent && bl[1].id === 'k', bl)
    await page.click('[data-edit="h"]'); await page.keyboard.press('Control+Enter'); bl = await blocks(); check('ctrl+enter opens', bl[0].open === true)
    // equation click-away commit keeps caret
    await load([{ id: 'e', type: 'equation', tex: 'a' }, { id: 'p', type: 'p', html: 'para' }])
    await page.click('.eq'); await page.waitForSelector('.texpop textarea'); await page.keyboard.press('Control+a'); await page.keyboard.type('b^2')
    await page.click('[data-edit="p"]', { position: { x: 560, y: 10 } }); await page.waitForTimeout(80); await page.keyboard.type('!')
    bl = await blocks(); check('equation click-away applies, typing continues', bl[0].tex === 'b^2' && bl[1].html.includes('!'), bl)
    check('no popover left', !(await page.$('.texpop')))
    // Esc cancels
    await page.click('.eq'); await page.keyboard.press('Control+a'); await page.keyboard.type('zzz'); await page.keyboard.press('Escape')
    bl = await blocks(); check('esc cancels equation', bl[0].tex === 'b^2', bl[0])
    // print emulate
    await load([{ id: 't', type: 'table', hrow: true, rows: [['a', 'b'], ['c', 'd']] }, { id: 'c0', type: 'columns' }, { id: 'c1', type: 'column', indent: 1 }, { id: 'x1', type: 'p', html: 'x1', indent: 2 }, { id: 'c2', type: 'column', indent: 1 }, { id: 'y1', type: 'equation', tex: 'x^2', indent: 2 }])
    await page.emulateMedia({ media: 'print' }); await page.screenshot({ path: 'print.png' }); await page.emulateMedia({ media: 'screen' })
    // narrow
    await page.setViewportSize({ width: 600, height: 800 }); await page.waitForTimeout(50)
    const dir = await page.$eval('.cols', (e) => getComputedStyle(e).flexDirection); check('narrow stacks columns', dir === 'column', dir)
  } catch (e) { console.log('EXC', e.stack); check('no exception', false) }
  check('no console errors', errors.length === 0, errors)
  await browser.close()
  process.exit(fails() ? 1 : 0)
})()
