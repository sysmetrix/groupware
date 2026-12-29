import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
test('home calendar scope and stale comparison are clearly guarded', async () => {
  const home = await readFile('src/live/wc/home/home-view.js', 'utf8');
  const sync = await readFile('src/live/wc/schedule/gsync.js', 'utf8');
  assert.match(home, /그룹웨어 일정 없음 \(구글 별도 확인\)/);
  assert.match(sync, /const stale = gsyncIsStale\(plan\)/);
  assert.match(sync, /if \(gsyncIsStale\(gsyncGet\(\)\)\)/);
});
