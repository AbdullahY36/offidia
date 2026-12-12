// ---- 연결: 파일 핸들 얻기, 권한, 기억 --------------------------------------------
// 핸들은 IndexedDB에 docId+파일 이름으로 기억해, 다음에 열 때는 파일 선택 없이 권한 확인만 한다.
// 주의: file:// 에서 열린 HTML들은 IndexedDB 저장소를 공유한다(Chrome). 그래서 되살린 핸들은
// 이름이 지금 파일과 같고, 그 파일의 문서 docId가 지금 문서와 같을 때만 쓴다(adopt에서 검사).
function idb(op, key, val) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('offidia-handles', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('h')
    req.onerror = () => reject(req.error)
    req.onsuccess = () => {
      const db = req.result
      try {
        const tx = db.transaction('h', op === 'get' ? 'readonly' : 'readwrite')
        const st = tx.objectStore('h')
        const r = op === 'get' ? st.get(key) : op === 'put' ? st.put(val, key) : st.delete(key)
        r.onsuccess = () => resolve(r.result)
        r.onerror = () => reject(r.error)
        tx.oncomplete = () => db.close()
      } catch (err) { db.close(); reject(err) }
    }
  })
}
const handleKey = (name) => S.doc.docId + '\u001f' + name
const isRealHandle = (x) => typeof FileSystemFileHandle !== 'undefined' && x instanceof FileSystemFileHandle
async function persistHandle(handle) { if (isRealHandle(handle)) { try { await idb('put', handleKey(handle.name), handle) } catch { /* 다음에 다시 고르면 된다 */ } } }
async function forgetHandle(name) { try { await idb('delete', handleKey(name)) } catch { /* 무시 */ } }
async function rememberedHandle() {
  if (!hasFsa || !FILE_NAME) return null
  try { const x = await idb('get', handleKey(FILE_NAME)); return isRealHandle(x) && x.name === FILE_NAME ? x : null } catch { return null }
}
async function ensureWrite(handle, interactive) {
  try { if ((await handle.queryPermission({ mode: 'readwrite' })) === 'granted') return true } catch { /* 무시 */ }
  if (!interactive) return false
  // 사용자가 거절하면 그대로 따른다. 요청 자체가 실패했을 때(사용자 제스처 만료)만 아래에서 다시 묻는다.
  try { return (await handle.requestPermission({ mode: 'readwrite' })) === 'granted' } catch { /* 제스처 만료 */ }
  // 새 클릭(사용자 제스처) 안에서 한 번 더 요청한다
  return !!(await modal({ title: tt('쓰기 권한 허용'), body: tt('{name}에 편집 내용을 저장하려면 쓰기 권한이 필요합니다.', { name: handle.name }),
    actions: [{ label: tt('취소'), value: false }, { label: tt('권한 허용'), primary: true,
      run: () => handle.requestPermission({ mode: 'readwrite' }).then((p) => p === 'granted', () => false) }] }))
}
// 이 페이지 자신의 파일이 마지막으로 담고 있던 문서 블록: 연 때의 글(BOOT_BLOCK)과, 그 파일에 이어 읽고 쓴 마지막 글(연결을 끊을 때 남긴다).
// 기억한 핸들(IndexedDB)은 docId와 파일 이름으로만 찾는다. file:// 로 연 HTML들은 저장소를 함께 쓰므로, 이름과 docId가 같은
// 다른 폴더의 파일(같은 배포본에서 나온 사본, 시작 문서 그대로인 다른 빌드)이 기억돼 있을 수 있다. 그 파일에 이으면 그 문서가
// 화면을 덮고 편집이 그 파일에 저장된다. 그래서 기억한 핸들은 이 글과 같은 파일일 때만 쓴다(adopt의 own).
let ownBody = null
const isOwnBlock = (b) => b != null && (normBlock(b) === normBlock(BOOT_BLOCK) || (ownBody != null && normBlock(b) === normBlock(ownBody)))
/**
 * 핸들을 이 문서의 저장 대상으로 삼는다. 파일이 이 문서인지(docId), 열어 둔 뒤 바뀌었는지 확인하고,
 * 필요하면 묻는다. interactive가 아니면 묻지 않고, 물어야 할 상황이면 연결하지 않는다.
 * trusted: 이 파일에서 직접 이어 둔 대상(클라우드)이라 다른 문서가 들어 있어도 저장 안 된 변경이 없으면 묻지 않고 불러온다.
 * own: 기억한 핸들 — 이 페이지 자신의 파일(isOwnBlock)이 아니면 묻지도 잇지도 않고 false(부르는 쪽이 파일 선택으로 넘어간다).
 * 묻지 않고(interactive가 아닐 때) 이 파일에 없던 문서를 불러오면 S.carried에 남긴다: 위쪽의 [버리기]로 이 파일의 문서로 돌아간다.
 */
