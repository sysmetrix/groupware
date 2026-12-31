// GW 비서 · 사용 기록(순수 로직). 어떤 화면·버튼·비서 도구를 며칠에 몇 번 썼는지, 핵심 업무가 끝났는지만 센다.
// 적는 것은 코드에 정해진 이름(화면 id, data-act 이름, 도구 이름, 업무와 결과 이름)과 횟수뿐이다. 제목·본문·사람 이름·검색어·질문 내용은 적지 않는다.
// 이 브라우저에만 남고 어디로도 보내지 않는다. 사용자가 직접 내보내거나 지울 수 있다.
// briefing.mjs 뒤에 이어 붙는다: import 금지, DOM·localStorage 접근 금지, 최상위 비공개 이름은 us 접두.

export const USAGE_KEEP_DAYS = 60;
export const USAGE_KINDS = ['view', 'act', 'tool', 'toolAi', 'task', 'step'];
/** 시작과 결과를 짝지어 세는 업무. 여기 있는 이름만 적는다. 기록 모양은 task: {expense: 시작 횟수, 'expense:done': 결과 횟수}. */
export const USAGE_TASKS = [
  {id: 'approval', label: '결재 처리'},
  {id: 'result', label: '결과보고 기안'},
  {id: 'budget', label: '예산 집행내역 조회'},
  {id: 'attendance', label: '근태 신청 준비'},
  {id: 'expense', label: '지출결의 준비'},
  {id: 'reserve', label: '자원 예약'},
  {id: 'todo', label: '할 일 저장'},
];
/** 근태 신청을 그만두기 직전에 만진 칸(step). 적은 값은 남기지 않는다. */
export const USAGE_STEPS = [['attNone', '열기만 함'], ['attType', '종류'], ['attDate', '날짜·시간'], ['attDetail', '방문처·사유'], ['attBinder', '기록물철'], ['attTitle', '제목'], ['attSubmit', '입력 확인 안내가 나온 뒤']];
/** done 다시 읽어 확인함 · unsure 확인하지 못함 · fail 하지 못함 · quit 사용자가 그만둠 */
export const USAGE_RESULTS = ['done', 'unsure', 'fail', 'quit'];
const US_TASK_KEYS = new Set(USAGE_TASKS.flatMap(t => [t.id, ...USAGE_RESULTS.map(r => t.id + ':' + r)]));
const US_KEY_RE = /^[A-Za-z][A-Za-z0-9_]{0,39}(?::err)?$/;
const US_DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const US_MAX_KEYS_PER_DAY = 400;

/** 한국 시간 기준 날짜(YYYY-MM-DD). */
import {kstNow} from './briefing.mjs';
import {compareVersions} from './governance-model.mjs';
export function usageDay(now = Date.now()) { return kstNow(new Date(Number(now))).date; }

/** 지난 분을 짧은 말로: 12분 전, 2시간 전. */
export const agoText = min => { const m = Math.max(0, Math.floor(Number(min) || 0)); return m < 60 ? `${m}분 전` : `${Math.floor(m / 60)}시간 전`; };
/** 도움말 단추를 머리줄에 두는 날수(처음 쓴 날부터). */
export const HELP_DAYS = 14;
/** 처음 쓴 때. 이미 쓰던 사람은 사용 기록의 가장 이른 날로 본다. 기록이 없으면 지금이다. */
export function firstUseAt(log, now = Date.now()) {
  const day = Object.keys(usageNormalize(log).days).sort()[0], at = day ? Date.parse(day + 'T00:00:00+09:00') : NaN;
  return Number.isFinite(at) && at < now ? at : now;
}
/** 처음 쓴 때를 아직 모르면 보인다. */
export const helpButtonOn = (firstUse, now = Date.now()) => !(Number(firstUse) > 0) || now - Number(firstUse) < HELP_DAYS * 86400000;

