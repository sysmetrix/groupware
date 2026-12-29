// 부천시 누리집 고시·공고와 공모의 대상·분야별 보기, 자료별 수집 상태, 지역 지표(v1.279).
// 공고 제목·본문은 실제 모양을 본떠 지어낸 것이다. 지표·예산은 저장소에 적어 둔 공개 집계표의 앞뒤가 맞는지만 본다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import * as R from '../src/live/policy-model.mjs';

const read = p => fs.readFile(new URL('../' + p, import.meta.url), 'utf8');
const bg = await read('src/live/ext/background.js'), bridge = await read('src/live/ext/bridge.js'), build = await read('scripts/live-build.mjs');
const day = k => new Date(Date.now() + 9 * 3600_000 + k * 86400_000).toISOString().slice(0, 10), d8 = k => day(k).replace(/-/g, '');
function ext(body, calls = []) {
  const ctx = vm.createContext({chrome: {runtime: {onConnect: {addListener() {}}}, tabs: {}, scripting: {}}, setTimeout, clearTimeout, URL, AbortController, atob, fetch: async (url, o) => { calls.push([url, o]); return {ok: true, status: 200, headers: {get: () => null}, text: async () => body}; }});
  vm.runInContext(bg, ctx);
  return async m => JSON.parse(JSON.stringify(await vm.runInContext('polSrcRead', ctx)(m)));
}
const tr = (id, name, from, due, dept = '예시과') => `<tr>\n<td class="pc-dis">1</td><td class="td-lf pc-dis" >예시시 공고 제1호</td><td class="td-lf"><a href="./view?menuid=148002003001&amp;ancmt_mgt_no=${id}&amp;currentpage=1">${name}</a></td><td class="pc-dis">${dept}</td><td> ${from}</td><td class="pc-dis">${due ? from + ' ~ ' + due : ''}</td><td class="pc-dis">9</td></tr>`;
const list = rows => `<script>"<table><tbody><tr>"</script><form id="gosiForm" action="x"><table><tbody>${rows}</tbody></table></form>`;
const doc = (id, body) => `<form id="gosiSiteForm" action="/site/program/gosi/view?menuid=148002003001&amp;ancmt_mgt_no=${id}" method="post"><div class="board-cons">${body}</div></td></tr><tr><th scope="row">첨부파일</th></tr></form>`;

test('확장: 부천시 공고는 고정 주소를 쿠키 없이 읽고, 개인에게 하는 알림과 끝난 공고는 넘기지 않는다', async () => {
  const calls = [], ask = ext(list([tr(5, '예시 &amp; 청소년 지원사업 모집 공고', day(-1), day(9)), tr(4, '홍길동 주민등록 직권조치 공시송달 공고', day(-1), day(9)), tr(3, '예시 기간제근로자 채용 합격자 공고', day(-1), day(9)), tr(8, '외국인근로자 지원사업 수행기관 모집 공고', day(-1), ''), tr(2, '끝난 모집 공고', day(-80), day(-1)), tr(1, '기간이 없는 옛 공고', day(-90), '')].join('')), calls);
  const r = await ask({src: 'city', url: 'https://evil.example/'});
  assert.deepEqual([r.ok, r.total, r.rows[1].id], [true, 2, '8']);
  assert.deepEqual(r.rows.slice(0, 1), [{id: '5', no: '예시시 공고 제1호', name: '예시 & 청소년 지원사업 모집 공고', org: '예시과', date: d8(-1), from: d8(-1), due: d8(9)}]);
  assert.equal(calls[0][0], 'https://www.bucheon.go.kr/site/program/gosi/list?menuid=148002003001&pagesize=700');
  assert.deepEqual([calls[0][1].credentials, calls[0][1].redirect, calls[0][1].method], ['omit', 'error', undefined]);
  for (const bad of ['<html>점검 중</html>', list(''), list('<tr><td>칸이 다름</td></tr>'), list(tr('x', '번호 없음', day(-1), day(2)))]) assert.equal((await ext(bad)({src: 'city'})).error, 'bad-shape', '못 읽은 것을 0건이라고 하지 않는다');
  assert.ok(build.includes("'https://www.bucheon.go.kr/*'")); assert.match(bridge, /data-bwyfgw-city/); assert.match(bridge, /src: 'citydoc', id: m\.doc/);
});

