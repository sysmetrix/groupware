import test from 'node:test';
import assert from 'node:assert/strict';
import {usageBump, usageSummary, usageReport, perfSummary} from '../src/live/usage.mjs';

const NOW = Date.parse('2026-12-22T01:00:00Z');
const PREV = NOW - 86400000;
const PROTO_KEYS = ['constructor', 'toString', 'valueOf', 'hasOwnProperty'];

test('usageSummary sums prototype-named view, act, and tool keys across days as numbers', () => {
  let log = null;
  const add = (kind, key, n, at) => {
    for (let i = 0; i < n; i++) log = usageBump(log, kind, key, at);
  };

  for (const key of PROTO_KEYS) {
    add('view', key, 1, PREV);
    add('view', key, 2, NOW);
    add('act', key, 1, PREV);
    add('act', key, 2, NOW);
  }
  add('tool', 'constructor', 1, PREV);
  add('tool', 'constructor', 2, NOW);
  add('toolAi', 'toString', 2, NOW);
  add('tool', 'valueOf', 1, NOW);
  add('toolAi', 'valueOf', 2, NOW);
  add('toolAi', 'hasOwnProperty', 1, PREV);

  const s = usageSummary(log, {now: NOW, days: 28});
  assert.deepEqual(s.views, [
    ['constructor', 3],
    ['hasOwnProperty', 3],
    ['toString', 3],
    ['valueOf', 3],
  ]);
  assert.deepEqual(s.acts, [
    ['constructor', 3],
    ['hasOwnProperty', 3],
    ['toString', 3],
    ['valueOf', 3],
  ]);
  assert.deepEqual(s.tools, [
    ['constructor', 3],
    ['valueOf', 3],
    ['toString', 2],
    ['hasOwnProperty', 1],
  ]);
  assert.deepEqual(s.chat, {local: 4, ai: 5});
});

test('usageSummary unusedViews does not treat inherited Object.prototype names as opened', () => {
  const log = usageBump(null, 'view', 'constructor', NOW);
  const s = usageSummary(log, {
    now: NOW,
    days: 28,
    views: [...PROTO_KEYS, 'home'],
  });
  assert.deepEqual(s.unusedViews, ['toString', 'valueOf', 'hasOwnProperty', 'home']);
});

test('usageReport counts prototype-named error locations as numbers', () => {
  const text = usageReport(null, {
    now: NOW,
    days: 28,
    errors: [
      {at: NOW - 1000, where: 'constructor', msg: 'a'},
      {at: NOW - 2000, where: 'constructor', msg: 'b'},
      {at: NOW - 3000, where: 'toString', msg: 'c'},
      {at: NOW - 4000, where: 'valueOf', msg: 'd'},
      {at: NOW - 5000, where: 'hasOwnProperty', msg: 'e'},
    ],
  });
  const errSection = text.split('## 오류가 난 곳\n')[1];
  assert.match(errSection, /- constructor: 2\n/);
  assert.match(errSection, /- toString: 1\n/);
  assert.match(errSection, /- valueOf: 1\n/);
  assert.match(errSection, /- hasOwnProperty: 1\n/);
  assert.ok(!errSection.includes('function'));
  assert.ok(!errSection.includes('NaN'));
});

test('perfSummary tracks max duration for prototype-named areas without NaN', () => {
  const single = perfSummary([
    {at: NOW, ms: 200, fail: 0, top: [['constructor', 80], ['toString', 150], ['valueOf', 40], ['hasOwnProperty', 110]]},
  ]);
  assert.deepEqual(single, {
    n: 1,
    median: 200,
    max: 200,
    last: 200,
    failRuns: 0,
    worst: ['toString', 150],
  });

  const multi = perfSummary([
    {at: PREV, ms: 300, fail: 0, top: [['constructor', 250], ['toString', 120]]},
    {at: NOW, ms: 200, fail: 0, top: [['constructor', 80], ['hasOwnProperty', 110]]},
  ]);
  assert.deepEqual(multi, {
    n: 2,
    median: 250,
    max: 300,
    last: 200,
    failRuns: 0,
    worst: ['constructor', 250],
  });
});
