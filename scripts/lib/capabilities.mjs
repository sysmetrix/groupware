// GW 비서 기능표: 비서 도구·화면·수집기 함수가 API·명령줄·MCP·이벤트로 이어져 있는지 소스에서 모아 대조한다.
// 표의 원본은 src/live/tool-share.mjs 이고, 여기에는 화면과 수집기 함수가 어느 도구로 이어지는지만 적는다. 빠진 것이 있으면 problems 에 남고 시험이 실패한다.
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {SHARE_BUNDLES, SHARE_BLOCKED, HOOK_EVENTS} from '../../src/live/tool-share.mjs';
import {wcPartNames} from './wc-parts.mjs';

/** 화면(VIEWS)마다 밖에서 쓰는 도구. 도구가 없는 화면은 이유를 글자로 적는다. */
export const VIEW_TOOLS = {
  monitor: ['get_workflow'], home: ['get_overview', 'run_briefing', 'plan_priorities'], today: ['list_tasks', 'list_deadlines', 'mark_task'], calendar: ['get_schedule', 'find_free_time', 'prepare_schedule'], attendance: ['get_my_attendance', 'get_leave_status', 'prepare_leave_request'],
  budget: ['get_budget', 'get_budget_ledger', 'get_expense_audit'], approval: ['list_approvals', 'prepare_approval_queue'], report: ['get_weekly_summary', 'prepare_draft'], policy: ['get_policy_trends'], settings: '설정은 사람이 비서 화면에서만 바꿉니다.',
  mail: ['list_mail', 'compose_mail'], notifications: ['list_alerts'], bbs: ['list_board_posts', 'list_notices'], search: ['search_documents'], docs: ['search_documents', 'list_binder_docs'], people: ['lookup_person', 'list_members', 'find_owner'],
  kpi: 'KPI 실적은 개인 전체판에서 KPI 로그인으로만 읽습니다. 비서 도구와 AI에는 넘기지 않고, 저장은 KPI에서 직접 누릅니다.',
  mytodo: ['list_todos', 'add_todo'], board: ['list_todos'], resource: ['get_resource_status', 'list_my_reservations', 'reserve_vehicle'], gcal: '구글 캘린더 일정은 밖으로 내보내지 않습니다.', gsync: '구글 캘린더 일정은 밖으로 내보내지 않습니다.', briefing: ['run_briefing'], overview: ['get_overview', 'get_weekly_summary'],
};
const FILE = '파일·본문은 비서 화면에서만 엽니다.', WRITE = '그룹웨어에 쓰는 함수라 확인 카드나 화면의 단추로만 부릅니다.', PART = '다른 조회의 재료로만 씁니다.';
/** 수집기(window.BWYFGW)의 함수마다 그 자료를 주는 도구, 또는 밖에 내지 않는 이유. */
export const COLLECTOR_TOOLS = {
  collect: ['refresh_data'], call: PART, search: ['search_documents'], tempDocs: ['list_temp_docs'], organizationTree: ['list_members'], organizationMembers: ['list_members', 'lookup_person'], sentMail: ['list_sent_mail'], sentReceipts: ['list_mail_receipts'], approvalLines: ['get_approval_lines'], binderTree: ['list_binder_docs'], binderDocs: ['list_binder_docs'],
  boardList: ['list_board_posts'], boardPosts: ['list_board_posts'], budgetCatalog: ['get_budget_ledger'], budgetProject: ['get_budget_ledger'], budgetAll: ['search_budget'], budgetLedger: ['get_budget_ledger'], budgetLedgerRange: ['get_unresolved_evidence'], budgetMonthly: ['get_budget_ledger'], cardUsage: ['get_unresolved_evidence'], etaxInvoices: ['get_unresolved_evidence'], expenseList: ['list_expense_docs'],
  attendanceDays: ['get_my_attendance'], holidays: PART, teamAttendance: ['get_staff_status'], teamPlanned: ['get_staff_status'], scheduleRange: ['get_schedule'], resourceList: ['get_resource_status'], resourceBookings: ['get_resource_status'], resourceDetail: ['reserve_vehicle'], resourceCheck: ['reserve_vehicle'], reserveResource: ['reserve_vehicle'], myReservations: ['list_my_reservations'],
  todoList: ['list_todos'], todoDetail: ['list_todos'], todoAttachments: FILE, todoAttachmentFile: FILE, todoAttachmentView: FILE, todoCreate: ['add_todo'], todoUpdate: WRITE, todoSetDone: WRITE, todoSetProgress: WRITE, todoSetImportance: WRITE, todoDelete: WRITE, todoLink: PART, todoComments: '다른 사람이 쓴 글이라 비서 화면에서만 봅니다.', readAlert: WRITE,
  routingHistory: ['list_routing'], submittedRange: ['list_approvals', 'list_my_requests'], docLine: '결재 진행(할 일)과 업무 흐름에서 내 상신문서의 결재선만 읽습니다.', deptDocs: '업무 흐름의 부서 전체 화면에서만 읽습니다.', approvalPage: ['list_approvals'], approvalFallback: PART, approvalDocument: "개인 KPI 월마감 검토함에서 결재함의 완료 원문과 붙임을 조회합니다.", docPreview: FILE, frequentForms: PART, findReply: ['check_sent_reply'], mailDetail: FILE, mailMark: WRITE, mailThread: '메일 창의 [주고받은메일]에서만 봅니다.', mailFile: FILE, mailInlineImage: FILE, mailAttachment: FILE, mailAttachmentPreview: FILE, mailAttachmentPages: FILE, docAttachmentPages: FILE, synapPageImages: FILE, saveBlob: FILE,
};

