// DB 그룹 · 계산(합계 등) · 필터 묶음 · 끌어 옮기기
const H = require('./lib/harness'), { chromium, ok } = H
const fs = require('fs'), path = require('path')
const SRC = H.TARGET
const COPY = path.resolve(H.dir, 'copy-w09t1.html')
fs.copyFileSync(SRC, COPY)
const opt = (id, name, color = 'default') => ({ id, name, color })
const doc = {
  format: 'offidia/notes', version: 1, docId: 't1', title: 'T', home: 'home',
  pages: [
    { id: 'home', title: '홈', parent: null, blocks: [{ id: 'b1', type: 'p', html: 'hi' }] },
    { id: 'db1', title: 'DB', parent: 'home', blocks: [], db: {
      props: [{ id: 'title', name: '이름', type: 'title' },
        { id: 'c-st', name: '상태', type: 'status', options: [opt('s1', '시작 전'), opt('s2', '진행 중', 'blue'), opt('s3', '완료', 'green')] },
        { id: 'c-tag', name: '태그', type: 'multi_select', options: [opt('t1', '빨강', 'red'), opt('t2', '파랑', 'blue')] },
        { id: 'c-n', name: '금액', type: 'number', format: 'comma' },
        { id: 'c-d', name: '날짜', type: 'date' },
        { id: 'c-ck', name: '확인', type: 'checkbox' },
        { id: 'c-t', name: '메모', type: 'text' }],
      views: [
        { id: 'v1', name: '표', type: 'table', sorts: [], filters: [{ prop: 'c-n', op: 'gt', value: 0 }], hidden: [], widths: {} },
        { id: 'v2', name: '보드', type: 'board', group: 'c-st', sorts: [], filters: [], hidden: [], widths: {} },
        { id: 'v3', name: '목록', type: 'list', sorts: [], filters: [], hidden: [], widths: {} },
        { id: 'v4', name: '갤러리', type: 'gallery', sorts: [], filters: [], hidden: [], widths: {} },
      ] } },
    ...[
      ['r1', '가', { 'c-st': 's1', 'c-tag': ['t1'], 'c-n': 100, 'c-d': '2026-12-11', 'c-ck': true, 'c-t': 'apple' }],
      ['r2', '나', { 'c-st': 's2', 'c-tag': ['t1', 't2'], 'c-n': 250, 'c-d': '2026-12-12', 'c-t': 'banana' }],
      ['r3', '다', { 'c-st': 's2', 'c-n': 1200, 'c-d': '2026-11-03', 'c-ck': true, 'c-t': 'apple' }],
      ['r4', '라', { 'c-st': 's3', 'c-tag': ['t2'], 'c-n': 50, 'c-d': '2025-05-05' }],
      ['r5', '마', { 'c-n': 5, 'c-t': 'cherry' }],
      ['r6', '바', { 'c-st': 's1', 'c-n': 0 }],
    ].map(([id, title, props]) => ({ id, title, parent: 'db1', blocks: [], props, created: '2026-12-01T00:00:00.000Z' })),
  ], assets: {},
}
;(async () => {
  const browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: 1400, height: 1700 } })
  const errs = []
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()) })
  page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message + '\n' + e.stack))
  await page.addInitScript(() => { delete window.showOpenFilePicker; delete window.showSaveFilePicker; try { delete Window.prototype.showOpenFilePicker; delete Window.prototype.showSaveFilePicker } catch {} })
  await page.goto('file:///' + COPY.replace(/\\/g, '/'))
  await page.waitForFunction(() => window.offidia)
  const load = async (d) => ok(await page.evaluate((d) => window.offidia.loadDoc(d), d), 'loadDoc')
  const D = () => page.evaluate(() => window.offidia.doc())
  const view = async (id) => (await D()).pages.find((p) => p.id === 'db1').db.views.find((v) => v.id === id)
  const tab = async (id) => { await page.click(`.db-tab[data-view="${id}"]`); await page.waitForTimeout(50) }
  await load(doc)
  await page.evaluate(() => { location.hash = '#p/db1' })
  await page.waitForSelector('.db-table')
  await page.evaluate(() => window.offidia.setMode('edit'))
  await page.waitForTimeout(300)
  ok((await page.evaluate(() => window.offidia.status().mode)) === 'edit', 'edit mode')
  const rowCount = () => page.locator('.db-tr[data-row]').count()
  // --- 1. 필터 하위 호환
  ok(await rowCount() === 5, 'flat filter n>0 → 5 rows: ' + await rowCount())
  // 필터 UI
  const filter = page.locator('.db-filter')
  await filter.click()
  await page.locator('.db-filter-rules').waitFor({ state: 'hidden' })
  ok(await filter.getAttribute('aria-expanded') === 'false' && await page.locator('.db-filter-rules').isHidden() && await rowCount() === 5, '접어도 필터 적용 유지')
  await filter.click()
  ok(await filter.getAttribute('aria-expanded') === 'true' && await page.locator('.db-filter-rules').isVisible(), '필터 규칙 다시 펼치기')
  await page.click('.db-filter-add')
  await page.click('.dbpop .pb:has-text("필터 그룹 추가")')
  let v = await view('v1')
  ok(v.filters.length === 2 && v.filters[1].group === 'or' && v.filters[1].items.length === 1, 'group added ' + JSON.stringify(v.filters))
  // 그룹 안 조건: 속성=메모, 값 apple
  const g = page.locator('.dbpop .fgrp').first()
  await g.locator('.fcond select').first().selectOption('c-t')
  await g.locator('.fcond select').nth(1).selectOption('is')
  await g.locator('.fcond .fv').fill('apple'); await g.locator('.fcond .fv').press('Enter')
  await page.waitForTimeout(50)
  ok(await rowCount() === 2, 'n>0 AND (memo is apple) → 2: ' + await rowCount())
  await page.locator('.dbpop .fgrp').first().locator('.pb:has-text("필터 추가")').click()
  const g2 = page.locator('.dbpop .fgrp').first().locator('.fnode').nth(1)
  await g2.locator('.fcond select').first().selectOption('c-st')
  await g2.locator('.fcond select').nth(2).selectOption('s3')
  await page.waitForTimeout(50)
  ok(await rowCount() === 3, 'n>0 AND (apple OR 완료) → 3: ' + await rowCount())
  // 묶음 안을 그리고로
  await g2.locator('.fj select').selectOption('and')
  ok(await rowCount() === 0, 'n>0 AND (apple AND 완료) → 0: ' + await rowCount())
  await page.locator('.dbpop .fgrp').first().locator('.fnode').nth(1).locator('.fj select').selectOption('or')
  // 맨 위를 또는으로
  await page.locator('.dbpop .flist').first().locator(':scope > .fnode').nth(1).locator(':scope > .fj select').selectOption('or')
  v = await view('v1')
  ok(v.filterOp === 'or', 'root or')
  ok(await rowCount() === 5, 'n>0 OR (apple OR 완료) → 5: ' + await rowCount())
  await page.screenshot({ path: H.tmp('f1.png') })
  // 중첩 3단: 그룹 안에 그룹 추가
  await page.locator('.dbpop .fgrp').first().locator('.pb:has-text("필터 그룹 추가")').click()
  v = await view('v1')
  ok(v.filters[1].items.length === 3 && v.filters[1].items[2].items, 'nested depth 3')
  ok(await page.locator('.dbpop .fgrp .fgrp .pb:has-text("필터 그룹 추가")').count() === 0, 'no deeper group button')
  ok(await rowCount() === 5, 'incomplete cond ignored: ' + await rowCount())
  // 풀기
  await page.locator('.dbpop .fgrp .fgrp').locator('xpath=..').locator(':scope > .pb:has-text("풀기")').click()
  v = await view('v1')
  ok(v.filters[1].items.length === 3 && v.filters[1].items[2].prop === 'title', 'ungroup nested ' + JSON.stringify(v.filters[1].items))
  // 조건 → 그룹으로
  await page.locator('.dbpop .flist').first().locator(':scope > .fnode').first().locator('.pb[title="필터 그룹으로 바꾸기"]').click()
  v = await view('v1')
  ok(v.filters[0].items && v.filters[0].items[0].prop === 'c-n', 'wrap to group')
  await page.locator('.dbpop .flist').first().locator(':scope > .fnode').first().locator(':scope > .pb:has-text("풀기")').click()
  v = await view('v1'); ok(v.filters[0].prop === 'c-n', 'unwrap')
  ok(await page.locator('.db-chip.grp').count() === 1, 'group chip: ' + await page.locator('.db-chips').innerText())
  await page.keyboard.press('Escape')
  await page.click('.db-chip.grp')
  ok(await page.locator('.dbpop .fgrp').isVisible(), '규칙 칩에서 중첩 필터 편집기 열기')
  await page.keyboard.press('Escape')
  // undo
  await page.keyboard.press('Control+z'); v = await view('v1'); ok(v.filters[0].items, 'undo works')
  await page.keyboard.press('Control+Shift+z')
  // 새 행 자동 채우기: 루트 and + cond
  await page.evaluate(() => { const d = window.offidia.doc(); const v = d.pages.find((p) => p.id === 'db1').db.views[0]; delete v.filterOp; v.filters = [{ prop: 'c-st', op: 'is', value: 's2' }, { group: 'or', items: [{ prop: 'c-ck', op: 'checked', value: '' }, { prop: 'c-t', op: 'is', value: 'zzz' }] }, { group: 'and', items: [{ prop: 'c-t', op: 'contains', value: 'app' }] }]; window.offidia.loadDoc(d) })
  await page.waitForTimeout(100)
  ok(await rowCount() === 1, 'st=진행 AND (ck OR zzz) AND (contains app) → 1: ' + await rowCount())
  await page.click('.db-new'); await page.waitForTimeout(100)
  let d = await D(); let nr = d.pages.filter((p) => p.parent === 'db1').find((p) => !/^r\d$/.test(p.id))
  ok(nr && nr.props['c-st'] === 's2' && nr.props['c-t'] === 'app' && !nr.props['c-ck'], 'prefill only AND conds ' + JSON.stringify(nr && nr.props))
  await page.keyboard.press('Escape')
  // --- 2. 그룹화 (표)
  await page.evaluate(() => { const d = window.offidia.doc(); d.pages = d.pages.filter((p) => p.parent !== 'db1' || /^r\d$/.test(p.id)); d.pages.find((p) => p.id === 'db1').db.views[0].filters = []; window.offidia.loadDoc(d); location.hash = '#p/db1' })
  await page.waitForTimeout(200)
  await page.click('.db-more')
  await page.click('.dbpop [data-setting="group"]')
  await page.locator('.dbpop .row:has-text("기준") select').first().selectOption('c-st')
  await page.waitForTimeout(50)
  await page.screenshot({ path: H.tmp('g0.png') })
  await page.keyboard.press('Escape')
  const heads = () => page.$$eval('.db-gh', (els) => els.map((e) => e.innerText.replace(/\s+/g, ' ').trim()))
  console.log(await heads())
  ok((await heads()).length === 4, 'four groups incl. none')
  // 접기
  await page.locator('.db-grp[data-g="s2"] > .db-gh .tg').click(); await page.waitForTimeout(50)
  v = await view('v1'); ok(v.groupCfg.collapsed.includes('s2') && await page.locator('.db-grp[data-g="s2"] .db-tr').count() === 0, 'collapse saved')
  await page.locator('.db-grp[data-g="s2"] > .db-gh .tg').click(); await page.waitForTimeout(50)
  v = await view('v1'); ok(!v.groupCfg, 'expand → cfg removed')
  // 그룹에 새 행
  await page.locator('.db-grp[data-g="s3"] > .db-gh').hover()
  await page.locator('.db-grp[data-g="s3"] > .db-gh .ga').click(); await page.waitForTimeout(100)
  await page.keyboard.type('새행'); await page.keyboard.press('Enter'); await page.waitForTimeout(100)
  d = await D(); nr = d.pages.find((p) => p.title === '새행')
  ok(nr && nr.props['c-st'] === 's3', 'new row in group preset')
  // 끌어 옮기기 r1(s1) → s3 그룹
  const dragTo = async (fromSel, toSel, dy = 0) => {
    const a = await page.locator(fromSel).first().boundingBox(), b = await page.locator(toSel).first().boundingBox()
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await page.mouse.down()
    await page.mouse.move(a.x + a.width / 2 + 8, a.y + a.height / 2 + 8, { steps: 3 })
    await page.mouse.move(b.x + Math.min(b.width / 2, 200), b.y + b.height / 2 + dy, { steps: 6 })
    await page.waitForTimeout(50); if (process.env.OFFIDIA_SHOT) { await page.screenshot({ path: H.dir + '/drag' + (global.dn = (global.dn || 0) + 1) + '.png' }); console.log('drag', global.dn, fromSel, JSON.stringify(a), JSON.stringify(b), await page.evaluate(() => [document.querySelectorAll('.db-ghost').length, document.querySelectorAll('.drop-on').length])) }
    await page.mouse.up(); await page.waitForTimeout(100)
  }
  await page.locator('.db-tr[data-row="r1"]').hover()
  await dragTo('.db-tr[data-row="r1"] .db-rh', '.db-grp[data-g="s3"] .db-tr[data-row="r4"]', -4)
  d = await D(); ok(d.pages.find((p) => p.id === 'r1').props['c-st'] === 's3', 'drag table row to group → status changed')
  ok(d.pages.findIndex((p) => p.id === 'r1') < d.pages.findIndex((p) => p.id === 'r4'), 'and reordered before r4')
  // --- 3. 계산
  await page.locator('.db-calc:not(.grp) .db-tf[data-prop="c-n"]').click()
  console.log('menu?', await page.locator('.menu').count(), await page.locator('.menu .item').allInnerTexts())
  await page.locator('.menu .item:has-text("합계")').click(); await page.waitForTimeout(50)
  ok((await page.locator('.db-calc:not(.grp) .db-tf[data-prop="c-n"] b').innerText()) === '1,605', 'sum ' + await page.locator('.db-calc:not(.grp) .db-tf[data-prop="c-n"]').innerText())
  ok(await page.locator('.db-calc.grp').count() === 4, 'per-group calc rows')
  console.log(await page.$$eval('.db-calc.grp .db-tf[data-prop="c-n"]', (els) => els.map((e) => e.innerText)))
  const calc = async (fn, prop = 'c-n') => page.evaluate(([fn, prop]) => { const d = window.offidia.doc(); const v = d.pages.find((p) => p.id === 'db1').db.views[0]; v.calc = { [prop]: fn }; window.offidia.loadDoc(d); return document.querySelector(`.db-calc:not(.grp) .db-tf[data-prop="${prop}"] b`)?.innerText }, [fn, prop])
  const exp = { count_all: '7', count_values: '6', unique: '6', empty: '1', not_empty: '6', percent_empty: '14.3%', average: '267.5', median: '75', min: '0', max: '1,200', range: '1,200' }
  for (const [fn, e] of Object.entries(exp)) { const r = await calc(fn); ok(r === e, `calc ${fn} = ${r} (expect ${e})`) }
  ok(await calc('earliest', 'c-d') === '2025년 5월 5일', 'earliest'); ok(await calc('latest', 'c-d') === '2026년 12월 12일', 'latest')
  ok(await calc('date_range', 'c-d') === '586일', 'date range ' + await calc('date_range', 'c-d'))
  ok(await calc('checked', 'c-ck') === '2', 'checked'); ok(await calc('percent_unchecked', 'c-ck') === '71.4%', 'pct unchecked ' + await calc('percent_unchecked', 'c-ck'))
  ok(await calc('sum', 'c-t') === undefined, 'invalid calc dropped by normalize')
  ok(await calc('count_values', 'c-tag') === '4', 'multi count values'); ok(await calc('unique', 'c-tag') === '2', 'multi unique')
  await page.screenshot({ path: H.tmp('g1.png') })
  // --- 4. 하위 그룹 + 날짜 단위 등
  const setv = (i, patch) => page.evaluate(([i, patch]) => { const d = window.offidia.doc(); Object.assign(d.pages.find((p) => p.id === 'db1').db.views[i], patch); return window.offidia.loadDoc(d) }, [i, patch])
  await setv(0, { subGroup: 'c-ck', calc: { 'c-n': 'sum' } })
  console.log(await heads())
  ok(await page.locator('.db-grp.sub').count() >= 4, 'subgroups rendered')
  await page.screenshot({ path: H.tmp('g2.png') })
  // 하위 그룹으로 끌기: r6 (s1, unchecked) → s2 / checked
  await page.locator('.db-tr[data-row="r6"]').hover()
  await dragTo('.db-tr[data-row="r6"] .db-rh', '.db-grp.sub[data-g="s2"][data-s="1"] .db-tr[data-row="r3"]', 6)
  d = await D(); let r6 = d.pages.find((p) => p.id === 'r6'); ok(r6.props['c-st'] === 's2' && r6.props['c-ck'] === true, 'drag into subgroup sets both ' + JSON.stringify(r6.props))
  for (const [by, n] of [['day', 4], ['week', 4], ['month', 3], ['year', 2], ['relative', 4]]) {
    await setv(0, { group: 'c-d', subGroup: undefined, groupCfg: { by } })
    const hs = await heads(); console.log(by, hs)
  }
  await setv(0, { group: 'c-n', groupCfg: { step: 100 } }); console.log('num', await heads())
  await setv(0, { group: 'c-t', groupCfg: { by: 'alpha', sort: 'desc' } }); console.log('alpha', await heads())
  await setv(0, { group: 'c-tag', groupCfg: { hideEmpty: true } }); console.log('multi', await heads())
  ok(await page.locator('.db-tr[data-row="r2"]').count() === 2, 'multi-select row in two groups')
  // multi 끌기: r2를 빨강 → 파랑 (이미 파랑 있음 → 빨강만 빠짐)
  await page.locator('.db-grp[data-g="t1"] .db-tr[data-row="r2"]').hover()
  await dragTo('.db-grp[data-g="t1"] .db-tr[data-row="r2"] .db-rh', '.db-grp[data-g="t2"] .db-tr[data-row="r4"]')
  d = await D(); ok(JSON.stringify(d.pages.find((p) => p.id === 'r2').props['c-tag']) === '["t2"]', 'multi drag ' + JSON.stringify(d.pages.find((p) => p.id === 'r2').props['c-tag']))
  // --- 5. 목록·갤러리
  await setv(2, { group: 'c-st', subGroup: 'c-ck' }); await setv(3, { group: 'c-st', colCalc: { prop: 'c-n', fn: 'sum' } })
  await tab('v3'); console.log('list', await heads()); await page.screenshot({ path: H.tmp('l1.png') })
  await dragTo('.db-li[data-row="r5"]', '.db-grp[data-g="s3"] .db-li[data-row="r4"]')
  d = await D(); ok(d.pages.find((p) => p.id === 'r5').props['c-st'] === 's3', 'list drag → group'); ok(page.url().endsWith('#p/db1'), 'no navigation after drag ' + page.url())
  await tab('v4'); console.log('gallery', await heads()); await page.screenshot({ path: H.tmp('ga1.png') })
  await dragTo('.db-gcard[data-row="r5"]', '.db-grp[data-g="s1"] .db-gcard[data-row="r1"], .db-grp[data-g="s1"] .db-gh')
  d = await D(); ok(d.pages.find((p) => p.id === 'r5').props['c-st'] === 's1', 'gallery drag → group ' + d.pages.find((p) => p.id === 'r5').props['c-st']); ok(page.url().endsWith('#p/db1'), 'no nav')
  // --- 6. 보드 + 가로 줄
  await tab('v2'); console.log('board cols', await page.$$eval('.db-col-h', (els) => els.map((e) => e.innerText.replace(/\s+/g, ' '))))
  await dragTo('.db-card[data-row="r4"]', '.db-col[data-col="s1"]')
  d = await D(); ok(d.pages.find((p) => p.id === 'r4').props['c-st'] === 's1', 'board drag (no lanes)')
  await setv(1, { subGroup: 'c-ck', colCalc: { prop: 'c-n', fn: 'sum' } })
  await page.screenshot({ path: H.tmp('b1.png') })
  console.log('lanes', await heads(), await page.$$eval('.db-col-h', (els) => els.map((e) => e.innerText.replace(/\s+/g, ' '))))
  await dragTo('.db-card[data-row="r4"]', '.db-lane:has(.db-col[data-sub="1"]) .db-col[data-col="s3"]')
  d = await D(); let r4 = d.pages.find((p) => p.id === 'r4'); ok(r4.props['c-st'] === 's3' && r4.props['c-ck'] === true, 'board lane drag sets both ' + JSON.stringify(r4.props))
  await page.locator('.db-lane .db-gh .tg').first().click(); await page.waitForTimeout(50)
  v = await view('v2'); ok(v.subGroupCfg && v.subGroupCfg.collapsed.length === 1, 'lane collapse saved')
  await page.locator('.db-lane:not(.folded) .db-col[data-col="s2"] .db-add-row').first().click(); await page.waitForTimeout(200)
  console.log('url after board add', page.url())
  await page.goBack(); await page.waitForTimeout(100)
  // 그룹 팝오버(보드)
  await page.click('.db-more'); await page.click('.dbpop [data-setting="group"]'); await page.screenshot({ path: H.tmp('gp.png') })
  await page.locator('.dbpop .glist').first().locator('input').nth(1).uncheck(); await page.waitForTimeout(50)
  v = await view('v2'); ok(v.groupCfg && v.groupCfg.hidden.length === 1, 'hide group ' + JSON.stringify(v.groupCfg))
  await page.keyboard.press('Escape')
  // --- 7. 저장 왕복·속성 삭제 정리·보기 모드
  const ser = await page.evaluate(() => window.offidia.serialize())
  ok(ser.includes('"subGroup"') && ser.includes('"colCalc"'), 'serialize has fields')
  const before = JSON.stringify((await D()).pages.find((p) => p.id === 'db1').db)
  await page.evaluate(() => window.offidia.loadDoc(window.offidia.doc()))
  ok(before === JSON.stringify((await D()).pages.find((p) => p.id === 'db1').db), 'normalize is idempotent')
  await page.evaluate(() => window.offidia.setMode('view')); await page.waitForTimeout(100)
  await tab('v1'); await page.screenshot({ path: H.tmp('view.png') })
  await page.locator('.db-gh .tg').first().click(); await page.waitForTimeout(50)
  ok(await page.locator('.db-grp.folded').count() === 1, 'view-mode fold (transient)')
  ok(errs.length === 0, 'no console errors ' + errs.join('\n'))
  console.log(H.fails() ? `${H.fails()} FAILED` : 'ALL OK')
  await browser.close()
})().catch((e) => { console.error(e); process.exit(1) })
