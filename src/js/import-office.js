// ---- 가져오기: Word(.docx) · Evernote(.enex) ------------------------------------------
// 두 형식 모두 HTML 페이지로 바꿔 가져오기 묶음에 넣는다. 그 뒤는 보통 HTML 가져오기와 같다(htmlToBlocks → 블록, data: 그림 → 자산).
// - Word: 제목 1~3(+제목·부제목 스타일), 글머리·번호 목록(수준별 중첩), 인용, 코드(고정폭 스타일), 표(머리글 행),
//         굵게·기울임·밑줄·취소선·형광펜·고정폭, 링크(하이퍼링크·HYPERLINK 필드), 그림(PNG·JPEG·GIF·WebP·SVG·BMP).
// - Evernote: 노트 하나 = 페이지 하나. 노트가 여럿이면 내보내기 파일 이름의 페이지 아래에 모은다.
//             할 일 상자(en-todo) → 할 일, 첨부 그림(en-media, 해시 = MD5) → 그림, 코드 블록 → 코드. 그림이 아닌 첨부와 암호화된 내용은 건너뛴다.
async function officeEntries(name, u8, R) {
  const ext = extOf(name), stem = stemOf(str(name).split(/[\\/]/).pop()) || tt('가져온 문서')
  if (ext === 'docx') { const html = await docxToHtml(u8, R, name); return [{ name: stem + '.html', bytes: async () => utf8(html) }] }
  if (ext === 'enex') return enexEntries(stem, decodeText(u8), R)
  return []
}
const OX = {
  kids: (el, local) => Array.from(el ? el.children : []).filter((c) => !local || c.localName === local),
  kid: (el, local) => Array.from(el ? el.children : []).find((c) => c.localName === local) || null,
  attr: (el, local) => { if (!el) return null; for (const a of el.attributes) if (a.localName === local) return a.value; return null },
  all: (root, local) => Array.from(root.getElementsByTagNameNS('*', local)),
  xml: (t) => new DOMParser().parseFromString(t, 'application/xml'),
  on: (el) => { if (!el) return false; const v = OX.attr(el, 'val'); return v == null || !/^(0|false|off|none)$/i.test(v) },
}
const OFFICE_IMG = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', bmp: 'image/bmp' }
const bytesToDataUrl = (u8, type) => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => rej(fr.error); fr.readAsDataURL(new Blob([u8], { type })) })
const MONO_FONT = /consolas|courier|mono|menlo|d2coding|lucida console|source code/i

