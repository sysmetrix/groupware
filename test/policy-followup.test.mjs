import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as R from '../src/live/policy-model.mjs';

// 2026-12-22 정책 동향 검토에서 남긴 항목의 회귀 시험. 아래 자료는 모두 지어낸 것이다.
const src = f => readFile(new URL('../src/live/wc/policy/' + f, import.meta.url), 'utf8');
const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[m]);

test('정부 발표는 4주 10건 이상이고 1.5배 이상 차이 날 때만 늘었다·줄었다고 한다', () => {
  assert.deepEqual([[2, 3], [0, 2], [3, 1], [0, 0], [5, 5], [13, 9], [6, 4], [4, 6], [10, 0]].map(([a, b]) => R.policyGovShift(a, b)), [0, 0, 0, 0, 0, 0, 1, -1, 1]);
  const gov = (a, b) => [...Array(a).fill({date: '20261220'}), ...Array(b).fill({date: '20261201'})], o = g => ({label: '청소년', t8: '20261222', gov: g});
  const few = R.policyNarrative(o(gov(2, 3)))[0].text, many = R.policyNarrative(o(gov(3, 9)))[0].text;
  assert.match(few, /최근 2주 2건, 그 앞 2주 3건입니다\.$/); assert.match(many, /뚜렷하게 줄었습니다\(기준: 4주 10건 이상이고 1\.5배 이상 차이\)/);
  assert.equal(R.policyKpis({t8: '20261222', gov: gov(3, 9)})[0].badge, '줄어듦');
});

test('첫 문장은 월평균끼리 견주고, 못 받은 법률안을 변화 없음이라고 하지 않는다', () => {
  const say = v => R.policyHeadParts('주거', [{id: 'bill', v}])[0].text;
  assert.equal(say({level: 'flat', recent3: 55, avgRecent: 18.33, avgBase: 15.4, ratio: 1.19}), '법률안은 최근 3개월 월평균 18.3건으로 앞선 9개월(월 15.4건)과 뚜렷한 차이가 없습니다');
  assert.equal(say({level: 'up', recent3: 6, avgRecent: 2, avgBase: 0, ratio: Infinity}), '법률안이 앞선 9개월에는 없다가 최근 3개월에 6건 나왔습니다');
  assert.equal(say({level: 'flat', recent3: 0, avgRecent: 0, avgBase: 0, ratio: null}), '법률안은 지난달까지 1년 동안 나오지 않았습니다');
  const none = R.policyHeadParts('주거', [{id: 'gov', v: {recent: 1, before: 1}}]);
  assert.match(none[0].text, /아직 말할 수 없습니다/); assert.doesNotMatch(none[0].text, /변화는 없습니다/);
});

test('공공·경영에서 정부출연연구기관·지자체출연 연구원 자료를 뺀다', () => {
  const names = ['지방자치단체 출자ㆍ출연 기관의 운영에 관한 법률', '과학기술분야 정부출연연구기관 등의 설립ㆍ운영 및 육성에 관한 법률', '지방자치단체출연 연구원의 설립 및 운영에 관한 법률', '예시시 출자·출연 기관의 운영에 관한 조례', '정부 출연 연구 예시'];
  assert.deepEqual(R.policyMgmtRows(names.map(name => ({name}))).map(r => names.indexOf(r.name)), [0, 3]);
  assert.deepEqual(R.policyMgmtRows(null), []);
});

async function loader() {
  const code = await src('policy.js'), p = {topic: 'youth', role: 'plan', region: 'bucheon', cache: {}, err: {}, tried: new Set(), busy: 0, custom: null}, asked = [];
  const env = {R, S: {policy: p, view: ''}, HOME_ACTS: {}, store: {get: k => (k === 'policyKeys' ? {dataGo: 'k'.repeat(64), assembly: 'a'.repeat(32)} : null), set: () => true}, today: () => '2026-12-22', root: {}, $: () => null, window: {}, esc, ic: () => '', renderMain: () => {}, setInterval: () => 0, clearInterval: () => {}, asked, hook: () => {}};
  const api = new Function('env', `with (env) { ${code}
    const none = async () => ({ok: true, total: 0, rows: []});
    polAsmFeed = polGovAll = polBenefitFeed = polRuleFeed = polPopLoad = none;
    polBillsWord = async w => { asked.push(w); hook(w); return {ok: true, total: 2, rows: [{id: 'a' + w, name: '정부출연연구기관 예시법', date: '20261201'}, {id: 'b' + w, name: '예시 출자·출연법', date: '20261202'}]}; };
    polLawWord = none;
    return {policyLoad, polTrySig, polProgInner}; }`)(env);
  return {p, env, api, asked};
}

test('받는 중에 주제를 바꾸면 남은 것은 두고 새 주제를 받을 수 있게 한다', async () => {
  const {p, env, api, asked} = await loader(), first = api.polTrySig();
  let label = '';
  env.hook = () => { if (p.topic === 'youth') { p.topic = 'housing'; label = api.polProgInner(p, true); } };
  await api.policyLoad(false);
  assert.equal(p.busy, 0);
  assert.ok(!p.tried.has(first), '끝까지 받지 않은 주제는 다시 고르면 이어서 받는다');
  assert.ok(!p.tried.has(api.polTrySig()), '바꾼 주제는 아직 받지 않은 것으로 남는다');
  assert.ok(asked.length < 12, '남은 묶음을 시작하지 않는다: ' + asked.length);
  assert.match(label, /청소년&#39;에서 받던 것을 마치고 &#39;주거&#39; 자료를 받습니다/);
  env.hook = () => {};
  await api.policyLoad(false);
  assert.ok(p.cache['bill:주거'] && p.tried.has(api.polTrySig()));
});

test('공공·경영 자료는 받은 뒤 걸러 저장하고 건수도 맞춘다. 다른 주제는 거르지 않는다', async () => {
  const {p, api} = await loader();
  p.role = 'public-management';
  await api.policyLoad(false);
  const m = p.cache['bill:' + R.POLICY_TOPIC_MGMT.label], y = p.cache['bill:청소년'];
  assert.ok(m.rows.length && m.rows.every(r => !/정부출연/.test(r.name))); assert.equal(m.total, m.rows.length);
  assert.ok(y.rows.some(r => /정부출연/.test(r.name)));
});
