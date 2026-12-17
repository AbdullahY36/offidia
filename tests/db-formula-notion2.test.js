// 노션 수식 2.0(이슈 #10): 목록 · current · index · 관계형 행(current.prop) · 사람 · style · link. 식은 tests/inpage/db-formula-notion2.js 에 있다.
const H = require('./lib/harness')
H.runInPage(['db-formula-notion2.js'], { kind: 'full+hook' }).then(() => process.exit(H.fails() ? 1 : 0))
