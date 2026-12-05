# 화면 조각 영역 경계

자동 생성: `npm run areas:write`. 직접 수정하지 마세요. 공개 이름은 `src/live/wc/areas.json`에서 고치고, 하네스 '영역 경계' 단계가 검사합니다.

## 영역 사이 의존 (다른 영역 이름을 쓰는 종류 수)

| 부르는 쪽 \ 불리는 쪽 | core | home | todo | schedule | attendance | budget | work | drafting | safety | chat | settings |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **core** | · | 8 | 26 | 26 | 3 | 22 | 59 | 10 | 29 | 21 | 28 |
| **home** | 32 | · | 5 | 5 | 1 | 2 | 4 |  | 1 | 5 |  |
| **todo** | 37 | 4 | · |  |  | 3 | 11 |  |  |  |  |
| **schedule** | 26 | 1 |  | · |  |  |  |  | 2 | 2 |  |
| **attendance** | 31 | 4 |  | 4 | · |  | 4 | 4 |  | 2 |  |
| **budget** | 26 | 1 | 7 | 1 |  | · |  | 3 | 1 | 2 |  |
| **work** | 42 | 1 | 5 | 4 | 1 |  | · | 6 | 1 |  |  |
| **drafting** | 19 |  |  |  |  |  | 4 | · | 2 | 1 |  |
| **safety** | 22 |  |  |  |  |  | 1 | 4 | · | 6 |  |
| **chat** | 40 | 4 | 12 | 7 | 4 | 1 | 15 | 6 | 3 | · |  |
| **settings** | 42 | 2 | 1 |  |  |  |  |  | 1 | 13 | · |

## typeof 가드 분류

조각을 따로 떼어 시험하기 때문에 다른 조각의 함수는 `typeof X === 'function'`으로 감싸 부른다. 같은 파일 안의 이름을 감싼 것은 필요 없는 가드이고, 어디에도 정의되지 않은 이름은 브라우저 기본 함수이거나 없어진 함수다.

전체 319: 다른 영역 197, 같은 영역 다른 파일 90, 같은 파일 17, 조각 밖 15.

| 영역 | 가드 | 다른 영역 | 같은 영역 | 같은 파일 | 조각 밖 |
|---|---|---|---|---|---|
| core | 56 | 33 | 15 | 2 | 6 |
| home | 22 | 17 | 4 | 0 | 1 |
| todo | 34 | 22 | 11 | 0 | 1 |
| schedule | 5 | 5 | 0 | 0 | 0 |
| attendance | 23 | 11 | 12 | 0 | 0 |
| budget | 36 | 24 | 11 | 1 | 0 |
| work | 24 | 9 | 5 | 5 | 5 |
| drafting | 16 | 6 | 7 | 3 | 0 |
| safety | 7 | 6 | 0 | 1 | 0 |
| chat | 71 | 43 | 23 | 5 | 0 |
| settings | 25 | 21 | 2 | 0 | 2 |

## 뼈대(core)가 기능 영역을 부르는 곳 (232)

뼈대가 기능을 직접 부르면 기능을 떼거나 바꿀 때 뼈대도 고쳐야 한다. 다음 단계에서 등록 방식으로 바꿀 후보다.

