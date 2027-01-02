// 업무의 시작과 결과를 짝지어 세는 기록: 한 시작에 결과 한 번, 모르면 완료로 꾸미지 않기, 이름과 횟수만 남기기. 자료는 모두 지어낸 것이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createContext, runInContext} from 'node:vm';
import * as R from '../src/live/briefing.mjs';
import * as U from '../src/live/usage.mjs';
import * as T from '../src/live/todo-plan.mjs';
import {parseUsageInput, buildUsageReport, formatUsageReport} from '../scripts/lib/usage-report.mjs';

const read = f => readFileSync(new URL('../src/live/wc/' + f, import.meta.url), 'utf8');
const cut = (src, a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); assert.ok(i >= 0 && j > i, `${a} … ${b}`); return src.slice(i, j); };
const T0 = Date.parse('2026-12-10T01:00:00Z'), DAY = '2026-12-10';
const plain = x => JSON.parse(JSON.stringify(x));

/** core/usage.js 를 실제로 돌린다. 저장소는 메모리다. */
function harness() {
  const mem = new Map(), overlay = {innerHTML: ''};
  const c = createContext({
    R: {...R, ...U}, S: {settings: {}, open: false, view: ''}, HOME_ACTS: {}, VIEWS: [], VERSION: '1.0.0', CHAT_TOOLS: new Map(), mem, overlay,
    currentKey: 'U1', page: 'U1', getUserKey: () => c.page, getPrefix: () => c.currentKey + ':', full: false,
    store: {get: (k, d) => (mem.has(c.currentKey + ':' + k) ? JSON.parse(mem.get(c.currentKey + ':' + k)) : d), del: k => mem.delete(c.currentKey + ':' + k)},
    LS: {set: (k, v) => { if (c.full) throw new Error('quota'); mem.set(k, v); }},
    setInterval: () => 0, closeOverlay() {}, saveLocal() {}, toast() {}, download() {}, copyText() {}, ic: () => '', esc: R.esc || (s => String(s)), $: () => overlay,
  });
  runInContext(read('core/usage.js') + ';Object.assign(globalThis, {usageTask, usageSweep, usageViewCheck, openUsage});', c);
  c.task = (key = c.currentKey) => { const l = mem.has(key + ':usage') ? JSON.parse(mem.get(key + ':usage')) : {days: {}}; return Object.assign({}, ...Object.values(l.days).map(d => d.task || {})); };
  return c;
}

test('시작 한 번에 결과는 한 번만 적힌다', () => {
  const c = harness(), end = c.usageTask('expense');
  assert.deepEqual(c.task(), {expense: 1});
  assert.equal(end('결재 완료'), false, '정하지 않은 결과는 받지 않고 짝도 쓰지 않는다');
  assert.equal(end('done'), true);
  assert.equal(end('done'), false); assert.equal(end('fail'), false);
  assert.deepEqual(c.task(), {expense: 1, 'expense:done': 1});
});

test('겹친 업무와 같은 업무 두 번이 섞이지 않는다', () => {
  const c = harness(), a = c.usageTask('expense'), b = c.usageTask('todo'), a2 = c.usageTask('expense');
  b('fail'); a2('unsure'); a('done');
  assert.deepEqual(c.task(), {expense: 2, todo: 1, 'todo:fail': 1, 'expense:unsure': 1, 'expense:done': 1});
});

test('창이 사라지면 그만둠, 탭을 닫아 남은 것은 결과 없음', () => {
  const c = harness(); let left = '';
  const end = c.usageTask('expense', () => left);
  c.usageSweep(); assert.deepEqual(c.task(), {expense: 1});
  left = 'quit'; c.usageViewCheck(); c.usageViewCheck();
  assert.equal(end('done'), false);
  assert.deepEqual(c.task(), {expense: 1, 'expense:quit': 1});
  c.usageTask('reserve'); c.usageSweep();
  const row = U.usageSummary(c.store.get('usage')).tasks.find(t => t.id === 'reserve');
  assert.deepEqual([row.start, row.done, row.quit, row.open], [1, 0, 0, 1]);
});

