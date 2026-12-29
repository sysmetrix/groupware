// 2026-12-26 정책 동향 자료 정확성 점검에서 재현한 결함의 회귀 시험. 아래 자료는 모두 지어낸 것이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as R from '../src/live/policy-model.mjs';

const T = '20261226';
const code = await readFile(new URL('../src/live/wc/policy/policy.js', import.meta.url), 'utf8');
function screen(names, {t8 = '2026-12-26', cache = {}, over = '', more = {}} = {}) {
  const p = {topic: 'youth', role: 'field', custom: null, region: 'bucheon', cache, err: {}, tried: new Set(), busy: 0};
  const env = {R, S: {policy: p, view: ''}, HOME_ACTS: {}, store: {get: () => null, set: () => true}, today: () => t8, root: {}, $: () => null, window: {}, esc: String, ic: () => '', renderMain: () => {}, ...more};
  return {p, ...new Function('env', `with (env) { ${code}\n ${over}\n return {${names}}; }`)(env)};
}

test('공모는 사업 연도 앞뒤 한 해까지 묻고, 옛 저장본은 다시 받는다', () => {
  const job = screen('polSrcJobs', {t8: '2027-01-01'}).polSrcJobs(R.policyTopic('youth')).find(x => x[0] === 'grantall');
  assert.deepEqual([job[1], job[3].map(x => x.year)], ['g3|2027', [2026, 2027, 2028]]);
});

test('신청 마감: 해를 넘기는 기간은 다음 해, 시작일만 있으면 마감이 아니다', () => {
  for (const [text, due] of [
    ['2026. 12. 1. ~ 1. 31.', '20270131'], ['2026. 12. 1.(화) ~ 1. 31.(일)', '20270131'], ['2026. 12. 1.부터 1. 31.까지', '20270131'], ['2026년 12월~1월까지', '20270131'],
    ['2026.1.1. ~ 예산 소진 시까지', ''], ['2026. 3. 2.부터 상시', ''], ['2026. 3. 2.(월) 09:00 ~ 선착순', ''], ['2026.1.1.~', ''], ['2026년 1월 1일부터 연중', ''],
    ['2026. 1. 15. ~ 11. 30.', '20261130'], ['2026.05.04~2026.05.20', '20260520'], ['2026. 1. 1. ~ 12. 31.(예산 소진 시까지)', '20261231'], ['2026.5.4.~2026.5.20. 10시부터 접수', '20260520'],
    ['2026. 3. 2. ~ 3. 10., 9. 1. ~ 9. 10.', '20260910'], ['2026. 3. 2.부터 5월까지', '20260531'], ['2026.12.31까지', '20261231'], ['2026년 3월~5월까지', '20260531'], ['상시신청', ''], ['', ''],
  ]) assert.equal(R.policyBenefitDue(text), due, text);
});

