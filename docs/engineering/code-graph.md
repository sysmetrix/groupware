# 업무센터 코드 그래프

자동 생성: `npm run graph:write`. 직접 수정하지 마세요.

## 모듈 의존 (가중치 2 이상)

```mermaid
flowchart LR
  mcore_storage_js["core/storage<br/>368줄"]
  mcore_shell_js["core/shell<br/>164줄"]
  mcore_data_js["core/data<br/>191줄"]
  mcore_timers_keys_js["core/timers-keys<br/>154줄"]
  mcore_views_js["core/views<br/>235줄"]
  mhome_today_js["home/today<br/>135줄"]
  mcore_charts_js["core/charts<br/>75줄"]
  mwork_approval_mail_js["work/approval-mail<br/>161줄"]
  mwork_search_board_js["work/search-board<br/>196줄"]
  mschedule_calendar_js["schedule/calendar<br/>133줄"]
  mbudget_budget_js["budget/budget<br/>214줄"]
  mattendance_attendance_js["attendance/attendance<br/>133줄"]
  msettings_report_settings_js["settings/report-settings<br/>336줄"]
  mwork_detail_pane_js["work/detail-pane<br/>581줄"]
  mwork_mail_compose_js["work/mail-compose<br/>195줄"]
  mtodo_hide_snooze_undo_js["todo/hide-snooze-undo<br/>145줄"]
  mcore_overlays_js["core/overlays<br/>360줄"]
  mcore_events_js["core/events<br/>506줄"]
  mwork_receipt_js["work/receipt<br/>133줄"]
  mcore_lifecycle_js["core/lifecycle<br/>51줄"]
  mchat_command_console_js["chat/command-console<br/>436줄"]
  mdrafting_draft_engine_js["drafting/draft-engine<br/>600줄"]
  mdrafting_payment_goods_js["drafting/payment-goods<br/>151줄"]
  mdrafting_plan_draft_js["drafting/plan-draft<br/>281줄"]
  msafety_recorder_js["safety/recorder<br/>368줄"]
  msafety_governance_js["safety/governance<br/>323줄"]
  mbudget_expense_js["budget/expense<br/>140줄"]
  mchat_ai_js["chat/ai<br/>265줄"]
  mschedule_resource_js["schedule/resource<br/>312줄"]
  mhome_home_resource_js["home/home-resource<br/>21줄"]
  mcore_changelog_js["core/changelog<br/>17줄"]
  mattendance_request_js["attendance/request<br/>565줄"]
  mattendance_request_ui_js["attendance/request-ui<br/>228줄"]
  mschedule_gcal_js["schedule/gcal<br/>76줄"]
  mhome_home_view_js["home/home-view<br/>280줄"]
  mchat_ui_js["chat/ui<br/>354줄"]
  mchat_engine_js["chat/engine<br/>476줄"]
  mchat_tools_read_js["chat/tools-read<br/>465줄"]
  mchat_tools_act_js["chat/tools-act<br/>292줄"]
  mschedule_gsync_js["schedule/gsync<br/>213줄"]
  mwork_docs_js["work/docs<br/>133줄"]
  mchat_tools_more_js["chat/tools-more<br/>452줄"]
  msettings_automation_js["settings/automation<br/>361줄"]
  mwork_notifications_people_js["work/notifications-people<br/>236줄"]
  mcore_motion_js["core/motion<br/>93줄"]
  mdrafting_result_evidence_js["drafting/result-evidence<br/>62줄"]
  mcore_usage_js["core/usage<br/>59줄"]
  mdrafting_result_body_js["drafting/result-body<br/>76줄"]
  mdrafting_result_review_js["drafting/result-review<br/>76줄"]
  mchat_understand_js["chat/understand<br/>213줄"]
  mchat_understand_2_js["chat/understand-2<br/>175줄"]
  mchat_attach_js["chat/attach<br/>186줄"]
  mchat_quality_js["chat/quality<br/>189줄"]
  mchat_precise_js["chat/precise<br/>143줄"]
  mchat_find_js["chat/find<br/>85줄"]
  mchat_habits_js["chat/habits<br/>95줄"]
  mchat_open_js["chat/open<br/>53줄"]
  mtodo_todo_js["todo/todo<br/>741줄"]
  mbudget_plan_js["budget/plan<br/>257줄"]
  mchat_tools_todo_js["chat/tools-todo<br/>58줄"]
  mbudget_budget_home_js["budget/budget-home<br/>170줄"]
  mchat_tools_free_time_js["chat/tools-free-time<br/>55줄"]
  mtodo_todo_views_js["todo/todo-views<br/>259줄"]
  mtodo_actions_js["todo/actions<br/>24줄"]
  mbudget_card_js["budget/card<br/>167줄"]
  mcore_date_picker_js["core/date-picker<br/>135줄"]
  mbudget_etax_js["budget/etax<br/>141줄"]
  mhome_home_cards_js["home/home-cards<br/>63줄"]
  mattendance_work_hours_js["attendance/work-hours<br/>112줄"]
  mcore_storage_js -->|2| mtodo_hide_snooze_undo_js
  mcore_storage_js -->|3| mcore_data_js
  mcore_shell_js -->|2| mcore_storage_js
  mcore_data_js -->|11| mcore_storage_js
  mcore_data_js -->|2| mcore_events_js
  mcore_data_js -->|5| mcore_views_js
  mcore_data_js -->|2| mcore_shell_js
  mcore_data_js -->|2| mwork_notifications_people_js
  mcore_data_js -->|2| mtodo_hide_snooze_undo_js
  mcore_data_js -->|2| mwork_detail_pane_js
  mcore_timers_keys_js -->|4| mcore_data_js
  mcore_timers_keys_js -->|7| mcore_views_js
  mcore_timers_keys_js -->|2| mcore_lifecycle_js
  mcore_timers_keys_js -->|3| mcore_shell_js
  mcore_timers_keys_js -->|2| mcore_date_picker_js
  mcore_timers_keys_js -->|7| mcore_overlays_js
  mcore_timers_keys_js -->|10| mtodo_hide_snooze_undo_js
  mcore_timers_keys_js -->|3| mwork_detail_pane_js
  mcore_timers_keys_js -->|3| mwork_notifications_people_js
  mcore_timers_keys_js -->|2| mbudget_budget_js
  mcore_timers_keys_js -->|2| mwork_search_board_js
  mcore_timers_keys_js -->|2| mchat_ai_js
  mcore_views_js -->|7| mcore_storage_js
  mcore_views_js -->|2| msafety_governance_js
  mcore_views_js -->|6| mcore_shell_js
  mcore_views_js -->|2| mcore_lifecycle_js
  mcore_views_js -->|3| mtodo_todo_js
  mcore_views_js -->|3| mwork_detail_pane_js
  mcore_views_js -->|3| mwork_search_board_js
  mcore_views_js -->|2| mhome_today_js
  mcore_views_js -->|6| mwork_notifications_people_js
  mcore_views_js -->|2| mworkcenter_browser_js
  mcore_views_js -->|3| mwork_approval_mail_js
  mcore_views_js -->|2| mhome_home_view_js
  mcore_views_js -->|2| mschedule_calendar_js
  mcore_views_js -->|2| mbudget_budget_js
  mcore_views_js -->|2| mattendance_attendance_js
  mcore_views_js -->|2| mschedule_resource_js
  mcore_views_js -->|3| msettings_report_settings_js
  mcore_views_js -->|3| mcore_data_js
  mhome_today_js -->|5| mcore_storage_js
  mhome_today_js -->|3| mcore_shell_js
  mhome_today_js -->|3| mtodo_todo_js
  mhome_today_js -->|10| mcore_views_js
  mcore_charts_js -->|6| mcore_storage_js
  mwork_approval_mail_js -->|7| mcore_storage_js
  mwork_approval_mail_js -->|6| mcore_views_js
  mwork_approval_mail_js -->|2| mcore_shell_js
  mwork_search_board_js -->|3| mcore_shell_js
  mwork_search_board_js -->|10| mcore_storage_js
  mwork_search_board_js -->|5| mcore_views_js
  mwork_search_board_js -->|2| mcore_events_js
  mwork_search_board_js -->|4| mtodo_hide_snooze_undo_js
  mschedule_calendar_js -->|9| mcore_storage_js
  mschedule_calendar_js -->|2| mcore_shell_js
  mschedule_calendar_js -->|5| mcore_views_js
  mbudget_budget_js -->|2| mcore_shell_js
  mbudget_budget_js -->|7| mcore_storage_js
  mbudget_budget_js -->|5| mbudget_budget_home_js
  mbudget_budget_js -->|2| mcore_views_js
  mbudget_budget_js -->|2| mcore_events_js
  mattendance_attendance_js -->|3| mcore_shell_js
  mattendance_attendance_js -->|9| mcore_storage_js
  mattendance_attendance_js -->|2| mhome_home_view_js
  mattendance_attendance_js -->|3| mschedule_calendar_js
  mattendance_attendance_js -->|2| mattendance_work_hours_js
  mattendance_attendance_js -->|2| mcore_views_js
  msettings_report_settings_js -->|2| mcore_overlays_js
  msettings_report_settings_js -->|16| mcore_storage_js
  msettings_report_settings_js -->|5| mcore_shell_js
  msettings_report_settings_js -->|9| mcore_views_js
  msettings_report_settings_js -->|3| mcore_events_js
  msettings_report_settings_js -->|3| mcore_data_js
  msettings_report_settings_js -->|2| msettings_automation_js
  msettings_report_settings_js -->|5| mchat_ai_js
  msettings_report_settings_js -->|2| mworkcenter_browser_js
  msettings_report_settings_js -->|2| msafety_governance_js
  msettings_report_settings_js -->|2| mtodo_hide_snooze_undo_js
  msettings_report_settings_js -->|2| mcore_timers_keys_js
  mwork_detail_pane_js -->|4| mcore_shell_js
  mwork_detail_pane_js -->|9| mcore_storage_js
  mwork_detail_pane_js -->|6| mcore_views_js
  mwork_detail_pane_js -->|2| mcore_events_js
  mwork_detail_pane_js -->|3| mwork_mail_compose_js
  mwork_detail_pane_js -->|2| mcore_lifecycle_js
  mwork_detail_pane_js -->|4| mcore_data_js
  mwork_detail_pane_js -->|3| mschedule_calendar_js
  mwork_detail_pane_js -->|4| mdrafting_draft_engine_js
  mwork_mail_compose_js -->|3| mcore_storage_js
  mwork_mail_compose_js -->|2| mcore_shell_js
  mwork_mail_compose_js -->|7| mwork_detail_pane_js
  mtodo_hide_snooze_undo_js -->|6| mcore_storage_js
  mtodo_hide_snooze_undo_js -->|3| mcore_data_js
  mtodo_hide_snooze_undo_js -->|2| mcore_events_js
  mtodo_hide_snooze_undo_js -->|2| mcore_shell_js
  mtodo_hide_snooze_undo_js -->|4| mcore_views_js
  mtodo_hide_snooze_undo_js -->|6| mwork_detail_pane_js
  mtodo_hide_snooze_undo_js -->|2| mtodo_todo_js
  mtodo_hide_snooze_undo_js -->|2| mwork_search_board_js
  mcore_overlays_js -->|5| mcore_shell_js
  mcore_overlays_js -->|8| mcore_storage_js
  mcore_overlays_js -->|6| mcore_views_js
  mcore_overlays_js -->|5| mcore_data_js
  mcore_overlays_js -->|2| mwork_detail_pane_js
  mcore_overlays_js -->|2| mworkcenter_browser_js
  mcore_overlays_js -->|2| msettings_report_settings_js
  mcore_overlays_js -->|2| mdrafting_payment_goods_js
  mcore_overlays_js -->|3| msafety_governance_js
  mcore_overlays_js -->|2| mchat_command_console_js
  mcore_overlays_js -->|3| mwork_notifications_people_js
  mcore_events_js -->|4| mcore_shell_js
  mcore_events_js -->|22| mcore_storage_js
  mcore_events_js -->|3| mdrafting_draft_engine_js
  mcore_events_js -->|12| msafety_recorder_js
  mcore_events_js -->|18| mcore_overlays_js
  mcore_events_js -->|2| mcore_usage_js
  mcore_events_js -->|6| mcore_data_js
  mcore_events_js -->|2| mcore_timers_keys_js
  mcore_events_js -->|16| mwork_detail_pane_js
  mcore_events_js -->|2| mcore_lifecycle_js
  mcore_events_js -->|8| mcore_views_js
  mcore_events_js -->|5| mchat_command_console_js
  mcore_events_js -->|7| mdrafting_payment_goods_js
  mcore_events_js -->|3| mschedule_gcal_js
  mcore_events_js -->|14| mschedule_resource_js
  mcore_events_js -->|9| mchat_ai_js
  mcore_events_js -->|9| mbudget_expense_js
  mcore_events_js -->|9| msafety_governance_js
  mcore_events_js -->|21| msettings_report_settings_js
  mcore_events_js -->|2| mwork_mail_compose_js
  mcore_events_js -->|6| mwork_search_board_js
  mcore_events_js -->|2| mwork_approval_mail_js
  mcore_events_js -->|12| mwork_notifications_people_js
  mcore_events_js -->|7| mbudget_budget_js
  mcore_events_js -->|2| mhome_today_js
  mcore_events_js -->|3| mtodo_hide_snooze_undo_js
  mcore_events_js -->|2| mschedule_calendar_js
  mcore_events_js -->|2| msettings_automation_js
  mcore_events_js -->|4| mwork_docs_js
  mcore_events_js -->|3| mbudget_budget_home_js
  mcore_events_js -->|3| mtodo_todo_js
  mwork_receipt_js -->|3| mcore_storage_js
  mwork_receipt_js -->|2| mcore_shell_js
  mwork_receipt_js -->|2| mdrafting_draft_engine_js
  mcore_lifecycle_js -->|2| mcore_data_js
  mcore_lifecycle_js -->|8| mcore_shell_js
  mcore_lifecycle_js -->|9| mcore_views_js
  mcore_lifecycle_js -->|3| mcore_storage_js
  mcore_lifecycle_js -->|2| mcore_overlays_js
  mcore_lifecycle_js -->|7| msafety_governance_js
  mcore_lifecycle_js -->|4| mcore_timers_keys_js
  mcore_lifecycle_js -->|2| msettings_automation_js
  mchat_command_console_js -->|2| mcore_shell_js
  mchat_command_console_js -->|5| mcore_storage_js
  mchat_command_console_js -->|3| mcore_views_js
  mchat_command_console_js -->|2| mcore_events_js
  mchat_command_console_js -->|6| mwork_detail_pane_js
  mchat_command_console_js -->|2| mchat_engine_js
  mdrafting_draft_engine_js -->|2| msafety_governance_js
  mdrafting_draft_engine_js -->|5| mcore_storage_js
  mdrafting_draft_engine_js -->|3| mcore_shell_js
  mdrafting_draft_engine_js -->|2| mcore_events_js
  mdrafting_draft_engine_js -->|4| mcore_overlays_js
  mdrafting_draft_engine_js -->|3| mwork_detail_pane_js
  mdrafting_payment_goods_js -->|10| mdrafting_draft_engine_js
  mdrafting_payment_goods_js -->|2| mcore_shell_js
  mdrafting_payment_goods_js -->|4| mcore_overlays_js
  mdrafting_payment_goods_js -->|3| mcore_storage_js
  mdrafting_plan_draft_js -->|2| mcore_storage_js
  mdrafting_plan_draft_js -->|5| mdrafting_draft_engine_js
  msafety_recorder_js -->|4| mcore_shell_js
  msafety_recorder_js -->|4| mdrafting_draft_engine_js
  msafety_recorder_js -->|5| mcore_storage_js
  msafety_recorder_js -->|2| mcore_overlays_js
  msafety_governance_js -->|4| mcore_shell_js
  msafety_governance_js -->|9| mcore_storage_js
  msafety_governance_js -->|2| mwork_detail_pane_js
  msafety_governance_js -->|2| mdrafting_draft_engine_js
  msafety_governance_js -->|2| mworkcenter_browser_js
  msafety_governance_js -->|2| mcore_views_js
  msafety_governance_js -->|2| mwork_docs_js
  msafety_governance_js -->|3| mcore_overlays_js
  msafety_governance_js -->|5| mchat_ai_js
  mbudget_expense_js -->|2| mcore_shell_js
  mbudget_expense_js -->|2| mcore_events_js
  mbudget_expense_js -->|3| mcore_storage_js
  mbudget_expense_js -->|2| mbudget_card_js
  mbudget_expense_js -->|2| mbudget_etax_js
  mbudget_expense_js -->|3| mcore_overlays_js
  mchat_ai_js -->|3| msafety_governance_js
  mchat_ai_js -->|5| mcore_storage_js
  mchat_ai_js -->|2| mcore_shell_js
  mchat_ai_js -->|4| mcore_overlays_js
  mchat_ai_js -->|2| mcore_views_js
  mschedule_resource_js -->|6| mcore_storage_js
  mschedule_resource_js -->|3| mcore_shell_js
  mschedule_resource_js -->|2| mcore_lifecycle_js
  mschedule_resource_js -->|2| msafety_governance_js
  mschedule_resource_js -->|2| mcore_views_js
  mcore_changelog_js -->|3| mcore_storage_js
  mcore_changelog_js -->|2| mworkcenter_browser_js
  mcore_changelog_js -->|2| mcore_shell_js
  mattendance_request_js -->|2| mschedule_calendar_js
  mattendance_request_js -->|3| mcore_shell_js
  mattendance_request_js -->|5| mcore_storage_js
  mattendance_request_js -->|2| mchat_command_console_js
  mattendance_request_js -->|9| mattendance_request_ui_js
  mattendance_request_js -->|4| mcore_overlays_js
  mattendance_request_js -->|4| mdrafting_draft_engine_js
  mattendance_request_js -->|4| mwork_detail_pane_js
  mattendance_request_ui_js -->|2| mcore_shell_js
  mattendance_request_ui_js -->|3| mcore_storage_js
  mschedule_gcal_js -->|3| mcore_storage_js
  mschedule_gcal_js -->|2| mcore_shell_js
  mschedule_gcal_js -->|2| mcore_events_js
  mschedule_gcal_js -->|2| mcore_views_js
  mhome_home_view_js -->|8| mcore_storage_js
  mhome_home_view_js -->|4| mcore_shell_js
  mhome_home_view_js -->|7| mcore_views_js
  mhome_home_view_js -->|2| mwork_approval_mail_js
  mhome_home_view_js -->|3| mschedule_calendar_js
  mhome_home_view_js -->|2| mhome_home_cards_js
  mhome_home_view_js -->|2| mchat_ui_js
  mhome_home_view_js -->|2| mchat_engine_js
  mhome_home_view_js -->|2| mschedule_resource_js
  mchat_ui_js -->|6| mcore_storage_js
  mchat_ui_js -->|3| mcore_shell_js
  mchat_ui_js -->|3| mhome_home_view_js
  mchat_ui_js -->|4| mcore_views_js
  mchat_ui_js -->|8| mchat_engine_js
  mchat_ui_js -->|2| mcore_events_js
  mchat_ui_js -->|5| mwork_detail_pane_js
  mchat_engine_js -->|5| mcore_storage_js
  mchat_engine_js -->|2| mchat_ui_js
  mchat_engine_js -->|6| mchat_ai_js
  mchat_engine_js -->|2| mcore_views_js
  mchat_engine_js -->|2| mchat_understand_js
  mchat_engine_js -->|2| mcore_events_js
  mchat_tools_read_js -->|8| mcore_storage_js
  mchat_tools_read_js -->|7| mcore_views_js
  mchat_tools_read_js -->|3| mschedule_calendar_js
  mchat_tools_read_js -->|2| mcore_data_js
  mchat_tools_read_js -->|3| mchat_engine_js
  mchat_tools_read_js -->|2| msafety_governance_js
  mchat_tools_read_js -->|2| mwork_detail_pane_js
  mchat_tools_read_js -->|4| mchat_command_console_js
  mchat_tools_read_js -->|2| mschedule_gsync_js
  mchat_tools_act_js -->|5| mcore_storage_js
  mchat_tools_act_js -->|4| mchat_tools_read_js
  mchat_tools_act_js -->|4| mchat_command_console_js
  mchat_tools_act_js -->|4| mchat_understand_js
  mchat_tools_act_js -->|2| mwork_detail_pane_js
  mchat_tools_act_js -->|2| mtodo_todo_js
  mchat_tools_act_js -->|4| mcore_views_js
  mschedule_gsync_js -->|5| mcore_storage_js
  mschedule_gsync_js -->|2| mschedule_gcal_js
  mschedule_gsync_js -->|4| mcore_views_js
  mschedule_gsync_js -->|2| mcore_shell_js
  mwork_docs_js -->|6| mcore_storage_js
  mwork_docs_js -->|2| mwork_search_board_js
  mwork_docs_js -->|3| mcore_views_js
  mwork_docs_js -->|2| mcore_shell_js
  mwork_docs_js -->|2| mwork_detail_pane_js
  mchat_tools_more_js -->|7| mcore_storage_js
  mchat_tools_more_js -->|5| mchat_tools_read_js
  mchat_tools_more_js -->|2| mchat_engine_js
  mchat_tools_more_js -->|2| mattendance_attendance_js
  mchat_tools_more_js -->|4| mcore_views_js
  mchat_tools_more_js -->|2| mcore_data_js
  mchat_tools_more_js -->|2| mtodo_hide_snooze_undo_js
  msettings_automation_js -->|7| mcore_storage_js
  msettings_automation_js -->|6| mchat_engine_js
  msettings_automation_js -->|2| mcore_data_js
  msettings_automation_js -->|2| mcore_shell_js
  msettings_automation_js -->|2| mhome_home_view_js
  msettings_automation_js -->|2| mcore_lifecycle_js
  msettings_automation_js -->|2| mcore_events_js
  mwork_notifications_people_js -->|6| mcore_storage_js
  mwork_notifications_people_js -->|3| mcore_views_js
  mwork_notifications_people_js -->|2| mcore_shell_js
  mcore_motion_js -->|3| mcore_shell_js
  mcore_motion_js -->|2| mhome_home_view_js
  mdrafting_result_evidence_js -->|4| mcore_storage_js
  mcore_usage_js -->|8| mcore_storage_js
  mcore_usage_js -->|2| mcore_shell_js
  mdrafting_result_review_js -->|2| mcore_storage_js
  mchat_understand_js -->|6| mcore_storage_js
  mchat_understand_js -->|2| mchat_ai_js
  mchat_understand_js -->|4| mchat_engine_js
  mchat_understand_js -->|3| mchat_command_console_js
  mchat_understand_js -->|2| mwork_detail_pane_js
  mchat_understand_js -->|2| mchat_tools_read_js
  mchat_understand_js -->|3| mcore_views_js
  mchat_understand_2_js -->|12| mchat_understand_js
  mchat_understand_2_js -->|3| mchat_engine_js
  mchat_understand_2_js -->|5| mcore_storage_js
  mchat_understand_2_js -->|2| mcore_views_js
  mchat_understand_2_js -->|2| mchat_command_console_js
  mchat_understand_2_js -->|2| mcore_data_js
  mchat_understand_2_js -->|2| mwork_detail_pane_js
  mchat_attach_js -->|14| mchat_understand_js
  mchat_attach_js -->|4| mcore_storage_js
  mchat_attach_js -->|4| mchat_engine_js
  mchat_attach_js -->|2| mchat_command_console_js
  mchat_quality_js -->|2| mcore_views_js
  mchat_quality_js -->|5| mchat_understand_js
  mchat_quality_js -->|6| mcore_storage_js
  mchat_quality_js -->|2| mwork_detail_pane_js
  mchat_quality_js -->|2| mcore_shell_js
  mchat_quality_js -->|3| mchat_engine_js
  mchat_quality_js -->|3| mchat_tools_read_js
  mchat_precise_js -->|2| mchat_engine_js
  mchat_precise_js -->|4| mcore_storage_js
  mchat_precise_js -->|2| mchat_tools_read_js
  mchat_precise_js -->|2| mchat_tools_more_js
  mchat_precise_js -->|3| mchat_understand_js
  mchat_precise_js -->|4| mwork_detail_pane_js
  mchat_precise_js -->|4| mdrafting_draft_engine_js
  mchat_find_js -->|2| mchat_engine_js
  mchat_find_js -->|3| mchat_tools_more_js
  mchat_find_js -->|2| mschedule_calendar_js
  mchat_find_js -->|2| mcore_storage_js
  mchat_habits_js -->|3| mchat_engine_js
  mchat_habits_js -->|3| mchat_tools_more_js
  mchat_habits_js -->|3| mcore_storage_js
  mchat_habits_js -->|3| mwork_detail_pane_js
  mchat_habits_js -->|2| mchat_tools_read_js
  mchat_open_js -->|2| mchat_engine_js
  mchat_open_js -->|2| mchat_tools_more_js
  mchat_open_js -->|5| mwork_detail_pane_js
  mchat_open_js -->|3| mcore_storage_js
  mchat_open_js -->|3| mchat_understand_js
  mchat_open_js -->|2| mchat_tools_read_js
  mtodo_todo_js -->|9| mcore_storage_js
  mtodo_todo_js -->|3| mcore_shell_js
  mtodo_todo_js -->|4| mcore_views_js
  mtodo_todo_js -->|2| mhome_today_js
  mtodo_todo_js -->|2| mhome_home_view_js
  mtodo_todo_js -->|3| mcore_date_picker_js
  mtodo_todo_js -->|2| mcore_events_js
  mtodo_todo_js -->|7| mtodo_todo_views_js
  mtodo_todo_js -->|3| mbudget_plan_js
  mtodo_todo_js -->|3| mcore_overlays_js
  mbudget_plan_js -->|3| mcore_shell_js
  mbudget_plan_js -->|7| mcore_storage_js
  mbudget_plan_js -->|7| mtodo_todo_js
  mbudget_plan_js -->|2| mcore_views_js
  mbudget_plan_js -->|3| mdrafting_draft_engine_js
  mbudget_plan_js -->|2| mcore_lifecycle_js
  mbudget_plan_js -->|2| mcore_events_js
  mbudget_plan_js -->|4| mcore_overlays_js
  mchat_tools_todo_js -->|3| mtodo_todo_js
  mchat_tools_todo_js -->|4| mcore_storage_js
  mbudget_budget_home_js -->|5| mcore_storage_js
  mbudget_budget_home_js -->|9| mbudget_plan_js
  mbudget_budget_home_js -->|3| mcore_shell_js
  mbudget_budget_home_js -->|2| mcore_views_js
  mbudget_budget_home_js -->|2| mtodo_todo_js
  mbudget_budget_home_js -->|3| mbudget_budget_js
  mchat_tools_free_time_js -->|3| mcore_storage_js
  mchat_tools_free_time_js -->|5| mchat_tools_read_js
  mtodo_todo_views_js -->|26| mtodo_todo_js
  mtodo_todo_views_js -->|6| mcore_storage_js
  mtodo_todo_views_js -->|3| mcore_shell_js
  mtodo_todo_views_js -->|2| mcore_views_js
  mtodo_todo_views_js -->|5| mcore_overlays_js
  mtodo_todo_views_js -->|3| mwork_detail_pane_js
  mtodo_actions_js -->|13| mtodo_hide_snooze_undo_js
  mtodo_actions_js -->|2| mcore_overlays_js
  mtodo_actions_js -->|3| mcore_storage_js
  mtodo_actions_js -->|3| mtodo_todo_js
  mtodo_actions_js -->|2| mcore_events_js
  mtodo_actions_js -->|3| mwork_detail_pane_js
  mtodo_actions_js -->|4| mcore_views_js
  mtodo_actions_js -->|2| mwork_search_board_js
  mbudget_card_js -->|6| mcore_storage_js
  mbudget_card_js -->|2| mcore_views_js
  mbudget_card_js -->|2| mbudget_budget_home_js
  mbudget_card_js -->|3| mcore_shell_js
  mcore_date_picker_js -->|3| mcore_shell_js
  mcore_date_picker_js -->|2| mcore_storage_js
  mbudget_etax_js -->|6| mcore_storage_js
  mbudget_etax_js -->|2| mbudget_budget_home_js
  mbudget_etax_js -->|3| mcore_shell_js
  mbudget_etax_js -->|7| mbudget_card_js
  mhome_home_cards_js -->|2| mcore_shell_js
  mhome_home_cards_js -->|6| mcore_storage_js
  mhome_home_cards_js -->|2| mhome_home_view_js
  mattendance_work_hours_js -->|9| mcore_storage_js
  mattendance_work_hours_js -->|2| mschedule_calendar_js
  mattendance_work_hours_js -->|3| mcore_shell_js
  mattendance_work_hours_js -->|2| mcore_views_js
```