| 이름 | 정의 | 부르는 core 파일 |
|---|---|---|
| `loadAttendance` | attendance/attendance.js | core/events.js, core/overlays.js, core/views.js |
| `quickAttendanceApplication` | attendance/request.js | core/events.js, core/overlays.js |
| `vAttendance` | attendance/attendance.js | core/views.js |
| `BM` | budget/budget-home.js | core/events.js, core/views.js |
| `bmChange` | budget/budget-home.js | core/events.js |
| `bmFilterRows` | budget/budget-home.js | core/events.js, core/timers-keys.js |
| `budgetQuery` | budget/budget.js | core/events.js, core/timers-keys.js |
| `cduInput` | budget/card.js | core/events.js |
| `etxInput` | budget/etax.js | core/events.js |
| `expAdd` | budget/expense.js | core/events.js |
| `expCheck` | budget/expense.js | core/events.js |
| `expClose` | budget/expense.js | core/events.js |
| `expDel` | budget/expense.js | core/events.js |
| `expGo` | budget/expense.js | core/events.js |
| `expImportCard` | budget/expense.js | core/events.js |
| `expImportEtax` | budget/expense.js | core/events.js |
| `expLoadEvidence` | budget/expense.js | core/events.js |
| `expOpen` | budget/expense.js | core/events.js |
| `ledgerView` | budget/budget.js | core/events.js |
| `loadBudget` | budget/budget.js | core/events.js, core/timers-keys.js, core/views.js |
| `loadBudgetAll` | budget/budget.js | core/events.js |
| `loadLedger` | budget/budget.js | core/events.js |
| `loadLedgerAll` | budget/budget.js | core/events.js |
| `loadMonthly` | budget/budget.js | core/events.js |
| `vBudget` | budget/budget.js | core/views.js |
| `aiAsk` | chat/ai.js | core/events.js, core/timers-keys.js |
| `aiClose` | chat/ai.js | core/events.js |
| `aiForget` | chat/ai.js | core/events.js |
| `aiOnUserSwitch` | chat/ai.js | core/storage.js |
| `aiSaveKey` | chat/ai.js | core/events.js, core/timers-keys.js |
| `aiSessKey` | chat/ai.js | core/events.js |
| `aiSetup` | chat/ai.js | core/events.js |
| `aiSwCall` | chat/ai.js | core/events.js |
| `aiUseSw` | chat/ai.js | core/events.js |
| `CHAT_TOOLS` | chat/engine.js | core/usage.js |
| `chatDayTimer` | chat/ui.js | core/lifecycle.js |
| `chatFocusInput` | chat/ui.js | core/events.js |
| `chatKey` | chat/ui.js | core/timers-keys.js |
| `chatSend` | chat/engine.js | core/timers-keys.js |
| `COMMAND_PRESETS` | chat/command-console.js | core/events.js |
| `executeCommandWorkflow` | chat/command-console.js | core/events.js, core/timers-keys.js |
| `getActionHistory` | chat/command-console.js | core/overlays.js |
| `logActionRecord` | chat/command-console.js | core/events.js |
| `openActionHistory` | chat/command-console.js | core/events.js |
| `openAi` | chat/ai.js | core/events.js, core/overlays.js |
| `openCommandConsole` | chat/command-console.js | core/events.js, core/overlays.js |
| `AUTO` | drafting/draft-engine.js | core/events.js, core/timers-keys.js |
| `autoStartDraft` | drafting/payment-goods.js | core/events.js, core/overlays.js |
| `goodsPickPlan` | drafting/payment-goods.js | core/events.js |
| `goodsRun` | drafting/payment-goods.js | core/events.js |
| `openPaymentHub` | drafting/payment-goods.js | core/events.js, core/overlays.js |
| `openResultPlanPicker` | drafting/draft-engine.js | core/events.js, core/overlays.js |
| `payForm` | drafting/payment-goods.js | core/events.js |
| `payPlanChanged` | drafting/payment-goods.js | core/events.js |
| `payRun` | drafting/payment-goods.js | core/events.js |
| `startResultFromPlan` | drafting/draft-engine.js | core/events.js |
| `HOME_ACTS` | home/home-view.js | core/date-picker.js, core/events.js, core/overlays.js, core/timers-keys.js, core/usage.js |
| `homeLiveTick` | home/home-view.js | core/motion.js |
| `homeNowMin` | home/home-view.js | core/motion.js |
| `homePartialRefresh` | home/home-view.js | core/views.js |
| `refreshQueue` | home/today.js | core/events.js |
| `todayQueue` | home/today.js | core/events.js, core/views.js |
| `vHome` | home/home-view.js | core/views.js |
| `vToday` | home/today.js | core/views.js |
| `allowed` | safety/governance.js | core/overlays.js, core/timers-keys.js, core/views.js |
| `autoUpdate` | safety/governance.js | core/lifecycle.js |
| `autoUpdateApply` | safety/governance.js | core/lifecycle.js |
| `checkUpdate` | safety/governance.js | core/lifecycle.js |
| `diagChecks` | safety/governance.js | core/events.js |
| `diagText` | safety/governance.js | core/events.js |
| `govAck` | safety/governance.js | core/events.js |
| `govDel` | safety/governance.js | core/events.js |
| `govExportAudit` | safety/governance.js | core/events.js |
| `govPurge` | safety/governance.js | core/lifecycle.js, core/storage.js |
| `govUpdate` | safety/governance.js | core/events.js |
| `openDataCenter` | safety/governance.js | core/events.js, core/overlays.js |
| `openDiag` | safety/governance.js | core/events.js, core/overlays.js |
| `openRecorder` | safety/recorder.js | core/events.js |
| `POLICY` | safety/governance.js | core/lifecycle.js, core/views.js |
| `recAbort` | safety/recorder.js | core/events.js, core/timers-keys.js |
| `recDel` | safety/recorder.js | core/events.js |
| `recDetail` | safety/recorder.js | core/events.js |
| `recExport` | safety/recorder.js | core/events.js |
| `recImport` | safety/recorder.js | core/events.js |
| `recPlay` | safety/recorder.js | core/events.js |
| `recStart` | safety/recorder.js | core/events.js |
| `recStepDel` | safety/recorder.js | core/events.js |
| `recStop` | safety/recorder.js | core/events.js |
| `recVar` | safety/recorder.js | core/events.js |
| `savePendingRecording` | safety/recorder.js | core/events.js |
| `showNoticeIfNeeded` | safety/governance.js | core/lifecycle.js |
| `updateNow` | safety/governance.js | core/events.js |
| `updateStop` | safety/governance.js | core/lifecycle.js |
| `gcalCfg` | schedule/gcal.js | core/events.js |
| `gcalOpenTab` | schedule/gcal.js | core/events.js |
| `gcalSave` | schedule/gcal.js | core/events.js |
| `gsyncPick` | schedule/gsync.js | core/events.js |
| `loadApps` | schedule/calendar.js | core/views.js |
| `monthKey` | schedule/calendar.js | core/events.js |
| `resBook` | schedule/resource.js | core/events.js |
| `resDay` | schedule/resource.js | core/events.js |
| `resDur` | schedule/resource.js | core/events.js |
| `resEnsure` | schedule/resource.js | core/views.js |
| `resFree` | schedule/resource.js | core/events.js |
| `resGo` | schedule/resource.js | core/events.js |
| `resHistory` | schedule/resource.js | core/events.js |
| `resMineMore` | schedule/resource.js | core/events.js |
| `resPaintStatus` | schedule/resource.js | core/events.js |
| `resPChange` | schedule/resource.js | core/events.js |
| `resPDur` | schedule/resource.js | core/events.js |
| `resReload` | schedule/resource.js | core/events.js |
| `resSel` | schedule/resource.js | core/events.js |
| `resState` | schedule/resource.js | core/events.js |
| `resSyncForm` | schedule/resource.js | core/events.js |
| `teamCfg` | schedule/calendar.js | core/events.js |
| `vCalendar` | schedule/calendar.js | core/views.js |
| `vGcal` | schedule/gcal.js | core/views.js |
| `vGsync` | schedule/gsync.js | core/views.js |
| `vResource` | schedule/resource.js | core/views.js |
| `autoChange` | settings/automation.js | core/events.js |
| `autoFormInput` | settings/automation.js | core/events.js |
| `autoStartTimer` | settings/automation.js | core/lifecycle.js |
| `autoTimer` | settings/automation.js | core/lifecycle.js |
| `briefExportHtml` | settings/report-settings.js | core/events.js |
| `briefExportText` | settings/report-settings.js | core/events.js |
| `briefFrame` | settings/report-settings.js | core/events.js |
| `briefHtml` | settings/report-settings.js | core/events.js, core/overlays.js |
| `budgetRowAdd` | settings/report-settings.js | core/events.js |
| `budgetRowDel` | settings/report-settings.js | core/events.js |
| `notifyTest` | settings/report-settings.js | core/events.js |
| `renderBriefFrame` | settings/report-settings.js | core/events.js, core/views.js |
| `reportCollectedAt` | settings/report-settings.js | core/overlays.js |
| `resetDoneMarks` | settings/report-settings.js | core/events.js |
| `saveBudgetRows` | settings/report-settings.js | core/events.js |
| `saveSettingField` | settings/report-settings.js | core/events.js |
| `settingsDefaults` | settings/report-settings.js | core/events.js |
| `settingsExport` | settings/report-settings.js | core/events.js |
| `settingsFind` | settings/report-settings.js | core/events.js |
| `settingsImport` | settings/report-settings.js | core/events.js |
| `settingsJump` | settings/report-settings.js | core/events.js |
| `settingsSecDefaults` | settings/report-settings.js | core/events.js |
| `urgentWordAdd` | settings/report-settings.js | core/events.js, core/timers-keys.js |
| `urgentWordDel` | settings/report-settings.js | core/events.js |
| `vReport` | settings/report-settings.js | core/views.js |
| `vSettings` | settings/report-settings.js | core/views.js |
| `weeklyExportText` | settings/report-settings.js | core/events.js |
| `weeklyHtml` | settings/report-settings.js | core/events.js |
| `addTodo` | todo/hide-snooze-undo.js | core/events.js, core/timers-keys.js |
| `addTodoFromInput` | todo/hide-snooze-undo.js | core/events.js, core/timers-keys.js |
| `finishFocus` | todo/hide-snooze-undo.js | core/events.js |
| `focusNext` | todo/hide-snooze-undo.js | core/events.js, core/timers-keys.js |
| `focusOpen` | todo/hide-snooze-undo.js | core/events.js |
| `focusPrev` | todo/hide-snooze-undo.js | core/events.js, core/timers-keys.js |
| `hide` | todo/hide-snooze-undo.js | core/events.js, core/timers-keys.js |
| `markDoneKeys` | todo/hide-snooze-undo.js | core/events.js, core/timers-keys.js |
| `pushUndo` | todo/hide-snooze-undo.js | core/data.js, core/events.js |
| `selInfo` | todo/hide-snooze-undo.js | core/events.js |
| `snooze` | todo/hide-snooze-undo.js | core/events.js, core/timers-keys.js |
| `startFocus` | todo/hide-snooze-undo.js | core/events.js, core/overlays.js, core/timers-keys.js |
| `stopFocus` | todo/hide-snooze-undo.js | core/events.js, core/lifecycle.js, core/timers-keys.js, core/views.js |
| `TD` | todo/todo.js | core/views.js |
| `todoAddFrom` | todo/todo.js | core/events.js |
| `todoChange` | todo/todo.js | core/events.js |
| `todoEnter` | todo/todo.js | core/timers-keys.js |
| `todoGwOk` | todo/todo.js | core/events.js |
| `todoInput` | todo/todo.js | core/events.js |
| `todoKanbanDrop` | todo/todo-views.js | core/events.js |
| `todoNavDue` | todo/todo.js | core/views.js |
| `todoOpen` | todo/todo.js | core/events.js |
| `todoSave` | todo/todo.js | core/events.js |
| `todoWeeklyFor` | todo/todo.js | core/overlays.js |
| `undo` | todo/hide-snooze-undo.js | core/events.js, core/timers-keys.js |
| `vMyTodo` | todo/todo.js | core/views.js |
| `autoFillAtt` | work/mail-compose.js | core/events.js |
| `autoFillMail` | work/mail-compose.js | core/events.js |
| `boardMove` | work/search-board.js | core/events.js |
| `carrySearchInputs` | work/search-board.js | core/views.js |
| `dfAct` | work/docs.js | core/events.js |
| `dfChange` | work/docs.js | core/events.js |
| `dfRefreshList` | work/docs.js | core/events.js |
| `dfRun` | work/docs.js | core/timers-keys.js |
| `dfState` | work/docs.js | core/events.js |
| `downloadMailFile` | work/detail-pane.js | core/events.js |
| `dropTo` | work/search-board.js | core/events.js |
| `dueError` | work/search-board.js | core/events.js |
| `enterAttachmentPreview` | work/detail-pane.js | core/events.js |
| `findDoc` | work/detail-pane.js | core/data.js, core/events.js |
| `findMail` | work/detail-pane.js | core/data.js, core/events.js |
| `leavePane` | work/detail-pane.js | core/events.js, core/lifecycle.js, core/views.js |
| `loadApprovalMore` | work/approval-mail.js | core/events.js |
| `loadCaseFlow` | work/search-board.js | core/events.js |
| `loadMailDetail` | work/detail-pane.js | core/events.js |
| `loadNotifications` | work/notifications-people.js | core/events.js, core/views.js |
| `mailSnapshot` | work/approval-mail.js | core/views.js |
| `mailToDraft` | work/detail-pane.js | core/events.js |
| `notificationsBackground` | work/notifications-people.js | core/views.js |
| `notificationsPage` | work/notifications-people.js | core/events.js |
| `notificationsSearch` | work/notifications-people.js | core/events.js, core/timers-keys.js |
| `NTF` | work/notifications-people.js | core/data.js, core/events.js, core/overlays.js, core/views.js |
| `ntfPopHtml` | work/notifications-people.js | core/overlays.js |
| `ntfPopRefresh` | work/notifications-people.js | core/events.js, core/overlays.js |
| `ntfUnread` | work/notifications-people.js | core/views.js |
| `openItem` | work/detail-pane.js | core/events.js, core/timers-keys.js |
| `openNotification` | work/notifications-people.js | core/events.js |
| `openUnreadMail` | work/approval-mail.js | core/events.js |
| `openUrl` | work/detail-pane.js | core/events.js, core/overlays.js |
| `openWindow` | work/detail-pane.js | core/events.js, core/timers-keys.js |
| `paneInfo` | work/detail-pane.js | core/events.js |
| `parseDue` | work/search-board.js | core/events.js |
| `PEOPLE` | work/notifications-people.js | core/data.js, core/events.js, core/timers-keys.js |
| `peopleDept` | work/notifications-people.js | core/events.js |
| `peopleFilterRows` | work/notifications-people.js | core/events.js |
| `peopleLoadTree` | work/notifications-people.js | core/events.js |
| `peopleSearch` | work/notifications-people.js | core/events.js, core/timers-keys.js |
| `personMail` | work/notifications-people.js | core/events.js |
| `prepareMyReceipt` | work/receipt.js | core/events.js |
| `relatedQ` | work/detail-pane.js | core/events.js |
| `renderPane` | work/detail-pane.js | core/events.js, core/views.js |
| `returnFromAttachmentPreview` | work/detail-pane.js | core/events.js |
| `returnFromOriginalScreen` | work/detail-pane.js | core/events.js, core/timers-keys.js |
| `runMailSearch` | work/approval-mail.js | core/timers-keys.js |
| `runSearch` | work/search-board.js | core/events.js, core/overlays.js, core/timers-keys.js |
| `searchFromInputs` | work/search-board.js | core/events.js, core/timers-keys.js |
| `searchMore` | work/search-board.js | core/events.js |
| `selectAction` | work/detail-pane.js | core/events.js, core/overlays.js, core/views.js |
| `vApproval` | work/approval-mail.js | core/views.js |
| `vBoard` | work/search-board.js | core/views.js |
| `vDocs` | work/docs.js | core/views.js |
| `vMail` | work/approval-mail.js | core/views.js |
| `vNotifications` | work/notifications-people.js | core/views.js |
| `vPeople` | work/notifications-people.js | core/views.js |
| `vSearch` | work/search-board.js | core/views.js |

