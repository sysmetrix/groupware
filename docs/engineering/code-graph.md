# 업무센터 코드 그래프

자동 생성: `npm run graph:write`. 직접 수정하지 마세요.

## 모듈 의존 (가중치 2 이상)

```mermaid
flowchart LR
  mcore_storage_js["core/storage<br/>402줄"]
  mcore_gw_dom_js["core/gw-dom<br/>16줄"]
  mcore_shell_js["core/shell<br/>500줄"]
  mcore_data_js["core/data<br/>271줄"]
  mcore_hooks_js["core/hooks<br/>35줄"]
  mcore_timers_keys_js["core/timers-keys<br/>186줄"]
  mcore_views_js["core/views<br/>552줄"]
  mhome_today_js["home/today<br/>193줄"]
  mcore_charts_js["core/charts<br/>149줄"]
  mwork_approval_mail_js["work/approval-mail<br/>417줄"]
  mwork_mail_receipt_js["work/mail-receipt<br/>41줄"]
  mwork_search_board_js["work/search-board<br/>148줄"]
  mtodo_board_js["todo/board<br/>167줄"]
  mschedule_calendar_js["schedule/calendar<br/>343줄"]
  mschedule_calendar_month_js["schedule/calendar-month<br/>125줄"]
  mbudget_budget_js["budget/budget<br/>296줄"]
  mattendance_attendance_js["attendance/attendance<br/>267줄"]
  msettings_report_settings_js["settings/report-settings<br/>581줄"]
  mwork_detail_pane_js["work/detail-pane<br/>560줄"]
  mwork_mail_pane_js["work/mail-pane<br/>122줄"]
  mwork_mail_compose_js["work/mail-compose<br/>260줄"]
  mtodo_hide_snooze_undo_js["todo/hide-snooze-undo<br/>279줄"]
  mcore_overlays_js["core/overlays<br/>580줄"]
  mcore_events_js["core/events<br/>215줄"]
  mwork_receipt_js["work/receipt<br/>133줄"]
  mcore_lifecycle_js["core/lifecycle<br/>379줄"]
  mchat_command_console_js["chat/command-console<br/>435줄"]
  mdrafting_draft_engine_js["drafting/draft-engine<br/>519줄"]
  mdrafting_hwp_fill_js["drafting/hwp-fill<br/>123줄"]
  mdrafting_attach_file_js["drafting/attach-file<br/>54줄"]
  mdrafting_temp_save_js["drafting/temp-save<br/>33줄"]
  mdrafting_approval_line_js["drafting/approval-line<br/>75줄"]
  mdrafting_payment_goods_js["drafting/payment-goods<br/>348줄"]
  mdrafting_plan_draft_js["drafting/plan-draft<br/>344줄"]
  msafety_recorder_guard_js["safety/recorder-guard<br/>38줄"]
  msafety_recorder_target_js["safety/recorder-target<br/>236줄"]
  msafety_recorder_js["safety/recorder<br/>393줄"]
  msafety_recorder_view_js["safety/recorder-view<br/>284줄"]
  msafety_recorder_run_js["safety/recorder-run<br/>281줄"]
  msafety_recorder_actions_js["safety/recorder-actions<br/>23줄"]
  msafety_governance_js["safety/governance<br/>425줄"]
  mbudget_expense_js["budget/expense<br/>177줄"]
  mbudget_expense_entry_js["budget/expense-entry<br/>305줄"]
  mchat_ai_js["chat/ai<br/>550줄"]
  mschedule_resource_js["schedule/resource<br/>398줄"]
  mhome_home_resource_js["home/home-resource<br/>21줄"]
  mcore_changelog_js["core/changelog<br/>17줄"]
  mattendance_request_swap_js["attendance/request-swap<br/>64줄"]
  mattendance_request_js["attendance/request<br/>600줄"]
  mattendance_request_ui_js["attendance/request-ui<br/>566줄"]
  mschedule_gcal_js["schedule/gcal<br/>218줄"]
  mschedule_gcal_view_js["schedule/gcal-view<br/>225줄"]
  mschedule_new_event_js["schedule/new-event<br/>87줄"]
  mhome_home_view_js["home/home-view<br/>388줄"]
  mhome_home_rail_view_js["home/home-rail-view<br/>331줄"]
  mchat_ui_js["chat/ui<br/>387줄"]
  mchat_engine_js["chat/engine<br/>567줄"]
  mchat_team_js["chat/team<br/>428줄"]
  mchat_tools_read_js["chat/tools-read<br/>592줄"]
  mchat_tools_act_js["chat/tools-act<br/>310줄"]
  mschedule_gsync_js["schedule/gsync<br/>215줄"]
  mwork_docs_js["work/docs<br/>139줄"]
  mwork_boards_js["work/boards<br/>139줄"]
  mchat_tools_more_js["chat/tools-more<br/>482줄"]
  msettings_automation_js["settings/automation<br/>363줄"]
  msettings_external_conn_js["settings/external-conn<br/>263줄"]
  mwork_notifications_people_js["work/notifications-people<br/>285줄"]
  mcore_motion_js["core/motion<br/>104줄"]
  mdrafting_result_evidence_js["drafting/result-evidence<br/>192줄"]
  mcore_usage_js["core/usage<br/>153줄"]
  mdrafting_result_body_js["drafting/result-body<br/>87줄"]
  mdrafting_report_file_js["drafting/report-file<br/>27줄"]
  mdrafting_result_review_js["drafting/result-review<br/>179줄"]
  mchat_understand_js["chat/understand<br/>246줄"]
  mchat_understand_2_js["chat/understand-2<br/>176줄"]
  mchat_attach_js["chat/attach<br/>186줄"]
  mchat_quality_js["chat/quality<br/>196줄"]
  mchat_precise_js["chat/precise<br/>143줄"]
  mchat_find_js["chat/find<br/>88줄"]
  mchat_habits_js["chat/habits<br/>95줄"]
  mchat_open_js["chat/open<br/>53줄"]
  mtodo_todo_js["todo/todo<br/>509줄"]
  mtodo_editor_js["todo/editor<br/>482줄"]
  mtodo_todo_handlers_js["todo/todo-handlers<br/>246줄"]
  mbudget_plan_js["budget/plan<br/>284줄"]
  mchat_tools_todo_js["chat/tools-todo<br/>32줄"]
  mbudget_budget_home_js["budget/budget-home<br/>443줄"]
  mchat_tools_free_time_js["chat/tools-free-time<br/>55줄"]
  mchat_tools_external_js["chat/tools-external<br/>41줄"]
  mchat_tools_screens_js["chat/tools-screens<br/>155줄"]
  mchat_tools_records_js["chat/tools-records<br/>108줄"]
  mchat_share_js["chat/share<br/>60줄"]
  mtodo_todo_views_js["todo/todo-views<br/>314줄"]
  mtodo_river_js["todo/river<br/>128줄"]
  mtodo_people_js["todo/people<br/>42줄"]
  mtodo_todo_route_js["todo/todo-route<br/>107줄"]
  mtodo_todo_chain_js["todo/todo-chain<br/>31줄"]
  mtodo_kinds_js["todo/kinds<br/>172줄"]
  mtodo_report_sync_js["todo/report-sync<br/>116줄"]
  mtodo_actions_js["todo/actions<br/>81줄"]
  mbudget_card_js["budget/card<br/>302줄"]
  mcore_date_picker_js["core/date-picker<br/>135줄"]
  mbudget_etax_js["budget/etax<br/>160줄"]
  mbudget_expense_audit_js["budget/expense-audit<br/>86줄"]
  mhome_name_blind_js["home/name-blind<br/>77줄"]
  mhome_home_cards_js["home/home-cards<br/>57줄"]
  mhome_home_rail_js["home/home-rail<br/>49줄"]
  mattendance_work_hours_js["attendance/work-hours<br/>186줄"]
  mwork_actions_js["work/actions<br/>176줄"]
  mhome_actions_js["home/actions<br/>23줄"]
  mchat_actions_js["chat/actions<br/>28줄"]
  msettings_actions_js["settings/actions<br/>91줄"]
  mdrafting_actions_js["drafting/actions<br/>31줄"]
  mschedule_actions_js["schedule/actions<br/>97줄"]
  mbudget_actions_js["budget/actions<br/>86줄"]
  msafety_actions_js["safety/actions<br/>22줄"]
  mattendance_actions_js["attendance/actions<br/>55줄"]
  mpolicy_policy_js["policy/policy<br/>548줄"]
  mpolicy_pop_load_js["policy/pop-load<br/>87줄"]
  mpolicy_demo_js["policy/demo<br/>69줄"]
  mpolicy_youth_js["policy/youth<br/>171줄"]
  mpolicy_kyci_js["policy/kyci<br/>72줄"]
  mpolicy_facility_js["policy/facility<br/>45줄"]
  mpolicy_field_js["policy/field<br/>64줄"]
  mpolicy_public_management_js["policy/public-management<br/>100줄"]
  mpolicy_modes_js["policy/modes<br/>266줄"]
  mpolicy_board_js["policy/board<br/>48줄"]
  mpolicy_dash_js["policy/dash<br/>137줄"]
  mpolicy_insight_js["policy/insight<br/>136줄"]
  mpolicy_pop_js["policy/pop<br/>186줄"]
  mpolicy_sync_js["policy/sync<br/>117줄"]
  mpolicy_connect_js["policy/connect<br/>100줄"]
  mpolicy_actions_js["policy/actions<br/>70줄"]
  mpolicy_policy_home_js["policy/policy-home<br/>99줄"]
  moutlook_outlook_js["outlook/outlook<br/>300줄"]
  mmonitor_monitor_js["monitor/monitor<br/>237줄"]
  mmonitor_dept_js["monitor/dept<br/>86줄"]
  mcore_storage_js -->|4| mtodo_hide_snooze_undo_js
  mcore_storage_js -->|3| mcore_data_js
  mcore_shell_js -->|7| mcore_storage_js
  mcore_shell_js -->|3| mcore_lifecycle_js
  mcore_shell_js -->|3| mcore_views_js
  mcore_shell_js -->|3| mtodo_todo_js
  mcore_shell_js -->|2| mbudget_budget_js
  mcore_data_js -->|12| mcore_storage_js
  mcore_data_js -->|5| mcore_views_js
  mcore_data_js -->|2| mcore_usage_js
  mcore_data_js -->|2| mcore_hooks_js
  mcore_data_js -->|2| mcore_shell_js
  mcore_data_js -->|2| mwork_notifications_people_js
  mcore_data_js -->|2| mtodo_hide_snooze_undo_js
  mcore_data_js -->|2| mwork_detail_pane_js
  mcore_hooks_js -->|2| mchat_share_js
  mcore_timers_keys_js -->|4| mcore_data_js
  mcore_timers_keys_js -->|9| mcore_views_js
  mcore_timers_keys_js -->|3| mcore_lifecycle_js
  mcore_timers_keys_js -->|3| mcore_shell_js
  mcore_timers_keys_js -->|4| mwork_detail_pane_js
  mcore_timers_keys_js -->|2| mcore_date_picker_js
  mcore_timers_keys_js -->|7| mcore_overlays_js
  mcore_timers_keys_js -->|10| mtodo_hide_snooze_undo_js
  mcore_timers_keys_js -->|2| mcore_events_js
  mcore_timers_keys_js -->|3| mwork_notifications_people_js
  mcore_timers_keys_js -->|2| mwork_approval_mail_js
  mcore_timers_keys_js -->|2| mbudget_budget_js
  mcore_timers_keys_js -->|2| mchat_ai_js
  mcore_views_js -->|11| mcore_storage_js
  mcore_views_js -->|2| msafety_governance_js
  mcore_views_js -->|9| mcore_shell_js
  mcore_views_js -->|3| mcore_lifecycle_js
  mcore_views_js -->|7| mtodo_todo_js
  mcore_views_js -->|3| mtodo_todo_views_js
  mcore_views_js -->|2| mschedule_gcal_view_js
  mcore_views_js -->|7| msettings_report_settings_js
  mcore_views_js -->|5| mcore_data_js
  mcore_views_js -->|3| mtodo_editor_js
  mcore_views_js -->|4| mwork_detail_pane_js
  mcore_views_js -->|4| mwork_search_board_js
  mcore_views_js -->|2| mtodo_hide_snooze_undo_js
  mcore_views_js -->|6| mwork_notifications_people_js
  mcore_views_js -->|2| mworkcenter_browser_js
  mcore_views_js -->|4| mhome_home_view_js
  mcore_views_js -->|5| mwork_approval_mail_js
  mcore_views_js -->|3| mwork_boards_js
  mcore_views_js -->|2| mcore_charts_js
  mcore_views_js -->|2| mmonitor_monitor_js
  mcore_views_js -->|2| mschedule_calendar_js
  mcore_views_js -->|2| mbudget_budget_js
  mcore_views_js -->|2| mattendance_attendance_js
  mcore_views_js -->|2| mschedule_resource_js
  mhome_today_js -->|6| mcore_storage_js
  mhome_today_js -->|5| mtodo_todo_js
  mhome_today_js -->|6| mcore_shell_js
  mhome_today_js -->|2| mcore_lifecycle_js
  mhome_today_js -->|2| mtodo_todo_views_js
  mhome_today_js -->|10| mcore_views_js
  mhome_today_js -->|2| mtodo_hide_snooze_undo_js
  mcore_charts_js -->|8| mcore_storage_js
  mcore_charts_js -->|2| mcore_views_js
  mwork_approval_mail_js -->|7| mcore_storage_js
  mwork_approval_mail_js -->|6| mcore_views_js
  mwork_approval_mail_js -->|3| mcore_data_js
  mwork_approval_mail_js -->|4| mcore_shell_js
  mwork_approval_mail_js -->|2| mwork_mail_receipt_js
  mwork_mail_receipt_js -->|6| mcore_storage_js
  mwork_mail_receipt_js -->|4| mcore_shell_js
  mwork_search_board_js -->|2| mcore_shell_js
  mwork_search_board_js -->|5| mcore_storage_js
  mwork_search_board_js -->|3| mtodo_todo_js
  mwork_search_board_js -->|3| mcore_views_js
  mtodo_board_js -->|8| mcore_storage_js
  mtodo_board_js -->|4| mcore_shell_js
  mtodo_board_js -->|4| mcore_views_js
  mtodo_board_js -->|5| mtodo_hide_snooze_undo_js
  mtodo_board_js -->|5| mtodo_todo_js
  mtodo_board_js -->|2| mcore_events_js
  mschedule_calendar_js -->|10| mcore_storage_js
  mschedule_calendar_js -->|4| mcore_shell_js
  mschedule_calendar_js -->|9| mschedule_calendar_month_js
  mschedule_calendar_js -->|5| mcore_views_js
  mschedule_calendar_month_js -->|5| mcore_storage_js
  mschedule_calendar_month_js -->|2| mcore_shell_js
  mschedule_calendar_month_js -->|8| mschedule_gsync_js
  mschedule_calendar_month_js -->|7| mschedule_gcal_view_js
  mbudget_budget_js -->|7| mcore_storage_js
  mbudget_budget_js -->|6| mcore_shell_js
  mbudget_budget_js -->|3| mcore_views_js
  mbudget_budget_js -->|2| mbudget_plan_js
  mbudget_budget_js -->|11| mbudget_budget_home_js
  mbudget_budget_js -->|2| mcore_data_js
  mattendance_attendance_js -->|4| mcore_shell_js
  mattendance_attendance_js -->|11| mcore_storage_js
  mattendance_attendance_js -->|2| mcore_views_js
  mattendance_attendance_js -->|2| mhome_home_view_js
  mattendance_attendance_js -->|3| mschedule_calendar_js
  mattendance_attendance_js -->|4| mattendance_work_hours_js
  msettings_report_settings_js -->|3| mcore_overlays_js
  msettings_report_settings_js -->|20| mcore_storage_js
  msettings_report_settings_js -->|7| mcore_shell_js
  msettings_report_settings_js -->|9| mcore_views_js
  msettings_report_settings_js -->|2| mcore_events_js
  msettings_report_settings_js -->|3| mcore_data_js
  msettings_report_settings_js -->|2| msettings_automation_js
  msettings_report_settings_js -->|6| mchat_ai_js
  msettings_report_settings_js -->|2| msettings_external_conn_js
  msettings_report_settings_js -->|7| mschedule_calendar_js
  msettings_report_settings_js -->|2| mworkcenter_browser_js
  msettings_report_settings_js -->|2| msafety_governance_js
  msettings_report_settings_js -->|2| mchat_engine_js
  msettings_report_settings_js -->|2| mcore_lifecycle_js
  msettings_report_settings_js -->|2| mtodo_hide_snooze_undo_js
  msettings_report_settings_js -->|2| mcore_timers_keys_js
  mwork_detail_pane_js -->|6| mcore_shell_js
  mwork_detail_pane_js -->|8| mcore_storage_js
  mwork_detail_pane_js -->|3| mcore_lifecycle_js
  mwork_detail_pane_js -->|8| mcore_views_js
  mwork_detail_pane_js -->|4| mwork_mail_compose_js
  mwork_detail_pane_js -->|2| mtodo_hide_snooze_undo_js
  mwork_detail_pane_js -->|4| mcore_data_js
  mwork_detail_pane_js -->|2| mwork_mail_pane_js
  mwork_detail_pane_js -->|3| mschedule_calendar_js
  mwork_detail_pane_js -->|4| mdrafting_draft_engine_js
  mwork_mail_pane_js -->|4| mcore_storage_js
  mwork_mail_pane_js -->|6| mwork_detail_pane_js
  mwork_mail_pane_js -->|2| mcore_shell_js
  mwork_mail_compose_js -->|4| mcore_storage_js
  mwork_mail_compose_js -->|2| mcore_shell_js
  mwork_mail_compose_js -->|7| mwork_detail_pane_js
  mtodo_hide_snooze_undo_js -->|10| mcore_storage_js
  mtodo_hide_snooze_undo_js -->|4| mcore_data_js
  mtodo_hide_snooze_undo_js -->|2| mcore_events_js
  mtodo_hide_snooze_undo_js -->|3| mcore_shell_js
  mtodo_hide_snooze_undo_js -->|2| mcore_timers_keys_js
  mtodo_hide_snooze_undo_js -->|5| mcore_views_js
  mtodo_hide_snooze_undo_js -->|6| mwork_detail_pane_js
  mtodo_hide_snooze_undo_js -->|3| mtodo_todo_js
  mtodo_hide_snooze_undo_js -->|2| mtodo_board_js
  mcore_overlays_js -->|5| mcore_shell_js
  mcore_overlays_js -->|10| mcore_storage_js
  mcore_overlays_js -->|6| mcore_views_js
  mcore_overlays_js -->|3| mtodo_hide_snooze_undo_js
  mcore_overlays_js -->|5| mcore_data_js
  mcore_overlays_js -->|2| mwork_detail_pane_js
  mcore_overlays_js -->|4| msettings_report_settings_js
  mcore_overlays_js -->|2| mdrafting_payment_goods_js
  mcore_overlays_js -->|3| msafety_governance_js
  mcore_overlays_js -->|2| mchat_command_console_js
  mcore_overlays_js -->|2| mwork_search_board_js
  mcore_overlays_js -->|2| mtodo_editor_js
  mcore_overlays_js -->|3| mwork_notifications_people_js
  mcore_events_js -->|4| mcore_shell_js
  mcore_events_js -->|3| mcore_views_js
  mcore_events_js -->|2| mcore_data_js
  mcore_events_js -->|6| mcore_storage_js
  mcore_events_js -->|14| mcore_overlays_js
  mcore_events_js -->|2| mcore_usage_js
  mcore_events_js -->|2| mcore_lifecycle_js
  mcore_events_js -->|2| mwork_approval_mail_js
  mcore_events_js -->|2| mtodo_hide_snooze_undo_js
  mcore_events_js -->|7| msettings_report_settings_js
  mcore_events_js -->|3| mwork_docs_js
  mcore_events_js -->|3| mpolicy_modes_js
  mcore_events_js -->|2| mschedule_gcal_js
  mcore_events_js -->|3| mbudget_budget_home_js
  mcore_events_js -->|2| mtodo_todo_handlers_js
  mcore_events_js -->|4| mwork_notifications_people_js
  mcore_events_js -->|2| mbudget_budget_js
  mcore_events_js -->|5| mschedule_resource_js
  mcore_events_js -->|2| mdrafting_payment_goods_js
  mwork_receipt_js -->|3| mcore_storage_js
  mwork_receipt_js -->|2| mcore_shell_js
  mwork_receipt_js -->|2| mdrafting_draft_engine_js
  mcore_lifecycle_js -->|6| mcore_data_js
  mcore_lifecycle_js -->|14| mcore_shell_js
  mcore_lifecycle_js -->|7| mcore_storage_js
  mcore_lifecycle_js -->|5| mbudget_budget_home_js
  mcore_lifecycle_js -->|13| mcore_views_js
  mcore_lifecycle_js -->|4| mwork_detail_pane_js
  mcore_lifecycle_js -->|7| msafety_governance_js
  mcore_lifecycle_js -->|2| mcore_date_picker_js
  mcore_lifecycle_js -->|2| mcore_events_js
  mcore_lifecycle_js -->|3| mtodo_todo_js
  mcore_lifecycle_js -->|2| mtodo_hide_snooze_undo_js
  mcore_lifecycle_js -->|3| mcore_usage_js
  mcore_lifecycle_js -->|4| mtodo_editor_js
  mcore_lifecycle_js -->|4| mcore_timers_keys_js
  mcore_lifecycle_js -->|2| mtodo_todo_handlers_js
  mcore_lifecycle_js -->|2| msettings_automation_js
  mchat_command_console_js -->|2| mcore_shell_js
  mchat_command_console_js -->|5| mcore_storage_js
  mchat_command_console_js -->|2| mcore_views_js
  mchat_command_console_js -->|6| mwork_detail_pane_js
  mchat_command_console_js -->|2| mchat_engine_js
  mchat_command_console_js -->|2| mwork_search_board_js
  mdrafting_draft_engine_js -->|2| msafety_governance_js
  mdrafting_draft_engine_js -->|5| mcore_storage_js
  mdrafting_draft_engine_js -->|3| mcore_shell_js
  mdrafting_draft_engine_js -->|2| mcore_lifecycle_js
  mdrafting_draft_engine_js -->|4| mcore_overlays_js
  mdrafting_draft_engine_js -->|3| mwork_detail_pane_js
  mdrafting_draft_engine_js -->|2| mdrafting_approval_line_js
  mdrafting_draft_engine_js -->|3| mdrafting_hwp_fill_js
  mdrafting_draft_engine_js -->|2| mdrafting_result_evidence_js
  mdrafting_draft_engine_js -->|2| mdrafting_temp_save_js
  mdrafting_attach_file_js -->|4| mdrafting_draft_engine_js
  mdrafting_temp_save_js -->|3| mdrafting_draft_engine_js
  mdrafting_approval_line_js -->|5| mcore_storage_js
  mdrafting_approval_line_js -->|4| mdrafting_draft_engine_js
  mdrafting_payment_goods_js -->|12| mdrafting_draft_engine_js
  mdrafting_payment_goods_js -->|5| mcore_storage_js
  mdrafting_payment_goods_js -->|2| mcore_shell_js
  mdrafting_payment_goods_js -->|3| mcore_overlays_js
  mdrafting_payment_goods_js -->|2| mdrafting_attach_file_js
  mdrafting_plan_draft_js -->|3| mcore_storage_js
  mdrafting_plan_draft_js -->|6| mdrafting_draft_engine_js
  mdrafting_plan_draft_js -->|2| mdrafting_attach_file_js
  mdrafting_plan_draft_js -->|2| mchat_team_js
  mdrafting_plan_draft_js -->|2| mchat_ai_js
  msafety_recorder_target_js -->|6| msafety_recorder_guard_js
  msafety_recorder_target_js -->|2| mcore_shell_js
  msafety_recorder_js -->|3| mcore_shell_js
  msafety_recorder_js -->|35| msafety_recorder_target_js
  msafety_recorder_js -->|4| msafety_recorder_guard_js
  msafety_recorder_js -->|2| mcore_lifecycle_js
  msafety_recorder_js -->|2| mdrafting_draft_engine_js
  msafety_recorder_view_js -->|3| msafety_recorder_guard_js
  msafety_recorder_view_js -->|4| mcore_storage_js
  msafety_recorder_view_js -->|4| mcore_shell_js
  msafety_recorder_view_js -->|3| mdrafting_draft_engine_js
  msafety_recorder_view_js -->|5| msafety_recorder_run_js
  msafety_recorder_view_js -->|2| mcore_overlays_js
  msafety_recorder_run_js -->|15| msafety_recorder_view_js
  msafety_recorder_run_js -->|4| mdrafting_draft_engine_js
  msafety_recorder_run_js -->|2| mcore_lifecycle_js
  msafety_recorder_run_js -->|3| mcore_shell_js
  msafety_recorder_run_js -->|10| msafety_recorder_target_js
  msafety_recorder_run_js -->|2| msafety_recorder_guard_js
  msafety_recorder_run_js -->|2| mcore_storage_js
  msafety_recorder_actions_js -->|15| msafety_recorder_view_js
  msafety_recorder_actions_js -->|5| msafety_recorder_run_js
  msafety_governance_js -->|2| mcore_events_js
  msafety_governance_js -->|4| mcore_shell_js
  msafety_governance_js -->|10| mcore_storage_js
  msafety_governance_js -->|2| mworkcenter_browser_js
  msafety_governance_js -->|2| mwork_detail_pane_js
  msafety_governance_js -->|2| mdrafting_draft_engine_js
  msafety_governance_js -->|2| mcore_views_js
  msafety_governance_js -->|2| mwork_docs_js
  msafety_governance_js -->|3| mcore_overlays_js
  msafety_governance_js -->|5| mchat_ai_js
  mbudget_expense_js -->|2| mcore_shell_js
  mbudget_expense_js -->|3| mcore_storage_js
  mbudget_expense_js -->|2| mbudget_card_js
  mbudget_expense_js -->|2| mbudget_etax_js
  mbudget_expense_js -->|3| mcore_overlays_js
  mbudget_expense_entry_js -->|3| mcore_shell_js
  mbudget_expense_entry_js -->|6| mcore_storage_js
  mbudget_expense_entry_js -->|9| mdrafting_draft_engine_js
  mbudget_expense_entry_js -->|2| mcore_lifecycle_js
  mbudget_expense_entry_js -->|2| mbudget_expense_js
  mbudget_expense_entry_js -->|2| mwork_detail_pane_js
  mbudget_expense_entry_js -->|3| mdrafting_payment_goods_js
  mchat_ai_js -->|3| msafety_governance_js
  mchat_ai_js -->|5| mcore_storage_js
  mchat_ai_js -->|3| mcore_shell_js
  mchat_ai_js -->|4| mcore_overlays_js
  mchat_ai_js -->|3| mcore_views_js
  mschedule_resource_js -->|7| mcore_storage_js
  mschedule_resource_js -->|4| mcore_shell_js
  mschedule_resource_js -->|2| mcore_lifecycle_js
  mschedule_resource_js -->|2| mcore_views_js
  mschedule_resource_js -->|2| msafety_governance_js
  mschedule_resource_js -->|2| mcore_data_js
  mcore_changelog_js -->|3| mcore_storage_js
  mcore_changelog_js -->|2| mworkcenter_browser_js
  mcore_changelog_js -->|4| msafety_governance_js
  mcore_changelog_js -->|2| mcore_shell_js
  mattendance_request_swap_js -->|2| mattendance_work_hours_js
  mattendance_request_swap_js -->|2| mdrafting_draft_engine_js
  mattendance_request_js -->|32| mattendance_request_ui_js
  mattendance_request_js -->|3| mschedule_calendar_js
  mattendance_request_js -->|3| mcore_shell_js
  mattendance_request_js -->|5| mcore_storage_js
  mattendance_request_js -->|2| mchat_command_console_js
  mattendance_request_js -->|4| mcore_overlays_js
  mattendance_request_js -->|2| mattendance_work_hours_js
  mattendance_request_js -->|3| mattendance_request_swap_js
  mattendance_request_js -->|4| mdrafting_draft_engine_js
  mattendance_request_js -->|4| mwork_detail_pane_js
  mattendance_request_ui_js -->|12| mcore_storage_js
  mattendance_request_ui_js -->|3| mcore_shell_js
  mattendance_request_ui_js -->|3| mcore_data_js
  mattendance_request_ui_js -->|4| mattendance_request_js
  mattendance_request_ui_js -->|3| mcore_lifecycle_js
  mattendance_request_ui_js -->|2| mcore_events_js
  mattendance_request_ui_js -->|3| mattendance_work_hours_js
  mattendance_request_ui_js -->|5| mschedule_calendar_js
  mattendance_request_ui_js -->|2| mdrafting_draft_engine_js
  mattendance_request_ui_js -->|3| mschedule_calendar_month_js
  mschedule_gcal_js -->|3| mcore_storage_js
  mschedule_gcal_js -->|4| mcore_shell_js
  mschedule_gcal_js -->|2| mcore_views_js
  mschedule_gcal_js -->|3| mschedule_gcal_view_js
  mschedule_gcal_view_js -->|7| mschedule_gcal_js
  mschedule_gcal_view_js -->|9| mcore_storage_js
  mschedule_gcal_view_js -->|2| mschedule_gsync_js
  mschedule_gcal_view_js -->|3| mcore_shell_js
  mschedule_gcal_view_js -->|2| mschedule_calendar_month_js
  mschedule_gcal_view_js -->|2| mcore_data_js
  mschedule_gcal_view_js -->|2| mcore_lifecycle_js
  mschedule_gcal_view_js -->|2| mcore_views_js
  mschedule_new_event_js -->|3| mcore_shell_js
  mschedule_new_event_js -->|3| mschedule_gcal_js
  mschedule_new_event_js -->|5| mcore_storage_js
  mschedule_new_event_js -->|2| mschedule_gcal_view_js
  mschedule_new_event_js -->|3| mschedule_calendar_month_js
  mhome_home_view_js -->|9| mcore_storage_js
  mhome_home_view_js -->|6| mcore_shell_js
  mhome_home_view_js -->|7| mcore_views_js
  mhome_home_view_js -->|3| mwork_approval_mail_js
  mhome_home_view_js -->|2| mbudget_budget_home_js
  mhome_home_view_js -->|6| mschedule_calendar_js
  mhome_home_view_js -->|5| mhome_home_rail_view_js
  mhome_home_view_js -->|2| mhome_name_blind_js
  mhome_home_view_js -->|2| mhome_home_cards_js
  mhome_home_view_js -->|2| mtodo_todo_views_js
  mhome_home_view_js -->|3| mchat_ui_js
  mhome_home_view_js -->|2| mtodo_river_js
  mhome_home_view_js -->|2| mpolicy_policy_home_js
  mhome_home_view_js -->|3| moutlook_outlook_js
  mhome_home_rail_view_js -->|4| mcore_storage_js
  mhome_home_rail_view_js -->|6| mschedule_calendar_js
  mhome_home_rail_view_js -->|4| mcore_shell_js
  mhome_home_rail_view_js -->|7| mhome_home_view_js
  mchat_ui_js -->|6| mcore_storage_js
  mchat_ui_js -->|3| mcore_shell_js
  mchat_ui_js -->|3| mhome_home_view_js
  mchat_ui_js -->|4| mcore_views_js
  mchat_ui_js -->|8| mchat_engine_js
  mchat_ui_js -->|2| mchat_ai_js
  mchat_ui_js -->|5| mwork_detail_pane_js
  mchat_ui_js -->|2| mwork_search_board_js
  mchat_ui_js -->|2| mwork_boards_js
  mchat_engine_js -->|6| mcore_storage_js
  mchat_engine_js -->|3| mchat_ui_js
  mchat_engine_js -->|10| mchat_ai_js
  mchat_engine_js -->|2| mcore_views_js
  mchat_engine_js -->|2| mchat_understand_js
  mchat_engine_js -->|3| mchat_team_js
  mchat_team_js -->|3| mcore_storage_js
  mchat_team_js -->|16| mchat_engine_js
  mchat_team_js -->|6| mchat_ai_js
  mchat_team_js -->|2| mcore_shell_js
  mchat_team_js -->|3| mchat_ui_js
  mchat_tools_read_js -->|10| mcore_storage_js
  mchat_tools_read_js -->|7| mcore_views_js
  mchat_tools_read_js -->|5| mschedule_calendar_js
  mchat_tools_read_js -->|2| mcore_data_js
  mchat_tools_read_js -->|3| mchat_engine_js
  mchat_tools_read_js -->|3| mdrafting_draft_engine_js
  mchat_tools_read_js -->|2| msafety_governance_js
  mchat_tools_read_js -->|2| mwork_detail_pane_js
  mchat_tools_read_js -->|4| mchat_command_console_js
  mchat_tools_read_js -->|2| mschedule_gsync_js
  mchat_tools_act_js -->|4| mcore_storage_js
  mchat_tools_act_js -->|4| mchat_tools_read_js
  mchat_tools_act_js -->|4| mchat_command_console_js
  mchat_tools_act_js -->|4| mchat_understand_js
  mchat_tools_act_js -->|2| mwork_detail_pane_js
  mchat_tools_act_js -->|2| mchat_ai_js
  mchat_tools_act_js -->|2| mschedule_resource_js
  mchat_tools_act_js -->|2| mtodo_todo_js
  mchat_tools_act_js -->|4| mcore_views_js
  mschedule_gsync_js -->|5| mcore_storage_js
  mschedule_gsync_js -->|2| mschedule_gcal_js
  mschedule_gsync_js -->|4| mcore_views_js
  mschedule_gsync_js -->|3| mcore_shell_js
  mwork_docs_js -->|6| mcore_storage_js
  mwork_docs_js -->|2| mwork_search_board_js
  mwork_docs_js -->|3| mcore_views_js
  mwork_docs_js -->|3| mcore_shell_js
  mwork_docs_js -->|2| mwork_boards_js
  mwork_docs_js -->|2| mwork_detail_pane_js
  mwork_boards_js -->|6| mcore_storage_js
  mwork_boards_js -->|3| mcore_views_js
  mwork_boards_js -->|3| mcore_shell_js
  mchat_tools_more_js -->|7| mcore_storage_js
  mchat_tools_more_js -->|7| mchat_tools_read_js
  mchat_tools_more_js -->|2| mchat_engine_js
  mchat_tools_more_js -->|4| mattendance_attendance_js
  mchat_tools_more_js -->|2| mschedule_calendar_js
  mchat_tools_more_js -->|3| mwork_detail_pane_js
  mchat_tools_more_js -->|4| mcore_views_js
  mchat_tools_more_js -->|2| mcore_data_js
  mchat_tools_more_js -->|2| mtodo_hide_snooze_undo_js
  msettings_automation_js -->|7| mcore_storage_js
  msettings_automation_js -->|6| mchat_engine_js
  msettings_automation_js -->|2| mcore_data_js
  msettings_automation_js -->|2| mcore_shell_js
  msettings_automation_js -->|2| mhome_home_view_js
  msettings_automation_js -->|2| mcore_lifecycle_js
  msettings_external_conn_js -->|4| mcore_shell_js
  msettings_external_conn_js -->|4| mcore_storage_js
  msettings_external_conn_js -->|2| mcore_events_js
  mwork_notifications_people_js -->|6| mcore_storage_js
  mwork_notifications_people_js -->|3| mcore_views_js
  mwork_notifications_people_js -->|3| mcore_shell_js
  mcore_motion_js -->|3| mcore_shell_js
  mcore_motion_js -->|2| mhome_home_view_js
  mdrafting_result_evidence_js -->|5| mcore_storage_js
  mdrafting_result_evidence_js -->|8| mdrafting_draft_engine_js
  mdrafting_result_evidence_js -->|2| mcore_lifecycle_js
  mcore_usage_js -->|10| mcore_storage_js
  mcore_usage_js -->|3| mworkcenter_browser_js
  mcore_usage_js -->|2| mcore_shell_js
  mdrafting_result_review_js -->|3| mcore_storage_js
  mdrafting_result_review_js -->|2| mdrafting_draft_engine_js
  mdrafting_result_review_js -->|2| mchat_team_js
  mdrafting_result_review_js -->|2| mchat_ai_js
  mchat_understand_js -->|6| mcore_storage_js
  mchat_understand_js -->|4| mchat_engine_js
  mchat_understand_js -->|4| mchat_ai_js
  mchat_understand_js -->|3| mchat_command_console_js
  mchat_understand_js -->|2| mchat_tools_read_js
  mchat_understand_js -->|3| mcore_views_js
  mchat_understand_2_js -->|12| mchat_understand_js
  mchat_understand_2_js -->|3| mchat_engine_js
  mchat_understand_2_js -->|5| mcore_storage_js
  mchat_understand_2_js -->|2| mcore_views_js
  mchat_understand_2_js -->|2| mchat_command_console_js
  mchat_understand_2_js -->|2| mcore_data_js
  mchat_understand_2_js -->|2| mchat_ai_js
  mchat_attach_js -->|2| mchat_ai_js
  mchat_attach_js -->|14| mchat_understand_js
  mchat_attach_js -->|4| mcore_storage_js
  mchat_attach_js -->|4| mchat_engine_js
  mchat_attach_js -->|2| mchat_command_console_js
  mchat_quality_js -->|2| mcore_views_js
  mchat_quality_js -->|5| mchat_understand_js
  mchat_quality_js -->|6| mcore_storage_js
  mchat_quality_js -->|2| mcore_shell_js
  mchat_quality_js -->|3| mchat_engine_js
  mchat_quality_js -->|5| mchat_tools_read_js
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
  mtodo_todo_js -->|3| mtodo_board_js
  mtodo_todo_js -->|4| mcore_shell_js
  mtodo_todo_js -->|2| mcore_date_picker_js
  mtodo_todo_js -->|4| mcore_views_js
  mtodo_todo_js -->|2| mhome_today_js
  mtodo_todo_js -->|2| mhome_home_view_js
  mtodo_todo_js -->|2| mcore_data_js
  mtodo_todo_js -->|4| mtodo_hide_snooze_undo_js
  mtodo_todo_js -->|6| mtodo_editor_js
  mtodo_todo_js -->|7| mtodo_kinds_js
  mtodo_todo_js -->|2| mtodo_river_js
  mtodo_editor_js -->|7| mcore_storage_js
  mtodo_editor_js -->|2| mbudget_plan_js
  mtodo_editor_js -->|4| mcore_shell_js
  mtodo_editor_js -->|15| mtodo_todo_js
  mtodo_editor_js -->|3| mtodo_todo_views_js
  mtodo_editor_js -->|4| mtodo_kinds_js
  mtodo_editor_js -->|2| mtodo_people_js
  mtodo_editor_js -->|2| mcore_views_js
  mtodo_editor_js -->|3| mtodo_todo_handlers_js
  mtodo_editor_js -->|2| mcore_date_picker_js
  mtodo_todo_handlers_js -->|13| mtodo_todo_js
  mtodo_todo_handlers_js -->|3| mcore_shell_js
  mtodo_todo_handlers_js -->|21| mtodo_editor_js
  mtodo_todo_handlers_js -->|4| mcore_storage_js
  mtodo_todo_handlers_js -->|3| mtodo_kinds_js
  mtodo_todo_handlers_js -->|2| mcore_events_js
  mtodo_todo_handlers_js -->|3| mcore_overlays_js
  mtodo_todo_handlers_js -->|3| mtodo_hide_snooze_undo_js
  mtodo_todo_handlers_js -->|2| mtodo_todo_views_js
  mbudget_plan_js -->|2| mbudget_budget_js
  mbudget_plan_js -->|8| mcore_storage_js
  mbudget_plan_js -->|2| mcore_data_js
  mbudget_plan_js -->|3| mcore_shell_js
  mbudget_plan_js -->|6| mtodo_todo_js
  mbudget_plan_js -->|2| mcore_views_js
  mbudget_plan_js -->|3| mdrafting_draft_engine_js
  mbudget_plan_js -->|2| mcore_lifecycle_js
  mbudget_plan_js -->|4| mcore_overlays_js
  mchat_tools_todo_js -->|3| mtodo_todo_js
  mchat_tools_todo_js -->|2| mcore_storage_js
  mbudget_budget_home_js -->|2| mcore_lifecycle_js
  mbudget_budget_home_js -->|7| mcore_storage_js
  mbudget_budget_home_js -->|3| mcore_data_js
  mbudget_budget_home_js -->|11| mbudget_plan_js
  mbudget_budget_home_js -->|12| mbudget_budget_js
  mbudget_budget_home_js -->|4| mcore_shell_js
  mbudget_budget_home_js -->|2| mcore_views_js
  mbudget_budget_home_js -->|2| mtodo_todo_js
  mbudget_budget_home_js -->|2| mcore_overlays_js
  mchat_tools_free_time_js -->|3| mcore_storage_js
  mchat_tools_free_time_js -->|5| mchat_tools_read_js
  mchat_tools_external_js -->|3| msettings_external_conn_js
  mchat_tools_external_js -->|2| mcore_shell_js
  mchat_tools_screens_js -->|2| mchat_tools_more_js
  mchat_tools_screens_js -->|4| mchat_engine_js
  mchat_tools_screens_js -->|2| mschedule_calendar_js
  mchat_tools_screens_js -->|5| mcore_storage_js
  mchat_tools_screens_js -->|2| mchat_tools_read_js
  mchat_tools_records_js -->|5| mcore_storage_js
  mchat_tools_records_js -->|2| mchat_tools_screens_js
  mchat_tools_records_js -->|2| mchat_tools_more_js
  mchat_tools_records_js -->|3| mchat_tools_read_js
  mchat_share_js -->|2| mcore_storage_js
  mchat_share_js -->|2| mworkcenter_browser_js
  mchat_share_js -->|5| mchat_engine_js
  mchat_share_js -->|2| mchat_tools_read_js
  mchat_share_js -->|2| mcore_data_js
  mtodo_todo_views_js -->|23| mtodo_todo_js
  mtodo_todo_views_js -->|7| mtodo_editor_js
  mtodo_todo_views_js -->|7| mcore_storage_js
  mtodo_todo_views_js -->|3| mcore_shell_js
  mtodo_todo_views_js -->|2| mcore_views_js
  mtodo_todo_views_js -->|2| mtodo_kinds_js
  mtodo_todo_views_js -->|5| mcore_overlays_js
  mtodo_todo_views_js -->|2| mtodo_todo_handlers_js
  mtodo_todo_views_js -->|3| mwork_detail_pane_js
  mtodo_river_js -->|4| mcore_storage_js
  mtodo_river_js -->|3| mtodo_todo_views_js
  mtodo_river_js -->|3| mcore_shell_js
  mtodo_river_js -->|6| mtodo_todo_js
  mtodo_river_js -->|2| mhome_home_view_js
  mtodo_river_js -->|2| mcore_events_js
  mtodo_river_js -->|2| mtodo_hide_snooze_undo_js
  mtodo_river_js -->|6| mtodo_todo_route_js
  mtodo_people_js -->|3| mcore_shell_js
  mtodo_people_js -->|4| mcore_storage_js
  mtodo_people_js -->|5| mtodo_todo_js
  mtodo_todo_route_js -->|2| mcore_timers_keys_js
  mtodo_todo_route_js -->|5| mcore_storage_js
  mtodo_todo_route_js -->|2| mtodo_todo_js
  mtodo_todo_route_js -->|4| mcore_shell_js
  mtodo_todo_chain_js -->|2| mtodo_todo_js
  mtodo_todo_chain_js -->|4| mcore_storage_js
  mtodo_todo_chain_js -->|2| mtodo_todo_route_js
  mtodo_todo_chain_js -->|2| mtodo_editor_js
  mtodo_kinds_js -->|3| mcore_storage_js
  mtodo_kinds_js -->|3| mcore_shell_js
  mtodo_kinds_js -->|7| mtodo_todo_js
  mtodo_kinds_js -->|2| mcore_views_js
  mtodo_kinds_js -->|3| mcore_overlays_js
  mtodo_report_sync_js -->|2| mcore_shell_js
  mtodo_report_sync_js -->|2| mdrafting_draft_engine_js
  mtodo_report_sync_js -->|8| mtodo_todo_js
  mtodo_report_sync_js -->|4| mcore_storage_js
  mtodo_report_sync_js -->|2| mcore_data_js
  mtodo_report_sync_js -->|2| mhome_home_view_js
  mtodo_actions_js -->|2| mcore_events_js
  mtodo_actions_js -->|5| mtodo_board_js
  mtodo_actions_js -->|2| mcore_shell_js
  mtodo_actions_js -->|16| mtodo_hide_snooze_undo_js
  mtodo_actions_js -->|2| mcore_overlays_js
  mtodo_actions_js -->|5| mcore_storage_js
  mtodo_actions_js -->|9| mtodo_todo_js
  mtodo_actions_js -->|2| mtodo_editor_js
  mtodo_actions_js -->|3| mtodo_todo_views_js
  mtodo_actions_js -->|4| mwork_detail_pane_js
  mtodo_actions_js -->|5| mcore_views_js
  mbudget_card_js -->|6| mcore_storage_js
  mbudget_card_js -->|2| mcore_views_js
  mbudget_card_js -->|2| mcore_data_js
  mbudget_card_js -->|3| mbudget_budget_home_js
  mbudget_card_js -->|4| mcore_shell_js
  mcore_date_picker_js -->|3| mcore_shell_js
  mcore_date_picker_js -->|2| mcore_storage_js
  mbudget_etax_js -->|6| mcore_storage_js
  mbudget_etax_js -->|2| mcore_data_js
  mbudget_etax_js -->|2| mbudget_budget_home_js
  mbudget_etax_js -->|3| mcore_shell_js
  mbudget_etax_js -->|20| mbudget_card_js
  mbudget_expense_audit_js -->|6| mcore_storage_js
  mbudget_expense_audit_js -->|2| mcore_shell_js
  mbudget_expense_audit_js -->|2| mbudget_budget_home_js
  mbudget_expense_audit_js -->|2| mhome_home_view_js
  mbudget_expense_audit_js -->|3| mcore_overlays_js
  mbudget_expense_audit_js -->|2| mbudget_expense_js
  mbudget_expense_audit_js -->|2| mbudget_etax_js
  mbudget_expense_audit_js -->|2| mcore_views_js
  mhome_name_blind_js -->|4| mcore_shell_js
  mhome_name_blind_js -->|4| mcore_storage_js
  mhome_name_blind_js -->|4| mhome_home_view_js
  mhome_home_cards_js -->|2| mbudget_budget_home_js
  mhome_home_cards_js -->|2| mcore_shell_js
  mhome_home_cards_js -->|7| mcore_storage_js
  mhome_home_cards_js -->|2| mhome_home_view_js
  mhome_home_cards_js -->|2| mattendance_attendance_js
  mhome_home_rail_js -->|2| mcore_shell_js
  mattendance_work_hours_js -->|9| mcore_storage_js
  mattendance_work_hours_js -->|2| mcore_views_js
  mattendance_work_hours_js -->|3| mschedule_calendar_js
  mattendance_work_hours_js -->|4| mcore_shell_js
  mwork_actions_js -->|15| mwork_detail_pane_js
  mwork_actions_js -->|5| mcore_storage_js
  mwork_actions_js -->|2| mcore_events_js
  mwork_actions_js -->|7| mcore_views_js
  mwork_actions_js -->|2| mwork_mail_compose_js
  mwork_actions_js -->|2| mwork_mail_pane_js
  mwork_actions_js -->|2| mcore_shell_js
  mwork_actions_js -->|5| mcore_overlays_js
  mwork_actions_js -->|4| mcore_data_js
  mwork_actions_js -->|5| mwork_search_board_js
  mwork_actions_js -->|16| mwork_notifications_people_js
  mwork_actions_js -->|2| mtodo_board_js
  mwork_actions_js -->|9| mwork_approval_mail_js
  mwork_actions_js -->|4| mwork_mail_receipt_js
  mwork_actions_js -->|3| mwork_docs_js
  mwork_actions_js -->|9| mwork_boards_js
  mhome_actions_js -->|3| mcore_storage_js
  mhome_actions_js -->|3| mcore_views_js
  mhome_actions_js -->|2| mcore_shell_js
  mhome_actions_js -->|2| mhome_today_js
  mchat_actions_js -->|5| mchat_command_console_js
  mchat_actions_js -->|3| mcore_storage_js
  mchat_actions_js -->|2| mcore_views_js
  mchat_actions_js -->|3| mchat_ui_js
  mchat_actions_js -->|2| mcore_events_js
  mchat_actions_js -->|10| mchat_ai_js
  msettings_actions_js -->|14| mcore_storage_js
  msettings_actions_js -->|2| mcore_events_js
  msettings_actions_js -->|3| mcore_views_js
  msettings_actions_js -->|23| msettings_report_settings_js
  msettings_actions_js -->|12| msettings_external_conn_js
  msettings_actions_js -->|2| mschedule_calendar_js
  msettings_actions_js -->|3| mcore_overlays_js
  msettings_actions_js -->|2| mcore_shell_js
  msettings_actions_js -->|2| mcore_lifecycle_js
  mdrafting_actions_js -->|2| mdrafting_draft_engine_js
  mdrafting_actions_js -->|7| mdrafting_payment_goods_js
  mschedule_actions_js -->|2| mhome_home_view_js
  mschedule_actions_js -->|2| mcore_overlays_js
  mschedule_actions_js -->|3| mcore_views_js
  mschedule_actions_js -->|9| mschedule_gcal_js
  mschedule_actions_js -->|13| mschedule_gcal_view_js
  mschedule_actions_js -->|4| mcore_storage_js
  mschedule_actions_js -->|6| mschedule_new_event_js
  mschedule_actions_js -->|14| mschedule_resource_js
  mschedule_actions_js -->|7| mschedule_calendar_js
  mschedule_actions_js -->|2| mwork_detail_pane_js
  mschedule_actions_js -->|5| mschedule_calendar_month_js
  mschedule_actions_js -->|2| mtodo_editor_js
  mbudget_actions_js -->|10| mbudget_expense_js
  mbudget_actions_js -->|2| mbudget_expense_entry_js
  mbudget_actions_js -->|6| mcore_storage_js
  mbudget_actions_js -->|2| mwork_detail_pane_js
  mbudget_actions_js -->|10| mbudget_budget_js
  mbudget_actions_js -->|2| mcore_views_js
  mbudget_actions_js -->|4| mbudget_budget_home_js
  mbudget_actions_js -->|2| mcore_events_js
  mbudget_actions_js -->|2| mcore_shell_js
  mbudget_actions_js -->|2| mcore_overlays_js
  mbudget_actions_js -->|2| mbudget_plan_js
  mbudget_actions_js -->|6| mbudget_expense_audit_js
  msafety_actions_js -->|9| msafety_governance_js
  msafety_actions_js -->|3| mcore_storage_js
  msafety_actions_js -->|2| mcore_events_js
  mattendance_actions_js -->|4| mcore_storage_js
  mattendance_actions_js -->|3| mcore_views_js
  mattendance_actions_js -->|2| mcore_shell_js
  mattendance_actions_js -->|3| mattendance_attendance_js
  mattendance_actions_js -->|2| mattendance_request_ui_js
  mpolicy_policy_js -->|5| mcore_storage_js
  mpolicy_policy_js -->|2| mpolicy_sync_js
  mpolicy_policy_js -->|2| mpolicy_pop_load_js
  mpolicy_policy_js -->|4| mcore_shell_js
  mpolicy_policy_js -->|2| mcore_views_js
  mpolicy_policy_js -->|2| mpolicy_policy_home_js
  mpolicy_policy_js -->|5| mpolicy_youth_js
  mpolicy_policy_js -->|3| mpolicy_field_js
  mpolicy_policy_js -->|2| mpolicy_pop_js
  mpolicy_policy_js -->|2| mpolicy_board_js
  mpolicy_pop_load_js -->|8| mpolicy_policy_js
  mpolicy_pop_load_js -->|4| mcore_storage_js
  mpolicy_pop_load_js -->|2| mcore_shell_js
  mpolicy_demo_js -->|7| mpolicy_policy_js
  mpolicy_youth_js -->|15| mpolicy_policy_js
  mpolicy_youth_js -->|2| mcore_storage_js
  mpolicy_youth_js -->|2| mcore_shell_js
  mpolicy_kyci_js -->|2| mcore_storage_js
  mpolicy_kyci_js -->|5| mpolicy_policy_js
  mpolicy_kyci_js -->|2| mcore_shell_js
  mpolicy_facility_js -->|2| mpolicy_kyci_js
  mpolicy_facility_js -->|6| mpolicy_policy_js
  mpolicy_facility_js -->|3| mcore_shell_js
  mpolicy_facility_js -->|2| mcore_views_js
  mpolicy_field_js -->|11| mpolicy_policy_js
  mpolicy_field_js -->|2| mcore_shell_js
  mpolicy_public_management_js -->|6| mpolicy_policy_js
  mpolicy_public_management_js -->|2| mcore_shell_js
  mpolicy_modes_js -->|4| mcore_shell_js
  mpolicy_modes_js -->|4| mcore_storage_js
  mpolicy_modes_js -->|32| mpolicy_policy_js
  mpolicy_modes_js -->|7| mpolicy_insight_js
  mpolicy_modes_js -->|2| mpolicy_pop_js
  mpolicy_modes_js -->|4| mcore_views_js
  mpolicy_modes_js -->|2| mpolicy_youth_js
  mpolicy_modes_js -->|2| mpolicy_board_js
  mpolicy_modes_js -->|2| mpolicy_dash_js
  mpolicy_board_js -->|7| mpolicy_policy_js
  mpolicy_board_js -->|3| mcore_shell_js
  mpolicy_board_js -->|3| mpolicy_modes_js
  mpolicy_board_js -->|2| mcore_views_js
  mpolicy_dash_js -->|2| mcore_shell_js
  mpolicy_dash_js -->|2| mcore_storage_js
  mpolicy_dash_js -->|8| mpolicy_policy_js
  mpolicy_dash_js -->|6| mpolicy_modes_js
  mpolicy_dash_js -->|3| mpolicy_board_js
  mpolicy_insight_js -->|10| mpolicy_policy_js
  mpolicy_insight_js -->|3| mcore_shell_js
  mpolicy_insight_js -->|4| mcore_storage_js
  mpolicy_insight_js -->|7| mpolicy_modes_js
  mpolicy_insight_js -->|2| mpolicy_board_js
  mpolicy_insight_js -->|2| mpolicy_dash_js
  mpolicy_pop_js -->|13| mpolicy_policy_js
  mpolicy_pop_js -->|4| mcore_storage_js
  mpolicy_pop_js -->|3| mpolicy_pop_load_js
  mpolicy_pop_js -->|2| mcore_shell_js
  mpolicy_pop_js -->|2| mcore_lifecycle_js
  mpolicy_sync_js -->|3| mcore_storage_js
  mpolicy_sync_js -->|2| mpolicy_policy_js
  mpolicy_sync_js -->|2| mtodo_todo_js
  mpolicy_sync_js -->|2| mpolicy_connect_js
  mpolicy_connect_js -->|6| mpolicy_policy_js
  mpolicy_connect_js -->|3| mcore_shell_js
  mpolicy_connect_js -->|2| mcore_storage_js
  mpolicy_connect_js -->|3| mpolicy_sync_js
  mpolicy_connect_js -->|2| msettings_external_conn_js
  mpolicy_actions_js -->|2| mcore_shell_js
  mpolicy_actions_js -->|5| mpolicy_policy_js
  mpolicy_actions_js -->|2| mcore_views_js
  mpolicy_actions_js -->|4| mpolicy_sync_js
  mpolicy_actions_js -->|2| mpolicy_youth_js
  mpolicy_actions_js -->|2| mpolicy_insight_js
  mpolicy_actions_js -->|6| mpolicy_connect_js
  mpolicy_policy_home_js -->|22| mpolicy_policy_js
  mpolicy_policy_home_js -->|3| mcore_storage_js
  mpolicy_policy_home_js -->|2| mhome_home_view_js
  moutlook_outlook_js -->|4| mcore_storage_js
  moutlook_outlook_js -->|2| mhome_home_view_js
  moutlook_outlook_js -->|3| mcore_shell_js
  moutlook_outlook_js -->|2| mcore_data_js
  moutlook_outlook_js -->|2| mpolicy_policy_js
  mmonitor_monitor_js -->|9| mcore_storage_js
  mmonitor_monitor_js -->|5| mcore_views_js
  mmonitor_monitor_js -->|5| mcore_shell_js
  mmonitor_monitor_js -->|2| mschedule_calendar_js
  mmonitor_monitor_js -->|3| mtodo_todo_js
  mmonitor_monitor_js -->|2| mchat_engine_js
  mmonitor_monitor_js -->|2| mcore_motion_js
  mmonitor_monitor_js -->|2| mcore_lifecycle_js
  mmonitor_monitor_js -->|3| mmonitor_dept_js
  mmonitor_dept_js -->|4| mcore_storage_js
  mmonitor_dept_js -->|2| mmonitor_monitor_js
  mmonitor_dept_js -->|2| mcore_lifecycle_js
  mmonitor_dept_js -->|2| mcore_views_js
  mmonitor_dept_js -->|3| mcore_shell_js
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
  a_close --> f_closeAsk["closeAsk()"]
  a_home(["home"])
  a_home --> f_goHome["goHome()"]
  a_copyErrors(["copyErrors"])
  a_copyErrors --> f_copyText["copyText()"]
  a_rowMenu(["rowMenu"])
  a_rowMenu --> f_closeOverlay["closeOverlay()"]
  a_rowMenu --> f_openMenu["openMenu()"]
  a_openChangelog(["openChangelog"])
  a_openChangelog --> f_openChangelog["openChangelog()"]
  a_view(["view"])
  a_view --> f_closeOverlay["closeOverlay()"]
  a_view --> f_openUnreadMail["openUnreadMail()"]
  a_view --> f_go["go()"]
  a_help(["help"])
  a_help --> f_toggleHelp["toggleHelp()"]
  a_ovDiscardNo(["ovDiscardNo"])
  a_ovDiscardNo --> f_overlayDiscardKeep["overlayDiscardKeep()"]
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
  a_theme(["theme"])
  a_theme --> f_toggleTheme["toggleTheme()"]
  a_theme --> f_toast["toast()"]
  a_palRun(["palRun"])
  a_palRun --> f_palExec["palExec()"]
  a_srchRun(["srchRun"])
  a_srchRun --> f_srchExec["srchExec()"]
  a_area(["area"])
  a_area --> f_renderMain["renderMain()"]
  a_showHidden(["showHidden"])
  a_showHidden --> f_renderMain["renderMain()"]
  a_menuAcct(["menuAcct"])
  a_menuAcct --> f_closeOverlay["closeOverlay()"]
  a_menuAcct --> f_openMenu["openMenu()"]
  a_copy(["copy"])
  a_copy --> f_copyText["copyText()"]
  a_acctTheme(["acctTheme"])
  a_acctTheme --> f_saveLocal["saveLocal()"]
  a_acctTheme --> f_applyLook["applyLook()"]
  a_acctTheme --> f_acctSegSync["acctSegSync()"]
  a_acctFs(["acctFs"])
  a_acctFs --> f_saveLocal["saveLocal()"]
  a_acctFs --> f_applyLook["applyLook()"]
  a_acctFs --> f_acctSegSync["acctSegSync()"]
  a_toastUndo(["toastUndo"])
  a_toastUndo --> f_undo["undo()"]
  a_openRec(["openRec"])
  a_openRec --> f_openRecorder["openRecorder()"]
  a_recStart(["recStart"])
  a_recStart --> f_recStart["recStart()"]
  a_recOpenStart(["recOpenStart"])
  a_recOpenStart --> f_recOpenStart["recOpenStart()"]
  a_recPause(["recPause"])
  a_recPause --> f_recPause["recPause()"]
  a_recDrop(["recDrop"])
  a_recDrop --> f_recDrop["recDrop()"]
  a_recStop(["recStop"])
  a_recStop --> f_recStop["recStop()"]
  a_recSave(["recSave"])
  a_recSave --> f_recSave["recSave()"]
  a_recDiscard(["recDiscard"])
  a_recDiscard --> f_recDiscard["recDiscard()"]
  a_recEdit(["recEdit"])
  a_recEdit --> f_recEdit["recEdit()"]
  a_recStepDel(["recStepDel"])
  a_recStepDel --> f_recStepDel["recStepDel()"]
  a_recStepBack(["recStepBack"])
  a_recStepBack --> f_recStepBack["recStepBack()"]
  a_recDel(["recDel"])
  a_recDel --> f_recDel["recDel()"]
  a_recExport(["recExport"])
  a_recExport --> f_recExport["recExport()"]
  a_recImport(["recImport"])
  a_recImport --> f_recImport["recImport()"]
```

