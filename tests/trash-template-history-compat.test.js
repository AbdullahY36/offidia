// 휴지통 · 템플릿 · 버전 기록의 이전 문서 호환, 보관 기한, 동기화 블록 · 링크된 보기 · 옆 창 · 가져오기와 함께
const H = require('./lib/harness'), { chromium, ok } = H
H.prep({'empty.html':'empty','copy.html':'full'})
const fs = require('fs'), path = require('path'), os = require('os')
const days = (n) => new Date(Date.now() - n * 864e5).toISOString()
const base = () => ({ format: 'offidia/notes', version: 1, docId: 'test-w06-2', title: 'T', home: 'pA', pages: [
  { id: 'pA', title: 'Alpha', icon: '', parent: null, blocks: [
    { id: 'a1', type: 'p', html: 'alpha' },
    { id: 's1', type: 'synced', sync: 'sy1', orig: true }, { id: 's1c', type: 'p', html: 'shared text', indent: 1 },
    { id: 'a9', type: 'p', html: 'end' },
  ] },
  { id: 'pB', title: 'Beta', icon: '', parent: null, blocks: [{ id: 'b1', type: 'p', html: 'beta' }, { id: 's2', type: 'synced', sync: 'sy1' }, { id: 'lv', type: 'database', db: 'db1', views: [{ id: 'lv1', name: '링크', type: 'table', sorts: [{ prop: 'n', desc: true }], filters: [], hidden: [], widths: {} }] }] },
  { id: 'db1', title: 'Tasks', icon: '', parent: null, blocks: [], db: { props: [{ id: 'title', name: '이름', type: 'title' }, { id: 'n', name: 'N', type: 'number' }], views: [{ id: 'v1', name: '표', type: 'table' }] } },
  { id: 'r1', title: 'row1', icon: '', parent: 'db1', props: { n: 1 }, blocks: [{ id: 'rb1', type: 'p', html: 'row body' }] },
  { id: 'r2', title: 'row2', icon: '', parent: 'db1', props: { n: 2 }, blocks: [] },
] })
;(async () => {
  const br = await chromium.launch()
  try {
    const URL = 'file:///' + path.join(H.dir, 'empty.html').replace(/\\/g, '/')
    const open = async (opts = {}) => {
      const ctx = await br.newContext({ viewport: { width: 1400, height: 950 }, ...opts })
      await ctx.addInitScript(() => { delete window.showOpenFilePicker; try { delete Window.prototype.showOpenFilePicker } catch {} })
      const page = await ctx.newPage(); page.setDefaultTimeout(5000)
      page.errs = []
      page.on('pageerror', (e) => page.errs.push('pageerror: ' + e.message))
      page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR|favicon|CORS/i.test(m.text())) page.errs.push('console: ' + m.text()) })
      await page.goto(URL)
      return page
    }
    const w = (page, ms = 200) => page.waitForTimeout(ms)

    // ---------- 1) 이전 문서 호환: 필드가 없으면 쓰지도 않는다 ----------
    let page = await open()
    let ev = (f, a) => page.evaluate(f, a)
    ok(await ev((d) => offidia.loadDoc(JSON.stringify(d)), base()), 'loadDoc old-style doc')
    let keys = await ev(() => Object.keys(JSON.parse(offidia.docText())))
    ok(!keys.some((k) => ['trash', 'trashDays', 'templates', 'history'].includes(k)), 'no extra fields for old docs', keys)
    ok(await ev(() => offidia.trash.days()) === 30, 'default 30 days')
    // 보기 모드: 사이드바 하단 숨김, ⋯ 메뉴의 휴지통은 보임, 바꾸는 동작은 막힘
    await page.click('.topbar .tb-btn[title="더 보기"]'); await w(page)
    let mt = await ev(() => document.querySelector('.menu').textContent)
    ok(mt.includes('버전 기록') && !mt.includes('지금 버전 저장') && !mt.includes('페이지 템플릿'), 'view-mode page menu', mt)
    await page.click('.ws-name')
    mt = await page.textContent('.doc-menu')
    ok(mt.includes('휴지통…') && !mt.includes('페이지 템플릿'), 'view-mode document menu', mt)
    await page.keyboard.press('Escape')
    ok(await ev(() => offidia.history.save('pA')) === null && !(await ev(() => offidia.doc().history)), 'no snapshot in view mode')
    ok(page.errs.length === 0, 'no errors (1)', page.errs)
    await page.context().close()

    // ---------- 2) 자동 정리 + 깨진 필드 정리 ----------
    page = await open(); ev = (f, a) => page.evaluate(f, a)
    const D2 = base()
    D2.trash = [
      { id: 't-old', at: days(40), root: 'x1', from: null, pos: 0, pages: [{ id: 'x1', title: 'Old', blocks: [{ id: 'xb1', type: 'p', html: 'old <script>alert(1)</scr' + 'ipt><b>b</b>' }] }] },
      { id: 't-new', at: days(3), root: 'x2', from: 'pA', pos: 0, pages: [{ id: 'x2', title: 'New', blocks: [] }, { id: 'pA', title: 'dup id', blocks: [] }] },
      { id: 't-bad', at: 'nonsense', pages: 'nope' }, 'junk',
    ]
    D2.templates = [{ id: 'tp1', name: '', root: 'q1', pages: [{ id: 'q1', title: 'Tpl', blocks: [{ id: 'qb', type: 'p', html: 'tpl body' }] }, { id: 'q2', title: 'Kid', parent: 'zzz', blocks: [] }] }, { id: 'tp-empty', pages: [] }]
    D2.history = [{ id: 'h1', page: 'pA', at: days(1), kind: 'weird', title: 'Alpha', blocks: [{ id: 'a1', type: 'p', html: 'older <img src=x onerror=alert(1)>alpha' }] }, { id: 'h2', page: 'ghost', at: days(1), blocks: [] }, 5]
    ok(await ev((d) => offidia.loadDoc(JSON.stringify(d)), D2), 'loadDoc with messy extras')
    let d = await ev(() => offidia.doc())
    ok(d.trash.length === 2 && d.trash[0].pages[0].blocks[0].html === 'old <b>b</b>' && d.trash[1].pages[1].id !== 'pA', 'trash normalized (sanitized, ids deduped, junk dropped)', d.trash)
    ok(d.templates.length === 1 && d.templates[0].name === 'Tpl' && d.templates[0].pages[1].parent === d.templates[0].root, 'templates normalized', d.templates)
    ok(d.history.length === 1 && d.history[0].kind === 'auto' && !/img|onerror/.test(d.history[0].blocks[0].html), 'history normalized', d.history)
    await ev(() => offidia.setMode('edit')); await w(page)
    await ev(() => { location.hash = '#p/pA' }); await w(page, 300)
    await page.click('[data-edit="a1"]'); await page.keyboard.press('End'); await page.keyboard.type('!'); await w(page, 400)
    d = await ev(() => offidia.doc())
    ok(d.trash.length === 1 && d.trash[0].id === 't-new', 'entries older than 30 days purged on first edit', d.trash.map((t) => t.id))
    // 기한 바꾸기: 끄기 / 1일
    await page.click('.ws-name'); await page.click('.doc-menu .item:has-text("휴지통…")'); await w(page)
    ok(await ev(() => /일 뒤 정리/.test(document.querySelector('.modal.xp .xp-row').textContent)), 'days-left shown')
    await page.selectOption('.modal.xp select', '0'); await w(page)
    ok(await ev(() => offidia.doc().trashDays === 0 && !/뒤 정리/.test(document.querySelector('.modal.xp .xp-row').textContent)), 'auto purge off')
    ok(JSON.parse(await ev(() => offidia.docText())).trashDays === 0, 'trashDays serialized')
    await page.selectOption('.modal.xp select', '30'); await w(page)
    ok(await ev(() => !('trashDays' in offidia.doc())), 'default not stored')
    // 비우기
    await page.click('.modal.xp .xp-bar .xb.danger'); await w(page); await page.click('.modal-back:last-of-type .modal .acts button.danger'); await w(page, 300)
    ok(!(await ev(() => offidia.doc().trash)) && (await ev(() => document.querySelector('.modal.xp').textContent.includes('비어 있습니다'))), 'empty trash')
    await page.keyboard.press('Escape'); await w(page)
    // 다크 모드 화면
    await page.keyboard.press('Control+Shift+l'); await w(page)
    await ev(() => { offidia.history.save('pA') })
    await page.keyboard.press('Control+Alt+h'); await w(page, 300)
    await page.click('.hist-item:last-child'); await w(page)
    await page.screenshot({ path: path.join(H.dir, 's-dark-history.png') })
    await page.keyboard.press('Escape'); await w(page)
    ok(page.errs.length === 0, 'no errors (2)', page.errs)
    await page.context().close()

    // ---------- 3) 동기화 블록 · 링크된 보기 · 옆 창 · 가져오기 ----------
    page = await open(); ev = (f, a) => page.evaluate(f, a)
    ok(await ev((d) => offidia.loadDoc(JSON.stringify(d)), base()), 'loadDoc (3)')
    await ev(() => offidia.setMode('edit')); await w(page)
    const pg = async (id) => (await ev(() => offidia.doc())).pages.find((p) => p.id === id)
    const go = async (id) => { await ev((i) => { location.hash = '#p/' + i }, id); await w(page, 300) }
    await go('pB')
    ok((await pg('pB')).blocks.some((b) => b.html === 'shared text'), 'sync copy filled')
    // 버전 저장 → 원본 쪽에서 동기화 내용을 바꿈 → pB를 옛 버전으로 복원해도 동기화 내용은 지금 것
    const sB = await ev(() => offidia.history.save('pB'))
    await page.click('[data-edit="b1"]'); await page.keyboard.press('End'); await page.keyboard.type(' more'); await w(page, 1200)
    await go('pA')
    await page.click('[data-edit="s1c"]'); await page.keyboard.press('End'); await page.keyboard.type(' v2'); await w(page, 1200)
    ok((await pg('pB')).blocks.some((b) => b.html === 'shared text v2'), 'sync propagated')
    ok(await ev((id) => offidia.history.restore(id), sB), 'restore pB version'); await w(page, 300)
    const b = await pg('pB'), a = await pg('pA')
    ok(b.blocks[0].html === 'beta' && b.blocks.some((x) => x.html === 'shared text v2') && a.blocks.some((x) => x.html === 'shared text v2'), 'version restore keeps current synced content', [b.blocks.map((x) => x.html), a.blocks.map((x) => x.html)])
    ok(a.blocks.find((x) => x.id === 's1').orig === true && !b.blocks.find((x) => x.type === 'synced').orig, 'orig stays on pA')
    // docText: 사본 자리의 자식은 여전히 저장하지 않는다
    const txt = JSON.parse(await ev(() => offidia.docText()))
    ok(txt.pages.find((p) => p.id === 'pB').blocks.filter((x) => x.html === 'shared text v2').length === 0 && txt.pages.find((p) => p.id === 'pA').blocks.some((x) => x.html === 'shared text v2'), 'synced content still stored once in pages')
    // 원본 페이지를 휴지통으로 → 사본이 원본이 되고 내용 유지, 복원해도 내용 유지
    const eA = await ev(() => offidia.trash.add('pA')); await w(page, 300)
    ok((await pg('pB')).blocks.find((x) => x.type === 'synced').orig === true && (await pg('pB')).blocks.some((x) => x.html === 'shared text v2'), 'trashing the original promotes the copy')
    await ev((id) => offidia.trash.restore(id), eA); await w(page, 300)
    const a2 = await pg('pA'), b2 = await pg('pB')
    ok(a2.blocks.some((x) => x.html === 'shared text v2') && b2.blocks.some((x) => x.html === 'shared text v2') && [a2, b2].filter((p) => p.blocks.find((x) => x.type === 'synced').orig).length === 1, 'restore keeps the group consistent (one original)', [a2.blocks, b2.blocks])
    // 템플릿: 동기화 묶음 id가 새로 발급되어 원래 묶음과 얽히지 않는다
    const tid = await ev(() => offidia.templates.saveFrom('pA'))
    const nid = await ev((id) => offidia.templates.create(id), tid); await w(page, 300)
    const np = await pg(nid)
    ok(np.blocks.find((x) => x.type === 'synced').sync !== 'sy1' && np.blocks.some((x) => x.html === 'shared text v2'), 'template instance gets its own sync group', np.blocks)
    await page.click(`[data-edit="${np.blocks.find((x) => x.html === 'shared text v2').id}"]`); await page.keyboard.press('End'); await page.keyboard.type(' tpl'); await w(page, 1200)
    ok((await pg('pA')).blocks.some((x) => x.html === 'shared text v2') && !(await pg('pA')).blocks.some((x) => /tpl$/.test(x.html || '')), 'editing instance does not touch the source group')
    // 링크된 보기: 원본 DB를 휴지통에 넣고 저장→다시 불러와도 보기 설정이 남고, 복원하면 다시 보인다
    const eDb = await ev(() => offidia.trash.add('db1')); await w(page, 300)
    await go('pB')
    ok(await ev(() => document.querySelector('.blk[data-id="lv"]').textContent.includes('원본 데이터베이스가 삭제')), 'linked view shows missing source')
    const re = await ev(() => { const t = offidia.docText(); const ok = offidia.loadDoc(t); const p = offidia.doc().pages.find((q) => q.id === 'pB'); return [ok, p.blocks.find((x) => x.id === 'lv').views[0].sorts] })
    ok(re[0] && re[1].length === 1 && re[1][0].prop === 'n', 'linked view settings survive reload while source is trashed', re)
    await ev((id) => offidia.trash.restore(id), eDb); await w(page, 300)
    await go('pB')
    ok(await ev(() => !!document.querySelector('.blk[data-id="lv"] .db-tr[data-row="r1"]')), 'linked view back after restore')
    // 옆 창으로 연 행을 삭제 → 창이 닫히고 휴지통으로
    await go('db1')
    await page.hover('.db[data-db="db1"] .db-tr[data-row="r1"] .db-td.title'); await page.click('.db[data-db="db1"] .db-tr[data-row="r1"] .db-open'); await w(page, 300)
    ok(!!(await page.$('.peek')), 'peek open')
    await ev(() => offidia.trash.add('r1')); await w(page, 300)
    ok(!(await page.$('.peek')) && (await ev(() => decodeURIComponent(location.hash))) === '#p/db1' && !(await page.$('.x-banner')), 'deleting peeked row closes peek, stays on host', await ev(() => location.hash))
    await page.click('.toast .toast-act'); await w(page, 300)
    ok((await ev(() => offidia.doc().pages.filter((p) => p.parent === 'db1').map((p) => p.id).join())) === 'r1,r2', 'row restored at original position')
    // 행 페이지의 버전: 속성 값 포함
    await go('r1')
    const sR = await ev(() => offidia.history.save('r1'))
    await ev(() => { const d = offidia.doc(); d.pages.find((p) => p.id === 'r1').props.n = 99; offidia.loadDoc(d) }); await w(page, 200)
    await ev((id) => offidia.history.restore(id), sR); await w(page, 200)
    ok((await pg('r1')).props.n === 1, 'row version restores property values')
    // 가져오기: 휴지통에 있는 id와 겹치는 페이지는 새 id를 받는다
    await ev(() => offidia.trash.add('pB')); await w(page, 200)
    const imp = { format: 'offidia/notes', version: 1, docId: 'other', title: 'O', home: 'pB', pages: [{ id: 'pB', title: 'Imported B', icon: '', parent: null, blocks: [{ id: 'b1', type: 'p', html: 'imp' }] }], history: [{ id: 'hx', page: 'pB', at: days(1), kind: 'manual', title: 'x', blocks: [] }] }
    const res = await ev(async (j) => { const f = new File([JSON.stringify(j)], 'other.json', { type: 'application/json' }); const p = offidia.importFiles([f]); const t = setInterval(() => { const b = [...document.querySelectorAll('.modal .acts button')].find((x) => x.textContent === '확인'); if (b) b.click() }, 50); try { return await p } finally { clearInterval(t) } }, imp)
    await w(page, 300)
    d = await ev(() => offidia.doc())
    const ipg = d.pages.find((p) => p.title === 'Imported B')
    ok(ipg && ipg.id !== 'pB' && ipg.blocks[0].id !== 'b1', 'import avoids ids used in trash', [res, ipg && ipg.id])
    ok(!(d.history || []).some((s) => s.id === 'hx'), 'imported doc history ignored')
    await ev(() => { const t = offidia.trash.list().find((x) => x.root === 'pB'); offidia.trash.restore(t.id) }); await w(page, 300)
    d = await ev(() => offidia.doc())
    ok(new Set(d.pages.map((p) => p.id)).size === d.pages.length, 'no duplicate ids after restore')
    // 전체 왕복
    const rt = await ev(() => { const st = (x) => x.replace(/"modified": "[^"]+"/, '').replace(/"updated":"[^"]+"/g, ''); const t = offidia.docText(); offidia.loadDoc(t); return st(offidia.docText()) === st(t) })
    ok(rt, 'round trip stable (3)')
    // 템플릿 편집용 페이지: 변경 취소
    await page.click('.ws-name'); await page.click('.doc-menu .item:has-text("페이지 템플릿…")'); await w(page)
    await page.click('.modal.xp .xp-row .xb:has-text("편집")'); await w(page, 300)
    const n1 = (await ev(() => offidia.doc().pages.length))
    await page.click('.x-banner.tpl button:has-text("변경 취소")'); await w(page); await page.click('.modal .acts button.danger'); await w(page, 300)
    ok((await ev(() => offidia.doc().pages.length)) < n1 && !(await ev(() => offidia.doc().pages.some((p) => p.tplEdit))) && !(await page.$('.x-banner.tpl')), 'cancel template edit removes working page')
    // 기본 템플릿 복사해서 고치기
    await page.click('.ws-name'); await page.click('.doc-menu .item:has-text("페이지 템플릿…")'); await w(page)
    await page.click('.modal.xp .xp-row[data-tpl="builtin:reading"] .xb:has-text("복사해서 고치기")'); await w(page, 400)
    ok(!!(await page.$('.x-banner.tpl')) && (await ev(() => offidia.templates.list().filter((t) => !t.builtin).length)) === 2, 'copy builtin to own template and edit')
    await page.screenshot({ path: path.join(H.dir, 's-tplcopy.png') })
    // 단축키 도움말에 새 단축키
    await page.keyboard.press('Control+Shift+/'); await w(page)
    ok(await ev(() => { const t = document.querySelector('.modal .keys').textContent; return t.includes('버전 기록') && t.includes('Ctrl+Alt+S') }), 'shortcut help lists new shortcuts')
    await page.keyboard.press('Escape')
    await go('pA'); await page.click('[data-edit="a1"]'); await page.keyboard.type('z'); await w(page, 1100)
    const hc = await ev(() => offidia.history.list('pA').length)
    await page.keyboard.press('Control+Alt+s'); await w(page, 200)
    ok((await ev(() => offidia.history.list('pA'))).some((s) => s.kind === 'manual'), 'Ctrl+Alt+S saves a version', hc)
    ok(page.errs.length === 0, 'no errors (3)', page.errs)
    await page.context().close()
  } catch (e) { H.bump(); console.log('EXCEPTION', e && e.stack || e) } finally { await br.close() }
  console.log(H.fails() ? `FAILS ${H.fails()}` : 'ALL OK')
  process.exit(H.fails() ? 1 : 0)
})()
