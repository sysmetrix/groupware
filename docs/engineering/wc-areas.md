# 화면 조각 영역 경계

자동 생성: `npm run areas:write`. 직접 수정하지 마세요. 공개 이름은 `src/live/wc/areas.json`에서 고치고, 하네스 '영역 경계' 단계가 검사합니다.

## 영역 사이 의존 (다른 영역 이름을 쓰는 종류 수)

| 부르는 쪽 \ 불리는 쪽 | core | home | todo | schedule | attendance | budget | work | drafting | safety | chat | settings | report | policy | outlook | monitor |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **core** | · | 12 | 43 | 20 | 3 | 15 | 49 | 6 | 14 | 15 | 14 | 9 | 8 |  | 5 |
| **home** | 49 | · | 19 | 10 | 3 | 5 | 5 | 1 | 1 | 6 |  |  | 2 | 3 |  |
| **todo** | 59 | 7 | · |  |  | 3 | 11 | 2 | 1 |  |  |  | 1 |  |  |
| **schedule** | 42 | 3 | 2 | · |  |  | 3 |  | 2 | 3 |  |  |  |  |  |
| **attendance** | 46 | 4 |  | 11 | · |  | 5 | 4 | 1 | 2 |  |  |  |  |  |
| **budget** | 44 | 2 | 8 | 1 |  | · | 4 | 16 | 1 | 2 |  |  |  |  |  |
| **work** | 68 | 2 | 9 | 4 | 1 |  | · | 6 | 2 | 1 | 1 |  |  |  |  |
| **drafting** | 26 | 1 |  | 1 |  |  | 4 | · | 2 | 6 |  |  |  |  |  |
| **safety** | 31 | 1 | 2 | 1 |  |  | 2 | 5 | · | 6 |  |  |  |  |  |
| **chat** | 50 | 5 | 12 | 10 | 8 | 4 | 21 | 11 | 3 | · | 4 |  |  |  | 2 |
| **settings** | 46 | 2 | 2 | 6 |  | 1 |  |  | 1 | 17 | · |  |  | 1 |  |
| **report** | 39 | 1 | 4 |  |  | 2 | 2 | 3 | 2 | 5 |  | · |  |  |  |
| **policy** | 25 | 2 | 1 |  |  |  |  |  |  |  | 2 |  | · | 1 |  |
| **outlook** | 11 | 2 |  |  |  |  |  |  |  |  |  |  | 3 | · |  |
| **monitor** | 29 | 1 | 5 | 2 |  | 1 |  |  | 1 | 3 |  |  |  |  | · |

## typeof 가드 분류

조각을 따로 떼어 시험하기 때문에 다른 조각의 함수는 `typeof X === 'function'`으로 감싸 부른다. 같은 파일 안의 이름을 감싼 것은 필요 없는 가드이고, 어디에도 정의되지 않은 이름은 브라우저 기본 함수이거나 없어진 함수다.

전체 1183: 다른 영역 617, 같은 영역 다른 파일 452, 같은 파일 69, 조각 밖 45.

| 영역 | 가드 | 다른 영역 | 같은 영역 | 같은 파일 | 조각 밖 |
|---|---|---|---|---|---|
| core | 208 | 123 | 71 | 2 | 12 |
| home | 78 | 61 | 13 | 1 | 3 |
| todo | 149 | 50 | 85 | 11 | 3 |
| schedule | 34 | 31 | 2 | 1 | 0 |
| attendance | 89 | 37 | 51 | 0 | 1 |
| budget | 100 | 54 | 33 | 13 | 0 |
| work | 79 | 41 | 24 | 7 | 7 |
| drafting | 40 | 22 | 11 | 3 | 4 |
| safety | 25 | 10 | 0 | 15 | 0 |
| chat | 189 | 87 | 85 | 15 | 2 |
| settings | 45 | 36 | 5 | 1 | 3 |
| report | 39 | 35 | 4 | 0 | 0 |
| policy | 89 | 15 | 68 | 0 | 6 |
| outlook | 7 | 5 | 0 | 0 | 2 |
| monitor | 12 | 10 | 0 | 0 | 2 |

## 뼈대(core)가 기능 영역을 부르는 곳 (213)

뼈대가 기능을 직접 부르면 기능을 떼거나 바꿀 때 뼈대도 고쳐야 한다. 다음 단계에서 등록 방식으로 바꿀 후보다.