export async function capabilities(root) {
  const read = p => readFileSync(path.join(root, p), 'utf8'), parts = (await wcPartNames(path.join(root, 'src/live'))).map(n => [n, read('src/live/wc/' + n)]), problems = [];
  const tools = new Map(parts.flatMap(([, s]) => [...s.matchAll(/name: '([a-z_]+)', label: '([^']+)', kind: '(read|act)'/g)].map(m => [m[1], {label: m[2], kind: m[3]}])));
  const shared = new Map(SHARE_BUNDLES.flatMap(b => Object.keys(b.tools).map(n => [n, b])));
  for (const n of tools.keys()) if (shared.has(n) === Object.hasOwn(SHARE_BLOCKED, n)) problems.push(`도구 ${n}: SHARE_BUNDLES 와 SHARE_BLOCKED 가운데 한 곳에만 적어야 합니다`);
  for (const n of [...shared.keys(), ...Object.keys(SHARE_BLOCKED)]) if (!tools.has(n)) problems.push(`표의 도구 ${n} 가 비서에 없습니다`);
  const same = (what, have, table) => {
    for (const n of have) if (!Object.hasOwn(table, n)) problems.push(`${what} ${n}: 이어지는 도구나 이유가 적혀 있지 않습니다`);
    for (const [n, v] of Object.entries(table)) { if (!have.includes(n)) problems.push(`${what} ${n} 는 더 이상 없습니다`); for (const t of Array.isArray(v) ? v : []) if (!shared.has(t)) problems.push(`${what} ${n}: 도구 ${t} 는 밖에서 쓸 수 없습니다`); }
  };
  const viewSrc = parts.map(([, s]) => s).find(s => s.includes('const VIEWS = [')), list = viewSrc.slice(viewSrc.indexOf('const VIEWS = ['), viewSrc.indexOf('];', viewSrc.indexOf('const VIEWS = ['))), views = [...list.matchAll(/id: '([a-z]+)', label: '([^']+)'/g)];
  same('화면', views.map(m => m[1]), VIEW_TOOLS);
  const col = read('src/live/collector.browser.js'), line = /window\.BWYFGW = Object\.freeze\(\{\s*version: VERSION, ([^\n]+)/.exec(col), funcs = line[1].split(',').map(s => s.trim()).filter(Boolean);
  same('수집기 함수', funcs, COLLECTOR_TOOLS);
  // 이벤트: 표에 있는 것은 어딘가에서 실제로 내보내야 하고, 표에 없는 이름은 내보낼 수 없다
  const all = parts.map(([, s]) => s).join('\n'), sent = new Set([...all.matchAll(/hookEmit\('([a-z.]+)'/g)].map(m => m[1])); for (const m of /const HOOK_AREA = \{([^}]+)\}/.exec(all)[1].matchAll(/'([a-z.]+)'/g)) sent.add(m[1]);
  for (const e of Object.keys(HOOK_EVENTS)) if (!sent.has(e)) problems.push(`이벤트 ${e} 를 내보내는 곳이 없습니다`);
  for (const e of sent) if (!Object.hasOwn(HOOK_EVENTS, e)) problems.push(`이벤트 ${e} 가 HOOK_EVENTS 표에 없습니다`);
  return {tools, shared, views, funcs, problems};
}

export async function capabilitiesDoc(root) {
  const {tools, shared, views, funcs, problems} = await capabilities(root), cell = s => String(s).replace(/\|/g, '\\|').replace(/\n/g, ' '), code = l => l.map(n => '`' + n + '`').join(', '), row = (...c) => `| ${c.join(' | ')} |`;
  return [
    '# GW 비서 기능표', '', '<!-- npm run capabilities -- --write 로 만든다. 손으로 고치지 않는다. 원본은 src/live/tool-share.mjs 와 scripts/lib/capabilities.mjs -->', '',
    `비서 도구 ${tools.size}개 가운데 ${shared.size}개를 API·명령줄·MCP에서 똑같이 쓰고, ${Object.keys(SHARE_BLOCKED).length}개는 이유를 적어 막았다. 이벤트는 ${Object.keys(HOOK_EVENTS).length}가지다. 쓰는 법은 [share-tools.md](share-tools.md).`, '',
    ...SHARE_BUNDLES.flatMap(b => [`## ${b.label} (\`${b.id}\`)`, '', b.about + '.', '', row('기능', '이름', '값'), row('---', '---', '---'), ...Object.entries(b.tools).map(([n, h]) => row('`' + n + '`', cell((tools.get(n) || {}).label || '?'), cell(h))), '']),
    '## 막은 기능', '', row('기능', '이름', '이유'), row('---', '---', '---'), ...Object.entries(SHARE_BLOCKED).map(([n, why]) => row('`' + n + '`', cell((tools.get(n) || {}).label || '?'), cell(why))), '',
    '## 이벤트(훅)', '', row('이벤트', '언제'), row('---', '---'), ...Object.entries(HOOK_EVENTS).map(([k, e]) => row('`' + k + '`', cell(e.label))), '',
    '## 화면별', '', row('화면', '밖에서 쓰는 기능'), row('---', '---'), ...views.map(m => row(cell(m[2]), Array.isArray(VIEW_TOOLS[m[1]]) ? code(VIEW_TOOLS[m[1]]) : cell(VIEW_TOOLS[m[1]] || '?'))), '',
    '## 그룹웨어 조회 함수별', '', row('수집기 함수', '밖에서 쓰는 기능'), row('---', '---'), ...funcs.map(n => row('`' + n + '`', Array.isArray(COLLECTOR_TOOLS[n]) ? code(COLLECTOR_TOOLS[n]) : cell(COLLECTOR_TOOLS[n] || '?'))), '',
    ...(problems.length ? ['## 고칠 것', '', ...problems.map(p => '- ' + p), ''] : []),
  ].join('\n');
}
