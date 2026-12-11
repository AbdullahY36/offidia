// DB 속성(수식 · 관계형 · 롤업 · 파일 · 상태 그룹 · 기간 · 저장 왕복)을 앱 스코프 안에서 차례로 돌린다. 식은 tests/inpage/ 에 있다.
const H = require('./lib/harness')
H.runInPage(['db-formula.js', 'db-relation-rollup.js', 'db-files-status-range.js', 'db-props-roundtrip.js'], { kind: 'full+hook' }).then(() => process.exit(H.fails() ? 1 : 0))
