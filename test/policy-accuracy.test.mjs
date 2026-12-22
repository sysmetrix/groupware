import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {POLICY_ROLES, POLICY_TOPICS, policyModeOk, policyModeFit, policyTabOk, policyKpis, policyNarrative, policyHeadParts, policyTopicTrend, policyBoard, policyHomeSummary, policyBillStats, policyCommittee, policyBenefitDue, policyFeedSort, policyAllFeed, policyNewItems, policyBasketAdd, policyBasketSection, policyBasketText, policyBriefDraft, policyPopCities, policyPopGTrim, policyPopGBuild, policyPopGMonths, policyPopCityTable, policyCachePrune, POLICY_CACHE_KEEP} from '../src/live/policy-model.mjs';

// 2026-12-22 정책 동향 점검에서 실제 화면으로 확인한 오류들의 회귀 시험. 아래 자료는 모두 지어낸 것이다.
const T = '20261222', YM = '202612';
const mk = (ym, n, extra = {}) => Array.from({length: n}, (_, i) => ({id: `${ym}-${i}`, name: `법안 ${ym}-${i}`, date: ym + '10', committee: '예시위원회', result: '', ...extra}));
const bills = () => [...['202512', '202601', '202602', '202603', '202604', '202605', '202606', '202607', '202608'].flatMap(m => mk(m, 2)), ...mk('202609', 5), ...mk('202610', 2), ...mk('202611', 13), ...mk('202612', 8)];
const full = () => ({t8: T, trend: policyTopicTrend(bills(), YM), bills: bills(), notices: [{id: 'n1', name: '예고', due: '20261223'}], petitions: [{date: '20261105'}], gov: [{date: '20261209'}], benefits: [{id: 'b', name: 'x', rank: 0}], popChange: {from: '202511', to: '202611', a: 100, b: 96, diff: -4, pct: -4}, ageLabel: '청소년(9~24세)', facility: {n: 6, ours: 5, grade: '모두 우수', yr: '2025'}, certN: 15, cert: {n: 15, last: '20261125'}});

test('카드·해석 문장·핵심 문장의 [보기]는 모두 실제로 있는 화면과 자료 탭으로 간다', () => {
  const o = full(), narr = policyNarrative({label: '청소년', ...o});
  const gos = [...policyKpis(o), ...narr, ...policyHeadParts('청소년', narr)].map(x => x.go).filter(Boolean);
  assert.ok(gos.length >= 15);
  for (const g of gos) { assert.ok(policyModeOk(g.mode), `없는 보기 ${g.mode}`); if (g.tab) assert.ok(policyTabOk('youth', g.tab), `없는 탭 ${g.tab}`); }
  // 공공·경영의 해석 문장(법률안·처리·입법예고·정부 발표)도 그 관점에 있는 보기로 간다
  const pm = POLICY_ROLES.find(r => r.id === 'public-management');
  for (const n of narr.filter(x => pm.narr.includes(x.id) && x.id !== 'petition')) { assert.equal(policyModeFit(pm.id, n.go.mode), n.go.mode); assert.ok(policyTabOk('mgmt', n.go.tab)); }
  assert.deepEqual(policyKpis(o).find(x => x.id === 'field').go, {mode: 'local', at: 'found'}); // 시설 카드가 인구 화면을 열던 것
});

test('최근 3개월은 카드·현황판·홈이 같은 수(이번 달 제외)를 말한다', () => {
  const b = bills(), n = policyTopicTrend(b, YM).recent3;
  assert.equal(n, 20);
  assert.match(policyKpis(full()).find(x => x.id === 'bill').sub, /최근 3개월 20건\(이번 달 제외\)/);
  const row = policyBoard({t8: T, bills: {full: true, total: b.length, rows: b}}).flatMap(g => g.rows).find(r => r.id === 'bill');
  assert.match(row.gist, /^최근 3개월 20건\(이번 달 제외\)/);
  assert.equal(policyHomeSummary({full: true, total: b.length, rows: b}, T, null).recent3, 20);
});

test('이름만 바뀐 상임위원회는 지금 이름으로 합쳐 센다', () => {
  const st = policyBillStats([{committee: '성평등가족위원회'}, {committee: '여성가족위원회', result: '대안반영폐기'}, {committee: '환경노동위원회'}, {committee: ''}]);
  assert.deepEqual(st.committees, [{label: '성평등가족위원회', n: 2}, {label: '기후에너지환경노동위원회', n: 1}, {label: '소관위 미정', n: 1}]);
  assert.equal(policyCommittee('교육위원회'), '교육위원회'); assert.equal(policyCommittee('constructor'), 'constructor'); assert.equal(policyCommittee(null), '');
});