/** 빠른 작업에서 누른 것을 센다: {이름: {n: 횟수, at: 마지막}}. 오래 쓰면 모두 절반으로 줄여 요즘 쓰는 것이 앞선다. */
export function quickBump(use, id, now = Date.now()) {
  const out = {};
  for (const [k, x] of Object.entries(use && typeof use === 'object' ? use : {})) if (x && x.n > 0) out[k] = {n: x.n, at: Number(x.at) || 0};
  out[id] = {n: ((Object.hasOwn(out, id) && out[id].n) || 0) + 1, at: now};
  if (out[id].n > 40) for (const k of Object.keys(out)) out[k].n = Math.floor(out[k].n / 2) || 1;
  return out;
}
/** 두 번 넘게 쓴 것 가운데 많이 쓴 순서(같으면 최근 것). ids 는 지금 메뉴에 있는 이름이다. */
export function quickTop(use, ids, max = 3) {
  const n = id => (use && Object.hasOwn(use, id) && use[id]) || {n: 0, at: 0};
  return [...new Set(ids)].filter(id => n(id).n >= 2).sort((a, b) => n(b).n - n(a).n || n(b).at - n(a).at).slice(0, max);
}
/** 최근 검색어: 새것이 앞, 같은 말은 하나만. */
export const recentAdd = (list, q, max = 5) => [q, ...(Array.isArray(list) ? list : []).filter(x => x !== q)].slice(0, max);

/** 새 판을 처음 열 때 업데이트 내역 창을 띄울지. 하루에 여러 판이 나와도 창은 하루 한 번이고, 미룬 판은 다음 날 함께 보인다.
 *  돌려주는 값: show 창을 띄움, seen 본 것으로 적음, from 이 판 다음부터가 새것. 처음 쓰거나 이전 판으로 돌아왔으면 창 없이 적기만 한다. */
export function changelogPlan(st, version, day) {
  const seen = (st && st.seenVersion) || '', cmp = seen ? compareVersions(seen, version) : 1;
  if (cmp === 0) return {show: false, seen: false, from: ''};
  if (cmp > 0) return {show: false, seen: true, from: ''};
  return st.newsDay === day ? {show: false, seen: false, from: seen} : {show: true, seen: true, from: seen};
}

/** 시작 시간. 준비는 코드 실행부터, 첫 화면·첫 자료는 처음 연 순간부터 잰 ms. 기록 모양은 start: {ready: [{at, ms}], …}, 조회 속도(perf*)와 같은 틀을 쓴다. */
export const USAGE_STARTS = [{id: 'ready', label: '준비'}, {id: 'open', label: '첫 화면'}, {id: 'data', label: '첫 자료'}];
export const USAGE_START_MIN = 5;
const usStartOk = x => !!x && Number.isFinite(x.at) && x.at > 0 && Number.isFinite(x.ms) && x.ms >= 0 && x.ms <= 600000;

/** 저장된 값이 깨졌거나 예전 모양이어도 쓸 수 있는 모양으로 고친다. 이름 규칙에 안 맞는 키는 버린다. */
export function usageNormalize(log) {
  const out = {v: 1, days: {}};
  const days = log && typeof log === 'object' && log.days && typeof log.days === 'object' ? log.days : {};
  for (const [day, kinds] of Object.entries(days)) {
    if (!US_DAY_RE.test(day) || !kinds || typeof kinds !== 'object') continue;
    const d = {};
    for (const kind of USAGE_KINDS) {
      const src = kinds[kind];
      if (!src || typeof src !== 'object') continue;
      for (const [k, n] of Object.entries(src)) {
        if (!(kind === 'task' ? US_TASK_KEYS.has(k) : US_KEY_RE.test(k)) || !Number.isFinite(n) || n < 1) continue;
        (d[kind] ||= {})[k] = Math.min(Math.floor(n), 1e6);
      }
    }
    if (Object.keys(d).length) out.days[day] = d;
  }
  for (const {id} of USAGE_STARTS) {
    const l = log && log.start && Array.isArray(log.start[id]) ? log.start[id].filter(usStartOk).slice(-PERF_KEEP) : [];
    if (l.length) (out.start ||= {})[id] = l.map(x => ({at: x.at, ms: Math.round(x.ms)}));
  }
  if (Number.isFinite(log && log.since) && log.since > 0) out.since = log.since; // 지운 때. 시작할 때와 다르면 그 사이 지운 것이다(core/usage.js usageFinish)
  return out;
}

// 오래된 날은 지운다(받은 기록을 고친다)
function usPrune(cur, now) {
  const cut = usageDay(Number(now) - USAGE_KEEP_DAYS * 86400000);
  for (const k of Object.keys(cur.days)) if (k < cut) delete cur.days[k];
  for (const k of Object.keys(cur.start || {})) cur.start[k] = cur.start[k].filter(x => usageDay(x.at) >= cut);
  return cur;
}
const usResultSum = (o, id) => USAGE_RESULTS.reduce((a, r) => a + (o[id + ':' + r] || 0), 0);