| 이름 | 정의 | 부르는 core 파일 |
|---|---|---|
| `loadAttendance` | attendance/attendance.js | core/overlays.js, core/views.js |
| `quickAttendanceApplication` | attendance/request.js | core/overlays.js |
| `vAttendance` | attendance/attendance.js | core/views.js |
| `BM` | budget/budget-home.js | core/events.js, core/lifecycle.js, core/views.js |
| `bmChange` | budget/budget-home.js | core/events.js |
| `bmFilterRows` | budget/budget-home.js | core/events.js, core/timers-keys.js |
| `budgetPlace` | budget/budget-home.js | core/lifecycle.js |
| `budgetPlaceSet` | budget/budget-home.js | core/lifecycle.js |
| `budgetPlaceShow` | budget/budget-home.js | core/lifecycle.js |
| `budgetPlaceSoft` | budget/budget-home.js | core/lifecycle.js |
| `budgetPlanForget` | budget/plan.js | core/data.js |
| `budgetQuery` | budget/budget.js | core/events.js, core/timers-keys.js |
| `budgetRecall` | budget/budget.js | core/shell.js |
| `cduInput` | budget/card.js | core/events.js |
| `etxInput` | budget/etax.js | core/events.js |
| `exaTimer` | budget/expense-audit.js | core/lifecycle.js |
| `loadBudget` | budget/budget.js | core/events.js, core/shell.js, core/timers-keys.js, core/views.js |
| `vBudget` | budget/budget.js | core/views.js |
| `aiAsk` | chat/ai.js | core/timers-keys.js |
| `aiOnUserSwitch` | chat/ai.js | core/storage.js |
| `aiSaveKey` | chat/ai.js | core/timers-keys.js |
| `CHAT_TOOLS` | chat/engine.js | core/usage.js |
| `chatDayTimer` | chat/ui.js | core/lifecycle.js |
| `chatKey` | chat/ui.js | core/timers-keys.js |
| `chatNoteFromView` | chat/ui.js | core/views.js |
| `chatSend` | chat/engine.js | core/overlays.js |
| `executeCommandWorkflow` | chat/command-console.js | core/timers-keys.js |
| `getActionHistory` | chat/command-console.js | core/overlays.js |
| `openAi` | chat/ai.js | core/overlays.js |
| `openCommandConsole` | chat/command-console.js | core/overlays.js |
| `shareGate` | chat/share.js | core/hooks.js |
| `shareLevel` | chat/share.js | core/hooks.js |
| `teamAreaBtn` | chat/team.js | core/views.js |
| `AUTO` | drafting/draft-engine.js | core/events.js, core/timers-keys.js |
| `autoStartDraft` | drafting/payment-goods.js | core/overlays.js |
| `openPaymentHub` | drafting/payment-goods.js | core/overlays.js |
| `openResultPlanPicker` | drafting/draft-engine.js | core/overlays.js |
| `payPlanChanged` | drafting/payment-goods.js | core/events.js |
| `payRowsFollowPlan` | drafting/payment-goods.js | core/events.js |
| `HOME_ACTS` | home/home-view.js | core/date-picker.js, core/events.js, core/fav-box.js, core/fav-sync.js, core/fav.js, core/lifecycle.js, core/overlays.js, core/timers-keys.js, core/usage.js, core/views.js |
| `homeEditKey` | home/home-view.js | core/timers-keys.js |
| `homeInfoKick` | home/home-view.js | core/views.js |
| `homeKey` | home/home-rail.js | core/timers-keys.js |
| `homeLiveTick` | home/home-view.js | core/motion.js |
| `homeNowMin` | home/home-view.js | core/motion.js |
| `homePartialRefresh` | home/home-view.js | core/views.js |
| `homeRailFit` | home/home-rail-view.js | core/shell.js, core/timers-keys.js, core/views.js |
| `nameBlindToggle` | home/name-blind.js | core/timers-keys.js |
| `refreshQueue` | home/today.js | core/events.js |
| `vHome` | home/home-view.js | core/views.js |
| `vToday` | home/today.js | core/views.js |
| `monEnsure` | monitor/monitor.js | core/views.js |
| `monHook` | monitor/monitor.js | core/hooks.js |
| `monNote` | monitor/monitor.js | core/usage.js |
| `monStale` | monitor/monitor.js | core/timers-keys.js |
| `vMonitor` | monitor/monitor.js | core/views.js |
| `polAgeInput` | policy/pop.js | core/events.js |
| `polCustomInput` | policy/actions.js | core/events.js |
| `polFilterInput` | policy/policy.js | core/events.js |
| `policyNavCount` | policy/policy.js | core/views.js |
| `polInsightInput` | policy/modes.js | core/events.js |
| `polMemoInput` | policy/modes.js | core/events.js |
| `polSecChange` | policy/modes.js | core/events.js |
| `vPolicy` | policy/modes.js | core/views.js |
| `kpiEnsure` | report/kpi-close.js | core/views.js |
| `reportEditorSync` | report/report-state.js | core/events.js |
| `reportEnsure` | report/report-state.js | core/views.js |
| `reportState` | report/report-state.js | core/events.js |
| `reportStatus` | report/report-state.js | core/events.js |
| `vBriefing` | report/report-check.js | core/views.js |
| `vKpi` | report/kpi-close.js | core/views.js |
| `vOverview` | report/report-dash.js | core/views.js |
| `vReport` | report/report-editor.js | core/views.js |
| `allowed` | safety/governance.js | core/changelog.js, core/overlays.js, core/views.js |
| `autoUpdate` | safety/governance.js | core/lifecycle.js |
| `autoUpdateApply` | safety/governance.js | core/lifecycle.js |
| `checkUpdate` | safety/governance.js | core/lifecycle.js |
| `govPurge` | safety/governance.js | core/lifecycle.js, core/storage.js |
| `openDataCenter` | safety/governance.js | core/overlays.js |
| `openDiag` | safety/governance.js | core/overlays.js |
| `POLICY` | safety/governance.js | core/lifecycle.js, core/shell.js |
| `recAbort` | safety/recorder-run.js | core/events.js, core/timers-keys.js |
| `recCommands` | safety/recorder-guard.js | core/overlays.js |
| `showNoticeIfNeeded` | safety/governance.js | core/lifecycle.js |
| `updateStop` | safety/governance.js | core/lifecycle.js |
| `updBack` | safety/governance.js | core/changelog.js, core/views.js |
| `updWait` | safety/governance.js | core/changelog.js |
| `calNewEvent` | schedule/calendar-month.js | core/views.js |
| `calSources` | schedule/gcal-view.js | core/views.js |
| `gcalEmailChanged` | schedule/gcal.js | core/events.js |
| `gcalFindInput` | schedule/gcal-view.js | core/events.js |
| `gcalHInput` | schedule/gcal.js | core/events.js |
| `gsyncPick` | schedule/gsync.js | core/events.js |
| `gvEnsure` | schedule/gcal-view.js | core/views.js |
| `loadApps` | schedule/calendar.js | core/views.js |
| `resEnsure` | schedule/resource.js | core/views.js |
| `resGo` | schedule/resource.js | core/events.js |
| `resPaintStatus` | schedule/resource.js | core/events.js |
| `resPChange` | schedule/resource.js | core/events.js |
| `resState` | schedule/resource.js | core/events.js |
| `resSyncForm` | schedule/resource.js | core/events.js |
| `teamDeptPopFilter` | schedule/calendar.js | core/events.js |
| `teamDeptPopHtml` | schedule/calendar.js | core/overlays.js |
| `vCalendar` | schedule/calendar.js | core/views.js |
| `vGcal` | schedule/gcal.js | core/views.js |
| `vGsync` | schedule/gsync.js | core/views.js |
| `vResource` | schedule/resource.js | core/views.js |
| `autoFormInput` | settings/automation.js | core/events.js |
| `autoStartTimer` | settings/automation.js | core/lifecycle.js |
| `autoTimer` | settings/automation.js | core/lifecycle.js |
| `extConnSection` | settings/external-conn.js | core/overlays.js |
| `saveBudgetRows` | settings/report-settings.js | core/events.js |
| `saveSettingField` | settings/report-settings.js | core/events.js |
| `setDeptFilter` | settings/report-settings.js | core/events.js |
| `settingsAdv` | settings/report-settings.js | core/overlays.js, core/views.js |
| `settingsEnter` | settings/report-settings.js | core/views.js |
| `settingsFind` | settings/report-settings.js | core/events.js |
| `settingsImport` | settings/report-settings.js | core/events.js |
| `settingsPaneApply` | settings/report-settings.js | core/views.js |
| `urgentWordAdd` | settings/report-settings.js | core/timers-keys.js |
| `vSettings` | settings/report-settings.js | core/views.js |
| `addTodo` | todo/hide-snooze-undo.js | core/timers-keys.js |
| `addTodoFromInput` | todo/hide-snooze-undo.js | core/timers-keys.js |
| `docTitleLoad` | todo/editor.js | core/lifecycle.js |
| `doneHas` | todo/hide-snooze-undo.js | core/overlays.js, core/storage.js, core/views.js |
| `doneLocalMap` | todo/hide-snooze-undo.js | core/storage.js |
| `doneOffered` | todo/hide-snooze-undo.js | core/overlays.js |
| `dropTo` | todo/board.js | core/events.js |
| `focusNext` | todo/hide-snooze-undo.js | core/timers-keys.js |
| `focusPrev` | todo/hide-snooze-undo.js | core/timers-keys.js |
| `hide` | todo/hide-snooze-undo.js | core/lifecycle.js, core/timers-keys.js |
| `markDoneKeys` | todo/hide-snooze-undo.js | core/timers-keys.js |
| `onTodoVisible` | todo/todo-handlers.js | core/lifecycle.js |
| `personalHomeDue` | todo/todo-views.js | core/views.js |
| `pushUndo` | todo/hide-snooze-undo.js | core/data.js, core/events.js, core/fav.js |
| `riverTick` | todo/river.js | core/motion.js |
| `riverWait` | todo/river.js | core/views.js |
| `snooze` | todo/hide-snooze-undo.js | core/timers-keys.js |
| `startFocus` | todo/hide-snooze-undo.js | core/overlays.js, core/timers-keys.js |
| `stopFocus` | todo/hide-snooze-undo.js | core/lifecycle.js, core/timers-keys.js, core/views.js |
| `TD` | todo/todo.js | core/fav-box.js, core/lifecycle.js, core/shell.js, core/views.js |
| `TODO_VIEWS` | todo/todo-views.js | core/views.js |
| `todoAfterRefresh` | todo/todo-handlers.js | core/data.js |
| `todoAttachSource` | todo/todo-views.js | core/views.js |
| `todoChange` | todo/todo-handlers.js | core/events.js |
| `todoCleanupWorkspace` | todo/editor.js | core/lifecycle.js, core/views.js |
| `todoDraftKeep` | todo/todo.js | core/views.js |
| `todoDraftPut` | todo/todo.js | core/views.js |
| `todoEnter` | todo/todo-handlers.js | core/timers-keys.js |
| `todoFind` | todo/todo.js | core/shell.js, core/views.js |
| `todoGwOk` | todo/todo.js | core/fav-sync.js, core/lifecycle.js |
| `todoHasChanges` | todo/todo-handlers.js | core/views.js |
| `todoInput` | todo/todo-handlers.js | core/events.js |
| `todoKanbanDrop` | todo/todo-views.js | core/events.js |
| `todoLinkFull` | todo/editor.js | core/lifecycle.js |
| `todoLoad` | todo/todo.js | core/lifecycle.js, core/shell.js, core/views.js |
| `todoNavDue` | todo/editor.js | core/views.js |
| `todoOpen` | todo/editor.js | core/lifecycle.js, core/overlays.js, core/shell.js, core/views.js |
| `todoSave` | todo/todo.js | core/events.js |
| `todoSyncTimer` | todo/todo-handlers.js | core/lifecycle.js |
| `todoTaskQuit` | todo/todo.js | core/views.js |
| `undo` | todo/hide-snooze-undo.js | core/events.js, core/fav.js, core/timers-keys.js |
| `vBoard` | todo/board.js | core/views.js |
| `vMyTodo` | todo/todo.js | core/views.js |
| `apFGo` | work/approval-mail.js | core/timers-keys.js |
| `apMoreWatch` | work/approval-mail.js | core/views.js |
| `apSearch` | work/approval-mail.js | core/events.js |
| `autoMoreWatch` | work/approval-mail.js | core/views.js |
| `bbsEnsure` | work/boards.js | core/views.js |
| `bndEnsure` | work/boards.js | core/views.js |
| `carrySearchInputs` | work/search-board.js | core/views.js |
| `dfChange` | work/docs.js | core/events.js |
| `dfRefreshList` | work/docs.js | core/events.js |
| `dfRun` | work/docs.js | core/timers-keys.js |
| `dfState` | work/docs.js | core/events.js |
| `findDoc` | work/detail-pane.js | core/data.js |
| `findMail` | work/detail-pane.js | core/data.js |
| `keepPaneContext` | work/detail-pane.js | core/timers-keys.js |
| `leavePane` | work/detail-pane.js | core/lifecycle.js, core/views.js |
| `loadNotifications` | work/notifications-people.js | core/views.js |
| `mailMoveMenuHtml` | work/mail-tools.js | core/overlays.js |
| `mailSnapshot` | work/approval-mail.js | core/views.js |
| `mineFind` | work/search-board.js | core/overlays.js |
| `natLeave` | work/native-tools.js | core/views.js |
| `notificationsBackground` | work/notifications-people.js | core/views.js |
| `notificationsSearch` | work/notifications-people.js | core/timers-keys.js |
| `NTF` | work/notifications-people.js | core/data.js, core/events.js, core/overlays.js, core/views.js |
| `ntfPopHtml` | work/notifications-people.js | core/overlays.js |
| `ntfPopRefresh` | work/notifications-people.js | core/overlays.js |
| `ntfTake` | work/notifications-people.js | core/timers-keys.js |
| `ntfUnread` | work/notifications-people.js | core/views.js |
| `openItem` | work/detail-pane.js | core/lifecycle.js, core/timers-keys.js |
| `openUnreadMail` | work/approval-mail.js | core/events.js |
| `openUrl` | work/detail-pane.js | core/lifecycle.js, core/overlays.js, core/shell.js |
| `openWindow` | work/detail-pane.js | core/timers-keys.js |
| `PEOPLE` | work/notifications-people.js | core/data.js, core/events.js, core/timers-keys.js |
| `peopleFilterRows` | work/notifications-people.js | core/events.js |
| `peopleSearch` | work/notifications-people.js | core/events.js, core/timers-keys.js |
| `rememberPaneOpener` | work/detail-pane.js | core/views.js |
| `renderPane` | work/detail-pane.js | core/views.js |
| `returnFromOriginalScreen` | work/detail-pane.js | core/lifecycle.js, core/timers-keys.js |
| `runMailSearch` | work/approval-mail.js | core/timers-keys.js |
| `runSearch` | work/search-board.js | core/overlays.js, core/views.js |
| `searchFromInputs` | work/search-board.js | core/timers-keys.js |
| `searchSetKeyword` | work/search-board.js | core/views.js |
| `selectAction` | work/detail-pane.js | core/overlays.js, core/views.js |
| `vApproval` | work/approval-mail.js | core/views.js |
| `vBbs` | work/boards.js | core/views.js |
| `vDocs` | work/docs.js | core/views.js |
| `vMail` | work/approval-mail.js | core/views.js |
| `vNotifications` | work/notifications-people.js | core/views.js |
| `vPeople` | work/notifications-people.js | core/views.js |
| `vSearch` | work/search-board.js | core/views.js |