## 영역별 공개 이름

### home: 홈: 먼저 할 일, 오늘 현황(핵심 4), 홈 카드

공개 이름 14개.

| 이름 | 정의 | 쓰는 영역 |
|---|---|---|
| `actionRow` | home/today.js | attendance |
| `HOME_ACTS` | home/home-view.js | attendance, budget, chat, core, schedule, settings, todo |
| `homeData` | home/home-view.js | chat |
| `homeHm` | home/home-view.js | attendance |
| `homeLiveTick` | home/home-view.js | core |
| `homeNowMin` | home/home-view.js | attendance, chat, core |
| `homePartialRefresh` | home/home-view.js | core, settings, todo |
| `homeReplaceHtml` | home/home-view.js | chat |
| `refreshQueue` | home/today.js | core, todo |
| `shortWhen` | home/today.js | work |
| `todayQueue` | home/today.js | core |
| `todoSrcSeg` | home/today.js | todo |
| `vHome` | home/home-view.js | core |
| `vToday` | home/today.js | core |

### todo: 할 일: 그룹웨어 ToDo 연동, 숨김·미루기·되돌리기, 칸반·일정표

공개 이름 36개.

| 이름 | 정의 | 쓰는 영역 |
|---|---|---|
| `addTodo` | todo/hide-snooze-undo.js | chat, core, work |
| `addTodoFromInput` | todo/hide-snooze-undo.js | core, work |
| `finishFocus` | todo/hide-snooze-undo.js | core |
| `focusBar` | todo/hide-snooze-undo.js | work |
| `focusNext` | todo/hide-snooze-undo.js | core |
| `focusOpen` | todo/hide-snooze-undo.js | core |
| `focusPrev` | todo/hide-snooze-undo.js | core |
| `hide` | todo/hide-snooze-undo.js | core |
| `markDoneKeys` | todo/hide-snooze-undo.js | chat, core |
| `personalHomeDue` | todo/todo-views.js | chat, home |
| `personalTodoIncomplete` | todo/todo-views.js | home |
| `pushUndo` | todo/hide-snooze-undo.js | core, settings, work |
| `selInfo` | todo/hide-snooze-undo.js | core |
| `snooze` | todo/hide-snooze-undo.js | chat, core |
| `startFocus` | todo/hide-snooze-undo.js | core |
| `stopFocus` | todo/hide-snooze-undo.js | core |
| `TD` | todo/todo.js | budget, chat, core, home |
| `todoAddFrom` | todo/todo.js | chat, core |
| `todoBriefLines` | todo/todo.js | chat |
| `todoChange` | todo/todo.js | core |
| `todoCreate` | todo/todo.js | budget |
| `todoEnter` | todo/todo.js | core |
| `todoFind` | todo/todo.js | budget |
| `todoGwOk` | todo/todo.js | chat, core |
| `todoInput` | todo/todo.js | core |
| `todoKanbanDrop` | todo/todo-views.js | core |
| `todoLoad` | todo/todo.js | budget, chat, home |
| `todoNavDue` | todo/todo.js | core |
| `todoOpen` | todo/todo.js | budget, chat, core |
| `todoRow` | todo/todo.js | home |
| `todoSave` | todo/todo.js | budget, core |
| `todoToggle` | todo/todo.js | budget, work |
| `todoWeeklyFor` | todo/todo.js | chat, core |
| `todoWrapOpen` | todo/todo-views.js | chat |
| `undo` | todo/hide-snooze-undo.js | core |
| `vMyTodo` | todo/todo.js | core |