test('확장: 공고 본문은 번호만 받아 읽고 전화번호·이메일을 가린다', async () => {
  const calls = [], r = await ext(doc(77, '1. 신청기간 : 2026. 12. 1. ~ 12. 9.<br>문의 032-000-0000 / a.b@example.go.kr'), calls)({src: 'citydoc', id: '77'});
  assert.equal(calls[0][0], 'https://www.bucheon.go.kr/site/program/gosi/view?menuid=148002003001&ancmt_mgt_no=77');
  assert.equal(r.rows[0].text, '1. 신청기간 : 2026. 12. 1. ~ 12. 9.\n문의 (전화번호) / (이메일)');
  const mask = async t => (await ext(doc(77, t))({src: 'citydoc', id: '77'})).rows[0].text;
  for (const t of ['010 1234 5678', '01012345678', '070–1234–5678', '(032) 000-0000', '문의 625-0000']) assert.doesNotMatch(await mask(t), /\d{4}/, t);
  assert.equal(await mask('접수 2026-12-28 ~ 2027-01-18, 예산 1234-5678'), '접수 2026-12-28 ~ 2027-01-18, 예산 1234-5678', '날짜와 번호는 그대로 둔다');
  const t0 = Date.now(); await ext(doc(77, '<!--'.repeat(100000) + '<'.repeat(100000)))({src: 'citydoc', id: '77'}); await ext(list('<!--'.repeat(100000)))({src: 'city'}); assert.ok(Date.now() - t0 < 3000, '이상한 본문에도 멈추지 않는다');
  assert.equal((await ext('x'.repeat(1500001))({src: 'city'})).error, 'too-big');
  assert.equal((await ext(doc(78, 'x'))({src: 'citydoc', id: '77'})).error, 'bad-shape', '다른 공고의 본문을 붙이지 않는다');
  for (const id of ['', '1 or 1', '../x', undefined]) { const c = []; assert.equal((await ext('', c)({src: 'citydoc', id})).error, 'bad-id'); assert.equal(c.length, 0); }
});

test('공고 종류: 신청할 모집·공모만 공모로 보고, 결과 알림과 위원·통장 모집은 가른다', () => {
  const k = {call: ['2027년 예시기금 지원사업 공모계획 공고', '예시 배움터 추진기관 모집 공고', '예시센터 민간위탁 수탁기관 모집 재공고', '예시 보조금 지원사업 시행 공고', '청소년문화의집 강사파견 사업 운영기관 모집', '피칭데이 참가기업 모집 공고'], seat: ['예시위원회 위원 모집 공고', '예시동 통장 후보자 모집', '고문변호사 공개모집 공고', '초등학생 방과후 프로그램 참여자 모집', '아이돌봄 서비스 신청 가정 모집', '예시도서관 명칭 공모'], law: ['「예시 조례」 일부개정조례안 입법예고 및 의견조회'], etc: ['예시서비스 제공기관 지정 공고', '예시쉼터 운영 위탁 계약 체결 공고', '공모사업 선정결과 공고', '지원사업 마감공고', '보조금 재산 현황 공시']};
  for (const [kind, names] of Object.entries(k)) for (const n of names) assert.equal(R.policyCityKind(n), kind, n);
});

