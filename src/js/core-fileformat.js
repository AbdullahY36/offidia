// ---- 파일 형식: 문서 블록 찾기 / 텍스트 splice --------------------------------
// 정규식 대신 indexOf: 앞에 공백을 붙인 정확한 id 속성으로 찾아 data-id 같은 유사품과 헷갈리지 않는다.
const DOC_ATTR = ` id="${DOC_BLOCK_ID}"`
function locateDocBlock(html) {
  const at = html.indexOf(DOC_ATTR)
  if (at < 0) return null
  const start = html.indexOf('>', at + DOC_ATTR.length)
  if (start < 0) return null
  const end = html.indexOf(SCRIPT_CLOSE, start + 1)
  if (end < 0) return null
  return { start: start + 1, end }
}
/** HTML 문자열에서 문서 블록 본문. 블록이 비었으면 '', 블록이 아예 없으면 null. */
function extractDocBlock(html) {
  const l = locateDocBlock(html)
  return l ? html.slice(l.start, l.end).replace(/\r\n/g, '\n').trim() : null
}
/** 셸 텍스트의 문서 블록과 <title>만 바꾼다. 나머지 바이트(앱 코드)는 그대로. */
function spliceDoc(html, body, title) {
  const l = locateDocBlock(html)
  if (!l) throw new Error(tt('#{id} 블록을 찾을 수 없습니다', { id: DOC_BLOCK_ID }))
  let out = html.slice(0, l.start) + '\n' + body + '\n' + html.slice(l.end)
  const t0 = out.indexOf('<title>'), t1 = out.indexOf('</title>', t0)
  if (t0 >= 0 && t1 > t0 && t0 < l.start) out = out.slice(0, t0 + 7) + escapeHtml(title) + out.slice(t1)
  return out
}
/** 핸들 없이 저장할 때: 부팅 시 복제한 셸에 문서를 넣어 직렬화. */
function serializeFromPristine(doc) {
  const clone = PRISTINE.cloneNode(true)
  for (const el of clone.querySelectorAll('[data-transient]')) el.remove()
  const block = clone.getElementById(DOC_BLOCK_ID)
  block.textContent = '\n' + docText(doc) + '\n'
  const t = clone.querySelector('title'); if (t) t.textContent = doc.title
  return '<!DOCTYPE html>\n' + clone.documentElement.outerHTML + '\n'
}

// 문서 하나에 담을 수 있는 크기(문서 JSON의 글자 수). 저장할 때 문서는 앱(약 4MB)과 함께 문자열 하나가 되는데, 브라우저(V8)의 문자열은
// 536,870,888자를 넘을 수 없다. 넘으면 docText부터 RangeError로 실패해 저장하지 못한다. 앱과 여유를 남긴 값이고, 넘기 전에 나누기로 이끈다(doc-split.js).
// part: 나눠 만든 새 문서를 이만큼까지만 채운다(뒤에 더 쓸 자리). warn: 편집 중 이만큼이 되면 알린다
const DOC_LIMIT = { max: 470e6, part: 0.8, warn: 0.85 }
/** 문서 JSON 텍스트. 페이지 하나가 한 덩어리, 블록 하나가 한 줄 — 사람과 AI가 읽고 diff하기 쉽게. */
function docText(doc) {
  doc = syncStripped(doc) // 동기화 블록의 내용은 원본 한 곳에만 쓴다
  const { format: _f, version, pages, assets, ...rest } = doc
  const head = { format: FORMAT, version: version || 1, ...rest }
  const L = ['{']
  for (const [k, v] of Object.entries(head)) if (v !== undefined && !X_KEYS.includes(k)) L.push(`  ${JSON.stringify(k)}: ${JSON.stringify(v)},`)
  L.push('  "pages": [')
  pages.forEach((p, i) => {
    const { blocks, ...meta } = p
    L.push('    ' + JSON.stringify(meta).slice(0, -1) + ', "blocks": [')
    blocks.forEach((b, j) => L.push('      ' + JSON.stringify(b) + (j < blocks.length - 1 ? ',' : '')))
    L.push('    ]}' + (i < pages.length - 1 ? ',' : ''))
  })
  const used = usedAssets(doc)
  const keys = Object.keys(assets || {}).filter((k) => used.has(k))
  L.push('  ]' + (keys.length ? ',' : ''))
  if (keys.length) {
    L.push('  "assets": {')
    keys.forEach((k, i) => L.push(`    ${JSON.stringify(k)}: ${JSON.stringify(assets[k])}` + (i < keys.length - 1 ? ',' : '')))
    L.push('  }')
  }
  docTextExtras(L, doc) // 휴지통 · 템플릿 · 버전 기록
  L.push('}')
  // "<" 이스케이프: 문서 블록 안에 닫는 script 태그가 절대 생길 수 없다.
  return L.join('\n').replace(/</g, '\\u003c')
}
function usedAssets(doc) {
  const used = new Set()
  const re = /"asset:([^"\\]+)"/g
  const s = JSON.stringify(doc.pages) + extraAssetText(doc) + (doc.emojis ? JSON.stringify(doc.emojis) : '') // 사용자 이모지의 그림도 쓰는 자산
    + (doc.icon ? JSON.stringify(doc.icon) : '') // 문서 아이콘으로 올린 그림
    + (doc.people ? JSON.stringify(doc.people) : '') // 구성원 얼굴
  let m
  while ((m = re.exec(s))) used.add(m[1])
  return used
}

