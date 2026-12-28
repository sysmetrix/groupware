// 할 일 고도화: 새해에도 맞는 결과보고 짝, 다음 근무일로 미루기, 섞이지 않는 되돌리기, 홈 '유의 사항'. 이름과 문서는 모두 지어낸 것이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as B from '../src/live/briefing.mjs';
import * as T from '../src/live/todo-plan.mjs';
import {workHoursKrHolidays} from '../src/live/work-hours.mjs';

const read = f => readFileSync(new URL('../src/live/wc/' + f, import.meta.url), 'utf8');
const R = {...B, ...T, workHoursKrHolidays};
const plain = v => JSON.parse(JSON.stringify(v));
const tick = async (n = 6) => { for (let i = 0; i < n; i++) await new Promise(setImmediate); };
const cut = (src, a, b) => { const i = src.indexOf(a), j = b ? src.indexOf(b, i) : src.length; assert.ok(i >= 0 && j > i, a); return src.slice(i, j); };

const P26 = {id: '100', docNo: '예시부서-87', title: '청년 포럼 운영계획', date: '2026-01-06', body: ''};
const P27 = {id: '500', docNo: '예시부서-87', title: '청년 포럼 운영계획', date: '2027-01-06', body: ''};
const R26 = {id: '101', docNo: '예시부서-900', title: '청년 포럼 결과보고', date: '2026-03-02', refs: ['예시부서-87(2026. 1. 6., "청년 포럼 운영계획")']};

test('결과보고 짝: 번호가 같아도 해가 다르거나 계획서보다 먼저 쓴 보고는 아니다', () => {
  assert.equal(T.tdReportFits(P26, R26), true);
  assert.equal(T.tdReportFits(P27, R26), false, '새해 계획서는 지난해 보고로 끝나지 않는다');
  const late = {...R26, date: '2027-02-01'}; // 지난해 계획의 보고를 새해에 쓴 경우: 참조 날짜로 가린다
  assert.equal(T.tdReportFits(P26, late), true); assert.equal(T.tdReportFits(P27, late), false);
  assert.equal(T.tdReportFits({...P26, date: '2026-12-30'}, {...R26, date: '2027-02-01', refs: ['예시부서-87(2027. 1. 4., "x")']}), true, '연말에 써서 새해에 시행한 계획서');
  assert.equal(T.tdReportFits({docNo: '예시부서-87'}, {refs: ['예시부서-87(제목만)']}), true, '날짜를 모르면 번호로 본다');
  assert.equal(T.tdReportFits({date: '2026-01-06'}, R26), false, '번호 없는 계획서');
});

test('날짜 없는 참조: 적힌 사업 연도로 견주고, 연도도 없으면 같은 번호의 계획서가 하나일 때만 맞다', () => {
  const ref = (s, date = '2027-02-01') => ({title: '청년 포럼 결과보고', date, refs: [s]}), both = [P26, P27];
  const y26 = ref('예시부서-87(2026년 청년 포럼 운영계획)');
  assert.equal(T.tdReportFits(P26, y26, 'ref', both), true); assert.equal(T.tdReportFits(P27, y26, 'ref', both), false); assert.equal(T.tdReportFits(P27, y26), false);
  assert.equal(T.tdReportFits({...P26, title: '2027년 청년 포럼 운영계획', date: '2026-12-20'}, ref('예시부서-87(2027년 청년 포럼 운영계획)')), true, '연말에 쓴 다음 해 사업');
  const none = ref('예시부서-87(청년 포럼 운영계획)');
  assert.equal(T.tdReportFits(P26, none, 'ref', both), false); assert.equal(T.tdReportFits(P27, none, 'ref', both), false);
  assert.equal(T.tdReportFits(P27, none, 'ref', [P27]), true);
  assert.equal(T.tdReportFits(P26, ref('예시부서-87(청년 포럼 운영계획)', '2026-03-02'), 'ref', both), true, '그때는 새해 계획서가 없었다');
});

