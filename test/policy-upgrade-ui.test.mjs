import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as R from '../src/live/policy-model.mjs';

// 아래 자료는 모두 지어낸 것이다. 조각을 그대로 이어 붙이고 바깥 도우미만 흉내 낸다.
const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[m]);
const read = f => readFile(new URL('../src/live/' + f, import.meta.url), 'utf8');
const seg = (await read('wc/core/shell.js')).match(/ {2}const segBar = .*\n/)[0];
async function screen(custom = null) {
  const code = seg + (await Promise.all(['policy', 'modes', 'board', 'dash', 'insight', 'connect', 'actions'].map(f => read(`wc/policy/${f}.js`)))).join('\n');
  const p = {topic: 'youth', role: 'field', region: 'bucheon', mode: 'library', tab: 'grant', custom, basket: [], cache: {}, err: {}, tried: new Set(), snap: null, past: [], prev: '20261220', busy: 0, gt: {}, q: '', mon: '', st: '', more: 20, rf: []};
  const db = {policyKeys: {dataGo: 'A'.repeat(40), assembly: 'B'.repeat(32)}}, acts = {}, said = [], env = {
    HOME_ACTS: acts, R, S: {policy: p, view: 'policy'}, esc, ic: n => `<i>${n}</i>`, renderMain: () => {}, toast: m => said.push(m), setTimeout: () => 0, today: () => '2026-12-22', window: {},
    store: {get: (k, d) => (k in db ? JSON.parse(JSON.stringify(db[k])) : d), set: (k, v) => { db[k] = JSON.parse(JSON.stringify(v)); return true; }}, typed: '',
    root: {getElementById: () => null, querySelector: () => null, querySelectorAll: () => []}, $: q => (q === '#polCustom' ? {value: env.typed, focus: () => {}} : null),
    policyLocalChange: x => { db.sync = x; }, polPopSeriesFor: () => null, chartTable: () => '', polFacLinks: () => ''};
  const api = new Function('env', `with (env) { ${code}\n return {polPickHtml, polFailBox, polFoundMode, polFeedList, polFeedLi, polAllView, polReportMode, polSourceHtml, polConn, polNew, polAnRow, polLibraryMode, polViewSave}; }`)(env);
  const ctx = (o = {}) => { const topic = R.policyTopic(p.topic, p.custom); return {p, keys: {dataGo: 'x', assembly: 'x'}, topic, t8: '20261222', ym: '202612', demo: false, noKey: false, youth: p.topic === 'youth', region: {id: 'bucheon', label: '부천시'}, rows: () => null, bill: null, law: null, ord: null, fview: null, narr: [], ...o}; };
  return {p, db, env, acts, api, ctx, said};
}
const pin = (acts, d) => acts.polPin({dataset: d, classList: {toggle: () => {}}, setAttribute: () => {}});
const grants = names => ({at: 1, rows: names.map((name, i) => ({id: 'g' + i, name, org: '예시원', from: '20261201', due: '20261230', time: '18:00', date: '20261201', url: ''}))});

test('주제 줄: 최근 고른 분야와 직접 입력 주제가 접힌 줄에 늘 보이고 단추 이름은 바뀌지 않는다', async () => {
  const {p, api, acts} = await screen(R.policyCustomTopic('디지털 성범죄')), first = () => api.polPickHtml(p).split('id="polPickBtn"');
  p.topic = 'job'; p.rf = ['job', 'edu', '없는것'];
  let [chips, rest] = first();
  assert.deepEqual([...chips.matchAll(/data-act="polTopic" data-v="(\w+)"/g)].map(m => m[1]), ['youth', 'young', 'child', 'women', 'family', 'disab', 'senior', 'edu', 'job', 'custom']);
  assert.match(chips, /class="chip pol-chip on" aria-pressed="true" data-act="polTopic" data-v="job"[^>]*><i>check<\/i>/);
  assert.match(rest, /^[^>]*>분야·직접 입력</); assert.doesNotMatch(rest, /polCustomClear/);
  p.topic = 'custom'; acts.polCustomClear(); [chips] = first();
  assert.equal(p.topic, 'youth'); assert.doesNotMatch(chips, /data-v="custom"/);
});