## 영역별 공개 이름

### home: 홈: 먼저 할 일, 오늘 현황(핵심 4), 홈 카드

공개 이름 22개.

| 이름 | 정의 | 쓰는 영역 |
|---|---|---|
| `actionRow` | home/today.js | attendance |
| `HOME_ACTS` | home/home-view.js | attendance, budget, chat, core, drafting, monitor, outlook, policy, report, safety, schedule, settings, todo, work |
| `homeData` | home/home-view.js | chat |
| `homeEditKey` | home/home-view.js | core |
| `homeHm` | home/home-view.js | attendance |
| `homeInfoKick` | home/home-view.js | core |
| `homeInfoRefresh` | home/home-view.js | outlook, policy |
| `homeKey` | home/home-rail.js | core |
| `homeLiveTick` | home/home-view.js | core |
| `homeNowMin` | home/home-view.js | attendance, chat, core, schedule |
| `homePartialRefresh` | home/home-view.js | budget, core, schedule, settings, todo |
| `homeRailFit` | home/home-rail-view.js | core |
| `homeReplaceHtml` | home/home-view.js | chat, todo |
| `nameBlindToggle` | home/name-blind.js | core |
| `refreshQueue` | home/today.js | core, todo |
| `shortWhen` | home/today.js | work |
| `todayQueue` | home/today.js | todo |
| `todaySetSource` | home/today.js | todo |
| `todayShowReference` | home/today.js | chat |
| `todoSrcSeg` | home/today.js | todo |
| `vHome` | home/home-view.js | core |
| `vToday` | home/today.js | core |

