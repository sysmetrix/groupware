import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const src = readFileSync(new URL('../src/live/wc/chat/tools-todo.js', import.meta.url), 'utf8');
const pin = i => ({project: `p${i}`, filter: `f${i}`, label: `사업${i}`});
const f = {budget: 1000, executed: 400, planned: 200, forecast: 600, rate: 40, forecastRate: 60, gap: 100, target: 70, warnings: []};
async function run({pins = [pin(1)], td = {list: [], complete: true}, ledger = {fails: []}, helpers = true, project = '', forecast} = {}) {
  const tools = {};
  const ctx = {S: {settings: {budget: pins}}, TD: td, chatRegisterTool: x => { tools[x.name] = x; }, bpForecastFor: forecast || (async () => ({f, led: ledger, sug: {}})), won: n => String(n), pct: n => `${n}%`, logError: () => {}};
  if (helpers) { ctx.bpPlansReady = () => Array.isArray(td.list); ctx.bpPlansPartial = () => ctx.bpPlansReady() && (td.cached || td.complete === false || td.err); }
  runInNewContext(src, ctx);
  return tools.budget_forecast.run({project});
}

test('정상 조회는 실제 잔액과 계획 없는 잔액 및 예상치를 구분한다', async () => {
  const r = await run();
  assert.match(r.text, /실제 잔액\(예산 - 집행\) 600원/);
  assert.match(r.text, /계획 없는 잔액 400원/);
  assert.match(r.text, /예상 집행률 60%/);
  assert.equal(r.data.forecast, 60);
});

for (const [name, td] of [['미조회', {list: null}], ['캐시', {list: [], cached: true}], ['부분', {list: [], complete: false}], ['오류', {list: [], err: '실패'}]]) {
  for (const helpers of [true, false]) test(`계획 ${name}: 예상과 목표 차이를 확정하지 않음 (가드 ${helpers})`, async () => {
    const r = await run({td, helpers});
    assert.match(r.text, /확인 제한/);
    assert.match(r.text, /계획 자료/);
    assert.match(r.text, /실제 잔액/);
    assert.doesNotMatch(r.text, /예상 집행률 60%|계획 없는 잔액 400원|목표 70%까지/);
    assert.equal('forecast' in r.data, false);
    assert.equal('gap' in r.data, false);
  });
}
for (const [name, ledger] of [['누락', null], ['일부 실패', {fails: ['세목']} ]]) test(`결의 ${name}: 예상치 미확인`, async () => {
  const r = await run({ledger});
  assert.match(r.text, /확인 제한.*결의/);
  assert.doesNotMatch(r.text, /예상 집행률 60%|계획 없는 잔액 400원/);
  assert.equal('forecast' in r.data, false);
});

test('조회 이후에 계획 상태를 확인한다', async () => {
  const td = {list: [], complete: true};
  const r = await run({td, forecast: async () => { td.complete = false; return {f, led: {fails: []}, sug: {}}; }});
  assert.match(r.text, /확인 제한/);
  assert.equal('forecast' in r.data, false);
});

test('여러 사업의 일부 결의 실패와 8개 제한을 명시한다', async () => {
  let calls = 0;
  const r = await run({pins: Array.from({length: 10}, (_, i) => pin(i + 1)), forecast: async () => ({f, led: {fails: ++calls === 2 ? ['세목'] : []}, sug: {}})});
  assert.equal(calls, 8);
  assert.match(r.text, /최대 8개.*2개는 제외/);
  assert.match(r.text, /사업2: 결의/);
  assert.doesNotMatch(r.text, /집행 계획 반영 예상 집행률은/);
  assert.equal('forecast' in r.data.projects[1], false);
  assert.equal(r.data.projects[0].forecast, 60);
});

test('예산 자료 미조회 사업은 합계에서 제외했다고 명시한다', async () => {
  const r = await run({pins: [pin(1), pin(2)], forecast: async p => ({f: p === 'p2' ? {...f, budget: 0} : f, led: {fails: []}, sug: {}})});
  assert.match(r.text, /사업2.*합계에서 제외/);
});
