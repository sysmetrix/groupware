import test from 'node:test';
import assert from 'node:assert/strict';
import {policyRuleParse, policyWelfareParse, policyBillStats, policyDongTop, policyNewCount, policyVisitNext, policyHighlights, policyBenefitScope, policyPopLegal, policyBriefText, POLICY_FEEDS} from '../src/live/policy-model.mjs';

// 아래 자료는 모두 지어낸 것이다(실제 기관·서비스 아님).
const ruleXml = `<?xml version="1.0" encoding="UTF-8"?><AdmRulSearch><target>admrul</target><키워드>예시</키워드><totalCnt>2</totalCnt><page>1</page><numOfRows>100</numOfRows><resultCode>00</resultCode><resultMsg>success</resultMsg>
<admrul id="1"><행정규칙일련번호>2100000000001</행정규칙일련번호><행정규칙명><![CDATA[예시 청소년시설 운영 고시]]></행정규칙명><행정규칙종류>예시부고시</행정규칙종류><발령일자>20251201</발령일자><소관부처명>예시부</소관부처명><제개정구분명>일부개정</제개정구분명><행정규칙ID>9001</행정규칙ID></admrul>
<admrul id="2"><행정규칙일련번호></행정규칙일련번호><행정규칙명>이름만 있고 번호 없음</행정규칙명><행정규칙ID></행정규칙ID></admrul></AdmRulSearch>`;
const expcXml = `<?xml version="1.0" encoding="UTF-8"?><Expc><target>expc</target><totalCnt>1</totalCnt><resultCode>00</resultCode><resultMsg>success</resultMsg>
<expc id="1"><법령해석례일련번호>338259</법령해석례일련번호><안건명><![CDATA[예시도 예시시 -  「예시법」 제1조에 따른 위탁 여부]]></안건명><안건번호>24-0001</안건번호><질의기관명>예시도 예시시</질의기관명><회신기관명>법제처</회신기관명><회신일자>2024.03.12</회신일자></expc></Expc>`;

test('행정규칙·법령해석례 목록: 이름·번호가 있는 것만, 날짜는 8자리, 주소는 법제처 고정 형식', () => {
  const a = policyRuleParse(ruleXml, 'admrul');
  assert.deepEqual([a.ok, a.total, a.rows.length], [true, 2, 1]);
  assert.deepEqual(a.rows[0], {id: '2100000000001', name: '예시 청소년시설 운영 고시', date: '20251201', sub: '예시부고시 · 예시부 · 일부개정', url: 'https://www.law.go.kr/LSW/admRulInfoP.do?admRulSeq=2100000000001'});
  const e = policyRuleParse(expcXml, 'expc');
  assert.equal(e.rows.length, 1);
  assert.equal(e.rows[0].date, '20240312'); assert.equal(e.rows[0].url, 'https://www.law.go.kr/LSW/expcInfoP.do?expcSeq=338259');
  assert.equal(e.rows[0].sub, '예시도 예시시 질의 · 법제처 회신 · 24-0001'); assert.ok(!/\s{2,}/.test(e.rows[0].name));
});

test('행정규칙·법령해석 오류 응답: 활용신청 전·파라미터 오류·빈 응답을 0건으로 말하지 않는다', () => {
  assert.equal(policyRuleParse('', 'admrul').ok, false);
  assert.match(policyRuleParse('<OpenAPI_ServiceResponse><cmmMsgHeader><errMsg>SERVICE_KEY_IS_NOT_REGISTERED_ERROR</errMsg><returnAuthMsg>등록되지 않은 서비스키</returnAuthMsg></cmmMsgHeader></OpenAPI_ServiceResponse>', 'expc').msg, /인증키/);
  assert.match(policyRuleParse('<response><header><resultCode> 03 </resultCode><resultMsg> 요청실패 : 요청 파라메터를 확인해 주시기 바랍니다. </resultMsg></header></response>', 'admrul').msg, /요청실패/);
});

const wf = (items, total = items.length) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><wantedList><totalCount>${total}</totalCount><pageNo>1</pageNo><numOfRows>100</numOfRows><resultCode>0</resultCode><resultMessage>SUCCESS</resultMessage>${items.join('')}</wantedList>`;
const local = (o) => `<servList><aplyMtdNm>방문</aplyMtdNm><bizChrDeptNm>${o.dept || '예시도 예시시 예시과'}</bizChrDeptNm><ctpvNm>${o.ctpv || '경기도'}</ctpvNm>${o.sgg === undefined ? '<sggNm>부천시</sggNm>' : o.sgg ? `<sggNm>${o.sgg}</sggNm>` : ''}<lastModYmd>20261105</lastModYmd><lifeNmArray>청소년</lifeNmArray><servDgst>○ 지원대상 : 예시 청소년\n○ 지원내용 : 예시</servDgst><servDtlLink>${o.link || 'https://www.bokjiro.go.kr/ssis-tbu/x?wlfareInfoId=' + o.id}</servDtlLink><servId>${o.id}</servId><servNm>${o.name}</servNm><sprtCycNm>월</sprtCycNm><srvPvsnNm>현금지급</srvPvsnNm></servList>`;
const central = (o) => `<servList><jurMnofNm>예시부</jurMnofNm><jurOrgNm>예시과</jurOrgNm><lifeArray>아동,청소년</lifeArray><servDgst>예시 청소년 지원</servDgst><servDtlLink>https://www.bokjiro.go.kr/ssis-tbu/y?wlfareInfoId=${o.id}</servDtlLink><servId>${o.id}</servId><servNm>${o.name}</servNm><sprtCycNm>1회성</sprtCycNm><srvPvsnNm>전자바우처(바우처)</srvPvsnNm><svcfrstRegTs>20210903</svcfrstRegTs></servList>`;