test('공고 본문: 적혀 있는 대상·금액·신청기간만 읽고 없으면 비운다', () => {
  const D = t => R.policyCityDoc(t, '20261223');
  assert.deepEqual(D('1. 공고 및 접수: 2026. 12. 28.(월) ~ 2027. 1. 18.(월) / 22일간\n2. 지원기간: 2027. 3~10월\n3. 지원금액: 총 사업비 7,000만원/ 차등 지원\n4. 지원대상\n- 예시시 비영리 단체\n- 예시 기관'), {who: '예시시 비영리 단체 / 예시 기관', money: '총 사업비 7,000만원/ 차등 지원', from: '20261228', due: '20270118', time: ''});
  assert.deepEqual(D('라. 사업예산 : 18,000,000원\n마. 신청대상 : 관내 예시 기관\n바. 신청기간 : 2026. 12. 23.(수) ~ 2027. 1. 13.(수) 09:00~18:00(토요일・공휴일 제외)'), {who: '관내 예시 기관', money: '18,000,000원', from: '20261223', due: '20270113', time: '18:00'});
  assert.deepEqual([D('○ 공모접수 : 2026. 11. 2. 09:00 ~ 12.31. 18:00 (수시접수)').due, D('신청기간: 12. 23. ~ 1. 13.까지').due, D('접수기한: 2027. 1. 5. 17시까지').time], ['20261231', '20270113', '17:00']);
  assert.equal(D('지원대상 : 관내 단체 (문의 담당 홍길동 010 1234 5678)').who, '관내 단체');
  for (const t of ['접수기간 : 2026. 2. 10.(화) ~ 예산 소진 시까지', '신청기간: 2026. 1. ~상시 신청 가능 / 9:00~18:00', '모집기간: 2026. 9. 3. ~', '사업기간 : 2027년 3월 ~ 12월', '질의접수 : 2026. 9. 4. ~ 9. 8.', '다음과 같이 공고합니다.', '', '3. 신청접수\n○ 공고기간 : 2026. 2. 10.(화) ~ 예산 소진 시까지\n○ 접수기간 : 2026. 2. 10.(화) ~ 예산 소진 시까지']) assert.equal(D(t).due, '', t);
});

const raw = (id, name, o = {}) => ({id: String(id), no: '제' + id + '호', name, org: '예시과', date: '20261223', from: '20261223', due: '20270113', ...o});
const sure = r => R.policyCityMerge(r, {from: r.from, due: r.due}); // 본문에서 신청기간을 확인한 공고
const rows = (...l) => R.policyCityParse({ok: true, rows: l}).rows, T = '20261230';

test('기한: 본문의 신청기간이 먼저이고, 없으면 게재 종료일이라고 밝힌다. 신청이 끝난 공고는 게재 중이어도 뺀다', () => {
  const [a, b, c] = rows(raw(1, '청소년 예시 모집 공고'), raw(2, '청소년 예시 지원사업 공고'), raw(3, '청소년 예시 수탁기관 모집', {due: '20271031'}));
  const g = R.policyGrantScope(R.policyCityGrants([R.policyCityMerge(a, {who: '예시 단체', money: '', from: '20261223', due: '20270110', time: '18:00'}), R.policyCityMerge(b, null), R.policyCityMerge(c, {due: '20261225', from: '20261223'})]), ['청소년'], T, 'youth');
  assert.deepEqual(g.map(r => r.id), ['bc1', 'bc2']);
  assert.match(g[0].sub, /^접수 ~2027-01-10 18:00 · 부천시 예시과 · 대상 예시 단체$/);
  assert.match(g[1].sub, /^게재 ~2027-01-13\(신청 기한은 공고문 확인\)/);
  assert.deepEqual(g.map(r => r.state), ['접수 중', '기한 확인 필요']);
  assert.deepEqual(g.map(r => R.policyGrantDday(r, T)), [11, null], '게재 종료일로 D-일수를 만들지 않는다');
  const soon = R.policyGrantScope(R.policyCityGrants([R.policyCityMerge({...b, due: '20261231'}, null)]), ['청소년'], T, 'youth'), f = R.policyFieldFeed({t8: T, notices: [], grants: soon});
  assert.deepEqual([soon.length, f.due, R.policyFieldSplit(f, soon, T).city[0].when], [1, 0, '기한 확인']);
  assert.equal(R.policyCityMerge(a, {due: '20261201'}).by, 'post', '올리기 전에 끝난 기간은 잘못 읽은 것으로 본다');
});

