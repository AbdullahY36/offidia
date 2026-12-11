// build.mjs 와 split.mjs 가 함께 쓰는 것: src 읽기와 이어 붙이기. Node 내장 모듈만 쓴다.
import fs from 'node:fs'
import path from 'node:path'

export const MARK = { doc: '<!--@build:doc-->\n', css: '<!--@build:css-->\n', js: '<!--@build:js-->\n' }
export const DOC_OPEN = '<script type="application/offidia+json" id="offidia-doc">\n'
export const DOC_CLOSE = '</script>'

const read = (p) => fs.readFileSync(p, 'utf8')

/** order.txt → 파일 이름 배열 (빈 줄과 # 주석은 건너뛴다) */
export function readOrder(dir) {
  const file = path.join(dir, 'order.txt')
  if (!fs.existsSync(file)) throw new Error(`순서 파일이 없습니다: ${file}`)
  return read(file).split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))
}

/** 한 폴더의 조각들을 순서대로 읽는다 → [{ name, text, lines }] */
export function readParts(dir, ext) {
  const order = readOrder(dir)
  const seen = new Set()
  for (const name of order) {
    if (seen.has(name)) throw new Error(`${dir}/order.txt: "${name}"이(가) 두 번 나옵니다`)
    seen.add(name)
    if (!fs.existsSync(path.join(dir, name))) throw new Error(`${dir}/order.txt: "${name}" 파일이 없습니다`)
  }
  for (const name of fs.readdirSync(dir)) {
    if (name.endsWith(ext) && !seen.has(name)) throw new Error(`${dir}/${name}: order.txt에 없는 파일입니다(순서를 적어 주세요)`)
  }
  return order.map((name) => {
    const text = read(path.join(dir, name))
    if (text.includes('\r')) throw new Error(`${dir}/${name}: CR(\\r)이 들어 있습니다. 줄 끝은 LF만 씁니다`)
    if (text && !text.endsWith('\n')) throw new Error(`${dir}/${name}: 파일 끝에 줄바꿈이 없습니다`)
    return { name, text, lines: text.split('\n').length - 1 }
  })
}

/** src 폴더 → { html, doc, css, js, shell }. docOverride를 주면 src/doc.json 대신 그 글을 문서로 쓴다. */
export function assemble(srcDir, docOverride) {
  const shell = read(path.join(srcDir, 'index.html'))
  const doc = docOverride != null ? docOverride : read(path.join(srcDir, 'doc.json'))
  const css = readParts(path.join(srcDir, 'css'), '.css')
  const js = readParts(path.join(srcDir, 'js'), '.js')
  if (shell.includes('\r') || doc.includes('\r')) throw new Error('index.html 또는 doc.json에 CR(\\r)이 들어 있습니다')
  const fill = { doc, css: css.map((p) => p.text).join(''), js: js.map((p) => p.text).join('') }
  let html = '', at = 0
  for (const k of ['doc', 'css', 'js']) {
    const i = shell.indexOf(MARK[k], at)
    if (i < 0 || shell.indexOf(MARK[k]) !== shell.lastIndexOf(MARK[k])) throw new Error(`src/index.html: ${MARK[k].trim()} 자리 표시가 (doc, css, js 순서로) 정확히 한 번씩 있어야 합니다`)
    if (fill[k] && !fill[k].endsWith('\n')) throw new Error(`${k}: 내용 끝에 줄바꿈이 없습니다`)
    html += shell.slice(at, i) + fill[k]
    at = i + MARK[k].length
  }
  html += shell.slice(at)
  return { html, doc, css, js, shell }
}

/** 완성된 html에서 문서 블록의 내용(여는 태그 다음 줄부터 닫는 태그 앞까지)을 꺼낸다. 없으면 null */
export function extractDoc(html) {
  const i = html.indexOf(DOC_OPEN)
  if (i < 0) return null
  const j = html.indexOf(DOC_CLOSE, i + DOC_OPEN.length)
  return j < 0 ? null : html.slice(i + DOC_OPEN.length, j)
}