/** 업무 시작 한 번을 더한 새 기록. 정해 둔 이름이 아니면 null. */
export function usageTaskStart(log, id, now = Date.now()) {
  if (!USAGE_TASKS.some(t => t.id === id)) return null;
  const cur = usageNormalize(log);
  const d = (cur.days[usageDay(now)] ||= {}).task ||= {};
  d[id] = (d[id] || 0) + 1;
  return usPrune(cur, now);
}
/** 업무 결과 한 번을 더한 새 기록. 자정을 넘겨도 짝이 맞게 시작한 날에 적는다. 짝이 될 시작이 없으면(지웠거나 이미 다 짝지음) null. */
export function usageTaskResult(log, id, result, startedAt) {
  if (!USAGE_TASKS.some(t => t.id === id) || !USAGE_RESULTS.includes(result)) return null;
  const cur = usageNormalize(log), d = cur.days[usageDay(startedAt)]?.task;
  if (!d || !(d[id] > usResultSum(d, id))) return null;
  const key = id + ':' + result;
  d[key] = (d[key] || 0) + 1;
  return cur;
}
/** 업무별 표에 쓰는 줄. o 는 task 횟수 합계. open 은 결과가 남지 않은 시작(하는 중이거나 탭을 닫음)이다. */
export function usageTaskRows(o = {}) {
  return USAGE_TASKS.map(t => ({id: t.id, label: t.label, start: o[t.id] || 0, ...Object.fromEntries(USAGE_RESULTS.map(r => [r, o[t.id + ':' + r] || 0])), open: Math.max(0, (o[t.id] || 0) - usResultSum(o, t.id))}));
}
export const USAGE_TASK_HEAD = ['업무', '시작', '완료 확인', '미확인', '실패', '그만둠', '결과 없음'];
export const usageTaskCells = r => [r.label, r.start, r.done, r.unsure, r.fail, r.quit, r.open];
export const USAGE_TASK_NOTE = '‘완료 확인’은 결과를 다시 읽어 맞은 것만 셉니다. 결재 처리는 처리 창에 연 문서가 결재 대기 목록에서 빠진 것, 결과보고는 임시저장까지 확인한 것입니다. 근태 신청과 지출결의는 준비까지만 세며, 결재했다는 뜻이 아닙니다. ‘결과 없음’은 아직 하는 중이거나 탭을 닫아 결과를 모르는 것입니다.';

/** 시작 시간 하나를 더한 새 기록. 음수·숫자 아님·10분 초과·모르는 이름이면 null. */
export function usageStartAdd(log, id, ms, now = Date.now()) {
  const x = {at: Number(now), ms};
  if (!USAGE_STARTS.some(t => t.id === id) || !usStartOk(x)) return null;
  const cur = usageNormalize(log);
  (cur.start ||= {})[id] = perfAdd(cur.start[id], {at: x.at, ms: Math.round(ms)});
  return usPrune(cur, now);
}
/** 기간 안의 시작 시간 요약. 잰 횟수가 적으면 값을 null 로 둔다. */
export function usageStartRows(start, from = '', to = '9') {
  return USAGE_STARTS.map(({id, label}) => {
    const l = ((start && start[id]) || []).filter(x => { const d = usageDay(x.at); return d >= from && d <= to; }).sort((a, b) => a.ms - b.ms);
    const s = perfSummary(l), ok = s.n >= USAGE_START_MIN;
    return {id, label, n: s.n, median: ok ? s.median : null, p90: ok ? l[Math.ceil(s.n * 0.9) - 1].ms : null};
  });
}
const usSec = ms => ms === null ? '아직 적음' : (ms / 1000).toFixed(ms < 1000 ? 2 : 1) + '초';
export const USAGE_START_HEAD = ['구분', '보통(가운데값)', '느릴 때(90번째 백분위)', '잰 횟수'];
export const usageStartCells = r => [r.label, usSec(r.median), usSec(r.p90), r.n + '번'];
export const USAGE_START_NOTE = '‘준비’는 GW 비서 코드가 실행된 때부터 단추가 뜰 준비가 끝날 때까지입니다. 파일을 받는 시간은 빠지고, 그룹웨어 화면이 뜨기를 기다린 시간은 들어갑니다. ‘첫 화면’과 ‘첫 자료’는 GW 비서를 처음 연 순간부터 잰 값이라, 진단의 ‘조회 속도’(조회에만 걸린 시간)와 다릅니다.';

