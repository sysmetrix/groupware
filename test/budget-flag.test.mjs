// v1.25.1 예산 표 도장: 잔액 0은 '전액 집행'(보통 도장), 잔액이 남은 95% 이상은 '95% 이상 집행'
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {budgetFlag} from '../src/live/briefing.mjs';

test('잔액 0 → 전액 집행(보통), 잔액이 남은 95% 이상 → 95% 이상 집행(주의), 초과 → 예산 초과', () => {
  assert.deepEqual(budgetFlag({budget: 344356000, executed: 344356000, balance: 0, rate: 100}), {label: '전액 집행', tone: 'tag'});
  assert.deepEqual(budgetFlag({budget: 69243000, executed: 69232310, balance: 10690, rate: 99.98}), {label: '95% 이상 집행', tone: 'check'});
  assert.deepEqual(budgetFlag({budget: 100, executed: 120, balance: -20, rate: 120}), {label: '예산 초과', tone: 'urgent'});
  assert.equal(budgetFlag({budget: 100, executed: 50, balance: 50, rate: 50}), null);
  assert.equal(budgetFlag({budget: 0, executed: 0, balance: 0, rate: 0}), null, '예산이 없는 과목은 전액 집행이 아니다');
  assert.deepEqual(budgetFlag({budget: 100, executed: 100, rate: 100}), {label: '전액 집행', tone: 'tag'}, '잔액 칸이 없으면 예산-집행으로 본다');
  // 95%는 반올림한 집행률이 아니라 금액으로 판정한다
  assert.equal(budgetFlag({budget: 100000, executed: 94996, balance: 5004}), null, '94.996%는 95% 이상이 아니다');
  assert.equal(budgetFlag({budget: 100000, executed: 95000, balance: 5000})?.label, '95% 이상 집행');
  // v1.107.1: '덜 씀'은 폐지(연말에 몰아 집행하는 재단에서 직선 시간 기준은 거짓 경보)
  assert.equal(budgetFlag({budget: 100, executed: 10, balance: 90, rate: 10, level: '세'}, 94), null);
  assert.equal(budgetFlag({budget: 100, executed: 10, balance: 90, rate: 10, level: '세'}, 90), null);
});

test('사업 상세 표와 재단 전체 표가 같은 판정을 쓴다', () => {
  for (const f of ['budget/budget.js', 'budget/budget-home.js']) {
    const s = readFileSync(new URL('../src/live/wc/' + f, import.meta.url), 'utf8');
    assert.match(s, /R\.budgetFlag\(r, el\)/, f);
    assert.doesNotMatch(s, /다 씀|실집행|실제 잔액/, f + ': 구어·중복 용어가 되살아나지 않는다');
  }
});
