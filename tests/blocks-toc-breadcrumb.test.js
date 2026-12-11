// 목차 · 이동 경로 블록, 열 안 끌어 옮기기, 시작 문서로 부팅 회귀
const { H, open, check, fails } = require('./lib/blocks-env')
;(async () => {
  const { browser, page, errors, blocks, load } = await open()
  const types = (bl) => bl.map((b) => b.type + (b.indent ? ':' + b.indent : '')).join(' ')
  try {
    await load([{ id: 't', type: 'table', rows: [['', '']] }])
    await page.click('[data-edit="t:c:0:0"]'); await page.keyboard.type('v $$x_1$$ and **b**')
    let bl = await blocks(); check('inline shortcuts in cell', bl[0].rows[0][0] === 'v <span data-tex="x_1">x_1</span> and <b>b</b>', bl[0].rows[0][0])
    // drag reorder within col 2 using handle in gap
    await load([{ id: 'c0', type: 'columns' }, { id: 'c1', type: 'column', indent: 1 }, { id: 'x1', type: 'p', html: 'x1', indent: 2 }, { id: 'c2', type: 'column', indent: 1 }, { id: 'y1', type: 'p', html: 'y1', indent: 2 }, { id: 'y2', type: 'p', html: 'y2', indent: 2 }, { id: 'y3', type: 'p', html: 'y3', indent: 2 }, { id: 'end', type: 'p', html: 'end' }])
    const y1 = await (await page.$('.blk[data-id="y1"]')).boundingBox(), y3 = await (await page.$('.blk[data-id="y3"]')).boundingBox()
    await page.mouse.move(y1.x + 30, y1.y + y1.height / 2); await page.waitForSelector('.gutter:not([hidden])')
    let g = await (await page.$('.g-handle')).boundingBox()
    await page.mouse.move(g.x + 8, g.y + 10); await page.mouse.down(); await page.mouse.move(g.x + 8, y3.y + y3.height - 2, { steps: 8 }); await page.mouse.up()
    bl = await blocks(); check('reorder within col2 by handle', types(bl) === 'columns column:1 p:2 column:1 p:2 p:2 p:2 p' && bl[6].id === 'y1', bl.map((b) => b.id).join())
    // drag whole columns block below 'end' (select all inner via rubber is complex) — select columns by API-ish: Esc on x1 then Shift+Up? use handle in empty area under col1
    const x1 = await (await page.$('.blk[data-id="x1"]')).boundingBox(), cb = await (await page.$('.blk[data-id="c0"]')).boundingBox(), eb = await (await page.$('.blk[data-id="end"]')).boundingBox()
    await page.mouse.move(x1.x + 30, cb.y + cb.height - 6); await page.waitForSelector('.gutter:not([hidden])')
    g = await (await page.$('.g-handle')).boundingBox()
    await page.mouse.move(g.x + 8, g.y + 10); await page.mouse.down(); await page.mouse.move(g.x + 20, eb.y + eb.height + 20, { steps: 8 }); await page.mouse.up()
    bl = await blocks(); check('drag whole columns below', bl[0].id === 'end' && types(bl) === 'p columns column:1 p:2 column:1 p:2 p:2 p:2', types(bl))
    // copy inner block of column, paste at top-level: indent normalized
    await page.click('[data-edit="y2"]'); await page.keyboard.press('Escape')
    const c = await page.evaluate(() => { const dt = new DataTransfer(); document.activeElement.dispatchEvent(new ClipboardEvent('copy', { clipboardData: dt, bubbles: true, cancelable: true })); const o = {}; for (const t of dt.types) o[t] = dt.getData(t); return o })
    await page.keyboard.press('Escape'); await page.click('[data-edit="end"]'); await page.keyboard.press('End'); await page.keyboard.press('Enter')
    await page.evaluate((d) => { const dt = new DataTransfer(); for (const [k, v] of Object.entries(d)) dt.setData(k, v); document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })) }, c)
    bl = await blocks(); check('paste from column at top level', bl[1].html === 'y2' && !bl[1].indent, types(bl))
    // slash 2열 on non-empty block
    await load([{ id: 'a', type: 'p', html: 'keep' }])
    await page.click('[data-edit="a"]'); await page.keyboard.press('End'); await page.keyboard.type(' /2열'); await page.keyboard.press('Enter')
    bl = await blocks(); check('slash cols on non-empty', types(bl) === 'p columns column:1 p:2 column:1 p:2' && bl[0].html.trim() === 'keep', types(bl) + JSON.stringify(bl[0]))
    // inline math via slash
    await load([{ id: 'a', type: 'p', html: 'ab' }])
    await page.click('[data-edit="a"]'); await page.keyboard.press('End'); await page.keyboard.type(' /인라인 수식'); await page.keyboard.press('Enter')
    await page.waitForSelector('.texpop textarea'); await page.keyboard.type('\\pi r^2'); await page.keyboard.press('Enter'); await page.keyboard.type('.')
    bl = await blocks(); check('slash inline math', bl[0].html === 'ab <span data-tex="\\pi r^2">\\pi r^2</span>.', bl[0].html)
    // toc/breadcrumb slash
    await page.keyboard.press('Enter'); await page.keyboard.type('/목차'); await page.keyboard.press('Enter'); await page.keyboard.type('/이동 경로'); await page.keyboard.press('Enter')
    bl = await blocks(); check('slash toc & breadcrumb', types(bl) === 'p toc breadcrumb p', types(bl))
  } catch (e) { console.log('EXC', e.stack); check('no exception', false) }
  check('no console errors', errors.length === 0, errors)
  await browser.close()
  // 실제 문서(원본 사본)로 부팅: 회귀
  const b2 = await H.chromium.launch()
  const p2 = await b2.newPage(); const errs = []
  p2.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()) }); p2.on('pageerror', (e) => errs.push(e.message))
  H.copy('real.html')
  await p2.addInitScript(() => { delete window.showOpenFilePicker })
  await p2.goto(H.url('real.html'))
  await p2.waitForSelector('.page-title')
  const before = await p2.evaluate(() => window.offidia.docText())
  const same = await p2.evaluate(() => { const t = window.offidia.docText(); window.offidia.loadDoc(t); return window.offidia.docText().replace(/"(modified|updated)": ?"[^"]*"/g, '') === t.replace(/"(modified|updated)": ?"[^"]*"/g, '') })
  check('real doc boots & roundtrips', same && before.length > 1000)
  const ser = await p2.evaluate(() => window.offidia.serialize())
  check('serialize ok', ser.includes('id="offidia-doc"') && ser.includes('defineBlock'))
  await p2.evaluate(() => window.offidia.setMode('edit')); await p2.waitForSelector('body.editing')
  await p2.click('.blk[data-type=p] .txt'); await p2.keyboard.type('Z'); await p2.keyboard.press('Control+z')
  check('real doc: no errors', errs.length === 0, errs)
  await b2.close()
  process.exit(fails() ? 1 : 0)
})()
