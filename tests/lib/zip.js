// zip 파일을 Node 내장 모듈만으로 읽어 검증한다(중앙 디렉터리, CRC-32, deflate 풀기).
'use strict'
const zlib = require('zlib')
const TABLE = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0 } return t })()
const crc32 = (buf) => { let c = 0xffffffff; for (let i = 0; i < buf.length; i++) c = TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
// 돌려주는 값: { names, comp(압축 방식 번호들), bad(CRC 나 풀기가 틀린 첫 항목 이름, 없으면 null), read(name) → Buffer }
function readZip(buf) {
  let e = buf.length - 22
  while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--
  if (e < 0) throw new Error('zip: 끝 레코드가 없습니다')
  const count = buf.readUInt16LE(e + 10)
  let p = buf.readUInt32LE(e + 16)
  const items = []
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('zip: 중앙 디렉터리가 깨졌습니다')
    const flags = buf.readUInt16LE(p + 8), method = buf.readUInt16LE(p + 10), crc = buf.readUInt32LE(p + 16), csize = buf.readUInt32LE(p + 20), usize = buf.readUInt32LE(p + 24)
    const nlen = buf.readUInt16LE(p + 28), xlen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42)
    const name = buf.slice(p + 46, p + 46 + nlen).toString(flags & 0x800 ? 'utf8' : 'latin1')
    items.push({ name, method, crc, csize, usize, off, utf8: !!(flags & 0x800) })
    p += 46 + nlen + xlen + clen
  }
  const data = (it) => {
    const o = it.off, start = o + 30 + buf.readUInt16LE(o + 26) + buf.readUInt16LE(o + 28)
    const raw = buf.slice(start, start + it.csize)
    return it.method === 0 ? raw : zlib.inflateRawSync(raw)
  }
  let bad = null
  for (const it of items) { try { const d = data(it); if (d.length !== it.usize || crc32(d) !== it.crc) { bad = it.name; break } } catch { bad = it.name; break } }
  return { names: items.map((x) => x.name), comp: items.map((x) => x.method), utf8: items.every((x) => x.utf8 || /^[\x00-\x7f]*$/.test(x.name)), bad, read: (name) => data(items.find((x) => x.name === name)) }
}
module.exports = { readZip, crc32 }
