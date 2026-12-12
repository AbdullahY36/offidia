// ---- ZIP: 직접 만든 가벼운 읽기·쓰기 (내보내기·가져오기용) -----------------------------------
// 쓰기: 저장(store) 또는 CompressionStream('deflate-raw'), CRC32 직접 계산, 이름은 UTF-8.
// 읽기: 중앙 디렉터리 파싱(ZIP64 포함), DecompressionStream('deflate-raw'), zip 안의 zip(노션의 Part 분할).
const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0 }
  return t
})()
function crc32(u8) {
  let c = 0xffffffff
  for (let i = 0; i < u8.length; i++) c = CRC_TABLE[(c ^ u8[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
const utf8 = (s) => new TextEncoder().encode(s)
const streamOk = (name) => { try { return typeof window[name] === 'function' && !!new window[name]('deflate-raw') } catch { return false } }
async function pipeBytes(u8, stream) {
  return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(stream)).arrayBuffer())
}
/** files: [{ name: 'a/b.md', data: 문자열 | Uint8Array }] → zip Blob */
async function zipBuild(files) {
  const parts = [], central = []
  const now = new Date(), deflate = streamOk('CompressionStream')
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)
  const date = ((Math.max(1980, now.getFullYear()) - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()
  let offset = 0
  for (const f of files) {
    const name = utf8(f.name), raw = typeof f.data === 'string' ? utf8(f.data) : f.data
    let body = raw, method = 0
    if (deflate && raw.length > 64 && !/\.(png|jpe?g|gif|webp|avif|zip)$/i.test(f.name)) {
      try { const z = await pipeBytes(raw, new CompressionStream('deflate-raw')); if (z.length < raw.length) { body = z; method = 8 } } catch { /* 저장 방식으로 */ }
    }
    const crc = crc32(raw)
    const lh = new DataView(new ArrayBuffer(30))
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, method, true)
    lh.setUint16(10, time, true); lh.setUint16(12, date, true); lh.setUint32(14, crc, true)
    lh.setUint32(18, body.length, true); lh.setUint32(22, raw.length, true); lh.setUint16(26, name.length, true)
    const ch = new DataView(new ArrayBuffer(46))
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, method, true)
    ch.setUint16(12, time, true); ch.setUint16(14, date, true); ch.setUint32(16, crc, true)
    ch.setUint32(20, body.length, true); ch.setUint32(24, raw.length, true); ch.setUint16(28, name.length, true); ch.setUint32(42, offset, true)
    parts.push(lh.buffer, name, body)
    central.push(ch.buffer, name)
    offset += 30 + name.length + body.length
  }
  const cdSize = central.reduce((n, x) => n + x.byteLength, 0)
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true)
  end.setUint32(12, cdSize, true); end.setUint32(16, offset, true)
  return new Blob([...parts, ...central, end.buffer], { type: 'application/zip' })
}
/** zip 바이트 → [{ name, size, bytes(): Promise<Uint8Array> }] (폴더 항목은 뺀다) */
function zipRead(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength)
  let e = -1
  for (let i = u8.length - 22, stop = Math.max(0, u8.length - 22 - 65535); i >= stop; i--) if (dv.getUint32(i, true) === 0x06054b50) { e = i; break }
  if (e < 0) throw new Error(tt('zip 파일이 아닙니다'))
  let count = dv.getUint16(e + 10, true), cd = dv.getUint32(e + 16, true)
  const big = (at) => Number(dv.getBigUint64(at, true))
  if ((count === 0xffff || cd === 0xffffffff) && e >= 20 && dv.getUint32(e - 20, true) === 0x07064b50) { // ZIP64
    const z = big(e - 12)
    if (z + 56 <= u8.length && dv.getUint32(z, true) === 0x06064b50) { count = big(z + 32); cd = big(z + 48) }
  }
  const out = []
  let p = cd
  for (let n = 0; n < count && p + 46 <= u8.length && dv.getUint32(p, true) === 0x02014b50; n++) {
    const flags = dv.getUint16(p + 8, true), method = dv.getUint16(p + 10, true)
    let csize = dv.getUint32(p + 20, true), usize = dv.getUint32(p + 24, true), off = dv.getUint32(p + 42, true)
    const nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true)
    const nameBytes = u8.subarray(p + 46, p + 46 + nl)
    let name
    try { name = new TextDecoder('utf-8', { fatal: true }).decode(nameBytes) } catch { // UTF-8이 아닌 옛 한글 Windows zip
      try { name = new TextDecoder('euc-kr').decode(nameBytes) } catch { name = new TextDecoder().decode(nameBytes) }
    }
    // 고친 시각: DOS 날짜 · 시각(현지), 확장 타임스탬프(0x5455, 유닉스 초)가 있으면 그것
    const dt = dv.getUint16(p + 12, true), dd = dv.getUint16(p + 14, true)
    let mtime = dd ? new Date(1980 + (dd >> 9), ((dd >> 5) & 15) - 1, dd & 31, dt >> 11, (dt >> 5) & 63, (dt & 31) * 2).getTime() : 0
    for (let x = p + 46 + nl, stop = x + xl; x + 4 <= stop;) {
      const id = dv.getUint16(x, true), sz = dv.getUint16(x + 2, true)
      if (id === 0x5455 && sz >= 5 && (u8[x + 4] & 1)) mtime = dv.getUint32(x + 5, true) * 1000
      if (id === 1) { let q = x + 4; if (usize === 0xffffffff) { usize = big(q); q += 8 } if (csize === 0xffffffff) { csize = big(q); q += 8 } if (off === 0xffffffff) off = big(q) }
      x += 4 + sz
    }
    p += 46 + nl + xl + cl
    if (name.endsWith('/')) continue
    out.push({ name, size: usize, mtime: Number.isFinite(mtime) ? mtime : 0, bytes: async () => {
      if (flags & 1) throw new Error(tt('암호가 걸린 항목입니다'))
      const start = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true)
      const data = u8.subarray(start, start + csize)
      if (method === 0) return data
      if (method === 8 && streamOk('DecompressionStream')) return pipeBytes(data, new DecompressionStream('deflate-raw'))
      throw new Error(method === 8 ? tt('이 브라우저는 압축을 풀 수 없습니다') : tt('지원하지 않는 압축 방식({method})입니다', { method }))
    } })
  }
  return out
}
/** zip 안의 zip을 풀어 한 목록으로 (노션은 큰 내보내기를 Export-…-Part-1.zip 들로 나눈다) */
async function zipReadDeep(u8, dir = '', depth = 0) {
  const out = []
  for (const en of zipRead(u8)) {
    const name = dir + en.name.replace(/\\/g, '/')
    if (/\.zip$/i.test(name) && depth < 3) {
      const at = name.lastIndexOf('/')
      try { out.push(...await zipReadDeep(await en.bytes(), at < 0 ? '' : name.slice(0, at + 1), depth + 1)); continue } catch { /* zip이 아니면 그냥 파일로 */ }
    }
    out.push({ name, size: en.size, mtime: en.mtime, bytes: en.bytes })
  }
  return out
}

