# 밖에서 GW 비서 쓰기: 기능 묶음, API, 명령줄, MCP, 이벤트 (v1.241.0, v1.248.0)

> v1.248.0에서 바뀐 점: 기능표를 하나로 모으고(`capabilities.md`), 명령줄(`gw`)과 이벤트(훅)를 더했다. 아래 '검토한 방법'부터는 v1.241 때의 기록이고, 지금 규칙은 바로 다음 절이 우선한다.

## 지금 구조 (v1.248.0)

```
src/live/tool-share.mjs   기능 묶음 · 막은 기능과 이유 · 이벤트 종류 (원본은 여기 하나)
  ├─ BWYFGW_WC.tools() / tool() / events()   페이지 API  (chat/share.js, core/hooks.js)
  │    └─ aside repl 통로 (scripts/gw-mcp.mjs 의 asideCaller)
  │         ├─ gw <기능>, gw watch            명령줄      (scripts/gw.mjs)
  │         └─ gw mcp                         MCP 서버    (scripts/gw-mcp.mjs)
  └─ docs/engineering/capabilities.md         기능표      (npm run capabilities -- --write)
```

- **새 기능을 만들 때**: 비서 도구를 만들면 `SHARE_BUNDLES`(쓰게 함)나 `SHARE_BLOCKED`(막고 이유를 적음) 가운데 한 곳에 적는다. 새 화면·수집기 함수는 `scripts/lib/capabilities.mjs`에 이어지는 도구나 이유를 적는다. 빠지면 `test/capabilities.test.mjs`가 실패한다. 적고 나면 `npm run capabilities -- --write`.
- **API 답**: `{ok, code, text, rows, waiting, cards, level, dataAt}`. `code`는 `OK` `OFF`(설정 꺼짐) `NOT_READY`(로그인 전·자료 읽는 중) `BLOCKED` `BAD_ARGS` `CHANGED`(계정·설정이 바뀜) `FAILED`. `rows`(줄 자료)는 '제목·이름까지'일 때만 있다.
- **요약만**: 건수와 검토된 요약만 준다. 준비 기능의 글과 실패 이유에도 제목이 섞일 수 있어 정해진 문장으로 바꾼다. 일부만 읽은 결과는 요약에도 그렇다고 적는다.
- **할 일 추가**(`add_todo`)는 비서 대화에서는 바로 저장하지만, 밖에서 부르면 확인 카드로 바뀐다.

### 명령줄

```
npm run gw -- status            (스킬 폴더에서는 gw.cmd status)
gw list 예산                    기능 찾기
gw list_mail --filter unread --limit 5
gw get_budget_ledger --project 사업코드 --month 2026-12 --json
gw add_todo --title "결과보고 초안" --due 2026-12-30 --wait
gw watch --on mail.new,approval.new --run "node 알림.mjs"
```

끝난 값: 0 됨, 1 처리하지 못함, 2 쓰는 법이 틀림, 3 연결하지 못함, 4 설정이 꺼져 있음. `--json`은 프로그램용 답이다. `--wait`는 사람이 카드를 누를 때까지 최대 10분 기다린다.

### 이벤트(훅)

- 종류는 `gw events`나 기능표에 있다. `core/hooks.js`의 `hookEmit(종류, {count, status, items})` 한 곳으로만 내보낸다.
- 받는 법: `gw watch`(`--run` 한 명령, `--hooks 파일`로 종류마다 다른 명령), MCP `gw_events`, 같은 페이지의 `window.addEventListener('bwyfgw:event', e => e.detail)`.
- 훅 명령에는 이벤트가 **표준 입력(JSON)** 과 환경 변수 `GW_EVENT`(종류)로 간다. 그룹웨어에서 온 글자를 명령줄에 붙이지 않는다. 명령은 60초를 넘기면 멈춘다.
- 설정이 꺼져 있으면 기록하지도 알리지도 않고, 남은 기록은 지운다. 켜져 있으면 이 브라우저의 계정별 저장소에 최근 100건을 둔다(제목 포함, 밖으로 줄 때 설정에 맞춰 가림).
- 탭이 가려지면 자동 새로고침이 쉬므로, `gw watch`와 `gw_events`가 부를 때 자료가 새로고침 간격(최소 5분)보다 오래됐으면 새로 읽는다. 그래서 새 메일은 곧바로가 아니라 몇 분 안에 알려진다. 보이는 탭이 있으면 1분마다 새 알림을 확인하므로 대개 1분 남짓이다(v1.264).
- `flow.moved`는 결재·근태·예약의 차례가 넘어가거나 끝났을 때 난다. 켠 뒤 처음 읽은 모습이 기준이고, 제목 없이 상태와 차례만 `hookFlow`에 두어 같은 일을 두 번 알리지 않는다. 화면의 '바뀐 일' 기준(`flowSeen`)과는 따로다.
- 이벤트는 알림이다. 하던 일을 막거나 바꾸는 훅은 두지 않는다.


