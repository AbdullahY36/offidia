// ===================================================================
// F. 편집 모드의 핵심: 이 HTML 파일과 실시간 동기화 (File System Access API)
// ===================================================================
// · 쓰기: 변경 → 400ms 디바운스(연속 입력 중에도 최대 2초) → 디스크의 실제 바이트(F.shell)에서
//   문서 블록만 splice해서 다시 쓴다. 앱 코드는 바이트 그대로 남는다.
// · 스탬프: 파일 시스템이 알려 주는 lastModified+size. 쓰기 직전에 다시 읽어 우리가 마지막으로 본 것과
//   다르면 쓰지 않는다 — 다른 프로그램(편집기, AI 에이전트)의 수정을 덮어쓰지 않기 위해서.
// · 감시: 1초마다 스탬프를 확인. 바뀌었고 여기 변경이 없으면 자동으로 다시 불러오고,
//   양쪽 다 바뀌었으면 어느 쪽을 남길지 묻는다. 문서 블록이 깨져 있으면(누가 고치는 중) 기다린다.
// · 모든 디스크 읽기/쓰기는 diskTask로 한 줄로 세운다: 우리 쓰기를 외부 수정으로 착각하지 않게.
const hasFsa = typeof window.showOpenFilePicker === 'function'
const F = {
  handle: null, shell: null, stamp: null, seen: null, lastBody: null, chain: Promise.resolve(),
  timer: 0, firstPending: 0, flushQueued: false, pollQueued: false, writing: false,
  conflict: null, error: null, savedAt: null, poll: 0,
}
const stampOf = (f) => (f ? { m: f.lastModified, s: f.size } : null)
const sameStamp = (a, f) => !!a && !!f && a.m === f.lastModified && a.s === f.size
const normBlock = (s) => (s || '').replace(/\r\n/g, '\n').trim()
function diskTask(fn) { const t = F.chain.then(fn); F.chain = t.catch(() => {}); return t }

function renderStatus() {
  if (!ui.status) return
  let cls = '', text
  if (!F.handle) {
    text = hasFsa ? tt('파일에 연결 안 됨') : tt('이 브라우저는 파일에 직접 쓸 수 없음')
    if (dirty()) { cls = 'warn'; text += ' · ' + tt('저장 안 된 변경 (Ctrl+S)') }
  } else if (F.conflict) { cls = 'bad'; text = F.conflict.kind === 'invalid' ? tt('디스크 문서를 읽을 수 없음') : tt('디스크와 충돌') }
  else if (F.error) { cls = 'bad'; text = tt('저장 실패 · 다시 시도 중') }
  else if (F.writing || dirty()) { cls = 'busy'; text = tt('저장 중…') }
  else { cls = 'ok'; text = F.savedAt ? tt('저장됨 {time}', { time: F.savedAt.toLocaleTimeString(UI_LOCALE) }) : tt('저장됨') }
  ui.status.className = 'status edit-only ' + cls
  ui.status.title = F.handle ? tt('편집 내용이 {name}에 실시간으로 저장됩니다', { name: F.handle.name }) : hasFsa ? tt('눌러서 이 HTML 파일에 연결') : ''
  ui.status.style.cursor = !F.handle && hasFsa ? 'pointer' : ''
  ui.status.replaceChildren(...[h('span', { class: 'dot' }), h('span', null, text),
    F.handle && h('span', { style: 'color:var(--faint)' }, '· ' + F.handle.name)].filter(Boolean))
}
function onStatusClick() { if (!F.handle && hasFsa) connectFlow() }

// ---- 쓰기 ------------------------------------------------------------------
function scheduleWrite(delay = 400) {
  if (!F.handle || F.conflict) return
  if (!F.firstPending) F.firstPending = Date.now()
  clearTimeout(F.timer)
  F.timer = setTimeout(flush, Date.now() - F.firstPending > 2000 ? 0 : delay)
}
function flush() {
  clearTimeout(F.timer)
  if (F.flushQueued) return F.chain
  F.flushQueued = true
  return diskTask(async () => { F.flushQueued = false; await writeNow() })
}
async function writeNow() {
  const handle = F.handle
  if (!handle || F.conflict || !dirty()) { F.firstPending = 0; renderStatus(); return }
  const rev = S.rev
  F.writing = true
  renderStatus()
  try {
    const file = await handle.getFile()
    if (!sameStamp(F.stamp, file)) { F.seen = stampOf(file); await diskChanged(handle, file); return }
    const body = docText(S.doc)
    const html = spliceDoc(F.shell, body, S.doc.title)
    const w = await handle.createWritable()
    try { await w.write(html) } catch (err) { try { await w.abort() } catch { /* 무시 */ } throw err }
    await w.close()
    const after = await handle.getFile()
    if (F.handle !== handle) return
    F.stamp = F.seen = stampOf(after)
    F.shell = html
    F.lastBody = body
    F.error = null
    F.savedAt = new Date()
    if (S.rev === rev) { S.savedRev = rev; F.firstPending = 0 } // 쓰는 동안 들어온 변경은 다음 쓰기로
    clearDraft()
  } catch (err) {
    if (F.handle !== handle) return
    F.error = err
    console.error('[offidia] 저장 실패', err)
    if (err && (err.name === 'NotAllowedError' || err.name === 'SecurityError')) {
      toast(tt('파일 쓰기 권한이 없습니다. 상태 표시를 눌러 다시 연결하세요.'), 5000); disconnect(false)
    } else if (err && err.name === 'NotFoundError') {
      toast(tt('연결된 파일을 찾을 수 없습니다(이동/삭제?). 다시 연결하거나 사본을 내려받으세요.'), 6000); disconnect(false)
    }
  } finally {
    F.writing = false
    renderStatus()
    if (F.handle === handle && !F.conflict && dirty()) scheduleWrite(F.error ? 3000 : 250)
  }
}

