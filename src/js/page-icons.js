// ---- 페이지 아이콘 (Lucide 전체) ------------------------------------------------------
// 페이지 · 콜아웃 · 문서 아이콘 값은 이모지, 이미지('asset:…' · 주소) 말고도 아이콘일 수 있다.
//   'icon:이름' 또는 'icon:이름:색' — 이름은 Lucide 아이콘(icon-pack-data.js), 색은 글자 색 이름(COLOR_NAMES). 색이 없으면 기본 색.
// 그림은 압축되어 있어 처음 쓸 때 한 번 푼다(DecompressionStream, 이모지 그림과 같은 방식). 화면 아이콘 묶음(icons-data.js)에
// 있는 이름은 풀기 전에도 바로 그리고, 나머지는 같은 크기의 빈 자리표시(.pgi-wait)를 두었다가 다 풀리면 바꾼다.
//  - isPageIcon(v)            아이콘 값인가
//  - pageIconOf(v)            값 → { name, color } (아이콘 값이 아니면 null). 바뀐 이름(별칭)은 지금 이름으로, 모르는 이름은 ''
//  - pageIconValue(name, c)   이름 · 색 → 값
//  - pageIconNode(v)          <svg class="pgi">(또는 자리표시)
//  - pageIconSvg(v, o)        SVG 글(내보내기 · 탭 아이콘 · 멘션). 아직 못 풀었으면 ''
//  - searchPageIcons(q)       이름 · Lucide 검색어(영어) · 한국어 낱말로 찾는다(한국어는 이모지 사전과 PI_KO로 영어 낱말로 옮겨 찾는다)
//  - pageIconFor(name)        다른 앱의 아이콘 이름(노션 등) → 가장 가까운 아이콘 이름('' = 못 찾음). 묶음이 풀린 뒤에 쓴다
const PI_NAMES = PAGE_ICON_NAMES.split(/\s+/).filter(Boolean)
const PI_INDEX = new Map(PI_NAMES.map((n, i) => [n, i]))
const PI_ALIAS = new Map(PAGE_ICON_ALIASES.split(/\s+/).filter(Boolean).map((s) => s.split('=')))
/** 지금 이름 → 바뀌기 전 이름들(검색에서 예전 이름 · 다른 앱 이름으로도 찾게) */
const PI_OLD = new Map()
for (const [a, n] of PI_ALIAS) PI_OLD.set(n, [...(PI_OLD.get(n) || []), a])
const PI_RE = /^icon:([a-z0-9]+(?:-[a-z0-9]+)*)(?::([a-z]+))?$/
/** 색 이름 → [밝은 화면, 어두운 화면] 색. CSS 변수를 쓸 수 없는 곳(탭 아이콘)용. '' 는 기본 색, 나머지는 colors.css 의 --t-* 와 같다 */
const PI_HEX = { '': ['#55534e', '#c8c6c1'], gray: ['#787774', '#9b9b9b'], brown: ['#9f6b53', '#ba856f'], orange: ['#d9730d', '#c77d48'], yellow: ['#cb912f', '#ca9849'],
  green: ['#448361', '#529e72'], blue: ['#337ea9', '#5e87c9'], purple: ['#9065b0', '#9d68d3'], pink: ['#c14c8a', '#d15796'], red: ['#d44c47', '#df5452'] }
const PI_RECENT_KEY = 'offidia:icon-recent'
const PI_COLOR_KEY = 'offidia:icon-color'
const piArt = { body: null, words: null, state: 'idle', ready: null } // state: idle → loading → ready | off
/** 고르기 창 맨 위 "추천": 페이지 아이콘으로 많이 쓰는 것(묶음에 없는 이름은 빠진다) */
const PI_FEATURED = `file-text notebook-pen book-open library bookmark calendar clock alarm-clock house building briefcase folder archive inbox
mail message-circle messages-square users user contact star heart flag lightbulb sparkles rocket target trophy medal graduation-cap
list-todo square-check circle-check clipboard-list kanban layout-grid table chart-line chart-pie chart-column database code terminal
bug settings wrench hammer key lock shield bell megaphone link paperclip tag package truck globe map map-pin plane car store
shopping-cart credit-card wallet banknote receipt gift cake coffee utensils eighth-notes camera image video mic headphones palette
pen-tool pencil zap flame leaf sprout tree-deciduous sun moon cloud umbrella heart-pulse dumbbell brain puzzle gamepad-2 dices
flask-conical atom dna paw-print cat dog fish bird`.split(/\s+/).filter((n) => PI_INDEX.has(n))

