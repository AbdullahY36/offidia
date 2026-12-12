// ===================================================================
// 클라우드 저장: Dropbox · Google Drive에 이 문서를 실시간으로 저장한다 (서버 없음)
// ===================================================================
// 브라우저가 클라우드 API를 직접 부른다. 로컬 동기화 프로그램도, 따로 띄우는 서버도 쓰지 않는다.
// · file:// 로 연 페이지에서도 된다. 두 곳 모두 Origin null 요청에 CORS를 열어 두었고, 로그인도 등록된
//   주소(리다이렉트)가 필요 없는 방식을 쓴다: Dropbox는 PKCE + 코드 붙여넣기, Google은 기기 코드(google.com/device).
// · 저장 엔진(sync-file.js)은 그대로 쓴다. 클라우드 파일을 "파일 핸들처럼 생긴 것"(cloudHandle)으로 감싸 F.handle에 꽂는다.
//   다른 점은 셋이다. 스탬프가 서버의 버전(rev)이고, 쓰기가 "마지막으로 본 버전일 때만"이라 그 사이 다른 기기가
//   저장했으면 ConflictError → 기존 충돌 처리로 간다. 저장 · 감시 간격(CLOUD_PACE)이 로컬보다 느긋하다.
// · 클라우드에는 로컬과 같은 완전한 offidia HTML을 둔다(내려받아 바로 열 수 있다). 연결된 동안은 클라우드에만 쓴다.
// · 앱 등록: 공급자마다 한 번 앱을 등록해 키를 얻는다. CLOUD_BUILTIN에 적어 두면 쓰는 사람은 로그인만 하면 되고,
//   비워 두면 연결 대화상자에서 넣는다(이 브라우저의 localStorage). Google의 클라이언트 보안 비밀은
//   "TV 및 입력 제한 기기" 유형의 값이라 원래 비밀로 지킬 수 없다는 전제다(Google 문서도 그렇게 본다).
// · 저장 자리(localStorage. 문서 · 저장 파일 · 내보내기에는 들어가지 않는다):
//     offidia:cloud-apps            { dropbox: { appKey }, gdrive: { clientId, clientSecret } } — 대화상자에서 넣은 앱 키
//     offidia:cloud-auth:<공급자>    { refresh, access, exp, account } — 로그인 토큰
//     offidia:cloud-link:<시작 docId> { p, id, name } — 이 HTML 파일로 열면 이어 붙을 클라우드 파일.
//       시작 docId는 부팅 때 문서의 것(cloudHome)이다. 클라우드에서 다른 문서를 열어도 이 파일을 다시 열면 그 문서로 이어진다.
//   file:// 로 연 HTML들은 저장소를 함께 쓴다(Chrome). 그래서 권한을 가장 좁게 받는다:
//   Dropbox는 App folder(앱 폴더만), Google은 drive.file(offidia가 만든 파일만).
const CLOUD_BUILTIN = { dropbox: { appKey: '' }, gdrive: { clientId: '', clientSecret: '' } }
const CLOUD = {} // 공급자: cloud-dropbox.js · cloud-gdrive.js가 채운다
// 저장 · 감시 간격(ms): 저장마다 파일 전체를 올리고, 감시도 요청 한 번이라 로컬(LOCAL_PACE)보다 느긋하게 둔다
const CLOUD_PACE = { write: 1500, max: 6000, again: 1500, retry: 5000, poll: 4000 }
const CLOUD_TIMEOUT = 20000, CLOUD_UPLOAD_TIMEOUT = 120000
const CLOUD_APPS_KEY = 'offidia:cloud-apps'
let cloudHome = '' // 부팅 때 문서의 docId (boot에서 정한다)
let cloudResuming = null
const cloudLinkKey = () => 'offidia:cloud-link:' + (cloudHome || S.doc.docId)
const cloudAuthKey = (id) => 'offidia:cloud-auth:' + id

function cloudError(name, message) { const e = new Error(message); e.name = name; return e }
const cloudErrMsg = (e) => (e && e.message) || String(e)