### schedule: 일정·예약: 달력, 직원 근태 레이어, 자원 예약, 구글 캘린더

공개 이름 35개.

| 이름 | 정의 | 쓰는 영역 |
|---|---|---|
| `appInfoHtml` | schedule/calendar.js | attendance, work |
| `appsReady` | schedule/calendar.js | attendance |
| `effDept` | schedule/calendar.js | home |
| `ensureTeam` | schedule/calendar.js | chat, home |
| `gcalCfg` | schedule/gcal.js | core |
| `gcalOpenTab` | schedule/gcal.js | core |
| `gcalSave` | schedule/gcal.js | core |
| `gsyncGet` | schedule/gsync.js | chat |
| `gsyncMd` | schedule/gsync.js | chat |
| `gsyncPick` | schedule/gsync.js | core |
| `loadApps` | schedule/calendar.js | attendance, chat, core, work |
| `monthKey` | schedule/calendar.js | core |
| `myAppInfos` | schedule/calendar.js | attendance, chat, work |
| `myDept` | schedule/calendar.js | budget, chat, work |
| `resBook` | schedule/resource.js | core |
| `resDay` | schedule/resource.js | core |
| `resDur` | schedule/resource.js | core |
| `resEnsure` | schedule/resource.js | core |
| `resFree` | schedule/resource.js | core |
| `resGo` | schedule/resource.js | core |
| `resHistory` | schedule/resource.js | core |
| `resInvalidate` | schedule/resource.js | home |
| `resMineMore` | schedule/resource.js | core |
| `resPaintStatus` | schedule/resource.js | core |
| `resPChange` | schedule/resource.js | core |
| `resPDur` | schedule/resource.js | core |
| `resReload` | schedule/resource.js | core |
| `resSel` | schedule/resource.js | core |
| `resState` | schedule/resource.js | chat, core, home |
| `resSyncForm` | schedule/resource.js | core |
| `teamCfg` | schedule/calendar.js | core, home |
| `vCalendar` | schedule/calendar.js | core |
| `vGcal` | schedule/gcal.js | core |
| `vGsync` | schedule/gsync.js | core |
| `vResource` | schedule/resource.js | core |

