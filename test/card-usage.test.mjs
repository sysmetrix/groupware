// v1.21 카드 사용내역: 기간·상태 계산, 수집기 복호화·필드 제한, 화면 연결
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as C from '../src/live/card-usage.mjs';
import {handlerSource, isRegistered, defaultDispatch} from './lib/handlers.mjs';

const NOW = new Date('2026-11-25T03:00:00Z'); // 2026-11-25(수) 12:00 KST
const ORIGIN = 'https://gw.bwyf.or.kr';

test('기간 단추: 이번 달·지난달·최근 3개월·올해, 잘못된 직접 기간은 이번 달', () => {
  assert.deepEqual(C.cduPeriod('month', NOW), {kind: 'month', from: '20261101', to: '20261125'});
  assert.deepEqual(C.cduPeriod('last', NOW), {kind: 'last', from: '20261001', to: '20261031'});
  assert.deepEqual(C.cduPeriod('m3', NOW), {kind: 'm3', from: '20260901', to: '20261125'});
  assert.deepEqual(C.cduPeriod('year', NOW), {kind: 'year', from: '20260101', to: '20261125'});
  assert.deepEqual(C.cduPeriod('custom', NOW, {from: '2026-10-05', to: '2026-10-20'}), {kind: 'custom', from: '20261005', to: '20261020'});
  assert.equal(C.cduPeriod('custom', NOW, {from: '2026-10-20', to: '2026-10-05'}).kind, 'month');
  // 1월의 지난달은 전년도 12월
  assert.deepEqual(C.cduPeriod('last', new Date('2027-01-10T03:00:00Z')), {kind: 'last', from: '20261201', to: '20261231'});
  // 한국 시간 자정 직후도 그날로 계산
  assert.equal(C.cduPeriod('month', new Date('2026-11-30T15:30:00Z')).from, '20261201');
});

const ROWS = [
  {date: '20261124', time: '18:49', card: '(가)법인카드1', place: '김밥집', amount: 18000, status: 'open', approvalNo: '111'},
  {date: '20261103', time: '19:05', card: '(가)법인카드1', place: '인쇄소', amount: 307670, status: 'done', resolution: '20261104-8'},
  {date: '20261112', time: '10:27', card: '(나)법인카드2', place: '복사집', amount: 1540000, status: 'open', approvalNo: '222'},
  {date: '20261102', time: '12:09', card: '(나)법인카드2', place: '법원', amount: 3000, status: 'other'},
  {date: '20261110', time: '09:00', card: '(가)법인카드1', place: '꽃집', amount: 30000, status: 'open', returned: true},
];

test('상태·카드·찾기어로 거르고 거른 줄만 더한다', () => {
  const v = C.cduView(ROWS, {state: 'open'});
  assert.deepEqual(v.counts, {open: 3, done: 1, other: 1, all: 5});
  assert.equal(v.rows.length, 3);
  assert.equal(v.amount, 18000 + 1540000 + 30000);
  assert.equal(v.openAmount, 18000 + 1540000 + 30000);
  assert.equal(v.oldestOpen, '20261110');
  assert.deepEqual(v.cards.map(c => [c.card, c.count]), [['(가)법인카드1', 2], ['(나)법인카드2', 1]]);
  const one = C.cduView(ROWS, {state: 'open', card: '(나)법인카드2'});
  assert.equal(one.amount, 1540000);
  assert.equal(C.cduView(ROWS, {state: 'all', q: '복 사'}).rows.length, 1); // 띄어쓰기 무시
  assert.equal(C.cduView(ROWS, {state: 'all', q: '1540000'}).rows.length, 1);
  assert.equal(C.cduView(ROWS, {state: 'done'}).rows[0].resolution, '20261104-8');
  assert.equal(C.cduView(null).rows.length, 0);
});

test('표시 문구: 요일·결의 상태·지난 날수', () => {
  assert.equal(C.cduDayLabel('20261125'), '11/25(수)');
  assert.equal(C.cduDash('20261105'), '2026-11-05');
  assert.equal(C.cduStatusLabel(ROWS[0]), '결의 전');
  assert.equal(C.cduStatusLabel(ROWS[4]), '결의 전(회수됨)');
  assert.equal(C.cduStatusLabel(ROWS[1]), '결의 20261104-8');
  assert.match(C.cduStatusLabel(ROWS[3]), /다른 처리/);
  assert.equal(C.cduAgeDays('20261110', NOW), 15);
  assert.equal(C.cduAgeDays('', NOW), null);
});

