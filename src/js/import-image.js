// ---- 가져오기: 그림 줄이기(WebP) --------------------------------------------------------------------------
// 가져온 그림은 모두 이 HTML 파일 안에 들어간다. 노션 같은 큰 작업 공간은 그림만으로 문서 하나에 담을 수 있는 크기를 넘기 쉬워,
// 가져올 때 WebP로 다시 굽는다. 브라우저 기능만 쓴다(OffscreenCanvas.convertToBlob · createImageBitmap · ImageDecoder).
//  - 멈춘 그림(PNG · JPEG · 움직이지 않는 WebP · 한 장짜리 GIF): 긴 변을 max로 줄이고 WebP(화질 q)로.
//  - 움직이는 GIF: 장면을 모두 살린 움직이는 WebP로 엮는다(장면 시간 · 반복 횟수도 그대로. 한 장면만 남기는 일은 없다).
//    장면마다 앞 장면과 달라진 곳의 상자만 담는데, 상자를 통째로 바꾸는 것과 그대로인 픽셀을 투명하게 비워 겹쳐 그리는 것 중
//    작은 쪽을 고른다(화면 녹화처럼 조금씩 바뀌는 것은 겹쳐 그리기가, 화면 전체가 움직이는 것은 상자가 작다). 바뀐 곳이 없는 장면은
//    앞 장면의 시간에 더한다.
//  - 그대로 두는 것: 작은 그림(IMPORT_WEBP_MIN 미만), SVG, 움직이는 PNG(APNG) · 움직이는 WebP, 바꿔도 작아지지 않는 것,
//    이 브라우저가 WebP로 굽지 못할 때(Safari) · 움직이는 그림을 풀지 못할 때(ImageDecoder 없음).
// 실제 노션 작업 공간에서 잰 값(2026-12-13): PNG 스크린샷은 small에서 약 1/6, 움직이는 GIF(화면 녹화)는 약 1/4.
const IMPORT_WEBP = { small: { q: 0.75, max: 1600 }, normal: { q: 0.86, max: 1800 } } // level → 화질 · 긴 변. 'keep'은 줄이지 않는다
const IMPORT_WEBP_LEVELS = ['small', 'normal', 'keep']
const IMPORT_WEBP_MIN = 40 * 1024 // 이보다 작은 그림은 그대로(줄어드는 양이 작고 아이콘의 선이 뭉개진다)
let importWebpOk = null // 이 브라우저가 WebP로 구울 수 있는가(Promise<boolean>)

function importCanWebp() {
  if (!importWebpOk) {
    importWebpOk = (async () => {
      if (typeof OffscreenCanvas !== 'function' || typeof createImageBitmap !== 'function') return false
      const c = new OffscreenCanvas(1, 1)
      if (typeof c.convertToBlob !== 'function' || !c.getContext('2d')) return false
      return (await c.convertToBlob({ type: 'image/webp', quality: 0.8 })).type === 'image/webp'
    })().catch(() => false)
  }
  return importWebpOk
}
/** 앞 바이트로 형식: 'png' | 'gif' | 'jpeg' | 'webp' | '' */
function importImgKind(u) {
  const at = (i, s) => [...s].every((ch, k) => u[i + k] === ch.charCodeAt(0))
  if (u[0] === 0x89 && at(1, 'PNG')) return 'png'
  if (at(0, 'GIF8')) return 'gif'
  if (u[0] === 0xff && u[1] === 0xd8 && u[2] === 0xff) return 'jpeg'
  if (at(0, 'RIFF') && at(8, 'WEBP')) return 'webp'
  return ''
}
/** APNG: 첫 IDAT보다 앞에 acTL 조각이 있다 */
function importPngAnimated(u) {
  for (let p = 8; p + 8 <= u.length;) {
    const len = ((u[p] << 24) | (u[p + 1] << 16) | (u[p + 2] << 8) | u[p + 3]) >>> 0, id = String.fromCharCode(u[p + 4], u[p + 5], u[p + 6], u[p + 7])
    if (id === 'acTL') return true
    if (id === 'IDAT') return false
    p += 12 + len
  }
  return false
}
/** 움직이는 WebP: VP8X의 애니메이션 표시 */
const importWebpAnimated = (u) => u.length > 21 && String.fromCharCode(u[12], u[13], u[14], u[15]) === 'VP8X' && (u[20] & 0x02) !== 0
/** 움직이는 그림(GIF는 장면이 둘 이상일 수 있는 것 모두)인가: 캔버스로 다시 그리면 첫 장면만 남는다 */
async function importAnimated(blob) {
  const u = new Uint8Array(await blob.slice(0, 1 << 16).arrayBuffer()), k = importImgKind(u)
  return k === 'gif' || (k === 'png' && importPngAnimated(u)) || (k === 'webp' && importWebpAnimated(u))
}

