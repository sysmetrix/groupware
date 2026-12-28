import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {workHoursMonth, workHoursNormalWhy} from '../src/live/work-hours.mjs';
import {homeLeaveGap, homeBudgetCards} from '../src/live/home-model.mjs';
import * as CU from '../src/live/card-usage.mjs';
import * as T from '../src/live/todo-plan.mjs';
// v1.207 핵심 메뉴 점검에서 찾은 '틀린 숫자·빈 화면'이 다시 생기지 않게 한다. 자료는 지어낸 것이다.
const read = p => readFileSync(new URL('../src/live/' + p, import.meta.url), 'utf8');
const NOW = new Date('2026-12-22T03:00:00Z');

const week = apps => workHoursMonth({month: '202612', today: '20261222', holidays: [{date: '20261225', title: '성탄절'}], infosOf: d => apps[d] || []}).weeks.find(w => w.range.startsWith('12/21'));
test('30분 외출은 하루가 아니라 0.5시간만 뺀다', () => {
  const w = week({20261222: [{item: '외출', time: '09:00~09:30'}]}), d = w.days.find(x => x.date === '20261222');
  assert.equal(d.normal, 7.5); assert.equal(w.normal, 31.5); assert.equal(w.total, 31.5);
  assert.match(workHoursNormalWhy(w), /외출 09:00~09:30 −0\.5시간/);
});
test('짧은 외출이 여러 번이어도 반올림이 쌓이지 않는다', () => {
  const a = {item: '외출', time: '09:00~09:01'}, w = workHoursMonth({month: '202612', today: '20261231', infosOf: d => (['20261207', '20261208', '20261209'].includes(d) ? [a] : [])}).weeks.find(x => x.range.startsWith('12/7'));
  assert.equal(w.normal, 39.95); assert.equal(w.total, 39.95);
});
test('휴가 시간은 분 단위로 빼고 점심시간은 빼지 않는다', () => {
  const n = time => week({20261222: [{item: '보상휴가', time}]}).days.find(x => x.date === '20261222').normal;
  assert.equal(n('09:00~10:30'), 6.5); assert.equal(n('11:45~13:15'), 7.5); assert.equal(n('09:00~18:00'), 0); assert.equal(n(''), 0, '시각이 없으면 종일');
  assert.equal(n('12:00~13:00'), 8, '점심시간만이면 빠지는 시간이 없다');
});
test('내일 이후 예정 시간을 합계와 따로 알려 준다', () => {
  const r = workHoursMonth({month: '202612', today: '20261222', holidays: [{date: '20261225', title: '성탄절'}], infosOf: () => []});
  const sum = r.weeks.flatMap(w => w.days).filter(d => d.date > '20261222').reduce((s, d) => s + d.total, 0);
  assert.equal(r.ahead, sum); assert.ok(r.ahead > 0); assert.equal(r.weeks[0].ahead, 0);
});

test('연차 원장과 월별 합계의 차이를 날짜 없는 내역으로 설명한다', () => {
  const lv = {year: '2026', used: 5, usedCount: 3, history: [{start: '20260303', days: 2, title: 'a'}, {start: '20260404', days: 1.25}, {start: '', days: 1.75, title: '엑셀업로드'}]};
  assert.deepEqual(homeLeaveGap(lv), {gap: 1.75, undated: {days: 1.75, count: 1, titles: ['엑셀업로드']}, other: 0, partial: false});
  assert.equal(homeLeaveGap({...lv, used: 6}).other, 1, '내역에 없는 사용분은 따로');
  assert.equal(homeLeaveGap({...lv, used: 3.25, history: lv.history.slice(0, 2)}), null, '같으면 말하지 않는다');
  assert.equal(homeLeaveGap({...lv, history: null}), null, '읽지 못했으면 짐작하지 않는다');
});
test('휴가 내역 조회 실패는 0건이 아니라 null로 남긴다', () => {
  const col = read('collector.browser.js');
  assert.match(col, /Array\.isArray\(d\) \? d : null\)\)\.catch\(\(\) => null\)/);
  assert.match(col, /history: usesRaw === null \? null :/);
  assert.match(read('wc/attendance/attendance.js'), /lv\.history === null\) return[^\n]*조회하지 못해/);
});
test('홈 예산: 사업 전체는 첫 관이 아니라 합계, 자료가 없는 해는 조회 실패와 구분', () => {
  const c = homeBudgetCards([{project: 'A1', filter: '', total: {budget: 1000, executed: 500}, rows: [{budget: 100, executed: 100}]}, {project: 'A2', filter: 'x', year: 2027, total: null, rows: []}]);
  assert.equal(c.items[0].budget, 1000); assert.equal(c.items[1].label, '자료 없음'); assert.match(c.items[1].tip, /2027년/);
});

