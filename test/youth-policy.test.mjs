// 온통청년 청년정책: 확장이 부천 거주자용만 거르고, 다리는 인증키 모양만 중계하며, 모델이 범위(부천→경기도→중앙)와 기간을 정하는지 확인한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {policyYouthRow, policyYouthRank, policyYouthScope, policyYouthParse, policyYouthTopic, policyCustomTopic, policyTopic, policyFeedSort, POLICY_FEEDS, policyTabsFor, policySyncNorm} from '../src/live/policy-model.mjs';

const root = new URL('../', import.meta.url);
const read = p => fs.readFile(new URL(p, root), 'utf8');
const bgSrc = await read('src/live/ext/background.js');
const bridgeSrc = await read('src/live/ext/bridge.js');
const build = await read('scripts/live-build.mjs');
const KEY = '0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0';

const listeners = () => { const a = []; return {add: fn => a.push(fn), fire: (...x) => a.forEach(f => f(...x))}; };
function fakePort(name, origin = 'https://gw.bwyf.or.kr') {
  const onMsg = listeners(), onDis = listeners(), sent = [];
  return {name, sender: {origin}, sent, onMessage: {addListener: onMsg.add}, onDisconnect: {addListener: onDis.add}, postMessage: m => sent.push(m), disconnect() { onDis.fire(); }, _msg: m => onMsg.fire(m)};
}
function loadBackground(fetchImpl) {
  const onConnect = listeners();
  const chrome = {runtime: {onConnect: {addListener: onConnect.add}}, tabs: {}, scripting: {}};
  const ctx = vm.createContext({chrome, setTimeout, clearTimeout, Date, JSON, Promise, Array, Set, Object, Error, URL, RegExp, String, Math, Number, AbortController, fetch: fetchImpl, atob: s => Buffer.from(s, 'base64').toString('binary')});
  vm.runInContext(bgSrc, ctx, {filename: 'background.js'});
  return {connect: p => onConnect.fire(p)};
}
const until = async (fn, ms = 3000) => { const t0 = Date.now(); while (!fn()) { if (Date.now() - t0 > ms) throw new Error('timeout'); await new Promise(r => setTimeout(r, 10)); } };
const item = (id, zip, org, grp = '0054001', extra = {}) => ({plcyNo: id, plcyNm: '청년 지원 ' + id, plcyKywdNm: '청년,지원', plcyExplnCn: '설명 ' + id, lclsfNm: '일자리', mclsfNm: '재직자', sprvsnInstCdNm: org, operInstCdNm: org, pvsnInstGroupCd: grp, aplyYmd: '', zipCd: zip, sprtTrgtMinAge: '19', sprtTrgtMaxAge: '34', lastMdfcnDt: '2026-12-04 11:27:25', frstRegDt: '2026-12-01 10:00:00', ...extra});
const page = (list, tot = 4000) => ({ok: true, status: 200, text: async () => JSON.stringify({resultCode: 200, resultMessage: 'ok', result: {pagging: {totCount: tot, pageNum: 1, pageSize: 1000}, youthPolicyList: list}})});

test('확장: 부천 코드가 든 것만 필요한 칸만 남겨 돌려주고, 주소는 고정이며 쿠키 없이 읽는다', async () => {
  const calls = [];
  const bg = loadBackground(async (url, o) => { calls.push([url, o]); return page([item('A1', '41192,41194,41196', '고용노동부'), item('A2', '11110,11140', '서울시'), item('A3', '41196', '경기도 부천시', '0054002', {secret: 'x'})]); });
  const port = fakePort('youth-read'); bg.connect(port); port._msg({key: KEY, url: 'https://evil.example/'});
  await until(() => port.sent.length);
  const r = port.sent[0];
  assert.equal(r.ok, true); assert.equal(r.total, 4000);
  assert.equal(JSON.stringify(r.rows.map(x => x.id)), JSON.stringify(['A1', 'A3']));
  assert.equal(Object.prototype.hasOwnProperty.call(r.rows[1], 'secret'), false, '필요한 칸만');
  assert.equal(calls.length, 1, '한 쪽이 천 건보다 적으면 거기서 멈춘다');
  assert.ok(calls[0][0].startsWith('https://www.youthcenter.go.kr/go/ythip/getPlcy?apiKeyNm=' + KEY + '&pageNum=1&pageSize=1000&rtnType=json'), calls[0][0]);
  assert.equal(calls[0][1].credentials, 'omit');
});