// ---- 앱 키 ----
/** 공급자의 앱 설정: 코드에 적힌 값이 먼저, 없으면 이 브라우저에 넣은 값 */
function cloudApp(id) {
  const saved = lsGet(CLOUD_APPS_KEY, null), mine = isObj(saved) && isObj(saved[id]) ? saved[id] : {}, out = {}
  for (const f of CLOUD[id].fields) out[f.key] = str(CLOUD_BUILTIN[id] && CLOUD_BUILTIN[id][f.key]).trim() || str(mine[f.key]).trim()
  return out
}
const cloudBuiltin = (id) => CLOUD[id].fields.every((f) => !!str(CLOUD_BUILTIN[id] && CLOUD_BUILTIN[id][f.key]).trim())
const cloudReady = (id) => { const a = cloudApp(id); return CLOUD[id].fields.every((f) => !!a[f.key]) }
/** 대화상자에서 넣은 앱 키를 저장한다. 값이 바뀌면 그 앱으로 받은 로그인은 쓸 수 없으니 지운다 */
function cloudSaveApp(id, vals) {
  if (cloudBuiltin(id)) return
  const before = JSON.stringify(cloudApp(id))
  const raw = lsGet(CLOUD_APPS_KEY, null), all = isObj(raw) ? raw : {}, v = {}
  for (const f of CLOUD[id].fields) { const s = str(vals[f.key]).trim(); if (s) v[f.key] = s }
  if (Object.keys(v).length) all[id] = v; else delete all[id]
  lsSet(CLOUD_APPS_KEY, Object.keys(all).length ? all : null)
  if (JSON.stringify(cloudApp(id)) !== before) cloudSetAuth(id, null)
}

// ---- 로그인 토큰 ----
function cloudAuth(id) { const a = lsGet(cloudAuthKey(id), null); return isObj(a) && typeof a.refresh === 'string' && a.refresh ? a : null }
function cloudSetAuth(id, a) { lsSet(cloudAuthKey(id), a) }
const cloudRefreshing = {}
/** 쓸 수 있는 접근 토큰. 만료가 1분 안이거나 force면 갱신 토큰으로 새로 받는다(동시에 부르면 한 번만) */
async function cloudAccess(id, force = false) {
  const a = cloudAuth(id)
  if (!a) throw cloudError('NotAllowedError', tt('{service}에 로그인하지 않았습니다', { service: CLOUD[id].name }))
  if (!force && a.access && a.exp > Date.now() + 60000) return a.access
  if (!cloudRefreshing[id]) {
    const p = (async () => {
      try {
        const t = await CLOUD[id].refresh(cloudApp(id), a.refresh)
        const cur = cloudAuth(id) || a
        cloudSetAuth(id, { ...cur, access: t.access, exp: t.exp, ...(t.refresh ? { refresh: t.refresh } : null) })
        return t.access
      } catch (e) {
        if (e && e.name === 'NotAllowedError') cloudSetAuth(id, null) // 갱신 토큰이 취소 · 만료됐다: 다시 로그인해야 한다
        throw e
      }
    })()
    cloudRefreshing[id] = p
    const clear = () => { if (cloudRefreshing[id] === p) delete cloudRefreshing[id] }
    p.then(clear, clear)
  }
  return cloudRefreshing[id]
}
/** 토큰을 붙여 요청한다. 401이면 토큰을 한 번 새로 받아 다시 보낸다. req: (token) => cloudFetch(...) */
async function cloudCall(id, req) {
  let res = await req(await cloudAccess(id))
  if (res.status === 401 && !CLOUD[id].fatal401(res)) res = await req(await cloudAccess(id, true))
  if (res.status === 401) throw cloudError('NotAllowedError', tt('{service} 권한이 없습니다', { service: CLOUD[id].name }) + (CLOUD[id].errText(res) ? ` (${CLOUD[id].errText(res)})` : ''))
  return res
}
/** 시간 제한이 있는 fetch. 본문까지 읽어 { status, ok, headers, body, json() }를 돌려준다. 연결 실패는 NetworkError */
async function cloudFetch(url, opt = {}) {
  const { timeout = CLOUD_TIMEOUT, ...rest } = opt
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), timeout)
  try {
    const r = await fetch(url, { ...rest, signal: ctl.signal, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' })
    const body = await r.text()
    return { status: r.status, ok: r.ok, headers: r.headers, body, json() { try { return JSON.parse(body) } catch { return null } } }
  } catch (e) {
    throw cloudError('NetworkError', e && e.name === 'AbortError' ? tt('클라우드가 응답하지 않습니다(시간 초과)') : tt('클라우드에 연결할 수 없습니다(네트워크를 확인하세요)'))
  } finally { clearTimeout(timer) }
}
// PKCE(RFC 7636): 브라우저 안에서 비밀키 없이 로그인 코드를 토큰으로 바꾼다
const b64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
function pkceVerifier() { const a = new Uint8Array(32); crypto.getRandomValues(a); return b64url(a) }
async function pkceChallenge(v) { return b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)))) }
const utf8Len = (s) => new TextEncoder().encode(s).length

