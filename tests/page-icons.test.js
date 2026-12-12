// 페이지 아이콘(Lucide 선 아이콘): 'icon:이름:색' 값. 묶음 풀기 · 풀기 전 자리표시, 검색(영어 · 한국어 · 예전 이름), 다른 앱 이름 대응,
// 고르기 창의 아이콘 탭(색 · 검색 · Enter · 최근 사용 · 다음에 열 때 같은 탭), 페이지 머리 · 사이드바 · 탭 아이콘 · 멘션 · 콜아웃 · 타임라인 아닌 곳의 글자 대체,
// HTML 내보내기(<svg data-icon>)와 다시 가져오기, 노션 아이콘 이름표가 모두 있는 이름을 가리키는지.
const H = require('./lib/harness'), { ok, eq } = H
const ev = (page, code) => page.evaluate((c) => window.__ev(c), code)

;(async () => {
  const T = await H.open({ kind: 'full+hook', edit: true })
  const { page } = T
  await page.waitForSelector('.page-icon')

  // ---- 풀기 전: 화면 아이콘에 있는 이름은 바로, 없는 이름은 자리표시 → 다 풀리면 그림 ----
  eq('before load: pack is not unpacked until needed', await ev(page, 'piArt.state'), 'idle')
  const pre = await ev(page, `(() => {
    const a = iconNode('icon:house:red'), b = iconNode('icon:rocket')
    const box = h('div', { id: 'pi-pre' }, a, b); document.body.append(box)
    return [a.tagName, a.getAttribute('class'), a.dataset.c, b.className, b.dataset.pgi]
  })()`)
  eq('before load: a UI icon draws at once, others wait in a placeholder', pre, ['svg', 'pgi', 'red', 'pgi-wait', 'icon:rocket'])
  await ev(page, 'loadPageIcons()')
  eq('after load: placeholder becomes the icon', await ev(page, `[...document.querySelectorAll('#pi-pre > *')].map((e) => e.tagName + ':' + (e.getAttribute('class') || ''))`), ['svg:pgi', 'svg:pgi'])
  await ev(page, `document.getElementById('pi-pre').remove()`)

  // ---- 묶음 · 값 ----
  const data = await ev(page, `({ n: PI_NAMES.length, bodies: piArt.body.filter(Boolean).length, tagged: piArt.words.filter((w) => w.length).length,
    alias: [pageIconName('home'), pageIconName('alert-triangle'), pageIconName('no-such-icon')],
    parse: [pageIconOf('icon:house:red'), pageIconOf('icon:house:nope'), pageIconOf('icon:home'), pageIconOf('icon:Bad'), pageIconOf('🏠')],
    is: [isPageIcon('icon:a-b'), isPageIcon('icon:'), isPageIcon('asset:x'), isPageIcon('🏠')],
    val: [pageIconValue('star', 'yellow'), pageIconValue('star', 'teal'), pageIconValue('star')],
    text: [iconText('icon:star', '📄'), iconText('🌟', '📄')],
    notion: Object.entries(NOTION_ICON_MAP).filter(([k, v]) => !PI_INDEX.has(pageIconName(v))).map(([k, v]) => k + '→' + v) })`)
  ok(data.n > 2000 && data.bodies === data.n && data.tagged > 2000, 'pack: every icon has a drawing and search words', [data.n, data.bodies, data.tagged])
  eq('pack: old names resolve to current ones', data.alias, ['house', 'triangle-exclamation-point', ''])
  eq('value: parse name · color (unknown color → default, old name → current)', data.parse,
    [{ name: 'house', color: 'red' }, { name: 'house', color: '' }, { name: 'house', color: '' }, null, null])
  eq('value: isPageIcon only for icon: values', data.is, [true, false, false, false])
  eq('value: build (unknown color dropped)', data.val, ['icon:star:yellow', 'icon:star', 'icon:star'])
  eq('text-only places fall back for line icons', data.text, ['📄', '🌟'])
  eq('notion icon table: every target is a real icon', data.notion, [])

  // ---- 검색 · 다른 앱 이름 ----
  const s = await ev(page, `['home', 'arrow right', '집', '하트', '달력', '체크', '사람', 'zzzzq'].map((q) => searchPageIcons(q)[0] || '')`)
  eq('search: English · old name · Korean (via emoji words and PI_KO)', s, ['house', 'arrow-right', 'house', 'heart', 'calendar', 'check', 'user', ''])
  const f = await ev(page, `['light-bulb', 'map-pin-alternate', 'chart_line', 'Shopping Cart', 'arrow-redirect-heavy', '', 'qqzx-blorp'].map(pageIconFor)`)
  eq('pageIconFor: same name · shape words dropped · spaces · nothing', f, ['lightbulb', 'map-pin', 'chart-line', 'shopping-cart', f[4], '', ''])
  ok(f[4], 'pageIconFor: a multi-word name still finds something', f[4])

  // ---- 고르기 창: 아이콘 탭 ----
  await page.click('.page-icon')
  await page.waitForSelector('.menu.epick')
  eq('picker: opens on the emoji tab the first time', await page.textContent('.menu.epick .ep-tab.on'), '이모지')
  await page.click('.menu.epick .ep-tab:has-text("아이콘")')
  await page.waitForSelector('.menu.epick .pi-grid button')
  const grid = await page.evaluate(() => ({ cells: document.querySelectorAll('.menu.epick .pi-grid button').length, drawn: document.querySelectorAll('.menu.epick .pi-grid svg.pgi').length,
    sws: [...document.querySelectorAll('.menu.epick .pi-sw')].map((b) => b.dataset.c), on: document.querySelector('.menu.epick .pi-sw.on').dataset.c }))
  ok(grid.cells > 2000 && grid.drawn > 0 && grid.drawn < 400, 'picker: all icons listed, only visible ones drawn', grid)
  eq('picker: default + nine colors, default chosen', [grid.sws, grid.on], [['', 'gray', 'brown', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'red'], ''])
  ok(/Lucide/.test(await page.textContent('.menu.epick .ep-scroll')), 'picker: credits Lucide')
  const secs = await page.evaluate(() => [...document.querySelectorAll('.menu.epick .ep-sec')].map((e) => [e.textContent, e.nextElementSibling.children.length]))
  ok(secs[0][0] === '추천' && secs[0][1] >= 90 && secs[1][0] === '모든 아이콘' && secs[1][1] > 2000, 'picker: suggested icons first, then all', secs)
  await page.click('.menu.epick .pi-sw[data-c=blue]')
  ok(await page.evaluate(() => [...document.querySelectorAll('.menu.epick .pi-grid svg.pgi')].every((s) => s.dataset.c === 'blue')), 'picker: color applies to drawn icons')
  await page.fill('.menu.epick input', '로켓')
  await page.waitForFunction(() => { const b = document.querySelector('.menu.epick .pi-grid button'); return b && b.title === 'rocket' })
  await page.click('.menu.epick .pi-grid button[title=rocket]')
  await page.waitForFunction(() => !document.querySelector('.menu.epick'))
  const cur = async () => { const d = await page.evaluate(() => window.offidia.doc()); const id = await page.evaluate(() => decodeURIComponent(location.hash.slice(3))); return d.pages.find((p) => p.id === id) || d.pages[0] }
  const p1 = await cur()
  eq('pick: page icon value', p1.icon, 'icon:rocket:blue')
  const look = await page.evaluate(() => {
    const big = document.querySelector('.page-icon svg.pgi'), side = document.querySelector('.tnode.on .ti svg.pgi, .tnode.active .ti svg.pgi, .tnode .ti svg.pgi')
    const fav = document.querySelector('link[rel=icon]').getAttribute('href')
    return { big: big && big.dataset.c, bigSize: big && Math.round(big.getBoundingClientRect().width), side: !!side, fav: fav.slice(0, 28), favColor: decodeURIComponent(fav).includes('stroke="#337ea9"') }
  })
  ok(look.big === 'blue' && look.bigSize >= 50, 'render: page header draws the line icon big and blue', look)
  ok(look.side, 'render: sidebar draws it too', look)
  ok(look.fav === 'data:image/svg+xml,%3Csvg%20' && look.favColor, 'render: tab icon is the line icon in the light blue', look)

  // 다음에 열면 아이콘 탭 · 최근 사용 · 기본 색 + Enter
  await page.click('.page-icon')
  await page.waitForSelector('.menu.epick .pi-grid button')
  eq('picker: reopens on the icon tab', await page.textContent('.menu.epick .ep-tab.on'), '아이콘')
  const rec = await page.evaluate(() => { const sec = [...document.querySelectorAll('.menu.epick .ep-sec')].map((e) => e.textContent); const first = document.querySelector('.menu.epick .pi-grid button'); return { sec, first: first && first.title, own: first && first.dataset.v } })
  eq('picker: recent section first, keeping its color', [rec.sec[0], rec.first, rec.own], ['최근 사용', 'rocket', 'icon:rocket:blue'])
  eq('picker: remembers the color', await page.evaluate(() => document.querySelector('.menu.epick .pi-sw.on').dataset.c), 'blue')
  await page.click('.menu.epick .pi-sw[data-c=""]')
  await page.fill('.menu.epick input', 'home')
  await page.press('.menu.epick input', 'Enter')
  await page.waitForFunction(() => !document.querySelector('.menu.epick'))
  eq('pick: Enter takes the first hit, default color has no suffix', (await cur()).icon, 'icon:house')
  await page.keyboard.press('Control+z'); await page.waitForTimeout(200)
  eq('undo: back to the previous icon', (await cur()).icon, 'icon:rocket:blue')

  // ---- 멘션 · 콜아웃 · 메뉴 아이콘 · 타임라인 ----
  const r2 = await ev(page, `(async () => {
    const p = curPage(), other = S.doc.pages.find((q) => q.id !== p.id && !q.db)
    commit(() => {
      other.icon = 'icon:star:yellow'
      p.blocks.push(newBlock('p', { html: '<a href="#p/' + other.id + '" data-page="' + other.id + '">x</a>' }))
      p.blocks.push(newBlock('callout', { html: 'note', icon: 'icon:lightbulb:orange' }))
    })
    await new Promise((r) => setTimeout(r, 300))
    const a = document.querySelector('.txt a.mention[data-page="' + other.id + '"]')
    const c = document.querySelector('.blk[data-type=callout]:last-of-type .c-icon svg.pgi, .blk[data-type=callout] .c-icon svg.pgi[data-c=orange]')
    const ui = uiIcon('icon:house:red')
    return { cls: a && a.className, mic: a && a.style.getPropertyValue('--mic'), mi: a && a.style.getPropertyValue('--mi').slice(0, 30), icon: a && a.dataset.icon,
      before: a && getComputedStyle(a, '::before').maskImage.slice(0, 30), callout: c && c.dataset.c, ui: [ui.tagName, ui.dataset.c] }
  })()`)
  ok(/pgi-icon/.test(r2.cls) && r2.mic === 'var(--t-yellow)' && r2.mi.startsWith('url("data:image/svg+xml') && r2.icon === '' && /^url\(/.test(r2.before), 'mention: line icon drawn through a mask in the text color', r2)
  eq('callout: line icon with its color', r2.callout, 'orange')
  eq('menus: uiIcon draws line icon values', r2.ui, ['svg', 'red'])

  // ---- HTML 내보내기 → 다시 가져오기 ----
  const x = await ev(page, `(() => {
    const files = window.offidia.exportFiles({ format: 'html', scope: 'page' })
    const html = files[0].data
    const nd = {}; importReadHtml(nd, html)
    const blocks = htmlToBlocks(html.slice(html.indexOf('<div class="page-body')))
    return { head: /<svg[^>]*class="icon-svg" data-c="blue" data-icon="icon:rocket:blue"/.test(html), callout: /data-icon="icon:lightbulb:orange"/.test(html),
      css: /svg\\.icon-svg\\[data-c=blue\\]\\{color:var\\(--t-blue\\)\\}/.test(html), back: nd.icon, backCallout: blocks.filter((b) => b.type === 'callout').map((b) => b.icon).find(isPageIcon) }
  })()`)
  ok(x.head && x.callout && x.css, 'export: page and callout icons become <svg data-icon> with color CSS', x)
  eq('import: offidia export brings the line icons back', [x.back, x.backCallout], ['icon:rocket:blue', 'icon:lightbulb:orange'])
  const md = await ev(page, `window.offidia.exportFiles({ format: 'md', scope: 'page' })[0].data.slice(0, 200)`)
  ok(!/icon:/.test(md), 'markdown export: no raw icon: value', md)

  ok(!T.errs.length, 'no console errors', T.errs.slice(0, 5))
  await T.browser.close(); process.exit(H.fails() ? 1 : 0)
})().catch(async (e) => { console.log('FAIL exception: ' + (e && e.stack || e)); await H.closeAll(); process.exit(1) })