/** 그림 Blob → 줄인 WebP Blob. 줄이지 않거나(위의 "그대로 두는 것") 줄일 수 없으면 null.
 *  o.signal: 그만두기. o.onFrame(i, n): 움직이는 그림의 장면을 하나 구울 때마다(진행 표시) */
async function importImageBlob(blob, level, o = {}) {
  const L = IMPORT_WEBP[level]
  if (!L || !blob || blob.size < IMPORT_WEBP_MIN || !(await importCanWebp())) return null
  const u = new Uint8Array(await blob.arrayBuffer())
  const kind = importImgKind(u)
  let out = null
  if (kind === 'gif') out = await importGifWebp(blob, L, o)
  else if (kind === 'jpeg' || (kind === 'png' && !importPngAnimated(u)) || (kind === 'webp' && !importWebpAnimated(u))) out = await importStillWebp(blob, L)
  return out && out.size < blob.size ? out : null
}
async function importStillWebp(blob, L) {
  const bmp = await createImageBitmap(blob)
  try {
    const s = Math.min(1, L.max / Math.max(bmp.width, bmp.height))
    const c = new OffscreenCanvas(Math.max(1, Math.round(bmp.width * s)), Math.max(1, Math.round(bmp.height * s)))
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height)
    const out = await c.convertToBlob({ type: 'image/webp', quality: L.q })
    return out.type === 'image/webp' ? out : null
  } finally { bmp.close() }
}

