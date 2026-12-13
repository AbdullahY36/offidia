// 노션 가져오기의 속도: 노션 요청 한도(초당 약 3번, NOTION_PACE.gap) 안에서 차례를 비우지 않는다.
// 확인하는 것: (1) 블록 목록을 앞서 함께 요청한다(응답이 늦어도 다음 요청이 간격대로 나간다) — 동시에 걸린 요청 수
// (2) 파일(그림 · 첨부 · 아이콘 · 파일 속성)은 뒤에서 받는다 — 느린 파일을 받는 동안에도 블록 요청이 나간다
// (3) 그래도 결과는 하나씩 읽을 때와 같다: 블록 순서 · 들여쓰기 · 다단 · 행 본문 · 댓글 순서와 자리,
//     받지 못한 그림 · 첨부 블록과 파일 속성 값은 빠지고(건너뛴 항목에 적힌다) 콜아웃 아이콘은 💡, 그 블록의 댓글은 페이지 댓글로
// (4) 보기(GET /views/{id})를 함께 묻는다
// (5) 중단: 뒤에서 받던 파일도 멈추고 문서는 그대로
// (6) 받을 파일이 밀리면 블록 읽기가 파일이 끝나기를 기다렸다 이어간다(타이머 없이 — 숨은 탭에서 연달아 건 타이머는 1분에 한 번으로 늦춰진다)
// (7) 그림 굽기(WebP)는 받기와 따로 센다: 오래 굽는 동안에도 받기 · 블록 읽기가 이어간다. 블록 읽기는 맨 앞 파일 주소가 곧 만료될 때만 기다린다
const H = require('./lib/harness'), { ok, eq } = H
const TOKEN = 'ntn_speed_secret'
const IGNORE = /ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|ERR_FILE_NOT_FOUND|status of (401|403|404|429)|ERR_ABORTED|net::ERR_FAILED/
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'Authorization, Content-Type, Notion-Version',
  'access-control-allow-methods': 'GET, POST, PATCH, OPTIONS', 'access-control-expose-headers': 'X-Notion-Request-Id, Retry-After' }
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
const S3 = 'https://prod-files-secure.s3.us-west-2.amazonaws.com/ws-9/'
const T0 = '2026-01-02T03:04:05.000Z'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const U = (n) => `${String(n).padStart(8, '0')}-0000-4000-8000-${String(n).padStart(12, '0')}`
const dl = (id) => String(id).replace(/-/g, '')
const ann = { bold: false, italic: false, strikethrough: false, underline: false, code: false, color: 'default' }
const rt = (content) => ({ type: 'text', text: { content, link: null }, annotations: ann, plain_text: content, href: null })
const hosted = (name) => ({ type: 'file', file: { url: S3 + name + '?X-Amz-Signature=abc', expiry_time: '2026-12-12T08:00:00.000Z' } })
const KIM = U(900)

