// 부처 입법예고(국민참여입법센터)·부천시의회 의안·보조금통합포털 공모: 확장은 주소를 스스로 만들고 필요한 칸만 돌려주며, 모델이 범위·순서·표시를 정하는지 확인한다.
// 아래 표와 이름은 모두 지어낸 것이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import * as R from '../src/live/policy-model.mjs';
import {outlookPublicMap} from '../src/live/outlook-model.mjs';

const root = new URL('../', import.meta.url), read = p => fs.readFile(new URL(p, root), 'utf8');
const [bgSrc, bridgeSrc, build, polSrc] = await Promise.all(['src/live/ext/background.js', 'src/live/ext/bridge.js', 'scripts/live-build.mjs', 'src/live/wc/policy/policy.js'].map(read));
const listeners = () => { const a = []; return {add: fn => a.push(fn), fire: (...x) => a.forEach(f => f(...x))}; };
function fakePort(name, origin = 'https://gw.bwyf.or.kr') {
  const onMsg = listeners(), onDis = listeners(), sent = [];
  return {name, sender: {origin}, sent, onMessage: {addListener: onMsg.add}, onDisconnect: {addListener: onDis.add}, postMessage: m => sent.push(m), disconnect() { this.cut = true; onDis.fire(); }, _msg: m => onMsg.fire(m)};
}
function loadBackground(fetchImpl) {
  const onConnect = listeners();
  const ctx = vm.createContext({chrome: {runtime: {onConnect: {addListener: onConnect.add}}, tabs: {}, scripting: {}}, setTimeout, clearTimeout, URL, AbortController, fetch: fetchImpl, atob: s => Buffer.from(s, 'base64').toString('binary')});
  vm.runInContext(bgSrc, ctx, {filename: 'background.js'});
  return p => onConnect.fire(p);
}
// 확장에 한 번 묻고 답을 돌려준다. bodies: 부를 때마다 차례로 줄 글(함수면 그 결과)
async function ask(msg, bodies) {
  const calls = [], port = fakePort('polsrc-read');
  loadBackground(async (url, o) => {
    const b = bodies[Math.min(calls.length, bodies.length - 1)];
    calls.push([url, o]);
    return typeof b === 'function' ? b() : {ok: true, status: 200, headers: {get: () => null}, text: async () => b};
  })(port);
  port._msg(msg);
  for (let i = 0; i < 300 && !port.sent.length; i++) await new Promise(r => setTimeout(r, 5));
  return {r: JSON.parse(JSON.stringify(port.sent[0])), calls};
}
const T = '20261222';
const tr = (id, name, org, from, due) => `<tr>\n<td data-th="번호">1</td><td data-th="법령 제명" class="subject"><a href="/gcom/ogLmPp/${id}?lsNm=x" title="t">${name}</a> <span class="ogmark_2">일부</span></td><td data-th="소관부처 (법령종류)"><p>${org}</p><p>(대통령령)</p></td><td data-th="입법의견 접수기간"><p>${from}</p><p>~${due}</p></td><td data-th="의견수"><a href="/gcom/ogLmPp/${id}/myOpn">0</a></td></tr>`;
const law = (n, rows) => `<p>전체<span>${n}</span>건</p><table><thead><tr><th>법령 제명</th></tr></thead><tbody>${rows}</tbody></table>`;
const EMPTY = law(0, '<tr class="null"><td colspan="8"><p class="nullData">해당 목록이 없습니다.</p></td></tr>');
const HEAD = ['대수', '회기', '의안번호', '의안종류', '의안제목', '발의자', '발의구분', '발의일', '대표발의', '공동발의', '소관위원회', '소관위원회-처리결과', '본회의-처리일', '본회의-처리결과'];
// 실제 표처럼 줄을 닫지 않는다
const bill = (no, name, more = []) => '<tr>' + ['10', '295', no, '조례안(제정)', name, '홍길동, 성춘향', '의원', '2026.11.17.', '홍길동', '성춘향', '행정복지위원회', '원안의결', '2026.11.23.', '원안가결', ...more].map(x => `<td>\n\t${x}\n</td>`).join('');
const bills = (rows, head = HEAD) => `<table><thead><tr>${head.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>`;
const gr = (nttId, sjCn, pssrpInsttNm, insttTyCodeNm, rceptEndDe) => ({nttId, sjCn, pssrpInsttNm, insttTyCodeNm, rceptBeginDe: '2026.12.01', rceptEndDe, rceptEndTm: '18:00', pblancSeNm: 'e나라도움', registDt: '20261201', totCnt: 1, wrterCn: '홍길동', chargerCn: '성춘향', chargerTelno: '000-0000-0000', chargerEmail: 'a@example.com'});

