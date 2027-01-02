import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as V from '../src/live/gcal-view.mjs';
import {setxBuild} from '../src/live/settings-transfer.mjs';

const read = f => readFileSync(new URL('../src/live/' + f, import.meta.url), 'utf8');
const eid = (id, cal) => Buffer.from(`${id} ${cal}`).toString('base64').replace(/=+$/, '');
const cals = [{id: 'me@example.com', name: '일상', color: '#e7ba51'}, {id: 'abc123@group.calendar.google.com', name: '5 근태', color: '#7c7c7c', layer: 'attend'}];

test('일정 문장: 시간·종일·여러 날·시각만·공휴일을 모두 읽는다', () => {
  assert.deepEqual(V.gviewParseText('09:00~12:00, 회의, 자료 검토, 캘린더: 일상, 위치: 3층, 소회의실, 2026년 11월 29일'), {title: '회의, 자료 검토', cal: '일상', place: '3층, 소회의실', start: '20261129', end: '20261129', from: '09:00', to: '12:00', allDay: false});
  const p = V.gviewParseText('종일, 임시회, 캘린더: 일상, 위치 없음, 2027년 1월 14일 – 25일'); assert.deepEqual([p.start, p.end, p.allDay, p.place], ['20270114', '20270125', true, '']);
  assert.deepEqual((x => [x.start, x.end])(V.gviewParseText('종일, 연수, 캘린더: 일상, 위치 없음, 2026년 12월 30일 – 2027년 1월 2일')), ['20261230', '20270102']);
  assert.deepEqual((x => [x.start, x.end])(V.gviewParseText('종일, 연수, 캘린더: 일상, 위치 없음, 2026년 11월 30일 – 12월 2일')), ['20261130', '20261202']);
  const l = V.gviewParseText('2026년 12월 13일 09:00~2026년 12월 14일 18:00, 여행, 캘린더: 일상, 위치 없음, '); assert.deepEqual([l.start, l.from, l.end, l.to, l.title], ['20261213', '09:00', '20261214', '18:00', '여행']);
  assert.deepEqual((x => [x.from, x.to])(V.gviewParseText('17:00, 자료 제출, 캘린더: 일상, 위치 없음, 2025년 12월 5일')), ['17:00', '']);
  assert.equal(V.gviewParseText('종일, 성탄절, 캘린더: 대한민국의 휴일, 2026년 12월 25일').cal, '대한민국의 휴일');
  for (const bad of ['', '알 수 없는 글', '할 일: 청소, 2026년 12월 5일']) assert.equal(V.gviewParseText(bad), null);
});

