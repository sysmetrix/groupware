import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => fs.readFile(path.join(root, 'src', 'live', 'ext', f), 'utf8');
const listeners = () => { const a = []; return {add: fn => a.push(fn), fire: (...x) => a.forEach(f => f(...x)), list: a}; };

function fakePort(origin, name = 'gcal-read') {
  const onMsg = listeners(), onDis = listeners(), sent = [];
  return {name, sender: {origin}, sent, onMessage: {addListener: onMsg.add}, onDisconnect: {addListener: onDis.add},
    postMessage: m => sent.push(m), disconnect() { onDis.fire(); }, _msg: m => onMsg.fire(m), _dis: () => onDis.fire()};
}

async function loadBackground(dayTexts, {landed = u => u, title = '', speed = 1, paint = () => true} = {}) {
  // speed: 시간 제한까지 기다리는 시험을 빨리 끝내기 위해 확장 안의 시계와 대기를 함께 빠르게 돌린다.
  const t0 = Date.now(), Clock = speed === 1 ? Date : class extends Date { static now() { return t0 + (Date.now() - t0) * speed; } };
  const onConnect = listeners(), onUpdated = listeners(), created = [], removed = [], visited = [];
  let tabSeq = 0;
  const chrome = {
    runtime: {onConnect: {addListener: onConnect.add}},
    tabs: {
      onUpdated: {addListener: onUpdated.add, removeListener: fn => { const i = onUpdated.list.indexOf(fn); if (i >= 0) onUpdated.list.splice(i, 1); }},
      create: async o => { const t = {id: ++tabSeq, url: o.url, active: o.active}; created.push(t); return t; },
      update: async (id, o) => { visited.push(o.url); const t = created.find(x => x.id === id); t.url = o.url; setTimeout(() => onUpdated.fire(id, {status: 'complete'}), 0); },
      remove: async id => { removed.push(id); },
    },
    scripting: {executeScript: async ({target}) => {
      const t = created.find(x => x.id === target.tabId);
      const m = t.url.match(/day\/(\d+)\/(\d+)\/(\d+)/);
      const ymd = m ? m[1] + String(m[2]).padStart(2, '0') + String(m[3]).padStart(2, '0') : '';
      const spec = dayTexts[ymd];
      if (spec === 'login') return [{result: {texts: [], host: 'accounts.google.com', main: true}}];
      const drawn = paint(ymd, visited.filter(u => u === t.url).length); // 덜 그려진 화면: 계정 단추도 일정도 아직 없다
      return [{result: {texts: drawn ? spec || [] : [], host: 'calendar.google.com', href: landed(t.url), title, main: true, account: drawn ? 'me@gmail.com' : ''}}];
    }},
  };
  const ctx = vm.createContext({chrome, setTimeout: (f, ms) => setTimeout(f, ms / speed), clearTimeout, Date: Clock, JSON, Promise, Array, Set, Object, Error, URL, RegExp, String});
  vm.runInContext(await read('background.js'), ctx, {filename: 'background.js'});
  return {connect: p => onConnect.fire(p), created, removed, visited};
}
const until = async (fn, ms = 15000) => { const t0 = Date.now(); while (!fn()) { if (Date.now() - t0 > ms) throw new Error('timeout'); await new Promise(r => setTimeout(r, 20)); } };

test('background: reads the requested day views in hidden tabs and closes them', async () => {
  const ev = '09:00~15:00, 관내출장(5), 캘린더: 5 BWYF 근태, 위치 없음, 2026년 11월 17일';
  const bg = await loadBackground({20261117: [ev], 20261119: [ev, 'x']});
  const port = fakePort('https://gw.bwyf.or.kr');
  bg.connect(port);
  port._msg({dates: ['20261119', '20261117', '20261117']});
  await until(() => port.sent.some(m => m.type === 'result'));
  const res = port.sent.find(m => m.type === 'result');
  assert.equal(res.ok, true);
  assert.deepEqual(Object.keys(res.days).sort(), ['20261117', '20261119']);
  assert.deepEqual(res.days['20261117'], [ev]);
  assert.ok(bg.created.every(t => t.active === false), 'tabs open in the background');
  assert.deepEqual(bg.removed.sort(), bg.created.map(t => t.id).sort(), 'every opened tab is closed');
  assert.ok(bg.visited.every(u => /^https:\/\/calendar\.google\.com\/calendar\/u\/0\/r\/day\/\d{4}\/\d+\/\d+\?pli=1$/.test(u)), 'only calendar day views');
  assert.ok(port.sent.some(m => m.type === 'progress' && m.total === 2));
});

