# 업무센터 코드 그래프

자동 생성: `npm run graph:write`. 직접 수정하지 마세요.

## 모듈 의존 (가중치 2 이상)

```mermaid
flowchart LR
  mcore_storage_js["core/storage<br/>378줄"]
  mcore_gw_dom_js["core/gw-dom<br/>14줄"]
  mcore_shell_js["core/shell<br/>164줄"]
  mcore_data_js["core/data<br/>191줄"]
  mcore_timers_keys_js["core/timers-keys<br/>154줄"]
  mcore_views_js["core/views<br/>235줄"]
  mhome_today_js["home/today<br/>138줄"]
  mcore_charts_js["core/charts<br/>75줄"]
  mwork_approval_mail_js["work/approval-mail<br/>163줄"]
  mwork_search_board_js["work/search-board<br/>107줄"]
  mtodo_board_js["todo/board<br/>93줄"]
  mschedule_calendar_js["schedule/calendar<br/>137줄"]
  mbudget_budget_js["budget/budget<br/>214줄"]
  mattendance_attendance_js["attendance/attendance<br/>133줄"]
  msettings_report_settings_js["settings/report-settings<br/>336줄"]
  mwork_detail_pane_js["work/detail-pane<br/>597줄"]
  mwork_mail_compose_js["work/mail-compose<br/>195줄"]
  mtodo_hide_snooze_undo_js["todo/hide-snooze-undo<br/>146줄"]
  mcore_overlays_js["core/overlays<br/>360줄"]
  mcore_events_js["core/events<br/>192줄"]
  mwork_receipt_js["work/receipt<br/>133줄"]
  mcore_lifecycle_js["core/lifecycle<br/>51줄"]
  mchat_command_console_js["chat/command-console<br/>436줄"]
  mdrafting_draft_engine_js["drafting/draft-engine<br/>600줄"]
  mdrafting_payment_goods_js["drafting/payment-goods<br/>151줄"]
  mdrafting_plan_draft_js["drafting/plan-draft<br/>283줄"]
  msafety_recorder_js["safety/recorder<br/>368줄"]
  msafety_governance_js["safety/governance<br/>323줄"]
  mbudget_expense_js["budget/expense<br/>140줄"]
  mchat_ai_js["chat/ai<br/>308줄"]
  mschedule_resource_js["schedule/resource<br/>323줄"]
  mhome_home_resource_js["home/home-resource<br/>21줄"]
  mcore_changelog_js["core/changelog<br/>17줄"]
  mattendance_request_js["attendance/request<br/>565줄"]
  mattendance_request_ui_js["attendance/request-ui<br/>228줄"]
  mschedule_gcal_js["schedule/gcal<br/>76줄"]
  mhome_home_view_js["home/home-view<br/>280줄"]
  mchat_ui_js["chat/ui<br/>354줄"]
  mchat_engine_js["chat/engine<br/>493줄"]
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
  mtodo_todo_js["todo/todo<br/>305줄"]
  mtodo_editor_js["todo/editor<br/>263줄"]
  mtodo_todo_handlers_js["todo/todo-handlers<br/>178줄"]
  mbudget_plan_js["budget/plan<br/>257줄"]
  mchat_tools_todo_js["chat/tools-todo<br/>58줄"]
  mbudget_budget_home_js["budget/budget-home<br/>173줄"]
  mchat_tools_free_time_js["chat/tools-free-time<br/>55줄"]
  mtodo_todo_views_js["todo/todo-views<br/>258줄"]
  mtodo_actions_js["todo/actions<br/>25줄"]
  mbudget_card_js["budget/card<br/>167줄"]
  mcore_date_picker_js["core/date-picker<br/>135줄"]
  mbudget_etax_js["budget/etax<br/>141줄"]
  mhome_home_cards_js["home/home-cards<br/>63줄"]
  mattendance_work_hours_js["attendance/work-hours<br/>112줄"]
  mwork_actions_js["work/actions<br/>96줄"]
  mhome_actions_js["home/actions<br/>17줄"]
  mchat_actions_js["chat/actions<br/>25줄"]
  msettings_actions_js["settings/actions<br/>35줄"]
  mdrafting_actions_js["drafting/actions<br/>20줄"]
  mschedule_actions_js["schedule/actions<br/>30줄"]
  mbudget_actions_js["budget/actions<br/>37줄"]
  msafety_actions_js["safety/actions<br/>34줄"]
  mattendance_actions_js["attendance/actions<br/>11줄"]
  mcore_storage_js -->|2| mtodo_hide_snooze_undo_js
  mcore_storage_js -->|3| mcore_data_js
  mcore_shell_js -->|3| mcore_storage_js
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
  mcore_views_js -->|2| mtodo_todo_js
  mcore_views_js -->|3| mwork_detail_pane_js
  mcore_views_js -->|2| mwork_search_board_js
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
  mwork_search_board_js -->|2| mcore_shell_js
  mwork_search_board_js -->|5| mcore_storage_js
  mwork_search_board_js -->|3| mcore_views_js
  mtodo_board_js -->|7| mcore_storage_js
  mtodo_board_js -->|3| mcore_shell_js
  mtodo_board_js -->|4| mcore_views_js
  mtodo_board_js -->|2| mcore_events_js
  mtodo_board_js -->|4| mtodo_hide_snooze_undo_js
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
  msettings_report_settings_js -->|17| mcore_storage_js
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
  mtodo_hide_snooze_undo_js -->|2| mtodo_board_js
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
  mcore_events_js -->|6| mcore_storage_js
  mcore_events_js -->|15| mcore_overlays_js
  mcore_events_js -->|2| mcore_usage_js
  mcore_events_js -->|2| mcore_lifecycle_js
  mcore_events_js -->|3| mcore_views_js
  mcore_events_js -->|2| mtodo_hide_snooze_undo_js
  mcore_events_js -->|6| msettings_report_settings_js
  mcore_events_js -->|3| mwork_docs_js
  mcore_events_js -->|3| mbudget_budget_home_js
  mcore_events_js -->|2| mtodo_todo_handlers_js
  mcore_events_js -->|4| mwork_notifications_people_js
  mcore_events_js -->|2| mbudget_budget_js
  mcore_events_js -->|5| mschedule_resource_js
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
  mchat_command_console_js -->|2| mwork_search_board_js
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
  msafety_governance_js -->|10| mcore_storage_js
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
  mattendance_request_ui_js -->|4| mcore_storage_js
  mattendance_request_ui_js -->|2| mcore_shell_js
  mschedule_gcal_js -->|3| mcore_storage_js
  mschedule_gcal_js -->|2| mcore_shell_js
  mschedule_gcal_js -->|2| mcore_events_js
  mschedule_gcal_js -->|2| mcore_views_js
  mhome_home_view_js -->|8| mcore_storage_js
  mhome_home_view_js -->|4| mcore_shell_js
  mhome_home_view_js -->|7| mcore_views_js
  mhome_home_view_js -->|3| mwork_approval_mail_js
  mhome_home_view_js -->|4| mschedule_calendar_js
  mhome_home_view_js -->|2| mhome_home_cards_js
  mhome_home_view_js -->|2| mchat_ui_js
  mhome_home_view_js -->|2| mchat_engine_js
  mchat_ui_js -->|6| mcore_storage_js
  mchat_ui_js -->|3| mcore_shell_js
  mchat_ui_js -->|3| mhome_home_view_js
  mchat_ui_js -->|4| mcore_views_js
  mchat_ui_js -->|8| mchat_engine_js
  mchat_ui_js -->|2| mcore_events_js
  mchat_ui_js -->|5| mwork_detail_pane_js
  mchat_ui_js -->|2| mwork_search_board_js
  mchat_engine_js -->|5| mcore_storage_js
  mchat_engine_js -->|2| mchat_ui_js
  mchat_engine_js -->|8| mchat_ai_js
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
  mchat_tools_act_js -->|2| mschedule_resource_js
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
  mchat_tools_more_js -->|2| mwork_detail_pane_js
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
  mcore_usage_js -->|9| mcore_storage_js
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
  mtodo_todo_js -->|8| mcore_storage_js
  mtodo_todo_js -->|3| mcore_shell_js
  mtodo_todo_js -->|3| mcore_views_js
  mtodo_todo_js -->|2| mhome_today_js
  mtodo_todo_js -->|3| mtodo_editor_js
  mtodo_todo_js -->|2| mcore_events_js
  mtodo_todo_js -->|3| mtodo_todo_views_js
  mtodo_editor_js -->|6| mcore_storage_js
  mtodo_editor_js -->|2| mbudget_plan_js
  mtodo_editor_js -->|3| mcore_shell_js
  mtodo_editor_js -->|9| mtodo_todo_js
  mtodo_editor_js -->|3| mtodo_todo_views_js
  mtodo_editor_js -->|2| mcore_events_js
  mtodo_editor_js -->|2| mcore_views_js
  mtodo_editor_js -->|2| mcore_date_picker_js
  mtodo_todo_handlers_js -->|12| mtodo_todo_js
  mtodo_todo_handlers_js -->|2| mcore_shell_js
  mtodo_todo_handlers_js -->|13| mtodo_editor_js
  mtodo_todo_handlers_js -->|3| mcore_storage_js
  mtodo_todo_handlers_js -->|3| mcore_overlays_js
  mbudget_plan_js -->|3| mcore_shell_js
  mbudget_plan_js -->|7| mcore_storage_js
  mbudget_plan_js -->|6| mtodo_todo_js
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
  mtodo_todo_views_js -->|20| mtodo_todo_js
  mtodo_todo_views_js -->|5| mtodo_editor_js
  mtodo_todo_views_js -->|6| mcore_storage_js
  mtodo_todo_views_js -->|3| mcore_shell_js
  mtodo_todo_views_js -->|2| mcore_views_js
  mtodo_todo_views_js -->|5| mcore_overlays_js
  mtodo_todo_views_js -->|3| mwork_detail_pane_js
  mtodo_actions_js -->|13| mtodo_hide_snooze_undo_js
  mtodo_actions_js -->|2| mcore_overlays_js
  mtodo_actions_js -->|3| mcore_storage_js
  mtodo_actions_js -->|2| mtodo_editor_js
  mtodo_actions_js -->|2| mcore_events_js
  mtodo_actions_js -->|4| mwork_detail_pane_js
  mtodo_actions_js -->|4| mcore_views_js
  mtodo_actions_js -->|2| mtodo_board_js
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
  mhome_home_cards_js -->|2| mbudget_budget_home_js
  mhome_home_cards_js -->|2| mcore_shell_js
  mhome_home_cards_js -->|5| mcore_storage_js
  mhome_home_cards_js -->|2| mhome_home_view_js
  mattendance_work_hours_js -->|9| mcore_storage_js
  mattendance_work_hours_js -->|2| mschedule_calendar_js
  mattendance_work_hours_js -->|3| mcore_shell_js
  mattendance_work_hours_js -->|2| mcore_views_js
  mwork_actions_js -->|16| mwork_detail_pane_js
  mwork_actions_js -->|4| mcore_storage_js
  mwork_actions_js -->|6| mcore_views_js
  mwork_actions_js -->|2| mcore_events_js
  mwork_actions_js -->|2| mwork_mail_compose_js
  mwork_actions_js -->|5| mcore_data_js
  mwork_actions_js -->|3| mcore_overlays_js
  mwork_actions_js -->|4| mwork_search_board_js
  mwork_actions_js -->|10| mwork_notifications_people_js
  mwork_actions_js -->|2| mtodo_board_js
  mhome_actions_js -->|3| mcore_storage_js
  mhome_actions_js -->|2| mcore_views_js
  mhome_actions_js -->|2| mhome_today_js
  mchat_actions_js -->|5| mchat_command_console_js
  mchat_actions_js -->|2| mcore_views_js
  mchat_actions_js -->|2| mcore_events_js
  mchat_actions_js -->|2| mcore_storage_js
  mchat_actions_js -->|8| mchat_ai_js
  msettings_actions_js -->|14| mcore_storage_js
  msettings_actions_js -->|2| mcore_events_js
  msettings_actions_js -->|15| msettings_report_settings_js
  msettings_actions_js -->|2| mcore_shell_js
  msettings_actions_js -->|2| mcore_lifecycle_js
  msettings_actions_js -->|2| mcore_overlays_js
  mdrafting_actions_js -->|2| mdrafting_draft_engine_js
  mdrafting_actions_js -->|6| mdrafting_payment_goods_js
  mschedule_actions_js -->|2| mcore_views_js
  mschedule_actions_js -->|3| mschedule_gcal_js
  mschedule_actions_js -->|3| mcore_storage_js
  mschedule_actions_js -->|9| mschedule_resource_js
  mschedule_actions_js -->|2| mschedule_calendar_js
  mschedule_actions_js -->|2| mwork_detail_pane_js
  mbudget_actions_js -->|9| mbudget_expense_js
  mbudget_actions_js -->|9| mcore_storage_js
  mbudget_actions_js -->|2| mwork_detail_pane_js
  mbudget_actions_js -->|2| mcore_views_js
  mbudget_actions_js -->|7| mbudget_budget_js
  mbudget_actions_js -->|2| mcore_shell_js
  msafety_actions_js -->|9| msafety_governance_js
  msafety_actions_js -->|3| mcore_storage_js
  msafety_actions_js -->|2| mcore_events_js
  msafety_actions_js -->|12| msafety_recorder_js
  mattendance_actions_js -->|2| mcore_views_js
  mattendance_actions_js -->|4| mcore_storage_js
  mattendance_actions_js -->|2| mcore_shell_js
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
  a_copyErrors(["copyErrors"])
  a_copyErrors --> f_copyText["copyText()"]
  a_rowMenu(["rowMenu"])
  a_rowMenu --> f_closeOverlay["closeOverlay()"]
  a_rowMenu --> f_openMenu["openMenu()"]
  a_coach(["coach"])
  a_coach --> f_startCoach["startCoach()"]
  a_coachNext(["coachNext"])
  a_coachNext --> f_coachNext["coachNext()"]
  a_coachEnd(["coachEnd"])
  a_coachEnd --> f_endCoach["endCoach()"]
  a_openChangelog(["openChangelog"])
  a_openChangelog --> f_openChangelog["openChangelog()"]
  a_view(["view"])
  a_view --> f_closeOverlay["closeOverlay()"]
  a_view --> f_openUnreadMail["openUnreadMail()"]
  a_view --> f_go["go()"]
  a_help(["help"])
  a_help --> f_toggleHelp["toggleHelp()"]
  a_ovDiscardNo(["ovDiscardNo"])
  a_ovDiscardNo --> f_$["$()"]
  a_ovDiscardYes(["ovDiscardYes"])
  a_ovDiscardYes --> f_closeOverlay["closeOverlay()"]
  a_closeHelp(["closeHelp"])
  a_closeHelp --> f_closeOverlay["closeOverlay()"]
  a_closeOverlay(["closeOverlay"])
  a_closeOverlay --> f_closeOverlay["closeOverlay()"]
  a_menuNew(["menuNew"])
  a_menuNew --> f_openMenu["openMenu()"]
  a_menuBell(["menuBell"])
  a_menuBell --> f_closeOverlay["closeOverlay()"]
  a_menuBell --> f_openMenu["openMenu()"]
  a_fsUp(["fsUp"])
  a_fsUp --> f_fontStep["fontStep()"]
  a_fsUp --> f_openMenu["openMenu()"]
  a_fsDown(["fsDown"])
  a_fsDown --> f_fontStep["fontStep()"]
  a_fsDown --> f_openMenu["openMenu()"]
  a_theme(["theme"])
  a_theme --> f_toggleTheme["toggleTheme()"]
  a_theme --> f_toast["toast()"]
  a_theme --> f_openMenu["openMenu()"]
  a_openPalette(["openPalette"])
  a_openPalette --> f_closeOverlay["closeOverlay()"]
  a_openPalette --> f_openPalette["openPalette()"]
  a_palRun(["palRun"])
  a_palRun --> f_palExec["palExec()"]
  a_area(["area"])
  a_area --> f_renderMain["renderMain()"]
  a_showHidden(["showHidden"])
  a_showHidden --> f_renderMain["renderMain()"]
  a_menuView(["menuView"])
  a_menuView --> f_openMenu["openMenu()"]
  a_copy(["copy"])
  a_copy --> f_copyText["copyText()"]
  a_toastUndo(["toastUndo"])
  a_toastUndo --> f_undo["undo()"]
  a_navMini(["navMini"])
  a_navMini --> f_saveLocal["saveLocal()"]
  a_navMini --> f_applyLook["applyLook()"]
  a_homeTile(["homeTile"])
  a_homeTile --> f_$["$()"]
  a_homeTile --> f_chatSend["chatSend()"]
  a_homeTile --> f_go["go()"]
  a_calReserve(["calReserve"])
  a_calReserve --> f_resSetDate["resSetDate()"]
  a_calReserve --> f_go["go()"]
  a_homeNext(["homeNext"])
  a_homeNext --> f_selectAction["selectAction()"]
  a_homeOpenToday(["homeOpenToday"])
  a_homeOpenToday --> f_go["go()"]
  a_chatChip(["chatChip"])
  a_chatChip --> f_chatSend["chatSend()"]
  a_chatSend(["chatSend"])
  a_chatSend --> f_chatSubmitFromInput["chatSubmitFromInput()"]
  a_chatStop(["chatStop"])
  a_chatStop --> f_chatStop["chatStop()"]
  a_chatClear(["chatClear"])
  a_chatClear --> f_chatClear["chatClear()"]
  a_chatClear --> f_chatState["chatState()"]
  a_chatClear --> f_$["$()"]
  a_chatConfirm(["chatConfirm"])
  a_chatConfirm --> f_chatConfirm["chatConfirm()"]
  a_chatCancel(["chatCancel"])
  a_chatCancel --> f_chatCancel["chatCancel()"]
```