test('확장 부처 입법예고: 주소는 고정, 쿠키 없이, 최대 3쪽만 읽고 이름을 다듬어 필요한 칸만 돌려준다', async () => {
  const pg = k => law(212, Array.from({length: 20}, (_, i) => tr(1000 * k + i, '예시 &middot; 청소년 지원법 시행령 일부개정령안 입법예고', '예시부', '2026. 12. 1.', '2027. 2. 1.')).join('\n'));
  const {r, calls} = await ask({src: 'mnotice', word: '청소년', url: 'https://evil.example/'}, [pg(1), pg(2), pg(3), pg(4)]);
  assert.deepEqual([r.ok, r.total, r.rows.length, calls.length], [true, 212, 60, 3]);
  assert.deepEqual(r.rows[0], {id: '1000', name: '예시 · 청소년 지원법 시행령 일부개정령안', org: '예시부', kind: '대통령령', from: '20261201', due: '20270201'});
  assert.deepEqual(calls.map(c => c[0]), [1, 2, 3].map(n => 'https://opinion.lawmaking.go.kr/gcom/ogLmPp?lsNm=' + encodeURIComponent('청소년') + '&pageIndex=' + n));
  assert.ok(calls.every(c => c[1].credentials === 'omit' && c[1].redirect === 'error' && !c[1].method));
  const one = await ask({src: 'mnotice', word: '청소년'}, [law(1, tr(7, '예시법 시행규칙 입법예고', '예시부', '2026. 12. 1.', '2026. 12. 24.'))]);
  assert.deepEqual([one.calls.length, one.r.rows[0].name], [1, '예시법 시행규칙']);
});

test('확장: 정말 0건과 표 모양이 바뀐 것을 가른다', async () => {
  const why = async (m, body) => (await ask(m, [body])).r.error;
  assert.deepEqual((await ask({src: 'mnotice', word: '없는말'}, [EMPTY])).r, {type: 'result', ok: true, total: 0, rows: []});
  const good = tr(1, '예시령 입법예고', '예시부', '2026. 12. 1.', '2027. 1. 1.');
  for (const bad of ['<html>점검 중</html>', law(3, ''), law(1, good.replaceAll('data-th', 'data-x')), law(2, good + tr(2, '예시령 입법예고', '예시부', '-', '-')), good]) assert.equal(await why({src: 'mnotice', word: '청소년'}, bad), 'bad-shape', bad.slice(0, 40));
  assert.deepEqual((await ask({src: 'council', th: 11}, [bills('<tr><td colspan="7">조회된 목록이 없습니다.</td></tr>')])).r.rows, []);
  for (const bad of ['', bills(''), bills(bill('1', '가', ['넘침'])), bills(bill('1', '가'), HEAD.map(h => h.replace('의안제목', '제목')))]) assert.equal(await why({src: 'council', th: 10}, bad), 'bad-shape');
  assert.equal(await why({src: 'council', th: 9}, bills(bill('1', '가'))), 'bad-shape', '다른 대의 표가 오면 쓰지 않는다');
  assert.deepEqual((await ask({src: 'grant', year: 2027}, ['{"ntbdList":[]}'])).r.rows, []);
  assert.equal(await why({src: 'grant', year: 2027}, '{"list":[]}'), 'bad-shape');
  assert.equal(await why({src: 'grant', year: 2027}, '<html>'), 'bad-json');
});