const card = (date, amount, approvalNo, status = 'open', place = '가게', c = '카드1') => ({date, amount, approvalNo, status, place, card: c});
test('카드: 취소 전표와 취소된 결제를 짝짓는다', () => {
  const a = card('20261210', 5000, '1'), b = card('20261210', -5000, '1'), old = card('20261130', 700, '7', 'done'), ref = card('20261205', -700, '8'), lone = card('20261211', -90, '9'), other = card('20261211', 5000, '3', 'open', '다른 곳');
  const m = CU.cduCancelMap([a, b, old, ref, lone, other]);
  assert.equal(m.get(b).pair, a); assert.equal(m.get(a).kind, 'canceled'); assert.equal(m.get(ref).pair, null, '승인번호가 다르면 확정하지 않는다'); assert.equal(m.get(ref).guess, old); assert.equal(m.has(old), false); assert.equal(m.get(lone).pair, null); assert.equal(m.has(other), false);
});
test('카드: 고른 기간 앞에 남은 결의 전 카드를 알리고 상쇄된 짝은 뺀다', () => {
  const rows = [card('20261112', 1540000, '1'), card('20261101', 300, '2'), card('20261102', -300, '2'), card('20261120', 10, '3', 'done'), card('20261205', 99, '4')];
  const o = CU.cduEarlierOpen(rows, '20261201');
  assert.equal(o.count, 1); assert.equal(o.amount, 1540000); assert.equal(o.oldest, '20261112');
});
test('지출 점검: 45일이 지난 카드도 보이고 취소된 결제는 뺀다', () => {
  const r = CU.exaReport({cards: [card('20260915', 1000, '1'), card('20261210', 5000, '2'), card('20261210', -5000, '2'), card('20251201', 7, '3')], today: '20261222'});
  assert.deepEqual(r.items.map(x => x.card.approval), ['1']); assert.match(r.items[0].why, /98일 지난 카드/);
  const src = read('wc/budget/expense-audit.js');
  assert.match(src, /조회하지 못한 자료가 있어 처리할 일이 더 있는지 확인하지 못했습니다/); assert.doesNotMatch(src, /차장님/);
});

test('할 일: 다른 해 사업은 연도를 보이고 따로 묶는다', () => {
  assert.equal(T.tdBizShort('2026년「가나 사업」', 40, NOW), '가나 사업'); assert.equal(T.tdBizShort('2027년「가나 사업」', 40, NOW), '2027년 가나 사업');
  assert.equal(T.tdBizKey('2026년「가나 사업」', NOW), T.tdBizKey('가나 사업', NOW)); assert.notEqual(T.tdBizKey('2027년「가나 사업」', NOW), T.tdBizKey('2026년「가나 사업」', NOW));
});
test("빠른 추가: 문장 가운데 'A까지'를 기한으로 읽고, 기간 표현은 건드리지 않는다", () => {
  assert.deepEqual(T.tdParseQuick('보고서 12/30까지 제출', NOW), {title: '보고서 제출', start: '', due: '2026-12-30', imp: '0'});
  assert.equal(T.tdParseQuick('12/28부터 12/30까지 교육 참석', NOW).due, '');
  assert.equal(T.tdParseQuick('12/30 회의 준비', NOW).due, '', "'까지'가 없으면 제목으로 둔다");
});