## 규모

| 파일 | 줄 | 정의 |
|---|---|---|
| core/storage.js | 402 | 59 |
| core/gw-dom.js | 16 | 1 |
| core/shell.js | 500 | 53 |
| core/data.js | 271 | 37 |
| core/hooks.js | 35 | 8 |
| core/timers-keys.js | 186 | 11 |
| core/views.js | 552 | 59 |
| home/today.js | 193 | 20 |
| core/charts.js | 149 | 12 |
| work/approval-mail.js | 417 | 57 |
| work/mail-receipt.js | 41 | 9 |
| work/search-board.js | 148 | 18 |
| todo/board.js | 167 | 28 |
| schedule/calendar.js | 343 | 47 |
| schedule/calendar-month.js | 125 | 18 |
| budget/budget.js | 296 | 22 |
| attendance/attendance.js | 267 | 23 |
| settings/report-settings.js | 581 | 54 |
| work/detail-pane.js | 560 | 43 |
| work/mail-pane.js | 122 | 5 |
| work/mail-compose.js | 260 | 11 |
| todo/hide-snooze-undo.js | 279 | 33 |
| core/overlays.js | 580 | 45 |
| core/events.js | 215 | 13 |
| work/receipt.js | 133 | 4 |
| core/lifecycle.js | 379 | 50 |
| chat/command-console.js | 435 | 21 |
| drafting/draft-engine.js | 519 | 43 |
| drafting/hwp-fill.js | 123 | 4 |
| drafting/attach-file.js | 54 | 5 |
| drafting/temp-save.js | 33 | 2 |
| drafting/approval-line.js | 75 | 6 |
| drafting/payment-goods.js | 348 | 40 |
| drafting/plan-draft.js | 344 | 9 |
| safety/recorder-guard.js | 38 | 16 |
| safety/recorder-target.js | 236 | 51 |
| safety/recorder.js | 393 | 2 |
| safety/recorder-view.js | 284 | 39 |
| safety/recorder-run.js | 281 | 21 |
| safety/recorder-actions.js | 23 | 0 |
| safety/governance.js | 425 | 47 |
| budget/expense.js | 177 | 24 |
| budget/expense-entry.js | 305 | 7 |
| chat/ai.js | 550 | 60 |
| schedule/resource.js | 398 | 50 |
| home/home-resource.js | 21 | 1 |
| core/changelog.js | 17 | 1 |
| attendance/request-swap.js | 64 | 4 |
| attendance/request.js | 600 | 16 |
| attendance/request-ui.js | 566 | 47 |
| schedule/gcal.js | 218 | 34 |
| schedule/gcal-view.js | 225 | 46 |
| schedule/new-event.js | 87 | 14 |
| home/home-view.js | 388 | 32 |
| home/home-rail-view.js | 331 | 18 |
| chat/ui.js | 387 | 30 |
| chat/engine.js | 567 | 36 |
| chat/team.js | 428 | 25 |
| chat/tools-read.js | 592 | 15 |
| chat/tools-act.js | 310 | 7 |
| schedule/gsync.js | 215 | 23 |
| work/docs.js | 139 | 13 |
| work/boards.js | 139 | 22 |
| chat/tools-more.js | 482 | 15 |
| settings/automation.js | 363 | 30 |
| settings/external-conn.js | 263 | 47 |
| work/notifications-people.js | 285 | 46 |
| core/motion.js | 104 | 17 |
| drafting/result-evidence.js | 192 | 4 |
| core/usage.js | 153 | 26 |
| drafting/result-body.js | 87 | 1 |
| drafting/report-file.js | 27 | 1 |
| drafting/result-review.js | 179 | 1 |
| chat/understand.js | 246 | 20 |
| chat/understand-2.js | 176 | 4 |
| chat/attach.js | 186 | 8 |
| chat/quality.js | 196 | 5 |
| chat/precise.js | 143 | 1 |
| chat/find.js | 88 | 5 |
| chat/habits.js | 95 | 0 |
| chat/open.js | 53 | 0 |
| todo/todo.js | 509 | 65 |
| todo/editor.js | 482 | 53 |
| todo/todo-handlers.js | 246 | 16 |
| budget/plan.js | 284 | 30 |
| chat/tools-todo.js | 32 | 0 |
| budget/budget-home.js | 443 | 39 |
| chat/tools-free-time.js | 55 | 0 |
| chat/tools-external.js | 41 | 2 |
| chat/tools-screens.js | 155 | 3 |
| chat/tools-records.js | 108 | 6 |
| chat/share.js | 60 | 10 |
| todo/todo-views.js | 314 | 29 |
| todo/river.js | 128 | 23 |
| todo/people.js | 42 | 8 |
| todo/todo-route.js | 107 | 21 |
| todo/todo-chain.js | 31 | 5 |
| todo/kinds.js | 172 | 20 |
| todo/report-sync.js | 116 | 13 |
| todo/actions.js | 81 | 3 |
| budget/card.js | 302 | 33 |
| core/date-picker.js | 135 | 13 |
| budget/etax.js | 160 | 9 |
| budget/expense-audit.js | 86 | 17 |
| home/name-blind.js | 77 | 12 |
| home/home-cards.js | 57 | 4 |
| home/home-rail.js | 49 | 2 |
| attendance/work-hours.js | 186 | 25 |
| work/actions.js | 176 | 0 |
| home/actions.js | 23 | 0 |
| chat/actions.js | 28 | 0 |
| settings/actions.js | 91 | 0 |
| drafting/actions.js | 31 | 0 |
| schedule/actions.js | 97 | 1 |
| budget/actions.js | 86 | 0 |
| safety/actions.js | 22 | 0 |
| attendance/actions.js | 55 | 0 |
| policy/policy.js | 548 | 96 |
| policy/pop-load.js | 87 | 9 |
| policy/demo.js | 69 | 2 |
| policy/youth.js | 171 | 17 |
| policy/kyci.js | 72 | 10 |
| policy/facility.js | 45 | 9 |
| policy/field.js | 64 | 7 |
| policy/public-management.js | 100 | 12 |
| policy/modes.js | 266 | 41 |
| policy/board.js | 48 | 7 |
| policy/dash.js | 137 | 26 |
| policy/insight.js | 136 | 25 |
| policy/pop.js | 186 | 25 |
| policy/sync.js | 117 | 13 |
| policy/connect.js | 100 | 12 |
| policy/actions.js | 70 | 5 |
| policy/policy-home.js | 99 | 7 |
| outlook/outlook.js | 300 | 36 |
| monitor/monitor.js | 237 | 30 |
| monitor/dept.js | 86 | 16 |
