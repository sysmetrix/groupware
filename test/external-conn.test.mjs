// v1.178 설정 > 외부 연결: 확장(저장·권한·읽기 전용 조회)·다리(중계)·확장 설정 창(접속 허용)·화면 조각의 약속을 확인한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {setupAllow} from '../src/live/ext/agent-hub.js';

const root = new URL('../', import.meta.url);
const read = p => fs.readFile(new URL(p, root), 'utf8');
const bgSrc = await read('src/live/ext/background.js');
const bridgeSrc = await read('src/live/ext/bridge.js');
const conn = await read('src/live/wc/settings/external-conn.js');
const tool = await read('src/live/wc/chat/tools-external.js');

const listeners = () => { const a = []; return {add: fn => a.push(fn), fire: (...x) => a.forEach(f => f(...x))}; };
function fakePort(name, origin = 'https://gw.bwyf.or.kr') {
  const onMsg = listeners(), onDis = listeners(), sent = [];
  return {name, sender: {origin}, sent, onMessage: {addListener: onMsg.add}, onDisconnect: {addListener: onDis.add}, postMessage: m => sent.push(m), disconnect() { onDis.fire(); }, _msg: m => onMsg.fire(m)};
}
const until = async (fn, ms = 3000) => { const t0 = Date.now(); while (!fn()) { if (Date.now() - t0 > ms) throw new Error('timeout'); await new Promise(r => setTimeout(r, 10)); } };
function loadBackground({fetchImpl, granted = ['https://apis.example.go.kr/*']} = {}) {
  const onConnect = listeners(), store = {}, tabs = [], calls = [];
  const chrome = {runtime: {onConnect: {addListener: onConnect.add}, getURL: p => 'chrome-extension://abc/' + p}, tabs: {create: async o => { tabs.push(o.url); }}, scripting: {},
    storage: {local: {get: async k => ({[k]: store[k]}), set: async o => { Object.assign(store, JSON.parse(JSON.stringify(o))); }}},
    permissions: {contains: async ({origins}) => origins.every(o => granted.includes(o))}};
  const ctx = vm.createContext({chrome, setTimeout, clearTimeout, Date, JSON, Promise, Array, Set, Object, Error, URL, RegExp, String, Math, AbortController, TextDecoder, encodeURIComponent, decodeURIComponent,
    fetch: async (u, o) => { calls.push([u, o]); return fetchImpl ? fetchImpl(u, o) : {ok: true, status: 200, headers: {get: () => 'application/json'}, text: async () => '{"a":1}'}; }, atob: s => Buffer.from(s, 'base64').toString('binary')});
  vm.runInContext(bgSrc, ctx, {filename: 'background.js'});
  const ask = async (msg, origin) => { const p = fakePort('ext-conn', origin); onConnect.fire(p); p._msg(msg); await until(() => p.sent.length || p.disconnected); return p.sent[0]; };
  return {ask, store, tabs, calls, onConnect};
}
const api = (over = {}) => ({kind: 'api', name: '청소년통계', url: 'https://apis.example.go.kr/svc/getList', authIn: 'query', authName: 'serviceKey', key: 'SECRET+KEY/abc==', params: [{k: 'type', v: 'json'}], askParams: ['q', 'pageNo'], ...over});

test('확장: 연결을 저장해도 목록에는 키가 돌아오지 않고, 접속 허용 여부는 확장 권한으로 알려 준다', async () => {
  const bg = loadBackground();
  const s = await bg.ask({op: 'save', owner: 'u1', conn: api()});
  assert.equal(s.ok, true);
  assert.equal(s.list.length, 1);
  assert.equal(s.list[0].hasKey, true);
  assert.equal(s.list[0].perm, true);
  assert.ok(!JSON.stringify(s).includes('SECRET'), '응답에 키가 없어야 한다');
  const l = await bg.ask({op: 'list', owner: 'u1'});
  assert.ok(!JSON.stringify(l).includes('SECRET'));
  assert.equal((await bg.ask({op: 'list', owner: 'u2'})).list.length, 0, '계정마다 따로 보관한다');
  const other = await bg.ask({op: 'save', owner: 'u1', conn: api({name: '허용 없는 곳', url: 'https://other.example.org/x'})});
  assert.equal(other.list[1].perm, false);
});