### attendance: 근태·연차: 근태 화면, 근태 신청 준비, 근무시간 표

공개 이름 7개.

| 이름 | 정의 | 쓰는 영역 |
|---|---|---|
| `attPickBinder` | attendance/request.js | work |
| `attTodayText` | attendance/attendance.js | chat, home |
| `leaveTypesText` | attendance/attendance.js | chat |
| `loadAttendance` | attendance/attendance.js | core |
| `quickAttendanceApplication` | attendance/request.js | chat, core |
| `vAttendance` | attendance/attendance.js | core |
| `workHoursToDate` | attendance/work-hours.js | chat |

### budget: 예산 집행: 사업·과목 조회, 결의 내역, 집행 계획, 카드·세금계산서, 지출 확인

공개 이름 28개.

| 이름 | 정의 | 쓰는 영역 |
|---|---|---|
| `BM` | budget/budget-home.js | core |
| `bmChange` | budget/budget-home.js | core |
| `bmFilterRows` | budget/budget-home.js | core |
| `bmName` | budget/budget-home.js | home |
| `bpChange` | budget/plan.js | todo |
| `bpEnsurePinnedRows` | budget/plan.js | todo |
| `bpForecastFor` | budget/plan.js | chat |
| `bpRows` | budget/plan.js | todo |
| `budgetQuery` | budget/budget.js | core |
| `CDU` | budget/card.js | home |
| `cduInput` | budget/card.js | core |
| `etxInput` | budget/etax.js | core |
| `expAdd` | budget/expense.js | core |
| `expCheck` | budget/expense.js | core |
| `expClose` | budget/expense.js | core |
| `expDel` | budget/expense.js | core |
| `expGo` | budget/expense.js | core |
| `expImportCard` | budget/expense.js | core |
| `expImportEtax` | budget/expense.js | core |
| `expLoadEvidence` | budget/expense.js | core |
| `expOpen` | budget/expense.js | core |
| `ledgerView` | budget/budget.js | core |
| `loadBudget` | budget/budget.js | core |
| `loadBudgetAll` | budget/budget.js | core |
| `loadLedger` | budget/budget.js | core |
| `loadLedgerAll` | budget/budget.js | core |
| `loadMonthly` | budget/budget.js | core |
| `vBudget` | budget/budget.js | core |

