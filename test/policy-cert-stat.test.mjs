import test from 'node:test';
import assert from 'node:assert/strict';
import {policyCertParse, policyCertPrice, policyCertView, policyStatParse, policyStatIndexAdd, policyStatIndexList, policyStatTable, policyHighlights} from '../src/live/policy-model.mjs';

// 아래 자료는 모두 지어낸 것이다(실제 기관·프로그램 아님).
const cxml = (items, total = items.length) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><response><header><resultCode>00</resultCode><resultMsg>NORMAL SERVICE.</resultMsg></header><body><items>${items.join('')}</items><numOfRows>100</numOfRows><pageNo>1</pageNo><totalCount>${total}</totalCount></body></response>`;
const citem = (o = {}) => `<item><nums>${o.nums ?? 'A-1'}</nums><organNm>${o.org ?? '예시청소년센터'}</organNm><pgmNm>${o.name ?? '예시 업사이클링 체험'}</pgmNm><price>${o.price ?? '0'}</price><sdate>${o.sdate ?? '2026/11/25'}</sdate><target>${o.target ?? '초(15명)'}</target></item>`;

test('인증프로그램 목록: 번호·이름이 있는 것만, 날짜는 8자리, 참가비는 숫자', () => {
  const p = policyCertParse(cxml([citem(), citem({nums: '', name: '번호 없음'}), citem({nums: 'A-2', price: '10,000', sdate: '2026/10/01', name: '유료  프로그램'})], 15));
  assert.deepEqual([p.ok, p.total, p.rows.length], [true, 15, 2]);
  assert.deepEqual([p.rows[0].date, p.rows[0].price, p.rows[1].price, p.rows[1].name], ['20261125', 0, 10000, '유료 프로그램']);
  assert.deepEqual([0, 12000, null].map(policyCertPrice), ['무료', '12,000원', '']);
  assert.equal(policyCertParse(cxml([], 0)).rows.length, 0);
});

test('인증프로그램 오류: 빈 응답·활용신청 전·결과 코드 오류', () => {
  assert.equal(policyCertParse('').ok, false);
  assert.match(policyCertParse('<OpenAPI_ServiceResponse><cmmMsgHeader><errMsg>SERVICE_KEY_IS_NOT_REGISTERED_ERROR</errMsg><returnAuthMsg>등록되지 않은 서비스키</returnAuthMsg></cmmMsgHeader></OpenAPI_ServiceResponse>').msg, /활용신청/);
  assert.equal(policyCertParse('<response><header><resultCode>99</resultCode><resultMsg>서버 오류</resultMsg></header></response>').msg, '서버 오류');
});

test('인증프로그램 보기: 재단 운영 기관이 먼저, 그다음 최근 등록순', () => {
  const rows = policyCertParse(cxml([citem({nums: '1', org: '다른센터', sdate: '2026/12/01', name: 'ㄱ'}), citem({nums: '2', org: '재단센터', sdate: '2026/01/01', name: 'ㄴ'}), citem({nums: '3', org: '다른센터', sdate: '2026/12/09', name: 'ㄷ'})])).rows;
  const v = policyCertView(rows, ['재단센터']);
  assert.deepEqual(v.map(r => r.id), ['2', '3', '1']);
  assert.deepEqual(v.map(r => r.ours), [true, false, false]);
});

const sj = (items, total = items.length, h = {resultCode: '0', resultMsg: 'NORMAL SERVICE'}) => ({response: {header: h, body: {resultType: 'json', totalCount: total, items: {item: items}}}});
const sitem = (o = {}) => ({exmnClsfNm: '청소년', exmnNm: '청소년 종합 실태조사', exmnYr: '2020', statsId: 'DT_1', statsNm: o.n ?? '예시 만족도', lclsfNm: o.c ?? '전체', mclsfNm: o.m ?? '소계', sclsf1Nm: o.s1 ?? '', sclsf2Nm: o.s2 ?? '', qitemCn: o.q ?? '① 매우 만족', dataVl: o.v ?? '12.3'});

test('실태조사 통계 줄: 짧은 키로 줄이고, 오류는 한국어로', () => {
  const p = policyStatParse(sj([sitem(), sitem({q: '② 만족', v: ''})], 2));
  assert.deepEqual([p.ok, p.total, p.rows.length], [true, 2, 2]);
  assert.deepEqual(p.rows[0], {n: '예시 만족도', y: '2020', c: '전체', m: '소계', s1: '', s2: '', q: '① 매우 만족', v: '12.3'});
  assert.equal(policyStatParse(sj({...sitem()}, 1)).rows.length, 1); // 한 줄이면 객체로 온다
  assert.equal(policyStatParse(null).ok, false);
  assert.equal(policyStatParse(sj([], 0, {resultCode: '12', resultMsg: '서비스 오류'})).msg, '서비스 오류');
  assert.match(policyStatParse({OpenAPI_ServiceResponse: {cmmMsgHeader: {errMsg: 'SERVICE_KEY_IS_NOT_REGISTERED_ERROR', returnAuthMsg: '등록되지 않은 서비스키'}}}).msg, /활용신청/);
});

test('통계 이름 목록: 줄 수를 합치고 가나다순', () => {
  const acc = {};
  policyStatIndexAdd(acc, [{n: '나 통계'}, {n: '가 통계'}, {n: '나 통계'}, {n: ''}, null]);
  policyStatIndexAdd(acc, [{n: '가 통계'}]);
  assert.deepEqual(policyStatIndexList(acc), [['가 통계', 2], ['나 통계', 2]]);
  assert.deepEqual(policyStatIndexList(null), []);
});

test('통계 표: 기본은 전체, 고른 기준의 열·항목 행, 빈 값은 –', () => {
  const rows = policyStatParse(sj([
    sitem({s1: '1순위', q: '개인', v: '48.3'}), sitem({s1: '1순위', q: '가족', v: ''}),
    sitem({c: '성별', m: '남', s1: '1순위', q: '개인', v: '40'}), sitem({c: '성별', m: '여', s1: '1순위', q: '개인', v: '55.5'}), sitem({c: '성별', m: '여', s1: '1순위', q: '가족', v: '3'}),
  ])).rows;
  const all = policyStatTable(rows, '');
  assert.deepEqual([all.groups, all.group, all.cols, all.year], [['전체', '성별'], '전체', ['소계'], '2020']);
  assert.deepEqual(all.lines, [{label: '1순위 · 개인', vals: ['48.3']}, {label: '1순위 · 가족', vals: ['–']}]);
  const g = policyStatTable(rows, '성별');
  assert.deepEqual(g.cols, ['남', '여']);
  assert.deepEqual(g.lines, [{label: '1순위 · 개인', vals: ['40', '55.5']}, {label: '1순위 · 가족', vals: ['–', '3']}]);
  assert.equal(policyStatTable(rows, '없는 기준').group, '전체');
  assert.deepEqual(policyStatTable(null, ''), {groups: [], group: '', cols: [], lines: [], year: ''});
  // '전체'가 없는 통계는 첫 기준
  assert.equal(policyStatTable([{c: '연령별', m: '만9-12세', s1: '', s2: '', q: 'a', v: '1', y: '2020'}], '').group, '연령별');
});

test('핵심 한눈에: 인증 프로그램 카드는 부천 건수가 있을 때만', () => {
  const c = policyHighlights({t8: '20261210', cert: {n: 15, last: '20261125'}}).find(x => x.id === 'cert');
  assert.deepEqual([c.tab, c.t, c.s], ['cert', '부천시 15개', '가장 최근 등록 2026-11-25']);
  assert.equal(policyHighlights({t8: '20261210', cert: {n: 0, last: ''}}).some(x => x.id === 'cert'), false);
});