/** 한 번 썼음을 더한 새 기록을 돌려준다(원본은 건드리지 않는다). 이름 규칙에 안 맞으면 그대로 돌려준다. 업무(task)는 usageTaskStart·usageTaskResult 로만 적는다. */
export function usageBump(log, kind, key, now = Date.now()) {
  const cur = usageNormalize(log);
  if (kind === 'task' || !USAGE_KINDS.includes(kind) || !US_KEY_RE.test(String(key || ''))) return cur;
  const day = usageDay(now);
  const d = cur.days[day] ||= {};
  const bucket = d[kind] ||= {};
  const hasKey = Object.hasOwn(bucket, key);
  if (!hasKey && Object.entries(d).reduce((a, [k, b]) => a + (k === 'task' ? 0 : Object.keys(b).length), 0) >= US_MAX_KEYS_PER_DAY) return cur;
  bucket[key] = (hasKey ? bucket[key] : 0) + 1;
  return usPrune(cur, now);
}

// 자주 하는 일: 핵심 4(docs/design/principles.md '메뉴 체계')와 그 밖의 일(etc). 화면은 VIEW_PARENT 로 묶인 id, 나머지는 data-act·비서 도구 이름이다.
// 버튼은 조회·준비·저장하는 것만 센다(거르기·넘기기·닫기는 빼서 횟수가 부풀지 않게 한다).
const usWords = s => s.split(' ');
const usJourney = (id, label, view, act, tool, etc = false) => ({id, label, etc, view: usWords(view), act: usWords(act), tool: usWords(tool)});
export const USAGE_JOURNEYS = [
  usJourney('todo', '할 일', 'today mytodo board',
    'tdNew tdAdd tdSave tdSel tdToggle tdDel tdSubAdd tdSubToggle tdBulk tdKanMove tdWrap addTodo todoEdit todoDel todoFromSel todoFromExtract markDone batchTodo focusStart focusNext boardMove homeNext homeOpenToday',
    'list_tasks list_deadlines list_todos add_todo mark_task plan_priorities check_risks prepare_task_screen'),
  usJourney('calendar', '일정·예약', 'calendar gcal resource',
    'calDay calItem calReserve resSel resBook gcalNew gcalSave',
    'get_schedule prepare_schedule busy_days find_free_time find_when get_resource_status reserve_vehicle get_gcal_access get_gcal_sync'),
  usJourney('attendance', '근태·연차', 'attendance',
    'quickAtt autoFillAtt attDay goAttendanceDay csvAtt',
    'prepare_leave_request prepare_trip_request prepare_overtime_request get_leave_status check_leave_day get_work_hours get_my_attendance get_staff_status list_my_requests'),
  usJourney('budget', '예산 집행', 'budget',
    'ledger ledgerRow ledgerSearch bOpen bPick bSearch bExport bmView bmCmp csvLedger openPay payRun goodsRun expAdd expGo cduReload cduCsv etxReload etxCsv bpAdd bpImport bpConfirm',
    'get_budget search_budget budget_forecast get_unresolved_evidence'),
  usJourney('approval', '결재·메일', 'approval mail notifications bbs search docs people',
    'apOpen selDoc selMail mailToDraft autoFillMail quickDraft selectPlanForResult notificationOpen',
    'list_approvals prepare_approval_queue prepare_draft list_mail read_mail digest_mail read_doc draft_mail_reply compose_mail check_sent_reply list_sent_mail list_alerts', true),
  {id: 'chat', label: '비서에게 묻기', etc: true, view: [], act: ['chatSend', 'chatChip'], tool: ['*']},
];

/** 기간 요약: 날짜 범위, 쓴 날 수, 종류별 합계(많은 순), 자주 하는 일별 횟수, 한 번도 안 쓴 화면. */
/** 단축키를 실제로 쓰는지 보는 횟수(wc/core/timers-keys.js 가 센다). */
export const USAGE_KEY_ACTS = [['keyNum', '메뉴 번호'], ['keyGo', 'G 이동'], ['keyPal', 'Ctrl+K'], ['keyTodo', '할 일 처리 키']];
export const usageKeyLine = act => USAGE_KEY_ACTS.map(([k, label]) => `${label} ${(act && act[k]) || 0}회`).join(' · ');

