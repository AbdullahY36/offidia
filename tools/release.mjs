#!/usr/bin/env node
// GitHub 릴리즈 올리기. Publish 커맨드(.hecaton/.command/Publish.cmake)가 부른다. Node 내장 모듈 + git + gh(GitHub CLI)만 쓴다.
//
//   node tools/release.mjs              src/js/core-base.js 의 APP_VERSION 으로 v<버전> 릴리즈를 올린다
//   node tools/release.mjs --dry-run    확인 · 빌드 · 릴리즈 커밋 만들기까지만 하고, 태그 · 푸시 · 릴리즈는 하지 않는다
//   --notes <파일>    릴리즈 노트(Markdown). 없으면 지난 릴리즈 뒤의 커밋 제목으로 만든다
//   --remote <원격>   태그를 푸시할 원격 이름이나 URL. 없으면 URL이 UPDATE_REPO 를 가리키는 원격,
//                     그것도 없으면 gh 의 git 프로토콜(ssh · https)로 만든 GitHub 주소
//   환경변수 OFFIDIA_GH: 쓸 gh 실행 파일(기본은 PATH 의 gh). .js · .mjs 면 node 로 돌린다(시험용 가짜 gh).
//
// 버전 올리기: 릴리즈마다 src/js/core-base.js 의 APP_VERSION 을 올려 커밋한 뒤 돌린다. 이미 올린 버전이면 멈추고 다음 버전을 알려 준다.
// 저장소: src/js/app-update.js 의 UPDATE_REPO(앱이 새 버전을 묻는 곳과 같은 곳).
//
// 하는 일
//  1. 확인: gh 로그인, src/ · tools/ 에 커밋하지 않은 변경이 없는지(빌드는 작업 트리를 쓰고 릴리즈 커밋은 HEAD 를 담는다),
//     이 버전의 태그 · 릴리즈가 아직 없는지.
//  2. 빌드: node tools/build.mjs --reset-doc --out <임시>/offidia.html — 시작 문서가 든 배포본. 저장소의 offidia.html 은 건드리지 않는다.
//  3. 릴리즈 커밋: HEAD 의 트리에 offidia.html 을 더한 커밋(부모 = HEAD)을 임시 색인으로 만든다. 작업 트리 · 색인 · 브랜치는 그대로다.
//     offidia.html 은 .gitignore 라 브랜치에는 들어가지 않고, 태그가 가리키는 이 커밋에만 있다.
//  4. 주석 태그 v<버전>을 그 커밋에 달고 원격에 푸시한다(HEAD 까지의 소스 이력도 함께 올라간다).
//     앱(src/js/app-update.js)은 raw.githubusercontent.com/<저장소>/v<버전>/offidia.html 에서 새 앱을 받는다.
//     릴리즈 첨부 파일은 CORS 헤더가 없어 페이지에서 읽을 수 없으므로 태그 안에 파일이 있어야 한다.
//  5. gh release create v<버전> offidia.html --verify-tag — 릴리즈를 만들고 같은 파일을 첨부한다(사람이 내려받는 곳).
// 중간에 끊겨도 다시 돌리면 이어서 한다: 태그가 이미 있고 릴리즈만 없으면 그 태그의 offidia.html 로 나머지만 한다.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const opt = { dryRun: false, notes: '', remote: '' }
{
  const args = process.argv.slice(2)
  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    if (a === '--dry-run') opt.dryRun = true
    else if (a === '--notes' && args[i + 1]) opt.notes = path.resolve(args[++i])
    else if (a === '--remote' && args[i + 1]) opt.remote = args[++i]
    else die(`모르는 옵션: ${a}`, 2)
  }
}

function die(msg, code = 1) { console.error('\n릴리즈 실패: ' + msg); process.exit(code) }
const say = (msg) => console.log(msg)
const step = (n, msg) => console.log(`\n[${n}/5] ${msg}`)