test('계정이 바뀌면 누구의 기록에도 결과를 적지 않는다', () => {
  const c = harness(), end = c.usageTask('todo');
  c.currentKey = c.page = 'U2';
  assert.equal(end('done'), false);
  assert.deepEqual(c.task('U1'), {todo: 1}); assert.deepEqual(c.task('U2'), {});
  const end2 = c.usageTask('todo'); c.page = 'U3'; // 화면의 로그인만 먼저 바뀐 순간
  assert.equal(end2('done'), false);
  c.usageTask('todo'); assert.deepEqual(c.task('U2'), {todo: 1});
  c.currentKey = c.page = 'default'; c.usageTask('todo'); assert.deepEqual(c.task('default'), {});
});

test('끔·지우기·저장 실패를 따르고 본래 일을 막지 않는다', () => {
  const c = harness(); c.S.settings.usageLog = false;
  assert.equal(c.usageTask('todo')('done'), false); assert.equal(c.mem.size, 0);
  c.S.settings.usageLog = true;
  const end = c.usageTask('todo'); c.S.settings.usageLog = false; assert.equal(end('done'), false); assert.deepEqual(c.task(), {todo: 1});
  c.S.settings.usageLog = true;
  const old = c.usageTask('todo'); c.HOME_ACTS.usageClear(); c.usageTask('todo');
  assert.equal(old('done'), false, '지우기 전 시작의 결과가 새 시작에 붙지 않는다');
  assert.deepEqual(c.task(), {todo: 1});
  c.full = true; const e2 = c.usageTask('todo'); c.full = false; assert.equal(e2('done'), false); assert.deepEqual(c.task(), {todo: 1});
});

test('다른 탭에서 지운 뒤에는 앞서 시작한 업무의 결과가 새 시작에 붙지 않는다', () => {
  const c = harness(), end = c.usageTask('attendance'), key = [...c.mem.keys()].find(k => k.endsWith('usage'));
  // 다른 탭: 기록을 지우고 같은 업무를 새로 시작했다
  c.mem.set(key, JSON.stringify(U.usageTaskStart({v: 1, days: {}, since: 1}, 'attendance')));
  assert.equal(end('done'), false); assert.deepEqual(c.task(), {attendance: 1});
  assert.equal(c.usageTask('attendance')('quit'), true, '지운 뒤 시작한 업무는 짝지어진다');
  assert.equal(U.usageBump({days: {}, since: 5}, 'view', 'home').since, 5, '지운 때는 다른 기록을 적어도 남는다');
  assert.equal('since' in U.usageNormalize({days: {}, since: '예시'}), false);
});