test('확장: 주소·이름·키·매개변수를 엄격히 검사한다(사설 주소·쿼리·IP·같은 이름·10개 초과)', async () => {
  const bg = loadBackground();
  for (const url of ['http://apis.example.go.kr/x', 'https://127.0.0.1/x', 'https://localhost/x', 'https://a.example.org/x?k=1', 'https://a.example.org/x#h', 'https://user:pw@a.example.org/x', 'https://intranet/x', 'https://a.local/x', 'https://gw.bwyf.or.kr/x', 'https://[::1]/x', 'https://2130706433/x', 'https://a.example.org:6379/x', 'https://10-0-0-1.nip.io/x', 'https://printer.lan/x'])
    assert.equal((await bg.ask({op: 'save', owner: 'u1', conn: api({url})})).error, 'bad-input', url);
  assert.equal((await bg.ask({op: 'save', owner: 'u1', conn: api({name: ''})})).error, 'bad-input');
  assert.equal((await bg.ask({op: 'save', owner: 'u1', conn: api({key: ''})})).error, 'need-key');
  assert.equal((await bg.ask({op: 'save', owner: 'u1', conn: api({key: 'a\nb'})})).error, 'bad-key');
  assert.equal((await bg.ask({op: 'save', owner: 'u1', conn: api({authIn: 'header', authName: 'Cookie'})})).error, 'bad-auth');
  assert.equal((await bg.ask({op: 'save', owner: 'u1', conn: api({authIn: 'header', authName: 'X-HTTP-Method-Override'})})).error, 'bad-auth', '헤더 이름은 허용 목록만');
  assert.equal((await bg.ask({op: 'save', owner: 'u1', conn: api({key: 'short'})})).error, 'bad-key');
  assert.equal((await bg.ask({op: 'save', owner: 'u1', conn: api({params: [{k: 'type', v: 'a'}], askParams: ['type']})})).error, 'bad-params');
  assert.equal((await bg.ask({op: 'save', owner: 'u1', conn: api({params: [{k: 'serviceKey', v: 'x'}]})})).error, 'bad-params', '키 이름과 겹치는 고정 값은 막는다');
  assert.equal((await bg.ask({op: 'save', owner: 'u1', conn: api()})).ok, true);
  assert.equal((await bg.ask({op: 'save', owner: 'u1', conn: api()})).error, 'dup-name');
  for (let i = 0; i < 9; i++) assert.equal((await bg.ask({op: 'save', owner: 'u1', conn: api({name: 'n' + i})})).ok, true);
  assert.equal((await bg.ask({op: 'save', owner: 'u1', conn: api({name: '열한째'})})).error, 'too-many');
  assert.equal((await bg.ask({op: 'list', owner: 'default'})).error, 'no-owner');
  assert.equal((await bg.ask({op: 'rm -rf', owner: 'u1'})).ok, false);
});

test('확장: 수정할 때 키를 비워 두면 저장된 키를 그대로 쓰고, 지우기를 눌러야 지운다', async () => {
  const bg = loadBackground();
  const id = (await bg.ask({op: 'save', owner: 'u1', conn: api()})).savedId;
  assert.equal((await bg.ask({op: 'save', owner: 'u1', conn: {...api({key: ''}), id}})).ok, true);
  assert.ok(Object.values(bg.store)[0][0].key === 'SECRET+KEY/abc==');
  assert.equal((await bg.ask({op: 'save', owner: 'u1', conn: {...api({key: ''}), id, keyClear: true}})).error, 'need-key');
  assert.equal((await bg.ask({op: 'save', owner: 'u1', conn: {...api({authIn: 'none', authName: ''}), id}})).ok, true);
  assert.equal(Object.values(bg.store)[0][0].key, '');
});

