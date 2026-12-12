// 펼친 팝업의 여는 단추를 다시 누르면 닫히기만 한다(ui-menu.js popRepress).
// 예전에는 문서의 mousedown이 팝업을 닫은 뒤 단추의 click(손잡이는 pointerup)이 곧바로 다시 열어 펼침 움직임만 되풀이됐다.
// 메뉴 · DB 팝오버 · 아이콘 고르기 · 수식 창 · 날짜 칩 · 손잡이 메뉴 · 서식 막대의 색, 그리고 세 번째 누름은 다시 여는지.
const H = require('./lib/harness'), { ok } = H
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const DOC = {
  format: 'offidia/notes', version: 1, title: '팝업 토글', home: 'a',
  pages: [
    { id: 'a', title: '첫 페이지', icon: '📘', parent: null, blocks: [
      { id: 'p1', type: 'p', html: '문단 하나 <span data-tex="a^2">a^2</span> 끝 <time data-date="2026-12-20">x</time> 뒤' },
      { id: 'p2', type: 'p', html: '고를 글자가 있는 문단' },
      { id: 'dbb', type: 'database', db: 'db1' }] },
    { id: 'db1', title: '표', parent: 'a', blocks: [], db: {
      props: [{ id: 'title', name: '이름', type: 'title' }, { id: 'st', name: '상태', type: 'select', options: [{ id: 'o1', name: '하나', color: 'blue' }] }, { id: 'dt', name: '날짜', type: 'date' }],
      views: [{ id: 'v1', name: '표', type: 'table' }, { id: 'v2', name: '보드', type: 'board' }] } },
    { id: 'r1', title: '행', parent: 'db1', props: {}, blocks: [] },
  ],
}

;(async () => {
  const { browser, page, errs } = await H.open({ edit: true })
  await page.evaluate((d) => { window.offidia.loadDoc(d); location.hash = '#p/a' }, DOC)
  await sleep(400)
  // 메뉴 · 팝오버 · 수식 창이 body에 붙는 횟수(다시 열리면 는다)
  await page.evaluate(() => {
    window.__adds = 0
    new MutationObserver((rs) => { for (const r of rs) for (const n of r.addedNodes) if (n.nodeType === 1 && n.matches('.menu, .dbpop, .texpop')) window.__adds++ }).observe(document.body, { childList: true })
  })
  const open = () => page.evaluate(() => !!document.querySelector('body > .menu, body > .dbpop, body > .texpop'))
  const zero = () => page.evaluate(() => { window.__adds = 0 })
  const adds = () => page.evaluate(() => window.__adds)
  const reset = async () => { await page.keyboard.press('Escape'); await page.mouse.click(1250, 880); await sleep(150) }
  const press = async (sel, before) => { if (before) await before(); await page.click(sel); await sleep(60) }
  const twice = async (name, sel, before) => {
    await press(sel, before)
    const first = await open()
    await zero()
    await press(sel, before)
    const second = await open(), n = await adds()
    ok(first && !second && n === 0, `${name}: 펼친 채 다시 누르면 닫히기만(다시 열리지 않음)`, { first, second, adds: n })
    await press(sel, before)
    ok(await open(), `${name}: 그다음 누름은 다시 연다`)
    await reset()
  }

  await twice('위 막대 더 보기', 'button[title="더 보기"]')
  await twice('사이드바 문서 메뉴', '.ws-name')
  await twice('사이드바 페이지 메뉴', '.tnode[data-id="a"] button[title="페이지 메뉴"]', () => page.hover('.tnode[data-id="a"]'))
  await twice('블록 손잡이(pointerup에서 연다)', '.gutter .g-handle', () => page.hover('.blk[data-id="p1"]'))
  await twice('페이지 아이콘 고르기', '.page-icon')
  await twice('인라인 수식 창', '.imath')
  await twice('날짜 칩', '.blk[data-id="p1"] time')
  await twice('DB 선택 칸', '.db-tr[data-row="r1"] [data-prop="st"]')
  await twice('DB 날짜 칸', '.db-tr[data-row="r1"] [data-prop="dt"]')
  await twice('DB 열 머리', '.db-th[data-prop="st"] .pn')
  await twice('DB 필터', '.db-filter')
  await press('.db-sort')
  await twice('DB 정렬 배지', '.db-sort-add')
  await press('.db-sort')
  await twice('DB 보기 설정', '.db-more')
  await twice('DB 보기 추가', '.db-tab.add')
  await twice('DB 지금 보기 탭', '.db-tab.on')
  await twice('DB 템플릿', '.db-new-more')

  // 메뉴 항목이 같은 자리에 메뉴를 다시 열어도(켜고 끄는 항목) 여는 단추는 그 메뉴를 닫는다
  await press('button[title="더 보기"]')
  await page.click('.menu .item:has-text("작은 텍스트")'); await sleep(60)
  const reopened = await open()
  await zero()
  await press('button[title="더 보기"]')
  ok(reopened && !(await open()) && (await adds()) === 0, '더 보기: 항목을 켜고 끈 뒤에도 단추를 다시 누르면 닫히기만', { reopened })
  await reset()

  // 팝업 안 단추가 연 메뉴: 서식 막대의 색
  await page.evaluate(() => {
    const t = document.querySelector('.blk[data-id="p2"] [data-edit]').firstChild, r = document.createRange()
    r.setStart(t, 0); r.setEnd(t, 5); getSelection().removeAllRanges(); getSelection().addRange(r)
  })
  await page.waitForSelector('.fmtbar')
  const found = await page.evaluate(() => { const b = [...document.querySelectorAll('.fmtbar button')].find((x) => /색/.test(x.title || '')); if (b) b.dataset.t = 'color'; return !!b })
  ok(found, '서식 막대에 색 단추가 있다')
  if (found) {
    await press('.fmtbar button[data-t="color"]')
    const f1 = await open()
    await zero()
    await press('.fmtbar button[data-t="color"]')
    ok(f1 && !(await open()) && (await adds()) === 0, '서식 막대 색: 펼친 채 다시 누르면 닫히기만', { f1 })
    ok(await page.evaluate(() => !!document.querySelector('.fmtbar')), '서식 막대 색: 서식 막대는 그대로')
    await press('.fmtbar button[data-t="color"]')
    ok(await open(), '서식 막대 색: 그다음 누름은 다시 연다')
  }
  await reset()

  // 키보드로 연 메뉴도 마우스로 여는 단추를 누르면 닫힌다
  await page.focus('button[title="더 보기"]')
  await page.keyboard.press('Enter'); await sleep(60)
  const kb = await open()
  await zero()
  await press('button[title="더 보기"]')
  ok(kb && !(await open()) && (await adds()) === 0, '키보드로 연 더 보기: 단추를 누르면 닫히기만', { kb })
  await reset()

  // 다른 단추를 누르면 그 단추의 팝업으로 바뀐다(막지 않는다)
  await press('.db-filter')
  await press('.db-more')
  ok(await page.evaluate(() => !!document.querySelector('body > .dbpop')), '열린 팝업이 있어도 다른 단추는 제 팝업을 연다')
  await reset()

  ok(!errs.length, '페이지 오류 없음', errs)
  await browser.close()
  process.exit(H.fails() ? 1 : 0)
})().catch((e) => { console.log('FAIL 예외: ' + (e && e.stack || e)); process.exit(1) })
