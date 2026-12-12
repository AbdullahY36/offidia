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
  if (F.handle) { setMode('edit'); return }
  if (cloudLink()) { // 클라우드에 이어 둔 파일: 다시 잇는다(로그인이 풀렸으면 다시 로그인). 못 이어도 편집은 임시본으로 이어간다
    if (cloudDraftPending()) toast(tt('위의 임시본을 복구하거나 버리면 클라우드에 다시 연결합니다'), 5000)
    else {
      const r = await cloudResume(true)
      if (r === null) return // 띠의 [중단]을 눌렀다: 보기 모드에 머문다
      if (!r && !F.handle) toast(tt('클라우드에 연결하지 못해 편집 내용은 이 브라우저에 임시로 보관됩니다. 상태 표시를 눌러 다시 연결하세요.'), 5000)
    }
    setMode('edit')
    return
  }
  if (!hasFsa) {
    setMode('edit')
    toast(tt('이 브라우저는 파일에 직접 쓸 수 없습니다. ⋯ 메뉴 › 클라우드에 연결로 실시간 저장하거나, 편집한 뒤 Ctrl+S로 새 파일을 내려받으세요.'), 6000)
    return
  }
  const re = await rememberedHandle()
  if (re && (await adopt(re, true, false, true))) { setMode('edit'); return } // 다른 폴더의 같은 이름 파일이면 파일 선택으로
  if ((await connectFlow()) !== null) setMode('edit')
}
async function exitEdit() {
  setMode('view')
  if (F.handle && dirty()) await flush()
  else if (!F.handle && dirty()) toast(tt('저장되지 않은 변경이 있습니다. Ctrl+S로 저장하세요.'), 4000)
}
/**
 * 묻지 않고 이어 온 문서(S.carried: 기억해 둔 연결이 불러온 다른 곳의 문서)를 버리고 이 HTML 파일에 든 문서로 돌아간다.
 * 그쪽에 쓰던 변경은 먼저 마저 쓰고 연결을 끊는다(그쪽 내용은 지우지 않는다). 클라우드면 다음에 열 때도 다시 잇지 않는다.
 */
async function discardCarried() {
  const c = S.carried
  if (!c) return
  const go = await modal({ title: tt('이어 온 문서 버리기'),
    body: tt('지금 보이는 문서는 {from}에서 이어 온 것으로, 이 HTML 파일에 든 문서가 아닙니다. 연결을 끊고 이 파일의 문서로 돌아갈까요? {from}에 저장된 내용은 지우지 않습니다.', { from: c.from }),
    actions: [{ label: tt('취소'), value: false }, { label: tt('버리고 이 파일의 문서로'), value: true, danger: true }] })
  if (!go || S.carried !== c) return
  endRun()
  if (F.handle && dirty() && !F.conflict) { try { await flush() } catch { /* 그쪽에 못 쓴 변경은 함께 버린다 */ } }
  const cloud = c.cloud || !!(F.handle && F.handle.cloud)
  disconnect(false)
  if (cloud) cloudForget()
  clearDraft()
  closeMenu(); hideFmt()
  S.doc = (BOOT_BLOCK && parseDocText(BOOT_BLOCK)) || starterDoc('new-' + cyrb53(location.origin + location.pathname).toString(36))
  S.undo = []; S.redo = [] // 실행 취소로 버린 문서가 되살아나 이 파일에 저장되지 않게
  S.rev++
  S.savedRev = S.rev
  S.carried = null
  if (!pageById(S.pageId)) S.pageId = S.doc.home
  setHash(S.pageId, true)
  if (S.mode === 'edit') setMode('view'); else renderAll()
  toast(tt('이 파일의 문서로 돌아왔습니다'))
}
async function saveNow() {
  endRun()
  if (F.handle) { await flush(); if (!dirty() && !F.conflict) toast(tt('저장했습니다')); return }
  if (hasFsa) { if (await connectFlow()) { if (S.mode !== 'edit') setMode('edit'); return } }
  downloadCopy()
}
const fileSafe = (s) => s.replace(/[\\/:*?"<>|]+/g, '_').trim() || 'offidia'
function downloadCopy() {
  downloadHtml(F.shell ? spliceDoc(F.shell, docText(S.doc), S.doc.title) : serializeFromPristine(S.doc))
}
/** 지금 문서가 담긴 HTML 전체를 이 파일 이름으로 내려받는다. 연결된 곳이 없으면 그 파일이 곧 저장본이다. */
function downloadHtml(html) {
  const a = h('a', { href: URL.createObjectURL(new Blob([html], { type: 'text/html' })), download: FILE_NAME || fileSafe(S.doc.title) + '.html' })
  document.body.append(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  if (!F.handle) { S.savedRev = S.rev; clearDraft(); renderStatus() }
}

// ---- 임시본: 파일에 쓸 수 없는 동안의 안전망 ------------------------------------------
// 클라우드에 연결된 동안에도 남긴다: 오프라인 · 로그인 만료로 올리지 못한 채 창을 닫아도 잃지 않게(올리면 지운다).
const draftWanted = () => !F.handle || !!F.handle.cloud
const draftKey = () => 'offidia:draft:' + S.doc.docId
let draftTimer = 0
function scheduleDraft() {
  clearTimeout(draftTimer)
  draftTimer = setTimeout(() => { if (draftWanted() && dirty()) lsSet(draftKey(), { at: Date.now(), body: docText(S.doc) }) }, 800)
}
function clearDraft() { clearTimeout(draftTimer); lsSet(draftKey(), null) }
/** 남은 임시본이 있으면 복구할지 묻는 띠를 띄운다. 띄웠으면 true */
function checkDraft() {
  const d = lsGet(draftKey(), null)
  if (!d || typeof d.body !== 'string') return false
  const doc = parseDocText(d.body)
  if (!doc || docText(doc) === docText(S.doc)) { clearDraft(); return false }
  showBanner('draft', [h('span', null, svgIcon('save')),
    h('span', { class: 'grow' }, tt('저장되지 않은 변경이 이 브라우저에 남아 있습니다 ({time}).', { time: new Date(d.at).toLocaleString(UI_LOCALE) })),
    h('button', { onclick: () => { clearDraft(); hideBanner(); cloudAfterDraft(false) } }, tt('버리기')),
    h('button', { class: 'primary', onclick: () => {
      hideBanner(); endRun(); checkpoint()
      doc.assets = { ...S.doc.assets, ...doc.assets }
      S.doc = doc
      touched(); renderAll()
      if (F.handle) toast(tt('임시본을 복구했습니다. 연결된 곳에 저장합니다.'), 4000)
      else toast(tt('임시본을 복구했습니다. 편집 모드에서 파일에 연결하거나 Ctrl+S로 저장하세요.'), 5000)
      cloudAfterDraft(true)
    } }, tt('복구'))])
  return true
}
function onDocChanged() {
  if (F.handle) scheduleWrite()
  if (draftWanted()) scheduleDraft()
  renderStatus()
}

