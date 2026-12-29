// 정책 동향 대상·분야별 하위 탭(v1.144): 어떤 주제에 어떤 탭이 보이는지, 현장 탭 구성, 공공데이터 응답 해석, 지역 거르기, 통계 주소.
import test from 'node:test';
import assert from 'node:assert/strict';
import {policyTabsFor, policyTabOk, policyTabFit, policyFieldFor, POLICY_FIELD, POLICY_LINKS, POLICY_LIVE, policyFieldParse, policyFieldView, policyStatUrl, policyTopicAll} from '../src/live/policy-model.mjs';

const COMMON = ['all', 'bill', 'law', 'ordin', 'rule', 'expc', 'notice', 'mnotice', 'council', 'petition', 'report', 'gov', 'benefit', 'grant', 'city'];

test('청소년 전용 탭(시설·인증·실태조사 통계)은 청소년에서만, 조사 문항은 청소년·청년·아동에서만 보인다', () => {
  const ids = t => policyTabsFor(t);
  assert.deepEqual(ids('youth'), [...COMMON, 'ythp', 'facility', 'cert', 'survey', 'stat', 'kyci']);
  assert.deepEqual(ids('young'), [...COMMON, 'ythp', 'field', 'survey']);
  assert.deepEqual(ids('child'), [...COMMON, 'field', 'survey', 'kyci']);
  assert.equal(policyTabOk('health', 'kyci'), true);
  assert.equal(policyTabOk('care', 'kyci'), true);
  assert.equal(policyTabOk('young', 'kyci'), false);
  for (const t of policyTopicAll().map(x => x.id).filter(x => !['youth', 'young', 'child', 'health', 'care'].includes(x)).concat('custom', '', undefined)) {
    assert.deepEqual(ids(t), [...COMMON, 'field'], String(t));
    for (const only of ['ythp', 'facility', 'cert', 'stat', 'survey']) assert.equal(policyTabOk(t, only), false, `${t}에 ${only}`);
  }
  assert.equal(policyTabOk('youth', 'field'), false, '청소년은 기존 시설·인증 탭을 쓴다');
});

test('보던 탭이 새 주제에 없으면 전체 최신으로', () => {
  assert.equal(policyTabFit('senior', 'facility'), 'all');
  assert.equal(policyTabFit('child', 'ythp'), 'all');
  assert.equal(policyTabFit('young', 'ythp'), 'ythp');
  assert.equal(policyTabFit('senior', 'field'), 'field');
  assert.equal(policyTabFit('youth', 'field'), 'all');
  assert.equal(policyTabFit('youth', 'stat'), 'stat');
  assert.equal(policyTabFit('young', 'stat'), 'all');
  assert.equal(policyTabFit('child', 'survey'), 'survey');
});

test('현장 탭 구성: 주제마다 이름이 다르고, 청소년은 없으며, 직접 입력은 통계 찾기만', () => {
  assert.equal(policyFieldFor('youth', ['청소년']), null);
  const labels = policyTopicAll().filter(t => t.id !== 'youth').map(t => policyFieldFor(t.id, t.words).label);
  assert.equal(new Set(labels).size, labels.length, '주제마다 다른 이름');
  assert.equal(policyFieldFor('child', ['아동']).label, '아동·보육 시설');
  assert.deepEqual(policyFieldFor('child', ['아동']).live, ['localChild']);
  assert.deepEqual(policyFieldFor('disab', ['장애']).live, ['disabProg']);
  assert.deepEqual(policyFieldFor('health', ['정신건강']).live, ['hpCenter']);
  const c = policyFieldFor('custom', ['디지털', '성범죄']);
  assert.equal(c.label, '통계 찾기'); assert.deepEqual(c.links, []); assert.match(c.statUrl, /query=%EB%94%94%EC%A7%80%ED%84%B8%20%EC%84%B1%EB%B2%94%EC%A3%84$/);
  for (const k of Object.keys(POLICY_FIELD)) { const f = policyFieldFor(k, ['x']); assert.ok(f.links.length || f.statUrl, k); for (const id of f.live) assert.ok(POLICY_LIVE[id], id); }
});

