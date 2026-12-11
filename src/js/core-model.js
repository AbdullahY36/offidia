// ---- 모델 -------------------------------------------------------------------
const TEXT_TYPES = new Set(['p', 'h1', 'h2', 'h3', 'bullet', 'number', 'todo', 'toggle', 'quote', 'callout'])
const KNOWN_TYPES = new Set([...TEXT_TYPES, 'code', 'divider', 'image', 'page', 'database'])
const MEDIA_TYPES = new Set(['bookmark', 'video', 'audio', 'file', 'pdf', 'embed'])
for (const t of MEDIA_TYPES) KNOWN_TYPES.add(t)
const LIST_TYPES = new Set(['bullet', 'number', 'todo', 'toggle'])
for (const t of ['button', 'synced']) KNOWN_TYPES.add(t) // 버튼·동기화 블록 (아래 '버튼 블록', '동기화 블록' 구획)
/** 리치 텍스트(html)를 가진 블록인가? 모르는 타입은 html을 가진 문단처럼 다룬다. */
const isRich = (t) => TEXT_TYPES.has(t) || !KNOWN_TYPES.has(t)