// ---------- 수집기 ----------
const enc = s => '@!E!@' + Buffer.from(String(s)).toString('base64') + '@!E!@';
async function loadCollector(respond, {crypto = true} = {}) {
  const src = readFileSync(new URL('../src/live/collector.browser.js', import.meta.url), 'utf8');
  const calls = [];
  const client = {call() {}, post: (p, body, opts) => { calls.push({p, body, opts}); return respond(p, body, opts); }};
  const keys = [];
  const util = {encrypt: s => s, decrypt: (s, key, kind) => { keys.push([key, kind]); return Buffer.from(s, 'base64').toString(); }};
  const req = id => (id === '7' ? {default: util} : {A: client});
  req.m = {42: function signer() { return 'wehago-sign getTransactionId'; }};
  if (crypto) req.m[7] = function fetchUtil() { return 'this.decryptResult=(e)=>e.indexOf("@!E!@")'; };
  const window = {webpackChunkklago_ui_gw: {push: ([, , cb]) => cb(req)}};
  const userInfo = {ucUserInfo: {empSeq: '1', groupSeq: 'grp', compSeq: 'c', deptSeq: 'd', loginId: 'u', erpEmpSeq: 'E1', erpCompSeq: '1000', empName: '홍길동'}, erpUserInfo: {userCode: 'E1', deptCode: 'D9', companyCode: '1000'}};
  const sandbox = {window, location: {origin: ORIGIN}, sessionStorage: {getItem: () => JSON.stringify(userInfo)}, performance: {now: () => 0}, Intl, Date, JSON, Promise, setTimeout, clearTimeout, Object, Array, String, Number, Set, Map, Math, Function, Error};
  vm.createContext(sandbox);
  vm.runInContext(src, sandbox);
  return {api: window.BWYFGW, calls, keys};
}
const RAW = [
  {issDt: enc('20261102'), issSq: 1, issTime: enc('12:56'), attrNm: enc('(가)법인카드1'), trCd: enc('96'), cardNb: enc('1234********5678'), chainName: enc('국밥집'), chainRegnb: enc('1234567890'), chainCeoNm: enc('대표'), chainTel: enc('0321234567'), chainAddr: enc('주소'), sunginNb: enc('30001234'), sunginAm: enc('54000.0000'), vatAm: enc('0.0000'), gisuDt: enc('20261109'), gisuNb: enc('20261109-7'), isuDt: enc('00000000'), docuNb: '', getNb: null, approState: null, getbackFg: enc('N'), transferFg: enc('N')},
  {issDt: enc('20261124'), issSq: 2, issTime: enc('15:13'), attrNm: enc('(가)법인카드1'), trCd: enc('96'), cardNb: enc('1234********5678'), chainName: enc('통신사'), sunginNb: enc('30005678'), sunginAm: enc('131600.0000'), vatAm: enc('0.0000'), gisuDt: null, gisuNb: '', isuDt: enc('00000000'), docuNb: '', getNb: null, approState: null, getbackFg: null, transferFg: enc('N')},
  {issDt: enc('20261105'), issSq: 3, issTime: enc('09:00'), attrNm: enc('(나)법인카드2'), chainName: enc('문구점'), sunginAm: enc('9000'), gisuDt: enc('20261106'), gisuNb: enc('20261106-1'), isuDt: enc('00000000'), getbackFg: enc('Y'), approState: null},
  {issDt: enc('20261106'), issSq: 4, issTime: enc('10:00'), attrNm: enc('(나)법인카드2'), chainName: enc('서점'), sunginAm: enc('12000'), gisuDt: null, isuDt: enc('00000000'), approState: '1'},
];

