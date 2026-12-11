// 코드 캡션 · 줄 바꿈, 이미지 크기 · 정렬 · 라이트박스, 슬래시 색, 자동 바꿈
const H = require('./lib/harness'), { chromium, ok } = H
H.prep({'test.html':'empty'})
const fs = require('fs'), path = require('path'), os = require('os')
const SVG = 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="300"><rect width="600" height="300" fill="#4a90d9"/></svg>').toString('base64')
const DOC = { format: 'offidia/notes', version: 1, docId: 'test-w03b', title: 'T', home: 'pA', pages: [
  { id: 'pA', title: 'Alpha', icon: '', parent: null, blocks: [
    { id: 'b1', type: 'p', html: 'hello' },
    { id: 'c1', type: 'code', lang: 'javascript', text: 'const x = 1 // ' + 'long '.repeat(80) },
    { id: 'c2', type: 'code', lang: 'mermaid', text: 'graph TD\nA-->B' },
    { id: 'i1', type: 'image', src: SVG, caption: 'cap <b>one</b>' },
    { id: 'b2', type: 'p', html: '' },
    { id: 'b3', type: 'p', html: 'x <code>code</code>' },
    { id: 'b4', type: 'p', html: '' },
    { id: 'b5', type: 'p', html: '' },
  ] },
] }
;(async () => {   const br = await chromium.launch()
  const ctx = await br.newContext({ viewport: { width: 1300, height: 900 }, acceptDownloads: true })
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {})
  await ctx.addInitScript(() => { delete window.showOpenFilePicker; try { delete Window.prototype.showOpenFilePicker } catch {} })
  const page = await ctx.newPage(); page.setDefaultTimeout(5000)
  const errs = []
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message))
  page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()) })
  await page.goto('file:///' + path.join(H.dir, 'test.html').replace(/\\/g, '/'))
  const ev = (f, a) => page.evaluate(f, a)
  const w = (ms) => page.waitForTimeout(ms)
  const blk = async (id) => (await ev(() => offidia.doc())).pages[0].blocks.find((b) => b.id === id)
  const blocks = async () => (await ev(() => offidia.doc())).pages[0].blocks
  try {
  ok(await ev((d) => offidia.loadDoc(JSON.stringify(d)), DOC), 'loadDoc')
  // 보기 모드: 복사 버튼만, 이미지 클릭 → 라이트박스
  ok(await ev(() => [...document.querySelectorAll('.blk[data-id=c1] .code-tools button')].map((b) => b.textContent).join('|')) === '복사', 'view: copy only')
  await page.click('.blk[data-id=i1] img'); await w(100)
  ok(!!(await page.$('.lightbox')), 'view: click image opens lightbox')
  await page.keyboard.press('Escape'); await w(50)
  ok(!(await page.$('.lightbox')), 'Esc closes lightbox')
  await ev(() => offidia.setMode('edit')); await w(200)
  // ---- 코드 ----
  await page.hover('.blk[data-id=c1] .body')
  await w(250)
  ok(await ev(() => getComputedStyle(document.querySelector('.blk[data-id=c1] .code-tools')).opacity) === '1', 'code tools visible on hover')
  let r = await ev(() => { const a = document.querySelector('.blk[data-id=c2] .code-tools').getBoundingClientRect(), b = document.querySelector('.blk[data-id=c2] .mmd-modes').getBoundingClientRect(), l = document.querySelector('.blk[data-id=c2] .lang').getBoundingClientRect(); return { a: [a.left, a.right], b: [b.left, b.right], l: [l.left, l.right] } })
  ok(r.a[0] > r.b[1] && r.b[0] >= r.l[1] - 1, 'code tools do not overlap mermaid modes', r)
  await page.click('.blk[data-id=c1] .code-tools button:has-text("줄 바꿈")'); await w(100)
  ok((await blk('c1')).wrap === true && await ev(() => { const t = document.querySelector('.blk[data-id=c1] .body>.txt'); return getComputedStyle(t).whiteSpace === 'pre-wrap' && t.scrollWidth <= t.clientWidth + 1 }), 'wrap on saved + applied')
  await page.keyboard.press('Control+z'); await w(100)
  ok(!(await blk('c1')).wrap, 'undo wrap')
  await page.click('.blk[data-id=c1] .code-tools button:has-text("줄 바꿈")'); await w(100)
  await page.click('.blk[data-id=c1] .code-tools button:has-text("복사")'); await w(100)
  ok(await ev(() => document.querySelector('.blk[data-id=c1] .code-tools button').textContent) === '복사됨 ✓', 'copied feedback')
  ok((await ev(() => navigator.clipboard.readText())).startsWith('const x = 1'), 'clipboard has code')
  await page.click('.blk[data-id=c1] .code-tools button:has-text("캡션")'); await w(100)
  await page.keyboard.type('코드 설명 -> x'); await w(100)
  ok((await blk('c1')).caption === '코드 설명 → x', 'code caption saved (auto text works in caption)', (await blk('c1')).caption)
  r = await ev(() => { const c = document.querySelector('.blk[data-id=c1] .code-cap').getBoundingClientRect(), b = document.querySelector('.blk[data-id=c1] .body').getBoundingClientRect(); return [c.top >= b.bottom - 1, Math.abs(c.left - b.left) < 6, getComputedStyle(document.querySelector('.blk[data-id=c1] .code-cap')).fontFamily !== getComputedStyle(document.querySelector('.blk[data-id=c1] .body>.txt')).fontFamily] })
  ok(r.every(Boolean), 'caption below code, normal font', r)
  // 코드 안에서는 자동 바꿈·이모지 없음
  await page.click('.blk[data-id=c2] .body>.txt'); await page.keyboard.press('Control+End'); await page.keyboard.type(' -> :smile: --'); await w(150)
  ok((await blk('c2')).text.endsWith(' -> :smile: --'), 'no auto text in code block', (await blk('c2')).text)
  // 블록 메뉴에 코드 항목
  await page.keyboard.press('Escape'); await w(80)
  await ev(() => document.querySelector('.g-handle') && 0)
  // ---- 이미지 ----
  await page.hover('.blk[data-id=i1] img'); await w(250)
  ok(await ev(() => getComputedStyle(document.querySelector('.blk[data-id=i1] .img-tools')).opacity) === '1', 'image tools on hover')
  await page.click('.blk[data-id=i1] .img-tools button[title="가운데 정렬"]'); await w(100)
  ok((await blk('i1')).align === 'center', 'align center saved')
  r = await ev(() => { const f = document.querySelector('.blk[data-id=i1] .img-frame').getBoundingClientRect(), g = document.querySelector('.blk[data-id=i1] figure').getBoundingClientRect(); return Math.abs((f.left + f.right) / 2 - (g.left + g.right) / 2) })
  ok(r < 2, 'image centered', r)
  // 크기 조절 (가운데 정렬: 양쪽으로)
  let box = await (await page.$('.blk[data-id=i1] .img-rs.r')).boundingBox()
  const w0 = await ev(() => document.querySelector('.blk[data-id=i1] .img-frame').getBoundingClientRect().width)
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down(); await page.mouse.move(box.x - 100, box.y + 50, { steps: 5 }); await page.mouse.up(); await w(150)
  let b = await blk('i1')
  ok(Math.abs(b.width - (w0 - 2 * (100 + box.width / 2))) < 4, 'resize saved width', [w0, b.width])
  ok(Math.abs(await ev(() => document.querySelector('.blk[data-id=i1] img').getBoundingClientRect().width) - b.width) < 2, 'img rendered at width')
  await page.keyboard.press('Control+z'); await w(100)
  ok(!(await blk('i1')).width, 'undo resize')
  await page.keyboard.press('Control+Shift+z'); await w(100)
  ok((await blk('i1')).width === b.width, 'redo resize')
  await page.hover('.blk[data-id=i1] img'); await w(200)
  await page.click('.blk[data-id=i1] .img-tools button[title="오른쪽 정렬"]'); await w(100)
  r = await ev(() => { const f = document.querySelector('.blk[data-id=i1] .img-frame').getBoundingClientRect(), g = document.querySelector('.blk[data-id=i1] figure').getBoundingClientRect(); return Math.abs(f.right - g.right) })
  ok((await blk('i1')).align === 'right' && r < 2, 'align right')
  await page.hover('.blk[data-id=i1] img'); await w(200)
  await page.click('.blk[data-id=i1] .img-tools button[title="전체 화면으로 보기"]'); await w(150)
  ok(!!(await page.$('.lightbox')), 'lightbox from tool')
  const lw0 = await ev(() => document.querySelector('.lb-stage img').getBoundingClientRect().width)
  await page.click('.lb-stage img'); await w(100)
  const lw1 = await ev(() => document.querySelector('.lb-stage img').getBoundingClientRect().width)
  ok(lw1 > lw0 * 1.8 && await ev(() => document.querySelector('.lb-pct').textContent) === '200%', 'click zooms', [lw0, lw1])
  await page.keyboard.type('zz'); await w(50)
  await page.keyboard.press('Escape'); await w(80)
  ok(!(await page.$('.lightbox')), 'lightbox Esc') 
  ok(JSON.stringify(await blocks()).indexOf('zz') < 0, 'keys do not leak to editor from lightbox')
  await page.hover('.blk[data-id=i1] img'); await w(200)
  await page.click('.blk[data-id=i1] .img-tools button[title="전체 화면으로 보기"]'); await w(150)
  await page.mouse.click(20, 400); await w(80)
  ok(!(await page.$('.lightbox')), 'backdrop click closes')
  await page.hover('.blk[data-id=i1] img'); await w(200)
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('.blk[data-id=i1] .img-tools button[title="다운로드"]')])
  ok(/\.svg$/.test(dl.suggestedFilename()), 'download', dl.suggestedFilename())
  // 메뉴 통합
  await page.hover('.blk[data-id=i1] img'); await w(200)
  await page.click('.blk[data-id=i1] .img-tools button[title^="이미지 메뉴"]'); await w(150)
  r = await ev(() => document.querySelector('.menu') ? document.querySelector('.menu').textContent : '')
  ok(['이미지 바꾸기', '가운데 정렬', '원래 크기로', '캡션', '전체 화면으로 보기', '다운로드'].every((x) => r.includes(x)), 'block menu has image items', r.slice(0, 300))
  await page.click('.menu .item:has-text("원래 크기로")'); await w(100)
  ok(!(await blk('i1')).width, 'reset width')
  // HTML 내보내기
  await ev(() => { const S = offidia.doc() ; return 0 })
  // ---- 슬래시 색 ----
  const typeIn = async (id, text) => { await page.click(`.blk[data-id=${id}] .txt`); await w(150); await page.keyboard.press('End'); await page.keyboard.type(text); await w(120) }
  await typeIn('b1', ' /빨강'); 
  r = await ev(() => document.querySelector('.menu .item.active') ? document.querySelector('.menu .item.active').textContent : null)
  ok(r && r.startsWith('A빨강'), '/빨강 top item', r)
  await page.keyboard.press('Enter'); await w(120)
  b = await blk('b1'); ok(b.color === 'red' && b.html === 'hello ', '/빨강 applied + text removed', b)
  await page.keyboard.type('/파랑 배경'); await w(120); await page.keyboard.press('Enter'); await w(120)
  ok((await blk('b1')).color === 'blue_bg', '/파랑 배경')
  await page.keyboard.type('/green'); await w(120); await page.keyboard.press('Enter'); await w(120)
  ok((await blk('b1')).color === 'green', '/green')
  await page.keyboard.type('/red background'); await w(120); await page.keyboard.press('Enter'); await w(120)
  ok((await blk('b1')).color === 'red_bg', '/red background')
  await page.keyboard.type('/기본'); await w(120); await page.keyboard.press('Enter'); await w(120)
  ok(!(await blk('b1')).color, '/기본 clears')
  await page.keyboard.press('Control+z'); await w(100)
  ok((await blk('b1')).color === 'red_bg', 'undo color')
  await page.keyboard.type('/제목 1'); await w(120); r = await ev(() => document.querySelector('.menu .item.active').textContent); ok(r.includes('제목 1'), 'normal slash still first', r); await page.keyboard.press('Escape'); await w(50)
  // ---- 자동 바꿈 ----
  await typeIn('b2', 'a->b <- c <-> d => e -- f'); 
  ok((await blk('b2')).html === 'a→b ← c ↔ d ⇒ e — f', 'auto text', (await blk('b2')).html)
  await page.keyboard.type(' ->'); await w(80); await page.keyboard.press('Backspace'); await w(120)
  ok((await blk('b2')).html.endsWith(' f -&gt;'), 'Backspace reverts', (await blk('b2')).html)
  await page.keyboard.press('Backspace'); await page.keyboard.press('Backspace'); await w(80)
  await page.keyboard.type('=>'); await w(80); ok((await blk('b2')).html.endsWith('⇒'), 'again =>'); await page.keyboard.press('Control+z'); await w(120)
  ok((await blk('b2')).html.endsWith('=&gt;'), 'Ctrl+Z reverts to typed', (await blk('b2')).html)
  r = await ev(() => { const s = getSelection(); return s.focusNode && s.focusNode.textContent.length === s.focusOffset })
  ok(r, 'caret at end after revert')
  await page.click('.blk[data-id=b3] code'); await page.keyboard.type('->'); await w(100)
  ok((await blk('b3')).html.includes('-&gt;') && !(await blk('b3')).html.includes('→'), 'no auto text in inline code', (await blk('b3')).html)
  await typeIn('b4', '---'); 
  ok((await blk('b4')).type === 'divider', '--- still makes divider', await blk('b4'))
  // ---- 이모지 ----
  await typeIn('b5', ':sm'); 
  r = await ev(() => document.querySelector('.menu') ? [...document.querySelectorAll('.menu .item')].map((x) => x.textContent) : null)
  ok(r && r.length > 1 && r[0].includes(':sm'), 'emoji popup', r)
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowUp'); await page.keyboard.press('Enter'); await w(120)
  b = await blk('b5'); ok(/^\p{Extended_Pictographic}/u.test(b.html) && !b.html.includes(':'), 'emoji picked', b.html)
  await page.keyboard.type(' :sm'); await w(100); await page.keyboard.press('Escape'); await w(80)
  ok(!(await page.$('.menu')) && (await blk('b5')).html.endsWith(' :sm'), 'Esc closes popup, keeps text')
  await page.keyboard.type(' :smile:'); await w(120)
  ok((await blk('b5')).html.endsWith(' 😄'), ':smile: replaced', (await blk('b5')).html)
  await page.keyboard.type(' :+1: :하트: :heart_eyes: 10:30: :zzqq:'); await w(120)
  b = await blk('b5'); ok(b.html.endsWith(' 👍 ❤️ 😍 10:30: :zzqq:'), 'more shortcodes', b.html)
  await page.keyboard.type(' :하'); await w(150)
  ok(!!(await page.$('.menu')), 'korean query popup'); await page.keyboard.press('Escape')
  // 직렬화 왕복
  const d1 = await ev(() => offidia.docText())
  const pg = () => ev(() => JSON.stringify(offidia.doc().pages.map((p) => p.blocks))); const p1 = await pg(); ok(await ev((t) => offidia.loadDoc(t), d1) && (await pg()) === p1, 'roundtrip stable')
  r = await blk('c1'); ok(r.wrap === true && r.caption, 'code props survive', r)
  } catch (e) { H.bump(); console.log('EXC ' + e.stack) }
  ok(!errs.length, 'no console errors', errs)
  await br.close()
  console.log(H.fails() ? 'FAILS ' + H.fails() : 'ALL OK'); process.exit(H.fails() ? 1 : 0)
})()