test('주제를 바꾸면 찾던 낱말과 공모 범위가 풀리고, 넘친 낱말은 알린다', async () => {
  const {p, env, acts, db, said, api} = await screen(R.policyCustomTopic('예시낱말')), dirty = () => Object.assign(p, {q: '낱말', mon: '202611', st: '가결', gs: 'all', ga: 'bucheon'}), clean = () => assert.deepEqual([p.q, p.mon, p.st, p.gs, p.ga], ['', '', '', '', '']);
  dirty(); acts.polTopic(null, 'edu'); clean();
  dirty(); acts.polCustomClear(); assert.equal(p.q, '낱말'); // 보고 있지 않은 직접 입력 주제를 지울 때는 그대로 둔다
  env.R = {...R, policyCustomTopic: t => ({...R.policyCustomTopic(t), dropped: ['넷째']})}; env.typed = '하나 둘째 셋째'; acts.polCustomApply(); clean();
  assert.equal('dropped' in p.custom, false); assert.deepEqual(db.sync, {custom: p.custom.words}); assert.match(said.at(-1), /'넷째'은\(는\) 빼고/);
  dirty(); acts.polCustomClear(); clean();
  p.rf = ['edu']; api.polViewSave(); assert.deepEqual(db.policyView.rf, ['edu']);
});