### todo: 할 일: 그룹웨어 ToDo 연동, 숨김·미루기·되돌리기, 칸반·일정표

공개 이름 65개.

| 이름 | 정의 | 쓰는 영역 |
|---|---|---|
| `addTodo` | todo/hide-snooze-undo.js | chat, core |
| `addTodoFromInput` | todo/hide-snooze-undo.js | core |
| `boardMove` | todo/board.js | work |
| `BUCKET_NAME` | todo/board.js | home |
| `docTitleLoad` | todo/editor.js | core |
| `doneBtnHtml` | todo/hide-snooze-undo.js | work |
| `doneHas` | todo/hide-snooze-undo.js | core, home |
| `doneLocalMap` | todo/hide-snooze-undo.js | core |
| `doneOffered` | todo/hide-snooze-undo.js | core, home |
| `doneState` | todo/hide-snooze-undo.js | monitor |
| `dropTo` | todo/board.js | core, work |
| `focusBar` | todo/hide-snooze-undo.js | work |
| `focusNext` | todo/hide-snooze-undo.js | core |
| `focusPrev` | todo/hide-snooze-undo.js | core |
| `hide` | todo/hide-snooze-undo.js | core, home |
| `homeLiveHtml` | todo/river.js | home |
| `homeLiveRefresh` | todo/river.js | home |
| `markDoneKeys` | todo/hide-snooze-undo.js | chat, core |
| `onTodoVisible` | todo/todo-handlers.js | core |
| `personalHomeDue` | todo/todo-views.js | chat, core, home |
| `personalTodoIncomplete` | todo/todo-views.js | home |
| `pushUndo` | todo/hide-snooze-undo.js | budget, core, home, settings |
| `resetQueueMarks` | todo/hide-snooze-undo.js | settings |
| `riverTick` | todo/river.js | core |
| `riverWait` | todo/river.js | core |
| `snooze` | todo/hide-snooze-undo.js | chat, core |
| `startFocus` | todo/hide-snooze-undo.js | core |
| `stopFocus` | todo/hide-snooze-undo.js | core, work |
| `TD` | todo/todo.js | budget, chat, core, home, monitor, report, work |
| `TODO_VIEWS` | todo/todo-views.js | core |
| `todoAddFrom` | todo/editor.js | chat, schedule |
| `todoAfterRefresh` | todo/todo-handlers.js | core |
| `todoAttachSource` | todo/todo-views.js | core |
| `todoBriefLines` | todo/editor.js | chat |
| `todoChange` | todo/todo-handlers.js | core |
| `todoCleanupWorkspace` | todo/editor.js | core |
| `todoCreate` | todo/todo.js | budget |
| `todoDraftKeep` | todo/todo.js | core |
| `todoDraftPut` | todo/todo.js | core |
| `todoEnter` | todo/todo-handlers.js | core |
| `todoFind` | todo/todo.js | budget, core |
| `todoGwOk` | todo/todo.js | chat, core, home, monitor, policy, report, work |
| `todoHasChanges` | todo/todo-handlers.js | core |
| `todoInput` | todo/todo-handlers.js | core |
| `todoKanbanDrop` | todo/todo-views.js | core |
| `todoLaterDay` | todo/todo-views.js | home |
| `todoLinkFull` | todo/editor.js | core |
| `todoLoad` | todo/todo.js | budget, chat, core, home, monitor, report, work |
| `todoNavDue` | todo/editor.js | core, home |
| `todoOpen` | todo/editor.js | budget, chat, core, monitor, schedule, work |
| `todoRefreshList` | todo/todo.js | home |
| `todoReportNow` | todo/report-sync.js | home |
| `todoRow` | todo/todo.js | home |
| `todoSave` | todo/todo.js | budget, core |
| `todoSrcRemember` | todo/todo.js | home |
| `todoSyncTimer` | todo/todo-handlers.js | core |
| `todoTaskQuit` | todo/todo.js | core |
| `todoTitleHtml` | todo/kinds.js | home |
| `todoToggle` | todo/todo.js | budget |
| `todoUnsaved` | todo/todo-handlers.js | safety |
| `todoWeeklyFor` | todo/editor.js | chat, report |
| `todoWrapOpen` | todo/todo-views.js | chat |
| `undo` | todo/hide-snooze-undo.js | core, safety |
| `vBoard` | todo/board.js | core |
| `vMyTodo` | todo/todo.js | core |

### schedule: 일정·예약: 달력, 직원 근태 레이어, 자원 예약, 구글 캘린더

공개 이름 49개.

