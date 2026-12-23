// 구글 캘린더 대조: 지금 구글에 로그인된 계정이 설정한 내 구글 계정과 다르면 결과를 반영하지 않는지 확인한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const read = p => fs.readFile(new URL(p, root), 'utf8');
const bgSrc = await read('src/live/ext/background.js');

const listeners = () => { const a = []; return {add: fn => a.push(fn), fire: (...x) => a.forEach(f => f(...x)), list: a}; };
function fakePort(name = 'gcal-read') {
  const onMsg = listeners(), onDis = listeners(), sent = [];
  return {name, sender: {origin: 'https://gw.bwyf.or.kr'}, sent, onMessage: {addListener: onMsg.add}, onDisconnect: {addListener: onDis.add},
    postMessage: m => sent.push(m), disconnect() { onDis.fire(); }, _msg: m => onMsg.fire(m)};
}
// accountOf(ymd) → 그 날짜를 읽을 때 화면에 보이는 로그인 계정('' = 찾지 못함)
async function loadBackground(accountOf, {speed = 40} = {}) {
  // speed: 시간 제한(15초·30초)까지 기다리는 시험을 빨리 끝내기 위해 확장 안의 시계와 대기를 함께 빠르게 돌린다.
  const t0 = Date.now(), Clock = speed === 1 ? Date : class extends Date { static now() { return t0 + (Date.now() - t0) * speed; } };
  const onConnect = listeners(), onUpdated = listeners(), created = [], removed = [];
  let tabSeq = 0;
  const chrome = {
    runtime: {onConnect: {addListener: onConnect.add}},
    tabs: {
      onUpdated: {addListener: onUpdated.add, removeListener: () => {}},
      create: async o => { const t = {id: ++tabSeq, url: o.url, active: o.active}; created.push(t); return t; },
      update: async (id, o) => { const t = created.find(x => x.id === id); t.url = o.url; },
      remove: async id => { removed.push(id); },
    },
    scripting: {executeScript: async ({target}) => {
      const t = created.find(x => x.id === target.tabId);
      const m = t.url.match(/day\/(\d+)\/(\d+)\/(\d+)/);
      const ymd = m ? m[1] + String(m[2]).padStart(2, '0') + String(m[3]).padStart(2, '0') : '';
      return [{result: {texts: ['09:00~18:00, 관내출장, ' + ymd], host: 'calendar.google.com', href: t.url, main: true, account: accountOf(ymd)}}];
    }},
  };
  const ctx = vm.createContext({chrome, setTimeout: (f, ms) => setTimeout(f, ms / speed), clearTimeout, Date: Clock, JSON, Promise, Array, Set, Object, Error, URL, RegExp, String});
  vm.runInContext(bgSrc, ctx, {filename: 'background.js'});
  return {connect: p => onConnect.fire(p), created, removed};
}
const until = async (fn, ms = 45000) => { const t0 = Date.now(); while (!fn()) { if (Date.now() - t0 > ms) throw new Error('timeout'); await new Promise(r => setTimeout(r, 20)); } };
async function run(accountOf, msg) {
  const bg = await loadBackground(accountOf), port = fakePort();
  bg.connect(port); port._msg(msg);
  await until(() => port.sent.some(m => m.type === 'result'));
  return {res: port.sent.find(m => m.type === 'result'), bg};
}
const DATES = ['20261117', '20261118'];

test('설정한 구글 계정과 같으면 읽은 결과와 계정을 돌려준다', async () => {
  const {res} = await run(() => 'me@example.com', {dates: DATES, want: 'Me@Example.com'});
  assert.equal(res.ok, true);
  assert.equal(res.account, 'me@example.com');
  assert.deepEqual(Object.keys(res.days).sort(), DATES);
  assert.equal(res.accountVerified, true);
});

test('다른 구글 계정이 열려 있으면 결과를 돌려주지 않고 읽기를 멈추며 탭을 닫는다', async () => {
  const {res, bg} = await run(() => 'other@example.com', {dates: DATES, want: 'me@example.com'});
  assert.equal(res.ok, false);
  assert.equal(res.error, 'account');
  assert.equal(res.account, 'other@example.com');
  assert.equal(res.want, 'me@example.com');
  assert.equal(res.days, undefined, '다른 사람의 일정은 넘기지 않는다');
  assert.deepEqual(bg.removed.sort(), bg.created.map(t => t.id).sort(), '연 탭은 모두 닫는다');
});