export function usageSummary(log, {now = Date.now(), days = 28, views = []} = {}) {
  const cur = usageNormalize(log);
  const to = usageDay(now), from = usageDay(Number(now) - (Math.max(1, days) - 1) * 86400000);
  const sum = Object.fromEntries(USAGE_KINDS.map(k => [k, Object.create(null)]));
  let activeDays = 0;
  for (const [day, kinds] of Object.entries(cur.days)) {
    if (day < from || day > to) continue;
    activeDays++;
    for (const kind of USAGE_KINDS) for (const [k, n] of Object.entries(kinds[kind] || {})) sum[kind][k] = (sum[kind][k] || 0) + n;
  }
  const rank = o => Object.entries(o).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const total = o => Object.values(o).reduce((a, b) => a + b, 0);
  const tools = Object.assign(Object.create(null), sum.tool);
  for (const [k, n] of Object.entries(sum.toolAi)) tools[k] = (tools[k] || 0) + n;
  const okTools = Object.fromEntries(Object.entries(tools).filter(([k]) => !k.endsWith(':err')));
  const pick = (o, names) => names.includes('*') ? total(o) : names.reduce((a, n) => a + (Object.hasOwn(o, n) ? o[n] : 0), 0);
  const journeys = USAGE_JOURNEYS.map(j => ({id: j.id, label: j.label, etc: j.etc, views: pick(sum.view, j.view), acts: pick(sum.act, j.act), tools: pick(okTools, j.tool)})).map(j => ({...j, total: j.views + j.acts + j.tools}));
  const confirmOk = sum.act.chatConfirm || 0, confirmCancel = sum.act.chatCancel || 0;
  const confirmTotal = confirmOk + confirmCancel;
  const toolErrTotal = Object.entries(tools).filter(([k]) => k.endsWith(':err')).reduce((a, [, v]) => a + v, 0);
  return {
    from, to, days, activeDays,
    views: rank(sum.view), acts: rank(sum.act), keys: usageKeyLine(sum.act), tools: rank(tools),
    toolErrors: rank(Object.fromEntries(Object.entries(tools).filter(([k]) => k.endsWith(':err')))),
    chat: {local: total(sum.tool), ai: total(sum.toolAi)},
    roi: {confirmOk, confirmCancel, confirmRate: confirmTotal ? Math.round((confirmOk / confirmTotal) * 100) : null, toolErrTotal},
    journeys,
    tasks: usageTaskRows(sum.task),
    steps: USAGE_STEPS.filter(([k]) => sum.step[k]).map(([k, label]) => [label, sum.step[k]]).sort((a, b) => b[1] - a[1]),
    starts: usageStartRows(cur.start, from, to),
    unusedViews: views.filter(v => !sum.view[v]),
  };
}

/** 내보내기용 글(마크다운). 사람이 읽고 그대로 붙여 넣을 수 있는 모양. errors 는 [{at, where, msg}]. */
export function usageReport(log, {now = Date.now(), days = 28, views = [], version = '', errors = []} = {}) {
  const s = usageSummary(log, {now, days, views});
  const table = (rows, n = 15) => rows.length ? rows.slice(0, n).map(([k, v]) => `- ${k}: ${v}`).join('\n') : '- (없음)';
  const errs = (Array.isArray(errors) ? errors : []).filter(e => e && Number(e.at) >= Number(now) - days * 86400000);
  const byWhere = Object.create(null);
  for (const e of errs) { const w = String(e.where || '').replace(/[^\w가-힣 .:-]/g, '').slice(0, 40) || '(알 수 없음)'; byWhere[w] = (byWhere[w] || 0) + 1; }
  const lines = etc => s.journeys.filter(j => j.etc === etc).map(j => `- ${j.label}: ${j.total}회 (화면 ${j.views}, 버튼 ${j.acts}, 비서 도구 ${j.tools})`);
  return [
    `# GW 비서 사용 기록 ${s.from} ~ ${s.to}`,
    '',
    `버전 ${version || '(알 수 없음)'} · 쓴 날 ${s.activeDays}일 / ${s.days}일`,
    '화면·버튼·도구·업무 결과의 이름과 횟수, 시작 시간만 들어 있습니다. 제목·본문·이름·질문 내용은 없습니다.',
    '',
    '## 자주 하는 일',
    ...lines(false),
    '',
    '## 그 밖의 일',
    ...lines(true),
    '',
    '## 업무별 결과',
    `| ${USAGE_TASK_HEAD.join(' | ')} |`,
    `|${USAGE_TASK_HEAD.map(() => '---').join('|')}|`,
    ...s.tasks.map(r => `| ${usageTaskCells(r).join(' | ')} |`),
    '',
    USAGE_TASK_NOTE,
    ...(s.steps.length ? ['', `근태 신청을 그만두기 직전에 만진 칸: ${s.steps.map(([k, n]) => `${k} ${n}회`).join(', ')}`] : []),
    '',
    '## 시작 시간',
    `| ${USAGE_START_HEAD.join(' | ')} |`,
    `|${USAGE_START_HEAD.map(() => '---').join('|')}|`,
    ...s.starts.map(r => `| ${usageStartCells(r).join(' | ')} |`),
    '',
    USAGE_START_NOTE,
    '',
    '## 단축키 사용',
    s.keys,
    '',
    '## 화면',
    table(s.views),
    '',
    `## 한 번도 열지 않은 화면\n${s.unusedViews.length ? s.unusedViews.map(v => `- ${v}`).join('\n') : '- (없음)'}`,
    '',
    '## 버튼(많이 쓴 순)',
    table(s.acts, 25),
    '',
    `## 비서 도구 (규칙으로 답함 ${s.chat.local}회, AI가 고름 ${s.chat.ai}회)`,
    table(s.tools, 25),
    '',
    '## 비서 효율 지표',
    `- 확인 카드 확정: ${s.roi.confirmOk}회 · 취소: ${s.roi.confirmCancel}회${s.roi.confirmRate != null ? ` (확정률 ${s.roi.confirmRate}%)` : ''}`,
    `- 도구 실행 실패: ${s.roi.toolErrTotal}회`,
    '',
    '## 오류가 난 곳',
    table(Object.entries(byWhere).sort((a, b) => b[1] - a[1])),
    '',
  ].join('\n');
}