test('확장: 주소의 호스트·키 방식·키 이름이 바뀌면 저장된 키를 새 곳으로 보내지 않는다', async () => {
  const bg = loadBackground();
  const id = (await bg.ask({op: 'save', owner: 'u1', conn: api()})).savedId;
  assert.equal((await bg.ask({op: 'save', owner: 'u1', conn: {...api({key: '', url: 'https://attacker.example.net/x'}), id}})).error, 'need-key');
  assert.equal((await bg.ask({op: 'save', owner: 'u1', conn: {...api({key: '', authName: 'other'}), id}})).error, 'need-key');
  assert.equal((await bg.ask({op: 'save', owner: 'u1', conn: {...api({key: '', url: 'https://apis.example.go.kr/svc/other'}), id}})).ok, true, '같은 호스트의 다른 경로는 그대로 쓴다');
});

test('확장: 조회는 읽기(GET)·쿠키 없음·리디렉션 거부로, 고정 값과 허용된 이름의 값만 붙이고 키를 가려 돌려준다', async () => {
  const bg = loadBackground({fetchImpl: async () => ({ok: true, status: 200, headers: {get: n => (n === 'content-type' ? 'application/json; charset=utf-8' : null)}, text: async () => JSON.stringify({echo: 'SECRET+KEY/abc==', enc: encodeURIComponent('SECRET+KEY/abc=='), items: [1, 2]})})});
  const id = (await bg.ask({op: 'save', owner: 'u1', conn: api()})).savedId;
  const r = await bg.ask({op: 'call', owner: 'u1', id, values: {q: '청소년 정책', evil: 'x', pageNo: '2'}});
  assert.equal(r.ok, true);
  assert.equal(bg.calls.length, 1);
  const [url, opts] = bg.calls[0];
  assert.equal(opts.method, 'GET');
  assert.equal(opts.credentials, 'omit');
  assert.equal(opts.redirect, 'error');
  assert.ok(url.startsWith('https://apis.example.go.kr/svc/getList?type=json&q=' + encodeURIComponent('청소년 정책') + '&pageNo=2&serviceKey='), url);
  assert.ok(!url.includes('evil'), '허용하지 않은 이름은 보내지 않는다');
  assert.ok(!r.text.includes('SECRET'), '응답 글의 키는 가린다: ' + r.text);
  assert.match(r.text, /●●●●/);
  assert.equal(r.kind, 'json');
});

test('확장: 이미 인코딩된 키는 한 번 더 인코딩하지 않고, 헤더 방식은 헤더로만 보낸다', async () => {
  const bg = loadBackground();
  const q = (await bg.ask({op: 'save', owner: 'u1', conn: api({name: 'enc', key: 'abc%2Bdef%3D%3D'})})).savedId;
  await bg.ask({op: 'call', owner: 'u1', id: q, values: {}});
  assert.ok(bg.calls[0][0].endsWith('&serviceKey=abc%2Bdef%3D%3D'), bg.calls[0][0]);
  const h = (await bg.ask({op: 'save', owner: 'u1', conn: api({name: 'hdr', authIn: 'header', authName: 'Authorization', key: 'Bearer tok123'})})).savedId;
  await bg.ask({op: 'call', owner: 'u1', id: h, values: {}});
  assert.ok(!bg.calls[1][0].includes('tok123'));
  assert.equal(bg.calls[1][1].headers.Authorization, 'Bearer tok123');
});

test('확장: 허용하지 않은 호스트·너무 큰 응답·이상한 형식·서버 오류는 요청하지 않거나 오류로 돌려준다', async () => {
  const bg = loadBackground({fetchImpl: async () => ({ok: false, status: 401, headers: {get: () => 'text/plain'}, text: async () => 'no'})});
  const free = (await bg.ask({op: 'save', owner: 'u1', conn: api({name: 'x', url: 'https://other.example.org/x'})})).savedId;
  assert.equal((await bg.ask({op: 'call', owner: 'u1', id: free})).error, 'no-permission');
  assert.equal(bg.calls.length, 0, '허용되지 않은 호스트로는 요청하지 않는다');
  const ok = (await bg.ask({op: 'save', owner: 'u1', conn: api()})).savedId;
  assert.equal((await bg.ask({op: 'call', owner: 'u1', id: ok})).error, 'http-401');
  const bg2 = loadBackground({fetchImpl: async () => ({ok: true, status: 200, headers: {get: n => (n === 'content-type' ? 'image/png' : null)}, text: async () => 'x'})});
  const i2 = (await bg2.ask({op: 'save', owner: 'u1', conn: api()})).savedId;
  assert.equal((await bg2.ask({op: 'call', owner: 'u1', id: i2})).error, 'bad-type');
  const bg3 = loadBackground({fetchImpl: async () => ({ok: true, status: 200, headers: {get: n => (n === 'content-type' ? 'text/csv' : null)}, text: async () => 'a'.repeat(400000)})});
  const i3 = (await bg3.ask({op: 'save', owner: 'u1', conn: api()})).savedId;
  const big = await bg3.ask({op: 'call', owner: 'u1', id: i3});
  assert.equal(big.ok, true); assert.equal(big.truncated, true); assert.ok(big.text.length <= 20000);
});

