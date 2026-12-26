// GW 비서 · 다른 AI 도구에 내보내는 기능 묶음 (v1.241)
// 비서 대화의 도구(CHAT_TOOLS)를 업무 묶음으로 나눈 표다. 비서(chat/share.js), MCP 서버(scripts/gw-mcp.mjs), 스킬 문서가 이 표 하나를 함께 쓴다.
// 여기 없는 도구는 밖에서 부를 수 없다. 일부러 뺀 것: 메일·문서·첨부 본문(읽음 처리와 외부 AI 전송이 따를 수 있음), 할 일 추가(카드 없이 바로 저장됨), 화면 이동, 외부 연결.
// 순수 함수: import·DOM·저장소를 쓰지 않는다(MCP 서버가 이 파일을 그대로 붙여 쓴다). 이름은 share* 접두를 쓴다.

export const SHARE_BUNDLES = [
  {id: 'gw_today', label: '오늘·할 일', kind: 'read', about: '오늘 요약, 브리핑, 처리할 일, 개인 ToDo, 마감, 주간 실적', tools: {
    get_overview: '오늘 전체 요약', run_briefing: '브리핑. kind(morning|evening|week)', plan_priorities: '먼저 할 일 순서', list_tasks: '처리할 일. state(urgent|todo|check|wait|all), area(결재|메일|근태|공지), need(reply), limit',
    list_todos: '그룹웨어 개인 ToDo. scope(open|due|week|important|plan|done), kind, biz(사업명)', list_deadlines: '다가오는 마감. days, include_overdue, limit', check_risks: '놓치기 쉬운 일', list_missing_reports: '결과보고가 확인되지 않은 내 계획서(저장된 자료 기준)', list_alerts: '알림. limit', get_weekly_summary: '주간·월간·연간 업무 실적. week(this|last), period(올해|작년|지난달|12월|작년 1월부터 3월), draft', get_data_status: '자료 기준 시각과 읽지 못한 영역'}},
  {id: 'gw_docs', label: '메일·결재·문서', kind: 'read', about: '메일 목록, 결재함, 공지·게시판, 문서 검색(목록만, 본문은 읽지 않음)', tools: {
    list_mail: '받은 메일 목록. filter(unread|today|attach|recent), from, date, important, limit', list_sent_mail: '보낸 메일. date, end, query', list_mail_receipts: '수신확인. person', list_approvals: '결재함. queue(pending|myReceipt|deptWaiting|distWaiting|sendWaiting|submitted|viewing|all), status, limit',
    get_approval_lines: '내 결재라인', list_binder_docs: '기록물철의 문서. name(필수), year', list_notices: '공지. unread, limit', list_board_posts: '게시판. board, mine, unread', search_documents: '문서·메일·공지 검색. query(필수), scope(all|approval|mail|notice)'}},
  {id: 'gw_schedule', label: '일정·사람·자원', kind: 'read', about: '그룹웨어 일정, 비는 시간, 직원 근태, 담당자, 차량·회의실 예약 현황(구글 캘린더 제외)', tools: {
    get_schedule: '일정. date, days, query, kind, part(am|pm)', find_free_time: '비는 시간. date, days', busy_days: '바쁜 날. free', find_when: '행사·업무의 날짜 찾기. query', get_staff_status: '직원 출장·휴가·교육. name, date, days, kind(trip|leave|edu)', lookup_person: '직원 찾기. name(필수)',
    list_members: '부서 명단. dept', find_owner: '담당자 찾기. topic(필수)', get_resource_status: '자원 예약 현황. date, kind(car|room|led), resource'}},
  {id: 'gw_attendance', label: '내 근태·연차', kind: 'read', about: '내 근태, 근무시간, 남은 연차, 휴가 가능 여부, 신청 현황', tools: {
    get_my_attendance: '월별 근태. month(YYYY-MM)', get_work_hours: '근무시간. today_only, week, leave_time', get_leave_status: '남은 연차. welfare(복지휴가)', check_leave_day: '그날 쉬어도 되는지. date(필수), end', list_my_requests: '내 근태 신청. limit, latest, pending'}},
  {id: 'gw_budget', label: '예산·지출', kind: 'read', about: '사업별 예산과 집행, 예산 과목 찾기, 예상 집행률, 지출 점검, 결의 전 증빙', tools: {
    get_budget: '사업 예산·집행·잔액. project, month', search_budget: '예산 과목 찾기. query', budget_forecast: '예상 집행률. project', get_expense_audit: '지출 점검', get_unresolved_evidence: '결의 전 카드·세금계산서'}},
  {id: 'gw_prepare', label: '신청·기안 준비', kind: 'act', about: '휴가·출장·시간외 신청, 일정 등록, 차량 예약, 새 메일, 기안 시작을 준비한다. 비서 화면에 확인 카드만 띄우며, 사용자가 직접 눌러야 진행된다. 제출·상신·발송은 하지 않는다', tools: {
    prepare_leave_request: '휴가. date(필수), end_date, kind(연차|오전반차|오후반차|대체휴가|보상휴가), start, end, reason', prepare_trip_request: '출장. date(필수), end_date, scope(관내|관외), place, reason, start, end', prepare_overtime_request: '시간외·휴일근무. date(필수), start, end, reason',
    prepare_schedule: '그룹웨어 일정. title, date, start, end', reserve_vehicle: '차량 예약. date, start, end(모두 필수), resource, title', compose_mail: '새 메일. to, subject, body', prepare_draft: '기안 시작. kind(result|plan|payment|goods, 필수)', prepare_approval_queue: '결재·접수 목록 열기. queue(필수)', mark_task: '할 일 끝냄·미루기 표시(비서 목록에서만). action(done|snooze, 필수), query'}},
];
export const SHARE_LEVELS = ['off', 'summary', 'full'];
/** 도구가 든 묶음. 표에 없으면 null(밖에서 부를 수 없음). */
export const shareBundleOf = name => SHARE_BUNDLES.find(b => Object.prototype.hasOwnProperty.call(b.tools, String(name))) || null;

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
/**
 * 밖으로 내보낼 답. level 'summary'는 검토된 요약(safe)이나 건수만, 'full'은 제목·이름까지 준다. 두 단계 모두 mask로 전화·이메일·계좌·주민번호를 가린다.
 */
export function shareAnswer({level, label = '', res = {}, safe = false, act = false, mask = x => x, max = 8000} = {}) {
  const cut = s => { const t = mask(String(s || '').split('\n').filter(l => !/라고 하면 원문을 엽니다|확인 카드를 보여 드립니다\.?$/.test(l) || /\d+건/.test(l)).join('\n')).trim(); // 화면에서만 뜻이 있는 안내는 뺀다
    return t.length > max ? `${t.slice(0, max)}\n(길어서 ${max}자까지만 보냈습니다. 기간이나 건수를 좁혀 다시 물어보세요.)` : t; };
  if (level === 'full' || act) return cut([res.text, level === 'full' ? shareCards(res.cards) : ''].filter(Boolean).join('\n'));
  if (!res.ok) return cut(shareLine(res.text).slice(0, 200));
  if (safe && typeof res.llm === 'string' && res.llm.trim()) return cut(res.llm);
  const n = res.data && Number.isFinite(res.data.count) ? res.data.count : null;
  return `${label}: ${n === null ? '조회했습니다' : n + '건'}. 자세한 내용은 보내지 않았습니다(설정이 ‘가린 요약만’).`;
}
