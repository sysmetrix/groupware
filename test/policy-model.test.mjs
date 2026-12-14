import test from 'node:test';
import assert from 'node:assert/strict';
import {POLICY_TOPICS, policyCustomTopic, policyTopic, policyKeyClean, policyKeyMask, policyLawParse, policyBillsParse, policyMerge, policyMonths, policyMonthly, policyRise, policyRecentCount, policyRegionRows, POLICY_SYNC_TITLE, policySyncOverlay, policySyncDirty, policySyncIsRecord, policySyncNorm, policySyncRead, policySyncCompose, policySyncPick, POLICY_AGES, policyAgeSum, policyPopLegal, policyOdMonths, policyPopChange, policyLawUrl, policyBillUrl, policyFresh, policyBriefText, policyDateText} from '../src/live/policy-model.mjs';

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
  assert.deepEqual(POLICY_TOPICS.map(t => t.label), ['청소년', '청년', '여성·양성평등', '지역', '돌봄·고립', 'AI·AX']);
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
  assert.equal(policyKeyMask(k), '…==');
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

test('인구: 청소년 9~24세·청년 19~34세를 1세 단위로 더하고, 행정기관코드 앞자리로 지역 합계', () => {
  assert.deepEqual(POLICY_AGES, {youth: [9, 24], young: [19, 34]});
  // 지어낸 행: 나이마다 남 1·여 2명
  const row = (code, ym, extra = {}) => { const r = {행정기관코드: code, 기준연월: ym, 계: 0}; for (let a = 0; a <= 110; a++) { r[a + '세남자'] = 1; r[a + '세여자'] = 2; } r.계 = 333; return Object.assign(r, extra); };
  assert.equal(policyAgeSum(row('1', '2026-11'), 9, 24), 16 * 3);
  assert.equal(policyAgeSum(row('1', '2026-11'), 19, 34), 16 * 3);
  assert.equal(policyAgeSum({'9세남자': '5'}, 9, 9), 5);
  const rows = [row('4111051000', '2026-11'), row('4119052000', '2026-11'), row('4119053000', '2026-11', {'9세남자': 11}), row('4121051000', '2026-11')];
  assert.deepEqual(policyPopLegal(rows, '4119'), {ym: '202611', total: 666, youth: 96 + 10, young: 96, dongs: 2});
  assert.equal(policyPopLegal(rows, '9999'), null);
  assert.equal(policyMonths('202511', 13)[0], '202411'); // 1년 전 같은 달
  const c = policyPopChange([{ym: '202511', youth: 100}, {ym: '202611', youth: 98}], 'youth');
  assert.equal(c.diff, -2); assert.equal(c.from, '202511');
  assert.equal(policyPopChange([], 'youth'), null);
});