### work: 결재·메일·문서: 목록, 처리 창, 메일 쓰기, 접수 준비, 통합검색, 알림·사람 찾기

공개 이름 65개.

| 이름 | 정의 | 쓰는 영역 |
|---|---|---|
| `autoFillAtt` | work/mail-compose.js | core |
| `autoFillMail` | work/mail-compose.js | chat, core |
| `boardMove` | work/search-board.js | core |
| `BUCKET_NAME` | work/search-board.js | home |
| `carrySearchInputs` | work/search-board.js | core |
| `clearDirtyWhenGone` | work/detail-pane.js | chat |
| `dfAct` | work/docs.js | core |
| `dfChange` | work/docs.js | core |
| `dfRefreshList` | work/docs.js | core |
| `dfRun` | work/docs.js | core |
| `dfState` | work/docs.js | core |
| `downloadMailFile` | work/detail-pane.js | core |
| `dropTo` | work/search-board.js | core |
| `dueError` | work/search-board.js | core, todo |
| `enterAttachmentPreview` | work/detail-pane.js | core |
| `findDoc` | work/detail-pane.js | core |
| `findMail` | work/detail-pane.js | chat, core, todo |
| `kb` | work/detail-pane.js | attendance, chat |
| `leavePane` | work/detail-pane.js | chat, core, safety, todo |
| `loadApprovalMore` | work/approval-mail.js | core |
| `loadCaseFlow` | work/search-board.js | core |
| `loadMailDetail` | work/detail-pane.js | chat, core |
| `loadNotifications` | work/notifications-people.js | core |
| `mailSnapshot` | work/approval-mail.js | chat, core, home |
| `mailToDraft` | work/detail-pane.js | chat, core |
| `markPaneDirty` | work/detail-pane.js | attendance, chat, drafting |
| `marksRead` | work/detail-pane.js | chat, todo |
| `notificationsBackground` | work/notifications-people.js | core |
| `notificationsPage` | work/notifications-people.js | core |
| `notificationsSearch` | work/notifications-people.js | core |
| `NTF` | work/notifications-people.js | core |
| `ntfPopHtml` | work/notifications-people.js | core |
| `ntfPopRefresh` | work/notifications-people.js | core |
| `ntfUnread` | work/notifications-people.js | core |
| `openItem` | work/detail-pane.js | core, todo |
| `openNotification` | work/notifications-people.js | core |
| `openUnreadMail` | work/approval-mail.js | core, home |
| `openUrl` | work/detail-pane.js | attendance, chat, core, drafting, todo |
| `openWindow` | work/detail-pane.js | core, todo |
| `paneInfo` | work/detail-pane.js | core, todo |
| `parseDue` | work/search-board.js | core, todo |
| `PEOPLE` | work/notifications-people.js | core |
| `peopleDept` | work/notifications-people.js | core |
| `peopleFilterRows` | work/notifications-people.js | core |
| `peopleLoadTree` | work/notifications-people.js | core |
| `peopleSearch` | work/notifications-people.js | core |
| `personMail` | work/notifications-people.js | core |
| `prepareMyReceipt` | work/receipt.js | core |
| `relatedQ` | work/detail-pane.js | core |
| `renderPane` | work/detail-pane.js | attendance, chat, core, drafting, todo |
| `returnFromAttachmentPreview` | work/detail-pane.js | core |
| `returnFromOriginalScreen` | work/detail-pane.js | core |
| `runMailSearch` | work/approval-mail.js | core |
| `runSearch` | work/search-board.js | chat, core, drafting |
| `searchFromInputs` | work/search-board.js | core |
| `searchMore` | work/search-board.js | core |
| `secureMailOn` | work/detail-pane.js | chat |
| `selectAction` | work/detail-pane.js | chat, core, home, todo |
| `vApproval` | work/approval-mail.js | core |
| `vBoard` | work/search-board.js | core |
| `vDocs` | work/docs.js | core |
| `vMail` | work/approval-mail.js | core |
| `vNotifications` | work/notifications-people.js | core |
| `vPeople` | work/notifications-people.js | core |
| `vSearch` | work/search-board.js | core |

