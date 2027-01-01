# GW 비서 기능표

<!-- npm run capabilities -- --write 로 만든다. 손으로 고치지 않는다. 원본은 src/live/tool-share.mjs 와 scripts/lib/capabilities.mjs -->

비서 도구 79개 가운데 61개를 API·명령줄·MCP에서 똑같이 쓰고, 18개는 이유를 적어 막았다. 이벤트는 12가지다. 쓰는 법은 [share-tools.md](share-tools.md).

## 오늘·할 일 (`gw_today`)

오늘 요약, 브리핑, 처리할 일, 개인 ToDo, 마감, 주간 실적.

| 기능 | 이름 | 값 |
| --- | --- | --- |
| `get_overview` | 오늘 요약 확인 | 오늘 전체 요약 |
| `get_workflow` | 업무 흐름 확인 | 일이 어디서 멈췄고 처리 주체가 누구인지. stage(now\|mine\|check\|other\|done), who, changed(이전 확인 이후 변동 사항만), limit |
| `run_briefing` | 브리핑 준비 | 브리핑. kind(morning\|evening\|week) |
| `plan_priorities` | 우선 처리 업무 정리 | 우선 처리 업무 순서 |
| `list_tasks` | 할 일 확인 | 처리할 일. state(urgent\|todo\|check\|wait\|all), area(결재\|메일\|근태\|공지), need(reply), limit |
| `list_todos` | 내 할 일 보기 | 그룹웨어 개인 ToDo. scope(open\|due\|week\|important\|plan\|done), kind, biz(사업명) |
| `list_deadlines` | 마감 기한 확인 | 다가오는 마감. days, include_overdue, limit |
| `check_risks` | 놓치기 쉬운 일 점검 | 놓치기 쉬운 일 |
| `list_missing_reports` | 결과보고 없는 계획서 | 결과보고가 확인되지 않은 내 계획서(저장된 자료 기준) |
| `list_alerts` | 알림 확인 | 알림. limit |
| `get_weekly_summary` | 주간 실적 정리 | 주간·월간·연간 업무 실적. week(this\|last), period(올해\|작년\|지난달\|12월\|작년 1월부터 3월), draft |
| `get_data_status` | 자료 상태 확인 | 자료 기준 시각과 조회하지 못한 영역 |
| `refresh_data` | 자료 새로 고침 | 그룹웨어 자료를 지금 새로 고침 |
| `list_automations` | 자동화 목록 확인 | 정해 둔 자동화 목록 |

## 메일·결재·문서 (`gw_docs`)

메일 목록, 결재함, 공지·게시판, 문서 검색(목록만, 본문은 읽지 않음).

| 기능 | 이름 | 값 |
| --- | --- | --- |
| `list_mail` | 메일 목록 확인 | 받은 메일 목록. filter(unread\|today\|attach\|recent), from, date, important, limit |
| `list_sent_mail` | 보낸 메일 확인 | 보낸 메일. date, end, query |
| `list_mail_receipts` | 수신확인 | 수신확인. person |
| `list_approvals` | 결재함 확인 | 결재함. queue(pending\|myReceipt\|deptWaiting\|distWaiting\|sendWaiting\|submitted\|viewing\|all), status, limit |
| `get_approval_lines` | 결재라인 확인 | 내 결재라인 |
| `list_binder_docs` | 기록물철 문서 확인 | 기록물철의 문서. name(필수), year |
| `list_notices` | 공지 확인 | 공지. unread, limit |
| `list_board_posts` | 게시판 확인 | 게시판. board, mine, unread |
| `search_documents` | 문서·메일 검색 | 문서·메일·공지 검색. query(필수), scope(all\|approval\|mail\|notice) |
| `list_temp_docs` | 임시보관 문서 확인 | 임시보관 문서. days, query, limit |
| `list_routing` | 배부·접수 이력 확인 | 문서 배부·접수 이력. query, kind(dist\|dept), limit |
| `list_reference` | 부서 참고 확인 | 부서 참고 문서. limit |
| `check_sent_reply` | 보낸메일 답장 확인 | 받은 메일에 답장했는지. query |
| `get_mail_quota` | 메일 용량 확인 | 메일함 용량 |