test('계정을 화면에서 찾지 못하면 읽되 계정은 빈 글자로 알려 준다(검증하지 못했다고 표시할 수 있게)', async () => {
  const {res} = await run(() => '', {dates: DATES, want: 'me@example.com'});
  assert.equal(res.ok, true); assert.equal(res.account, ''); assert.equal(res.accountVerified, false);
});

test('설정한 계정이 없으면 비교하지 않고 읽은 계정만 알려 준다', async () => {
  const {res} = await run(() => 'any@example.com', {dates: DATES});
  assert.equal(res.ok, true); assert.equal(res.account, 'any@example.com');
});

test('이메일 모양이 아닌 want는 무시한다', async () => {
  for (const want of ['not-an-email', '<script>', 'a@b', 'x'.repeat(250) + '@example.com', 5, null]) {
    const {res} = await run(() => 'any@example.com', {dates: ['20261117'], want});
    assert.equal(res.ok, true, String(want).slice(0, 20));
  }
});

test('읽는 도중 계정이 바뀌면 오류로 알린다', async () => {
  const {res} = await run(ymd => ymd === '20261117' ? 'a@example.com' : 'b@example.com', {dates: DATES});
  assert.equal(res.ok, false); assert.equal(res.error, 'account-mixed');
});

test('브리지는 want를 확장 프로그램으로 전달하고 want가 없으면 빈 글자를 보낸다', async () => {
  const bridge = await read('src/live/ext/bridge.js');
  assert.match(bridge, /want: typeof m\.want === 'string' \? m\.want\.slice\(0, 200\) : ''/);
});

test('화면: 대조를 요청할 때 설정한 구글 이메일을 보내고, 계정이 다르면 결과를 반영하지 않으며, 확인하지 못한 경우를 알린다', async () => {
  const src = await read('src/live/wc/schedule/gsync.js');
  assert.ok(src.includes("want = String(gsyncCfg().email || '').trim().toLowerCase()"));
  assert.ok(src.includes("bwyfgw: 'gcal-read', id, dates, careful: !!careful, want"));
  const iAcct = src.indexOf("failed.error === 'account'"), iImport = src.indexOf('out = gsyncImport');
  assert.ok(iAcct > 0 && iImport > 0);
  assert.ok(src.includes('결과를 반영하지 않았습니다'));
  assert.ok(src.includes('로그인된 구글 계정을 화면에서 확인하지 못했습니다'));
  assert.ok(src.includes('설정에 내 구글 계정이 없어 내 계정이 맞는지 확인하지 못했습니다'));
  // 계정이 다른 경우는 가져오기(gsyncImport)에 닿기 전에 끝난다: 오류 처리 줄은 반복문 뒤, 반영(out)을 쓰는 줄보다 앞이 아니라 반복문 안의 r.ok 검사에서 막힌다
  assert.ok(src.includes("if (!r.ok) { failed = r; break; }"));
  assert.ok(src.includes("r.accountVerified !== true"));
});

test('사용자가 바뀌면 앞 계정의 구글 대조 화면 상태를 지운다', async () => {
  const storage = await read('src/live/wc/core/storage.js');
  const m = /function clearUserViews\(\) \{[\s\S]*?\n  \}/.exec(storage);
  assert.ok(m && m[0].includes('S.gsync = null'));
});

test('계정을 확인하지 못한 날의 일정은 돌려주지 않고, 모두 확인하지 못하면 일찍 멈추고 계정 검증이 실패한다', async () => {
  const {res} = await run(d => d === '20261117' ? 'me@example.com' : '', {dates:DATES,want:'me@example.com'});
  assert.equal(res.ok,true); assert.equal(res.account,'me@example.com'); assert.equal(res.accountVerified,true);
  assert.equal(res.days['20261118'],null,'누구의 일정인지 모르는 날은 읽지 못한 날이다'); assert.equal(res.days['20261117'].length,1);
  const all = Array.from({length:12},(_,i)=>`202611${10+i}`), none = await run(() => '', {dates:all,want:'me@example.com'});
  assert.equal(none.res.accountVerified,false); assert.equal(none.res.account,''); assert.ok(Object.keys(none.res.days).length < all.length,'나머지 날은 읽지 않는다');
});