test('확장 의회 의안·공모: 개인 이름과 연락처는 돌려주지 않는다', async () => {
  const c = await ask({src: 'council', th: '10', url: 'x'}, [bills(bill('41', '예시 조례안') + bill('40', '예시청소년센터 재위탁 동의안'))]);
  assert.equal(c.calls[0][0], 'https://council.bucheon.go.kr/assembly/bill/bill.do?reform=download&sTh=10');
  assert.deepEqual(c.r.rows[1], {th: '10', no: '40', kind: '조례안(제정)', name: '예시청소년센터 재위탁 동의안', by: '의원', date: '20261117', com: '행정복지위원회', comR: '원안의결', plen: '20261123', plenR: '원안가결'});
  const g = await ask({src: 'grant', year: 2026}, [JSON.stringify({ntbdList: [gr('2026A', '예시 공모', '예시부', '중앙부처', '2026.12.31')]})]), [url, o] = g.calls[0];
  assert.deepEqual([url, o.method, o.credentials], ['https://www.bojo.go.kr/da/retrieveTaskReqstList.do', 'POST', 'omit']);
  assert.match(o.body, /^curPage=1&perPage=100&searchBsnsYear=2026&searchPssrpSttus=1&/);
  assert.deepEqual(Object.keys(g.r.rows[0]), ['id', 'name', 'org', 'type', 'from', 'due', 'time', 'by', 'reg']);
  assert.ok(!/홍길동|성춘향|0000|example/.test(JSON.stringify([c.r, g.r])));
});

test('확장: 다른 출처는 끊고, 이상한 낱말·대수·연도·자료 이름은 부르지 않으며, 오류는 이름만 돌려준다', async () => {
  const evil = fakePort('polsrc-read', 'https://evil.example');
  loadBackground(async () => assert.fail())(evil); assert.equal(evil.cut, true);
  const bad = [[{src: 'mnotice', word: ''}, 'bad-word'], [{src: 'mnotice', word: '가'.repeat(21)}, 'bad-word'], [{src: 'mnotice', word: '청소년&x=1'}, 'bad-word'], [{src: 'mnotice', word: ['청소년']}, 'bad-word'], [{src: 'council', th: '10&x'}, 'bad-term'], [{src: 'council', th: ''}, 'bad-term'], [{src: 'grant', year: '1999'}, 'bad-year'], [{src: 'https://evil.example'}, 'bad-src'], [null, 'bad-src']];
  for (const [m, e] of bad) { const x = await ask(m, ['']); assert.deepEqual([x.r.error, x.calls.length], [e, 0]); }
  const err = async f => (await ask({src: 'council', th: 10}, [f])).r;
  assert.deepEqual(await err(() => ({ok: false, status: 503})), {type: 'result', ok: false, error: 'http-503'});
  assert.deepEqual(await err(() => { throw new Error('비밀 주소'); }), {type: 'result', ok: false, error: 'failed'});
  assert.deepEqual(await err(() => { throw Object.assign(new Error('x'), {name: 'AbortError'}); }), {type: 'result', ok: false, error: 'timeout'});
  assert.equal((await err('x'.repeat(5000001))).error, 'too-big');
});

test('다리: 새 기능 표시를 두고, 허용한 칸만 한 번 중계한다', () => {
  const posted = [], handlers = [], attrs = {}, ports = [], win = {addEventListener: (t, f) => handlers.push(f), postMessage: m => posted.push(m)};
  win.top = win;
  const chrome = {runtime: {connect: o => { const p = fakePort(o.name); ports.push(p); return p; }, getManifest: () => ({version: '1.202.0'})}};
  vm.runInContext(bridgeSrc, vm.createContext({window: win, document: {documentElement: {setAttribute: (k, v) => { attrs[k] = v; }, getAttribute: k => attrs[k]}}, location: {origin: 'https://gw.bwyf.or.kr'}, chrome, setTimeout, clearTimeout}));
  assert.equal(attrs['data-bwyfgw-polsrc'], '1');
  const send = (data, origin = 'https://gw.bwyf.or.kr') => handlers[0]({source: win, origin, data: {bwyfgw: 'polsrc-read', id: 'a', ...data}});
  send({src: 'council', th: 10}, 'https://evil.example'); send({src: 'etc'}); send({src: 'mnotice', word: '<b>'}); send({src: 'council', th: 'x'}); send({src: 'grant', year: 1});
  assert.equal(ports.length, 0); assert.deepEqual(posted.map(m => m.error), ['bad-word', 'bad-term', 'bad-year']);
  send({src: 'mnotice', word: '청소년', url: 'https://evil.example'});
  assert.deepEqual([ports[0].name, JSON.stringify(ports[0].sent)], ['polsrc-read', '[{"src":"mnotice","word":"청소년"}]']);
  ports[0]._msg({type: 'result', ok: true, rows: []});
  assert.deepEqual([posted.length, posted[3].bwyfgw, posted[3].id], [4, 'polsrc-reply', 'a']);
  for (const h of ['opinion.lawmaking.go.kr', 'council.bucheon.go.kr', 'www.bojo.go.kr']) assert.ok(build.includes(`'https://${h}/*'`), h);
});