## 일정·사람·자원 (`gw_schedule`)

그룹웨어 일정, 비는 시간, 직원 근태, 담당자, 차량·회의실 예약 현황(구글 캘린더 제외).

| 기능 | 이름 | 값 |
| --- | --- | --- |
| `get_schedule` | 일정 확인 | 일정. date, days, query, kind, part(am\|pm) |
| `find_free_time` | 비는 시간 찾기 | 비는 시간. date, days |
| `busy_days` | 바쁜 날 확인 | 바쁜 날. free |
| `find_when` | 날짜 찾기 | 행사·업무의 날짜 찾기. query |
| `get_staff_status` | 직원 근태 확인 | 직원 출장·휴가·교육. name, date, days, kind(trip\|leave\|edu) |
| `lookup_person` | 직원 찾기 | 직원 찾기. name(필수) |
| `list_members` | 부서 명단 확인 | 부서 명단. dept |
| `find_owner` | 담당자 찾기 | 담당자 찾기. topic(필수) |
| `get_resource_status` | 자원 예약 현황 | 자원 예약 현황. date, kind(car\|room\|led), resource |
| `list_my_reservations` | 내 자원 예약 확인 | 내가 한 자원 예약. days |

## 내 근태·연차 (`gw_attendance`)

내 근태, 근무시간, 잔여 연차, 휴가 가능 여부, 신청 현황.

| 기능 | 이름 | 값 |
| --- | --- | --- |
| `get_my_attendance` | 내 근태 확인 | 월별 근태. month(YYYY-MM) |
| `get_work_hours` | 근무시간 확인 | 근무시간. today_only, week, last(지난주), leave_time |
| `get_leave_status` | 연차 현황 확인 | 잔여 연차. welfare(복지휴가) |
| `check_leave_day` | 휴가 가능 여부 확인 | 그날 쉬어도 되는지. date(필수), end |
| `list_my_requests` | 내 신청 현황 확인 | 내 근태 신청. limit, latest, pending |

## 예산·지출 (`gw_budget`)

사업별 예산과 집행, 예산 과목 찾기, 예상 집행률, 지출 점검, 결의 전 증빙.

| 기능 | 이름 | 값 |
| --- | --- | --- |
| `get_budget` | 예산 확인 | 사업 예산·집행·잔액. project, month |
| `search_budget` | 예산 과목 찾기 | 예산 과목 찾기. query |
| `budget_forecast` | 예상 집행률 | 예상 집행률. project |
| `get_expense_audit` | 지출 점검 | 지출 점검 |
| `get_unresolved_evidence` | 결의 전 증빙 확인 | 결의 전 카드·세금계산서 |
| `get_budget_ledger` | 예산 집행 내역 확인 | 사업의 집행 내역. project(필수: 코드나 이름), item(예산 과목), month(YYYY-MM), limit |
| `list_expense_docs` | 내 지출결의서 확인 | 내 지출결의서. from, to, state(done\|waiting\|temp\|progress\|other), limit |

## 정책 동향 (`gw_policy`)

비서가 받아 둔 공모·정부 발표·입법예고·시의회 안건·법안(공개 자료).

| 기능 | 이름 | 값 |
| --- | --- | --- |
| `get_policy_trends` | 정책 동향 확인 | 정책 동향. kind(grant\|gov\|notice\|council\|bill), query, limit |

## 신청·기안 준비 (`gw_prepare`)

휴가·출장·시간외 신청, 일정 등록, 할 일 추가, 차량 예약, 새 메일, 기안 시작을 준비한다. 비서 화면에 확인 카드만 띄우며, 사용자가 직접 눌러야 진행된다. 제출·상신·발송은 하지 않는다.

