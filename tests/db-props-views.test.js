// 새 속성 × 보기(정렬 · 필터 · 그룹 · 양방향 관계 · 행 삭제)를 앱 스코프 안에서 돌린다. 식은 tests/inpage/db-props-views.js.
const H = require('./lib/harness')
H.runInPage(['db-props-views.js']).then(() => process.exit(H.fails() ? 1 : 0))