// ---- 가짜 작업 공간 ----
const HOME = U(1), SUB = U(2), DB = U(10), DS = U(11), R1 = U(20), R2 = U(21), R3 = U(22)
const BLOCKS = {}, CHILDREN = {}, PAGES = {}
let seq = 0
function setKids(pid, kids, ptype) { CHILDREN[dl(pid)] = kids; for (const k of kids) k.parent = { type: ptype, [ptype]: pid } }
function B(type, data = {}, kids = null, extra = {}) {
  const id = extra.id || U(1000 + ++seq)
  const b = { object: 'block', id, type, [type]: data, has_children: !!(kids && kids.length), in_trash: false, created_time: T0, last_edited_time: T0, ...extra }
  BLOCKS[dl(id)] = b
  if (kids) setKids(id, kids, 'block_id')
  return b
}
const para = (text, kids) => B('paragraph', { rich_text: [rt(text)], color: 'default' }, kids)
const toggle = (text, kids) => B('toggle', { rich_text: [rt(text)], color: 'default' }, kids)
function pageObj(id, parent, title, extra = {}) {
  const p = { object: 'page', id, parent, created_time: T0, last_edited_time: T0, created_by: { object: 'user', id: KIM }, last_edited_by: { object: 'user', id: KIM }, in_trash: false,
    icon: null, cover: null, properties: { title: { id: 'title', type: 'title', title: [rt(title)] } }, url: 'https://www.notion.so/' + dl(id), ...extra }
  PAGES[dl(id)] = p
  return p
}
const IMG_SLOW = U(60), IMG_BAD = U(61), CALL_BAD = U(62)
pageObj(HOME, { type: 'workspace', workspace: true }, 'Home', { icon: hosted('page-icon.png'), cover: hosted('cover.png') })
pageObj(SUB, { type: 'page_id', page_id: HOME }, 'Sub')
setKids(HOME, [
  para('A'),
  toggle('T1', [para('T1a'), toggle('T1b', [para('T1b-x'), para('T1b-y')]), para('T1c')]),
  B('image', { ...hosted('slow.png'), caption: [] }, null, { id: IMG_SLOW }),
  toggle('T2', [para('T2a'), para('T2b')]),
  B('image', { ...hosted('missing.png'), caption: [] }, null, { id: IMG_BAD }),
  B('callout', { rich_text: [rt('Callout')], color: 'default', icon: { type: 'custom_emoji', custom_emoji: { id: 'ce', name: 'gone', url: S3 + 'emoji-gone.png' } } }, [para('C-in')], { id: CALL_BAD }),
  B('column_list', {}, [B('column', { width_ratio: 0.5 }, [para('L1'), toggle('L2', [para('L2a')])]), B('column', { width_ratio: 0.5 }, [para('R1')])]),
  B('child_page', { title: 'Sub' }, null, { id: SUB }),
  toggle('T3', [para('T3a'), toggle('T3b', [para('T3b-x')])]),
  B('file', { ...hosted('doc.pdf'), caption: [], name: 'doc.pdf' }),
  B('child_database', { title: 'Tasks' }, null, { id: DB }),
  para('Z'),
], 'page_id')
setKids(SUB, [para('S1'), toggle('S2', [para('S2a')])], 'page_id')
const P = (type, value, id) => ({ id: id || type, type, [type]: value })
const row = (id, title, files) => pageObj(id, { type: 'data_source_id', data_source_id: DS, database_id: DB }, title, { properties: { Name: P('title', [rt(title)], 'title'), Attach: P('files', files, 'at') } })
const ROWS = [row(R1, 'Row1', [{ name: 'a.txt', ...hosted('a.txt') }, { name: 'gone.txt', ...hosted('gone.txt') }]), row(R2, 'Row2', []), row(R3, 'Row3', [{ name: 'a.txt', ...hosted('a.txt') }])]
setKids(R1, [para('R1 body'), toggle('R1 t', [para('R1 t-a')])], 'page_id')
setKids(R2, [para('R2 body')], 'page_id')
setKids(R3, [], 'page_id')
const DBO = { object: 'database', id: DB, title: [rt('Tasks')], parent: { type: 'page_id', page_id: HOME }, is_inline: true, in_trash: false, icon: null, cover: null,
  created_time: T0, last_edited_time: T0, data_sources: [{ id: DS, name: 'Tasks' }] }
const DSO = { object: 'data_source', id: DS, title: [rt('Tasks')], parent: { type: 'database_id', database_id: DB }, database_parent: { type: 'page_id', page_id: HOME }, in_trash: false, icon: null,
  properties: { Name: { id: 'title', name: 'Name', type: 'title', title: {} }, Attach: { id: 'at', name: 'Attach', type: 'files', files: {} } } }
const VIEW_IDS = [U(70), U(71), U(72), U(73)]
const VIEWS = Object.fromEntries(VIEW_IDS.map((id, i) => [dl(id), { object: 'view', id, name: 'V' + i, type: 'table', data_source_id: DS, parent: { type: 'database_id', database_id: DB }, configuration: {} }]))
const cmt = (n, parent, by, text, at) => ({ object: 'comment', id: U(3000 + n), parent, discussion_id: U(3100 + n), created_time: at, last_edited_time: at,
  created_by: { object: 'user', id: by }, rich_text: [rt(text)], attachments: [], display_name: { type: 'user', resolved_name: '' } })
const T1_ID = CHILDREN[dl(HOME)][1].id, T2_ID = CHILDREN[dl(HOME)][3].id
const COMMENTS = {
  [dl(HOME)]: [cmt(1, { type: 'page_id', page_id: HOME }, KIM, 'page note', '2026-01-03T00:00:00.000Z')],
  [dl(T2_ID)]: [cmt(2, { type: 'block_id', block_id: T2_ID }, KIM, 'on T2', '2026-01-04T00:00:00.000Z')],
  [dl(T1_ID)]: [cmt(3, { type: 'block_id', block_id: T1_ID }, KIM, 'on T1', '2026-01-05T00:00:00.000Z')],
  [dl(IMG_BAD)]: [cmt(4, { type: 'block_id', block_id: IMG_BAD }, KIM, 'on broken image', '2026-01-06T00:00:00.000Z')],
}
const ME = { object: 'user', id: U(800), type: 'bot', name: 'offidia import', bot: { owner: { type: 'workspace', workspace: true }, workspace_name: 'Speed WS' } }
const USERS = [{ object: 'user', id: KIM, type: 'person', name: 'Kim', avatar_url: null, person: { email: 'kim@example.com' } }, ME]
const SEARCH = [PAGES[dl(HOME)], PAGES[dl(SUB)], DSO, ...ROWS]

