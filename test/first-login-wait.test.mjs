// 첫 로그인 직후: 그룹웨어 화면·로그인 정보가 늦게 준비돼도 조회가 비지 않고, 개인 할 일도 저절로 읽힌다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';

const ORIGIN = 'https://gw.bwyf.or.kr';
const ME = {ucUserInfo: {empSeq: '1', groupSeq: 'g', compSeq: 'c', bizSeq: 'b', deptSeq: 'd', loginId: 'u', empName: '홍길동', emailAdd: 'me', emailDomain: 'example.or.kr'}};
const read = p => fs.readFile(new URL(`../${p}`, import.meta.url), 'utf8');

async function load({loggedIn, appReady, moduleReady = true, skew = () => 0}) {
  const src = await read('src/live/collector.browser.js');
  const posts = [];
  const client = {call() {}, post: (p, body) => { posts.push(p); return Promise.resolve({resultCode: 0, resultData: {todoList: [], totalCnt: 0}}); }};
  const req = () => ({A: client});
  const signer = {42: function signer() { return 'wehago-sign getTransactionId'; }};
  req.m = moduleReady === true ? signer : {};
  if (typeof moduleReady === 'number') setTimeout(() => { req.m = signer; }, moduleReady);
  const window = {};
  const sandbox = {window, location: {origin: ORIGIN}, navigator: {userActivation: {isActive: false}}, performance: {now: () => 0}, Intl, Date: class extends Date { static now() { return Date.now() + skew(); } }, JSON, Promise, setTimeout, clearTimeout, console,
    sessionStorage: {getItem: () => (loggedIn() ? JSON.stringify(ME) : null)}};
  const mountApp = () => { window.webpackChunkklago_ui_gw = {push: ([, , cb]) => cb(req)}; };
  if (appReady === true) mountApp(); else setTimeout(mountApp, appReady);
  vm.createContext(sandbox); vm.runInContext(src, sandbox);
  return {api: window.BWYFGW, posts};
}

test('로그인 정보가 늦게 생겨도 개인 할 일 조회는 기다렸다가 성공한다', async () => {
  let t0 = Date.now();
  const {api, posts} = await load({loggedIn: () => Date.now() - t0 > 1200, appReady: true});
  t0 = Date.now();
  const r = await api.todoList();
  assert.ok(Array.isArray(r.todos));
  assert.ok(Date.now() - t0 >= 1200, '준비되기 전에는 기다린다');
  assert.equal(posts.length, 1);
});

test('그룹웨어 화면이 늦게 떠도(APP_NOT_LOADED) 읽기 조회는 기다렸다가 성공한다', async () => {
  let t0 = Date.now();
  const {api} = await load({loggedIn: () => true, appReady: 1000});
  t0 = Date.now();
  const r = await api.todoList();
  assert.ok(Array.isArray(r.todos));
});

test('쓰기는 기다리지 않고 바로 실패한다(사람이 화면을 연 뒤에만 하는 일)', async () => {
  const {api} = await load({loggedIn: () => false, appReady: true});
  const t = Date.now();
  await assert.rejects(api.todoCreate({title: 'x'}), e => e.code === 'NOT_LOGGED_IN');
  assert.ok(Date.now() - t < 600);
});

test('준비되지 않아도 아닌 오류(WRONG_ORIGIN 등)는 기다리지 않는다', async () => {
  const src = await read('src/live/collector.browser.js');
  assert.match(src, /isWaitingErr = e => !!e && \(e\.code === 'APP_NOT_LOADED' \|\| e\.code === 'NOT_LOGGED_IN'\)/);
});

test('기다리는 목록의 이름이 모두 실제 수집기 함수이고, 쓰기 함수는 들어 있지 않다', async () => {
  const src = await read('src/live/collector.browser.js');
  const names = src.match(/;\[([\w, ]+)\] = \[[\w, ]+\]\.map\(whenReady\);/)[1].split(', ');
  const {api} = await load({loggedIn: () => true, appReady: true});
  for (const n of names) assert.equal(typeof api[n], 'function', n);
  for (const w of ['collect', 'call', 'saveBlob', 'readAlert', 'mailDetail', 'todoCreate', 'todoUpdate', 'todoSetDone', 'todoSetProgress', 'todoSetImportance', 'todoDelete', 'todoLink', 'reserveResource', 'todoAttachmentFile']) assert.ok(!names.includes(w), `${w}는 기다림 목록에 넣지 않는다`);
});

test('자료 읽기가 성공하면 개인 할 일도 읽는다(저장해 둔 목록이 있어도 직접 누를 필요 없음)', async () => {
  const data = await read('src/live/wc/core/data.js');
  const handlers = await read('src/live/wc/todo/todo-handlers.js');
  assert.match(data, /if \(!discarded && typeof todoAfterRefresh === 'function'\) todoAfterRefresh\(\);/);
  assert.match(data, /\(S\.notLoadedTries \|\| 0\) < 20/);
  const wait = vm.runInNewContext(data.match(/const notReadyWait = [^\n]*\n/)[0] + 'notReadyWait'), all = Array.from({length: 20}, (_, i) => wait(i + 1));
  assert.deepEqual(all.slice(0, 10), [...Array(8).fill(500), 2500, 5000]); const sum = all.reduce((a, b) => a + b);
  assert.ok(sum >= 87000 && sum < 100000, '로그인 직후 늦게 뜨는 PC를 위해 전체로는 전처럼 약 1분 반을 기다린다');
  const fn = handlers.match(/function todoAfterRefresh\(\) \{[^\n]*\}/)[0];
  const calls = [];
  const run = (TD, ok = true) => { calls.length = 0; vm.runInNewContext(fn + '; todoAfterRefresh();', {TD, todoGwOk: () => ok, todoLoad: o => { calls.push(o); return Promise.resolve(); }}); return calls.length; };
  assert.equal(run({busy: null, lastLoad: 0, err: '', cached: true}), 1, '저장본만 있고 이 창에서 못 읽었으면 읽는다');
  assert.equal(run({busy: null, lastLoad: 5, err: 'x'}), 1, '앞서 실패했으면 다시 읽는다');
  assert.equal(run({busy: null, lastLoad: 5, err: ''}), 0, '이미 읽었으면 다시 읽지 않는다');
  assert.equal(run({busy: Promise.resolve(), lastLoad: 0, err: ''}), 0, '읽는 중이면 겹치지 않는다');
  assert.equal(run({busy: null, lastLoad: 0, err: ''}, false), 0, '수집기가 없으면 읽지 않는다');
});

test('화면을 연 직후 모듈이 덜 올라와 있으면 구조 변경으로 보지 않고 기다렸다 읽고, 30초가 지나면 구조 변경으로 알린다', async () => {
  const early = await load({loggedIn: () => true, appReady: true, moduleReady: 600});
  assert.ok(Array.isArray((await early.api.todoList()).todos));
  const t0 = Date.now(), late = await load({loggedIn: () => true, appReady: true, moduleReady: false, skew: () => (Date.now() - t0 > 500 ? 31000 : 0)});
  await assert.rejects(late.api.todoList(), e => e.code === 'CLIENT_NOT_FOUND');
});
