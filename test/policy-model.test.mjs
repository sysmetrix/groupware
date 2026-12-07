import test from 'node:test';
import assert from 'node:assert/strict';
import {POLICY_TOPICS, policyCustomTopic, policyTopic, policyKeyClean, policyKeyMask, policyLawParse, policyBillsParse, policyMerge, policyMonths, policyMonthly, policyRise, policyRecentCount, policyRegionRows, policyPopRows, policyPopChange, policyLawUrl, policyBillUrl, policyFresh, policyBriefText, policyDateText} from '../src/live/policy-model.mjs';

// 아래 응답은 형식만 실제와 같고 내용은 지어낸 것이다.
const ORDIN_XML = `<?xml version="1.0" encoding="UTF-8"?><OrdinSearch><target>ordin</target><totalCnt>3</totalCnt><resultCode>00</resultCode><resultMsg>success</resultMsg>
<law id="1"><자치법규일련번호>11</자치법규일련번호><자치법규명><![CDATA[가나시 청소년 활동 지원 조례]]></자치법규명><자치법규ID>101</자치법규ID><공포일자>20261020</공포일자><제개정구분명>일부개정</제개정구분명><지자체기관명>경기도 가나시</지자체기관명><자치법규종류>조례</자치법규종류><자치법규분야명><![CDATA[교육&amp;청소년]]></자치법규분야명></law>
<law id="2"><자치법규일련번호>12</자치법규일련번호><자치법규명><![CDATA[경기도 청소년 쉼터 조례]]></자치법규명><자치법규ID>102</자치법규ID><공포일자>20240105</공포일자><제개정구분명>제정</제개정구분명><지자체기관명>경기도</지자체기관명><자치법규종류>조례</자치법규종류></law>
<law id="3"><자치법규일련번호>13</자치법규일련번호><자치법규명><![CDATA[다라군 청소년 수당 규칙]]></자치법규명><자치법규ID>103</자치법규ID><공포일자>20251201</공포일자><제개정구분명>일부개정</제개정구분명><지자체기관명>경기도 다라군</지자체기관명><자치법규종류>규칙</자치법규종류></law></OrdinSearch>`;
const LAW_XML = `<LawSearch><totalCnt>1</totalCnt><resultCode>00</resultCode><law id="1"><법령일련번호>9</법령일련번호><법령명한글><![CDATA[청소년 예시법]]></법령명한글><법령ID>900</법령ID><공포일자>20260929</공포일자><제개정구분명>일부개정</제개정구분명><소관부처명>예시부</소관부처명><법령구분명>법률</법령구분명><시행일자>20261002</시행일자></law></LawSearch>`;
const KEY_ERR = `<OpenAPI_ServiceResponse><cmmMsgHeader><errMsg>SERVICE ERROR</errMsg><returnAuthMsg>SERVICE_KEY_IS_NOT_REGISTERED_ERROR</returnAuthMsg></cmmMsgHeader></OpenAPI_ServiceResponse>`;
const bills = (total, rows) => ({nzmimeepazxkubdpn: [{head: [{list_total_count: total}, {RESULT: {CODE: 'INFO-000', MESSAGE: '정상 처리되었습니다.'}}]}, {row: rows}]});
const bill = (id, name, dt) => ({BILL_ID: id, BILL_NO: '22' + id, BILL_NAME: name, PROPOSE_DT: dt, COMMITTEE: '예시위원회', PROPOSER: '홍길동의원 등 10인'});

test('주제: 기본 5개, 직접 입력은 낱말 3개까지·특수문자 제거', () => {
  assert.deepEqual(POLICY_TOPICS.map(t => t.label), ['청소년', '청년', '여성·양성평등', '지역', '돌봄·고립']);
  assert.deepEqual(policyCustomTopic(' 디지털  성범죄,<b>  가 마을 공동체 기본소득 ').words, ['디지털', '성범죄', '마을']);
  assert.equal(policyCustomTopic('   a  '), null);
  assert.equal(policyTopic('young').label, '청년');
  assert.equal(policyTopic('custom', null), null);
});