test('확장: 천 건씩 여러 쪽을 이어 받고, 시험 호출은 한 건만 받는다', async () => {
  const calls = [], thousand = n => Array.from({length: 1000}, (_, i) => item('P' + n + '-' + i, i % 2 ? '41192' : '11110', '고용노동부'));
  const bg = loadBackground(async url => { calls.push(url); const n = Number(/pageNum=(\d+)/.exec(url)[1]); return page(n < 3 ? thousand(n) : [item('Z', '41196', '교육부')]); });
  const port = fakePort('youth-read'); bg.connect(port); port._msg({key: KEY});
  await until(() => port.sent.length);
  assert.equal(calls.length, 3); assert.equal(port.sent[0].rows.length, 500 + 500 + 1);
  const t = fakePort('youth-read'); bg.connect(t); t._msg({key: KEY, test: true});
  await until(() => t.sent.length);
  assert.equal(calls.length, 4); assert.match(calls[3], /pageSize=1&/); assert.equal(t.sent[0].ok, true);
});

test('확장: 다른 출처·이상한 키·서버 오류·API 오류는 받지 않거나 오류 이름만 돌려주고 키는 담지 않는다', async () => {
  const calls = [];
  const bg = loadBackground(async url => { calls.push(url); return calls.length === 1 ? {ok: false, status: 503, text: async () => ''} : {ok: true, status: 200, text: async () => JSON.stringify({resultCode: 401, resultMessage: 'x ' + KEY})}; });
  const evil = fakePort('youth-read', 'https://evil.example'); let dis = false; evil.disconnect = () => { dis = true; };
  bg.connect(evil); assert.equal(dis, true);
  for (const bad of ['', 'short', KEY + '&x=1', '가'.repeat(30), null]) { const p = fakePort('youth-read'); bg.connect(p); p._msg({key: bad}); await until(() => p.sent.length); assert.equal(p.sent[0].error, 'bad-key'); }
  assert.equal(calls.length, 0);
  const p1 = fakePort('youth-read'); bg.connect(p1); p1._msg({key: KEY}); await until(() => p1.sent.length); assert.equal(p1.sent[0].error, 'http-503');
  const p2 = fakePort('youth-read'); bg.connect(p2); p2._msg({key: KEY}); await until(() => p2.sent.length); assert.equal(p2.sent[0].error, 'api-401');
  assert.ok(!JSON.stringify([p1.sent, p2.sent]).includes(KEY), '응답에 키가 없다');
});

test('다리: youth-read 는 인증키 모양일 때만 youth-read 연결로 중계하고 같은 id 로 한 번만 답한다', () => {
  const posted = [], handlers = [], attrs = {}, port = fakePort('x');
  const win = {top: null, addEventListener: (t, f) => { if (t === 'message') handlers.push(f); }, postMessage: (m, o) => posted.push([m, o])};
  win.top = win;
  let connectedAs = '';
  const ctx = vm.createContext({window: win, document: {documentElement: {setAttribute: (k, v) => { attrs[k] = v; }, getAttribute: k => attrs[k]}}, location: {origin: 'https://gw.bwyf.or.kr'}, chrome: {runtime: {connect: o => { connectedAs = o.name; return port; }, getManifest: () => ({version: '1.171.0'})}}, setTimeout, clearTimeout, console});
  vm.runInContext(bridgeSrc, ctx, {filename: 'bridge.js'});
  assert.equal(attrs['data-bwyfgw-youth'], '1', '화면이 온통청년 받기 지원을 알아볼 수 있다');
  const send = (data, o = {}) => handlers[0]({source: win, origin: 'https://gw.bwyf.or.kr', data, ...o});
  send({bwyfgw: 'youth-read', id: 'y1', key: KEY}, {origin: 'https://evil.example'});
  assert.equal(connectedAs, '', '다른 출처는 무시');
  send({bwyfgw: 'youth-read', id: 'y1', key: 'bad key!'});
  assert.equal(connectedAs, '', '이상한 키는 무시');
  send({bwyfgw: 'youth-read', id: 'y1', key: KEY, test: true, url: 'https://evil.example/'});
  assert.equal(connectedAs, 'youth-read');
  assert.equal(JSON.stringify(port.sent[0]), JSON.stringify({key: KEY, test: true}));
  port._msg({type: 'result', ok: true, rows: []}); port._msg({type: 'result', ok: false});
  assert.deepEqual(posted.map(([m, o]) => [m.bwyfgw, m.id, m.type, m.ok, o]), [['youth-reply', 'y1', 'result', true, 'https://gw.bwyf.or.kr']]);
});

