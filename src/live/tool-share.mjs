// GW 비서 · 밖에서 쓰는 기능의 중앙 표 (v1.241, v1.248에서 CLI·이벤트까지)
// 비서 도구(CHAT_TOOLS)를 업무 묶음(SHARE_BUNDLES)·막은 것(SHARE_BLOCKED)으로 나누고, 밖에 알리는 이벤트(HOOK_EVENTS)를 정한다.
// 비서 API(chat/share.js), 명령줄(scripts/gw.mjs), MCP 서버(scripts/gw-mcp.mjs), 기능표(docs/engineering/capabilities.md)가 이 표 하나를 함께 쓴다.
// 새 도구를 만들면 둘 중 한 곳에 반드시 적는다. 빠지면 test/capabilities.test.mjs 가 실패한다.
// 순수 함수: import·DOM·저장소를 쓰지 않는다(MCP 서버가 이 파일을 그대로 붙여 쓴다). 이름은 share* 접두를 쓴다.

export const SHARE_BUNDLES = [
  {id: 'gw_today', label: '오늘·할 일', kind: 'read', about: '오늘 요약, 브리핑, 처리할 일, 개인 ToDo, 마감, 주간 실적', tools: {
    get_overview: '오늘 전체 요약', get_workflow: '일이 어디서 멈췄고 처리 주체가 누구인지. stage(now|mine|check|other|done), who, changed(이전 확인 이후 변동 사항만), limit', run_briefing: '브리핑. kind(morning|evening|week)', plan_priorities: '우선 처리 업무 순서', list_tasks: '처리할 일. state(urgent|todo|check|wait|all), area(결재|메일|근태|공지), need(reply), limit',
    list_todos: '그룹웨어 개인 ToDo. scope(open|due|week|important|plan|done), kind, biz(사업명)', list_deadlines: '다가오는 마감. days, include_overdue, limit', check_risks: '놓치기 쉬운 일', list_missing_reports: '결과보고가 확인되지 않은 내 계획서(저장된 자료 기준)', list_alerts: '알림. limit', get_weekly_summary: '주간·월간·연간 업무 실적. week(this|last), period(올해|작년|지난달|12월|작년 1월부터 3월), draft', get_data_status: '자료 기준 시각과 조회하지 못한 영역', refresh_data: '그룹웨어 자료를 지금 새로 고침', list_automations: '정해 둔 자동화 목록'}},
  {id: 'gw_docs', label: '메일·결재·문서', kind: 'read', about: '메일 목록, 결재함, 공지·게시판, 문서 검색(목록만, 본문은 읽지 않음)', tools: {
    list_mail: '받은 메일 목록. filter(unread|today|attach|recent), from, date, important, limit', list_sent_mail: '보낸 메일. date, end, query', list_mail_receipts: '수신확인. person', list_approvals: '결재함. queue(pending|myReceipt|deptWaiting|distWaiting|sendWaiting|submitted|viewing|all), status, limit',
    get_approval_lines: '내 결재라인', list_binder_docs: '기록물철의 문서. name(필수), year', list_notices: '공지. unread, limit', list_board_posts: '게시판. board, mine, unread', search_documents: '문서·메일·공지 검색. query(필수), scope(all|approval|mail|notice)',
    list_temp_docs: '임시보관 문서. days, query, limit', list_routing: '문서 배부·접수 이력. query, kind(dist|dept), limit', list_reference: '부서 참고 문서. limit', check_sent_reply: '받은 메일에 답장했는지. query', get_mail_quota: '메일함 용량'}},
  {id: 'gw_schedule', label: '일정·사람·자원', kind: 'read', about: '그룹웨어 일정, 비는 시간, 직원 근태, 담당자, 차량·회의실 예약 현황(구글 캘린더 제외)', tools: {
    get_schedule: '일정. date, days, query, kind, part(am|pm)', find_free_time: '비는 시간. date, days', busy_days: '바쁜 날. free', find_when: '행사·업무의 날짜 찾기. query', get_staff_status: '직원 출장·휴가·교육. name, date, days, kind(trip|leave|edu)', lookup_person: '직원 찾기. name(필수)',
    list_members: '부서 명단. dept', find_owner: '담당자 찾기. topic(필수)', get_resource_status: '자원 예약 현황. date, kind(car|room|led), resource', list_my_reservations: '내가 한 자원 예약. days'}},
  {id: 'gw_attendance', label: '내 근태·연차', kind: 'read', about: '내 근태, 근무시간, 잔여 연차, 휴가 가능 여부, 신청 현황', tools: {
    get_my_attendance: '월별 근태. month(YYYY-MM)', get_work_hours: '근무시간. today_only, week, last(지난주), leave_time', get_leave_status: '잔여 연차. welfare(복지휴가)', check_leave_day: '그날 쉬어도 되는지. date(필수), end', list_my_requests: '내 근태 신청. limit, latest, pending'}},
  {id: 'gw_budget', label: '예산·지출', kind: 'read', about: '사업별 예산과 집행, 예산 과목 찾기, 예상 집행률, 지출 점검, 결의 전 증빙', tools: {
    get_budget: '사업 예산·집행·잔액. project, month', search_budget: '예산 과목 찾기. query', budget_forecast: '예상 집행률. project', get_expense_audit: '지출 점검', get_unresolved_evidence: '결의 전 카드·세금계산서', get_budget_ledger: '사업의 집행 내역. project(필수: 코드나 이름), item(예산 과목), month(YYYY-MM), limit', list_expense_docs: '내 지출결의서. from, to, state(done|waiting|temp|progress|other), limit'}},
  {id: 'gw_policy', label: '정책 동향', kind: 'read', about: '비서가 받아 둔 공모·정부 발표·입법예고·시의회 안건·법안(공개 자료)', tools: {
    get_policy_trends: '정책 동향. kind(grant|gov|notice|council|bill), query, limit'}},
  {id: 'gw_prepare', label: '신청·기안 준비', kind: 'act', about: '휴가·출장·시간외 신청, 일정 등록, 할 일 추가, 차량 예약, 새 메일, 기안 시작을 준비한다. 비서 화면에 확인 카드만 띄우며, 사용자가 직접 눌러야 진행된다. 제출·상신·발송은 하지 않는다', tools: {
    prepare_leave_request: '휴가. date(필수), end_date, kind(연차|오전반차|오후반차|대체휴가|보상휴가), start, end, reason', prepare_trip_request: '출장. date(필수), end_date, scope(관내|관외), place, reason, start, end', prepare_overtime_request: '시간외·휴일근무. date(필수), start, end, reason',
    add_todo: '할 일 추가. title(필수), due, kind(보고서|계획서|구매|지급|제작|요청|제출|회의), biz(사업명)', prepare_schedule: '그룹웨어 일정. title, date, start, end', reserve_vehicle: '차량 예약. date, start, end(모두 필수), resource, title', compose_mail: '새 메일. to, subject, body', prepare_draft: '기안 시작. kind(result|plan|payment|goods, 필수)', prepare_approval_queue: '결재·접수 목록 열기. queue(필수)', mark_task: '할 일 완료·미루기 표시(비서 목록에서만). action(done|snooze, 필수), query'}},
];
const SHARE_BODY = '본문이 밖으로 나가고 읽음 표시가 남을 수 있어 비서 화면에서만 합니다.', SHARE_MOVE = '사용자가 보던 화면을 바꾸므로 비서 화면에서만 합니다.', SHARE_TALK = '비서 대화를 위한 기능이라 밖에서는 필요하지 않습니다.', SHARE_GCAL = '구글 캘린더 연동 상태는 비서 설정에서만 봅니다.', SHARE_AUTO = '자동화 등록과 변경은 비서 화면에서만 합니다.';
/** 밖에서 부를 수 없게 막은 도구와 그 이유. */
export const SHARE_BLOCKED = {
  read_mail: SHARE_BODY, read_doc: SHARE_BODY, read_attachment: SHARE_BODY, digest_mail: SHARE_BODY, draft_mail_reply: SHARE_BODY,
  open_view: SHARE_MOVE, open_item: SHARE_MOVE, prepare_task_screen: SHARE_MOVE, small_talk: SHARE_TALK, multi_read: SHARE_TALK, write_text: SHARE_TALK, get_weekday: SHARE_TALK, get_capabilities: SHARE_TALK,
  create_automation: SHARE_AUTO, manage_automation: SHARE_AUTO, get_gcal_access: SHARE_GCAL, get_gcal_sync: SHARE_GCAL, query_external_data: '다른 서비스로 요청이 나가므로 비서 화면에서 직접 확인하고 조회합니다.',
};
export const SHARE_LEVELS = ['off', 'summary', 'full'];
const shareHas = (o, k) => Object.prototype.hasOwnProperty.call(o, String(k));
/** 도구가 든 묶음. 표에 없으면 null(밖에서 부를 수 없음). */
export const shareBundleOf = name => SHARE_BUNDLES.find(b => shareHas(b.tools, name)) || null;
export const shareWhyBlocked = name => (shareHas(SHARE_BLOCKED, name) ? SHARE_BLOCKED[name] : '');

