// ---- 가져오기: 노션 API ---------------------------------------------------------------------
// 노션 내보내기 zip 없이, 노션 통합(Integration)의 토큰으로 페이지 · 데이터베이스를 직접 읽어 온다. 서버는 쓰지 않는다.
// · api.notion.com과 노션의 첨부 파일 저장소(S3)는 CORS를 열어 두었다(Origin null 포함) → file:// 로 연 페이지에서도 브라우저가 직접 부른다.
// · 토큰: 내부 통합(Internal integration)의 시크릿(ntn_… · secret_…). 공개 통합의 OAuth는 토큰 교환에 client_secret이 필요해 서버 없이 쓸 수 없다.
//   통합은 사용자가 노션에서 연결(⋯ › 연결)해 준 페이지와 그 하위만 본다. "이 브라우저에 기억"을 켜면 localStorage NOTION_KEY에
//   { token }으로 둔다. 문서 · 저장 파일 · 내보내기에는 들어가지 않는다.
// · API 버전은 NOTION_VERSION으로 고정한다(데이터베이스 = 데이터 소스 묶음, archived 대신 in_trash).
//   2026-12-01부터는 검색 · 데이터 소스 조회가 filter_properties 없이는 제목 속성만 돌려주므로, 올릴 때는 그 처리를 함께 해야 한다.
// · 속도: 통합당 평균 초당 3회(요금제마다 다름). 요청 시작 사이를 NOTION_PACE.gap만큼 띄우고, 429 · 529 · 5xx는 Retry-After(없으면 점점 길게)만큼
//   쉬고 다시 보낸다. 요청은 차례로 하나씩 보낸다.
// · 노션에 올린 파일(그림 · 첨부 · 아이콘 · 커버 · 파일 속성)의 주소는 1시간 뒤 만료된다 → 만나는 즉시 내려받아 자산으로 담는다
//   (NOTION_FILE_MAX보다 크면 건너뛴다). 바깥 주소(external)는 링크 그대로 둔다.
// 흐름: 토큰 → 검색(통합이 볼 수 있는 페이지 · 데이터 소스) → 맨 위 항목 고르기 → 읽기(네트워크는 여기까지. 문서는 그대로라 취소해도 남는 것이 없다)
//   → 넣기(실행 취소 한 번).
// 변환
//  - 블록: 중첩 → 들여쓰기(최대 8). 문단 · 제목 1~4(4는 3으로) · 토글 제목 · 목록 · 할 일 · 토글 · 인용 · 콜아웃 · 코드(캡션) · 수식 · 구분선 ·
//    목차 · 이동 경로 · 그림 · 동영상(YouTube · Vimeo 주소는 임베드) · 오디오 · PDF · 파일 · 북마크 · 링크 미리보기 · 임베드 · 표(머리글 행 · 열) ·
//    다단(2~5열, 너비 비율) · 동기화 블록 · 하위 페이지 · 데이터베이스(인라인 · 전체 페이지) · 페이지 링크.
//  - 서식 있는 글: 굵게 · 기울임 · 밑줄 · 취소선 · 코드 · 색 · 링크 · 인라인 수식 · 멘션(페이지 · 데이터베이스 → 페이지 멘션, 날짜 → 날짜 칩,
//    사람 → @이름 글자). 노션 페이지를 가리키는 링크도 함께 가져온 페이지면 페이지 멘션이 된다(아니면 노션 주소 링크).
//  - 데이터 소스 하나 = 데이터베이스 하나(한 DB에 소스가 여럿이면 "DB 이름 · 소스 이름"으로 하나씩). 행 = 행 페이지(본문은 o.bodies일 때).
//    속성: 제목 · 텍스트 · 숫자(형식) · 선택 · 다중 선택 · 상태(그룹) · 날짜(기간) · 체크박스 · URL · 이메일 · 전화번호 · 파일 · 생성/편집 일시 ·
//    ID(접두사) · 관계형(양방향 짝) · 롤업(계산 방식). 관계형 · 롤업은 대상 데이터베이스가 함께 들어올 때만 살아 있는 속성이고, 아니면 글자 · 값으로 남는다.
//    수식은 노션 식을 옮기지 않고 결과 값(숫자 · 글자 · 체크박스 · 날짜)으로, 사람은 다중 선택으로, 만든 사람 · 확인 · 장소는 글자로 담는다.
//  - 빠지는 것: 댓글, 데이터베이스 보기(표 보기 하나를 만든다), 버튼 속성, 템플릿 버튼, 링크된 데이터베이스(원본을 읽을 수 없을 때).
const NOTION_API = 'https://api.notion.com/v1'
const NOTION_VERSION = '2026-03-11'
const NOTION_KEY = 'offidia:notion' // { token } — "이 브라우저에 기억"을 켰을 때만
const NOTION_OPT_KEY = 'offidia:notion-opt' // { bodies } — 고르기 화면의 선택
const NOTION_HELP = 'https://www.notion.so/profile/integrations'
const NOTION_PACE = { gap: 340, retries: 6, timeout: 30000, fileTimeout: 120000 }
const NOTION_FILE_MAX = 20 * 1024 * 1024
const NOTION_NUM = { number: 'number', number_with_commas: 'comma', percent: 'percent', won: 'won', dollar: 'dollar' }
const NOTION_ROLLUP = { show_original: 'show', show_unique: 'show_unique', count: 'count', count_all: 'count', count_values: 'count_values',
  unique: 'unique', count_unique_values: 'unique', empty: 'empty', count_empty: 'empty', not_empty: 'not_empty', count_not_empty: 'not_empty',
  percent_empty: 'percent_empty', percent_not_empty: 'percent_not_empty', sum: 'sum', average: 'avg', median: 'median', min: 'min', max: 'max',
  range: 'range', checked: 'checked', unchecked: 'unchecked', percent_checked: 'percent_checked', percent_unchecked: 'percent_unchecked',
  earliest_date: 'earliest', latest_date: 'latest', date_range: 'date_range' }
let notionNext = 0 // 다음 요청을 보내도 되는 시각(ms). 모든 가져오기가 함께 쓴다(같은 통합의 한도는 하나다)