| 기능 | 이름 | 값 |
| --- | --- | --- |
| `prepare_leave_request` | 휴가 신청 준비 | 휴가. date(필수), end_date, kind(연차\|오전반차\|오후반차\|대체휴가\|보상휴가), start, end, reason |
| `prepare_trip_request` | 출장 신청 준비 | 출장. date(필수), end_date, scope(관내\|관외), place, reason, start, end |
| `prepare_overtime_request` | 시간외 신청 준비 | 시간외·휴일근무. date(필수), start, end, reason |
| `add_todo` | 할 일 추가 | 할 일 추가. title(필수), due, kind(보고서\|계획서\|구매\|지급\|제작\|요청\|제출\|회의), biz(사업명) |
| `prepare_schedule` | 일정 등록 준비 | 그룹웨어 일정. title, date, start, end |
| `reserve_vehicle` | 자원 예약 준비 | 차량 예약. date, start, end(모두 필수), resource, title |
| `compose_mail` | 새 메일 작성 준비 | 새 메일. to, subject, body |
| `prepare_draft` | 기안 시작 준비 | 기안 시작. kind(result\|plan\|payment\|goods, 필수) |
| `prepare_approval_queue` | 결재·문서유통 목록 열기 준비 | 결재·접수 목록 열기. queue(필수) |
| `mark_task` | 할 일 표시 준비 | 할 일 완료·보류 표시(비서 목록에서만). action(done\|snooze, 필수), query |

## 막은 기능

| 기능 | 이름 | 이유 |
| --- | --- | --- |
| `read_mail` | 메일 읽고 정리 | 본문이 밖으로 나가고 읽음 표시가 남을 수 있어 비서 화면에서만 합니다. |
| `read_doc` | 문서 읽고 정리 | 본문이 밖으로 나가고 읽음 표시가 남을 수 있어 비서 화면에서만 합니다. |
| `read_attachment` | 첨부 내용 읽기 | 본문이 밖으로 나가고 읽음 표시가 남을 수 있어 비서 화면에서만 합니다. |
| `digest_mail` | 메일 한꺼번에 정리 | 본문이 밖으로 나가고 읽음 표시가 남을 수 있어 비서 화면에서만 합니다. |
| `draft_mail_reply` | 메일 답장 초안 | 본문이 밖으로 나가고 읽음 표시가 남을 수 있어 비서 화면에서만 합니다. |
| `open_view` | 화면 열기 | 사용자가 보던 화면을 바꾸므로 비서 화면에서만 합니다. |
| `open_item` | 항목 열기 | 사용자가 보던 화면을 바꾸므로 비서 화면에서만 합니다. |
| `prepare_task_screen` | 업무 항목 상세 확인 준비 | 사용자가 보던 화면을 바꾸므로 비서 화면에서만 합니다. |
| `small_talk` | 대화 | 비서 대화를 위한 기능이라 밖에서는 필요하지 않습니다. |
| `multi_read` | 여러 가지 함께 확인 | 비서 대화를 위한 기능이라 밖에서는 필요하지 않습니다. |
| `write_text` | 업무 문장 쓰기 | 비서 대화를 위한 기능이라 밖에서는 필요하지 않습니다. |
| `get_weekday` | 요일 확인 | 비서 대화를 위한 기능이라 밖에서는 필요하지 않습니다. |
| `get_capabilities` | 기능 안내 | 비서 대화를 위한 기능이라 밖에서는 필요하지 않습니다. |
| `create_automation` | 자동화 등록 준비 | 자동화 등록과 변경은 비서 화면에서만 합니다. |
| `manage_automation` | 자동화 변경 준비 | 자동화 등록과 변경은 비서 화면에서만 합니다. |
| `get_gcal_access` | 구글 일정 조회 범위 안내 | 구글 캘린더 연동 상태는 비서 설정에서만 봅니다. |
| `get_gcal_sync` | 구글 캘린더 동기화 확인 | 구글 캘린더 연동 상태는 비서 설정에서만 봅니다. |
| `query_external_data` | 외부 연결 조회 | 다른 서비스로 요청이 나가므로 비서 화면에서 직접 확인하고 조회합니다. |

