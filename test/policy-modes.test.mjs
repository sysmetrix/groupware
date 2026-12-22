import test from 'node:test';
import assert from 'node:assert/strict';
import {policyTopicTrend, policyTopicMatrix, policySnapNext, policyWeekly, policyNewItems, policyNarrative, policyHeadline, policyHeadParts, policyReportText, policyBasketClean, policyBasketAdd, policyBasketRemove, policyBasketText, POLICY_BASKET_MAX} from '../src/live/policy-model.mjs';

// 아래 자료는 모두 지어낸 것이다.
const T = '20261210', YM = '202612';
const mk = (ym, n, extra = {}) => Array.from({length: n}, (_, i) => ({id: `${ym}-${i}`, name: `법안 ${ym}-${i}`, date: ym + '10', committee: '예시위원회', result: '', ...extra}));
const flat = () => ['202602', '202603', '202604', '202605', '202606', '202607', '202608', '202609', '202610'].flatMap(m => mk(m, 2));
const surge = () => [...flat(), ...mk('202611', 6), ...mk('202610', 4), ...mk('202609', 4)];
const cool = () => ['202602', '202603', '202604', '202605', '202606', '202607', '202608', '202609'].flatMap(m => mk(m, 4)).concat(mk('202610', 1), mk('202611', 1));

test('주제 흐름: 늘어남·줄어듦·보통을 가르고, 키 없이 받은 목록은 판단하지 않는다', () => {
  const up = policyTopicTrend(surge(), YM);
  assert.equal(up.level, 'up'); assert.equal(up.series.length, 12); assert.ok(up.ratio >= 1.5);
  const down = policyTopicTrend(cool(), YM);
  assert.equal(down.level, 'down'); assert.ok(down.ratio <= 0.67);
  assert.equal(policyTopicTrend(flat(), YM).level, 'flat');
  assert.deepEqual(policyTopicTrend(surge(), YM, false), {full: false, total: surge().length, level: null, series: [], recent3: 0, avgRecent: 0, avgBase: 0, ratio: null});
  assert.equal(policyTopicTrend(mk('202611', 3), YM).level, 'flat'); // 최근 3건뿐이라 5건 기준에 못 미쳐 '늘어남'이 아니다
});

test('주제 비교표: 주제별 흐름·입법예고·지난 방문 대비 증감', () => {
  const items = [{id: 'youth', label: '청소년', bills: {full: true, total: 80, rows: surge()}, notices: [{id: 'n1', name: 'a', due: '20261212'}, {id: 'n2', name: 'b', due: '20261230'}, {id: 'n0', name: 'c', due: '20261201'}]}, {id: 'young', label: '청년', bills: null, notices: null}];
  const m = policyTopicMatrix(items, YM, T, {t: {youth: {n: 70}}});
  assert.deepEqual([m[0].trend.level, m[0].notice, m[0].delta, m[0].total], ['up', {n: 2, soon: 1}, 10, 80]);
  assert.deepEqual([m[1].trend, m[1].notice, m[1].delta, m[1].total], [null, null, null, null]);
  assert.equal(policyTopicMatrix(items, YM, T, null)[0].delta, null);
});

test('스냅샷 돌리기: 같은 날은 오늘 값만 바꾸고 지난 방문은 유지', () => {
  const a = policySnapNext(null, T, {youth: {n: 5}});
  assert.deepEqual(a, {cur: {d: T, t: {youth: {n: 5}}}, prev: null});
  const b = policySnapNext(a, T, {young: {n: 3}});
  assert.deepEqual([b.cur.t, b.prev], [{youth: {n: 5}, young: {n: 3}}, null]);
  const c = policySnapNext(b, '20261211', {youth: {n: 9}});
  assert.deepEqual([c.cur, c.prev.d, c.prev.t.youth.n], [{d: '20261211', t: {youth: {n: 9}}}, T, 5]);
  assert.deepEqual(policySnapNext({cur: {d: T, t: {}}}, '', {}).cur.d, T);
});

test('주별 건수: 최근 주가 마지막, 경계일 포함', () => {
  const rows = [{date: '20261210'}, {date: '20261204'}, {date: '20261203'}, {date: '20261126'}, {date: '20261001'}, {date: ''}];
  const w = policyWeekly(rows, T, 4);
  assert.equal(w.length, 4);
  assert.deepEqual(w.map(x => x.n), [0, 1, 1, 2]); // 7일 창(11/13~19, 11/20~26, 11/27~12/03, 12/04~10), 오래된 주 먼저
  assert.equal(w[3].label, '12.04'); assert.equal(policyWeekly(rows, '', 4).length, 0);
});