test('부처 입법예고: 마감 임박 순, 지난 것은 빼고, 국회 입법예고와 이름이 다르다', () => {
  const p = R.policyMnoticeParse({ok: true, total: 4, rows: [{id: '3', name: '다령', org: '예시부', kind: '부령', from: '20261201', due: '20270110'}, {id: '1', name: '가령', org: '예시부', kind: '대통령령', due: '20261224'}, {id: '2', name: '나령', due: '20261221'}, {id: 'x"', name: '나쁜 번호', due: '20270101'}]});
  assert.deepEqual(R.policyFeedSort('mnotice', p.rows, T).map(r => [r.name, R.policyDday(r.due, T)]), [['가령', 2], ['다령', 19]]);
  assert.deepEqual([p.rows[0].sub, p.rows[0].url], ['예시부 · 부령', 'https://opinion.lawmaking.go.kr/gcom/ogLmPp/3']);
  assert.deepEqual([R.POLICY_FEEDS.notice.label, R.POLICY_FEEDS.mnotice.label], ['국회 입법예고', '부처 입법예고']);
  const bad = R.policyMnoticeParse({ok: false, error: 'bad-shape'});
  assert.equal(bad.ok, false); assert.match(bad.msg, /모양이 바뀌어/); assert.match(R.policyMnoticeParse({error: 'no-extension'}).msg, /최신 판/);
});

test('부천시의회: 대수 계산, 주제 낱말·재단 관련만, 재단이 위', () => {
  assert.deepEqual(['20260630', '20260701', '20300630', '20300701'].map(R.policyCouncilTerm), [9, 10, 10, 11]);
  const row = (no, name, date, o = {}) => ({th: '10', no, kind: '기타', name, by: '시장', date, com: '예시위원회', comR: '', plen: '', plenR: '', ...o});
  const p = R.policyCouncilParse({ok: true, total: 5, rows: [row('5', '주차장 조례안', '20261201'), row('4', '청소년 예시 조례안', '20261120'), row('3', '예시청소년센터 재위탁 동의안', '20260820', {plen: '20260916', plenR: '원안가결'}), row('2', '예시시 여성청소년재단 출연안', '20260821'), row('1', '예시 진흥원 출연안', '20260701')]});
  const s = R.policyCouncilScope(p.rows, ['청소년']);
  assert.deepEqual(s.map(r => [r.id, r.tag]), [['10-2', '재단'], ['10-3', '재단'], ['10-4', '']]);
  assert.match(s[1].sub, /본회의 원안가결\(2026-09-16\) · 시장 발의/);
  assert.equal(s[1].url, 'https://council.bucheon.go.kr/assembly/bill/bill.do?sTh=10&subject=' + encodeURIComponent('예시청소년센터 재위탁 동의안'));
  assert.deepEqual(R.policyCouncilScope(p.rows, ['출연']).map(r => r.id), ['10-2', '10-3', '10-1']);
  assert.ok(R.policyTabsFor('mgmt').includes('council'), '공공·경영 관점에서도 보인다');
});

test('공모사업: 다른 지역 지자체 것은 빼고, 주제 먼저·마감 가까운 순·마감 없는 것은 뒤', () => {
  for (const [o, t] of [['예시부', '중앙부처'], ['예시진흥원', '공공기관 및 단체'], ['경기도', '광역자치단체'], ['경기도 부천시', '기초자치단체'], ['부천시', ''], ['경기도교육청', ''], ['예시농협', '보조사업자(민간 등)']]) assert.ok(R.policyGrantLocal(o, t), o);
  for (const [o, t] of [['경상남도 거제시', '기초자치단체'], ['세종특별자치시(청소년정보포털)', ''], ['제주특별자치도', ''], ['경기도 남양주시', ''], ['부산광역시', '광역자치단체'], ['거제시', '']]) assert.ok(!R.policyGrantLocal(o, t), o);
  const g = (id, name, due, o = {}) => ({id, name, org: '예시부', type: '중앙부처', from: '20261201', due, time: '18:00', by: 'e나라도움', reg: '20261201', ...o});
  const p = R.policyGrantParse({ok: true, total: 7, rows: [g('A', '가 공모', '20261225'), g('B', '청소년 나 공모', '20270110'), g('C', '청소년 나 공모', '20270110'), g('D', '다 공모', '', {by: '기관자체(AI)', time: ''}), g('E', '청소년 라 공모', '20270105', {from: '20270104'}), g('F', '지난 공모', '20261221'), g('G', '남의 공모', '20270101', {org: '경상북도 청송군', type: '기초자치단체'})]});
  const s = R.policyGrantScope(p.rows, ['청소년'], T);
  assert.deepEqual(s.map(r => [r.id, r.tag]), [['E', '주제'], ['B', '주제'], ['A', ''], ['D', '']]);
  assert.equal(s[0].sub, '접수 예정(2027-01-04부터) · 접수 ~2027-01-05 18:00 · 예시부'); assert.match(s[3].sub, /마감일 표시 없음/);
  assert.match(s[1].url, /^https:\/\/www\.bojo\.go\.kr\/bojo\.do\?popShareUrl=.*&nttId=B&pid=POPUP/);
  assert.equal(s[3].url, 'https://www.bojo.go.kr/da/getDA001200View.do', '원문 주소를 확인하지 못한 것은 목록으로');
});

