import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// 새로고침·이동으로 끊긴 요청은 오류 기록에 남기지 않고, 평소의 같은 메시지는 그대로 남긴다.
const src = fs.readFileSync(new URL('../src/live/wc/core/data.js', import.meta.url), 'utf8');
const a = src.indexOf('  let leavingAt = 0;');
const b = src.indexOf('\n', src.indexOf('  function logError('));
assert.ok(a > 0 && b > a, 'logError 조각을 찾지 못함');
const chunk = src.slice(a, b);

function world(now, saved = {}) {
  const listeners = {};
  const S = {errors: []};
  const ctx = {S, currentKey: 'u1', store: {get: (k, d) => saved[k] ?? d, set: (k, v) => { saved[k] = v; return true; }}, window: {addEventListener: (n, fn) => { listeners[n] = fn; }}, Date: {now: () => now.t}};
  const api = vm.runInNewContext(chunk + '\n;({logError})', ctx);
  return {api, S, listeners};
}

test('페이지를 떠나는 중에 끊긴 요청은 기록하지 않는다', () => {
  const now = {t: 1000};
  const {api, S, listeners} = world(now);
  api.logError('autoUpdate', 'Failed to fetch');
  assert.equal(S.errors.length, 1, '평소의 연결 실패는 기록');
  listeners.beforeunload();
  now.t += 500;
  api.logError('autoUpdate', 'Failed to fetch');
  api.logError('update', 'TypeError: NetworkError when attempting to fetch resource.');
  assert.equal(S.errors.length, 1, '떠나는 중의 연결 끊김은 기록하지 않음');
  api.logError('todo.load', '/kiss/APIHandler/prj001A12 응답 시간 초과');
  assert.equal(S.errors.length, 2, '다른 오류는 떠나는 중에도 기록');
  now.t += 5000;
  api.logError('autoUpdate', 'Failed to fetch');
  assert.equal(S.errors.length, 3, '3초가 지나면(이동이 취소된 경우) 다시 기록');
});

test('1분 안에 되풀이된 같은 오류는 한 줄에 횟수만 세고, 다른 오류나 1분이 지난 것은 새 줄로 적는다', () => {
  const now = {t: 1000}, {api, S} = world(now);
  for (let i = 0; i < 14; i++) { now.t += 500; api.logError('govPurge', '시작 전'); }
  assert.deepEqual(JSON.parse(JSON.stringify(S.errors)), [{at: 8000, where: 'govPurge', msg: '시작 전', n: 14}]);
  api.logError('gcal.month', 'disconnected'); api.logError('govPurge', '시작 전');
  now.t += 60000; api.logError('govPurge', '시작 전');
  assert.deepEqual(Array.from(S.errors, e => e.where + (e.n || '')), ['govPurge14', 'gcal.month', 'govPurge', 'govPurge']);
});

test('다른 탭이 적은 오류를 덮어쓰지 않는다', () => {
  const now = {t: 1000}, saved = {}, a = world(now, saved), b = world(now, saved);
  a.api.logError('탭1', 'x'); b.api.logError('탭2', 'y'); a.api.logError('탭1', 'z');
  assert.deepEqual(Array.from(saved.errors, e => e.where + e.msg), ['탭1x', '탭2y', '탭1z']);
  delete saved.errors; b.api.logError('탭2', '지운 뒤');
  assert.equal(saved.errors.length, 1, '지운 기록을 되살리지 않는다');
  b.S.storageError = true; b.S.errors = [{at: 1, where: '화면에만', msg: 'm'}]; b.api.logError('탭2', '막힘');
  assert.deepEqual(Array.from(b.S.errors, e => e.where), ['화면에만', '탭2'], '저장이 막혀 화면에만 있던 기록을 잃지 않는다');
});
