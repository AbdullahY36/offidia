// ---- 움직임 (liquid-glass의 원칙과 수치) ------------------------------------------------------
// 무엇이 움직이나(움직임 줄이기 설정이면 모두 건너뛴다 — CSS가 투명도만 바꾼다):
// · 나가기: 메뉴 · 팝오버 · 서식 막대 · 대화상자가 body에서 빠지면, 그 모습을 닫힌 shadow root 안의 사본으로 잠깐
//   그려 짧게 사라지게 한다. 진짜 요소는 곧바로 빠지므로 앱 코드(있나 없나 묻는 곳)와 동작은 그대로다.
//   같은 묶음에서 같은 종류가 새로 들어오면(갈아 끼움) 사본을 만들지 않는다.
// · 메뉴 항목이 차례로 떠오른다(처음 열 때만. 걸러 다시 채우면 바로 보인다 — ui-menu.js fillMenu).
// · 페이지를 옮기면 페이지가 살짝 아래에서 떠오르고, 사이드바의 지금 페이지 표시가 이전 줄에서 미끄러져 온다.
// · 데이터베이스 보기 탭: 밑줄이 이전 탭에서 새 탭으로 간다. 할 일 · 체크박스 칸: 상자가 튀어 오른다.
//   토글: 펼치면 안의 블록이 차례로 내려앉으며 나타나고, 표시(▶)가 돈다.
// · 편집 단추의 이름이 바뀌면 글자 하나씩 흐림에서 나온다. 테마를 바꾸면 누른 자리에서 원으로 번진다.
// 다시 그리는 앱이라 움직임은 "그린 뒤 이전 자리에서 새 자리로"(FLIP) 건다: 그리기 앞뒤의 renderAll 훅과
// document의 capture/bubble 리스너(대상의 처리기가 다시 그린 뒤 bubble에서 새 요소를 찾는다)로.
const MO = { page: null, mode: null, peek: false, tree: null, sheet: null, sheetKey: '', scrolls: new WeakMap(), x: -1, y: -1, at: 0, tab: null, tick: null, fold: null }
const MO_GONE = [ // body에서 빠질 때 사본으로 사라지는 것들
  '.menu', '.dbpop', '.texpop', '.menu-filter', '.fmtbar', '.modal-back',
]
const moOn = () => !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)
/** 감쇠 스프링(ω, ζ)을 CSS linear() 이징과 그 시간(ms)으로. liquid-glass의 springEasing과 같은 식. */
function moSpring(omega, zeta) {
  const time = Math.min(3, Math.max(0.15, Math.log(500) / (Math.min(zeta, 1) * omega)))
  const at = (t) => {
    if (zeta < 1) { const wd = omega * Math.sqrt(1 - zeta * zeta); return 1 - Math.exp(-zeta * omega * t) * (Math.cos(wd * t) + ((zeta * omega) / wd) * Math.sin(wd * t)) }
    return 1 - Math.exp(-omega * t) * (1 + omega * t)
  }
  const pts = []
  for (let i = 0; i <= 24; i++) pts.push(i === 24 ? 1 : +at((time * i) / 24).toFixed(3))
  return { ms: Math.round(time * 1000), easing: `linear(${pts.join(',')})` }
}
const MO_TICK = moSpring(24, 0.48) // 체크: 눈에 띄게 한 번 튄다
const MO_POP = moSpring(19, 0.74) // 팝업 · 알림: 3% 지나쳤다 돌아온다(CSS의 --spring-pop)
const MO_EASE_OUT = 'cubic-bezier(.23,1,.32,1)', MO_DRAWER = 'cubic-bezier(.32,.72,0,1)'
const moAnim = (el, frames, opts) => { try { return el.animate(frames, opts) } catch { return null } }

function moInit() {
  new MutationObserver(moBodyChanged).observe(document.body, { childList: true })
  // 사본에 스크롤 위치를 옮겨 주려고 기억한다(빠진 요소는 스크롤 위치를 잃는다)
  document.addEventListener('scroll', (e) => { if (e.target instanceof Element) MO.scrolls.set(e.target, e.target.scrollTop) }, { capture: true, passive: true })
  document.addEventListener('pointerdown', (e) => { MO.x = e.clientX; MO.y = e.clientY; MO.at = Date.now() }, { capture: true, passive: true })
  document.addEventListener('click', moClickBefore, true)
  document.addEventListener('click', moClickAfter)
  document.addEventListener('change', moChangeBefore, true)
  document.addEventListener('change', moChangeAfter)
  const idle = window.requestIdleCallback || ((f) => setTimeout(f, 300))
  idle(() => { if (moOn()) moSheet() }) // 첫 사본이 늦지 않게 미리
}

