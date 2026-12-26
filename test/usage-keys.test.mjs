import test from 'node:test';
import assert from 'node:assert/strict';
import {usageBump, usageNormalize} from '../src/live/usage.mjs';

const DAY = '2026-12-22';
const NOW = Date.parse(`${DAY}T01:00:00Z`);

for (const key of ['constructor', 'toString', 'valueOf', 'hasOwnProperty']) {
  test(`usageBump counts ${key} from 1`, () => {
    const first = usageBump(null, 'view', key, NOW);
    assert.deepEqual(first, {v: 1, days: {[DAY]: {view: {[key]: 1}}}});

    const second = usageBump(first, 'view', key, NOW);
    assert.deepEqual(second, {v: 1, days: {[DAY]: {view: {[key]: 2}}}});
  });
}

test('usageNormalize keeps valid counts for prototype names and is idempotent', () => {
  const raw = {v: 1, days: {[DAY]: {view: {
    constructor: 2.9,
    toString: 3,
    valueOf: 0.5,
    hasOwnProperty: 4,
  }}}};
  const normalized = usageNormalize(raw);
  assert.deepEqual(normalized, {v: 1, days: {[DAY]: {view: {
    constructor: 2,
    toString: 3,
    hasOwnProperty: 4,
  }}}});
  assert.deepEqual(usageNormalize(normalized), normalized);
});

test('usageBump applies the daily key limit to prototype names across kinds', () => {
  const view = Object.fromEntries(Array.from({length: 399}, (_, i) => [`view${i}`, 1]));
  const almostFull = {v: 1, days: {[DAY]: {view}}};
  const full = {v: 1, days: {[DAY]: {view, act: {constructor: 1}}}};

  assert.deepEqual(usageBump(full, 'act', 'toString', NOW), full);
  assert.deepEqual(usageBump(almostFull, 'act', 'constructor', NOW), full);
  assert.deepEqual(usageBump(full, 'act', 'constructor', NOW), {
    v: 1, days: {[DAY]: {view, act: {constructor: 2}}},
  });
});
