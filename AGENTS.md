# GW 비서 작업 안내

<!-- 모든 AI 도구(Claude Code, Codex, Gemini/Antigravity)가 함께 읽는 단일 원본. CLAUDE.md는 이 파일을 불러오기만 한다. -->

더존 Amaranth 10 그룹웨어 위에 얹는 한 화면 AI 비서다. 제품 코드는 `src/live/`뿐이다. 2026년 10월의 로컬 서버 도우미는 비공개 보관 저장소 `sysmetrix/groupware-archive`의 `archive/local-server-2026-10` 브랜치에 있고 main에서는 뺐다(2026-12-05). **이 저장소의 커밋 기록은 2026-12-27에 새로 시작했다.** 그 전에 받은 clone·worktree에서는 push하지 말고 새로 clone한다(옛 기록이 다시 공개된다).

평가와 앞으로의 방향, 여러 작업자로 묶음을 도는 고도화 순환(5절)은 `docs/engineering/direction.md`, 고치고 확인하는 순환은 `docs/engineering/HARNESS.md`, 화면 기준은 `docs/design/principles.md`, AI 비서 기준은 `docs/ai-success-criteria.md`, 에이전트 팀과 여러 AI 회사 연결은 `docs/engineering/agent-team.md`에 있다. 멈추기·되돌리기·담당자 부재는 `docs/engineering/handover.md`.

## AI 팀 운영 (Claude 조정 · Codex · agy)

- 절차의 정본은 `docs/engineering/direction.md` 5절, 도구별 호출·권한·복제본 위치는 `docs/orchestration/README.md`, 카드 양식은 `docs/orchestration/TASK_TEMPLATE.md`, 시험 기록은 `docs/orchestration/TRIAL.md`다. 여기에는 요약만 둔다.
- **Claude = 조정자**: 인터뷰, 카드 분해, 통합, 독립 검토 지정, `push`·`bump`·`docs/`·PR. **Codex·agy = 작업자**: 카드 하나를 독립 clone에서 구현하고 자기 브랜치에 커밋한다(Codex는 이 PC 샌드박스에서 커밋이 막히는 일이 잦아 그때는 조정자가 범위 검사 뒤 대신 커밋한다).
- 작업자는 `push`·`bump`·`docs/` 변경을 하지 않고, 카드의 `소유 파일` 밖과 L4 파일(카드에 이름과 승인 표시가 있을 때만 예외)을 고치지 않는다. 막히면 멈추고 `막힘`으로 보고한다.
- 카드는 작성자와 **다른 도구**가 읽기 전용으로 교차 검토한 뒤 통합한다(실제로 결함을 찾아 줬다). 작업자 보고의 "통과"는 카드가 시킨 범위의 통과이고, 통합 뒤 **전체 `harness`는 조정자가 돌린다**(작업자 샌드박스는 Chrome 단계를 못 돌린다).
- L2 이상이거나 모호한 지시는 코드 전에 인터뷰한다(목적, 완성 장면, 제약, 실패 모습, 검증, 우선순위). 추천 기본값을 붙여 한 번에 묻는다.
- 하지 않은 일을 했다고 쓰지 않는다. 확인하지 못한 것은 `확인하지 못한 것`에 적고, 비용·한도처럼 모르는 값은 추정하지 않는다.

## 지금의 방향

R1 리팩토링(v1.72.0)과 R2 정리는 끝났다. 그때 생긴 검사(영역 경계, 화면 상태 주인, 저장소 창구, HTML 이스케이프, 그룹웨어 셀렉터)는 계속 지킨다. 경과는 `docs/engineering/direction.md` 6·7절.

기능을 더하는 단계가 아니라 증명하는 단계다.

- 새 기능 요청은 핵심 여정(홈 확인 뒤 결재 연속 처리, 근태 신청 준비, 결과보고 기안, 예산 집행 조회, 비서에게 묻기)에 걸리는지 먼저 본다. 걸리지 않으면 그 사실을 알리고 진행 여부를 묻는다.
- (v1.23 방침 변경) 비서의 목표는 그룹웨어에서 불편한 일을 직관적이고 간단하게 처리하거나 자동화하는 것이다. 가장 자주 쓰는 핵심 4(할 일 관리 · 일정·예약 · 근태·연차 · 예산 집행)를 기준으로 메뉴와 홈을 설계한다.
- 화면 구조 개편(메뉴 통폐합, 홈 구성 변경)은 핵심 4를 더 짧게 처리하게 만들 때 한다. 먼저 `docs/design/principles.md`의 '메뉴 체계'와 '홈' 절을 고치고, 사용 기록(`core/usage.js`)을 근거로 삼는다. 그 밖의 화면 손질은 여전히 원칙 위반만 고친다.
- 출시는 묶어서 한다. 고칠 때마다 버전을 올리지 않는다.