function fakeNotion() {
  const N = { log: [], inflight: 0, maxInflight: 0, latency: 0, slowHold: null, slowAt: [0, 0] }
  const json = (route, status, body) => route.fulfill({ status, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify(body) })
  const err = (route, status, code) => json(route, status, { object: 'error', status, code, message: code })
  const list = (all) => ({ object: 'list', results: all, has_more: false, next_cursor: null })
  N.handle = async (route) => {
    const req = route.request(), url = new URL(req.url()), method = req.method()
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS })
    const path = url.pathname, key = `${method} ${path}`
    N.log.push({ key, at: Date.now() })
    N.inflight++; N.maxInflight = Math.max(N.maxInflight, N.inflight)
    try {
      if (N.latency) await sleep(N.latency) // 노션의 응답 시간
      if (req.headers().authorization !== 'Bearer ' + TOKEN) return err(route, 401, 'unauthorized')
      let m
      if (key === 'GET /v1/users/me') return json(route, 200, ME)
      if (key === 'GET /v1/users') return json(route, 200, list(USERS))
      if (key === 'POST /v1/search') return json(route, 200, list(SEARCH))
      if (key === 'GET /v1/comments') return json(route, 200, list(COMMENTS[dl(url.searchParams.get('block_id') || '')] || []))
      if (method === 'GET' && (m = path.match(/^\/v1\/blocks\/([\w-]+)\/children$/))) {
        const id = dl(m[1])
        if (!CHILDREN[id] && !PAGES[id] && !BLOCKS[id]) return err(route, 404, 'object_not_found')
        return json(route, 200, list(CHILDREN[id] || []))
      }
      if (method === 'GET' && (m = path.match(/^\/v1\/pages\/([\w-]+)$/))) { const p = PAGES[dl(m[1])]; return p ? json(route, 200, p) : err(route, 404, 'object_not_found') }
      if (method === 'GET' && (m = path.match(/^\/v1\/databases\/([\w-]+)$/))) return dl(m[1]) === dl(DB) ? json(route, 200, DBO) : err(route, 404, 'object_not_found')
      if (key === 'GET /v1/views') return json(route, 200, list(VIEW_IDS.map((id) => ({ object: 'view', id }))))
      if (method === 'GET' && (m = path.match(/^\/v1\/views\/([\w-]+)$/))) { const v = VIEWS[dl(m[1])]; return v ? json(route, 200, v) : err(route, 404, 'object_not_found') }
      if (method === 'GET' && (m = path.match(/^\/v1\/data_sources\/([\w-]+)$/))) return dl(m[1]) === dl(DS) ? json(route, 200, DSO) : err(route, 404, 'object_not_found')
      if (method === 'POST' && (m = path.match(/^\/v1\/data_sources\/([\w-]+)\/query$/))) return dl(m[1]) === dl(DS) ? json(route, 200, list(ROWS)) : err(route, 404, 'object_not_found')
      return err(route, 404, 'object_not_found')
    } finally { N.inflight-- }
  }
  N.files = async (route) => {
    const url = new URL(route.request().url()), name = url.pathname.split('/').pop()
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, HEAD' } })
    N.log.push({ key: 'S3 ' + name, at: Date.now() })
    const types = { 'slow.png': 'image/png', 'page-icon.png': 'image/png', 'cover.png': 'image/png', 'doc.pdf': 'application/pdf', 'a.txt': 'text/plain' }
    if (name === 'slow.png') { N.slowAt[0] = Date.now(); await (N.slowHold || sleep(2500)); N.slowAt[1] = Date.now() } // 느린 파일: 받는 동안에도 블록 요청이 나가야 한다
    if (!types[name]) return route.fulfill({ status: 403, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/xml' }, body: '<Error><Code>AccessDenied</Code></Error>' })
    return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': types[name] }, body: /png$/.test(name) ? PNG : name === 'doc.pdf' ? Buffer.from('%PDF-1.4 test') : Buffer.from('hello') })
  }
  return N
}

;(async () => {
  const N = fakeNotion()
  const T = await H.open({ kind: 'empty+hook', edit: true, ignore: IGNORE, timeout: 20000 })
  const { page, ctx } = T
  await ctx.route(/^https?:\/\//, (route) => route.fulfill({ status: 200, headers: { 'content-type': 'text/html' }, body: '' }))
  await ctx.route(/^https:\/\/api\.notion\.com\//, N.handle)
  await ctx.route(/^https:\/\/prod-files-secure\.s3\.us-west-2\.amazonaws\.com\//, N.files)
  const ev = (s) => page.evaluate((x) => window.__ev(x), s)
  const doc = () => page.evaluate(() => window.offidia.doc())
  const btn = (text) => page.locator('.modal .acts button', { hasText: text })
  const modalTitle = (t) => page.waitForFunction((x) => [...document.querySelectorAll('.modal h2')].some((h) => h.textContent === x), t, { timeout: 90000 })
  const GAP = 120, LAT = 500
  await ev(`NOTION_PACE.gap = ${GAP}`)
  N.latency = LAT

  // ---- 가져오기(댓글 포함) ----
  const t0 = Date.now()
  const pRun = page.evaluate(({ tok, id }) => window.offidia.importNotion({ token: tok, only: [id], images: 'none' }), { tok: TOKEN, id: HOME })
  await modalTitle('노션 가져오기 완료')
  const took = Date.now() - t0
  const summary = await page.textContent('.modal')
  await btn('확인').click()
  const res = await pRun
  ok(res && res.pages === 2 && res.databases === 1 && res.rows === 3, 'import: pages, database and rows', res)

  // (1) 블록 목록 · 보기 · 댓글을 앞서 함께 묻는다: 응답이 늦어도(LAT) 요청이 간격(GAP)대로 겹쳐 나간다
  const api = N.log.filter((x) => !x.key.startsWith('S3 '))
  ok(N.maxInflight >= 3, 'speed: several Notion requests are in flight at once (read-ahead)', { maxInflight: N.maxInflight })
  // 블록 목록 요청 사이의 간격: 하나씩 기다리면 응답 시간(LAT) 이상, 앞서 읽으면 요청 간격(GAP) 가까이
  const kids = api.filter((x) => /\/children$/.test(x.key)), gaps = kids.slice(1).map((x, i) => x.at - kids[i].at).sort((a, b) => a - b)
  const median = gaps[gaps.length >> 1]
  ok(median < LAT / 2, 'speed: block lists did not wait one by one', { median, LAT, GAP, lists: kids.length, took, requests: api.length })
  const views = api.filter((x) => /^GET \/v1\/views\//.test(x.key)).map((x) => x.at)
  ok(views.length === 4 && views[3] - views[0] < 3 * LAT, 'speed: views are asked together', views.map((t) => t - views[0]))

  // (2) 느린 그림을 받는 동안에도 블록 요청이 나갔다
  const during = api.filter((x) => x.at > N.slowAt[0] + 50 && x.at < N.slowAt[1] - 50)
  ok(N.slowAt[1] > N.slowAt[0] && during.length >= 3, 'speed: Notion requests go on while a slow file downloads', { during: during.length, hold: N.slowAt[1] - N.slowAt[0] })

  // (3) 결과는 하나씩 읽을 때와 같다
  const d = await doc()
  const home = d.pages.find((p) => p.title === 'Home'), sub = d.pages.find((p) => p.title === 'Sub')
  const txt = (b) => (b.html || '').replace(/<[^>]+>/g, '')
  const shape = home.blocks.map((b) => [b.type, b.indent || 0, b.type === 'page' ? 'page' : b.type === 'database' ? 'db' : txt(b) || b.name || ''])
  eq('order: blocks keep Notion order and nesting', shape, [
    ['p', 0, 'A'], ['toggle', 0, 'T1'], ['p', 1, 'T1a'], ['toggle', 1, 'T1b'], ['p', 2, 'T1b-x'], ['p', 2, 'T1b-y'], ['p', 1, 'T1c'],
    ['image', 0, ''], ['toggle', 0, 'T2'], ['p', 1, 'T2a'], ['p', 1, 'T2b'],
    ['callout', 0, 'Callout'], ['p', 1, 'C-in'],
    ['columns', 0, ''], ['column', 1, ''], ['p', 2, 'L1'], ['toggle', 2, 'L2'], ['p', 3, 'L2a'], ['column', 1, ''], ['p', 2, 'R1'],
    ['page', 0, 'page'], ['toggle', 0, 'T3'], ['p', 1, 'T3a'], ['toggle', 1, 'T3b'], ['p', 2, 'T3b-x'],
    ['file', 0, 'doc.pdf'], ['database', 0, 'db'], ['p', 0, 'Z']])
  const img = home.blocks.find((b) => b.type === 'image')
  ok(img && /^asset:/.test(img.src) && d.assets[img.src.slice(6)], 'files: the slow image arrived as an asset', img && img.src)
  ok(/^asset:/.test(home.icon || '') && /^asset:/.test(home.cover || ''), 'files: page icon and cover are assets', [home.icon, home.cover])
  ok(/^asset:/.test((home.blocks.find((b) => b.type === 'file') || {}).src || ''), 'files: attached file is an asset')
  eq('files: a callout whose icon failed gets 💡', (home.blocks.find((b) => b.type === 'callout') || {}).icon, '💡')
  ok(!JSON.stringify(d).includes('\u0001nf:'), 'files: no placeholder is left in the document')
  ok(/missing\.png/.test(summary) && /gone\.txt/.test(summary), 'files: failed files are listed as skipped', summary.slice(0, 400))
  eq('sub page: body', sub.blocks.map((b) => [b.type, b.indent || 0, txt(b)]), [['p', 0, 'S1'], ['toggle', 0, 'S2'], ['p', 1, 'S2a']])
  const dbp = d.pages.find((p) => p.db && p.title === 'Tasks')
  const rowsOf = d.pages.filter((p) => dbp && p.parent === dbp.id)
  const r1 = rowsOf.find((p) => p.title === 'Row1'), r3 = rowsOf.find((p) => p.title === 'Row3')
  eq('rows: bodies in order', r1 && r1.blocks.map((b) => [b.type, b.indent || 0, txt(b)]), [['p', 0, 'R1 body'], ['toggle', 0, 'R1 t'], ['p', 1, 'R1 t-a']])
  const attach = dbp && dbp.db.props.find((p) => p.name === 'Attach')
  const v1 = r1 && attach && r1.props[attach.id], v3 = r3 && attach && r3.props[attach.id]
  ok(Array.isArray(v1) && v1.length === 1 && v1[0].name === 'a.txt' && /^asset:/.test(v1[0].src), 'rows: file property keeps what arrived and drops the failed one', v1)
  ok(Array.isArray(v3) && v3.length === 1 && v1 && v3[0].src === v1[0].src, 'rows: the same file is shared', v3)
  eq('views: all four, in order', dbp && (dbp.db.views || []).map((v) => v.name), ['V0', 'V1', 'V2', 'V3'])
  const cms = (home.comments || []).map((c) => [c.block ? (home.blocks.find((b) => b.id === c.block) || {}).type + ':' + txt(home.blocks.find((b) => b.id === c.block) || {}) : 'page', c.items.map((i) => i.text).join('|')])
  eq('comments: page and block comments in place; the broken image\'s comment moves to the page', cms, [['page', 'page note'], ['toggle:T1', 'on T1'], ['toggle:T2', 'on T2'], ['page', 'on broken image']])

  // (6) 받을 파일이 밀릴 때(fileQueue): 블록 읽기는 파일이 끝나기를 기다렸다가 이어간다 — 타이머로 다시 보지 않는다(숨은 탭에서도).
  //     숨은 탭처럼(document.hidden) 진행 창도 그릴 틈을 기다리지 않는다
  await page.evaluate(() => Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }))
  await ev('NOTION_PACE.files = 1; NOTION_PACE.fileQueue = 1')
  N.latency = 50
  await ev(`NOTION_PACE.gap = 30`)
  const pBack = page.evaluate(({ tok, id }) => window.offidia.importNotion({ token: tok, only: [id], images: 'none', comments: false, resume: false }), { tok: TOKEN, id: HOME })
  await modalTitle('노션 가져오기 완료')
  await btn('확인').click()
  const rBack = await pBack
  const homes = (await doc()).pages.filter((p) => p.title === 'Home'), home2 = homes[homes.length - 1]
  ok(rBack && rBack.pages === 2 && homes.length === 2, 'backpressure: one file at a time still finishes', rBack)
  eq('backpressure: same result', home2 && home2.blocks.map((b) => [b.type, b.indent || 0, b.type === 'page' ? 'page' : b.type === 'database' ? 'db' : txt(b) || b.name || '']), shape)
  await page.evaluate(() => { delete document.hidden })
  await ev('NOTION_PACE.files = 4; NOTION_PACE.fileQueue = 2000')

  // (7) 굽기(WebP)는 받기와 따로: 그림 하나를 오래 굽는 동안에도 다른 파일을 받고 블록을 읽는다(굽기는 하나씩)
  await ev(`NOTION_PACE.bake = 1; globalThis.__bk = []; globalThis.__shrink0 = notionShrink
    notionShrink = async (C, b, label) => { const t = Date.now(); await new Promise((r) => setTimeout(r, 1500)); __bk.push([t, Date.now(), label]); return '' }`)
  N.log.length = 0
  const pBake = page.evaluate(({ tok, id }) => window.offidia.importNotion({ token: tok, only: [id], images: 'none', comments: false, resume: false }), { tok: TOKEN, id: HOME })
  await modalTitle('노션 가져오기 완료')
  await btn('확인').click()
  const rBake = await pBake
  const bk = await ev('__bk')
  const first = bk.length ? bk.reduce((a, x) => (x[0] < a[0] ? x : a)) : [0, 0]
  const s3In = N.log.filter((x) => x.key.startsWith('S3 ') && x.at > first[0] && x.at < first[1]).map((x) => x.key)
  const apiIn = N.log.filter((x) => !x.key.startsWith('S3 ') && x.at > first[0] && x.at < first[1])
  ok(rBake && rBake.pages === 2 && bk.length >= 2, 'bake: images were baked one by one', { bk: bk.map((x) => [x[1] - x[0], x[2]]) })
  ok(bk.every((x, i) => i === 0 || x[0] >= bk[i - 1][1] - 5), 'bake: one at a time (NOTION_PACE.bake = 1)', bk.map((x) => [x[0] - bk[0][0], x[1] - bk[0][0]]))
  ok(s3In.length >= 2 && apiIn.length >= 2, 'bake: other files download and blocks are read while an image bakes', { s3In, api: apiIn.length })
  await ev('notionShrink = __shrink0; NOTION_PACE.bake = 2')
  // 파일 주소가 만료되는 시각(S3 서명) · 블록 읽기가 기다리는 때(맨 앞 파일 주소가 곧 만료된다)
  eq('expiry: from the S3 signature', await ev(`notionDue('https://s3/a.png?X-Amz-Date=20261213T083000Z&X-Amz-Expires=3600&X-Amz-Signature=x')`), Date.UTC(2026, 11, 13, 9, 30, 0))
  ok(await ev(`notionDue('https://s3/a.png') === Infinity && notionDue('https://s3/a.png?X-Amz-Signature=x') > Date.now() + 3500e3`), 'expiry: unsigned never, signed without date in an hour')
  eq('backpressure: waits only when the oldest waiting file expires soon', await ev(`[
    notionFull({ dl: { q: [{ due: Date.now() + 40 * 60000 }] } }), notionFull({ dl: { q: [{ due: Date.now() + 5 * 60000 }] } }),
    notionFull({ dl: { q: [] } }), notionFull({ dl: { q: Array.from({ length: NOTION_PACE.fileQueue }, () => ({ due: Infinity })) } })]`), [false, true, false, true])

  // (5) 중단: 느린 파일을 받는 중에 중단하면 문서는 그대로고 진행 창이 닫힌다
  const before = (await doc()).pages.length
  let release
  N.slowHold = new Promise((r) => { release = r })
  N.latency = 50
  await ev(`NOTION_PACE.gap = 30`)
  const pStop = page.evaluate(({ tok, id }) => window.offidia.importNotion({ token: tok, only: [id], images: 'none', comments: false, resume: false }), { tok: TOKEN, id: HOME })
  await page.waitForFunction(() => /파일을 받는 중/.test((document.querySelector('.modal') || {}).textContent || ''), null, { timeout: 30000 })
  ok(true, 'cancel: waits for the slow file after reading the blocks')
  await page.locator('.modal button', { hasText: /중단|취소/ }).first().click()
  const stopped = await pStop
  release()
  eq('cancel: returns null', stopped, null)
  eq('cancel: document unchanged', (await doc()).pages.length, before)

  ok(!T.errs.length, 'no console errors', T.errs.slice(0, 5))
  await T.browser.close(); process.exit(H.fails() ? 1 : 0)
})().catch(async (e) => { console.log('FAIL exception: ' + (e && e.stack || e)); await H.closeAll(); process.exit(1) })