const isPageIcon = (v) => typeof v === 'string' && PI_RE.test(v)
/** 이름 → 그릴 수 있는 이름(별칭은 지금 이름으로). 묶음에도 화면 아이콘에도 없으면 '' */
function pageIconName(n) {
  if (PI_INDEX.has(n)) return n
  const a = PI_ALIAS.get(n)
  if (a) return a
  return Object.hasOwn(ICONS, n) ? n : ''
}
function pageIconOf(v) {
  const m = typeof v === 'string' ? PI_RE.exec(v) : null
  if (!m) return null
  return { name: pageIconName(m[1]), color: COLOR_NAMES.includes(m[2]) ? m[2] : '' }
}
const pageIconValue = (name, color = '') => 'icon:' + name + (COLOR_NAMES.includes(color) ? ':' + color : '')
/** 아이콘을 고르지 않은 페이지에 그리는 선 아이콘 값(그리기만 하고 저장하지 않는다).
 *  데이터베이스는 첫 보기 종류의 아이콘(보기 탭과 같은 모양), 나머지 페이지 · 행 · 템플릿은 문서 모양 */
function defaultPageIcon(p) {
  if (!p || !p.db) return 'icon:file-text'
  const v = Array.isArray(p.db.views) ? p.db.views[0] : null
  return 'icon:' + ((v && VIEW_TYPES[v.type]) || VIEW_TYPES.table).icon
}