test('바로가기 주소는 2026-12-11 응답을 확인한 https 누리집만이고, 통계 주소는 KOSIS 검색뿐', () => {
  const VERIFIED = new Set(['info.childcare.go.kr', 'www.childcare.go.kr', 'idolbom.go.kr', 'www.familynet.or.kr', 'www.liveinkorea.kr', 'saeil.mogef.go.kr', 'www.women1366.kr', 'www.mogef.go.kr', 'www.koddi.or.kr', 'www.kead.or.kr', 'www.seniorro.or.kr', 'www.kordi.or.kr', 'www.bokjiro.go.kr', 'www.youthcenter.go.kr', 'www.ggoomgil.go.kr', 'www.career.go.kr', 'www.work24.go.kr', 'www.k-startup.go.kr', 'www.ncmh.go.kr', 'www.kfsp.or.kr', 'www.safe182.go.kr', 'www.culture.go.kr', 'www.mnuri.kr', 'www.humanrights.go.kr', 'www.myhome.go.kr', 'www.nia.or.kr', 'www.index.go.kr']);
  for (const l of Object.values(POLICY_LINKS)) { const u = new URL(l.u); assert.equal(u.protocol, 'https:'); assert.ok(VERIFIED.has(u.hostname), '확인 안 된 주소 ' + u.hostname); assert.ok(l.n && l.d); }
  for (const s of Object.values(POLICY_LIVE)) { assert.match(s.api, /^https:\/\/api\.data\.go\.kr\/openapi\/tn_pubr_public_[a-z_]+_api$/); assert.match(s.page, /^https:\/\/www\.data\.go\.kr\/data\/\d+\/openapi\.do$/); }
  assert.match(policyStatUrl(['노인', '고령', '어르신']), /^https:\/\/kosis\.kr\/search\/search\.do\?query=%EB%85%B8%EC%9D%B8%20%EA%B3%A0%EB%A0%B9$/, '낱말은 두 개까지');
  assert.equal(policyStatUrl([]), ''); assert.equal(policyStatUrl(['<>"&', '  ']), '');
  assert.ok(decodeURIComponent(policyStatUrl(['가'.repeat(100)]).split('query=')[1]).length <= 40, '낱말은 40자까지');
});

// 실제 응답 모양(2026-12-12 확인): 바깥 response 없이 {header, body:{items:{item:[...]}, totalCount}}, 항목명은 camelCase. 내용은 지어낸 것.
const ok = (items, code = '00', total = items.length) => ({header: {resultCode: code, resultMsg: 'NORMAL SERVICE.'}, body: {items: {item: items}, totalCount: String(total), pageNo: '1', numOfRows: '1000'}});

test('지역아동센터 응답 해석(실제 모양): 항목명 매핑·숫자·날짜·제어문자 정리', () => {
  const r = policyFieldParse(ok([{cntrNm: '예시\u0000센터', ctpvNm: '경기도', sggNm: '부천시', lctnRoadNm: '경기도 부천시 예시로 1', lctnLotnoAddr: '경기도 부천시 예시동 1', telno: '032-000-0000', pscpCnt: '29', nowNope: '25', tnoemp: '3', operInstType: '법인', dataCrtrYmd: '2026-11-12', lat: '37.5', lot: '126.7'}, {cntrNm: ''}]), 'localChild');
  assert.equal(r.ok, true); assert.equal(r.rows.length, 1, '이름 없는 줄은 버린다'); assert.equal(r.total, 2);
  assert.deepEqual({...r.rows[0]}, {name: '예시 센터', type: '법인', ctpv: '경기도', sgg: '부천시', addr: '경기도 부천시 예시로 1', tel: '032-000-0000', cap: 29, now: 25, staff: 3, date: '20261112', lat: 37.5, lon: 126.7, note: ''});
});

test('문서의 대문자 항목명(CNTR_NM)과 옛 response 바깥 껍질도 읽는다', () => {
  const r = policyFieldParse({response: ok([{CNTR_NM: '예시센터', CTPV_NM: '경기도', SGG_NM: '부천시', PSCP_CNT: '10'}])}, 'localChild');
  assert.deepEqual([r.ok, r.rows[0].name, r.rows[0].sgg, r.rows[0].cap], [true, '예시센터', '부천시', 10]);
});