test('지원 서비스: 달만 적은 마감을 읽고, 해마다 받는 것과 시작만 적은 것은 마감으로 보지 않는다', () => {
  assert.equal(policyBenefitDue('2026년 3월중'), '20260331'); assert.equal(policyBenefitDue('2028년 2월 말'), '20280229'); assert.equal(policyBenefitDue('2026년 3월 ~ 5월까지'), '20260531');
  for (const s of ['매년 7~8월 중', '매년 2026년 3월중', '2026년 3월부터', '2026년 3월 ~', '3월중', '연 2회(상반기, 하반기) 신청', '상시신청']) assert.equal(policyBenefitDue(s), '', s);
  assert.equal(policyBenefitDue('2026.03.10~2026.03.25'), '20260325');
});

test('모아보기도 기간이 지난 입법예고·지원 서비스를 빼서 종류 탭의 건수와 맞는다', () => {
  const o = {t8: T, notice: [{id: 'a', name: '예고', due: '20261223', date: '20261223'}, {id: 'b', name: '지난 예고', due: '20261201', date: '20261201'}], benefit: [{id: 'c', name: '지원', rank: 0}, {id: 'd', name: '지난 지원', rank: 1, due: '20260331'}]};
  assert.deepEqual(policyAllFeed(o).map(x => x.name).sort(), ['예고', '지원']);
  assert.equal(policyFeedSort('benefit', o.benefit, T).length, 1);
});