test('자동변환 API 명세에서 달별 주소 찾기(요약 끝 기준일)', () => {
  const doc = {paths: {
    '/15097972/v1/uddi:bbb-2': {get: {summary: '예시_인구수_20261130'}},
    '/15097972/v1/uddi:aaa-1': {get: {summary: '예시_인구수_20251130'}},
    '/15097972/v1/uddi:ccc-3': {get: {summary: '날짜 없음'}},
    '/javascript:alert(1)': {get: {summary: '예시_20240131'}},
  }};
  assert.deepEqual(policyOdMonths(doc), [{ym: '202511', path: '/15097972/v1/uddi:aaa-1'}, {ym: '202611', path: '/15097972/v1/uddi:bbb-2'}]);
  assert.deepEqual(policyOdMonths(null), []);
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

test('다른 PC와 맞추기: 기록 읽기·쓰기, 나중에 고친 쪽이 이김, 옛 키는 올림', async () => {
  const {tdFromGw, tdIsSystemRecord, dmIsRecord} = await import('../src/live/todo-plan.mjs');
  const K1 = 'AbCdEfGh12345678ijklMNOP+/qrstu==', K2 = 'd74b52f3a3d340969a16879df76c1496';
  assert.match(POLICY_SYNC_TITLE, /정책 동향 설정/);
  const c = policySyncCompose({dataGo: K1, assembly: K2, youth: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890', custom: ['디지털', '성범죄'], region: 'gyeonggi', at: 1765000000000});
  assert.equal(c.ok, true);
  // 그룹웨어 ToDo 행으로 되돌려 읽기(지어낸 행)
  const rec = tdFromGw({todoSeq: '9', todoName: POLICY_SYNC_TITLE, contents: c.text, todoStatus: '2', loginUserTodoOwnerYn: 'Y', loginUserTodoCreateYn: 'Y'});
  assert.equal(policySyncIsRecord(rec), true);
  assert.equal(tdIsSystemRecord(rec), true); assert.equal(dmIsRecord(rec), false); // 할 일 목록에서는 빠지고, 확인 기록과는 섞이지 않는다
  assert.deepEqual(policySyncRead([rec]), {dataGo: K1, assembly: K2, youth: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890', custom: ['디지털', '성범죄'], region: 'gyeonggi', at: 1765000000000});
  assert.equal(policySyncRead([]), null);
  // 모양이 틀린 값은 버린다
  assert.deepEqual(policySyncNorm({dataGo: '<x>', custom: ['<b>'], region: 'seoul', at: 'x'}), {dataGo: '', assembly: '', youth: '', custom: [], region: '', at: 0});
  const remote = policySyncRead([rec]);
  // 기록이 더 새로우면 기록을 따른다
  assert.equal(policySyncPick({dataGo: '', at: 1}, remote).from, 'remote');
  // 이 PC가 더 새로우면 올린다(키를 뺀 것도)
  const p2 = policySyncPick({...remote, dataGo: '', at: remote.at + 1000}, remote);
  assert.equal(p2.from, 'local'); assert.equal(p2.push, true); assert.equal(p2.use.dataGo, '');
  // 기록이 없고 이 PC에 키가 있으면 올린다, 아무것도 없으면 올리지 않는다
  assert.equal(policySyncPick({dataGo: K1, at: 1}, null).push, true);
  assert.equal(policySyncPick({at: 0}, null).push, false);
  // 같은 값이면 쓰지 않는다
  assert.deepEqual([policySyncPick({...remote, at: 5}, remote).from, policySyncPick({...remote, at: 5}, remote).push], ['same', false]);
  // 기록 둘이면 나중 것
  const old = tdFromGw({todoSeq: '3', todoName: POLICY_SYNC_TITLE, contents: policySyncCompose({dataGo: K2, at: 1700000000000}).text, todoStatus: '2'});
  assert.equal(policySyncRead([old, rec]).dataGo, K1);
});

test('다른 PC와 맞추기: 바꾼 칸만 기록 위에 얹는다(키 없는 PC가 지역만 바꿔도 키를 지우지 않음)', () => {
  const K1 = 'AbCdEfGh12345678ijklMNOP+/qrstu==', K2 = 'd74b52f3a3d340969a16879df76c1496';
  const remote = {dataGo: K1, assembly: K2, custom: ['돌봄'], region: 'bucheon', at: 2000};
  // 새 PC: 키 없음, 지역만 바꿈
  const o1 = policySyncOverlay(remote, {region: 'gyeonggi', at: 1500});
  assert.deepEqual([o1.dataGo, o1.assembly, o1.custom, o1.region], [K1, K2, ['돌봄'], 'gyeonggi']);
  assert.equal(o1.at, 2001); // PC 시계가 늦어도 기록보다 나중으로
  // 키를 일부러 뺀 것은 빈 값으로 올라간다
  const o2 = policySyncOverlay(remote, {assembly: '', at: 3000});
  assert.deepEqual([o2.dataGo, o2.assembly, o2.at], [K1, '', 3000]);
  // 기록이 없으면 이 PC 값 위에
  assert.equal(policySyncOverlay({dataGo: K1, at: 1}, {region: 'bucheon', at: 5}).dataGo, K1);
  assert.equal(policySyncDirty({at: 5}), false);
  assert.equal(policySyncDirty({region: 'bucheon', at: 5}), true);
  assert.equal(policySyncDirty(null), false);
});
