import test from 'node:test';
import assert from 'node:assert/strict';
import {policySafeUrl, policyMapUrl, policyTelText, policyFacilityParse, policyFacilityView, policyFacilitySummary, policyActAgg, policyActOk, policyVoteMap, policyVoteText, policyHighlights} from '../src/live/policy-model.mjs';

// 아래 자료는 모두 지어낸 것이다(실제 시설·사람 아님).
const item = (o = {}) => ({fcltNm: '예시청소년센터', operMbyCn: '(재)예시재단', operModeCn: '위탁', fndnSbjtCn: '시립', instlTypeCn: '공공', fcltTypeNm: '수련관', ctpvNm: '경기', sggNm: '예시시', roadNmAddr: '경기도 예시시 예시로 1', rprsTelno: '0320000000', cpctCnt: 300, stayCpctCnt: '', frstRegYmd: '20100101', hmpgAddr: '', ...o});
const ok = (items, total = items.length) => ({response: {header: {resultCode: '0', resultMsg: 'NORMAL SERVICE'}, body: {totalCount: total, items: {item: items}}}});

test('청소년 시설 목록: 이름이 있는 것만, 재단 운영 표시, 홈페이지는 쓸 수 있는 주소만', () => {
  const p = policyFacilityParse(ok([item({operMbyCn: '(재)부천여성청소년재단', sggNm: '부천시'}), item({fcltNm: '', sggNm: '무명'}), item({fcltNm: '다른센터', stayCpctCnt: 40})]));
  assert.deepEqual([p.ok, p.total, p.rows.length], [true, 3, 2]);
  assert.deepEqual([p.rows[0].ours, p.rows[1].ours, p.rows[0].cap, p.rows[1].stay], [true, false, 300, 40]);
  assert.equal(p.rows[0].url, ''); // 홈페이지 칸이 비어 있으면 링크 없음
  assert.equal(policyFacilityParse(ok([item({hmpgAddr: 'www.example.kr/'})])).rows[0].url, 'http://www.example.kr/');
  assert.equal(policyFacilityParse(ok([item({hmpgAddr: 'javascript:alert(1)'})])).rows[0].url, '');
  assert.deepEqual(policyFacilityParse(ok([item({operHrCn: '화-토 09:00~21:00', hldyCn: '월/공휴일', pknFcltYn: 'Y', lat: 37.49, lot: 126.75, fxno: '0320000001'})])).rows[0], {...policyFacilityParse(ok([item({operHrCn: '화-토 09:00~21:00', hldyCn: '월/공휴일', pknFcltYn: 'Y', lat: 37.49, lot: 126.75, fxno: '0320000001'})])).rows[0], hours: '화-토 09:00~21:00', hol: '월/공휴일', park: '가능', lat: 37.49, lon: 126.75, fax: '0320000001'});
  assert.equal(policyFacilityParse(ok([item()], 1)).rows[0].id, '예시청소년센터|예시시');
  assert.equal(policyFacilityParse(ok({...item()}, 1)).rows.length, 1); // 한 건이면 객체로 온다
});

test('청소년 시설 오류: 활용신청 전·빈 응답을 0곳으로 말하지 않는다', () => {
  assert.equal(policyFacilityParse(null).ok, false);
  assert.match(policyFacilityParse({response: {header: {resultCode: '30', resultMsg: 'SERVICE_KEY_IS_NOT_REGISTERED_ERROR'}}}).msg, /활용신청/);
  assert.equal(policyFacilityParse({response: {header: {resultCode: '99', resultMsg: '서버 오류'}}}).msg, '서버 오류');
});

test('수련활동 신고 집계: 같은 활동의 처리 단계 줄은 한 번, 인증 활동·최근 평가 등급을 시설별로', () => {
  const row = (f, a, o = {}) => ({fcltNm: f, trnActvNm: a, certYn: 'N', evlYr: '2025', snthsEvlGrd: '우수', ...o});
  const pages = [{body: {items: {item: [row('가센터', '여름캠프'), row('가센터', '여름캠프'), row('가센터', '겨울캠프', {certYn: 'Y'}), row('나센터', '봄 탐방', {evlYr: '2024', snthsEvlGrd: '보통'}), row('나센터', '봄 탐방', {evlYr: '2025', snthsEvlGrd: '우수'}), row('', 'x')]}}}, {body: {items: {item: row('다센터', '단건', {evlYr: null, snthsEvlGrd: null})}}}, null];
  const a = policyActAgg(pages);
  assert.deepEqual(a['가센터'], {n: 2, cert: 1, grade: '우수', yr: '2025', det: {}, names: ['여름캠프', '겨울캠프']});
  assert.deepEqual([a['나센터'].grade, a['나센터'].yr], ['우수', '2025']);
  assert.deepEqual([a['다센터'].n, a['다센터'].grade], [1, '']);
  assert.equal(Object.keys(a).length, 3);
  assert.deepEqual([policyActOk({header: {resultCode: 'A01001'}}), policyActOk({header: {resultCode: 'A01003'}}), policyActOk(null)], [true, false, false]);
});

