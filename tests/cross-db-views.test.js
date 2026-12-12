// 교차 시나리오 스모크 테스트: w09(그룹·계산·필터 묶음) × w10(차트·양식·타임라인) × w11(선택·열 순서·옆 창·링크된 보기·템플릿)
const H = require('./lib/harness'), { chromium, ok } = H
const fs = require('fs'), path = require('path')
const SRC = H.TARGET
const COPY = path.resolve(H.dir, 'copy-x1.html')
fs.copyFileSync(SRC, COPY)
const opt = (id, name, color = 'default') => ({ id, name, color })
const today = new Date(), pad = (n) => String(n).padStart(2, '0')
const D0 = (off) => { const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + off); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
const V = (id, type, extra = {}) => ({ id, name: id, type, sorts: [], filters: [], hidden: [], widths: { title: 150, 'c-st': 90, 'c-tag': 90, 'c-n': 80, 'c-d': 90, 'c-ck': 60, 'c-t': 70 }, ...extra })
const doc = {
  format: 'offidia/notes', version: 1, docId: 'x1', title: 'X', home: 'home',
  pages: [
    { id: 'home', title: '홈', parent: null, blocks: [{ id: 'b1', type: 'p', html: 'hi' }, { id: 'bo', type: 'database', db: 'db1' },
      { id: 'bl', type: 'database', db: 'db1', views: [
        V('lv1', 'table'),
        V('lv2', 'chart', { chart: { kind: 'bar', x: 'c-st', y: 'count' } }),
        V('lv3', 'timeline', { date: 'c-d', timeline: { unit: 'day', cols: [] } }),
        V('lv4', 'form'),
        V('lv5', 'list', { group: 'c-ck', filters: [{ group: 'or', items: [{ prop: 'c-st', op: 'is', value: 's3' }, { prop: 'c-n', op: 'gt', value: 1000 }] }] }),
        V('lv6', 'board', { group: 'c-st', subGroup: 'c-ck' }),
        V('lv7', 'gallery', { group: 'c-st', open: 'center' }),
      ] }] },
    { id: 'db1', title: '프로젝트', parent: 'home', blocks: [], db: {
      defaultTemplate: 't1',
      props: [{ id: 'title', name: '이름', type: 'title' },
        { id: 'c-st', name: '상태', type: 'status', options: [opt('s1', '시작 전'), opt('s2', '진행 중', 'blue'), opt('s3', '완료', 'green')] },
        { id: 'c-tag', name: '태그', type: 'multi_select', options: [opt('t1', '빨강', 'red'), opt('t2', '파랑', 'blue')] },
        { id: 'c-n', name: '금액', type: 'number', format: 'comma' },
        { id: 'c-d', name: '날짜', type: 'date' },
        { id: 'c-ck', name: '확인', type: 'checkbox' },
        { id: 'c-t', name: '메모', type: 'text' }],
      views: [V('v1', 'table', { group: 'c-st', calc: { 'c-n': 'sum' } })] } },
    ...[
      ['r1', '가', { 'c-st': 's1', 'c-tag': ['t1'], 'c-n': 100, 'c-d': D0(0), 'c-ck': true, 'c-t': 'apple' }],
      ['r2', '나', { 'c-st': 's2', 'c-tag': ['t1', 't2'], 'c-n': 250, 'c-d': D0(2), 'c-t': 'banana' }],
      ['r3', '다', { 'c-st': 's2', 'c-n': 1200, 'c-d': D0(-4), 'c-ck': true, 'c-t': 'apple' }],
      ['r4', '라', { 'c-st': 's3', 'c-tag': ['t2'], 'c-n': 50, 'c-d': D0(5) }],
      ['r5', '마', { 'c-n': 5, 'c-t': 'cherry' }],
      ['r6', '바', { 'c-st': 's1', 'c-n': -30, 'c-d': D0(-3) }],
    ].map(([id, title, props]) => ({ id, title, parent: 'db1', blocks: [], props, created: '2026-12-01T00:00:00.000Z' })),
    { id: 't1', title: '기본 템플릿', parent: 'db1', tpl: true, props: { 'c-n': 999, 'c-t': 'tplmemo', 'c-d': D0(1) }, blocks: [{ id: 'tb1', type: 'p', html: 'TPLBODY' }], created: '2026-12-01T00:00:00.000Z' },
  ], assets: {},
}
let browser
const errs = []
;(async () => {
  browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: 1500, height: 2600 } })
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message + '\n' + (e.stack || '')))
  page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()) })
  await page.addInitScript(() => { delete window.showOpenFilePicker; try { localStorage.clear() } catch {} })
  await page.goto('file:///' + COPY.replace(/\\/g, '/'))
  await page.waitForFunction(() => window.offidia)
  const w = (ms = 70) => page.waitForTimeout(ms)
  await page.evaluate((d) => window.offidia.loadDoc(d), doc); await w()
  await page.evaluate(() => { location.hash = '#p/home' }); await w()
  await page.evaluate(() => window.offidia.setMode('edit')); await w(150)
  const D = () => page.evaluate(() => window.offidia.doc())
  const dbv = async (id) => (await D()).pages.find((p) => p.id === 'db1').db.views.find((v) => v.id === id)
  const lv = async (id) => (await D()).pages.find((p) => p.id === 'home').blocks.find((b) => b.id === 'bl').views.find((v) => v.id === id)
  const rows = async () => (await D()).pages.filter((p) => p.parent === 'db1' && !p.tpl)
  const O = '.db:not(.linked)', L = '.db.linked'
  const setSel = async (label, value) => { await page.locator(`.dbpop label.row:has(.lb:text-is("${label}")) select`).selectOption(value); await w() }
  const esc = async () => { await page.keyboard.press('Escape'); await w() }
  const closePeek = async () => { if (await page.$('.peek')) { await page.click('.peek-bar button[title^="닫기"]'); await w() } }
  const ltab = async (id) => { await page.click(`${L} .db-tab[data-view="${id}"]`); await w(120) }
  const X = async (sel) => (await page.locator(sel).first().boundingBox()).x

  console.log('# 1. 그룹화된 표 × 선택·열 순서·옆 창·템플릿')
  ok(await page.locator(`${O} .db-tr[data-row]`).count() === 6, '원본 표: 행 6 (템플릿 제외)')
  const gh = await page.locator(`${O} .db-grp > .db-gh`).allInnerTexts()
  ok(gh.length === 4 && /시작 전\s*2/.test(gh[0]) && /진행 중\s*2/.test(gh[1]) && /완료\s*1/.test(gh[2]) && /없음\s*1/.test(gh[3]), '그룹 개수(템플릿 제외): ' + JSON.stringify(gh))
  ok((await page.locator(`${O} .db-calc:not(.grp) .db-tf[data-prop="c-n"] b`).innerText()) === '1,575', '전체 합계 1,575 (템플릿 999 제외): ' + await page.locator(`${O} .db-calc:not(.grp) .db-tf[data-prop="c-n"] b`).innerText())
  ok(await page.locator(`${O} .db-tr[data-row] .db-ck input`).count() === 6, '그룹 안 행마다 체크박스')
  const guts = await page.$$eval(`${O} .db-table .db-tr`, (els) => els.map((e) => e.querySelectorAll(':scope > .db-gut').length))
  ok(guts.every((n) => n === 2), '머리글·행·계산 줄 모두 왼쪽 칸 2개: ' + guts.join(''))
  const xTd = await X(`${O} .db-tr[data-row="r1"] .db-td[data-prop="c-n"]`), xGrp = await X(`${O} .db-calc.grp .db-tf[data-prop="c-n"]`), xTot = await X(`${O} .db-calc:not(.grp) .db-tf[data-prop="c-n"]`), xTh = await X(`${O} .db-th[data-prop="c-n"]`)
  ok(Math.abs(xTd - xGrp) < 1 && Math.abs(xTd - xTot) < 1 && Math.abs(xTd - xTh) < 1, `계산 줄 정렬 td=${xTd} grp=${xGrp} tot=${xTot} th=${xTh}`)
  const xGh = await X(`${O} .db-grp > .db-gh .tg`), xTitle = await X(`${O} .db-th[data-prop="title"]`)
  ok(Math.abs(xGh - xTitle) <= 4, `그룹 머리글 여백 gh=${xGh} title=${xTitle}`)
  // 선택 + Shift 범위(그룹을 넘어)
  await page.click(`${O} .db-tr[data-row="r1"] .db-ck input`, { force: true }); await w()
  await page.click(`${O} .db-tr[data-row="r3"] .db-ck input`, { force: true, modifiers: ['Shift'] }); await w()
  const sel = await page.$$eval(`${O} .db-tr.sel`, (els) => els.map((e) => e.dataset.row))
  ok(sel.join() === 'r1,r6,r2,r3', 'Shift 범위(화면 순서, 그룹 넘어): ' + sel.join())
  await page.screenshot({ path: path.join(H.dir, 'x1-a.png'), clip: { x: 250, y: 200, width: 1250, height: 1300 } })
  ok(/4개 선택됨/.test(await page.locator('.db-selbar').innerText()), '작업 막대 4개')
  // 일괄 속성 편집 → 그룹 이동
  await page.click('.db-selbar button:has-text("속성 편집")'); await w()
  await page.click('.menu .item:has-text("상태")'); await w()
  await page.click('.dbpop .bpop .oi:has-text("완료")'); await w(120)
  ok((await rows()).filter((r) => r.props['c-st'] === 's3').length === 5, '일괄 편집 → 완료 5')
  ok(/완료\s*5/.test((await page.locator(`${O} .db-grp > .db-gh`).allInnerTexts()).join('|')), '그룹 다시 묶임')
  await page.keyboard.press('Control+z'); await w(120)
  ok((await rows()).filter((r) => r.props['c-st'] === 's3').length === 1, '일괄 편집 실행 취소')
  if (await page.$('.db-selbar button.x')) { await page.click('.db-selbar button.x'); await w() }
  ok(!(await page.$('.db-selbar')), '선택 해제')
  // 열 순서 끌기(그룹화된 표)
  const drag = async (fromSel, toSel, toX = 0.2) => {
    const a = await page.locator(fromSel).first().boundingBox(), b = await page.locator(toSel).first().boundingBox()
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await page.mouse.down()
    await page.mouse.move(a.x + a.width / 2 + 8, a.y + a.height / 2 + 2, { steps: 2 })
    await page.mouse.move(b.x + b.width * toX, b.y + b.height / 2, { steps: 6 }); await page.mouse.up(); await w(120)
  }
  await drag(`${O} .db-th[data-prop="c-n"] .pn`, `${O} .db-th[data-prop="c-st"]`)
  ok(((await dbv('v1')).order || []).slice(0, 3).join() === 'title,c-n,c-st', '열 순서 저장: ' + JSON.stringify((await dbv('v1')).order))
  const calcOrder = await page.$$eval(`${O} .db-calc.grp`, (els) => Array.from(els[0].querySelectorAll('.db-tf')).map((e) => e.dataset.prop).slice(0, 3).join())
  ok(calcOrder === 'title,c-n,c-st', '계산 줄도 같은 열 순서: ' + calcOrder)
  ok(await page.locator(`${O} .db-grp`).count() === 4 && !(await page.$('.dbpop')), '끌기 뒤 그룹 유지·메뉴 안 열림')
  // 그룹 머리글 + → 그룹 값 + 기본 템플릿
  let n0 = (await rows()).length
  await page.locator(`${O} .db-grp[data-g="s2"] > .db-gh .ga`).click({ force: true }); await w(150)
  let all = await rows(), nr = all.find((r) => !/^r\d$/.test(r.id))
  ok(all.length === n0 + 1 && nr && nr.props['c-st'] === 's2' && nr.props['c-n'] === 999 && nr.props['c-t'] === 'tplmemo' && nr.blocks.length === 1 && nr.blocks[0].html === 'TPLBODY' && nr.blocks[0].id !== 'tb1',
    '그룹 + : 그룹 값(s2) + 기본 템플릿 값·본문: ' + JSON.stringify(nr && { p: nr.props, b: nr.blocks }))
  ok(await page.$(`${O} .db-cell-input`), '새 행 제목 칸 편집 시작')
  await page.keyboard.type('새행'); await page.keyboard.press('Enter'); await w(); await esc()
  const newId = nr.id
  // 옆 창
  await page.hover(`${O} .db-tr[data-row="r1"] .db-td.title`)
  await page.click(`${O} .db-tr[data-row="r1"] .db-open`); await w(120)
  ok(await page.$('.peek.side') && (await page.textContent('.peek .page-title')) === '가', '그룹화된 표에서 옆 창 열기')
  ok(/^1 \/ 7$/.test(await page.textContent('.peek-bar .pos')), '창의 위치(템플릿 제외 7행): ' + await page.textContent('.peek-bar .pos'))
  await closePeek()

  console.log('# 2. 링크된 보기 × 그룹·계산·필터')
  ok(await page.locator(`${L} .db-tr[data-row]`).count() === 7 && await page.locator(`${L} .db-grp`).count() === 0, '링크된 표: 7행, 그룹 없음')
  await page.click(`${L} .db-more`); await page.click('.dbpop [data-setting="group"]'); await w(); await setSel('기준', 'c-ck'); await esc()
  ok((await lv('lv1')).group === 'c-ck' && (await dbv('v1')).group === 'c-st', '그룹 설정은 링크된 보기에만 저장')
  ok(await page.locator(`${L} .db-grp`).count() === 2 && await page.locator(`${O} .db-grp`).count() === 4, '화면도 각각')
  await page.click(`${L} .db-calc:not(.grp) .db-tf[data-prop="c-n"]`); await w()
  await page.click('.menu .item:has-text("평균")'); await w()
  ok((await lv('lv1')).calc['c-n'] === 'average' && (await dbv('v1')).calc['c-n'] === 'sum', '계산도 링크된 보기에만')
  // 그룹 접기(편집 모드 = 보기에 저장)
  await page.locator(`${L} .db-grp > .db-gh .tg`).first().click(); await w()
  ok(((await lv('lv1')).groupCfg || {}).collapsed && !(await dbv('v1')).groupCfg, '접기 상태도 링크된 보기에 저장: ' + JSON.stringify((await lv('lv1')).groupCfg))
  await page.locator(`${L} .db-grp > .db-gh .tg`).first().click(); await w()
  // 링크된 표의 선택(그룹 안) → 원본 화면에도 칠해짐
  await page.click(`${L} .db-tr[data-row="r2"] .db-ck input`, { force: true }); await w()
  ok(await page.locator('.db-tr.sel[data-row="r2"]').count() === 2, '같은 DB의 두 화면 모두 선택 표시')
  await page.click('.db-selbar button.x'); await w()
  // 필터 묶음(또는)이 든 링크된 목록 + 그룹
  await ltab('lv5')
  const lis = await page.$$eval(`${L} .db-li[data-row]`, (els) => els.map((e) => e.dataset.row).sort())
  ok(lis.join() === 'r3,r4', '링크된 목록: 필터 묶음(완료 또는 >1000) → r3,r4: ' + lis.join())
  ok(await page.locator(`${L} .db-chip.grp`).count() === 1, '묶음 칩')
  await page.click(`${L} .db-li[data-row="r4"]`, { modifiers: ['Control'] }); await w()
  ok(await page.locator(`${L} .db-li.sel`).count() === 1 && await page.$('.db-selbar'), '그룹화된 목록 Ctrl+클릭 선택')
  await page.click('.db-selbar button.x'); await w()
  await page.click(`${L} .db-li[data-row="r4"] .lt`); await w(120)
  ok(await page.$('.peek.side') && (await page.textContent('.peek .page-title')) === '라', '그룹화된 목록 → 옆 창')
  ok(/^\d \/ 2$/.test(await page.textContent('.peek-bar .pos')), '창의 이전/다음은 링크된 보기의 필터를 따른다: ' + await page.textContent('.peek-bar .pos'))
  await closePeek()
  // 보드(가로 줄)
  await ltab('lv6')
  ok(await page.locator(`${L} .db-lane`).count() === 2, '링크된 보드 가로 줄 2')
  await page.click(`${L} .db-card[data-row="r1"]`, { modifiers: ['Control'] }); await w()
  await page.click(`${L} .db-card[data-row="r2"]`, { modifiers: ['Shift'] }); await w()
  ok(await page.locator(`${L} .db-card.sel`).count() >= 2, '보드 가로 줄에서 Ctrl/Shift 선택: ' + await page.locator(`${L} .db-card.sel`).count())
  await page.click('.db-selbar button.x'); await w()
  await page.click(`${L} .db-card[data-row="r1"] .ct`); await w(150)
  ok(await page.$('.peek.side'), '보드 카드 → 옆 창'); await closePeek()
  // 갤러리(그룹) + 가운데 창
  await ltab('lv7')
  ok(await page.locator(`${L} .db-grp`).count() >= 3, '링크된 갤러리 그룹')
  await page.click(`${L} .db-gcard[data-row="r2"] .ct`); await w(150)
  ok(await page.$('.peek.center'), '갤러리(열기 방식: 가운데 창) → 가운데 창'); await closePeek()

  console.log('# 3. 링크된 보기 × 차트·타임라인·양식 × 열기·템플릿')
  await ltab('lv2')
  ok(await page.$(`${L} .ch-svg`), '링크된 차트 그려짐')
  await page.locator(`${L} .ch-bar`).first().click({ force: true }); await w(120)
  const links = await page.locator('.dbpop .rowlink[data-row]').count()
  ok(links > 0 && !(await page.$('.dbpop .rowlink[data-row="t1"]')), '차트 행 목록(data-row, 템플릿 없음): ' + links)
  await page.locator('.dbpop .rowlink[data-row]').first().click(); await w(150)
  ok(await page.$('.peek.side'), '차트 행 목록 → 옆 창(전체 페이지로 가지 않음)')
  ok((await page.evaluate(() => location.hash)) === '#p/home', '주소는 그대로'); await closePeek()
  // 차트 설정이 링크된 보기에 저장
  await page.click(`${L} .db-more`); await w()
  const vpTxt = await page.locator('.dbpop .vpop').innerText()
  ok(/레이아웃/.test(vpTxt) && !/속성 표시/.test(vpTxt) && /CSV 합치기/.test(vpTxt), '차트 보기 설정: 레이아웃 있음 · 속성 표시 없음 · CSV 합치기 있음')
  await page.click('.dbpop [data-setting="layout"]')
  ok(await page.locator('.dbpop label:has-text("열기 방식")').isVisible(), '차트 레이아웃에서 열기 방식 설정')
  const cols = await page.locator('.dbpop .vpop .layouts').first().evaluate((e) => getComputedStyle(e).gridTemplateColumns.split(' ').length)
  ok(cols === 4 && await page.locator('.dbpop .vpop .layouts').first().locator('.lay').count() === 9, '레이아웃 9개(피드 포함), 4열: ' + cols)
  await page.locator('.dbpop .vpop .layouts').nth(1).locator('button').nth(1).click(); await w()
  ok(JSON.stringify((await lv('lv2')).chart) !== JSON.stringify(doc.pages[0].blocks[2].views[1].chart), '차트 설정 변경이 링크된 보기에 저장: ' + JSON.stringify((await lv('lv2')).chart).slice(0, 80))
  await esc()
  // 타임라인
  await ltab('lv3')
  const bars = await page.$$eval(`${L} .tl-barx`, (els) => els.map((e) => e.dataset.row))
  ok(bars.length === 6 && !bars.includes('t1'), '타임라인 막대 6(템플릿 날짜가 있어도 막대 없음, 새 행은 템플릿 날짜): ' + bars.join())
  await page.click(`${L} .db-more`)
  ok(!(await page.$(`${L} .db-group`)) && await page.$('.dbpop [data-setting="group"]'), '타임라인 그룹화는 보기 설정에서 열기')
  await page.click('.dbpop [data-setting="group"]'); await w()
  ok(!/하위 그룹/.test(await page.locator('.dbpop').innerText()), '타임라인 그룹 팝오버: 하위 그룹 없음')
  await setSel('기준', 'c-st'); await esc()
  ok((await lv('lv3')).group === 'c-st' && await page.locator(`${L} .tl-g`).count() === 4, '타임라인 그룹 4: ' + await page.locator(`${L} .tl-g`).count())
  await page.locator(`${L} .tl-g .tg`).first().click(); await w(120)
  ok((((await lv('lv3')).groupCfg || {}).collapsed || []).join() === 's1' && await page.locator(`${L} .tl-barx[data-row="r1"]`).count() === 0, '타임라인 그룹 접기')
  await page.locator(`${L} .tl-g .tg`).first().click(); await w(120)
  // 빈 곳 클릭 → 날짜 + 그룹 값 + 템플릿
  n0 = (await rows()).length
  const tb = await page.locator(`${L} .tl-row.addrow .tl-track`).first().boundingBox(), scb = await page.locator(`${L} .tl-scroll`).boundingBox()
  await page.mouse.click(scb.x + scb.width / 2, tb.y + tb.height / 2); await w(150)
  all = await rows(); const tr = all.find((r) => !/^r\d$/.test(r.id) && r.id !== newId)
  ok(all.length === n0 + 1 && tr && tr.props['c-st'] === 's1' && /^\d{4}-\d\d-\d\d$/.test(tr.props['c-d']) && tr.props['c-d'] !== D0(1) && tr.props['c-n'] === 999 && tr.blocks[0] && tr.blocks[0].html === 'TPLBODY',
    '타임라인 빈 곳: 누른 날짜(템플릿 날짜보다 우선) + 그룹 값 + 템플릿: ' + JSON.stringify(tr && tr.props))
  await esc(); await closePeek()
  // 막대: Ctrl+클릭 선택, 클릭 → 옆 창
  const bb = await page.locator(`${L} .tl-barx[data-row="r1"]`).boundingBox()
  await page.keyboard.down('Control'); await page.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.keyboard.up('Control'); await w()
  ok(await page.locator(`${L} .tl-row.sel[data-row="r1"]`).count() === 1 && await page.$('.db-selbar'), '타임라인 막대 Ctrl+클릭 → 선택')
  await page.click('.db-selbar button.x'); await w()
  await page.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2); await w(150)
  ok(await page.$('.peek.side') && (await page.textContent('.peek .page-title')) === '가', '타임라인 막대 클릭 → 옆 창'); await closePeek()
  await page.screenshot({ path: path.join(H.dir, 'x1-b.png'), clip: { x: 250, y: 200, width: 1250, height: 1700 } })
  // 타임라인 보기 설정
  await page.click(`${L} .db-more`); await w()
  const tlTxt = await page.locator('.dbpop .vpop').innerText()
  ok(/그룹화/.test(tlTxt) && /상태/.test(tlTxt) && !/속성 표시/.test(tlTxt), '타임라인 보기 설정 항목')
  await page.click('.dbpop [data-setting="layout"]')
  ok(await page.locator('.dbpop label:has-text("날짜 기준")').isVisible(), '타임라인 날짜 기준은 레이아웃에서 설정')
  await esc()
  // 양식
  await ltab('lv4')
  if (await page.$(`${L} .fm-mode[data-mode="fill"]`)) { await page.click(`${L} .fm-mode[data-mode="fill"]`); await w(120) }
  n0 = (await rows()).length
  await page.locator(`${L} .fm-field[data-prop="title"] input`).fill('양식행'); await w()
  await page.click(`${L} .fm-submit`); await w(200)
  all = await rows(); const fr = all.find((r) => r.title === '양식행')
  ok(all.length === n0 + 1 && fr && fr.props['c-n'] === 999 && fr.blocks[0] && fr.blocks[0].html === 'TPLBODY', '양식 제출 → 행 + 기본 템플릿: ' + JSON.stringify(fr && fr.props))
  ok(await page.$(`${L} .fm-done button[data-row="${fr && fr.id}"]`), '"추가된 행 열기"에 data-row')
  await page.click(`${L} .fm-done button[data-row]`); await w(150)
  ok(await page.$('.peek.side') && (await page.textContent('.peek .page-title')) === '양식행', '추가된 행 열기 → 옆 창'); await closePeek()

  console.log('# 4. 속성·옵션 삭제가 링크된 보기까지 정리')
  await ltab('lv5')
  await page.click(`${O} .db-th[data-prop="c-st"] .pn`); await w(120)
  await page.click('.dbpop .property-status-settings')
  await page.click('.dbpop .status-option[data-opt="s3"]')
  await page.click('.dbpop .status-option-detail .status-delete'); await w(120)
  let f5 = (await lv('lv5')).filters
  ok(f5.length === 1 && f5[0].items.length === 1 && f5[0].items[0].prop === 'c-n', '옵션 삭제 → 링크된 보기의 필터 묶음에서 그 조건만 빠짐: ' + JSON.stringify(f5))
  await page.click('.dbpop .pb.danger:has-text("속성 삭제")'); await w(200)
  const d2 = await D(), lvs = d2.pages.find((p) => p.id === 'home').blocks.find((b) => b.id === 'bl').views
  ok(lvs.every((v) => v.group !== 'c-st' && v.subGroup !== 'c-st') && !lvs.find((v) => v.id === 'lv3').groupCfg, '속성 삭제 → 링크된 보기의 그룹·그룹 설정 정리')
  ok(!lvs.find((v) => v.id === 'lv2').chart.x || lvs.find((v) => v.id === 'lv2').chart.x !== 'c-st', '차트 x축 정리: ' + JSON.stringify(lvs.find((v) => v.id === 'lv2').chart))
  ok(!(await dbv('v1')).group && !((await dbv('v1')).order || []).includes('c-st') || !(await dbv('v1')).group, '원본 보기 그룹 정리')
  for (const id of ['lv1', 'lv2', 'lv3', 'lv4', 'lv5', 'lv6', 'lv7']) { await ltab(id) }
  ok(errs.length === 0, '속성 삭제 뒤 모든 링크된 보기 렌더 오류 없음')
  await page.keyboard.press('Control+z'); await w(150); await page.keyboard.press('Control+z'); await w(150)
  ok((await lv('lv6')).group === 'c-st' && (await lv('lv5')).filters[0].items.length === 2 && (await dbv('v1')).group === 'c-st', '실행 취소 2번 → 복원')

  console.log('# 5. 보기 설정 순서 · 저장 왕복 · 보기 모드')
  await ltab('lv1')
  await page.click(`${L} .db-more`); await w()
  const t = await page.locator('.dbpop .vpop').innerText()
  const idx = ['레이아웃', '속성 표시', '필터', '정렬', '그룹화', '보기 복제', 'CSV로 내보내기', 'CSV 합치기'].map((k) => t.indexOf(k))
  ok(idx.every((i, k) => i >= 0 && (k === 0 || i > idx[k - 1])), '보기 설정 순서: 레이아웃 → 속성 표시 → 필터 → 정렬 → 그룹화 → 복제 → CSV: ' + idx.join())
  await page.click('.dbpop [data-setting="visibility"]')
  ok(await page.locator('.dbpop .vpop .ptog .grip').count() === 6, '속성 표시 줄의 순서 손잡이')
  await esc()
  const before = JSON.stringify((await D()).pages.find((p) => p.id === 'home').blocks.find((b) => b.id === 'bl').views)
  const ser = await page.evaluate(() => window.offidia.serialize())
  ok(ser.startsWith('<!DOCTYPE html>') && ser.includes('"lv3"') && ser.includes('"defaultTemplate"') && ser.includes('"tpl"'), 'serialize에 링크된 보기·템플릿')
  ok(await page.evaluate(() => window.offidia.loadDoc(window.offidia.doc())), 'loadDoc 왕복')
  const after = JSON.stringify((await D()).pages.find((p) => p.id === 'home').blocks.find((b) => b.id === 'bl').views)
  ok(before === after, '링크된 보기(그룹·계산·차트·타임라인·필터 묶음) 정규화 왕복 동일')
  if (before !== after) console.log(before, '\n', after)
  await page.evaluate(() => { location.hash = '#p/home' }); await w(120)
  await page.evaluate(() => window.offidia.setMode('view')); await w(150)
  ok(await page.locator(`${O} .db-ck`).count() === 0 && await page.locator(`${O} .db-grp`).count() === 4, '보기 모드: 체크박스 없음, 그룹 유지')
  const xv = await X(`${O} .db-tr[data-row="r1"] .db-td[data-prop="c-n"]`), xvc = await X(`${O} .db-calc:not(.grp) .db-tf[data-prop="c-n"]`)
  ok(Math.abs(xv - xvc) < 1, '보기 모드 계산 줄 정렬')
  await page.click(`${O} .db-tr[data-row="r2"] .db-td.title`); await w(150)
  ok(await page.$('.peek.side'), '보기 모드: 그룹화된 표 제목 클릭 → 옆 창'); await page.keyboard.press('Escape'); await w()
  for (const id of ['lv2', 'lv3', 'lv4', 'lv5', 'lv6', 'lv7']) { await ltab(id) }
  await page.click(`${L} .db-gcard[data-row="r1"]`); await w(150)
  ok(await page.$('.peek.center'), '보기 모드 갤러리 → 가운데 창'); await page.keyboard.press('Escape'); await w()
  await ltab('lv3')
  await page.locator(`${L} .tl-barx[data-row="r1"]`).click({ force: true }); await w(150)
  ok(await page.$('.peek.side'), '보기 모드 타임라인 막대 → 옆 창'); await page.keyboard.press('Escape'); await w()
  await page.screenshot({ path: path.join(H.dir, 'x1-end.png') })

  ok(errs.length === 0, '콘솔 오류 0 ' + errs.join('\n'))
  console.log(H.fails() ? `${H.fails()} FAILED` : 'ALL OK')
  await browser.close()
  process.exit(H.fails() ? 1 : 0)
})().catch(async (e) => { console.log('CRASH', e); console.log(errs.join('\n')); if (browser) await browser.close(); process.exit(2) })
