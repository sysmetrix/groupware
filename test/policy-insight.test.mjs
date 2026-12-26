// 분석 모음: 문장·표 계산, 쓰임별 묶음, 지난 자료, 화면 그리기. 자료는 모두 지어낸 것이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as R from '../src/live/policy-model.mjs';

const T = '20261222', L = '가나';
const bill = (id, date, result = '', committee = '예시위원회') => ({id, name: '가나 예시법 ' + id, date, result, committee});
const bills = [bill('1', '20261110'), bill('2', '20261111'), bill('3', '20261005', '수정가결'), bill('4', '20260302', '대안반영폐기', '다른위원회'), bill('5', '20240710', '원안가결')];
const nt = (id, due) => ({id, name: '예고 ' + id, date: due, due, sub: '예시위원회 · 예시인 등 10인 · 의원', url: 'https://pal.assembly.go.kr/' + id});
const base = {label: L, t8: T, bills, trend: R.policyTopicTrend(bills, '202612', true), gov: [{name: 'g', date: '20261221'}, {name: 'h', date: '20261205'}], notices: [nt('1', '20261224'), nt('2', '20270120'), nt('x', '20261201')], mnotices: [nt('m', '20261228')]};

test('분석마다 문장과 표가 있고 숫자가 서로 맞는다', () => {
  const d = R.policyInsights(base);
  assert.equal(d.month.rows.length, 12); assert.equal(d.month.rows.reduce((a, r) => a + r[1], 0), 4);
  assert.match(d.month.say, /최근 12개월 동안 4건이고, 가장 많은 달은 2026년 11월\(2건\)/);
  assert.deepEqual(d.status.rows.map(r => r[1]).reduce((a, b) => a + b), 5); assert.match(d.status.say, /의원 발의 ‘가나’ 법률안 5건은 계류 중 2건\(40%\)/);
  assert.deepEqual(d.committee.rows[0], ['예시위원회', 4, '80%']); assert.deepEqual(d.passed.map(r => r.id), ['3', '5']);
  assert.match(d.gov.say, /4주 동안 2건이고, 이 가운데 최근 1주는 1건/);
  assert.deepEqual(d.due.head, ['남은 날', '국회 입법예고', '부처 입법예고', '합계']);
  assert.deepEqual(d.due.rows, [['3일 안', 1, 0, 1], ['4~7일', 0, 1, 1], ['8~14일', 0, 0, 0], ['15일 이후', 1, 0, 1]]);
  assert.match(d.due.say, /3건\(국회 2 · 부처 1\)이고, 7일 안에 마감되는 것은 2건/); assert.deepEqual(d.dueRows.map(g => g.label), ['3일 안', '4~7일', '15일 이후']);
  for (const x of [d.month, d.status, d.committee, d.gov, d.due]) { assert.ok(x.say.length <= 140, x.say); assert.ok(x.rows.every(r => r.length === x.head.length)); assert.doesNotMatch(JSON.stringify(x), /undefined|NaN|null/); }
});

test('받지 못한 자료는 0건이 아니라 분석을 만들지 않는다', () => {
  const d = R.policyInsights({label: L, t8: T, bills: null, gov: null, notices: null, mnotices: null});
  assert.deepEqual([d.month, d.status, d.gov, d.due, d.compare], [null, null, null, null, null]);
  const z = R.policyInsights({label: L, t8: T, bills: [], gov: [], notices: [], trend: null});
  assert.match(z.month.say, /최근 12개월 동안 없습니다/); assert.equal(z.status, null); assert.match(z.due.say, /국회 입법예고가 없습니다/);
  assert.match(R.policyInsights({...base, capped: true}).month.how, /1,000건/);
});

test('주제 비교 문장: 늘고 준 주제를 세 개까지 적고 메모 한도 안에 든다', () => {
  const m = ['가', '나', '다', '라', '마'].map((label, i) => ({id: label, label: label + ' 예시 주제', trend: {full: true, level: 'up', recent3: 9 - i, avgRecent: 3, avgBase: 1}}));
  const c = R.policyInsights({...base, matrix: m}).compare;
  assert.match(c.say, /5개 주제 .*‘가 예시 주제’\(9건\)입니다\. 늘어난 주제는 ‘가 예시 주제’, ‘나 예시 주제’ 등 5개, 줄어든 주제는 없음/); assert.ok(c.say.length <= 140);
  const long = R.policyInsights({...base, matrix: R.policyTopicAll().map((t, i) => ({id: t.id, label: i ? t.label : '아주 긴 직접 입력 주제 이름 예시입니다', trend: {full: true, level: i % 2 ? 'up' : 'down', recent3: 1000 - i, avgRecent: 3, avgBase: 1}}))}).compare;
  assert.ok(long.say.length <= 140 && !long.say.endsWith('…'), long.say);
});