/** 묶음을 푼다(한 번만). 다 풀리거나 못 풀면 끝나는 약속 */
function loadPageIcons() {
  if (piArt.ready) return piArt.ready
  if (typeof DecompressionStream !== 'function' || typeof atob !== 'function') { piArt.state = 'off'; piArt.ready = Promise.resolve(); return piArt.ready }
  piArt.state = 'loading'
  piArt.ready = (async () => {
    const b64 = atob(PAGE_ICON_PACK) // 줄바꿈은 atob이 건너뛴다
    const bin = new Uint8Array(b64.length)
    for (let i = 0; i < b64.length; i++) bin[i] = b64.charCodeAt(i)
    const lines = new TextDecoder().decode(await pipeBytes(bin, new DecompressionStream('deflate-raw'))).split('\n')
    if (lines.length !== PI_NAMES.length) throw new Error(`아이콘 ${lines.length}개, 이름 ${PI_NAMES.length}개`) // i18n-ignore — 개발자용(콘솔에만 남는다)
    piArt.body = new Array(lines.length)
    piArt.words = new Array(lines.length)
    lines.forEach((ln, i) => {
      const tab = ln.indexOf('\t')
      piArt.body[i] = ln.slice(0, tab)
      const tags = ln.slice(tab + 1).split(',').filter(Boolean)
      // 검색어: 말 그대로(여러 낱말이면 그 말 전체)와 낱말 하나하나
      piArt.words[i] = [...new Set([...tags, ...tags.flatMap((t) => (t.includes(' ') ? t.split(' ') : []))])]
    })
    piArt.state = 'ready'
  })().catch((e) => {
    piArt.state = 'off'
    console.warn('offidia: 페이지 아이콘 묶음을 풀지 못했습니다', e)
  }).finally(upgradePageIcons)
  return piArt.ready
}
/** 아이콘 이름의 SVG 안쪽. 묶음을 아직 못 풀었으면(풀기를 시작하고) null, 묶음에도 화면 아이콘에도 없으면 '' */
function pageIconBody(name) {
  if (!name) return ''
  if (piArt.state === 'ready' && PI_INDEX.has(name)) return piArt.body[PI_INDEX.get(name)]
  if (Object.hasOwn(ICONS, name)) return ICONS[name]
  if (piArt.state === 'off' || !PI_INDEX.has(name)) return ''
  loadPageIcons()
  return null
}
const PI_SVG_ATTRS = [['viewBox', '0 0 24 24'], ['fill', 'none'], ['stroke', 'currentColor'], ['stroke-width', '2'], ['stroke-linecap', 'round'], ['stroke-linejoin', 'round']]
function pageIconNode(v) {
  const ic = pageIconOf(v)
  if (!ic) return emojiNode(str(v))
  const body = pageIconBody(ic.name)
  if (body === null) return h('span', { class: 'pgi-wait', dataset: { pgi: v } })
  const s = document.createElementNS(SVG_NS, 'svg')
  for (const [k, val] of PI_SVG_ATTRS) s.setAttribute(k, val)
  s.setAttribute('aria-hidden', 'true')
  s.setAttribute('focusable', 'false')
  s.setAttribute('class', 'pgi')
  if (ic.color) s.dataset.c = ic.color
  s.innerHTML = body || ICONS['file-text'] // 모르는 이름: 문서 모양으로
  return s
}
/** SVG 글. o.stroke: 선 색(기본 currentColor), o.attrs: <svg>에 더할 속성 글. 묶음을 아직 못 풀었으면 '' */
function pageIconSvg(v, o = {}) {
  const ic = pageIconOf(v)
  const body = ic ? pageIconBody(ic.name) : ''
  if (body === null || !ic) return ''
  const attrs = PI_SVG_ATTRS.map(([k, val]) => `${k}="${k === 'stroke' && o.stroke ? escapeHtml(o.stroke) : val}"`).join(' ')
  return `<svg xmlns="${SVG_NS}" ${attrs}${o.attrs ? ' ' + o.attrs : ''}>${body || ICONS['file-text']}</svg>`
}
const pageIconUrl = (v, stroke) => { const s = pageIconSvg(v, { stroke }); return s ? 'data:image/svg+xml,' + encodeURIComponent(s) : '' }
/** 아이콘 색의 CSS 값 */
const pageIconCss = (v) => { const ic = pageIconOf(v); return ic && ic.color ? `var(--t-${ic.color})` : 'var(--pgi-def)' }
/** 아이콘 색의 실제 색(밝은 화면 0, 어두운 화면 1) */
const pageIconHex = (v, dark) => { const ic = pageIconOf(v); return PI_HEX[(ic && ic.color) || ''][dark ? 1 : 0] }
/** 멘션 앞 아이콘: 선 모양을 가리개(mask)로 쓰고 글자 색 변수로 칠한다(어두운 화면에서도 맞는 색). 아이콘 값이 아니면 false */
function mentionPageIcon(a, v) {
  a.classList.remove('pgi-icon', 'pgi-pending')
  if (!isPageIcon(v)) return false
  const url = pageIconUrl(v, '#000')
  if (!url) { a.classList.add('pgi-pending'); a.style.removeProperty('--mi'); return true } // 다 풀리면 upgradePageIcons가 다시 부른다
  a.classList.add('img-icon', 'pgi-icon')
  a.style.setProperty('--mi', `url("${url}")`)
  a.style.setProperty('--mic', pageIconCss(v))
  return true
}
/** 다 풀린 뒤(또는 못 풀었을 때): 자리표시를 그림으로, 멘션과 탭 아이콘도 다시 */
function upgradePageIcons() {
  for (const el of document.querySelectorAll('.pgi-wait')) el.replaceWith(pageIconNode(el.dataset.pgi))
  for (const a of document.querySelectorAll('a.mention.pgi-pending')) {
    const p = typeof pageById === 'function' && pageById(a.dataset.page)
    if (p) setMentionIcon(a, p); else a.classList.remove('pgi-pending')
  }
  if (S.doc) updateFavicon(pageById(S.pageId))
}
/** 문서가 아이콘 값을 쓰는가(내보내기 전에 묶음을 풀어 둘지) */
function docUsesPageIcons(doc = S.doc) {
  if (!doc) return false
  if (isPageIcon(doc.icon)) return true
  return (doc.pages || []).some((p) => isPageIcon(p.icon) || (p.blocks || []).some((b) => b.type === 'callout' && isPageIcon(b.icon)))
}
/** 아이콘 값을 쓰는 문서면 묶음을 풀어 둔다(내보내기처럼 그 자리에서 SVG 글이 필요한 일 앞에) */
const pageIconsReady = () => (docUsesPageIcons() ? loadPageIcons() : Promise.resolve())

