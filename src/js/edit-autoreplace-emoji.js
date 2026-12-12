// ---- 입력 도우미: 자동 바꿈(-> → …), :이모지: --------------------------------------
// 글 블록에서 글자를 칠 때만 동작한다(코드 블록·인라인 코드·제목·캡션 제외). 바꾼 것은 실행 취소 한 번으로,
// 또는 바꾼 직후 Backspace로 원래 글자로 돌아간다. 한글 조합 중(isComposing)의 입력은 onInput이 먼저 걸러 낸다.
const AUTO_TEXT = [['<->', '↔'], ['←>', '↔'], ['->', '→'], ['<-', '←'], ['=>', '⇒'], ['--', '—']]
let lastAuto = null // { el, rev, offset } — 방금 자동으로 바꾼 자리
let emojiCtx = null // { el, id, start, miss, open, keep } — ':' 뒤에 이모지 이름을 치는 중
function inputAssist(e, el, b, rich = isRich(b.type)) {
  if (e.inputType !== 'insertText' || !e.data || !rich) return false
  const sel = getSelection(), node = sel.focusNode
  if (!sel.isCollapsed || !node || node.nodeType !== 3 || !el.contains(node) || node.parentElement.closest('code,[data-tex]')) return false
  if ((node.data.slice(0, sel.focusOffset).match(/\$\$/g) || []).length % 2) return false // 닫지 않은 $$…$$ 안(수식을 치는 중)에서는 바꾸지 않는다
  const ch = e.data.slice(-1)
  if (ch === '>' || ch === '-') return autoText(el, b, node, sel.focusOffset)
  if (ch === ':') return emojiColon(el, b, node, sel.focusOffset)
  return false
}
/** 캐럿 앞 len 글자를 to로 바꾼다. 바꾸기 전 상태가 실행 취소 지점이 된다. */
function replaceTyped(el, node, off, len, to) {
  domEdit(el, () => {
    node.replaceData(off - len, len, to)
    const c = document.createRange()
    c.setStart(node, off - len + to.length)
    c.collapse(true)
    const sel = getSelection()
    sel.removeAllRanges()
    sel.addRange(c)
  })
  lastAuto = { el, rev: S.rev, offset: caretOffset(el) }
}
function autoText(el, b, node, off) {
  const before = node.data.slice(0, off)
  for (const [from, to] of AUTO_TEXT) {
    if (!before.endsWith(from)) continue
    // 문단 맨 앞의 '--'는 '---'(구분선)가 될 수 있으니 그대로 둔다. 그 뒤의 '>'도 건드리지 않는다.
    if (b.type === 'p' && (el.textContent === '--' || el.textContent === '-->')) return false
    replaceTyped(el, node, off, from.length, to)
    return true
  }
  return false
}
/** 자동으로 바꾼 직후의 Backspace: 원래 친 글자로 되돌린다. */
function undoAutoText(el) {
  const a = lastAuto
  if (!a) return false
  lastAuto = null
  if (a.rev !== S.rev || a.el !== el || !getSelection().isCollapsed || caretOffset(el) !== a.offset) return false
  undo()
  return true
}
// ':이름:'으로 쓰는 영문 짧은 이름. 이모지 사전(EMOJI_DATA)의 키워드에 덧붙여, 아이콘 고르기의 검색에서도 찾아진다.
const EMOJI_SHORT = 'smile:😄 smiley:😃 grinning:😀 grin:😁 laughing:😆 sweat_smile:😅 rofl:🤣 joy:😂 upside_down:🙃 wink:😉 blush:😊 innocent:😇 heart_eyes:😍 star_struck:🤩 ' +
  'kissing_heart:😘 yum:😋 stuck_out_tongue:😛 thinking:🤔 neutral_face:😐 smirk:😏 unamused:😒 roll_eyes:🙄 relieved:😌 sleeping:😴 sunglasses:😎 nerd:🤓 confused:😕 worried:😟 ' +
  'cry:😢 sob:😭 scream:😱 angry:😠 rage:😡 skull:💀 poop:💩 clown:🤡 ghost:👻 alien:👽 robot:🤖 wave:👋 ok_hand:👌 v:✌️ +1:👍 thumbsup:👍 -1:👎 thumbsdown:👎 clap:👏 pray:🙏 muscle:💪 ' +
  'eyes:👀 heart:❤️ 하트:❤️ broken_heart:💔 fire:🔥 sparkles:✨ star:⭐ zap:⚡ boom:💥 tada:🎉 100:💯 rocket:🚀 bulb:💡 memo:📝 book:📖 pushpin:📌 paperclip:📎 link:🔗 lock:🔒 key:🔑 bell:🔔 ' + // i18n-ignore — 입력을 알아듣는 짧은 이름
  'calendar:📅 hourglass:⌛ mag:🔍 bug:🐛 warning:⚠️ x:❌ white_check_mark:✅ check:✅ question:❓ exclamation:❗ sunny:☀️ moon:🌙 cloud:☁️ rainbow:🌈 umbrella:☔ snowflake:❄️ ' +
  'coffee:☕ beer:🍺 pizza:🍕 cake:🎂 apple:🍎 dog:🐶 cat:🐱 gift:🎁 trophy:🏆 moneybag:💰 point_right:👉 point_left:👈 point_up:👆 point_down:👇 kr:🇰🇷 us:🇺🇸 jp:🇯🇵'
