// ---- 이미지: 크기 조절 · 정렬 · 전체 화면 · 다운로드 -------------------------------------------
// 모델: b.width(보여 줄 너비 px, 없으면 원래 크기) · b.align('center' | 'right', 없으면 왼쪽).
const IMG_ALIGN = [['left', tt('왼쪽 정렬'), 1], ['center', tt('가운데 정렬'), 4], ['right', tt('오른쪽 정렬'), 7]]
const alignIcon = (x) => `<svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true"><rect x="1" y="2" width="14" height="2" rx="1"/><rect x="${x}" y="7" width="8" height="2" rx="1"/><rect x="1" y="12" width="14" height="2" rx="1"/></svg>`
/** renderBlock이 그린 이미지에 틀(크기 손잡이 · 도구)을 씌우고 너비·정렬을 반영한다. */
function imageExtras(el, fig, img, b, edit) {
  if (b.align) el.dataset.ialign = b.align
  const frame = h('div', { class: 'img-frame' + (b.width ? ' sized' : '') })
  if (b.width) frame.style.width = b.width + 'px'
  img.replaceWith(frame)
  frame.append(img)
  // 정렬 단추는 SVG 글(alignIcon), 나머지는 기호 → 아이콘
  const btn = (label, title, onclick, on) => h('button', { type: 'button', tabindex: '-1', title, class: on ? 'on' : null, html: label.startsWith('<') ? label : null,
    onmousedown: (e) => e.preventDefault(), onclick }, label.startsWith('<') ? null : ico(label))
  const cur = b.align || 'left'
  frame.append(h('div', { class: 'img-tools' },
    edit && IMG_ALIGN.map(([a, label, x]) => btn(alignIcon(x), label, () => setImageAlign(b.id, a), cur === a)),
    btn('⤢', tt('전체 화면으로 보기'), () => openLightbox(b.id)),
    btn('⬇', tt('다운로드'), () => downloadImage(b.id)),
    edit && btn('⋯', tt('이미지 메뉴 (캡션 · 바꾸기 · 파일에 담기 …)'), (e) => { selectBlocks([b.id]); openBlockMenu(e.currentTarget) })))
  if (edit) {
    for (const side of ['l', 'r']) frame.append(h('div', { class: 'img-rs ' + side, title: tt('끌어서 크기 조절'), onpointerdown: (e) => startImageResize(e, b.id, frame, side), onmousedown: (e) => e.stopPropagation() }))
    img.addEventListener('dblclick', () => openLightbox(b.id))
  } else {
    img.classList.add('zoomable')
    img.addEventListener('click', () => openLightbox(b.id))
  }
}
function setImageAlign(id, a) {
  const b = blockById(id)
  if (!b || b.type !== 'image' || S.mode !== 'edit' || pageLocked()) return
  commit(() => { if (a === 'center' || a === 'right') b.align = a; else delete b.align })
  if (BS.ids.length) focusSink()
}
/** 가장자리 손잡이를 끌어 너비를 바꾼다. 가운데 정렬이면 양쪽으로 함께 늘어난다. Esc는 취소. */
function startImageResize(e, id, frame, side) {
  const b = blockById(id)
  if (!b || e.button !== 0 || S.mode !== 'edit' || pageLocked()) return
  e.preventDefault()
  e.stopPropagation()
  closeMenu(); hideFmt(); hideGutter()
  const x0 = e.clientX, w0 = frame.getBoundingClientRect().width
  const max = Math.max(80, frame.parentElement.getBoundingClientRect().width)
  const k = (side === 'l' ? -1 : 1) * (b.align === 'center' ? 2 : 1)
  const tip = h('div', { class: 'img-size' })
  frame.append(tip)
  frame.classList.add('resizing', 'sized')
  document.body.classList.add('img-resizing')
  let w = Math.round(w0)
  const move = (ev) => {
    w = Math.round(Math.max(60, Math.min(max, w0 + k * (ev.clientX - x0))))
    frame.style.width = w + 'px'
    tip.textContent = w + 'px'
  }
  const done = (save) => {
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', up)
    window.removeEventListener('pointercancel', cancel)
    window.removeEventListener('keydown', key, true)
    document.body.classList.remove('img-resizing')
    const blk = blockById(id)
    if (save && blk && w !== Math.round(w0)) commit(() => { blk.width = w })
    else if (blk) refreshRow(blk)
  }
  const up = () => done(true), cancel = () => done(false)
  const key = (ev) => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); done(false) } }
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
  window.addEventListener('pointercancel', cancel)
  window.addEventListener('keydown', key, true)
}
function imageMenuItems(b) {
  if (!b || b.type !== 'image' || !resolveSrc(b.src)) return []
  const cur = b.align || 'left'
  return [
    ...IMG_ALIGN.map(([a, label]) => ({ label: label + (cur === a ? '  ✓' : ''), icon: h('span', { html: alignIcon(IMG_ALIGN.find((x) => x[0] === a)[2]), style: 'display:grid' }), action: () => setImageAlign(b.id, a) })),
    b.width && { label: tt('원래 크기로'), icon: '↔', hint: tt('지금 너비 {width}px', { width: b.width }), action: () => { commit(() => { delete b.width }); if (BS.ids.length) focusSink() } },
    { label: tt('캡션'), icon: '✎', action: () => { clearBlockSel(); focusEditable(b.id + ':caption', 'end') } },
    { label: tt('전체 화면으로 보기'), icon: '⤢', action: () => openLightbox(b.id) },
    { label: tt('다운로드'), icon: '⬇', action: () => downloadImage(b.id) },
  ].filter(Boolean)
}
const IMG_DL_EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif', 'image/svg+xml': '.svg', 'image/avif': '.avif', 'image/bmp': '.bmp' }
/** 이미지를 파일로 내려받는다. 다른 사이트의 이미지는 그 사이트가 허용할 때만 되고, 안 되면 새 탭에서 연다. */
async function downloadImage(id) {
  const b = blockById(id), src = b && resolveSrc(b.src)
  if (!src) return
  const name = (htmlToText(b.caption).trim() || 'image').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 60)
  const save = (href, ext) => { const a = h('a', { href, download: name + ext, style: 'display:none' }); document.body.append(a); a.click(); a.remove() }
  if (/^data:/i.test(src)) { save(src, IMG_DL_EXT[(src.match(/^data:([^;,]+)/) || [])[1]] || '.png'); return }
  const urlExt = (src.split(/[?#]/)[0].match(/\.(png|jpe?g|gif|webp|svg|avif|bmp)$/i) || [''])[0].toLowerCase()
  if (!isRemote(src)) { save(src, name === 'image' ? urlExt || '.png' : urlExt); return } // HTML 파일 옆의 이미지
  try {
    const res = await fetch(src, { mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer' })
    if (!res.ok) throw new Error(String(res.status))
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    save(url, IMG_DL_EXT[blob.type] || urlExt || '.png')
    setTimeout(() => URL.revokeObjectURL(url), 2000)
  } catch {
    window.open(src, '_blank', 'noopener')
    toast(tt('원본 사이트가 내려받기를 허용하지 않아 새 탭에서 열었습니다'), 4000)
  }
}
// 전체 화면 보기(라이트박스): Esc · 바깥 클릭으로 닫기, 이미지 클릭 · 휠 · ＋/－ 로 확대.
let lightbox = null
function closeLightbox() {
  if (!lightbox) return
  const lb = lightbox
  lightbox = null
  document.removeEventListener('keydown', lb.key, true)
  lb.el.remove()
  if (lb.back && document.contains(lb.back) && lb.back.isContentEditable) lb.back.focus({ preventScroll: true })
}
function openLightbox(id) {
  const b = blockById(id), src = b && resolveSrc(b.src)
  if (!src) return
  closeLightbox(); closeMenu(); closePop(); hideFmt()
  let zoom = 1, fitW = 0 // zoom 1 = 화면에 맞춤
  const img = h('img', { src, alt: htmlToText(b.caption), draggable: 'false' })
  const pct = h('span', { class: 'lb-pct' }, tt('맞춤'))
  const stage = h('div', { class: 'lb-stage' }, img)
  const setZoom = (z, at) => {
    z = Math.max(1, Math.min(8, Math.round(z * 100) / 100))
    if (zoom === 1) fitW = img.getBoundingClientRect().width
    if (z === zoom || !fitW) return
    // 가리킨 점(없으면 화면 가운데)이 확대 뒤에도 같은 자리에 오게 스크롤을 맞춘다
    const r0 = img.getBoundingClientRect(), box = stage.getBoundingClientRect()
    const px = at ? at.clientX : box.left + box.width / 2, py = at ? at.clientY : box.top + box.height / 2
    const fx = r0.width ? (px - r0.left) / r0.width : 0.5, fy = r0.height ? (py - r0.top) / r0.height : 0.5
    zoom = z
    img.classList.toggle('zoomed', z > 1)
    img.style.width = z > 1 ? Math.round(fitW * z) + 'px' : ''
    pct.textContent = z > 1 ? Math.round(z * 100) + '%' : tt('맞춤')
    const r1 = img.getBoundingClientRect()
    stage.scrollLeft += r1.left + fx * r1.width - px
    stage.scrollTop += r1.top + fy * r1.height - py
  }
  const btn = (label, title, onclick) => h('button', { type: 'button', title, onclick: (e) => { e.stopPropagation(); onclick() } }, ico(label))
  const cap = htmlToText(b.caption).trim()
  const el = h('div', { class: 'lightbox', tabindex: '-1', role: 'dialog', 'aria-modal': 'true', 'aria-label': tt('이미지 전체 화면 보기'), 'data-transient': '' },
    stage,
    h('div', { class: 'lb-bar', onclick: (e) => e.stopPropagation() },
      btn('－', tt('축소 (-)'), () => setZoom(zoom / 1.5)), pct, btn('＋', tt('확대 (+)'), () => setZoom(zoom * 1.5)),
      btn('⬇', tt('다운로드'), () => downloadImage(id)), btn('✕', tt('닫기 (Esc)'), closeLightbox)),
    cap ? h('div', { class: 'lb-cap' }, cap) : null)
  img.addEventListener('click', (e) => { e.stopPropagation(); setZoom(zoom > 1 ? 1 : 2, e) })
  stage.addEventListener('click', (e) => { if (e.target === stage) closeLightbox() })
  el.addEventListener('click', (e) => { if (e.target === el) closeLightbox() })
  el.addEventListener('wheel', (e) => { e.preventDefault(); setZoom(zoom * (e.deltaY < 0 ? 1.25 : 0.8), e) }, { passive: false })
  const key = (e) => {
    if (e.key === 'Escape') closeLightbox()
    else if (e.key === '+' || e.key === '=') setZoom(zoom * 1.5)
    else if (e.key === '-') setZoom(zoom / 1.5)
    else if (e.key === '0') setZoom(1)
    else { if (!['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) e.stopPropagation(); return } // 뒤의 편집기·단축키로 키가 새지 않게(새로 고침 같은 브라우저 동작은 그대로)
    e.preventDefault()
    e.stopPropagation()
  }
  document.addEventListener('keydown', key, true)
  document.body.append(el)
  const back = document.activeElement
  el.focus({ preventScroll: true })
  lightbox = { el, key, back }
}
/** HTML 내보내기: 너비와 정렬을 <img>의 속성으로(다른 앱에 붙여 넣어도 남게 width 속성도 함께). */
function imageExportAttrs(b) {
  const w = b.width ? `width:${b.width}px;max-width:100%;height:auto;` : ''
  const m = b.align === 'center' ? 'margin-left:auto;margin-right:auto;' : b.align === 'right' ? 'margin-left:auto;' : ''
  return (b.width ? ` width="${b.width}"` : '') + (b.align ? ` data-align="${b.align}"` : '') + (w || m ? ` style="display:block;${w}${m}"` : '')
}
/** HTML 가져오기·붙여넣기: 위에서 내보낸 <img>의 너비·정렬을 되읽는다(다른 곳의 width 속성은 믿지 않는다). */
function imageImportProps(el) {
  const out = {}, a = el.getAttribute('data-align'), w = Math.round(Number(el.getAttribute('width')))
  if (a === 'center' || a === 'right') out.align = a
  if (w >= 40 && w <= 4000 && /(^|;)\s*width:\s*\d+px/.test(el.getAttribute('style') || '')) out.width = w
  return out
}