test('카드 사용내역: 결의서 [카드승인내역]과 같은 조건으로 암호화 요청하고 필요한 칸만 풀어 돌려준다', async () => {
  const {api, calls, keys} = await loadCollector(() => Promise.resolve({resultCode: 0, resultData: RAW}));
  const r = await api.cardUsage({from: '2026-11-01', to: '20261125'});
  const c = calls.find(x => x.p === '/nonprofit/cardAuth/0BN00001');
  assert.ok(c);
  assert.equal(c.opts.encrypt, true);
  assert.deepEqual(JSON.parse(JSON.stringify(c.body)), {trCds: '', issDtFrom: '20261101', issDtTo: '20261125', searchText: '', docuFg: '', commitFg: '0', authFg: ['1', '2', '3'], empCd: 'E1', deptCd: 'D9'});
  assert.ok(keys.every(([k, kind]) => k === 'grp' && kind === 'AES'), '그룹 키로 그룹웨어 복호화 함수 사용');
  assert.deepEqual(r.rows.map(x => [x.date, x.status]), [['20261124', 'open'], ['20261106', 'other'], ['20261105', 'open'], ['20261102', 'done']]); // 최근 순
  const done = r.rows.find(x => x.date === '20261102');
  assert.equal(done.amount, 54000);
  assert.equal(done.place, '국밥집');
  assert.equal(done.resolution, '20261109-7');
  assert.equal(done.time, '12:56');
  assert.equal(r.rows.find(x => x.date === '20261105').returned, true); // 회수된 결의는 다시 결의 전
  const text = JSON.stringify(r);
  assert.equal(done.ebankKey, '');
  for (const secret of ['1234********5678', '@!E!@']) assert.ok(!text.includes(secret), '버리는 칸: ' + secret);
  assert.match(r.url, /NCA0020/);
  const open = await api.cardUsage({from: '20261101', to: '20261125', state: 'open'});
  assert.equal(calls.at(-1).body.commitFg, '2');
  assert.equal(open.state, 'open');
});

test('증빙 작성자: 결의일·순번으로 조회하고 권한 없음, 충돌, 회수된 증빙은 연결하지 않는다', async () => {
  const old = {...RAW[0], gisuDt: enc('20270102'), gisuNb: enc('20270102 - 003')};
  const withId = (id, day, seq) => ({...RAW[0], issSq: id, gisuDt: enc(day), gisuNb: enc(day + '-' + seq)});
  const raw = [old, RAW[2], withId(5, '20261109', 21), withId(6, '20261109', 22), withId(7, '20261109', 99), withId(8, '20261109', 23)];
  const record = (seq, korNm, extras = {}) => ({gisuDt: seq === '03' ? '20270102' : '20261109', gisuSq: seq, korNm, deptNm: '예시 부서', noDoc: '예시팀-101', isAuthorized: null, internal: '버리는 칸', ...extras});
  const {api, calls} = await loadCollector((p, body) => ({resultCode: 0, resultData: p.includes('cardAuth') ? raw : p.includes('CP0001') ? [{pjtCd:'A100'}, {pjtCd:'A100'}] : {result: body.gisu === '13' ? [record('03', '가나다'), record('03', '가나다')] : [record(21, '인가되지 않은 사람', {isAuthorized:'N'}), record(22, '다라'), record(22, '바마'), record(23, '권한 표기 미확인', {isAuthorized:undefined}), record(1, '회수된 사람')]}}));
  const r = await api.cardUsage({from:'20261101', to:'20261125', withAuthors:true});
  const lookups = calls.filter(x => x.p === '/nonprofit/popup/0BN00001');
  assert.deepEqual(JSON.parse(JSON.stringify(lookups.map(x => [x.body.mgtCd, x.body.searchPeriod, x.body.gisu]))), [
    [['A100'], {frDt:'20261109', toDt:'20261109'}, '12'], [['A100'], {frDt:'20270102', toDt:'20270102'}, '13'],
  ]);
  assert.equal(r.rows.filter(x => x.resolutionDetail).length, 1);
  assert.equal(JSON.stringify(r.rows.find(x => x.resolutionDetail).resolutionDetail), JSON.stringify({author:'가나다', dept:'예시 부서', docNo:'예시팀-101'}));
  for (const q of ['가 나 다','예시부서','예시팀-101','20270102-003']) assert.equal(C.cduView(r.rows,{state:'done',q}).rows.length, 1);
  assert.equal(C.evidenceAuthorLabel(r.rows.find(x => x.seq === 5)), '확인되지 않음');
  assert.equal(C.evidenceAuthorLabel(r.rows.find(x => x.returned)), '');
});