test('같은 공고가 보조금통합포털에도 있으면 부천시 것 한 줄만, 다른 지역 공모는 뺀다', () => {
  const city = R.policyCityGrants(rows(raw(1, '2027년 부천시 성평등 예시기금 공모 공고')).map(sure));
  const g = R.policyGrantScope([...city, {id: 'p1', name: '성평등 예시기금', org: '부천시', due: '20270113'}, {id: 'p2', name: '성평등 예시기금', org: '예시부', due: '20270113'}], ['성평등'], T, 'women');
  assert.deepEqual(g.map(r => r.id).sort(), ['bc1', 'p2']);
  for (const [n, o, far] of [['2025년 영천시 시설 현대화사업', '예시농협', true], ['콘텐츠 지원', '(재)광주정보문화산업진흥원', true], ['2027 지역전시 유통지원 공모', '예술경영지원센터', false], ['부천시 예시 공모', '예시원', false], ['항만 예시 공모', '부산항만공사', false]]) assert.equal(R.policyGrantFar(n, o), far, n + o);
});

test('공모를 대상·분야별로: 건수는 누르면 나오는 줄 수와 같고, 여러 주제에 드는 공모는 모두 센다', () => {
  const G = [...R.policyCityGrants(rows(raw(1, '학교 밖 배움터 추진기관 모집', {org: '청년청소년과'}), raw(2, '성평등 예시기금 공모', {org: '여성다문화과', due: '20270105'}))), {id: 'a', name: '꿈의 전통예술단 공모', org: '예시진흥원', due: '20270121'}, {id: 'd', name: '디지털 전환 지원 공모', org: '예시부', due: '20270125'}, {id: 'b', name: '유통구조 개선 공모', org: '예시공사', due: ''}, {id: 'c', name: '고용평등상담실 운영 공모', org: '경기도 예시과', due: '20270111'}];
  const scoped = R.policyGrantScope(G, ['청소년'], T, 'youth'), all = R.policyGrantFacets(scoped, 'all', '', T), n = Object.fromEntries(all.groups.flatMap(g => g.items).map(x => [x.id, x.n]));
  assert.deepEqual([n.youth, n.young, n.women, n.family, n.edu, n.culture, n.job, n.disab, n.ai, all.total], [1, 1, 2, 1, 1, 1, 1, 0, 1, 6]);
  for (const t of R.policyTopicAll()) assert.equal(R.policyGrantScope(G, R.policyNeed(t), T, t.id).filter(r => r.tag).length, n[t.id], t.label + ': 메뉴·첫 화면 건수와 목록이 같다');
  for (const [id, k] of Object.entries(n)) assert.equal(R.policyGrantFacets(scoped, id, '', T).rows.length, k, id);
  assert.deepEqual(R.policyGrantFacets(scoped, 'women', '', T).rows.map(r => r.id), ['bc2', 'c'], '마감 순');
  const w = R.policyGrantFacets(scoped, 'women', 'bucheon', T);
  assert.deepEqual([w.rows.length, w.total, w.areas.map(a => a.n)], [1, 2, [2, 1, 1, 0]]);
  assert.equal(scoped.filter(r => r.tag).length, n.youth, '첫 화면·메뉴가 세는 주제 관련 공모와 같다');
});

test('부천시 공고 탭: 담당부서로도 찾고, 동마다 올린 같은 공고는 하나만, 최신순', () => {
  const s = R.policyCityScope(rows(raw(1, '취학아동 명부 열람 안내 공고', {date: '20261101', org: '가동'}), raw(2, '취학아동 명부 열람 공고', {date: '20261102', org: '나동'}), raw(3, '쉼터 예산서 공고', {org: '아동보육과'}), raw(4, '도로 공사 공고')), ['아동']);
  assert.deepEqual(s.map(r => r.id), ['3', '2']); assert.match(s[0].sub, /^알림 · 부천시 아동보육과 · 게재 ~2027-01-13/);
  assert.equal(s[0].url, 'https://www.bucheon.go.kr/site/program/gosi/view?menuid=148002003001&ancmt_mgt_no=3');
});

