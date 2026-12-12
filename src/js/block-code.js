// ---- 코드 블록: 줄 바꿈 · 캡션 · 복사 ---------------------------------------------------
// 모델: b.wrap(true면 긴 줄을 접어 보여 줌, 블록마다 저장) · b.caption(인라인 서식 HTML, 없으면 필드 없음).
// 도구(복사 · 캡션 · 줄 바꿈)는 블록 오른쪽 위에 둔다 — 왼쪽 위는 언어 이름과 Mermaid 보기 전환이 쓴다.
const codeCapOpen = new Set() // 빈 캡션 칸을 열어 둔 블록(화면 상태. 글자를 넣기 전에는 문서에 남기지 않는다)
/** 코드와 이미지 블록에 더한 속성을 정규화한다(없던 문서는 그대로 읽힌다). */
function normalizeMediaProps(out, b) {
  if (out.type === 'code') {
    if (b.wrap) out.wrap = true; else delete out.wrap
    const cap = sanitizeInline(b.caption)
    if (cap) out.caption = cap; else delete out.caption
  } else {
    const w = Math.round(Number(b.width))
    if (w >= 40) out.width = Math.min(4000, w); else delete out.width
    if (b.align === 'center' || b.align === 'right') out.align = b.align; else delete out.align
  }
}
/** renderBlock이 그린 코드 블록에 도구와 캡션을 붙인다. text: renderBlock의 글 칸 만들기 */
function codeExtras(el, b, edit, text) {
  const body = el.querySelector('.body')
  if (b.wrap) el.classList.add('wrap')
  const btn = (label, title, onclick, on) => h('button', { type: 'button', tabindex: '-1', title, class: on ? 'on' : null, onmousedown: (e) => e.preventDefault(), onclick }, label)
  body.append(h('div', { class: 'code-tools', contenteditable: 'false' },
    btn(tt('복사'), tt('코드 복사'), (e) => copyCode(b.id, e.currentTarget)),
    edit && btn(tt('캡션'), tt('캡션 달기'), () => openCodeCaption(b.id)),
    edit && btn(tt('줄 바꿈'), b.wrap ? tt('줄 바꿈 끄기') : tt('줄 바꿈 켜기'), () => toggleCodeWrap(b.id), !!b.wrap)))
  if (b.caption || (edit && codeCapOpen.has(b.id))) {
    const cap = text(b.caption, b.id + ':caption', tt('캡션'))
    cap.classList.add('code-cap')
    // 비워 둔 채 떠나면 캡션 칸을 다시 접는다
    if (edit) cap.addEventListener('blur', () => { if (!cap.textContent.trim() && document.contains(cap)) { codeCapOpen.delete(b.id); const cur = blockById(b.id); if (cur && !cur.caption) cap.remove() } })
    el.append(cap)
  }
}
const codeCapPlain = (b) => (b.caption ? '\n' + htmlToText(b.caption) : '')
function copyCode(id, btn) {
  const b = blockById(id)
  if (!b) return
  copyText(b.text || '', tt('코드를 복사했습니다'))
  if (!btn) return
  btn.textContent = tt('복사됨 ✓')
  btn.classList.add('done')
  setTimeout(() => { btn.textContent = tt('복사'); btn.classList.remove('done') }, 1500)
}
function toggleCodeWrap(id) {
  const b = blockById(id)
  if (!b || b.type !== 'code' || S.mode !== 'edit' || pageLocked()) return
  commit(() => { if (b.wrap) delete b.wrap; else b.wrap = true })
}
function openCodeCaption(id) {
  const b = blockById(id)
  if (!b || b.type !== 'code' || S.mode !== 'edit' || pageLocked()) return
  codeCapOpen.add(id)
  refreshRow(b)
  focusEditable(id + ':caption', 'end')
}
function codeMenuItems(b) {
  if (!b || b.type !== 'code') return []
  return [
    { label: tt('코드 복사'), icon: '⧉', action: () => copyCode(b.id) },
    { label: b.wrap ? tt('줄 바꿈 끄기') : tt('줄 바꿈 켜기'), icon: '↵', hint: tt('긴 줄을 접어서 보기'), action: () => { toggleCodeWrap(b.id); if (BS.ids.length) focusSink() } },
    { label: tt('캡션'), icon: '✎', hint: tt('코드 아래에 설명 달기'), action: () => { clearBlockSel(); openCodeCaption(b.id) } },
  ]
}

