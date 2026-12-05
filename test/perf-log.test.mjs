// v1.55.0: 조회 속도 기록(순수 로직)과 연결.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {perfEntry, perfAdd, perfSummary, PERF_KEEP} from '../src/live/usage.mjs';

const read = f => fs.readFileSync(new URL('../src/live/' + f, import.meta.url), 'utf8');

test('perfEntry: 전체·영역별 시간만 뽑고 느린 순 3개, 실패 수를 센다', () => {
  const e = perfEntry({durationMs: 1234.4, status: {mail: {ok: true, ms: 900}, approval: {ok: false, ms: 1200}, budget: {ok: true, ms: 50}, att: {ok: true, ms: 70}, 'bad name': {ok: true, ms: 9999}}}, 1000);
  assert.equal(e.ms, 1234);
  assert.equal(e.fail, 1);
  assert.deepEqual(e.top, [['approval', 1200], ['mail', 900], ['att', 70]]);
  assert.equal(e.at, 1000);
});

test('perfEntry: 숫자가 아니거나 비정상이면 null, 제목 같은 내용은 담지 않는다', () => {
  for (const bad of [null, {}, {durationMs: 'x'}, {durationMs: -1}, {durationMs: 4e9}]) assert.equal(perfEntry(bad), null);
  const e = perfEntry({durationMs: 10, status: {mail: {ok: true, ms: 5, message: '비밀 제목'}}});
  assert.ok(!JSON.stringify(e).includes('비밀'));
});

test('perfAdd: 최근 30개만 남기고 깨진 값은 버린다', () => {
  let l = [];
  for (let i = 0; i < 40; i++) l = perfAdd(l, {at: i, ms: i * 10, fail: 0, top: []});
  assert.equal(l.length, PERF_KEEP);
  assert.equal(l[0].at, 10);
  assert.equal(perfAdd(l, null).length, PERF_KEEP);
  assert.deepEqual(perfAdd('x', {at: 1, ms: 5}), [{at: 1, ms: 5}]);
});

test('perfSummary: 중앙값·최대·가장 느린 영역·실패 회수', () => {
  assert.deepEqual(perfSummary([]), {n: 0});
  const s = perfSummary([{at: 1, ms: 1000, fail: 0, top: [['mail', 700]]}, {at: 2, ms: 3000, fail: 1, top: [['approval', 2500], ['mail', 900]]}, {at: 3, ms: 2000, fail: 0, top: []}]);
  assert.equal(s.n, 3); assert.equal(s.median, 2000); assert.equal(s.max, 3000); assert.equal(s.last, 2000); assert.equal(s.failRuns, 1);
  assert.deepEqual(s.worst, ['approval', 2500]);
  assert.equal(perfSummary([{at: 1, ms: 1000}, {at: 2, ms: 2000}]).median, 1500);
});

test('연결: 읽기 직후 기록하고 진단에 보인다', () => {
  assert.ok(read('wc/core/data.js').includes("store.set('perf', R.perfAdd(store.get('perf', []), R.perfEntry(raw)))"));
  assert.ok(read('wc/safety/governance.js').includes("add('조회 속도'"));
});
