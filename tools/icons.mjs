#!/usr/bin/env node
// 아이콘 묶음: src/js 가 쓰는 Lucide 아이콘만 골라 src/js/icons-data.js 를 만든다. Node 내장 모듈만 쓴다.
//
//   node tools/icons.mjs <icons.json> [<tags.json>]
//                                       쓰는 아이콘만 뽑아 src/js/icons-data.js 를 다시 쓴다.
//                                       tags.json 을 주면 페이지 아이콘 묶음 src/js/icon-pack-data.js 도 다시 쓴다
//   node tools/icons.mjs --check        소스가 부르는 아이콘이 icons-data.js 에 다 있는지만 본다(빌드도 같은 검사를 한다)
//
// <icons.json> 은 Iconify 의 Lucide 모음이다(icones 가 보여 주는 그 데이터).
//   npm pack @iconify-json/lucide  →  풀면 package/icons.json
// <tags.json> 은 Lucide 의 검색어 표다(아이콘 이름 → 낱말들). 페이지 아이콘 고르기 창의 검색과 노션 아이콘 대응에 쓴다.
//   npm pack lucide-static  →  풀면 package/tags.json   (icons.json 과 같은 무렵의 판을 쓴다)
//
// "쓰는 아이콘"은 소스에서 찾는다:
//   - icons.js 의 기호 → 아이콘 표(GLYPH_ICON · TEXT_ICON)의 값
//   - svgIcon('x') · uiIcon('x') · withIcon('x') 처럼 이름을 바로 넘긴 곳
//   - icon: 'x' · ic: 'x' 처럼 소문자 이름을 적은 필드
// 새 아이콘을 쓰려면 소스에 이름을 적고 이 도구를 다시 돌린다. 이름이 묶음에 없으면 빌드가 멈춘다.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import zlib from 'node:zlib'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const JS = path.join(ROOT, 'src', 'js')
const OUT = path.join(JS, 'icons-data.js')
const NAME = '[a-z][a-z0-9]*(?:-[a-z0-9]+)*'