test('메뉴를 옮기며 할 일 편집을 버려도 그만둠으로 센다', () => {
  assert.match(read('core/views.js'), /버리고 이동할까요\?'\)\) return false; if \(typeof todoTaskQuit === 'function' && typeof todoHasChanges === 'function' && todoHasChanges\(\)\) todoTaskQuit\(\); TD\.dirty = false;/);
});

test('정한 이름과 횟수만 저장한다', () => {
  const c = harness();
  for (const x of ['없는 업무', 'expense:done', 'constructor', '', null, {title: '예시'}]) assert.equal(c.usageTask(x)('done'), false);
  assert.equal(c.mem.size, 0);
  for (const {id} of U.USAGE_TASKS) c.usageTask(id)('done');
  assert.deepEqual(Object.keys(c.task()).sort(), U.USAGE_TASKS.flatMap(t => [t.id, t.id + ':done']).sort());
  assert.ok(!/[가-힣]/.test([...c.mem.values()].join('')));
  const dirty = {v: 1, days: {[DAY]: {task: {expense: 2, 'expense:done': 1, 'expense:제목': 1, 'todo:err': 1, home: 4, todo: '1'}}}};
  assert.deepEqual(U.usageNormalize(dirty).days[DAY], {task: {expense: 2, 'expense:done': 1}});
  assert.deepEqual(U.usageBump(null, 'task', 'expense', T0).days, {}, '일반 세기로는 업무를 적지 못한다');
});

test('자정을 넘긴 결과는 시작한 날에 붙고, 60일이 지난 날은 지운다', () => {
  const late = Date.parse('2026-12-10T14:59:00Z');
  let log = U.usageTaskStart(null, 'reserve', late);
  log = U.usageBump(log, 'view', 'home', late + 120000);
  log = U.usageTaskResult(log, 'reserve', 'done', late);
  assert.deepEqual(log.days, {[DAY]: {task: {reserve: 1, 'reserve:done': 1}}, '2026-12-11': {view: {home: 1}}});
  assert.equal(U.usageTaskResult(log, 'reserve', 'done', late), null, '시작보다 결과가 많아지지 않는다');
  assert.deepEqual(Object.keys(U.usageTaskStart(log, 'todo', late + 70 * 86400000).days), ['2027-02-18']);
});

test('옛 기록을 그대로 읽고 표는 0으로 보인다', () => {
  const old = {v: 1, days: {[DAY]: {view: {home: 3}, act: {tdSave: 1}}}};
  assert.deepEqual(U.usageNormalize(old), old);
  const s = U.usageSummary(old, {now: T0});
  assert.deepEqual(s.views, [['home', 3]]); assert.ok(s.tasks.every(t => t.start === 0 && t.open === 0));
  assert.deepEqual(U.usageTaskStart(old, 'todo', T0).days[DAY], {...old.days[DAY], task: {todo: 1}});
  for (const bad of [null, 'x', {}, {days: {[DAY]: {task: 'x'}}}]) assert.equal(U.usageSummary(bad, {now: T0}).tasks.length, U.USAGE_TASKS.length);
});

test('사용 기록 창과 내보내기에 업무별 결과가 표로 나온다', () => {
  const c = harness(); c.usageTask('expense')('unsure'); c.openUsage();
  for (const h of U.USAGE_TASK_HEAD) assert.ok(c.overlay.innerHTML.includes(`>${h}</th>`), h);
  assert.match(c.overlay.innerHTML, /지출결의 준비<\/th>(<td[^>]*>\d회<\/td>){6}/);
  const text = U.usageReport(c.store.get('usage'));
  assert.match(text, /\| 지출결의 준비 \| 1 \| 0 \| 1 \| 0 \| 0 \| 0 \|/);
  assert.match(text, /결재했다는 뜻이 아닙니다/);
});

test('usage:report 는 새 종류를 버리지 않고 JSON·글 모두에서 같은 표를 만든다', () => {
  let log = U.usageBump(null, 'view', 'home', T0);
  for (let i = 0; i < 3; i++) log = U.usageTaskStart(log, 'todo', T0);
  log = U.usageTaskResult(U.usageTaskResult(log, 'todo', 'done', T0), 'todo', 'fail', T0);
  const names = {views: [{id: 'home', label: '홈'}], viewParent: {}, acts: [], tools: [], aiOnly: []};
  for (const text of [JSON.stringify(log), U.usageReport(log, {now: T0, views: ['home']})]) {
    const src = parseUsageInput(text), r = buildUsageReport([src], names, {now: T0});
    assert.equal(src.dropped, 0);
    assert.deepEqual(r.tasks.find(t => t.id === 'todo'), {id: 'todo', label: '할 일 저장', start: 3, done: 1, unsure: 0, fail: 1, quit: 0, open: 1});
    assert.match(formatUsageReport(r), /\| 할 일 저장 \| 3 \| 1 \| 0 \| 1 \| 0 \| 1 \|/);
  }
  const old = parseUsageInput(U.usageReport(U.usageBump(null, 'view', 'home', T0), {now: T0, views: ['home']}).replace(/## 업무별 결과[\s\S]*?(?=## 화면)/, ''));
  assert.match(formatUsageReport(buildUsageReport([old], names, {now: T0})), /## 업무별 결과\n\n- 기록이 없습니다/);
});

// ---------- 연결한 곳 ----------

test('지출: 닫으면 그만둠, 값까지 준비했으면 미확인, 자동 작성 중에는 기다린다', () => {
  const c = harness();
  Object.assign(c, {gated: () => false, patLoad: () => ({docs: {}}), blankCard: () => ({}), expRender() {}});
  c.R.pendingPayments = () => [{id: 'p1', amount: 1000}];
  runInContext(cut(read('budget/expense.js'), '  function expOpen(', '  function expSync(') + ';globalThis.expOpen = expOpen;', c);
  c.expOpen('p1'); c.S.exp = null; c.usageSweep();
  c.expOpen('p1'); c.S.exp.ready = {}; c.S.exp = null; c.usageSweep();
  c.expOpen('p1'); const e = c.S.exp; e.ready = {}; e.running = true; c.S.exp = null; c.usageSweep();
  assert.deepEqual(c.task(), {expense: 3, 'expense:quit': 1, 'expense:unsure': 1});
  e.end('done'); e.end('fail');
  assert.deepEqual(c.task(), {expense: 3, 'expense:quit': 1, 'expense:unsure': 1, 'expense:done': 1});
});

test('지출 자동 작성: 결재 직전까지 모두 확인했을 때만 완료, 저장을 누른 직후는 미확인', () => {
  const src = read('budget/expense-entry.js');
  assert.equal(src.match(/outcome = 'done'/g).length, 1);
  assert.match(src, /ready = steps\.every\(s => s\.ok\)[^\n]*\n\s*if \(ready\) outcome = 'done';/);
  assert.match(src, /outcome = 'unsure';\n\s*btnTxt\(dlg, '확인'\)\.click\(\)/);
  assert.match(src, /finally \{[^\n]*end\(outcome\); \}/);
});

async function reserve(reply, rows) {
  const c = harness(), s = {owner: 'U1', date: '20261211', sel: '5', list: [{resSeq: '5', name: '예시 차량'}], bookings: [], rev: 0, form: {title: '예시 방문', start: '09:00', end: '10:00', desc: ''}, pform: {}};
  c.S.res = s;
  Object.assign(c, {gated: () => false, resState: () => s, resOwnerValid: o => o === c.currentKey, resSyncForm() {}, resIsPeriod: () => false, resInScope: () => true, renderMain() {}, resRender() {}, ymdDash: x => x, wdName: () => '', resDefaultTitle: () => '', logActionRecord() {}, logError() {}, resLoad: async () => { s.bookings = rows; }, $: () => null, setTimeout() {}, GW: {reserveResource: reply}});
  c.R.validateBooking = () => ({ok: true, errors: []}); c.R.resConflict = () => null;
  runInContext(cut(read('schedule/resource.js'), '  async function resBook(', '  function resGo(') + ';globalThis.resBook = resBook;', c);
  await c.resBook();
  return c.task('U1');
}
test('자원 예약: 다시 읽은 현황에 보일 때만 완료', async () => {
  const ok = async () => ({ok: true}), row = {start: '202612110900', end: '202612111000', title: '예시 방문'}, bad = code => async () => { throw Object.assign(new Error('예시'), {code}); };
  assert.deepEqual(await reserve(ok, [row]), {reserve: 1, 'reserve:done': 1});
  assert.deepEqual(await reserve(ok, []), {reserve: 1, 'reserve:unsure': 1});
  assert.deepEqual(await reserve(ok, [{...row, title: '다른 예약'}]), {reserve: 1, 'reserve:unsure': 1});
  for (const status of ['CA', 'CR', 'RJ', 'AC']) assert.deepEqual(await reserve(ok, [{...row, status}]), {reserve: 1, 'reserve:unsure': 1}, '취소·반려된 예약은 새 예약이 아니다');
  assert.deepEqual(await reserve(bad('UNKNOWN'), []), {reserve: 1, 'reserve:unsure': 1});
  assert.deepEqual(await reserve(bad('CONFLICT'), []), {reserve: 1, 'reserve:fail': 1});
});

function todoHarness(gw, list = []) {
  const c = harness();
  const rows = list.map(x => ({todoLevel: 1, loginUserTodoOwnerYn: 'Y', loginUserTodoCreateYn: 'Y', ...x}));
  Object.assign(c.R, T);
  Object.assign(c, {rows, TD: {list: rows.map(T.tdFromGw), lastLoad: 1, err: ''}, logError() {}, todoDdayMarkSeen() {}, todoGwOk: () => true, GW: gw(rows),
    todoLoad: async () => { if (c.readFail) { c.TD.err = 'x'; return undefined; } c.TD.list = rows.map(T.tdFromGw); return true; }});
  const src = read('todo/todo.js');
  runInContext(cut(src, '  const todoFind = ', '  // 날짜 칸은') + cut(src, '  // 사용 기록(할 일 저장)', '  async function todoToggle(') + ';Object.assign(globalThis, {todoCreate, todoSave, todoTaskQuit});', c);
  return c;
}
const row = {todoSeq: 'td1', todoName: '예시 할 일', startDate: '20261210', endDate: '20261210', contents: '', importDegree: '0', dDayYn: 'Y'};
const makes = change => rows => ({todoCreate: async x => { rows.push({...row, todoLevel: 1, todoName: x.title, startDate: x.start || x.due, endDate: x.due, contents: x.contents, dDayYn: x.dday && x.due ? 'Y' : 'N', ...change}); return {ok: true, id: 'td1'}; }});

test('할 일 만들기: 다시 읽은 값이 같을 때만 완료', async () => {
  const input = {title: '예시 할 일', due: '2026-12-10', memo: '예시 메모'};
  let c = todoHarness(makes({})); assert.equal((await c.todoCreate(input)).ok, true);
  assert.deepEqual(c.task(), {todo: 1, 'todo:done': 1});
  c = todoHarness(makes({endDate: '20261224'})); await c.todoCreate(input); assert.deepEqual(c.task(), {todo: 1, 'todo:unsure': 1});
  c = todoHarness(makes({})); c.readFail = true; await c.todoCreate(input); assert.deepEqual(c.task(), {todo: 1, 'todo:unsure': 1});
  const err = code => () => ({todoCreate: async () => { throw Object.assign(new Error('예시'), {code}); }});
  c = todoHarness(err('UNKNOWN')); await c.todoCreate(input); assert.deepEqual(c.task(), {todo: 1, 'todo:unsure': 1});
  c = todoHarness(err('API_ERROR')); await c.todoCreate(input); assert.deepEqual(c.task(), {todo: 1, 'todo:fail': 1});
  c = todoHarness(makes({})); assert.equal((await c.todoCreate({...input, memo: '가'.repeat(2000)})).ok, false);
  assert.deepEqual(c.task(), {}, '입력 안내는 세지 않는다');
});

test('할 일 고치기: 바뀐 칸을 다시 읽어 확인하고, 바뀐 것이 없으면 세지 않는다', async () => {
  const gw = apply => rows => ({todoUpdate: async (id, p) => { if (apply) Object.assign(rows[0], {todoName: p.title}); }, todoSetImportance: async (id, v) => { rows[0].importDegree = v; }});
  let c = todoHarness(gw(true), [row]);
  await c.todoSave('td1', {title: '예시 할 일'}); assert.deepEqual(c.task(), {});
  await c.todoSave('td1', {title: '고친 예시'}); await c.todoSave('td1', {importance: '1'});
  assert.deepEqual(c.task(), {todo: 2, 'todo:done': 2});
  c = todoHarness(gw(false), [row]); await c.todoSave('td1', {title: '고친 예시'});
  assert.deepEqual(c.task(), {todo: 1, 'todo:unsure': 1});
  c.todoTaskQuit(); c.TD.saveTried = true; c.todoTaskQuit();
  assert.deepEqual(c.task(), {todo: 2, 'todo:unsure': 1, 'todo:quit': 1}, '실패한 저장을 버린 것은 다시 세지 않는다');
});

test('근태: 결재창까지 확인했을 때만 완료, 시도 뒤 불확실하면 미확인, 시도 전이면 실패, 취소는 그만둠', () => {
  const ui = readFileSync(new URL('../src/live/wc/attendance/request-ui.js', import.meta.url), 'utf8');
  const src = ui.split('\n').find(l => l.startsWith('  function attOutcome'));
  const f = new Function(src + '; return attOutcome;')();
  assert.equal(f({status: 'success', submitAttempted: true}), 'done');
  assert.equal(f({status: 'partial', submitAttempted: true}), 'unsure');
  assert.equal(f({status: 'partial', submitAttempted: false}), 'fail');
  assert.equal(f({status: 'failed', submitAttempted: false}), 'fail');
  assert.equal(f({status: 'cancelled', submitAttempted: false}), 'quit');
  assert.equal(f(undefined), 'unsure'); assert.equal(f({status: 'failed'}), 'unsure');
  const req = readFileSync(new URL('../src/live/wc/attendance/request.js', import.meta.url), 'utf8');
  assert.match(req, /usageTask\('attendance'\)[^\n]*if \(!spec\) \{ end\('quit'\);[^\n}]* return; \}/);
});