const GH = process.env.OFFIDIA_GH || 'gh'
/** 명령을 돌린다. quiet가 아니면 출력이 그대로 흐른다(푸시 진행 · 인증 안내). 실패하면 멈춘다(allowFail이면 결과를 돌려준다). */
function run(cmd, argv, { allowFail = false, quiet = true, env = null } = {}) {
  if (cmd === GH && /\.m?js$/i.test(GH)) { argv = [GH, ...argv]; cmd = process.execPath }
  const r = spawnSync(cmd, argv, { cwd: root, encoding: 'utf8', stdio: quiet ? ['ignore', 'pipe', 'pipe'] : 'inherit', windowsHide: true,
    maxBuffer: 256 << 20, env: env ? { ...process.env, ...env } : process.env })
  const res = { ok: !r.error && r.status === 0, out: (r.stdout || '').trim(), err: r.error ? r.error.message : (r.stderr || '').trim() }
  if (r.error && r.error.code === 'ENOENT') die(cmd === GH ? 'gh(GitHub CLI)를 찾지 못했습니다. https://cli.github.com 에서 설치하고 gh auth login 으로 로그인하세요.' : `${cmd} 를 찾지 못했습니다.`)
  if (!res.ok && !allowFail) die(`${path.basename(cmd)} ${argv.join(' ')} 실패\n${res.err || res.out}`)
  return res
}
const git = (...argv) => run('git', argv).out

// ---- 버전 · 저장소 ----
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8')
const version = (/\nconst APP_VERSION = '([^']+)'/.exec(read('src/js/core-base.js')) || [])[1] || ''
const repo = (/\nconst UPDATE_REPO = '([^']+)'/.exec(read('src/js/app-update.js')) || [])[1] || ''
const SEMVER = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/
if (!SEMVER.test(version)) die(`src/js/core-base.js 의 APP_VERSION('${version}')이 x.y.z 모양이 아닙니다.`)
if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) die(`src/js/app-update.js 의 UPDATE_REPO('${repo}')가 "소유자/이름" 모양이 아닙니다.`)
const tag = 'v' + version
const prerelease = version.includes('-')
function verCmp(a, b) {
  const x = SEMVER.exec(a), y = SEMVER.exec(b)
  for (let i = 1; i <= 3; i++) if (+x[i] !== +y[i]) return +x[i] > +y[i] ? 1 : -1
  if ((x[4] || '') === (y[4] || '')) return 0
  return !x[4] ? 1 : !y[4] ? -1 : x[4] > y[4] ? 1 : -1
}
const nextPatch = () => { const m = SEMVER.exec(version); return `${m[1]}.${m[2]}.${+m[3] + 1}` }
const VERSION_LINE = (v) => `\nconst APP_VERSION = '${v}'`

say(`offidia ${tag} 릴리즈 → github.com/${repo}${opt.dryRun ? '  (연습: --dry-run, 아무것도 올리지 않는다)' : ''}`)

// ---- 1. 확인 ----
step(1, '확인')
if (!run(GH, ['auth', 'status'], { allowFail: true }).ok) die('gh 로그인이 필요합니다. 터미널에서 gh auth login 을 실행하세요.')
const remote = (() => {
  if (opt.remote) return opt.remote
  const want = new RegExp('github\\.com[:/]' + repo.replace(/\./g, '\\.') + '(\\.git)?/?$', 'i')
  for (const line of run('git', ['remote', '-v'], { allowFail: true }).out.split('\n')) {
    const [name, url, kind] = line.trim().split(/\s+/)
    if (kind === '(push)' && want.test(url)) return name
  }
  // gh auth login 이 고른 프로토콜은 호스트 설정(-h github.com)에 있다. 없으면 전역 설정
  const proto = run(GH, ['config', 'get', 'git_protocol', '-h', 'github.com'], { allowFail: true }).out || run(GH, ['config', 'get', 'git_protocol'], { allowFail: true }).out
  return proto === 'ssh' ? `git@github.com:${repo}.git` : `https://github.com/${repo}.git`
})()
say(`  원격: ${remote}`)
const head = git('rev-parse', 'HEAD')
const branch = run('git', ['symbolic-ref', '-q', '--short', 'HEAD'], { allowFail: true }).out || '(브랜치 없음)'
say(`  릴리즈할 소스: ${head.slice(0, 7)} ${git('log', '-1', '--format=%s', 'HEAD')} [${branch}]`)