/** 소스가 부르는 아이콘 이름 → 부르는 곳 목록 */
export function iconRefs(jsDir = JS) {
  const refs = new Map()
  const add = (name, where) => { if (!refs.has(name)) refs.set(name, []); refs.get(name).push(where) }
  for (const f of fs.readdirSync(jsDir).filter((f) => f.endsWith('.js') && f !== 'icons-data.js').sort()) {
    const lines = fs.readFileSync(path.join(jsDir, f), 'utf8').split('\n')
    lines.forEach((line, i) => {
      const where = `js/${f}:${i + 1}`
      if (/^\s*\/\//.test(line)) return
      for (const m of line.matchAll(new RegExp(`\\b(?:svgIcon|uiIcon|withIcon|iconBtn)\\(\\s*'(${NAME})'`, 'g'))) add(m[1], where)
      for (const m of line.matchAll(new RegExp(`\\b(?:icon|ic):\\s*'(${NAME})'`, 'g'))) add(m[1], where)
      if (f === 'icons.js') for (const m of line.matchAll(new RegExp(`^\\s*(?:'[^']+'|"[^"]+"|[\\w$]+):\\s*'(${NAME})',?`, 'g'))) add(m[1], where)
      if (f === 'icons.js') for (const m of line.matchAll(new RegExp(`(?:'[^']+'|"[^"]+"): '(${NAME})'`, 'g'))) add(m[1], where)
    })
  }
  return refs
}

/** icons-data.js 에 들어 있는 아이콘 이름 */
export function builtIcons(jsDir = JS) {
  const file = path.join(jsDir, 'icons-data.js')
  if (!fs.existsSync(file)) return new Set()
  return new Set([...fs.readFileSync(file, 'utf8').matchAll(new RegExp(`^  '(${NAME})': `, 'gm'))].map((m) => m[1]))
}

/** 빠진 아이콘: [이름, 부르는 곳들] */
export function missingIcons(jsDir = JS) {
  const have = builtIcons(jsDir)
  return [...iconRefs(jsDir)].filter(([name]) => !have.has(name))
}

// Lucide 아이콘의 선 속성은 모두 같다: <svg> 에 한 번만 달고 조각에서는 뺀다
const STROKE = ' fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"'
function compact(body) {
  let b = body.split(STROKE).join('')
  const g = /^<g>([\s\S]*)<\/g>$/.exec(b)
  if (g && !/<g[ >]/.test(g[1])) b = g[1]
  return b
}

const LICENSE = `// Lucide (https://lucide.dev) — ISC License
// Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2022 as part of Feather (MIT).
// All other copyright (c) for Lucide are held by Lucide Contributors 2022.
// Permission to use, copy, modify, and/or distribute this software for any purpose with or without fee is hereby
// granted, provided that the above copyright notice and this permission notice appear in all copies.
// THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE INCLUDING ALL
// IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
// INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN
// AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR
// PERFORMANCE OF THIS SOFTWARE.`

function generate(src) {
  const set = JSON.parse(fs.readFileSync(src, 'utf8'))
  const resolve = (name) => {
    if (set.icons[name]) return set.icons[name]
    const a = set.aliases && set.aliases[name]
    return a ? resolve(a.parent) : null
  }
  const names = [...iconRefs().keys()].sort()
  const missing = names.filter((n) => !resolve(n))
  if (missing.length) { console.error('Lucide 에 없는 이름: ' + missing.join(', ')); process.exit(1) }
  const rows = names.map((n) => {
    const icon = resolve(n)
    if ((icon.width || set.width || 24) !== 24 || (icon.height || set.height || 24) !== 24) throw new Error('24×24 가 아닌 아이콘: ' + n)
    const body = compact(icon.body)
    if (body.includes("'") || body.includes('\\')) throw new Error('따옴표가 든 아이콘: ' + n)
    return `  '${n}': '${body}',`
  })
  const version = (() => { try { return JSON.parse(fs.readFileSync(path.join(path.dirname(src), 'package.json'), 'utf8')).version } catch { return '' } })()
  const text = `// ---- 아이콘 데이터 (자동 생성: node tools/icons.mjs — 손으로 고치지 않는다) ----------------------
// 쓰는 것만 담은 ${names.length}개. 각 값은 24×24 <svg> 의 안쪽(선 속성은 svgIcon 이 <svg> 에 단다).
// 출처: Iconify @iconify-json/lucide${version ? ' ' + version : ''}
${LICENSE}
const ICONS = {
${rows.join('\n')}
}
`
  fs.writeFileSync(OUT, text)
  console.log(`아이콘 ${names.length}개 → ${path.relative(ROOT, OUT)} (${Buffer.byteLength(text)}바이트)`)
}

// ---- 페이지 아이콘 묶음: Lucide 전체(숨긴 것 빼고)를 압축해 icon-pack-data.js 로 ----
const PACK_OUT = path.join(JS, 'icon-pack-data.js')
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
function generatePack(src, tagsFile) {
  const set = JSON.parse(fs.readFileSync(src, 'utf8'))
  const tags = JSON.parse(fs.readFileSync(tagsFile, 'utf8'))
  const ok = (n) => { const i = set.icons[n]; return !!i && !i.hidden && (i.width || set.width || 24) === 24 && (i.height || set.height || 24) === 24 }
  const names = Object.keys(set.icons).filter(ok).sort()
  const canon = (n, seen = 0) => (ok(n) ? n : set.aliases && set.aliases[n] && seen < 9 ? canon(set.aliases[n].parent, seen + 1) : null)
  const aliases = Object.keys(set.aliases || {}).sort().map((a) => [a, canon(a)]).filter(([a, c]) => c && a !== c)
  const word = (w) => String(w).toLowerCase().trim().replace(/[\s,=\t\n]+/g, ' ').trim()
  let tagged = 0
  const lines = names.map((n) => {
    const body = compact(set.icons[n].body)
    if (/[\t\n`\\]/.test(body) || body.includes('${')) throw new Error('묶을 수 없는 글자가 든 아이콘: ' + n)
    const t = [...new Set((Array.isArray(tags[n]) ? tags[n] : []).map(word).filter(Boolean))]
    if (t.length) tagged++
    return body + '\t' + t.join(',')
  })
  const plain = lines.join('\n')
  const packed = zlib.deflateRawSync(Buffer.from(plain), { level: 9 }).toString('base64')
  const ver = (f) => { try { return JSON.parse(fs.readFileSync(path.join(path.dirname(f), 'package.json'), 'utf8')).version } catch { return '' } }
  const text = `// ---- 페이지 아이콘 데이터 (자동 생성: node tools/icons.mjs <icons.json> <tags.json> — 손으로 고치지 않는다) ------
// 페이지 · 콜아웃 · 문서 아이콘으로 고를 수 있는 Lucide 아이콘 전체 ${names.length}개(검색어가 있는 것 ${tagged}개). 그리는 쪽은 page-icons.js.
//  - PAGE_ICON_NAMES    아이콘 이름(빈칸 · 줄바꿈으로 나눈다). 아래 묶음의 순서
//  - PAGE_ICON_ALIASES  바뀌기 전 이름=지금 이름(빈칸으로 나눈다). 예전 이름으로 저장된 값도 그린다
//  - PAGE_ICON_PACK     이름 순서대로 "24×24 <svg> 안쪽\\t검색어,검색어…" 를 줄바꿈으로 이어 deflate-raw로 압축한 base64
//                       (평문 ${Buffer.byteLength(plain)}바이트 → 압축 ${Math.ceil(packed.length * 3 / 4)}바이트. 줄바꿈은 atob이 무시한다)
// 출처: Iconify @iconify-json/lucide${ver(src) ? ' ' + ver(src) : ''} · 검색어 lucide-static${ver(tagsFile) ? ' ' + ver(tagsFile) : ''} tags.json
${LICENSE}
const PAGE_ICON_NAMES = \`
${wrapWords(names, 118)}
\`
const PAGE_ICON_ALIASES = \`
${wrapWords(aliases.map(([a, c]) => a + '=' + c), 118)}
\`
const PAGE_ICON_PACK = \`
${wrap(packed, 120)}
\`
`
  fs.writeFileSync(PACK_OUT, text)
  console.log(`페이지 아이콘 ${names.length}개(별칭 ${aliases.length}개) → ${path.relative(ROOT, PACK_OUT)} (${Buffer.byteLength(text)}바이트)`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = process.argv[2]
  if (!arg || arg === '--help') { console.log('node tools/icons.mjs <icons.json> [<tags.json>] | --check'); process.exit(arg ? 0 : 1) }
  if (arg === '--check') {
    const miss = missingIcons()
    if (miss.length) { for (const [n, w] of miss) console.error(`없는 아이콘: ${n} (${w.join(', ')})`); process.exit(1) }
    console.log(`아이콘 확인: ${builtIcons().size}개, 빠진 것 없음`)
  } else {
    generate(arg)
    if (process.argv[3]) generatePack(arg, process.argv[3])
  }
}