test('background: 구글이 날짜를 뗀 오늘 주소는 화면 제목의 날짜가 맞을 때만 받아들인다', async () => {
  const ev = '09:00~18:00, 관내출장(8), 캘린더: 5 BWYF 근태, 위치 없음, 2026년 12월 22일 관내출장(8) 09:00~18:00';
  const run = async (ymd, title) => {
    const bg = await loadBackground({[ymd]: [ev]}, {landed: () => 'https://calendar.google.com/calendar/u/0/r/day?pli=1', title, speed: 40});
    const port = fakePort('https://gw.bwyf.or.kr'); bg.connect(port); port._msg({dates: [ymd]});
    await until(() => port.sent.some(m => m.type === 'result'));
    return port.sent.at(-1).days[ymd];
  };
  assert.deepEqual(await run('20261222', 'Google Calendar - 2026년 12월 22일 (화요일), 오늘'), [ev]);
  assert.equal(await run('20261223', 'Google Calendar - 2026년 12월 22일 (화요일), 오늘'), null, '자정을 넘겨도 어제 화면을 오늘 것으로 받지 않는다');
  assert.equal(await run('20261222', 'Google Calendar'), null, '날짜를 확인할 수 없으면 확인하지 못한 날로 둔다');
});

test('background: 덜 그려진 화면을 일정 없는 날로 받지 않고, 다른 날의 결과와 계정 확인은 살린다', async () => {
  const ev = '09:00~18:00, 관내출장(8), 캘린더: 5 BWYF 근태, 위치 없음, 2026년 12월 24일 관내출장(8) 09:00~18:00';
  const bg = await loadBackground({20261223: [], 20261224: [ev], 20270106: [ev]}, {speed: 40, paint: d => d !== '20270106'});
  const port = fakePort('https://gw.bwyf.or.kr'); bg.connect(port); port._msg({dates: ['20261223', '20261224', '20270106']});
  await until(() => port.sent.some(m => m.type === 'result'));
  const res = port.sent.at(-1);
  assert.deepEqual(JSON.parse(JSON.stringify([res.days['20261223'], res.days['20261224'], res.days['20270106']])), [[], [ev], null]);
  assert.equal(res.why['20270106'], 'no-account'); assert.equal(res.accountVerified, true, '한 날을 못 읽었다고 전체 대조를 버리지 않는다');
});

test('background: rejects other origins, bad dates, too many dates; reports login', async () => {
  const bg = await loadBackground({20261117: 'login'});
  const foreign = fakePort('https://evil.example');
  let disconnected = false; foreign.disconnect = () => { disconnected = true; };
  bg.connect(foreign); assert.equal(disconnected, true);
  for (const dates of [[], ['2026-11-17'], ['20261317'], ['20190101'], Array.from({length: 61}, (_, i) => `2026${String(1 + Math.floor(i / 28)).padStart(2, '0')}${String(1 + i % 28).padStart(2, '0')}`)]) {
    const p = fakePort('https://gw.bwyf.or.kr'); bg.connect(p); p._msg({dates});
    await until(() => p.sent.length);
    assert.deepEqual([p.sent[0].ok, p.sent[0].error], [false, 'bad-dates'], JSON.stringify(dates).slice(0, 40));
  }
  assert.equal(bg.created.length, 0, 'no tab opened for rejected requests');
  const p = fakePort('https://gw.bwyf.or.kr'); bg.connect(p); p._msg({dates: ['20261117']});
  await until(() => p.sent.some(m => m.type === 'result'));
  assert.deepEqual([p.sent.at(-1).ok, p.sent.at(-1).error], [false, 'login']);
  assert.equal(bg.removed.length, bg.created.length);
});

test('bridge: marks the page, relays only well-formed requests and replies to the same id', async () => {
  const posted = [], handlers = [], attrs = {};
  const port = fakePort('x');
  const win = {top: null, addEventListener: (t, f) => { if (t === 'message') handlers.push(f); }, postMessage: (m, o) => posted.push([m, o])};
  win.top = win;
  const ctx = vm.createContext({window: win, document: {documentElement: {setAttribute: (k, v) => { attrs[k] = v; }}}, location: {origin: 'https://gw.bwyf.or.kr'}, chrome: {runtime: {connect: () => port}}, Object, Array});
  vm.runInContext(await read('bridge.js'), ctx, {filename: 'bridge.js'});
  assert.equal(attrs['data-bwyfgw-gcal'], '1');
  const send = (data, o = {}) => handlers[0]({source: win, origin: 'https://gw.bwyf.or.kr', data, ...o});
  send({bwyfgw: 'gcal-read', id: 'a', dates: 'nope'}); send({bwyfgw: 'other', id: 'a', dates: []}); send({bwyfgw: 'gcal-read', id: 'a', dates: []}, {origin: 'https://evil.example'}); send({bwyfgw: 'gcal-read', id: 'a', dates: []}, {source: {}});
  assert.equal(port.sent.length, 0, 'ignored: wrong shape, wrong type, foreign origin, foreign source');
  send({bwyfgw: 'gcal-read', id: 'req1', dates: ['20261117', '<script>', 5]});
  assert.equal(JSON.stringify(port.sent[0]), JSON.stringify({dates: ['20261117'], careful: false, want: ''}));
  port._msg({type: 'progress', done: 1, total: 2}); port._msg({type: 'result', ok: true, days: {20261117: []}});
  assert.deepEqual(posted.map(([m, o]) => [m.bwyfgw, m.id, m.type, o]), [['gcal-reply', 'req1', 'progress', 'https://gw.bwyf.or.kr'], ['gcal-reply', 'req1', 'result', 'https://gw.bwyf.or.kr']]);
});
