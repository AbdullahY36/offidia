// 실행 취소 묶음: 타이핑, IME, 붙여넣기, 자동 바꿈, 인라인 수식, 캐럿 복원
const { open } = require('./lib/core-env')
;(async () => {
  const { page, ok, load, blocks, ev, paste, done } = await open()
  const cdp = await page.context().newCDPSession(page)
  const html = async (id) => (await blocks()).find((b) => b.id === id).html
  const Z = async () => { await page.keyboard.press('Control+z'); await page.waitForTimeout(60) }
  const Y = async () => { await page.keyboard.press('Control+Shift+z'); await page.waitForTimeout(60) }
  const caret = () => ev('JSON.stringify(captureCaret())').then(JSON.parse)
  const idle = () => page.waitForTimeout(1150)
  const fresh = async (bl) => { await load(bl); await ev('S.undo.length = 0; S.redo.length = 0; endRun()') }
  const ulen = () => ev('S.undo.length')

  // 1. 빈 문단에 타이핑 → Ctrl+Z 한 번에 비어야 한다
  await fresh([{ id: 'a', type: 'p', html: '' }])
  await page.click('[data-edit="a"]'); await page.keyboard.type('abc'); await idle()
  ok(await html('a') === 'abc', 'typed')
  ok(await ulen() === 1, 'one undo step for one run', await ulen())
  await Z(); ok(await html('a') === '', 'undo removes whole run incl. first char', await html('a'))
  await Y(); ok(await html('a') === 'abc', 'redo restores run')
  ok((await caret()).offset === 3, 'redo caret at end', await caret())

  // 2. 글 중간에 타이핑 → 실행 취소 뒤 캐럿이 치기 전 자리로
  await fresh([{ id: 'a', type: 'p', html: 'XY' }, { id: 'b', type: 'p', html: 'second' }])
  await page.click('[data-edit="a"]'); await page.keyboard.press('Home'); await page.keyboard.press('ArrowRight')
  await page.keyboard.type('hello'); await idle()
  ok(await html('a') === 'XhelloY', 'typed mid')
  await Z(); ok(await html('a') === 'XY', 'undo mid', await html('a'))
  ok(JSON.stringify(await caret()) === '{"key":"a","offset":1}', 'caret restored to pre-typing position', await caret())
  // 두 런(쉬었다 치기) → 두 번
  await page.keyboard.type('12'); await idle(); await page.keyboard.type('34'); await idle()
  ok(await html('a') === 'X1234Y', 'two runs')
  await Z(); ok(await html('a') === 'X12Y', 'undo 2nd run', await html('a'))
  ok((await caret()).offset === 3, 'caret after 1st run', await caret())
  await Z(); ok(await html('a') === 'XY', 'undo 1st run')
  // 다른 블록으로 옮겨 치면 런이 갈린다
  await page.keyboard.type('p'); await page.click('[data-edit="b"]'); await page.keyboard.press('End'); await page.keyboard.type('q'); await idle()
  await Z(); ok(await html('b') === 'second' && await html('a') === 'XpY', 'undo in b only')
  await Z(); ok(await html('a') === 'XY', 'undo in a')

  // 3. 한글 IME 조합(CDP imeSetComposition)
  await fresh([{ id: 'a', type: 'p', html: '' }])
  await page.click('[data-edit="a"]')
  for (const t of ['ㅎ', '하', '한']) { await cdp.send('Input.imeSetComposition', { text: t, selectionStart: t.length, selectionEnd: t.length }); await page.waitForTimeout(30) }
  await cdp.send('Input.insertText', { text: '한' })
  for (const t of ['ㄱ', '그', '글']) { await cdp.send('Input.imeSetComposition', { text: t, selectionStart: t.length, selectionEnd: t.length }); await page.waitForTimeout(30) }
  await cdp.send('Input.insertText', { text: '글' }); await idle()
  ok(await html('a') === '한글', 'IME text in model', await html('a'))
  ok(await ulen() === 1, 'IME run is one undo step', await ulen())
  await Z(); ok(await html('a') === '', 'undo IME run leaves nothing', await html('a'))
  ok(await page.locator('[data-edit="a"]').innerText() === '' || (await page.locator('[data-edit="a"]').innerText()) === '\n', 'DOM empty after undo')
  // 글 뒤에 조합 → 쉬었다(런 끝) 조합 중 다시
  await fresh([{ id: 'a', type: 'p', html: 'ab' }])
  await page.click('[data-edit="a"]'); await page.keyboard.press('End')
  await cdp.send('Input.imeSetComposition', { text: '가', selectionStart: 1, selectionEnd: 1 }); await idle()
  await cdp.send('Input.imeSetComposition', { text: '각', selectionStart: 1, selectionEnd: 1 }); await page.waitForTimeout(30)
  await cdp.send('Input.insertText', { text: '각' }); await idle()
  ok(await html('a') === 'ab각', 'IME after pause', await html('a'))
  await Z(); const mid = await html('a'); await Z()
  ok(await html('a') === 'ab', 'IME undo all the way → original', [mid, await html('a')])

  // 4. 자동 바꿈
  await fresh([{ id: 'a', type: 'p', html: '' }])
  await page.click('[data-edit="a"]'); await page.keyboard.type('a->b'); await idle()
  ok(await html('a') === 'a→b', 'auto replace', await html('a'))
  await Z(); ok(await html('a') === 'a→', 'undo typing after replace', await html('a'))
  await Z(); ok(await html('a') === 'a-&gt;', 'undo replace → typed chars', await html('a'))
  await Z(); ok(await html('a') === '', 'undo to empty', await html('a'))
  // 바꾼 직후 Backspace
  await page.keyboard.type('x=>'); await page.waitForTimeout(50); ok(await html('a') === 'x⇒', 'replace =>')
  await page.keyboard.press('Backspace'); await page.waitForTimeout(50); ok(await html('a') === 'x=&gt;', 'backspace reverts replace', await html('a'))
  // :이모지:
  await fresh([{ id: 'a', type: 'p', html: '' }])
  await page.click('[data-edit="a"]'); await page.keyboard.type('hi :fire:'); await idle()
  ok(await html('a') === 'hi 🔥', 'emoji', await html('a'))
  await Z(); ok(await html('a') === 'hi :fire:', 'undo emoji', await html('a'))
  await Z(); ok(await html('a') === '', 'undo emoji typing', await html('a'))

  // 5. 인라인 수식 · 굵게
  await fresh([{ id: 'a', type: 'p', html: '' }])
  await page.click('[data-edit="a"]'); await page.keyboard.type('x $$a^2$$ y **b** z'); await idle()
  const h5 = await html('a')
  ok(/^x <span data-tex="a\^2">a\^2<\/span> y <b>b<\/b> z$/.test(h5), 'inline math + bold', h5)
  let n = 0; while (await ulen() > 0 && n++ < 20) await Z()
  ok(await html('a') === '', 'undo all inline rules → empty', await html('a'))
  ok(n <= 6, 'reasonable step count', n)
  n = 0; while (await ev('S.redo.length') > 0 && n++ < 20) await Y()
  ok(await html('a') === h5, 'redo all → same', await html('a'))

  // 6. 붙여넣기
  await fresh([{ id: 'a', type: 'p', html: 'AB' }])
  await page.click('[data-edit="a"]'); await page.keyboard.press('Home'); await page.keyboard.press('ArrowRight')
  await page.keyboard.type('t'); await paste({ 'text/plain': 'PASTE' }); await page.waitForTimeout(50); await page.keyboard.type('u'); await idle()
  ok(await html('a') === 'AtPASTEuB', 'type+paste+type', await html('a'))
  await Z(); ok(await html('a') === 'AB', 'single-line paste joins the typing run', await html('a'))
  ok((await caret()).offset === 1, 'caret back', await caret())
  await idle(); await paste({ 'text/plain': 'ONLY' }); await idle()
  ok(await html('a') === 'AONLYB', 'paste alone'); await Z(); ok(await html('a') === 'AB', 'undo paste alone', await html('a'))
  ok((await caret()).offset === 1, 'caret back after paste undo', await caret())
  await page.keyboard.type('k'); await paste({ 'text/plain': 'l1\nl2\n- l3' }); await page.waitForTimeout(80); await page.keyboard.type('m'); await idle()
  let bl = await blocks()
  ok(bl.map((b) => b.type + ':' + b.html).join('|') === 'p:Akl1|p:l2|bullet:l3mB', 'multi-line paste', bl.map((b) => b.type + ':' + b.html))
  await Z(); bl = await blocks(); ok(bl.map((b) => b.html).join('|') === 'Akl1|l2|l3B', 'undo typing after paste', bl.map((b) => b.html))
  await Z(); bl = await blocks(); ok(bl.map((b) => b.html).join('|') === 'AkB', 'undo paste', bl.map((b) => b.html))
  await Z(); bl = await blocks(); ok(bl.map((b) => b.html).join('|') === 'AB', 'undo typing before paste', bl.map((b) => b.html))

  // 7. 제목 · 코드 블록 · 캡션
  await fresh([{ id: 'a', type: 'p', html: 'x' }, { id: 'c', type: 'code', text: 'let a', lang: 'javascript', caption: '' }])
  await page.click('[data-edit="title"]'); await page.keyboard.press('End'); await page.keyboard.type('!!'); await idle()
  ok(await ev('curPage().title') === '테스트!!', 'title typed'); await Z(); ok(await ev('curPage().title') === '테스트', 'title undo', await ev('curPage().title'))
  await page.click('[data-edit="c"]'); await page.keyboard.press('Control+End'); await page.keyboard.type(' = 1'); await idle()
  ok((await blocks())[1].text === 'let a = 1', 'code typed', (await blocks())[1].text)
  await Z(); ok((await blocks())[1].text === 'let a', 'code undo', (await blocks())[1].text)
  // 서식 단축키는 타이핑 묶음과 따로
  await fresh([{ id: 'a', type: 'p', html: '' }])
  await page.click('[data-edit="a"]'); await page.keyboard.type('ab'); await page.keyboard.press('Control+a'); await page.keyboard.press('Control+b'); await page.waitForTimeout(60)
  ok(await html('a') === '<b>ab</b>', 'bold right after typing', await html('a'))
  await page.keyboard.press('End'); await page.keyboard.type('c'); await idle()
  await Z(); ok(await html('a') === '<b>ab</b>', 'undo typing after bold', await html('a'))
  await Z(); ok(await html('a') === 'ab', 'undo bold only', await html('a'))
  await Z(); ok(await html('a') === '', 'undo typing before bold', await html('a'))
  // 8. 줄 앞 마크다운 단축키 · 워크스페이스 이름
  await fresh([{ id: 'a', type: 'p', html: '' }])
  await page.click('[data-edit="a"]'); await page.keyboard.type('## 제목'); await idle()
  ok((await blocks())[0].type === 'h2' && await html('a') === '제목', 'md shortcut', await blocks())
  await Z(); ok((await blocks())[0].type === 'h2' && await html('a') === '', 'undo heading text', await blocks())
  await Z(); ok((await blocks())[0].type === 'p' && await html('a') === '## ', 'undo conversion', await blocks())
  await Z(); ok((await blocks())[0].type === 'p' && await html('a') === '', 'undo typed marks', await blocks())
  const ws = await ev('S.doc.title')
  await page.click('.ws-name'); await page.click('.doc-menu .item:has-text("이름 바꾸기")')
  await page.keyboard.press('End'); await page.keyboard.type('zz'); await idle()
  ok(await ev('S.doc.title') === ws + 'zz', 'ws title typed', await ev('S.doc.title'))
  await ev('undo()'); ok(await ev('S.doc.title') === ws, 'ws title undo → original', await ev('S.doc.title'))
  await done()
})()
