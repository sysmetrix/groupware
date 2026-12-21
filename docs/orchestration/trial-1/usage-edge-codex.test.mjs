import test from 'node:test';
import assert from 'node:assert/strict';
import {usageBump, usageNormalize, usageSummary} from '../src/live/usage.mjs';

const BEFORE_NEW_YEAR = Date.parse('2026-12-31T14:59:59.999Z');
const NEW_YEAR = Date.parse('2026-12-31T15:00:00.000Z');

test('usageNormalize drops empty or malformed buckets and keeps valid numeric counts', () => {
  const log = {days: {
    '2026-12-29': {view: null, act: 'home', tool: {}},
    '2026-12-30': {view: {home: '2', budget: 0, mail: NaN, calendar: Infinity}},
    '2026-12-31': {view: {home: 2.9}},
  }};
  assert.deepEqual(usageNormalize(log), {v: 1, days: {'2026-12-31': {view: {home: 2}}}});
});

test('usageBump preserves valid saved counts when given an unknown kind', () => {
  const log = {days: {'2026-12-31': {view: {home: 2}, unknown: {home: 9}}}};
  assert.deepEqual(usageBump(log, 'unknown', 'home', NEW_YEAR), {
    v: 1, days: {'2026-12-31': {view: {home: 2}}},
  });
});

test('usageBump advances the inclusive 60-day cutoff at Korean New Year', () => {
  const log = {days: {
    '2026-11-01': {view: {home: 1}},
    '2026-11-02': {view: {budget: 1}},
  }};
  const before = usageBump(log, 'view', 'home', BEFORE_NEW_YEAR);
  assert.deepEqual(before.days, {
    '2026-11-01': {view: {home: 1}},
    '2026-11-02': {view: {budget: 1}},
    '2026-12-31': {view: {home: 1}},
  });
  const after = usageBump(before, 'view', 'home', NEW_YEAR);
  assert.deepEqual(after.days, {
    '2026-11-02': {view: {budget: 1}},
    '2026-12-31': {view: {home: 1}},
    '2027-01-01': {view: {home: 1}},
  });
});

test('usageBump shares the daily key limit across kinds and starts fresh the next day', () => {
  const acts = Object.fromEntries(Array.from({length: 399}, (_, i) => [`act${i}`, 1]));
  const log = {days: {'2026-12-31': {act: acts, view: {home: 1}}}};
  const blocked = usageBump(log, 'view', 'budget', BEFORE_NEW_YEAR);
  assert.deepEqual(blocked.days['2026-12-31'].view, {home: 1});
  const updated = usageBump(blocked, 'view', 'home', BEFORE_NEW_YEAR);
  assert.deepEqual(updated.days['2026-12-31'].view, {home: 2});
  const next = usageBump(updated, 'view', 'budget', NEW_YEAR);
  assert.deepEqual(next.days['2027-01-01'], {view: {budget: 1}});
});

test('usageSummary returns zero activity and keeps all views unused for a missing log', () => {
  const result = usageSummary(undefined, {now: NEW_YEAR, views: ['home', 'budget']});
  assert.equal(result.activeDays, 0);
  assert.deepEqual(result.views, []);
  assert.deepEqual(result.acts, []);
  assert.deepEqual(result.tools, []);
  assert.deepEqual(result.chat, {local: 0, ai: 0});
  assert.deepEqual(result.roi, {confirmOk: 0, confirmCancel: 0, confirmRate: null, toolErrTotal: 0});
  assert.deepEqual(result.unusedViews, ['home', 'budget']);
});

test('usageSummary counts both endpoints across Korean New Year and excludes surrounding days', () => {
  const log = {days: {
    '2026-12-30': {view: {budget: 10}},
    '2026-12-31': {view: {home: 2}},
    '2027-01-01': {view: {home: 3}},
    '2027-01-02': {view: {budget: 20}},
  }};
  const result = usageSummary(log, {now: NEW_YEAR, days: 2, views: ['home', 'budget']});
  assert.equal(result.from, '2026-12-31');
  assert.equal(result.to, '2027-01-01');
  assert.equal(result.activeDays, 2);
  assert.deepEqual(result.views, [['home', 5]]);
  assert.deepEqual(result.unusedViews, ['budget']);
});