test('일부 결의된 세금계산서에도 작성자를 붙이며 원장 오류가 나도 증빙은 남긴다', async () => {
  const etax = [{issDt:'20261101', gisuDt:'20261103', gisuNb:'20261103 - 12', sumAm:1000, balanceAm:400, abdocuAm:600}];
  let failure = false;
  const {api, calls} = await loadCollector((p) => {
    if (failure && p.includes('/popup/')) throw new Error('원장 오류');
    return {resultCode:0, resultData:p.includes('etaxAuth') ? etax : p.includes('CP0001') ? [{pjtCd:'A100'}] : {result:[{gisuDt:'20261103',gisuSq:12,korNm:'가나다',noDoc:'-',isAuthorized:'Y'}]}};
  });
  const opts = {from:'20261101',to:'20261110'};
  const basic = await api.etaxInvoices(opts);
  assert.equal(calls.length, 1);
  assert.equal(basic.rows[0].resolutionDetail, undefined);
  const enriched = await api.etaxInvoices({...opts,withAuthors:true});
  assert.equal(C.etxView(enriched.rows,{q:'가나다'}).rows.length, 1);
  assert.equal(enriched.rows[0].resolutionDetail.docNo, '');
  failure = true;
  const degraded = await api.etaxInvoices({...opts,withAuthors:true});
  assert.equal(degraded.authorError, true);
  assert.equal(degraded.rows[0].balance, 400);
  assert.equal(C.evidenceAuthorLabel(degraded.rows[0]), '확인되지 않음');
});

test('카드 사용내역: 기간 확인과 복호화 기능이 없을 때의 실패', async () => {
  const {api, calls} = await loadCollector(() => Promise.resolve({resultCode: 0, resultData: RAW}), {crypto: false});
  await assert.rejects(api.cardUsage({from: '20261125', to: '20261101'}), e => e.code === 'BAD_QUERY');
  await assert.rejects(api.cardUsage({from: '20250101', to: '20261125'}), e => e.code === 'BAD_QUERY');
  assert.equal(calls.length, 0, '잘못된 기간은 요청하지 않음');
  await assert.rejects(api.cardUsage({from: '20261101', to: '20261125'}), e => e.code === 'DECRYPT_NOT_FOUND');
  // 암호화되지 않은 응답은 복호화 기능 없이도 읽는다
  const plain = await loadCollector(() => Promise.resolve({resultCode: 0, resultData: [{issDt: '20261101', issTime: '10:00', attrNm: '카드', chainName: '가게', sunginAm: '1000', gisuDt: null, isuDt: '00000000'}]}), {crypto: false});
  assert.equal((await plain.api.cardUsage({from: '20261101', to: '20261125'})).rows[0].status, 'open');
  const bad = await loadCollector(() => Promise.resolve({resultCode: 0, resultData: {}}));
  await assert.rejects(bad.api.cardUsage({from: '20261101', to: '20261125'}), e => e.code === 'BAD_RESPONSE');
});

test('카드 사용내역 화면: 예산 집행의 하위 탭으로 연결되고 처리기가 있다', () => {
  const frag = readFileSync(new URL('../src/live/wc/budget/card.js', import.meta.url), 'utf8');
  const home = readFileSync(new URL('../src/live/wc/budget/budget-home.js', import.meta.url), 'utf8');
  const view = readFileSync(new URL('../src/live/wc/budget/budget.js', import.meta.url), 'utf8');
  // v1.23: 카드 사용내역·세금계산서는 '카드·세금계산서' 한 탭 안의 증빙 종류 버튼이다.
  assert.match(home, /tab\(\['card', 'etax'\], '카드·세금계산서'\)/);
  assert.match(home, /\[\['card', '카드 사용내역'\], \['etax', '세금계산서'\]\]/);
  assert.match(home, /\['mine', 'detail', 'all', 'card', 'etax'\]\.includes\(v\)/);
  assert.match(view, /m === 'card' && typeof vBudgetCard === 'function'/);
  for (const act of new Set([...frag.matchAll(/data-act="(cdu\w+)"/g)].map(m => m[1]))) assert.match(frag, new RegExp(`HOME_ACTS\\.${act} =`), act);
  assert.ok(!/cardNb|chainRegnb/.test(frag), '화면은 카드번호·사업자번호를 다루지 않음');
  assert.match(frag, /esc\(r\.place\)/);
  assert.match(frag, /esc\(r\.card\)/);
});