| 이름 | 정의 | 쓰는 영역 |
|---|---|---|
| `appInfoHtml` | schedule/calendar.js | work |
| `appsError` | schedule/calendar.js | attendance, monitor |
| `appsReady` | schedule/calendar.js | attendance |
| `appsReload` | schedule/calendar.js | attendance |
| `calendarResetOffset` | schedule/calendar.js | home |
| `calendarSetDay` | schedule/calendar.js | home |
| `calEventDays` | schedule/calendar-month.js | attendance |
| `calNewEvent` | schedule/calendar-month.js | core |
| `calSchedData` | schedule/calendar-month.js | attendance |
| `calSchedEnsure` | schedule/calendar-month.js | attendance |
| `calSources` | schedule/gcal-view.js | core |
| `effDept` | schedule/calendar.js | home |
| `ensureTeam` | schedule/calendar.js | chat, home, settings |
| `ensureTeamOrg` | schedule/calendar.js | settings |
| `gcalEmailChanged` | schedule/gcal.js | core |
| `gcalFindInput` | schedule/gcal-view.js | core |
| `gcalHInput` | schedule/gcal.js | core |
| `gsyncGet` | schedule/gsync.js | chat |
| `gsyncMd` | schedule/gsync.js | chat |
| `gsyncPick` | schedule/gsync.js | core |
| `gvEnsure` | schedule/gcal-view.js | core |
| `loadApps` | schedule/calendar.js | attendance, chat, core, drafting, monitor, work |
| `myAppInfos` | schedule/calendar.js | attendance, chat, work |
| `myDept` | schedule/calendar.js | attendance, budget, chat, settings, work |
| `resCarSlots` | schedule/resource.js | attendance |
| `resEnsure` | schedule/resource.js | core |
| `resForgetBookings` | schedule/resource.js | chat |
| `resGo` | schedule/resource.js | core |
| `resPaintStatus` | schedule/resource.js | core |
| `resPChange` | schedule/resource.js | core |
| `resPreset` | schedule/resource.js | chat, home |
| `resPresetCar` | schedule/resource.js | attendance |
| `resSetDate` | schedule/resource.js | home |
| `resState` | schedule/resource.js | chat, core |
| `resSyncForm` | schedule/resource.js | core |
| `resUnsaved` | schedule/resource.js | safety |
| `teamDeptMatch` | schedule/calendar.js | chat, home |
| `teamDeptOrgBusy` | schedule/calendar.js | settings |
| `teamDeptPopFilter` | schedule/calendar.js | core |
| `teamDeptPopHtml` | schedule/calendar.js | core |
| `teamDeptScope` | schedule/calendar.js | home |
| `teamKnownDepts` | schedule/calendar.js | settings |
| `teamPlannedGapNote` | schedule/calendar.js | home |
| `teamScopeControlsHtml` | schedule/calendar.js | home |
| `teamSetDeptScope` | schedule/calendar.js | settings |
| `vCalendar` | schedule/calendar.js | core |
| `vGcal` | schedule/gcal.js | core |
| `vGsync` | schedule/gsync.js | core |
| `vResource` | schedule/resource.js | core |

### attendance: 근태·연차: 근태 화면, 근태 신청 준비, 근무시간 표

공개 이름 12개.

| 이름 | 정의 | 쓰는 영역 |
|---|---|---|
| `attIsDayOff` | attendance/work-hours.js | chat |
| `attPickBinder` | attendance/request.js | work |
| `attTodayText` | attendance/attendance.js | chat, home |
| `attUpcoming` | attendance/attendance.js | chat, home |
| `leaveTypesText` | attendance/attendance.js | chat |
| `loadAttendance` | attendance/attendance.js | core |
| `quickAttendanceApplication` | attendance/request.js | chat, core |
| `vAttendance` | attendance/attendance.js | core |
| `welfareText` | attendance/attendance.js | chat, home |
| `workHoursToDate` | attendance/work-hours.js | chat |
| `workHoursWeek` | attendance/work-hours.js | chat |

### budget: 예산 집행: 사업·과목 조회, 결의 내역, 집행 계획, 카드·세금계산서, 지출 확인

공개 이름 25개.

| 이름 | 정의 | 쓰는 영역 |
|---|---|---|
| `BM` | budget/budget-home.js | core |
| `bmChange` | budget/budget-home.js | core |
| `bmFilterRows` | budget/budget-home.js | core |
| `bmName` | budget/budget-home.js | home |
| `bpChange` | budget/plan.js | todo |
| `bpEnsurePinnedRows` | budget/plan.js | todo |
| `bpRows` | budget/plan.js | todo |
| `budgetForgetTable` | budget/budget-home.js | settings |
| `budgetPinned` | budget/budget-home.js | chat, home, report |
| `budgetPlace` | budget/budget-home.js | core |
| `budgetPlaceSet` | budget/budget-home.js | core |
| `budgetPlaceShow` | budget/budget-home.js | core |
| `budgetPlaceSoft` | budget/budget-home.js | core |
| `budgetPlanForget` | budget/plan.js | core |
| `budgetQuery` | budget/budget.js | core |
| `budgetRecall` | budget/budget.js | core |
| `budgetSetMode` | budget/budget-home.js | chat, home |
| `CDU` | budget/card.js | home |
| `cduInput` | budget/card.js | core |
| `etxInput` | budget/etax.js | core |
| `exaHomeCount` | budget/expense-audit.js | chat, home, monitor, report |
| `exaTimer` | budget/expense-audit.js | core |
| `expAuditOpen` | budget/expense-audit.js | chat |
| `loadBudget` | budget/budget.js | core |
| `vBudget` | budget/budget.js | core |

### work: 결재·메일·문서: 목록, 처리 창, 메일 쓰기, 접수 준비, 통합검색, 알림·사람 찾기

공개 이름 64개.

