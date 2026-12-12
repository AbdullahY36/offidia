// 동기화 블록 · 버튼 · Mermaid 편집 흐름: 모드 전환, 실시간 갱신, 묶기 · 복제 · 해제, 페이지 복제
const H = require('./lib/harness'), { chromium, ok } = H
const path = require('path'), fs = require('fs')
const work = H.tmp('work.html')
fs.copyFileSync(H.TARGET, work)
const D = [
 'flowchart LR\n  A[Client] -->|HTTP| B(API Gateway)\n  B --> C{Auth?}\n  C -- yes --> D[(Database)]\n  C -- no --> E>Reject]\n  D --> F([Done])\n  B --> G[/Input/]\n  G --> H[\\Output\\]\n  H --> I{{Hex}}\n  subgraph Backend [백엔드 서비스]\n    D\n    subgraph inner\n      I\n    end\n  end\n  F --o J\n  J --x K\n  K <--> A\n  A & B --> L["여러 줄<br/>라벨 (괄호)"]',
 'graph BT; a-->b; b-->c; c-->a; a---d; d==>|굵게|e; e-. 점선 .->f; f-->f',
 'graph RL\n A --> B --> C\n A --> C\n C --> D & E\n classDef x fill:#f00\n class A x\n style B fill:#0f0',
 'sequenceDiagram\n  autonumber\n  participant W as 웹\n  participant S as 서버\n  participant DB as 데이터베이스\n  W->>+S: 로그인 요청 (id, pw)\n  S->>+DB: 사용자 조회\n  DB-->>-S: 결과\n  alt 성공\n    S-->>W: 200 OK\n  else 실패\n    S-->>-W: 401\n  end\n  Note over W,S: 토큰은 15분 뒤 만료<br/>재발급 필요\n  opt 재시도\n    W-)S: ping\n  end\n  par 병렬\n    S->>DB: a\n  and\n    S->>W: b\n  end\n  Note left of W: 끝',
 'graph TD\n A', 'graph', 'sequenceDiagram', 'gantt\n title x', 'classDiagram\n A <|-- B', '',
 'flowchart TD\n  Start([시작]) --> In[/입력/]\n  In --> Check{값 > 10?}\n  Check -->|예| Big[크다]\n  Check -->|아니오| Small[작다]\n  Big --> End([끝])\n  Small --> End\n  End --> Log[(로그)]\n  Check --> Other\n  Other --> X1 --> X2 --> End',
]
;(async () => {
  const br = await chromium.launch()
  const page = await br.newPage({ viewport: { width: 1400, height: 1000 } })
  const errs = []
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()) })
  page.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message))
  await page.addInitScript(() => { delete window.showOpenFilePicker })
  await page.goto('file:///' + work.replace(/\\/g, '/'))
  await page.evaluate(() => window.offidia.setMode('edit'))
  await page.waitForSelector('body.editing')
  const O = (fn, ...a) => page.evaluate(fn, ...a)
  const base = await O(() => window.offidia.doc())
  await O((d) => window.offidia.loadDoc(d), { ...base, home: 'g', pages: [{ id: 'g', title: 'G', parent: null, blocks: D.map((t, i) => ({ id: 'm' + i, type: 'code', lang: 'mermaid', text: t, mview: 'preview' })).concat([{ id: 'x', type: 'p', html: '' }]) }] })
  await page.waitForTimeout(200)
  for (let i = 0; i < D.length; i++) {
    const v = page.locator(`.blk[data-id=m${i}] .mmd-view`)
    const svg = await v.locator('svg').count()
    console.log(i, svg ? 'SVG ' + await v.locator('svg').getAttribute('width') + 'x' + await v.locator('svg').getAttribute('height') : 'MSG ' + JSON.stringify((await v.innerText()).slice(0, 60)))
    if ([0, 3, 10, 1].includes(i)) await v.screenshot({ path: `mmd${i}.png` })
  }
  ok(!(await page.locator('.mmd-view svg').evaluateAll((l) => l.some((s) => /NaN|undefined|Infinity/.test(s.outerHTML)))), 'SVG에 NaN 없음')
  // 모드 전환
  await page.locator('.blk[data-id=m4] .mmd-modes button', { hasText: '나란히' }).click()
  ok(await page.locator('.blk[data-id=m4]').getAttribute('data-mview') === 'split' && (await O(() => window.offidia.doc())).pages[0].blocks[4].mview === 'split', '모드 전환 저장')
  // 실시간 갱신
  await page.locator('.blk[data-id=m4] [data-edit]').click()
  await page.keyboard.press('Control+End'); await page.keyboard.type(' --> B[둘]')
  await page.waitForTimeout(500)
  ok((await page.locator('.blk[data-id=m4] .mmd-view svg').innerHTML()).includes('둘'), '입력 뒤 미리보기 갱신')
  await page.locator('.blk[data-id=m4] .mmd-modes button', { hasText: '코드' }).click()
  ok(await page.locator('.blk[data-id=m4] .mmd-view').isHidden(), '코드만 보기')
  await page.keyboard.press('Control+z')
  // 슬래시: 동기화 블록
  await page.locator('[data-edit=x]').click()
  await page.waitForTimeout(400)
  await page.keyboard.type('/')
  console.log('menu after /:', await page.locator('.menu').count())
  await page.keyboard.type('동기화')
  console.log('menu after text:', await page.locator('.menu').count(), await page.locator('.menu .item').allInnerTexts())
  await page.waitForTimeout(100)
  console.log('menu after wait:', await page.locator('.menu').count())
  await page.keyboard.press('Enter')
  await page.keyboard.type('안쪽 글')
  let d = await O(() => window.offidia.doc())
  let bl = d.pages[0].blocks
  console.log(JSON.stringify(bl.slice(-4)))
  ok(bl[bl.length - 2].type === 'synced' && bl[bl.length - 2].orig && bl[bl.length - 1].html === '안쪽 글' && bl[bl.length - 1].indent === 1, '슬래시 동기화 블록 + 입력')
  // 빈 블록에서 백스페이스로 빠져나오기 → 빈 문단 자동 보충 안 꼬이는지
  await page.keyboard.press('Enter'); await page.keyboard.press('Backspace')
  await page.keyboard.type('바깥 글')
  d = await O(() => window.offidia.doc()); bl = d.pages[0].blocks
  console.log(JSON.stringify(bl.slice(-4)))
  ok(bl[bl.length - 1].html === '바깥 글' && !bl[bl.length - 1].indent && bl[bl.length - 2].html === '안쪽 글', '백스페이스로 묶음 밖으로')
  // 슬래시: 버튼
  await page.keyboard.press('Enter'); await page.keyboard.type('/버튼'); await page.waitForTimeout(100); await page.keyboard.press('Enter')
  await page.waitForSelector('.bcfg')
  await page.keyboard.type('내 버튼')
  await page.locator('.bcfg .mini.add', { hasText: '블록 삽입' }).click()
  await page.locator('.bcfg .acts .primary').click()
  d = await O(() => window.offidia.doc()); bl = d.pages[0].blocks
  ok(bl[bl.length - 1].type === 'button' && bl[bl.length - 1].label === '내 버튼' && bl[bl.length - 1].actions.length === 1, '슬래시 버튼 + 설정')
  await page.locator('.ubtn').click()
  ok((await page.locator('.toast').innerText()).includes('건너뛰었습니다'), '빈 템플릿 안내')
  // 블록 메뉴: 동기화 블록으로 묶기 (m9, m10 대신 바깥 글 선택)
  const outId = bl[bl.length - 2].id
  await O((id) => { document.querySelector(`[data-edit="${id}"]`).focus() }, outId)
  await page.locator(`[data-edit="${outId}"]`).click()
  await page.keyboard.press('Escape')
  await page.locator(`.blk[data-id="${outId}"]`).hover()
  await page.locator('.g-handle').click()
  await page.locator('.menu .item', { hasText: '동기화 블록으로 묶기' }).click()
  d = await O(() => window.offidia.doc()); bl = d.pages[0].blocks
  const wi = bl.findIndex((b) => b.id === outId)
  ok(bl[wi - 1].type === 'synced' && bl[wi].indent === 1, '블록 메뉴: 동기화 블록으로 묶기')
  // 복제(Ctrl+D)로 사본 → 같은 묶음
  await page.locator(`[data-edit="${outId}"]`).click()
  // 막대는 selectionchange(비동기)에서 켜지므로 클릭 직후가 아니라 뜰 때까지 기다린다
  ok(await page.locator(`.blk[data-id="${bl[wi - 1].id}"] .sync-bar`).waitFor({ state: 'visible', timeout: 2000 }).then(() => true, () => false), '묶은 블록 안 캐럿 → 막대')
  await page.locator(`.blk[data-id="${bl[wi - 1].id}"]`).hover()
  await page.locator('.g-handle').click()
  await page.locator('.menu .item', { hasText: '복제' }).click()
  d = await O(() => window.offidia.doc()); bl = d.pages[0].blocks
  const same = bl.filter((b) => b.type === 'synced' && b.sync === bl[wi - 1].sync)
  ok(same.length === 2 && same.filter((b) => b.orig).length === 1, '복제 = 동기화된 사본 ' + same.length)
  await page.screenshot({ path: H.tmp('shot6.png') })
  // 모든 사본 동기화 해제
  await page.locator(`.blk[data-id="${same[0].id}"]`).hover()
  await page.locator('.g-handle').click()
  await page.locator('.menu .item', { hasText: '모든 사본 동기화 해제' }).click()
  d = await O(() => window.offidia.doc()); bl = d.pages[0].blocks
  console.log(JSON.stringify(bl.slice(-8)))
  ok(!bl.some((b) => b.sync === same[0].sync) && bl.filter((b) => b.html === '바깥 글').length === 2, '모든 사본 동기화 해제')
  // 페이지 복제 · 회귀
  ok(await O(() => { const t = window.offidia.docText(); return window.offidia.loadDoc(t) && JSON.stringify(JSON.parse(window.offidia.docText()).pages.map((p) => p.blocks)) === JSON.stringify(JSON.parse(t).pages.map((p) => p.blocks)) }), '직렬화 왕복')
  console.log('ERRORS', errs)
  ok(!errs.length, '콘솔 오류 없음')
  await br.close()
  console.log(H.fails() ? 'FAILED ' + H.fails() : 'ALL PASS')
})().catch((e) => { console.error('CRASH', e); process.exit(1) })