function boardCtx(now = {y: 2026, m: 12, d: 22}, day = '2026-12-22') {
  const mem = {};
  const c = {S: {plan: {}, todos: [], a: {actions: []}}, R: {kstNow: () => now, dday: d => Math.round((Date.parse(d) - Date.parse(day)) / 86400000)}, today: () => day, store: {get: (k, f) => mem[k] ?? f, set: (k, v) => { mem[k] = v; return true; }}, saveLocal: () => true, mem};
  vm.createContext(c);
  vm.runInContext("let addTodoFromInput, HOME_ACTS = {};\n" + read('wc/todo/board.js') + '\nthis.api = {parseDue, planOf, planMark, planForget, bucketOfTodo};', c);
  return c;
}
test("보드: 연도 없는 날짜가 두 달 넘게 지났으면 내년으로 본다", () => {
  const {api} = boardCtx();
  assert.equal(api.parseDue('1/11'), '2027-01-11'); assert.equal(api.parseDue('12/30'), '2026-12-30'); assert.equal(api.parseDue('12/1'), '2026-12-01'); assert.equal(api.parseDue('2026-01-11'), '2026-01-11');
});
test('보드: 옮겨 둔 칸은 날이 지나면 따라 바뀌고, 기한을 고치면 풀린다', () => {
  const c = boardCtx(), {api, S} = c;
  S.plan['todo:1'] = 'tomorrow'; c.mem.planAt = {'todo:1': '2026-12-21'}; assert.equal(api.planOf('todo:1'), 'today', '어제의 내일은 오늘');
  c.mem.planAt = {'todo:1': '2026-12-18'}; assert.equal(api.planOf('todo:1'), '');
  S.plan['todo:1'] = 'week'; c.mem.planAt = {'todo:1': '2026-12-21'}; assert.equal(api.planOf('todo:1'), 'week'); c.mem.planAt = {'todo:1': '2026-12-18'}; assert.equal(api.planOf('todo:1'), '', '지난주의 이번 주는 풀린다');
  S.plan['todo:1'] = 'later'; assert.equal(api.planOf('todo:1'), 'later', "'나중에'는 날짜와 무관");
  api.planMark('todo:1'); assert.equal(c.mem.planAt['todo:1'], '2026-12-22'); api.planForget('todo:1'); assert.equal(S.plan['todo:1'], undefined);
});
test('할 일: 쓰던 글이 있으면 자동 새로 고침가 화면을 다시 그리지 않는다', () => {
  const src = read('wc/todo/todo.js'), part = src.slice(src.indexOf('  function todoDraftTyped()'), src.indexOf('  // force: 쓰기 직후처럼'));
  const calls = [], vals = {'#tdQuick': {value: '쓰는 중'}};
  const c = {S: {view: 'mytodo'}, TD: {}, $: s => vals[s], renderMain: () => calls.push('main'), todoRefreshList: () => calls.push('list'), boardRefresh: () => calls.push('board'), logError: e => { throw new Error(e); }};
  vm.createContext(c); vm.runInContext(part + '\nthis.run = todoRerender;', c);
  c.run(); vals['#tdQuick'].value = ''; c.run(); c.S.view = 'board'; vals['#tdTitle'] = {value: '글'}; c.run(); vals['#tdTitle'].value = ' '; c.run();
  assert.deepEqual(calls, ['list', 'main', 'board', 'main']);
  assert.match(read('wc/core/views.js'), /todoDraftKeep\(\)[\s\S]*el\.innerHTML = fn\(\);[\s\S]*todoDraftPut\(draft\)/, '전체를 다시 그릴 때도 쓰던 글을 옮긴다');
});
test('D-day를 끄면 저장 뒤 자동 켜기보다 먼저 기록한다', () => {
  const src = read('wc/todo/todo.js');
  const save = src.slice(src.indexOf('  async function todoSave('), src.indexOf('  async function todoToggle('));
  assert.ok(save.indexOf('todoDdayMarkSeen(id') > 0 && save.indexOf('todoDdayMarkSeen(id') < save.indexOf('await GW.todoUpdate(id, patch'));
  const create = src.slice(src.indexOf('  async function todoCreate('), src.indexOf('  async function todoSave('));
  assert.ok(create.indexOf('todoDdayMarkSeen(r.id') < create.indexOf('await todoLoad({force: true});'));
});

