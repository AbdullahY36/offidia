// ---- 부팅 --------------------------------------------------------------------
async function resumeConnection(wantEdit, drafted = false) {
  if (cloudLink()) {
    // 클라우드에 이어 둔 파일. 이 브라우저에 올리지 못한 임시본이 남아 있으면 바로 잇지 않는다:
    // 이으면 클라우드 내용으로 화면이 바뀐다. 임시본 띠에서 복구하거나 버린 뒤에 잇는다(cloudAfterDraft).
    const ok = !drafted && (await cloudResume(false))
    if (wantEdit) { if (ok) setMode('edit'); else if (!drafted) toast(tt('편집을 이어가려면 ✏️ 편집을 누르세요'), 4000) }
    return
  }
  // 권한이 이미 "항상 허용"이면 묻지 않고 다시 연결된다 → 보기 모드에서도 파일 변경이 실시간으로 반영된다.
  const re = await rememberedHandle()
  const ok = !!re && (await adopt(re, false))
  if (wantEdit) {
    if (ok || !hasFsa) setMode('edit')
    else toast(tt('편집을 이어가려면 ✏️ 편집을 누르세요'), 4000)
  }
}
function boot() {
  let doc = null
  const broken = !!BOOT_BLOCK && !(doc = parseDocText(BOOT_BLOCK))
  S.doc = doc || starterDoc(broken ? uuid() : 'new-' + cyrb53(location.origin + location.pathname).toString(36))
  cloudHome = S.doc.docId // 이 HTML 파일이 이어 붙을 클라우드 파일을 찾는 열쇠
  S.expanded = new Set(lsGet(expandKey(), [S.doc.home]))
  applyTheme()
  buildShell()
  bindEvents()
  moInit() // 움직임: 사본으로 사라지기, 누른 것 앞뒤 리스너
  popInit() // 펼친 팝업의 여는 단추를 다시 누르면 닫기만
  selInit() // 고르기 칸을 앱 메뉴로 펼치기
  dtInit() // 날짜·시간 칸을 앱 달력·시간 목록으로 펼치기
  S.pageId = pageFromHash() || S.doc.home
  expandAncestors(S.pageId)
  setHash(S.pageId, true)
  renderAll()
  flushBlockJump()
  changeHooks.push(onDocChanged)
  initInputExtras()
  if (broken) {
    ui.banner.replaceChildren(h('span', null, svgIcon('triangle-alert')), h('span', { class: 'grow' },
      tt('이 파일의 문서 블록(#{id})을 읽을 수 없어 시작 문서를 보여 줍니다. 텍스트 편집기로 JSON을 확인하세요. 이 상태에서는 파일에 연결해도 덮어쓰지 않습니다.', { id: DOC_BLOCK_ID })))
    ui.banner.hidden = false
    return
  }
  const drafted = checkDraft()
  void resumeConnection(lsGet(modeKey(), null) === 'edit', drafted)
  updInit() // 새 버전 확인과 배지(문서를 읽지 못한 상태에서는 하지 않는다: 업데이트가 시작 문서를 써 넣으면 안 된다)
}