const rel = run(GH, ['release', 'view', tag, '--repo', repo, '--json', 'url', '--jq', '.url'], { allowFail: true })
if (rel.ok) die(`${tag} 릴리즈가 이미 있습니다: ${rel.out}\n  src/js/core-base.js 의 APP_VERSION 을 올리고(예: '${nextPatch()}') 커밋한 뒤 다시 실행하세요.`)
if (!/not found/i.test(rel.err)) die(`GitHub에서 릴리즈를 확인하지 못했습니다: ${rel.err}`)
const lsr = run('git', ['ls-remote', '--tags', remote, `refs/tags/${tag}`], { allowFail: true })
if (!lsr.ok) die(`원격(${remote})에 접근하지 못했습니다: ${lsr.err}`)
const remoteTag = !!lsr.out
const localTag = run('git', ['rev-parse', '-q', '--verify', `refs/tags/${tag}`], { allowFail: true }).ok

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'offidia-release-'))
process.on('exit', () => { try { fs.rmSync(tmp, { recursive: true, force: true }) } catch { /* 임시 폴더는 OS가 치운다 */ } })
const built = path.join(tmp, 'offidia.html')

/** 태그(또는 커밋)에 든 offidia.html 을 꺼내 버전을 확인한다. 이어서 하는 경우에 쓴다 */
function takeFromTag(ref) {
  const r = run('git', ['show', `${ref}:offidia.html`], { allowFail: true })
  if (!r.ok) die(`${tag} 태그가 이미 있지만 offidia.html 이 들어 있지 않습니다(Publish 가 만든 태그가 아님).\n  APP_VERSION 을 올리고(예: '${nextPatch()}') 다시 실행하세요.`)
  if (!r.out.includes(VERSION_LINE(version))) die(`${tag} 태그의 offidia.html 버전이 ${version} 이 아닙니다.`)
  fs.writeFileSync(built, r.out + '\n')
}

let resume = ''
if (remoteTag) {
  resume = 'remote'
  if (!localTag) git('fetch', '--no-tags', remote, `+refs/tags/${tag}:refs/tags/${tag}`)
  takeFromTag(`refs/tags/${tag}`)
  say(`  ${tag} 태그는 이미 원격에 있고 릴리즈만 없습니다 → 그 태그의 offidia.html 로 릴리즈만 만듭니다.`)
} else if (localTag) {
  resume = 'local'
  takeFromTag(`refs/tags/${tag}`)
  say(`  ${tag} 태그가 이 저장소에만 있습니다(지난 실행이 푸시 전에 멈춤) → 그 태그를 푸시하고 릴리즈를 만듭니다.`)
} else {
  const dirty = run('git', ['status', '--porcelain', '--untracked-files=all', '--', 'src', 'tools']).out
  if (dirty) die(`src/ 나 tools/ 에 커밋하지 않은 변경이 있습니다. 릴리즈는 HEAD 를 담으므로 먼저 커밋하세요.\n${dirty}`)
  const ahead = run('git', ['branch', '-r', '--contains', 'HEAD'], { allowFail: true }).out
  if (!ahead) say('  알림: 이 커밋은 아직 원격 브랜치에 없습니다. 태그와 함께 소스 이력도 올라가지만 브랜치에는 보이지 않습니다(브랜치는 따로 push).')
}

// ---- 2. 빌드 ----
if (!resume) {
  step(2, '빌드 (시작 문서가 든 배포본)')
  run(process.execPath, [path.join(root, 'tools', 'build.mjs'), '--reset-doc', '--out', built], { quiet: false })
  const html = fs.readFileSync(built, 'utf8')
  if (!html.includes(VERSION_LINE(version))) die('빌드 결과에 APP_VERSION 줄이 없습니다.')
  if (!html.includes(`\nconst UPDATE_REPO = '${repo}'`)) die('빌드 결과에 UPDATE_REPO 줄이 없습니다.')
} else step(2, '빌드: 건너뜀(태그의 파일을 쓴다)')

// ---- 3. 릴리즈 커밋 ----
let commit = ''
if (!resume) {
  step(3, '릴리즈 커밋 (HEAD + offidia.html, 브랜치 밖)')
  const env = { GIT_INDEX_FILE: path.join(tmp, 'index') }
  run('git', ['read-tree', 'HEAD'], { env })
  const blob = git('hash-object', '-w', '--no-filters', built) // 빌드한 바이트 그대로(줄 끝 변환 없이)
  run('git', ['update-index', '--add', '--cacheinfo', `100644,${blob},offidia.html`], { env })
  const tree = run('git', ['write-tree'], { env }).out
  commit = git('commit-tree', tree, '-p', head, '-m', `release: offidia ${tag}`, '-m', '빌드한 offidia.html 을 담은 릴리즈 커밋(tools/release.mjs). 앱의 업데이트가 이 태그의 파일을 받는다.')
  say(`  ${commit.slice(0, 7)} release: offidia ${tag}`)
} else step(3, '릴리즈 커밋: 건너뜀(이미 있다)')

