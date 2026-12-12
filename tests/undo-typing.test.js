// 글을 입력한 뒤 실행 취소: 입력 전 상태로 돌아가야 한다(빈 블록, 글이 있던 블록, 바로 누른 경우와 잠시 뒤 누른 경우), 다시 실행.
const H = require('./lib/harness'), { ok } = H
;(async () => {
  const { browser, page, errs } = await H.open({ kind: 'empty', edit: true })
  const fresh = async (first = '', second = '끝 글') => {
    ok(await page.evaluate(([first, second]) => window.offidia.loadDoc({ format: 'offidia/notes', version: 1, title: 't', home: 'p1', pages: [{ id: 'p1', title: '시험', parent: null, blocks: [{ id: 'b1', type: 'p', html: first }, { id: 'b2', type: 'p', html: second }] }] }), [first, second]), 'loadDoc')
    await page.waitForSelector('.blk[data-id="b1"] .txt')
  }
  const html = () => page.evaluate(() => window.offidia.doc().pages[0].blocks.map((b) => b.html))
  const undo = async () => { await page.keyboard.press('Control+z'); await page.waitForTimeout(100) }
  const redo = async () => { await page.keyboard.press('Control+Shift+z'); await page.waitForTimeout(100) }

  // 빈 블록에 입력 → 잠시 뒤 실행 취소
  await fresh()
  await page.click('.blk[data-id="b1"] .txt'); await page.keyboard.type('안녕 hello'); await page.waitForTimeout(1200)
  let h = await html()
  ok(h[0] === '안녕 hello', 'typing reaches model', h)
  await undo(); h = await html()
  ok(h[0] === '' && h[1] === '끝 글', 'empty block: undo after typing restores the empty block', h)
  await redo(); h = await html()
  ok(h[0] === '안녕 hello', 'empty block: redo brings the typed text back', h)
  await undo()
  await page.keyboard.type('abc def'); await page.waitForTimeout(1200); await undo(); h = await html()
  ok(h[0] === '' && h[1] === '끝 글', 'empty block: type again → undo restores the empty block', h)

  // 글이 있던 블록 끝에 입력 → 실행 취소
  await fresh()
  await page.click('.blk[data-id="b2"] .txt'); await page.keyboard.press('End'); await page.keyboard.type(' 추가'); await page.waitForTimeout(1200)
  h = await html()
  ok(h[1] === '끝 글 추가', 'append reaches model', h)
  await undo(); h = await html()
  ok(h[1] === '끝 글' && h[0] === '', 'existing text: undo after appending restores the original text', h)

  // 입력 직후 바로 실행 취소(저장 지연이 끝나기 전)
  await fresh()
  await page.click('.blk[data-id="b2"] .txt'); await page.keyboard.press('End'); await page.keyboard.type('XY'); await undo(); h = await html()
  ok(h[1] === '끝 글' && h.length === 2, 'existing text: immediate undo restores the original text', h)
  ok((await page.locator('.blk[data-id="b2"] .txt').innerText().catch(() => null)) === '끝 글', 'existing text: screen matches the model after undo')

  await fresh('앞 글', '<br>끝 글')
  await page.locator('[data-edit="b2"]').evaluate((el) => {
    el.focus()
    getSelection().collapse(el.lastChild, 0)
  })
  await page.keyboard.press('Backspace')
  h = await html()
  ok(h.length === 2 && h[0] === '앞 글' && h[1] === '끝 글', 'Backspace removes a leading line break before merging blocks', h)

  await fresh('앞 글<br>', '끝 글')
  await page.locator('[data-edit="b1"]').evaluate((el) => {
    el.focus()
    getSelection().collapse(el.firstChild, el.firstChild.length)
  })
  await page.keyboard.press('Delete')
  h = await html()
  ok(h.length === 2 && h[0] === '앞 글' && h[1] === '끝 글', 'Delete removes a trailing line break before merging blocks', h)

  await fresh('앞 글', '끝 글')
  await page.click('[data-edit="b1"]')
  await page.keyboard.press('End')
  await page.keyboard.press('Shift+Enter')
  h = await html()
  ok(h.length === 2 && h[0] === '앞 글\n', 'Shift+Enter saves exactly one line break at the end', h)
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('Delete')
  h = await html()
  ok(h.length === 2 && h[0] === '앞 글', 'one Delete removes the terminal soft break', h)
  await page.keyboard.press('Delete')
  h = await html()
  ok(h.length === 1 && h[0] === '앞 글끝 글', 'Delete at the actual block edge merges the next block', h)

  // 시작 문서의 인용 블록(서식이 섞인 페이지)에서도 같다
  const T2 = await H.open({ name: 'start.html', hash: '#p/p-demo', edit: true })
  const q = () => T2.page.evaluate(() => { const b = window.offidia.doc().pages.find((p) => p.id === 'p-demo').blocks.find((b) => b.type === 'quote'); return b && b.html })
  const q0 = await q()
  ok(typeof q0 === 'string' && q0.length > 0, 'start doc: quote block present', q0)
  await T2.page.locator('.blk[data-type="quote"] .txt').first().click(); await T2.page.keyboard.press('End'); await T2.page.keyboard.type(' 추가'); await T2.page.waitForTimeout(1200)
  ok((await q()) === q0 + ' 추가', 'start doc: append reaches model', await q())
  await T2.page.keyboard.press('Control+z'); await T2.page.waitForTimeout(100)
  ok((await q()) === q0, 'start doc: undo after appending restores the quote', await q())

  ok(!errs.length && !T2.errs.length, 'no console errors', [...errs, ...T2.errs].slice(0, 5))
  await H.closeAll(); process.exit(H.fails() ? 1 : 0)
})()