test('이름으로 짝지을 때: 먼저 쓴 보고와 제목의 연도가 다른 보고는 아니다', () => {
  assert.equal(T.tdReportFits(P27, R26, 'name'), false);
  assert.equal(T.tdReportFits({title: '2027년 청년 포럼 운영계획', date: '2026-12-20'}, {title: '2026년 청년 포럼 결과보고', date: '2026-12-28'}, 'name'), false);
  assert.equal(T.tdReportFits({title: '2026년 청년 포럼 운영계획', date: '2026-12-20'}, {title: '청년 포럼 결과보고', date: '2027-01-05'}, 'name'), true);
});

test('계획서 고르기: 지난해 같은 이름·같은 번호의 결과보고가 새해 계획서를 빼지 않는다', () => {
  const src = read('drafting/draft-engine.js'), docs = {};
  for (const d of [P26, P27, R26]) docs[d.id] = {...d, form: '일반기안문', binder: '사업철'};
  const list = vm.runInNewContext(cut(src, '  function getPendingPlansList(', '  async function openResultPlanPicker(') + ';getPendingPlansList', {R, syncPatternSession() {}, patLoad: () => ({docs})})({});
  assert.deepEqual(plain(list.map(p => [p.id, p.similarReport])), [['500', false]]);
  assert.deepEqual(plain(list.allPlans.map(p => [p.id, p.reported])), [['100', true], ['500', false]]);
  assert.equal(list.excludedCount, 1); assert.equal(list.reportDocs.length, 1);
});

test('새해: 지난해에 끝낸 같은 이름의 할 일과 별개로 새 보고서 할 일을 제안한다', () => {
  const old = {id: 'td1', title: '보고서(청년 포럼)', done: true, doneDate: '2026-03-02', meta: {ln: [{k: 'u:100', no: '예시부서-87', ti: '[계획서] 청년 포럼'}]}};
  const go = todos => T.tdReportSync({plans: [P26, P27], reports: [R26], todos, today: '2027-01-08'});
  assert.deepEqual(go([old]).create.map(x => x.planId), ['500']);
  const open = {...old, done: false, doneDate: ''}; // 아직 안 끝낸 지난해 할 일: 지난해 보고로 끝내자고 하고, 새해 것은 따로 만든다
  assert.deepEqual(go([open]).finish.map(x => x.planId), ['100']); assert.deepEqual(go([open]).create.map(x => x.planId), ['500']);
  assert.equal(go([{...open, meta: {}}]).create.length, 0, '연결이 없는 같은 이름의 열린 할 일은 그대로 이 사업의 할 일로 본다');
});

test('다른 계획서에 연결된 할 일은 그 계획서가 1년이 지나 목록에서 빠졌어도 이름만으로 새해 계획서에 짝짓지 않는다', () => {
  const rep27 = {id: '501', docNo: '예시부서-300', title: '청년 포럼 결과보고', date: '2027-03-02', refs: ['예시부서-87(2027. 1. 6., "x")']};
  const go = (ln, reports = [rep27]) => T.tdReportSync({plans: [P27], reports, todos: [{id: 'td1', title: '보고서(청년 포럼)', done: false, meta: {ln}}], today: '2027-03-10'});
  for (const ti of ['[계획서] 청년 포럼 운영계획', '청년 포럼 운영계획', '청년 포럼 운', '예시부서-87', '']) {
    const l = {k: 'u:100', no: '예시부서-87', ti};
    assert.equal(go([l]).finish.length, 0, ti); assert.deepEqual(go([l], []).create.map(x => x.planId), ['500'], ti);
  }
  assert.equal(go([{k: 'u:700', no: '예시부서-90', ti: '[품의서] 다과 구입'}]).finish.length, 1, '계획서가 아닌 문서 연결은 이름 짝을 막지 않는다');
  assert.equal(go([{k: 'u:700', no: '예시부서-90', ti: '다과 구입 품의'}]).finish.length, 1);
});