test('직접 입력: 묶음마다 같은 낱말을 쓸 수 있고, 뺀 낱말을 알려 주며, 다시 넣어도 같다', () => {
  const t = R.policyCustomTopic('청소년 활동, 청소년 보호');
  assert.deepEqual([t.words, t.dropped, R.policyAsk(t)], [['청소년 활동', '청소년 보호'], [], ['청소년']]);
  assert.deepEqual(['청소년활동 진흥 예시법', '청소년 보호 예시법', '아동 보호 예시법'].filter(n => R.policyHit(n, R.policyNeed(t))), ['청소년활동 진흥 예시법', '청소년 보호 예시법']);
  assert.deepEqual(R.policyCustomTopic('가나 다라, 마바 사아 가나, 자차').dropped, ['사아', '자차']);
  const wide = R.policyCustomTopic('청소년 정책, 청소년 복지, 청소년 상담');
  assert.deepEqual([wide.words, wide.dropped], [['청소년 정책', '청소년 복지'], ['청소년 상담']]); // '청소년'만 남겨 넓히지 않는다
  for (const s of ['2026.05.20 09:00~18:00', '2026.5.20(수) 09:00 ~ 18:00', '2026.05.20. 10시~17시', '2026.05.20 09시부터 18시까지']) assert.equal(R.policyBenefitDue(s), '20260520', s); // 하루짜리 기한의 시각은 기간이 아니다
  assert.deepEqual(R.policyCustomTopic('청소년 청소년, 청소년').words, ['청소년']);
  // 저장(쉼표로 다시 합침)·캐시 이름(가운뎃점)·다른 PC 와 맞추기를 거쳐도 그대로
  for (const s of ['청소년 활동, 청소년 보호', '가나 다라, 마바 사아 가나, 자차', '디지털 성범죄, 딥페이크 넷째', '청소년, 청소년 활동 보호, 활동']) {
    const w = R.policyCustomTopic(s).words, sync = R.policySyncNorm({custom: w, at: 5000});
    assert.deepEqual([R.policyCustomTopic(w.join(',')).words, R.policyCustomTopic(R.policyCustomTopic(s).label).words, sync.custom], [w, w, w], s);
    assert.deepEqual([R.policyCustomTopic(w.join(',')).dropped, R.policySyncOverlay(sync, {custom: w, at: 6000}).custom], [[], w], s);
    const made = R.policySyncCompose(sync);
    assert.equal(made.ok, true); assert.ok(made.text.includes(JSON.stringify(w)), s);
  }
  assert.deepEqual(R.policySyncNorm({custom: ['청소년 활동', '보호']}).custom, ['청소년 활동', '보호']); // 예전 판이 저장한 값의 뜻은 그대로
});

test('두 글자 낱말은 띄어쓰기를 넘어 걸리지 않고, 세 글자부터는 띄어쓰기를 무시한다', () => {
  for (const [text, w] of [['참여 성과 공유', '여성'], ['입학 대상 안내', '학대'], ['법인 권한 조정', '인권'], ['의지 역량 강화', '지역'], ['KAIST 예시 사업', 'AI'], ['한국과학기술원 kaist', 'ai']]) assert.equal(R.policyHit(text, [w]), false, text);
  for (const [text, w] of [['경력단절여성 지원', '여성'], ['(여성)일자리', '여성'], ['아동학대 예방', '학대'], ['청 소 년 활동', '청소년'], ['청소년-활동 지원', '청소년활동'], ['생성형AI 활용', 'AI'], ['AI·디지털', 'ai'], ['공공AX 추진', '공공 AX']]) assert.equal(R.policyHit(text, [w]), true, text);
  assert.deepEqual([R.policyHit(null, ['여성']), R.policyHit('여성', ['', '·']), R.policyHit('여성', null)], [false, false, false]);
  // 이름과 설명을 이어 붙일 때도 경계에서 새 낱말이 생기지 않는다
  assert.deepEqual(R.policyGovFilter([{name: '주민 참여', sum: '성과 보고'}], ['여성']), []);
  assert.deepEqual(R.policyBenefitScope([{id: '1', name: '주민 참여', sum: '성과 보고', org: '경기도', orgType: '광역시도'}], ['여성']), []);
  assert.deepEqual(R.policyYouthScope([{id: '1', name: '주민 참여', kw: '성과', sum: '', rank: 1, sub: 'x'}], ['여성']), []);
});

test('정부 발표: 부처 이름과 짧은 영문 낱말이 우연히 든 것은 빼고, 부처 이름을 직접 넣으면 찾는다', () => {
  const rows = [{name: '예시 회의 개최', sub: '성평등가족부'}, {name: '성평등가족부, 예시 회의 개최', sub: '성평등가족부'}, {name: '성평등 예시 정책', sub: '예시부'}], pick = (l, w) => R.policyGovFilter(l, w).map(r => r.name);
  assert.deepEqual(pick(rows, ['성평등']), ['성평등 예시 정책']);
  assert.deepEqual(pick(rows, R.policyNeed(R.policyCustomTopic('성평등가족부'))).length, 2);
  assert.deepEqual(pick([{name: 'KAIST 예시 행사'}, {name: '공공 AI 예시'}], R.policyNeed(R.policyCustomTopic('AI'))), ['공공 AI 예시']);
  const press = R.policyPressParse(['교육'])({ok: true, rows: [{id: '1', name: '교육부, 예시 회의', date: T}, {id: '2', name: '교육부, 진로 교육 예시', date: T}]});
  assert.deepEqual(press.rows.map(r => r.id), ['2']);
});