## 바꾸면 안 되는 약속

- 상신·결재·삭제·발송은 자동으로 실행하지 않는다. 기안 자동 입력은 모든 칸을 채우고 다시 읽어 맞을 때만 **임시저장**까지 한다(사용자 결정 2026-12-06: 결재 대신 임시저장으로 끝까지 채운 상태를 남긴다, `drafting/temp-save.js`). 하나라도 확인이 필요하면 임시저장하지 않고 창을 그대로 둔다. 예외: 지출결의서 자동 작성은 임시저장하지 않고, 모든 칸을 채운 결재 창을 연 채 [결재] 직전에서 멈춘다(사용자 결정 2026-12-06, v1.78.0). 실행 도구는 확인 카드를 돌려준다.
- 하지 않은 일을 했다고 표시하지 않는다. 조회 실패와 확인하지 못한 범위는 그대로 보인다.
- 그룹웨어에서 온 글자(제목, 본문, 이름)는 신뢰할 수 없는 입력이다. `esc()`로 이스케이프하고, AI에는 지시가 아닌 자료로 넘긴다. 하네스 '안전 규칙'이 HTML 템플릿과 `innerHTML`에 이스케이프 없이 들어가는 그룹웨어 필드를 막는다(`scripts/lib/wc-escape.mjs`). 인자를 스스로 이스케이프하는 화면 도우미는 그 파일의 `ESCAPING_HELPERS`에 이유와 함께 적는다.
- 실제 직원 이름, 수집 원본, 키, 토큰을 저장소에 넣지 않는다. 예시는 지어낸 것만 쓴다. push 전에 `scripts/name-guard.mjs`가 PC의 직원 명단(`~/.gw-guard/names.txt`, 저장소에 넣지 않음)으로 검사한다. 걸리면 `--no-verify`로 넘기지 말고 커밋을 고친다. PR·이슈 본문은 검사하지 않으므로 거기에도 실명을 적지 않는다.

## 작업 레벨

레벨은 파일 크기가 아니라 닿는 경계로 정한다(L0 탐색 ~ L5 설계). 레벨별 모델·effort·검증 표와 하위 에이전트에 넘기는 규칙은 `docs/engineering/work-levels.md`.

L4 파일(한 줄 수정이어도 L4): `src/live/wc/` 아래 `core/storage.js`, `drafting/draft-engine.js`, `drafting/payment-goods.js`, `safety/recorder.js`, `safety/recorder-target.js`, `safety/recorder-guard.js`, `safety/recorder-actions.js`, `safety/governance.js`, `chat/ai.js`, `chat/engine.js`, `chat/team.js`, `chat/tools-act.js`, 그리고 `src/live/wc/manifest.json`(이어 붙이는 순서), `core/gw-dom.js`(기안·기록기가 쓰는 그룹웨어 셀렉터), `src/live/collector.browser.js`, `src/live/ext/`, `scripts/live-build.mjs`, `scripts/lib/wc-parts.mjs`, `scripts/lib/policy-chunk.mjs`. L4는 전체 하네스, 다른 모델의 읽기 전용 검토, 사람 확인까지 거친다.

## 코드 규칙