function reportSync(day, plans, todos, reports = []) {
  let n = 0;
  const c = {R, S: {lastRefresh: 1, view: 'home'}, TD: {list: todos}, HOME_ACTS: {}, currentKey: 'u1', location: {origin: 'https://gw.example'}, $: () => null, logError: (w, m) => { throw new Error(w + m); }, esc: String, ic: () => '', today: () => day,
    todoAddDays: (iso, k) => new Date(Date.parse(iso + 'T00:00:00Z') + k * 86400000).toISOString().slice(0, 10),
    getPendingPlansList: () => { n++; return {allPlans: plans, reportDocs: reports, learnedCount: 1}; }};
  vm.createContext(c); vm.runInContext(read('todo/report-sync.js') + '\nthis.compute = rpsCompute; this.now = todoReportNow; this.html = rpsHtml; this.RPS = RPS;', c);
  return {c, reads: () => n};
}
test('결과보고 찾기: 1월 1일에도 지난 365일의 계획서를 보고, 문구도 그렇게 적는다', () => {
  const {c} = reportSync('2027-01-01', [{...P26, date: '2026-12-10 09:00:00'}, {...P27, id: '7', title: '옛 행사 운영계획', date: '2025-12-20'}], []);
  assert.deepEqual(plain(c.compute().sug.create.map(x => x.planId)), ['100']);
  c.RPS.stats = {total: 1}; assert.match(c.html(), /1건을 확인했습니다\(최근 1년 기안분\)/); assert.doesNotMatch(c.html(), /올해 기안분/);
});
test('결과보고 확인 건수: 그릴 때마다가 아니라 자료나 할 일을 새로 읽었을 때만 셈한다', () => {
  const {c, reads} = reportSync('2026-12-28', [P26], [], []);
  for (let i = 0; i < 5; i++) assert.equal(c.now().create, 1);
  assert.equal(reads(), 1);
  c.S.lastRefresh = 2; c.now(); c.now(); assert.equal(reads(), 2);
  c.TD.list = []; c.now(); assert.equal(reads(), 3);
});

test('결과보고 작성: 미완료 보고서 할 일에 이 PC의 미보고 계획서 하나만 연결됐을 때', () => {
  const t = (o = {}) => ({title: '보고서(청년 포럼)', done: false, meta: {ln: [{k: 'u:100', no: '예시부서-87', ti: '[계획서] 청년 포럼'}]}, ...o});
  assert.equal(T.tdReportPlanId(t(), [P26, P27]), '100', '번호가 같은 다른 해 계획서와 섞지 않는다');
  assert.equal(T.tdReportPlanId(t(), [{...P26, reported: true}]), '');
  assert.equal(T.tdReportPlanId(t(), []), ''); assert.equal(T.tdReportPlanId(t({done: true}), [P26]), '');
  assert.equal(T.tdReportPlanId(t({title: '구매(청년 포럼)'}), [P26]), '');
  assert.equal(T.tdReportPlanId(t({meta: {ln: [...t().meta.ln, {k: 'u:300', ti: '[계획서] 다른 사업'}]}}), [P26]), '', '계획서가 둘이면 고르지 않는다');
  assert.match(read('drafting/actions.js'), /HOME_ACTS\.selectPlanForResult = /); assert.match(read('todo/editor.js'), /data-act="selectPlanForResult" data-id="\$\{esc\(rp\)\}"/);
});

