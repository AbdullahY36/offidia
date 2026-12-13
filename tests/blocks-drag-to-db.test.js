// 블록을 손잡이로 끌어 데이터베이스에 놓기: 인라인 DB의 표·보드·필터 보기, 사이드바의 DB, 하위 페이지, 여러 블록, 실행 취소, 고리 막기
const { ok, boot } = require('./lib/db-env')
const ST = [{ id: 'o1', name: '할 일', color: 'default', group: 'todo' }, { id: 'o2', name: '진행', color: 'blue', group: 'doing' }, { id: 'o3', name: '완료', color: 'green', group: 'done' }]
const mkDoc = () => ({ format: 'offidia/notes', version: 1, docId: 'drag-db', title: 'T', home: 'pH', pages: [
  { id: 'pH', title: 'Host', icon: '', parent: null, blocks: [
    { id: 'a', type: 'h2', html: 'Alpha <b>bold</b>' }, { id: 'a1', type: 'p', html: 'kid', indent: 1 }, { id: 'a2', type: 'p', html: 'grandkid', indent: 2 },
    { id: 'b', type: 'p', html: 'Beta' }, { id: 'hr', type: 'divider' }, { id: 'sp', type: 'page', page: 'pS' },
    { id: 'c', type: 'p', html: 'Gamma' }, { id: 'e', type: 'p', html: 'Epsilon' }, { id: 'm1', type: 'todo', html: 'M1' }, { id: 'm2', type: 'p', html: 'M2' },
    { id: 'b2', type: 'database', db: 'pD' }, { id: 'z', type: 'p', html: 'tail' }] },
  { id: 'pS', title: 'Sub', icon: '', parent: 'pH', blocks: [{ id: 's1', type: 'p', html: 'sub body' }] },
  { id: 'pD', title: 'Tasks', icon: '', parent: 'pH', blocks: [], db: {
    props: [{ id: 'title', name: '이름', type: 'title' }, { id: 'st', name: '상태', type: 'status', options: ST }],
    views: [{ id: 'v1', name: '표', type: 'table' }, { id: 'v3', name: '보드', type: 'board', group: 'st' }, { id: 'v5', name: '진행만', type: 'table', filters: [{ prop: 'st', op: 'is', value: 'o2' }] }] } },
  { id: 'r1', title: 'A', icon: '', parent: 'pD', blocks: [], props: { st: 'o1' } },
  { id: 'r2', title: 'B', icon: '', parent: 'pD', blocks: [], props: { st: 'o2' } },
  { id: 'r3', title: 'C', icon: '', parent: 'pD', blocks: [], props: { st: 'o3' } },
] })

