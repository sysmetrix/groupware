import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as R from '../src/live/policy-model.mjs';

// 2026-12-22 실제 화면에서 '디지털 성범죄'를 넣으면 '디지털 헬스케어법안'까지 나오던 것의 회귀 시험. 아래 자료는 모두 지어낸 것이다.
const NAMES = ['디지털 헬스케어 예시법', '디지털성범죄 예방 예시법', '성범죄 디지털 증거 예시법', '성범죄 예시법', '딥페이크 예시법'];
const pick = (text, names = NAMES) => { const need = R.policyNeed(R.policyCustomTopic(text)); return names.filter(n => R.policyHit(n, need)).map(n => names.indexOf(n)); };

test('띄어 쓴 낱말은 모두 든 것만, 쉼표로 나누면 하나라도 든 것을 찾는다', () => {
  assert.deepEqual(pick('디지털 성범죄'), [1, 2]); // 붙여 썼거나 떨어져 있어도 찾는다
  assert.deepEqual(pick('디지털, 성범죄'), [0, 1, 2, 3]);
  assert.deepEqual(pick('디지털 성범죄, 딥페이크'), [1, 2, 4]);
  assert.deepEqual(pick('딥페이크'), [4]);
  const t = R.policyCustomTopic('디지털 성범죄, 딥페이크 넷째');
  assert.deepEqual([t.words, t.label], [['디지털 성범죄', '딥페이크'], '디지털 성범죄·딥페이크']); // 낱말은 모두 합해 3개
  assert.deepEqual(R.policyCustomTopic(t.label).words, t.words); // 캐시 이름(label)에서 그대로 되읽는다
  assert.deepEqual(R.policyAsk(t), ['성범죄', '딥페이크']);
  assert.deepEqual([R.policyCustomTopic(' ,· 가 '), R.policyCustomTopic('')], [null, null]);
});

test('정해 둔 주제의 찾기는 그대로이다(띄어 쓴 낱말은 한 덩어리)', () => {
  const ai = R.policyTopic('ai');
  assert.deepEqual([R.policyAsk(ai), R.policyNeed(ai)], [ai.words, ai.words]);
  assert.deepEqual(R.policyGovFilter([{name: '공공AX 추진'}, {name: '공공기관 tax 개편'}], ai.news).map(r => r.name), ['공공AX 추진']);
  assert.equal(R.policyGovFilter([{name: 'a'}], []).length, 1);
});

test('정부 발표·온통청년·지원 서비스·의회·공모도 같은 규칙으로 거른다', () => {
  const need = R.policyNeed(R.policyCustomTopic('청년 주거')), rows = [{name: '청년 월세', sum: '주거비 예시'}, {name: '청년 예시'}, {name: '주거 예시'}];
  assert.deepEqual(R.policyGovFilter(rows, need).map(r => r.name), ['청년 월세']);
  assert.deepEqual(R.policyBenefitScope(rows.map((r, i) => ({...r, id: 'b' + i, org: '경기도', orgType: '광역시도'})), need).map(r => r.name), ['청년 월세']);
  assert.deepEqual(R.policyYouthScope(rows.map((r, i) => ({sum: '', kw: '', ...r, id: 'y' + i, rank: 1, sub: 'x'})), need).map(r => r.name), ['청년 월세']);
  assert.deepEqual(R.policyCouncilScope([{th: '10', no: '1', name: '예시시 청년 주거 조례안', date: '20261201'}, {th: '10', no: '2', name: '예시시 청년 조례안', date: '20261201'}], need).map(r => r.id), ['10-1']);
  assert.deepEqual(R.policyGrantScope([{id: '1', name: '청년 공모', org: 'a'}, {id: '2', name: '청년 주거 공모', org: 'a'}], need, '20261222').map(r => r.tag), ['주제', '']);
});

test('다른 PC와 맞춘 값: 묶음을 지키고, 예전에 저장한 낱말 목록의 뜻은 바뀌지 않는다', () => {
  assert.deepEqual(R.policySyncNorm({custom: ['디지털 성범죄', '딥페이크']}).custom, ['디지털 성범죄', '딥페이크']);
  assert.deepEqual(R.policySyncNorm({custom: ['디지털', '성범죄']}).custom, ['디지털', '성범죄']);
  assert.equal(R.policySyncPick({custom: ['디지털 성범죄'], at: 2000}, {custom: ['디지털', '성범죄'], at: 1000}).from, 'local'); // 같은 것으로 보지 않는다
});