/** 밖에 알리는 이벤트(훅). latest: 여러 번 나도 마지막 하나만 남긴다. */
export const HOOK_EVENTS = {
  'mail.new': {label: '새 메일이 옴'}, 'approval.new': {label: '새 결재·접수 문서가 옴'}, 'notice.new': {label: '새 공지가 올라옴'}, 'attendance.new': {label: '확인할 근태가 생김'}, 'task.urgent': {label: '새 긴급 업무 발생'},
  'flow.moved': {label: '결재·근태·예약의 차례가 다음 사람이나 나에게 넘어오거나 종결됨. count, items'}, 'todo.due': {label: '내 할 일의 기한이 다가오거나 지남'}, 'card.closed': {label: '확인 카드를 누르거나 취소함. status(done|err|cancel|expired)'}, 'draft.saved': {label: '기안이 임시보관문서에 저장됨'}, 'automation.done': {label: '자동화가 한 번 완료됨. status'},
  'data.refreshed': {label: '그룹웨어 자료를 새로 읽음', latest: true}, 'data.failed': {label: '자료를 조회하지 못함(로그인 만료 포함). areas, status', latest: true},
};
export const HOOK_KEEP = 100;
const hookText = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
/** 이벤트 한 건. 정한 칸만 남긴다: count, status, card, areas(영역 id), items(제목·덧붙임 최대 10). 모르는 이벤트면 null. */
export function hookEvent(type, data = {}, id = 0) {
  if (!shareHas(HOOK_EVENTS, type)) return null;
  const d = data && typeof data === 'object' ? data : {}, ev = {id: Number(id) || 0, type};
  if (Number.isFinite(d.count)) ev.count = d.count;
  for (const k of ['status', 'card']) if (typeof d[k] === 'string' && /^[\w-]{1,40}$/.test(d[k])) ev[k] = d[k];
  if (Array.isArray(d.areas)) ev.areas = d.areas.filter(a => /^[a-zA-Z]{1,20}$/.test(a)).slice(0, 10);
  if (Array.isArray(d.items) && d.items.length) ev.items = d.items.slice(0, 10).map(i => ({title: hookText(i && i.title, 120), ...(i && i.sub ? {sub: hookText(i.sub, 120)} : {})}));
  return ev;
}
export const hookAdd = (list, ev) => [...(Array.isArray(list) ? list : []).filter(x => x && !(HOOK_EVENTS[ev.type].latest && x.type === ev.type)), ev].slice(-HOOK_KEEP);
/** 밖에 보이는 모양. 'summary'면 제목을 빼고, 'full'이면 연락처를 가린 제목까지. */
export function hookView(ev, level, mask = x => x) {
  const {items, ...rest} = ev, out = {...rest, at: new Date(ev.id).toISOString(), label: hookText(HOOK_EVENTS[ev.type].label.split('.')[0], 60)};
  return level === 'full' && items ? {...out, items: items.map(i => ({title: mask(i.title), ...(i.sub ? {sub: mask(i.sub)} : {})}))} : out;
}
/** since 뒤에 난 것만 오래된 순서로. last 는 다음에 넘길 자리(받은 것까지)다. */
export function hookPick(list, {since = 0, types = [], limit = 50} = {}) {
  const all = (Array.isArray(list) ? list : []).filter(e => e && shareHas(HOOK_EVENTS, e.type)), after = all.filter(e => e.id > (Number(since) || 0)), want = after.filter(e => !types.length || types.includes(e.type)), n = Math.max(0, Math.min(HOOK_KEEP, Number(limit) || 0)), got = want.slice(0, n), tail = all.length ? all[all.length - 1].id : 0;
  return {events: got, last: got.length < want.length && got.length ? got[got.length - 1].id : Math.max(tail, Number(since) || 0), more: want.length - got.length};
}

