import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {changedFiles} from '../scripts/orch-scope.mjs';

const scopeScript = fileURLToPath(new URL('../scripts/orch-scope.mjs', import.meta.url));

function git(dir, ...args) {
  return execFileSync('git', args, {cwd: dir, encoding: 'utf8'}).trim();
}

function writeFile(dir, file, content = 'fixture\n') {
  const target = join(dir, file);
  mkdirSync(dirname(target), {recursive: true});
  writeFileSync(target, content);
}

function initRepo(t) {
  const dir = mkdtempSync(join(tmpdir(), 'orch-scope-git-'));
  t.after(() => rmSync(dir, {recursive: true, force: true}));
  git(dir, 'init', '--quiet', '--template=');
  git(dir, 'config', '--local', 'user.name', 'Scope Test');
  git(dir, 'config', '--local', 'user.email', 'scope-test@example.invalid');
  git(dir, 'config', '--local', 'commit.gpgsign', 'false');
  writeFile(dir, 'tracked.txt');
  git(dir, 'add', 'tracked.txt');
  git(dir, 'commit', '--quiet', '-m', 'base');
  return {dir, base: git(dir, 'rev-parse', 'HEAD')};
}

function runScope(...args) {
  const result = spawnSync(process.execPath, [scopeScript, ...args], {encoding: 'utf8'});
  assert.ifError(result.error);
  return result;
}

test('changedFiles는 커밋·미커밋·스테이지·미추적 변경을 모두 모은다', t => {
  const {dir, base} = initRepo(t);
  writeFile(dir, 'committed.txt');
  git(dir, 'add', 'committed.txt');
  git(dir, 'commit', '--quiet', '-m', 'add committed file');

  writeFile(dir, 'tracked.txt', 'modified\n');
  writeFile(dir, 'staged.txt');
  git(dir, 'add', 'staged.txt');
  writeFile(dir, 'untracked.txt');

  assert.deepEqual(changedFiles(dir, base).sort(), [
    'committed.txt', 'staged.txt', 'tracked.txt', 'untracked.txt',
  ]);
});

test('changedFiles는 변경이 없으면 빈 목록을 돌려준다', t => {
  const {dir, base} = initRepo(t);
  assert.deepEqual(changedFiles(dir, base), []);
});

test('명령줄은 폴더·정확한 파일·별표 패턴으로 모든 변경을 허용하면 0을 반환한다', t => {
  const {dir, base} = initRepo(t);
  writeFile(dir, 'src/nested/check.mjs');
  writeFile(dir, 'test/usage-edge.test.mjs');
  writeFile(dir, 'tracked.txt', 'modified\n');

  const result = runScope(dir, base, 'src/', 'tracked.txt', 'test/usage-*.test.mjs');
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {
    ok: true,
    files: ['src/nested/check.mjs', 'test/usage-edge.test.mjs', 'tracked.txt'],
    outside: [],
  });
});

test('명령줄은 허용 범위 밖의 변경을 JSON에 담고 1을 반환한다', t => {
  const {dir, base} = initRepo(t);
  writeFile(dir, 'src/check.mjs');
  writeFile(dir, 'src-copy/check.mjs');
  writeFile(dir, 'test/usage-nested/edge.test.mjs');
  writeFile(dir, 'tracked.txt.bak');

  const result = runScope(dir, base, 'src/', 'tracked.txt', 'test/usage-*.test.mjs');
  assert.equal(result.status, 1, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {
    ok: false,
    files: ['src-copy/check.mjs', 'src/check.mjs', 'test/usage-nested/edge.test.mjs', 'tracked.txt.bak'],
    outside: ['src-copy/check.mjs', 'test/usage-nested/edge.test.mjs', 'tracked.txt.bak'],
  });
});

test('명령줄은 허용 경로 인자가 빠지면 사용법을 보여 주고 2를 반환한다', t => {
  const {dir, base} = initRepo(t);
  const result = runScope(dir, base);
  assert.equal(result.status, 2, result.stderr);
  assert.match(result.stderr, /사용: node scripts\/orch-scope\.mjs/);
});

test('changedFiles는 committedOnly이면 커밋된 변경만 모은다(미커밋·미추적 제외)', t => {
  const dir = mkdtempSync(join(tmpdir(), 'orch-scope-committed-'));
  t.after(() => rmSync(dir, {recursive: true, force: true}));
  const g = (...a) => execFileSync('git', a, {cwd: dir, encoding: 'utf8'});
  g('init', '-q'); g('config', 'user.name', '시험'); g('config', 'user.email', 'test@example.invalid');
  writeFileSync(join(dir, 'a.txt'), 'a'); g('add', '-A'); g('commit', '-q', '-m', 'base');
  const base = g('rev-parse', 'HEAD').trim();
  writeFileSync(join(dir, 'b.txt'), 'b'); g('add', '-A'); g('commit', '-q', '-m', 'committed');
  writeFileSync(join(dir, 'a.txt'), 'changed'); writeFileSync(join(dir, 'junk.tmp'), 'x');
  assert.deepEqual(changedFiles(dir, base, {committedOnly: true}), ['b.txt']);
  assert.deepEqual([...new Set(changedFiles(dir, base))].sort(), ['a.txt', 'b.txt', 'junk.tmp']);
  const run = (...extra) => spawnSync(process.execPath, [scopeScript, ...extra, dir, base, 'b.txt'], {encoding: 'utf8'});
  assert.equal(run('--committed').status, 0);
  assert.equal(run().status, 1);
});
