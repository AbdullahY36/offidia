// 데이터베이스 점검: 옆 창이 열린 동안 뒤 화면(모든 보기)이 값 변경을 반영하고 조작해도 옆 창이 닫히지 않음
const { ok, info, boot, full } = require('./lib/db-full-env')
;(async () => {
  const t = await boot()
  const { page, E, J, w8 } = t
  await t.load(full(), '#p/H')
  const setView = async (v) => { await E(`DBUI.view.set('D', '${v}'); renderAll()`); await w8(250) }
  // 표에서 행을 옆 창으로
  await E(`openRow('r4', { dbId: 'D', viewId: 'v1' })`); await w8(300)
  ok(await J(`!!PEEK && S.pageId === 'r4'`), 'peek open')
  // 옆 창 제목 타이핑 → 뒤 표에 반영?
  await page.locator('.peek [data-key="title"], .peek .page-title, .peek h1').first().click(); await w8(100)
  await page.keyboard.press('End'); await page.keyboard.type('XY'); await w8(1300)
  ok(await J(`pageById('r4').title`) === 'DXY', 'title typed in peek', await J(`pageById('r4').title`))
  const hostTitle = await J(`(document.querySelector('.peek-host .db-tr[data-row="r4"] .db-td.title .tv') || {}).textContent`)
  ok(/DXY/.test(hostTitle || ''), 'host table shows typed title live', hostTitle)
  // 옆 창 속성 값 변경 → 뒤 표
  await page.locator('.peek .db-props [data-prop="num"]').click(); await w8(100)
  await page.keyboard.press('Control+a'); await page.keyboard.type('44'); await page.keyboard.press('Enter'); await w8(300)
  ok(await J(`pageById('r4').props.num`) === 44, 'num edited in peek')
  ok(/44/.test(await J(`document.querySelector('.peek-host .db-tr[data-row="r4"] [data-prop="num"]').textContent`)), 'host table shows new num')
  ok(await J(`!!PEEK`), 'peek still open after edit')
  for (const [v, name, sel] of [['v7', 'chart', '.peek-host .db-chart svg, .peek-host .ch-wrap svg, .peek-host svg'], ['v6', 'timeline', '.peek-host .tl-barx'], ['v8', 'form', '.peek-host .fm-card'], ['v2', 'board', '.peek-host .db-card'], ['v5', 'calendar', '.peek-host .db-cal'], ['v3', 'gallery', '.peek-host .db-gcard'], ['v4', 'list', '.peek-host .db-li']]) {
    await setView(v); await w8(400)
    ok(await J(`!!PEEK`), name + ': peek stays open on view switch')
    ok(await page.locator(sel).count() > 0, name + ': rendered in host', sel)
  }
  // 타임라인: 뒤 화면 막대 끌기
  await setView('v6'); await w8(500)
  info('tl bars', await J(`document.querySelectorAll('.peek-host .tl-barx').length`))
  info('tl deps', await J(`document.querySelectorAll('.peek-host .tl-dep').length`))
  await E(`(() => { const v = viewOf('D','v6'); v.timeline.cols = []; renderAll() })()`); await w8(400)
  await E(`document.querySelector('.peek-host .tl-barx[data-row="r5"]').scrollIntoView({ inline: 'center', block: 'nearest' })`); await w8(300)
  let c = await t.center('.peek-host .tl-barx[data-row="r5"]')
  if (c) { const before = await J(`pageById('r5').props.dt`); await t.drag({ x: c.x, y: c.y }, { x: c.x + 36 * 2, y: c.y }); const after = await J(`pageById('r5').props.dt`); ok(before !== after, 'timeline bar drag in host moves date', [before, after]); ok(await J('!!PEEK'), 'peek open after tl drag') } else ok(false, 'tl bar r5 visible in host')
  // 보드: 뒤 화면 카드 끌기
  await setView('v2'); await w8(300)
  await E(`document.querySelector('.peek-host .db-card[data-row="r4"]').scrollIntoView({ block: 'center' })`); await w8(200)
  c = await t.center('.peek-host .db-card[data-row="r4"]'); const col = await t.center('.peek-host .db-col[data-col=""] .db-card')
  if (c && col) { await t.drag({ x: c.x, y: c.b.y + 12 }, { x: col.x, y: col.y }); ok(await J(`pageById('r4').props.st`) == null, 'board card drag in host', await J(`pageById('r4').props.st`)); ok(await J('!!PEEK'), 'peek open after board drag') } else ok(false, 'board card visible', [c, col])
  // 양식: 뒤 화면에서 작성·제출
  await setView('v8'); await w8(300)
  await page.locator('.peek-host .fm-mode[data-mode="fill"]').click(); await w8(200)
  await page.locator('.peek-host .fm-field[data-prop="title"] input').fill('폼행'); await w8(50)
  const n0 = await J(`dbRows(dbPageOf('D')).length`)
  await page.locator('.peek-host .fm-submit').click(); await w8(300)
  ok(await J(`dbRows(dbPageOf('D')).length`) === n0 + 1, 'form submit in host adds row')
  ok(await J('!!PEEK'), 'peek open after form submit')
  // 차트: 뒤 화면 hover/클릭 오류 없음
  await setView('v7'); await w8(400)
  const bar = page.locator('.peek-host svg rect').first(); if (await bar.count()) { await bar.hover().catch(() => {}); await w8(100) }
  // 옆 창에서 상태 변경 → 뒤 차트 반영
  const before = await J(`document.querySelector('.peek-host .db-body').textContent`)
  await E(`commit(() => setPropVal(pageById('r4'), propById(dbPageOf('D'), 'num'), 4444))`); await w8(400)
  const after = await J(`document.querySelector('.peek-host .db-body').textContent`)
  ok(before !== after, 'chart in host updates after value change')
  await page.keyboard.press('Escape'); await w8(200)
  ok(await J('!PEEK'), 'Esc closes peek')
  await t.done()
})()
