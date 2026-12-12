#!/usr/bin/env node
// 이모지 그림 묶음: src 가 쓰는 이모지의 Twemoji SVG만 골라 압축해 src/js/twemoji-data.js 를 만든다. Node 내장 모듈만 쓴다.
//
//   node tools/twemoji.mjs <svg 폴더>   쓰는 이모지만 뽑아 src/js/twemoji-data.js 를 다시 쓴다
//   node tools/twemoji.mjs --check      소스의 이모지가 묶음에 다 있는지만 본다(빌드는 빠진 것을 경고로 알린다)
//
// <svg 폴더> 는 Twemoji 의 SVG 모음이다(파일 이름 = 코드포인트, 예: 1f600.svg).
//   npm pack @twemoji/svg  →  풀면 package/
//
// "쓰는 이모지"는 소스에서 찾는다: src/js/*.js 와 src/doc.json 에 적힌 RGI 이모지 전부.
//   이모지 고르기 사전(emoji.js 의 EMOJI_DATA), 기본 아이콘('📄' · '💡' 등), 시작 문서의 아이콘이 여기서 잡힌다.
// 새 이모지를 소스에 적었으면 이 도구를 다시 돌린다. 묶음에 없는 이모지는 화면에서 OS 글꼴로 그려진다.
//
// 담는 모양: 키(코드포인트 16진수를 '-'로 이음, FE0F는 뺌)의 순서대로 SVG의 <svg> 안쪽만 줄바꿈으로 이어
// deflate-raw로 압축하고 base64로 적는다. 모든 그림의 viewBox 가 0 0 36 36 이라 껍데기는 twemoji.js 가 다시 씌운다.
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SRC = path.join(ROOT, 'src')
const OUT_NAME = 'twemoji-data.js'
const RGI = /\p{RGI_Emoji}/gv

/** 이모지 → 묶음의 키. 화면 쪽(twemoji.js 의 emojiKey)과 같은 규칙이어야 한다 */
export const emojiKey = (s) => [...s.replace(/️/g, '')].map((c) => c.codePointAt(0).toString(16)).join('-')

/** 소스가 쓰는 이모지 → 적힌 곳 목록 */
export function emojiRefs(srcDir = SRC) {
  const refs = new Map()
  const add = (em, where) => { if (!refs.has(em)) refs.set(em, []); refs.get(em).push(where) }
  const jsDir = path.join(srcDir, 'js')
  for (const f of fs.readdirSync(jsDir).filter((f) => f.endsWith('.js') && f !== OUT_NAME).sort()) {
    fs.readFileSync(path.join(jsDir, f), 'utf8').split('\n').forEach((line, i) => {
      for (const m of line.matchAll(RGI)) add(m[0], `js/${f}:${i + 1}`)
    })
  }
  const docFile = path.join(srcDir, 'doc.json')
  if (fs.existsSync(docFile)) {
    let text = fs.readFileSync(docFile, 'utf8')
    try { text = JSON.stringify(JSON.parse(text)) } catch { /* 읽히지 않으면 적힌 그대로 본다 */ }
    for (const m of text.matchAll(RGI)) add(m[0], 'doc.json')
  }
  return refs
}

/** twemoji-data.js 에 들어 있는 키 */
export function builtEmoji(srcDir = SRC) {
  const file = path.join(srcDir, 'js', OUT_NAME)
  if (!fs.existsSync(file)) return new Set()
  const m = /const EMOJI_KEYS = `([^`]*)`/.exec(fs.readFileSync(file, 'utf8'))
  return new Set(m ? m[1].split(/\s+/).filter(Boolean) : [])
}

/** 빠진 이모지: [이모지, 적힌 곳들] */
export function missingEmoji(srcDir = SRC) {
  const have = builtEmoji(srcDir)
  return [...emojiRefs(srcDir)].filter(([em]) => !have.has(emojiKey(em)))
}

const LICENSE = `// 그림: Twemoji (https://github.com/jdecked/twemoji) — Copyright 2019 Twitter, Inc and other contributors.
//   CC-BY 4.0 (https://creativecommons.org/licenses/by/4.0/)
// SVG 최적화본: @twemoji/svg — MIT License, Copyright (c) 2023 Samuel Kopp
// Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation
// files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy,
// modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the
// Software is furnished to do so, subject to the following conditions: The above copyright notice and this permission notice
// shall be included in all copies or substantial portions of the Software.
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE
// WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
// COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
// OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`

