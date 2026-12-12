// DB 차트 · 양식(폼) · 타임라인 보기
const H = require('./lib/harness'), { chromium, ok } = H
const fs = require('fs'), path = require('path')
const SRC = H.TARGET
const COPY = path.resolve(H.dir, 'copy-w10.html')
fs.copyFileSync(SRC, COPY)
const opt = (id, name, color = 'default') => ({ id, name, color })
const today = new Date(), pad = (n) => String(n).padStart(2, '0')
const D0 = (off) => { const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + off); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
const doc = {
  format: 'offidia/notes', version: 1, docId: 't1', title: 'T', home: 'home',
  pages: [
    { id: 'home', title: '홈', parent: null, blocks: [{ id: 'b1', type: 'p', html: 'hi' }, { id: 'b2', type: 'database', db: 'db1' }] },
    { id: 'db1', title: '프로젝트', parent: 'home', blocks: [], db: {
      props: [{ id: 'title', name: '이름', type: 'title' },
        { id: 'c-st', name: '상태', type: 'status', options: [opt('s1', '시작 전'), opt('s2', '진행 중', 'blue'), opt('s3', '완료', 'green')] },
        { id: 'c-tag', name: '태그', type: 'multi_select', options: [opt('t1', '빨강', 'red'), opt('t2', '파랑', 'blue')] },
        { id: 'c-sel', name: '분류', type: 'select', options: [opt('k1', '갑', 'orange'), opt('k2', '을', 'purple')] },
        { id: 'c-n', name: '금액', type: 'number', format: 'comma' },
        { id: 'c-d', name: '날짜', type: 'date' },
        { id: 'c-e', name: '마감', type: 'date' },
        { id: 'c-ck', name: '확인', type: 'checkbox' },
        { id: 'c-u', name: '링크', type: 'url' },
        { id: 'c-m', name: '메일', type: 'email' },
        { id: 'c-p', name: '전화', type: 'phone' },
        { id: 'c-ct', name: '생성', type: 'created_time' },
        { id: 'c-t', name: '메모', type: 'text' }],
      views: [{ id: 'v1', name: '표', type: 'table', sorts: [], filters: [], hidden: [], widths: {} }] } },
    ...[
      ['r1', '가', { 'c-st': 's1', 'c-tag': ['t1'], 'c-sel': 'k1', 'c-n': 100, 'c-d': D0(0), 'c-e': D0(4), 'c-ck': true, 'c-t': 'apple' }],
      ['r2', '나', { 'c-st': 's2', 'c-tag': ['t1', 't2'], 'c-sel': 'k2', 'c-n': 250, 'c-d': D0(2), 'c-t': 'banana' }],
      ['r3', '다', { 'c-st': 's2', 'c-sel': 'k1', 'c-n': 1200, 'c-d': D0(-40) + 'T09:30', 'c-ck': true, 'c-t': 'apple' }],
      ['r4', '라', { 'c-st': 's3', 'c-tag': ['t2'], 'c-n': 50, 'c-d': D0(5) + '/' + D0(9) }],
      ['r5', '마', { 'c-n': 5, 'c-t': 'cherry' }],
      ['r6', '바', { 'c-st': 's1', 'c-n': -30, 'c-d': D0(-3) }],
    ].map(([id, title, props]) => ({ id, title, parent: 'db1', blocks: [], props, created: '2026-12-01T00:00:00.000Z' })),
  ], assets: {},
}
let browser
const errs = []
;(async () => {
  browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } })
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()) })
  page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message + '\n' + e.stack))
  await page.addInitScript(() => { delete window.showOpenFilePicker; delete window.showSaveFilePicker; try { delete Window.prototype.showOpenFilePicker; delete Window.prototype.showSaveFilePicker } catch {} })
  await page.goto('file:///' + COPY.replace(/\\/g, '/'))
  await page.waitForFunction(() => window.offidia)
  const Dc = () => page.evaluate(() => window.offidia.doc())
  const dbp = async () => (await Dc()).pages.find((p) => p.id === 'db1')
  const views = async () => (await dbp()).db.views
  const rows = async () => (await Dc()).pages.filter((p) => p.parent === 'db1')
  const row = async (id) => (await Dc()).pages.find((p) => p.id === id)
  const shot = (n) => page.screenshot({ path: path.join(H.dir, n + '.png') })
  const w = (ms = 80) => page.waitForTimeout(ms)
  ok(await page.evaluate((d) => window.offidia.loadDoc(d), doc), 'loadDoc (1.3.0 모양)')
  await page.evaluate(() => { location.hash = '#p/db1' })
  await page.waitForSelector('.db-table')
  await page.evaluate(() => window.offidia.setMode('edit'))
  await w(300)
  const addView = async (label) => { await page.click('.db-tab.add'); await page.click(`.menu [role=menuitem]:has-text("${label}"), .menu .mi:has-text("${label}")`).catch(async () => { await page.locator('.menu').getByText(label, { exact: true }).click() }); await w() }
  const setSel = async (label, value) => { await page.locator(`.dbpop label.row:has(.lb:text-is("${label}")) select`).selectOption(value); await w() }
  const tog = async (label) => { await page.locator(`.dbpop label.xtog:has-text("${label}") input`).click(); await w() }

  // ===== 차트 =====
  await addView('차트')
  let vs = await views()
  ok(vs.length === 2 && vs[1].type === 'chart', '차트 보기 추가')
  await page.waitForSelector('.db-chart svg.ch-svg')
  ok(await page.locator('.ch-svg path.ch-bar').count() === 4, '상태별 막대 4개(없음 포함): ' + await page.locator('.ch-svg path.ch-bar').count())
  await shot('chart-bar')
  // 툴팁 · 행 팝오버
  await page.locator('.ch-svg .ch-mark').nth(1).hover(); await w()
  ok(await page.locator('.ch-tip').count() === 1 && (await page.locator('.ch-tip').innerText()).includes('2'), '툴팁: ' + (await page.locator('.ch-tip').innerText().catch(() => '')).replace(/\n/g, ' | '))
  await page.locator('.ch-svg .ch-mark').nth(1).click(); await w()
  ok(await page.locator('.dbpop .rowlink').count() === 2, '막대 클릭 → 행 2개 팝오버: ' + await page.locator('.dbpop .rowlink').count())
  await page.keyboard.press('Escape'); await w()
  // 설정
  await page.click('.ch-set'); await w()
  await setSel('Y축', 'c-n')
  await setSel('계산', 'sum')
  ok((await views())[1].chart.y === 'c-n', 'Y축=금액 합계 저장')
  await setSel('묶음', 'c-tag')
  ok(await page.locator('.ch-legend .lg').count() === 3, '묶음 범례 3(없음·빨강·파랑): ' + await page.locator('.ch-legend .lg').count())
  await shot('chart-stacked')
  await setSel('정렬', 'value_desc')
  await tog('빈 값 제외')
  ok((await views())[1].chart.omitEmpty === true, '빈 값 제외')
  await tog('범례'); ok(await page.locator('.ch-legend').count() === 0, '범례 끄기'); await tog('범례')
  await tog('격자'); ok(await page.locator('.ch-grid').count() === 0, '격자 끄기'); await tog('격자')
  await tog('값 표시'); ok(await page.locator('.ch-val').count() === 0, '값 표시 끄기'); await tog('값 표시')
  for (const k of ['hbar', 'line', 'donut', 'bar']) {
    await page.click(`.dbpop .lay[data-kind="${k}"]`); await w(120)
    ok((await views())[1].chart.kind === k && await page.locator('.db-chart svg.ch-svg').count() === 1, '종류 ' + k + ' marks=' + await page.locator('.ch-svg .ch-mark').count())
    await page.keyboard.press('Escape'); await w()
    await shot('chart-' + k + '2')
    await page.click('.ch-set'); await w()
  }
  await setSel('묶음', '')
  await setSel('X축', 'c-d'); await setSel('날짜 단위', 'week')
  ok((await views())[1].chart.xUnit === 'week', '날짜 X축 주 단위; marks=' + await page.locator('.ch-svg .ch-mark').count())
  await page.click('.dbpop .lay[data-kind="line"]'); await w(120)
  await setSel('색', 'purple')
  await page.keyboard.press('Escape'); await shot('chart-line-date')
  await page.click('.ch-set'); await w()
  await setSel('X축', 'c-st'); await setSel('Y축', 'count'); await page.click('.dbpop .lay[data-kind="donut"]'); await setSel('색', 'auto'); await w(120)
  await page.keyboard.press('Escape'); await w()
  ok(await page.locator('.ch-slice').count() === 3, '도넛 조각 3 (빈 값 제외): ' + await page.locator('.ch-slice').count())
  await shot('chart-donut')
  // 필터 적용
  await page.evaluate(() => { })
  await page.click('.db-filter'); await page.click('.dbpop .pb:has-text("필터 추가")'); await w()
  await page.locator('.dbpop .fcond select').first().selectOption('c-ck'); await w()
  ok(await page.locator('.ch-slice').count() === 2, '필터(확인 체크됨) → 조각 2: ' + await page.locator('.ch-slice').count())
  await page.keyboard.press('Escape')
  // 창 크기 반응
  const w1 = await page.locator('.ch-svg').evaluate((e) => e.getAttribute('width'))
  await page.setViewportSize({ width: 800, height: 900 }); await w(200)
  const w2 = await page.locator('.ch-svg').evaluate((e) => e.getAttribute('width'))
  ok(+w2 < +w1, `창 크기 반응 ${w1} → ${w2}`)
  await page.setViewportSize({ width: 1400, height: 900 }); await w(200)
  await page.emulateMedia({ colorScheme: 'dark' }); await w(); await shot('chart-dark'); await page.emulateMedia({ colorScheme: 'light' })
  // 실행 취소
  const before = JSON.stringify((await views())[1])
  await page.evaluate(() => document.activeElement && document.activeElement.blur())
  await page.keyboard.press('Control+z'); await w()
  ok(JSON.stringify((await views())[1]) !== before, '실행 취소로 보기 설정 되돌림')
  await page.keyboard.press('Control+y'); await w()
  ok(JSON.stringify((await views())[1]) === before, '다시 실행')

  // ===== 타임라인 =====
  await addView('타임라인')
  vs = await views()
  const tv = vs[2]
  ok(tv.type === 'timeline' && tv.date === 'c-d' && tv.timeline.end === 'c-e', '타임라인 추가: date=' + tv.date + ' end=' + (tv.timeline || {}).end)
  await page.waitForSelector('.db-tl .tl-barx')
  ok(await page.locator('.tl-barx').count() === 5, '막대 5개(날짜 없는 행 1): ' + await page.locator('.tl-barx').count())
  const bw = (id) => page.locator(`.tl-barx[data-row="${id}"]`).evaluate((e) => e.offsetWidth)
  ok(await bw('r1') === 25 && await bw('r4') === 25 && await bw('r2') === 8, `월 단위 너비 r1(끝 속성 5일)=${await bw('r1')} r4(값 기간 5일)=${await bw('r4')} r2(하루)=${await bw('r2')}`)
  await shot('tl-month')
  await page.click('.tl-unit[data-unit="day"]'); await w(150)
  ok((await views())[2].timeline.unit === 'day' && await bw('r1') === 180, '일 단위 r1=' + await bw('r1'))
  ok(await page.locator('.tl-barx[data-row="r1"]').isVisible(), '오늘 근처가 보임')
  await shot('tl-day')
  // 막대 옮기기
  const drag = async (sel, dx, pos) => {
    const b = await page.locator(sel).boundingBox()
    const x = pos === 'l' ? b.x + 2 : pos === 'r' ? b.x + b.width - 2 : b.x + b.width / 2, y = b.y + b.height / 2
    await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx / 2, y, { steps: 3 }); await page.mouse.move(x + dx, y, { steps: 3 }); await page.mouse.up(); await w(120)
  }
  const center = async (sel) => { await page.locator(sel).evaluate((e) => { const sc = e.closest('.tl-scroll'); sc.scrollLeft += e.getBoundingClientRect().left - sc.getBoundingClientRect().left - sc.clientWidth * 0.6 }); await w(60) }
  await drag('.tl-barx[data-row="r1"]', 72)
  let r = await row('r1')
  ok(r.props['c-d'] === D0(2) && r.props['c-e'] === D0(6), `막대 옮기기 +2일: ${r.props['c-d']} ~ ${r.props['c-e']}`)
  await drag('.tl-barx[data-row="r1"]', 36, 'r')
  r = await row('r1'); ok(r.props['c-d'] === D0(2) && r.props['c-e'] === D0(7), `오른쪽 끝 +1일: 끝=${r.props['c-e']}`)
  await drag('.tl-barx[data-row="r1"]', -36, 'l')
  r = await row('r1'); ok(r.props['c-d'] === D0(1) && r.props['c-e'] === D0(7), `왼쪽 끝 -1일: 시작=${r.props['c-d']}`)
  await center('.tl-barx[data-row="r4"]'); await drag('.tl-barx[data-row="r4"]', 36, 'r')
  r = await row('r4'); ok(r.props['c-d'] === D0(5) + '/' + D0(10), '값의 기간({start,end}) 길이 조절: ' + JSON.stringify(r.props['c-d']))
  await drag('.tl-barx[data-row="r4"]', -72)
  r = await row('r4'); ok(r.props['c-d'] === D0(3) + '/' + D0(8), '값의 기간 옮기기: ' + JSON.stringify(r.props['c-d']))
  await center('.tl-barx[data-row="r2"]'); await drag('.tl-barx[data-row="r2"]', 36, 'r')
  r = await row('r2'); ok(r.props['c-d'] === D0(2) && r.props['c-e'] === D0(3), '끝 속성이 비어 있던 행 늘이기 → 끝 속성 채움: ' + r.props['c-e'])
  await page.keyboard.press('Control+z'); await w()
  r = await row('r2'); ok(!r.props['c-e'], '실행 취소')
  ok(await page.locator('.tl-barx[data-row="r1"]').isVisible(), '다시 그려도 스크롤 위치 유지')
  // 빈 곳 눌러 새 행
  await center('.tl-barx[data-row="r1"]')
  const n0 = (await rows()).length
  const tb = await page.locator('.tl-row.addrow .tl-track').boundingBox()
  const r1b = await page.locator('.tl-barx[data-row="r1"]').boundingBox()
  await page.mouse.click(r1b.x + 36 * 3 + 10, tb.y + tb.height / 2); await w(150)
  const all = await rows()
  ok(all.length === n0 + 1 && all[all.length - 1].props['c-d'] === D0(4), '빈 곳 눌러 새 행: ' + JSON.stringify(all[all.length - 1].props))
  await page.keyboard.type('새 일정'); await page.keyboard.press('Enter'); await w()
  ok((await rows()).pop().title === '새 일정', '새 행 제목 바로 입력')
  // 날짜 없는 행의 빈 줄 누르기
  const eb = await page.locator('.tl-row[data-row="r5"] .tl-track').boundingBox()
  await page.mouse.click(r1b.x + 10, eb.y + eb.height / 2); await w(120)
  ok((await row('r5')).props['c-d'] === D0(1), '날짜 없는 행: 줄을 눌러 날짜 정하기 ' + (await row('r5')).props['c-d'])
  // 설정: 그룹, 표 속성, 끝 날짜 없음
  await page.click('.db-more'); await w()
  await page.click('.dbpop [data-setting="group"]'); await w(); await setSel('기준', 'c-st'); await page.keyboard.press('Escape'); await w(); await page.click('.db-more'); await w()
  await page.click('.dbpop [data-setting="layout"]')
  ok(await page.locator('.tl-g').count() === 4, '그룹 줄 묶음 4: ' + await page.locator('.tl-g').count())
  await page.locator('.dbpop label.xtog:has-text("금액") input').click(); await w()
  ok((await views())[2].timeline.cols.includes('c-n') && await page.locator('.tl-sh .tl-c').count() === 2, '표에 속성 추가')
  await setSel('끝 날짜', '')
  ok(await page.locator('.tl-barx[data-row="r1"] .rz').count() === 2 && await page.locator('.tl-barx[data-row="r4"] .rz').count() === 2, '끝 속성 없음: date 속성이면 하루 막대도 손잡이 있음(값이 기간이 될 수 있음)')
  await setSel('끝 날짜', 'c-e')
  await page.keyboard.press('Escape'); await w()
  await shot('tl-group')
  for (const u of ['week', 'month', 'quarter', 'year']) { await page.click(`.tl-unit[data-unit="${u}"]`); await w(120); ok(await page.locator('.tl-barx').count() >= 6, '단위 ' + u + ' lows=' + await page.locator('.tl-low').count()) }
  await shot('tl-year')
  await page.click('.tl-unit[data-unit="week"]'); await w(120)
  await page.click('.tl-nav[title="다음"]'); await w(500); await page.click('.tl-nav[title="다음"]'); await w(500); await page.click('.tl-nav[title="다음"]'); await w(500)
  const sl1 = await page.locator('.tl-scroll').evaluate((e) => e.scrollLeft)
  await page.click('.tl-today'); await w(700)
  const sl2 = await page.locator('.tl-scroll').evaluate((e) => e.scrollLeft)
  ok(sl1 !== sl2 && await page.locator('.tl-grid .now').evaluate((e) => { const r = e.getBoundingClientRect(), s = e.closest('.tl-scroll').getBoundingClientRect(); return r.left > s.left && r.left < s.right }), `다음 ×3 → 오늘로 이동 (${sl1} → ${sl2})`)
  await shot('tl-week')

  // ===== 양식 =====
  await addView('양식')
  ok((await views())[3].type === 'form', '양식 보기 추가')
  await page.waitForSelector('.fm-card.build')
  ok(await page.locator('.fm-q').count() === 12, '질문 12개(읽기 전용 속성 제외): ' + await page.locator('.fm-q').count())
  await page.fill('.fm-card input.fm-title', '참가 신청'); await page.fill('.fm-card input.fm-desc', '아래 내용을 적어 주세요'); await page.locator('.fm-q[data-prop="c-st"] .fm-ql').click(); await w()
  await page.fill('.fm-q[data-prop="c-st"] .fm-ql', '지금 상태는?'); await page.fill('.fm-q[data-prop="c-st"] .fm-qd', '하나만 고르세요'); await page.locator('.fm-q[data-prop="c-n"] .fm-req input').click(); await w()
  let fv = (await views())[3].form
  ok(fv.title === '참가 신청' && fv.desc === '아래 내용을 적어 주세요' && fv.fields.find((q) => q.prop === 'c-st').label === '지금 상태는?' && fv.fields.find((q) => q.prop === 'c-st').desc === '하나만 고르세요' && fv.fields.find((q) => q.prop === 'c-n').required, '제목·설명·질문 문구·필수 저장')
  await page.locator('.fm-q[data-prop="c-p"] .fm-x[title^="질문 빼기"]').click(); await w()
  ok(!(await views())[3].form.fields.some((q) => q.prop === 'c-p'), '질문 빼기')
  await page.click('.fm-add'); await page.locator('.menu').getByText('전화', { exact: true }).click(); await w()
  ok((await views())[3].form.fields.slice(-1)[0].prop === 'c-p', '질문 추가')
  // 끌어서 순서: 마지막(전화)을 맨 위로
  const g = await page.locator('.fm-q[data-prop="c-p"] .fm-grip').boundingBox(), first = await page.locator('.fm-q').first().boundingBox()
  await page.mouse.move(g.x + 5, g.y + 5); await page.mouse.down(); await page.mouse.move(g.x + 5, g.y - 40, { steps: 4 }); await page.mouse.move(first.x + 30, first.y + 3, { steps: 8 }); await w(100); await page.mouse.move(first.x + 30, first.y + 2, { steps: 2 }); await page.mouse.up(); await w(150)
  ok((await views())[3].form.fields[0].prop === 'c-p', '끌어서 순서 바꾸기: ' + (await views())[3].form.fields.map((q) => q.prop).join(','))
  await page.locator('.fm-q[data-prop="c-p"] .fm-x[title="아래로"]').click(); await w()
  ok((await views())[3].form.fields[1].prop === 'c-p', '↓ 단추')
  await shot('form-build')
  // 작성
  await page.click('.fm-mode[data-mode="fill"]'); await w()
  ok(await page.locator('.fm-card.fill h2').innerText() === '참가 신청', '작성 모드 제목')
  const nRows = (await rows()).length
  await page.click('.fm-submit'); await w()
  ok(await page.locator('.fm-field.err').count() === 2 && (await rows()).length === nRows, '필수 검증(이름·금액): err=' + await page.locator('.fm-field.err').count())
  await shot('form-err')
  const F = (p) => page.locator(`.fm-field[data-prop="${p}"]`)
  await F('title').locator('input').fill('양식으로 만든 행')
  await F('c-n').locator('input').fill('abc'); await page.click('.fm-submit'); await w()
  ok((await F('c-n').locator('.fm-err').innerText()).includes('숫자'), '숫자 검증')
  await F('c-n').locator('input').fill('1,234')
  await F('c-st').locator('.fm-opt').nth(1).click()
  await F('c-tag').locator('.fm-opt').nth(0).click(); await F('c-tag').locator('.fm-opt').nth(1).click()
  await F('c-sel').locator('.fm-opt').nth(1).click()
  await F('c-d').locator('input').fill(D0(10))
  await F('c-ck').locator('input').check()
  await F('c-u').locator('input').fill('example.com/x')
  await F('c-m').locator('input').fill('a@b.co')
  await F('c-p').locator('input').fill('010-1234-5678')
  await F('c-t').locator('input').fill('메모입니다')
  await shot('form-fill')
  await page.click('.fm-submit'); await w(150)
  const nr = (await rows()).pop()
  ok((await rows()).length === nRows + 1 && nr.title === '양식으로 만든 행' && nr.props['c-n'] === 1234 && nr.props['c-st'] === 's2' && JSON.stringify(nr.props['c-tag']) === '["t1","t2"]' && nr.props['c-sel'] === 'k2' && nr.props['c-d'] === D0(10) && nr.props['c-ck'] === true && nr.props['c-u'] === 'example.com/x' && nr.props['c-m'] === 'a@b.co' && nr.props['c-p'] === '010-1234-5678' && nr.props['c-t'] === '메모입니다', '제출 → 행 추가: ' + JSON.stringify(nr.props))
  ok(await page.locator('.fm-done').count() === 1, '제출 완료 화면')
  await shot('form-done')
  await page.click('.fm-again'); await w()
  ok(await page.locator('.fm-field').count() === 12 && await F('title').locator('input').inputValue() === '', '하나 더 작성(빈 양식)')
  // 전체 화면
  await page.click('.fm-fullbtn'); await w()
  ok(await page.locator('.fm-full .fm-card.fill').count() === 1, '전체 화면 작성 모드')
  await page.locator('.fm-full .fm-field[data-prop="title"] input').fill('전체 화면 응답'); await page.locator('.fm-full .fm-field[data-prop="c-n"] input').fill('7')
  await shot('form-full')
  await page.locator('.fm-full .fm-field[data-prop="c-n"] input').press('Enter'); await w(150)
  ok((await rows()).pop().title === '전체 화면 응답' && await page.locator('.fm-full .fm-done').count() === 1, '전체 화면에서 Enter로 제출')
  await page.keyboard.press('Escape'); await w()
  ok(await page.locator('.fm-full').count() === 0, 'Esc로 전체 화면 닫기')
  await page.keyboard.press('Control+z'); await w()
  ok((await rows()).pop().title !== '전체 화면 응답', '제출 실행 취소')

  // ===== 보기 복제 · 이름 · 삭제, 저장 왕복 =====
  await page.click('.db-tab.on'); await w()
  await page.fill('.dbpop .vname', '신청서'); await page.locator('.dbpop .vname').press('Enter'); await w()
  ok((await views())[3].name === '신청서', '보기 이름 변경')
  await page.click('.dbpop .pb:has-text("보기 복제")'); await w()
  vs = await views(); ok(vs.length === 5 && vs[4].type === 'form' && vs[4].form.title === '참가 신청', '보기 복제')
  await page.click('.db-tab.on'); await w(); await page.click('.dbpop .pb:has-text("보기 삭제")'); await w()
  ok((await views()).length === 4, '보기 삭제')
  const html = await page.evaluate(() => window.offidia.serialize())
  const d1 = await Dc()
  ok(await page.evaluate((d) => window.offidia.loadDoc(d), d1), '다시 불러오기')
  const d2 = await Dc()
  const strip = (d) => JSON.stringify(d.pages.map((p) => ({ ...p, updated: 0 }))); ok(strip(d1) === strip(d2), '저장 왕복: 문서 동일')
  for (let i = 0; i < d1.pages.length; i++) if (JSON.stringify(d1.pages[i]) !== JSON.stringify(d2.pages[i])) console.log('DIFF', JSON.stringify(d1.pages[i]).slice(0, 3000), '\n', JSON.stringify(d2.pages[i]).slice(0, 3000))
  ok(html.includes('"type":"timeline"') || html.includes('"type": "timeline"'), 'serialize에 새 보기 포함')
  // 속성 삭제 → 보기 정리
  await page.evaluate(() => { location.hash = '#p/home' }); await w(200)
  ok(await page.locator('.db.inline').count() === 1, '인라인 DB 블록')
  for (const [i, sel] of [[1, '.db-chart svg'], [2, '.db-tl .tl-barx'], [3, '.db-form .fm-card']]) { await page.locator('.db.inline .db-tab').nth(i).click(); await w(150); ok(await page.locator('.db.inline ' + sel).count() >= 1, '인라인에서 ' + sel) }
  await shot('inline-form')
  // 보기 모드
  if (await page.locator('.fm-again').count()) await page.click('.fm-again')
  await page.evaluate(() => window.offidia.setMode('view')); await w(200)
  ok(await page.locator('.db.inline .fm-card.fill').count() === 1 && await page.locator('.fm-submit').isDisabled(), '보기 모드: 작성 화면, 제출 비활성')
  await page.locator('.db.inline .db-tab').nth(2).click(); await w(150)
  ok(await page.locator('.tl-barx').count() >= 6 && await page.locator('.tl-row.addrow').count() === 0, '보기 모드 타임라인(추가 줄 없음)')
  await page.evaluate(() => window.offidia.setMode('edit')); await w(200)
  // 슬래시 메뉴
  for (const [kw, sel] of [['차트 보기', '.db-chart'], ['타임라인 보기', '.db-tl'], ['양식 보기', '.db-form']]) {
    await page.locator('[data-edit="b1"]').click(); await page.keyboard.press('End'); await page.keyboard.press('Enter'); await page.keyboard.type('/' + kw); await w(150); await page.keyboard.press('Enter'); await w(250)
    ok(await page.locator('.db.inline ' + sel).count() >= 1, '슬래시: ' + kw)
    await page.evaluate(() => document.activeElement && document.activeElement.blur())
  }
  await shot('slash')
  // 회귀: 글 입력, 실행 취소
  await page.locator('[data-edit="b1"]').click(); await page.keyboard.press('End'); await page.keyboard.type(' world'); await w(1200)
  ok((await Dc()).pages[0].blocks[0].html.includes('world'), '글 입력')
  await page.keyboard.press('Control+z'); await w()
  ok(!(await Dc()).pages[0].blocks[0].html.includes('world'), '글 입력 실행 취소')
  await finish()
})().catch((e) => { console.log('CRASH', String(e).slice(0,600)); return finish() })
async function finish() {
  console.log(errs.length ? 'CONSOLE ERRORS:\n' + errs.join('\n') : 'no console errors')
  console.log(H.fails() ? `${H.fails()} FAILED` : 'ALL OK')
  await browser.close()
}
