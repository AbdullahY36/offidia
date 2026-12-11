// 마무리 점검: 잠긴 페이지에서 고른 블록의 키(바꾸는 키는 막고 복사는 허용), 잠긴 페이지에 파일을 끌어다 놓기(수정 시각 그대로),
// 잠긴 페이지로 만든 템플릿(편집용 페이지·새 페이지는 잠기지 않는다), Ctrl+D는 자식까지 복제
const { open } = require('./lib/core-env')
const OLD = '2020-01-01T00:00:00.000Z'
const DOC = { format: 'offidia/notes', version: 1, docId: 'qa7', title: 'T', home: 'pL', pages: [
  { id: 'pL', title: 'Locked', icon: '', parent: null, locked: true, updated: OLD, blocks: [
    { id: 'a', type: 'p', html: 'alpha' }, { id: 'b', type: 'p', html: 'beta' }, { id: 'c', type: 'p', html: 'gamma', indent: 1 }, { id: 'd', type: 'p', html: 'delta' }] },
  { id: 'pK', title: 'Kid', icon: '', parent: 'pL', locked: true, blocks: [{ id: 'k1', type: 'p', html: 'kid' }] },
  { id: 'pU', title: 'Open', icon: '', parent: null, blocks: [
    { id: 't1', type: 'toggle', html: 'parent', open: true }, { id: 't2', type: 'p', html: 'child', indent: 1 }, { id: 't3', type: 'todo', html: 'grand', indent: 2 }, { id: 't4', type: 'p', html: 'after' }] },
] }
;(async () => {
  const { page, ok, ev, done } = await open()
  const w8 = (ms = 150) => page.waitForTimeout(ms)
  const doc = () => page.evaluate(() => window.offidia.doc())
  const pg = async (id) => (await doc()).pages.find((p) => p.id === id)
  const go = async (id) => { await page.evaluate((i) => { location.hash = '#p/' + i }, id); await w8(200) }
  ok(await page.evaluate((d) => window.offidia.loadDoc(JSON.stringify(d)), DOC), 'loadDoc')
  await go('pL')

  // ---- 잠긴 페이지에서 고른 블록 ----
  const before = JSON.stringify((await pg('pL')).blocks)
  const sel = async () => { await ev(`selectBlocks(['b', 'c'])`); await w8(60) }
  for (const key of ['Delete', 'Backspace', 'Tab', 'Shift+Tab', 'Control+d', 'Control+Shift+ArrowUp', 'Control+Shift+ArrowDown', 'Control+Alt+1', 'Control+x', 'Control+v', 'x']) {
    await sel()
    await page.keyboard.press(key); await w8(80)
    ok(JSON.stringify((await pg('pL')).blocks) === before, `locked: ${key} on selected blocks changes nothing`, (await pg('pL')).blocks)
  }
  await sel()
  await page.evaluate(() => navigator.clipboard.writeText('zzz')).catch(() => {})
  await page.keyboard.press('Control+c'); await w8(100)
  const clip = await page.evaluate(() => navigator.clipboard.readText()).catch((e) => 'ERR ' + e.message)
  ok(/beta/.test(clip) && /gamma/.test(clip), 'locked: copy of selected blocks still works', clip)
  await page.keyboard.press('ArrowDown'); await w8(60)
  ok(JSON.stringify(await ev(`BS.ids`)) === '["d"]', 'locked: arrow keys still move the selection', await ev(`BS.ids`))
  await page.keyboard.press('Escape'); await w8(60)
  ok((await ev(`BS.ids.length`)) === 0, 'locked: Escape clears the selection')
  ok((await pg('pL')).updated === OLD, 'locked: updated untouched so far', (await pg('pL')).updated)

  // ---- 잠긴 페이지에 .txt 끌어다 놓기 ----
  const n0 = (await doc()).pages.length
  await page.evaluate(() => {
    const dt = new DataTransfer()
    dt.items.add(new File(['first line\n\nsecond line'], 'dropped-note.txt', { type: 'text/plain' }))
    const t = document.querySelector('.blk') || document.body
    t.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }))
  })
  await page.waitForFunction((n) => window.offidia.doc().pages.length > n, n0, { timeout: 5000 }).catch(() => {})
  await w8(300)
  const d1 = await doc(), fresh = d1.pages.find((p) => /dropped-note/.test(p.title))
  ok(!!fresh && !fresh.locked, 'drop on locked page: imported as a new page', d1.pages.map((p) => p.title))
  const L1 = d1.pages.find((p) => p.id === 'pL')
  ok(L1.updated === OLD, 'drop on locked page: locked page updated unchanged', L1.updated)
  ok(JSON.stringify(L1.blocks) === before && L1.locked === true, 'drop on locked page: locked page content unchanged')
  await page.keyboard.press('Escape'); await w8(100)
  await page.evaluate(() => { const b = document.querySelector('.modal-back'); if (b) b.remove() })
  // 잠그기·풀기 자체는 계속 된다, 풀고 나면 수정 시각이 다시 움직인다
  await go('pL')
  await ev(`commit(() => { delete pageById('pL').locked })`); await w8(100)
  await ev(`selectBlocks(['d'])`); await page.keyboard.press('Delete'); await w8(100)
  const L2 = await pg('pL')
  ok(L2.blocks.length === 3 && L2.updated !== OLD, 'unlocked: Delete on selection works and updated moves', L2)
  await ev(`undo()`); await ev(`commit(() => { pageById('pL').locked = true })`); await w8(100)

  // ---- 잠긴 페이지로 만든 템플릿 ----
  const tplId = await page.evaluate(() => window.offidia.templates.saveFrom('pL')); await w8(150)
  ok(!!tplId, 'template saved from locked page')
  const tp = (await doc()).templates.find((t) => t.id === tplId)
  ok(tp.pages.length === 2 && tp.pages.every((p) => !('locked' in p)), 'template pages carry no lock', tp.pages.map((p) => [p.title, p.locked]))
  ok((await pg('pL')).locked === true && (await pg('pK')).locked === true, 'source pages stay locked')
  const newId = await page.evaluate((t) => window.offidia.templates.create(t), tplId); await w8(250)
  const np = await pg(newId)
  ok(np && !np.locked && np.blocks.length === 4, 'page made from the template is not locked', np)
  ok((await doc()).pages.filter((p) => p.parent === newId).every((p) => !p.locked), 'its sub-page is not locked either')
  ok(await page.evaluate(() => { const e = document.querySelector('.blk [contenteditable="true"]'); return !!e }), 'new page is editable on screen')
  const edId = await ev(`editTemplate(${JSON.stringify(tplId)})`); await w8(250)
  const ep = await pg(edId)
  ok(ep && ep.tplEdit === tplId && !ep.locked, 'template edit page is not locked', ep && [ep.tplEdit, ep.locked])
  await page.click('.blk[data-id] [contenteditable="true"]'); await page.keyboard.press('End'); await page.keyboard.type('!!'); await w8(1200)
  ok(/!!/.test(JSON.stringify((await pg(edId)).blocks)), 'template edit page accepts typing')
  await ev(`closeTplEdit(${JSON.stringify(edId)}, true)`); await w8(200)
  const tp2 = (await doc()).templates.find((t) => t.id === tplId)
  ok(/!!/.test(JSON.stringify(tp2.pages)) && tp2.pages.every((p) => !p.locked), 'edited template saved, still without lock')
  // 예전에 잠금이 든 채 저장된 템플릿: 새 페이지·편집용 페이지에서 풀린다
  await ev(`commit(() => setExtra('templates', templatesOf().map((t) => ({ ...t, pages: t.pages.map((p) => ({ ...p, locked: true })) }))), { render: false })`)
  const newId2 = await page.evaluate((t) => window.offidia.templates.create(t), tplId); await w8(200)
  ok(!(await pg(newId2)).locked, 'old template with a stored lock: new page is not locked')

  // ---- Ctrl+D: 자식이 있는 블록은 자식까지 ----
  await go('pU')
  await page.click('.blk[data-id="t1"] [contenteditable="true"]'); await page.keyboard.press('Control+d'); await w8(200)
  const ub = (await pg('pU')).blocks
  ok(ub.length === 7 && ub.map((b) => b.html).join('|') === 'parent|child|grand|parent|child|grand|after', 'Ctrl+D duplicates block with its children', ub.map((b) => b.html))
  ok(ub.slice(3, 6).map((b) => b.indent || 0).join() === '0,1,2' && ub[3].type === 'toggle' && ub[3].open === true && new Set(ub.map((b) => b.id)).size === 7, 'copy keeps indent/type/open, ids are new', ub)
  await ev(`undo()`); await w8(100)
  ok((await pg('pU')).blocks.length === 4, 'Ctrl+D undone in one step')
  await done()
})()
