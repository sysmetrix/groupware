import test from 'node:test';
import assert from 'node:assert/strict';
import {POLICY_FEEDS, policyAsmParse, policyNoticeRow, policyPetitionRow, policyReportRow, policyFeedRows, policyDday, policyDdayText, policyFeedSort, policyDataGoError, policyGovParse, policyGovFilter, policySurveyParse, policyBenefitParse, policyBenefitScope, policyBenefitDue, policyTopic} from '../src/live/policy-model.mjs';
import {outlookNewsQuery} from '../src/live/outlook-model.mjs';

const asm = (code, rows, total = rows.length, res = {CODE: 'INFO-000', MESSAGE: '정상 처리되었습니다.'}) => ({[code]: [{head: [{list_total_count: total}, {RESULT: res}]}, {row: rows}]});

test('열린국회 공통 응답: 정상·자료 없음·키 오류·한도 초과를 가른다', () => {
  const ok = policyAsmParse(asm('abc', [{BILL_ID: 'x'}], 7), 'abc');
  assert.deepEqual([ok.ok, ok.total, ok.rows.length], [true, 7, 1]);
  assert.deepEqual(policyAsmParse({RESULT: {CODE: 'INFO-200', MESSAGE: '해당하는 데이터가 없습니다.'}}, 'abc'), {ok: true, total: 0, rows: [], msg: ''});
  assert.match(policyAsmParse({RESULT: {CODE: 'ERROR-290'}}, 'abc').msg, /인증키/);
  assert.match(policyAsmParse({RESULT: {CODE: 'INFO-300'}}, 'abc').msg, /한도/);
  assert.equal(policyAsmParse(null, 'abc').ok, false);
});

