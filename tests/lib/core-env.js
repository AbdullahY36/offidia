// 편집기 코어 테스트 공통: 빈 문서 + 앱 스코프 훅(window.__ev) 사본을 편집 모드로 열고, 블록 목록으로 한 페이지짜리 문서를 싣는 도우미를 준다.
'use strict'
const H = require('./harness')
async function open({ kind = 'empty+hook', edit = true } = {}) {
  const { browser, ctx, page, errs: errors } = await H.open({ kind, name: 'core.html', edit })
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {})
  // 문서를 싣는다. blocks: 첫 페이지(p1)의 블록, extra: 더 넣을 페이지, more: 문서에 덧붙일 필드(assets 등)
  const load = async (blocks, extra = [], more = {}) => {
    const r = await page.evaluate(([bl, ex, more]) => window.offidia.loadDoc({ format: 'offidia/notes', version: 1, title: 'T', home: 'p1', pages: [{ id: 'p1', title: '테스트', icon: '', parent: null, blocks: bl }, ...ex], ...more }), [blocks, extra, more])
    if (!r) throw new Error('loadDoc failed')
    await page.evaluate(() => { location.hash = '#p/p1' }); await page.waitForTimeout(80)
  }
  const blocks = (pid = 'p1') => page.evaluate((pid) => window.offidia.doc().pages.find((p) => p.id === pid).blocks, pid)
  const ev = (s) => page.evaluate((s) => window.__ev(s), s) // 앱 스코프에서 식을 평가한다
  // 지금 초점이 있는 곳에 붙여넣기 이벤트를 보낸다. data: { 'text/plain': …, 'text/html': … }
  const paste = (data) => page.evaluate((data) => {
    const dt = new DataTransfer(); for (const k in data) dt.setData(k, data[k])
    document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }))
  }, data)
  const done = async () => { H.ok(!errors.length, 'no console errors', errors.slice(0, 10)); await H.closeAll(); process.exit(H.fails() ? 1 : 0) }
  return { browser, page, errors, ok: H.ok, load, blocks, ev, paste, done }
}
module.exports = { H, open }
