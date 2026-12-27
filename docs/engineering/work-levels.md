# 작업 레벨과 모델

AGENTS.md(=CLAUDE.md)에서 옮긴 표다(2026-12-06). L4 파일 목록은 AGENTS.md에도 남아 있다. 하위 에이전트에 일을 넘길 때 이 표를 본다.

레벨은 파일 크기가 아니라 닿는 경계로 정한다.

| 레벨 | 작업 | 모델 | effort | 검증 |
|---|---|---|---|---|
| L0 | 탐색, 조사, 요약 | Haiku | low | 없음 |
| L1 | 문구, 토큰 값, 버전, 문서, 이름 바꾸기 | Haiku | low~medium | `npm run harness:fast` |
| L2 | 조각 파일 1~2개 안의 기능·버그, 순수 함수와 테스트 | Sonnet | medium | `harness:fast`, 해당 테스트, `npm run live:demo` |
| L3 | 여러 조각에 걸친 기능, 수집기 계약 변경, E2E | Opus | high | `npm run harness`, 실화면 스모크 |
| L4 | 안전·데이터 경계(아래 파일) | 가장 높은 모델 | high~xhigh | 전체 하네스, 다른 모델의 읽기 전용 검토, 사람 확인 |
| L5 | 설계, 평가, 릴리스 전 종합 검토 | 가장 높은 모델, 계획 모드 | xhigh | 승인 뒤 L2~L3로 내려 실행 |

L4 파일(한 줄 수정이어도 L4): `src/live/wc/` 아래 `core/storage.js`, `drafting/draft-engine.js`, `drafting/payment-goods.js`, `safety/recorder.js`, `safety/recorder-target.js`, `safety/recorder-guard.js`, `safety/recorder-actions.js`, `safety/governance.js`, `chat/ai.js`, `chat/engine.js`, `chat/tools-act.js`, 그리고 `src/live/wc/manifest.json`(이어 붙이는 순서), `core/gw-dom.js`(기안·기록기가 쓰는 그룹웨어 셀렉터), `src/live/collector.browser.js`, `src/live/ext/`, `scripts/live-build.mjs`, `scripts/lib/wc-parts.mjs`.

이 표의 모델(Haiku·Sonnet·Opus)과 effort는 **Claude 하위 에이전트용**이다. Codex·agy 같은 다른 도구 배정은 `docs/orchestration/README.md`와 `TRIAL.md`가 정한다(레벨은 그대로 적용하고, L4는 작성자와 다른 도구가 읽기 전용으로 검토한다).

하위 에이전트에 일을 넘길 때 이 표로 모델과 effort를 정한다. max effort와 다중 에이전트 전면 검토는 릴리스 묶음마다 한 번만 한다. 병렬로 쓰게 할 때는 파일 소유권 표를 먼저 만든다(`docs/design/home/00-CONTRACT.md` 방식).

## 도구 배정 (시험 중, 2026-12-22)

Codex·agy를 어느 레벨에 쓸지는 아직 확정하지 않았다. 카드의 `담당`이 정하고, 근거는 `docs/orchestration/TRIAL.md`에 쌓는다.

- L0 읽기 전용 점검: 둘 다 쓸 수 있다. Codex가 빠르고 토큰이 적었고(4회 중 2회), agy가 더 깊이 찾는 경우가 있었다.
- L1~L2 소스·시험 수정: 둘 다 쓸 수 있다. agy는 직접 커밋하고 빠르다. Codex는 이 PC 샌드박스에서 커밋·임시 폴더·Chrome 시험이 막혀 시간이 길고, 조정자가 커밋한다.
- L3 이상(여러 조각, 통합): 작업자 한 명이 아니라 카드를 나눠 조정자가 통합하고 전체 `harness`로 확인한다(통합 때 가드 규칙 위반으로 실패한 사례가 있다).
- L4: 카드에 파일 이름과 승인 표시가 있어야 하고, 작성자와 다른 도구가 읽기 전용으로 검토한다. 이번 시험에서는 L4 파일을 고친 카드가 없었다(L4 작업 성능은 미검증).