test('첫 화면 구역: 한 공고는 마감·부천시 공모·새 자료 가운데 한 곳에만 나온다', () => {
  const gr = R.policyGrantScope(R.policyCityGrants(rows(raw(1, '청소년 가 공모', {due: '20270102', date: '20261229'}), raw(2, '청소년 나 공모', {date: '20261229'})).map(sure)), ['청소년'], T, 'youth');
  const f = R.policyFieldFeed({t8: T, prevVisit: '20261229', notices: [], noticePrev: [], grants: gr, rules: [{name: '예시 고시', date: '20261229', url: 'https://www.law.go.kr/a'}]}, 400), s = R.policyFieldSplit(f, gr, T);
  assert.deepEqual([s.due.map(x => x.name), s.city.map(x => x.name), s.cityAll, s.news.map(x => x.name)], [['청소년 가 공모'], ['청소년 나 공모'], 2, ['예시 고시']]);
  assert.equal(R.policyFieldSplit(f, null, T).cityAll, null, '못 받았으면 0건이 아니라 모름');
});

test('수집 상태: 키가 있는 것과 받은 것을 가르고, 일부·이전·실패를 정상이라고 하지 않는다', () => {
  const N = Date.now(), k = (...a) => R.policySrcState(...a).k;
  assert.deepEqual([k({at: N}, '', '', N), k({at: N, capped: true}, '', '', N), k({at: N, notes: ['x']}, '', '', N), k({at: N}, '오류', '', N), k({at: N - 48 * 3600_000}, '', '', N), k(null, '오류', '조회 못 함', N), k(null, '', '연결 필요', N), k(null, '', '받는 중', N)], ['ok', 'part', 'part', 'old', 'old', 'fail', 'off', 'wait']);
});