test('시설 보기: 부천시만 또는 경기도 전체, 재단 운영이 먼저, 활동 집계를 붙인다', () => {
  const rows = policyFacilityParse(ok([item({fcltNm: '나센터', sggNm: '부천시', fcltTypeNm: '문화의집'}), item({fcltNm: '가재단센터', sggNm: '부천시', operMbyCn: '(재)부천여성청소년재단'}), item({fcltNm: '타시센터', sggNm: '수원시'})])).rows;
  const act = {'가재단센터': {n: 5, cert: 0, grade: '우수', yr: '2025'}};
  const b = policyFacilityView(rows, act, 'bucheon');
  assert.deepEqual(b.map(r => r.name), ['가재단센터', '나센터']);
  assert.deepEqual([b[0].act.n, b[1].act], [5, null]);
  assert.equal(policyFacilityView(rows, null, 'gyeonggi').length, 3);
  assert.deepEqual(policyFacilitySummary(b), {n: 2, ours: 1, grade: '모두 우수', yr: '2025'});
  assert.equal(policyFacilitySummary([{ours: true, act: {grade: '우수', yr: '2025'}}, {ours: true, act: {grade: '보통', yr: '2025'}}]).grade, '');
  assert.deepEqual(policyFacilitySummary(null), {n: 0, ours: 0, grade: '', yr: ''});
});

test('본회의 표결: 의안 ID로 찾아 찬성·반대·기권 한 줄', () => {
  const m = policyVoteMap([{BILL_ID: 'PRC_A', PROC_DT: '2026-12-02', YES_TCNT: 167, NO_TCNT: 81, BLANK_TCNT: 10, PROC_RESULT_CD: '원안가결'}, {BILL_ID: ''}]);
  assert.equal(Object.keys(m).length, 1);
  assert.equal(policyVoteText(m.PRC_A), '본회의 2026-12-02 원안가결 · 찬성 167 · 반대 81 · 기권 10');
  assert.equal(policyVoteText(undefined), '');
});

test('핵심 한눈에: 청소년 시설 카드는 시설 요약이 있을 때만', () => {
  const base = {t8: '20261210', facility: {n: 6, ours: 5, grade: '모두 우수', yr: '2025'}};
  const f = policyHighlights(base).find(x => x.id === 'facility');
  assert.deepEqual([f.tab, f.t, f.s], ['facility', '부천시 6곳 · 재단 운영 5곳', '안전 종합평가 모두 우수(2025년)']);
  assert.equal(policyHighlights({t8: '20261210', facility: {n: 0, ours: 0, grade: '', yr: ''}}).some(x => x.id === 'facility'), false);
  assert.match(policyHighlights({t8: '20261210', facility: {n: 3, ours: 0, grade: '', yr: ''}})[0].s, /시설 목록에서/);
});

test('시설 홈페이지 주소: 손으로 적은 글에서 쓸 수 있는 http(s)만 남긴다', () => {
  assert.equal(policySafeUrl('http//:sensec.go.kr'), 'http://sensec.go.kr/');
  assert.equal(policySafeUrl('www.echoyouth.or.kr/'), 'http://www.echoyouth.or.kr/');
  assert.equal(policySafeUrl('https://www.bwyf.or.kr/bucheonyouth'), 'https://www.bwyf.or.kr/bucheonyouth');
  assert.equal(policySafeUrl('HTTPS://WWW.Example.KR/a?b=1'), 'https://www.example.kr/a?b=1');
  for (const bad of ['', '정보없음', 'x', '-', 'javascript:alert(1)', 'data:text/html,x', 'http://user:pw@x.kr', 'http://a b.kr', 'ftp://x.kr', 'http://localhost', 'a'.repeat(300) + '.kr', null, undefined]) assert.equal(policySafeUrl(bad), '', String(bad).slice(0, 30));
});

test('시설 지도 링크·전화번호 모양', () => {
  assert.equal(policyMapUrl('부천시청소년센터', 37.49, 126.75, '주소'), 'https://map.kakao.com/link/map/' + encodeURIComponent('부천시청소년센터') + ',37.49,126.75');
  assert.equal(policyMapUrl('센터, 별관/2?', 37.49, 126.75, ''), 'https://map.kakao.com/link/map/' + encodeURIComponent('센터  별관 2') + ',37.49,126.75');
  assert.equal(policyMapUrl('센터', 0, 0, '경기도 부천시 장말로 107'), 'https://map.kakao.com/link/search/' + encodeURIComponent('경기도 부천시 장말로 107'));
  assert.equal(policyMapUrl('센터', 10, 20, ''), '');
  assert.equal(policyMapUrl('센터', NaN, NaN, ''), '');
  assert.deepEqual(['0323263856', '025503600', '0212345678', '15771234', '1234', 'ab', '', null].map(policyTelText), ['032-326-3856', '02-550-3600', '02-1234-5678', '1577-1234', '1234', 'ab', '', '']);
});

test('수련활동 집계: 분야별 안전 등급(해당없음 제외)과 활동 이름 목록', () => {
  const row = (o = {}) => ({fcltNm: '가센터', trnActvNm: '활동 1', certYn: 'N', evlYr: '2025', snthsEvlGrd: '우수', archEvlGrd: 'A', civilEvlGrd: 'A', ffEvlGrd: '적합', gasEvlGrd: '해당없음', sanEvlGrd: '해당없음', mchnEvlGrd: 'B', ...o});
  const a = policyActAgg([{body: {items: {item: [row(), row({trnActvNm: '활동 2'}), row({evlYr: '2024', snthsEvlGrd: '보통', archEvlGrd: 'C'})]}}}])['가센터'];
  assert.deepEqual(a.det, {건축: 'A', 토목: 'A', 소방: '적합', 기계: 'B'});
  assert.deepEqual([a.grade, a.yr, a.names], ['우수', '2025', ['활동 1', '활동 2']]);
  const many = policyActAgg([{body: {items: {item: Array.from({length: 12}, (_, i) => row({trnActvNm: '활동 ' + i}))}}}])['가센터'];
  assert.equal(many.names.length, 8); assert.equal(many.n, 12);
});