test('내일로: 내일이 근무일이 아니면 날짜로 부르고, 연말·대체공휴일을 건너뛴다', () => {
  const hol = workHoursKrHolidays('20260101', '20280131');
  assert.deepEqual(T.tdLaterDay('2026-12-22', hol), {due: '2026-12-23', label: '익일로'});
  assert.deepEqual(T.tdLaterDay('2026-12-24', hol), {due: '2026-12-28', label: '12/28로'});
  assert.deepEqual(T.tdLaterDay('2026-12-31', hol), {due: '2027-01-04', label: '1/4로'});
  assert.deepEqual(T.tdLaterDay('2027-08-13', hol), {due: '2027-08-17', label: '8/17로'}); // 8/15 일요일, 8/16 대체공휴일
  assert.equal(T.tdLaterDay('2026-12-22', [...hol, {date: '20261223', title: '회사 휴일'}]).label, '12/24로');
});

test('반복 할 일의 다음 회차: 중요도 단계와 기간을 이어받는다', async () => {
  assert.equal(T.tdNextStart({start: '2026-12-28', due: '2026-12-31'}, '2027-01-29'), '2027-01-26');
  assert.equal(T.tdNextStart({start: '2026-12-31', due: '2026-12-31'}, '2027-01-29'), '');
  const made = [], rows = {};
  const c = {R, today: () => '2026-12-31', todoYmd: s => String(s || '').replace(/-/g, ''), logError() {}, Date, Math, GW: {todoUpdate: async (id, p) => { rows[id] = p.contents; }, todoDetail: async id => ({contents: rows[id]}), todoCreate: async x => { made.push(x); return {id: 'td9'}; }}};
  const spawn = vm.runInNewContext(cut(read('todo/todo.js'), '  async function todoSpawnNext(', '  let todoRepeatRunning') + ';todoSpawnNext', c);
  await spawn({id: 'td1', title: '월말 정리', start: '2026-12-29', due: '2026-12-31', imp: '3', important: true, memo: '', meta: {sid: 's', rp: {f: 'm', md: -1}}}, []);
  assert.equal(made[0].importance, '3'); assert.equal(made[0].due, '20270129'); assert.equal(made[0].start, '20270127');
});

// 되돌리기: 실제 되돌리기 조각과 완료 처리기를 함께 돌린다
function undoSetup(list, {slow = {}, view = 'mytodo'} = {}) {
  const calls = [], toasts = [];
  const c = {R, console, Date, setTimeout: () => 0, S: {undo: [], multi: new Set(), hidden: {}, snooze: {}, plan: {}, todos: [], todosGw: true, settings: {}, view, a: {actions: [], status: []}}, TD: {list}, HOME_ACTS: {}, currentKey: 'u1', store: {get: (k, d) => d, set: () => true},
    todoGwOk: () => true, todoFind: id => list.find(t => t.id === id), todoAddDays: () => '', today: () => '2026-12-24', refreshQueue() {}, render() {}, renderMain() {}, saveLocal() {}, logError() {}, esc: String, ic: () => '', $: () => null, stateOf: () => 'todo', dday: () => 0, won: String,
    GW: {todoSetDone: async (id, done) => { calls.push(['toggle', id, done]); if (slow[id]) await slow[id]; }, todoSetProgress: async (id, n) => { calls.push(['rate', id, n]); }}, todoLoad: async () => true, todoMirror() {}, todoRerender() {}, todoFail: (e, h) => h,
    todoSave: async (id, p) => { calls.push(['save', id, p.due, p.start]); return {ok: true}; }, toast: m => toasts.push(m), toastUndo: m => toasts.push(m), personalTodoIncomplete: () => false};
  vm.createContext(c);
  const h = read('todo/todo-handlers.js'), v = read('todo/todo-views.js'), t = read('todo/todo.js');
  vm.runInContext([read('todo/hide-snooze-undo.js'), cut(h, '  HOME_ACTS.tdToggle = ', '  // 삭제 확인은'), read('todo/actions.js'), cut(t, '  async function todoToggle(', '  async function todoRemove('), cut(v, '  async function todoSetRate(', '  // ---------- 칸반'), cut(v, '  const TODO_KAN = ', '  function todoKanCard('), cut(v, '  async function todoKanbanDrop(', '  // ---------- 일정표'), cut(t, '  const todoCanLater', '  function todoRow('), cut(t, '  const todoDdayText', '  const todoPeriod'), cut(v, '  function todoLaterDay(', '  HOME_ACTS.tdWrapPick'), cut(v, '  HOME_ACTS.tdWrapAll', '  HOME_ACTS.tdMigrate'), 'this.undo = undo; this.drop = todoKanbanDrop; this.doneHas = doneHas; this.wrapHtml = todoWrapHtml; afterMark = () => {}; saveLocal = () => {};'].join('\n'), c);
  return {c, calls, toasts};
}
const my = (id, o = {}) => ({id, title: id, due: '2026-12-24', start: '2026-12-24', canProgress: true, readonly: false, done: false, meta: {}, ...o});