## 규모

| 파일 | 줄 | 정의 |
|---|---|---|
| core/storage.js | 378 | 57 |
| core/gw-dom.js | 14 | 1 |
| core/shell.js | 164 | 20 |
| core/data.js | 191 | 25 |
| core/timers-keys.js | 154 | 10 |
| core/views.js | 235 | 33 |
| home/today.js | 138 | 13 |
| core/charts.js | 75 | 9 |
| work/approval-mail.js | 163 | 17 |
| work/search-board.js | 107 | 14 |
| todo/board.js | 93 | 12 |
| schedule/calendar.js | 137 | 20 |
| budget/budget.js | 214 | 11 |
| attendance/attendance.js | 133 | 7 |
| settings/report-settings.js | 336 | 34 |
| work/detail-pane.js | 597 | 40 |
| work/mail-compose.js | 195 | 8 |
| todo/hide-snooze-undo.js | 146 | 17 |
| core/overlays.js | 360 | 34 |
| core/events.js | 192 | 9 |
| work/receipt.js | 133 | 4 |
| core/lifecycle.js | 51 | 11 |
| chat/command-console.js | 436 | 21 |
| drafting/draft-engine.js | 600 | 42 |
| drafting/payment-goods.js | 151 | 13 |
| drafting/plan-draft.js | 283 | 10 |
| safety/recorder.js | 368 | 33 |
| safety/governance.js | 323 | 34 |
| budget/expense.js | 140 | 18 |
| chat/ai.js | 308 | 38 |
| schedule/resource.js | 323 | 44 |
| home/home-resource.js | 21 | 1 |
| core/changelog.js | 17 | 1 |
| attendance/request.js | 565 | 16 |
| attendance/request-ui.js | 228 | 17 |
| schedule/gcal.js | 76 | 12 |
| home/home-view.js | 280 | 21 |
| chat/ui.js | 354 | 26 |
| chat/engine.js | 493 | 29 |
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
| todo/todo.js | 305 | 36 |
| todo/editor.js | 263 | 28 |
| todo/todo-handlers.js | 178 | 8 |
| budget/plan.js | 257 | 26 |
| chat/tools-todo.js | 58 | 0 |
| budget/budget-home.js | 173 | 15 |
| chat/tools-free-time.js | 55 | 0 |
| todo/todo-views.js | 258 | 27 |
| todo/actions.js | 25 | 0 |
| budget/card.js | 167 | 13 |
| core/date-picker.js | 135 | 13 |
| budget/etax.js | 141 | 8 |
| home/home-cards.js | 63 | 4 |
| attendance/work-hours.js | 112 | 10 |
| work/actions.js | 96 | 0 |
| home/actions.js | 17 | 0 |
| chat/actions.js | 25 | 0 |
| settings/actions.js | 35 | 0 |
| drafting/actions.js | 20 | 0 |
| schedule/actions.js | 30 | 0 |
| budget/actions.js | 37 | 0 |
| safety/actions.js | 34 | 0 |
| attendance/actions.js | 11 | 0 |