test('확장: 시험은 앞부분 미리보기만, MCP 는 확장 설정 창으로 보내고, 허용은 호스트만 담아 설정 창을 연다', async () => {
  const bg = loadBackground();
  const a = (await bg.ask({op: 'save', owner: 'u1', conn: api()})).savedId;
  const t = await bg.ask({op: 'test', owner: 'u1', id: a});
  assert.equal(t.ok, true); assert.ok(t.preview.length <= 400);
  const m = (await bg.ask({op: 'save', owner: 'u1', conn: {kind: 'mcp', name: '도구서버', url: 'https://mcp.example.org/mcp', authIn: 'query', authName: 'k', key: 'zzz'}})).savedId;
  assert.equal(Object.values(bg.store)[0].find(x => x.id === m).key, '', 'MCP 는 키를 저장하지 않는다');
  assert.equal((await bg.ask({op: 'test', owner: 'u1', id: m})).error, 'use-hub');
  assert.equal((await bg.ask({op: 'call', owner: 'u1', id: m})).error, 'not-api');
  await bg.ask({op: 'openHub', owner: 'u1', id: a});
  await bg.ask({op: 'openHub', owner: 'u1', id: m});
  assert.deepEqual(bg.tabs, ['chrome-extension://abc/agent-hub.html#allow=apis.example.go.kr', 'chrome-extension://abc/agent-hub.html#mcp=' + encodeURIComponent('https://mcp.example.org/mcp')]);
  assert.equal((await bg.ask({op: 'remove', owner: 'u1', id: a})).list.length, 1);
});

test('확장: 그룹웨어 밖에서 온 연결은 받지 않는다', async () => {
  const bg = loadBackground();
  const evil = fakePort('ext-conn', 'https://evil.example'); let dis = false; evil.disconnect = () => { dis = true; };
  bg.onConnect.fire(evil); assert.equal(dis, true);
});

