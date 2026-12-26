// 홈 관련 뉴스: 확장이 Google 뉴스 RSS 를 직접 받아 주고, 다리(bridge)는 검색어만 중계하는지 확인한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const read = p => fs.readFile(new URL(p, root), 'utf8');
const bgSrc = await read('src/live/ext/background.js');
const bridgeSrc = await read('src/live/ext/bridge.js');
const build = await read('scripts/live-build.mjs');
const outlook = await read('src/live/wc/outlook/outlook.js');

const listeners = () => { const a = []; return {add: fn => a.push(fn), fire: (...x) => a.forEach(f => f(...x))}; };
function fakePort(name, origin = 'https://gw.bwyf.or.kr') {
  const onMsg = listeners(), onDis = listeners(), sent = [];
  return {name, sender: {origin}, sent, onMessage: {addListener: onMsg.add}, onDisconnect: {addListener: onDis.add}, postMessage: m => sent.push(m), disconnect() { onDis.fire(); }, _msg: m => onMsg.fire(m)};
}
function loadBackground(fetchImpl) {
  const onConnect = listeners();
  const chrome = {runtime: {onConnect: {addListener: onConnect.add}}, tabs: {}, scripting: {}};
  const ctx = vm.createContext({chrome, setTimeout, clearTimeout, Date, JSON, Promise, Array, Set, Object, Error, URL, RegExp, String, Math, AbortController, fetch: fetchImpl, atob: s => Buffer.from(s, 'base64').toString('binary')});
  vm.runInContext(bgSrc, ctx, {filename: 'background.js'});
  return {connect: p => onConnect.fire(p)};
}
const until = async (fn, ms = 3000) => { const t0 = Date.now(); while (!fn()) { if (Date.now() - t0 > ms) throw new Error('timeout'); await new Promise(r => setTimeout(r, 10)); } };

test('확장: 검색어만 받아 Google 뉴스 RSS 주소를 직접 만들어 읽는다(쿠키 없이)', async () => {
  const calls = [];
  const bg = loadBackground(async (url, o) => { calls.push([url, o]); return {ok: true, status: 200, text: async () => '<rss><channel><item><title>가</title></item></channel></rss>'}; });
  const port = fakePort('news-read'); bg.connect(port); port._msg({query: '청소년 정책', url: 'https://evil.example/'});
  await until(() => port.sent.length);
  assert.equal(port.sent[0].ok, true);
  assert.match(port.sent[0].text, /<rss>/);
  assert.equal(calls.length, 1);
  assert.ok(calls[0][0].startsWith('https://news.google.com/rss/search?q=' + encodeURIComponent('청소년 정책') + '&hl=ko'), calls[0][0]);
  assert.equal(calls[0][1].credentials, 'omit');
});

test('확장: 다른 출처 연결·빈 검색어·너무 긴 검색어·서버 오류는 받지 않거나 오류로 돌려준다', async () => {
  const calls = [];
  const bg = loadBackground(async url => { calls.push(url); return {ok: false, status: 503, text: async () => ''}; });
  const evil = fakePort('news-read', 'https://evil.example'); let dis = false; evil.disconnect = () => { dis = true; };
  bg.connect(evil); assert.equal(dis, true);
  const p1 = fakePort('news-read'); bg.connect(p1); p1._msg({query: '   '}); await until(() => p1.sent.length); assert.equal(p1.sent[0].error, 'bad-query');
  const p2 = fakePort('news-read'); bg.connect(p2); p2._msg({query: '가'.repeat(121)}); await until(() => p2.sent.length); assert.equal(p2.sent[0].error, 'bad-query');
  assert.equal(calls.length, 0);
  const p3 = fakePort('news-read'); bg.connect(p3); p3._msg({query: '청소년'}); await until(() => p3.sent.length); assert.equal(p3.sent[0].error, 'http-503');
});

test('다리: news-read 는 검색어만 news-read 연결로 중계하고 같은 id 로 한 번만 답한다', () => {
  const posted = [], handlers = [], attrs = {};
  const port = fakePort('x');
  const win = {top: null, addEventListener: (t, f) => { if (t === 'message') handlers.push(f); }, postMessage: (m, o) => posted.push([m, o])};
  win.top = win;
  let connectedAs = '';
  const ctx = vm.createContext({window: win, document: {documentElement: {setAttribute: (k, v) => { attrs[k] = v; }, getAttribute: k => attrs[k]}}, location: {origin: 'https://gw.bwyf.or.kr'}, chrome: {runtime: {connect: o => { connectedAs = o.name; return port; }, getManifest: () => ({version: '1.150.0'})}}, Object, Math, Date, String});
  vm.runInContext(bridgeSrc, ctx, {filename: 'bridge.js'});
  assert.equal(attrs['data-bwyfgw-news'], '1', '화면이 뉴스 직접 받기 지원을 알아볼 수 있다');
  const send = (data, o = {}) => handlers[0]({source: win, origin: 'https://gw.bwyf.or.kr', data, ...o});
  send({bwyfgw: 'news-read', id: 'n1', query: '청소년'}, {origin: 'https://evil.example'});
  assert.equal(connectedAs, '', '다른 출처는 무시');
  send({bwyfgw: 'news-read', id: 'n1', query: ''});
  assert.equal(connectedAs, '', '빈 검색어는 무시');
  send({bwyfgw: 'news-read', id: 'n1', query: '청소년', url: 'https://evil.example/'});
  assert.equal(connectedAs, 'news-read');
  assert.equal(JSON.stringify(port.sent[0]), JSON.stringify({query: '청소년'}));
  port._msg({type: 'result', ok: true, text: '<rss/>'}); port._msg({type: 'result', ok: false});
  assert.deepEqual(posted.map(([m, o]) => [m.bwyfgw, m.id, m.type, m.ok, o]), [['news-reply', 'n1', 'result', true, 'https://gw.bwyf.or.kr']]);
});

test('매니페스트에 Google 뉴스 호스트 권한이 있고, 화면은 확장이 되는 판에서만 확장 경로를 먼저 쓴다', () => {
  assert.match(build, /host_permissions: \[[^\]]*'https:\/\/news\.google\.com\/\*'/);
  assert.match(outlook, /data-bwyfgw-news/);
  assert.match(outlook, /if \(olExtNewsOk\(\)\)/);
});
