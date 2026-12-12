// ---- 이모지 그림 (Twemoji) ----------------------------------------------------------
// 이모지 아이콘(페이지 · 콜아웃 · 고르기 창 · 멘션 · 메뉴 · 탭 아이콘)은 OS 글꼴 대신 Twemoji 그림으로 그려 어느 OS에서나
// 같은 모양이다. 그림은 twemoji-data.js 에 압축되어 있고(tools/twemoji.mjs), 처음 쓸 때 한 번 푼다(DecompressionStream).
//  - emojiNode(s)  묶음에 있는 이모지면 <img class="emo" alt="이모지">, 아니면 s 그대로.
//                  푸는 중에는 자리표시(.emo-wait, 안 보임)를 두었다가 다 풀리면 그림으로 바꾼다(upgradeEmoji).
//  - emojiSrc(s)   이모지 그림의 data: URL. 묶음에 없거나 아직 못 풀었으면 ''
//  - lazyEmoji(root)  칸이 많은 곳(고르기 창)용 emojiNode: 스크롤해서 보이게 될 칸만 그림으로 바꾼다
// 묶음에 없는 이모지, 압축을 풀 수 없는 브라우저, 글 본문 속 이모지는 글자 그대로(OS 글꼴) 그린다.
// data: URL을 쓰므로 그림이 저장되는 글에 섞여 들어가도 파일 밖을 가리키지 않는다(멘션의 그림 속성은 정화로 빠진다).
const EMOJI_SET = new Set(EMOJI_KEYS.split(/\s+/).filter(Boolean))
/** 이모지 → 묶음의 키(코드포인트 16진수를 '-'로 이음, FE0F는 뺌). tools/twemoji.mjs 와 같은 규칙 */
const emojiKey = (s) => [...s.replace(/️/g, '')].map((c) => c.codePointAt(0).toString(16)).join('-')
const emojiArt = { svg: null, url: new Map(), state: 'idle' } // state: idle → loading → ready | off
/** 묶음에 있는 이모지의 키(아니면 '') */
function emojiHit(s) {
  if (typeof s !== 'string' || !s || s.length > 40) return ''
  const k = emojiKey(s.trim())
  return EMOJI_SET.has(k) ? k : ''
}
function loadEmojiArt() {
  if (emojiArt.state !== 'idle') return
  if (typeof DecompressionStream !== 'function' || typeof atob !== 'function') { emojiArt.state = 'off'; return }
  emojiArt.state = 'loading'
  document.documentElement.classList.add('emo-loading')
  ;(async () => {
    const b64 = atob(EMOJI_PACK) // 줄바꿈은 atob이 건너뛴다
    const bin = new Uint8Array(b64.length)
    for (let i = 0; i < b64.length; i++) bin[i] = b64.charCodeAt(i)
    const parts = new TextDecoder().decode(await pipeBytes(bin, new DecompressionStream('deflate-raw'))).split('\n')
    if (parts.length !== EMOJI_SET.size) throw new Error(`그림 ${parts.length}개, 키 ${EMOJI_SET.size}개`) // i18n-ignore — 개발자용(콘솔에만 남는다)
    let i = 0
    emojiArt.svg = new Map()
    for (const k of EMOJI_SET) emojiArt.svg.set(k, parts[i++])
    emojiArt.state = 'ready'
  })().catch((e) => {
    emojiArt.state = 'off'
    console.warn('offidia: 이모지 그림을 풀지 못해 글꼴로 그립니다', e)
  }).finally(() => {
    document.documentElement.classList.remove('emo-loading')
    upgradeEmoji()
  })
}
function emojiSrc(s) {
  const k = emojiHit(s)
  if (!k) return ''
  if (emojiArt.state !== 'ready') { loadEmojiArt(); return '' }
  let u = emojiArt.url.get(k)
  if (!u) {
    u = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="${SVG_NS}" viewBox="0 0 36 36">${emojiArt.svg.get(k)}</svg>`)
    emojiArt.url.set(k, u)
  }
  return u
}
function emojiNode(s) {
  const src = emojiSrc(s)
  if (src) return h('img', { class: 'emo', src, alt: s, draggable: 'false' })
  if (emojiArt.state === 'loading' && emojiHit(s)) return h('span', { class: 'emo-wait', dataset: { emo: s } }, s)
  return s
}
/** 칸이 많은 곳(이모지 고르기 창)용 emojiNode: root 안에서 보이게 될 때 그림으로 바꾼다.
 *  천 개 넘는 SVG 그림을 한꺼번에 넣으면 그림마다 문서를 읽느라 창이 늦게 뜬다. 그 전에는 글자 자리표시(.emo-wait) */
function lazyEmoji(root) {
  if (typeof IntersectionObserver !== 'function') return emojiNode
  const io = new IntersectionObserver((ents) => {
    for (const en of ents) {
      if (!en.isIntersecting) continue
      io.unobserve(en.target)
      if (en.target.isConnected && en.target.classList.contains('emo-wait')) en.target.replaceWith(emojiNode(en.target.dataset.emo))
    }
  }, { root, rootMargin: '200px 0px' })
  return (s) => {
    if (emojiArt.state !== 'ready' || !emojiHit(s)) return emojiNode(s)
    const el = h('span', { class: 'emo-wait', dataset: { emo: s } }, s)
    io.observe(el)
    return el
  }
}
/** 다 풀린 뒤(또는 못 풀었을 때): 자리표시를 그림(또는 글자)으로, 멘션과 탭 아이콘도 다시 */
function upgradeEmoji() {
  for (const el of document.querySelectorAll('.emo-wait')) el.replaceWith(emojiNode(el.dataset.emo))
  if (emojiArt.state !== 'ready') return
  for (const a of document.querySelectorAll('a.mention[data-icon]:not(.img-icon)')) mentionEmoji(a, a.dataset.icon)
  if (S.doc) updateFavicon(pageById(S.pageId))
}
/** 멘션 앞 아이콘을 이모지 그림으로(::before 배경). 그림이 없으면 false */
function mentionEmoji(a, s) {
  const src = emojiSrc(s)
  if (!src) return false
  a.classList.add('img-icon', 'emo-icon')
  a.style.setProperty('--mi', `url("${src}")`)
  return true
}