;(async () => {
  const { page, ev, load, doc, view, drag, done } = await boot()
  await page.setViewportSize({ width: 1500, height: 1300 }) // DB에 행을 더한 뒤에도 맨 아래 블록의 손잡이에 닿을 수 있게 한다.
  const host = async () => (await doc()).pages.find((p) => p.id === 'pH').blocks.map((b) => b.id)
  const rows = async () => (await doc()).pages.filter((p) => p.parent === 'pD')
  const handleOf = async (id) => {
    const b = await page.locator(`.blk[data-id="${id}"]`).boundingBox()
    await page.mouse.move(b.x + 40, b.y + Math.min(12, b.height / 2)); await page.waitForSelector('.gutter:not([hidden])')
    const g = await page.locator('.gutter .g-handle').boundingBox()
    return { x: g.x + g.width / 2, y: g.y + g.height / 2 }
  }
  const rowBox = async (id) => page.locator(`.blk[data-id="b2"] .db-tr[data-row="${id}"]`).boundingBox()
  try {
    await load(mkDoc(), '#p/pH')
    await page.mouse.move(5, 5)

    // 1) 머리글 블록(하위 블록 포함)을 표의 A와 B 사이에: 글이 제목, 하위 블록이 본문(들여쓰기 한 단계 줄어듦)
    let r2 = await rowBox('r2')
    await drag(await handleOf('a'), { x: r2.x + r2.width / 2, y: r2.y + 4 })
    let rs = await rows(), nw = rs.find((p) => !['r1', 'r2', 'r3'].includes(p.id))
    ok(nw && nw.title === 'Alpha bold', 'text block becomes row titled by its text', nw && nw.title)
    ok(rs.map((p) => p.id).join() === ['r1', nw && nw.id, 'r2', 'r3'].join(), 'row placed where dropped', rs.map((p) => p.title))
    ok(nw && nw.blocks.map((b) => b.id + ':' + (b.indent || 0)).join() === 'a1:0,a2:1', 'children become row body, outdented', nw && nw.blocks)
    ok(!(await host()).some((id) => id === 'a' || id === 'a1' || id === 'a2'), 'blocks removed from page', await host())
    ok(await page.locator('.toast').filter({ hasText: 'Tasks' }).count() > 0, 'toast names the database')

    // 2) 실행 취소 한 번이면 원래대로
    await ev(() => undo()); await page.waitForTimeout(150)
    ok((await host()).slice(0, 3).join() === 'a,a1,a2' && (await rows()).length === 3, 'undo restores blocks and rows')

    // 3) 사이드바의 데이터베이스에 놓기: 맨 끝 행으로
    await ev(() => { S.expanded.add('pH'); renderTree() }); await page.waitForTimeout(80)
    const node = await page.locator('.tnode[data-id="pD"]').boundingBox()
    await drag(await handleOf('b'), { x: node.x + node.width / 2, y: node.y + node.height / 2 })
    rs = await rows()
    ok(rs.length === 4 && rs[3].title === 'Beta', 'sidebar DB node: block becomes last row', rs.map((p) => p.title))
    ok(!(await doc()).pages.find((p) => p.id === 'pD').blocks.length, 'DB page keeps no hidden blocks')

    // 4) 하위 페이지 블록: 그 페이지가 그대로 행이 된다
    let r3 = await rowBox('r3')
    await drag(await handleOf('sp'), { x: r3.x + r3.width / 2, y: r3.y + r3.height - 3 })
    const pS = (await doc()).pages.find((p) => p.id === 'pS')
    rs = await rows()
    ok(pS.parent === 'pD' && pS.blocks[0].html === 'sub body', 'sub page moves into DB as a row', pS.parent)
    ok(rs.map((p) => p.id).indexOf('pS') === rs.map((p) => p.id).indexOf('r3') + 1, 'sub page placed after drop row', rs.map((p) => p.id))
    ok(!(await host()).includes('sp'), 'page link block removed')

    // 5) 글이 없는 블록(구분선): 제목 없는 행의 본문으로
    r3 = await rowBox('r1')
    await drag(await handleOf('hr'), { x: r3.x + r3.width / 2, y: r3.y + 4 })
    rs = await rows()
    ok(rs[0].title === '' && rs[0].blocks.length === 1 && rs[0].blocks[0].id === 'hr', 'non-text block goes into untitled row body', rs[0])

    // 6) 보드: 놓은 칸의 상태가 된다
    await view('v3')
    const col = await page.locator('.blk[data-id="b2"] .db-col[data-col="o1"]').boundingBox()
    await drag(await handleOf('c'), { x: col.x + col.width / 2, y: col.y + col.height - 20 })
    const g = (await rows()).find((p) => p.title === 'Gamma')
    ok(g && g.props.st === 'o1', 'board column sets group value', g && g.props)

    // 7) 필터가 있는 보기: 필터 값으로 채워 바로 보이게
    await view('v5')
    let body = await page.locator('.blk[data-id="b2"] .db-body').boundingBox()
    await drag(await handleOf('e'), { x: body.x + body.width / 2, y: body.y + body.height / 2 })
    const ep = (await rows()).find((p) => p.title === 'Epsilon')
    ok(ep && ep.props.st === 'o2', 'filtered view fills filter value', ep && ep.props)
    ok(await page.locator('.blk[data-id="b2"] .db-tr').filter({ hasText: 'Epsilon' }).count() === 1, 'new row visible in filtered view')

    // 8) 여러 블록: 블록마다 행 하나, 순서대로
    await view('v1')
    await ev(() => selectBlocks(['m1', 'm2'], { scroll: false })); await page.waitForTimeout(60)
    r2 = await rowBox('r2')
    await drag(await handleOf('m1'), { x: r2.x + r2.width / 2, y: r2.y + 4 })
    rs = await rows()
    const i1 = rs.findIndex((p) => p.title === 'M1'), i2 = rs.findIndex((p) => p.title === 'M2'), ib = rs.findIndex((p) => p.id === 'r2')
    ok(i1 >= 0 && i2 === i1 + 1 && ib === i2 + 1, 'each selected block becomes its own row, in order', rs.map((p) => p.title))
    ok(!(await host()).some((id) => id === 'm1' || id === 'm2'), 'selected blocks removed')

    // 9) DB의 머리(제목) 위는 DB 안이 아니라 DB 블록 앞자리
    const head = await page.locator('.blk[data-id="b2"] .db-head').boundingBox()
    const before = (await rows()).length
    await drag(await handleOf('z'), { x: head.x + 60, y: head.y + head.height / 2 })
    const hb = await host()
    ok(hb.indexOf('z') === hb.indexOf('b2') - 1 && (await rows()).length === before, 'drop on DB header reorders instead', hb)

    // 10) DB 블록을 자기 DB(사이드바)에 놓으면 막는다
    const node2 = await page.locator('.tnode[data-id="pD"]').boundingBox()
    await drag(await handleOf('b2'), { x: node2.x + node2.width / 2, y: node2.y + node2.height / 2 })
    const d = await doc()
    ok(d.pages.find((p) => p.id === 'pH').blocks.some((b) => b.id === 'b2') && d.pages.find((p) => p.id === 'pD').parent === 'pH', 'DB cannot move into itself')
    ok(await page.locator('.toast').filter({ hasText: /자기 안|into itself/ }).count() > 0, 'cycle refused with toast')

    // 11) 끌기가 끝나면 표시가 남지 않는다
    ok(await page.locator('.db.block-drop, .db .drop-on').count() === 0, 'drop highlight cleared')

    // 12) DB 본문의 오른쪽 끝(40px)은 예전처럼 옆에 새 열을 만드는 자리
    const nRows = (await rows()).length, blk = await page.locator('.blk[data-id="b2"]').boundingBox()
    body = await page.locator('.blk[data-id="b2"] .db-body').boundingBox()
    await drag(await handleOf('a'), { x: blk.x + blk.width - 10, y: body.y + body.height / 2 })
    const types = (await doc()).pages.find((p) => p.id === 'pH').blocks.map((b) => b.type)
    ok(types.includes('columns') && (await rows()).length === nRows, 'right edge of DB body still makes columns', types)
  } catch (e) { console.log('EXC', e.stack); ok(false, 'no exception') }
  await done()
})()
