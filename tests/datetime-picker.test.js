// 날짜·시간 칸: 브라우저의 달력·시간 창 대신 앱의 달력과 시간 목록이 펼쳐지는지(ui-datetime.js), 앱 로고
const H = require('./lib/harness'), { ok } = H

;(async () => {
  const { browser, page, errs } = await H.open({ hash: '#p/p-help-tasks', edit: true })
  const ev = (fn, arg) => page.evaluate(fn, arg)
  const sleep = (ms) => page.waitForTimeout(ms)
  const val = async () => (await ev(() => window.offidia.doc())).pages.find((p) => p.id === 'p-help-r1').props['c-help-date']
  const open = (sel) => ev((s) => !!document.querySelector(s), sel)

  // ---- 로고: 사이드바와 탭 아이콘 ----
  ok(await ev(() => { const s = document.querySelector('.ws .ws-logo'); return !!s && s.tagName === 'svg' && s.querySelectorAll('path').length === 2 && s.getBoundingClientRect().width === 20 }), '사이드바 로고는 SVG(책)')
  ok(await ev(() => !document.querySelector('.ws').textContent.includes('📒')), '예전 📒 글자는 없다')

  // ---- DB 날짜 칸: 달력 ----
  await page.click('.db-tr[data-row="p-help-r1"] .db-td[data-prop="c-help-date"]')
  await page.waitForSelector('.dbpop .dpop .dq')
  ok(await ev(() => document.documentElement.classList.contains('dt-app') && getComputedStyle(document.querySelector('.dbpop .dq')).paddingRight === '27px'), '브라우저 달력 아이콘 자리에 앱 아이콘(dt-app)')
  ok(await ev(() => getComputedStyle(document.querySelector('.dbpop .dq')).backgroundImage.startsWith('url("data:image/svg+xml')), '같은 자리에 앱 달력 아이콘')
  await page.click('.dbpop .dq')
  await page.waitForSelector('.menu.menu-cal')
  let c = await ev(() => ({ head: document.querySelector('.menu-cal .dc-head span').textContent, on: document.querySelector('.menu-cal .dc-day.on').textContent,
    pop: !!document.querySelector('.dbpop'), z: +getComputedStyle(document.querySelector('.menu-cal')).zIndex > +getComputedStyle(document.querySelector('.dbpop')).zIndex }))
  ok(c.head === '2026년 12월' && c.on === '14' && c.pop && c.z, '칸을 누르면 앱 달력(지금 값 표시, 팝오버 위)', c)
  await page.click('.menu-cal .cal-b[title="다음 달"]')
  ok(await ev(() => document.querySelector('.menu-cal .dc-head span').textContent) === '2027년 1월' && await open('.dbpop'), '다음 달: 달력 안을 눌러도 팝오버는 그대로')
  await page.click('.menu-cal .dc-day:not(.out):text-is("8")'); await sleep(100)
  ok(await val() === '2027-01-08' && !(await open('.menu-cal')) && await open('.dbpop'), '날을 누르면 값이 바뀌고 달력만 닫힌다', await val())
  // 다시 누르면 열리고, 한 번 더 누르면 닫힌다
  await page.click('.dbpop .dq'); await page.waitForSelector('.menu.menu-cal')
  await page.click('.dbpop .dq'); await sleep(80)
  ok(!(await open('.menu-cal')), '열린 칸을 다시 누르면 닫힌다')
  // 키보드: Alt+↓ 로 열고 → 하루 뒤, Enter
  await page.focus('.dbpop .dq'); await page.keyboard.press('Alt+ArrowDown'); await page.waitForSelector('.menu.menu-cal')
  ok(await ev(() => document.querySelector('.menu-cal .dc-day.kb').textContent) === '8', 'Alt+↓: 지금 날에서 시작')
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); await sleep(100)
  ok(await val() === '2027-01-16', '키보드: → ↓ Enter = 8일 뒤', await val())
  await page.focus('.dbpop .dq'); await page.keyboard.press('Alt+ArrowDown'); await page.waitForSelector('.menu.menu-cal')
  await page.keyboard.press('PageUp'); await sleep(50)
  ok(await ev(() => document.querySelector('.menu-cal .dc-head span').textContent) === '2026년 12월', 'PageUp: 이전 달')
  await page.keyboard.press('Escape'); await sleep(80)
  ok(!(await open('.menu-cal')) && await open('.dbpop'), 'Esc: 달력만 닫고 팝오버는 남는다')
  // 오늘 · 지우기
  await page.click('.dbpop .dq'); await page.waitForSelector('.menu.menu-cal')
  await page.click('.menu-cal .cal-b[title="오늘로"]'); await sleep(100)
  ok(await val() === await ev(() => new Date().toLocaleDateString('sv')), '오늘', await val())

  // ---- 시간 포함: 날짜 칸 + 시간 칸, 시간은 앱 목록 ----
  await page.click('.dbpop label.row >> text=시간 포함'); await sleep(100)
  const today = await ev(() => new Date().toLocaleDateString('sv'))
  ok(await val() === today + 'T09:00' && await ev(() => document.querySelectorAll('.dbpop .dq-pair').length === 1 && document.querySelector('.dbpop .dq-t').value === '09:00'), '시간 포함: 날짜 칸 옆에 시간 칸', await val())
  await page.click('.dbpop .dq-t'); await page.waitForSelector('.menu.menu-time')
  const t = await ev(() => { const it = [...document.querySelectorAll('.menu-time .item')]; return { n: it.length, on: it.filter((i) => i.getAttribute('aria-checked') === 'true').map((i) => i.textContent), act: document.querySelector('.menu-time .item.active').textContent, pop: !!document.querySelector('.dbpop') } })
  ok(t.n === 96 && t.on.join() === '오전 9:00' && t.act === '오전 9:00' && t.pop, '시간 목록: 15분 간격, 지금 값에 체크', t)
  await page.click('.menu-time .item:has-text("오후 2:30")'); await sleep(100)
  ok(await val() === today + 'T14:30' && !(await open('.menu-time')) && await open('.dbpop'), '시간을 고르면 값이 바뀐다', await val())
  await page.focus('.dbpop .dq-t'); await page.keyboard.press('Alt+ArrowDown'); await page.waitForSelector('.menu.menu-time')
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); await sleep(100)
  ok(await val() === today + 'T14:45', '키보드: Alt+↓ ↓ Enter', await val())
  ok(await ev(() => getComputedStyle(document.querySelector('.dbpop .dq-t')).backgroundImage.includes('svg')), '시간 칸에도 앱 시계 아이콘')
  await page.keyboard.press('Escape'); await sleep(80)

  // ---- 검색 창의 날짜 거르개: 달력이 검색 창 위에 뜬다 ----
  await page.keyboard.press('Control+p'); await page.waitForSelector('.search .sf select[title="날짜"]')
  await page.selectOption('.search .sf select[title="날짜"]', 'custom')
  await page.click('.search .sf input[type=date][title="이 날부터"]'); await page.waitForSelector('.menu.menu-cal')
  ok(await ev(() => { const m = document.querySelector('.menu-cal'), r = m.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return m.contains(hit) }), '검색 창 위에 달력')
  await page.keyboard.press('Escape'); await sleep(80)
  ok(!(await open('.menu-cal')) && await open('.search'), 'Esc: 달력만 닫힌다')

  ok(errs.length === 0, '오류 없음', errs)
  console.log(H.fails() ? `FAILS ${H.fails()}` : 'ALL OK')
  await browser.close()
})().catch((e) => { console.error(e); process.exit(1) })
