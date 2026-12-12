// ---- 가져오기: Markdown · 노션 내보내기 zip · 옵시디언 볼트 · offidia 문서 (Word · Evernote는 import-office.js, 옵시디언 문법은 import-obsidian.js) ----
// 파일들을 "경로 → 항목" 한 묶음으로 보고(zip이든 낱개 파일이든 폴더든) 나무를 세운다: 폴더 "이름/"은 "이름.md"의 하위 페이지,
// 파일 이름 끝의 32자리 해시(노션)는 떼고, .csv는 데이터베이스(그 폴더의 .md는 행의 본문), 상대 경로 링크는 멘션으로,
// 이미지 파일은 자산으로. 점으로 시작하는 폴더(.obsidian · .trash · .git)는 건너뛴다. 전부 한 번의 실행 취소로 되돌아간다.
const IMPORT_KEY = 'offidia:import'
const IMPORT_IMG = 'https://offidia-import.invalid/' // 아직 자산이 되지 않은 이미지의 임시 주소(경로를 실어 둔다)
const IMPORT_ACCEPT = '.md,.markdown,.txt,.zip,.json,.html,.htm,.csv,.tsv,.docx,.enex'
const IMPORT_KINDS = /^(md|markdown|txt|zip|json|csv|tsv|html?|docx|enex)$/
const extOf = (name) => (str(name).match(/\.([^./\\]+)$/) || ['', ''])[1].toLowerCase()
const dirOf = (path) => (path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '')
const stemOf = (path) => path.replace(/\.[^./]+$/, '')
const importKey = (s) => str(s).normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
const isRelative = (href) => !!href && !/^([a-z][\w+.-]*:|#|\/\/)/i.test(href)
function decodeText(u8) {
  let t
  try { t = new TextDecoder('utf-8', { fatal: true }).decode(u8) } catch { try { t = new TextDecoder('euc-kr').decode(u8) } catch { t = new TextDecoder().decode(u8) } }
  return t.replace(/^﻿/, '').replace(/\r\n?/g, '\n')
}
/** dir에서 본 상대 주소 → 묶음 안의 경로 (%20 풀기, ../ 처리, ?·# 뒤는 버림) */
function importPath(dir, href) {
  let u = str(href).replace(/[?#].*$/, '')
  try { u = decodeURIComponent(u) } catch { /* 그대로 */ }
  const parts = dir ? dir.split('/') : []
  for (const seg of u.replace(/\\/g, '/').split('/')) { if (!seg || seg === '.') continue; if (seg === '..') parts.pop(); else parts.push(seg) }
  return parts.join('/').normalize('NFC')
}
function frontMatter(text) {
  const m = text.match(/^---[ \t]*\n([\s\S]*?)\n(?:---|\.\.\.)[ \t]*(?:\n|$)/)
  if (!m || !/^[\w-]+[ \t]*:/m.test(m[1])) return { body: text, yaml: '', title: '' }
  const t = m[1].match(/^title[ \t]*:[ \t]*(.+)$/m)
  return { body: text.slice(m[0].length), yaml: m[1], title: t ? t[1].trim().replace(/^(["'])(.*)\1$/, '$2') : '' }
}
/** 진행 창. onCancel을 주면 취소 단추가 생긴다(누르면 한 번 부르고, 그 뒤의 글은 바꾸지 않는다).
 *  o.label · o.stopping: 단추 이름과 누른 뒤의 글(기본 "취소" · "취소하는 중…"). set(글, 비율, 보조 줄): 보조 줄은 막대 아래(남은 시간 등).
 *  o.collapse: "접기" 단추 — 창을 화면 구석의 작은 막대로 줄여, 가져오는 동안 문서를 편집할 수 있게 한다(막대를 누르면 다시 펼친다).
 *  o.preview(): "미리 보기" 단추가 부를 함수. finish(글, 단추 이름, 누르면 할 일): 접혀 있을 때 막대를 "끝남" 모양으로 바꾸고 true(펼쳐 있으면 false) */
function importProgress(title, onCancel = null, o = {}) {
  const msg = h('p', { class: 'x-msg' }, tt('준비 중…')), fill = h('i'), sub = h('p', { class: 'x-note x-eta', hidden: true })
  let stopped = false, folded = false, lastFrac = 0, lastNote = ''
  const pillText = h('span', { class: 'imp-n' }), pillFill = h('i'), pillTitle = h('span', { class: 'imp-t' }, title)
  const pvBtn = (cls) => (o.preview ? h('button', { type: 'button', class: cls, title: tt('가져오는 중인 페이지 미리 보기'), onclick: () => o.preview() }, svgIcon('eye'), cls === 'imp-pv' ? null : ' ' + tt('미리 보기')) : null)
  const pillMain = h('button', { type: 'button', class: 'imp-main', title: tt('진행 창 펼치기'), onclick: () => unfold() }, pillTitle, pillText, h('span', { class: 'imp-bar' }, pillFill))
  const pill = h('div', { class: 'imp-pill', role: 'status' }, pillMain, pvBtn('imp-pv'))
  const acts = onCancel || o.collapse || o.preview ? h('div', { class: 'acts' },
    pvBtn('imp-pv-wide'),
    o.collapse ? h('button', { type: 'button', class: 'imp-fold', title: tt('창을 접고 가져오는 동안 문서를 편집합니다'), onclick: () => fold() }, svgIcon('minimize-2'), ' ' + tt('접기')) : null,
    onCancel ? h('button', { type: 'button', onclick: (e) => {
      if (stopped) return
      stopped = true; e.currentTarget.disabled = true; msg.textContent = o.stopping || tt('취소하는 중…'); onCancel()
    } }, o.label || tt('취소')) : null) : null
  const back = h('div', { class: 'modal-back' }, h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true' }, h('h2', null, title), msg, h('div', { class: 'x-bar' }, fill), sub, acts))
  document.body.append(back)
  const paintPill = () => {
    const pct = Math.round(lastFrac * 100) + '%', eta = lastNote.split(' · ').filter((x) => !/\d+ \/ \d/.test(x)).join(' · ') // "n / 전체개"는 빼고 남은 시간만
    pillText.textContent = eta ? pct + ' · ' + eta : pct
    pillFill.style.width = pct
  }
  const fold = () => { if (folded) return; folded = true; back.remove(); paintPill(); document.body.append(pill) }
  const unfold = () => { if (!folded) return; folded = false; pill.remove(); document.body.append(back) }
  let last = 0
  return {
    async set(text, frac, note) {
      if (!stopped) msg.textContent = text
      if (note !== undefined) { sub.textContent = note || ''; sub.hidden = !note; lastNote = note || '' }
      lastFrac = Math.max(0, Math.min(1, frac))
      fill.style.width = Math.round(lastFrac * 100) + '%'
      if (folded) paintPill()
      if (performance.now() - last > 50) { await new Promise((r) => setTimeout(r)); last = performance.now() } // 화면이 그려질 틈
    },
    get folded() { return folded },
    unfold: () => unfold(),
    finish(text, label, run) {
      if (!folded) return false
      pill.textContent = ''
      pill.classList.add('done')
      pill.append(h('button', { type: 'button', class: 'imp-main', onclick: () => { pill.remove(); run() } }, h('span', { class: 'imp-t' }, svgIcon('check'), ' ', text), h('span', { class: 'imp-n' }, label)),
        h('button', { type: 'button', class: 'imp-pv', title: tt('닫기'), onclick: () => pill.remove() }, svgIcon('x')))
      return true
    },
    close: () => { back.remove(); if (!pill.classList.contains('done')) pill.remove() },
  }
}

/** Markdown 파일 하나 → 노드의 제목·블록. db: 부모가 데이터베이스(CSV)일 때 — 노션이 본문 앞에 적는 "속성: 값" 줄을 걷어낸다. */
function importReadMd(nd, text, o, db) {
  const fm = frontMatter(text), md = nd.ext !== 'txt'
  if (o.obsidian) nd.aliases = obsAliases(fm.yaml)
  const lines = (md ? obsidianPre(fm.body, !!o.obsidian) : fm.body).split('\n')
  let i = 0
  while (i < lines.length && !lines[i].trim()) i++
  let m = md && i < lines.length ? lines[i].match(/^#\s+(.+?)(?:\s+#+)?\s*$/) : null
  // 옵시디언은 파일 이름이 제목이다: 첫 줄 제목은 파일 이름과 같을 때만 떼고, 다르면 본문의 제목으로 둔다
  if (m && o.obsidian && importKey(htmlToText(mdInline(m[1]))) !== importKey(nd.title)) m = null
  if (m) { nd.title = htmlToText(mdInline(m[1])).trim() || nd.title; nd.exact = true; lines.splice(0, i + 1) }
  else if (fm.title && !o.obsidian) { nd.title = fm.title; nd.exact = true }
  if (m && db && db.heads) {
    let j = 0
    while (j < lines.length && !lines[j].trim()) j++
    let k = j
    while (k < lines.length && lines[k].trim()) { const pm = lines[k].match(/^([^:]{1,80}):(\s|$)/); if (!pm || !db.heads.has(pm[1].trim())) { k = -1; break } k++ }
    if (k > j) lines.splice(0, k)
  }
  const find = (url) => (o.findFile && o.findFile(nd.dir, url)) || importPath(nd.dir, url)
  nd.blocks = mdToBlocks(lines.join('\n'), { join: md, breaks: md && !!o.obsidian,
    image: (url) => (/^(https?:|data:image\/)/i.test(url) ? url : isRelative(url) ? IMPORT_IMG + encodeURIComponent(find(url)) : ''),
    special: md ? (ls, k, op) => obsidianSpecial(ls, k, op, { nd, o }) : null })
  if (o.frontmatter && fm.yaml) nd.blocks.unshift(newBlock('code', { text: fm.yaml, lang: 'yaml' }))
}
/** HTML 파일 하나(노션의 HTML 내보내기, offidia의 읽기 전용 HTML, 보통 웹 페이지) → 노드. 표 하나뿐인 노션 DB 페이지는 CSV로 바꿔 데이터베이스가 된다. */
function importReadHtml(nd, text) {
  const doc = new DOMParser().parseFromString(text, 'text/html')
  const tEl = doc.querySelector('.page-title') || doc.querySelector('title')
  const title = tEl ? tEl.textContent.replace(/\s+/g, ' ').trim() : ''
  if (title) { nd.title = title; nd.exact = true }
  const ic = doc.querySelector('.page-header-icon .icon')
  const line = ic && ic.querySelector('[data-icon]') // offidia 가 내보낸 선 아이콘
  if (line && isPageIcon(line.getAttribute('data-icon'))) nd.icon = line.getAttribute('data-icon')
  else if (ic) { const t = ic.textContent.trim(); if (t && [...t].length <= 4) nd.icon = t }
  let body = doc.querySelector('.page-body')
  if (!body) {
    body = doc.body
    const h1 = body.querySelector('h1')
    if (h1 && h1.textContent.replace(/\s+/g, ' ').trim() === nd.title) h1.remove()
  }
  for (const img of body.querySelectorAll('img[src]')) { const src = img.getAttribute('src').trim(); if (isRelative(src)) img.setAttribute('src', IMPORT_IMG + encodeURIComponent(importPath(nd.dir, src))) }
  // "노트.html" 같은 맨 파일 이름이 도메인으로 읽히지 않게
  for (const a of body.querySelectorAll('a[href]')) { const hr = a.getAttribute('href').trim(); if (isRelative(hr) && !/^[./]/.test(hr)) a.setAttribute('href', './' + hr) }
  const table = body.querySelector('table.collection-content')
  if (table) {
    const rest = body.cloneNode(true)
    rest.querySelector('table.collection-content').remove()
    if (!rest.textContent.trim() && !rest.querySelector('img')) {
      const cellText = (c) => {
        const box = c.querySelector('.checkbox')
        if (box) return /checkbox-on/.test(classOf(box)) ? 'Yes' : 'No'
        const sel = Array.from(c.querySelectorAll('.selected-value'))
        return (sel.length ? sel.map((x) => x.textContent.trim()).join(', ') : c.textContent).replace(/\s+/g, ' ').trim()
      }
      const cellsOf = (tr) => Array.from(tr.children).filter((x) => x.tagName === 'TD' || x.tagName === 'TH')
      const trs = Array.from(table.querySelectorAll('tr')).filter((tr) => tr.closest('table') === table)
      const head = trs.length ? cellsOf(trs[0]) : []
      const csvCell = (s) => (/[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s)
      const out = [head.map((c) => csvCell(c.textContent.replace(/\s+/g, ' ').trim())).join(',')]
      nd.rowKeys = []
      for (const tr of trs.slice(1)) {
        const cs = cellsOf(tr), vals = cs.map(cellText)
        if (!vals.some(Boolean)) continue
        const a = (cs.find((c) => /\bcell-title\b/.test(classOf(c))) || tr).querySelector('a[href]')
        const hr = a ? a.getAttribute('href') : ''
        nd.rowKeys.push(isRelative(hr) ? stemOf(importPath(nd.dir, hr)) : '')
        out.push(vals.map(csvCell).join(','))
      }
      nd.kind = 'csv'
      nd.csv = out.join('\n')
      return
    }
  }
  nd.blocks = htmlToBlocks(body.innerHTML)
}
/** 항목 묶음 → 노드 나무(아직 문서에는 넣지 않는다). 글·표를 읽고 이미지 · 첨부를 자산으로 담는다.
 *  .obsidian/ 폴더가 있으면 옵시디언 볼트로 읽는다(o.obsidian): 폴더 노트, 이름으로 찾는 링크 · 첨부, 쓰지 않은 첨부는 한 줄로 알림 */
async function importReadTree(entries, o, prog, R) {
  const files = new Map(), lower = new Map()
  for (const en of entries) {
    const name = en.name.replace(/\\/g, '/').split('/').filter((s) => s && s !== '.' && s !== '..').join('/').normalize('NFC')
    const segs = name.split('/'), base = segs[segs.length - 1] || ''
    if (segs.some((x) => x === '.obsidian')) o.obsidian = true
    // 숨김 폴더 · 파일(.obsidian · .trash · .git · .DS_Store …), 맥 zip의 __MACOSX
    if (!name || /(^|\/)__MACOSX\//.test(name) || segs.some((x) => x.startsWith('.')) || /^thumbs\.db$/i.test(base)) continue
    if (!files.has(name)) { files.set(name, en); lower.set(name.toLowerCase(), name) }
  }
  const nodes = new Map(), attach = new Set() // attach: 볼트의 첨부(노트가 쓰면 담는다)
  const titleOf = (key) => key.split('/').pop().replace(/\s+[0-9a-f]{32}$/i, '').trim() || tt('제목 없음')
  const rank = { csv: 3, md: 2, html: 1 }
  for (const [path, en] of files) {
    const ext = extOf(path)
    const kind = /^(md|markdown|txt)$/.test(ext) ? 'md' : /^html?$/.test(ext) ? 'html' : /^(csv|tsv)$/.test(ext) ? 'csv' : ''
    if (!kind) {
      if (o.obsidian && (ext === 'canvas' || ext === 'base')) R.skipped.push(tt('{path} — 옵시디언 {what}는 옮기지 못했습니다', { path, what: ext === 'canvas' ? tt('캔버스') : tt('베이스') }))
      else if (o.obsidian) attach.add(path)
      else if (!IMG_EXT[ext]) R.skipped.push(tt('{path} — 지원하지 않는 형식', { path }))
      continue
    }
    let key = stemOf(path), all = false
    // 노션은 DB마다 "이름.csv"(지금 보기)와 "이름_all.csv"(전체)를 함께 준다 → 전체 쪽을 쓴다
    if (kind === 'csv' && /_all$/i.test(key) && (/[0-9a-f]{32}_all$/i.test(key) || files.has(key.slice(0, -4) + '.' + ext))) { all = true; key = key.slice(0, -4) }
    const old = nodes.get(key)
    if (old && (rank[old.kind] > rank[kind] || (old.kind === kind && !(all && !old.all)))) {
      if (!(old.kind === 'csv' && kind !== 'html')) R.skipped.push(tt('{path} — 같은 이름의 페이지가 이미 있습니다', { path }))
      continue
    }
    nodes.set(key, { key, kind, ext, all, path, en, title: titleOf(key), dir: dirOf(path), blocks: [], order: [] })
  }
  // 옵시디언 폴더 노트: "폴더/폴더.md"가 있고 "폴더.md"가 없으면 그 노트가 폴더의 페이지다(노트 안의 상대 경로는 그대로 폴더 안에서 읽는다)
  const moved = new Map()
  if (o.obsidian) {
    for (const [k, nd] of [...nodes]) {
      const d = dirOf(k)
      if (!d || nd.kind !== 'md' || d.split('/').pop() !== k.split('/').pop() || nodes.has(d)) continue
      nodes.delete(k); nd.key = d; nodes.set(d, nd); moved.set(k, nd)
    }
  }
  // 전체를 감싼 껍데기 폴더(Export-…/ · 볼트 폴더)는 건너뛰고, 짝이 되는 파일이 없는 폴더는 빈 페이지로 만든다
  let prefix = ''
  for (;;) {
    const tops = new Set()
    let deeper = false
    for (const k of nodes.keys()) { const rest = k.slice(prefix.length), s = rest.indexOf('/'); tops.add(s < 0 ? rest : rest.slice(0, s)); if (s >= 0) deeper = true }
    const only = tops.size === 1 ? [...tops][0] : null
    if (only == null || !deeper || nodes.has(prefix + only)) break
    prefix += only + '/'
  }
  for (const k of [...nodes.keys()]) {
    for (let d = dirOf(k); d && !prefix.startsWith(d + '/'); d = dirOf(d)) {
      if (!nodes.has(d)) nodes.set(d, { key: d, kind: 'folder', title: titleOf(d), dir: dirOf(d), blocks: [], order: [] })
    }
  }
  const root = prefix.replace(/\/$/, '')
  // 같은 이름이 여럿이면 기준 폴더와 앞쪽 폴더가 가장 많이 겹치는 것, 그다음 경로가 짧은 것(옵시디언이 고르는 것과 같다)
  const nearest = (list, dir, pathOf) => {
    const ds = dir ? dir.split('/') : []
    const score = (x) => { const ps = pathOf(x).split('/'); let n = 0; while (n < ds.length && n < ps.length - 1 && ps[n] === ds[n]) n++; return n }
    return list.slice().sort((a, b) => score(b) - score(a) || pathOf(a).length - pathOf(b).length)[0]
  }
  const byBase = new Map()
  for (const path of files.keys()) { const b = path.split('/').pop().toLowerCase(); if (!byBase.has(b)) byBase.set(b, []); byBase.get(b).push(path) }
  /** 노트(dir)에서 본 첨부 주소 → 묶음 안의 경로: 노트 기준 · 볼트 기준 경로, 그다음 파일 이름. 못 찾으면 '' */
  o.findFile = (dir, rel) => {
    const exact = (p) => (files.has(p) ? p : lower.get(p.toLowerCase()) || '')
    const hit = exact(importPath(dir, rel)) || exact(importPath(root, rel))
    if (hit) return hit
    const list = byBase.get(importPath('', rel).split('/').pop().toLowerCase())
    return list ? nearest(list, dir, (x) => x) : ''
  }
  let byName = null, byAlias = null // 이름(소문자) · 별칭 → 노트들: 다 읽은 뒤에 만든다
  const linkNode = (nd, href) => {
    if (!isRelative(href)) return null
    const key = stemOf(importPath(nd.dir, href))
    const got = nodes.get(key) || nodes.get(key.replace(/_all$/i, '')) || moved.get(key)
    if (got) return got
    // 옵시디언 식: 볼트 맨 위에서, 그다음 이름 · 별칭으로
    const top = stemOf(importPath(root, href))
    if (nodes.get(top) || moved.get(top)) return nodes.get(top) || moved.get(top)
    if (!byName) return null
    const name = key.split('/').pop().toLowerCase()
    const list = byName.get(name) || byAlias.get(name)
    return list ? nearest(list, nd.dir, (x) => x.path || x.key) : null
  }
  // 읽기: CSV 먼저(행 본문에서 속성 줄을 걷어낼 때 머리글이 필요하다)
  const list = [...nodes.values()].sort((a, b) => (b.kind === 'csv') - (a.kind === 'csv'))
  let n = 0
  for (const nd of list) {
    n++
    if (nd.kind === 'folder') continue
    await prog.set(tt('{title} 읽는 중… ({done}/{total})', { title: nd.title, done: n, total: list.length }), 0.15 + 0.5 * n / list.length)
    try {
      const text = decodeText(await nd.en.bytes())
      if (o.obsidian && nd.kind === 'md' && /^excalidraw-plugin[ \t]*:/m.test(frontMatter(text).yaml)) { // Excalidraw 그림 노트: 글이 아니다
        nodes.delete(nd.key)
        R.skipped.push(tt('{path} — Excalidraw 그림은 옮기지 못했습니다', { path: nd.path }))
        continue
      }
      if (nd.kind === 'md') importReadMd(nd, text, o, nodes.get(dirOf(nd.key)))
      else if (nd.kind === 'html') {
        if (nd.key === prefix + 'index' && nodes.size > 1 && !/class="[^"]*page-body/.test(text) && /<a\s[^>]*href="[^"]+\.html"/i.test(text)) { nodes.delete(nd.key); R.skipped.push(tt('{path} — 목차 파일', { path: nd.path })); continue }
        importReadHtml(nd, text)
      } else nd.csv = text
      if (nd.kind === 'csv') { nd.kind = 'db'; nd.blocks = []; const head = parseCsv(nd.csv)[0] || []; nd.heads = new Set(head.map((x) => x.trim())) }
    } catch (err) {
      R.skipped.push(tt('{path} — 읽지 못했습니다 ({error})', { path: nd.path, error: err && err.message ? err.message : err }))
      nd.kind = 'folder'
      nd.blocks = []
    }
  }
  byName = new Map(); byAlias = new Map()
  const addTo = (map, k, nd) => { k = str(k).normalize('NFC').toLowerCase(); if (!k) return; if (!map.has(k)) map.set(k, []); map.get(k).push(nd) }
  for (const nd of nodes.values()) {
    if (nd.kind === 'folder' || !nd.path) continue
    addTo(byName, stemOf(nd.path).split('/').pop(), nd)
    for (const a of nd.aliases || []) addTo(byAlias, a, nd)
  }
  // 본문에 링크된 순서 = 하위 페이지의 순서
  for (const nd of nodes.values()) for (const b of nd.blocks) for (const html of blockHtmls(b)) if (html.includes('<a ')) {
    const d = INERT.createElement('div')
    d.innerHTML = html
    for (const a of d.querySelectorAll('a[href]')) { const t = linkNode(nd, a.getAttribute('href')); if (t) nd.order.push(t.key) }
  }
  // 그림 · 첨부: 묶음 안의 파일 → 자산
  const isFileBlock = (b) => (b.type === 'image' || (MEDIA_TYPES.has(b.type) && !isLinkMedia(b.type))) && str(b.src).startsWith(IMPORT_IMG)
  const want = new Map()
  for (const nd of nodes.values()) for (const b of nd.blocks) if (isFileBlock(b)) want.set(decodeURIComponent(b.src.slice(IMPORT_IMG.length)), { image: b.type === 'image', src: '', size: 0 })
  let k = 0
  for (const [path, w] of want) {
    await prog.set(tt('그림 · 파일 담는 중… ({done}/{total})', { done: ++k, total: want.size }), 0.65 + 0.25 * k / want.size)
    const real = files.has(path) ? path : lower.get(path.toLowerCase()) || ''
    const en = real && files.get(real), ext = extOf(path)
    attach.delete(real)
    if (w.image) {
      const type = IMG_EXT[ext]
      if (!en || !type) { R.skipped.push(tt('{path} — 이미지 파일이 묶음에 없습니다', { path })); continue }
      try { w.src = await fileToAsset(new Blob([await en.bytes()], { type })); R.images++ } catch { R.skipped.push(tt('{path} — 이미지를 읽지 못했습니다', { path })) }
      continue
    }
    if (!en) { R.skipped.push(tt('{path} — 파일이 묶음에 없습니다', { path })); continue }
    try {
      const u8 = en.size > OBS_FILE_MAX ? { length: en.size } : await en.bytes() // 크면 읽지도 않는다
      if (u8.length > OBS_FILE_MAX) { R.skipped.push(tt('{path} — {size}로 커서 담지 않았습니다({max}까지)', { path, size: fmtBytes(u8.length), max: fmtBytes(OBS_FILE_MAX) })); continue }
      const data = await readAsDataURL(new Blob([u8], { type: OBS_MIME[ext] || 'application/octet-stream' }))
      const key = 'file-' + cyrb53(data).toString(36)
      S.doc.assets[key] = data
      w.src = 'asset:' + key; w.size = u8.length
      R.files++
    } catch { R.skipped.push(tt('{path} — 파일을 읽지 못했습니다', { path })) }
  }
  for (const nd of nodes.values()) {
    for (const b of nd.blocks) {
      if (isFileBlock(b)) { const w = want.get(decodeURIComponent(b.src.slice(IMPORT_IMG.length))); b.src = w ? w.src : ''; if (w && w.size) b.size = w.size }
      else if (b.type === 'image' && /^data:image\//i.test(b.src)) { const key = 'img-' + cyrb53(b.src).toString(36); S.doc.assets[key] = b.src; b.src = 'asset:' + key }
    }
    nd.blocks = nd.blocks.filter((b) => !(b.type === 'image' || (MEDIA_TYPES.has(b.type) && !isLinkMedia(b.type))) || b.src)
  }
  // 볼트에서 어느 노트도 쓰지 않은 첨부(그림은 빼고 센다 — 붙여 넣은 그림을 지운 흔적이 흔하다)
  const unused = [...attach].filter((p) => !IMG_EXT[extOf(p)])
  if (unused.length) R.skipped.push(tt('첨부 {n}개는 어느 노트에서도 쓰지 않아 가져오지 않았습니다: {list}', { n: unused.length, list: unused.slice(0, 5).join(', ') + (unused.length > 5 ? ' …' : '') }))
  return { nodes, linkNode }
}
/** 다른 offidia 문서의 페이지들을 이 문서에 합칠 모양으로: 겹치는 id는 새로 짓고 그 id를 가리키던 곳(부모·링크·멘션)을 고친다 */
function importMergeDoc(doc, parent) {
  const used = new Set()
  for (const p of S.doc.pages) { used.add(p.id); for (const b of p.blocks) used.add(b.id) }
  for (const g of [...trashOf(), ...templatesOf()]) for (const p of g.pages) { used.add(p.id); for (const b of p.blocks) used.add(b.id) } // 휴지통·템플릿의 id와도 겹치지 않게
  const map = new Map()
  for (const p of doc.pages) { if (used.has(p.id)) map.set(p.id, uid('p')); used.add(map.get(p.id) || p.id) }
  const akey = new Map()
  for (const [k, v] of Object.entries(doc.assets || {})) {
    if (S.doc.assets[k] && S.doc.assets[k] !== v) { let nk = k + '-2'; while (S.doc.assets[nk] && S.doc.assets[nk] !== v) nk += '-2'; akey.set(k, nk); S.doc.assets[nk] = v }
    else S.doc.assets[k] = v
  }
  // 블록 id도 먼저 다 정한다: 댓글(스레드의 block)과 블록 링크가 새 id를 따라가야 한다
  const bmap = new Map()
  for (const p of doc.pages) for (const b of p.blocks) { if (used.has(b.id)) bmap.set(b.id, uid('b')); used.add(bmap.get(b.id) || b.id) }
  // 동기화 묶음 id가 지금 문서의 묶음과 겹치면 새 id로(겹친 채 두면 두 묶음이 하나로 합쳐져 한쪽 내용이 사라진다)
  const syncUsed = new Set(S.doc.pages.flatMap((p) => p.blocks.filter((b) => b.type === 'synced').map((b) => b.sync))), smap = new Map()
  const asset = (v) => (str(v).startsWith('asset:') && akey.has(v.slice(6)) ? 'asset:' + akey.get(v.slice(6)) : v)
  const fix = (html) => {
    if ((!map.size && !bmap.size) || !str(html).includes('data-page')) return html
    const d = INERT.createElement('div')
    d.innerHTML = html
    for (const a of d.querySelectorAll('a[data-page]')) {
      const old = a.getAttribute('data-page'), id = map.get(old) || old, blk = a.getAttribute('data-block')
      if (blk != null) { // 블록 링크 멘션: #p/페이지/b/블록
        const nb = bmap.get(blk) || blk
        if (id === old && nb === blk) continue
        a.setAttribute('href', `#p/${id}/b/${nb}`); a.setAttribute('data-page', id); a.setAttribute('data-block', nb)
      } else if (id !== old) { a.setAttribute('href', '#p/' + id); a.setAttribute('data-page', id) }
    }
    return d.innerHTML
  }
  // 관계형 값(행 id)과 파일 값(자산 키)도 새 id·키를 따라간다
  const dbOf = new Map(doc.pages.filter((d) => isObj(d.db) && Array.isArray(d.db.props)).map((d) => [d.id, d]))
  const rowProps = (p) => {
    const owner = dbOf.get(p.parent)
    if (!owner || !isObj(p.props) || (!map.size && !akey.size)) return p.props
    const out = { ...p.props }
    for (const x of owner.db.props) {
      const v = out[x.id]
      if (!Array.isArray(v)) continue
      if (x.type === 'relation') out[x.id] = v.map((id) => map.get(id) || id)
      else if (x.type === 'files') out[x.id] = v.map((f) => (isObj(f) && typeof f.src === 'string' ? { ...f, src: asset(f.src) } : f))
    }
    return out
  }
  const fixParts = (c) => { // 글·캡션·표의 칸
    if (c.type === 'table' && Array.isArray(c.rows)) c.rows = c.rows.map((r) => (Array.isArray(r) ? r.slice() : r))
    return mapBlockHtml(c, fix)
  }
  const subOpenFix = (v) => (isObj(v) && Array.isArray(v.subOpen) && v.subOpen.some((id) => map.has(id)) ? { ...v, subOpen: v.subOpen.map((id) => map.get(id) || id) } : v)
  const block = (b) => {
    const c = { ...b, id: bmap.get(b.id) || b.id }
    if (c.type === 'page' && map.has(c.page)) c.page = map.get(c.page)
    if (c.type === 'database' && map.has(c.db)) c.db = map.get(c.db)
    if (c.type === 'database' && Array.isArray(c.views)) c.views = c.views.map(subOpenFix).map((v) => (isObj(v) && map.has(v.db) ? { ...v, db: map.get(v.db) } : v)) // 링크된 보기의 하위 항목 펼침 상태 · 탭의 원본
    for (const k of ['src', 'thumb', 'icon']) if (typeof c[k] === 'string') c[k] = asset(c[k]) // 이미지·미디어·북마크 썸네일·콜아웃 아이콘
    if (c.type === 'synced' && syncUsed.has(c.sync)) { if (!smap.has(c.sync)) smap.set(c.sync, 's-' + uid('b')); c.sync = smap.get(c.sync) }
    if (c.type === 'button' && Array.isArray(c.actions)) c.actions = c.actions.map((x) => {
      const n = { ...x }
      for (const k of ['page', 'parent', 'db']) if (map.has(n[k])) n[k] = map.get(n[k])
      if (Array.isArray(n.blocks)) n.blocks = n.blocks.map((t) => { const u = fixParts({ ...t }); for (const k of ['src', 'thumb', 'icon']) if (typeof u[k] === 'string') u[k] = asset(u[k]); return u })
      return n
    })
    return fixParts(c)
  }
  return doc.pages.map((p) => {
    const q = { ...p, id: map.get(p.id) || p.id, parent: p.parent ? map.get(p.parent) || p.parent : parent }
    for (const k of ['icon', 'cover']) if (typeof q[k] === 'string') q[k] = asset(q[k]) // 이미지 아이콘, 커버
    if (isObj(q.db) && map.has(q.db.defaultTemplate)) q.db = { ...q.db, defaultTemplate: map.get(q.db.defaultTemplate) } // 기본 행 템플릿
    if (isObj(q.db) && Array.isArray(q.db.props) && q.db.props.some((x) => x.type === 'relation' && map.has(x.db))) q.db = { ...q.db, props: q.db.props.map((x) => (x.type === 'relation' && map.has(x.db) ? { ...x, db: map.get(x.db) } : x)) } // 관계형의 대상 DB
    if (isObj(q.db) && Array.isArray(q.db.views) && map.size) q.db = { ...q.db, views: q.db.views.map(subOpenFix) } // 하위 항목의 펼침 상태(subitems·deps 설정은 속성 id라 그대로 맞는다)
    if (isObj(p.props)) q.props = rowProps(p)
    if (Array.isArray(p.comments)) q.comments = p.comments.map((t) => (t.block && bmap.has(t.block) ? { ...t, block: bmap.get(t.block) } : t))
    q.blocks = p.blocks.map(block)
    return q
  })
}
/** 읽어 둔 나무와 offidia 문서들을 문서에 넣는다 — 실행 취소 한 번. CSV는 기존 CSV 가져오기(importCsv)로 데이터베이스가 된다. */
async function importApply(tree, docs, o, R) {
  const nodes = tree ? [...tree.nodes.values()] : []
  if (!nodes.length && !docs.length) return
  endRun()
  checkpoint()
  const base = S.undo[S.undo.length - 1]
  try {
    for (const nd of nodes) { nd.parent = tree.nodes.get(dirOf(nd.key)) || null; nd.kids = [] }
    for (const nd of nodes) if (nd.parent) nd.parent.kids.push(nd)
    for (const nd of nodes) if (nd.kind === 'db' && nd.parent && nd.parent.kind === 'db') { nd.kind = 'folder'; R.skipped.push(tt('{path} — 데이터베이스 안의 데이터베이스는 행으로만 가져왔습니다', { path: nd.path })) }
    const sortKids = (list, order) => list.sort((a, b) => {
      const x = order.indexOf(a.key), y = order.indexOf(b.key)
      return (x < 0 ? 1e9 : x) - (y < 0 ? 1e9 : y) || cmpText(a.title, b.title)
    })
    const roots = sortKids(nodes.filter((nd) => !nd.parent), [])
    // 1) 행이 아닌 노드마다 페이지를 만든다(행은 CSV를 넣을 때 생긴다)
    const fresh = []
    const make = (nd) => {
      if (!(nd.parent && nd.parent.kind === 'db')) {
        let page
        if (nd.kind === 'db') { page = createDbPages(null, 'table', nd.title)[0]; page.db.props = page.db.props.filter((p) => p.type === 'title') }
        else { page = newPage(nd.title, null); page.blocks = []; page.icon = nd.icon || (nd.kind === 'folder' ? '📁' : '') }
        nd.page = page
        nd.id = page.id
        fresh.push(page)
      }
      for (const c of sortKids(nd.kids, nd.order)) make(c)
    }
    roots.forEach(make)
    let at = S.doc.pages.length
    if (o.parent) { const desc = pageDescendants(o.parent); at = S.doc.pages.indexOf(desc.length ? desc[desc.length - 1] : pageById(o.parent)) + 1 }
    S.doc.pages.splice(at, 0, ...fresh)
    // 2) 데이터베이스: CSV → 속성과 행, 그 폴더의 페이지 파일은 제목이 같은 행의 본문
    for (const nd of nodes) {
      if (nd.kind !== 'db') continue
      const dbp = nd.page, table = parseCsv(nd.csv), head = table[0] || []
      let tc = head.findIndex((x) => /^(name|이름|제목|title)$/i.test(x.trim()))
      if (tc < 0) tc = 0
      if (table.length >= 2) await importCsv(dbp.id, nd.csv, { fresh: true })
      else head.forEach((name, ci) => { name = name.trim(); if (!name) return; if (ci === tc) propById(dbp, 'title').name = name; else dbp.db.props.push({ id: uid('c'), name, type: 'text' }) })
      const rows = dbRows(dbp), left = nd.kids.slice()
      R.dbs++
      rows.forEach((row, ri) => {
        let k = -1
        if (nd.rowKeys) k = nd.rowKeys[ri] ? left.findIndex((c) => c.key === nd.rowKeys[ri]) : -1
        else {
          const x = importKey(row.title)
          k = left.findIndex((c) => c.exact && c.title === row.title)
          if (k < 0) k = left.findIndex((c) => { const y = importKey(c.title); return y === x || (!x && /^(untitled|제목없음)$/.test(y)) || (!c.exact && y.length >= 12 && x.startsWith(y)) })
        }
        if (k >= 0) { const c = left.splice(k, 1)[0]; c.page = row; c.id = row.id; c.isRow = true }
      })
      for (const c of left) { const row = newRowPage(dbp.id); row.title = c.title; insertRowPage(dbp.id, row); c.page = row; c.id = row.id; c.isRow = true }
      R.rows += dbRows(dbp).length
    }
    for (const nd of nodes) if (!nd.isRow) nd.page.parent = nd.parent ? nd.parent.id : o.parent
    // 3) 본문: 상대 경로 링크 → 멘션, 하위 페이지·데이터베이스를 가리키는 한 줄 → 페이지 링크·인라인 데이터베이스 블록
    const byId = new Map(nodes.map((nd) => [nd.id, nd]))
    for (const nd of nodes) {
      if (nd.icon && nd.isRow) nd.page.icon = nd.icon
      if (nd.kind === 'db') continue
      if (!nd.isRow) R.pages++
      if (nd.kind === 'folder') { nd.page.blocks = nd.isRow ? [] : nd.kids.map((c) => newBlock(c.kind === 'db' ? 'database' : 'page', c.kind === 'db' ? { db: c.id } : { page: c.id })); continue }
      const out = []
      for (const b of nd.blocks) {
        mapBlockHtml(b, (html) => { // 글 · 캡션 · 표의 칸
          if (!html.includes('<a ')) return html
          const d = INERT.createElement('div')
          d.innerHTML = html
          for (const a of d.querySelectorAll('a[href]')) {
            const href = a.getAttribute('href')
            if (!isRelative(href)) continue
            const t = tree.linkNode(nd, href)
            if (!t || !t.id) { a.replaceWith(...a.childNodes); continue }
            const m = INERT.createElement('a')
            m.setAttribute('href', '#p/' + t.id)
            m.setAttribute('data-page', t.id)
            m.textContent = t.page.title || tt('제목 없음')
            a.replaceWith(m)
          }
          return d.innerHTML
        })
        if (b.type === 'p' && str(b.html).includes('data-page')) {
          const d = INERT.createElement('div')
          d.innerHTML = b.html
          const a = d.childNodes.length === 1 && d.firstChild.nodeName === 'A' ? d.firstChild : null
          const t = a ? byId.get(a.getAttribute('data-page')) : null
          if (t && t.parent === nd && !t.isRow) {
            out.push(newBlock(t.kind === 'db' ? 'database' : 'page', { ...(t.kind === 'db' ? { db: t.id } : { page: t.id }), ...(b.indent ? { indent: b.indent } : {}) }))
            continue
          }
        }
        out.push(normalizeBlock(b, b.id))
      }
      nd.page.blocks = out
    }
    if (o.parent) for (const nd of roots) pageById(o.parent).blocks.push(newBlock(nd.kind === 'db' ? 'database' : 'page', nd.kind === 'db' ? { db: nd.id } : { page: nd.id }))
    if (roots.length) R.first = roots[0].id
    // 4) offidia 문서: 페이지를 그대로 합친다
    for (const d of docs) {
      const list = importMergeDoc(d, o.parent)
      S.doc.pages.push(...list)
      R.pages += list.length
      if (!R.first && list.length) R.first = (list.find((p) => p.id === d.home) || list.find((p) => p.parent === o.parent) || list[0]).id
    }
  } finally {
    // importCsv가 찍은 중간 체크포인트를 걷어 내, 가져오기 전체가 실행 취소 한 번이 되게 한다
    const k = S.undo.lastIndexOf(base)
    if (k >= 0) S.undo.length = k + 1
    S.redo.length = 0
  }
  touched()
  if (R.first && pageById(R.first)) go(R.first); else renderAll()
}
/** files: File 배열(.md .markdown .txt .csv · 노션 내보내기 .zip · 옵시디언 볼트 zip · offidia .json/.html · 보통 .html).
 *  폴더에서 고른 파일(webkitRelativePath · relPath가 있는 것)은 경로를 그대로 쓰고 열지 않고 넘긴다(필요할 때 읽는다 — 볼트의 큰 첨부 · .git).
 *  opt: { parent: 페이지 id, frontmatter: 보존 여부, obsidian: 볼트로 읽기(폴더를 끌어다 놓았는데 .obsidian/이 있었음) } */
async function importFiles(files, opt = {}) {
  files = Array.from(files || [])
  if (!files.length) return null
  if (S.mode !== 'edit') { await enterEdit(); if (S.mode !== 'edit') { toast(tt('가져오려면 편집 모드로 바꾸세요')); return null } }
  const target = pageById(opt.parent)
  const o = { parent: target && !target.db ? target.id : null, frontmatter: !!opt.frontmatter, obsidian: !!opt.obsidian }
  const R = { pages: 0, dbs: 0, rows: 0, images: 0, files: 0, skipped: [], first: null }
  const prog = importProgress(tt('가져오는 중'))
  try {
    const entries = [], docs = []
    for (const [i, f] of files.entries()) {
      const rel = f.relPath || f.webkitRelativePath || ''
      if (rel.includes('/')) { entries.push({ name: rel, size: f.size, bytes: async () => new Uint8Array(await f.arrayBuffer()) }); continue }
      await prog.set(tt('{name} 여는 중…', { name: f.name }), 0.15 * i / files.length)
      const ext = extOf(f.name)
      try {
        const u8 = new Uint8Array(await f.arrayBuffer())
        if (ext === 'zip') entries.push(...await zipReadDeep(u8))
        else if (ext === 'json') { const d = parseDocText(decodeText(u8)); if (d) docs.push(d); else R.skipped.push(tt('{name} — offidia 문서(JSON)가 아닙니다', { name: f.name })) }
        else if (ext === 'html' || ext === 'htm') {
          const block = extractDocBlock(decodeText(u8))
          if (block === null) entries.push({ name: f.name, bytes: async () => u8 }) // 보통 HTML 페이지
          else { const d = block ? parseDocText(block) : null; if (d) docs.push(d); else R.skipped.push(tt('{name} — 문서 블록이 비었거나 읽을 수 없습니다', { name: f.name })) }
        } else if (ext === 'docx' || ext === 'enex') entries.push(...await officeEntries(f.name, u8, R))
        else entries.push({ name: f.name, bytes: async () => u8 })
      } catch (err) { R.skipped.push(`${f.name} — ${err && err.message ? err.message : err}`) }
    }
    const tree = entries.length ? await importReadTree(entries, o, prog, R) : null
    await prog.set(tt('문서에 넣는 중…'), 0.95)
    await importApply(tree, docs, o, R)
  } catch (err) {
    prog.close()
    console.error(err)
    toast(tt('가져오지 못했습니다: {error}', { error: err && err.message ? err.message : err }), 6000)
    return null
  }
  prog.close()
  if (toastEl) toastEl.hidden = true // importCsv가 띄운 알림은 아래 요약으로 갈음한다
  const got = [R.pages ? tt('페이지 {n}개', { n: R.pages }) : '', R.dbs ? tt('데이터베이스 {n}개({rows})', { n: R.dbs, rows: tt('행 {n}개', { n: R.rows }) }) : '',
    R.images ? tt('이미지 {n}개', { n: R.images }) : '', R.files ? tt('첨부 파일 {n}개', { n: R.files }) : ''].filter(Boolean)
  const any = got.length > 0
  await modal({ title: any ? tt('가져오기 완료') : tt('가져온 것이 없습니다'), body: h('div', null,
    h('p', null, any ? tt('{items}를 가져왔습니다. 실행 취소(Ctrl+Z) 한 번으로 되돌릴 수 있습니다.', { items: got.join(' · ') }) : tt('가져올 수 있는 페이지를 찾지 못했습니다.')),
    R.skipped.length ? h('details', { class: 'x-skip', open: R.skipped.length <= 8 }, h('summary', null, tt('건너뛴 항목 {n}개', { n: R.skipped.length })),
      h('ul', null, R.skipped.slice(0, 300).map((s) => h('li', null, s)))) : null) })
  return { pages: R.pages, databases: R.dbs, rows: R.rows, images: R.images, files: R.files, obsidian: o.obsidian, skipped: R.skipped }
}
function openImportDialog() {
  const saved = lsGet(IMPORT_KEY, {}), cur = curPage()
  const where = h('select', null, h('option', { value: '' }, tt('최상위 페이지로')), cur && !cur.db ? h('option', { value: cur.id }, tt('“{title}”의 하위 페이지로', { title: cur.title || tt('제목 없음') })) : null)
  const fm = h('input', { type: 'checkbox' })
  fm.checked = !!saved.frontmatter
  const body = h('div', { class: 'x-form' },
    h('ul', { class: 'x-note' },
      h('li', null, tt('Markdown · 텍스트 (.md .markdown .txt) — 여러 개를 한꺼번에 고를 수 있습니다')),
      h('li', null, tt('노션 내보내기 zip (“Markdown 및 CSV” 또는 “HTML”) — 하위 페이지·이미지·데이터베이스까지')),
      h('li', null, tt('노션 API — zip 없이 통합 시크릿으로 바로 (아래 “노션에서…”). 속성 유형·관계형·아이콘·커버까지')),
      h('li', null, tt('옵시디언 볼트 — 볼트 폴더(“폴더 선택…”)나 그 zip. [[위키링크]]·첨부·콜아웃·폴더 노트까지')),
      h('li', null, tt('offidia 문서 (.html · JSON) — 페이지를 이 문서에 합칩니다')),
      h('li', null, tt('CSV — 새 데이터베이스로')),
      h('li', null, tt('Word (.docx) — 제목·목록·표·서식·링크·그림')),
      h('li', null, tt('Evernote 내보내기 (.enex) — 노트마다 페이지 하나, 할 일·그림까지'))),
    h('label', { class: 'x-row' }, h('span', null, tt('넣을 곳')), where),
    h('label', { class: 'x-row' }, h('span', null, tt('프런트매터(--- … ---)를 코드 블록으로 보존')), fm),
    h('p', { class: 'x-note' }, tt('편집 모드에서는 파일이나 폴더를 이 창에 끌어다 놓아도 가져옵니다.')))
  const pick = (dir) => {
    const opt = { parent: where.value || null, frontmatter: fm.checked }
    lsSet(IMPORT_KEY, { frontmatter: fm.checked })
    const input = h('input', { type: 'file', style: 'display:none', ...(dir ? { webkitdirectory: '' } : { accept: IMPORT_ACCEPT, multiple: true }) })
    input.addEventListener('change', () => { const list = Array.from(input.files || []); input.remove(); importFiles(list, opt) })
    document.body.append(input)
    input.click() // 클릭(사용자 제스처) 안에서
    return true
  }
  modal({ title: tt('가져오기'), body, actions: [{ label: tt('취소') }, { label: tt('노션에서…'), run: () => { void notionImportFlow({ parent: where.value || null }); return true } },
    { label: tt('폴더 선택…'), run: () => pick(true) }, { label: tt('파일 선택…'), primary: true, run: () => pick(false) }] })
}
/** 끌어다 놓은 폴더(FileSystemDirectoryEntry)들 → 경로(relPath)를 단 File 목록. 점으로 시작하는 폴더는 열지 않는다(.obsidian이 있었는지만 센다) */
async function importDirFiles(roots) {
  const out = []
  let vault = false
  const read = (dir) => new Promise((ok) => {
    const r = dir.createReader(), all = []
    const step = () => r.readEntries((list) => { if (!list.length) ok(all); else { all.push(...list); step() } }, () => ok(all)) // 한 번에 100개씩 준다
    step()
  })
  const walk = async (en, path) => {
    if (en.isFile) {
      const f = await new Promise((ok) => en.file(ok, () => ok(null)))
      if (f) { f.relPath = path; out.push(f) }
      return
    }
    if (en.name.startsWith('.')) { if (en.name === '.obsidian') vault = true; return }
    for (const c of await read(en)) await walk(c, path + '/' + c.name)
  }
  for (const en of roots) await walk(en, en.name)
  return { files: out, vault }
}
/** 창에 끌어다 놓은 파일 중 가져올 수 있는 것이 있으면 가져온다(이미지만 있으면 기존처럼 블록으로 넣는다). */
function importDrop(e) {
  const files = Array.from(e.dataTransfer.files || [])
  // 폴더(옵시디언 볼트 · Markdown 폴더): 항목은 drop 처리 중에 동기로 받아 두어야 한다
  const dirs = Array.from(e.dataTransfer.items || []).map((it) => (it.kind === 'file' && it.webkitGetAsEntry ? it.webkitGetAsEntry() : null)).filter((en) => en && en.isDirectory)
  if (dirs.length) {
    if (S.mode !== 'edit') { toast(tt('가져오려면 편집 모드로 바꾸세요')); return true }
    importDirFiles(dirs).then(({ files: list, vault }) => {
      if (!list.length) { toast(tt('폴더에 가져올 파일이 없습니다')); return }
      importFiles(list, { frontmatter: !!lsGet(IMPORT_KEY, {}).frontmatter, obsidian: vault })
    })
    return true
  }
  if (!files.some((f) => IMPORT_KINDS.test(extOf(f.name)))) return false
  if (S.mode !== 'edit') { toast(tt('가져오려면 편집 모드로 바꾸세요')); return true }
  importFiles(files, { frontmatter: !!lsGet(IMPORT_KEY, {}).frontmatter })
  return true
}