| 이름 | 정의 | 쓰는 영역 |
|---|---|---|
| `apFGo` | work/approval-mail.js | core |
| `apMoreWatch` | work/approval-mail.js | core |
| `approvalSetTab` | work/approval-mail.js | chat, home |
| `apSearch` | work/approval-mail.js | core |
| `autoFillMail` | work/mail-compose.js | chat |
| `autoMoreWatch` | work/approval-mail.js | core, todo |
| `bbsEnsure` | work/boards.js | core |
| `bbsOpen` | work/boards.js | chat |
| `bndEnsure` | work/boards.js | core |
| `bndOpen` | work/boards.js | chat |
| `carrySearchInputs` | work/search-board.js | core |
| `clearDirtyWhenGone` | work/detail-pane.js | chat |
| `dfChange` | work/docs.js | core |
| `dfRefreshList` | work/docs.js | core |
| `dfRun` | work/docs.js | core |
| `dfState` | work/docs.js | core |
| `findDoc` | work/detail-pane.js | core |
| `findMail` | work/detail-pane.js | chat, core, todo |
| `kb` | work/detail-pane.js | attendance, chat |
| `keepPaneContext` | work/detail-pane.js | core |
| `leavePane` | work/detail-pane.js | budget, chat, core, safety, todo |
| `loadMailDetail` | work/mail-pane.js | chat |
| `loadNotifications` | work/notifications-people.js | core |
| `mailDetRemember` | work/detail-pane.js | chat |
| `mailMoveMenuHtml` | work/mail-tools.js | core |
| `mailSnapshot` | work/approval-mail.js | chat, core, home |
| `mailToDraft` | work/detail-pane.js | chat |
| `markPaneDirty` | work/detail-pane.js | attendance, chat, drafting |
| `marksRead` | work/detail-pane.js | chat, todo |
| `mineFind` | work/search-board.js | core |
| `natLeave` | work/native-tools.js | core |
| `natLine` | work/native-tools.js | attendance, budget, home, schedule, todo |
| `notificationsBackground` | work/notifications-people.js | core |
| `notificationsSearch` | work/notifications-people.js | core |
| `NTF` | work/notifications-people.js | core |
| `ntfPopHtml` | work/notifications-people.js | core |
| `ntfPopRefresh` | work/notifications-people.js | core |
| `ntfTake` | work/notifications-people.js | core |
| `ntfUnread` | work/notifications-people.js | core |
| `openItem` | work/detail-pane.js | core, todo |
| `openUnreadMail` | work/approval-mail.js | core, home |
| `openUrl` | work/detail-pane.js | attendance, budget, chat, core, drafting, report, safety, schedule, todo |
| `openWindow` | work/detail-pane.js | core, todo |
| `paneInfo` | work/detail-pane.js | todo |
| `paneUrlSafe` | work/detail-pane.js | chat |
| `PEOPLE` | work/notifications-people.js | core |
| `peopleFilterRows` | work/notifications-people.js | core |
| `peopleSearch` | work/notifications-people.js | core |
| `rememberPaneOpener` | work/detail-pane.js | core |
| `renderPane` | work/detail-pane.js | attendance, budget, chat, core, drafting, todo |
| `returnFromOriginalScreen` | work/detail-pane.js | core |
| `runMailSearch` | work/approval-mail.js | core |
| `runSearch` | work/search-board.js | chat, core, drafting |
| `searchFromInputs` | work/search-board.js | core |
| `searchSetKeyword` | work/search-board.js | chat, core |
| `secureMailOn` | work/detail-pane.js | chat |
| `selectAction` | work/detail-pane.js | chat, core, home, report, schedule, todo |
| `vApproval` | work/approval-mail.js | core |
| `vBbs` | work/boards.js | core |
| `vDocs` | work/docs.js | core |
| `vMail` | work/approval-mail.js | core |
| `vNotifications` | work/notifications-people.js | core |
| `vPeople` | work/notifications-people.js | core |
| `vSearch` | work/search-board.js | core |

### drafting: 기안 준비: 기안 패턴 학습·자동 입력, 지급·물품, 운영계획, 결과보고

공개 이름 29개.

| 이름 | 정의 | 쓰는 영역 |
|---|---|---|
| `applyMyApprovalLine` | drafting/draft-engine.js | budget |
| `askDraftLine` | drafting/approval-line.js | budget |
| `AUTO` | drafting/draft-engine.js | attendance, budget, chat, core, safety |
| `autoStartDraft` | drafting/payment-goods.js | chat, core |
| `draftLinesLoad` | drafting/approval-line.js | chat |
| `draftPlanListDocs` | drafting/payment-goods.js | budget |
| `draftPlanListLoad` | drafting/payment-goods.js | budget |
| `draftPlanRead` | drafting/payment-goods.js | budget |
| `draftTempUrl` | drafting/temp-save.js | chat |
| `fillDraft` | drafting/draft-engine.js | work |
| `getPendingPlansList` | drafting/draft-engine.js | chat, home, report, todo |
| `installGuard` | drafting/draft-engine.js | attendance, budget, chat, safety |
| `learning` | drafting/draft-engine.js | safety |
| `learnPatterns` | drafting/draft-engine.js | budget, chat, report, todo |
| `openDraftFrame` | drafting/draft-engine.js | work |
| `openPaymentHub` | drafting/payment-goods.js | budget, core |
| `openResultPlanPicker` | drafting/draft-engine.js | chat, core |
| `patLoad` | drafting/draft-engine.js | budget, report |
| `patModel` | drafting/draft-engine.js | work |
| `payPlanChanged` | drafting/payment-goods.js | core |
| `payRowsFollowPlan` | drafting/payment-goods.js | core |
| `pickBinder` | drafting/draft-engine.js | budget |
| `pickRefDoc` | drafting/result-evidence.js | budget |
| `planHintSet` | drafting/plan-draft.js | chat |
| `readDocPattern` | drafting/draft-engine.js | budget |
| `showDraftReport` | drafting/draft-engine.js | budget, work |
| `wait` | drafting/draft-engine.js | attendance, budget, chat, safety, work |
| `waitFor` | drafting/draft-engine.js | attendance, budget, chat, safety, work |

### safety: 안전·관리: 기록기, 거버넌스(정책·데이터 관리·진단·업데이트)

공개 이름 16개.

| 이름 | 정의 | 쓰는 영역 |
|---|---|---|
| `allowed` | safety/governance.js | attendance, chat, core, home, monitor, report, schedule, settings, todo, work |
| `autoUpdate` | safety/governance.js | core |
| `autoUpdateApply` | safety/governance.js | core |
| `checkUpdate` | safety/governance.js | core |
| `gated` | safety/governance.js | budget, chat, drafting, report, schedule |
| `govPurge` | safety/governance.js | core |
| `openDataCenter` | safety/governance.js | core |
| `openDiag` | safety/governance.js | core |
| `POLICY` | safety/governance.js | chat, core, drafting |
| `recAbort` | safety/recorder-run.js | core |
| `recCommands` | safety/recorder-guard.js | core |
| `recPopup` | safety/recorder-run.js | work |
| `showNoticeIfNeeded` | safety/governance.js | core |
| `updateStop` | safety/governance.js | core |
| `updBack` | safety/governance.js | core |
| `updWait` | safety/governance.js | core |

### chat: 비서 대화·AI: 대화 화면, 엔진, 도구, 이해 기능, AI 지시창

공개 이름 48개.