test('장애인복지관 프로그램·건강증진센터 해석, items 모양이 달라도(item 배열·단일 객체) 읽는다', () => {
  const d = policyFieldParse(ok([{prgrmNm: '언어 재활', wlfcNm: '예시복지관', ctpvNm: '경기도', sggNm: '예시시', lctnRoadNmAddr: '경기도 예시시 예시로 5', utztnTrgtNm: '일반인+장애인', utztnTrgtDtlCndNm: '모든장애인', utztnDtlCn: '월 2회', utztnBgngTm: '09:00', utztnEndTm: '18:00', utztnAmt: '0', telno: '031-111-2222', dataCrtrYmd: '2026-04-16'}]), 'disabProg');
  assert.equal(d.rows[0].name, '언어 재활'); assert.equal(d.rows[0].type, '예시복지관'); assert.equal(d.rows[0].addr, '경기도 예시시 예시로 5'); assert.equal(d.rows[0].note, '일반인+장애인 · 모든장애인 · 월 2회 · 09:00~18:00 · 무료');
  assert.equal(policyFieldParse({header: {resultCode: '00'}, body: {items: {item: {prgrmNm: '단일', wlfcNm: 'a'}}, totalCount: 1}}, 'disabProg').rows[0].name, '단일');
  const h = policyFieldParse({header: {resultCode: '00'}, body: {items: {item: [{hpCnterNm: '예시시정신건강복지센터', hpCnterSe: '정신보건', rdnmadr: '경기도 예시시 길 1', operPhoneNumber: '031-345-6789', hpCnterJob: '재가정신질환자 등록관리', operOpenHhmm: '09:00', operColseHhmm: '18:00', referenceDate: '2026-07-11', latitude: '37.50', longitude: '126.76'}]}, totalCount: 1}}, 'hpCenter');
  assert.deepEqual([h.rows[0].ctpv, h.rows[0].sgg, h.rows[0].tel, h.rows[0].note], ['경기도', '예시시', '031-345-6789', '재가정신질환자 등록관리 · 09:00~18:00']);
});

test('응답 오류: 활용신청 전(403 본문)·자료 없음(03)·이상한 모양은 거짓 값을 만들지 않는다', () => {
  const need = policyFieldParse({OpenAPI_ServiceResponse: {cmmMsgHeader: {errMsg: 'SERVICE_KEY_IS_NOT_REGISTERED_ERROR', returnAuthMsg: '등록되지 않은 서비스키', returnReasonCode: '30'}}}, 'localChild');
  assert.equal(need.ok, false); assert.match(need.msg, /활용신청이 필요/);
  assert.equal(policyFieldParse({OpenAPI_ServiceResponse: {cmmMsgHeader: {errMsg: 'LIMITED_NUMBER_OF_SERVICE_REQUESTS_EXCEEDS_ERROR', returnAuthMsg: '일일 한도 초과'}}}, 'localChild').msg, '일일 한도 초과');
  const none = policyFieldParse(ok([], '03'), 'localChild'); assert.deepEqual([none.ok, none.total, none.rows.length], [true, 0, 0]);
  assert.deepEqual([policyFieldParse({header: {resultCode: '03', resultMsg: 'NODATA_ERROR'}, body: null}, 'disabProg').ok, policyFieldParse({header: {resultCode: '03'}, body: null}, 'disabProg').total], [true, 0], '실제 자료 없음 응답(body: null)');
  for (const bad of [null, undefined, 'x', {}, {response: {}}, {header: 'x'}]) { const r = policyFieldParse(bad, 'localChild'); assert.equal(r.rows.length, 0); assert.equal(r.ok, false, JSON.stringify(bad)); }
  assert.deepEqual([policyFieldParse({header: {resultCode: '00'}}, 'localChild').ok, policyFieldParse({header: {resultCode: '00'}}, 'localChild').total], [true, 0]);
  assert.equal(policyFieldParse(ok([{CNTR_NM: 'a'}]), 'nope').ok, false);
  assert.equal(policyFieldParse(ok([{CNTR_NM: 'a'}], '10'), 'localChild').ok, false);
});

test('지역 거르기: 부천시/경기도 전체, 이름순', () => {
  const rows = [{name: '나', ctpv: '경기도', sgg: '시흥시', addr: ''}, {name: '다', ctpv: '서울특별시', sgg: '강남구', addr: ''}, {name: '가', ctpv: '경기도', sgg: '부천시', addr: ''}, {name: '라', ctpv: '', sgg: '', addr: '경기도 부천시 길주로 1'}];
  assert.deepEqual(policyFieldView(rows, 'bucheon').map(r => r.name), ['가', '라']);
  assert.deepEqual(policyFieldView(rows, 'gyeonggi').map(r => r.name), ['가', '라', '나'], '시·군 이름순(없으면 주소에서)');
  assert.deepEqual(policyFieldView(null, 'bucheon'), []);
});
