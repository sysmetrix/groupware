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

function world(now) {
  const listeners = {};
  const S = {errors: []};
  const ctx = {S, store: {set: () => true}, window: {addEventListener: (n, fn) => { listeners[n] = fn; }}, Date: {now: () => now.t}};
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