test('정부 발표 합치기: 제목이 같아도 날짜가 다르면 따로 둔다', () => {
  const a = {id: '1', name: '주간 예시 일정', date: '20261221', org: '가부', sub: '가부'}, m = R.policyGovMerge([], [a, {...a, id: '2', date: '20261214'}, {...a, id: '3', org: '나부', name: '[부처합동] 주간 예시 일정'}]);
  assert.deepEqual(m.map(r => [r.date, /외 1곳/.test(r.sub)]), [['20261221', true], ['20261214', false]]);
});

test('지원 서비스: 일부만 못 받아도 알리고, 다 받으면 알리지 않는다', async () => {
  const xml = '<x>ok</x>', svc = n => ({matchCount: 150, data: [{'서비스ID': 'S' + n, '서비스명': '청소년 예시', '소관기관명': '경기도', '소관기관유형': '광역시도'}]});
  const run = async bad => {
    const s = screen('polBenefitFeed, stub: f => { polFetch = f; }', {more: {R: {...R, policyWelfareParse: () => ({ok: true, total: 0, rows: []})}}});
    s.stub(async url => (bad(url) ? {error: '응답 500'} : {body: /serviceList/.test(url) ? svc(/page=2/.test(url) ? 2 : 1) : xml}));
    return s.polBenefitFeed(R.policyTopic('youth'), 'k');
  };
  assert.deepEqual((await run(() => false)).notes, []);
  const page = await run(u => /serviceList/.test(u) && /page=2/.test(u)); assert.deepEqual([page.ok, page.notes, page.rows.length], [true, ['정부24 공공서비스: 일부를 받지 못했습니다'], 1]);
  assert.deepEqual((await run(u => /NationalWelfare/.test(u))).notes, ['복지로 복지서비스: 일부를 받지 못했습니다']);
  assert.deepEqual((await run(u => /B554287/.test(u))).notes, ['복지로 복지서비스: 응답 500']);
});

test('모아보기: 입법예고는 마감일이 아니라 시작일로 놓고, 건수를 말없이 자르지 않는다', () => {
  const o = {t8: T, notice: [{id: 'n', name: '국회 예고', date: '20270105', due: '20270105'}], mnotice: [{id: 'm', name: '부처 예고', date: '20270110', due: '20270110', from: '20261210'}], law: [{name: '예시법', date: '20261220'}, {name: '옛 예시법', date: '20261201'}]};
  const f = R.policyAllFeed(o);
  assert.deepEqual(f.map(x => [x.name, x.date, x.due]), [['예시법', '20261220', undefined], ['부처 예고', '20261210', '20270110'], ['옛 예시법', '20261201', undefined], ['국회 예고', '', '20270105']]);
  assert.equal(f[3].sub, '의견 제출 ~2027-01-05');
  assert.equal(R.policyAllFeed({bills: {rows: Array.from({length: 1200}, (_, i) => ({id: 'b' + i, name: '법안 ' + i, date: '20261201'}))}}).length, 1200);
});

test('지난 공모를 담으면 날짜가 접수 마감일로 적히고, 다른 자료의 날짜는 그대로이다', () => {
  const past = R.policyPastMerge([], '청소년', {grant: [{id: 'g', name: '청소년 예시 공모', org: '예시부', due: '20261220', date: '20261201', url: ''}]}, '20261219'), r = R.policyPastRows(past, {topic: '청소년', t8: T})[0];
  const list = R.policyBasketAdd([], {t: r.name, d: r.date, k: r.kind}).list;
  assert.deepEqual([r.kind, list[0].g, R.policyBasketDate(list[0])], ['지난 공모', 'support', '접수 ~2026-12-20']);
  assert.match(R.policyBasketText(list), /\(접수 ~2026-12-20\)/); assert.match(R.policyBriefDraft({label: '청소년', basket: list}).text, /접수 ~2026-12-20/);
  assert.equal(R.policyBasketDate({k: '공모사업', d: '20261201'}), '2026-12-01');
});