test('새 자료: 법령·조례·행정규칙·해석과 지난 방문일 당일 자료를 넣고, 새 입법예고는 지난 목록과 견준다', () => {
  const o = {t8: T, prevVisit: '20261221', rules: [{name: '청소년 예시 고시', date: '20261222', url: 'https://www.law.go.kr/a', sub: '예시부고시'}], ordins: [{name: '부천시 예시 조례', date: '20261221', type: '조례', change: '일부개정', org: '경기도 부천시'}], laws: [{name: '예시법', date: '20261103'}], expcs: [], notices: [{id: 'N1', name: '보던 예고', due: '20261223'}, {id: 'N2', name: '새 예고', due: '20261230'}, {id: 'N3', name: '지난 예고', due: '20261220'}]};
  assert.deepEqual(policyNewItems(o).map(x => [x.kind, x.name]), [['행정규칙', '청소년 예시 고시'], ['자치법규', '부천시 예시 조례']]); // 견줄 목록이 없으면 새 입법예고라고 말하지 않는다
  const n = policyNewItems({...o, noticePrev: ['N1']});
  assert.deepEqual([n[0].kind, n[0].name, n[0].when], ['국회 입법예고', '새 예고', 'D-8']); assert.equal(n.length, 3);
  assert.equal(n[2].sub, '조례 · 일부개정 · 경기도 부천시'); assert.match(n[2].url, /^https:\/\/www\.law\.go\.kr\//);
});

test('근거: 입법예고의 날짜는 의견 제출 마감으로 적고, 종류 이름이 달라도 알맞은 자리로 간다', () => {
  const l = policyBasketAdd([], {t: '예시법 개정안', s: '열린국회정보', d: '20261223', k: '입법예고'}).list;
  assert.match(policyBasketText(l, ''), /\(열린국회정보, 의견 제출 ~2026-12-23\)/);
  assert.match(policyBriefDraft({label: '청소년', role: 'plan', narr: [], basket: l}).text, /\[1\] 예시법 개정안 \(열린국회정보, 의견 제출 ~2026-12-23\)/);
  assert.match(policyBasketText(policyBasketAdd([], {t: '예시법', s: '법제처', d: '20261103', k: '법령'}).list, ''), /\(법제처, 2026-11-03\)/);
  assert.deepEqual(['현행 법령', '부천시 자치법규', '행정규칙(고시·훈령·예규)', '법령해석례', '인증 프로그램', '지원 서비스', '온통청년', '입법예고(의견 제출', '법률안(22대)'].map(policyBasketSection), ['law', 'law', 'law', 'law', 'field', 'support', 'support', 'trend', 'trend']);
});

test('경기도 인구: 받은 쪽에 섞인 다른 시·도를 빼고, 예전에 저장한 자료에서도 뺀다', () => {
  const row = (code, sg, ym, k) => ({행정기관코드: code, 기준연월: ym, 시군구명: sg, 읍면동명: '예시동', 계: 2 * k, '10세남자': k, '10세여자': k});
  const month = (ym, k) => [['4119051000', '부천시', 10], ['4111151000', '수원시 장안구', 20], ['4139051000', '시흥시', 30], ['4121051000', '광명시', 40], ['4157051000', '김포시', 50], ['4311151000', '청주시 상당구', 900], ['3171025000', '울주군', 800]].map(([c, s, n]) => row(c, s, ym, n + k));
  const g = policyPopGBuild([policyPopCities(month('202511', 0)), policyPopCities(month('202611', 1), true)]);
  assert.deepEqual(Object.keys(g.cities).sort(), ['광명시', '김포시', '부천시', '수원시', '시흥시']); assert.ok(!g.dongs['청주시']);
  assert.equal(policyPopGMonths(g, '경기도', {from: 9, to: 24})['202611'].rng, 2 * (11 + 21 + 31 + 41 + 51));
  const old = {...g, cities: {...g.cities, 청주시: {code: '4311', rows: g.cities['부천시'].rows}}, dongs: {...g.dongs, 청주시: []}}, fixed = policyPopGTrim(old);
  assert.deepEqual([Object.keys(fixed.cities).length, '청주시' in fixed.dongs, policyPopCityTable(fixed, {from: 9, to: 24}).length], [5, false, 5]);
  assert.equal(policyPopGTrim(g), g); assert.equal(policyPopGTrim(null), null);
});

test('저장 정리: 다른 주제의 오래된 목록만 덜고, 지금 주제·공용 자료·기본 주제 법률안은 남긴다', () => {
  const now = Date.UTC(2026, 11, 22), day = n => now - n * 86400_000, e = (d, size = 10) => ({at: day(d), rows: 'x'.repeat(size)});
  const c = {'bill:청소년': e(30), 'rule:청소년': e(30), 'bill:주거': e(8), 'bill:교육·진로': e(2), 'rule:청년': e(9), 'expc:직접:옛말': e(20), 'field:disabProg': e(10), pop: e(40), facility: e(40), govall: e(40), statidx: e(20)};
  assert.deepEqual(Object.keys(policyCachePrune(c, ['청소년'], now)).sort(), ['bill:교육·진로', 'bill:청소년', 'facility', 'govall', 'pop', 'rule:청소년', 'statidx']);
  // 크기를 넘으면 오래된 것부터, 넘지 않을 때까지만
  const big = {'rule:청소년': e(1, 500), 'bill:가': e(3, 500), 'bill:나': e(2, 500), 'bill:다': e(1, 500)}, out = policyCachePrune(big, ['청소년'], now, {days: 7, chars: 1700});
  assert.deepEqual(Object.keys(out), ['rule:청소년', 'bill:나', 'bill:다']);
  const small = {'bill:교육·진로': e(1)}; assert.equal(policyCachePrune(small, [], now), small); assert.deepEqual(policyCachePrune(null, null, now), {});
  assert.ok(POLICY_CACHE_KEEP.chars <= 2_000_000 && POLICY_TOPICS.length === 6);
});

test('저장 정리는 받는 사이 바꾼 주제를 받아 본 것으로 적지 않고, 덜어 낸 주제만 다시 받게 한다', () => {
  const src = readFileSync(new URL('../src/live/wc/policy/policy.js', import.meta.url), 'utf8'), fn = src.match(/function polCacheTidy\(\) \{[\s\S]*?\n  \}\n/)[0];
  const p = {cache: {'bill:옛주제': {at: 1}, 'bill:환경·기후': {at: Date.now()}}, tried: new Set(['환경·기후|a', '옛주제|b', '청년|c'])};
  let saved = 0;
  // 환경·기후를 받는 사이 주거로 바꾼 상태(polTopicBase 가 주거)
  vm.runInNewContext(fn + '\npolCacheTidy()', {S: {policy: p}, R: {policyFieldFor: () => null, POLICY_TOPIC_MGMT: {label: 'm'}, policyCachePrune}, polTopicBase: () => ({id: 'housing', label: '주거', words: ['주거']}), polCk: t => t.label, polCacheSave: () => { saved++; }, Date, Object, Set});
  assert.deepEqual([...p.tried], ['환경·기후|a', '청년|c']); // 주거가 없으므로 이어서 받는다
  assert.deepEqual([Object.keys(p.cache), saved], [['bill:환경·기후'], 1]);
});

test('새로 받지 못해도 전에 받은 목록을 가리지 않고 그 사실을 알린다', () => {
  const src = readFileSync(new URL('../src/live/wc/policy/policy.js', import.meta.url), 'utf8') + readFileSync(new URL('../src/live/wc/policy/youth.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /if \(err \|\| !c/); assert.equal(src.match(/polOldNote\(err\)/g).length, 3);
  assert.equal(src.match(/\(err && !\(c\.rows \|\| \[\]\)\.length\)|\(err && !c\.bucheon\.length\)/g).length, 3); // 전에 받은 것이 0건이면 '없음'이 아니라 '조회 못 함'
});
