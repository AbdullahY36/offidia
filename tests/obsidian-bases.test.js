// 옵시디언 베이스(.base) → offidia 데이터베이스.
// 확인하는 것: YAML · 식 읽기, 같은 노트를 고르는 베이스들은 데이터베이스 하나(행 = 고른 노트, 원래 폴더에서는 빠지고 빈 폴더는 없어짐),
// 주 베이스의 보기(열 순서 · 숨김 · 정렬 · 그룹 · 보기 필터), 다른 베이스 · 임베드 · ```base 블록은 링크된 보기(그 베이스의 필터: 선택 · 태그 · 폴더),
// 속성 유형(types.json · 값으로 짐작 · 묶어 보면 선택), 시각으로만 고르는 베이스와 this를 쓰는 베이스는 노트를 옮기지 않음, 읽지 못한 베이스는 알림,
// 화면에 그려짐, 실행 취소 한 번.
const H = require('./lib/harness'), { ok, eq } = H
const b64 = (s) => Buffer.from(s).toString('base64')
const task = (status, due, pri, done, tags, body = '') => `---\nstatus: ${status}\ndue: ${due}\npriority: ${pri}\ndone: ${done}\ntags: [${tags.join(', ')}]\n---\n${body}\n`
const TASKS_BASE = `# 할 일 전부
filters:
  and:
    - file.inFolder("Tasks")
properties:
  note.status:
    displayName: 상태
views:
  - type: table
    name: All
    order:
      - file.name
      - status
      - due
      - priority
    sort:
      - property: due
        direction: ASC
    columnSize:
      note.status: 140
  - type: table
    name: Board
    groupBy:
      property: note.status
      direction: DESC
  - type: cards
    name: Open
    filters:
      and:
        - 'status != "done"'
        - due < today()
`
const VAULT = {
  'BV/.obsidian/app.json': b64('{}'),
  'BV/.obsidian/types.json': b64(JSON.stringify({ types: { due: 'date', priority: 'number', done: 'checkbox' } })),
  'BV/Tasks/Write report.md': b64(task('doing', '2026-12-01', 2, false, ['work'], 'Report body #urgent see [[Home]]')),
  'BV/Tasks/Fix bug.md': b64(task('todo', '2026-12-20', 1, false, ['work', 'dev'])),
  'BV/Tasks/Archive/Old task.md': b64(task('done', '2026-11-01', 3, true, ['work'])),
  'BV/People/Ann.md': b64('---\nrole: dev\nage: 30\nmanager: "[[Bob]]"\n---\nAnn body'),
  'BV/People/Bob.md': b64('---\nrole: pm\nage: 40\n---\nBob body'),
  'BV/Ideas.md': b64('Just an idea'),
  'BV/Tasks.base': b64(TASKS_BASE),
  'BV/Bases/Active.base': b64('filters:\n  and:\n    - file.inFolder("Tasks")\n    - status == "doing"\nviews:\n  - type: table\n    name: Doing\n'),
  'BV/Bases/Archive.base': b64("filters: file.inFolder('Tasks/Archive')\nviews:\n  - type: list\n    name: Archived\n"),
  'BV/Bases/Work.base': b64('filters:\n  or:\n    - file.hasTag("dev")\nviews:\n  - type: table\n    name: Dev work\n'),
  'BV/Bases/People.base': b64('filters:\n  and:\n    - file.inFolder("People")\nviews:\n  - type: table\n    name: Everyone\n    order: [file.name, role, age]\n'),
  'BV/Recent.base': b64('filters:\n  and:\n    - file.mtime > now() - "1 week"\nviews:\n  - type: table\n    name: Recent\n'),
  'BV/Bad.base': b64('filters: status == \nviews:\n  - type: table\n'),
  'BV/Home.md': b64('# Home\nTop\n\n![[Tasks.base#Open]]\n\n```base\nfilters: \'role == "dev"\'\nviews:\n  - type: table\n    name: Devs\n```\n\nBacklinks:\n\n```base\nfilters: file.hasLink(this.file)\nviews:\n  - type: list\n    name: Links here\n```\n'),
}

