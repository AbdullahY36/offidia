// 실행 취소: 표 칸 · 다단 · 동기화 블록 · 블록 선택 · 캡션 입력 도우미
const { open } = require('./lib/core-env')
;(async () => {
  const { page, ok, load, blocks, ev, paste, done } = await open()
  const Z = async () => { await page.keyboard.press('Control+z'); await page.waitForTimeout(80) }
  const Y = async () => { await page.keyboard.press('Control+Shift+z'); await page.waitForTimeout(80) }
  const caret = () => ev('JSON.stringify(captureCaret())').then(JSON.parse)
  const idle = () => page.waitForTimeout(1150)
  const pagesJson = () => ev('JSON.stringify(S.doc.pages, (k, v) => (k === "updated" ? undefined : v))')
  const fresh = async (bl, extra) => { await load(bl, extra); await ev('S.undo.length = 0; S.redo.length = 0; endRun()') }
  const DOC = [
    { id: 't', type: 'table', hrow: true, rows: [['h1', 'h2'], ['a', 'b']] },
    { id: 'cs', type: 'columns' }, { id: 'c1', type: 'column', indent: 1 }, { id: 'k1', type: 'p', html: 'left', indent: 2 },
    { id: 'c2', type: 'column', indent: 1 }, { id: 'k2', type: 'p', html: 'right', indent: 2 },
    { id: 's1', type: 'synced', sync: 'g1', orig: true }, { id: 'sk', type: 'p', html: 'synced', indent: 1 },
    { id: 'cd', type: 'code', text: 'x', lang: '', caption: '' },
    { id: 'im', type: 'image', src: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', caption: 'cap' },
    { id: 'z1', type: 'p', html: 'one' }, { id: 'z2', type: 'p', html: 'two' }, { id: 'z3', type: 'p', html: 'three' },
  ]
  const P2 = [{ id: 'p2', title: '둘', icon: '', parent: null, blocks: [{ id: 's2', type: 'synced', sync: 'g1' }] }]
  await fresh(DOC, P2)
  const keys = await page.evaluate(() => [...document.querySelectorAll('[data-edit]')].map((e) => e.dataset.edit))
  const base = await pagesJson()

  // 표 칸
  const cellKey = keys.find((k) => k.startsWith('t:c:') && k.endsWith('1:0')) || keys.find((k) => k.startsWith('t:c:'))
  await page.click(`[data-edit="${cellKey}"]`); await page.keyboard.press('End'); await page.keyboard.type('XY'); await idle()
  ok(JSON.stringify((await blocks())[0].rows).includes('aXY'), 'cell typed', (await blocks())[0].rows)
  await Z(); ok(await pagesJson() === base, 'cell undo → original', (await blocks())[0].rows)
  ok(JSON.stringify(await caret()) === JSON.stringify({ key: cellKey, offset: 1 }), 'cell caret restored', await caret())
  await Y(); ok(JSON.stringify((await blocks())[0].rows).includes('aXY'), 'cell redo'); await Z()
  // 칸에서 자동 바꿈
  await page.click(`[data-edit="${cellKey}"]`); await page.keyboard.press('End'); await page.keyboard.type(' -> **b** :fire:'); await idle()
  ok((await blocks())[0].rows[1][0] === 'a → <b>b</b> 🔥', 'cell assists', (await blocks())[0].rows[1][0])
  let n = 0; while (await ev('S.undo.length') > 0 && n++ < 20) await Z()
  ok(await pagesJson() === base, 'cell assists undo all → original', (await blocks())[0].rows)

  // 다단 안
  await page.click('[data-edit="k1"]'); await page.keyboard.press('End'); await page.keyboard.type('!'); await page.keyboard.press('Enter'); await page.keyboard.type('new'); await idle()
  let bl = await blocks()
  ok(bl.find((b) => b.id === 'k1').html === 'left!' && bl[bl.findIndex((b) => b.id === 'k1') + 1].html === 'new' && bl[bl.findIndex((b) => b.id === 'k1') + 1].indent === 2, 'column typing + enter stays in column', bl.slice(1, 7))
  await Z(); await Z(); await Z()
  ok(await pagesJson() === base, 'column undo → original')
  ok((await caret()).key === 'k1' && (await caret()).offset === 4, 'column caret restored', await caret())

  // 동기화 블록: 원본을 고치면 사본도, 실행 취소도 함께
  await page.click('[data-edit="sk"]'); await page.keyboard.press('End'); await page.keyboard.type('++'); await idle()
  const p2 = async () => (await blocks('p2')).map((b) => b.id + ':' + (b.html || ''))
  ok((await p2()).join() === 's2:,sk@s2:synced++', 'copy follows original', await p2())
  await Z(); ok(await pagesJson() === base, 'synced undo → both original', await p2())
  await Y(); ok((await p2()).join() === 's2:,sk@s2:synced++' && (await blocks()).find((b) => b.id === 'sk').html === 'synced++', 'synced redo', await p2()); await Z()
  // 사본 쪽에서 고치기
  await page.evaluate(() => { location.hash = '#p/p2' }); await page.waitForTimeout(100)
  await page.click('[data-edit="sk@s2"]'); await page.keyboard.press('End'); await page.keyboard.type('zz'); await idle()
  ok((await blocks()).find((b) => b.id === 'sk').html === 'syncedzz', 'original follows copy', (await blocks()).find((b) => b.id === 'sk'))
  await Z(); ok(await pagesJson() === base, 'copy-side undo → original')
  ok((await caret()) && (await caret()).key === 'sk@s2', 'copy caret restored', await caret())
  await page.evaluate(() => { location.hash = '#p/p1' }); await page.waitForTimeout(100)

  // 블록 선택 지우기 → 실행 취소 → 선택 복원
  await ev('S.undo.length = 0')
  await page.click('[data-edit="z1"]'); await page.keyboard.press('Escape'); await page.keyboard.press('Shift+ArrowDown'); await page.waitForTimeout(50)
  ok(await ev('BS.ids.join()') === 'z1,z2', 'selected two', await ev('BS.ids.join()'))
  await page.keyboard.press('Delete'); await page.waitForTimeout(80)
  ok(!(await blocks()).some((b) => b.id === 'z1' || b.id === 'z2'), 'deleted')
  await Z(); ok(await pagesJson() === base, 'delete undo → original')
  ok(await ev('BS.ids.join()') === 'z1,z2', 'block selection restored after undo', await ev('BS.ids.join()'))
  ok(await page.locator('.blk.bsel').count() === 2, 'selection painted')
  await Y(); ok(!(await blocks()).some((b) => b.id === 'z1'), 'redo delete'); await Z()
  // 선택 옮기기(Ctrl+Shift+↓) 실행 취소
  await page.click('[data-edit="z1"]'); await page.keyboard.press('Escape'); await page.keyboard.press('Control+Shift+ArrowDown'); await page.waitForTimeout(80)
  ok((await blocks()).slice(-3).map((b) => b.id).join() === 'z2,z1,z3', 'moved', (await blocks()).slice(-3).map((b) => b.id))
  await Z(); ok(await pagesJson() === base, 'move undo')
  ok(await ev('BS.ids.join()') === 'z1', 'selection restored after move undo', await ev('BS.ids.join()'))

  // 캡션: 자동 바꿈 · :이모지: · 굵게 · @ 메뉴
  for (const id of ['cd', 'im']) {
    await page.keyboard.press('Escape')
    const sel = `[data-edit="${id}:caption"]`
    if (id === 'cd') { await ev('openCodeCaption("cd")'); await page.waitForTimeout(60) }
    if (!(await page.locator(sel).count())) { ok(false, id + ' caption editable exists'); continue }
    await page.locator(sel).click({ force: true }); await page.keyboard.press('End')
    await page.keyboard.type(' -> :fire: **b** x'); await idle()
    const cap = (await blocks()).find((b) => b.id === id).caption
    ok(cap === (id === 'im' ? 'cap' : '') + ' → 🔥 <b>b</b> x', id + ' caption assists', cap)
    await page.keyboard.type(' =>'); await page.waitForTimeout(50); await page.keyboard.press('Backspace'); await page.waitForTimeout(50)
    ok((await blocks()).find((b) => b.id === id).caption.endsWith(' =&gt;'), id + ' caption backspace reverts auto', (await blocks()).find((b) => b.id === id).caption)
    await page.keyboard.type(' :smi'); await page.waitForTimeout(100)
    ok(await page.locator('.menu .item').count() > 0, id + ' caption emoji menu opens')
    await page.keyboard.press('Enter'); await page.waitForTimeout(80)
    ok(/😄|😃|😊|🙂/.test((await blocks()).find((b) => b.id === id).caption), id + ' caption emoji picked', (await blocks()).find((b) => b.id === id).caption)
    await page.keyboard.type(' @'); await page.waitForTimeout(120)
    ok(await page.locator('.menu .item').count() > 0, id + ' caption @ menu opens')
    await page.keyboard.type('둘'); await page.waitForTimeout(120); await page.keyboard.press('Enter'); await page.waitForTimeout(100)
    ok(/data-page="p2"/.test((await blocks()).find((b) => b.id === id).caption), id + ' caption page mention inserted', (await blocks()).find((b) => b.id === id).caption)
    ok((await blocks()).length === DOC.length, id + ' Enter in menu did not add a block', (await blocks()).length)
    n = 0; while (await ev('S.undo.length') > 0 && n++ < 30) await Z()
    ok(await pagesJson() === base, id + ' caption undo all → original', (await blocks()).find((b) => b.id === id).caption)
  }
  await done()
})()
