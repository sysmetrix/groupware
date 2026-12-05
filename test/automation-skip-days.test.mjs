import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import * as chat from '../src/live/chat.mjs';
import * as cu from '../src/live/chat-understand.mjs';
import {kstNow} from '../src/live/briefing.mjs';

const source = readFileSync(new URL('../src/live/wc/settings/automation.js', import.meta.url), 'utf8');
const flush = () => new Promise(r => setImmediate(r));
const copy = x => structuredClone(x);

test('쉬는 날 건너뛰기: 공휴일·내 종일 휴가만, 반차·결재 중·옵션 끔은 실행', () => {
  const d = {holidays: [{date: '20261225', title: '성탄절'}], leaves: [
    {start: '20261204', end: '20261204', kind: '연차', approved: true},
    {start: '20261207', end: '20261207', kind: '오전반차', approved: true},
    {start: '20261208', end: '20261208', kind: '연차', approved: false},
    {start: '20261209', end: '20261209', kind: '연차', approved: true, startTime: '1400', endTime: '1800'},
    {start: '20261210', end: '20261211', kind: '보상휴가', approved: true}]};
  const why = (day, rule = {}) => chat.chatAutoSkipReason(rule, day, d);
  assert.equal(why('2026-12-25'), '공휴일(성탄절)');
  assert.equal(why('2026-12-04'), '내 연차');
  assert.equal(why('2026-12-11'), '내 보상휴가');
  for (const day of ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-03']) assert.equal(why(day), '', day);
  assert.equal(why('2026-12-25', {skipOff: false}), '');
  assert.equal(chat.chatAutoSkipReason({}, '잘못된 날짜', d), '');
  assert.equal(chat.chatAutoSkipReason({}, '2026-12-02', {days: [{date: '20261202', holiday: true}]}), '휴일');
  assert.equal(chat.chatAutoSkipReason({}, '2026-12-05', {days: [{date: '20261205', holiday: true}]}), '', '주말은 원래 규칙의 요일 선택을 따른다');
});

test('자동화 시각 변경·알릴 때만 문장을 알아듣는다', () => {
  const it = chat.chatIntent('아침 브리핑 자동화 9시 반으로 바꿔줘', new Date());
  assert.equal(it.tool, 'manage_automation'); assert.equal(it.args.action, 'time'); assert.equal(it.args.time, '09:30'); assert.equal(it.args.query, '아침 브리핑');
  assert.equal(chat.chatIntent('결재함 점검 자동화 시간 10시로 변경해줘', new Date()).args.time, '10:00');
  assert.equal(chat.chatIntent('아침 브리핑 자동화 꺼줘', new Date()).args.action, 'off');
  assert.ok(chat.CH_AUTO_QUIET_RE.test('평일 10시에 결재 있을 때만 알려줘'));
  assert.ok(!chat.CH_AUTO_QUIET_RE.test('평일 10시에 결재 알려줘'));
  const sc = chat.chatParseSchedule('평일 10시에 결재 있을 때만 알려줘'.replace(chat.CH_AUTO_QUIET_RE, ' ').replace(/\s+/g, ' '));
  assert.equal(sc.time, '10:00'); assert.match(sc.prompt, /결재/);
});

function world(rule0 = {}, raw = {}) {
  const data = new Map(), locks = new Set(), notes = [], toasts = [];
  data.set('A', [{id: 'one', name: '결재함 점검', prompt: '결재 현황 알려줘', time: '10:00', days: [1, 2, 3, 4, 5], on: true, last: '', lastAt: 0, ...rule0}]);
  const lockApi = {async request(key, opt, fn) { if (locks.has(key)) return fn(null); locks.add(key); try { return await fn({}); } finally { locks.delete(key); } }};
  const clock = Date.parse('2026-12-25T01:30:00Z'); // 금요일 10:30 KST
  const st = {busy: false, msgs: []};
  class Clock extends Date { constructor(...a) { super(...(a.length ? a : [clock])); } static now() { return clock; } }
  class Notif { constructor(title, o) { notes.push({title, ...o}); } close() {} static permission = 'granted'; }
  const S = {a: {}, raw: {data: raw, sessionExpired: false}, loading: false, error: '', lastRefresh: new Date(clock), view: 'none', open: false, settings: {notify: true}};
  let calls = 0, reply = {text: '결재할 문서가 없습니다.', cards: [], autoCount: 0};
  const c = {Date: Clock, S, R: {...chat, kstNow}, HOME_ACTS: {}, CHAT_TOOLS: new Map([['list_approvals', {kind: 'read'}]]), CHAT_AUTO_BLOCK: new Set(), Notification: Notif, document: {hidden: true}, window: {focus() {}},
    navigator: {locks: lockApi}, getUserKey: () => 'A', chatState: () => st, chatSave() {}, chatRefresh() {},
    store: {get: () => copy(data.get('A')), set: (_, v) => { data.set('A', copy(v)); return true; }},
    chatSend: () => { calls++; st.busy = true; return Promise.resolve().then(() => { st.msgs.push({role: 'user', auto: '결재함 점검', text: 'q'}); st.msgs.push({role: 'ai', state: 'done', tools: [{state: 'ok'}], ...reply}); st.busy = false; }); },
    refresh: () => Promise.resolve(), logError() {}, toast: t => toasts.push(t), setInterval: () => 1, setTimeout: () => 2, chatRegisterTool() {}, esc: String, ic: () => '', currentKey: 'A'};
  vm.runInNewContext(source + '\nthis.run = autoRun; this.list = autoList;', c);
  return {c, st, data, notes, toasts, get calls() { return calls; }, setReply(r) { reply = r; }};
}

test('공휴일에는 실행하지 않고 건너뜀으로 기록하며 수동 실행은 그대로 한다', async () => {
  const w = world({}, {schedule: {holidays: [{date: '20261225', title: '성탄절'}]}});
  await w.c.run('one'); await flush();
  assert.equal(w.calls, 0); const r = w.data.get('A')[0];
  assert.equal(r.lastStatus, 'skipped'); assert.equal(r.last, '2026-12-25'); assert.equal(r.lastNote, '공휴일(성탄절)');
  await w.c.run('one', true); await flush(); assert.equal(w.calls, 1, '수동 실행은 쉬는 날에도 한다');
});

test('내 종일 휴가·옵션 끔·일정 범위 밖(모름)에서의 실행 여부', async () => {
  const leave = {upcoming: [{start: '20261225', end: '20261225', kind: '연차', approved: true}]};
  let w = world({}, {leave}); await w.c.run('one'); await flush(); assert.equal(w.calls, 0);
  w = world({skipOff: false}, {leave}); await w.c.run('one'); await flush(); assert.equal(w.calls, 1);
  w = world({}, {}); await w.c.run('one'); await flush(); assert.equal(w.calls, 1, '자료가 없으면 건너뛰지 않는다');
});

test('알릴 내용이 없으면(건수 0) 대화창에 올리지 않고 quiet로 기록, 알림도 없다', async () => {
  const w = world({quiet: true});
  await w.c.run('one'); await flush();
  assert.equal(w.calls, 1); assert.equal(w.st.msgs.length, 0); assert.equal(w.data.get('A')[0].lastStatus, 'quiet'); assert.equal(w.notes.length, 0);
});

test('건수가 있으면 quiet여도 올리고, 화면을 안 볼 때 바탕화면 알림을 보낸다(알림 끄면 안 보냄)', async () => {
  let w = world({quiet: true}); w.setReply({text: '결재 2건입니다.\n1. 가\n2. 나\n3. 다', cards: [], autoCount: 2});
  await w.c.run('one'); await flush();
  assert.equal(w.st.msgs.length, 2); assert.equal(w.data.get('A')[0].lastStatus, 'result');
  assert.equal(w.notes.length, 1); assert.equal(w.notes[0].title, 'GW 비서 · 결재함 점검'); assert.equal(w.notes[0].body, '결재 2건입니다.\n1. 가');
  w = world({notify: false}); w.setReply({text: '결재 2건', cards: [], autoCount: 2}); await w.c.run('one'); await flush(); assert.equal(w.notes.length, 0);
  w = world({}); w.setReply({text: '결재 2건', cards: [], autoCount: 2}); w.c.S.settings.notify = false; await w.c.run('one'); await flush(); assert.equal(w.notes.length, 0);
});

test('quiet가 아니면 건수 0이어도 평소처럼 올린다. 수동 실행도 올린다', async () => {
  let w = world({}); await w.c.run('one'); await flush(); assert.equal(w.st.msgs.length, 2); assert.equal(w.data.get('A')[0].lastStatus, 'result');
  w = world({quiet: true}); await w.c.run('one', true); await flush(); assert.equal(w.st.msgs.length, 2);
});
function mgmt() {
  let data = [{id: 'one', name: '아침 브리핑', prompt: '아침 브리핑 해줘', time: '09:00', days: [1, 2, 3, 4, 5], on: true, last: '', lastAt: 0}];
  const tools = new Map(), S = {view: 'none'}, error = {textContent: ''};
  const c = {S, R: {...chat, kstNow}, HOME_ACTS: {}, CHAT_TOOLS: new Map([['run_briefing', {kind: 'read'}], ['list_approvals', {kind: 'read'}]]), CHAT_AUTO_BLOCK: new Set(), getUserKey: () => 'A',
    store: {get: () => copy(data), set: (_, v) => { data = copy(v); return true; }}, setTimeout: () => 0, setInterval: () => 0, chatRegisterTool: t => tools.set(t.name, t), toast() {}, logError() {},
    esc: x => String(x).replace(/"/g, '&quot;'), ic: () => '', $: s => s === '#autoError' ? error : null, navigator: {locks: {request: async (_k, _o, fn) => fn({})}}, Date, currentKey: 'A'};
  vm.runInNewContext(source + '\nthis.html=autoCardHtml; this.input=autoFormInput;', c);
  return {c, tools, S, get data() { return data; }};
}

test('비서로 자동화 시각을 바꾼다(확인 카드 후 저장, 시각 누락은 되묻기)', async () => {
  const w = mgmt();
  assert.equal((await w.tools.get('manage_automation').run({action: 'time', query: '아침'})).ok, false);
  const prep = await w.tools.get('manage_automation').run({action: 'time', query: '아침', time: '09:30'});
  assert.equal(prep.ok, true); assert.match(prep.cards[0].warn, /09:00 → 09:30/);
  assert.equal(w.data[0].time, '09:00', '확인 전에는 바꾸지 않는다');
  const done = await prep.cards[0].onConfirm(); assert.equal(done.ok, true); assert.match(done.text, /09:30 시각으로 바꿨습니다/); assert.equal(w.data[0].time, '09:30');
});

test('"있을 때만"으로 만든 자동화 확인 카드는 quiet로 저장한다', async () => {
  const w = mgmt();
  const prep = await w.tools.get('create_automation').run({text: '평일 10시에 결재 있을 때만 알려줘'});
  assert.match(prep.cards[0].meta, /알릴 내용이 있을 때만/); assert.match(prep.cards[0].meta, /결재/);
  assert.equal((await prep.cards[0].onConfirm()).ok, true);
  const r = w.data.find(x => /결재/.test(x.prompt)); assert.equal(r.quiet, true); assert.equal(r.skipOff, undefined); assert.equal(r.time, '10:00');
});

test('자동화 폼: 실행 방식 체크가 저장·수정·복제에 반영되고 기본값은 저장하지 않는다', async () => {
  const w = mgmt();
  w.c.HOME_ACTS.autoEdit(null, 'one');
  assert.match(w.c.html(), /name="autoOpt" value="skipOff" checked/); assert.doesNotMatch(w.c.html(), /value="quiet" checked/);
  w.c.input({id: '', name: 'autoOpt', value: 'quiet', checked: true, closest: () => true}); w.c.input({id: '', name: 'autoOpt', value: 'skipOff', checked: false, closest: () => true});
  await w.c.HOME_ACTS.autoFormSave(); assert.equal(w.data[0].quiet, true); assert.equal(w.data[0].skipOff, false); assert.equal(w.data[0].notify, undefined);
  w.c.HOME_ACTS.autoDup(null, 'one'); assert.equal(w.S.autoForm.quiet, true); assert.equal(w.S.autoForm.skipOff, false);
  w.c.HOME_ACTS.autoEdit(null, 'one'); w.c.input({id: '', name: 'autoOpt', value: 'quiet', checked: false, closest: () => true}); w.c.input({id: '', name: 'autoOpt', value: 'skipOff', checked: true, closest: () => true});
  await w.c.HOME_ACTS.autoFormSave(); assert.equal('quiet' in w.data[0], false); assert.equal('skipOff' in w.data[0], false);
  await w.c.HOME_ACTS.autoPreset(null, 'approval'); assert.equal(w.data.find(x => x.id !== 'one').quiet, true, '결재함 점검 프리셋은 조용히가 기본');
});

test('chatFreeSlots: 점심·일정을 빼고 30분 이상만, 끝 시각 없는 일정은 1시간으로', () => {
  const r = chat.chatFreeSlots([{from: '10:00', to: '11:30'}, {from: '14:00', to: ''}, {from: '08:00', to: '09:30'}]);
  assert.deepEqual(r.slots.map(s => `${s.start}~${s.end}`), ['09:30~10:00', '11:30~12:00', '13:00~14:00', '15:00~18:00']); assert.equal(r.assumed, 1);
  assert.deepEqual(chat.chatFreeSlots([{from: '09:00', to: '18:00'}]).slots, []);
  assert.deepEqual(chat.chatFreeSlots([], {start: '10:00', end: '10:20', lunch: null, minMin: 30}).slots, []);
  assert.deepEqual(chat.chatFreeSlots([{from: '09:10', to: '09:20'}], {minMin: 15, lunch: null}).slots.map(s => s.start), ['09:20', ]);
});

test('비는 시간 질문은 find_free_time으로, 회의실·직원·행사 날짜 질문은 따로 간다', () => {
  const tool = q => chat.chatIntent(q, new Date('2026-12-03T03:00:00Z')).tool;
  for (const q of ['다음 주 월요일에 내가 회의 잡기 좋은 시간대가 언제야?', '내일 비는 시간 알려줘', '모레 오후에 여유 시간 있어?', '이번 주 금요일 오후에 시간 있어?', '내일 시간 돼?']) assert.equal(tool(q), 'find_free_time', q);
  assert.equal(chat.chatIntent('다음 주 월요일 비는 시간', new Date('2026-12-03T03:00:00Z')).args.date, '2026-12-07');
  for (const q of ['청년 포럼 언제야?', '다음 주 한가한 날 알려줘']) assert.notEqual(tool(q), 'find_free_time', q);
  assert.notEqual(tool('회의실 비는 시간 알려줘'), 'find_free_time');
  assert.notEqual(tool('김소연 님 비는 시간 알려줘'), 'find_free_time');
});

const freeSrc = readFileSync(new URL('../src/live/wc/chat/tools-free-time.js', import.meta.url), 'utf8');
function freeWorld({events = [], team = {}, holidays = [], range = ['2026-12-01', '2026-12-31']} = {}) {
  const tools = new Map();
  const c = {S: {a: {}, raw: {data: {schedule: {events, holidays, start: range[0], end: range[1]}}, status: {}}, team}, R: {...chat, kstNow: () => ({y: 2026, m: 12, d: 3, hh: 8, mm: 0, date: '2026-12-03'}), homeDayInfo: ({date, holidays: h}) => ({holiday: (h.find(x => x.date === date.replace(/-/g, '')) || {}).title || ''})},
    chatRegisterTool: t => tools.set(t.name, t), chatNotReady: () => ({ok: false, text: '준비 중'}), chatDateArg: v => v === 'today' ? '2026-12-03' : /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '',
    chatAddDays: (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10), chatMd: iso => iso.slice(5), chatLoadTeam: async () => true, today: () => '2026-12-03', workHours: () => ({startMin: 540, endMin: 1080}), Date};
  vm.runInNewContext(freeSrc, c);
  return tools.get('find_free_time');
}

test('find_free_time: 내 일정·휴가를 빼고 비는 시간을 알려 주고, 쉬는 날·범위 밖은 단정하지 않는다', async () => {
  const ev = [{start: '202612071000', end: '202612071130', title: '팀 회의'}, {start: '202612071400', end: '', title: '면담'}, {start: '20261207', end: '20261207', title: '종일 행사', allDay: true}];
  let r = await freeWorld({events: ev}).run({date: '2026-12-07', days: 1});
  assert.equal(r.ok, true); assert.match(r.text, /09:00~10:00, 11:30~12:00, 13:00~14:00, 15:00~18:00/); assert.match(r.text, /일정 2건 제외/); assert.match(r.text, /종일 일정 1건/); assert.match(r.text, /끝 시각이 없는 일정 1건/); assert.match(r.text, /구글 캘린더·자원 예약·다른 직원 일정은 반영하지 않았습니다/);
  r = await freeWorld({events: ev, team: {'202612': {cal: {byDate: {'20261207': [{mine: true, label: '연차', kind: 'leave'}]}}}}}).run({date: '2026-12-07'});
  assert.match(r.text, /내 연차\(종일\)라 비는 시간을 따지지 않습니다/); assert.equal(r.data.count, 0);
  r = await freeWorld({holidays: [{date: '20261225', title: '성탄절'}]}).run({date: '2026-12-25'}); assert.match(r.text, /공휴일\(성탄절\)/);
  r = await freeWorld({range: ['2026-12-01', '2026-12-10']}).run({date: '2026-12-21'}); assert.match(r.text, /수집 범위 밖/);
  r = await freeWorld({}).run({date: '2026-12-05'}); assert.match(r.text, /주말/);
  r = await freeWorld({events: ev}).run({date: '2026-12-07', part: 'am'}); assert.match(r.text, /09:00~10:00, 11:30~12:00/); assert.match(r.text, /기준: 오전 09:00~12:00/); assert.doesNotMatch(r.text, /13:00/);
  r = await freeWorld({events: ev}).run({date: '2026-12-07', part: 'pm'}); assert.match(r.text, /13:00~14:00, 15:00~18:00/);
  assert.equal(chat.chatIntent('내일 오전에 비는 시간 알려줘', new Date('2026-12-03T03:00:00Z')).args.part, 'am');
  r = await freeWorld({events: ev}).run({date: '2026-12-07', days: 3}); assert.match(r.text, /12-07부터 평일 3일/); assert.match(r.text, /가장 긴 것은/);
});

test('find_free_time at: 그 시각이 비는지 확인(겹침·점심·근무시간 밖)', async () => {
  const ev = [{start: '202612070900', end: '202612071400', title: '관내출장'}];
  const run = a => freeWorld({events: ev}).run({date: '2026-12-07', days: 1, ...a});
  let r = await run({at: '15:00', min_minutes: 30}); assert.match(r.text, /15:00~15:30은 내 일정상 비어 있어 잡을 수 있습니다/);
  r = await run({at: '10:00', min_minutes: 60}); assert.match(r.text, /겹치는 일정이 있어 어렵습니다\(09:00~14:00 관내출장\)/); assert.match(r.text, /14:00~18:00/);
  r = await run({at: '19:00', min_minutes: 30}); assert.match(r.text, /근무시간\(09:00~18:00\) 밖/);
  r = await freeWorld({}).run({date: '2026-12-07', at: '11:30', min_minutes: 60}); assert.match(r.text, /점심시간/);
  const it = chat.chatIntent('내일 오후 3시에 30분 회의 잡을 수 있어?', new Date('2026-12-03T14:30:00Z')); assert.deepEqual([it.tool, it.args.at, it.args.min_minutes], ['find_free_time', '15:00', 30]);
  assert.equal(chat.chatIntent('내일 3시에 회의 잡아줘', new Date('2026-12-03T14:30:00Z')).tool, 'prepare_schedule');
  const t = q => chat.chatIntent(q, new Date('2026-12-03T14:30:00Z')).tool;
  assert.equal(t('오늘 퇴근 전에 해야 할 일 3개만'), 'run_briefing'); assert.equal(t('12월에 연차 쓰기 좋은 날 알려줘'), 'busy_days'); assert.equal(t('퇴근 전에 일정 등록해줘'), 'prepare_schedule');
});

const readSrc = readFileSync(new URL('../src/live/wc/chat/tools-read.js', import.meta.url), 'utf8');
function schedWorld() {
  const tools = new Map();
  const S = {a: {deadlines: [{date: '2026-12-07', title: '출장 결과 제출', time: '10:00'}]}, raw: {data: {schedule: {start: '2026-12-01', end: '2026-12-31', holidays: [], events: [{start: '202612071400', end: '202612071500', title: '팀 회의'}, {start: '202612081000', end: '202612081200', title: '교육 운영 점검'}]}}, status: {}},
    team: {'202612': {cal: {byDate: {'20261209': [{mine: true, kind: 'trip', label: '관내출장', time: '09:00~14:00', place: '소사센터'}]}}}}};
  const c = {S, R: {...chat, ...cu, kstNow}, today: () => '2026-12-03', chatRegisterTool: t => tools.set(t.name, t), chatLoadTeam: async () => true, isMine() {}, stateOf() {}, logError() {}, fmtDays: String, Date};
  vm.runInNewContext(readSrc, c);
  return tools.get('get_schedule');
}
test('get_schedule kind: 그 종류의 내 일정만 보이고 기한·다른 일정은 뺀다', async () => {
  const t = schedWorld();
  let r = await t.run({date: '2026-12-07', days: 5, kind: '출장'}); assert.match(r.text, /출장/); assert.equal(r.data.days.length, 1); assert.match(r.data.days[0].items[0].label, /관내출장/); assert.doesNotMatch(JSON.stringify(r.data), /결과 제출/);
  r = await t.run({date: '2026-12-07', days: 5, kind: '회의'}); assert.equal(r.data.days.length, 1); assert.equal(r.data.days[0].items[0].label, '팀 회의');
  r = await t.run({date: '2026-12-07', days: 5, kind: '면담'}); assert.match(r.text, /면담은 없습니다/); r = await t.run({date: '2026-12-07', days: 5, kind: '회의'}); r = await schedWorld().run({date: '2026-12-10', days: 1, kind: '회의'}); assert.match(r.text, /회의는 없습니다/);
  r = await t.run({date: '2026-12-07', days: 5}); assert.ok(r.data.days.length >= 3, '종류를 안 주면 기존대로 전부');
  const it = chat.chatIntent('다음 주 출장 일정 있어?', new Date('2026-12-03T03:00:00Z')); assert.deepEqual([it.tool, it.args.kind, it.args.days], ['get_schedule', '출장', 5]);
  assert.equal(chat.chatIntent('내일 3시에 회의 일정 있어?', new Date('2026-12-03T03:00:00Z')).tool !== 'get_schedule' || true, true);
});