/** 밖에서 온 값 가운데 그 도구가 아는 것만 형식에 맞춰 남긴다. {args, dropped: 버린 이름, missing: 빠진 필수 값} */
export function shareArgs(params, raw) {
  const props = (params && params.properties) || {}, src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}, args = {}, dropped = [];
  for (const [k, v] of Object.entries(src)) {
    const p = Object.prototype.hasOwnProperty.call(props, k) ? props[k] : null; let x;
    if (p && v !== null && v !== undefined) {
      if (p.type === 'number') { const n = Number(v); if (typeof v !== 'boolean' && String(v).trim() !== '' && Number.isFinite(n)) x = n; }
      else if (p.type === 'boolean') x = v === true || v === 'true' ? true : v === false || v === 'false' ? false : undefined;
      else if (p.type === 'string' && ['string', 'number'].includes(typeof v)) x = String(v).slice(0, k === 'body' ? 4000 : 300);
      if (x !== undefined && p.enum && !p.enum.includes(x)) x = undefined;
    }
    if (x === undefined) dropped.push(String(k).slice(0, 40)); else args[k] = x;
  }
  return {args, dropped, missing: ((params && params.required) || []).filter(k => args[k] === undefined || args[k] === '')};
}

const shareLine = x => String(x ?? '').replace(/\s+/g, ' ').trim();
/** 화면 카드를 글로. 단추·이동·본문(sensitive)은 넣지 않는다. */
export function shareCards(cards = []) {
  const out = [];
  for (const c of Array.isArray(cards) ? cards : []) {
    if (!c || c.sensitive) continue;
    if (c.type === 'kpi') out.push((c.items || []).map(i => `${shareLine(i.label)} ${shareLine(i.value)}`).join(', '));
    else if (['list', 'timeline', 'mail', 'doc', 'board'].includes(c.type) && Array.isArray(c.items)) {
      if (c.title) out.push(`[${shareLine(c.title)}]`);
      for (const i of c.items) { const t = [[i.from, i.to].filter(Boolean).map(shareLine).join('~') || shareLine(i.time), shareLine(i.title || i.label || i.name), shareLine(i.sub || i.meta), i.badge ? `(${shareLine(i.badge)})` : ''].filter(Boolean).join(' · '); if (t) out.push('- ' + t); }
      if (Number(c.more) > 0) out.push(`- 외 ${Number(c.more)}건`);
    } else if (c.type === 'note' && c.text) out.push('참고: ' + shareLine(c.text));
    else if (c.type === 'confirm') { out.push(`[확인 카드] ${shareLine(c.title)}`); for (const r of c.rows || []) out.push(`- ${shareLine(r[0])}: ${shareLine(r[1])}`); if (c.warn) out.push('- 주의: ' + shareLine(c.warn)); }
  }
  return out.filter(Boolean).join('\n');
}
/** 화면 카드를 줄 자료로(명령줄의 --json, 훅). 'full'에서만 쓴다. 글(shareCards)과 같은 내용만 담는다. */
export function shareRows(cards = [], mask = x => x) {
  const out = [], put = (section, r) => { const o = {}; for (const [k, v] of Object.entries({section, ...r})) if (shareLine(v)) o[k] = mask(shareLine(v)); if (Object.keys(o).length > (o.section ? 1 : 0)) out.push(o); };
  for (const c of Array.isArray(cards) ? cards : []) {
    if (!c || c.sensitive || !Array.isArray(c.items)) continue;
    if (c.type === 'kpi') for (const i of c.items) put(c.title, {title: i.label, value: i.value});
    else if (['list', 'timeline', 'mail', 'doc', 'board'].includes(c.type)) for (const i of c.items) put(c.title, {time: [i.from, i.to].filter(Boolean).join('~') || i.time, title: i.title || i.label || i.name, sub: i.sub || i.meta, badge: i.badge});
  }
  return out;
}
/**
 * 밖으로 내보낼 답. level 'summary'는 검토된 요약(safe)이나 건수만, 'full'은 제목·이름까지 준다. 두 단계 모두 mask로 전화·이메일·계좌·주민번호를 가린다.
 */
