// 구글 캘린더 고르기: 확장이 구글 설정 화면에서 "내 캘린더 목록(이름·ID·색)"만 읽어 오고, 다리(bridge)가 그 요청만 중계하는지 확인한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const read = p => fs.readFile(new URL(p, root), 'utf8');
const bgSrc = await read('src/live/ext/background.js');
const bridgeSrc = await read('src/live/ext/bridge.js');

const listeners = () => { const a = []; return {add: fn => a.push(fn), fire: (...x) => a.forEach(f => f(...x)), list: a}; };
function fakePort(name = 'gcal-list', origin = 'https://gw.bwyf.or.kr') {
  const onMsg = listeners(), onDis = listeners(), sent = [];
  return {name, sender: {origin}, sent, onMessage: {addListener: onMsg.add}, onDisconnect: {addListener: onDis.add},
    postMessage: m => sent.push(m), disconnect() { onDis.fire(); }, _msg: m => onMsg.fire(m)};
}
const b64 = s => Buffer.from(s).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function loadBackground(page, {speed = 40} = {}) {
  // speed: 시간 제한까지 기다리는 시험을 빨리 끝내기 위해 확장 안의 시계와 대기를 함께 빠르게 돌린다.
  const t0 = Date.now(), Clock = speed === 1 ? Date : class extends Date { static now() { return t0 + (Date.now() - t0) * speed; } };
  const onConnect = listeners(), created = [], removed = [];
  let tabSeq = 0;
  const chrome = {
    runtime: {onConnect: {addListener: onConnect.add}},
    tabs: {
      create: async o => { const t = {id: ++tabSeq, url: o.url, active: o.active}; created.push(t); return t; },
      remove: async id => { removed.push(id); },
    },
    scripting: {executeScript: async () => [{result: page}]},
  };
  const ctx = vm.createContext({chrome, setTimeout: (f, ms) => setTimeout(f, ms / speed), clearTimeout, Date: Clock, JSON, Promise, Array, Set, Object, Error, URL, RegExp, String, atob: s => Buffer.from(s, 'base64').toString('binary'), Math});
  vm.runInContext(bgSrc, ctx, {filename: 'background.js'});
  return {connect: p => onConnect.fire(p), created, removed, ctx};
}
const until = async (fn, ms = 20000) => { const t0 = Date.now(); while (!fn()) { if (Date.now() - t0 > ms) throw new Error('timeout'); await new Promise(r => setTimeout(r, 20)); } };
async function run(page, msg) {
  const bg = await loadBackground(page), port = fakePort();
  bg.connect(port); port._msg(msg);
  await until(() => port.sent.some(m => m.type === 'result'));
  return {res: port.sent.find(m => m.type === 'result'), bg};
}
const CALS = [
  {id: 'me@example.com', name: '1 Daily', color: '#e7ba51', hidden: false},
  {id: 'abc@group.calendar.google.com', name: '2 Growth', color: '#489160', hidden: false},
  {id: 'abc@group.calendar.google.com', name: '중복', color: '#000000', hidden: false},
  {id: 'bad id <script>', name: '이상한 ID', color: '#111111', hidden: false},
  {id: 'ko.south_korea#holiday@group.v.calendar.google.com', name: '공휴일', color: 'rgb(1,2,3)', hidden: true},
];

test('설정 화면에서 읽은 캘린더만 이름·ID·색·숨김 여부로 돌려주고, 형식이 틀리거나 중복된 ID는 버리며, 탭을 닫는다', async () => {
  const {res, bg} = await run({cals: CALS, account: 'me@example.com', host: 'calendar.google.com', href: 'https://calendar.google.com/calendar/u/0/r/settings'}, {want: 'Me@Example.com'});
  assert.equal(res.ok, true);
  assert.deepEqual([...res.calendars].map(c => c.id), ['me@example.com', 'abc@group.calendar.google.com', 'ko.south_korea#holiday@group.v.calendar.google.com']);
  assert.deepEqual([...res.calendars].map(c => c.color), ['#e7ba51', '#489160', ''], '6자리 16진수가 아닌 색은 비운다');
  assert.equal(res.calendars[2].hidden, true);
  assert.equal(res.account, 'me@example.com');
  assert.equal(res.accountVerified, true);
  assert.deepEqual(bg.created.map(t => [t.url, t.active]), [['https://calendar.google.com/calendar/u/0/r/settings', false]], '보이지 않는 탭으로 설정 화면만 연다');
  assert.deepEqual(bg.removed, bg.created.map(t => t.id));
});