// ---- 릴리즈 노트 ----
function makeNotes() {
  if (opt.notes) return fs.readFileSync(opt.notes, 'utf8')
  // 지난 릴리즈: 이 버전보다 낮은 v태그 중 가장 높은 것. 릴리즈 커밋은 브랜치 밖이라 HEAD 의 조상이 아니면 그 부모(소스 커밋)부터 센다
  const tags = git('tag', '-l', 'v*').split('\n').map((t) => t.trim()).filter((t) => SEMVER.test(t) && verCmp(t, tag) < 0).sort(verCmp)
  const prev = tags[tags.length - 1]
  const lines = [] // 릴리즈 제목(offidia <버전>)과 앱 대화상자 제목이 이미 버전을 보인다
  if (!prev) return '첫 릴리즈입니다. 내려받은 offidia.html 을 Chrome · Edge 로 열어 쓰세요.\n'
  const base = run('git', ['merge-base', '--is-ancestor', prev, 'HEAD'], { allowFail: true }).ok ? prev : `${prev}^`
  const groups = { feat: [], fix: [], other: [] }
  for (const s of git('log', '--no-merges', '--format=%s', `${base}..HEAD`).split('\n').filter(Boolean)) {
    if (/^release:/i.test(s)) continue
    const m = /^(\w+)(?:\([^)]*\))?!?:\s*(.+)$/.exec(s)
    const kind = m && (m[1] === 'feat' || m[1] === 'fix') ? m[1] : 'other'
    groups[kind].push('- ' + (m ? m[2] : s))
  }
  for (const [k, title] of [['feat', '새 기능'], ['fix', '고친 점'], ['other', '그 밖']]) if (groups[k].length) lines.push(`### ${title}`, ...groups[k], '')
  if (!lines.length) lines.push(`${prev} 뒤로 바뀐 커밋이 없습니다.`)
  return lines.join('\n').trimEnd() + '\n'
}
const notes = makeNotes()
const notesFile = path.join(tmp, 'notes.md')
fs.writeFileSync(notesFile, notes)

if (opt.dryRun) {
  say('\n--- 릴리즈 노트 ---\n' + notes + '-------------------')
  say(`\n연습 끝: 태그(${tag}) · 푸시(${remote}) · 릴리즈(gh release create)는 하지 않았습니다.`)
  if (commit) say(`  만든 릴리즈 커밋 ${commit.slice(0, 7)} 은 어디에도 이어지지 않아 git 이 나중에 치웁니다.`)
  process.exit(0)
}

// ---- 4. 태그 · 푸시 ----
step(4, `태그 ${tag} → ${remote}`)
if (resume === 'remote') say('  이미 원격에 있습니다.')
else {
  if (!resume) git('tag', '-a', tag, commit, '-m', `offidia ${version}`)
  const push = run('git', ['push', remote, `refs/tags/${tag}`], { allowFail: true, quiet: false })
  if (!push.ok) die(`태그를 푸시하지 못했습니다. 원격 주소와 권한을 확인한 뒤 다시 실행하면 이어서 합니다(태그는 이 저장소에 남아 있습니다).`)
}

// ---- 5. 릴리즈 ----
step(5, 'GitHub 릴리즈')
const create = run(GH, ['release', 'create', tag, built, '--repo', repo, '--verify-tag', '--title', `offidia ${version}`, '--notes-file', notesFile,
  ...(prerelease ? ['--prerelease'] : [])], { allowFail: true })
if (!create.ok) die(`릴리즈를 만들지 못했습니다: ${create.err}\n  태그는 올라가 있으니 다시 실행하면 릴리즈만 만듭니다.`)
say(`  ${create.out}`)
say(`\n완료: offidia ${version} 을(를) 올렸습니다.${prerelease ? ' (사전 릴리즈: 앱의 업데이트 알림에는 나오지 않는다)' : ''}`)
say(`  앱이 받을 파일: https://raw.githubusercontent.com/${repo}/${tag}/offidia.html`)