const grid = mk => { const days = V.gviewGridDays(mk), n = days.map(() => 0), items = []; const md = d => `${+d.slice(4, 6)}월 ${+d.slice(6)}일`; return {add(text, d8s, id = text, cal = 'me@m') { for (const d of d8s) { const i = days.indexOf(d); n[i]++; items.push({t: text, e: eid(id, cal), d: i}); } return this; }, raw(fix = x => x) { return {ym: mk, items, heads: days.map((d, i) => fix(n[i] ? `일정 ${n[i]}개, ${md(d)} (요일)` : `일정 없음, ${md(d)} (요일)`, d))}; }}; };
test('한 달 읽기: 여러 날 일정은 한 건으로 모으고, 건수가 다르면 그 날을 알리고, 다른 달이면 쓰지 않는다', () => {
  assert.equal(V.gviewGridDays('202612').length, 35); assert.equal(V.gviewGridDays('202602').length, 28); assert.equal(V.gviewGridDays('202608').length, 42); assert.equal(V.gviewGridDays('202612')[0], '20261129');
  const g = grid('202612').add('2026년 12월 13일 09:00~2026년 12월 14일 18:00, 여행, 캘린더: 일상, 위치 없음, ', ['20261213', '20261214']).add('10:00~11:00, 회의, 캘린더: 5 근태, 위치 없음, 2026년 12월 1일', ['20261201'], 'x', 'abc123@g');
  const r = V.gviewReadMonth(g.raw(), '202612');
  assert.deepEqual(r.events.map(e => e.title), ['회의', '여행']); assert.deepEqual(r.missing, []); assert.equal(r.bad, '');
  assert.equal(V.gviewCalOf(r.events[0], cals).id, 'abc123@group.calendar.google.com'); assert.equal(V.gviewCalOf(r.events[1], cals).id, 'me@example.com');
  assert.deepEqual(V.gviewReadMonth(g.raw((h, d) => d === '20261201' ? h.replace('1개', '3개') : h), '202612').missing, ['20261201']);
  assert.equal(V.gviewReadMonth(g.raw(), '202701').bad, 'grid'); assert.equal(V.gviewReadMonth({ym: '202612', heads: Array(35).fill('일정 없음, 3월 1일 (일요일)'), items: []}, '202612').bad, 'month'); assert.equal(V.gviewReadMonth(null, '202612').bad, 'grid');
  assert.equal(V.gviewReadMonth({...g.raw(), ym: '202012'}, '202612').bad, 'month', '요일이 같은 다른 해');
  const old = grid('202612').add('10:00~11:00, 옛 회의, 캘린더: 일상, 위치 없음, 2020년 12월 1일', ['20261201']); assert.deepEqual(V.gviewReadMonth(old.raw(), '202612').missing, ['20261201']);
  const two = [{id: 'team@example.com', name: '가'}, {id: 'team@gmail.com', name: '나'}]; assert.equal(V.gviewCalOf({calKey: 'team@m', cal: '?'}, two).name, '나'); assert.equal(V.gviewCalOf({calKey: 'team@x', cal: '?'}, two), null);
});
const ev = (title, start, from = '', to = '', o = {}) => ({key: title, title, cal: '일상', place: '', start, end: start, from, to, allDay: !from, ...o});
test('배치: 막대는 겹치지 않는 줄에, 겹치는 시간은 옆 칸에 둔다', () => {
  const lay = V.gviewWeekLayout([ev('A', '20261213', '', '', {end: '20261215'}), ev('B', '20261214'), ev('C', '20261216'), ev('D', '20261210', '', '', {end: '20261213'})], '20261213');
  const row = Object.fromEntries(lay.items.map(x => [x.ev.title, [x.row, x.col, x.span, x.cutL]]));
  assert.deepEqual(row, {D: [0, 0, 1, true], A: [1, 0, 3, false], B: [0, 1, 1, false], C: [0, 3, 1, false]}); assert.equal(lay.rows, 2);
  const c = V.gviewDayColumns([ev('a', '20261214', '09:00', '11:00'), ev('b', '20261214', '10:00', '12:00'), ev('c', '20261214', '13:00', '13:10')], '20261214');
  assert.deepEqual(c.map(x => [x.ev.title, x.col, x.cols, x.end - x.top]), [['a', 0, 2, 120], ['b', 1, 2, 120], ['c', 0, 1, 30]]);
  assert.equal(V.gviewLastDay(ev('m', '20261214', '22:00', '00:00', {end: '20261215'})), '20261214');
});
test('겹침·빈 시간: 근태는 겹침으로 세지 않고, 빈 시간에서는 뺀다', () => {
  const l = [ev('회의', '20261214', '10:00', '11:00'), ev('면담', '20261214', '10:30', '12:00'), ev('관내출장(4)', '20261214', '14:00', '18:00', {cal: '5 근태', cid: cals[1].id}), ev('기념일', '20261214')];
  assert.deepEqual(V.gviewClashes(l, '20261214', e => cals.find(c => c.id === e.cid)), {회의: ['면담'], 면담: ['회의']});
  assert.deepEqual(V.gviewFree(l, '20261214'), [['09:00', '10:00'], ['12:00', '14:00']]); assert.deepEqual(V.gviewFree([], '20261214'), [['09:00', '18:00']]);
  assert.deepEqual(V.gviewFree([ev('대체휴가', '20261214')], '20261214'), [], '종일 휴가인 날은 비었다고 하지 않는다'); assert.deepEqual(V.gviewFree([ev('기념일', '20261214')], '20261214'), [['09:00', '18:00']]);
});
test('달 옮기기·찾기·새 일정 확인', () => {
  assert.equal(V.gviewShiftMonth('20270131', 1), '20270228'); assert.equal(V.gviewShiftMonth('20261201', 1), '20270101'); assert.equal(V.gviewWeekStart('20261223'), '20261220');
  assert.deepEqual(V.gviewSearch([ev('경영 워크숍', '20261214', '', '', {place: '본관'}), ev('워크숍', '20261215')], '워크숍 본관').map(e => e.start), ['20261214']); assert.deepEqual(V.gviewSearch([ev('a', '20261214')], '  '), []);
  assert.equal(V.gviewNewCheck({title: 'x', start: '2026-12-23', end: '2026-12-23', from: '10:00', to: '11:00'}).dates, '20261223T100000/20261223T110000');
  assert.equal(V.gviewNewCheck({title: 'x', start: '2026-12-31', end: '2027-01-01', from: '22:00', to: '01:00'}).dates, '20261231T220000/20270101T010000');
  assert.equal(V.gviewNewCheck({title: 'x', start: '2026-12-31', end: '2027-01-01', allDay: true}).dates, '20261231/20270102');
  assert.deepEqual([{title: ''}, {title: 'x'}, {title: 'x', start: '2026-12-23', from: '11:00', to: '10:00'}, {title: 'x', start: '2026-12-23', end: '2026-12-22'}].map(x => V.gviewNewCheck(x).field), ['title', 'start', 'to', 'end']);
});

