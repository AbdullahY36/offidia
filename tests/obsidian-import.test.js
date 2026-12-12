// 옵시디언 볼트 가져오기: 폴더 선택(webkitRelativePath) · 볼트 zip · 폴더 끌어다 놓기(webkitGetAsEntry).
// 확인하는 것: .obsidian · .trash는 건너뜀, 파일 이름이 제목(첫 줄 제목은 같을 때만 뗀다), 폴더 노트, [[위키링크]](별칭 · 제목 · 이름 찾기 ·
// 프런트매터 aliases · 없는 노트 · 표 안의 \|), 코드 안은 그대로, ==형광펜==, %%주석%% · ^블록id, 콜아웃(종류별 아이콘 · 색, 접힘 표시,
// 제목 없음, 안에 든 콜아웃), 첨부 임베드(그림 너비 · 글 사이의 그림 · PDF · 오디오, 이름으로 찾기, 한 번만 담기), 노트 임베드 → 멘션,
// 캔버스 · Excalidraw는 알림, 쓰지 않은 첨부는 한 줄, 실행 취소 한 번, 볼트가 아닌 Markdown에서는 %% · ^ 를 글로 둔다.
const H = require('./lib/harness'), { ok, eq } = H
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
const b64 = (s) => Buffer.from(s).toString('base64')
const HOME = `---
aliases: [시작, Start]
tags: [a]
---
# Welcome
Intro [[Projects/Alpha|알파 프로젝트]], [[Beta]], [[Missing note]], [[#Section]] and [[Start]].
A ==highlight== and %%hidden comment%% visible end ^abc123
Code \`[[not a link]]\` and \`==not==\`.

> [!warning] 조심
> 첫 줄 **굵게**
> - 목록 하나
> > [!tip]
> > 안쪽 팁

> [!faq]- 접힌 질문
> 답변

> [!info]

> 그냥 인용

Text with image ![[pic.png|120]] inline.
![[pic.png]]
![[doc.pdf]]
![[song.mp3]]
![[Beta]]
![[Projects/Alpha#Goals]]

%%
multi-line comment
%%

\`\`\`js
const a = [[1]] // ==x== %%y%%
\`\`\`

| a | b |
|---|---|
| [[Beta\\|비]] | ![[pic.png]] |

## Section
end`
const VAULT = {
  'Vault/.obsidian/app.json': b64('{"attachmentFolderPath":"attachments"}'),
  'Vault/.obsidian/workspace.json': b64('{}'),
  'Vault/.trash/Old.md': b64('# Old'),
  'Vault/Home.md': b64(HOME),
  'Vault/Beta.md': b64('# Beta\nBeta body links back to [[Start|처음]].'),
  'Vault/Projects/Projects.md': b64('Projects index: [[Alpha]]'),
  'Vault/Projects/Alpha.md': b64('# Different heading\nalpha body\n\n![[attachments/pic.png]]'),
  'Vault/Projects/Sub/Gamma.md': b64('Gamma finds [[Alpha]] by name.'),
  'Vault/Notes/Note C.md': b64('just text'),
  'Vault/attachments/pic.png': PNG,
  'Vault/attachments/doc.pdf': b64('%PDF-1.4\n%%EOF\n'),
  'Vault/attachments/song.mp3': b64('ID3fake'),
  'Vault/attachments/unused.bin': b64('xx'),
  'Vault/Board.canvas': b64('{"nodes":[]}'),
  'Vault/Drawing.excalidraw.md': b64('---\nexcalidraw-plugin: parsed\n---\n# Drawing\n'),
}