test('모아보기·현황판·근거: 새 종류가 맞는 자리와 상태로 나온다', () => {
  const tag = {id: 'g1', name: '청소년 공모', org: '예시부', due: '20261224', date: '20261201', sub: 's', url: '', tag: '주제'};
  const o = {t8: T, mnotice: [{id: '1', name: '가령', due: '20261224', date: '20261224', sub: '예시부', url: ''}], council: [{id: 'c', name: '재단 출연안', date: '20260821', tag: '재단', sub: '기타', url: ''}], grant: [tag, {...tag, id: 'g2', name: '무관 공모', due: '', tag: ''}], miss: {}};
  assert.deepEqual(R.policyAllFeed(o).map(x => [x.label, x.name]), [['부처 입법예고', '가령'], ['공모사업', '청소년 공모'], ['부천시의회', '재단 출연안']]);
  const by = x => Object.fromEntries(R.policyBoard(x).flatMap(g => g.rows).map(r => [r.id, r])), b = by(o);
  assert.deepEqual(['mnotice', 'council', 'grant'].map(k => [b[k].n, b[k].gist]), [[1, '7일 안 마감 1건 · 가장 빠른 D-2'], [1, '재단 관련 1건 · 그 밖의 주제 관련 0건'], [2, '주제 관련 1건 · 7일 안 마감 1건 · 가장 빠른 D-2']]);
  const none = by({t8: T, miss: {council: '조회 못 함'}}).council;
  assert.deepEqual([none.n, none.state], [null, '조회 못 함']);
  assert.deepEqual(['부처 입법예고', '국회 입법예고', '부천시의회', '공모사업'].map(R.policyBasketSection), ['trend', 'trend', 'trend', 'support']);
  assert.equal(R.policyBasketDate({k: '부처 입법예고', d: '20261224'}), '의견 제출 ~2026-12-24');
});

test('연결 지도: 키 없이 확장으로 받는 자료의 상태와 옛 확장 안내', () => {
  const st = (m, id) => m.datasets.find(d => d.id === id), at = 1000;
  const m = outlookPublicMap({cache: {council: {ok: true, at}, 'mnotice:청소년': {ok: true, at}}, err: {grantall: '확장 프로그램이 예전 판이라 이 자료를 받을 수 없습니다. GW 비서 확장을 최신 판으로 바꿔 주세요.'}});
  assert.deepEqual(['mnotice', 'council', 'grant', 'news'].map(k => st(m, k).state), ['ok', 'ok', 'warn', 'idle']);
  assert.equal(st(m, 'grant').error, '확장 업데이트 필요');
  assert.equal(st(outlookPublicMap({err: {council: '사이트의 표 모양이 바뀌어 읽지 못했습니다.'}}), 'council').state, 'err');
});