// ---- 검색 ----
// 한국어 낱말 → 영어 검색어. 이모지 사전(EMOJI_DATA)에 없는 일 · 문서 · 화면 낱말을 보탠다. 한 줄에 '한국어: 영어 낱말…'
const PI_KO = new Map(/* i18n-ignore — 검색 키워드 */ `
집: house home 사람: user person 사람들: users 별: star 하트: heart 체크: check square-check circle-check
목록: list 할일: list-todo check square-check 표: table 차트: chart 그래프: chart 코드: code 데이터: database 데이터베이스: database
링크: link 이미지: image 사진: image camera 동영상: video 영상: video 파일: file 폴더: folder 홈: house home 화살표: arrow
위쪽: up 아래쪽: down 왼쪽: left 오른쪽: right 닫기: x close 삭제: trash delete 편집: pencil edit 수정: pencil edit 검색: search
알림: bell notification 메일: mail 메시지: message 채팅: message chat 사용자: user 팀: users team 회의: users presentation
일정: calendar 시간: clock time 목표: target goal 아이디어: lightbulb idea 공부: book graduation school 결제: credit-card wallet
쇼핑: shopping 위치: map-pin location 보안: shield lock 즐겨찾기: star bookmark 공유: share 복사: copy 동기화: refresh sync
새로고침: refresh 날씨: cloud sun weather 컴퓨터: monitor laptop computer 게임: gamepad 건물: building 회사: building briefcase
진행: loader progress 시작: play 정지: square stop 일시정지: pause 필터: filter 정렬: sort 레이어: layers 그리드: grid
칸반: kanban 타임라인: timeline gantt 서버: server 전원: power 로봇: bot 의료: stethoscope hospital 건강: heart-pulse activity
그림: image palette brush 디자인: palette pen-tool 메모: notebook sticky-note 노트: notebook 글: text type 언어: languages
번역: languages 인터넷: globe 웹: globe 도구: wrench hammer tool 설정: settings 정보: info 질문: help question 도움말: help
경고: triangle-alert warning 완료: check circle-check 확인: check 추가: plus 더하기: plus 빼기: minus 보기: eye 숨기기: eye-off
다운로드: download 업로드: upload 보내기: send 받기: inbox 저장: save 인쇄: printer 계산: calculator 수학: sigma calculator
통계: chart 매출: chart dollar 돈: dollar wallet banknote 은행: landmark 계약: file-signature handshake 문서: file document
프로젝트: folder kanban briefcase 업무: briefcase 개발: code terminal 버그: bug 배포: rocket 출시: rocket 테스트: flask test
연구: microscope flask 학교: school graduation 강의: presentation 발표: presentation 책: book 독서: book 여행: plane map luggage
음식: utensils 요리: chef-hat cooking 운동: dumbbell 음악: eighth-notes music 사람: user 가족: users 연락처: contact phone 주소: map-pin
`.split('\n').flatMap((ln) => [...ln.matchAll(/(\S+):\s*([a-z0-9 -]+?)(?=\s+\S+:|$)/g)].map((m) => [m[1], m[2].trim().split(/\s+/)])))
const HANGUL_RE = /[가-힣ㄱ-ㆎ]/
/** 검색 낱말 하나 → [[영어 낱말, 무게]…]. 한국어는 PI_KO와 이모지 사전으로 옮긴다 */
function piTermAlts(t) {
  if (!HANGUL_RE.test(t)) return [[t, 1]]
  const out = new Map()
  const add = (w, k) => { w = w.toLowerCase(); if (w.length >= 2 && !HANGUL_RE.test(w) && (out.get(w) || 0) < k) out.set(w, k) }
  for (const [ko, en] of PI_KO) if (ko.startsWith(t)) en.forEach((w) => add(w, ko === t ? 1 : 0.8))
  // 이모지 사전: 낱말이 맞는 이모지들의 영어 낱말. 여러 이모지에 함께 나오는 낱말일수록 그 뜻에 가깝다('하트' → heart, cat 아님)
  const cnt = new Map()
  const colors = /^(red|orange|yellow|green|blue|purple|pink|brown|black|white|gray|grey)$/ // 이모지 낱말의 색 이름은 뜻이 아니다('파란 책' → blue)
  for (const e of EMOJI_DATA) {
    const words = e[1].split(' ')
    const exact = words.includes(t)
    if (!exact && !words.some((w) => HANGUL_RE.test(w) && w.startsWith(t))) continue
    for (const w of new Set(words)) if (w.length >= 3 && !HANGUL_RE.test(w) && !colors.test(w)) cnt.set(w, (cnt.get(w) || 0) + (exact ? 1 : 0.5))
  }
  const most = Math.max(0, ...cnt.values())
  for (const [w, c] of cnt) add(w, 0.55 + 0.35 * c / most)
  return [...out]
}
/** 아이콘 i가 낱말 w에 얼마나 맞나(0 = 안 맞음) */
function piScore(i, w) {
  const name = PI_NAMES[i]
  if (name === w) return 100
  const old = PI_OLD.get(name)
  if (old && old.includes(w)) return 95 // 바뀌기 전 이름(home → house)
  if (w.includes('-')) return name.startsWith(w + '-') ? 70 : name.includes(w) ? 40 : 0
  const toks = name.split('-')
  if (toks[0] === w) return 80
  if (toks.includes(w)) return 70
  if (old && old.some((a) => a.split('-').includes(w))) return 65
  if (w.length >= 2 && name.startsWith(w)) return 60
  if (w.length >= 2 && toks.some((t) => t.startsWith(w))) return 50
  const words = piArt.words[i]
  if (words.includes(w)) return 40
  if (w.length >= 3 && name.includes(w)) return 30
  if (w.length >= 3 && words.some((x) => x.startsWith(w))) return 20
  return 0
}
/** 검색: 낱말마다 가장 잘 맞는 뜻(한국어는 옮긴 영어 낱말 중)을 더한다. 모든 낱말이 맞아야 한다 */
function searchPageIcons(q) {
  if (piArt.state !== 'ready') return []
  const terms = str(q).trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (!terms.length) return []
  const alts = terms.map(piTermAlts)
  if (alts.some((a) => !a.length)) return []
  const hits = []
  for (let i = 0; i < PI_NAMES.length; i++) {
    let total = 0
    for (const alt of alts) {
      let best = 0
      for (const [w, k] of alt) { const s = piScore(i, w) * k; if (s > best) best = s }
      if (!best) { total = 0; break }
      total += best
    }
    if (total) hits.push([i, total])
  }
  hits.sort((a, b) => b[1] - a[1] || PI_NAMES[a[0]].length - PI_NAMES[b[0]].length || a[0] - b[0])
  return hits.map(([i]) => PI_NAMES[i])
}
// 다른 앱의 아이콘 이름 끝에 붙는 모양 낱말: 떼고 다시 찾는다
const PI_SHAPE_WORDS = new Set(['alternate', 'alt', 'filled', 'fill', 'heavy', 'solid', 'outline', 'outlined', 'line', 'lines', 'small', 'large', 'simple', 'thin', 'bold', 'variant', 'round', 'rounded', 'sharp'])
/** 다른 앱의 아이콘 이름 → 가장 가까운 아이콘 이름: 같은 이름 · 별칭 → 모양 낱말을 뗀 이름 → 낱말 모두로 검색 → 앞 낱말부터 줄여 검색 */
function pageIconFor(raw) {
  const words = str(raw).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean)
  if (!words.length) return ''
  const core = words.filter((w) => !PI_SHAPE_WORDS.has(w) && !/^\d+$/.test(w))
  for (const ws of [words, core]) {
    const n = pageIconName(ws.join('-'))
    if (n && PI_INDEX.has(n)) return n
  }
  if (piArt.state !== 'ready' || !core.length) return ''
  for (let k = core.length; k >= 1; k--) {
    const hit = searchPageIcons(core.slice(0, k).join(' '))[0] || (k < core.length && searchPageIcons(core.slice(-k).join(' '))[0])
    if (hit) return hit
  }
  return ''
}