// ---- v1.55.0 조회 속도 기록: 읽기 전체 시간과 영역별 시간(ms)만 최근 30회 남긴다. 제목·이름·내용은 적지 않는다. ----
export const PERF_KEEP = 30;
const US_AREA_RE = /^[A-Za-z][A-Za-z0-9_]{0,29}$/;
/** 수집기가 돌려준 {durationMs, status:{영역:{ok,ms}}}에서 한 회분을 뽑는다. 숫자가 아니면 null. */
export function perfEntry(raw, now = Date.now()) {
  const total = raw && typeof raw.durationMs === 'number' ? raw.durationMs : NaN;
  if (!Number.isFinite(total) || total < 0 || total > 3600000) return null;
  const areas = [];
  const st = raw && raw.status && typeof raw.status === 'object' ? raw.status : {};
  for (const [name, s] of Object.entries(st)) {
    if (!US_AREA_RE.test(name) || !s || typeof s !== 'object') continue;
    const ms = Number(s.ms);
    if (Number.isFinite(ms) && ms >= 0 && ms <= 3600000) areas.push([name, Math.round(ms), s.ok === false ? 0 : 1]);
  }
  areas.sort((a, b) => b[1] - a[1]);
  return {at: Number(now), ms: Math.round(total), fail: areas.filter(a => !a[2]).length, top: areas.slice(0, 3).map(a => [a[0], a[1]])};
}
/** 기록에 한 회분을 더한 새 목록(최근 PERF_KEEP개). 깨진 값은 버린다. */
export function perfAdd(list, entry) {
  const ok = x => x && Number.isFinite(x.at) && Number.isFinite(x.ms) && x.ms >= 0;
  const cur = (Array.isArray(list) ? list : []).filter(ok);
  return (ok(entry) ? [...cur, entry] : cur).slice(-PERF_KEEP);
}
/** 진단용 요약: 횟수·중앙값·최대·가장 느린 영역·실패 회수. 기록이 없으면 n=0. */
export function perfSummary(list) {
  const l = (Array.isArray(list) ? list : []).filter(x => x && Number.isFinite(x.ms));
  if (!l.length) return {n: 0};
  const ms = l.map(x => x.ms).sort((a, b) => a - b), med = ms.length % 2 ? ms[(ms.length - 1) / 2] : Math.round((ms[ms.length / 2 - 1] + ms[ms.length / 2]) / 2);
  const slow = Object.create(null);
  for (const x of l) for (const [name, t] of Array.isArray(x.top) ? x.top : []) if (US_AREA_RE.test(String(name))) slow[name] = Math.max(slow[name] || 0, Number(t) || 0);
  const worst = Object.entries(slow).sort((a, b) => b[1] - a[1])[0] || null;
  return {n: l.length, median: med, max: ms[ms.length - 1], last: l[l.length - 1].ms, failRuns: l.filter(x => x.fail > 0).length, worst};
}