test('세금계산서: 결의서 [전자(세금)계산서발행내역]과 같은 조건으로 평문 요청하고 필요한 칸을 돌려준다', async () => {
  const RAWE = [
    {issDt: '20261102', issSq: '1', trNm: '자문세무', trregNb: '3053450356', issNo: '202611024100004282156252', sumAm: '330000.0000', supAm: '300000.0000', vatAm: '30000.0000', abdocuAm: 0, balanceAm: 330000, taxTy: '2', itemDc: '8월 자문료', gisuNb: '', gisuDt: null},
    {issDt: '20261110', issSq: '1', trNm: '교육원', trregNb: '1112233334', issNo: 'N2', sumAm: '2160000.0000', supAm: '2160000.0000', vatAm: '0.0000', abdocuAm: 2160000, balanceAm: 0, taxTy: '4', itemDc: '교육', gisuNb: '20261112-3', gisuDt: '20261112'},
    {issDt: '20261105', issSq: '1', trNm: '인쇄소', trregNb: '5556677778', issNo: 'N3', sumAm: '100000.0000', supAm: '100000.0000', vatAm: '0.0000', abdocuAm: 40000, balanceAm: 60000, taxTy: '4', itemDc: '', gisuNb: '20261106-1', gisuDt: '20261106'},
  ];
  const {api, calls} = await loadCollector(() => Promise.resolve({resultCode: 0, resultData: RAWE}));
  const r = await api.etaxInvoices({from: '2026-11-01', to: '20261125'});
  const c = calls.find(x => x.p === '/nonprofit/etaxAuth/0BN00001');
  assert.ok(c);
  assert.notEqual(c.opts.encrypt, true);
  assert.deepEqual(JSON.parse(JSON.stringify(c.body)), {issDtFrom: '20261101', issDtTo: '20261125', searchText: '', divObj: ['1000'], docuFg: '4', reflectFg: '0', docuNbText: '지출결의/계산서', evidType: ['2', '4']});
  assert.deepEqual(r.rows.map(x => [x.date, x.status, x.sum]), [['20261110', 'done', 2160000], ['20261105', 'partial', 100000], ['20261102', 'open', 330000]]);
  const v = C.etxView(r.rows, {state: 'open'});
  assert.deepEqual(v.counts, {open: 2, done: 1, all: 3});
  assert.equal(v.openAmount, 390000); // 결의 전 330000 + 남은 60000
  assert.equal(C.etxView(r.rows, {state: 'all', q: '자문'}).rows.length, 1);
  assert.equal(C.etxTaxLabel(r.rows[0]), '면세');
  assert.equal(C.etxBizNo('3053450356'), '305-34-50356');
  await assert.rejects(api.etaxInvoices({from: '20261125', to: '20261101'}), e => e.code === 'BAD_QUERY');
  const bad = await loadCollector(() => Promise.resolve({resultCode: 0, resultData: {}}));
  await assert.rejects(bad.api.etaxInvoices({from: '20261101', to: '20261125'}), e => e.code === 'BAD_RESPONSE');
  const s = await loadCollector(() => Promise.resolve({resultCode: 0, resultData: RAWE}));
  await s.api.etaxInvoices({from: '20261101', to: '20261125', state: 'open'});
  assert.equal(s.calls[0].body.reflectFg, '2');
});
test('세금계산서 화면: 예산 집행의 하위 탭으로 연결되고 처리기가 있다', () => {
  const frag = readFileSync(new URL('../src/live/wc/budget/etax.js', import.meta.url), 'utf8');
  const home = readFileSync(new URL('../src/live/wc/budget/budget-home.js', import.meta.url), 'utf8');
  const view = readFileSync(new URL('../src/live/wc/budget/budget.js', import.meta.url), 'utf8');
  assert.match(home, /segBar\('증빙 종류', 'bMode', \[\['card', '카드 사용내역'\], \['etax', '세금계산서'\]\], m\)/);
  assert.match(view, /m === 'etax' && typeof vBudgetEtax === 'function'/);
  for (const act of new Set([...frag.matchAll(/data-act="(etx\w+)"/g)].map(m => m[1]))) assert.match(frag, new RegExp(`HOME_ACTS\\.${act} =`), act);
  assert.ok(!/chainRegnb|cardNb/.test(frag));
});

