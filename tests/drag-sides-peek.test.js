// 블록을 다른 블록의 왼쪽 · 오른쪽에 놓아 다단 만들기(블록 종류마다), 사이드바의 페이지를 본문에 끌어 놓기, 접힌 사이드바 엿보기
const { open, check, fails } = require('./lib/blocks-env')
;(async () => {
  const { browser, page, errors, blocks, load, doc } = await open()
  const types = (bl) => bl.map((b) => b.type + (b.indent ? ':' + b.indent : '')).join(' ')
  const settle = () => page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect && a.effect.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))))
  const box = async (sel) => (await page.$(sel)).boundingBox()
  /** 블록 손잡이를 잡아 (x, y)로 끌어 놓는다. 손잡이 자리에서 조금 내려간 뒤 간다(기존 다단 테스트와 같은 길) */
  const dragBlock = async (id, x, y) => {
    const fb = await box(`.blk[data-id="${id}"]`)
    await page.mouse.move(fb.x + 30, fb.y + Math.min(fb.height / 2, 12))
    await page.waitForSelector('.gutter:not([hidden])')
    const g = await box('.g-handle')
    await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2); await page.mouse.down()
    await page.mouse.move(g.x + g.width / 2, g.y + 20, { steps: 3 }); await page.mouse.move(x, y, { steps: 10 })
    const line = await page.evaluate(() => { const l = document.querySelector('.drop-line'); if (!l || l.hidden) return null; const r = l.getBoundingClientRect(); return { x: r.x, w: r.width, h: r.height } })
    await page.mouse.up(); await page.waitForTimeout(60); await settle()
    return line
  }
  try {
    // ---- 1. 블록 종류마다 왼쪽 · 오른쪽에 놓기 ----
    const kinds = [
      { type: 'p', html: 'para' }, { type: 'h1', html: 'Heading' }, { type: 'h2', html: 'Sub' }, { type: 'todo', html: 'task' },
      { type: 'bullet', html: 'item' }, { type: 'number', html: 'one' }, { type: 'quote', html: 'said' }, { type: 'callout', html: 'note' },
      { type: 'toggle', html: 'fold', open: true }, { type: 'code', text: 'let x = 1' }, { type: 'divider' }, { type: 'equation', tex: 'x^2' },
      { type: 'table', hrow: true, rows: [['a', 'b'], ['c', 'd']] }, { type: 'page', page: 'p2' },
    ]
    const extra = [{ id: 'p2', title: '하위', icon: '', parent: 'p1', blocks: [] }]
    for (const k of kinds) {
      for (const side of ['left', 'right']) {
        await load([{ id: 'top', type: 'p', html: 'top' }, { id: 'x', ...k }, { id: 'm', type: 'p', html: 'MOVE' }], extra)
        const xb = await box('.blk[data-id="x"]')
        const line = await dragBlock('m', side === 'left' ? xb.x - 40 : xb.x + xb.width - 10, xb.y + Math.min(xb.height / 2, 14))
        const bl = await blocks(), cols = bl.filter((b) => b.type === 'column')
        const order = bl.filter((b) => b.indent === 2).map((b) => b.id).join()
        check(`${k.type}: drop on the ${side} makes columns`, bl[1].type === 'columns' && cols.length === 2 && order === (side === 'left' ? 'm,x' : 'x,m'), types(bl) + ' / ' + order)
        check(`${k.type}: ${side} drop line is vertical`, !!line && line.h > line.w, line)
      }
    }
    // DB 블록(표 보기는 왼쪽 바깥에 고르기 칸이 있다)
    {
      const dbPages = [{ id: 'd1', title: 'DB', icon: '', parent: 'p1', blocks: [], db: { props: [{ id: 'title', name: '이름', type: 'title' }], views: [{ id: 'v1', name: '표', type: 'table' }] } },
        { id: 'r1', title: 'row', icon: '', parent: 'd1', blocks: [], props: {} }]
      for (const side of ['left', 'right']) {
        await load([{ id: 'top', type: 'p', html: 'top' }, { id: 'x', type: 'database', db: 'd1' }, { id: 'm', type: 'p', html: 'MOVE' }], dbPages)
        const xb = await box('.blk[data-id="x"]')
        await dragBlock('m', side === 'left' ? xb.x - 40 : xb.x + xb.width - 10, xb.y + xb.height / 2)
        const bl = await blocks(), order = bl.filter((b) => b.indent === 2).map((b) => b.id).join()
        const rowCount = (await doc()).pages.filter((p) => p.parent === 'd1').length
        check(`database: drop on the ${side} makes columns (not a row)`, bl.some((b) => b.type === 'columns') && order === (side === 'left' ? 'm,x' : 'x,m') && rowCount === 1, types(bl) + ' / ' + order + ' rows ' + rowCount)
      }
    }
    // 이미 있는 다단의 왼쪽 바깥 → 맨 앞에 새 열
    await load([{ id: 'c0', type: 'columns' }, { id: 'c1', type: 'column', indent: 1 }, { id: 'a', type: 'p', html: 'A', indent: 2 }, { id: 'c2', type: 'column', indent: 1 }, { id: 'b', type: 'p', html: 'B', indent: 2 }, { id: 'm', type: 'p', html: 'MOVE' }])
    {
      const cb = await box('.blk[data-id="c0"]')
      await dragBlock('m', cb.x - 40, cb.y + cb.height / 2)
      const bl = await blocks()
      check('left of columns → new first column', types(bl) === 'columns column:1 p:2 column:1 p:2 column:1 p:2' && bl.filter((b) => b.indent === 2).map((b) => b.id).join() === 'm,a,b', types(bl))
    }
    // 세로로만 옮길 때 손잡이 언저리에서 조금 왼쪽으로 흔들려도 다단이 되지 않는다
    await load([{ id: 'a', type: 'p', html: 'AAA' }, { id: 'b', type: 'p', html: 'BBB' }, { id: 'm', type: 'p', html: 'MOVE' }])
    {
      const ab = await box('.blk[data-id="a"]'), g0 = await (async () => { await page.mouse.move(ab.x + 30, ab.y + 10); await page.waitForSelector('.gutter:not([hidden])'); return box('.g-handle') })()
      await dragBlock('m', g0.x - 6, ab.y + 2)
      const bl = await blocks()
      check('vertical drag with a small left drift just reorders', types(bl) === 'p p p' && bl.map((b) => b.id).join() === 'm,a,b', bl.map((b) => b.id))
    }

    // ---- 2. 사이드바의 페이지를 본문에 끌어 놓기 ----
    const treePages = [
      { id: 'p2', title: 'Two', icon: '', parent: 'p1', blocks: [{ id: 'q1', type: 'p', html: 'in two' }, { id: 'qp', type: 'page', page: 'p3' }] },
      { id: 'p3', title: 'Three', icon: '', parent: 'p2', blocks: [] },
      { id: 'p4', title: 'Four', icon: '', parent: null, blocks: [] },
    ]
    const tree = () => page.evaluate(() => [...document.querySelectorAll('.tree .tnode')].map((n) => n.dataset.id))
    const expand = async (id) => {
      if (await page.$(`.tree .tnode[data-id="${id}"] .tw.open`)) return
      await page.click(`.tree .tnode[data-id="${id}"] .tw`); await page.waitForTimeout(60); await settle()
    }
    const dragTree = async (id, x, y) => {
      const nb = await box(`.tree .tnode[data-id="${id}"]`)
      await page.mouse.move(nb.x + 60, nb.y + nb.height / 2); await page.mouse.down()
      await page.mouse.move(nb.x + 70, nb.y + nb.height / 2 + 8, { steps: 3 }); await page.mouse.move(x, y, { steps: 12 })
      const st = await page.evaluate(() => { const l = document.querySelector('.drop-line'); const g = document.querySelector('.tree-ghost'); return { line: !!l && !l.hidden, ghost: g ? g.textContent : null, icon: !!(g && g.querySelector('.ti svg, .ti img')) } })
      await page.mouse.up(); await page.waitForTimeout(80); await settle()
      return st
    }
    const pageOf = async (id) => (await doc()).pages.find((p) => p.id === id)
    await load([{ id: 'a', type: 'p', html: 'AAA' }, { id: 'b', type: 'p', html: 'BBB' }, { id: 'bp2', type: 'page', page: 'p2' }, { id: 'c', type: 'p', html: 'CCC' }], treePages)
    await expand('p1'); await expand('p2')
    check('tree shows the nested pages', (await tree()).join() === 'p1,p2,p3,p4', await tree())
    // p3(p2 본문에 하위 페이지 블록이 있다)을 p1 본문의 A와 B 사이로
    let bb = await box('.blk[data-id="b"]')
    let st = await dragTree('p3', bb.x + 80, bb.y + 3)
    check('tree drag over the body shows a drop line and a row-like ghost', st.line && st.ghost.includes('Three') && st.icon, st)
    let p1 = await pageOf('p1'), p2 = await pageOf('p2'), p3 = await pageOf('p3')
    check('page dropped in the body becomes a child of this page', p3.parent === 'p1', p3.parent)
    check('its sub-page block moves here between A and B', p1.blocks.map((b) => b.type === 'page' ? 'page:' + b.page : b.id).join() === 'a,page:p3,b,page:p2,c' && p1.blocks[1].id === 'qp', p1.blocks.map((b) => b.id + ':' + b.type))
    check('the old parent loses its sub-page block', !p2.blocks.some((b) => b.type === 'page'), p2.blocks)
    check('sidebar order follows the body (p3 before p2)', (await tree()).join() === 'p1,p3,p2,p4', await tree())
    const tw = async () => page.waitForTimeout(350) // 끌기 직후의 누르기는 사이드바가 무시한다(drag-sidebar.js treeDragEnd)
    await page.keyboard.press('Control+z'); await page.waitForTimeout(80)
    p1 = await pageOf('p1'); p2 = await pageOf('p2'); p3 = await pageOf('p3')
    check('one undo restores page and blocks', p3.parent === 'p2' && p1.blocks.length === 4 && p2.blocks.some((b) => b.id === 'qp'), [p3.parent, p1.blocks.length, p2.blocks.map((b) => b.id)])
    // 블록이 없는 맨 위 페이지 p4 → C 아래: 새 하위 페이지 블록
    const cbx = await box('.blk[data-id="c"]')
    await dragTree('p4', cbx.x + 80, cbx.y + cbx.height - 2)
    p1 = await pageOf('p1')
    check('a page without a block gets a new sub-page block at the drop', (await pageOf('p4')).parent === 'p1' && p1.blocks.map((b) => b.type === 'page' ? 'page:' + b.page : b.id).join() === 'a,b,page:p2,c,page:p4', p1.blocks.map((b) => b.id + ':' + b.type))
    // 이미 있는 블록은 그 자리를 옮길 뿐 늘지 않는다
    const ab = await box('.blk[data-id="a"]')
    await dragTree('p4', ab.x + 80, ab.y + 3)
    p1 = await pageOf('p1')
    check('dragging again moves the same block (no duplicate)', p1.blocks.filter((b) => b.type === 'page' && b.page === 'p4').length === 1 && p1.blocks[0].type === 'page', p1.blocks.map((b) => b.id + ':' + b.type))
    // 왼쪽 바깥에 놓으면 그 블록과 나란히
    bb = await box('.blk[data-id="b"]')
    await dragTree('p2', bb.x - 40, bb.y + bb.height / 2)
    p1 = await pageOf('p1')
    check('dropping left of a block puts the page block in a left column', types(p1.blocks).includes('columns column:1 page:2 column:1 p:2') && p1.blocks.find((b) => b.indent === 2).id === 'bp2' && (await pageOf('p2')).parent === 'p1', types(p1.blocks))
    // 자기 자신의 본문이나 자기 아래 페이지로는 놓을 수 없다
    await tw(); await page.click('.tree .tnode[data-id="p2"]'); await page.waitForTimeout(120); await settle()
    const qb = await box('.blk[data-id="q1"]')
    st = await dragTree('p1', qb.x + 80, qb.y + 3)
    check('an ancestor cannot be dropped into its descendant', !st.line && (await pageOf('p1')).parent == null, st)
    // 사이드바 안에서 줄을 옮기는 것은 그대로
    await tw(); await page.click('.tree .tnode[data-id="p1"]'); await page.waitForTimeout(120); await settle()
    const t4 = await box('.tree .tnode[data-id="p4"]')
    await dragTree('p4', t4.x + 60, (await box('.tree .tnode[data-id="p1"]')).y + 3)
    check('tree reorder inside the sidebar still works', (await pageOf('p4')).parent == null && (await doc()).pages.filter((p) => !p.parent).map((p) => p.id).join() === 'p4,p1', (await doc()).pages.map((p) => p.id + ':' + p.parent))

    // ---- 3. 접힌 사이드바 엿보기 ----
    const sb = () => page.evaluate(() => { const r = document.querySelector('.sidebar').getBoundingClientRect(); const c = document.body.classList; return { hidden: c.contains('side-hidden'), peek: c.contains('side-peek'), x: Math.round(r.x), w: Math.round(r.width), main: Math.round(document.querySelector('.main').getBoundingClientRect().x) } })
    await page.mouse.move(700, 400)
    await page.keyboard.press('Control+\\'); await page.waitForTimeout(80); await settle()
    let s = await sb()
    check('Ctrl+\\ collapses the sidebar', s.hidden && !s.peek && s.w === 0, s)
    await page.mouse.move(3, 300, { steps: 4 }); await page.waitForTimeout(260); await settle()
    s = await sb()
    check('hovering the left edge shows the sidebar over the page', s.hidden && s.peek && s.x === 0 && s.w > 150 && s.main === 0, s)
    await page.mouse.move(120, 320, { steps: 4 }); await page.waitForTimeout(500)
    check('it stays while the mouse is on it', (await sb()).peek)
    await page.mouse.move(700, 320, { steps: 4 }); await page.waitForTimeout(600); await settle()
    s = await sb()
    check('leaving it hides it again', s.hidden && !s.peek && s.w === 0, s)
    await page.mouse.move(400, 400); await page.mouse.move(2, 400); await page.waitForTimeout(40); await page.mouse.move(400, 400); await page.waitForTimeout(300)
    check('only passing over the edge does not open it', !(await sb()).peek)
    // 사이드바 단추에 올리면 바로 열리고, 누르면 그 자리에 붙는다
    const tg = await box('.side-toggle')
    await page.mouse.move(tg.x + tg.width / 2, tg.y + tg.height / 2, { steps: 3 }); await page.waitForTimeout(60); await settle()
    check('hovering the sidebar button opens it', (await sb()).peek)
    await page.mouse.click(tg.x + tg.width / 2, tg.y + tg.height / 2); await page.waitForTimeout(80); await settle()
    s = await sb()
    check('clicking the button while peeking docks it', !s.hidden && !s.peek && s.x === 0 && s.main > 150, s)
    await page.mouse.click(tg.x + tg.width / 2, tg.y + tg.height / 2); await page.waitForTimeout(400); await settle()
    s = await sb()
    check('collapsing with the mouse on the button does not reopen it at once', s.hidden && !s.peek, s)
    await page.mouse.move(500, 300, { steps: 3 }); await page.mouse.move(tg.x + tg.width / 2, tg.y + tg.height / 2, { steps: 3 }); await page.waitForTimeout(60)
    check('leaving and coming back opens it again', (await sb()).peek)
    // 엿보는 사이드바에서 연 메뉴가 닫힐 때까지는 걷지 않는다
    const nd = await box('.tree .tnode[data-id="p1"]')
    await page.mouse.move(nd.x + 60, nd.y + nd.height / 2, { steps: 3 })
    await page.click('.tree .tnode[data-id="p1"]', { button: 'right' }); await page.waitForSelector('.menu')
    await page.mouse.move(900, 600, { steps: 4 }); await page.waitForTimeout(700)
    check('an open menu keeps it shown', (await sb()).peek && !!(await page.$('.menu')))
    await page.keyboard.press('Escape'); await page.mouse.move(905, 600); await page.waitForTimeout(700); await settle()
    check('after the menu closes it hides', !(await sb()).peek)
    // 엿보는 사이드바에서 Ctrl+\ → 그 자리에 붙는다
    await page.mouse.move(3, 300, { steps: 3 }); await page.waitForTimeout(260)
    await page.keyboard.press('Control+\\'); await page.waitForTimeout(80); await settle()
    s = await sb()
    check('Ctrl+\\ while peeking docks it', !s.hidden && !s.peek && s.main > 150, s)
    // 좁은 창에서는 엿보기를 쓰지 않는다(사이드바가 원래 본문을 덮는다)
    await page.keyboard.press('Control+\\'); await page.waitForTimeout(80)
    await page.setViewportSize({ width: 700, height: 800 }); await page.waitForTimeout(80)
    await page.mouse.move(400, 300); await page.mouse.move(3, 300, { steps: 3 }); await page.waitForTimeout(260)
    check('no peek in a narrow window', !(await sb()).peek)
    check('no page errors', errors.length === 0, errors)
  } catch (e) {
    check('test ran without throwing', false, e.stack || String(e))
  } finally {
    await browser.close()
    process.exit(fails() ? 1 : 0)
  }
})()