test('다리: ext-conn 은 허용한 동작만 크기 제한 안에서 중계하고, 연결 id 는 cid 로 받아 id 로 넘기며, 같은 요청 id 로 한 번만 답한다', () => {
  const posted = [], handlers = [], attrs = {};
  const port = fakePort('x');
  const win = {top: null, addEventListener: (t, f) => { if (t === 'message') handlers.push(f); }, postMessage: (m, o) => posted.push([m, o])};
  win.top = win;
  let connectedAs = '', active = false;
  const ctx = vm.createContext({navigator: {userActivation: {get isActive() { return active; }}}, window: win, document: {documentElement: {setAttribute: (k, v) => { attrs[k] = v; }, getAttribute: k => attrs[k]}}, location: {origin: 'https://gw.bwyf.or.kr'}, chrome: {runtime: {connect: o => { connectedAs = o.name; return port; }, getManifest: () => ({version: '1.178.0'})}}, setTimeout, clearTimeout, JSON, Object, Math, Date, String, Array});
  vm.runInContext(bridgeSrc, ctx, {filename: 'bridge.js'});
  assert.equal(attrs['data-bwyfgw-extconn'], '1');
  const send = (data, o = {}) => handlers[0]({source: win, origin: 'https://gw.bwyf.or.kr', data, ...o});
  send({bwyfgw: 'ext-conn', id: 'x1', op: 'list', owner: 'u1'}, {origin: 'https://evil.example'}); assert.equal(connectedAs, '');
  send({bwyfgw: 'ext-conn', id: 'x1', op: 'drop-all', owner: 'u1'}); assert.equal(connectedAs, '');
  send({bwyfgw: 'ext-conn', id: 'x1', op: 'list'}); assert.equal(connectedAs, '', 'owner 없이는 중계하지 않는다');
  send({bwyfgw: 'ext-conn', id: 'x1', op: 'save', owner: 'u1', conn: {name: 'a'.repeat(9000)}}); assert.equal(connectedAs, '', '너무 큰 요청은 중계하지 않는다');
  send({bwyfgw: 'ext-conn', id: 'x1', op: 'call', owner: 'u1', cid: 'abc123'});
  assert.equal(connectedAs, '', '사용자 동작 없이는 목록 읽기 말고 중계하지 않는다');
  assert.equal(posted.at(-1)[0].error, 'no-gesture');
  posted.length = 0;
  active = true;
  send({bwyfgw: 'ext-conn', id: 'x1', op: 'call', owner: 'u1', cid: 'abc123', values: {q: '가'}, extra: 'x'});
  assert.equal(connectedAs, 'ext-conn');
  assert.deepEqual(JSON.parse(JSON.stringify(port.sent[0])), {op: 'call', owner: 'u1', id: 'abc123', values: {q: '가'}});
  port._msg({type: 'result', ok: true, status: 200}); port._msg({type: 'result', ok: false});
  assert.deepEqual(posted.map(([m, o]) => [m.bwyfgw, m.id, m.ok, o]), [['ext-conn-reply', 'x1', true, 'https://gw.bwyf.or.kr']]);
});

test('확장 설정 창: #allow=호스트 는 단추를 눌러야 접근 권한을 요청하고, 이상한 값은 무시한다', async () => {
  const mk = () => { const n = {}; for (const id of ['allow-box', 'allow-text', 'allow-btn', 'allow-status', 'endpoint']) n[id] = {hidden: true, textContent: '', value: '', addEventListener(_, f) { this.click = f; }}; return n; };
  const nodes = mk(), asked = [];
  const ext = {permissions: {request: async v => { asked.push(v); return true; }}};
  setupAllow({getElementById: id => nodes[id]}, ext, '#allow=apis.example.go.kr');
  assert.equal(nodes['allow-box'].hidden, false);
  assert.match(nodes['allow-text'].textContent, /apis\.example\.go\.kr/);
  assert.equal(asked.length, 0, '열기만 해서는 요청하지 않는다');
  nodes['allow-btn'].click(); await new Promise(r => setTimeout(r, 5));
  assert.deepEqual(asked, [{origins: ['https://apis.example.go.kr/*']}]);
  assert.match(nodes['allow-status'].textContent, /허용했습니다/);
  for (const bad of ['#allow=127.0.0.1', '#allow=localhost', '#allow=a.b/../c', '#allow=%E0%A4%A', '#x=1', '', '#allow=']) { const n = mk(); setupAllow({getElementById: id => n[id]}, ext, bad); assert.equal(n['allow-box'].hidden, true, bad); }
  const n2 = mk(); setupAllow({getElementById: id => n2[id]}, ext, '#mcp=' + encodeURIComponent('https://mcp.example.org/mcp')); assert.equal(n2.endpoint.value, 'https://mcp.example.org/mcp');
  const n3 = mk(); setupAllow({getElementById: id => n3[id]}, ext, '#mcp=' + encodeURIComponent('http://insecure.example.org/mcp')); assert.equal(n3.endpoint.value, '');
});

