// blocks-*.test.js 공통: 빈 문서 사본을 편집 모드로 열고, 블록 목록으로 한 페이지짜리 문서를 싣는 도우미를 준다.
'use strict'
const H = require('./harness')
async function open({ dark = false } = {}) {
  const { browser, ctx, page, errs: errors } = await H.open({ kind: 'empty', name: 'test.html', colorScheme: dark ? 'dark' : 'light', timeout: 30000, ignore: null })
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {})
  await page.addInitScript(() => { delete window.showSaveFilePicker })
  await page.waitForSelector('.page-title')
  await page.evaluate(() => window.offidia.setMode('edit'))
  await page.waitForSelector('body.editing')
  const doc = () => page.evaluate(() => window.offidia.doc())
  const blocks = async () => { const d = await doc(); const id = await page.evaluate(() => location.hash.slice(3)); return d.pages.find((p) => p.id === decodeURIComponent(id)).blocks }
  const load = async (blocksList, extraPages = []) => {
    const ok = await page.evaluate(([bl, extra]) => window.offidia.loadDoc({ format: 'offidia/notes', version: 1, title: 'T', home: 'p1', pages: [{ id: 'p1', title: '테스트', icon: '', parent: null, blocks: bl }, ...extra] }), [blocksList, extraPages])
    if (!ok) throw new Error('loadDoc failed')
    await page.evaluate(() => { location.hash = '#p/p1' })
    await page.waitForTimeout(80)
    // 움직임을 켜고 돌리면(OFFIDIA_MOTION=full) 다시 그린 블록이 떠오르는 중일 수 있다. 자리를 재기 전에 끝나기를 기다린다.
    await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect && a.effect.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))))
  }
  return { browser, page, errors, doc, blocks, load }
}
module.exports = { H, open, check: H.check, fails: H.fails }