### drafting: 기안 준비: 기안 패턴 학습·자동 입력, 지급·물품, 운영계획, 결과보고

공개 이름 20개.

| 이름 | 정의 | 쓰는 영역 |
|---|---|---|
| `AUTO` | drafting/draft-engine.js | attendance, chat, core, safety |
| `autoStartDraft` | drafting/payment-goods.js | chat, core |
| `fillDraft` | drafting/draft-engine.js | work |
| `goodsPickPlan` | drafting/payment-goods.js | core |
| `goodsRun` | drafting/payment-goods.js | core |
| `installGuard` | drafting/draft-engine.js | attendance, chat, safety |
| `learning` | drafting/draft-engine.js | safety |
| `learnPatterns` | drafting/draft-engine.js | budget |
| `openDraftFrame` | drafting/draft-engine.js | work |
| `openPaymentHub` | drafting/payment-goods.js | budget, core |
| `openResultPlanPicker` | drafting/draft-engine.js | chat, core |
| `patLoad` | drafting/draft-engine.js | budget |
| `patModel` | drafting/draft-engine.js | work |
| `payForm` | drafting/payment-goods.js | core |
| `payPlanChanged` | drafting/payment-goods.js | core |
| `payRun` | drafting/payment-goods.js | core |
| `showDraftReport` | drafting/draft-engine.js | work |
| `startResultFromPlan` | drafting/draft-engine.js | core |
| `wait` | drafting/draft-engine.js | attendance, chat, safety, work |
| `waitFor` | drafting/draft-engine.js | attendance, chat, work |

### safety: 안전·관리: 기록기, 거버넌스(정책·데이터 관리·진단·업데이트)

공개 이름 31개.