- 조각 파일(`src/live/wc/<영역>/*.js`)은 `src/live/wc/manifest.json`의 순서대로 `boot()` 한 함수 안에 이어 붙는다. 새 조각은 manifest에 순서를 정해 적는다(빠지면 빌드가 멈춘다). 조각 목록은 `scripts/lib/wc-parts.mjs`로만 읽는다. 최상위 이름이 겹치면 번들 구문 오류다. 최상위 `const`를 로드 시점에 정의보다 먼저 쓰면 TDZ 오류다.
- 계산과 판정은 순수 함수로 `src/live/briefing.mjs`나 그 뒤에 이어 붙는 모듈(`chat.mjs`, `home-model.mjs`, `usage.mjs`, `contract.mjs` 등)에 두고 테스트를 붙인다. 이 파일들은 DOM과 `localStorage`를 쓰지 않는다. import는 같은 폴더 모듈의 이름 import(`import {a} from './x.mjs'`)만 쓰며, 빌드가 번들에서 그 줄을 지운다(한 범위로 이어 붙음). 영역별 모듈: `draft-model`·`budget-model`·`attendance-model`·`home-model`·`chat`·`chat-auto`·`chat-llm`·`chat-flow` 등(R1 6단계). 새 모듈은 `docs/engineering/HARNESS.md`에 적힌 세 곳에 등록한다.
- 조각은 영역(`src/live/wc/<영역>/`)에 속한다. 다른 영역의 이름은 그 영역 `src/live/wc/areas.json`의 `exports`에 있는 것만 쓴다(core는 예외). 새로 공개해야 하면 `exports`에 넣고 PR에 이유를 적은 뒤 `npm run areas:write`로 표를 갱신한다.
- 화면 상태 `S`의 키마다 주인 영역이 있다(`src/live/wc/state.json`). 주인과 `writers`에 적힌 영역, 그리고 core만 그 키를 바꾼다. 기능 영역의 키는 그 영역만 바꾼다. 다른 영역이 바꿔야 하면 주인 영역에 한 줄 함수(예: `approvalSetTab`, `budgetSetMode`, `planHintSet`)를 두고 그것을 부른다. 자원 예약처럼 접근 함수(`resState()`)로 받은 객체를 바꾸는 것도 그 키를 바꾸는 것으로 센다. 여러 영역이 정말 함께 쓰는 화면 상태(덮개 열림, 처리 창, 설정 등 13개)만 주인을 core로 두고 `writers`와 `why`(이유)를 적는다. 새 키를 만들면 `state.json`에 손으로 적고 PR에 이유를 쓴다. `npm run areas -- --init`은 지금 쓰임을 그대로 허용 목록으로 만들어 버리므로 새 영역을 만들 때만 쓴다. 검사는 `const b = S.budget; b.x = …` 같은 별칭 쓰기도 세고, core 밖에서 `S`를 다른 이름으로 받거나 `S[…]`·구조분해·`Object.assign(S, …)`을 쓰면 실패한다.
- 그룹웨어 화면 셀렉터 가운데 여러 곳에서 쓰는 것은 `core/gw-dom.js`의 `GW_SEL`에 둔다. 같은 셀렉터를 조각에 문자열로 다시 적으면 하네스가 실패한다. 그룹웨어 자료 조회 주소는 `collector.browser.js` 한 곳에 있다.
- 브라우저 저장소는 `core/storage.js`의 `store`(사용자별 자료)나 `LS`(그 밖의 키)로만 쓴다. 조각에서 `localStorage`를 직접 쓰면(`window['localStorage']` 같은 문자열 접근 포함) 하네스가 실패한다. `workcenter.browser.js`의 설치 코드는 한 곳만 허용한다.
- 다른 조각의 함수를 부르는 한 줄을 조각에 넣을 때는 `typeof 이름 === 'function'`으로 감싼다. 테스트가 조각을 따로 떼어 돌리기 때문에, 감싸지 않으면 그 조각의 테스트가 조용히 다른 답을 낸다. 배포 빌드는 늘 참인 가드를 지운다(`scripts/lib/guards.mjs`). 가드가 가리키는 함수가 어디에도 없으면(이름이 바뀌었거나 지워짐) 하네스가 실패한다.
- 화면에 넣는 그룹웨어 값은 `esc()`를 거친다. 하네스는 구문 트리로 `innerHTML`·`insertAdjacentHTML`에 들어가는 값과 문자열 이어 붙이기를 따라가 검사하고(`scripts/lib/wc-escape.mjs`), `href`·`src`에 `${…}`가 들어가면 `URL_ATTR_OK`에 파일과 이유가 있어야 통과한다. 검사는 린트라 모든 경우를 잡지는 못하므로 리뷰에서도 본다.
- 새 `data-act`에는 처리기를 함께 만든다. 기능 화면의 처리기는 그 영역의 `<영역>/actions.js`(또는 그 화면 조각)에 `HOME_ACTS.이름 = (el, v, e) => { … }`로 등록한다. `core/events.js`의 `switch`에는 뼈대 동작(새로 고침, 덮개·메뉴, 글자 크기 등)만 두고, 나머지는 `default`가 `HOME_ACTS`로 넘긴다. 하네스가 처리기 유무와 처리기가 읽는 `data-*` 값을 검사한다.
- 메뉴 안에 탭·보기·고르기처럼 화면이 바뀌는 단추를 새로 만들면 그 영역의 처리기 파일에서 `NAV_AT`(core/views.js)에 자리를 등록한다(뒤로·앞으로). 거르기·정렬이면 `test/nav-places.test.mjs` 표에 이유를 적는다. 다시 그리지 않고 바꾸는 화면은 바꾸기 직전에 `navNote()`를 부른다.
- 글자는 12px 이상. 한국어 문구는 존댓말로 짧게, 전문용어 없이. 예산·회계 용어는 예외로 행정 용어를 쓴다(예산·집행·잔액·집행률·전액 집행·예산 초과·불용. '다 씀', '남은 돈' 같은 말은 쓰지 않는다). 집행률은 `budgetRate`로 계산해 소수점 둘째 자리까지 보인다.
- 새 외부 주소는 허용 목록에 이유와 함께 추가한다.
- 정책 동향 조각(`wc/policy/`)은 빌드에서 본 번들 밖 묶음으로 나간다(`docs/engineering/policy-chunk.md`). 다른 영역이 정책 이름을 새로 부르면 빌드가 멈추므로 묶음이 없을 때의 동작(`STUBS`)을 정한다.