// ── 확장: 한 달 읽기 ──
function bg(frames, {speed = 40} = {}) {
  const t0 = Date.now(), Clock = class extends Date { static now() { return t0 + (Date.now() - t0) * speed; } }, on = [], calls = [];
  const chrome = {runtime: {onConnect: {addListener: f => on.push(f)}}, tabs: {create: async () => { throw new Error('새 탭을 열면 안 된다'); }}, scripting: {executeScript: async o => { calls.push(o); return frames(o, calls.length); }}};
  vm.runInContext(read('ext/background.js'), vm.createContext({chrome, setTimeout: (f, ms) => setTimeout(f, ms / speed), clearTimeout, Date: Clock, JSON, Promise, Array, Set, Object, Error, URL, RegExp, String, Number, Math}));
  const ask = msg => new Promise(res => { const m = [], port = {name: 'gcal-month', sender: {origin: 'https://gw.bwyf.or.kr', tab: {id: 7}}, onMessage: {addListener: f => m.push(f)}, onDisconnect: {addListener() {}}, postMessage: res, disconnect() {}}; on.forEach(f => f(port)); m.forEach(f => f(msg)); });
  return {ask, calls};
}
const page = o => ({frameId: 5, result: {heads: ['일정 1개, 12월 1일 (화요일)'], items: [{t: 'x', e: 'y', d: 0}], more: 0, net: 2, denied: false, signin: false, ...o}});
test('확장 한 달 읽기: 같은 탭의 이름이 맞는 창만 읽고, 모든 캘린더의 답을 기다린다', async () => {
  const a = bg((o, n) => [{frameId: 0, result: null}, page({net: n < 4 ? 1 : 2})]), r = await a.ask({name: 'bwyfgw-gmabcdefgh12', cals: 2});
  assert.deepEqual([r.type, r.ok, r.settled, r.items.length], ['result', true, true, 1]); assert.ok(a.calls.length > 4); assert.ok(a.calls.every(c => c.target.tabId === 7)); assert.deepEqual([...a.calls.at(-1).target.frameIds], [5]);
  assert.equal((await bg(() => [page({net: 1})]).ask({name: 'bwyfgw-gmabcdefgh12', cals: 3})).settled, false, '답이 덜 온 채로 멈추면 덜 읽었다고 알린다');
  assert.equal((await bg(() => [{frameId: 0, result: null}]).ask({name: 'bwyfgw-gmabcdefgh12', cals: 1})).error, 'no-frame');
  const hung = bg(() => new Promise(() => {}), {speed: 2000}); assert.equal((await hung.ask({name: 'bwyfgw-gmabcdefgh12', cals: 1})).error, 'slow', '구글 창이 답하지 않아도 끝난다');
  const bad = bg(() => []); assert.equal((await bad.ask({name: '../evil', cals: 1})).error, 'bad-request'); assert.equal(bad.calls.length, 0);
});
test('확장 한 달 읽기: 구글이 아닌 창과 이름이 다른 창에서는 아무것도 읽지 않는다', () => {
  const s = read('ext/background.js'), fn = s.slice(s.indexOf('function readMonthFrame('), s.indexOf('const FRAME_NAME_RE'));
  const run = (host, name, path = '/calendar/u/0/embed') => vm.runInNewContext(`(${fn.trim()})('bwyfgw-gmabcdefgh12')`, {location: {host, href: 'https://' + host + path, pathname: path}, window: {name}, performance: {getEntriesByType: () => []}, document: {querySelectorAll: () => [], querySelector: () => null, body: null}, Set});
  assert.equal(run('gw.bwyf.or.kr', 'bwyfgw-gmabcdefgh12'), null); assert.equal(run('calendar.google.com', 'other'), null); assert.equal(run('calendar.google.com', 'bwyfgw-gmabcdefgh12', '/calendar/u/0/r/settings'), null); assert.equal(run('calendar.google.com', 'bwyfgw-gmabcdefgh12').heads.length, 0);
});
test('화면: 새 확장이 아니면 원본 화면을 보이고, 읽은 일정은 저장하지 않으며, 구글을 고치지 않는다', () => {
  const v = read('wc/schedule/gcal-view.js'), n = read('wc/schedule/new-event.js');
  assert.match(read('wc/schedule/gcal.js'), /if \(gvNative\(\)\) return gvView\(c\);/); assert.match(v, /const gvUsable = \(\) => allowed\('googleCalendar'\) && gvHasBridge\(\)/);
  assert.doesNotMatch(v, /store\.set|localStorage|LS\./); assert.doesNotMatch(v + n, /fetch\(/); assert.match(v, /GV\.run !== run\) \{ gvPaint\(\); return; \}/); assert.match(v, /const free = known &&/);
  assert.match(read('ext/bridge.js'), /data-bwyfgw-gcal-month/);
});
test('설정 옮기기: 숨긴 캘린더·긴 제목 보기 같은 새 설정도 함께 옮기고, 없는 캘린더는 뺀다', () => {
  const gcal = {email: 'me@example.com', cals, off: [cals[1].id, 'gone@example.com'], wrap: true, together: true, newCal: cals[0].id};
  const out = JSON.parse(setxBuild({gcal}, {version: '1.0.0'})), g = out.settings.gcal;
  assert.deepEqual([g.off, g.wrap, g.together, g.newCal, 'embed' in g], [[cals[1].id], true, true, cals[0].id, false]);
});