// ---- 움직이는 GIF → 움직이는 WebP ----
// WebP 파일: RIFF 'WEBP' { VP8X(애니메이션 · 알파, 화면 크기) ANIM(배경색 · 반복) ANMF* }. ANMF = 자리(짝수) · 크기 · 시간 · 겹치기 방식 + 그 장면의
// 비트스트림 조각(ALPH? VP8 | VP8L). 장면 조각은 브라우저가 구운 한 장짜리 WebP에서 떼어 온다.
async function importGifWebp(blob, L, o) {
  if (typeof ImageDecoder !== 'function' || !(await ImageDecoder.isTypeSupported('image/gif').catch(() => false))) return null
  const dec = new ImageDecoder({ data: blob.stream(), type: 'image/gif' })
  try {
    await dec.tracks.ready; await dec.completed
    const track = dec.tracks.selectedTrack, n = track ? track.frameCount : 0
    if (n <= 1) return importStillWebp(blob, L)
    const first = (await dec.decode({ frameIndex: 0 })).image
    const s = Math.min(1, L.max / Math.max(first.displayWidth, first.displayHeight))
    const W = Math.max(1, Math.round(first.displayWidth * s)), H = Math.max(1, Math.round(first.displayHeight * s))
    first.close()
    const cv = new OffscreenCanvas(W, H), cx = cv.getContext('2d', { willReadFrequently: true })
    // 굽기(convertToBlob)는 브라우저가 따로 돌려 여러 개를 함께 걸면 몇 배 빠르다: 장면 비교는 차례로 하고 굽기는 IMPORT_GIF_PAR개까지 함께 건다
    const frames = [], busy = new Set()
    let prev = null, failed = null
    try {
      for (let i = 0; i < n; i++) {
        if (o.signal && o.signal.aborted) throw o.signal.reason || new DOMException('Aborted', 'AbortError')
        if (failed) throw failed
        const { image } = await dec.decode({ frameIndex: i })
        const ms = Math.round((image.duration || 0) / 1000), dur = ms <= 10 ? 100 : ms // 브라우저는 10ms 이하인 GIF 장면을 100ms로 보인다
        cx.clearRect(0, 0, W, H)
        cx.drawImage(image, 0, 0, W, H)
        image.close()
        const cur = new Uint32Array(cx.getImageData(0, 0, W, H).data.buffer)
        const f = importGifDiff(cur, prev, W, H)
        prev = cur
        if (!f) frames[frames.length - 1].dur += dur // 바뀐 곳이 없다: 앞 장면을 그만큼 더 보인다
        else {
          f.dur = dur
          const p = importGifEncode(f, L.q).then((r) => { f.done = r }, (e) => { failed = failed || e })
          frames.push(f)
          busy.add(p)
          p.then(() => busy.delete(p))
          if (busy.size >= IMPORT_GIF_PAR) await Promise.race(busy)
        }
        if (o.onFrame) await o.onFrame(i + 1, n)
      }
      await Promise.all(busy)
      if (failed) throw failed
    } finally { busy.clear() } // 중간에 멈추면 굽는 중인 것은 혼자 끝난다(실패는 failed에 받아 두어 어디로도 새지 않는다)
    const rep = track.repetitionCount
    return importWebpAnim(W, H, rep === Infinity ? 0 : Math.min(0xffff, Math.max(1, (Number(rep) || 0) + 1)), frames.map((f) => ({ x: f.x, y: f.y, w: f.w, h: f.h, dur: f.dur, ...f.done })))
  } finally { dec.close() }
}
const IMPORT_GIF_PAR = 6 // 함께 굽는 장면 수(장면마다 상자 그림 둘을 들고 있다: 1600×900이면 하나에 약 12MB)
/** 장면 하나: 앞 장면(prev, 없으면 첫 장면)과 달라진 곳의 상자 → { x, y, w, h, box, mask } | null(바뀐 곳 없음).
 *  mask: 바뀐 픽셀만 남긴 상자(겹쳐 그리기용). 겹쳐 그려도 작아지지 않거나(거의 다 바뀜) 나타낼 수 없으면(투명해진 픽셀) null */
