// 움직임(liquid-glass를 따른 재질과 모션): 다른 조작 테스트는 움직임 줄이기로 돌므로, 여기서 켠 채로 확인한다.
// 유리 재질 · 팝업 등장(기준점, 항목 차례) · 닫힌 사본으로 사라지기 · 대화상자 · 알림 · 페이지 이동 · 사이드바 표시 이동 ·
// 보기 탭 밑줄 · 토글 펼치기 · 할 일 체크 · 단추 이름 글자 · 테마 원형 전환, 그리고 움직임 줄이기에서는 건너뛰는지.
const H = require('./lib/harness'), { chromium, ok, eq } = H
H.prep({ 'motion.html': 'full' })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const DOC = {
  format: 'offidia/notes', version: 1, title: '움직임', home: 'a',
  pages: [
    { id: 'a', title: '첫 페이지', parent: null, blocks: [
      { id: 'tg', type: 'toggle', html: '토글' }, { id: 'tg1', type: 'p', html: '안 1', indent: 1 }, { id: 'tg2', type: 'p', html: '안 2', indent: 1 },
      { id: 'td', type: 'todo', html: '할 일' },
      { id: 'dbb', type: 'database', db: 'db1' }] },
    { id: 'b', title: '둘째 페이지', parent: null, blocks: [{ id: 'bp', type: 'p', html: '둘째' }] },
    { id: 'db1', title: '표', parent: 'a', blocks: [], db: { props: [{ id: 'title', name: '이름', type: 'title' }, { id: 'ck', name: '끝', type: 'checkbox' }],
      views: [{ id: 'v1', name: '표', type: 'table' }, { id: 'v2', name: '목록', type: 'list' }] } },
    { id: 'r1', title: '행', parent: 'db1', props: {}, blocks: [] },
  ],
}

