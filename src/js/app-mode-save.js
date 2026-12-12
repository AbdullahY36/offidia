// ===================================================================
// G. 모드, 저장, 임시본, 대화상자, 검색, 전역 이벤트, 부팅, 스크립트 API
// ===================================================================
const modeKey = () => 'offidia:mode:' + S.doc.docId
function setMode(m) {
  if (S.mode === m) return
  endRun(); closeMenu(); closePop(); hideFmt(); clearBlockSel(); hideGutter()
  S.mode = m
  // 파일에 연결된 편집만 기억한다: 다음에 열 때 권한이 살아 있으면 바로 편집 모드로 이어진다
  lsSet(modeKey(), m === 'edit' && F.handle ? 'edit' : null)
  renderAll()
}
async function enterEdit() {
  if (S.mode === 'edit') return
  if (F.handle || !hasFsa) {
    setMode('edit')
    if (!hasFsa) toast(tt('이 브라우저는 파일에 직접 쓸 수 없습니다. 편집한 뒤 Ctrl+S로 새 파일을 내려받으세요.'), 5000)
    return
  }
  const re = await rememberedHandle()
  if (re && (await adopt(re, true))) { setMode('edit'); return }
  if ((await connectFlow()) !== null) setMode('edit')
}
async function exitEdit() {
  setMode('view')
  if (F.handle && dirty()) await flush()
  else if (!F.handle && dirty()) toast(tt('저장되지 않은 변경이 있습니다. Ctrl+S로 저장하세요.'), 4000)
}
async function saveNow() {
  endRun()
  if (F.handle) { await flush(); if (!dirty() && !F.conflict) toast(tt('저장했습니다')); return }
  if (hasFsa) { if (await connectFlow()) { if (S.mode !== 'edit') setMode('edit'); return } }
  downloadCopy()
}
const fileSafe = (s) => s.replace(/[\\/:*?"<>|]+/g, '_').trim() || 'offidia'
function downloadCopy() {
  const html = F.shell ? spliceDoc(F.shell, docText(S.doc), S.doc.title) : serializeFromPristine(S.doc)
  const a = h('a', { href: URL.createObjectURL(new Blob([html], { type: 'text/html' })), download: FILE_NAME || fileSafe(S.doc.title) + '.html' })
  document.body.append(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  if (!F.handle) { S.savedRev = S.rev; clearDraft(); renderStatus() }
}

// ---- 임시본: 파일에 쓸 수 없는 동안의 안전망 ------------------------------------------
const draftKey = () => 'offidia:draft:' + S.doc.docId
let draftTimer = 0
function scheduleDraft() {
  clearTimeout(draftTimer)
  draftTimer = setTimeout(() => { if (!F.handle && dirty()) lsSet(draftKey(), { at: Date.now(), body: docText(S.doc) }) }, 800)
}
function clearDraft() { clearTimeout(draftTimer); lsSet(draftKey(), null) }
function checkDraft() {
  const d = lsGet(draftKey(), null)
  if (!d || typeof d.body !== 'string') return
  const doc = parseDocText(d.body)
  if (!doc || docText(doc) === docText(S.doc)) { clearDraft(); return }
  ui.banner.replaceChildren(h('span', null, svgIcon('save')),
    h('span', { class: 'grow' }, tt('저장되지 않은 변경이 이 브라우저에 남아 있습니다 ({time}).', { time: new Date(d.at).toLocaleString(UI_LOCALE) })),
    h('button', { onclick: () => { clearDraft(); hideBanner() } }, tt('버리기')),
    h('button', { class: 'primary', onclick: () => {
      hideBanner(); endRun(); checkpoint()
      doc.assets = { ...S.doc.assets, ...doc.assets }
      S.doc = doc
      touched(); renderAll()
      toast(tt('임시본을 복구했습니다. 편집 모드에서 파일에 연결하거나 Ctrl+S로 저장하세요.'), 5000)
    } }, tt('복구')))
  ui.banner.hidden = false
}
function onDocChanged() {
  if (F.handle) scheduleWrite(); else scheduleDraft()
  renderStatus()
}