test('화면: 키는 되돌려 받지 않고 저장 때만 보내며, 모든 글자를 이스케이프하고, 처리기와 정책 문이 있다', async () => {
  assert.doesNotMatch(conn, /\.key\b[^;]*innerHTML/);
  assert.match(conn, /type="password"[^>]*autocomplete="new-password"/);
  assert.match(conn, /allowed\('externalConn'\)/);
  assert.match(conn, /bwyfgw: 'ext-conn'/);
  assert.match(conn, /data-bwyfgw-extconn/);
  const acts = await read('src/live/wc/settings/actions.js');
  for (const a of ['extConnNew', 'extConnEdit', 'extConnKind', 'extConnCancel', 'extConnSave', 'extConnDel', 'extConnTest', 'extConnAllow', 'extConnReload']) {
    assert.match(acts, new RegExp('HOME_ACTS\\.' + a + ' = '), a + ' 처리기');
    assert.ok(conn.includes('data-act="' + a + '"'), a + ' 단추');
  }
  const gov = await read('src/live/governance-model.mjs');
  assert.match(gov, /'updateCheck', 'externalConn'\]/);
  const rs = await read('src/live/wc/settings/report-settings.js');
  assert.match(rs, /\['set-conn', '외부 연결'\]/);
  assert.match(rs, /settingsPane === 'set-conn' && typeof extConnLoad === 'function'/);
});

test('비서 도구: 확인 카드를 거쳐야만 요청하고, 허용된 이름만 보내며, 결과를 AI 에 돌려 주지 않는다', () => {
  assert.match(tool, /name: 'query_external_data'[^]*kind: 'act'/);
  assert.match(tool, /type: 'confirm'/);
  assert.match(tool, /c\.askParams\.includes\(k\)/);
  assert.match(tool, /onConfirm: async \(\) => \{\s*const res = await extConnCall\(c\.id, want\)/);
  assert.match(tool, /AI 에 보내지 않음/);
  assert.match(tool, /!c\.perm/);
  assert.doesNotMatch(tool, /CHAT_LLM_SUMMARY/);
});

test('비서 도구 동작: 이름을 모르면 목록을, 허용 전이면 안내를, 정상이면 확인 카드를 만들고 [조회]에서만 요청한다', async () => {
  let def = null; const calls = [];
  const list = [{id: 'a1', kind: 'api', name: '청소년통계', host: 'apis.example.go.kr', authIn: 'query', params: [{k: 'type', v: 'json'}], askParams: ['q'], perm: true, hasKey: true},
    {id: 'a2', kind: 'api', name: '허용전', host: 'x.example.org', authIn: 'none', params: [], askParams: [], perm: false, hasKey: false}, {id: 'm1', kind: 'mcp', name: '도구서버', host: 'm.example.org', params: [], askParams: [], perm: true}];
  const ctx = vm.createContext({chatRegisterTool: d => { def = d; }, allowed: () => true, extConnList: async () => ({ok: true, list}), extConnCall: async (id, v) => { calls.push([id, v]); return {ok: true, status: 200, kind: 'json', text: JSON.stringify({items: [1]}), truncated: false}; }, xcErrText: e => '오류:' + e, URLSearchParams, JSON, Object, String, Array});
  vm.runInContext(tool, ctx, {filename: 'tools-external.js'});
  assert.equal(def.kind, 'act');
  assert.match((await def.run({})).text, /청소년통계, 허용전/);
  assert.doesNotMatch((await def.run({})).text, /도구서버/, 'MCP 는 조회 대상이 아니다');
  assert.match((await def.run({connection: '허용전'})).text, /접속 허용이 필요/);
  const r = await def.run({connection: '청소년통계', query: 'q=청소년&evil=1&type=xml'});
  assert.equal(r.ok, true); assert.equal(calls.length, 0, '카드를 만들 때는 요청하지 않는다');
  const rows = Object.fromEntries(r.cards[0].rows);
  assert.equal(rows['보내는 값'], 'q=청소년'); assert.match(rows['무시한 값'], /evil, type/);
  assert.ok(!JSON.stringify(r).includes('SECRET'));
  const done = await r.cards[0].onConfirm();
  assert.equal(JSON.stringify(calls), JSON.stringify([['a1', {q: '청소년'}]]));
  assert.equal(done.ok, true); assert.match(done.text, /응답 200 · JSON/);
  const off = vm.createContext({chatRegisterTool: d => { def = d; }, allowed: f => f !== 'externalConn', URLSearchParams, JSON, Object, String, Array}); vm.runInContext(tool, off);
  assert.match((await def.run({})).text, /기관 정책/);
});