test('인증키: Decoding 그대로, Encoding 은 풀기, 이상한 값은 빈칸, 화면에는 가려서', () => {
  const k = 'AbCdEfGh12345678ijklMNOP+/qrstu==';
  assert.equal(policyKeyClean(' ' + k + ' '), k);
  assert.equal(policyKeyClean(encodeURIComponent(k)), k);
  assert.equal(policyKeyClean('짧음'), '');
  assert.equal(policyKeyClean('<script>alert(1)</script>xxxxxxxxxxxxxxxx'), '');
  assert.equal(policyKeyMask(k), 'AbCd…==');
});

test('법제처 XML: 자치법규·법령 읽기, CDATA·엔티티 풀기, 키 오류는 쉬운 말로', () => {
  const o = policyLawParse(ORDIN_XML, 'ordin');
  assert.equal(o.ok, true); assert.equal(o.total, 3); assert.equal(o.rows.length, 3);
  assert.deepEqual(o.rows[0], {id: '101', name: '가나시 청소년 활동 지원 조례', date: '20261020', change: '일부개정', org: '경기도 가나시', type: '조례', field: '교육&청소년'});
  const l = policyLawParse(LAW_XML, 'law');
  assert.equal(l.rows[0].org, '예시부'); assert.equal(l.rows[0].enforce, '20261002');
  const e = policyLawParse(KEY_ERR, 'law');
  assert.equal(e.ok, false); assert.match(e.msg, /인증키/);
  assert.equal(policyLawParse('', 'law').ok, false);
});

test('열린국회 JSON: 건수·목록, 자료 없음은 0건, 키 오류는 알림', () => {
  const b = policyBillsParse(bills(138, [bill('A1', '청소년 예시법 일부개정법률안', '2026-12-02')]));
  assert.equal(b.ok, true); assert.equal(b.total, 138); assert.equal(b.rows[0].date, '20261202');
  assert.deepEqual(policyBillsParse({RESULT: {CODE: 'INFO-200', MESSAGE: '해당하는 데이터가 없습니다.'}}), {ok: true, total: 0, rows: [], msg: ''});
  const bad = policyBillsParse({RESULT: {CODE: 'ERROR-290', MESSAGE: '인증키가 유효하지 않습니다.'}});
  assert.equal(bad.ok, false); assert.match(bad.msg, /인증키/);
});

test('합치기: 같은 의안은 한 번, 최신 먼저', () => {
  const a = [{id: '1', name: 'ㄱ', date: '20261101'}, {id: '2', name: 'ㄴ', date: '20261201'}];
  const b = [{id: '2', name: 'ㄴ', date: '20261201'}, {id: '3', name: 'ㄷ', date: '20260501'}];
  assert.deepEqual(policyMerge([a, b]).map(x => x.id), ['2', '1', '3']);
});

test('달별 묶기와 늘어남 판단(최근 3개월 월평균 ≥ 앞선 9개월 × 1.5, 5건 이상)', () => {
  assert.deepEqual(policyMonths('202602', 4), ['202511', '202512', '202601', '202602']);
  const rows = [{date: '20261203'}, {date: '20261115'}, {date: '20261101'}, {date: '20250101'}];
  const s = policyMonthly(rows, '202612', 12);
  assert.equal(s.length, 12); assert.equal(s.at(-1).n, 1); assert.equal(s.at(-2).n, 2); assert.equal(s[0].ym, '202601');
  const flat = Array.from({length: 12}, (_, i) => ({ym: String(i), n: i < 9 ? 1 : 3}));
  assert.equal(policyRise(flat).rising, true); // 3 ≥ 1×1.5, 합 9
  const small = Array.from({length: 12}, (_, i) => ({ym: String(i), n: i < 9 ? 0 : 1}));
  assert.equal(policyRise(small).rising, false); // 합 3 < 5
  assert.equal(policyRise(flat.slice(0, 5)).enough, false);
  const partial = [...flat, {ym: 'x', n: 0}];
  assert.equal(policyRise(partial, {partial: true}).rising, true); // 이번 달(끝나지 않음)은 빼고 본다
});