test('매니페스트에 온통청년 호스트 권한이 있다', () => {
  assert.match(build, /host_permissions: \[[^\]]*'https:\/\/www\.youthcenter\.go\.kr\/\*'/);
});

test('범위: 부천시 → 경기도(도 본청·산하) → 중앙, 다른 시·군·광역시 사업은 뺀다', () => {
  assert.equal(policyYouthRank('경기도 부천시', '', '0054002'), 0);
  assert.equal(policyYouthRank('경기도 미래평생교육국 청년기회과', '', '0054002'), 1);
  assert.equal(policyYouthRank('재단법인경기도미래세대재단', '', '0054001'), 1);
  assert.equal(policyYouthRank('경기도 안양시', '', '0054002'), -1);
  assert.equal(policyYouthRank('경기도 안양시 경제국', '', '0054002'), -1);
  assert.equal(policyYouthRank('대구광역시 청년정책과', '', '0054002'), -1);
  assert.equal(policyYouthRank('고용노동부', '', '0054001'), 2);
  assert.equal(policyYouthRank('', '부천시 청년정책과', '0054002'), 0);
});

test('한 줄 모양: 번호·이름이 없거나 범위 밖이면 버리고, 기간·나이·분류를 한 줄로, 주소는 온통청년 상세만', () => {
  const r = policyYouthRow({id: '2026<12>', name: ' 청년 도약 ', sum: '<b>목적</b> ○ 설명', org: '고용노동부', grp: '0054001', cat: '일자리', cat2: '재직자', apl: '20260119 ~ 20260209', minAge: '19', maxAge: '34', mod: '2026-12-04 11:27:25'});
  assert.equal(r.id, '202612'); assert.equal(r.name, '청년 도약'); assert.equal(r.due, '20260209'); assert.equal(r.date, '20261204'); assert.equal(r.sum, '목적 설명');
  assert.equal(r.sub, '고용노동부 · 일자리·재직자 · 만 19~34세 · 신청 ~2026-02-09');
  assert.equal(r.url, 'https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/202612');
  assert.equal(policyYouthRow({id: '', name: 'x', org: '고용노동부', grp: '0054001'}), null);
  assert.equal(policyYouthRow({id: '1', name: 'x', org: '서울시', grp: '0054002'}), null);
  assert.equal(policyYouthRow(null), null);
  assert.match(policyYouthRow({id: '1', name: 'x', org: '교육부', grp: '0054001', apl: '', minAge: '0', maxAge: '0'}).sub, /상시·기간 별도/);
  assert.ok(!policyYouthRow({id: '1', name: 'x', org: '교육부', grp: '0054001', minAge: '1', maxAge: '99'}).sub.includes('만 '), '전 연령은 나이를 쓰지 않는다');
});