// ---- 나가기: 사본 --------------------------------------------------------------------------
function moBodyChanged(records) {
  const added = [], removed = []
  for (const r of records) {
    for (const n of r.addedNodes) if (n.nodeType === 1) added.push(n)
    for (const n of r.removedNodes) if (n.nodeType === 1) removed.push(n)
  }
  const on = moOn()
  for (const n of added) {
    if (on && n.isConnected && n.matches('.menu') && !n.classList.contains('mo-in')) {
      n.classList.add('mo-in')
      setTimeout(() => n.classList.remove('mo-in'), 520)
    }
  }
  if (!on) return
  for (const n of removed) {
    if (n.isConnected) continue // 옮겨 붙였을 뿐
    const sel = MO_GONE.find((s) => n.matches(s))
    if (!sel || added.some((a) => a !== n && a.isConnected && a.matches(sel))) continue
    moGhost(n)
  }
}
/** 앱의 스타일 전체를 shadow root에 입힐 시트. 테마가 바뀌면(미디어 조건을 바꿔 끼운다) 다시 만든다. */
function moSheet() {
  const key = (document.documentElement.dataset.theme || '') + '|' + document.styleSheets.length
  if (MO.sheet && MO.sheetKey === key) return MO.sheet
  try {
    let text = ''
    for (const sh of Array.from(document.styleSheets)) { try { for (const r of Array.from(sh.cssRules)) text += r.cssText + '\n' } catch { /* 다른 출처 */ } }
    const s = new CSSStyleSheet()
    s.replaceSync(text)
    MO.sheet = s; MO.sheetKey = key
  } catch { MO.sheet = null }
  return MO.sheet
}
function moGhost(el) {
  const sheet = moSheet()
  if (!sheet) return
  const host = document.createElement('div')
  host.className = 'mo-ghost'
  host.setAttribute('aria-hidden', 'true')
  host.inert = true
  host.style.cssText = 'display:contents;pointer-events:none'
  const root = host.attachShadow({ mode: 'closed' })
  root.adoptedStyleSheets = [sheet]
  const c = el.cloneNode(true)
  c.classList.remove('mo-in')
  c.classList.add('mo-out')
  root.append(c)
  document.body.append(host)
  // 스크롤 위치: 빠진 요소와 사본을 같은 순서로 걸어 맞춘다
  const top = MO.scrolls.get(el)
  if (top) c.scrollTop = top
  const a = el.getElementsByTagName('*'), b = c.getElementsByTagName('*')
  for (let i = 0; i < a.length && i < b.length; i++) { const t = MO.scrolls.get(a[i]); if (t) b[i].scrollTop = t }
  let done = false
  const end = () => { if (!done) { done = true; host.remove() } }
  c.addEventListener('animationend', (e) => { if (e.target === c) end() })
  setTimeout(end, 400)
}

// ---- 팝업이 펼쳐지는 기준점: 연 단추(또는 글자 커서) 쪽 ---------------------------------------
function moOrigin(el, rect) {
  const x = parseFloat(el.style.left) || 0, y = parseFloat(el.style.top) || 0
  const ox = Math.max(0, Math.min(el.offsetWidth, rect.left + Math.min(rect.width, 48) / 2 - x))
  el.style.setProperty('--mo-ox', Math.round(ox) + 'px')
  el.style.setProperty('--mo-oy', y >= rect.top + rect.height / 2 ? '0px' : el.offsetHeight + 'px')
}

// ---- 알림 ----------------------------------------------------------------------------------
/** 떠 있는 알림에 새 글이 오면 살짝 다시 튄다 */
function moBump(el) { if (moOn()) moAnim(el, [{ scale: 0.96 }, { scale: 1 }], { duration: MO_POP.ms, easing: MO_POP.easing }) }
/** 알림 거두기: 조금 커지며 흐려져 사라진다(0.15초) */
function moHide(el, done) {
  if (!moOn() || el.hidden) { el.hidden = true; if (done) done(); return }
  el.classList.add('mo-leaving')
  let over = false
  const end = () => { if (over || !el.classList.contains('mo-leaving')) return; over = true; el.classList.remove('mo-leaving'); el.hidden = true; if (done) done() }
  el.addEventListener('animationend', end, { once: true })
  setTimeout(end, 260)
}

