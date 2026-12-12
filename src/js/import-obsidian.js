// ---- 옵시디언 볼트 가져오기 (import.js의 Markdown 가져오기에 얹는다) -----------------------------------
// 볼트 = .obsidian/ 폴더가 있는 폴더(또는 그 zip). 노트 이름이 곧 제목이고, [[위키링크]]는 경로가 아니라 이름으로 찾는다(import.js의 linkNode).
// Markdown 파일이면 볼트가 아니어도 아래 문법을 읽는다(옵시디언 · GitHub 알림 문법은 다른 Markdown과 겹치지 않는다):
//   [[노트]] · [[노트|별칭]] · [[노트#제목]] → 페이지 멘션(가져온 노트) 또는 글자, [[#제목]] → 글자
//   ![[그림.png|300]] → 그림(너비), ![[문서.pdf]] · 오디오 · 동영상 · 그 밖의 첨부 → 파일 블록, ![[노트]] → 그 노트로 가는 줄
//   > [!note] 제목 → 콜아웃(옵시디언과 같은 선 아이콘 · 색, 안의 글은 들여쓴 자식), ==강조== → 형광펜, %%주석%% · ^블록id → 뺀다
// 첨부는 경로(노트 기준 · 볼트 기준)로 먼저 찾고, 없으면 파일 이름으로 찾는다(같은 이름이 여럿이면 노트와 가까운 것).