test('두 건을 잇달아 끝내도 되돌리기가 서로 섞이지 않는다', async () => {
  let go; const {c, calls} = undoSetup([my('a'), my('b')], {slow: {a: new Promise(r => { go = r; })}});
  const pa = c.HOME_ACTS.tdToggle({dataset: {id: 'a'}}), pb = c.HOME_ACTS.tdToggle({dataset: {id: 'b'}});
  await pb; assert.equal(c.S.undo.length, 1); go(); await pa; assert.equal(c.S.undo.length, 2);
  calls.length = 0; c.undo(); await tick(); assert.deepEqual(calls, [['toggle', 'a', false]]);
  c.undo(); await tick(); assert.deepEqual(calls.at(-1), ['toggle', 'b', false]);
});

test('메일·공지에서 만든 할 일을 끝내면 그 줄도 완료되고, 한 번에 되돌린다. 결재 문서는 건드리지 않는다', async () => {
  const {c, calls} = undoSetup([my('m', {meta: {k: 'mail:INBOX:7'}}), my('d', {meta: {k: 'doc:pending:9'}}), my('n', {meta: {k: 'notice:3'}})]);
  await c.HOME_ACTS.tdToggle({dataset: {id: 'm'}});
  assert.equal(c.doneHas('mail:INBOX:7'), true); assert.equal(c.S.undo.length, 1);
  c.undo(); await tick(); assert.equal(c.doneHas('mail:INBOX:7'), false); assert.deepEqual(calls.at(-1), ['toggle', 'm', false]); assert.equal(c.S.undo.length, 0);
  c.S.multi = new Set(['td:d', 'td:n']); await c.HOME_ACTS.batchTdDone();
  assert.equal(c.doneHas('doc:pending:9'), false); assert.equal(c.doneHas('notice:3'), true); assert.equal(c.S.undo.length, 1);
});

test('반복 할 일과 칸반 이동으로 끝내도 메일 줄을 완료로 표시한다. 되돌리기는 두지 않는다', async () => {
  const {c, calls} = undoSetup([my('r', {meta: {k: 'mail:INBOX:1', rp: {f: 'wd'}}}), my('k', {meta: {k: 'mail:INBOX:2'}}), my('x', {meta: {k: 'doc:pending:9'}}), my('b', {meta: {k: 'notice:5', rp: {f: 'wd'}}})]);
  await c.HOME_ACTS.tdToggle({dataset: {id: 'r'}}); assert.equal(c.doneHas('mail:INBOX:1'), true);
  await c.drop('todo:k', 'done'); assert.equal(c.doneHas('mail:INBOX:2'), true); assert.deepEqual(calls.at(-1), ['toggle', 'k', true]);
  await c.drop('todo:x', 'done'); assert.equal(c.doneHas('doc:pending:9'), false);
  c.S.multi = new Set(['td:b']); await c.HOME_ACTS.batchTdDone(); assert.equal(c.doneHas('notice:5'), true);
  assert.equal(c.S.undo.length, 0);
});