// ---- 테마: 누른 자리에서 원으로 ---------------------------------------------------------------
function moTurn(apply) {
  if (!moOn() || typeof document.startViewTransition !== 'function' || MO.page === null) return apply()
  const fresh = Date.now() - MO.at < 1500 && MO.x >= 0
  const x = fresh ? MO.x : innerWidth / 2, y = fresh ? MO.y : 0
  const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
  const de = document.documentElement
  de.style.setProperty('--mo-x', x + 'px'); de.style.setProperty('--mo-y', y + 'px'); de.style.setProperty('--mo-r', Math.ceil(r) + 'px')
  de.classList.add('mo-turn')
  try {
    const t = document.startViewTransition(apply)
    t.finished.finally(() => de.classList.remove('mo-turn'))
  } catch { de.classList.remove('mo-turn'); apply() }
}

// ---- renderAll 앞뒤 ---------------------------------------------------------------------------
function moBeforeRender() {
  MO.peek = !!(PEEK && PEEK.split)
  MO.tree = ui.tree && moOn() ? Array.from(ui.tree.querySelectorAll('.tnode.on'), (r) => r.getBoundingClientRect().top) : null
}
function moAfterRender() {
  const id = S.pageId, first = MO.page === null, moved = !first && MO.page !== id
  MO.page = id
  const label = ui.modeBtn ? ui.modeBtn.textContent : ''
  if (!first && MO.mode !== null && MO.mode !== label && moOn()) moLetters(ui.modeBtn)
  MO.mode = label
  const before = MO.tree
  MO.tree = null
  if (!moved || !moOn()) return
  // 사이드바: 지금 페이지 표시(::before)가 이전 줄 자리에서 미끄러져 온다
  if (before && before.length) {
    const rows = Array.from(ui.tree.querySelectorAll('.tnode.on'))
    rows.forEach((row, i) => {
      const from = before[Math.min(i, before.length - 1)], dy = from - row.getBoundingClientRect().top
      if (Math.abs(dy) > 1 && Math.abs(dy) < 1600) moAnim(row, [{ translate: `0 ${dy}px` }, { translate: '0 0' }], { duration: 380, easing: MO_DRAWER, pseudoElement: '::before' })
    })
  }
  // 페이지: 창(행 미리보기)을 막 열거나 닫은 때는 창이 스스로 움직이므로 건너뛴다
  if (MO.peek !== !!(PEEK && PEEK.split)) return
  // 흐림(filter)은 넣지 않는다: 페이지만큼 큰 면의 흐림 애니메이션은 합성기에 무겁다(작은 글자 · 알림에만 쓴다)
  moAnim(ui.page, [{ opacity: 0, translate: '0 10px' }, { opacity: 1, translate: '0 0' }], { duration: 380, easing: MO_EASE_OUT })
  if (ui.cover && ui.cover.isConnected && !ui.cover.hidden) moAnim(ui.cover, [{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: MO_EASE_OUT })
}
/** 글자 하나씩 흐림과 어둠에서(GlassSwap의 글자 모드). textContent는 그대로다. */
function moLetters(el) {
  const text = el.textContent
  const parts = typeof Intl !== 'undefined' && Intl.Segmenter ? Array.from(new Intl.Segmenter('ko', { granularity: 'grapheme' }).segment(text), (s) => s.segment) : Array.from(text)
  el.replaceChildren(...parts.map((ch, i) => h('span', { class: 'mo-ch', style: `--c:${i}` }, ch)))
}

// ---- 누른 것 앞뒤: 보기 탭 · 체크 칸 · 토글 ---------------------------------------------------
const moDbKey = (db) => { const b = db.closest('.blk[data-id]'); return [db.dataset.db, b ? b.dataset.id : '', db.closest('.peek') ? 'peek' : ''].join('|') }
const moFindDb = (key) => Array.from(document.querySelectorAll('.db')).find((d) => moDbKey(d) === key) || null
function moClickBefore(e) {
  MO.tab = MO.tick = MO.fold = null
  if (!moOn() || !(e.target instanceof Element)) return
  const tab = e.target.closest('.db-tab[data-view]')
  if (tab && !tab.classList.contains('on')) {
    const db = tab.closest('.db'), on = db && db.querySelector('.db-tab.on')
    if (on) MO.tab = { key: moDbKey(db), rect: on.getBoundingClientRect() }
    return
  }
  const cell = e.target.closest('[data-row][data-prop]')
  const box = cell && cell.querySelector('input[type=checkbox]')
  if (box) { MO.tick = { sel: `[data-row="${CSS.escape(cell.dataset.row)}"][data-prop="${CSS.escape(cell.dataset.prop)}"] input[type=checkbox]`, was: box.checked, rect: cell.getBoundingClientRect() }; return }
  const marker = e.target.closest('.blk > .marker')
  const blk = marker && marker.parentElement
  if (blk && (blk.dataset.type === 'toggle' || 'toggle' in blk.dataset)) MO.fold = { id: blk.dataset.id, open: blk.classList.contains('open') }
}
function moClickAfter() {
  const tab = MO.tab, tick = MO.tick, fold = MO.fold
  MO.tab = MO.tick = MO.fold = null
  if (tab) {
    const db = moFindDb(tab.key), on = db && db.querySelector('.db-tab.on')
    if (on) {
      const r = on.getBoundingClientRect(), dx = tab.rect.left - r.left, k = Math.max(0.1, (tab.rect.width - 12) / Math.max(1, r.width - 12))
      if (Math.abs(dx) > 1) moAnim(on, [{ transform: `translateX(${dx}px) scaleX(${k})` }, { transform: 'none' }], { duration: 380, easing: MO_DRAWER, pseudoElement: '::after' })
    }
  }
  if (tick) {
    // 같은 자리의 칸(다시 그려졌어도)을 찾는다
    const box = Array.from(document.querySelectorAll(tick.sel)).find((x) => { const r = x.getBoundingClientRect(); return r.top >= tick.rect.top - 2 && r.bottom <= tick.rect.bottom + 2 })
    if (box && box.checked !== tick.was) moPop(box)
  }
  if (fold) moUnfold(fold.id, fold.open)
}
function moChangeBefore(e) {
  if (!moOn() || !(e.target instanceof HTMLInputElement) || e.target.type !== 'checkbox') return
  const blk = e.target.closest('.blk[data-type=todo]')
  if (blk) MO.tick = { todo: blk.dataset.id }
}
function moChangeAfter() {
  const t = MO.tick
  if (!t || !t.todo) return
  MO.tick = null
  const box = document.querySelector(`.blk[data-id="${CSS.escape(t.todo)}"] > .marker input[type=checkbox]`)
  if (box) moPop(box)
}
const moPop = (el) => moAnim(el, [{ scale: 0.6 }, { scale: 1 }], { duration: MO_TICK.ms, easing: MO_TICK.easing })
function moUnfold(id, wasOpen) {
  const blk = document.querySelector(`.blk[data-id="${CSS.escape(id)}"]`)
  if (!blk) return
  const nowOpen = blk.classList.contains('open')
  if (nowOpen === wasOpen) return
  const marker = blk.querySelector(':scope > .marker')
  if (marker) moAnim(marker, [{ transform: `rotate(${nowOpen ? 0 : 90}deg)` }, { transform: `rotate(${nowOpen ? 90 : 0}deg)` }], { duration: 260, easing: MO_EASE_OUT })
  if (!nowOpen) return
  // 안의 블록: 모델에서 이 토글의 하위 범위를 찾아 그 줄들을 차례로
  const p = curPage(), blocks = p ? p.blocks : [], i = blocks.findIndex((b) => b.id === id)
  if (i < 0) return
  const ids = blocks.slice(i + 1, subtreeEnd(blocks, i)).map((b) => b.id)
  ids.slice(0, 24).forEach((bid, k) => {
    const row = document.querySelector(`.blk[data-id="${CSS.escape(bid)}"]`)
    if (row) moAnim(row, [{ opacity: 0, translate: '0 -6px' }, { opacity: 1, translate: '0 0' }], { duration: 300, delay: Math.min(k, 10) * 24, easing: MO_EASE_OUT, fill: 'backwards' })
  })
}