test('담기: 분석 문장이 메모로 들어가 초안의 동향 자리에 쓰인다', () => {
  const x = R.policyInsights(base).status, r = R.policyBasketAdd([], {t: x.title, s: x.src, d: T, u: '', k: '분석', x: '', m: x.say});
  assert.equal(r.added, true); assert.equal(r.list[0].m, x.say);
  assert.match(R.policyBriefDraft({label: L, basket: r.list, narr: []}).text, /□ 입법·정책 동향\n {2}○ 제22대 국회 의원 발의 ‘가나’ 법률안 5건은/);
});

test('표 복사: 탭으로 나누고 수식으로 읽힐 칸은 막는다', () => {
  assert.equal(R.policyTsv({head: ['가', '나'], rows: [['=1+1', 3], ['줄\n바꿈', '-']]}), "가\t나\n'=1+1\t3\n줄 바꿈\t-");
});

test('쓰임별 찾기: 그 주제에 있는 모든 종류가 꼭 한 번씩 들어 있다', () => {
  for (const id of ['youth', 'young', 'senior', 'housing', 'custom', 'mgmt']) assert.deepEqual(R.policyUses(id).flatMap(u => u.tabs).sort(), R.policyTabsFor(id).filter(t => t !== 'all').sort(), id);
});

test('지난 자료: 끝난 것만 보이고, 발의자 이름은 남기지 않고, 지금 결과를 붙인다', () => {
  const p = R.policyPastMerge([], '청소년', {notice: base.notices, mnotice: base.mnotices, grant: [{id: 'q', name: '예시 공모', due: '20261220', org: '예시원', url: 'https://www.bojo.go.kr/x'}], gov: [{id: 'g1', name: '예시 발표', date: '20261120', sub: '예시부', url: 'javascript:alert(1)'}, {id: 'g9', name: '갓 나온 발표', date: '20261220', sub: '예시부', url: ''}]}, T);
  assert.equal(p.length, 6); assert.doesNotMatch(JSON.stringify(p), /예시인|javascript/);
  assert.equal(R.policyPastMerge(p, '청소년', {notice: base.notices}, T), p, '달라진 것이 없으면 다시 저장하지 않는다');
  const o = {topic: '청소년', t8: T, gov: [{id: 'g2'}], bills: [{id: 'x', result: '원안가결'}]}, rows = R.policyPastRows(p, o);
  assert.deepEqual(rows.map(r => [r.kind, r.id, r.now]), [['지난 공모', 'q', ''], ['국회 입법예고', 'x', '원안가결'], ['정부 발표', 'g1', '']]);
  assert.equal(R.policyPastRows(p, {...o, gov: [{id: 'g1'}]}).length, 2, '아직 목록에 있는 발표는 지난 자료가 아니다');
  assert.equal(R.policyPastRows(p, {...o, t8: '20261215'}).some(r => r.k === 'gov'), false, '30일이 안 된 발표는 목록이 잘렸어도 지난 자료가 아니다');
  assert.equal(R.policyPastRows(p, {...o, topic: '청년'}).length, 0);
  const two = R.policyPastMerge(p, '청년', {notice: [nt('x', '20261201')]}); assert.deepEqual(two.find(r => r.id === 'x').t, ['청소년', '청년']);
  // 정부 발표가 아무리 많아도 지난 예고를 밀어내지 않고, 가득 찬 뒤에도 같은 것을 다시 저장하지 않는다
  const many = {gov: Array.from({length: 500}, (_, i) => ({id: 'G' + i, name: '발표 ' + i, date: '20261205', sub: '예시부'}))}, full = R.policyPastMerge(p, '청소년', many, T);
  assert.deepEqual(R.policyPastRows(full, o).filter(r => r.k !== 'gov').length, 2); assert.ok(full.length < R.POLICY_PAST_MAX); assert.equal(R.policyPastMerge(full, '청소년', many, T), full);
  assert.deepEqual(R.policyPastMerge([{k: 'zz'}, null], 'a', {}), []);
  assert.equal(R.policyPastTable(rows).rows[1][4], '원안가결');
});