## 화면 이벤트 -> 처리 함수 (일부)

```mermaid
flowchart LR
  a_skipMain(["skipMain"])
  a_skipMain --> f_$["$()"]
  a_refresh(["refresh"])
  a_refresh --> f_refresh["refresh()"]
  a_applyRefresh(["applyRefresh"])
  a_applyRefresh --> f_applyPendingRefresh["applyPendingRefresh()"]
  a_close(["close"])
  a_close --> f_close["close()"]
  a_home(["home"])
  a_home --> f_goHome["goHome()"]
  a_apOpen(["apOpen"])
  a_apOpen --> f_findDoc["findDoc()"]
  a_apOpen --> f_leavePane["leavePane()"]
  a_apOpen --> f_renderMain["renderMain()"]
  a_copyErrors(["copyErrors"])
  a_copyErrors --> f_copyText["copyText()"]
  a_setTodayTab(["setTodayTab"])
  a_setTodayTab --> f_renderMain["renderMain()"]
  a_stateFilter(["stateFilter"])
  a_stateFilter --> f_renderMain["renderMain()"]
  a_rowMenu(["rowMenu"])
  a_rowMenu --> f_closeOverlay["closeOverlay()"]
  a_rowMenu --> f_openMenu["openMenu()"]
  a_coach(["coach"])
  a_coach --> f_startCoach["startCoach()"]
  a_coachNext(["coachNext"])
  a_coachNext --> f_coachNext["coachNext()"]
  a_coachEnd(["coachEnd"])
  a_coachEnd --> f_endCoach["endCoach()"]
  a_openCmd(["openCmd"])
  a_openCmd --> f_openCommandConsole["openCommandConsole()"]
  a_openChatHome(["openChatHome"])
  a_openChatHome --> f_closeOverlay["closeOverlay()"]
  a_openHistory(["openHistory"])
  a_openHistory --> f_openActionHistory["openActionHistory()"]
  a_submitCmd(["submitCmd"])
  a_submitCmd --> f_$["$()"]
  a_submitCmd --> f_executeCommandWorkflow["executeCommandWorkflow()"]
  a_runPreset(["runPreset"])
  a_runPreset --> f_executeCommandWorkflow["executeCommandWorkflow()"]
  a_recoverWeekly(["recoverWeekly"])
  a_recoverWeekly --> f_cAct["cAct()"]
  a_recoverWeekly --> f_toast["toast()"]
  a_recoverWeekly --> f_saveLocal["saveLocal()"]
  a_clearHistory(["clearHistory"])
  a_clearHistory --> f_cAct["cAct()"]
  a_clearHistory --> f_logActionRecord["logActionRecord()"]
  a_clearHistory --> f_openActionHistory["openActionHistory()"]
  a_mailToDraft(["mailToDraft"])
  a_mailToDraft --> f_mailToDraft["mailToDraft()"]
  a_quickDraft(["quickDraft"])
  a_quickDraft --> f_openResultPlanPicker["openResultPlanPicker()"]
  a_quickDraft --> f_autoStartDraft["autoStartDraft()"]
  a_openPay(["openPay"])
  a_openPay --> f_openPaymentHub["openPaymentHub()"]
  a_openChangelog(["openChangelog"])
  a_openChangelog --> f_openChangelog["openChangelog()"]
  a_goResource(["goResource"])
  a_goResource --> f_closeOverlay["closeOverlay()"]
  a_goResource --> f_go["go()"]
  a_gcalMode(["gcalMode"])
  a_gcalMode --> f_gcalCfg["gcalCfg()"]
  a_gcalMode --> f_saveLocal["saveLocal()"]
  a_gcalMode --> f_renderMain["renderMain()"]
  a_gcalSave(["gcalSave"])
  a_gcalSave --> f_gcalSave["gcalSave()"]
  a_gcalCancel(["gcalCancel"])
  a_gcalCancel --> f_renderMain["renderMain()"]
  a_gcalEdit(["gcalEdit"])
  a_gcalEdit --> f_renderMain["renderMain()"]
  a_gcalNew(["gcalNew"])
  a_gcalNew --> f_gcalOpenTab["gcalOpenTab()"]
  a_gcalOpen(["gcalOpen"])
  a_gcalOpen --> f_gcalOpenTab["gcalOpenTab()"]
  a_gcalOpen --> f_gcalCfg["gcalCfg()"]
  a_resSel(["resSel"])
  a_resSel --> f_resSel["resSel()"]
  a_resDay(["resDay"])
  a_resDay --> f_resDay["resDay()"]
  a_resFree(["resFree"])
  a_resFree --> f_resFree["resFree()"]
  a_resBook(["resBook"])
  a_resBook --> f_resBook["resBook()"]
  a_resDur(["resDur"])
  a_resDur --> f_resDur["resDur()"]
  a_resPDur(["resPDur"])
  a_resPDur --> f_resPDur["resPDur()"]
  a_resReload(["resReload"])
  a_resReload --> f_resReload["resReload()"]
  a_resHistory(["resHistory"])
  a_resHistory --> f_resHistory["resHistory()"]
  a_resMineMore(["resMineMore"])
  a_resMineMore --> f_resMineMore["resMineMore()"]
```