test('입법예고·청원·보고서 한 줄 모양: 이름 없으면 버리고 주소는 허용 호스트의 https만', () => {
  const n = policyNoticeRow({BILL_ID: 'PRC_1', BILL_NAME: '아동청소년 마음건강 지원법안', CURR_COMMITTEE: '교육위원회', NOTI_ED_DT: '2026-12-23', PROPOSER: '홍길동의원 등 12인', PROPOSER_KIND_CD: '의원', LINK_URL: 'https://pal.assembly.go.kr/napal/x?id=1'});
  assert.equal(n.due, '20261223'); assert.equal(n.url, 'https://pal.assembly.go.kr/napal/x?id=1'); assert.match(n.sub, /교육위원회 · 홍길동의원 등 12인 · 의원/);
  assert.equal(policyNoticeRow({BILL_ID: '', BILL_NAME: 'x'}), null);
  assert.equal(policyNoticeRow({BILL_ID: 'a', BILL_NAME: 'x', LINK_URL: 'javascript:alert(1)'}).url, '');
  assert.equal(policyNoticeRow({BILL_ID: 'a', BILL_NAME: 'x', LINK_URL: 'https://evil.example/pal'}).url, '');
  const p = policyPetitionRow({BILL_ID: 'PRC_2', BILL_NAME: '청원 제목', PROPOSE_DT: '2026-08-11', CURR_COMMITTEE: '과방위', APPROVER: '김의원'});
  assert.equal(p.date, '20260811'); assert.equal(p.sub, '과방위 · 김의원 소개'); assert.match(p.url, /^https:\/\/likms\.assembly\.go\.kr\//);
  const r = policyReportRow({BOOKNM: '청소년 대의기구,  형식', INSERTDT: '2026-07-20', PDFFILEURL: 'http://www.nars.go.kr/fileDownload2.do?doc_id=1'});
  assert.equal(r.name, '청소년 대의기구, 형식'); assert.equal(r.url, 'https://www.nars.go.kr/fileDownload2.do?doc_id=1'); assert.equal(r.date, '20260720');
  assert.equal(policyReportRow({BOOKNM: 'a', PDFFILEURL: 'http://other.example/a.pdf'}).url, '');
  assert.deepEqual(policyFeedRows('notice', [{BILL_ID: 'a', BILL_NAME: 'b'}, {}]).map(x => x.id), ['a']);
  assert.deepEqual(policyFeedRows('nope', [{}]), []);
});

test('D-일수와 정렬: 입법예고는 마감 임박 순, 지난 것은 뺀다, 나머지는 최신순', () => {
  assert.equal(policyDday('20261223', '20261210'), 13); assert.equal(policyDday('20261210', '20261210'), 0); assert.equal(policyDday('20261209', '20261210'), -1);
  assert.equal(policyDday('', '20261210'), null); assert.equal(policyDday('20270101', '20261231'), 1);
  assert.deepEqual([13, 0, -1, null].map(policyDdayText), ['D-13', '오늘 마감', '마감', '']);
  const rows = [{name: 'b', due: '20261223'}, {name: 'a', due: '20261211'}, {name: 'old', due: '20261201'}, {name: 'none'}];
  assert.deepEqual(policyFeedSort('notice', rows, '20261210').map(r => r.name), ['a', 'b']);
  assert.deepEqual(policyFeedSort('petition', [{name: 'x', date: '20260101'}, {name: 'y', date: '20260301'}], '20261210').map(r => r.name), ['y', 'x']);
});

test('공공데이터포털 오류 본문을 한국어로: 활용신청 필요·한도·그 밖', () => {
  assert.equal(policyDataGoError('<response><body/></response>'), null);
  assert.match(policyDataGoError('<OpenAPI_ServiceResponse><cmmMsgHeader><errMsg>SERVICE_KEY_IS_NOT_REGISTERED_ERROR</errMsg><returnAuthMsg>등록되지 않은 서비스키</returnAuthMsg></cmmMsgHeader></OpenAPI_ServiceResponse>'), /활용신청/);
  assert.match(policyDataGoError({OpenAPI_ServiceResponse: {cmmMsgHeader: {errMsg: 'SERVICE_KEY_IS_NOT_REGISTERED_ERROR', returnAuthMsg: '등록되지 않은 서비스키'}}}), /활용신청/);
  assert.match(policyDataGoError('<OpenAPI_ServiceResponse><cmmMsgHeader><errMsg>LIMITED_NUMBER_OF_SERVICE_REQUESTS_EXCEEDS_ERROR</errMsg></cmmMsgHeader></OpenAPI_ServiceResponse>'), /한도/);
});

test('정책브리핑 정책뉴스 XML: 낱말 거르기·날짜·부처·허용 주소', () => {
  const item = (id, t, d, min, url) => `<NewsItem><NewsItemId>${id}</NewsItemId><ApproveDate>${d}</ApproveDate><Title><![CDATA[${t}]]></Title><MinisterCode>${min}</MinisterCode><OriginalUrl>${url}</OriginalUrl></NewsItem>`;
  const xml = `<response><body>${item('1', '청소년 마음건강 지원 확대', '12/09/2026 17:18:00', '교육부', 'https://www.korea.kr/briefing/policyBriefingView.do?newsId=1')}${item('2', '무관한 기사', '12/08/2026 10:00:00', '국토부', 'https://www.korea.kr/x')}${item('3', '공공 AX 전환', '12/07/2026 10:00:00', '행안부', 'http://evil.example/x')}</body></response>`;
  const all = policyGovParse(xml, []);
  assert.equal(all.rows.length, 3);
  const y = policyGovParse(xml, ['청소년']);
  assert.deepEqual(y.rows.map(r => [r.id, r.date, r.sub]), [['1', '20261209', '교육부']]);
  assert.equal(y.rows[0].url, 'https://www.korea.kr/briefing/policyBriefingView.do?newsId=1');
  assert.equal(policyGovParse(xml, ['AX']).rows[0].url, '');
  assert.equal(policyGovParse('', []).ok, false);
  assert.equal(policyGovParse('<OpenAPI_ServiceResponse><cmmMsgHeader><errMsg>x</errMsg><returnAuthMsg>등록되지 않은 서비스키</returnAuthMsg></cmmMsgHeader></OpenAPI_ServiceResponse>', []).ok, false);
});

test('AI·AX 주제와 뉴스 검색어: 여러 낱말은 따옴표로 묶는다', () => {
  const ai = policyTopic('ai');
  assert.equal(ai.label, 'AI·AX'); assert.ok(ai.words.includes('인공지능')); assert.ok(ai.news.length >= 2);
  assert.equal(outlookNewsQuery(ai.news, ''), '("공공 AX" OR "인공지능 정책" OR "AI 기본법") 정책 when:14d');
  assert.deepEqual(Object.keys(POLICY_FEEDS), ['notice', 'mnotice', 'council', 'grant', 'city', 'petition', 'report', 'gov', 'benefit', 'ythp', 'rule', 'expc', 'survey']);
});

test('받아 둔 정책뉴스 거르기: 띄어쓰기 무시·대소문자 무시', () => {
  const rows = [{name: '공공AX 전환 본격화', sub: '행안부'}, {name: '청소년 마음건강', sub: '교육부'}, {name: '주택 공급', sub: '국토부'}];
  assert.deepEqual(policyGovFilter(rows, ['공공 ax']).map(r => r.name), ['공공AX 전환 본격화']);
  assert.equal(policyGovFilter(rows, ['교육부']).length, 1);
  assert.equal(policyGovFilter(rows, []).length, 3);
});

test('조사 문항 응답: 문항 내용·연도·응답자, 같은 줄 하나로, 최신 연도 먼저, 오류는 한국어로', () => {
  const item = (q, yr, who) => ({cbookQitemCn: q, opnDataCd: 'SRVY010101', srvyQitemId: 'Q' + q.length, srvyYr: yr, rspnsMnbdNm: who, otptDataSeNm: '한국아동·청소년패널조사', otptCtgryNm: '개인발달-정서-우울'});
  const body = {response: {header: {resultCode: '0000', resultMsg: 'OK'}, body: {totalCount: 120, items: {item: [item('우울- 기운이 별로 없다', 2011, '중1'), item('우울- 기운이 별로 없다', 2011, '중1'), item('우울- 외롭다', 2020, '고1')]}}}};
  const r = policySurveyParse(body);
  assert.equal(r.ok, true); assert.equal(r.total, 120); assert.equal(r.rows.length, 2);
  assert.equal(r.rows[0].year, 2020); assert.match(r.rows[0].sub, /한국아동·청소년패널조사 · 고1 · 개인발달-정서-우울/);
  assert.equal(policySurveyParse({response: {header: {resultCode: '0000'}, body: {totalCount: 0, items: ''}}}).rows.length, 0);
  assert.equal(policySurveyParse({response: {header: {resultCode: '0000'}, body: {totalCount: 1, items: {item: item('단건', 2021, '대1')}}}}).rows.length, 1);
  assert.match(policySurveyParse({OpenAPI_ServiceResponse: {cmmMsgHeader: {errMsg: 'SERVICE_KEY_IS_NOT_REGISTERED_ERROR', returnAuthMsg: '등록되지 않은 서비스키'}}}).msg, /활용신청/);
  assert.equal(policySurveyParse(null).ok, false);
});

test('정부24 공공서비스 목록: 이름·대상·기관·신청기한·정부24 주소만, 오류는 활용신청 안내', () => {
  const row = (id, n, over = {}) => ({'서비스ID': id, '서비스명': n, '지원대상': '만 19세~34세 청년', '서비스목적요약': '요약', '소관기관명': '고용노동부', '지원유형': '현금', '신청기한': '상시신청', '수정일시': '20261201120000', '상세조회URL': 'https://www.gov.kr/portal/rcvfvrSvc/dtlEx/' + id, ...over});
  const r = policyBenefitParse({page: 1, perPage: 100, totalCount: 20000, currentCount: 3, matchCount: 3, data: [row('A1', '청년 도약 계좌'), row('A2', '', {}), row('A3', '청년 면접수당', {'신청기한': '2026-12-31', '상세조회URL': 'http://evil.example/x'})]});
  assert.equal(r.ok, true); assert.equal(r.total, 3); assert.equal(r.rows.length, 2);
  assert.equal(r.rows[0].date, '20261201'); assert.equal(r.rows[0].sub, '고용노동부 · 현금 · 상시신청'); assert.equal(r.rows[0].sum, '만 19세~34세 청년');
  assert.match(r.rows[0].url, /^https:\/\/www\.gov\.kr\//); assert.equal(r.rows[1].sub, '고용노동부 · 현금 · 신청 2026-12-31');
  assert.match(r.rows[1].url, /^https:\/\/www\.gov\.kr\/portal\/rcvfvrSvc\/dtlEx\/A3$/);
  assert.match(policyBenefitParse({code: -4, msg: '등록되지 않은 인증키 입니다.'}).msg, /활용신청/);
  assert.match(policyBenefitParse({code: -401, msg: 'Unauthorized'}).msg, /활용신청/);
  assert.equal(policyBenefitParse(null).ok, false); assert.equal(policyBenefitParse({}).ok, false);
});

test('정부24 공공서비스 범위: 부천시 → 경기도 → 중앙행정기관, 다른 지자체는 뺀다', () => {
  const mk = (id, org, orgType, date, name = '청년 지원') => ({id, name, sum: '청년', org, orgType, date, sub: org});
  const rows = [mk('c1', '고용노동부', '중앙행정기관', '20261101'), mk('g1', '경기도', '광역시도', '20261001'), mk('b1', '경기도 부천시', '시군구', '20260801'), mk('x1', '경기도 안양시', '시군구', '20261201'), mk('x2', '서울특별시 성동구', '시군구', '20261201'), mk('c1', '고용노동부', '중앙행정기관', '20261101'), {...mk('b2', '경기도 부천시', '시군구', '20261105', '부천 산모 지원'), sum: '산모'}];
  assert.deepEqual(policyBenefitScope(rows, []).map(r => r.id), ['b2', 'b1', 'g1', 'c1']);
  assert.deepEqual(policyBenefitScope(rows, ['청년']).map(r => r.id), ['b1', 'g1', 'c1']);
  assert.deepEqual(policyBenefitScope(rows, ['산모']).map(r => r.id), ['b2']);
});

test('정부24 공공서비스 범위: 부천시 출연기관(재단)도 부천시 몫으로 맨 위', () => {
  const rows = [{id: 'f1', name: '청소년 상담', sum: '청소년', org: '(재)부천시여성청소년재단', orgType: '지방출자_출연기관', date: '20260101'}, {id: 'f2', name: '청소년 상담', sum: '청소년', org: '(재)안양시청소년재단', orgType: '지방출자_출연기관', date: '20261201'}, {id: 'c1', name: '청소년', sum: '', org: '여가부', orgType: '중앙행정기관', date: '20261201'}];
  assert.deepEqual(policyBenefitScope(rows, ['청소년']).map(r => r.id), ['f1', 'c1']);
});

test('정부24 지원유형의 || 구분은 가운뎃점으로', () => {
  const r = policyBenefitParse({data: [{'서비스ID': 'z1', '서비스명': '청소년 상담', '소관기관명': '여가부', '지원유형': '기타||서비스(의료)||현물', '신청기한': '상시신청'}]});
  assert.equal(r.rows[0].sub, '여가부 · 기타·서비스(의료)·현물 · 상시신청');
});

test('정부24 신청기한 글에서 마지막 날짜를 찾고, 마감 지난 지원 서비스는 목록에서 뺀다', () => {
  assert.equal(policyBenefitDue('2026.05.04~2026.05.20'), '20260520');
  assert.equal(policyBenefitDue('신청기간 : 2026. 1. 15. ~ 11. 30.'), '20261130');
  assert.equal(policyBenefitDue('2026-12-31까지'), '20261231');
  assert.equal(policyBenefitDue('상시신청'), '');
  assert.equal(policyBenefitDue('40세 미만 어업경영 3년 이하까지 신청'), '');
  assert.equal(policyBenefitDue('1.15 ~ 2.20'), '');
  const r = policyBenefitParse({data: [{'서비스ID': 'a', '서비스명': '지난 사업', '신청기한': '2025.11.14.까지'}, {'서비스ID': 'b', '서비스명': '진행 사업', '신청기한': '2026.12.20까지'}, {'서비스ID': 'c', '서비스명': '상시 사업', '신청기한': '상시신청'}]});
  assert.deepEqual(r.rows.map(x => x.due), ['20251114', '20261220', '']);
  assert.deepEqual(policyFeedSort('benefit', r.rows.map(x => ({...x, rank: 2})), '20261210').map(x => x.id).sort(), ['b', 'c']);
});