test('복지로 복지서비스: 지자체·중앙부처 모양을 정부24와 같은 한 줄로, 주소는 복지로만', () => {
  const l = policyWelfareParse(wf([local({id: 'WLF1', name: '예시 교복비 지원'}), local({id: 'WLF2', name: '도 단위 예시', sgg: ''}), local({id: 'WLF3', name: '다른 시 예시', sgg: '예시시'}), local({id: 'WLF4', name: '이상한 주소', link: 'https://evil.example/x'})]), 'local');
  assert.deepEqual([l.ok, l.total, l.rows.length], [true, 4, 4]);
  assert.deepEqual([l.rows[0].id, l.rows[0].org, l.rows[0].orgType], ['WLF1', '경기도 부천시', '시군구']);
  assert.deepEqual([l.rows[1].org, l.rows[1].orgType], ['경기도', '광역시도']);
  assert.equal(l.rows[0].tag, '청소년');
  assert.equal(l.rows[3].url, ''); assert.match(l.rows[0].url, /^https:\/\/www\.bokjiro\.go\.kr\//);
  assert.equal(l.rows[0].date, '20261105'); assert.ok(!/[○\n]/.test(l.rows[0].sum)); assert.match(l.rows[0].sub, /복지로$/); assert.match(l.rows[0].sub, /매월/);
  const c = policyWelfareParse(wf([central({id: 'WLF9', name: '예시 중앙 지원'})]), 'central');
  assert.deepEqual([c.rows[0].org, c.rows[0].orgType, c.rows[0].sub.includes('예시부 예시과')], ['예시부', '중앙행정기관', true]);
  // 범위: 부천시 → 경기도(도 단위) → 중앙. 다른 시·군은 빠진다.
  const sc = policyBenefitScope([...l.rows, ...c.rows], ['청소년']);
  assert.deepEqual(sc.map(r => r.id), ['WLF1', 'WLF4', 'WLF2', 'WLF9']);
  assert.deepEqual(sc.map(r => r.rank), [0, 0, 1, 2]);
  assert.ok(!sc.some(r => r.id === 'WLF3'));
});

test('복지로 오류: 활용신청 전과 빈 응답은 조회 못 함', () => {
  assert.match(policyWelfareParse('<OpenAPI_ServiceResponse><cmmMsgHeader><errMsg>SERVICE_KEY_IS_NOT_REGISTERED_ERROR</errMsg><returnAuthMsg>등록되지 않은 서비스키</returnAuthMsg></cmmMsgHeader></OpenAPI_ServiceResponse>', 'local').msg, /활용신청/);
  assert.equal(policyWelfareParse('', 'central').ok, false);
  assert.equal(policyWelfareParse(wf([], 0), 'local').rows.length, 0);
});

test('정부24와 복지로의 같은 이름 서비스는 같은 범위에서 한 번만', () => {
  const g = {id: 'G1', name: '예시 교복비 지원', org: '부천시', orgType: '시군구', sum: '청소년', date: '20261101'};
  const w = {id: 'WLF1', name: '예시 교복비  지원', org: '경기도 부천시', orgType: '시군구', sum: '청소년', date: '20261105'};
  const out = policyBenefitScope([g, w, {...w, id: 'WLF7', org: '경기도', orgType: '광역시도'}], []);
  assert.equal(out.length, 2); assert.deepEqual(out.map(r => r.rank), [0, 1]);
});

test('법률안 처리 현황·소관 위원회 집계', () => {
  const st = policyBillStats([{result: '', committee: '가위원회'}, {result: '', committee: '가위원회'}, {result: '원안가결', committee: '나위원회'}, {result: '대안반영폐기', committee: ''}]);
  assert.equal(st.total, 4);
  assert.deepEqual(st.status.map(x => [x.label, x.n]), [['계류 중', 2], ['대안반영폐기', 1], ['원안가결', 1]]);
  assert.deepEqual(st.committees.map(x => [x.label, x.n]), [['가위원회', 2], ['나위원회', 1], ['소관위 미정', 1]]);
  assert.deepEqual(policyBillStats(null), {total: 0, status: [], committees: []});
});

test('인구: 가장 최근 달만 행정동 목록을 붙이고, 상위 행정동은 값순', () => {
  const row = (code, name, m, f) => ({행정기관코드: code, 기준연월: '2026-11-30', 읍면동명: name, 계: m + f, '10세남자': m, '10세여자': f, '30세남자': 1, '30세여자': 1});
  const rows = [row(4119051000, '가동', 10, 20), row(4119052000, '나동', 5, 5), row(1111051500, '다른시동', 99, 99)];
  assert.equal(policyPopLegal(rows, '4119').dl, undefined);
  const p = policyPopLegal(rows, '4119', true);
  assert.deepEqual(p.dl.map(d => [d.n, d.y, d.g, d.t]), [['가동', 30, 2, 30], ['나동', 10, 2, 10]]);
  const top = policyDongTop(p.dl, 'y', 1);
  assert.deepEqual([top.sum, top.top[0].n, top.top[0].v, Math.round(top.top[0].pct)], [40, '가동', 30, 75]);
  assert.deepEqual(policyDongTop(null, 'zz').top, []);
});

test('새 자료: 마지막 방문일 뒤만 센다. 같은 날 다시 열어도 지난 방문은 그대로', () => {
  assert.equal(policyNewCount([{date: '20261209'}, {date: '20261208'}, {}], '20261208'), 1);
  assert.equal(policyNewCount([{date: '20261209'}], ''), null);
  assert.deepEqual(policyVisitNext(null, '20261210'), {cur: '20261210', prev: ''});
  assert.deepEqual(policyVisitNext({cur: '20261208', prev: '20261201'}, '20261210'), {cur: '20261210', prev: '20261208'});
  assert.deepEqual(policyVisitNext({cur: '20261210', prev: '20261208'}, '20261210'), {cur: '20261210', prev: '20261208'});
  assert.deepEqual(policyVisitNext({cur: 'x'}, ''), {cur: '', prev: ''});
});

test('핵심 한눈에: 받은 자료만 항목이 되고, 마감 임박·새 자료·늘어남을 말한다', () => {
  const t8 = '20261210', mk = (ym, n) => Array.from({length: n}, (_, i) => ({id: ym + i, name: 'b', date: ym + '10'}));
  const rows = [...['202602', '202603', '202604', '202605', '202606', '202607', '202608', '202609', '202610'].flatMap(ym => mk(ym, 2)), ...mk('202611', 8), ...mk('202610', 4), ...mk('202609', 6)];
  const base = {t8, bills: {full: true, total: rows.length, rows}, notices: [{id: 'n1', name: '가', due: '20261212'}, {id: 'n2', name: '나', due: '20261230'}, {id: 'n0', name: '지난', due: '20261201'}], petitions: [{date: '20261209'}], reports: [], gov: [{name: '정부 발표 제목', date: '20261209'}], benefits: [{id: 'b', name: 'x', rank: 0}, {id: 'c', name: 'y', rank: 2}], popChange: {from: '202511', to: '202611', a: 100, b: 96, diff: -4, pct: -4}, ageLabel: '청소년(9~24세)', prevVisit: '20261208'};
  const h = policyHighlights(base), by = Object.fromEntries(h.map(x => [x.id, x]));
  assert.equal(h[0].id, 'new'); assert.match(h[0].t, /지난 방문\(12\.08\) 이후 2건/);
  assert.equal(by.notice.tone, 'hot'); assert.match(by.notice.t, /2건/); assert.match(by.notice.s, /7일 안 마감 1건 · 가장 빠른 D-2/);
  assert.equal(by.bill.tab, 'bill'); assert.equal(by.benefit.s, '부천시 1건 · 경기도 0건 · 중앙 1건');
  assert.equal(by.gov.tab, 'gov'); assert.equal(by.pop, undefined); // 인구는 요약 카드에 이미 있어 핵심 한눈에에서 뺐다
  assert.ok(h.length <= 6);
  // 받지 못한 자료는 0건으로 말하지 않고 항목을 만들지 않는다. 방문 기록이 없으면 '새 자료'도 없다.
  const none = policyHighlights({t8, bills: {full: false, total: 5, rows: []}, notices: null, gov: null, benefits: null, popChange: null, prevVisit: ''});
  assert.deepEqual(none, []);
  assert.deepEqual(policyHighlights({}), []);
});

test('보고서 문단: 입법예고·지원 서비스 줄은 있을 때만, 출처도 함께 늘어난다', () => {
  const base = {label: '청소년', at: '12/10 21:00', bills: {ok: true, total: 3, recent3: 1}};
  assert.doesNotMatch(policyBriefText(base), /입법예고|복지로/);
  const t = policyBriefText({...base, notices: {n: 4, soon: 1}, benefits: {n: 20, local: 3}});
  assert.match(t, /입법예고는 4건입니다\(7일 안 마감 1건\)/); assert.match(t, /지원 서비스는 20건이며, 부천시 서비스가 3건/); assert.match(t, /정부24·복지로/);
});

test('피드 이름표: 행정규칙·법령해석은 공공데이터 키로 받는다', () => {
  assert.deepEqual([POLICY_FEEDS.rule.key, POLICY_FEEDS.expc.key, POLICY_FEEDS.rule.label, POLICY_FEEDS.expc.label], ['dataGo', 'dataGo', '행정규칙', '법령해석']);
});