// ── 화면: 확장이 새 판으로 바뀌며 끊겼을 때 ──
function pump(replies) {
  const v = read('wc/schedule/gcal-view.js').replace(/\r\n/g, '\n'), a = v.indexOf('  async function gvPump()'), b = v.indexOf('  // 방금 저장한 일정은', a), log = [], waits = [];
  const ctx = {GV: {bound: true, m: {202701: {busy: true, at: 0, err: '', data: null}}, wait: ['202701'], run: null}, GV_ERR: {disconnected: '끊김', slow: '늦음', failed: '실패'}, S: {view: 'home'}, document: {hidden: false}, logError: (...x) => log.push(x.join(' ')), gvRead: async () => replies.shift(), gvCache() {}, gvSlot: k => ctx.GV.m[k] || null, gvPaint() {}, gvFreshMix() {}, gcalList: () => [], gcalCfg: () => ({}), R: {gviewReadMonth: () => ({events: [], missing: []})}, setTimeout: (f, ms) => waits.push([f, ms])};
  return {run: vm.runInNewContext(v.slice(a, b) + ';gvPump', ctx), slot: ctx.GV.m[202701], log, waits, swap: () => { ctx.GV.m = {}; }, left: () => replies.length};
}
test('한 달 읽기: 확장 연결이 끊기면 3초 뒤 한 번만 더 읽고, 그래도 안 되면 알리고 기록한다', async () => {
  const ok = pump([{ok: false, error: 'disconnected'}, {ok: true}]); await ok.run();
  assert.deepEqual([ok.slot.busy, ok.slot.err, ok.log.length, ok.waits.length, ok.waits[0][1]], [true, '', 0, 1, 3000], '기다리는 동안에는 오류로 보이지 않는다');
  await ok.run(); assert.equal(ok.slot.busy, true, '그 사이 다른 일로 불려도 3초 전에는 다시 읽지 않는다');
  const again = async p => { p.waits[0][0](); await new Promise(r => setTimeout(r, 5)); };
  await again(ok); assert.deepEqual([ok.slot.busy, ok.slot.err, !!ok.slot.data, ok.log.length], [false, '', true, 0]);
  const bad = pump([{ok: false, error: 'no-extension'}, {ok: false, error: 'disconnected'}]); await bad.run(); await again(bad);
  assert.deepEqual([bad.slot.busy, bad.slot.err, bad.waits.length, bad.log.join()], [false, '끊김', 1, 'gcal.month disconnected']);
  const moved = pump([{ok: false, error: 'disconnected'}, {ok: true}]); await moved.run(); moved.swap(); await again(moved); assert.equal(moved.left(), 1, '기다리는 사이 계정이나 설정이 바뀌면 옛 조회를 이어 하지 않는다');
  const slow = pump([{ok: false, error: 'slow'}]); await slow.run(); assert.deepEqual([slow.slot.err, slow.waits.length], ['늦음', 0], '다른 오류는 되풀이하지 않는다');
});
