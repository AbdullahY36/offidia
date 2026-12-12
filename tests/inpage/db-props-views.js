(async () => {
  const E = window.__ev
  const out = []
  const ok = (name, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); out.push((g === w ? 'ok   ' : 'FAIL ') + name + (g === w ? '' : ` got ${g} want ${w}`)) }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => Array.from(r.querySelectorAll(s))
  const click = (el) => { if (!el) throw new Error('no element to click'); el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })); el.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, button: 0 })); el.click() }
  const setSel = (sel, v) => { sel.value = v; sel.dispatchEvent(new Event('change', { bubbles: true })) }
  const setInp = (inp, v) => { inp.focus(); inp.value = v; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })) }
  const D = () => window.offidia.doc(), pg = (id) => D().pages.find((p) => p.id === id)
  const prop = (id) => pg('T').db.props.find((p) => p.id === id)
  const T = () => $('.db[data-db="T"]')
  const doc = { format: 'offidia/notes', version: 1, title: 't', home: 'h', pages: [
    { id: 'h', title: 'home', blocks: [{ id: 'b1', type: 'database', db: 'T' }] },
    { id: 'x', title: '그냥 페이지', blocks: [{ id: 'xb', type: 'p', html: 'hi' }] },
    { id: 'T', title: '작업', parent: 'h', blocks: [], db: { props: [
      { id: 'title', name: '이름', type: 'title' },
      { id: 'st', name: '상태', type: 'status', options: [{ id: 'o1', name: '시작 전', group: 'todo' }, { id: 'o2', name: '진행', group: 'doing', color: 'blue' }, { id: 'o3', name: '검토', group: 'doing' }, { id: 'o4', name: '완료', group: 'done', color: 'green' }, { id: 'o5', name: '보류', group: 'todo' }] },
      { id: 'n', name: '가격', type: 'number' },
      { id: 'd', name: '기간', type: 'date' },
      { id: 'tg', name: '태그', type: 'multi_select', options: [{ id: 't1', name: 'A' }, { id: 't2', name: 'B' }] },
      { id: 'fN', name: '두배', type: 'formula', expr: 'prop("가격") * 2', format: 'comma' },
      { id: 'fD', name: '마감', type: 'formula', expr: 'dateAdd(dateEnd(prop("기간")), 1, "days")' },
      { id: 'fB', name: '비쌈', type: 'formula', expr: '가격 >= 100' },
      { id: 'fT', name: '글', type: 'formula', expr: 'upper(replace(lower(prop("이름")), "a", "b")) + "-" + round(prop("가격") / 3, 1)' },
      { id: 'rel', name: '선행', type: 'relation', db: 'T' },
      { id: 'ru', name: '선행 합', type: 'rollup', rel: 'rel', target: 'n', calc: 'sum' },
      { id: 'uid', name: '번호', type: 'unique_id', prefix: 'T', next: 1 },
      { id: 'fl', name: '첨부', type: 'files' },
      { id: 'bt', name: '올리기', type: 'button', label: '+1', action: { kind: 'set', sets: [{ prop: 'n', value: '+1' }, { prop: 'd', value: 'today' }, { prop: 'tg', value: 't2' }, { prop: 'st', value: 'o4' }] } },
    ], views: [{ id: 'v1', type: 'table' }, { id: 'v2', type: 'board', group: 'st', byGroup: true }, { id: 'v3', type: 'list' }, { id: 'v4', type: 'gallery', cover: 'fl' }, { id: 'v5', type: 'calendar', date: 'd' }] } },
    { id: 'r1', title: 'Banana', parent: 'T', blocks: [], props: { st: 'o1', n: 10, d: '2026-12-01/2026-12-05', tg: ['t1'], fl: [{ name: 'pic.png', src: 'https://example.invalid/pic.png' }, { name: 'a.pdf', src: 'docs/a.pdf' }] } },
    { id: 'r2', title: 'apple', parent: 'T', blocks: [], props: { st: 'o4', n: 300, d: '2026-12-10', rel: ['r1', 'r3'] } },
    { id: 'r3', title: 'cherry', parent: 'T', blocks: [], props: { st: 'o3', n: 100, d: '2026-11-28T09:00/2026-12-02T18:00', rel: ['r1'] } },
    { id: 'r4', title: 'date', parent: 'T', blocks: [], props: { st: 'o5' } },
  ] }
  try {
    ok('loadDoc', window.offidia.loadDoc(doc), true)
    E('setMode("edit"); go("h")'); await sleep(80)
    ok('ids on load', ['r1', 'r2', 'r3', 'r4'].map((r) => pg(r).props.uid), [1, 2, 3, 4])
    ok('next after load', prop('uid').next, 5)
    const rows = (view) => E(`viewRows(dbPageOf('T'), ${JSON.stringify({ sorts: [], filters: [], ...view })}).map((r) => r.id).join(',')`)
    // ---- 결과 유형
    ok('effType', E(`['fN','fD','fB','fT','ru','uid'].map((id) => effType(propById(dbPageOf('T'), id))).join(',')`), 'number,date,checkbox,text,number,unique_id')
    ok('opKind', E(`['fN','fD','fB','fT','ru','uid','rel','fl'].map((id) => opKind(propById(dbPageOf('T'), id))).join(',')`), 'number,date,checkbox,text,number,text,text,text')
    ok('fT text', E(`valText(pageById('r1'), propById(dbPageOf('T'), 'fT'))`), 'BBNANA-3.3')
    ok('fN fmt', E(`valText(pageById('r2'), propById(dbPageOf('T'), 'fN'))`), '600')
    ok('fD', E(`propVal(pageById('r3'), propById(dbPageOf('T'), 'fD'))`), '2026-12-03T18:00')
    ok('ru', E(`['r1','r2','r3','r4'].map((r) => propVal(pageById(r), propById(dbPageOf('T'), 'ru')))`), [null, 110, 10, null])
    // ---- 정렬
    ok('sort fN desc', rows({ sorts: [{ prop: 'fN', desc: true }] }), 'r2,r3,r1,r4')
    ok('sort fD asc', rows({ sorts: [{ prop: 'fD', desc: false }] }), 'r3,r1,r2,r4')
    ok('sort fB desc', rows({ sorts: [{ prop: 'fB', desc: true }] }), 'r2,r3,r1,r4')
    ok('sort fT', rows({ sorts: [{ prop: 'fT', desc: false }] }), 'r1,r2,r3,r4')
    ok('sort uid desc', rows({ sorts: [{ prop: 'uid', desc: true }] }), 'r4,r3,r2,r1')
    ok('sort date range', rows({ sorts: [{ prop: 'd', desc: false }] }), 'r3,r1,r2,r4')
    ok('sort status (그룹 → 옵션 순)', rows({ sorts: [{ prop: 'st', desc: false }] }), 'r1,r4,r3,r2')
    ok('sort ru', rows({ sorts: [{ prop: 'ru', desc: true }] }), 'r2,r3,r1,r4')
    ok('sort rel(글)', rows({ sorts: [{ prop: 'rel', desc: false }] }), 'r3,r2,r1,r4')
    // ---- 필터
    ok('filter fN > 150', rows({ filters: [{ prop: 'fN', op: 'gt', value: 150 }] }), 'r2,r3')
    ok('filter fB checked', rows({ filters: [{ prop: 'fB', op: 'checked' }] }), 'r2,r3')
    ok('filter fB unchecked', rows({ filters: [{ prop: 'fB', op: 'unchecked' }] }), 'r1,r4')
    ok('filter fD before', rows({ filters: [{ prop: 'fD', op: 'before', value: '2026-12-05' }] }), 'r3')
    ok('filter fD empty', rows({ filters: [{ prop: 'fD', op: 'empty' }] }), 'r4')
    ok('filter fT contains', rows({ filters: [{ prop: 'fT', op: 'contains', value: 'bpp' }] }), 'r2')
    ok('filter range is (기간 안의 날)', rows({ filters: [{ prop: 'd', op: 'is', value: '2026-12-02' }] }), 'r1,r3')
    ok('filter range after', rows({ filters: [{ prop: 'd', op: 'after', value: '2026-12-04' }] }), 'r1,r2')
    ok('filter range before', rows({ filters: [{ prop: 'd', op: 'before', value: '2026-12-01' }] }), 'r3')
    ok('filter group doing', rows({ filters: [{ prop: 'st', op: 'is', value: 'g:doing' }] }), 'r3')
    ok('filter group not todo', rows({ filters: [{ prop: 'st', op: 'is_not', value: 'g:todo' }] }), 'r2,r3')
    ok('filter rel contains', rows({ filters: [{ prop: 'rel', op: 'contains', value: 'cher' }] }), 'r2')
    ok('filter rel empty', rows({ filters: [{ prop: 'rel', op: 'empty' }] }), 'r1,r4')
    ok('filter ru >= 100', rows({ filters: [{ prop: 'ru', op: 'ge', value: 100 }] }), 'r2')
    ok('filter uid contains', rows({ filters: [{ prop: 'uid', op: 'contains', value: 'T-3' }] }), 'r3')
    ok('filter files not_empty', rows({ filters: [{ prop: 'fl', op: 'not_empty' }] }), 'r1')
    ok('search finds formula text', E(`viewRows(dbPageOf('T'), activeView(dbPageOf('T')), 'bpple').map((r) => r.id).join(',')`), 'r2')
    // ---- 필터 UI: 수식(숫자) 속성의 연산 목록
    E(`commit(() => { viewOf('T', 'v1').filters.push({ prop: 'fN', op: 'gt', value: 150 }) })`); await sleep(30)
    click($('.db-filter-rules .db-chip', T())); await sleep(30)
    ok('filter ui ops for number formula', $$('.dbpop .fcond select')[1] && $$('option', $$('.dbpop .fcond select')[1]).map((o) => o.value).join(','), 'eq,ne,gt,lt,ge,le,empty,not_empty')
    ok('filter chip', $('.db-filter-rules .db-chip', T()).textContent, '두배: > 150')
    ok('table rows filtered', $$('.db-tr[data-row]', T()).map((t) => t.dataset.row).join(','), 'r2,r3')
    setSel($$('.dbpop .fcond select')[0], 'fB'); await sleep(30)
    ok('filter ui → checkbox formula', [$$('option', $$('.dbpop .fcond select')[1]).map((o) => o.value).join(','), $$('.db-tr[data-row]', T()).length], ['checked,unchecked', 2])
    E('closePop(); undo(); undo()'); await sleep(40)
    ok('filters undone', pg('T').db.views[0].filters.length, 0)
    // ---- 표 칸
    const cellOf = (row, p) => $(`.db[data-db="T"] [data-row="${row}"][data-prop="${p}"]`)
    ok('cells', [cellOf('r2', 'fN').textContent, cellOf('r2', 'fB').querySelector('input').checked, cellOf('r1', 'fB').querySelector('input').checked, cellOf('r3', 'fD').textContent, cellOf('r2', 'uid').textContent, cellOf('r2', 'rel').querySelectorAll('a.db-rel').length, cellOf('r1', 'bt').querySelector('.db-btn').textContent],
      ['600', true, false, '2026년 12월 3일 18:00', 'T-2', 2, '+1'])
    ok('readonly cells not editable', ['fN', 'ru', 'uid', 'bt'].map((p) => cellOf('r1', p).classList.contains('ed')), [false, false, false, false])
    ok('range cell', cellOf('r3', 'd').textContent, '2026년 11월 28일 09:00 → 12월 2일 18:00')
    // ---- 보기마다 그리기
    const tab = async (v) => { click($(`.db-tab[data-view="${v}"]`, T())); await sleep(50) }
    await tab('v2')
    ok('board cols by group', $$('.db-col', T()).map((c) => c.dataset.col + ':' + $$('.db-card', c).length).join(' '), ':0 g:todo:2 g:doing:1 g:done:1')
    const c2 = $('.db-card[data-row="r2"]', T())
    ok('board card shows new types', [!!$('.db-btn', c2), $$('a.db-rel', c2).length, !!$('.pill.st.done', c2), $('.t-unique_id', c2).textContent, $('.t-formula .num', c2).textContent], [true, 2, true, 'T-2', '600'])
    click($('.db-btn', $('.db-card[data-row="r4"]', T()))); await sleep(50)
    ok('button in board: sets', [pg('r4').props.n, pg('r4').props.st, pg('r4').props.tg, pg('r4').props.d === E('ymd(new Date())'), location.hash], [1, 'o4', ['t2'], true, '#p/h'])
    click($('.db-btn', $('.db-card[data-row="r4"]', T()))); await sleep(50)
    ok('button again: +1, multi no dup', [pg('r4').props.n, pg('r4').props.tg], [2, ['t2']])
    E('undo(); undo()'); await sleep(40)
    ok('button undo', [pg('r4').props.n, pg('r4').props.st], [undefined, 'o5'])
    await tab('v3')
    const l1 = $('.db-li[data-row="r1"]', T())
    ok('list shows new types', [!!$('.db-btn', l1), $$('.db-file', l1).length, $('.t-date', l1).textContent, $('.t-unique_id', l1).textContent], [true, 2, '2026년 12월 1일 → 12월 5일', 'T-1'])
    await tab('v4')
    const g1 = $('.db-gcard[data-row="r1"]', T())
    ok('gallery cover = files image', [($('.prev img', g1) || {}).src, $$('.db-gcard[data-row]', T()).length, !!$('.db-btn', g1)], ['https://example.invalid/pic.png', 4, true])
    await tab('v5')
    E(`DBUI.month.set('T:v5', [2026, 11]); refreshDb('T', true)`); await sleep(40)
    const evs = (d) => $$(`.db-cal .day[data-date="${d}"] .ev`, T()).map((e) => e.dataset.row + (e.classList.contains('span') ? '~' : '')).join(',')
    ok('calendar spans', [evs('2026-11-30'), evs('2026-12-01'), evs('2026-12-02'), evs('2026-12-03'), evs('2026-12-05'), evs('2026-12-06'), evs('2026-12-10')], ['r3~', 'r3~,r1~', 'r3~,r1~', 'r1~', 'r1~', '', 'r2'])
    await tab('v1')
    // ---- 자기 DB와 양방향
    click($('.db-th[data-prop="rel"]', T())); await sleep(40)
    const pairCk = $$('.dbpop label.ptog input')[0]
    pairCk.checked = true; pairCk.dispatchEvent(new Event('change', { bubbles: true })); await sleep(40)
    const rev = pg('T').db.props.find((p) => p.pair === 'rel')
    ok('self pair created', [!!rev, rev && rev.name, rev && rev.db, prop('rel').pair === (rev && rev.id)], [true, '선행 (역방향)', 'T', true])
    ok('self pair backfilled', [pg('r1').props[rev.id], pg('r3').props[rev.id]], [['r2', 'r3'], ['r2']])
    E('closePop()')
    E(`commit(() => setPropVal(pageById('r4'), propById(dbPageOf('T'), 'rel'), ['r2']))`); await sleep(30)
    ok('self pair sync add', pg('r2').props[rev.id], ['r4'])
    E(`commit(() => setPropVal(pageById('r1'), propById(dbPageOf('T'), '${rev.id}'), ['r3']))`); await sleep(30)
    ok('self pair sync from reverse side', [pg('r2').props.rel, pg('r3').props.rel], [['r3'], ['r1']])
    E(`deleteRow('r3')`); await sleep(40)
    ok('row delete → trash: raw relation kept on both sides, hidden from relIds', [pg('r2').props.rel, pg('r1').props[rev.id], E(`relIds(pageById('r2'), propById(dbPageOf('T'), 'rel'))`), E(`relIds(pageById('r1'), propById(dbPageOf('T'), '${rev.id}'))`), !!E(`isTrashed('r3')`)], [['r3'], ['r3'], [], [], true])
    E('undo(); undo(); undo(); undo()'); await sleep(40)
    ok('undo all → no pair', [prop('rel').pair, pg('T').db.props.length, pg('r2').props.rel], [undefined, 14, ['r1', 'r3']])
    // ---- 속성 이름 바꾸기 → 식이 따라간다
    click($('.db-th[data-prop="n"]', T())); await sleep(40)
    setInp($('.dbpop .pname'), '단가'); await sleep(40)
    E('closePop()')
    ok('rename updates formulas', [prop('fN').expr, prop('fB').expr, prop('fT').expr.includes('prop("단가") / 3')], ['prop("단가") * 2', 'prop("단가") >= 100', true])
    ok('still computes', E(`propVal(pageById('r2'), propById(dbPageOf('T'), 'fN'))`), 600)
    E('undo()'); await sleep(30)
    ok('rename undo', [prop('n').name, prop('fB').expr], ['가격', '가격 >= 100'])
    ok('fxRenameProp edge', [E(`fxRenameProp('prop("a") + a + a(1) + "a" + x.a', 'a', 'b "q"')`), E(`fxRenameProp('"unclosed', 'a', 'b')`)], ['prop("b \\"q\\"") + prop("b \\"q\\"") + a(1) + "a" + x.a', '"unclosed'])
    // ---- 사이드바에서 페이지를 DB 안으로 → ID
    E(`movePageTo('x', 'T', 'in')`); await sleep(40)
    ok('moved page becomes row with id', [pg('x').parent, pg('x').props.uid, prop('uid').next], ['T', 5, 6])
    E('undo()'); await sleep(30)
    ok('move undo', [pg('x').parent, prop('uid').next], [null, 5])
    // ---- 수식 함수(요구 목록) 점검
    const fx = (expr, row = 'r1') => E(`(() => { const dbp = dbPageOf('T'); const f = fxCompile(${JSON.stringify(expr)}); if (f.err) return 'ERR ' + f.err; try { return fxOut(fxEval(f.ast, { row: pageById('${row}'), dbp })) } catch (e) { return 'ERR ' + e.message } })()`)
    ok('fx list', [fx('floor(2.7) + ceil(2.1) + abs(-3) + min(4, 2, 9) + max(1, 7) + sum(1, 2, 3)'), fx('toNumber("12.5") + length(format(12))'), fx('formatDate(dateAdd(prop("기간"), 1, "months"), "YYYY/MM/DD")'), fx('dateBetween(dateEnd(prop("기간")), prop("기간"), "days")'),
      fx('empty(prop("선행")) and not empty(prop("이름"))'), fx('contains(prop("이름"), "nan") or false'), fx('dateBetween(now(), today(), "days")'), fx('if(empty(prop("없는")), 1, 2)').slice(0, 3), fx('1 +').slice(0, 3), fx('eval("1")').slice(0, 3), fx('constructor').slice(0, 3), fx('prop("이름").constructor').slice(0, 3)],
      [23, 14.5, '2027/01/01', 4, true, true, 0, 'ERR', 'ERR', 'ERR', 'ERR', 'ERR'])
    // ---- 행마다 결과 유형이 다른 수식
    E(`commit(() => { propById(dbPageOf('T'), 'fT').expr = 'if(prop("가격") > 50, prop("가격"), if(prop("가격") > 5, "쌈", if(empty(prop("상태")), today(), true)))' })`); await sleep(30)
    ok('mixed formula texts', ['r2', 'r1', 'r4'].map((r) => E(`valText(pageById('${r}'), propById(dbPageOf('T'), 'fT'))`)), ['300', '쌈', '✓'])
    E('undo()'); await sleep(30)
    // ---- 저장 왕복
    const canon = 'const canon = (v) => Array.isArray(v) ? v.map(canon) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v;'
    const before = E('(() => {' + canon + ' return JSON.stringify(canon(S.doc.pages)) })()')
    const html = window.offidia.serialize()
    const again = E(`(() => {${canon} const m = /id="offidia-doc">([\\s\\S]*?)<\\/script>/.exec(${JSON.stringify(html)}); return JSON.stringify(canon(parseDocText(m[1]).pages)) })()`)
    ok('serialize roundtrip', again === before, true)
    out.push('DONE')
  } catch (e) { out.push('EXC ' + e.message + '\n' + (e.stack || '').split('\n').slice(0, 4).join('\n')) }
  return out.join('\n')
})()
