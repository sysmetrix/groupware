# R1 3단계: 화면 조각 영역 폴더 재배치 (완료, 2026-12-05)

결과: 조각 67개를 68개(달력·예산 분리)로 영역 폴더에 옮겼고 **배포 번들 SHA-256은 `1480e72970a8…` 그대로**다. 아래는 승인받은 계획이며, 실제로는 '조각 id' 대신 옛 파일명을 새 경로로 바꾸는 방식(파일 172개, 682곳 + 확장자 없는 이름 9곳)을 썼다. 그래서 옛 이름 대응표(`LEGACY_IDS`)는 만들지 않았다.

목적: 조각 67개를 번호가 아니라 **영역**으로 찾게 한다. 동작과 배포 번들은 바뀌지 않는다.

## 원칙

- 이어 붙이는 순서는 지금 순서(파일명 정렬) 그대로 `src/live/wc/manifest.json`에 적는다. 빌드는 폴더를 읽지 않고 manifest만 따른다. manifest에 없는 조각이 있거나, manifest에 있는데 파일이 없으면 빌드가 멈춘다.
- 조각 경로는 `scripts/lib/wc-parts.mjs` 한 곳에서만 푼다(`wcParts(root)`, `wcPath(id)`). 빌드, 하네스, 코드 그래프, `check`, `eval-chat`, 시험이 모두 이 도우미를 쓴다. 지금은 125개 파일에 381곳이 경로를 직접 적고 있다.
- 시험은 파일 경로 대신 조각 id(예: `todo/todo`)로 읽는다. 옛 이름으로 찾으면 알려 주는 대응표(`wc-parts.mjs`의 `LEGACY_IDS`)를 묶음이 끝날 때까지 둔다.
- 검증: **배포 번들 SHA-256이 `1480e72970a8…`와 같아야 한다.** 같으면 동작이 같다는 증명이다. 섞인 조각 하나(`10-calendar-budget.js`)를 줄 경계에서 둘로 나누며 생기는 빈 줄은 terser가 지우므로 SHA에 영향이 없어야 하고, 영향이 있으면 나누기를 4단계로 미룬다.
- L4 파일은 위치만 옮기고 내용은 건드리지 않는다. CLAUDE.md의 L4 목록은 새 경로로 고친다.

## 대응표

| 영역 폴더 | 조각(지금 → 새 이름) |
|---|---|
| `core/` 뼈대 | 01-storage → `storage` (L4), 02-shell → `shell`, 03-data → `data`, 04-timers-keys → `timers-keys`, 05-views → `views`, 07-charts → `charts`, 15-overlays-palette-help-menus → `overlays`, 16-events → `events`, 17-lifecycle → `lifecycle`, 26-changelog → `changelog`, 39-motion → `motion`, 40-usage → `usage`, 57-date-picker → `date-picker` |
| `home/` 홈 | 06-today → `today`, 25-home → `home-resource`, 29-home-view → `home-view`, 59-home-cards → `home-cards` |
| `todo/` 할 일 | 14-hide-snooze-undo-to-do → `hide-snooze-undo`, 51-todo → `todo`, 55-todo-views → `todo-views` |
| `schedule/` 일정·예약 | 10-calendar-budget(앞 133줄) → `calendar`, 24-resource → `resource`, 28-gcal → `gcal`, 34-gsync → `gsync` (L4 아님, 구글 쓰기는 확인 뒤) |
| `attendance/` 근태·연차 | 11-attendance → `attendance`, 27-attendance-request → `request`, 27b-attendance-ui → `request-ui`, 60-work-hours → `work-hours` |
| `budget/` 예산 집행 | 10-calendar-budget(134줄~) → `budget`, 22-expense → `expense`, 52-budget-plan → `plan`, 54-budget-home → `budget-home`, 56-budget-card → `card`, 58-budget-etax → `etax` |
| `work/` 결재·메일·문서 | 08-approval-mail → `approval-mail`, 09-search-board → `search-board`, 13-detail-pane → `detail-pane`, 13b-mail-compose → `mail-compose`, 16b-receipt-preparation → `receipt`, 35-docs → `docs`, 38-notifications-people → `notifications-people` |
| `drafting/` 기안 준비 (L4 다수) | 19-draft-engine → `draft-engine` (L4), 19b-payment-goods → `payment-goods` (L4), 19c-plan-draft → `plan-draft`, 40-result-evidence → `result-evidence`, 41-result-body → `result-body`, 42-result-review → `result-review` |
| `safety/` 안전·관리 (L4) | 20-recorder → `recorder`, 21-governance → `governance` |
| `chat/` 비서 대화·AI | 18-command-console → `command-console`, 23-ai → `ai` (L4), 30-chat-ui → `ui`, 31-chat-engine → `engine` (L4), 32-chat-tools-read → `tools-read`, 33-chat-tools-act → `tools-act` (L4), 36-chat-tools-more → `tools-more`, 43·44 → `understand`·`understand-2`, 45 → `attach`, 46 → `quality`, 47 → `precise`, 48 → `find`, 49 → `habits`, 50 → `open`, 53-chat-todo → `tools-todo`, 54-chat-free-time → `tools-free-time` |
| `settings/` 설정·보고서 | 12-report-settings → `report-settings`, 37-automation → `automation` |

번호 겹침 6묶음(13·16·19×3·27·40·54)은 번호를 없애면서 사라진다. 영역별 크기(줄): chat 3,976 / core 2,414 / work 1,628 / drafting 1,241 / todo 1,142 / budget 1,081 / attendance 1,034 / schedule 731 / settings 695 / safety 689 / home 495 (67개 모두 배정).

## 작업 순서 (하루 안)

1. `scripts/lib/wc-parts.mjs`와 지금 순서 그대로의 manifest(파일은 아직 옮기지 않음)를 만들고, 빌드·하네스·그래프·check·eval-chat을 도우미로 바꾼다. 번들 SHA 동일 확인.
2. 시험 125개 파일의 경로 381곳을 스크립트로 조각 id로 바꾼다. 시험 수와 결과 동일 확인.
3. `git mv`로 파일을 옮기고 manifest 경로만 바꾼다. 번들 SHA 동일, 하네스·e2e 통과 확인.
4. `10-calendar-budget.js` 나누기. 번들 SHA 동일 확인(다르면 되돌리고 4단계로).
5. CLAUDE.md·HARNESS.md·README의 경로와 L4 목록을 새 경로로.
