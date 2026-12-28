import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {budgetDeadline} from '../src/live/budget-model.mjs';

const read = f => fs.readFileSync(new URL('../src/live/wc/chat/' + f, import.meta.url), 'utf8');
function load(projects, pins = []) {
  const tools = new Map([['get_budget', {run: async () => ({ok: true, text: '기존'})}]]);
  const ctx = {CHAT_TOOLS: tools, S: {a: {budget: {projects}}, settings: {budget: pins}}, R: {kstNow: () => ({y: 2026, m: 12, d: 10}), budgetDeadline, workHoursKrHolidays: () => []}, won: n => String(n), pct: n => `${n}%`, console};
  vm.createContext(ctx);
  const helper = read('tools-read.js').match(/  function chatBudgetDeadline\(\) \{[\s\S]*?\n  \}/)[0];
  const q = read('quality.js');
  const start = q.indexOf('  // 예산: 사업 이름이 없으면');
  const end = q.indexOf('  // "○○ 건 마감 언제야', start);
  vm.runInContext(helper + '\n' + q.slice(start, end), ctx);
  return tools.get('get_budget');
}

test('AI 예산 전체 현황: 회계마감과 집행액만 제시하고 계획 없는 잔액은 미확인', async () => {
  const tool = load([{project:'A',total:{budget:1000000,executed:200000,balance:800000,rate:20},rows:[{budget:10,executed:2,balance:8,rate:20}]},{project:'B',error:true}], [{project:'A',label:'사업 A'}]);
  const r = await tool.run({project:''}, {});
  assert.match(r.text, /회계마감 12\/15/);
  assert.match(r.text, /1개 사업은 조회하지 못해 제외/);
  assert.match(r.text, /계획 없는 잔액/);
  assert.match(r.llm, /미확인/);
  assert.match(r.cards[0].items[0].sub, /800000원/, '첫 과목이 아닌 사업 합계를 사용');
  assert.doesNotMatch(JSON.stringify(r), /경과율|느림|빠름|elapsed_pct/);
});

test('AI 예산 전체 현황: 실패를 관심 사업 미설정으로 표시하지 않는다', async () => {
  const r = await load([{project:'A',error:true}]).run({project:''}, {});
  assert.equal(r.ok, false);
  assert.match(r.text, /조회하지 못했습니다/);
});

test('모든 예산 조회 경로는 연간 경과율을 답변이나 AI 요약으로 보내지 않는다', () => {
  for (const file of ['quality.js','tools-read.js','tools-more.js']) {
    const s = read(file);
    assert.doesNotMatch(s, /올해 경과율|경과율 대비|elapsed_pct/);
  }
});