| 이름 | 정의 | 쓰는 영역 |
|---|---|---|
| `allowed` | safety/governance.js | chat, core, home, schedule, settings |
| `autoUpdate` | safety/governance.js | core |
| `autoUpdateApply` | safety/governance.js | core |
| `checkUpdate` | safety/governance.js | core |
| `diagChecks` | safety/governance.js | core |
| `diagText` | safety/governance.js | core |
| `gated` | safety/governance.js | budget, chat, drafting, schedule |
| `govAck` | safety/governance.js | core |
| `govDel` | safety/governance.js | core |
| `govExportAudit` | safety/governance.js | core |
| `govPurge` | safety/governance.js | core |
| `govUpdate` | safety/governance.js | core |
| `openDataCenter` | safety/governance.js | core |
| `openDiag` | safety/governance.js | core |
| `openRecorder` | safety/recorder.js | core |
| `POLICY` | safety/governance.js | chat, core, drafting |
| `recAbort` | safety/recorder.js | core |
| `recDel` | safety/recorder.js | core |
| `recDetail` | safety/recorder.js | core |
| `recExport` | safety/recorder.js | core |
| `recImport` | safety/recorder.js | core |
| `recorder` | safety/recorder.js | work |
| `recPlay` | safety/recorder.js | core |
| `recStart` | safety/recorder.js | core |
| `recStepDel` | safety/recorder.js | core |
| `recStop` | safety/recorder.js | core |
| `recVar` | safety/recorder.js | core |
| `savePendingRecording` | safety/recorder.js | core |
| `showNoticeIfNeeded` | safety/governance.js | core |
| `updateNow` | safety/governance.js | core |
| `updateStop` | safety/governance.js | core |

### chat: 비서 대화·AI: 대화 화면, 엔진, 도구, 이해 기능, AI 지시창

공개 이름 35개.

| 이름 | 정의 | 쓰는 영역 |
|---|---|---|
| `aiAsk` | chat/ai.js | core |
| `aiClose` | chat/ai.js | core |
| `aiForget` | chat/ai.js | core |
| `aiOnUserSwitch` | chat/ai.js | core |
| `aiSaveKey` | chat/ai.js | core |
| `aiSessKey` | chat/ai.js | core |
| `aiSetup` | chat/ai.js | core |
| `aiStatusLine` | chat/ai.js | settings |
| `aiSwCall` | chat/ai.js | core |
| `aiSwErrMsg` | chat/ai.js | safety |
| `aiSwState` | chat/ai.js | safety, settings |
| `aiUseSw` | chat/ai.js | core, safety, settings |
| `CHAT_AUTO_BLOCK` | chat/engine.js | settings |
| `CHAT_TOOLS` | chat/engine.js | core, settings |
| `chatCut` | chat/tools-more.js | settings |
| `chatDayTimer` | chat/ui.js | core |
| `chatFocusInput` | chat/ui.js | core |
| `chatKey` | chat/ui.js | core |
| `chatRefresh` | chat/ui.js | home, settings |
| `chatRegisterTool` | chat/engine.js | budget, settings |
| `chatSave` | chat/engine.js | settings |
| `chatSend` | chat/engine.js | core, home, settings |
| `chatState` | chat/engine.js | home, settings |
| `chatView` | chat/ui.js | home |
| `COMMAND_PRESETS` | chat/command-console.js | core |
| `cuRiskItemsCached` | chat/quality.js | home |
| `executeCommandWorkflow` | chat/command-console.js | core |
| `extInfo` | chat/ai.js | safety, schedule, settings |
| `extOldMsg` | chat/ai.js | safety, settings |
| `getActionHistory` | chat/command-console.js | core |
| `logActionRecord` | chat/command-console.js | attendance, budget, core, drafting, safety, schedule |
| `openActionHistory` | chat/command-console.js | core |
| `openAi` | chat/ai.js | core |
| `openCommandConsole` | chat/command-console.js | core |
| `parseKoreanDate` | chat/command-console.js | attendance |

### settings: 설정·보고서·자동화

공개 이름 28개.

| 이름 | 정의 | 쓰는 영역 |
|---|---|---|
| `autoChange` | settings/automation.js | core |
| `autoFormInput` | settings/automation.js | core |
| `autoStartTimer` | settings/automation.js | core |
| `autoTimer` | settings/automation.js | core |
| `briefExportHtml` | settings/report-settings.js | core |
| `briefExportText` | settings/report-settings.js | core |
| `briefFrame` | settings/report-settings.js | core |
| `briefHtml` | settings/report-settings.js | core |
| `budgetRowAdd` | settings/report-settings.js | core |
| `budgetRowDel` | settings/report-settings.js | core |
| `notifyTest` | settings/report-settings.js | core |
| `renderBriefFrame` | settings/report-settings.js | core |
| `reportCollectedAt` | settings/report-settings.js | core |
| `resetDoneMarks` | settings/report-settings.js | core |
| `saveBudgetRows` | settings/report-settings.js | core |
| `saveSettingField` | settings/report-settings.js | core |
| `settingsDefaults` | settings/report-settings.js | core |
| `settingsExport` | settings/report-settings.js | core |
| `settingsFind` | settings/report-settings.js | core |
| `settingsImport` | settings/report-settings.js | core |
| `settingsJump` | settings/report-settings.js | core |
| `settingsSecDefaults` | settings/report-settings.js | core |
| `urgentWordAdd` | settings/report-settings.js | core |
| `urgentWordDel` | settings/report-settings.js | core |
| `vReport` | settings/report-settings.js | core |
| `vSettings` | settings/report-settings.js | core |
| `weeklyExportText` | settings/report-settings.js | core |
| `weeklyHtml` | settings/report-settings.js | core |