test('완료를 되돌리면 끝내기 전 진행률로 돌아간다', async () => {
  const {c, calls} = undoSetup([my('a', {rate: 70}), my('b', {rate: 30}), my('z', {rate: 0})]);
  await c.HOME_ACTS.tdToggle({dataset: {id: 'a'}}); c.undo(); await tick();
  assert.deepEqual(calls.at(-1), ['rate', 'a', 70]); assert.equal(c.todoFind('a').rate, 70); assert.equal(c.todoFind('a').done, false);
  c.S.multi = new Set(['td:b', 'td:z']); await c.HOME_ACTS.batchTdDone(); c.undo(); await tick(12);
  assert.deepEqual(calls.slice(-2), [['rate', 'b', 30], ['toggle', 'z', false]]);
});

test('저장하는 사이 계정이 바뀌면 새 계정에 되돌리기·완료 표시를 남기지 않고 남은 일도 멈춘다', async () => {
  for (const batch of [false, true]) {
    let go; const {c, calls, toasts} = undoSetup([my('a', {meta: {k: 'mail:INBOX:7'}}), my('b')], {slow: {a: new Promise(r => { go = r; })}});
    c.S.multi = new Set(['td:a', 'td:b']);
    const p = batch ? c.HOME_ACTS.batchTdDone() : c.HOME_ACTS.tdToggle({dataset: {id: 'a'}});
    await tick(); c.currentKey = 'u2'; go(); await p;
    assert.equal(c.S.undo.length, 0); assert.equal(c.doneHas('mail:INBOX:7'), false); assert.deepEqual(toasts, []); assert.deepEqual(calls, [['toggle', 'a', true]]);
  }
});

test('퇴근 전 마무리: 배정받은 할 일은 옮기지 않고, 옮긴 날짜를 알리고, 기한과 시작일을 되돌린다', async () => {
  const {c, calls, toasts} = undoSetup([my('a'), my('b', {start: '2026-12-21'}), my('r', {readonly: true})]);
  const h = c.wrapHtml();
  assert.match(h, /확인한 2건을 12\/28로/); assert.match(h, /배정받은 할 일 1건은 기한을 옮길 수 없습니다/);
  assert.equal((h.match(/data-act="tdWrapNext"/g) || []).length, 2); assert.equal((h.match(/data-act="tdWrapDone"/g) || []).length, 3);
  await c.HOME_ACTS.tdWrapAll();
  assert.deepEqual(calls, [['save', 'a', '2026-12-28', '2026-12-28'], ['save', 'b', '2026-12-28', undefined]]); assert.match(toasts.at(-1), /2건의 기한을 12\/28로 미뤘습니다/);
  calls.length = 0; c.undo(); await tick(); assert.deepEqual(calls, [['save', 'a', '2026-12-24', '2026-12-24'], ['save', 'b', '2026-12-24', '2026-12-21']]);
  await c.HOME_ACTS.tdWrapNext({dataset: {id: 'a'}}); assert.equal(c.S.undo.length, 1);
});

test('정렬 칩: 순을 두 번 쓰지 않는다', () => {
  const chips = vm.runInNewContext(cut(read('todo/todo.js'), '  const TODO_SPANS', '  function todoFilterBtnHtml') + ';todoFilterChips', {R, TD: {filter: 'open', imp: 'all', sort: 'due', doneSpan: 'month'}, TODO_FILTERS: []});
  assert.deepEqual(plain(chips()), [['sort', '종료일순']]);
});

test('지연 중인 내 문서: 근무일로 세고 휴일과 접수문서는 뺀다', () => {
  const now = new Date('2026-12-28T10:00:00+09:00'), doc = (docId, date, o = {}) => ({docId, title: docId, status: '결재중(이가람)', date, ...o});
  const docs = [doc('목', '2026-12-24 17:00:00'), doc('화', '2026-12-22 09:00:00'), doc('접수', '2026-12-01 09:00:00', {form: '접수문서'})];
  assert.deepEqual(B.stalledSubmitted(docs, now).map(x => [x.docId, x.age]), [['화', 3]]); // 성탄절과 주말을 빼면 목요일 문서는 하루째
  assert.deepEqual(B.stalledSubmitted(docs, now, {holidays: ['20261223', {date: '20261228'}]}).map(x => x.docId), []);
  assert.equal(B.stalledSubmitted([doc('연말', '2026-12-31 09:00:00')], new Date('2027-01-05T10:00:00+09:00'))[0].age, 2, '새해 첫날과 주말을 뺀다');
});