test('받기: 가장 긴 낱말로 묻고 모두 든 것만 저장하며 건수도 맞춘다', async () => {
  const code = await readFile(new URL('../src/live/wc/policy/policy.js', import.meta.url), 'utf8'), asked = [], keys = {assembly: 'a'.repeat(32), dataGo: 'k'.repeat(64)};
  const p = {topic: 'custom', custom: R.policyCustomTopic('디지털 성범죄'), role: 'plan', region: 'bucheon', cache: {}, err: {}, tried: new Set(), busy: 0};
  const env = {R, S: {policy: p, view: ''}, HOME_ACTS: {}, store: {get: k => (k === 'policyKeys' ? keys : null), set: () => true}, today: () => '2026-12-22', root: {}, $: () => null, window: {}, esc: String, ic: () => '', renderMain: () => {}, setInterval: () => 0, clearInterval: () => {}, asked, rows: NAMES.map((name, i) => ({id: 'n' + i, name, date: '2026120' + (i + 1), org: '경기도 부천시'}))};
  const api = new Function('env', `with (env) { ${code}
    const got = async w => { asked.push(w); return {ok: true, total: 5, rows: rows.map(r => ({...r}))}; };
    polBillsWord = got; polAsmFeed = (k, w) => got(w); polLawWord = (k, w) => got(w); polRuleFeed = (k, ws) => got(ws.join()); polSrcLoad = asks => got(asks.map(a => a.word || a.src).join());
    polGovAll = polBenefitFeed = polPopLoad = async () => ({ok: true, rows: []});
    return {policyLoad}; }`)(env);
  await api.policyLoad(false);
  const L = '직접:디지털 성범죄', bill = p.cache['bill:' + L];
  assert.deepEqual([bill.rows.map(r => r.id).sort(), bill.total], [['n1', 'n2'], 2]);
  for (const k of ['notice:', 'petition:', 'report:', 'mnotice:', 'law:', 'ordin:bucheon:', 'rule:', 'expc:']) assert.equal(p.cache[k + L].rows.length, 2, k);
  assert.ok(asked.includes('성범죄') && asked.includes('부천시 성범죄') && !asked.includes('부천시 디지털'), asked.join()); // '디지털' 자체는 AI·AX 주제가 묻는다
  assert.equal(p.cache['bill:청소년'].rows.length, 5); // 정해 둔 주제는 거르지 않는다
  keys.assembly = ''; p.cache = {}; p.tried.clear(); asked.length = 0;
  await api.policyLoad(false);
  assert.equal(asked[0], '디지털 성범죄'); assert.equal(p.cache['bill:' + L].total, 5); // 키가 없으면 사이트가 알려 준 건수를 그대로 둔다
});

test('공모사업: 주제 낱말이 든 것이 없으면 그렇다고 먼저 말한다', async () => {
  const code = await readFile(new URL('../src/live/wc/policy/policy.js', import.meta.url), 'utf8'), esc = s => String(s ?? '').replace(/</g, '&lt;');
  const p = {topic: 'youth', role: 'plan', region: 'bucheon', cache: {}, err: {}, tried: new Set(), busy: 0, custom: null, q: '', more: 20};
  const env = {R, S: {policy: p, view: ''}, HOME_ACTS: {}, store: {get: () => null, set: () => true}, today: () => '2026-12-22', root: {}, $: () => null, window: {}, esc, ic: () => '', renderMain: () => {}, polFilterRows: r => r, polFiltered: () => false, polNoMatch: () => '', polNewBadge: () => '', polPin: () => ''};
  const api = new Function('env', `with (env) { ${code}\n return {polFeedList}; }`)(env), draw = names => { p.cache.grantall = {at: Date.now(), rows: names.map((name, i) => ({id: 'g' + i, name, org: '예시원', from: '20261201', due: '20261230', url: ''}))}; return api.polFeedList('grant', R.policyTopic('youth')); };
  const none = draw(['예시 유통 공모']), some = draw(['예시 유통 공모', '청소년 예시 공모']);
  assert.match(none, /'청소년'에 해당하는 공모가 지금 없습니다/); assert.doesNotMatch(none, /예시 유통 공모/, '무관한 공모로 빈자리를 채우지 않는다');
  assert.doesNotMatch(some, /지금 없습니다/); assert.match(some, /청소년 예시 공모/);
});