;(async () => {
  const T = await H.open({ kind: 'empty+hook', edit: true })
  const { page } = T
  const ev = (s) => page.evaluate((x) => window.__ev(x), s)
  const doc = () => page.evaluate(() => window.offidia.doc())
  // 가져오기 결과 창이 뜨면 "확인"을 눌러 닫는다
  const closer = () => page.evaluate(() => { window.__closer = setInterval(() => { const b = [...document.querySelectorAll('.modal .acts button')].find((x) => x.textContent === '확인'); if (b) b.click() }, 50) })
  await closer()
  const n0 = (await doc()).pages.length

  // ---- 1) 폴더 선택: 파일마다 webkitRelativePath ----
  const r1 = await page.evaluate(async (vault) => {
    const files = Object.entries(vault).map(([path, data]) => {
      const f = new File([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], path.split('/').pop())
      Object.defineProperty(f, 'webkitRelativePath', { value: path })
      return f
    })
    return window.offidia.importFiles(files)
  }, VAULT)
  eq('folder: counts (the chosen folder is a page too)', r1 && [r1.pages, r1.images, r1.files, r1.obsidian], [9, 1, 2, true])
  const sk = (r1 && r1.skipped) || []
  ok(sk.length === 3 && sk.some((s) => /Board\.canvas — 옵시디언 캔버스는/.test(s)) && sk.some((s) => /Drawing\.excalidraw\.md — Excalidraw/.test(s)) &&
    sk.some((s) => /^첨부 1개는 .*unused\.bin$/.test(s)), 'folder: canvas · Excalidraw · unused attachment are reported, .obsidian/.trash silently skipped', sk)
  const d1 = await doc()
  const fresh = d1.pages.slice(n0)
  const P = (t) => fresh.find((p) => p.title === t)
  const vault = P('Vault'), home = P('Home'), beta = P('Beta'), proj = P('Projects'), alpha = P('Alpha'), sub = P('Sub'), gamma = P('Gamma'), notes = P('Notes'), noteC = P('Note C')
  ok(vault && home && beta && proj && alpha && sub && gamma && notes && noteC && !P('Old') && !P('Drawing') && !P('Welcome'), 'folder: titles are file names (no trash)', fresh.map((p) => p.title))
  eq('folder: the chosen folder is the top page; tree below it as on disk (folder note is the folder page)', [vault.parent, home.parent, beta.parent, proj.parent, alpha.parent, sub.parent, gamma.parent, noteC.parent],
    [null, vault.id, vault.id, vault.id, proj.id, proj.id, sub.id, notes.id])
  eq('folder: the top page lists what is in the folder', vault.blocks.filter((b) => b.type === 'page').length, 4)
  const B = home.blocks
  const txt = (b) => (b && b.html) || ''
  eq('title: a first heading that differs from the file name stays as a heading', [B[0].type, B[0].html], ['h1', 'Welcome'])
  const intro = txt(B[1]), [l1, l2, l3] = intro.split('<br>')
  const ment = (id) => `data-page="${id}"`
  ok(intro.split('<br>').length === 3, 'vault: lines without a blank line between are line breaks in one paragraph', intro)
  ok(l1.includes(ment(alpha.id)) && intro.includes(ment(beta.id)) && intro.includes('Missing note') && !intro.includes('Missing note</a>') &&
    intro.includes('Section') && (l1.match(new RegExp(ment(home.id), 'g')) || []).length === 1 && !l1.includes('[['), 'wikilinks: alias · name · missing → text · heading → text · frontmatter alias', l1)
  eq('highlight, comment and block id', l2, 'A <mark>highlight</mark> and visible end')
  ok(l3.includes('<code>[[not a link]]</code>') && l3.includes('<code>==not==</code>'), 'inline code is left alone', l3)
  const call = B.findIndex((b) => b.type === 'callout')
  const c1 = B[call]
  eq('callout: icon · color · title', [c1.icon, c1.color, c1.html], ['icon:triangle-exclamation-point:orange', 'orange_bg', '<b>조심</b>'])
  eq('callout: body is indented under it (nested callout without a title takes its first line)', B.slice(call + 1, call + 4).map((b) => [b.type, b.indent || 0, b.html, b.icon || '']),
    [['p', 1, '첫 줄 <b>굵게</b>', ''], ['bullet', 1, '목록 하나', ''], ['callout', 1, '안쪽 팁', 'icon:flame:green']])
  const c2 = B[call + 4], c3 = B[call + 6]
  eq('callout: folded marker, alias type, empty body', [c2.type, c2.icon, c2.html, B[call + 5].html, B[call + 5].indent, c3.type, c3.icon, c3.html],
    ['callout', 'icon:circle-question-mark:yellow', '<b>접힌 질문</b>', '답변', 1, 'callout', 'icon:info:blue', 'Info'])
  eq('plain quote stays a quote', [B[call + 7].type, B[call + 7].html], ['quote', '그냥 인용'])
  const rest = B.slice(call + 8)
  eq('embeds: inline image is split out, width, pdf, audio, note embeds → mentions', rest.slice(0, 9).map((b) => b.type), ['p', 'image', 'p', 'image', 'pdf', 'audio', 'p', 'p', 'code'])
  const img = rest[1], img2 = rest[3], pdf = rest[4], mp3 = rest[5]
  ok(txt(rest[0]) === 'Text with image' && txt(rest[2]) === 'inline.' && img.width === 120 && !img2.width && img.src === img2.src && /^asset:img-/.test(img.src) &&
    alpha.blocks.some((b) => b.type === 'image' && b.src === img.src), 'embeds: one image asset, found by name and by path', [rest[0], rest[2], img, img2])
  ok(/^asset:file-/.test(pdf.src) && pdf.name === 'doc.pdf' && pdf.size === 15 && /^asset:file-/.test(mp3.src) && mp3.name === 'song.mp3' &&
    /^data:application\/pdf;base64,/.test(d1.assets[pdf.src.slice(6)]) && /^data:audio\/mpeg;base64,/.test(d1.assets[mp3.src.slice(6)]), 'embeds: pdf · audio become file assets', [pdf, mp3])
  ok(txt(rest[6]).includes(ment(beta.id)) && txt(rest[7]).includes(ment(alpha.id)), 'embeds: ![[note]] and ![[note#heading]] → mention lines', [rest[6], rest[7]])
  ok(!B.some((b) => /multi-line comment/.test(b.html || '')), 'multi-line comment is dropped')
  eq('code block is kept verbatim', rest[8].text, 'const a = [[1]] // ==x== %%y%%')
  const table = B.find((b) => b.type === 'table')
  ok(table && table.rows[1][0].includes(ment(beta.id)) && table.rows[1][1] === 'pic.png', 'table: [[Beta\\|비]] in a cell → mention', table && table.rows)
  ok(B.some((b) => b.type === 'h2' && b.html === 'Section'), 'later headings stay')
  ok(txt(beta.blocks[0]).includes(ment(home.id)) && beta.blocks[0].html.startsWith('Beta body') && !beta.blocks.some((b) => b.type === 'h1'), 'same-name first heading is dropped; alias link with label', beta.blocks)
  ok(proj.blocks.some((b) => (b.type === 'page' && b.page === alpha.id) || (b.html || '').includes(ment(alpha.id))) && txt(gamma.blocks[0]).includes(ment(alpha.id)), 'folder note body; link found by name from another folder', [proj.blocks, gamma.blocks])
  eq('folder note: the first heading that differs from the name is kept', [alpha.blocks[0].type, alpha.blocks[0].html], ['h1', 'Different heading'])

  // 화면: 콜아웃 아이콘이 선 아이콘으로 그려진다
  await page.evaluate((id) => { location.hash = '#p/' + id }, home.id)
  await page.waitForTimeout(300)
  ok(await page.evaluate(() => document.querySelectorAll('.blk .c-icon .pgi').length >= 3), 'callout icons render as line icons')

  // 실행 취소 한 번
  await page.evaluate(() => document.activeElement && document.activeElement.blur())
  await page.keyboard.press('Control+z'); await page.waitForTimeout(250)
  eq('one undo removes the whole vault', (await doc()).pages.length, n0)

  // ---- 2) 볼트 zip: 같은 결과 ----
  const r2 = await page.evaluate(async (vault) => {
    const blob = await window.offidia.zip(Object.entries(vault).map(([name, data]) => ({ name, data: Uint8Array.from(atob(data), (c) => c.charCodeAt(0)) })))
    return window.offidia.importFiles([new File([blob], 'Vault.zip')])
  }, VAULT)
  eq('zip: same counts (the folder wrapping a zip is skipped)', r2 && [r2.pages, r2.images, r2.files, r2.obsidian, r2.skipped.length], [8, 1, 2, true, 3])
  await page.keyboard.press('Control+z'); await page.waitForTimeout(250)

  // ---- 3) 폴더 끌어다 놓기: webkitGetAsEntry로 받은 디렉터리 항목(가짜) ----
  const r3 = await page.evaluate(async (vault) => {
    const root = { name: 'Vault', isDirectory: true, isFile: false, kids: new Map() }
    let opened = []
    for (const [path, data] of Object.entries(vault)) {
      const segs = path.split('/').slice(1)
      let dir = root
      for (const s of segs.slice(0, -1)) {
        if (!dir.kids.has(s)) dir.kids.set(s, { name: s, isDirectory: true, isFile: false, kids: new Map() })
        dir = dir.kids.get(s)
      }
      const name = segs[segs.length - 1]
      dir.kids.set(name, { name, isDirectory: false, isFile: true, file: (okf) => okf(new File([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], name)) })
    }
    const wire = (d) => {
      d.createReader = () => {
        opened.push(d.name)
        const list = [...d.kids.values()]
        let i = 0
        return { readEntries: (okf) => { const part = list.slice(i, i + 2); i += 2; setTimeout(() => okf(part)) } } // 조금씩 나눠 준다
      }
      for (const k of d.kids.values()) if (k.isDirectory) wire(k)
    }
    wire(root)
    const before = window.offidia.doc().pages.length
    const handled = window.__ev('importDrop')({ dataTransfer: { files: [], items: [{ kind: 'file', webkitGetAsEntry: () => root }] } })
    for (let t = 0; t < 100 && window.offidia.doc().pages.length === before; t++) await new Promise((r) => setTimeout(r, 50))
    await new Promise((r) => setTimeout(r, 200))
    const d = window.offidia.doc()
    return { handled, added: d.pages.length - before, opened, files: Object.keys(d.assets).filter((k) => k.startsWith('file-')).length }
  }, VAULT)
  ok(r3.handled === true && r3.added === 9 && !r3.opened.includes('.obsidian') && !r3.opened.includes('.trash') && r3.files === 2, 'drop folder: imports the vault without opening dot folders', r3)
  const d3 = await doc()
  const h3 = d3.pages.slice(-9).find((p) => p.title === 'Home'), v3 = d3.pages.slice(-9).find((p) => p.title === 'Vault')
  ok(v3 && v3.parent === null && h3 && h3.parent === v3.id, 'drop folder: the dropped folder is the top page', [v3, h3 && h3.parent])
  ok(h3 && !h3.blocks.some((b) => /\^abc|hidden/.test(b.html || '')) && h3.blocks[0].html === 'Welcome', 'drop folder: read as a vault (.obsidian seen while walking)', h3 && h3.blocks.slice(0, 3))

  // ---- 4) 볼트가 아닌 Markdown: %% · ^ 는 글 그대로, 위키링크 · 콜아웃은 읽는다 ----
  eq('plain markdown keeps %% and ^', await ev(`obsidianPre('a 50%% b %% c\\nE = mc ^2', false)`), 'a 50%% b %% c\nE = mc ^2')
  eq('vault markdown drops them', await ev(`obsidianPre('a %%x%% b ^blk1', true)`), 'a b')
  const r4 = await page.evaluate(async () => window.offidia.importFiles([new File(['# Plain\n\nsee [[Other]]\n\n> [!note] 메모\n> 본문\n'], 'Plain.md'), new File(['hi'], 'Other.md')]))
  const d4 = await doc(), plain = d4.pages.find((p) => p.title === 'Plain'), other = d4.pages.find((p) => p.title === 'Other')
  ok(r4 && !r4.obsidian && plain && other && plain.blocks[0].html.includes(`data-page="${other.id}"`) && plain.blocks[1].type === 'callout' && plain.blocks[1].icon === 'icon:pencil:blue',
    'plain markdown: wikilink and callout still work', plain && plain.blocks)

  // ---- 5) 가져오기 창: 폴더 선택 단추 · 안내 ----
  await page.evaluate(() => clearInterval(window.__closer))
  await ev('openImportDialog()')
  await page.waitForSelector('.modal .acts')
  ok(await page.evaluate(() => [...document.querySelectorAll('.modal .acts button')].some((b) => b.textContent === '폴더 선택…') && /옵시디언 볼트/.test(document.querySelector('.modal').textContent)), 'dialog: folder button and Obsidian line')
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('.modal .acts button:has-text("폴더 선택…")')])
  ok(await chooser.element().evaluate((el) => el.hasAttribute('webkitdirectory') && el.webkitdirectory), 'dialog: folder picker opens a directory chooser')

  ok(!T.errs.length, 'no console errors', T.errs.slice(0, 5))
  await T.browser.close(); process.exit(H.fails() ? 1 : 0)
})().catch(async (e) => { console.log('FAIL exception: ' + (e && e.stack || e)); await H.closeAll(); process.exit(1) })