test('다른 구글 계정이 열려 있으면 그 계정의 목록을 돌려주지 않는다', async () => {
  const {res} = await run({cals: CALS, account: 'other@example.com', host: 'calendar.google.com'}, {want: 'me@example.com'});
  assert.equal(res.ok, false); assert.equal(res.error, 'account'); assert.equal(res.account, 'other@example.com');
  assert.equal(res.calendars, undefined);
});

test('계정을 화면에서 찾지 못하면 읽되 검증하지 못했다고 알린다', async () => {
  const {res} = await run({cals: CALS, account: '', host: 'calendar.google.com'}, {want: 'me@example.com'});
  assert.equal(res.ok, true); assert.equal(res.accountVerified, false);
});

test('구글 로그인 화면으로 넘어가면 login 오류', async () => {
  const {res, bg} = await run({cals: [], account: '', host: 'accounts.google.com'}, {want: 'me@example.com'});
  assert.deepEqual([res.ok, res.error], [false, 'login']);
  assert.deepEqual(bg.removed, bg.created.map(t => t.id));
});

test('그룹웨어가 아닌 곳에서 온 연결은 거절한다', async () => {
  const bg = await loadBackground({cals: CALS, account: '', host: 'calendar.google.com'});
  const p = fakePort('gcal-list', 'https://evil.example'); let dis = false; p.disconnect = () => { dis = true; };
  bg.connect(p); assert.equal(dis, true);
});

test('readCalList: 줄 항목의 base64 ID를 풀고 이름·색·숨김(눈 모양 아이콘)을 읽는다', async () => {
  const item = (id, name, rgb, icon) => ({
    getAttribute: k => ({'data-calendarid': b64(id), 'aria-label': name}[k] || ''),
    querySelector: sel => sel === 'i' ? (icon ? {textContent: icon} : null) : {style: {backgroundColor: rgb}, _rgb: rgb},
  });
  const bg = await loadBackground({});
  bg.ctx.document = {querySelectorAll: sel => sel.includes('treeitem') ? [item('me@example.com', ' 1 Daily ', 'rgb(231, 186, 81)', 'visibility'), item('x@group.calendar.google.com', 'X', 'rgb(0, 0, 255)', 'visibility_off')] : []};
  bg.ctx.location = {host: 'calendar.google.com', href: 'https://calendar.google.com/calendar/u/0/r/settings'};
  bg.ctx.getComputedStyle = el => ({backgroundColor: el._rgb});
  const out = vm.runInContext('readCalList()', bg.ctx);
  assert.deepEqual(JSON.parse(JSON.stringify(out.cals)), [
    {id: 'me@example.com', name: '1 Daily', color: '#e7ba51', hidden: false},
    {id: 'x@group.calendar.google.com', name: 'X', color: '#0000ff', hidden: true},
  ]);
});

test('bridge: gcal-list 요청만 gcal-list 연결로 중계하고 같은 id로 답한다', async () => {
  const posted = [], handlers = [], attrs = {};
  const port = fakePort('x');
  const win = {top: null, addEventListener: (t, f) => { if (t === 'message') handlers.push(f); }, postMessage: (m, o) => posted.push([m, o])};
  win.top = win;
  let connectedAs = '';
  const ctx = vm.createContext({window: win, document: {documentElement: {setAttribute: (k, v) => { attrs[k] = v; }}}, location: {origin: 'https://gw.bwyf.or.kr'}, chrome: {runtime: {connect: o => { connectedAs = o.name; return port; }}}, Object, Array});
  vm.runInContext(bridgeSrc, ctx, {filename: 'bridge.js'});
  assert.equal(attrs['data-bwyfgw-gcal-list'], '1', '화면이 목록 읽기 지원을 알아볼 수 있다');
  const send = (data, o = {}) => handlers[0]({source: win, origin: 'https://gw.bwyf.or.kr', data, ...o});
  send({bwyfgw: 'gcal-list', id: 'l1', want: 'me@example.com'}, {origin: 'https://evil.example'});
  assert.equal(port.sent.length, 0, '다른 출처는 무시');
  send({bwyfgw: 'gcal-list', id: 'l1', want: 'me@example.com'});
  assert.equal(connectedAs, 'gcal-list');
  assert.equal(JSON.stringify(port.sent[0]), JSON.stringify({want: 'me@example.com'}));
  port._msg({type: 'progress'}); port._msg({type: 'result', ok: true, calendars: []}); port._msg({type: 'result', ok: false});
  assert.deepEqual(posted.map(([m, o]) => [m.bwyfgw, m.id, m.type, o]), [['gcal-reply', 'l1', 'result', 'https://gw.bwyf.or.kr']], '결과는 한 번만 답한다');
});