const wrap = (s, n) => s.match(new RegExp(`.{1,${n}}`, 'g')).join('\n')
/** 낱말을 자르지 않고 한 줄 n자 안쪽으로 */
function wrapWords(words, n) {
  const lines = []
  let cur = ''
  for (const w of words) {
    if (cur && cur.length + 1 + w.length > n) { lines.push(cur); cur = w } else cur = cur ? cur + ' ' + w : w
  }
  if (cur) lines.push(cur)
  return lines.join('\n')
}

function generate(svgDir) {
  const has = (name) => fs.existsSync(path.join(svgDir, name + '.svg'))
  const hex = (s) => [...s].map((c) => c.codePointAt(0).toString(16)).join('-')
  /** 이모지 → SVG 파일 이름: 적힌 그대로 → Twemoji 규칙(ZWJ가 없으면 FE0F 뺌) → FE0F 모두 뺌 */
  const fileOf = (em) => [hex(em), hex(em.includes('‍') ? em : em.replace(/️/g, '')), hex(em.replace(/️/g, ''))].find(has)
  const byKey = new Map(), missing = []
  for (const [em, where] of emojiRefs()) {
    const file = fileOf(em), key = emojiKey(em)
    if (!file) { missing.push(`${em} (${where[0]})`); continue }
    if (byKey.has(key) && byKey.get(key) !== file) throw new Error(`키가 겹칩니다: ${key} → ${byKey.get(key)}.svg, ${file}.svg`)
    byKey.set(key, file)
  }
  const keys = [...byKey.keys()].sort()
  const inner = keys.map((k) => {
    const svg = fs.readFileSync(path.join(svgDir, byKey.get(k) + '.svg'), 'utf8').trim()
    const m = /^<svg\b([^>]*)>([\s\S]*)<\/svg>$/.exec(svg)
    if (!m || !/\bviewBox="0 0 36 36"/.test(m[1])) throw new Error(`viewBox 0 0 36 36 인 <svg> 가 아닙니다: ${byKey.get(k)}.svg`)
    if (/<(?:text|script|foreignObject|image)\b/i.test(m[2])) throw new Error(`담지 않는 요소가 들어 있습니다: ${byKey.get(k)}.svg`)
    return m[2].replace(/\s*\n\s*/g, ' ')
  })
  const plain = inner.join('\n')
  const packed = zlib.deflateRawSync(Buffer.from(plain), { level: 9 }).toString('base64')
  const version = (() => { try { return JSON.parse(fs.readFileSync(path.join(svgDir, 'package.json'), 'utf8')).version } catch { return '' } })()
  const text = `// ---- 이모지 그림 데이터 (자동 생성: node tools/twemoji.mjs — 손으로 고치지 않는다) ----------------
// 소스(src/js, src/doc.json)에 적힌 이모지 ${keys.length}개의 Twemoji SVG. 그리는 쪽은 twemoji.js.
//  - EMOJI_KEYS  이모지 키(코드포인트 16진수를 '-'로 이음, FE0F는 뺌). 빈칸·줄바꿈으로 나눈다
//  - EMOJI_PACK  키 순서대로 SVG의 <svg viewBox="0 0 36 36"> 안쪽을 줄바꿈으로 이어 deflate-raw로 압축한 base64
//                (평문 ${plain.length}바이트 → 압축 ${Math.ceil(packed.length * 3 / 4)}바이트. 줄바꿈은 atob이 무시한다)
// 출처: @twemoji/svg${version ? ' ' + version : ''}
${LICENSE}
const EMOJI_KEYS = \`
${wrapWords(keys, 118)}
\`
const EMOJI_PACK = \`
${wrap(packed, 120)}
\`
`
  fs.writeFileSync(path.join(SRC, 'js', OUT_NAME), text)
  console.log(`이모지 ${keys.length}개 → src/js/${OUT_NAME} (${Buffer.byteLength(text)}바이트)`)
  if (missing.length) console.warn(`Twemoji 에 없어 글꼴로 그려질 이모지 ${missing.length}개: ${missing.join(', ')}`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = process.argv[2]
  if (!arg || arg === '--help') { console.log('node tools/twemoji.mjs <svg 폴더> | --check'); process.exit(arg ? 0 : 1) }
  if (arg === '--check') {
    const miss = missingEmoji()
    if (miss.length) { for (const [em, w] of miss) console.error(`묶음에 없는 이모지: ${em} (${w.slice(0, 3).join(', ')}${w.length > 3 ? ' …' : ''})`); process.exit(1) }
    console.log(`이모지 확인: ${builtEmoji().size}개, 빠진 것 없음`)
  } else generate(path.resolve(arg))
}