test('인구 표: 바로 전 달과 견줄 때만 전 달이라고 한다', () => {
  const m = yms => Object.fromEntries(yms.map((y, i) => [y, {total: 100 + i, youth: 10, young: 5}])), rows = (yms, u) => R.policyPopTable(R.policyPopSeries(m(yms), u, 'total'), u, m(yms), 'total');
  const two = rows(['202609', '202611', '202701'], 'm'), one = rows(['202611', '202612', '202701'], 'm');
  assert.deepEqual([R.policyPopStep(two, 'm'), R.policyPopStep(one, 'm'), R.policyPopStep(rows(['202412', '202512', '202611'], 'y'), 'y'), R.policyPopStep(rows(['202312', '202512'], 'y'), 'y'), R.policyPopStep([], 'm')], ['앞 시점', '전 달', '전년', '앞 시점', '전 달']);
  assert.match(R.policyPopTsv(two, 'm', '전체'), /^기간\t전체 인구\(명\)\t앞 시점 대비 증감\t앞 시점 대비 증감률\(%\)\t전년 같은 달/);
});

test('인구 문장: 변화가 0이면 그대로라고 하고, 실제로 견준 달을 적는다', () => {
  const say = pc => [R.policyNarrative({t8: T, popChange: pc, popRelevant: true}).find(x => x.id === 'pop'), R.policyKpis({t8: T, popChange: pc}).find(x => x.id === 'pop')];
  const [n0, k0] = say({from: '202511', to: '202611', b: 5000, diff: 0, pct: 0}), [n1, k1] = say({from: '202509', to: '202611', b: 5100, diff: 100, pct: 2});
  assert.match(n0.text, /5,000명으로, 2025년 11월과 같이 그대로입니다\.$/);
  assert.deepEqual([k0.badge, k0.tone, k0.sub], ['그대로', '', '0명 (0.0%) · 2025년 11월보다']);
  assert.match(n1.text, /2025년 9월보다 100명\(2\.0%\) 늘었습니다/);
  assert.deepEqual([k1.badge, k1.tone, k1.sub], ['증가', 'up', '+100명 (+2.0%) · 2025년 9월보다']);
  assert.match(R.policyHeadParts('청소년', [n1])[0].text, /2025년 9월보다 2\.0% 늘었습니다/);
  assert.equal(R.policyFieldPop([], {from: '202509', b: 5100, pct: 2}).change, '2025년 9월보다 +2.0%');
  assert.equal(R.policyFieldPop([], {from: '202509', b: 5000, pct: 0}).change, '2025년 9월과 비슷함');
});

test('경영 비교: 비슷할 때의 조사가 맞는다', () => {
  const v = d => R.policyPmNarr({selfMem: {total: 10}, selfShare: 0.4 + d, peerShareMedian: 0.4, peerShareN: 5}).find(x => x.id === 'pm-fixed').text;
  assert.match(v(0), /중앙값 40%와 비슷합니다/); assert.match(v(0.1), /40%보다 높습니다/); assert.match(v(-0.1), /40%보다 낮습니다/);
});

const nt = (id, due) => ({id, name: '예시 예고 ' + id, date: due, due, url: ''}), gr = (id, due, o = {}) => ({id, name: '청소년 예시 공모 ' + id, date: '20261215', from: '20261215', due, tag: '주제', sub: '접수 ~' + due, url: '', ...o});
const ALL = {t8: T, prevVisit: '20261224', notices: [], mnotices: [], council: [], city: [], grants: [], noticePrev: [], bills: [], petitions: [], reports: [], gov: [], laws: [], ordins: [], rules: [], expcs: []};
const lead = o => { const f = R.policyFieldFeed({...ALL, ...o}); return [R.policyFieldLead(f).text, f]; };