let emojiShort = null // Map(짧은 이름 → EMOJI_DATA 항목). 처음 쓸 때(부팅 때) 한 번 만든다.
function emojiShortNames() {
  if (emojiShort) return emojiShort
  emojiShort = new Map()
  const bare = (s) => s.replace(/️/g, '')
  const byE = new Map(EMOJI_DATA.map((e) => [bare(e[0]), e]))
  for (const pair of EMOJI_SHORT.split(' ')) {
    const i = pair.lastIndexOf(':'), name = pair.slice(0, i), e = byE.get(bare(pair.slice(i + 1)))
    if (!e) continue
    emojiShort.set(name, e)
    if (!` ${e[1]} `.includes(` ${name} `)) e[1] += ' ' + name
  }
  return emojiShort
}
/** ':이름:'에 꼭 맞는 사전 항목 하나. 짧은 이름이 먼저고, 키워드 한 낱말(heart_eyes처럼 밑줄로 이으면 이어진 낱말)도 받는다. 없으면 null. */
function emojiByName(name) {
  name = str(name).trim().toLowerCase()
  if (!name) return null
  const hit = emojiShortNames().get(name)
  if (hit) return hit
  if (name.length < 2) return null
  const key = ` ${name.replace(/_/g, ' ')} `
  // 그 낱말로 시작하는 항목(하트 → ❤️ '빨간 하트'보다 '하트 …')이 먼저, 다음은 낱말이 든 첫 항목. 두 글자 이름은 나라 코드(깃발)와 겹치지 않게
  const pool = EMOJI_DATA.filter((e) => (name.length > 2 || e[2] !== 'flags') && ` ${e[1]} `.includes(key))
  return pool.find((e) => ` ${e[1]} `.startsWith(key)) || pool[0] || null
}
/** 후보 목록: 사전 검색(searchEmoji) 결과를 낱말이 꼭 맞는 것 > 앞부분이 맞는 것 > 나머지 순으로. [{ e, name }] */
function emojiSuggest(q, limit = 8) {
  q = str(q).trim().toLowerCase().replace(/_/g, ' ')
  if (!q) return []
  const short = emojiShortNames(), qs = q.replace(/ /g, '_')
  const rank = (e) => { let s = 1; for (const w of e[1].split(' ')) s = Math.max(s, w === q || w === qs ? 4 : w.startsWith(q) || w.startsWith(qs) ? (short.get(w) === e ? 3 : 2) : 1); return s }
  const found = searchEmoji(q).map((e, i) => [rank(e), i, e]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).slice(0, limit)
  // 보여 줄 이름: ':이름:'으로 쳤을 때 바로 이 이모지가 되는 낱말(친 글자로 시작하는 것 먼저)
  const nameOf = (e) => { const ws = e[1].split(' ').filter((w) => emojiByName(w) === e); return ws.find((w) => w.startsWith(qs)) || ws.find((w) => /^[\w+-]+$/.test(w)) || ws[0] || '' }
  return found.map(([, , e]) => ({ e, name: nameOf(e) }))
}
function cancelEmoji() {
  const ctx = emojiCtx
  emojiCtx = null
  if (ctx && ctx.open) closeMenu()
}
/** ':'를 쳤을 때: ':이름:'이 완성됐으면 이모지로 바꾸고, 아니면(줄 앞·공백 뒤) 후보 찾기를 시작한다. */
function emojiColon(el, b, node, off) {
  cancelEmoji()
  const m = node.data.slice(0, off).match(/(?:^|\s):([^\s:]{1,30}):$/)
  if (m) {
    const hit = emojiByName(m[1])
    if (hit) { replaceTyped(el, node, off, m[1].length + 2, hit[0]); return true }
  }
  const o = caretOffset(el), text = el.textContent
  if (o === 1 || /\s/.test(text[o - 2] || '')) emojiCtx = { el, id: b.id, start: o - 1, miss: 0, open: false, keep: false }
  return false
}
/** 후보 메뉴를 고친다. 메뉴가 떠 있으면 true(다른 입력 처리는 건너뛴다). composingNow: 한글 조합 중에는 못 찾아도 세지 않는다. */
function updateEmojiMenu(composingNow = false) {
  const ctx = emojiCtx
  if (!ctx || !document.contains(ctx.el)) { cancelEmoji(); return false }
  const off = caretOffset(ctx.el), text = ctx.el.textContent
  if (off <= ctx.start || text[ctx.start] !== ':') { cancelEmoji(); return false }
  const q = text.slice(ctx.start + 1, off)
  if (q.length > 24 || /[\s:]/.test(q)) { cancelEmoji(); return false }
  // 영문은 두 글자부터(':s' 한 글자로는 띄우지 않는다), 한글은 한 글자부터
  const found = q.length > 1 || /[^\x00-\x7f]/.test(q) ? emojiSuggest(q) : []
  if (!found.length) {
    if (q.length > 1 && !composingNow && ++ctx.miss > 1) { cancelEmoji(); return false }
    if (ctx.open) { ctx.keep = true; closeMenu(); ctx.keep = false }
    return false
  }
  ctx.miss = 0
  const items = [{ section: tt('이모지') }, ...found.map(({ e, name }) => ({ label: name ? `:${name}:` : emojiWords(e)[0], icon: e[0], hint: emojiWords(e).filter((w) => w !== name).slice(0, 3).join(' · ') || null, action: () => pickEmoji(ctx, e[0]) }))]
  if (ctx.open) fillMenu(items)
  else {
    openMenu(caretRect() || ctx.el.getBoundingClientRect(), items, { keyboard: true, onClose: () => { ctx.open = false; if (!ctx.keep && emojiCtx === ctx) emojiCtx = null } })
    ctx.open = true
  }
  return true
}
function pickEmoji(ctx, em) {
  const el = ctx.el
  if (!blockById(ctx.id) || !document.contains(el) || pageLocked()) return
  const end = Math.max(caretOffset(el), ctx.start + 1)
  domEdit(el, () => {
    const r = rangeOf(el, ctx.start, end)
    r.deleteContents()
    const t = document.createTextNode(em)
    r.insertNode(t)
    const c = document.createRange()
    c.setStart(t, t.length)
    c.collapse(true)
    getSelection().removeAllRanges()
    getSelection().addRange(c)
  })
}