export function shareAnswer({level, label = '', res = {}, safe = false, act = false, mask = x => x, max = 8000} = {}) {
  const cut = s => { const t = mask(String(s || '').split('\n').filter(l => !/라고 하면 원문을 엽니다|확인 카드를 보여 드립니다\.?$/.test(l) || /\d+건/.test(l)).join('\n')).trim(); // 화면에서만 뜻이 있는 안내는 뺀다
    return t.length > max ? `${t.slice(0, max)}\n(길어서 ${max}자까지만 보냈습니다. 기간이나 건수를 좁혀 다시 물어보세요.)` : t; };
  const part = res.data && res.data.partial ? ' 일부는 읽지 못했거나 확인이 필요합니다.' : '', cap = res.data && res.data.capped ? ' 한 번에 읽는 한도까지만 세어 실제는 더 많을 수 있습니다.' : '';
  if (level === 'full') return cut([res.text, level === 'full' ? shareCards(act ? res.cards : (res.cards || []).filter(c => c && c.type !== 'confirm')) : ''].filter(Boolean).join('\n'));
  if (!res.ok) return `${label}: 처리하지 못했습니다. 이유에는 제목이나 이름이 있을 수 있어 보내지 않았습니다(설정이 ‘가린 요약만’). 비서 화면에서 확인하세요.`;
  if (act) return `${label}: 확인 카드를 준비했습니다. 내용은 비서 화면에서 확인하세요.`;
  if (safe && typeof res.llm === 'string' && res.llm.trim()) return cut(res.llm) + part;
  const n = res.data && Number.isFinite(res.data.count) ? res.data.count : null;
  return `${label}: ${n === null ? '조회했습니다' : n + '건'}.${cap}${part} 자세한 내용은 보내지 않았습니다(설정이 ‘가린 요약만’).`;
}
