// DB 행 UI 연기 시험: 행 선택 → 옆 창 → 가운데 창 → 템플릿 → 보기 설정 → CSV 합치기 창 → 어두운 화면. 단계마다 화면이 떴는지 본다.
const H = require('./lib/harness'), { chromium, ok } = H
H.prep({'test.html':'full'})
const path = require('path')
const fs = require('fs')
const url = 'file:///' + path.join(H.dir, 'test.html').replace(/\\/g, '/')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

;(async () => {
  const browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: 1500, height: 900 } })
  const errors = []
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message + '\n' + (e.stack || '')))
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()) })
  await page.addInitScript(() => { delete window.showOpenFilePicker; try { localStorage.clear() } catch {} })
  await page.goto(url + '#p/p-demo')
  await page.evaluate(() => window.offidia.setMode('edit'))
  await sleep(100)
  await page.evaluate(() => {
    const B = (id, type, html, extra) => Object.assign({ id, type }, html != null ? { html } : {}, extra || {})
    window.offidia.loadDoc({ format: window.offidia.doc().format, version: 1, title: '테스트', home: 'p-start', pages: [
      { id: 'p-start', title: '시작하기', icon: '👋', parent: null, blocks: [B('s1', 'p', '첫 줄'), B('s2', 'p', '둘째 줄')] },
      { id: 'p-demo', title: '블록 둘러보기', icon: '🧩', parent: 'p-start', blocks: [B('d1', 'p', '<b>굵게</b>'), B('d2', 'quote', '단순한 것이 오래 간다.'), { id: 'd3', type: 'database', db: 'p-books' }] },
      { id: 'p-books', title: '읽을 책', icon: '', parent: 'p-demo', blocks: [], db: {
        props: [
          { id: 'title', name: '이름', type: 'title' },
          { id: 'c-state', name: '상태', type: 'status', options: [{ id: 'o-todo', name: '읽을 예정', color: 'default' }, { id: 'o-doing', name: '읽는 중', color: 'blue' }, { id: 'o-done', name: '다 읽음', color: 'green' }] },
          { id: 'c-tags', name: '분야', type: 'multi_select', options: [{ id: 'o-sci', name: '과학', color: 'purple' }, { id: 'o-essay', name: '에세이', color: 'orange' }, { id: 'o-dev', name: '개발', color: 'blue' }] },
          { id: 'c-score', name: '평점', type: 'number' },
          { id: 'c-date', name: '시작한 날', type: 'date' },
        ],
        views: [{ id: 'v-table', name: '표', type: 'table' }, { id: 'v-board', name: '보드', type: 'board', group: 'c-state' }, { id: 'v-cal', name: '캘린더', type: 'calendar', date: 'c-date' }],
      } },
      { id: 'p-book1', title: '요리의 과학', icon: '🍳', parent: 'p-books', props: { 'c-state': 'o-doing', 'c-tags': ['o-sci'], 'c-score': 4, 'c-date': '2026-12-11' }, blocks: [B('r1', 'p', '행은 페이지입니다.')] },
      { id: 'p-book2', title: '느리게 걷기', icon: '', parent: 'p-books', props: { 'c-state': 'o-done', 'c-tags': ['o-essay'], 'c-score': 5 }, blocks: [] },
      { id: 'p-book3', title: '작은 프로그램의 설계', icon: '', parent: 'p-books', props: { 'c-state': 'o-todo', 'c-tags': ['o-dev', 'o-sci'] }, blocks: [] },
    ] })
    location.hash = '#p/p-demo'
  })
  await sleep(150)
  const doc = () => page.evaluate(() => window.offidia.doc())
  const db = async () => (await doc()).pages.find((p) => p.id === 'p-books')
  const rows = async () => (await doc()).pages.filter((p) => p.parent === 'p-books' && !p.tpl)
  const heads = () => page.$$eval('.db-thead .db-th[data-prop]', (els) => els.map((e) => e.dataset.prop))
  const undo = async () => { await page.keyboard.press('Control+z'); await sleep(60) }


  const shot = (n) => page.screenshot({ path: path.join(H.dir, n + '.png') })
  await page.click('.db-tr[data-row="p-book1"] .db-ck input', { force: true })
  await page.click('.db-tr[data-row="p-book2"] .db-ck input', { force: true })
  await page.hover('.db-tr[data-row="p-book3"] .db-td.title')
  await shot('s1-select')
  ok((await page.locator('.db-tr .db-ck input:checked').count()) === 2, 'two rows selected')
  await page.keyboard.press('Escape')
  await page.hover('.db-tr[data-row="p-book1"] .db-td.title')
  await page.click('.db-tr[data-row="p-book1"] .db-open'); await sleep(100)
  await page.click('.peek .blocks .txt')
  await shot('s2-side')
  ok((await page.locator('.peek').count()) === 1 && (await page.locator('.peek .blocks .txt').count()) >= 1, 'row opens in the side peek with its blocks')
  await page.click('.peek-bar button:has-text("가운데 창")'); await sleep(60)
  await shot('s3-center')
  ok((await page.locator('.peek').count()) === 1, 'center peek shows the row')
  await page.click('.peek-bar button[title^="닫기"]'); await sleep(60)
  ok((await page.locator('.peek').count()) === 0, 'peek closes')
  await page.click('.db-new-more'); await page.click('.dbpop .pb:has-text("새 템플릿")'); await sleep(80)
  ok((await page.locator('.peek').count()) === 1 && (await doc()).pages.some((p) => p.parent === 'p-books' && p.tpl), 'new template opens in the peek and is stored as a template row')
  await page.click('.peek-bar button[title^="닫기"]'); await sleep(60)
  await page.click('.db-new-more'); await sleep(50)
  await shot('s4-tplmenu')
  ok((await page.locator('.dbpop .pb').count()) >= 2, 'template menu lists the template')
  await page.keyboard.press('Escape')
  await page.click('.db-more'); await sleep(50)
  await shot('s5-viewsettings')
  ok((await page.locator('.dbpop .pb:has-text("CSV 합치기")').count()) === 1, 'view settings menu has CSV merge')
  fs.writeFileSync(path.join(H.dir, 'merge.csv'), '\uFEFF이름,평점,상태,메모,쪽수\n요리의 과학,5,다 읽음,재밌음,320\n새로운 책,2,보류,,100\n')
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('.dbpop .pb:has-text("CSV 합치기")')])
  await chooser.setFiles(path.join(H.dir, 'merge.csv'))
  await page.waitForSelector('.modal .csvm')
  await shot('s6-csv')
  ok((await page.locator('.modal .csvm').count()) === 1, 'CSV merge dialog opens for the chosen file')
  await page.keyboard.press('Escape')
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.click('.db-tr[data-row="p-book1"] .db-ck input', { force: true })
  await page.hover('.db-tr[data-row="p-book2"] .db-td.title')
  await page.click('.db-tr[data-row="p-book2"] .db-open'); await sleep(100)
  await shot('s7-dark')
  ok((await page.locator('.peek').count()) === 1 && (await page.locator('.db-tr .db-ck input:checked').count()) === 1, 'dark: selection and side peek work')
  ok((await rows()).length === 3, 'rows unchanged by the tour', (await rows()).length)
  ok(!errors.length, 'no console errors', errors.slice(0, 5))
  await browser.close(); process.exit(H.fails() ? 1 : 0)
})()