| 이름 | 정의 | 쓰는 영역 |
|---|---|---|
| `aiAsk` | chat/ai.js | core |
| `aiConnected` | chat/ai.js | report, settings |
| `aiConsentIds` | chat/ai.js | drafting, report |
| `aiNameMask` | chat/ai.js | home |
| `aiOnUserSwitch` | chat/ai.js | core |
| `aiReady` | chat/ai.js | drafting, report |
| `aiSaveKey` | chat/ai.js | core |
| `aiSessKey` | chat/ai.js | settings |
| `aiStatusLine` | chat/ai.js | settings |
| `aiSwErrMsg` | chat/ai.js | safety |
| `aiSwState` | chat/ai.js | safety, settings |
| `aiUseSw` | chat/ai.js | safety, settings |
| `CHAT_AUTO_BLOCK` | chat/engine.js | settings |
| `CHAT_TOOLS` | chat/engine.js | core, settings |
| `chatClear` | chat/engine.js | settings |
| `chatCut` | chat/tools-more.js | settings |
| `chatDayTimer` | chat/ui.js | core |
| `chatKey` | chat/ui.js | core |
| `chatLim` | chat/tools-more.js | monitor |
| `chatNoteFromView` | chat/ui.js | core |
| `chatNotReady` | chat/tools-read.js | monitor |
| `chatOnHome` | chat/ui.js | home |
| `chatRefresh` | chat/ui.js | home, settings |
| `chatRegisterTool` | chat/engine.js | budget, monitor, settings |
| `chatSave` | chat/engine.js | settings |
| `chatSend` | chat/engine.js | core, settings |
| `chatState` | chat/engine.js | home, settings |
| `chatView` | chat/ui.js | home |
| `cuMailDraftFor` | chat/understand.js | work |
| `cuRiskItemsCached` | chat/quality.js | home |
| `executeCommandWorkflow` | chat/command-console.js | core |
| `extInfo` | chat/ai.js | safety, schedule, settings |
| `extOldMsg` | chat/ai.js | safety, settings |
| `fillScheduleForm` | chat/precise.js | schedule |
| `getActionHistory` | chat/command-console.js | core |
| `logActionRecord` | chat/command-console.js | attendance, budget, drafting, safety, schedule |
| `openAi` | chat/ai.js | core |
| `openCommandConsole` | chat/command-console.js | core |
| `parseKoreanDate` | chat/command-console.js | attendance |
| `shareGate` | chat/share.js | core |
| `shareLevel` | chat/share.js | core |
| `shareNote` | chat/share.js | settings |
| `teamAreaBtn` | chat/team.js | core |
| `teamDraftConsentText` | chat/team.js | drafting, report |
| `teamDraftPlanReview` | chat/team.js | drafting |
| `teamDraftResult` | chat/team.js | drafting |
| `teamReportPolish` | chat/team.js | report |

### settings: 설정·자동화

공개 이름 22개.

| 이름 | 정의 | 쓰는 영역 |
|---|---|---|
| `autoFormInput` | settings/automation.js | core |
| `autoStartTimer` | settings/automation.js | core |
| `autoTimer` | settings/automation.js | core |
| `extConnCall` | settings/external-conn.js | chat |
| `extConnList` | settings/external-conn.js | chat |
| `extConnSection` | settings/external-conn.js | core |
| `extPubFold` | settings/external-conn.js | policy |
| `extPubLoad` | settings/external-conn.js | policy |
| `saveBudgetRows` | settings/report-settings.js | core |
| `saveSettingField` | settings/report-settings.js | core |
| `setDeptFilter` | settings/report-settings.js | core |
| `settingsAdv` | settings/report-settings.js | core, work |
| `settingsEnter` | settings/report-settings.js | core |
| `settingsFind` | settings/report-settings.js | core |
| `settingsImport` | settings/report-settings.js | core |
| `settingsPaneApply` | settings/report-settings.js | core |
| `settingsRailPaint` | settings/report-settings.js | chat |
| `urgentWordAdd` | settings/report-settings.js | core |
| `vSettings` | settings/report-settings.js | core |
| `xcErrText` | settings/external-conn.js | chat |

### report: 흐름·보고의 실적·현황, 보고서 작성, 점검·브리핑 및 홈 브리핑 출력

공개 이름 9개.

| 이름 | 정의 | 쓰는 영역 |
|---|---|---|
| `kpiEnsure` | report/kpi-close.js | core |
| `reportEditorSync` | report/report-state.js | core |
| `reportEnsure` | report/report-state.js | core |
| `reportState` | report/report-state.js | core |
| `reportStatus` | report/report-state.js | core |
| `vBriefing` | report/report-check.js | core |
| `vKpi` | report/kpi-close.js | core |
| `vOverview` | report/report-dash.js | core |
| `vReport` | report/report-editor.js | core |

### policy: 정책 동향: 국가 공공데이터(국회 법률안·법령·자치법규·인구)로 사회정책 흐름 보기(정책 동향(왼쪽 메뉴))

공개 이름 14개.

| 이름 | 정의 | 쓰는 영역 |
|---|---|---|
| `polAgeInput` | policy/pop.js | core |
| `polCustomInput` | policy/actions.js | core |
| `polFilterInput` | policy/policy.js | core |
| `policyGovNews` | policy/policy.js | outlook |
| `policyGovRefresh` | policy/policy.js | outlook |
| `policyHomeHtml` | policy/policy-home.js | home |
| `policyHomeKick` | policy/policy-home.js | home |
| `policyHomeTopic` | policy/policy-home.js | outlook |
| `policyNavCount` | policy/policy.js | core |
| `policySyncIngest` | policy/sync.js | todo |
| `polInsightInput` | policy/modes.js | core |
| `polMemoInput` | policy/modes.js | core |
| `polSecChange` | policy/modes.js | core |
| `vPolicy` | policy/modes.js | core |

### outlook: 홈의 현위치 날씨(Open-Meteo)와 관련 뉴스(Google 뉴스 RSS): 받기·그리기, 키 없이 쓰는 바깥 자료

공개 이름 5개.

| 이름 | 정의 | 쓰는 영역 |
|---|---|---|
| `outlookKick` | outlook/outlook.js | home |
| `outlookNewsHtml` | outlook/outlook.js | home |
| `outlookNewsKick` | outlook/outlook.js | policy |
| `outlookStatusInput` | outlook/outlook.js | settings |
| `weatherHomeHtml` | outlook/outlook.js | home |

### monitor: 업무 흐름: 그룹웨어의 일을 들어온 곳·담당·상태·차례로 이은 지도

공개 이름 7개.

| 이름 | 정의 | 쓰는 영역 |
|---|---|---|
| `monBegin` | monitor/monitor.js | chat |
| `monEnsure` | monitor/monitor.js | core |
| `monHook` | monitor/monitor.js | core |
| `monLive` | monitor/monitor.js | chat |
| `monNote` | monitor/monitor.js | core |
| `monStale` | monitor/monitor.js | core |
| `vMonitor` | monitor/monitor.js | core |

## 화면 상태(S) 키의 주인

`src/live/wc/state.json`. core 는 언제나 바꿀 수 있고(초기화·계정 전환), 그 밖에는 주인과 `writers`에 적힌 영역만 바꾼다. 키 95개 가운데 여러 영역이 바꾸는 키 13개.