// ---- 외부 변경 감지 -------------------------------------------------------------
const shellPart = (html) => { const l = html && locateDocBlock(html); return l ? html.slice(0, l.start) + html.slice(l.end) : html }
async function diskChanged(handle, file) {
  const text = await file.text()
  if (F.handle !== handle) return
  const block = extractDocBlock(text)
  if (block !== null && normBlock(block) === normBlock(F.lastBody)) {
    // 문서는 그대로 — 앱 코드나 시각만 바뀌었다. 새 셸을 받아들이고 계속 쓴다.
    const codeChanged = shellPart(text) !== shellPart(F.shell)
    F.shell = text
    F.stamp = stampOf(file)
    if (codeChanged) toast(tt('파일의 앱 코드가 바뀌었습니다. 새로고침하면 새 코드가 적용됩니다.'), 5000)
    return
  }
  const incoming = block ? parseDocText(block) : null
  if (!incoming) { F.conflict = { kind: 'invalid' }; showConflict(); renderStatus(); return }
  if (!dirty()) { applyDisk(incoming, text, file); toast(tt('파일에서 바뀐 내용을 불러왔습니다')); return }
  F.conflict = { kind: 'both' }
  showConflict()
  renderStatus()
}
/** 디스크의 문서를 화면에 반영. 실행 취소로 이전 상태로 돌아갈 수 있다. */
function applyDisk(incoming, text, file) {
  const caret = captureCaret(), scroll = ui.scroller.scrollTop
  endRun()
  checkpoint()
  incoming.assets = { ...S.doc.assets, ...incoming.assets }
  S.doc = incoming
  S.rev++
  S.savedRev = S.rev
  F.shell = text
  F.stamp = F.seen = stampOf(file)
  F.lastBody = extractDocBlock(text)
  F.conflict = null
  F.error = null
  F.savedAt = new Date()
  hideBanner()
  closeMenu(); hideFmt()
  if (!pageById(S.pageId)) S.pageId = S.doc.home
  renderAll()
  ui.scroller.scrollTop = scroll
  if (caret) focusEditable(caret.key, caret.offset)
  clearDraft()
}
function startPolling() { clearInterval(F.poll); F.poll = setInterval(pollDisk, 1000) }
function pollDisk() {
  if (!F.handle || F.pollQueued || F.flushQueued || F.writing || document.hidden) return
  F.pollQueued = true
  diskTask(async () => {
    F.pollQueued = false
    const handle = F.handle
    if (!handle) return
    let file
    try { file = await handle.getFile() } catch (err) {
      if (!F.error) { F.error = err; renderStatus(); toast(tt('연결된 파일을 읽을 수 없습니다: {error}', { error: err.message || err.name }), 5000) }
      return
    }
    if (F.error && F.error.name === 'NotFoundError') F.error = null
    if (sameStamp(F.seen, file)) return
    F.seen = stampOf(file)
    F.conflict = null
    await diskChanged(handle, file)
    if (!F.conflict) hideBanner()
    renderStatus()
    if (!F.conflict && dirty()) scheduleWrite()
  })
}
function showConflict() {
  const c = F.conflict
  if (!c || !F.handle) return hideBanner()
  const name = F.handle.name
  const msg = c.kind === 'invalid'
    ? tt('{name}의 문서 블록을 읽을 수 없습니다. 다른 프로그램이 고치는 중이거나 JSON이 깨졌습니다. 파일이 바로잡히면 자동으로 다시 불러오며, 그동안 저장은 멈춥니다.', { name })
    : tt('{name}이(가) 다른 곳에서 바뀌었는데, 여기에도 아직 저장되지 않은 변경이 있습니다.', { name })
  ui.banner.replaceChildren(...[h('span', null, svgIcon('triangle-alert')), h('span', { class: 'grow' }, msg),
    c.kind === 'both' && h('button', { onclick: () => resolveConflict('disk') }, tt('파일 내용 불러오기')),
    h('button', { class: 'primary', onclick: () => resolveConflict('mine') }, tt('내 버전으로 덮어쓰기'))].filter(Boolean))
  ui.banner.hidden = false
}
function hideBanner() { if (ui.banner) { ui.banner.hidden = true; ui.banner.textContent = '' } }
function resolveConflict(which) {
  return diskTask(async () => {
    const handle = F.handle
    if (!handle) return
    const file = await handle.getFile(), text = await file.text()
    if (which === 'disk') {
      const block = extractDocBlock(text), incoming = block ? parseDocText(block) : null
      if (!incoming) { toast(tt('파일의 문서를 읽을 수 없습니다')); return }
      applyDisk(incoming, text, file)
      toast(tt('파일 내용을 불러왔습니다. Ctrl+Z로 내 버전으로 돌아갈 수 있습니다.'), 4000)
    } else {
      if (locateDocBlock(text)) F.shell = text // 셸이 망가졌으면 마지막으로 알던 셸로 파일 전체를 복구한다
      F.stamp = F.seen = stampOf(file)
      F.conflict = null
      hideBanner()
      if (!dirty()) S.savedRev = -1
    }
  }).then(() => { renderStatus(); if (which === 'mine') flush() })
}