function importGifDiff(cur, prev, W, H) {
  let x0 = 0, y0 = 0, x1 = W - 1, y1 = H - 1
  if (prev) {
    x0 = W; y0 = H; x1 = -1; y1 = -1
    for (let y = 0; y < H; y++) {
      const r = y * W
      for (let x = 0; x < W; x++) if (cur[r + x] !== prev[r + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
    }
    if (x1 < 0) return null
  }
  x0 &= ~1; y0 &= ~1 // ANMF 자리는 짝수만 적을 수 있다
  const w = x1 - x0 + 1, h = y1 - y0 + 1
  const box = new ImageData(w, h), bx = new Uint32Array(box.data.buffer)
  const mask = prev ? new ImageData(w, h) : null, mx = mask ? new Uint32Array(mask.data.buffer) : null
  let changed = 0, canMask = !!prev
  const OPAQUE = 0xff000000 // RGBA 바이트를 작은 쪽 먼저(little-endian)로 읽으면 알파가 맨 위 바이트
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const si = (y0 + y) * W + x0 + x, v = cur[si]
      bx[y * w + x] = v
      if (mx && v !== prev[si]) {
        mx[y * w + x] = v
        changed++
        if ((v & OPAQUE) >>> 0 !== OPAQUE) canMask = false // 투명해진 픽셀은 겹쳐 그리기로 나타낼 수 없다
      }
    }
  }
  return { x: x0, y: y0, w, h, box, mask: canMask && changed < w * h * 0.9 ? mask : null } // 거의 다 바뀐 상자는 겹쳐 그려도 작아지지 않는다
}
/** 장면 상자를 굽는다: 덮어쓰기 상자와 (있으면) 겹쳐 그리기 상자를 함께 구워 작은 쪽 → { parts, size, alpha, blend } */
async function importGifEncode(f, q) {
  const [A, B] = await Promise.all([importWebpParts(f.box, q), f.mask ? importWebpParts(f.mask, q) : null])
  f.box = f.mask = null // 다 구웠다: 상자 그림은 놓는다
  if (!A) throw new Error('webp') // 부른 쪽이 원본을 그대로 둔다
  return B && B.size < A.size ? { ...B, blend: true } : { ...A, blend: false }
}
/** ImageData → 한 장짜리 WebP를 구워 장면 조각(ALPH · VP8 · VP8L)만 떼어 온다 → { parts, size, alpha } | null */
async function importWebpParts(img, q) {
  const c = new OffscreenCanvas(img.width, img.height)
  c.getContext('2d').putImageData(img, 0, 0)
  const b = await c.convertToBlob({ type: 'image/webp', quality: q })
  if (b.type !== 'image/webp') return null
  const u = new Uint8Array(await b.arrayBuffer()), parts = []
  let size = 0, alpha = false
  for (let p = 12; p + 8 <= u.length;) {
    const id = String.fromCharCode(u[p], u[p + 1], u[p + 2], u[p + 3]), len = (u[p + 4] | (u[p + 5] << 8) | (u[p + 6] << 16) | (u[p + 7] << 24)) >>> 0
    const end = p + 8 + len + (len & 1)
    if (id === 'ALPH' || id === 'VP8 ' || id === 'VP8L') {
      parts.push(u.subarray(p, end))
      size += end - p
      if (id === 'ALPH' || (id === 'VP8L' && (((u[p + 9] | (u[p + 10] << 8) | (u[p + 11] << 16) | (u[p + 12] << 24)) >>> 28) & 1))) alpha = true
    }
    p = end
  }
  return parts.length ? { parts, size, alpha } : null
}
/** 장면들 → 움직이는 WebP Blob. loop: 0이면 끝없이 */
function importWebpAnim(W, H, loop, frames) {
  const le24 = (a, i, v) => { a[i] = v & 255; a[i + 1] = (v >> 8) & 255; a[i + 2] = (v >> 16) & 255 }
  const head = (id, size) => { const a = new Uint8Array(8); for (let i = 0; i < 4; i++) a[i] = id.charCodeAt(i); new DataView(a.buffer).setUint32(4, size, true); return a }
  const out = []
  const vp8x = new Uint8Array(10)
  vp8x[0] = 0x02 | (frames.some((f) => f.alpha || f.blend) ? 0x10 : 0) // 애니메이션 · 알파
  le24(vp8x, 4, W - 1); le24(vp8x, 7, H - 1)
  out.push(head('VP8X', 10), vp8x)
  const anim = new Uint8Array(6) // 배경색(투명) · 반복 횟수
  anim[4] = loop & 255; anim[5] = (loop >> 8) & 255
  out.push(head('ANIM', 6), anim)
  for (const f of frames) {
    const a = new Uint8Array(16)
    le24(a, 0, f.x / 2); le24(a, 3, f.y / 2); le24(a, 6, f.w - 1); le24(a, 9, f.h - 1); le24(a, 12, Math.min(0xffffff, f.dur))
    a[15] = f.blend ? 0 : 0x02 // 겹치기: 겹쳐 그리기(알파) | 덮어쓰기. 버리기 없음(다음 장면은 이 장면 위에 그린다)
    out.push(head('ANMF', 16 + f.size), a, ...f.parts)
  }
  const body = out.reduce((n, x) => n + x.length, 0)
  return new Blob([head('RIFF', 4 + body), new TextEncoder().encode('WEBP'), ...out], { type: 'image/webp' })
}