## 이벤트(훅)

| 이벤트 | 언제 |
| --- | --- |
| `mail.new` | 새 메일이 옴 |
| `approval.new` | 새 결재·접수 문서가 옴 |
| `notice.new` | 새 공지가 올라옴 |
| `attendance.new` | 확인할 근태가 생김 |
| `task.urgent` | 새 긴급 업무 발생 |
| `flow.moved` | 결재·근태·예약의 차례가 다음 사람이나 나에게 넘어오거나 종결됨. count, items |
| `todo.due` | 내 할 일의 기한이 다가오거나 지남 |
| `card.closed` | 확인 카드를 누르거나 취소함. status(done\|err\|cancel\|expired) |
| `draft.saved` | 기안이 임시보관문서에 저장됨 |
| `automation.done` | 자동화가 한 번 완료됨. status |
| `data.refreshed` | 그룹웨어 자료를 새로 읽음 |
| `data.failed` | 자료를 조회하지 못함(로그인 만료 포함). areas, status |

## 화면별

| 화면 | 밖에서 쓰는 기능 |
| --- | --- |
| 홈 | `get_overview`, `run_briefing`, `plan_priorities` |
| 흐름·보고 | `get_workflow` |
| 할 일 | `list_tasks`, `list_deadlines`, `mark_task` |
| 일정·예약 | `get_schedule`, `find_free_time`, `prepare_schedule` |
| 근태·연차 | `get_my_attendance`, `get_leave_status`, `prepare_leave_request` |
| 예산 집행 | `get_budget`, `get_budget_ledger`, `get_expense_audit` |
| 결재·메일 | `list_approvals`, `prepare_approval_queue` |
| 정책 동향 | `get_policy_trends` |
| 설정 | 설정은 사람이 비서 화면에서만 바꿉니다. |
| 메일 | `list_mail`, `compose_mail` |
| 알림 | `list_alerts` |
| 게시판 | `list_board_posts`, `list_notices` |
| 통합검색 | `search_documents` |
| 결재문서 찾기 | `search_documents`, `list_binder_docs` |
| 사람·조직 | `lookup_person`, `list_members`, `find_owner` |
| 개인 ToDo | `list_todos`, `add_todo` |
| 보드 | `list_todos` |
| 자원 예약 | `get_resource_status`, `list_my_reservations`, `reserve_vehicle` |
| 구글 캘린더 | 구글 캘린더 일정은 밖으로 내보내지 않습니다. |
| 구글 연동 | 구글 캘린더 일정은 밖으로 내보내지 않습니다. |
| 실적·현황 | `get_overview`, `get_weekly_summary` |
| 보고서 작성 | `get_weekly_summary`, `prepare_draft` |
| 점검·브리핑 | `run_briefing` |
| KPI 마감 | KPI 실적은 개인 전체판에서 KPI 로그인으로만 읽습니다. 비서 도구와 AI에는 넘기지 않고, 저장은 KPI에서 직접 누릅니다. |

## 그룹웨어 조회 함수별