test('오늘 챙길 것: 7일 안에 끝나는 주제 공모를 마감 순으로 함께 넣고 사실대로 센다', () => {
  const [text, f] = lead({notices: [nt('a', '20261228'), nt('b', '20270101')], noticePrev: ['a', 'b'], grants: [gr('1', '20261227'), gr('2', '20261228'), gr('3', '20270103'), gr('4', '20261227', {tag: ''}), gr('5', ''), gr('6', '20261225')]});
  assert.equal(text, '7일 안에 마감되는 입법예고 2건, 공모 2건(가장 빠른 것은 내일)이 있고, 새 자료는 없습니다');
  assert.deepEqual(f.items.map(x => [x.when, x.kind, x.hot]), [['D-1', '공모사업', true], ['D-2', '국회 입법예고', true], ['D-2', '공모사업', true], ['D-6', '국회 입법예고', false]]);
  assert.deepEqual([f.due, f.nearN, f.dueSay, f.more], [4, 1, '입법예고 2건, 공모 2건', []]);
  assert.deepEqual([f.items[0].date, f.items[0].sub], ['20261215', '접수 ~20261227']); // 근거에 담을 날짜는 마감일이 아니다
  assert.equal(lead({notices: [nt('a', '20261228')], noticePrev: ['a'], grants: [gr('2', '20261228')], rules: [{name: '예시 고시', date: '20261225', url: ''}]})[0], '7일 안에 마감되는 입법예고 1건, 공모 1건(가장 빠른 것은 2일 뒤), 새 자료 1건이 있습니다');
  // 새로 나온 공모가 마감 줄에 있으면 새 자료에서 뺀다
  const [t2, g] = lead({grants: [gr('n', '20261230', {from: '20261225', date: '20261225'})]});
  assert.deepEqual([t2, g.items.length, g.news], ['7일 안에 마감되는 공모 1건(가장 빠른 것은 4일 뒤)이 있고, 그 밖의 새 자료는 없습니다', 1, 0]);
});

test('오늘 챙길 것: 입법예고를 못 받아도 가까운 공모는 말하고, 다 싣지 못하면 공모 전체 단추를 둔다', () => {
  const f = R.policyFieldFeed({t8: T, prevVisit: '20261224', grants: [gr('1', '20261226')]}), l = R.policyFieldLead(f, '조회 못 함', {m: '조회 못 함'});
  assert.equal(l.text, '7일 안에 마감되는 공모 1건(가장 빠른 것은 오늘)이 있습니다'); assert.match(l.notes.join(' '), /국회 입법예고는 조회하지 못해 세지 않았습니다/);
  assert.equal(R.policyFieldFeed({t8: T, grants: [gr('9', '20270120')]}).due, null, '가까운 공모가 없으면 입법예고를 모른다는 사실이 남는다');
  const many = Array.from({length: 8}, (_, i) => gr('m' + i, '20261230'));
  assert.deepEqual(lead({grants: [...many, gr('x', '', {tag: ''})]})[1].more, [['grant', '공모사업', 9]]);
});

test('왼쪽 메뉴 숫자와 설명이 첫 화면 건수와 같다', () => {
  const raw = [{id: '1', name: '청소년 예시 공모', org: '예시부', from: '20261201', due: '20261229', date: '20261201', url: ''}, {id: '2', name: '무관한 공모', org: '예시부', due: '20261227', date: '20261201', url: ''}];
  const s = screen('policyNavCount, polFeedCache', {cache: {'notice:청소년': {rows: [nt('a', '20261228'), nt('z', '20270201')]}, 'mnotice:청소년': {rows: [nt('b', '20270102')]}, 'mnotice:청년': {rows: [nt('c', '20261227')]}, grantall: {rows: raw}}});
  const rows = k => s.polFeedCache(k, R.policyTopic('youth')).rows, f = R.policyFieldFeed({...ALL, notices: rows('notice'), mnotices: rows('mnotice'), grants: rows('grant')}), n = s.policyNavCount();
  assert.deepEqual([n.n, n.n, n.tip], [f.due, 3, "'청소년' 주제에서 7일 안에 마감되는 입법예고 2건, 공모 1건 (가장 빠른 것 D-2)"]);
  assert.equal(screen('policyNavCount').policyNavCount(), null);
});