// ---- 클라우드 파일 = 파일 핸들처럼 생긴 것 ------------------------------------------------
// sync-file.js · sync-connect.js가 쓰는 모양: name, getFile() → { name, size, lastModified, rev, text() },
// queryPermission/requestPermission, 그리고 클라우드만의 save(text, stamp) → 새 파일 정보.
// ref: { id, name, path? } — 공급자가 파일을 가리키는 값. 정보를 받을 때마다 이름 · 경로를 새로 고친다(다른 곳에서 바꿨을 수 있다).
function cloudHandle(id, ref) {
  const P = CLOUD[id]
  const hd = {
    kind: 'file', cloud: id, ref: { id: ref.id, name: ref.name || '', ...(ref.path ? { path: ref.path } : null) }, name: ref.name || '', pace: CLOUD_PACE,
    note(m) { if (m && m.name) hd.name = hd.ref.name = m.name; if (m && m.path) hd.ref.path = m.path; return m },
    async queryPermission() { return cloudAuth(id) ? 'granted' : 'prompt' },
    async requestPermission() { return cloudAuth(id) ? 'granted' : 'denied' },
    async getFile() {
      const m = hd.note(await P.stat(hd.ref))
      const file = { name: hd.name, size: m.size, lastModified: m.modified, rev: m.rev,
        // 내려받은 내용의 버전으로 스탬프를 맞춘다(정보를 본 뒤 내려받기 전에 또 바뀌었을 수 있다)
        async text() { const r = hd.note(await P.read(hd.ref, m)); file.rev = r.rev; file.size = r.size; file.lastModified = r.modified; return r.text } }
      return file
    },
    async save(text, stamp) {
      const m = hd.note(await P.write(hd.ref, text, stamp && stamp.r))
      return { name: hd.name, size: m.size, lastModified: m.modified, rev: m.rev }
    },
  }
  return hd
}

// ---- 이 HTML 파일이 이어 붙을 클라우드 파일 ----
function cloudLink() { const l = lsGet(cloudLinkKey(), null); return isObj(l) && CLOUD[l.p] && typeof l.id === 'string' && l.id ? l : null }
function cloudRemember(hd) { lsSet(cloudLinkKey(), { p: hd.cloud, id: hd.ref.id, name: hd.name, ...(hd.ref.path ? { path: hd.ref.path } : null) }) }
function cloudForget() { lsSet(cloudLinkKey(), null) }

/**
 * 기억해 둔 클라우드 파일에 다시 잇는다. interactive가 아니면 묻지 않고, 물어야 하면 잇지 않는다.
 * 이 파일에서 직접 이은 것이라 클라우드의 문서가 다른 문서여도(다른 기기에서 처음 연 경우) 저장 안 된 변경이 없으면 불러온다.
 */
function cloudResume(interactive) {
  const link = cloudLink()
  if (!link || F.handle) return Promise.resolve(!!(F.handle && F.handle.cloud))
  if (cloudDraftPending()) return Promise.resolve(false) // 임시본을 어떻게 할지 먼저 고른다(이으면 클라우드 내용으로 바뀐다)
  if (cloudResuming) return cloudResuming
  const p = (async () => {
    const P = CLOUD[link.p]
    if (!cloudReady(link.p) || !cloudAuth(link.p)) return interactive ? cloudConnectFlow(link) : false
    const hd = cloudHandle(link.p, link)
    try { await hd.getFile() } catch (e) {
      if (e && e.name === 'NotAllowedError') return interactive ? cloudConnectFlow(link) : false
      if (e && e.name === 'NotFoundError') { cloudForget(); toast(tt('{service}에서 이어 둔 파일({name})을 찾을 수 없어 연결을 지웠습니다', { service: P.name, name: link.name }), 6000); return false }
      if (interactive) toast(cloudErrMsg(e), 5000)
      return false
    }
    if (F.handle) return false // 기다리는 동안 다른 연결이 생겼다
    const ok = await adopt(hd, interactive, true)
    if (ok) {
      cloudRemember(hd)
      if (S.doc.docId !== cloudHome && ui.banner.hidden) checkDraft() // 다른 문서를 불러왔다: 그 문서의 임시본도 살핀다
    }
    return ok
  })()
  cloudResuming = p
  const clear = () => { if (cloudResuming === p) cloudResuming = null }
  p.then(clear, clear)
  return p
}
/** 임시본 복구 띠가 떠 있다(아직 고르지 않았다) */
const cloudDraftPending = () => !!ui.banner && !ui.banner.hidden && !!lsGet(draftKey(), null)
/** 임시본 안내(checkDraft)에서 고른 뒤: 복구했으면 물어 가며, 버렸으면 조용히 클라우드에 잇는다 */
function cloudAfterDraft(restored) { if (!F.handle && cloudLink()) void cloudResume(restored) }
// 오프라인이라 부팅 때 잇지 못했으면, 다시 온라인이 될 때 잇는다(묻지 않음 · 저장 안 된 변경이 있으면 잇지 않음)
addEventListener('online', () => { if (S.doc && ui.banner && !F.handle && cloudLink()) void cloudResume(false) })
