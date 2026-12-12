// ---- 사용자 이모지 -------------------------------------------------------------------
// 그림을 올려 이름을 붙여 두면 아이콘 고르기의 "사용자 이모지" 칸에 나오고, 이름으로 검색된다(페이지·콜아웃 아이콘).
// 모델(문서 맨 위, 선택): emojis: [{ name, src }]  — src는 'asset:키'(파일에 담긴 그림) 또는 https 주소.
// 설정에 가까운 변경이라 실행 취소에 남기지 않는다(quietTouch). 그림 자산은 usedAssets가 이 목록도 세므로 지워지지 않는다.
function emojiNameOk(n) { return /^[\p{L}\p{N}_+-]{1,32}$/u.test(n) }
function normalizeEmojis(doc) {
  const seen = new Set(), out = []
  for (const e of Array.isArray(doc.emojis) ? doc.emojis : []) {
    if (!isObj(e)) continue
    const name = str(e.name).trim().toLowerCase(), src = str(e.src)
    if (!emojiNameOk(name) || seen.has(name)) continue
    const ok = src.startsWith('asset:') ? !!doc.assets[src.slice(6)] : isRemote(safeSrc(src))
    if (!ok) continue
    seen.add(name)
    out.push({ name, src })
  }
  if (out.length) doc.emojis = out; else delete doc.emojis
}
const customEmojis = () => (Array.isArray(S.doc.emojis) ? S.doc.emojis : [])
function searchCustomEmoji(q) {
  const k = str(q).trim().toLowerCase().replace(/^:|:$/g, '')
  if (!k) return []
  return customEmojis().filter((e) => e.name.includes(k)).sort((a, b) => (b.name.startsWith(k) - a.name.startsWith(k)) || a.name.localeCompare(b.name))
}
/** 고르기 창의 "사용자 이모지" 칸. 편집 모드에서는 + 단추(새로 추가)와 오른쪽 클릭 메뉴(이름 바꾸기·삭제)를 단다. */
function customEmojiGrid(list, pick, { add = false } = {}) {
  const edit = S.mode === 'edit'
  const grid = h('div', { class: 'emoji-grid ep-custom' }, list.map((e) => h('button', { title: `:${e.name}:`, dataset: { emoji: e.name }, onclick: () => pick(e.src),
    oncontextmenu: edit ? (ev) => { ev.preventDefault(); customEmojiMenu(e.name, ev.currentTarget.getBoundingClientRect()) } : null }, iconNode(e.src))))
  if (add && edit) grid.append(h('button', { class: 'ep-add', title: tt('사용자 이모지 추가 (그림을 올리고 이름 붙이기)'), onclick: (ev) => addCustomEmoji(ev.currentTarget.getBoundingClientRect()) }, svgIcon('plus')))
  return grid
}
function addCustomEmoji(rect) {
  closeMenu()
  pickImages(async (files) => {
    const f = files && files[0]
    if (!f) return
    const src = await iconToAsset(f)
    const base = str(f.name).replace(/\.[^.]+$/, '').toLowerCase().replace(/[^\p{L}\p{N}_+-]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 32)
    promptPop(rect, tt('이모지 이름 (글자·숫자·_ - 32자까지, 예: 회사로고)'), base, (v) => saveCustomEmoji(v, src))
  })
}
function saveCustomEmoji(nameRaw, src) {
  const name = str(nameRaw).trim().toLowerCase().replace(/^:|:$/g, '')
  if (!emojiNameOk(name)) { toast(tt('이름은 글자·숫자·_ - 로 32자까지 쓸 수 있습니다')); return false }
  const list = customEmojis().filter((e) => e.name !== name)
  S.doc.emojis = [...list, { name, src }]
  quietTouch()
  toast(tt('사용자 이모지 :{name}: 를 추가했습니다', { name }))
  return true
}
function customEmojiMenu(name, rect) {
  openMenu(rect, [{ section: `:${name}:` },
    { label: tt('이름 바꾸기'), icon: '✎', action: () => promptPop(rect, tt('새 이름'), name, (v) => {
      const e = customEmojis().find((x) => x.name === name)
      const nv = str(v).trim().toLowerCase()
      if (!e || nv === name) return
      if (customEmojis().some((x) => x.name === nv)) { toast(tt('같은 이름의 사용자 이모지가 이미 있습니다')); return }
      if (saveCustomEmoji(nv, e.src)) { S.doc.emojis = customEmojis().filter((x) => x.name !== name); if (!S.doc.emojis.length) delete S.doc.emojis; quietTouch() }
    }) },
    { label: tt('삭제'), icon: '🗑', danger: true, hint: tt('이미 아이콘으로 쓴 곳은 그대로'), action: () => {
      S.doc.emojis = customEmojis().filter((x) => x.name !== name)
      if (!S.doc.emojis.length) delete S.doc.emojis
      quietTouch()
      toast(tt(':{name}: 를 지웠습니다', { name }))
    } }], { keyboard: true })
}