| 수집기 함수 | 밖에서 쓰는 기능 |
| --- | --- |
| `collect` | `refresh_data` |
| `call` | 다른 조회의 재료로만 씁니다. |
| `search` | `search_documents` |
| `tempDocs` | `list_temp_docs` |
| `organizationTree` | `list_members` |
| `organizationMembers` | `list_members`, `lookup_person` |
| `sentMail` | `list_sent_mail` |
| `sentReceipts` | `list_mail_receipts` |
| `approvalLines` | `get_approval_lines` |
| `binderTree` | `list_binder_docs` |
| `binderDocs` | `list_binder_docs` |
| `boardList` | `list_board_posts` |
| `boardPosts` | `list_board_posts` |
| `budgetCatalog` | `get_budget_ledger` |
| `budgetProject` | `get_budget_ledger` |
| `budgetAll` | `search_budget` |
| `budgetLedger` | `get_budget_ledger` |
| `budgetLedgerRange` | `get_unresolved_evidence` |
| `budgetMonthly` | `get_budget_ledger` |
| `cardUsage` | `get_unresolved_evidence` |
| `etaxInvoices` | `get_unresolved_evidence` |
| `expenseList` | `list_expense_docs` |
| `attendanceDays` | `get_my_attendance` |
| `holidays` | 다른 조회의 재료로만 씁니다. |
| `todoAttachmentFile` | 파일·본문은 비서 화면에서만 엽니다. |
| `todoAttachmentView` | 파일·본문은 비서 화면에서만 엽니다. |
| `teamAttendance` | `get_staff_status` |
| `teamPlanned` | `get_staff_status` |
| `scheduleRange` | `get_schedule` |
| `resourceList` | `get_resource_status` |
| `resourceBookings` | `get_resource_status` |
| `resourceDetail` | `reserve_vehicle` |
| `resourceCheck` | `reserve_vehicle` |
| `reserveResource` | `reserve_vehicle` |
| `myReservations` | `list_my_reservations` |
| `todoList` | `list_todos` |
| `todoDetail` | `list_todos` |
| `todoAttachments` | 파일·본문은 비서 화면에서만 엽니다. |
| `todoCreate` | `add_todo` |
| `todoUpdate` | 그룹웨어에 쓰는 함수라 확인 카드나 화면의 단추로만 부릅니다. |
| `todoSetDone` | 그룹웨어에 쓰는 함수라 확인 카드나 화면의 단추로만 부릅니다. |
| `todoSetProgress` | 그룹웨어에 쓰는 함수라 확인 카드나 화면의 단추로만 부릅니다. |
| `todoSetImportance` | 그룹웨어에 쓰는 함수라 확인 카드나 화면의 단추로만 부릅니다. |
| `todoDelete` | 그룹웨어에 쓰는 함수라 확인 카드나 화면의 단추로만 부릅니다. |
| `todoLink` | 다른 조회의 재료로만 씁니다. |
| `todoComments` | 다른 사람이 쓴 글이라 비서 화면에서만 봅니다. |
| `readAlert` | 그룹웨어에 쓰는 함수라 확인 카드나 화면의 단추로만 부릅니다. |
| `routingHistory` | `list_routing` |
| `docLine` | 결재 진행(할 일)과 업무 흐름에서 내 상신문서의 결재선만 읽습니다. |
| `deptDocs` | 업무 흐름의 부서 전체 화면에서만 읽습니다. |
| `submittedRange` | `list_approvals`, `list_my_requests` |
| `approvalPage` | `list_approvals` |
| `approvalFallback` | 다른 조회의 재료로만 씁니다. |
| `docPreview` | 파일·본문은 비서 화면에서만 엽니다. |
| `approvalDocument` | 개인 KPI 월마감 검토함에서 결재함의 완료 원문과 붙임을 조회합니다. |
| `frequentForms` | 다른 조회의 재료로만 씁니다. |
| `findReply` | `check_sent_reply` |
| `mailDetail` | 파일·본문은 비서 화면에서만 엽니다. |
| `mailMark` | 그룹웨어에 쓰는 함수라 확인 카드나 화면의 단추로만 부릅니다. |
| `mailThread` | 메일 창의 [주고받은메일]에서만 봅니다. |
| `mailFile` | 파일·본문은 비서 화면에서만 엽니다. |
| `mailInlineImage` | 파일·본문은 비서 화면에서만 엽니다. |
| `mailAttachment` | 파일·본문은 비서 화면에서만 엽니다. |
| `mailAttachmentPreview` | 파일·본문은 비서 화면에서만 엽니다. |
| `mailAttachmentPages` | 파일·본문은 비서 화면에서만 엽니다. |
| `docAttachmentPages` | 파일·본문은 비서 화면에서만 엽니다. |
| `synapPageImages` | 파일·본문은 비서 화면에서만 엽니다. |
| `saveBlob` | 파일·본문은 비서 화면에서만 엽니다. |