| 키 | 주인 | 함께 바꾸는 영역 | 함께 바꾸는 이유 | 읽는 영역 수 |
|---|---|---|---|---|
| `S.a` | core |  |  | 11 |
| `S.activity` | core |  |  | 1 |
| `S.aiHist` | chat |  |  | 2 |
| `S.aiSettingsOnly` | chat |  |  | 1 |
| `S.apBusy` | work |  |  | 2 |
| `S.apFail` | work |  |  | 2 |
| `S.apQ` | work |  |  | 2 |
| `S.apF` | work |  |  | 2 |
| `S.apFD` | work |  |  | 2 |
| `S.apFOpen` | work |  |  | 2 |
| `S.apSrch` | work |  |  | 2 |
| `S.apEpoch` | core |  |  | 4 |
| `S.apMore` | work |  |  | 3 |
| `S.apPages` | work |  |  | 2 |
| `S.apTab` | work |  |  | 3 |
| `S.apStatus` | work |  |  | 1 |
| `S.apTabPinned` | work |  |  | 2 |
| `S.appsC` | schedule |  |  | 6 |
| `S.att` | attendance |  |  | 2 |
| `S.autoForm` | settings |  |  | 1 |
| `S.autoManageOpen` | settings |  |  | 1 |
| `S.bodyOpen` | core |  |  | 1 |
| `S.budget` | budget |  |  | 4 |
| `S.cal` | schedule |  |  | 2 |
| `S.chat` | chat |  |  | 4 |
| `S.contract` | core |  |  | 2 |
| `S.contractOd` | core |  |  | 2 |
| `S.docs` | work |  |  | 2 |
| `S.error` | core |  |  | 7 |
| `S.errors` | safety |  |  | 3 |
| `S.exp` | budget |  |  | 2 |
| `S.expBar` | core | budget, work | 지출 준비 막대: 예산(증빙)·결재(결의서)가 함께 쓰는 한 흐름 | 3 |
| `S.expSelectedCard` | core | budget, drafting | 고른 카드 사용내역: 예산 화면에서 고르고 지급 문서 창이 넘겨받는다 | 3 |
| `S.filter` | home |  |  | 3 |
| `S.focus` | todo |  |  | 6 |
| `S.forms` | safety |  |  | 2 |
| `S.gcalEdit` | schedule |  |  | 1 |
| `S.gcalPick` | schedule |  |  | 2 |
| `S.gcalv` | schedule |  |  | 1 |
| `S.goods` | drafting |  |  | 1 |
| `S.gsync` | schedule |  |  | 2 |
| `S.helpOpen` | core | attendance, todo | 덮개·메뉴 열림 표시: 창을 여는 영역이 열고 core 가 닫는다 | 3 |
| `S.hidden` | todo |  |  | 4 |
| `S.history` | safety |  |  | 2 |
| `S.ovSub` | core |  |  | 1 |
| `S.homeRes` | home |  |  | 1 |
| `S.lastClickKey` | home |  |  | 1 |
| `S.lastRefresh` | core |  |  | 5 |
| `S.loading` | core |  |  | 3 |
| `S.mailDet` | work |  |  | 3 |
| `S.mailDetBusy` | work |  |  | 2 |
| `S.mailFilter` | work |  |  | 2 |
| `S.mailFilterAuto` | work |  |  | 2 |
| `S.mailSearch` | work |  |  | 2 |
| `S.menuOpen` | core | attendance, todo | 덮개·메뉴 열림 표시: 창을 여는 영역이 열고 core 가 닫는다 | 6 |
| `S.multi` | core | home, todo | 할 일 목록 다중 선택: 홈 목록과 할 일 일괄 처리가 함께 쓴다 | 3 |
| `S.newKeys` | work |  |  | 3 |
| `S.notLoadedLogged` | core |  |  | 1 |
| `S.notLoadedTries` | core |  |  | 1 |
| `S.open` | core |  |  | 10 |
| `S.outlook` | outlook |  |  | 1 |
| `S.paletteOpen` | core | attendance, budget, chat, drafting, policy, report, safety, schedule, todo | 덮개·메뉴 열림 표시: 창을 여는 영역이 열고 core 가 닫는다 | 10 |
| `S.pane` | core | attendance, budget, chat, drafting, todo, work | 오른쪽 처리 창: 항목을 여는 영역이 주소·작성 중 표시를 바꾼다 | 9 |
| `S.pay` | drafting |  |  | 1 |
| `S.pendingReanalyze` | core |  |  | 1 |
| `S.pendingRefresh` | core |  |  | 1 |
| `S.plan` | todo |  |  | 3 |
| `S.planHint` | drafting |  |  | 1 |
| `S.policy` | policy |  |  | 4 |
| `S.raw` | core |  |  | 12 |
| `S.res` | schedule |  |  | 2 |
| `S.routing` | core | safety, work | 배부 추천 학습 자료: 결재 영역이 쌓고 안전·관리 영역이 보존기간으로 지운다 | 3 |
| `S.search` | work |  |  | 2 |
| `S.searchRecent` | work |  |  | 1 |
| `S.seenActivity` | core |  |  | 1 |
| `S.sel` | core | budget, chat, todo, work | 처리 창에 띄운 항목: 목록을 가진 영역이 무엇을 띄울지 고른다 | 7 |
| `S.settings` | core | attendance, budget, chat, home, safety, schedule, settings, todo, work | 사용자 설정: 각 영역이 자기 설정 칸만 바꾸고 core 가 저장한다 | 12 |
| `S.snooze` | todo |  |  | 2 |
| `S.started` | core |  |  | 1 |
| `S.storageError` | core | chat, drafting | 저장 실패 알림: 저장에 실패한 영역이 표시한다 | 6 |
| `S.team` | schedule |  |  | 5 |
| `S.todayTab` | home |  |  | 1 |
| `S.todoSrc` | home |  |  | 2 |
| `S.todos` | todo |  |  | 3 |
| `S.todosGw` | todo |  |  | 1 |
| `S.undo` | todo |  |  | 2 |
| `S.upd404` | safety |  |  | 1 |
| `S.updBusy` | safety |  |  | 1 |
| `S.updNoted` | safety |  |  | 1 |
| `S.updReady` | safety |  |  | 2 |
| `S.updToast` | core |  |  | 1 |
| `S.userKey` | core |  |  | 7 |
| `S.view` | core | todo, work | 지금 보는 화면: 화면 이동은 여러 영역에서 일어난다 | 14 |
| `S.weekly` | core | report, safety | 주간보고 초안: 보고 영역이 쓰고 안전·관리 영역이 보존기간·복구를 맡는다 | 3 |
| `S.mon` | monitor |  |  | 1 |