test('주제 거르기와 정렬: 낱말이 이름·키워드·설명에 든 것만, 청년 주제는 전부, 마감 지난 것은 숨기고 범위 순', () => {
  const rows = [
    {id: 'a', name: '청년 면접수당', kw: '', sum: '', org: '고용노동부', grp: '0054001', apl: '', mod: '2026-12-01'},
    {id: 'b', name: '주거 지원', kw: '청소년,주거', sum: '', org: '경기도 청년기회과', grp: '0054002', apl: '20260101 ~ 20260131', mod: '2026-12-03'},
    {id: 'c', name: '부천 청년공간', kw: '', sum: '', org: '경기도 부천시', grp: '0054002', apl: '20261201 ~ 20261231', mod: '2026-11-01'},
    {id: 'a', name: '청년 면접수당', kw: '', sum: '', org: '고용노동부', grp: '0054001', apl: '', mod: '2026-12-01'},
  ].map(policyYouthRow);
  assert.deepEqual(policyYouthScope(rows, ['청소년']).map(r => r.id), ['b']);
  assert.deepEqual(policyYouthScope(rows, ['청소년'], true).map(r => r.id), ['a', 'b', 'c']);
  assert.deepEqual(policyYouthScope(rows, ['청 소 년']).map(r => r.id), ['b'], '띄어쓰기는 무시');
  assert.deepEqual(policyFeedSort('ythp', policyYouthScope(rows, [], true), '20261214').map(r => r.id), ['c', 'a'], '기간이 지난 b 는 빠지고 부천(0)이 먼저');
});

test('확장 응답 풀이: 정상이면 줄로, 오류 이름은 한국어로(키·원문 없음)', () => {
  const ok = policyYouthParse({ok: true, total: 4000, rows: [{id: '1', name: '가', org: '교육부', grp: '0054001'}, {id: '2', name: '나', org: '서울시', grp: '0054002'}]});
  assert.equal(ok.ok, true); assert.equal(ok.rows.length, 1); assert.equal(ok.total, 4000);
  assert.match(policyYouthParse({ok: false, error: 'no-extension'}).msg, /확장/);
  assert.match(policyYouthParse({ok: false, error: 'http-503'}).msg, /503/);
  assert.match(policyYouthParse({ok: false, error: 'timeout'}).msg, /늦게/);
  assert.equal(policyYouthParse(null).ok, false);
});

test('피드·탭·동기화: 온통청년은 youth 키를 쓰고 청년·청소년과 청년을 넣은 직접 입력에서만 보이며 키는 다른 PC와 맞춘다', () => {
  assert.equal(POLICY_FEEDS.ythp.key, 'youth');
  for (const t of ['youth', 'young', policyCustomTopic('청년 주거'), policyCustomTopic('노인, 청년')]) assert.ok(policyTabsFor(t).includes('ythp'), JSON.stringify(t));
  for (const t of ['child', 'care', 'job', 'custom', 'mgmt', policyCustomTopic('청소년 상담'), policyCustomTopic('보육')]) assert.ok(!policyTabsFor(t).includes('ythp'), JSON.stringify(t));
  assert.equal(policySyncNorm({youth: KEY}).youth, KEY);
  assert.equal(policySyncNorm({youth: '<x>'}).youth, '');
});

test('주제별 온통청년 목록: 청년은 모두, 청소년은 낱말이 들고 24세까지 신청할 수 있는 것만', () => {
  const row = (id, name, age) => ({id, name, kw: '', sum: '', rank: 1, sub: ['예시기관', age, '상시·기간 별도'].filter(Boolean).join(' · ')});
  const rows = [row('a', '청소년·청년 예시 활동', '만 19~34세'), row('b', '전직 청소년지도사 예시 지원', '만 25~39세'), row('c', '청년 예시 수당', '만 19~34세'), row('d', '청소년 예시 상담', ''), row('e', '청소년 예시 카드', '만 24세 이하'), row('f', '청소년 예시 멘토', '만 30세 이상')];
  const ids = t => policyYouthTopic(rows, t).map(r => r.id).join('');
  assert.equal(ids(policyTopic('youth')), 'ade');
  assert.equal(ids(policyTopic('young')), 'abcdef');
  assert.equal(ids(policyCustomTopic('청년 수당')), 'c');
});
