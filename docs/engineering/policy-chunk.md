# 정책 동향 묶음 분리 (v1.167.0, 2026-12-13)

정책 동향(조각 `src/live/wc/policy/*.js` 13개)은 본 번들(`gw-live.js`) 밖의 별도 파일 `gw-policy-<sha256>.js`로 배포한다. 조각 소스와 시험은 그대로다. 분리는 `npm run live:build` 때만 일어난다.

## 왜
번들 상한(`MAX_SHIPPED_BUNDLE_BYTES`)에 여유가 1KB뿐이었다. 정책 동향은 사용 기록상 화면 열기 6%인데 번들의 약 7%(minify 후 157KB)를 차지했다. 채팅 지연 로드(`r1-chat-lazy-load.md`)와 달리 바깥에 내놓은 이름이 13개뿐이라 분리가 가능했다.

## 구조
- 빌드(`assemble(src, {chunk: true})`, `scripts/lib/policy-chunk.mjs`)가 정책 조각을 한 함수 `window.BWYFGW_POLCH = function (B) {…}` 로 묶는다. 본 번들 이름은 구문 트리로 계산해 인자 `B`로만 받는다(`S`, `esc`, `HOME_ACTS` 등 21개). 값이 바뀌는 `currentKey`는 `__polKey()` 호출로 읽는다.
- 본 번들에는 바깥이 쓰는 이름 13개(`vPolicy`, `policyHomeHtml` 등)가 같은 이름의 자리표시 함수로 남는다(`STUBS`). 묶음이 오기 전의 값(빈 홈 카드, 불러오는 중 화면 등)과 받은 뒤 넘기는 동작이 거기 있다. `HOME_ACTS`의 정책 처리기 65개는 첫 누름 때 묶음을 받고 실제 처리기로 넘기는 자리표시가 들어 있다.
- 묶음의 SHA-256 은 본 번들 안에 적혀 있다. 본 번들은 서명·해시 확인을 이미 거치므로 묶음도 같은 신뢰를 이어받는다. 묶음은 `https://sysmetrix.github.io/groupware/gw-policy-<sha>.js` 에서 받아 해시를 확인한 뒤에만 실행하고 Cache Storage(`bwyfgw-pol`)에 둔다. 확장·북마클릿 설치 방식과 무관하게 같다.
- 처음 필요한 때: 정책 동향 화면을 열 때, 홈에서 정책 카드가 켜져 있을 때(홈 표시 뒤 받는다).
- 받지 못하면 화면에 이유와 [다시 시도]가 나오고 다른 화면은 그대로 쓴다.
- 배포: `scripts/quick-install-page.mjs`가 묶음을 `build/pages`에 올린다. CI에서는 지금 배포 중인 본 번들이 부르는 이전 묶음도 한 세대 더 올린다.

## 새로 정책 밖에서 정책 이름을 부를 때
다른 영역이 정책 조각의 이름을 새로 쓰면 빌드가 멈춘다("자리표시 동작을 STUBS 에 정해야 합니다"). 묶음이 아직 없을 때 무엇을 돌려줄지 정해 `scripts/lib/policy-chunk.mjs`의 `STUBS`에 적는다. 정책 조각이 본 번들의 새 `let` 이름을 쓰면 `LIVE_NAMES`에 읽는 방법을 정한다.

## 정책 계산 모듈도 묶음 안에 (v1.174)
`policy-model.mjs`(순수 함수 187개, minify 후 약 75KB)는 다른 모듈이 전혀 참조하지 않아 통째로 묶음으로 옮겼다. 묶음 안에서는 `R`을 '본 번들 R + 정책 모델'로 합친다(`const R = Object.freeze({...__R0, ...__PM})`). 정책 모델이 쓰는 본 번들 함수(`tdMetaCompose`)는 본 번들 R 에 강제로 남긴다. 본 번들이 정책 모델 이름(`R.이름` 또는 briefing 안의 맨 이름)을 쓰면 빌드가 멈춘다. 정책 묶음이 아직 없을 때의 기본 주제는 본 번들의 `OUTLOOK_DEFAULT_TOPIC`이다(`test/policy-chunk.test.mjs`가 첫 주제와 같은지 지킨다).

## 한계
- 정책 CSS도 본 번들(`wc.css`)에 있다(CSS는 압축 묶음 한 덩어리라 나누지 않았다).
- 묶음 상한 `MAX_POLICY_CHUNK_BYTES`(280KB, v1.204 약 273KB)는 본 번들 상한과 따로 지킨다.