## 규모

| 파일 | 줄 | 정의 |
|---|---|---|
| core/storage.js | 368 | 56 |
| core/shell.js | 164 | 20 |
| core/data.js | 191 | 25 |
| core/timers-keys.js | 154 | 10 |
| core/views.js | 235 | 33 |
| home/today.js | 135 | 11 |
| core/charts.js | 75 | 9 |
| work/approval-mail.js | 161 | 16 |
| work/search-board.js | 196 | 25 |
| schedule/calendar.js | 133 | 18 |
| budget/budget.js | 214 | 11 |
| attendance/attendance.js | 133 | 7 |
| settings/report-settings.js | 336 | 34 |
| work/detail-pane.js | 581 | 37 |
| work/mail-compose.js | 195 | 8 |
| todo/hide-snooze-undo.js | 145 | 16 |
| core/overlays.js | 360 | 34 |
| core/events.js | 506 | 9 |
| work/receipt.js | 133 | 4 |
| core/lifecycle.js | 51 | 11 |
| chat/command-console.js | 436 | 21 |
| drafting/draft-engine.js | 600 | 42 |
| drafting/payment-goods.js | 151 | 13 |
| drafting/plan-draft.js | 281 | 9 |
| safety/recorder.js | 368 | 33 |
| safety/governance.js | 323 | 34 |
| budget/expense.js | 140 | 18 |
| chat/ai.js | 265 | 33 |
| schedule/resource.js | 312 | 41 |
| home/home-resource.js | 21 | 1 |
| core/changelog.js | 17 | 1 |
| attendance/request.js | 565 | 16 |
| attendance/request-ui.js | 228 | 17 |
| schedule/gcal.js | 76 | 12 |
| home/home-view.js | 280 | 21 |
| chat/ui.js | 354 | 26 |
| chat/engine.js | 476 | 28 |
| chat/tools-read.js | 465 | 10 |
| chat/tools-act.js | 292 | 8 |
| schedule/gsync.js | 213 | 23 |
| work/docs.js | 133 | 13 |
| chat/tools-more.js | 452 | 13 |
| settings/automation.js | 361 | 30 |
| work/notifications-people.js | 236 | 37 |
| core/motion.js | 93 | 16 |
| drafting/result-evidence.js | 62 | 1 |
| core/usage.js | 59 | 7 |
| drafting/result-body.js | 76 | 1 |
| drafting/result-review.js | 76 | 1 |
| chat/understand.js | 213 | 19 |
| chat/understand-2.js | 175 | 4 |
| chat/attach.js | 186 | 8 |
| chat/quality.js | 189 | 5 |
| chat/precise.js | 143 | 1 |
| chat/find.js | 85 | 5 |
| chat/habits.js | 95 | 0 |
| chat/open.js | 53 | 0 |
| todo/todo.js | 741 | 72 |
| budget/plan.js | 257 | 26 |
| chat/tools-todo.js | 58 | 0 |
| budget/budget-home.js | 170 | 13 |
| chat/tools-free-time.js | 55 | 0 |
| todo/todo-views.js | 259 | 27 |
| todo/actions.js | 24 | 0 |
| budget/card.js | 167 | 13 |
| core/date-picker.js | 135 | 13 |
| budget/etax.js | 141 | 8 |
| home/home-cards.js | 63 | 4 |
| attendance/work-hours.js | 112 | 10 |