test('화면: 확장이 옛 판이면 부르지 않고 안내하며, 한 낱말이라도 실패하면 전체를 실패로 본다', async () => {
  const src = polSrc.slice(polSrc.indexOf('  async function polSrcLoad('), polSrc.indexOf('  async function polBenefitFeed('));
  const run = (flag, reply) => {
    const asked = [], f = new Function('window', 'polExtAsk', 'R', src + 'return polSrcLoad;')({document: {documentElement: {getAttribute: () => flag}}}, async (k, a) => { asked.push(a); return reply(a); }, R);
    return {f, asked};
  };
  const old = run(null, () => ({})), r = await old.f([{src: 'council', th: 10}], R.policyCouncilParse);
  assert.deepEqual([r.ok, old.asked.length], [false, 0]); assert.match(r.msg, /확장을 최신 판으로/);
  const cur = run('1', a => (a.word === '나' ? {ok: false, error: 'timeout'} : {ok: true, total: 80, rows: [{id: '1', name: '가령', due: '20270101'}]}));
  assert.equal((await cur.f([{word: '가'}, {word: '나'}], R.policyMnoticeParse)).ok, false);
  const good = await cur.f([{word: '가'}, {word: '다'}], R.policyMnoticeParse);
  assert.deepEqual([good.ok, good.rows.length, good.capped], [true, 1, true]);
});

test('새 자료: 부처 입법예고는 시작일, 의안은 발의일, 공모는 주제 낱말이 든 것만 접수 시작일로 가리고 재단 의안이 맨 앞', () => {
  const mn = (id, from, due = '20270110') => ({id, name: '시행령 ' + id, date: due, due, from, url: 'u' + id}), gr = (id, from, tag = '주제') => ({id, name: '공모 ' + id, from, due: '20261230', date: '20261201', tag, url: ''});
  const o = {t8: T, prevVisit: '20261220', bills: [{id: 'b', name: '법률안', date: '20261222'}], mnotices: [mn('1', '20261220'), mn('2', '20261219'), mn('3', ''), mn('4', '20261221', '20261221')],
    council: [{id: 'c1', name: '조례안', date: '20261221', tag: ''}, {id: 'c2', name: '재단 출연안', date: '20261220', tag: '재단'}, {id: 'c3', name: '옛 재단 의안', date: '20261219', tag: '재단'}], grants: [gr('1', '20261221'), gr('2', '20261221', ''), gr('3', '20261201'), gr('4', '20270104')]};
  const n = R.policyNewItems(o);
  assert.deepEqual(n.map(x => [x.kind, x.name, x.when, x.tag || '']), [['부천시의회', '재단 출연안', '', '재단'], ['부처 입법예고', '시행령 1', 'D-19', ''], ['법률안', '법률안', '', ''], ['공모사업', '공모 1', 'D-8', ''], ['부천시의회', '조례안', '', '']]);
  assert.deepEqual(R.policyNewItems({...o, prevVisit: ''}), []);
  // 마감 목록에 있는 것은 새 자료에 다시 나오지 않는다
  const f = R.policyFieldFeed({...o, mnotices: [mn('1', '20261221', '20261224')]});
  assert.deepEqual([f.due, f.items.filter(x => x.name === '시행령 1').length, f.news], [1, 1, 4]);
  // 새 국회 입법예고와 같은 의안의 법률안은 한 번만
  assert.deepEqual(R.policyNewItems({t8: T, prevVisit: '20261220', noticePrev: [], notices: [{id: 'b', name: '법률안', due: '20270110'}], bills: o.bills}).map(x => x.kind), ['국회 입법예고']);
});

test('근거 날짜: 새 이름과 예전에 담아 둔 이름 모두 의견 제출 마감으로 적는다', () => {
  for (const k of ['국회 입법예고', '부처 입법예고', '입법예고', '입법예고(의견 제출 중)']) assert.equal(R.policyBasketDate({k, d: '20261224'}), '의견 제출 ~2026-12-24', k);
  for (const k of ['부천시의회', '공모사업', '법령']) assert.equal(R.policyBasketDate({k, d: '20261224'}), '2026-12-24', k);
});

test('저장 정리: 다른 주제의 부처 입법예고는 덜어 내고, 지금 주제와 공용 묶음은 남긴다', () => {
  const now = Date.now(), at = now - 8 * 86400_000, e = {at, rows: []}, c = {'mnotice:청소년': e, 'mnotice:노인·세대': e, 'notice:노인·세대': e, council: e, grantall: e};
  assert.deepEqual(Object.keys(R.policyCachePrune(c, ['청소년'], now)), ['mnotice:청소년', 'council', 'grantall']);
  const big = {'mnotice:청소년': {at: now, rows: ['x'.repeat(50)]}, 'mnotice:노인·세대': {at: now, rows: ['x'.repeat(50)]}};
  assert.deepEqual(Object.keys(R.policyCachePrune(big, ['청소년'], now, {days: 7, chars: 120})), ['mnotice:청소년']);
});
