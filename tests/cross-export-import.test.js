// 머지 교차 점검: 내보내기 × 새 블록 종류, 가져오기(offidia 문서 합치기) × 댓글·블록 링크·자산·동기화·버튼
const H = require('./lib/harness'), { chromium, ok } = H
H.prep({'test-w08.html':'empty'})
const fs = require('fs'), path = require('path'), os = require('os')
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
const PNG2 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
const WAV = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA='
const C = '2026-01-01T00:00:00.000Z'
const mk = (png) => ({ format: 'offidia/notes', version: 1, docId: 'test-doc', title: 'T', home: 'pA', assets: { ic1: png, snd: WAV, cov: png }, pages: [
  { id: 'pA', title: 'Alpha', icon: 'asset:ic1', cover: 'asset:cov', fav: 1, parent: null,
    comments: [{ id: 'cmB', block: 'a1', items: [{ id: 'ci1', text: 'block note', created: C }] }, { id: 'cmI', block: 'a2', inline: true, quote: 'marked', items: [{ id: 'ci2', text: 'inline note', created: C }] }],
    blocks: [
      { id: 'a1', type: 'p', html: 'alpha text' },
      { id: 'a2', type: 'p', html: 'has <span data-comment="cmI">marked</span> text and <a href="#p/pB/b/c1" data-page="pB" data-block="c1">beta text</a>' },
      { id: 'au', type: 'audio', src: 'asset:snd', name: 'tone.wav', caption: '' },
      { id: 'bm', type: 'bookmark', url: 'https://example.com/whale', title: 'Whale site', desc: 'about whales', thumb: 'asset:ic1' },
      { id: 'em', type: 'embed', url: 'https://example.com/embed' },
      { id: 'co', type: 'callout', html: 'callout body', icon: 'asset:ic1' },
      { id: 'bt', type: 'button', label: 'pressme', icon: '', actions: [{ type: 'open', page: 'pB' }] },
      { id: 's1', type: 'synced', sync: 'g1', orig: true },
      { id: 's1k', type: 'p', html: 'shared words', indent: 1 },
      { id: 'pl', type: 'page', page: 'pB' },
    ] },
  { id: 'pB', title: 'Beta', icon: '', parent: 'pA', blocks: [{ id: 'c1', type: 'p', html: 'beta text' }, { id: 's2', type: 'synced', sync: 'g1' }] },
] })
;(async () => {
  const br = await chromium.launch()
  const ctx = await br.newContext({ viewport: { width: 1300, height: 900 } })
  await ctx.addInitScript(() => { delete window.showOpenFilePicker; try { delete Window.prototype.showOpenFilePicker } catch {} })
  const page = await ctx.newPage(); page.setDefaultTimeout(8000)
  const errs = []
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message))
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR|favicon|CORS/i.test(m.text())) errs.push('console: ' + m.text()) })
  await page.goto('file:///' + path.join(H.dir, 'test-w08.html').replace(/\\/g, '/'))
  const ev = (f, a) => page.evaluate(f, a)
  ok(await ev((d) => offidia.loadDoc(JSON.stringify(d)), mk(PNG)), 'loadDoc')
  await ev(() => offidia.setMode('edit')); await page.waitForTimeout(150)
  await ev(() => { location.hash = '#p/pA' }); await page.waitForTimeout(200)
  const files = (o) => ev((o) => offidia.exportFiles(o).map((f) => ({ name: f.name, text: typeof f.data === 'string' ? f.data : null, size: typeof f.data === 'string' ? f.data.length : f.data.length })), o)
  // HTML
  let fl = await files({ format: 'html', scope: 'page', images: true })
  let html = fl.find((f) => f.name.endsWith('.html')).text
  ok(!html.includes('[object') , 'html: no [object …]', html.match(/.{60}\[object.{40}/))
  ok(/<audio controls src="data:audio\/wav/.test(html), 'html: embedded audio asset')
  ok(html.includes('page-cover-image') && /page-header-icon[^]*?<img class="icon-img" src="data:image\/png/.test(html), 'html: cover + image icon')
  ok(html.includes('Whale site') && html.includes('https://example.com/embed') && html.includes('[pressme]') && html.includes('shared words') && !html.includes('동기화 블록'), 'html: bookmark, embed, button, synced content')
  ok(/class="icon"><img class="icon-img"/.test(html), 'html: callout image icon')
  fl = await files({ format: 'html', scope: 'page', images: false })
  html = fl.find((f) => f.name.endsWith('.html')).text
  ok(!html.includes('data:audio') && !html.includes('data:image') && html.includes('tone.wav'), 'html without images: no data urls, name kept')
  // Markdown zip
  fl = await files({ format: 'md', scope: 'subtree', images: true })
  const md = fl.find((f) => f.name === 'Alpha.md')
  ok(md && fl.some((f) => /^Alpha\/snd\.wav$/.test(f.name) && f.size > 20) && /\[tone\.wav\]\(Alpha\/snd\.wav\)/.test(md.text), 'md: media asset written to zip and linked', fl.map((f) => f.name).concat(md && md.text))
  ok(md && md.text.includes('Whale site') && md.text.includes('shared words') && md.text.includes('pressme') && !md.text.includes('[object'), 'md: bookmark, synced, button', md && md.text)
  // 가져오기: 같은 문서를 다시(다른 이미지로 → 자산 키 충돌, 모든 id 충돌)
  const r = await ev(async (d) => { const f = new File([JSON.stringify(d)], 'other.json', { type: 'application/json' }); const p = offidia.importFiles([f]); const t = setInterval(() => { const b = [...document.querySelectorAll('.modal .acts button')].find((x) => x.textContent === '확인'); if (b) b.click() }, 50); try { return await p } finally { clearInterval(t) } }, mk(PNG2))
  await page.waitForTimeout(300)
  const d = await ev(() => offidia.doc())
  const A2 = d.pages.find((p) => p.title === 'Alpha' && p.id !== 'pA'), B2 = d.pages.find((p) => p.title === 'Beta' && p.id !== 'pB')
  ok(A2 && B2 && B2.parent === A2.id, 'import: pages re-id-ed, hierarchy kept', [r, d.pages.map((p) => [p.id, p.title, p.parent])])
  if (A2 && B2) {
    const ids = new Set(A2.blocks.map((b) => b.id)), a2 = A2.blocks.find((b) => (b.html || '').includes('marked'))
    ok(!ids.has('a1') && A2.comments && A2.comments.length === 2 && A2.comments.every((t) => ids.has(t.block)), 'import: comment threads follow new block ids', A2.comments)
    ok(a2 && a2.html.includes('data-comment="cmI"'), 'import: inline comment mark kept', a2)
    const c1 = B2.blocks.find((b) => b.html === 'beta text')
    ok(a2 && c1 && a2.html.includes(`href="#p/${B2.id}/b/${c1.id}"`) && a2.html.includes(`data-block="${c1.id}"`), 'import: block link remapped', [a2 && a2.html, c1])
    ok(A2.icon !== 'asset:ic1' && A2.icon.startsWith('asset:') && d.assets[A2.icon.slice(6)] === PNG2 && d.assets.ic1 === PNG, 'import: icon asset key remapped', [A2.icon, Object.keys(d.assets)])
    ok(A2.cover === A2.icon.replace('ic1', 'cov') || (A2.cover.startsWith('asset:') && d.assets[A2.cover.slice(6)] === PNG2), 'import: cover asset remapped', A2.cover)
    const bm = A2.blocks.find((b) => b.type === 'bookmark'), co = A2.blocks.find((b) => b.type === 'callout'), au = A2.blocks.find((b) => b.type === 'audio')
    ok(d.assets[bm.thumb.slice(6)] === PNG2 && d.assets[co.icon.slice(6)] === PNG2 && au.src === 'asset:snd', 'import: thumb/callout icon remapped, identical asset shared', [bm.thumb, co.icon, au.src])
    const bt = A2.blocks.find((b) => b.type === 'button'), pl = A2.blocks.find((b) => b.type === 'page')
    ok(bt.actions[0].page === B2.id && pl.page === B2.id, 'import: button action + page block remapped', [bt.actions, pl])
    const sA = A2.blocks.find((b) => b.type === 'synced'), sB = B2.blocks.find((b) => b.type === 'synced')
    const orig = d.pages.find((p) => p.id === 'pA').blocks.find((b) => b.type === 'synced')
    ok(sA.sync === sB.sync && sA.sync !== 'g1' && orig.sync === 'g1', 'import: sync group id remapped (not merged with existing)', [sA, sB])
    ok(B2.blocks.some((b) => (b.html || '') === 'shared words') && d.pages.find((p) => p.id === 'pB').blocks.some((b) => b.html === 'shared words'), 'import: synced copies filled on both sides', B2.blocks)
    ok(A2.fav === 1 || A2.fav === true || A2.fav, 'import: fav kept', A2.fav)
  }
  await page.keyboard.press('Escape'); await page.waitForTimeout(100)
  console.log('errors:', JSON.stringify(errs)); console.log(H.fails() || errs.length ? 'FAILS ' + H.fails() : 'ALL OK')
  await br.close(); process.exit(0)
})().catch((e) => { console.log('EXC ' + e.message.slice(0, 600)); process.exit(1) })