function monthCtx(range) {
  const c = {S: {view: 'calendar', raw: {data: {schedule: {events: [{id: '1', title: '가까운 회의', start: '202612231000', end: '202612231100'}], holidays: []}}}}, GW: {scheduleRange: range}, currentKey: 'u', R: {workHoursKrHolidays: () => [{date: '20270207', title: '설날'}]}, renderMain() { c.n = (c.n || 0) + 1; }, logError() {}, esc: String, allowed: () => false, Date};
  vm.createContext(c); vm.runInContext(read('wc/schedule/calendar-month.js') + '\nthis.api = {calSchedEnsure, calSchedKnown, calSchedData, calEventDays, calStatusHtml};', c); return c;
}
test('달력: 보는 달 전체를 읽고, 읽기 전에는 없음이라고 하지 않는다', async () => {
  const asked = [];
  const c = monthCtx(async q => { asked.push({...q}); return {events: [{id: '9', title: '행사', start: '202702101000', end: '202702101100'}], holidays: [{date: '20270208', title: '재단 휴일'}]}; });
  const slot = c.api.calSchedEnsure('202702');
  assert.equal(c.api.calSchedKnown('202702'), false); assert.match(c.api.calStatusHtml('202702', slot), /조회 중/);
  assert.deepEqual([...c.api.calSchedData('202702').holidays.map(h => h.title)], ['설날'], '읽기 전에도 법정 공휴일은 보인다');
  await new Promise(r => setTimeout(r, 5));
  assert.deepEqual(asked, [{from: '20270201', to: '20270228'}]); assert.equal(c.api.calSchedKnown('202702'), true); assert.equal(c.n, 1);
  const d = c.api.calSchedData('202702'); assert.deepEqual([...d.events.map(e => e.id)], ['9', '1']); assert.deepEqual([...d.holidays.map(h => h.title)], ['재단 휴일']);
});
test('달력: 달 전체를 읽은 뒤에는 처음 수집본의 옛 일정을 되살리지 않는다', async () => {
  const c = monthCtx(async () => ({events: [], holidays: [], holidaysOk: false})); c.api.calSchedEnsure('202612');
  assert.equal(c.api.calSchedData('202612').events.length, 1); await new Promise(r => setTimeout(r, 5));
  assert.equal(c.api.calSchedData('202612').events.length, 0, '그새 지운 일정'); assert.match(c.api.calStatusHtml('202612', c.api.calSchedEnsure('202612')), /재단 휴일 목록을 조회하지 못해/);
  assert.deepEqual([...c.api.calSchedData('202612').holidays.map(h => h.title)], ['설날'], '휴일을 못 읽으면 법정 공휴일로 채운다');
});
test('달력: 조회 실패는 빈 달이 아니라 다시 조회 안내로 보인다', async () => {
  const c = monthCtx(async () => { throw new Error('끊김'); }), slot = c.api.calSchedEnsure('202702');
  await new Promise(r => setTimeout(r, 5));
  assert.equal(c.api.calSchedKnown('202702'), false); assert.match(c.api.calStatusHtml('202702', slot), /조회하지 못했습니다[\s\S]*calSchedReload/);
});
function googleCtx(answers) {
  const asked = [], c = monthCtx(async () => ({events: [], holidays: []}));
  Object.assign(c, {allowed: () => true, gsyncHasBridge: () => true, gsyncCfg: () => ({email: 'a@b.kr'}), gsyncScope: x => x.email, gsyncCals: () => [], GSYNC_ERR: {'account-unknown': '계정 확인 못 함', failed: '실패'}, gsyncAcctMsg: () => '다른 계정', ymd8: d => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`});
  c.R.gsyncNormalizeExisting = ({days}) => ({at: 1, records: Object.entries(days).filter(([, v]) => v).flatMap(([date, v]) => v.map(title => ({date, title, cal: '개인', from: '', to: ''}))), unknownDates: Object.keys(days).filter(k => !days[k])});
  c.gsyncRead = async (dates, careful) => { asked.push([dates.length, careful]); return answers.shift(); };
  vm.runInContext('CAL_G.owner = calGoogleOwner(); CAL_G.on = true; this.load = calGoogleLoad; this.g = CAL_G; this.items = calGoogleItems;', c);
  return {c, asked};
}
test('구글 겹쳐 보기: 못 읽은 날만 다시 읽고, 계정 표시가 늦은 날이 있어도 확인한 계정이면 보인다', async () => {
  const days = Object.fromEntries(Array.from({length: 28}, (_, i) => ['202702' + String(i + 1).padStart(2, '0'), i === 3 ? null : i === 0 ? ['약속'] : []]));
  const {c, asked} = googleCtx([{ok: true, days, account: 'a@b.kr', accountVerified: false}, {ok: true, days: {'20270204': ['회의']}, account: 'a@b.kr', accountVerified: true}]);
  await c.load('202702');
  assert.deepEqual(asked, [[28, false], [1, true]]); assert.equal(c.g.err, ''); assert.deepEqual([...c.items('202702').map(x => x.title)], ['약속', '회의']); assert.equal(c.g.busy, null);
});
test('구글 겹쳐 보기: 계정을 전혀 확인하지 못했거나 다른 계정이면 보이지 않는다', async () => {
  const a = googleCtx([{ok: true, days: {}, account: ''}, {ok: true, days: {}, account: ''}]); await a.c.load('202702'); assert.match(a.c.g.err, /확인 못 함/); assert.equal(a.c.items('202702').length, 0);
  const b = googleCtx([{ok: false, error: 'account', account: 'x@y.kr'}]); await b.c.load('202702'); assert.equal(b.c.g.err, '다른 계정');
});
test('일정 등록 창: 기본 시간이 자정을 넘어 두 줄로 나와도 일시 줄을 알아본다', () => {
  const re = new RegExp(read('wc/chat/precise.js').match(/\.find\(e => \/(\^\\d\{4\}.*?\$)\/\.test/)[1]);
  assert.ok(re.test('2026.11.21 (토) 05:00 ~ 06:00')); assert.ok(re.test('2026.12.22 (화) 23:30 ~\n                    2026.12.23 (수) 00:30')); assert.ok(!re.test('2026.12.22 (화) 종일'));
});
test('달력: 여러 날 일정은 걸친 날마다 싣고, 자정에 끝나면 그 전날까지다', () => {
  const {api} = monthCtx(async () => ({events: [], holidays: []}));
  const days = (start, end, allDay) => [...api.calEventDays({start, end, allDay})];
  assert.deepEqual(days('202612300900', '202701011800', false), ['2026-12-30', '2026-12-31', '2027-01-01']);
  assert.deepEqual(days('202612300900', '202612310000', false), ['2026-12-30']); assert.deepEqual(days('202612300000', '202612310000', true), ['2026-12-30', '2026-12-31']);
  assert.deepEqual(days('202612300900', '', false), ['2026-12-30']); assert.deepEqual(days('', '', false), []);
});

test('근태 신청: 상신 확인에 실패하면 상신되지 않았다고 단정하지 않는다', async () => {
  const src = read('wc/attendance/request-ui.js'), fn = src.slice(src.indexOf('  async function attWatchApprovalPopup('));
  const run = async (submittedRange, known, title = '(12-30)연차(홍길동)') => {
    const out = [], c = {attPopupPostState: () => 'closed', wait: async () => {}, GW: {submittedRange}, ATT_FORM: {}, toast: x => out.push(x), refresh() {}, setTimeout: () => 0, Date, Set};
    vm.createContext(c); vm.runInContext(fn + '\nthis.run = attWatchApprovalPopup;', c); await c.run({}, {}, {type: 'leave', title}, known && new Set(known)); return out[0];
  };
  assert.match(await run(async () => { throw new Error('x'); }, ['1']), /확인하지 못했습니다[\s\S]*두 번 상신되지 않도록/);
  assert.match(await run(async () => ({docs: [{docId: '1', title: '예전'}]}), ['1']), /찾지 못했습니다/);
  assert.match(await run(async () => ({docs: [{docId: '2', title: '다른 문서'}]}), ['1']), /이 신청이 맞는지/);
  assert.match(await run(async () => ({docs: [{docId: '2', title: '다른 문서'}]}), null), /찾지 못했습니다/, '상신 전 목록을 못 읽었으면 제목이 다른 문서를 새 문서로 보지 않는다');
  assert.match(await run(async () => ({docs: [{docId: '2', title: '(12-30)연차(홍길동)'}]}), ['1']), /상신된 문서를 확인했습니다/);
  assert.match(await run(async () => ({docs: [{docId: '2', title: '(12-30)연차(홍길동)'}]}), null), /같은 제목의 상신 문서[\s\S]*방금 상신한 것인지/, '상신 전 목록을 못 읽었으면 단정하지 않는다');
});
test('근태 신청: 휴가는 사유 없이 진행하고 시간외·근무일대체는 신청 전에 사유를 묻는다', () => {
  const src = read('wc/attendance/request.js');
  assert.match(src, /step\('비고\(사유\)', true, '비워 둠\(선택 항목\)', 1\);\s+if \(Number\.isFinite\(spec\.deduction\)\)/);
  assert.match(src, /st\.type !== 'leave' && st\.type !== 'trip' && !String\(st\.reason \|\| ''\)\.trim\(\)/);
});