// 정책 동향 조각을 모두 이어 붙여 분석 모음의 여섯 칸을 세 관점에서 그려 본다.
const root = new URL('../src/live/wc/', import.meta.url), files = JSON.stringify(JSON.parse(await readFile(new URL('manifest.json', root), 'utf8'))).match(/policy\/[\w-]+\.js/g);
const code = (await Promise.all(files.map(f => readFile(new URL(f, root), 'utf8')))).join('\n');
const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[m]);
function app() {
  const mem = {policyKeys: {assembly: 'abcdefabcdefabcdefabcdefabcdef12'}}, copied = [], put = [];
  let blocked = false;
  const env = {R, S: {view: 'policy'}, HOME_ACTS: {}, esc, ic: () => '', today: () => '2026-12-22', window: {document: {documentElement: {getAttribute: () => null}}, location: {origin: 'x'}}, store: {get: (k, d) => mem[k] ?? d, set: (k, v) => { if (blocked) return false; put.push(k); mem[k] = v; return true; }}, root: {getElementById: () => null, querySelector: () => null}, $: () => null, setTimeout: () => 1, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, renderMain() {}, renderNav() {}, toast: t => copied.push('알림:' + t), copyText: t => copied.push(t), chartTable: () => '', pgh: t => t, logError() {}};
  const api = new Function('env', `with (env) { ${code}\n return {vPolicy, policyState, HOME_ACTS}; }`)(env), p = api.policyState(), at = Date.now();
  for (const n of ['청소년', '출자·출연 기관 운영']) { p.cache['bill:' + n] = {ok: true, full: true, at, sig: 's', total: 5, rows: bills}; p.cache['notice:' + n] = {ok: true, at, sig: 's', rows: base.notices}; p.cache['mnotice:' + n] = {ok: true, at, sig: 's', rows: [{...base.mnotices[0], name: '<img src=x onerror=1>'}]}; }
  p.cache.govall = {ok: true, at, sig: 's', rows: [{id: 'g', name: '청소년 출연 예시 발표', date: '20261220', sub: '예시부', url: ''}]};
  return {...api, p, mem, copied, put, block: () => { blocked = true; }};
}
test('긴 직접 입력 주제와 동점인 달: 숫자가 잘리지 않고 사실대로 말한다', () => {
  const d = R.policyInsights({...base, label: '아주 긴 예시 주제 이름입니다 '.repeat(4).trim(), bills: [bill('1', '20261110'), bill('2', '20261010')]});
  assert.match(d.month.say, /등 2개 달\(각 1건\)/); for (const x of [d.month, d.status, d.committee, d.gov, d.due]) assert.doesNotMatch(x.say, /…$/, x.say);
});
test('저장하지 못하는 동안에도 앞 주제의 지난 자료가 화면에 남는다', () => {
  const a = app(); a.vPolicy(); a.block(); a.p.cache['notice:청년'] = {ok: true, at: 5, sig: 's', rows: [nt('b', '20261201')]}; a.p.topic = 'young'; a.vPolicy();
  a.p.cache['notice:주거'] = {ok: true, at: 6, sig: 's', rows: [nt('c', '20261201')]}; a.p.topic = 'housing'; a.vPolicy();
  assert.deepEqual(['x', 'b', 'c'].map(id => a.p.past.some(r => r.id === id)), [true, true, true]);
});
test('여섯 칸이 세 관점에서 깨지지 않고 그려지고, 공공·경영에는 주제 비교가 없다', () => {
  const a = app();
  for (const role of ['field', 'plan', 'public-management']) for (const v of ['flow', 'stage', 'due', 'cmp', 'use', 'past']) {
    a.p.role = role; a.HOME_ACTS.polAnTab(null, v); const h = a.vPolicy(), at = `${role}/${v}`;
    assert.match(h, /id="pol-insight"/, at); assert.doesNotMatch(h, /undefined|NaN|<img/, at);
    assert.equal(h.includes('data-act="polAnTab" data-v="cmp"'), role !== 'public-management', at);
    if (v === 'stage') assert.match(h, /가결된 법률안[\s\S]*예시법 3/, at); if (v === 'past') assert.match(h, /지난 자료[\s\S]*예고 x/, at);
  }
});
test('쓰임별 찾기의 공모 건수는 주제 낱말이 든 것만 세고, 없으면 숫자를 두지 않는다', () => {
  const a = app(), g = (id, name) => ({id, name, org: '예시원', from: '20261201', due: '20261230', time: '', date: '20261201', url: ''}), btn = () => a.vPolicy().match(/data-v="library\|grant\|">([\s\S]*?)<\/button>/)[1];
  a.HOME_ACTS.polAnTab(null, 'use'); a.p.cache.grantall = {ok: true, at: 1, sig: 's', rows: [g('1', '무관한 공모'), g('2', '다른 공모')]}; assert.equal(btn(), '공모사업');
  a.p.cache.grantall.rows.push(g('3', '청소년 예시 공모')); assert.equal(btn(), '공모사업 <b>1</b>');
});
test('지난 자료는 바뀐 때만 저장하고 다른 탭이 더한 것을 지우지 않으며, 표 복사가 화면과 같은 표를 준다', () => {
  const a = app(), n = () => a.put.filter(k => k === 'policyPast').length;
  a.vPolicy(); a.vPolicy(); assert.equal(n(), 1);
  a.mem.policyPast = [...a.mem.policyPast, {k: 'notice', id: 'other', n: '다른 탭 예고', d: '20261130', u: '', s: '', t: ['청소년']}];
  a.p.cache['notice:청소년'].at++; a.vPolicy(); assert.ok(a.mem.policyPast.some(r => r.id === 'other')); assert.ok(a.p.past.some(r => r.id === 'other'));
  a.HOME_ACTS.polAnCopy(null, 'due'); a.HOME_ACTS.polAnCopy(null, 'past'); a.HOME_ACTS.polAnCopy(null, 'zzz');
  assert.match(a.copied[0], /^남은 날\t국회 입법예고\t부처 입법예고\t합계\n3일 안\t1\t0\t1/); assert.match(a.copied[1], /다른 탭 예고/); assert.equal(a.copied[2], '알림:복사할 표가 없습니다.');
});