async function docxToHtml(u8, R, fname) {
  const files = new Map(zipRead(u8).map((e) => [e.name.replace(/\\/g, '/').replace(/^\//, ''), e]))
  const text = async (n) => { const e = files.get(n); return e ? new TextDecoder().decode(await e.bytes()) : '' }
  const main = await text('word/document.xml')
  if (!main) throw new Error(tt('Word 문서(.docx)가 아닙니다'))
  const doc = OX.xml(main)
  const rels = new Map()
  const relText = await text('word/_rels/document.xml.rels')
  if (relText) for (const r of OX.all(OX.xml(relText), 'Relationship')) rels.set(r.getAttribute('Id'), { target: r.getAttribute('Target') || '', external: r.getAttribute('TargetMode') === 'External' })
  const styles = new Map()
  const stText = await text('word/styles.xml')
  if (stText) for (const s of OX.all(OX.xml(stText), 'style')) { const n = OX.kid(s, 'name'); styles.set(OX.attr(s, 'styleId'), str(n ? OX.attr(n, 'val') : OX.attr(s, 'styleId')).toLowerCase()) }
  const nums = new Map(), abstracts = new Map()
  const nText = await text('word/numbering.xml')
  if (nText) {
    const nd = OX.xml(nText)
    for (const a of OX.all(nd, 'abstractNum')) { const lv = new Map(); for (const l of OX.kids(a, 'lvl')) { const f = OX.kid(l, 'numFmt'); lv.set(OX.attr(l, 'ilvl') || '0', f ? OX.attr(f, 'val') : 'bullet') } abstracts.set(OX.attr(a, 'abstractNumId'), lv) }
    for (const n of OX.all(nd, 'num')) { const a = OX.kid(n, 'abstractNumId'); if (a) nums.set(OX.attr(n, 'numId'), OX.attr(a, 'val')) }
  }
  let title = ''
  const core = await text('docProps/core.xml')
  if (core) { const t = OX.all(OX.xml(core), 'title')[0]; if (t) title = t.textContent.replace(/\s+/g, ' ').trim() }
  const imgs = new Map()
  const imageHtml = async (rid) => {
    const rel = rels.get(rid)
    if (!rel || rel.external) return ''
    if (imgs.has(rid)) return imgs.get(rid)
    const path = importPath('word', rel.target.replace(/^\//, '../'))
    const type = OFFICE_IMG[extOf(path)]
    let out = ''
    if (!type) R.skipped.push(tt('{file}: {path} — 화면에 보일 수 없는 그림 형식', { file: fname, path: path.split('/').pop() }))
    else { const e = files.get(path); if (e) { try { out = `<img src="${await bytesToDataUrl(await e.bytes(), type)}">` } catch { R.skipped.push(tt('{file}: {path} — 그림을 읽지 못했습니다', { file: fname, path })) } } }
    imgs.set(rid, out)
    return out
  }
  // 글 조각(run)들 → 인라인 HTML. 필드(HYPERLINK)는 문단 안에서 상태를 이어 간다.
  const inline = async (container, st, pics) => {
    let html = ''
    for (const el of OX.kids(container)) {
      const ln = el.localName
      if (ln === 'r') html += await run(el, st, pics)
      else if (ln === 'hyperlink') {
        const rel = rels.get(OX.attr(el, 'id'))
        const inner = await inline(el, st, pics)
        const href = rel && rel.external ? safeHref(rel.target) : ''
        html += href && inner ? `<a href="${escapeHtml(href)}">${inner}</a>` : inner
      } else if (ln === 'fldSimple') {
        const m = /HYPERLINK\s+"([^"]+)"/i.exec(OX.attr(el, 'instr') || ''), inner = await inline(el, st, pics), href = m ? safeHref(m[1]) : ''
        html += href && inner ? `<a href="${escapeHtml(href)}">${inner}</a>` : inner
      } else if (ln === 'sdt') html += await inline(OX.kid(el, 'sdtContent'), st, pics)
      else if (['ins', 'smartTag', 'customXml', 'sdtContent', 'moveTo'].includes(ln)) html += await inline(el, st, pics)
    }
    return html
  }
  const run = async (r, st, pics) => {
    const pr = OX.kid(r, 'rPr')
    let t = ''
    for (const c of OX.kids(r)) {
      const ln = c.localName
      if (ln === 'fldChar') {
        const k = OX.attr(c, 'fldCharType')
        if (k === 'begin') st.field = { instr: '', phase: 'instr', href: '' }
        else if (k === 'separate' && st.field) { st.field.phase = 'result'; const m = /HYPERLINK\s+"([^"]+)"/i.exec(st.field.instr); st.field.href = m ? safeHref(m[1]) : '' }
        else if (k === 'end') st.field = null
      } else if (ln === 'instrText') { if (st.field) st.field.instr += c.textContent }
      else if (st.field && st.field.phase === 'instr') continue
      else if (ln === 't') t += escapeHtml(c.textContent)
      else if (ln === 'tab') t += st.code ? '\t' : ' '
      else if (ln === 'br') { if (OX.attr(c, 'type') !== 'page' && OX.attr(c, 'type') !== 'column') t += st.code ? '\n' : '<br>' }
      else if (ln === 'cr') t += st.code ? '\n' : '<br>'
      else if (ln === 'noBreakHyphen' || ln === 'softHyphen') t += ln === 'noBreakHyphen' ? '-' : ''
      else if (ln === 'drawing' || ln === 'pict' || ln === 'object') {
        for (const b of [...OX.all(c, 'blip'), ...OX.all(c, 'imagedata')]) { const id = OX.attr(b, 'embed') || OX.attr(b, 'id'); if (id) pics.push(await imageHtml(id)) }
      }
    }
    if (!t || st.code) return st.code ? t : ''
    const fonts = pr && OX.kid(pr, 'rFonts')
    if (fonts && MONO_FONT.test([OX.attr(fonts, 'ascii'), OX.attr(fonts, 'hAnsi')].join(' '))) t = `<code>${t}</code>`
    if (pr) {
      const hl = OX.kid(pr, 'highlight'), sh = OX.kid(pr, 'shd')
      if ((hl && OX.attr(hl, 'val') !== 'none') || (sh && /^(yellow|ffff00)$/i.test(OX.attr(sh, 'fill') || ''))) t = `<mark>${t}</mark>`
      if (OX.on(OX.kid(pr, 'strike')) || OX.on(OX.kid(pr, 'dstrike'))) t = `<s>${t}</s>`
      const u = OX.kid(pr, 'u')
      if (u && OX.attr(u, 'val') !== 'none') t = `<u>${t}</u>`
      if (OX.on(OX.kid(pr, 'i'))) t = `<i>${t}</i>`
      if (OX.on(OX.kid(pr, 'b'))) t = `<b>${t}</b>`
    }
    if (st.field && st.field.phase === 'result' && st.field.href) t = `<a href="${escapeHtml(st.field.href)}">${t}</a>`
    return t
  }
  const out = []
  const lists = [] // 열린 목록 태그(수준마다 하나)
  const closeLists = (n = 0) => { while (lists.length > n) out.push('</li></' + lists.pop() + '>') }
  let pre = null // 이어지는 코드 문단
  const flushPre = () => { if (pre) { out.push('<pre><code>' + pre.join('\n') + '</code></pre>'); pre = null } }
  const styleOf = (p) => { const pr = OX.kid(p, 'pPr'), ps = pr && OX.kid(pr, 'pStyle'); const id = ps ? OX.attr(ps, 'val') : ''; return styles.get(id) || str(id).toLowerCase() }
  const para = async (p) => {
    const sname = styleOf(p), pr = OX.kid(p, 'pPr')
    const isCode = /^(html preformatted|source code|code|plain text|macro text)/.test(sname)
    const pics = [], st = { field: null, code: isCode }
    const inner = (await inline(p, st, pics)).replace(/^(<br>)+|(<br>)+$/g, '')
    if (isCode) { closeLists(); (pre || (pre = [])).push(inner); return }
    flushPre()
    const numPr = pr && OX.kid(pr, 'numPr')
    const numId = numPr ? OX.attr(OX.kid(numPr, 'numId'), 'val') : null
    let listTag = null, lvl = 0
    if (numId && numId !== '0') {
      lvl = Math.min(8, parseInt(OX.attr(OX.kid(numPr, 'ilvl'), 'val') || '0', 10) || 0)
      const fmt = (abstracts.get(nums.get(numId)) || new Map()).get(String(lvl)) || 'bullet'
      listTag = fmt === 'bullet' || fmt === 'none' ? 'ul' : 'ol'
    } else if (/^list (bullet|number)/.test(sname)) { listTag = sname.startsWith('list bullet') ? 'ul' : 'ol'; lvl = Math.max(0, (parseInt(sname.replace(/\D+/g, ''), 10) || 1) - 1) }
    if (listTag && (inner || pics.length)) {
      while (lists.length > lvl + 1) out.push('</li></' + lists.pop() + '>')
      if (lists.length === lvl + 1) { if (lists[lvl] !== listTag) { out.push('</li></' + lists.pop() + '>') } else out.push('</li>') }
      while (lists.length < lvl + 1) { out.push('<' + listTag + '>'); lists.push(listTag) }
      out.push('<li>' + inner + pics.join(''))
      return
    }
    closeLists()
    const hm = /^heading ([1-9])/.exec(sname)
    if (!inner && !pics.length) return // 빈 문단(간격)은 버린다
    if (inner) {
      if (sname === 'title') { if (!title) title = htmlToText(inner).trim(); out.push(`<h1>${inner}</h1>`) }
      else if (sname === 'subtitle') out.push(`<h2>${inner}</h2>`)
      else if (hm) out.push(`<h${Math.min(3, +hm[1])}>${inner}</h${Math.min(3, +hm[1])}>`)
      else if (/quote/.test(sname)) out.push(`<blockquote>${inner}</blockquote>`)
      else out.push(`<p>${inner}</p>`)
    }
    for (const img of pics) if (img) out.push(`<figure>${img}</figure>`)
  }
  const cellHtml = async (tc) => {
    const parts = []
    for (const el of OX.kids(tc)) {
      if (el.localName === 'p') { const s = await inline(el, { field: null }, []); if (s) parts.push(s) }
      else if (el.localName === 'tbl') parts.push(escapeHtml(el.textContent.replace(/\s+/g, ' ').trim()))
    }
    return parts.join('<br>')
  }
  const table = async (tbl) => {
    let html = '<table>'
    for (const [i, tr] of OX.kids(tbl, 'tr').entries()) {
      const trPr = OX.kid(tr, 'trPr'), head = (trPr && OX.kid(trPr, 'tblHeader')) || false
      html += '<tr>'
      for (const tc of OX.kids(tr, 'tc')) {
        const tag = head && OX.on(head) ? 'th' : 'td'
        html += `<${tag}>${await cellHtml(tc)}</${tag}>`
      }
      html += '</tr>'
      if (i > 2000) break
    }
    out.push(html + '</table>')
  }
  const walk = async (el) => {
    for (const c of OX.kids(el)) {
      if (c.localName === 'p') await para(c)
      else if (c.localName === 'tbl') { closeLists(); flushPre(); await table(c) }
      else if (c.localName === 'sdt') await walk(OX.kid(c, 'sdtContent'))
      else if (['customXml', 'ins', 'moveTo'].includes(c.localName)) await walk(c)
    }
  }
  const body = OX.all(doc, 'body')[0]
  if (!body) throw new Error(tt('Word 문서의 본문을 찾지 못했습니다'))
  await walk(body)
  closeLists(); flushPre()
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title></head><body>${out.join('\n')}</body></html>`
}

// ---- Evernote ----
function enexEntries(stem, text, R) {
  const x = OX.xml(text)
  if (x.getElementsByTagName('parsererror').length) throw new Error(tt('Evernote 내보내기(.enex) 파일을 읽지 못했습니다'))
  const notes = Array.from(x.getElementsByTagName('note'))
  if (!notes.length) throw new Error(tt('노트가 없는 Evernote 내보내기 파일입니다'))
  const tagText = (el, name) => { const t = el.getElementsByTagName(name)[0]; return t ? t.textContent : '' }
  const out = [], used = new Map()
  const many = notes.length > 1
  if (many) out.push({ name: stem + '.html', bytes: async () => utf8(`<!DOCTYPE html><html><head><title>${escapeHtml(stem)}</title></head><body></body></html>`) })
  for (const n of notes) {
    const title = tagText(n, 'title').replace(/\s+/g, ' ').trim() || tt('제목 없음')
    const res = new Map()
    for (const r of Array.from(n.getElementsByTagName('resource'))) {
      const dataEl = r.getElementsByTagName('data')[0]
      if (!dataEl) continue
      const b64 = dataEl.textContent.replace(/\s+/g, '')
      let bytes
      try { bytes = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0)) } catch { continue }
      res.set(md5hex(bytes), { mime: tagText(r, 'mime').trim() || 'application/octet-stream', b64, name: tagText(r, 'file-name').trim() })
    }
    const html = enmlToHtml(tagText(n, 'content'), res, R, title)
    let fn = title.replace(/[\\/:*?"<>|]+/g, '_').slice(0, 80) || tt('노트')
    const k = (used.get(fn) || 0) + 1
    used.set(fn, k)
    if (k > 1) fn += ` (${k})`
    out.push({ name: (many ? stem + '/' : '') + fn + '.html', bytes: async () => utf8(html) })
  }
  return out
}
function enmlToHtml(content, res, R, title) {
  // ENML은 XHTML이라 <en-todo/>처럼 스스로 닫는다. HTML로 읽으면 그 표기가 무시되어 뒤의 글이 안으로 들어가므로 먼저 펼친다.
  const VOID = /^(br|hr|img|input|col|area|wbr|meta|link|source|embed|param|track)$/i
  const src = str(content).replace(/<\?xml[^>]*\?>/i, '').replace(/<!DOCTYPE[^>]*>/i, '')
    .replace(/<([a-z][\w-]*)((?:\s[^<>]*?)?)\s*\/>/gi, (m, tag, at) => (VOID.test(tag) ? m : `<${tag}${at}></${tag}>`))
  const d = new DOMParser().parseFromString(src, 'text/html')
  const root = d.querySelector('en-note') || d.body
  for (const m of Array.from(root.querySelectorAll('en-media'))) {
    const r = res.get(str(m.getAttribute('hash')).toLowerCase())
    let rep
    if (r && /^image\//i.test(r.mime)) { rep = d.createElement('img'); rep.setAttribute('src', `data:${r.mime};base64,${r.b64}`) }
    else {
      rep = d.createElement('span')
      rep.textContent = `📎 ${(r && r.name) || tt('첨부 파일')}`
      R.skipped.push(tt('{title}: {name} — 그림이 아닌 첨부는 가져오지 않습니다', { title, name: (r && r.name) || m.getAttribute('type') || tt('첨부') }))
    }
    m.replaceWith(rep)
  }
  for (const c of Array.from(root.querySelectorAll('en-crypt'))) { const s = d.createElement('em'); s.textContent = tt('🔒 암호화된 내용(가져오지 않음)'); c.replaceWith(s) }
  // 코드 블록: <div style="-en-codeblock:true"><div>줄</div>…</div>
  for (const cb of Array.from(root.querySelectorAll('div[style*="-en-codeblock"]'))) {
    const lines = cb.querySelector('div') ? Array.from(cb.children).map((x) => x.textContent) : cb.innerText.split('\n')
    const pre = d.createElement('pre'), code = d.createElement('code')
    code.textContent = lines.join('\n')
    pre.append(code)
    cb.replaceWith(pre)
  }
  // 할 일: 블록 안의 en-todo마다 그 뒤의 글을 체크 상자 목록 항목으로
  for (const blk of Array.from(root.querySelectorAll('div,p,li')).filter((b) => Array.from(b.childNodes).some((c) => c.nodeName === 'EN-TODO'))) {
    const nodes = Array.from(blk.childNodes)
    const head = [], items = []
    for (const c of nodes) {
      if (c.nodeName === 'EN-TODO') items.push({ checked: c.getAttribute('checked') === 'true', kids: [] })
      else if (items.length) { if (!(c.nodeName === 'BR')) items[items.length - 1].kids.push(c) }
      else head.push(c)
    }
    const ul = d.createElement('ul')
    for (const it of items) {
      const li = d.createElement('li'), box = d.createElement('input')
      box.setAttribute('type', 'checkbox')
      if (it.checked) box.setAttribute('checked', '')
      li.append(box, ...it.kids)
      ul.append(li)
    }
    if (blk.tagName === 'LI') { blk.replaceChildren(...head); blk.after(...ul.children) }
    else {
      const frag = d.createDocumentFragment()
      if (head.some((c) => c.textContent.trim() || c.nodeName === 'IMG')) { const p = d.createElement('div'); p.append(...head); frag.append(p) }
      frag.append(ul)
      blk.replaceWith(frag)
    }
  }
  // 다른 en-* 태그는 내용만 남긴다
  for (const el of Array.from(root.querySelectorAll('*')).filter((e) => /^EN-/.test(e.tagName))) el.replaceWith(...el.childNodes)
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title></head><body>${root.innerHTML}</body></html>`
}
/** MD5(Evernote가 첨부를 가리키는 해시). 작은 첨부 확인용이라 속도보다 단순함을 고른다. */
let MD5_K = null
function md5hex(u8) {
  if (!MD5_K) { MD5_K = new Uint32Array(64); for (let i = 0; i < 64; i++) MD5_K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) >>> 0 }
  const S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21]
  const len = u8.length, nBlocks = ((len + 8) >>> 6) + 1, w = new Uint32Array(nBlocks * 16)
  for (let i = 0; i < len; i++) w[i >>> 2] |= u8[i] << ((i & 3) * 8)
  w[len >>> 2] |= 0x80 << ((len & 3) * 8)
  w[nBlocks * 16 - 2] = (len * 8) >>> 0
  w[nBlocks * 16 - 1] = Math.floor(len / 0x20000000) >>> 0
  let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476
  for (let o = 0; o < w.length; o += 16) {
    let A = a0, B = b0, C = c0, D = d0
    for (let i = 0; i < 64; i++) {
      let F, g
      if (i < 16) { F = (B & C) | (~B & D); g = i } else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) & 15 }
      else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) & 15 } else { F = C ^ (B | ~D); g = (7 * i) & 15 }
      F = (F + A + MD5_K[i] + w[o + g]) >>> 0
      A = D; D = C; C = B
      const s = S[(i >>> 4) * 4 + (i & 3)]
      B = (B + ((F << s) | (F >>> (32 - s)))) >>> 0
    }
    a0 = (a0 + A) >>> 0; b0 = (b0 + B) >>> 0; c0 = (c0 + C) >>> 0; d0 = (d0 + D) >>> 0
  }
  const hex = (x) => [0, 8, 16, 24].map((s) => ((x >>> s) & 255).toString(16).padStart(2, '0')).join('')
  return hex(a0) + hex(b0) + hex(c0) + hex(d0)
}
