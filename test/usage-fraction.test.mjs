// usageNormalize: 1 미만 소수 횟수 버리기 회귀 테스트
import test from 'node:test';
import assert from 'node:assert/strict';
import {usageBump, usageNormalize, usageSummary} from '../src/live/usage.mjs';

const T0 = Date.parse('2026-12-20T01:00:00Z'); // 한국 시간 2026-12-20 10:00

test('usageNormalize drops fractional counts below 1 and removes empty kinds and days', () => {
  const onlyFraction = {v: 1, days: {'2026-12-20': {view: {a: 0.5, b: 0.999, c: 0.001}}}};
  assert.deepEqual(usageNormalize(onlyFraction), {v: 1, days: {}});

  const mixed = {
    v: 1,
    days: {
      '2026-12-19': {view: {onlySmall: 0.5}, act: {tiny: 0.1}},
      '2026-12-20': {view: {drop: 0.5, keep: 2.9}, act: {dropAct: 0.9}},
    },
  };
  assert.deepEqual(usageNormalize(mixed), {
    v: 1,
    days: {
      '2026-12-20': {view: {keep: 2}},
    },
  });
});

test('usageNormalize is idempotent even when input contains counts below 1', () => {
  const samples = [
    {v: 1, days: {'2026-12-20': {view: {a: 0.5}}}},
    {v: 1, days: {'2026-12-20': {view: {a: 0.5, b: 1.7}, tool: {get_budget: 0.2, list_mail: 1e9}}}},
    {v: 1, days: {'2026-12-20': {act: {chatSend: 0.9999}}}},
  ];
  for (const x of samples) {
    const once = usageNormalize(x);
    const twice = usageNormalize(once);
    assert.deepEqual(twice, once);
  }
});

test('usageSummary reports activeDays 0 and no zero-count entries when raw log only has 0.5', () => {
  const raw = {v: 1, days: {'2026-12-20': {view: {a: 0.5}, act: {b: 0.2}, tool: {c: 0.9}}}};
  const s = usageSummary(raw, {now: T0, days: 28, views: ['a', 'home']});
  assert.equal(s.activeDays, 0);
  assert.deepEqual(s.views, []);
  assert.deepEqual(s.acts, []);
  assert.deepEqual(s.tools, []);
  assert.deepEqual(s.unusedViews, ['a', 'home']);
});

test('usageBump still increments by 1 and counts >= 1 keep floor and 1e6 cap', () => {
  const a = usageBump(null, 'view', 'home', T0);
  const b = usageBump(a, 'view', 'home', T0);
  assert.equal(a.days['2026-12-20'].view.home, 1);
  assert.equal(b.days['2026-12-20'].view.home, 2);

  const fromFraction = usageBump({v: 1, days: {'2026-12-20': {view: {home: 0.5}}}}, 'view', 'home', T0);
  assert.equal(fromFraction.days['2026-12-20'].view.home, 1);

  const kept = usageNormalize({
    v: 1,
    days: {
      '2026-12-20': {
        view: {exactOne: 1, floorDown: 3.9, capped: 1e9},
      },
    },
  });
  assert.deepEqual(kept, {
    v: 1,
    days: {
      '2026-12-20': {
        view: {exactOne: 1, floorDown: 3, capped: 1e6},
      },
    },
  });
});