test('부천 지표·예산: 모두 부천시 값이고 기준 시점·모집단·출처가 있으며 계산이 맞는다', () => {
  assert.equal(R.POLICY_BC_STATS.length, 5);
  for (const x of R.POLICY_BC_STATS) {
    for (const f of ['at', 'prevAt', 'pop', 'src', 'note', 'next']) assert.ok(x[f], x.id + f);
    assert.match(x.url, /^https:\/\/(kosis\.kr|stat\.bucheon\.go\.kr)\//);
    if (x.f) assert.ok(x.unit === '명' ? x.f + x.m === x.val : Math.min(x.f, x.m) <= x.val && x.val <= Math.max(x.f, x.m), x.id);
  }
  assert.deepEqual(R.policyBcStats('women', '20261230').map(x => [x.id, x.diffText]), [['emp', '+0.4%p'], ['lab', '+0.1%p'], ['head', '+0.6%p'], ['fear', '-0.4%p']]);
  assert.deepEqual([R.policyBcStats('women', '20270301')[0].stale, R.policyBcStats('women', '20261230')[0].stale, R.policyBcStats('climate', '20261230')], [true, false, []]);
  const b = R.policyBcBudget('women', '20261230');
  assert.deepEqual([b.sum, b.stage, b.year], [{now: 7667120, was: 7369335}, '본예산', 2027]);
  assert.ok(b.rows.every(r => r.pg > 0)); assert.equal(b.rows.find(r => r.old).diff, null, '이름·범위가 달라진 사업은 증감을 말하지 않는다');
  const y = R.POLICY_BC_YOUTH_FAC; assert.equal(y.types.reduce((a, t) => a + t[1], 0), y.n);
});

test('기한 해석: 연말연시 연도, 다른 일정의 시각, 둘로 나뉜 접수, 더 정확한 항목', () => {
  const D = (t, b) => { const d = R.policyCityDoc(t, b); return [d.from, d.due, d.time]; };
  assert.deepEqual(D('신청기간: 12. 23. ~ 1. 13.', '20270102'), ['20261223', '20270113', '']);
  assert.deepEqual(D('신청마감: 12. 27.까지', '20261230'), ['', '20261227', ''], '이미 지난 마감을 다음 해로 넘기지 않는다');
  assert.deepEqual(D('신청기간: 12. 28. ~ 2027. 1. 9.', '20261228'), ['20261228', '20270109', '']);
  assert.deepEqual(D('접수기간: 12. 1. ~ 12. 7. 17시 / 발표: 12. 10. 14시', '20261201'), ['20261201', '20261207', '17:00']);
  assert.deepEqual(D('접수일정: 1차 12. 1. ~ 12. 7. / 2차 12. 21. ~ 12. 30.', '20261201'), ['', '', ''], '하나로 정할 수 없으면 모른다고 한다');
  assert.deepEqual(D('신청기간: 2027. 1. 4. ~ 1. 8. 9:00~18:00 (12:00~13:00 점심시간 제외)', '20261228'), ['20270104', '20270108', '18:00']);
  assert.deepEqual([['~ 12. 30. 오후 6시', '18:00'], ['~ 12. 30. 오전 10시까지', '10:00'], ['~ 12. 30. 오전 9시 ~ 오후 5시 30분', '17:30'], ['~ 12. 30. 낮 12시', '12:00'], ['~ 12. 30. 오후 1시 ~ 6시', '18:00']].filter(([t, h]) => D('접수기간: 2026. 12. 1. ' + t, '20261201')[2] !== h), []);
  assert.deepEqual(D('공고 및 접수기간: 2026. 12. 1. ~ 12. 31.\n신청기간: 2026. 12. 10. ~ 12. 20.', '20261201'), ['20261210', '20261220', '']);
});

test('공모 합치기: 지난 공고가 새 공모를 지우지 않고, 기한을 확인한 쪽을 남기며, 오늘 시각이 지난 것은 뺀다', () => {
  const C = (due, by = 'doc', name = '2026년 부천시 청소년 예시사업 공모') => ({id: 'bc1', name, org: '부천시 예시과', src: 'city', by, due, from: '20261201', time: ''}), P = (due, name = '2027년 청소년 예시사업') => ({id: 'p', name, org: '부천시', due, from: '20261201', time: '10:00'});
  const ids = (l, now) => R.policyGrantScope(l, ['청소년'], T, 'youth', now).map(r => r.id);
  assert.deepEqual(ids([C('20261229'), P('20270115')]), ['p']);
  assert.deepEqual(ids([C('20270110'), P('20270115')]), ['bc1', 'p'], '연도가 다르면 다른 공모다');
  assert.deepEqual(ids([C('20270120', 'post', '청소년 예시사업 공고'), P('20270115')]), ['p']);
  assert.deepEqual(ids([C('20270115', 'doc', '청소년 예시사업 공고'), P('20270115')]), ['bc1']);
  assert.deepEqual(ids([{...C('20270115', 'doc', '청소년 예시사업 공고'), time: '18:00'}, P('20270115')]).sort(), ['bc1', 'p'], '마감 시각이 다르면 합치지 않는다');
  const who = w => R.policyCityMerge(rows(raw(5, '예시 지원사업 공고'))[0], {who: w}).kind;
  assert.deepEqual([who('주민자치회 및 비영리단체'), who('시민 누구나'), who('관내 비영리단체')], ['call', 'seat', 'call']);
  assert.deepEqual([ids([P(T)], '09:59'), ids([P(T)], '10:00'), ids([P(T)])], [['p'], [], ['p']]);
  // 게재가 먼저 끝난 공고도 본문을 읽어 신청기간으로 판단한다
  const ended = rows(raw(9, '청소년 예시 지원사업 공고', {due: '20261229'}));
  assert.equal(R.policyCityAsk(ended).length, 1);
  assert.deepEqual([ids(R.policyCityGrants([R.policyCityMerge(ended[0], {due: '20270110', from: '20261223'})])), ids(R.policyCityGrants([R.policyCityMerge(ended[0], null)]))], [['bc9'], []]);
  assert.equal(R.policySrcState({at: Date.now(), tips: ['본문 1건을 읽지 못함']}, '', '', Date.now()).k, 'part');
});