test('매출전표: 그룹웨어 전표 창 주소를 만든다', () => {
  const u = C.cduSlipUrl({approvalNo: '54533835', date: '20261124', seq: 18, ebankKey: '2894'});
  assert.equal(u, 'https://gw.bwyf.or.kr/#/popup?MicroModuleCode=nonprofit&coCd=1000&sunginNb=54533835&issDt=20261124&issSq=18&ebankKey=2894&evidFg=5&callComp=CommonPopup');
  assert.equal(C.cduSlipUrl({date: '20261124'}), '');
});

test('매출전표 화면: 금액 단추가 그룹웨어 전표 창을 연다', () => {
  const frag = readFileSync(new URL('../src/live/wc/budget/card.js', import.meta.url), 'utf8');
  assert.match(frag, /data-act="cduSlip" data-url="\$\{esc\(R\.cduSlipUrl/);
  assert.match(frag, /popup=yes,width=\$\{width\},height=\$\{height\}/);
  assert.match(frag, /w\.resizeTo\(/);
  assert.match(frag, /box\.getBoundingClientRect\(\)\.height/);
  assert.doesNotMatch(frag, /PNG에 카드번호가 포함됩니다/);
  assert.match(frag, /canvas\.toBlob\(resolve, 'image\/png'\)/);
  assert.match(frag, /function cduSlipNeed/);
  assert.match(frag, /function cduSlipPng/);
  assert.match(frag, /getComputedStyle\(rc, '::before'\)/, 'PNG에 전표 틀(::before 카드)을 그린다');
  assert.match(frag, /getComputedStyle\(rc, '::after'\)/, 'PNG에 오른쪽 구멍 무늬를 그린다');
  assert.match(frag, /holes/);
  assert.match(frag, /CDU\.owner !== owner/);
  assert.match(frag, /이미지가 포함된 전표는 저장할 수 없습니다/);
  assert.match(frag, /if \(!w\).*팝업이 차단/);
  assert.match(frag, /data-act="cduPrepare"/);
  assert.match(frag, /r\.status !== 'open'/);
  const events = handlerSource();
  for (const n of ["cduSlip","cduPrepare"]) assert.ok(isRegistered(n), n + ' 처리기 등록'); assert.ok(defaultDispatch());
  const expense = readFileSync(new URL('../src/live/wc/budget/expense.js', import.meta.url), 'utf8');
  assert.match(expense, /S\.expSelectedCard = null/);
  assert.match(expense, /selected \? \{\.\.\.selected\} : blankCard\(\)/);
  assert.match(expense, /자동으로 연결된 것은 아닙니다/);
  assert.ok(!/cardNb|chainRegnb/.test(frag));
});

test('증빙 찾기: 여러 칸을 이어 쳐도 찾고, 회계단위가 다르면 작성자를 붙이지 않는다', async () => {
  const card = [{date: '20261201', place: '예시 식당', card: '예시카드', approvalNo: '1', amount: 10, status: 'done', resolution: '20261202-1', resolutionDetail: {author: '가나다'}}];
  for (const q of ['예시 식당 예시카드', '가나다']) assert.equal(C.cduView(card, {state: 'all', q}).rows.length, 1);
  assert.equal(C.etxView([{supplier: '예시상사', item: '용지', sum: 1, status: 'done'}], {state: 'all', q: '예시상사 용지'}).rows.length, 1);
  const src = readFileSync(new URL('../src/live/collector.browser.js', import.meta.url), 'utf8');
  assert.match(src, /withAuthors && \(co !== String\(ctx\.erpCompSeq \|\| ''\) \|\| await evidenceAuthors/);
});