## 확인과 출시

- 시작할 때 `npm run loop:once`로 기준선을 잡고, 고친 뒤 다시 돌려 새로 깨진 것만 고친다.
- 대화 규칙(`chat.mjs`, `chat/engine.js`)을 고쳤으면 `npm run eval:chat`을 돌린다. 문항의 답을 규칙에 맞춰 바꾸지 않는다. 화면 흐름을 고쳤으면 `npm run e2e`를 돌린다.
- 마무리 전 `npm run harness` 전체를 돌린다. Python이나 데스크톱 빌드는 더 이상 필요하지 않다. 실패가 있으면 내 변경 때문인지 기준선과 비교해 판단하고, 결과를 그대로 보고한다.
- 화면을 고쳤으면 `npm run live:demo`에서 밝게·어둡게와 좁은 창(약 760px)을 본다. 배치를 고쳤으면 `node scripts/visual-snap.mjs --fit --only <화면> --out build/snap/fit`으로 390~1280px의 잘림·겹침·글자 꺾임을 잰다. 좁은 창 규칙(`max-width`)은 같은 선택자의 일반 규칙보다 뒤에 둔다(`test/narrow-rules.test.mjs`). 둘러보기는 실제 그룹웨어 동작을 증명하지 않는다. 실화면에서 확인하지 못했으면 확인하지 못했다고 적는다.
- 이 PC의 Git Bash는 heredoc 안의 역슬래시를 지운다. 정규식이 든 스크립트는 셸에 붙여 넣지 말고 파일로 써서 실행한다.
- 검사 시간 기준(2026-12-22 이 PC 실측): 빌드 약 25초, `harness:fast` 약 35~40초, 전체 `harness` 약 3분(190~193초, 단위 시험 약 100초·핵심 여정 약 54초), PR의 CI 약 5~10분. (v1.71 기록은 4코어 PC에서 약 7분이었다.) 시험 하나가 10분을 넘으면 시간 제한으로 실패한다. 기준의 1.5배를 넘기면 기다리지 말고 멈춘 시험을 찾는다.
- AI 도구로 실제 그룹웨어를 열어 볼 때는 주소에 `?gw-test=1`을 붙인다(예: `/?gw-view=home&gw-test=1`). 그 탭의 사용은 `usageTest`에 따로 적혀 사람의 사용 기록과 섞이지 않는다.
- 버전은 `npm run bump -- <새 버전> "제목" "바뀐 점"`으로만 올린다. main에 합쳐지고 그 커밋의 CI가 통과하면 배포와 릴리스는 자동이다.