test('지금 차례는 상태 문구의 이름(마지막 처리자)이 아니라 다음 결재자 칸이고, 모르면 비운다', () => {
  const now = new Date('2026-12-28T10:00:00+09:00'), d = {docId: '1', title: '가', status: '결재중(홍길동)', date: '2026-12-28 09:00:00'};
  assert.equal(B.stalledSubmitted([{...d, approver: '이가람'}], now, {days: 0})[0].who, '이가람'); assert.equal(B.stalledSubmitted([d], now, {days: 0})[0].who, '');
  assert.equal(B.stalledSubmitted([{...d, form: '접수문서'}], now, {days: 0}).length, 0); assert.equal(B.stalledSubmitted([{...d, form: '접수문서'}], now, {days: 0, receipts: true}).length, 1);
});

test('지연 중인 내 문서: 상신문서 목록에서 결재중으로 보이는 문서만 센다', () => {
  const docs = ['상신대기', '취소', '삭제', '부결', '임시보관', '결재완료', '반려(이가람)', '시행', '', '결재중(이가람)', '진행'].map((status, i) => ({docId: String(i), title: status, status, date: '2026-12-01'}));
  const got = B.stalledSubmitted(docs, new Date('2026-12-28T10:00:00+09:00'));
  assert.deepEqual(got.map(x => x.status), ['결재중(이가람)', '진행']); assert.deepEqual(got.map(x => x.status), docs.filter(d => B.approvalStatus(d).kind === 'going').map(d => d.status));
});

function home({submitted = [], report = null} = {}) {
  const S = {view: 'home', settings: {}, a: {failed: [], summary: {}, approval: {lists: {submitted: {docs: submitted}}}}, raw: {data: {}}}, went = [];
  const c = {S, R, Date, console, visibleActions: () => [], mineVisible: () => [], isMine: () => true, stateOf: x => x.state, esc: String, today: () => '2026-12-28', $: () => null, logError() {}, STATE_NAME: {}, go: v => { went.push(v); S.view = v; return true; }, renderMain: () => went.push('draw'), todoReportNow: () => report};
  vm.runInNewContext(read('work/approval-mail.js') + '\n' + read('home/home-view.js') + '\nthis.acts = HOME_ACTS; this.sig = homeSignalsHtml;', c);
  return {c, went};
}
test('유의 사항: 0건이면 보이지 않고, 있으면 건수와 기준을 적고 해당 화면을 연다', () => {
  assert.doesNotMatch(home({report: {create: 0, finish: 0}}).c.sig({loaded: true, unread: 0}), /지연 중인 내 문서|결과보고 확인/);
  const {c, went} = home({submitted: [{docId: '1', title: '가', status: '결재중(이가람)', date: '2020-01-02'}], report: {create: 3, finish: 1}});
  const h = c.sig({loaded: true, unread: 0});
  assert.match(h, /지연 중인 내 문서<\/span><b class="hm-sig-v">1건/); assert.match(h, /신규 작성 3건 · 완료 처리 1건/); assert.match(h, /이 PC에 저장된 문서 기준/);
  c.acts.homeTile(null, 'stalled'); assert.deepEqual(went, ['approval', 'draw']); assert.equal(c.S.apTab, 'submitted');
  let opened = 0; c.acts.tdReportOpen = () => { opened++; }; c.acts.homeTile(null, 'reports'); assert.equal(opened, 1);
});
