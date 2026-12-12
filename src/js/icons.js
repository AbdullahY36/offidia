// ---- 아이콘 ----------------------------------------------------------------
// 화면의 작은 아이콘은 SVG 한 벌(Lucide, icons-data.js — tools/icons.mjs 가 쓰는 것만 골라 만든다)로 그린다.
// 글꼴마다 폭과 모양이 다른 기호·이모지 대신 같은 크기·같은 굵기여서 메뉴와 단추의 글자가 한 줄로 맞는다.
//  - svgIcon(name)     이름으로 <svg class="icn"> 하나
//  - uiIcon(v)         메뉴 · 사이드바 등의 icon 값: 노드는 그대로, 아이콘 이름이나 아는 기호는 SVG,
//                      그 밖(사용자 페이지의 이모지 아이콘 등)은 emojiNode(twemoji.js): 이모지 그림 또는 글자 그대로
//  - ico(label)        '🗑 삭제'처럼 기호로 시작하는 단추 글을 [아이콘 칸, '삭제']로 나눈다
//                      (기호는 글자만 쓰는 곳 — 내보내기, 알림 — 에도 쓰이므로 소스에는 기호로 둔다)
//  - withIcon(name, …) [아이콘 칸, …글]
const SVG_NS = 'http://www.w3.org/2000/svg'
/** 화면에 쓰는 기호 → 아이콘 이름. 단추 글 머리(ico)와 icon 값(uiIcon) 모두에 쓴다 */
const GLYPH_ICON = {
  '🗑': 'trash-2', '✎': 'pencil', '⧉': 'copy', '🔗': 'link', '▶': 'play', '📄': 'file-text', '🎨': 'palette', '🌐': 'globe',
  '🧩': 'layout-template', '↗': 'arrow-up-right', '↙': 'arrow-down-left', '⬇': 'download', '⤓': 'download', '⤒': 'upload', '🔖': 'bookmark',
  '↑': 'arrow-up', '↓': 'arrow-down', '←': 'arrow-left', '→': 'arrow-right', '⇡': 'move-up', '⇣': 'move-down', '⇠': 'move-left', '⇢': 'move-right',
  '☰': 'list', '◔': 'circle-dot-dashed', '💬': 'message-square', '🗺': 'map', '📝': 'file-pen-line', '💡': 'lightbulb', '🔄': 'refresh-cw', '⟳': 'refresh-cw',
  '⛓': 'unlink', '▦': 'table', '📅': 'calendar', '🗓': 'calendar-days', '↪': 'corner-up-right', '↳': 'corner-down-right', '↰': 'corner-left-up', '∑': 'sigma', 'Σ': 'sigma',
  '🎬': 'video', '🎵': 'music', '🎧': 'headphones', '⌫': 'eraser', '☑': 'square-check', '☐': 'square', '▸': 'chevron-right', '▥': 'square-kanban',
  '▣': 'layout-grid', '▤': 'chart-gantt', '⊘': 'eye-off', '◌': 'eye-off', '★': 'star', '☆': 'star', '◧': 'panel-right', '☷': 'newspaper',
  '+': 'plus', '＋': 'plus', '⌨': 'keyboard', '🕘': 'history', '🕒': 'clock', '🕓': 'clock', '📌': 'pin', '↩': 'undo-2', '↺': 'rotate-ccw',
  '🏠': 'house', '🔍': 'search', '⌕': 'search', '↕': 'move-vertical', '↔': 'move-horizontal', '⤢': 'maximize-2', '⛶': 'maximize', '↵': 'wrap-text',
  '◇': 'workflow', '✒': 'pen-tool', '📁': 'folder', '📦': 'package', '✓': 'check', '✕': 'x', '×': 'x', '⚡': 'zap', '🔔': 'bell', '🖼': 'image',
  '🔒': 'lock', '🔓': 'lock-open', '🌙': 'moon', '☀': 'sun', '🖥': 'monitor', '💾': 'save', '○': 'circle', 'ᴀ': 'a-large-small', '⚠': 'triangle-alert', '🗂': 'database', '⏷': 'list-filter', '⚙': 'settings', '⋯': 'ellipsis', '⇄': 'arrow-left-right',
  '📎': 'paperclip', '🔘': 'mouse-pointer-click', '🖍': 'highlighter', '▔': 'panel-top', '▏': 'panel-left', '▮': 'chart-column', '▬': 'chart-bar',
  '⟋': 'chart-line', '◉': 'circle-chevron-down', '≡': 'text', '#': 'hash', '@': 'at-sign', '☏': 'phone', '№': 'fingerprint', '❝': 'quote',
  '•': 'list', '—': 'minus', '⛔': 'ban', '»': 'chevrons-right', '▾': 'chevron-down', '▼': 'chevron-down', '😀': 'smile', '🎲': 'dices',
}
/** 글자로 된 icon 값(슬래시 메뉴의 H1 등) → 아이콘 이름. icon 값에만 쓴다(단추 글 머리로는 읽지 않는다) */
const TEXT_ICON = {
  'T': 'type', 'Aa': 'type', 'H1': 'heading-1', 'H2': 'heading-2', 'H3': 'heading-3', '1.': 'list-ordered', '{ }': 'braces', '</>': 'code', 'M': 'clipboard-copy',
  '√x': 'radical', '⋯/': 'chevrons-right', '▯▯': 'columns-2', '▯▯▯': 'columns-3', '▯▯▯▯': 'columns-4',
  '▸H1': 'heading-1', '▸H2': 'heading-2', '▸H3': 'heading-3',
}
const glyphKey = (s) => s.replace(/️/g, '')
const iconTpl = new Map()
function svgIcon(name, cls = '') {
  let t = iconTpl.get(name)
  if (!t) {
    t = document.createElementNS(SVG_NS, 'svg')
    for (const [k, v] of [['viewBox', '0 0 24 24'], ['fill', 'none'], ['stroke', 'currentColor'], ['stroke-width', '2'], ['stroke-linecap', 'round'],
      ['stroke-linejoin', 'round'], ['aria-hidden', 'true'], ['focusable', 'false']]) t.setAttribute(k, v)
    t.innerHTML = ICONS[name] || ''
    iconTpl.set(name, t)
  }
  const s = t.cloneNode(true)
  s.setAttribute('class', 'icn' + (cls ? ' ' + cls : ''))
  s.dataset.icon = name
  return s
}
/** icon 값의 아이콘 이름(없으면 null) */
function iconName(v) {
  if (typeof v !== 'string' || !v) return null
  if (Object.hasOwn(ICONS, v)) return v
  const k = glyphKey(v.trim())
  return GLYPH_ICON[k] || TEXT_ICON[k] || null
}
function uiIcon(v) {
  if (v == null || v === '' || v === false) return null
  if (typeof v !== 'string') return v
  if (isPageIcon(v)) return pageIconNode(v) // 페이지 아이콘으로 고른 선 아이콘('icon:이름:색')
  const name = iconName(v)
  return name ? svgIcon(name) : emojiNode(v)
}
/** '🗑 삭제' → ['trash-2', '삭제'] (기호로 시작하지 않으면 null) */
function splitGlyph(s) {
  const m = typeof s === 'string' && /^(\S{1,3})\s+(?=\S)/u.exec(s)
  const name = m && GLYPH_ICON[glyphKey(m[1])]
  return name ? [name, s.slice(m[0].length)] : null
}
const iconSlot = (name) => h('span', { class: 'bi' }, svgIcon(name))
function withIcon(name, ...kids) { return [iconSlot(name), ...kids] }
function ico(label) {
  const one = typeof label === 'string' && [...label.trim()].length <= 2 && GLYPH_ICON[glyphKey(label.trim())]
  if (one) return svgIcon(one) // 기호 하나뿐인 단추
  const sp = splitGlyph(label)
  return sp ? withIcon(sp[0], sp[1]) : label
}
/** 선 색을 정한 data: URL — CSS 배경으로 그려야 하는 곳(고르기 칸의 닫힌 모습)에 쓴다 */
function svgIconUrl(name, color) {
  const svg = `<svg xmlns="${SVG_NS}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ''}</svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
}