test('공모사업: 고른 주제의 공모만 보이고, 없으면 다른 공모로 채우지 않고 전체 단추를 둔다', async () => {
  const {p, api, acts} = await screen(), list = () => api.polFeedList('grant', R.policyTopic(p.topic)), has = (h, s) => assert.deepEqual([/예시 유통 공모/.test(h), /청소년 예시 공모/.test(h)], s);
  p.cache.grantall = grants(['예시 유통 공모', '청소년 예시 공모']);
  has(list(), [false, true]); acts.polGrant(null, 'all'); has(list(), [true, true]); acts.polGrant(null, 'tag'); has(list(), [false, true]);
  p.gs = ''; p.cache.grantall = grants(['예시 유통 공모']); has(list(), [false, false]);
  assert.match(list(), /&#39;청소년&#39;에 해당하는 공모가 지금 없습니다[\s\S]*data-act="polGrant" data-v="all">전체 공모 1건 보기/);
  // 위 주제를 바꾸지 않고 공모만 다른 주제로 본다
  p.cache.grantall = grants(['예시 여성 공모', '청소년 예시 공모']); acts.polGrant(null, 'women'); assert.deepEqual([p.topic, p.gs, /예시 여성 공모/.test(list()), /청소년 예시 공모/.test(list())], ['youth', 'women', true, false]);
  acts.polGrantArea(null, 'bucheon'); assert.match(list(), /&#39;여성·양성평등&#39;에 해당하는 공모가 지금 없습니다/); acts.polGrantArea(null, '없는곳'); assert.equal(p.ga, '');
});

test('받기 실패: 신청·인증키 문제에만 그 자료의 [연결 확인]을 더하고, 키를 바꿀 때도 신청 링크를 보인다', async () => {
  const {p, api, ctx} = await screen(), box = () => api.polFailBox(ctx());
  p.err = {'law:청소년': '응답이 없습니다.'}; assert.doesNotMatch(box(), /polConnOpen/);
  p.err = {'law:청소년': '이 자료의 활용신청이 필요합니다'}; assert.match(box(), /data-act="polConnOpen" data-v="dataGo">연결 확인[\s\S]*다시 받기/);
  p.err = {'notice:청소년': '인증키가 맞지 않습니다.'}; assert.match(box(), /data-v="assembly">연결 확인/);
  api.polConn().edit = 'dataGo';
  assert.match(api.polSourceHtml({id: 'dataGo', name: '공공데이터포털', need: '필수', gives: '', icon: 'doc', steps: [{t: '신청', links: [['https://www.data.go.kr/', '신청 열기']]}]}), /href="https:\/\/www\.data\.go\.kr\/"/);
});

test('시설·지원 카드: 못 받은 것은 받는 중이라고 하지 않는다', async () => {
  const {p, api, ctx} = await screen(); p.busy = 1; p.err = {facility: '오류', cert: '활용신청이 필요합니다'};
  const h = api.polFoundMode(ctx()), card = n => h.split(`pol-k">${n}<`)[1].split('</div></div>')[0];
  assert.match(card('청소년수련시설'), /조회 못 함/); assert.match(card('인증 프로그램'), /활용신청이 필요합니다/); assert.match(card('관련 지원 서비스'), /spin[\s\S]*받는 중/);
  p.busy = 0; assert.match(api.polFoundMode(ctx()), /아직 받지 않음/);
});

test('근거: 공모의 접수 마감이 초안에 남고, 다른 주제에서 담은 것만 주제 배지가 붙는다', async () => {
  const {p, api, ctx, acts, db} = await screen(), x = h => (/data-x="([^"]*)"/.exec(h) || [])[1], d = h => (/data-d="([^"]*)"/.exec(h) || [])[1];
  const li = api.polFeedLi({name: '예시 공모', due: '20261230', time: '18:00', date: '20261201', sub: ''}, 'grant', '20261222');
  assert.equal(x(li), '접수 ~2026-12-30 18:00');
  const past = api.polAnRow('~2026-12-01', false, '공모사업', {name: '지난 공모', date: '20261201', url: ''}, '', 'grant');
  assert.deepEqual([d(past), x(past)], ['', '접수 ~2026-12-01']);
  p.basket = [{t: '옛 자료', s: '', d: '', u: '', k: '법령', x: '', m: '', g: 'law'}]; // 주제를 적지 않던 때 담은 것
  p.topic = 'women'; pin(acts, {k: '공모사업', s: '보조금통합포털', t: '예시 공모', d: '20261201', u: '', x: x(li)});
  assert.doesNotMatch(api.polReportMode(ctx()), /다른 주제에서/);
  p.topic = 'youth'; const h = api.polReportMode(ctx());
  assert.deepEqual([...h.matchAll(/다른 주제에서 담은 자료입니다">([^<]+) 주제</g)].map(m => m[1]), [R.policyTopic('women').label]); assert.match(h, /접수 ~2026-12-30 18:00/);
  assert.match(h.split('id="polInsight"')[0], /data-act="polCopy">초안 복사/);
  pin(acts, {t: '예시 공모', d: '20261201'}); pin(acts, {t: '새 자료', k: '법령', d: ''});
  assert.deepEqual(db.policyBasketTopic, {'새 자료|': '청소년'}); // 뺀 자료의 이름표는 남기지 않는다
});

test("전체 최신: 날짜가 없는 입법예고는 남은 날을 보이고 마감일로 담는다. '새' 표시는 지난 방문일 자료부터", async () => {
  const {p, env, api} = await screen(); p.tab = 'all';
  env.R = {...R, policyAllFeed: () => [{tab: 'notice', label: '국회 입법예고', name: '예시 예고', date: '', due: '20261225', sub: '의견 제출 ~2026-12-25', url: ''}, {tab: 'mnotice', label: '부처 입법예고', name: '예시 둘', date: '', due: '20261222', sub: '', url: ''}]};
  const h = api.polAllView(); assert.match(h, /pol-d">D-3<[\s\S]*data-d="20261225"/); assert.match(h, /pol-d">오늘 마감</);
  assert.deepEqual(['20261219', '20261220', '20261221'].map(date => api.polNew({date}, 'law')), [false, true, true]);
});

test('담기 단추는 분석 카드 안에서 제자리에 놓인다', async () => {
  const css = await read('wc.css'), rule = css.split('\n').find(l => l.includes('.wc .acts .pol-pin'));
  assert.match(rule, /\{position:static;transform:none\}/);
});