;(async () => {
  const T = await H.open({ kind: 'empty+hook', edit: true })
  const { page } = T
  const ev = (s) => page.evaluate((x) => window.__ev(x), s)
  const doc = () => page.evaluate(() => window.offidia.doc())

  // ---- 읽기: YAML · 식 ----
  const y = await ev(`obsYaml(${JSON.stringify(TASKS_BASE)})`)
  eq('yaml: nested maps · lists · quoted strings · comments', [y.filters.and, y.properties['note.status'].displayName, y.views.length, y.views[0].order, y.views[0].sort, y.views[1].groupBy, y.views[2].filters.and],
    [['file.inFolder("Tasks")'], '상태', 3, ['file.name', 'status', 'due', 'priority'], [{ property: 'due', direction: 'ASC' }], { property: 'note.status', direction: 'DESC' }, ['status != "done"', 'due < today()']])
  eq('yaml: flow lists · maps, block text, scalars', await ev(`obsYaml("a: [1, 'x, y', \\"q\\"]\\nb: {k: v, n: 2}\\nc: |\\n  line1\\n  line2\\nd: true\\ne: ~\\nf: 2026-01-02\\n- bad")`),
    { a: [1, 'x, y', 'q'], b: { k: 'v', n: 2 }, c: 'line1\nline2', d: true, e: null, f: '2026-01-02' })
  const evalOn = (expr, props, extra = '') => ev(`(() => { const me = { name: 'A.md', basename: 'A', path: 'P/Q/A.md', folder: 'P/Q', ext: 'md', props: ${JSON.stringify(props)}, tags: ['proj/alpha', 'x'], links: ['home'] ${extra} }
    return obsEval(obsParse(${JSON.stringify(expr)}), { me, self: { ...me, basename: 'Home', props: { owner: 'kim' } }, base: { formulas: { twice: 'n * 2' } } }) })()`)
  eq('expr: comparisons · logic · methods · file functions · this · formula', await Promise.all([
    evalOn('status == "done" && n >= 3', { status: 'done', n: 3 }),
    evalOn('!(status == "done") || list.contains("b")', { status: 'x', list: ['a', 'b'] }),
    evalOn('file.inFolder("P") && file.hasTag("proj") && !file.hasTag("pro")', {}),
    evalOn('file.hasLink(this.file) && owner == this.owner', { owner: 'kim' }),
    evalOn('formula.twice > 5 && date(due) < date("2027-01-01") && due + "1 day" > date("2026-12-31")', { n: 3, due: '2026-12-31' }),
    evalOn('related.contains("B") && name.lower().startsWith("ab")', { related: ['[[B|bee]]'], name: 'ABC' }),
  ]), [true, true, true, true, true, true])
  eq('expr: file times cannot be known', await ev('(() => { try { obsEval(obsParse("file.mtime > now()"), { me: { props: {} } }); return "no" } catch (e) { return e.obs ? "unsupported" : String(e) } })()'), 'unsupported')

  // ---- 가져오기 ----
  await page.evaluate(() => { window.__closer = setInterval(() => { const b = [...document.querySelectorAll('.modal .acts button')].find((x) => x.textContent === '확인'); if (b) b.click() }, 50) })
  const n0 = (await doc()).pages.length
  const r = await page.evaluate(async (vault) => {
    const files = Object.entries(vault).map(([path, data]) => {
      const f = new File([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], path.split('/').pop())
      Object.defineProperty(f, 'webkitRelativePath', { value: path })
      return f
    })
    return window.offidia.importFiles(files)
  }, VAULT)
  eq('import: counts (two databases, five rows; rows are not pages)', r && [r.databases, r.rows, r.pages, r.obsidian], [2, 5, 9, true])
  const sk = (r && r.skipped) || []
  ok(sk.some((s) => /Bad\.base — 옵시디언 베이스를 옮기지 못했습니다: 필터 식을 읽지 못했습니다/.test(s)), 'skipped: unreadable base', sk)
  ok(sk.some((s) => /베이스 “Recent”는 파일 시각처럼/.test(s)) && !sk.some((s) => /베이스 “(Tasks|Active|Archive|Work|People)”/.test(s)), 'skipped: time-only base reported, fully translated bases are not', sk)
  const d = await doc(), fresh = d.pages.slice(n0)
  const P = (t) => fresh.filter((p) => p.title === t)
  const tasks = P('Tasks')[0], people = P('People')[0]
  eq('databases: one per group of bases, titled after the main base (the folders they emptied are gone)', [P('Tasks').length, !!(tasks && tasks.db), P('People').length, !!(people && people.db), P('Archive').length],
    [1, true, 1, true, 1])
  const bases = P('Bases')[0], home = P('Home')[0], bv = P('BV')[0]
  eq('placement: the main base file becomes the database page (paths stay vault-relative under the chosen folder page)', [bv.parent, tasks.parent, people.parent], [null, bv.id, bases.id])
  const rows = fresh.filter((p) => p.parent === tasks.id), prow = fresh.filter((p) => p.parent === people.id)
  eq('rows: the notes the bases pick move in (body kept)', [rows.map((p) => p.title).sort(), prow.map((p) => p.title).sort(), P('Ann')[0].blocks[0].html], [['Fix bug', 'Old task', 'Write report'], ['Ann', 'Bob'], 'Ann body'])

  // 속성
  const props = Object.fromEntries(tasks.db.props.map((p) => [p.name, p]))
  eq('props: names · types (types.json, display name, grouped text → select, tags, folder for folder filters)', tasks.db.props.map((p) => [p.name, p.type]),
    [['이름', 'title'], ['상태', 'select'], ['due', 'date'], ['priority', 'number'], ['done', 'checkbox'], ['tags', 'multi_select'], ['폴더', 'text']])
  const opt = (p, id) => (p.options.find((o) => o.id === id) || {}).name
  const wr = rows.find((p) => p.title === 'Write report'), ot = rows.find((p) => p.title === 'Old task')
  eq('props: row values', [opt(props['상태'], wr.props[props['상태'].id]), wr.props[props.due.id], wr.props[props.priority.id], wr.props[props.done.id], wr.props[props.tags.id].map((x) => opt(props.tags, x)), ot.props[props.done.id], ot.props[props['폴더'].id]],
    ['doing', '2026-12-01', 2, undefined, ['work', 'urgent'], true, 'Tasks/Archive'])
  const pp = Object.fromEntries(people.db.props.map((p) => [p.name, p]))
  eq('props: guessed from values, wikilink value → its name', [pp.role.type, pp.age.type, pp.manager.type, P('Ann')[0].props[pp.manager.id], P('Bob')[0].props[pp.age.id]], ['text', 'number', 'text', 'Bob', 40])

  // 주 베이스의 보기
  const V = Object.fromEntries(tasks.db.views.map((v) => [v.name, v]))
  eq('views: names and types', tasks.db.views.map((v) => [v.name, v.type]), [['All', 'table'], ['Board', 'table'], ['Open', 'gallery']])
  eq('views: columns · hidden · sort · width', [V.All.order, V.All.hidden.length, V.All.sorts, V.All.widths[props['상태'].id]],
    [['title', props['상태'].id, props.due.id, props.priority.id], 3, [{ prop: props.due.id, desc: false }], 140])
  eq('views: group (folder column hidden when the view shows all)', [V.Board.group, V.Board.groupCfg && V.Board.groupCfg.sort, V.Board.hidden], [props['상태'].id, 'desc', [props['폴더'].id]])
  const doneId = props['상태'].options.find((o) => o.name === 'done').id
  eq('views: base filter that holds for every row is dropped, view filter translated (relative date stays relative)', V.Open.filters,
    [{ prop: props['상태'].id, op: 'is_not', value: doneId }, { prop: props.due.id, op: 'before', value: 'today' }])
  eq('views: main base filter (all rows) adds nothing', [V.All.filters, V.Board.filters], [[], []])

  // 다른 베이스 → 링크된 보기
  const linked = (t) => { const pg = P(t)[0]; return pg && pg.blocks.find((b) => b.type === 'database') }
  const act = linked('Active'), arc = linked('Archive'), work = linked('Work')
  const doingId = props['상태'].options.find((o) => o.name === 'doing').id, devId = props.tags.options.find((o) => o.name === 'dev').id
  ok(act && arc && work && [act, arc, work].every((b) => b.db === tasks.id), 'linked: other bases on the same notes become linked views of the database', [act, arc, work])
  eq('linked: their own filters (select · folder · tag)', [act.views.map((v) => [v.name, v.type, v.filters]), arc.views[0].type, arc.views[0].filterOp, arc.views[0].filters.map((f) => [f.op, f.value]), work.views[0].filters],
    [[['Doing', 'table', [{ prop: props['상태'].id, op: 'is', value: doingId }]]], 'list', 'or', [['is', 'Tasks/Archive'], ['starts', 'Tasks/Archive/']], [{ prop: props.tags.id, op: 'has', value: devId }]])
  ok(bases.blocks.filter((b) => b.type === 'page').length === 4, 'folder page lists the base pages and the database', bases.blocks)

  // 노트 안: 임베드 · ```base
  const hb = home.blocks.filter((b) => b.type === 'database')
  eq('embed: ![[Tasks.base#Open]] → linked view with that view first', hb[0] && [hb[0].db, hb[0].views.map((v) => v.name)], [tasks.id, ['Open', 'All', 'Board']])
  eq('code block base on notes of another base → linked view of that database', hb[1] && [hb[1].db, hb[1].views[0].name, hb[1].views[0].filters], [people.id, 'Devs', [{ prop: pp.role.id, op: 'is', value: 'dev' }]])
  const bl = home.blocks.findIndex((b) => /Links here|가져올 때의 결과/.test(b.html || ''))
  ok(bl >= 0 && home.blocks[bl + 1].type === 'bullet' && home.blocks[bl + 1].html.includes(`data-page="${wr.id}"`), 'this-based base (backlinks) → list of the notes it picked at import', home.blocks)
  eq('home keeps its own text in order', home.blocks.filter((b) => b.type === 'p' && !b.html.includes('data-page')).slice(0, 2).map((b) => b.html), ['Top', 'Backlinks:'])
  const rec = P('Recent')[0]
  ok(rec && rec.blocks.length === 1 && /파일 시각처럼/.test(rec.blocks[0].html), 'time-only base: notes are not moved, explained on its page', rec && rec.blocks)
  ok(P('Ideas')[0].parent === bv.id && !P('Ideas')[0].props, 'notes no base picks stay where they were')

  // 화면
  await page.evaluate((id) => { location.hash = '#p/' + id }, P('Active')[0].id)
  await page.waitForTimeout(400)
  eq('render: linked view shows only its rows', await page.evaluate(() => [...document.querySelectorAll('.db .db-tr[data-row] .db-td.title')].map((x) => x.textContent.replace('열기', '').trim())), ['Write report'])
  await page.evaluate((id) => { location.hash = '#p/' + id }, tasks.id)
  await page.waitForTimeout(400)
  eq('render: database page shows all rows sorted by due', await page.evaluate(() => [...document.querySelectorAll('.db .db-tr[data-row] .db-td.title')].map((x) => x.textContent.replace('열기', '').trim())), ['Old task', 'Write report', 'Fix bug'])

  // 실행 취소 한 번
  await page.evaluate(() => document.activeElement && document.activeElement.blur())
  await page.keyboard.press('Control+z'); await page.waitForTimeout(250)
  eq('undo: one step removes it all', (await doc()).pages.length, n0)

  ok(!T.errs.length, 'no console errors', T.errs.slice(0, 5))
  await T.browser.close(); process.exit(H.fails() ? 1 : 0)
})().catch(async (e) => { console.log('FAIL exception: ' + (e && e.stack || e)); await H.closeAll(); process.exit(1) })
