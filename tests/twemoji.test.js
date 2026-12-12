// 이모지 그림(Twemoji): 압축 묶음 풀기 · 사이드바 · 페이지/콜아웃 아이콘 · 고르기 창 · 멘션 · 탭 아이콘,
// 저장되는 문서에는 이모지 글자만 남는지, 묶음에 없는 이모지와 압축을 풀 수 없는 브라우저는 글자로 그리는지.
const H = require('./lib/harness'), { ok } = H
;(async () => {
  const { page, errs } = await H.open({ kind: 'empty+hook', edit: true })
  const E = (s) => page.evaluate((x) => window.__ev(x), s)
  await page.waitForFunction(() => ['ready', 'off'].includes(window.__ev('emojiArt.state')))
  const st = await page.evaluate(() => ({ state: window.__ev('emojiArt.state'), n: window.__ev('emojiArt.svg.size'), keys: window.__ev('EMOJI_SET.size'),
    wait: document.querySelectorAll('.emo-wait').length, sb: document.querySelectorAll('.tnode .ti img.emo').length, loading: document.documentElement.classList.contains('emo-loading') }))
  ok(st.state === 'ready' && st.n === st.keys && st.keys > 1000, '묶음을 풀어 키 수만큼 그림이 생긴다', st)
  ok(st.wait === 0 && !st.loading && st.sb > 0, '자리표시가 남지 않고 사이드바 아이콘이 그림이 된다', st)
  ok(await E(`EMOJI_DATA.every((e) => !!emojiHit(e[0]))`), '이모지 고르기 사전의 이모지가 모두 묶음에 있다')
  ok(await E(`emojiHit('❤') === emojiHit('❤️') && !!emojiHit('❤')`), 'FE0F가 있든 없든 같은 그림')
  ok(await E(`emojiNode('가') === '가' && emojiNode('H1') === 'H1'`), '이모지가 아닌 글은 그대로')
  const svg = await E(`decodeURIComponent(emojiSrc('😀').slice('data:image/svg+xml,'.length))`)
  ok(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 36 36">.+<\/svg>$/.test(svg) && !/<script|<text/i.test(svg), 'data: URL은 36×36 SVG', svg.slice(0, 120))

  // 고르기 창 → 페이지 아이콘 · 탭 아이콘
  await E(`openEmojiPicker(document.querySelector('.page-title'), (em) => commit(() => { curPage().icon = em }))`)
  await page.waitForSelector('.menu.epick .emoji-grid button img.emo')
  const cells = () => page.evaluate(() => ({ img: document.querySelectorAll('.emoji-grid button img.emo').length, wait: document.querySelectorAll('.emoji-grid button .emo-wait').length,
    last: [...document.querySelectorAll('.emoji-grid')].pop().querySelectorAll('button img.emo').length, cats: document.querySelectorAll('.ep-cats button img.emo').length, credit: (document.querySelector('.ep-credit') || {}).textContent || '' }))
  const pk = await cells()
  ok(pk.img >= 40 && pk.img < 600 && pk.img + pk.wait >= 1000 && pk.last === 0 && pk.cats === 8, '고르기 창: 보이는 칸과 분류 단추만 먼저 그림', pk)
  await page.evaluate(() => { const s = document.querySelector('.ep-scroll'); s.scrollTop = s.scrollHeight })
  await page.waitForFunction(() => [...document.querySelectorAll('.emoji-grid')].pop().querySelector('button img.emo'))
  const pk2 = await cells()
  ok(pk2.last > 0 && pk2.img > pk.img, '스크롤하면 아래 칸도 그림으로', pk2)
  ok(/Twemoji/.test(pk.credit) && /CC-BY 4\.0/.test(pk.credit), '고르기 창 끝에 그림 출처', pk.credit)
  await page.fill('.ep-search input', '로켓')
  await page.click('.emoji-grid button[title*="로켓"]')
  await page.waitForSelector('.page-icon img.emo')
  await page.waitForFunction(() => document.querySelector('.page-icon').getAnimations().length === 0) // 움직임을 켜면 아이콘이 튀어 오르는 중
  const pi = await page.evaluate(() => { const i = document.querySelector('.page-icon img.emo'); return { alt: i.alt, w: Math.round(i.getBoundingClientRect().width), fav: document.querySelector('link[rel=icon]').href === i.src, crumb: !!document.querySelector('.crumbs img.emo[alt="🚀"]') } })
  ok(pi.alt === '🚀' && pi.w >= 48 && pi.fav && pi.crumb, '페이지 아이콘 · 이동 경로 · 탭 아이콘이 같은 그림', pi)

  // 콜아웃 · 멘션 · 이동 경로 블록, 그리고 저장되는 글
  await E(`(() => { const p = curPage(), kid = S.doc.pages.find((q) => q.id !== p.id && !q.db); commit(() => { kid.icon = '🔥'
    p.blocks.push(normalizeBlock({ type: 'callout', icon: '🌈', html: '콜아웃' }), normalizeBlock({ type: 'breadcrumb' }),
      normalizeBlock({ type: 'p', html: '멘션 <a href="#p/' + kid.id + '" data-page="' + kid.id + '">x</a> 끝' })) }) })()`)
  await page.waitForTimeout(150)
  const blk = await page.evaluate(() => { const a = document.querySelector('.txt a.mention'); return { callout: !!document.querySelector('.blk[data-type=callout] .c-icon img.emo[alt="🌈"]'),
    bc: [...document.querySelectorAll('.bcrumb a')].map((x) => (x.querySelector('img.emo') ? x.querySelector('img.emo').alt : '') + '|' + x.textContent.trim()),
    mention: a && { emo: a.classList.contains('emo-icon'), mi: a.style.getPropertyValue('--mi').startsWith('url("data:image/svg+xml,'), icon: a.dataset.icon, before: getComputedStyle(a, '::before').backgroundImage.startsWith('url("data:image/svg') } } })
  ok(blk.callout, '콜아웃 아이콘이 그림', blk)
  ok(blk.bc.length > 0 && blk.bc.every((x) => !x.includes('[object')) && blk.bc[blk.bc.length - 1].startsWith('🚀|'), '이동 경로 블록에 그림 아이콘', blk.bc)
  ok(blk.mention && blk.mention.emo && blk.mention.mi && blk.mention.before && blk.mention.icon === '🔥', '멘션 앞 아이콘이 그림', blk.mention)
  const text = await page.evaluate(() => window.offidia.docText())
  ok(!/data:image\/svg|emo-icon|--mi|img-icon|class=\\"emo/.test(text) && text.includes('🔥') && text.includes('🌈'), '저장되는 문서에는 이모지 글자만', text.length)
  ok(await E(`BLOCK_DEFS.breadcrumb.html().includes('🚀') && !BLOCK_DEFS.breadcrumb.html().includes('[object')`), '이동 경로 내보내기는 글자 아이콘')

  // 묶음에 없는 이모지는 글자로
  const rare = await E(`['🫨', '🪿', '🫎', '🪼'].find((e) => !emojiHit(e)) || ''`)
  if (rare) {
    await E(`commit(() => { curPage().icon = ${JSON.stringify(rare)} })`)
    await page.waitForTimeout(100)
    const r = await page.evaluate(() => ({ img: !!document.querySelector('.page-icon img'), text: document.querySelector('.page-icon').textContent }))
    ok(!r.img && r.text === rare, '묶음에 없는 이모지는 글자 그대로', r)
  }
  ok(!errs.length, '콘솔 오류 없음', errs.slice(0, 5))

  // 압축을 풀 수 없는 브라우저: 글자로 그리고 자리표시를 남기지 않는다
  const B = await H.open({ kind: 'empty+hook' })
  await B.page.addInitScript(() => { delete window.DecompressionStream })
  await B.page.reload()
  await B.page.waitForFunction(() => !!window.offidia && !!document.querySelector('.tnode .ti'))
  await B.page.waitForTimeout(200)
  const off = await B.page.evaluate(() => ({ state: window.__ev('emojiArt.state'), img: document.querySelectorAll('img.emo').length, wait: document.querySelectorAll('.emo-wait').length, ti: document.querySelector('.tnode .ti').textContent }))
  ok(off.state === 'off' && off.img === 0 && off.wait === 0 && off.ti.length > 0, 'DecompressionStream 이 없으면 글자로', off)
  ok(!B.errs.length, '콘솔 오류 없음(글자로 그릴 때)', B.errs.slice(0, 5))
  await H.closeAll(); process.exit(H.fails() ? 1 : 0)
})().catch(async (e) => { console.log('FAIL 예외 ' + (e && e.stack)); await H.closeAll(); process.exit(1) })