;(async () => {
  const browser = await chromium.launch()
  const run = async (motion) => {
    const ctx = await browser.newContext({ viewport: { width: 1300, height: 900 }, reducedMotion: motion, colorScheme: 'light' })
    await ctx.addInitScript(H.noPicker)
    const page = await ctx.newPage()
    const errs = H.watchErrors(page)
    await page.goto(H.url('motion.html'))
    await page.waitForFunction(() => !!window.offidia)
    await page.evaluate(() => window.offidia.setMode('edit'))
    await page.evaluate((d) => { window.offidia.loadDoc(d); location.hash = '#p/a' }, DOC)
    await sleep(500)
    return { ctx, page, errs, ev: (f, a) => page.evaluate(f, a) }
  }
  const ghosts = (ev) => ev(() => document.querySelectorAll('.mo-ghost').length)

  // ================= 움직임 켬 =================
  let { ctx, page, errs, ev } = await run('no-preference')
  // --- 메뉴: 유리 재질, 기준점, 등장, 항목 차례
  await page.click('button[title="더 보기"]')
  const m = await ev(() => {
    const el = document.querySelector('.menu'), cs = getComputedStyle(el)
    return { blur: cs.backdropFilter, radius: cs.borderRadius, anims: cs.animationName.split(', '), stagger: el.classList.contains('mo-in'),
      items: [...el.querySelectorAll(':scope > .item')].slice(0, 3).map((i) => i.getAnimations().length), ox: el.style.getPropertyValue('--mo-ox'), oy: el.style.getPropertyValue('--mo-oy') }
  })
  ok(/blur\(16px\)/.test(m.blur) && /saturate\(1\.5\)/.test(m.blur), '메뉴: 유리(서리 16px · 채도 1.5)', m.blur)
  eq('메뉴: 둥근 모서리 12px', m.radius, '12px')
  ok(m.anims.includes('mo-pop') && m.anims.includes('mo-fade'), '메뉴: 스프링으로 부풀며 나타남', m.anims)
  ok(m.stagger && m.items.every((n) => n > 0), '메뉴: 항목이 차례로', m)
  ok(m.ox && m.oy === '0px', '메뉴: 연 단추 쪽이 기준점(아래로 열림 → 위쪽)', m)
  await page.keyboard.press('Escape')
  ok(await ev(() => !document.querySelector('.menu')), '닫으면 메뉴는 곧바로 문서에서 빠진다')
  eq('닫힌 사본이 잠깐 남아 사라진다', await ghosts(ev), 1)
  ok(await ev(() => { const g = document.querySelector('.mo-ghost'); return g.inert && getComputedStyle(g).pointerEvents === 'none' }), '사본은 누를 수 없다(inert)')
  await sleep(450)
  eq('사본은 곧 걷힌다', await ghosts(ev), 0)
  // 메뉴에서 다른 메뉴로 갈아 끼우면 사본을 만들지 않는다
  await page.click('button[title="더 보기"]')
  await page.click('button[title="더 보기"]')
  await sleep(30)
  ok(await ghosts(ev) <= 1, '메뉴 갈아 끼우기: 사본이 쌓이지 않음')
  await page.keyboard.press('Escape'); await sleep(450)

  // --- 대화상자: 어두워지는 바탕 + 92%에서 떠오름, 닫으면 가라앉으며 사라짐
  await page.click('button[title="더 보기"]')
  await page.click('.menu .item:has-text("가져오기")')
  await page.waitForSelector('.modal')
  const d = await ev(() => ({ back: document.querySelector('.modal-back').getAnimations().map((a) => a.animationName), pane: document.querySelector('.modal').getAnimations().map((a) => a.animationName), bg: getComputedStyle(document.querySelector('.modal-back')).backgroundColor }))
  ok(d.back.includes('mo-fade') && d.pane.includes('mo-rise'), '대화상자: 바탕이 어두워지고 창이 떠오른다', d)
  eq('대화상자: 바탕은 30% 검정', d.bg, 'rgba(0, 0, 0, 0.3)')
  await page.click('.modal .acts button:not(.primary)')
  ok(await ev(() => !document.querySelector('.modal-back')), '대화상자: 닫으면 곧바로 빠진다')
  ok(await ev(() => document.querySelectorAll('.mo-ghost').length === 1), '대화상자: 사본으로 가라앉으며 사라진다')
  await sleep(450)
  eq('대화상자 사본도 걷힌다', await ghosts(ev), 0)

  // --- 페이지 이동: 페이지가 떠오르고, 사이드바 표시가 미끄러져 온다
  await page.click('.tree .tnode[data-id="b"]')
  const nav = await ev(() => ({ page: document.querySelector('.scroller .page').getAnimations().length, lens: document.getAnimations().filter((a) => a.effect && a.effect.pseudoElement === '::before' && a.effect.target.matches('.tnode.on')).length }))
  ok(nav.page > 0, '페이지 이동: 페이지가 아래에서 떠오른다')
  ok(nav.lens > 0, '페이지 이동: 사이드바의 지금 페이지 표시가 미끄러져 온다')
  await sleep(450)
  await page.click('.tree .tnode[data-id="a"]')
  await sleep(450)

  // --- 보기 탭: 밑줄이 이전 탭에서 온다
  await page.click('.db .db-tab:has-text("목록")')
  ok(await ev(() => document.getAnimations().some((a) => a.effect && a.effect.pseudoElement === '::after' && a.effect.target.matches('.db-tab.on'))), '보기 탭: 밑줄이 새 탭으로 이동')
  await sleep(450)

  // --- 토글: 펼치면 안의 블록이 차례로, 표시가 돈다
  await page.click('.blk[data-id="tg"] > .marker')
  await sleep(20)
  const tg = await ev(() => ({ open: document.querySelector('.blk[data-id="tg"]').classList.contains('open'), kids: ['tg1', 'tg2'].map((id) => { const r = document.querySelector(`.blk[data-id="${id}"]`); return r ? r.getAnimations().length : -1 }), marker: document.querySelector('.blk[data-id="tg"] > .marker').getAnimations().length }))
  ok(tg.open && tg.kids.every((n) => n > 0) && tg.marker > 0, '토글: 펼치면 안의 블록이 나타나고 표시가 돈다', tg)
  await sleep(450)

  // --- 할 일: 상자가 튀어 오른다
  await page.click('.blk[data-id="td"] .marker input')
  ok(await ev(() => { const b = document.querySelector('.blk[data-id="td"] .marker input'); return b.checked && b.getAnimations().length > 0 }), '할 일: 체크하면 상자가 튄다')
  await sleep(600)

  // --- 편집 단추: 이름이 바뀌면 글자 하나씩
  await page.click('.mode-btn')
  const lb = await ev(() => ({ text: document.querySelector('.mode-btn').textContent, chars: document.querySelectorAll('.mode-btn .mo-ch').length }))
  ok(lb.text === '✏️ 편집' && lb.chars === 4, '단추 이름: 글자 하나씩(이모지는 한 글자로)', lb)
  await page.evaluate(() => window.offidia.setMode('edit'))
  await sleep(300)

  // --- 테마: 원형 전환, 알림은 튀어 나오고 사라질 때 흐려진다
  await page.mouse.move(600, 300)
  await page.keyboard.press('Control+Shift+L')
  await sleep(60)
  ok(await ev(() => document.documentElement.classList.contains('mo-turn')), '테마: 원으로 번지는 전환 중')
  await page.waitForFunction(() => getComputedStyle(document.body).backgroundColor === 'rgb(25, 25, 25)', null, { timeout: 3000 })
  await sleep(700)
  ok(await ev(() => !document.documentElement.classList.contains('mo-turn')), '테마: 전환이 끝나면 표시를 지운다')
  const t = await ev(() => { const el = document.querySelector('.toast'); return { shown: !el.hidden, anims: el.getAnimations().map((a) => a.animationName), bg: getComputedStyle(el).backgroundColor } })
  ok(t.shown && /rgba\(37, 37, 37, 0\.9\)/.test(t.bg), '알림: 어두운 테마의 유리', t)
  await page.waitForFunction(() => document.querySelector('.toast').classList.contains('mo-leaving'), null, { timeout: 3000 })
  ok(true, '알림: 사라질 때 흐려지며 커진다(mo-leaving)')
  await page.waitForFunction(() => document.querySelector('.toast').hidden, null, { timeout: 1000 })
  ok(await ev(() => !document.querySelector('.toast').classList.contains('mo-leaving')), '알림: 다 사라진 뒤 숨김')
  // 사본도 어두운 테마로 그린다(테마가 바뀌면 시트를 다시 만든다)
  await page.click('button[title="더 보기"]')
  await page.keyboard.press('Escape')
  ok(await ev(() => document.querySelectorAll('.mo-ghost').length === 1), '어두운 테마에서도 사본')
  await sleep(450)
  ok(errs.length === 0, '움직임 켬: 페이지 오류 없음', errs)
  await ctx.close()

  // ================= 움직임 줄이기 =================
  ;({ ctx, page, errs, ev } = await run('reduce'))
  await page.click('button[title="더 보기"]')
  const r = await ev(() => { const el = document.querySelector('.menu'); return { anims: el.getAnimations().map((a) => a.animationName), stagger: el.classList.contains('mo-in') } })
  ok(r.anims.length === 1 && r.anims[0] === 'mo-fade' && !r.stagger, '움직임 줄이기: 메뉴는 투명도만', r)
  await page.keyboard.press('Escape')
  eq('움직임 줄이기: 사본 없이 바로 닫힘', await ghosts(ev), 0)
  await page.click('.tree .tnode[data-id="b"]')
  ok(await ev(() => document.querySelector('.scroller .page').getAnimations().length === 0 && !document.getAnimations().some((a) => a.effect && a.effect.pseudoElement)), '움직임 줄이기: 페이지 이동은 그대로')
  await page.keyboard.press('Control+Shift+L')
  ok(await ev(() => !document.documentElement.classList.contains('mo-turn') && getComputedStyle(document.body).backgroundColor === 'rgb(25, 25, 25)'), '움직임 줄이기: 테마는 곧바로')
  await page.click('.mode-btn')
  ok(await ev(() => !document.querySelector('.mode-btn .mo-ch')), '움직임 줄이기: 단추 이름은 그냥 바뀜')
  ok(errs.length === 0, '움직임 줄이기: 페이지 오류 없음', errs)
  await ctx.close()
  await browser.close()
  process.exit(H.fails() ? 1 : 0)
})().catch((e) => { console.log('FAIL 예외: ' + (e && e.stack || e)); process.exit(1) })
