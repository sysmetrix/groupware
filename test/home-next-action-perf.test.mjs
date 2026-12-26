import test from 'node:test';
import assert from 'node:assert/strict';
import {homeNextAction} from '../src/live/home-model.mjs';

test('다음 할 일은 후보별 상태를 한 번만 판독해 우선순위·기한·입력 순으로 선택한다', () => {
  let reads = 0;
  const actions = Array.from({length: 100}, (_, i) => ({
    key: `k${i}`, deadline: i < 51 ? '2026-12-05' : '2026-12-04',
    get state() { reads++; return i < 50 ? 'todo' : 'urgent'; },
  }));
  assert.equal(homeNextAction(actions).key, 'k51');
  // 선택된 항목의 반환값을 구성할 때 상태를 한 번 더 읽는 것은 허용한다.
  assert.ok(reads <= actions.length + 1, `상태 판독 ${reads}회`);
});