/** 콜아웃 종류 → 선 아이콘 · 색(옵시디언의 기본 콜아웃과 같은 아이콘. 청록은 offidia 색에 없어 파랑 · 초록으로) */
const OBS_CALLOUT = (() => {
  const t = {}
  const set = (names, icon, color) => { for (const n of names.split(' ')) t[n] = { icon, color } }
  set('note', 'pencil', 'blue')
  set('abstract summary tldr', 'clipboard-list', 'blue')
  set('info', 'info', 'blue')
  set('todo', 'circle-check', 'blue')
  set('tip hint important', 'flame', 'green')
  set('success check done', 'check', 'green')
  set('question help faq', 'circle-question-mark', 'yellow')
  set('warning caution attention', 'triangle-exclamation-point', 'orange')
  set('failure fail missing', 'x', 'red')
  set('danger error', 'zap', 'red')
  set('bug', 'bug', 'red')
  set('example', 'list', 'purple')
  set('quote cite', 'quote', 'gray')
  return t
})()
const OBS_MIME = { pdf: 'application/pdf', mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', ogg: 'audio/ogg', flac: 'audio/flac', '3gp': 'audio/3gpp',
  mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', mkv: 'video/x-matroska', ogv: 'video/ogg' }
const OBS_FILE_MAX = 20 * 1024 * 1024 // 이보다 큰 첨부는 담지 않는다(문서 파일이 너무 커진다)
/** 첨부 확장자 → 블록 종류 */
const obsMediaType = (ext) => (ext === 'pdf' ? 'pdf' : /^(mp3|wav|m4a|ogg|flac|3gp)$/.test(ext) ? 'audio' : /^(mp4|m4v|webm|mov|mkv|ogv)$/.test(ext) ? 'video' : 'file')
const obsEncPath = (p) => p.split('/').map(encodeURIComponent).join('/')
const obsMdEsc = (s) => str(s).replace(/([\\[\]*_`~])/g, '\\$1')
/** [[대상#조각|별칭]]의 안쪽 → { path, frag, alias }. 표 안에서는 | 앞에 \를 붙인다 */
function obsTarget(inner) {
  const bar = inner.search(/\\?\|/)
  const head = bar < 0 ? inner : inner.slice(0, bar), alias = bar < 0 ? '' : inner.slice(bar).replace(/^\\?\|/, '').trim()
  const hash = head.indexOf('#')
  return { path: (hash < 0 ? head : head.slice(0, hash)).trim(), frag: hash < 0 ? '' : head.slice(hash + 1).replace(/^\^/, '').trim(), alias }
}
/** 위키링크 하나 → Markdown 링크(노트) 또는 글자 */
function obsLink(inner) {
  const t = obsTarget(inner)
  const name = t.path.split('/').pop().replace(/\.md$/i, '')
  const label = t.alias || (t.path ? name + (t.frag ? ' › ' + t.frag : '') : t.frag)
  if (!t.path) return obsMdEsc(label) // [[#제목]]: 이 노트 안의 제목 — offidia에는 갈 곳이 없다
  const ext = extOf(t.path)
  if (ext && ext !== 'md') return obsMdEsc(label) // 첨부 파일로 가는 링크: 글자만
  return `[${obsMdEsc(label)}](./${obsEncPath(ext ? t.path : t.path + '.md')})`
}
/** 첨부 임베드인가(노트 · 캔버스가 아닌 ![[파일]]) */
const obsIsFileEmbed = (inner) => { const ext = extOf(obsTarget(inner).path); return !!ext && !/^(md|canvas|base)$/.test(ext) }
/** 코드가 아닌 글 조각: 위키링크 · 임베드(노트) · 형광펜 */
function obsInline(s) {
  return s.split(/(`+[^`]*?`+)/).map((part, i) => (i % 2 ? part : part
    .replace(/(!?)\[\[([^[\]\n]+?)\]\]/g, (m0, bang, inner) => (bang && obsIsFileEmbed(inner) ? m0 : obsLink(inner)))
    .replace(/(?<![=\\])==(?=[^\s=])([^\n]*?[^\s=\\])==(?!=)/g, '<mark>$1</mark>'))).join('')
}
/** Markdown 글(프런트매터 뒤) → 옵시디언 문법을 보통 Markdown으로 고친 글. 코드 블록 안은 그대로 둔다.
 *  vault: 볼트에서 왔을 때만 %%주석%% · ^블록id를 뺀다(다른 Markdown에서는 "50%%" · "x ^2" 같은 글일 수 있다) */
function obsidianPre(text, vault = false) {
  const out = []
  let fence = null, comment = false
  for (const line of str(text).split('\n')) {
    const f = line.match(/^\s*(`{3,}|~{3,})/)
    if (fence) { out.push(line); if (f && f[1][0] === fence[0] && f[1].length >= fence.length && /^\s*[`~]+\s*$/.test(line)) fence = null; continue }
    if (f && !comment) { fence = f[1]; out.push(line); continue }
    // %%주석%%: 한 줄 안에도, 여러 줄에 걸쳐서도
    let s = '', rest = vault ? line : ''
    if (!vault) s = line
    while (rest) {
      const k = rest.indexOf('%%')
      if (comment) { if (k < 0) break; comment = false; rest = rest.slice(k + 2); if (!s || /\s$/.test(s)) rest = rest.replace(/^[ \t]+/, ''); continue }
      if (k < 0) { s += rest; break }
      s += rest.slice(0, k); comment = true; rest = rest.slice(k + 2)
    }
    if (line.trim() && !s.trim()) continue // 주석뿐인 줄
    if (vault) {
      s = s.replace(/\s\^[A-Za-z0-9-]+\s*$/, '') // 줄 끝 블록 id
      if (/^\s*\^[A-Za-z0-9-]+\s*$/.test(s)) continue
    }
    // 글 사이의 첨부 임베드는 제 줄로 뺀다(그림 · 파일은 블록이다). 인용 · 콜아웃 안이면 그 표시(>)를 이어 붙인다
    const pm = s.match(/^(\s*(?:>\s?)*)(.*)$/), q = pm[1], body = pm[2]
    // 한 줄짜리 노트 임베드(![[노트]])는 옵시디언에서 블록이다: 앞뒤 줄과 다른 문단이 되게 빈 줄로 띄운다
    const ne = body.match(/^!\[\[([^[\]\n]+)\]\]\s*$/)
    // 베이스 임베드(![[X.base]] · ![[X.base#보기]])는 그대로 둔다: obsidianSpecial이 자리를 표시하고, 베이스를 다 읽은 뒤 데이터베이스 블록이 된다
    if (ne && !obsIsFileEmbed(ne[1])) { out.push(q.trimEnd(), q + (vault && extOf(obsTarget(ne[1]).path) === 'base' ? `![[${ne[1]}]]` : obsLink(ne[1])), q.trimEnd()); continue }
    if (body.trimStart().startsWith('|')) { // 표의 줄: 나누면 표가 깨진다 — 칸 안의 첨부는 파일 이름으로
      out.push(obsInline(s.replace(/!\[\[([^[\]\n]+)\]\]/g, (m0, inner) => (obsIsFileEmbed(inner) ? obsMdEsc(obsTarget(inner).path.split('/').pop()) : m0))))
      continue
    }
    if (/!\[\[[^[\]\n]+\]\]/.test(body) && !/^(?:[-*+]\s+)?!\[\[[^[\]\n]+\]\]\s*$/.test(body)) {
      const parts = body.split(/(!\[\[[^[\]\n]+\]\])/)
      if (parts.some((x, i) => i % 2 && obsIsFileEmbed(x.slice(3, -2)))) {
        let buf = ''
        for (let i = 0; i < parts.length; i++) {
          if (i % 2 && obsIsFileEmbed(parts[i].slice(3, -2))) { if (buf.trim()) out.push(q + obsInline(buf.trim())); out.push(q + parts[i]); buf = '' } else buf += parts[i]
        }
        if (buf.trim()) out.push(q + obsInline(buf.trim()))
        continue
      }
    }
    out.push(obsInline(s))
  }
  return out.join('\n')
}
/** mdToBlocks의 opt.special: 콜아웃(> [!종류] 제목 …) · 한 줄짜리 첨부 임베드 → 블록. ctx: { nd, o } */
function obsidianSpecial(lines, i, opt, ctx) {
  const line = lines[i].trim()
  let m = line.match(/^(?:[-*+]\s+)?!\[\[([^[\]\n]+)\]\]$/)
  if (m && obsIsFileEmbed(m[1])) return { blocks: obsEmbed(m[1], ctx), last: i }
  if (m && ctx.o.obsidian && extOf(obsTarget(m[1]).path) === 'base') {
    const t = obsTarget(m[1]), b = newBlock('p', { html: escapeHtml('🗃️ ' + (t.alias || t.path.split('/').pop() + (t.frag ? ' › ' + t.frag : ''))) })
    b._obsEmbed = { path: t.path, view: t.frag }
    return { blocks: [b], last: i }
  }
  m = line.match(/^>\s*\[!([\w-]+)\]([+-]?)[ \t]*(.*)$/)
  if (!m) return null
  const inner = []
  let j = i + 1
  for (; j < lines.length && /^\s*>/.test(lines[j]); j++) inner.push(lines[j].replace(/^\s*>\s?/, ''))
  const kind = m[1].toLowerCase(), def = OBS_CALLOUT[kind] || OBS_CALLOUT.note
  const kids = mdToBlocks(inner.join('\n'), opt)
  let html = m[3].trim() ? '<b>' + mdInline(m[3].trim(), true) + '</b>' : ''
  if (!html) { // 제목이 없으면 첫 문단이 콜아웃의 글, 그마저 없으면 종류 이름(옵시디언이 보여 주는 대로)
    const first = kids[0] && kids[0].type === 'p' && !indentOf(kids[0]) ? kids.shift() : null
    html = first ? first.html : escapeHtml(kind.charAt(0).toUpperCase() + kind.slice(1))
  }
  for (const k of kids) setIndent(k, indentOf(k) + 1)
  return { blocks: [newBlock('callout', { html, icon: 'icon:' + def.icon + ':' + def.color, color: def.color + '_bg' }), ...kids], last: j - 1 }
}
/** ![[첨부|옵션]] → 그림(옵션이 숫자면 너비) 또는 파일 · PDF · 오디오 · 동영상 블록. src는 아직 묶음 안의 경로(import.js가 자산으로 바꾼다) */
function obsEmbed(inner, ctx) {
  const t = obsTarget(inner), ext = extOf(t.path), { nd, o } = ctx
  const path = (o.findFile && o.findFile(nd.dir, t.path)) || importPath(nd.dir, t.path)
  const src = IMPORT_IMG + encodeURIComponent(path)
  if (IMG_EXT[ext]) {
    const w = t.alias.match(/^(\d+)(?:x\d+)?$/)
    return [newBlock('image', { src, caption: '', ...(w ? { width: Number(w[1]) } : {}) })]
  }
  return [newBlock(obsMediaType(ext), { src, name: t.path.split('/').pop() })]
}
/** 프런트매터의 aliases(별칭) 목록: [a, b] · 줄마다 "- a" · 글자 하나 */
function obsAliases(yaml) {
  const m = str(yaml).match(/^(?:aliases|alias)[ \t]*:[ \t]*(.*)$/m)
  if (!m) return []
  const unq = (s) => s.trim().replace(/^(["'])(.*)\1$/, '$2').trim()
  let list
  if (m[1].trim().startsWith('[')) list = m[1].trim().replace(/^\[|\]$/g, '').split(',')
  else if (m[1].trim()) list = [m[1]]
  else {
    list = []
    for (const ln of str(yaml).slice(m.index + m[0].length).split('\n').slice(1)) { const x = ln.match(/^\s*-\s+(.*)$/); if (!x) break; list.push(x[1]) }
  }
  return list.map(unq).filter(Boolean)
}