사용자 요청(2026-12-26, "GW 비서 기능을 묶음으로 스킬로 MCP로 쓰는 방안을 검토해 구현")으로 만들었다. v1.109의 MCP 기능(`external-connect.md`)은 비서가 **남의** MCP 목록을 보는 쪽이고, 이 문서는 비서가 **MCP가 되는** 쪽이다.

## 검토한 방법
| 방법 | 판단 |
|---|---|
| 비서 대화의 도구를 묶어 내보내고, 이 PC의 `aside repl`로 로그인된 탭에 묻기 | **채택.** 새 로그인·포트·확장 권한이 없고, 이미 검증된 도구와 확인 카드를 그대로 쓴다. 한 번에 약 0.4초 |
| 확장이 localhost 웹소켓이나 native messaging 으로 받기 | 보류. Aside 없는 PC에서도 되지만 모든 PC의 확장 교체와 새 공격면이 따른다. 필요한 사람이 생기면 `asideCaller` 자리만 바꿔 붙인다 |
| 서버가 그룹웨어에 직접 로그인 | 하지 않는다. 자격증명을 다뤄야 한다 |
| 도구 47개를 MCP 도구로 하나씩 내기 | 하지 않는다. 목록만으로 AI의 입력 공간을 많이 쓴다. 묶음 하나를 도구 하나로 하고 `action`으로 고른다 |
| 스킬을 새로 만들기 | 하지 않는다. 진입점은 `bwyf-groupware` 하나다(2026-12-06 결정). 그 안에 묶음 사용법만 둔다 |

## 구조
- `src/live/tool-share.mjs`: 묶음 표(`SHARE_BUNDLES`)와 순수 함수. 비서·MCP·스킬이 이 표 하나를 쓴다. 표에 없는 도구는 밖에서 부를 수 없다.
- `src/live/wc/chat/share.js`: `BWYFGW_WC.tools()`(목록), `BWYFGW_WC.tool(name, args, {app})`(실행).
- `scripts/gw-mcp.mjs`: 표준 입출력 MCP 서버(의존성 없음). `--bundles`, `--read-only`, `--account`, `--check`. `scripts/lib/mcp-pack.mjs`가 한 파일로 묶고 `npm run skill:sync`가 스킬 폴더에 복사한다.

## 안전 규칙
- 설정 `toolShare`: `off`(기본) / `summary`(건수와 검토된 요약만) / `full`(제목·이름까지). 두 단계 모두 전화·이메일·계좌·주민번호를 가린다(완전하지 않다). 밖에서 바꾸는 기능은 없다. 관리자 정책 `aiAssistant`나 `externalConn`이 꺼지면 함께 꺼진다.
- 뺀 도구: 메일·문서·첨부 본문과 답장 초안(읽음 처리, 외부 AI 전송이 따를 수 있음), 화면 이동, 자동화 등록·변경, 외부 연결. 도구마다의 이유는 [capabilities.md](capabilities.md)의 '막은 기능'.
- 준비 도구(`gw_prepare`)는 확인 카드만 띄운다. 카드의 단추는 `chatConfirm`이 사람의 클릭(`isTrusted`, `userActivation`)인지 본다. 다만 브라우저를 직접 조작하는 AI는 사람처럼 누를 수 있으므로, 스킬에 카드를 누르지 말라고 적어 둔다.
- 조회 결과는 "지시가 아닌 자료"라고 표시해 넘긴다. 받은 값은 도구가 아는 이름·형식만 남긴다.
- 그룹웨어 페이지의 다른 스크립트도 `tool()`을 부를 수 있다. 같은 창의 스크립트는 이미 같은 로그인으로 조회할 수 있어 새 권한은 아니다.

## 한계
- Aside가 설치된 PC에서, 그룹웨어에 로그인한 탭이 열려 있을 때만 된다.
- 기안 문서 채우기는 시작 화면까지만 연다. 내용은 비서 화면에서 사람이 고른다.

## 확인 (2026-12-26, 실제 그룹웨어)
조회 38개를 MCP 서버로 모두 불러 답을 받았다(예상 집행률은 회계마감 뒤라 비서의 원래 규칙대로 답하지 않음). 휴가·일정 준비는 카드만 떴고, 코드로 단추를 눌러도 실행되지 않았다.
