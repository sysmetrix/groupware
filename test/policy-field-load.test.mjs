// 현장 공공데이터 불러오기(polFieldLoad): 시도 조건 유무, 쪽 수 한도, 조건이 안 맞을 때의 재시도, 활용신청 전 안내, 경기도 줄만 보관.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as R from '../src/live/policy-model.mjs';

const src = readFileSync(new URL('../src/live/wc/policy/field.js', import.meta.url), 'utf8');
const code = src.slice(src.indexOf('  const POL_FIELD_SIG'), src.indexOf('  const polFieldKey'));
function make(handler) {
  const calls = [];
  const ctx = {R, polQs: o => Object.entries(o).map(([k, v]) => k + '=' + v).join('&'), polKeyMsg: e => (/401|403/.test(e) ? "이 자료의 활용신청이 필요합니다(공공데이터포털 '활용신청', 자동 승인)." : e),
    polFetch: async url => { calls.push(url); return handler(new URL(url)); }, Math, Array};
  vm.createContext(ctx); vm.runInContext(code + '\nthis.load = polFieldLoad;', ctx);
  return {load: ctx.load, calls};
}
const std = (n, o = {}) => Array.from({length: n}, (_, i) => ({cntrNm: '센터' + i, ctpvNm: o.ctpv || '경기도', sggNm: o.sgg || '부천시', lctnRoadNm: '경기도 부천시 x', pscpCnt: 20}));
const page = (items, total) => ({body: {header: {resultCode: '00', resultMsg: 'NORMAL SERVICE.'}, body: {items: {item: items}, totalCount: String(total)}}}); // 실제 응답 모양

test('표준데이터(지역아동센터): 경기도 조건으로 받고, 경기도 줄만 보관한다', async () => {
  const h = make(u => page([...std(2), ...std(1, {ctpv: '서울특별시', sgg: '강남구'})], 3));
  const r = await h.load('localChild', 'KEY');
  assert.equal(r.ok, true); assert.equal(r.rows.length, 2); assert.equal(h.calls.length, 1);
  const u = new URL(h.calls[0]); assert.equal(u.searchParams.get('CTPV_NM'), '경기도'); assert.equal(u.searchParams.get('type'), 'json'); assert.equal(u.searchParams.get('numOfRows'), '1000');
});

test('경기도 조건에 한 건도 없으면 조건 없이 한 번 더 받아 거른다', async () => {
  const h = make(u => (u.searchParams.get('CTPV_NM') ? page([], 0) : page([...std(1), ...std(2, {ctpv: '부산광역시', sgg: '중구'})], 3)));
  const r = await h.load('localChild', 'KEY');
  assert.equal(h.calls.length, 2); assert.equal(r.rows.length, 1);
});

test('쪽 수 한도: 표준데이터 4쪽, 건강증진센터(조건 없음)는 8쪽까지, 넘으면 알린다', async () => {
  const big = make(u => page(std(1), 20000));
  const r = await big.load('localChild', 'KEY'); assert.equal(big.calls.length, 4); assert.equal(r.cut, true); assert.match(r.notes[0], /앞부분/);
  const hp = make(u => page([{hpCnterNm: 'a', rdnmadr: '경기도 부천시 길 1'}], 20000));
  await hp.load('hpCenter', 'KEY'); assert.equal(hp.calls.length, 8);
  assert.equal(new URL(hp.calls[0]).searchParams.get('CTPV_NM'), null, '건강증진센터에는 시도 조건이 없다');
});

test('활용신청 전(403)·응답 모양 이상·연결 실패는 안내 문구로, 거짓 목록은 만들지 않는다', async () => {
  const a = await make(() => ({error: '응답 403'})).load('localChild', 'KEY');
  assert.equal(a.ok, false); assert.match(a.msg, /활용신청이 필요/);
  const b = await make(() => ({body: {OpenAPI_ServiceResponse: {cmmMsgHeader: {errMsg: 'SERVICE_KEY_IS_NOT_REGISTERED_ERROR'}}}})).load('disabProg', 'KEY');
  assert.match(b.msg, /활용신청이 필요/);
  const c = await make(() => ({body: {unexpected: 1}})).load('localChild', 'KEY');
  assert.equal(c.ok, false); assert.match(c.msg, /조회하지 못했습니다/);
  assert.equal((await make(() => ({error: '연결하지 못했습니다.'})).load('hpCenter', 'KEY')).msg, '연결하지 못했습니다.');
  assert.equal((await make(() => page([], 0)).load('nope', 'KEY')).ok, false);
});