// ---- 요청 ----
function notionError(status, code, message) { const e = new Error(message); e.name = 'NotionError'; e.status = status; e.code = code || ''; return e }
const notionAbort = () => { const e = new Error(tt('가져오기를 취소했습니다')); e.name = 'AbortError'; return e }
/** 404 · 403 · 400: 그 항목만 건너뛰고 나머지는 계속 읽는다(401 · 네트워크 오류는 전체를 멈춘다) */
const notionSkippable = (e) => !!e && e.name === 'NotionError' && (e.status === 404 || e.status === 403 || e.status === 400)
function notionSleep(ms, signal) {
  return new Promise((res, rej) => {
    if (signal.aborted) { rej(notionAbort()); return }
    const on = () => { clearTimeout(t); rej(notionAbort()) }
    const t = setTimeout(() => { signal.removeEventListener('abort', on); res() }, ms)
    signal.addEventListener('abort', on, { once: true })
  })
}
function notionErrText(status, d) {
  const why = d && typeof d.message === 'string' && d.message ? ` (${d.message})` : ''
  if (status === 401) return tt('시크릿이 올바르지 않거나 만료되었습니다. 노션 통합의 내부 통합 시크릿을 다시 복사해 넣으세요')
  if (status === 403) return tt('통합에 읽기 권한이 없습니다. 통합 설정의 기능에서 "콘텐츠 읽기"를 켜세요') + why
  if (status === 404) return tt('찾을 수 없습니다. 통합에 연결되지 않았거나 지워진 항목입니다')
  if (status === 429) return tt('노션 요청 한도를 넘었습니다. 잠시 뒤 다시 시도하세요')
  return tt('노션 오류 {status}', { status }) + why
}
/** 노션 API 요청 하나(간격 맞추기 · 다시 보내기 포함) → 응답 JSON */
async function notionReq(C, method, path, body) {
  for (let attempt = 0; ; attempt++) {
    const now = Date.now(), at = Math.max(now, notionNext)
    notionNext = at + NOTION_PACE.gap
    if (at > now) await notionSleep(at - now, C.signal)
    if (C.signal.aborted) throw notionAbort()
    const ctl = new AbortController(), stop = () => ctl.abort(), timer = setTimeout(stop, NOTION_PACE.timeout)
    C.signal.addEventListener('abort', stop, { once: true })
    let res, data = null
    try {
      const headers = { Authorization: 'Bearer ' + C.token, 'Notion-Version': NOTION_VERSION }
      if (body) headers['Content-Type'] = 'application/json'
      res = await fetch(NOTION_API + path, { method, headers, body: body ? JSON.stringify(body) : undefined, signal: ctl.signal,
        credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' })
      data = await res.json().catch(() => null)
    } catch {
      if (C.signal.aborted) throw notionAbort()
      if (attempt < 2) { await notionSleep(1000 * (attempt + 1), C.signal); continue }
      throw notionError(0, 'network', tt('노션에 연결할 수 없습니다(네트워크를 확인하세요)'))
    } finally { clearTimeout(timer); C.signal.removeEventListener('abort', stop) }
    C.calls++
    // 읽기만 하므로(검색 · 조회도 POST지만 바꾸는 것이 없다) 한도 초과 · 서버 오류는 쉬었다가 다시 보낸다
    if ((res.status === 429 || res.status >= 500) && attempt < NOTION_PACE.retries) {
      const ra = Number(res.headers.get('Retry-After'))
      const ms = ra > 0 ? Math.min(60, ra) * 1000 : Math.min(30000, 1000 * 2 ** attempt)
      notionNext = Math.max(notionNext, Date.now() + ms)
      C.waits++
      continue
    }
    if (!res.ok) throw notionError(res.status, data && data.code, notionErrText(res.status, data))
    return isObj(data) ? data : {}
  }
}
/** 목록 응답을 끝까지(next_cursor) 모은다. GET은 주소에, POST는 본문에 커서를 싣는다 */
async function notionAll(C, method, path, body, onPage) {
  const out = []
  let cursor = null
  do {
    const r = method === 'GET'
      ? await notionReq(C, 'GET', path + (path.includes('?') ? '&' : '?') + 'page_size=100' + (cursor ? '&start_cursor=' + encodeURIComponent(cursor) : ''))
      : await notionReq(C, 'POST', path, { ...body, page_size: 100, ...(cursor ? { start_cursor: cursor } : null) })
    if (Array.isArray(r.results)) out.push(...r.results)
    if (onPage) await onPage(out.length)
    cursor = r.has_more && typeof r.next_cursor === 'string' && r.next_cursor ? r.next_cursor : null
  } while (cursor)
  return out
}

// ---- 값 도우미 ----
/** 노션 id(하이픈 있든 없든) → 하이픈 없는 소문자 32자. 아니면 '' */
const notionId = (s) => { const x = str(s).replace(/-/g, '').toLowerCase(); return /^[0-9a-f]{32}$/.test(x) ? x : '' }
const notionUrl = (nid) => 'https://www.notion.so/' + nid
const notionPlain = (arr) => (Array.isArray(arr) ? arr.map((r) => str(isObj(r) ? r.plain_text : '')).join('') : '')
const notionLive = (o) => isObj(o) && !o.in_trash && !o.archived
/** 페이지 · 데이터베이스 · 데이터 소스의 제목 */
function notionTitleOf(o) {
  if (!isObj(o)) return ''
  if (Array.isArray(o.title)) return notionPlain(o.title)
  for (const v of Object.values(isObj(o.properties) ? o.properties : {})) if (isObj(v) && v.type === 'title') return notionPlain(v.title)
  return ''
}
/** 'red' · 'red_background' → 블록 · 글자 색 이름('red' · 'red_bg'). 'default'는 null */
const notionColor = (c) => { c = str(c); return !c || c === 'default' ? null : validColor(c.replace(/_background$/, '_bg')) }
const notionOptColor = (c) => (COLOR_NAMES.includes(c) ? c : 'default')
const notionDate = (s) => (/^\d{4}-\d{2}-\d{2}/.test(str(s)) ? normDatePart(s) : '') // 시차가 붙은 시각은 이 컴퓨터의 시각으로
function notionDateVal(d) { if (!isObj(d)) return ''; const a = notionDate(d.start), b = notionDate(d.end); return a ? (b ? `${a}/${b}` : a) : '' }
const notionChip = (iso) => `<time data-date="${iso}">${escapeHtml(fmtDate(iso))}</time>`
const notionUserName = (u) => str(isObj(u) ? u.name : '').trim()
function notionLang(l) {
  l = str(l).toLowerCase().trim()
  if (l in LANG_ALIAS) return LANG_ALIAS[l]
  return l === 'shell' ? 'bash' : l
}
/** 노션 페이지를 가리키는 주소면 그 id(https://www.notion.so/이름-id · /id · app.notion.com/p/id) */
function notionLinkId(href) {
  let u
  try { u = new URL(href, 'https://www.notion.so') } catch { return '' }
  if (!/(^|\.)notion\.(so|site|com)$/i.test(u.hostname)) return ''
  const m = u.pathname.match(/([0-9a-f]{32}|[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\/?$/i)
  return m ? notionId(m[1]) : ''
}
function notionLink(href, inner) {
  const nid = notionLinkId(href)
  if (nid) return `<a data-notion="${nid}">${inner}</a>` // 넣을 때 페이지 멘션(함께 가져온 페이지) 또는 노션 주소로
  if (href.startsWith('#')) return inner // 노션 페이지 안의 블록 앵커: offidia에서는 #p/… 경로와 겹치므로 글자만
  const safe = safeHref(href.startsWith('/') ? 'https://www.notion.so' + href : href)
  return safe ? `<a href="${escapeHtml(safe)}">${inner}</a>` : inner
}
function notionMention(r) {
  const m = isObj(r.mention) ? r.mention : {}, v = isObj(m[m.type]) ? m[m.type] : {}, txt = escapeHtml(str(r.plain_text))
  switch (m.type) {
    case 'page': case 'database': { const nid = notionId(v.id); return nid ? `<a data-notion="${nid}">${txt || tt('제목 없음')}</a>` : txt }
    case 'date': { const a = notionDate(v.start), b = notionDate(v.end); return a ? notionChip(a) + (b ? ' → ' + notionChip(b) : '') : txt }
    case 'link_preview': case 'link_mention': { const url = httpUrl(v.url || v.href || r.href); return url ? `<a href="${escapeHtml(url)}">${txt || escapeHtml(url)}</a>` : txt }
    default: return txt // 사람(@이름) · 템플릿 멘션 · 사용자 지정 이모지(:이름:)
  }
}
/** 서식 있는 글 배열 → 인라인 HTML(정화는 넣을 때 normalizeBlock이 한다) */
function notionRich(arr) {
  let s = ''
  for (const r of Array.isArray(arr) ? arr : []) {
    if (!isObj(r)) continue
    const a = isObj(r.annotations) ? r.annotations : {}
    let inner = ''
    if (r.type === 'equation') { const tex = str(isObj(r.equation) ? r.equation.expression : '').trim(); if (tex) inner = `<span data-tex="${escapeHtml(tex)}">${escapeHtml(tex)}</span>` }
    else if (r.type === 'mention') inner = notionMention(r)
    else inner = escapeHtml(str(isObj(r.text) ? r.text.content : r.plain_text)).replace(/\n/g, '<br>')
    if (!inner) continue
    if (r.type !== 'equation') {
      if (a.code) inner = `<code>${inner}</code>`
      if (a.strikethrough) inner = `<s>${inner}</s>`
      if (a.underline) inner = `<u>${inner}</u>`
      if (a.italic) inner = `<i>${inner}</i>`
      if (a.bold) inner = `<b>${inner}</b>`
    }
    const col = notionColor(a.color)
    if (col) inner = `<span data-color="${col}">${inner}</span>`
    const href = r.type === 'text' && isObj(r.text) && isObj(r.text.link) ? str(r.text.link.url) : ''
    if (href) inner = notionLink(href, inner)
    s += inner
  }
  return s
}
/** 속성 값 하나 → 글자(관계형의 대상 DB가 없을 때 · 롤업 값 · 모르는 유형) */
function notionPropText(C, v) {
  if (!isObj(v)) return ''
  const x = v[v.type]
  switch (v.type) {
    case 'title': case 'rich_text': return notionPlain(x)
    case 'number': return typeof x === 'number' ? String(x) : ''
    case 'select': case 'status': return isObj(x) ? str(x.name) : ''
    case 'multi_select': return (Array.isArray(x) ? x : []).map((o) => str(o && o.name)).filter(Boolean).join(', ')
    case 'date': { const d = notionDateVal(x); return d ? fmtDateRange(d) : '' }
    case 'checkbox': return x ? '✓' : ''
    case 'url': case 'email': case 'phone_number': case 'created_time': case 'last_edited_time': return str(x)
    case 'people': return (Array.isArray(x) ? x : []).map(notionUserName).filter(Boolean).join(', ')
    case 'created_by': case 'last_edited_by': return notionUserName(x)
    case 'files': return (Array.isArray(x) ? x : []).map((f) => str(f && f.name)).filter(Boolean).join(', ')
    case 'formula': { const f = notionFormulaVal(x); return f === true ? '✓' : f === false || f === undefined ? '' : String(f) }
    case 'relation': return (Array.isArray(x) ? x : []).map((r) => notionTitleById(C, notionId(r && r.id))).filter(Boolean).join(', ')
    case 'rollup': { const r = notionRollupVal(C, x); return r === undefined ? '' : String(r) }
    case 'unique_id': return isObj(x) && Number.isInteger(x.number) ? (x.prefix ? x.prefix + '-' : '') + x.number : ''
    case 'verification': return isObj(x) ? ({ verified: tt('확인됨', null, 'verification'), expired: tt('만료됨', null, 'verification'), unverified: '' })[x.state] ?? str(x.state) : ''
    case 'place': return isObj(x) ? str(x.name) || str(x.address) : ''
    default: return ''
  }
}
function notionFormulaVal(f) {
  if (!isObj(f)) return undefined
  if (f.type === 'number') return typeof f.number === 'number' && Number.isFinite(f.number) ? f.number : undefined
  if (f.type === 'boolean') return f.boolean === true
  if (f.type === 'date') return notionDateVal(f.date) || undefined
  return str(f.string) || undefined
}
function notionRollupVal(C, r) {
  if (!isObj(r)) return undefined
  if (r.type === 'number') return typeof r.number === 'number' && Number.isFinite(r.number) ? r.number : undefined
  if (r.type === 'date') return notionDateVal(r.date) || undefined
  if (r.type === 'array') return (Array.isArray(r.array) ? r.array : []).map((v) => notionPropText(C, v)).filter(Boolean).join(', ') || undefined
  return undefined
}
/** 함께 읽은 페이지 · 검색에서 본 페이지의 제목 */
function notionTitleById(C, nid) {
  const nd = C.nodes.get(nid)
  if (nd) return nd.title || tt('제목 없음')
  const k = C.known.get(nid)
  return k ? notionTitleOf(k) || tt('제목 없음') : ''
}

// ---- 파일 ----
/** 노션에 올린 파일 하나를 내려받아 자산으로(같은 파일은 한 번만). 실패하면 건너뛴 항목에 적고 '' */
async function notionFetchAsset(C, url, kind, label) {
  if (!/^https:\/\//i.test(url)) return ''
  const key0 = url.split('?')[0]
  if (C.files.has(key0)) return C.files.get(key0)
  let out = ''
  const ctl = new AbortController(), stop = () => ctl.abort(), timer = setTimeout(stop, NOTION_PACE.fileTimeout)
  C.signal.addEventListener('abort', stop, { once: true })
  try {
    const res = await fetch(url, { signal: ctl.signal, credentials: 'omit', referrerPolicy: 'no-referrer' })
    if (!res.ok) throw new Error('HTTP ' + res.status)
    const len = Number(res.headers.get('Content-Length'))
    let blob = len > NOTION_FILE_MAX ? null : await res.blob()
    if (!blob || blob.size > NOTION_FILE_MAX) {
      C.skipped.push(tt('{label} — {size}로 커서 담지 않았습니다({max}까지)', { label, size: fmtBytes(blob ? blob.size : len), max: fmtBytes(NOTION_FILE_MAX) }))
      C.files.set(key0, '')
      return ''
    }
    const type = IMG_EXT[extOf(nameOfUrl(url))]
    if (kind === 'image' && !/^image\//.test(blob.type) && type) blob = new Blob([blob], { type }) // 형식을 밝히지 않은 그림
    const raw = await readAsDataURL(blob)
    const data = kind === 'image' ? await shrink(raw, blob.type).catch(() => raw) : raw
    if (!validAssetData(data) || (kind === 'image' && !/^data:image\//i.test(data))) throw new Error('형식') // i18n-ignore — 바로 아래 catch가 삼켜 화면에 나오지 않는다
    const key = (kind === 'image' ? 'img-' : 'file-') + cyrb53(data).toString(36)
    C.assets[key] = data
    C.stats.files++
    out = 'asset:' + key
  } catch {
    if (C.signal.aborted) throw notionAbort()
    C.skipped.push(tt('{label} — 노션에 올린 파일을 내려받지 못했습니다', { label }))
  } finally { clearTimeout(timer); C.signal.removeEventListener('abort', stop) }
  C.files.set(key0, out)
  return out
}
/** 파일 객체({ type: 'file' | 'external' | 'file_upload', … }) → src. 노션에 올린 것은 자산, 바깥 주소는 그대로 */
async function notionFileSrc(C, f, kind, label) {
  if (!isObj(f)) return ''
  if (f.type === 'external') return httpUrl(isObj(f.external) ? f.external.url : '')
  if (f.type === 'file') return notionFetchAsset(C, str(isObj(f.file) ? f.file.url : ''), kind, label)
  return ''
}
// 노션 기본 아이콘(노션 아이콘 고르기의 "아이콘" 탭)은 그림 파일이 아니라 이름 · 색이다({type:'icon', icon:{name, color}}, 예전에는
// https://www.notion.so/icons/이름_색.svg 주소). 그림은 노션의 것이라 담지 않고 offidia 선 아이콘(Lucide) 중 가장 가까운 것으로 바꾼다:
// 아래 표(뜻은 같은데 이름이 다른 것) → 같은 이름 · 예전 이름 → 이름 낱말로 검색(pageIconFor). 색은 같은 이름의 글자 색으로
// (노션 gray는 기본 색, lightgray는 회색).
// 표는 노션 아이콘 그림과 나란히 놓고 맞춰 본 것이다(노션은 이름 목록을 내놓지 않는다). 노션 이름이 다른 것을 뜻하는 것도 있다:
// check는 수표, mobile은 아기 침대 위 모빌, token은 동그라미 속 별.
const NOTION_ICON_MAP = {
  document: 'file-text', drafts: 'file-pen-line', compose: 'square-pen', chat: 'message-circle', comment: 'message-circle-plus',
  conversation: 'messages-square', thought: 'message-circle-more', people: 'users', graduate: 'graduation-cap', sync: 'refresh-cw',
  warning: 'triangle-alert', alert: 'circle-alert', 'exclamation-mark': 'circle-alert', fire: 'flame', attachment: 'paperclip', music: 'eighth-notes',
  mobile: 'baby', check: 'banknote', checkmark: 'circle-check', 'checkmark-square': 'square-check', token: 'circle-star', library: 'landmark',
  notification: 'bell-dot', tree: 'tree-deciduous', airplane: 'plane', train: 'train-front', close: 'x', add: 'circle-plus',
  translate: 'languages', flash: 'zap', emoji: 'face-slightly-smiling', robot: 'bot', location: 'navigation', gear: 'settings', redirect: 'arrow-big-right',
  'arrow-right': 'circle-arrow-right', 'arrow-left': 'circle-arrow-left', grid: 'layout-grid', timeline: 'chart-gantt', movie: 'clapperboard',
  'video-camera': 'video', 'playback-play': 'play', 'photo-landscape': 'image', delete: 'trash-2', 'question-mark': 'circle-help',
  'help-alternate': 'circle-help', 'star-of-life': 'asterisk', 'user-circle': 'circle-user', profile: 'circle-user-round', shop: 'store',
  bag: 'shopping-bag', print: 'printer', computer: 'monitor', cursor: 'mouse-pointer-2', verified: 'badge-check', 'book-closed': 'book',
  column: 'columns-2', row: 'rows-2', 'calendar-month': 'calendar-days', 'clock-alternate': 'clock', 'first-aid': 'briefcase-medical',
  'heart-outline': 'heart', 'bookmark-outline': 'bookmark',
}
const NOTION_ICON_COLOR = { gray: '', lightgray: 'gray' } // 나머지(brown … red)는 같은 이름
const NOTION_ICON_URL = /^https:\/\/(?:www\.)?notion\.so\/icons\/([a-z0-9_-]+?)_(gray|lightgray|brown|yellow|orange|green|blue|purple|pink|red)\.svg(?:[?#].*)?$/i
/** 노션 기본 아이콘 이름 · 색 → 'icon:이름:색'(비슷한 것이 없으면 ''과 건너뛴 항목) */
async function notionNativeIcon(C, name, color, label) {
  await loadPageIcons()
  const key = str(name).toLowerCase().trim().replace(/[\s_]+/g, '-')
  const hit = (Object.hasOwn(NOTION_ICON_MAP, key) && pageIconName(NOTION_ICON_MAP[key])) || pageIconFor(key)
  if (!hit) { C.skipped.push(tt('{label}의 아이콘 — 노션 아이콘 “{name}”과 비슷한 아이콘을 찾지 못했습니다', { label, name: str(name) })); return '' }
  C.stats.icons++
  const c = str(color).toLowerCase()
  return pageIconValue(hit, Object.hasOwn(NOTION_ICON_COLOR, c) ? NOTION_ICON_COLOR[c] : c)
}
async function notionIcon(C, ic, label) {
  if (!isObj(ic)) return ''
  if (ic.type === 'emoji') return str(ic.emoji)
  if (ic.type === 'icon') return isObj(ic.icon) ? notionNativeIcon(C, ic.icon.name, ic.icon.color, label) : ''
  const nat = ic.type === 'external' && NOTION_ICON_URL.exec(str(isObj(ic.external) ? ic.external.url : ''))
  if (nat) return notionNativeIcon(C, nat[1], nat[2], label)
  if (ic.type === 'custom_emoji') return notionFetchAsset(C, str(isObj(ic.custom_emoji) ? ic.custom_emoji.url : ''), 'image', tt('{label}의 아이콘', { label }))
  return notionFileSrc(C, ic, 'image', tt('{label}의 아이콘', { label }))
}
/** 아이콘 · 커버 · 만든/고친 시각 */
async function notionLook(C, nd, o) {
  const label = nd.title || tt('제목 없음')
  nd.icon = await notionIcon(C, o.icon, label)
  if (isObj(o.cover)) nd.cover = await notionFileSrc(C, o.cover, 'image', tt('{label}의 커버', { label }))
  if (str(o.created_time)) nd.created = o.created_time
  if (str(o.last_edited_time)) nd.updated = o.last_edited_time
}

// ---- 읽기: 검색 → 맨 위 항목 ----
function notionCtx(token) {
  const ctl = new AbortController()
  return { token, ctl, signal: ctl.signal, calls: 0, waits: 0, salt: Math.random().toString(36).slice(2, 6), prog: null, o: { bodies: true },
    known: new Map(), sources: new Map(), dbIds: new Set(), blockPage: new Map(), roots: [],
    nodes: new Map(), dbs: new Map(), order: [], assets: {}, files: new Map(), skipped: [],
    stats: { pages: 0, dbs: 0, rows: 0, files: 0, icons: 0 }, est: 1, n: 0 }
}
/** 통합이 볼 수 있는 페이지 · 데이터 소스를 모두 찾고, 그중 부모가 보이지 않는 것을 맨 위 항목(C.roots)으로 */
async function notionScan(C) {
  const all = await notionAll(C, 'POST', '/search', {}, (n) => C.prog.set(tt('노션에서 페이지를 찾는 중… {n}개', { n }), Math.min(0.8, 0.05 + n / 3000)))
  for (const o of all) {
    if (!notionLive(o)) continue
    const nid = notionId(o.id)
    if (!nid) continue
    if (o.object === 'page') C.known.set(nid, o)
    else if (o.object === 'data_source') { C.sources.set(nid, o); const db = notionId(isObj(o.parent) ? o.parent.database_id : ''); if (db) C.dbIds.add(db) }
  }
  const seen = (nid) => !!nid && (C.known.has(nid) || C.sources.has(nid) || C.dbIds.has(nid))
  // 다단 · 토글 안의 하위 페이지는 부모가 블록이다: 블록을 거슬러 올라가 그 블록이 든 페이지를 찾는다
  const pageOfBlock = async (bid, depth = 0) => {
    if (!bid || depth > 12) return ''
    if (C.blockPage.has(bid)) return C.blockPage.get(bid)
    let out = ''
    try { const b = await notionReq(C, 'GET', '/blocks/' + bid); out = await parentOf(b.parent, depth + 1) } catch (e) { if (!notionSkippable(e)) throw e }
    C.blockPage.set(bid, out)
    return out
  }
  const parentOf = async (par, depth = 0) => {
    if (!isObj(par)) return ''
    if (par.type === 'page_id') return notionId(par.page_id)
    if (par.type === 'data_source_id') return notionId(par.data_source_id)
    if (par.type === 'database_id') return notionId(par.database_id)
    if (par.type === 'block_id') { await C.prog.set(tt('페이지 위치를 확인하는 중…'), 0.85); return pageOfBlock(notionId(par.block_id), depth) }
    return ''
  }
  const roots = []
  for (const [nid, p] of C.known) {
    if (seen(await parentOf(p.parent))) continue
    roots.push({ kind: 'page', nid, title: notionTitleOf(p), icon: isObj(p.icon) && p.icon.type === 'emoji' ? str(p.icon.emoji) : '', obj: p })
  }
  const dbDone = new Set()
  for (const [nid, s] of C.sources) {
    const db = notionId(isObj(s.parent) ? s.parent.database_id : '')
    if (db && dbDone.has(db)) continue
    if (db) dbDone.add(db)
    if (seen(await parentOf(s.database_parent))) continue
    roots.push({ kind: 'db', nid: db, ds: nid, title: notionTitleOf(s), icon: isObj(s.icon) && s.icon.type === 'emoji' ? str(s.icon.emoji) : '' })
  }
  roots.sort((a, b) => (a.title || '').localeCompare(b.title || '', 'ko', { numeric: true }))
  C.roots = roots
}

// ---- 읽기: 페이지 · 블록 · 데이터베이스 ----
async function notionTick(C, what) {
  C.n++
  const s = C.stats
  await C.prog.set(tt('{what} 읽는 중… · 페이지 {pages} · 데이터베이스 {dbs} · 행 {rows}', { what: what || tt('제목 없음'), pages: s.pages, dbs: s.dbs, rows: s.rows }) + (s.files ? ' · ' + tt('파일 {files}', { files: s.files }) : ''), Math.min(0.95, 0.03 + 0.92 * C.n / C.est))
}
function notionNode(C, kind, nid, parentNid, title) {
  const nd = { kind, nid, id: uid('p'), parentNid: parentNid || null, root: !parentNid, title: title || '', icon: '', blocks: [] }
  C.nodes.set(nid, nd)
  C.order.push(nd)
  return nd
}
/** 맨 위 항목으로 먼저 읽은 것을 나중에 다른 페이지 안에서 만났다: 그 페이지의 하위로 옮긴다 */
function notionAdopt(nd, parentNid) { if (nd.root && parentNid && parentNid !== nd.nid) { nd.root = false; nd.parentNid = parentNid } }
async function notionPage(C, nid, parentNid, title0 = '', obj = null) {
  nid = notionId(nid)
  if (!nid) return null
  const had = C.nodes.get(nid)
  if (had) { notionAdopt(had, parentNid); return had }
  let p = isObj(obj) && obj.properties ? obj : C.known.get(nid)
  if (!p) {
    try { p = await notionReq(C, 'GET', '/pages/' + nid) } catch (e) { if (!notionSkippable(e)) throw e; C.skipped.push(`${title0 || tt('페이지', null, 'kind')} — ${e.message}`); return null }
  }
  if (!notionLive(p)) return null
  const nd = notionNode(C, 'page', nid, parentNid, notionTitleOf(p) || title0)
  await notionTick(C, nd.title)
  await notionLook(C, nd, p)
  await notionBody(C, nd)
  C.stats.pages++
  return nd
}
/** 페이지 · 행의 본문. 읽을 수 없으면(권한 · 지워짐) 거기까지 읽은 것만 두고 건너뛴 항목에 적는다 */
async function notionBody(C, nd) {
  try { await notionBlocks(C, nd.nid, 0, nd) } catch (e) { if (!notionSkippable(e)) throw e; C.skipped.push(tt('{title} — 본문을 다 읽지 못했습니다 ({error})', { title: nd.title || tt('제목 없음'), error: e.message })) }
}
async function notionBlocks(C, parentId, ind, nd) {
  const list = await notionAll(C, 'GET', `/blocks/${parentId}/children`)
  for (const b of list) if (notionLive(b)) await notionBlock(C, b, ind, nd)
}
/** 블록 하나(와 그 자식) → nd.blocks에 offidia 블록들 */
async function notionBlock(C, b, ind, nd) {
  const t = str(b.type), v = isObj(b[t]) ? b[t] : {}, out = nd.blocks, label = nd.title || tt('제목 없음')
  const add = (type, extra = {}) => {
    const nb = newBlock(type, extra)
    setIndent(nb, ind)
    const col = notionColor(v.color)
    if (col) nb.color = col
    out.push(nb)
    return nb
  }
  const kids = (i = ind + 1) => (b.has_children ? notionBlocks(C, b.id, i, nd) : null)
  const rich = (k = 'rich_text') => notionRich(v[k])
  switch (t) {
    case 'paragraph': add('p', { html: rich() }); return kids()
    case 'heading_1': case 'heading_2': case 'heading_3': case 'heading_4': {
      const nb = add('h' + Math.min(3, +t.slice(-1)), { html: rich() })
      if (v.is_toggleable) nb.toggle = true
      return kids()
    }
    case 'bulleted_list_item': add('bullet', { html: rich() }); return kids()
    case 'numbered_list_item': add('number', { html: rich() }); return kids()
    case 'to_do': add('todo', { html: rich(), ...(v.checked ? { checked: true } : null) }); return kids()
    case 'toggle': add('toggle', { html: rich() }); return kids()
    case 'quote': add('quote', { html: rich() }); return kids()
    case 'callout': add('callout', { html: rich(), icon: (await notionIcon(C, v.icon, label)) || '💡' }); return kids()
    case 'code': { const cap = rich('caption'); add('code', { text: notionPlain(v.rich_text), lang: notionLang(v.language), ...(cap ? { caption: cap } : null) }); return }
    case 'equation': add('equation', { tex: str(v.expression).trim() }); return
    case 'divider': add('divider'); return
    case 'table_of_contents': add('toc'); return
    case 'breadcrumb': add('breadcrumb'); return
    case 'image': {
      const fname = nameOfUrl(v.type === 'file' && isObj(v.file) ? str(v.file.url) : '')
      const src = await notionFileSrc(C, v, 'image', tt('{label}의 그림', { label }) + (fname ? ` “${fname}”` : ''))
      if (src) add('image', { src, caption: rich('caption') })
      return
    }
    case 'video': case 'audio': case 'pdf': case 'file': {
      const ext = v.type === 'external' ? httpUrl(isObj(v.external) ? v.external.url : '') : ''
      const em = ext && t !== 'file' ? embedInfo(ext) : null
      if (em && em.kind !== 'link' && !mediaTypeOfUrl(ext)) { add('embed', { url: ext, caption: rich('caption') }); return } // YouTube · Vimeo 같은 주소
      const name = str(v.name) || nameOfUrl(ext || str(isObj(v.file) ? v.file.url : ''))
      const src = await notionFileSrc(C, v, 'file', tt('{label}의 {kind}', { label, kind: MEDIA_META[t].label }) + (name ? ` “${name}”` : ''))
      if (src) add(t, { src, name, caption: rich('caption') })
      return
    }
    case 'bookmark': case 'link_preview': { const url = httpUrl(v.url); if (url) add('bookmark', { url, caption: rich('caption') }); return }
    case 'embed': { const url = httpUrl(v.url); if (url) add('embed', { url, caption: rich('caption') }); return }
    case 'table': {
      const rows = (await notionAll(C, 'GET', `/blocks/${b.id}/children`)).filter((r) => isObj(r) && r.type === 'table_row')
        .map((r) => (isObj(r.table_row) && Array.isArray(r.table_row.cells) ? r.table_row.cells : []).map((c) => notionRich(c)))
      if (rows.length) add('table', { rows, ...(v.has_column_header ? { hrow: true } : null), ...(v.has_row_header ? { hcol: true } : null) })
      return
    }
    case 'column_list': return notionColumns(C, b, ind, nd)
    case 'column': return kids(ind) // 다단 밖에서 만난 열: 내용만
    case 'child_page': { const c = await notionPage(C, b.id, nd.nid, str(v.title)); if (c) add('page', { page: c.id }); return }
    case 'child_database': { for (const d of await notionDatabase(C, b.id, nd.nid, str(v.title))) add('database', { db: d.id }); return }
    case 'link_to_page': {
      const nid = notionId(v.page_id || v.database_id)
      if (nid) add('p', { html: `<a data-notion="${nid}">${escapeHtml(notionTitleById(C, nid) || tt('제목 없음'))}</a>` })
      return
    }
    case 'synced_block': {
      // 원본(synced_from 없음)과 사본은 같은 묶음 id를 갖는다. 사본도 원본의 내용을 읽어 둔다(원본을 읽을 수 없을 때를 위해) — 겹치면 syncEnforce가 맞춘다
      const from = notionId(isObj(v.synced_from) ? v.synced_from.block_id : '')
      const head = add('synced', { sync: `s-n${C.salt}-${from || notionId(b.id)}` })
      if (from) delete head.orig
      if (from) {
        try { await notionBlocks(C, from, ind + 1, nd) } catch (e) { if (!notionSkippable(e)) throw e; await kids() }
      } else await kids()
      return
    }
    case 'tab': return kids(ind)
    case 'template': C.skipped.push(tt('{label} — 템플릿 버튼은 가져오지 않았습니다', { label })); return
    default:
      C.skipped.push(tt('{label} — 옮길 수 없는 블록({type})', { label, type: t === 'unsupported' ? str(v.block_type) || t : t || '?' }))
      return kids(ind) // 안에 든 내용은 살린다
  }
}
/** 다단: 열이 2~5개이고 너무 깊지 않을 때만 다단 블록으로(아니면 열의 내용을 차례로 편다). 너비 비율(합 1) → 열의 w(기본 1) */
async function notionColumns(C, b, ind, nd) {
  const cols = (await notionAll(C, 'GET', `/blocks/${b.id}/children`)).filter((c) => isObj(c) && c.type === 'column')
  if (cols.length < 2 || cols.length > 5 || ind > 4) { for (const c of cols) if (c.has_children) await notionBlocks(C, c.id, ind, nd); return }
  const at = (type, i, extra) => { const nb = newBlock(type, extra); setIndent(nb, i); nd.blocks.push(nb); return nb }
  at('columns', ind)
  for (const c of cols) {
    const cb = at('column', ind + 1), r = Number(isObj(c.column) ? c.column.width_ratio : 0)
    if (r > 0 && Math.abs(r * cols.length - 1) > 0.01) cb.w = Math.round(r * cols.length * 1000) / 1000
    const n0 = nd.blocks.length
    if (c.has_children) await notionBlocks(C, c.id, ind + 2, nd)
    if (nd.blocks.length === n0) at('p', ind + 2, { html: '' }) // 빈 열도 자리를 지킨다
  }
}
async function notionDatabase(C, dbId, parentNid, title0 = '') {
  dbId = notionId(dbId)
  if (!dbId) return []
  if (C.dbs.has(dbId)) { const list = C.dbs.get(dbId); for (const d of list) notionAdopt(d, parentNid); return list }
  const list = []
  C.dbs.set(dbId, list)
  let db
  try { db = await notionReq(C, 'GET', '/databases/' + dbId) } catch (e) {
    if (!notionSkippable(e)) throw e
    C.skipped.push(tt('{title} — 읽지 못했습니다. 통합에 연결되지 않았거나 다른 데이터베이스를 비추는 링크된 보기입니다', { title: title0 || tt('데이터베이스') }))
    return list
  }
  if (!notionLive(db)) return list
  const srcs = (Array.isArray(db.data_sources) ? db.data_sources : []).filter((s) => isObj(s) && notionId(s.id))
  for (const s of srcs) { const nd = await notionSource(C, s.id, parentNid, db, srcs.length > 1 ? str(s.name) : ''); if (nd) list.push(nd) }
  return list
}
/** 데이터 소스 하나 → 데이터베이스 노드와 행 노드들. 파일 속성 · 25개를 넘는 관계형은 지금 읽는다(파일 주소는 곧 만료된다) */
async function notionSource(C, dsId, parentNid, db, name) {
  dsId = notionId(dsId)
  const had = C.nodes.get(dsId)
  if (had) { notionAdopt(had, parentNid); return had }
  let ds
  try { ds = await notionReq(C, 'GET', '/data_sources/' + dsId) } catch (e) { if (!notionSkippable(e)) throw e; C.skipped.push(`${name || notionTitleOf(db) || tt('데이터베이스')} — ${e.message}`); return null }
  const title = [notionTitleOf(db || ds), name].filter(Boolean).join(' · ') || tt('제목 없음')
  const nd = notionNode(C, 'db', dsId, parentNid, title)
  nd.schema = isObj(ds.properties) ? ds.properties : {}
  await notionTick(C, title)
  await notionLook(C, nd, db || ds)
  let rows = []
  try { rows = await notionAll(C, 'POST', `/data_sources/${dsId}/query`, {}, (n) => notionTick(C, tt('{title} (행 {n}개)', { title, n }))) } catch (e) {
    if (!notionSkippable(e)) throw e
    C.skipped.push(tt('{title} — 행을 읽지 못했습니다 ({error})', { title, error: e.message }))
  }
  nd.rows = []
  for (const r of rows) {
    if (!notionLive(r) || r.object !== 'page') continue
    const rid = notionId(r.id)
    let rn = C.nodes.get(rid)
    if (rn) { if (!rn.root || rn.kind !== 'page') continue; rn.kind = 'row'; rn.root = false; rn.parentNid = dsId } // 맨 위 항목으로 먼저 읽은 행
    else { rn = notionNode(C, 'row', rid, dsId, notionTitleOf(r)); rn.fresh = true }
    rn.raw = r
    nd.rows.push(rn)
  }
  for (const rn of nd.rows) {
    rn.files = {}; rn.rels = {}
    if (rn.fresh) { await notionTick(C, rn.title); await notionLook(C, rn, rn.raw) }
    for (const [pname, v] of Object.entries(isObj(rn.raw.properties) ? rn.raw.properties : {})) {
      if (!isObj(v)) continue
      if (v.type === 'files') {
        const list = []
        for (const f of Array.isArray(v.files) ? v.files : []) {
          const fname = str(f && f.name) || nameOfUrl(str(f && f.file && f.file.url) || str(f && f.external && f.external.url)) || tt('파일')
          const src = await notionFileSrc(C, f, 'file', `${title} › ${rn.title || tt('제목 없음')} › ${fname}`)
          if (src) list.push({ name: fname, src })
        }
        rn.files[pname] = list
      } else if (v.type === 'relation' && v.has_more && str(v.id)) {
        try {
          const items = await notionAll(C, 'GET', `/pages/${rn.nid}/properties/${encodeURIComponent(decodeURIComponentSafe(v.id))}`)
          rn.rels[pname] = items.map((x) => notionId(isObj(x) && isObj(x.relation) ? x.relation.id : '')).filter(Boolean)
        } catch (e) { if (!notionSkippable(e)) throw e }
      }
    }
    if (rn.fresh && C.o.bodies) await notionBody(C, rn)
    C.stats.rows++
  }
  C.stats.dbs++
  return nd
}
const decodeURIComponentSafe = (s) => { try { return decodeURIComponent(s) } catch { return s } }

// ---- 넣기: 노드 → 페이지 ----
function notionOpts(list) { return (Array.isArray(list) ? list : []).filter(isObj).map((o) => ({ id: uid('o'), name: str(o.name), color: notionOptColor(o.color), nid: str(o.id) })) }
/** 상태 그룹(할 일 · 진행 중 · 완료) → 옵션의 group. 이름으로 알아보고, 모르면 자리로(첫째 할 일, 마지막 완료) */
function notionStatusOpts(cfg) {
  const opts = notionOpts(cfg.options), groups = (Array.isArray(cfg.groups) ? cfg.groups : []).filter(isObj)
  groups.forEach((g, gi) => {
    const nm = str(g.name).toLowerCase()
    const grp = /complete|done|완료/.test(nm) ? 'done' : /progress|doing|진행/.test(nm) ? 'doing' : /to.?do|not started|시작|할 ?일/.test(nm) ? 'todo'
      : gi === 0 ? 'todo' : gi === groups.length - 1 ? 'done' : 'doing'
    for (const oid of Array.isArray(g.option_ids) ? g.option_ids : []) { const o = opts.find((x) => x.nid === oid); if (o) o.group = grp }
  })
  return opts
}
/** 값의 옵션({ id, name, color }) → 속성 옵션 id. 없으면 덧붙인다 */
function notionOptId(p, o) {
  if (!isObj(o)) return ''
  const name = str(o.name)
  let hit = (o.id && p.options.find((x) => x.nid === o.id)) || p.options.find((x) => x.name === name)
  if (!hit) { if (!name) return ''; hit = { id: uid('o'), name, color: o.color ? notionOptColor(o.color) : nextOptColor(p) }; p.options.push(hit) }
  return hit.id
}
/** 첫째 바퀴: 스키마 → 속성(관계형 · 롤업은 아직 글자로 두고 둘째 바퀴에서 잇는다) */
function notionDbProps(C, nd) {
  const props = [], conv = new Map() // 노션 속성 이름 → { p, how, cfg, sid }
  const sample = (name, pick) => { for (const r of nd.rows || []) { const v = isObj(r.raw.properties) ? r.raw.properties[name] : null; const x = isObj(v) ? pick(v) : ''; if (x) return x } return '' }
  for (const [name, s] of Object.entries(nd.schema)) {
    if (!isObj(s)) continue
    const t = str(s.type), cfg = isObj(s[t]) ? s[t] : {}
    const p = { id: t === 'title' ? 'title' : uid('c'), name: str(s.name) || name, type: 'text' }
    switch (t) {
      case 'title': p.type = 'title'; break
      case 'number': p.type = 'number'; p.format = NOTION_NUM[cfg.format] || 'number'; break
      case 'select': case 'multi_select': p.type = t; p.options = notionOpts(cfg.options); break
      case 'status': p.type = 'status'; p.options = notionStatusOpts(cfg); break
      case 'date': case 'checkbox': case 'url': case 'email': case 'files': case 'created_time': case 'last_edited_time': p.type = t; break
      case 'phone_number': p.type = 'phone'; break
      case 'people': p.type = 'multi_select'; p.options = []; break
      case 'unique_id': p.type = 'unique_id'; p.prefix = cleanPrefix(cfg.prefix); p.next = 1; break
      case 'formula': p.type = { number: 'number', boolean: 'checkbox', date: 'date' }[sample(name, (v) => (isObj(v.formula) ? str(v.formula.type) : ''))] || 'text'; break
      case 'rollup': p.type = { number: 'number', date: 'date' }[sample(name, (v) => (isObj(v.rollup) ? str(v.rollup.type) : ''))] || 'text'; break
      case 'button': C.skipped.push(tt('{page} › {prop} — 버튼 속성은 가져오지 않았습니다', { page: nd.title, prop: p.name })); continue
      default: break // 텍스트 · 만든 사람 · 관계형(둘째 바퀴) · 확인 · 장소 · 모르는 유형
    }
    props.push(p)
    conv.set(name, { p, how: t, cfg, sid: str(s.id) })
  }
  nd.props = props
  nd.conv = conv
}
/** 스키마의 속성: id로(퍼센트 인코딩 차이는 무시), 없으면 이름으로 */
function notionConvBy(nd, sid, name) {
  const xs = [...nd.conv.values()], dec = decodeURIComponentSafe(sid)
  return (sid && xs.find((x) => x.sid === sid || decodeURIComponentSafe(x.sid) === dec)) || (name && xs.find((x) => x.p.name === name)) || null
}
/** 둘째 바퀴: 대상 데이터베이스도 들어오는 관계형 → 관계형(양방향이면 짝), 그 관계형을 거치는 롤업 → 롤업 */
function notionDbLinks(C, nds) {
  for (const nd of nds) for (const x of nd.conv.values()) {
    if (x.how !== 'relation') continue
    const target = C.nodes.get(notionId(x.cfg.data_source_id))
    if (!target || target.kind !== 'db') { x.how = 'reltext'; continue }
    x.target = target
    Object.assign(x.p, { type: 'relation', db: target.id })
    const dual = isObj(x.cfg.dual_property) ? x.cfg.dual_property : null
    const mate = dual && target.conv ? notionConvBy(target, str(dual.synced_property_id), str(dual.synced_property_name)) : null
    if (mate) x.p.pair = mate.p.id
  }
  for (const nd of nds) for (const x of nd.conv.values()) {
    if (x.how !== 'rollup') continue
    const rel = notionConvBy(nd, str(x.cfg.relation_property_id), str(x.cfg.relation_property_name))
    const tgt = rel && rel.how === 'relation' ? notionConvBy(rel.target, str(x.cfg.rollup_property_id), str(x.cfg.rollup_property_name)) : null
    const calc = NOTION_ROLLUP[str(x.cfg.function)]
    if (!tgt || !calc) { x.how = 'rollstatic'; continue } // 대상이 없거나 모르는 계산: 노션이 계산해 둔 값으로
    Object.assign(x.p, { type: 'rollup', rel: rel.p.id, target: tgt.p.id, calc, format: 'number' })
  }
}
/** 행 하나의 속성 값 */
function notionRowProps(C, nd, rn) {
  const out = {}, P = isObj(rn.raw.properties) ? rn.raw.properties : {}
  const rowIds = (name, v) => ((rn.rels && rn.rels[name]) || (Array.isArray(v.relation) ? v.relation : []).map((r) => notionId(r && r.id))).filter(Boolean)
  for (const [name, x] of nd.conv) {
    const v = P[name], p = x.p
    if (!isObj(v)) continue
    let val
    switch (x.how) {
      case 'title': case 'created_time': case 'last_edited_time': case 'rollup': continue // 제목 · 시각은 페이지 필드, 롤업은 계산한다
      case 'rich_text': val = notionPlain(v.rich_text); break
      case 'number': val = typeof v.number === 'number' && Number.isFinite(v.number) ? v.number : undefined; break
      case 'select': case 'status': val = notionOptId(p, v[x.how]); break
      case 'multi_select': val = (Array.isArray(v.multi_select) ? v.multi_select : []).map((o) => notionOptId(p, o)).filter(Boolean); break
      case 'people': val = [...new Set((Array.isArray(v.people) ? v.people : []).map((u) => notionOptId(p, { name: notionUserName(u) })).filter(Boolean))]; break
      case 'date': val = notionDateVal(v.date); break
      case 'checkbox': val = v.checkbox === true; break
      case 'url': case 'email': case 'phone_number': val = str(v[x.how]); break
      case 'files': val = rn.files ? rn.files[name] : undefined; break
      case 'unique_id': val = isObj(v.unique_id) && Number.isInteger(v.unique_id.number) && v.unique_id.number > 0 ? v.unique_id.number : undefined; break
      case 'relation': val = [...new Set(rowIds(name, v).map((i) => C.nodes.get(i)).filter((t) => t && t.kind === 'row' && t.parentNid === x.target.nid).map((t) => t.id))]; break
      case 'reltext': val = rowIds(name, v).map((i) => notionTitleById(C, i)).filter(Boolean).join(', '); break
      case 'formula': val = notionFormulaVal(v.formula); break
      case 'rollstatic': val = notionRollupVal(C, v.rollup); break
      default: val = notionPropText(C, v)
    }
    // 수식 · 계산 값은 속성 유형에 맞을 때만(행마다 결과 유형이 다를 수 있다)
    if (p.type === 'number' && typeof val !== 'number') val = undefined
    else if (p.type === 'checkbox') val = val === true
    else if (p.type === 'date' && typeof val !== 'string') val = undefined
    else if (p.type === 'text' && val !== undefined && typeof val !== 'string') val = val === true ? '✓' : val === false ? '' : String(val)
    if (val === undefined || val === '' || val === false || (Array.isArray(val) && !val.length)) continue
    out[p.id] = val
  }
  return out
}
/** 읽어 둔 노드를 문서에 넣는다 — 실행 취소 한 번. 돌려주는 값: 처음 열 페이지 id */
function notionApply(C, o) {
  const nodes = C.order
  if (!nodes.length) return null
  const dbs = nodes.filter((nd) => nd.kind === 'db')
  for (const nd of dbs) notionDbProps(C, nd)
  notionDbLinks(C, dbs)
  // 노션 링크 · 멘션 → 페이지 멘션(함께 들어온 페이지) 또는 노션 주소
  const target = (nid) => C.nodes.get(nid) || (C.dbs.get(nid) || [])[0] || null
  const fix = (html) => {
    if (!str(html).includes('data-notion')) return html
    const d = INERT.createElement('div')
    d.innerHTML = html
    for (const a of d.querySelectorAll('a[data-notion]')) {
      const nid = a.getAttribute('data-notion'), t = target(nid)
      a.removeAttribute('data-notion')
      if (t) { a.setAttribute('href', '#p/' + t.id); a.setAttribute('data-page', t.id); a.textContent = t.title || tt('제목 없음') }
      else a.setAttribute('href', notionUrl(nid))
    }
    return d.innerHTML
  }
  const pages = nodes.map((nd) => {
    const page = { id: nd.id, title: nd.title, icon: nd.icon || '', parent: null, created: nd.created || nowIso(), blocks: [] }
    if (nd.updated) page.updated = nd.updated
    if (nd.cover) page.cover = nd.cover
    page.blocks = nd.blocks.map((b) => normalizeBlock(mapBlockHtml(b, fix), b.id))
    tidyColumns(page.blocks)
    normalizePageLook(page)
    nd.page = page
    return page
  })
  for (const nd of nodes) {
    const par = nd.parentNid ? C.nodes.get(nd.parentNid) : null
    nd.page.parent = par ? par.id : o.parent
  }
  // 부모 순환 끊기(노션의 나무에서는 생기지 않지만 맨 위 항목을 옮기는 처리가 있으니 지켜 둔다)
  const byId = new Map(pages.map((p) => [p.id, p]))
  for (const p of pages) {
    const seen = new Set([p.id])
    for (let q = byId.get(p.parent); q; q = byId.get(q.parent)) { if (seen.has(q.id)) { p.parent = o.parent; break } seen.add(q.id) }
  }
  for (const nd of dbs) {
    for (const rn of nd.rows) { rn.page.props = notionRowProps(C, nd, rn); if (!rn.page.title) rn.page.title = notionTitleOf(rn.raw) }
    for (const p of nd.props) {
      if (p.options) for (const op of p.options) delete op.nid
      if (p.type === 'unique_id') p.next = Math.max(1, ...nd.rows.map((rn) => Number(rn.page.props[p.id]) || 0)) + 1
    }
    nd.page.blocks = []
    nd.page.db = normalizeDb({ props: nd.props, views: [makeView('table', nd.props)] })
  }
  const roots = nodes.filter((nd) => nd.page.parent === o.parent && nd.kind !== 'row')
  endRun()
  checkpoint()
  Object.assign(S.doc.assets, C.assets)
  let at = S.doc.pages.length
  if (o.parent) { const desc = pageDescendants(o.parent); at = S.doc.pages.indexOf(desc.length ? desc[desc.length - 1] : pageById(o.parent)) + 1 }
  S.doc.pages.splice(at, 0, ...pages)
  if (o.parent) for (const nd of roots) pageById(o.parent).blocks.push(newBlock(nd.kind === 'db' ? 'database' : 'page', nd.kind === 'db' ? { db: nd.id } : { page: nd.id }))
  touched()
  return roots.length ? roots[0].id : pages[0].id
}

// ---- 실행 ----
/** 고른 맨 위 항목부터 읽고 넣는다. pick: { roots, parent, bodies } → 요약 또는 null(취소 · 실패) */
async function notionRun(C, pick) {
  const target = pageById(pick.parent)
  C.o = { parent: target && !target.db ? target.id : null, bodies: pick.bodies !== false }
  C.est = Math.max(1, pick.roots.length, C.known.size + C.sources.size)
  const prog = importProgress(tt('노션에서 가져오는 중'), () => C.ctl.abort())
  C.prog = prog
  let first = null
  try {
    for (const r of pick.roots) {
      if (r.kind === 'db') { if (r.nid) await notionDatabase(C, r.nid, null, r.title); else await notionSource(C, r.ds, null, null, '') }
      else await notionPage(C, r.nid, null, r.title, r.obj)
    }
    await prog.set(tt('문서에 넣는 중…'), 0.97)
    first = notionApply(C, C.o)
  } catch (err) {
    prog.close()
    if (err && err.name === 'AbortError') { toast(tt('노션 가져오기를 취소했습니다. 문서는 바뀌지 않았습니다'), 4000); return null }
    console.error(err)
    toast(tt('노션에서 가져오지 못했습니다: {error}', { error: err && err.message ? err.message : err }), 6000)
    return null
  }
  prog.close()
  if (first && pageById(first)) go(first); else renderAll()
  const kinds = (k) => C.order.filter((nd) => nd.kind === k).length
  const s = { pages: kinds('page'), dbs: kinds('db'), rows: kinds('row'), files: C.stats.files }, got = [s.pages ? tt('페이지 {n}개', { n: s.pages }) : '', s.dbs ? tt('데이터베이스 {n}개({rows})', { n: s.dbs, rows: tt('행 {n}개', { n: s.rows }) }) : '', s.files ? tt('파일 {n}개', { n: s.files }) : ''].filter(Boolean)
  await modal({ title: got.length ? tt('노션 가져오기 완료') : tt('가져온 것이 없습니다'), body: h('div', null,
    h('p', null, got.length ? tt('{items}를 가져왔습니다. 실행 취소(Ctrl+Z) 한 번으로 되돌릴 수 있습니다.', { items: got.join(' · ') }) : tt('가져올 수 있는 페이지를 찾지 못했습니다.')),
    C.stats.icons ? h('p', { class: 'x-msg' }, tt('노션 기본 아이콘 {n}개는 비슷한 선 아이콘으로 바꿨습니다. 아이콘을 누르면 다른 아이콘으로 바꿀 수 있습니다.', { n: C.stats.icons })) : null,
    C.skipped.length ? h('details', { class: 'x-skip', open: C.skipped.length <= 8 }, h('summary', null, tt('건너뛴 항목 {n}개', { n: C.skipped.length })),
      h('ul', null, C.skipped.slice(0, 300).map((x) => h('li', null, x)))) : null) })
  return { pages: s.pages, databases: s.dbs, rows: s.rows, files: s.files, icons: C.stats.icons, skipped: C.skipped.slice(), requests: C.calls }
}
/** 대화상자 흐름: 시크릿 → 고르기 → 가져오기. opt: { parent } */
async function notionImportFlow(opt = {}) {
  if (S.mode !== 'edit') { await enterEdit(); if (S.mode !== 'edit') { toast(tt('가져오려면 편집 모드로 바꾸세요')); return null } }
  let err = ''
  for (;;) {
    const got = await notionTokenDialog(err)
    if (!got) return null
    if (!got.token) { err = tt('내부 통합 시크릿을 넣으세요'); continue }
    const C = notionCtx(got.token)
    C.prog = importProgress(tt('노션에 연결하는 중'), () => C.ctl.abort())
    let me
    try {
      me = await notionReq(C, 'GET', '/users/me')
      lsSet(NOTION_KEY, got.remember ? { token: got.token } : null)
      await notionScan(C)
    } catch (e) {
      C.prog.close()
      if (e && e.name === 'AbortError') return null
      if (e && (e.status === 401 || e.status === 403)) { err = e.message; continue }
      toast(tt('노션에 연결하지 못했습니다: {error}', { error: e && e.message ? e.message : e }), 6000)
      return null
    }
    C.prog.close()
    const pick = await notionPickDialog(C, me, opt)
    return pick ? notionRun(C, pick) : null
  }
}
/** 스크립트 API: offidia.importNotion({ token, parent?, bodies?, only? }) — 대화상자 없이(진행 창 · 요약은 띄운다).
 *  only: 가져올 노션 페이지 · 데이터베이스 id 목록(없으면 통합이 볼 수 있는 맨 위 항목 전부) */
async function notionImportApi(opt = {}) {
  if (!isObj(opt) || !str(opt.token).trim()) throw new Error(tt('importNotion: token이 필요합니다'))
  if (S.mode !== 'edit') { await enterEdit(); if (S.mode !== 'edit') { toast(tt('가져오려면 편집 모드로 바꾸세요')); return null } }
  const C = notionCtx(str(opt.token).trim())
  C.prog = importProgress(tt('노션에 연결하는 중'), () => C.ctl.abort())
  try { await notionScan(C) } catch (e) {
    C.prog.close()
    if (!(e && e.name === 'AbortError')) toast(tt('노션에 연결하지 못했습니다: {error}', { error: e && e.message ? e.message : e }), 6000)
    return null
  }
  C.prog.close()
  let roots = C.roots
  if (Array.isArray(opt.only)) {
    roots = []
    for (const id of opt.only.map(notionId).filter(Boolean)) {
      const r = C.roots.find((x) => x.nid === id || x.ds === id)
      if (r) roots.push(r)
      else if (C.sources.has(id)) roots.push({ kind: 'db', nid: notionId(C.sources.get(id).parent && C.sources.get(id).parent.database_id), ds: id, title: notionTitleOf(C.sources.get(id)) })
      else if (C.dbIds.has(id)) roots.push({ kind: 'db', nid: id, title: '' })
      else roots.push({ kind: 'page', nid: id, title: notionTitleById(C, id), obj: C.known.get(id) })
    }
  }
  return notionRun(C, { roots, parent: opt.parent || null, bodies: opt.bodies !== false })
}

// ---- 대화상자 ----
function notionTokenDialog(err) {
  const saved = lsGet(NOTION_KEY, null), had = isObj(saved) ? str(saved.token) : ''
  const inp = h('input', { type: 'password', class: 'cl-key ni-token', value: had, placeholder: 'ntn_…', autocomplete: 'off', spellcheck: 'false',
    'aria-label': tt('내부 통합 시크릿'), 'data-lpignore': 'true', 'data-1p-ignore': 'true' })
  const keep = h('input', { type: 'checkbox', class: 'ni-keep' })
  keep.checked = !!had
  const body = h('div', { class: 'x-form cl-form ni-form' },
    h('p', { class: 'x-note' }, tt('노션 내보내기 파일 없이, 노션 API로 페이지 · 데이터베이스 · 그림을 바로 가져옵니다. 서버를 거치지 않고 이 브라우저가 노션에 직접 요청합니다.')),
    h('ol', { class: 'cl-steps' },
      h('li', null, h('a', { class: 'cl-link', href: NOTION_HELP, target: '_blank', rel: 'noopener noreferrer' }, tt('노션 통합 관리 열기') + ' ', svgIcon('arrow-up-right')),
        h('p', { class: 'x-note' }, ttParts('새 통합을 만듭니다. 유형은 {type}, 기능은 {cap}만 켜면 됩니다.', { type: h('b', null, tt('내부', null, 'notion')), cap: h('b', null, tt('콘텐츠 읽기')) }))),
      h('li', null, ttParts('가져올 노션 페이지에서 ⋯ › {connect} › 만든 통합을 추가합니다. 그 아래의 하위 페이지와 데이터베이스도 함께 열립니다.', { connect: h('b', null, tt('연결', null, 'notion')) })),
      h('li', null, ttParts('통합의 {secret}을 복사해 아래에 붙여 넣습니다.', { secret: h('b', null, tt('내부 통합 시크릿')) }))),
    err ? h('p', { class: 'cl-keyerr' }, err) : null,
    h('label', { class: 'cl-field' }, tt('내부 통합 시크릿'), inp),
    h('label', { class: 'x-row' }, h('span', null, tt('이 브라우저에 기억')), keep),
    h('p', { class: 'x-note' }, tt('시크릿은 노션 API를 부를 때만 쓰고 HTML 파일 · 내보내기에는 들어가지 않습니다. 기억하면 이 브라우저(localStorage)에만 남습니다.')))
  body.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing || e.target !== inp) return
    e.preventDefault()
    const btn = body.closest('.modal') && body.closest('.modal').querySelector('.acts .primary')
    if (btn) btn.click()
  })
  return modal({ title: tt('노션에서 가져오기'), body, actions: [{ label: tt('취소') }, { label: tt('다음'), primary: true, run: () => ({ token: inp.value.trim(), remember: keep.checked }) }],
    onOpen: ({ el }) => { const m = $('.modal', el); if (m) m.classList.add('cl-modal'); inp.focus(); inp.select() } })
}
function notionPickDialog(C, me, opt) {
  const ws = isObj(me) && isObj(me.bot) ? str(me.bot.workspace_name) : ''
  if (!C.roots.length) {
    return modal({ title: tt('가져올 페이지가 없습니다'), body: h('div', null,
      h('p', null, ws ? tt('통합({ws})이 볼 수 있는 페이지가 없습니다.', { ws }) : tt('통합이 볼 수 있는 페이지가 없습니다.')),
      h('p', { class: 'x-note' }, tt('가져올 노션 페이지에서 ⋯ › 연결 › 만든 통합을 추가한 뒤 다시 시도하세요.'))) }).then(() => null)
  }
  const saved = lsGet(NOTION_OPT_KEY, {}), cur = curPage()
  const boxes = C.roots.map(() => h('input', { type: 'checkbox', checked: true }))
  const all = h('input', { type: 'checkbox', checked: true, 'aria-label': tt('모두 선택') })
  const count = h('span', null)
  const paint = () => { const n = boxes.filter((b) => b.checked).length; count.textContent = tt('{n} / {total}개 고름', { n, total: boxes.length }); all.checked = n === boxes.length; all.indeterminate = n > 0 && n < boxes.length }
  all.addEventListener('change', () => { for (const b of boxes) b.checked = all.checked; paint() })
  for (const b of boxes) b.addEventListener('change', paint)
  paint()
  const list = h('div', { class: 'ni-list' }, C.roots.map((r, i) => h('label', { class: 'ni-item' }, boxes[i],
    h('span', { class: 'ni-ic' }, r.icon ? iconNode(r.icon) : r.kind === 'db' ? '🗃️' : '📄'),
    h('span', { class: 'ni-name' }, r.title || tt('제목 없음')),
    h('span', { class: 'ni-kind' }, r.kind === 'db' ? tt('데이터베이스') : tt('페이지', null, 'kind')))))
  const where = h('select', null, h('option', { value: '' }, tt('최상위 페이지로')), cur && !cur.db ? h('option', { value: cur.id }, tt('“{title}”의 하위 페이지로', { title: cur.title || tt('제목 없음') })) : null)
  where.value = opt.parent && cur && opt.parent === cur.id && !cur.db ? cur.id : ''
  const bodies = h('input', { type: 'checkbox' })
  bodies.checked = saved.bodies !== false
  const body = h('div', { class: 'x-form cl-form ni-form' },
    h('p', { class: 'x-note' }, (ws ? `${ws} · ` : '') + tt('통합이 볼 수 있는 맨 위 항목 {n}개입니다. 고른 항목의 하위 페이지 · 데이터베이스 · 그림까지 함께 가져옵니다.', { n: C.roots.length })),
    h('label', { class: 'x-row ni-all' }, count, all),
    list,
    h('label', { class: 'x-row' }, h('span', null, tt('넣을 곳')), where),
    h('label', { class: 'x-row' }, h('span', null, tt('데이터베이스 행의 본문도 가져오기')), bodies),
    h('p', { class: 'x-note' }, tt('노션은 통합마다 초당 요청 수를 제한합니다. 페이지가 많으면 몇 분 걸릴 수 있고, 중간에 취소하면 문서는 바뀌지 않습니다.')))
  return modal({ title: tt('노션에서 가져올 항목'), body, actions: [{ label: tt('취소') }, { label: tt('가져오기'), primary: true, run: () => {
    const roots = C.roots.filter((_, i) => boxes[i].checked)
    if (!roots.length) { toast(tt('가져올 항목을 고르세요')); return null }
    lsSet(NOTION_OPT_KEY, { bodies: bodies.checked })
    return { roots, parent: where.value || null, bodies: bodies.checked }
  } }], onOpen: ({ el }) => { const m = $('.modal', el); if (m) m.classList.add('cl-modal', 'ni-modal') } })
}