test('새 자료: 지난 방문 뒤 것만, 최신순, 방문 기록이 없으면 비어 있다', () => {
  const o = {prevVisit: '20261201', bills: [{id: 'b1', name: '새 법안', date: '20261209', committee: '가위원회'}, {id: 'b0', name: '옛 법안', date: '20261130'}], petitions: [{name: '새 청원', date: '20261205', url: 'https://likms.assembly.go.kr/x', sub: '나위원회'}], reports: [], gov: [{name: '새 발표', date: '20261209', url: 'https://www.korea.kr/x', sub: '예시부'}]};
  const n = policyNewItems(o);
  assert.deepEqual(n.map(x => x.name), ['새 발표', '새 법안', '새 청원']);
  assert.match(n[1].url, /^https:\/\/likms\.assembly\.go\.kr\/bill\/billDetail\.do\?billId=b1/);
  assert.deepEqual(policyNewItems({...o, prevVisit: ''}), []);
  assert.equal(policyNewItems(o, 1).length, 1);
});

test('해석 문장: 기준을 밝히고, 받지 못한 자료는 문장을 만들지 않는다', () => {
  const bills = surge().map((r, i) => ({...r, result: i % 5 === 0 ? '원안가결' : i % 7 === 0 ? '대안반영폐기' : ''}));
  const o = {label: '청소년', t8: T, trend: policyTopicTrend(bills, YM), bills, notices: [{id: 'n1', name: 'a', due: '20261212'}], petitions: [{date: '20261105'}], gov: [{date: '20261209'}, {date: '20261208'}, {date: '20261120'}], popChange: {from: '202511', to: '202611', a: 100, b: 96, diff: -4, pct: -4}, ageLabel: '청소년(9~24세)', facility: {n: 6, ours: 5, grade: '모두 우수', yr: '2025'}, cert: {n: 15, last: '20261125'}, benefits: [{id: 'b', name: 'x', rank: 0}, {id: 'c', name: 'y', rank: 2}]};
  const n = policyNarrative(o), by = Object.fromEntries(n.map(x => [x.id, x]));
  assert.match(by.bill.text, /최근 3개월 월 \d\.\d건/); assert.match(by.bill.text, /뚜렷하게 늘었습니다\(기준: 1\.5배 이상/); assert.equal(by.bill.tone, 'up');
  assert.match(by.status.text, /계류 중 \d+건\(\d+%\), 가결 \d+건, 폐기·철회 \d+건/); assert.match(by.status.text, /소관은 예시위원회에/);
  assert.equal(by.notice.tone, 'hot'); assert.match(by.notice.text, /7일 안에 마감되는 것이 1건/);
  assert.match(by.gov.text, /최근 2주 2건/); assert.match(by.benefit.text, /부천시 1건, 경기도 0건, 중앙부처 1건/);
  assert.match(by.pop.text, /4명\(4\.0%\) 줄었습니다/); assert.equal(by.pop.tone, 'down');
  assert.match(by.facility.text, /재단 운영이 5곳.*모두 우수\(2025년\)/); assert.match(by.cert.text, /15개.*2026-11-25/);
  assert.deepEqual(by.notice.go, {mode: 'library', tab: 'notice'});
  assert.deepEqual([by.bill.go, by.status.go, by.pop.go], [{mode: 'library', tab: 'bill'}, {mode: 'library', tab: 'bill'}, {mode: 'local', at: 'pop'}]);
  assert.deepEqual(policyNarrative({label: '청소년', t8: T}), []);
  assert.deepEqual(policyNarrative({label: '청소년'}), []);
  assert.match(policyNarrative({label: '청소년', t8: T, trend: policyTopicTrend(flat(), YM)})[0].text, /큰 변화는 없습니다\(기준: 늘어남은 1\.5배 이상/);
  const g = policyNarrative({label: '청소년', t8: T, trend: policyTopicTrend(cool(), YM)});
  assert.equal(g[0].tone, 'down'); assert.match(g[0].text, /눈에 띄게 줄었습니다/);
});

test('한 줄 결론과 보고서 문단: 해석 문장에서 만들고 출처를 붙인다', () => {
  const narr = [{id: 'bill', g: 'law', tone: 'up', text: '법안 문장.'}, {id: 'notice', g: 'law', tone: 'hot', text: '예고 문장.'}, {id: 'pop', g: 'local', tone: 'down', text: '인구 문장.'}, {id: 'gov', g: 'support', tone: '', text: '발표 문장.'}];
  assert.equal(policyHeadline('청소년', []), '');
  assert.match(policyHeadline('청소년', narr), /눈에 띄는 변화는 없습니다/); // 근거 숫자(v)가 없으면 있지도 않은 변화를 말하지 않는다
  const t = policyReportText('청소년', narr, '12/10 21:00');
  assert.match(t, /^\[정책 동향 · 청소년\]\n■ 국회·입법\n법안 문장\. 예고 문장\.\n■ 부천시 현황\n인구 문장\.\n■ 지원·정부 발표\n발표 문장\.\n\(출처: .*12\/10 21:00 조회\)$/);
  assert.equal(policyReportText('청소년', [], ''), '');
});

test('근거 바구니: 정리·중복·한도·https 만, 번호 붙은 참고 자료 글', () => {
  const it = (t, o = {}) => ({t, s: '열린국회', d: '20261209', u: 'https://likms.assembly.go.kr/x', k: '법률안', ...o});
  let r = policyBasketAdd([], it('가 법안'));
  assert.deepEqual([r.added, r.list.length], [true, 1]);
  assert.deepEqual([policyBasketAdd(r.list, it('가 법안')).added, policyBasketAdd(r.list, it('가 법안')).why], [false, 'dup']);
  assert.equal(policyBasketAdd(r.list, it('가 법안', {d: '20261210'})).added, true); // 날짜가 다르면 다른 자료
  assert.equal(policyBasketAdd(r.list, it('  ')).why, 'bad');
  assert.equal(policyBasketAdd(r.list, it('위험', {u: 'javascript:alert(1)'})).list[1].u, '');
  assert.equal(policyBasketAdd(r.list, it('http 주소', {u: 'http://x.example/a'})).list[1].u, '');
  const full = Array.from({length: POLICY_BASKET_MAX}, (_, i) => it('자료 ' + i));
  assert.equal(policyBasketAdd(full, it('하나 더')).why, 'full');
  assert.deepEqual(policyBasketRemove([it('a'), it('b')], 0).map(x => x.t), ['b']);
  assert.deepEqual(policyBasketClean('x'), []);
  assert.equal(policyBasketText([], 'a'), '');
  assert.equal(policyBasketText([it('가 법안'), it('나 청원', {s: '', d: '', u: ''})], '12/10'), '[참고 자료]\n① 가 법안 (열린국회, 2026-12-09) https://likms.assembly.go.kr/x\n② 나 청원\n(조회 12/10)');
});

// v1.133 한 줄 결론: 예전에는 주제·날이 달라도 같은 세 문장에 보통/늘고/줄고만 바뀌었다. 이제 숫자를 넣고, 급한 것부터, 상황마다 다르게 말한다.
test('한 줄 결론: 숫자가 들어가고 급한 것이 먼저이며, 주제와 상황에 따라 달라진다', () => {
  const up = [{id: 'bill', tone: 'up', go: {mode: 'trend'}, v: {level: 'up', recent3: 14, avgRecent: 4.7, avgBase: 1.5, ratio: 3.1, total: 50}}, {id: 'notice', tone: 'hot', go: {mode: 'library', tab: 'notice'}, v: {n: 3, soon: 1, d: 2}}, {id: 'pop', tone: 'down', go: {mode: 'local', at: 'pop'}, v: {diff: -400, pct: -4.4, b: 9000, rel: true, age: '청소년(9~24세)', region: '부천시'}}];
  const a = policyHeadParts('청소년', up);
  assert.equal(a.length, 2); assert.equal(a[0].tone, 'hot'); assert.match(a[0].text, /^7일 안에 마감되는 입법예고가 1건입니다\(가장 빠른 것 D-2\)/); assert.deepEqual(a[0].go, {mode: 'library', tab: 'notice'});
  assert.match(a[1].text, /법률안이 최근 3개월 14건으로 앞선 9개월 월평균의 3\.1배로 늘었습니다/);
  assert.match(policyHeadline('청소년', up), /^‘청소년’: 7일 안에 마감되는 입법예고가 1건입니다/);
  // 마감이 없으면 법률안 흐름이 먼저, 그 다음은 인구(주제와 관련 있고 1% 이상 변했을 때만)
  const calm = [up[0], {id: 'notice', tone: '', v: {n: 3, soon: 0, d: 12}}, up[2]];
  const b = policyHeadParts('청소년', calm);
  assert.match(b[0].text, /늘었습니다/); assert.match(b[1].text, /부천시 청소년\(9~24세\) 인구는 1년 전보다 4\.4% 줄었습니다/);
  // 인구가 그 주제와 상관없으면(rel false) 말하지 않는다. 법률안이 평소 수준이면 평소 수치로 말한다
  const ai = [{id: 'bill', tone: '', v: {level: 'flat', recent3: 4, avgRecent: 1.3, avgBase: 1.2, ratio: 1.1, total: 20}}, {id: 'pop', tone: 'down', v: {diff: -400, pct: -4.4, rel: false, age: '전체'}}];
  const c = policyHeadParts('AI·AX', ai);
  assert.equal(c.length, 1); assert.match(c[0].text, /평소\(월 1\.2건\) 수준/); assert.doesNotMatch(c[0].text, /인구/);
  // 인구 변화가 1% 미만이면 말하지 않는다
  assert.equal(policyHeadParts('청소년', [{id: 'pop', tone: '', v: {diff: -3, pct: -0.4, rel: true, age: '청소년', region: '부천시'}}])[0].calm, true);
  // 같은 입력은 같은 말, 다른 입력은 다른 말
  assert.equal(policyHeadline('청소년', up), policyHeadline('청소년', up)); assert.notEqual(policyHeadline('청소년', up), policyHeadline('AI·AX', ai));
  // 헤드라인 안에 같은 말이 고정되어 있지 않다: 낡은 고정 문장이 없다
  for (const s of [policyHeadline('청소년', up), policyHeadline('청소년', calm), policyHeadline('AI·AX', ai)]) assert.doesNotMatch(s, /입법 관심은|확인이 필요합니다\. 부천시 인구/);
});