async function adopt(handle, interactive, trusted = false, own = false) {
  if (!(await ensureWrite(handle, interactive))) { if (interactive) toast(tt('쓰기 권한이 없어 연결하지 못했습니다')); return false }
  let file, text
  try { file = await handle.getFile(); text = await file.text() } catch (err) {
    if (interactive) toast(tt('파일을 읽을 수 없습니다: {error}', { error: err.message || err.name }))
    return false
  }
  const block = extractDocBlock(text)
  if (own && !isOwnBlock(block)) return false
  const say = (title, body) => interactive && modal({ title, body, actions: [{ label: tt('확인'), value: true, primary: true }] })
  if (block === null) { await say(tt('offidia 문서가 아닙니다'), tt('{name}에는 문서 블록(#{id})이 없습니다. 지금 열려 있는 이 HTML 파일을 선택하세요.', { name: handle.name, id: DOC_BLOCK_ID })); return false }
  const disk = block ? parseDocText(block) : null
  if (block && !disk) { await say(tt('문서를 읽을 수 없습니다'), tt('{name}의 문서 JSON이 손상되어 있어 연결하지 않았습니다. 파일을 고친 뒤 다시 시도하세요.', { name: handle.name })); return false }
  let action = disk ? 'keep' : 'overwrite' // 빈 문서 블록(새 셸)이면 지금 문서를 써 넣는다
  if (disk && docText(disk) !== docText(S.doc)) {
    if ((disk.docId === S.doc.docId || trusted) && !dirty()) action = 'load' // 열어 둔 뒤 파일이 바뀌었다
    else if (!interactive) return false
    else if (disk.docId !== S.doc.docId) {
      action = await modal({ title: tt('다른 문서가 들어 있는 파일입니다'), body: tt('{name}에는 “{title}” 문서가 들어 있습니다. 어떻게 할까요?', { name: handle.name, title: disk.title }),
        actions: [{ label: tt('취소'), value: null }, { label: tt('그 파일 내용 열기'), value: 'load' }, { label: tt('지금 내용으로 덮어쓰기'), value: 'overwrite', danger: true }] })
    } else {
      action = await modal({ title: tt('파일이 바뀌어 있습니다'), body: tt('{name}이(가) 이 화면을 연 뒤에 바뀌었고, 여기에도 저장 안 된 변경이 있습니다.', { name: handle.name }),
        actions: [{ label: tt('취소'), value: null }, { label: tt('파일 내용 불러오기'), value: 'load' }, { label: tt('내 변경으로 덮어쓰기'), value: 'overwrite', danger: true }] })
    }
    if (!action) return false
  }
  disconnect(false)
  if (!handle.cloud) cloudForget() // 저장 대상은 하나: 로컬 파일을 고르면 다음에 열 때도 클라우드가 아니라 이 파일에 잇는다
  F.handle = handle
  F.shell = text
  F.stamp = F.seen = stampOf(file)
  F.lastBody = block
  F.own = !handle.cloud && isOwnBlock(block)
  if (action === 'load') {
    applyDisk(disk, text, file)
    S.carried = !interactive && !isOwnBlock(block) ? { from: handle.cloud ? CLOUD[handle.cloud].name : handle.name, cloud: !!handle.cloud } : null
    if (interactive) toast(tt('파일의 최신 내용을 불러왔습니다'))
  }
  if (action === 'overwrite') S.savedRev = -1
  void persistHandle(handle)
  startPolling()
  renderStatus()
  if (dirty()) flush()
  return true
}
// 파일 선택 창의 시작 위치.
// 이 API는 경로 문자열로 시작 폴더를 정할 수 없다(startIn은 정해진 폴더 이름이나 이미 가진 핸들만 받는다).
// file:// 로 연 페이지는 자기 자신의 핸들이 없으므로 처음에는 "이 파일이 있는 폴더"를 지정할 수 없다. 그래서:
//  · 기억해 둔 핸들이 있으면 startIn으로 넘긴다 → 그 파일이 있는 폴더에서 열린다.
//  · 선택 창 id를 파일마다 따로 둔다 → 브라우저가 파일별로 마지막 폴더를 기억한다.
//  · 처음에는 이 파일의 전체 경로를 클립보드에 넣어, 파일 이름 칸에 붙여넣고 Enter로 바로 열 수 있게 한다.
const PICKER_ID = 'offidia-' + cyrb53(location.origin + location.pathname).toString(36) // 영숫자·-·_ 32자 이내
/** file:// 로 열렸을 때 이 파일의 운영체제 경로. 다른 프로토콜이면 ''. */
const FILE_PATH = (() => {
  if (location.protocol !== 'file:') return ''
  try {
    const p = decodeURIComponent(location.pathname)
    if (location.host) return '\\\\' + location.host + p.replace(/\//g, '\\') // \\서버\공유\…
    if (/^\/[A-Za-z]:\//.test(p)) return p.slice(1).replace(/\//g, '\\') // C:\…
    return p // macOS, Linux
  } catch { return '' }
})()
const IS_WINDOWS_PATH = /^([A-Za-z]:\\|\\\\)/.test(FILE_PATH)
function copyQuiet(text) {
  try { if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text).then(() => true, () => false) } catch { /* 무시 */ }
  return Promise.resolve(false)
}
async function pickAndAdopt(startHandle) {
  const opts = { id: PICKER_ID, multiple: false,
    types: [{ description: tt('offidia 문서 (HTML)'), accept: { 'text/html': ['.html', '.htm'] } }] }
  if (startHandle) opts.startIn = startHandle
  let handle
  try {
    [handle] = await window.showOpenFilePicker(opts)
  } catch (err) {
    if (err.name === 'AbortError') return false
    if (!startHandle) { toast(tt('파일을 열 수 없습니다: {error}', { error: err.message })); return false }
    // 기억해 둔 파일이 옮겨졌거나 지워졌으면 시작 위치 없이 한 번 더
    try { [handle] = await window.showOpenFilePicker({ ...opts, startIn: undefined }) } catch (e2) {
      if (e2.name !== 'AbortError') toast(tt('파일을 열 수 없습니다: {error}', { error: e2.message }))
      return false
    }
  }
  return adopt(handle, true)
}
/** 연결 안내. true: 연결됨, false: 연결 없이 편집, null: 취소. */
async function connectFlow() {
  if (S.detached) return newDocSaveFlow()
  const name = FILE_NAME || tt('이 HTML 파일')
  const startHandle = await rememberedHandle()
  const copyPath = !startHandle && IS_WINDOWS_PATH
  const where = startHandle
    ? h('p', null, tt('선택 창은 이 파일이 있는 폴더에서 열립니다.'))
    : FILE_PATH
      ? h('div', null,
        h('p', null, copyPath
          ? tt('“파일 선택”을 누르면 이 파일의 경로가 클립보드에 복사됩니다. 선택 창의 파일 이름 칸에 Ctrl+V를 누르고 Enter를 누르면 바로 열립니다.')
          : tt('선택 창에서 아래 위치의 파일을 고르세요. (macOS는 Cmd+Shift+G로 경로를 붙여넣을 수 있습니다.)')),
        h('p', { style: 'font-family:var(--mono);font-size:12px;background:var(--code-bg);padding:6px 8px;border-radius:5px;word-break:break-all;color:var(--fg)' }, FILE_PATH))
      : null
  const v = await modal({ title: tt('이 파일에 실시간 저장'), body: h('div', null,
    h('p', { html: tt('편집 내용을 <b>{name}</b>에 바로 저장하려면 브라우저에 이 파일의 쓰기 권한을 줘야 합니다. 지금 열려 있는 이 HTML 파일을 고르세요.', { name: escapeHtml(name) }) }),
    where,
    h('p', null, tt('파일을 이 창으로 끌어다 놓아도 연결됩니다. 한 번 연결하면 다음부터는 권한 확인만 하면 됩니다.')),
    h('p', null, tt('여러 기기에서 쓰려면 “클라우드…”로 Dropbox나 Google Drive에 저장할 수도 있습니다.'))),
  actions: [{ label: tt('취소'), value: null }, { label: tt('연결 없이 편집'), value: 'local' }, { label: tt('클라우드…'), value: 'cloud' }, { label: tt('파일 선택…'), value: 'pick', primary: true }] })
  if (v === 'pick') {
    if (copyPath) await copyQuiet(FILE_PATH) // 클릭(사용자 제스처) 안에서, 선택 창을 열기 전에
    return (await pickAndAdopt(startHandle)) ? true : null
  }
  if (v === 'cloud') return (await cloudConnectFlow(cloudLink())) ? true : null
  return v === 'local' ? false : null
}
/** 새 문서(S.detached)의 연결 안내: 지금 열린 HTML 파일이 아니라 새 파일이나 클라우드에 처음 저장한다(그 파일의 문서를 덮어쓰지 않게).
 *  true: 연결됨, false: 연결 없이 편집, null: 취소. */
async function newDocSaveFlow() {
  const v = await modal({ title: tt('새 문서 저장'), body: h('div', null,
    h('p', null, tt('이 문서는 아직 어디에도 저장되지 않은 새 문서입니다. 새 HTML 파일로 저장하면 이후의 편집 내용이 그 파일에 실시간으로 저장됩니다.')),
    h('p', null, tt('지금 열려 있는 HTML 파일과 그 안의 문서는 바뀌지 않습니다.'))),
  actions: [{ label: tt('취소'), value: null }, { label: tt('연결 없이 편집'), value: 'local' }, { label: tt('클라우드…'), value: 'cloud' }, { label: tt('새 파일로 저장…'), value: 'save', primary: true }] })
  if (v === 'save') return (await saveAsNewFile()) ? true : null
  if (v === 'cloud') return (await cloudConnectFlow(cloudLink())) ? true : null
  return v === 'local' ? false : null
}
/** 지금 문서를 담은 새 HTML 파일을 만들고(저장 위치를 고른다) 그 파일에 잇는다. 이후 편집은 그 파일에 실시간으로 저장된다. */
async function saveAsNewFile() {
  if (typeof window.showSaveFilePicker !== 'function') { downloadCopy(); return false }
  let handle
  try {
    handle = await window.showSaveFilePicker({ id: PICKER_ID, suggestedName: fileSafe(S.doc.title) + '.html',
      types: [{ description: tt('offidia 문서 (HTML)'), accept: { 'text/html': ['.html', '.htm'] } }] })
  } catch (err) {
    if (err.name !== 'AbortError') toast(tt('파일을 저장할 수 없습니다: {error}', { error: err.message }))
    return false
  }
  try {
    const w = await handle.createWritable()
    await w.write(serializeFromPristine(S.doc))
    await w.close()
  } catch (err) { toast(tt('파일을 저장할 수 없습니다: {error}', { error: err.message || err.name })); return false }
  if (!(await adopt(handle, true))) return false
  toast(tt('{name}에 저장했습니다. 이제 이 파일에 실시간으로 저장됩니다.', { name: handle.name }), 4000)
  return true
}
function disconnect(forget) {
  clearInterval(F.poll)
  clearTimeout(F.timer)
  const old = F.handle
  if (old && F.own && F.lastBody != null) ownBody = F.lastBody // 이 페이지 자신의 파일: 끊은 뒤 다시 이을 때 알아보게
  Object.assign(F, { handle: null, shell: null, stamp: null, seen: null, lastBody: null, conflict: null, error: null, firstPending: 0, own: false })
  hideBanner()
  if (forget && old) { if (old.cloud) cloudForget(); else void forgetHandle(old.name) }
  renderStatus()
}