test('최근 n일 건수, 지자체 거르기', () => {
  const o = policyLawParse(ORDIN_XML, 'ordin').rows;
  assert.equal(policyRecentCount(o, '20261208', 365), 1); assert.equal(policyRecentCount(o, '20261208', 400), 2);
  assert.deepEqual(policyRegionRows(o, 'gyeonggi').map(x => x.id), ['102']);
  assert.deepEqual(policyRegionRows([{org: '경기도 부천시'}, {org: '경기도 가나시'}], 'bucheon').length, 1);
});

test('인구: 시 합계 행만, 경기도는 구 행을 빼고 더하기', () => {
  const it = (ym, sgg, tot, m10, f10) => ({statsYm: ym, ctpvNm: '경기도', sggNm: sgg, totNmprCnt: String(tot), male10AgeNmprCnt: String(m10), feml10AgeNmprCnt: String(f10), male20AgeNmprCnt: '1', feml20AgeNmprCnt: '1', male30AgeNmprCnt: '0', feml30AgeNmprCnt: '0'});
  const items = [it('202510', '가나시', 1000, 50, 50), it('202510', '가나시 동구', 600, 30, 30), it('202510', '다라군', 200, 10, 10), it('202511', '가나시', 990, 49, 49), it('202511', '다라군', 210, 10, 11)];
  assert.deepEqual(policyPopRows(items, '가나시'), [{ym: '202510', total: 1000, a10: 100, a20: 2, a30: 0}, {ym: '202511', total: 990, a10: 98, a20: 2, a30: 0}]);
  assert.equal(policyPopRows(items, '경기도')[0].total, 1200);
  assert.equal(policyMonths('202511', 13)[0], '202411'); // 1년 전 같은 달
  const c = policyPopChange(policyPopRows(items, '가나시'), 'a10');
  assert.equal(c.diff, -2);
  assert.equal(policyPopChange([], 'a10'), null);
});

test('바로가기 주소는 고정 주소 + 인코딩, 캐시 신선도, 날짜 글자', () => {
  assert.equal(policyLawUrl('ordin', '가 & 나'), 'https://www.law.go.kr/%EC%9E%90%EC%B9%98%EB%B2%95%EA%B7%9C/%EA%B0%80%20%26%20%EB%82%98');
  assert.match(policyLawUrl('law', 'x'), /^https:\/\/www\.law\.go\.kr\/%EB%B2%95%EB%A0%B9\/x$/);
  assert.equal(policyBillUrl('PRC_"x'), 'https://likms.assembly.go.kr/bill/billDetail.do?billId=PRC_%22x');
  assert.equal(policyFresh({sig: 'a', at: 1000}, 'a', 2000, 5000), true);
  assert.equal(policyFresh({sig: 'a', at: 1000}, 'b', 2000, 5000), false);
  assert.equal(policyFresh({sig: 'a', at: 1000}, 'a', 9000, 5000), false);
  assert.equal(policyDateText('20261202'), '2026-12-02');
});

test('보고서 문단: 계산한 숫자만, 출처 줄', () => {
  const t = policyBriefText({label: '청소년', at: '2026-12-08 10:00', bills: {ok: true, total: 138, recent3: 21}, rise: {rising: true, recentAvg: 7, baseAvg: 4}, laws: {ok: true, total: 20, recent1y: 6}, ordins: {ok: true, region: '부천시', count: 21, recent1y: 3}, pop: {region: '부천시', ageLabel: '10대', change: {from: '202412', to: '202511', a: 63000, b: 62097, diff: -903}}});
  assert.match(t, /138건 발의/); assert.match(t, /최근 3개월 21건/); assert.match(t, /7\.0건으로 앞선 9개월 월평균 4\.0건/);
  assert.match(t, /부천시 10대 인구는 2025년 11월 62,097명으로 2024년 12월보다 903명 줄었습니다/);
  assert.match(t, /출처: 열린국회정보/);
  assert.equal(policyBriefText({label: 'x'}), '');
});
