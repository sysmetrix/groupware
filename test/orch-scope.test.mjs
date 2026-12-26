import test from 'node:test';
import assert from 'node:assert/strict';
import {allowedBy, scopeCheck} from '../scripts/orch-scope.mjs';

test('정확한 경로·폴더·패턴으로 허용을 판정한다', () => {
  assert.equal(allowedBy('src/live/usage.mjs', 'src/live/usage.mjs'), true);
  assert.equal(allowedBy('src/live/usage.mjs', 'src/live/'), true);
  assert.equal(allowedBy('src/live/usage.mjs', 'src/live/usage2.mjs'), false);
  assert.equal(allowedBy('test/usage-edge-codex.test.mjs', 'test/usage-*.test.mjs'), true);
  assert.equal(allowedBy('test/sub/usage-x.test.mjs', 'test/usage-*.test.mjs'), false);
  assert.equal(allowedBy('.\\src\\live\\usage.mjs', 'src/live/usage.mjs'), true);
});

test('허용 밖 파일이 있으면 ok가 false이고 목록을 돌려준다', () => {
  const r = scopeCheck(['src/live/usage.mjs', 'AGENTS.md', 'AGENTS.md'], ['src/live/usage.mjs']);
  assert.equal(r.ok, false);
  assert.deepEqual(r.outside, ['AGENTS.md']);
  assert.deepEqual(r.files, ['AGENTS.md', 'src/live/usage.mjs']);
});

test('변경이 없으면 ok다', () => {
  assert.deepEqual(scopeCheck([], ['a']), {files: [], outside: [], ok: true});
});

test('폴더 허용은 접두사만 인정한다(경로 중간에 같은 이름이 있어도 허용하지 않는다)', () => {
  assert.equal(allowedBy('src/live/usage.mjs', 'src/live/'), true);
  assert.equal(allowedBy('other/src/live/usage.mjs', 'src/live/'), false);
  assert.equal(allowedBy('docs/src/live/a.md', 'src/live/'), false);
});
