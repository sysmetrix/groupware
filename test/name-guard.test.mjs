import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {checkPush, findTerms, parseList} from '../scripts/name-guard.mjs';

const LIST = parseList('# 지어낸 이름만\n홍가짜\nfake.person@example.com\n가나다\n!가나다라\n');

function repo(t) {
  const cwd = mkdtempSync(path.join(tmpdir(), 'name-guard-'));
  t.after(() => rmSync(cwd, {recursive: true, force: true}));
  const git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=none', '-c', 'core.autocrlf=false', ...a], {cwd, encoding: 'utf8'}).trim();
  const commit = (text, message = 'work', file = 'a.txt') => { writeFileSync(path.join(cwd, file), text); git('add', '-A'); git('commit', '-q', '-m', message); return git('rev-parse', 'HEAD'); };
  git('init', '-q');
  const root = commit('start\n', 'start');
  const check = (sha, extra = {}, ref = 'refs/heads/x') => checkPush({cwd, root, list: LIST, refs: `${ref} ${sha} ${ref} ${'0'.repeat(40)}\n`, ...extra});
  return {cwd, git, commit, root, check};
}

test('이름 검사: 명단 읽기와 우연히 겹치는 낱말', () => {
  assert.deepEqual(LIST.terms, ['홍가짜', 'fake.person@example.com', '가나다']);
  assert.deepEqual(findTerms('가나다라 순 정렬', LIST), []);
  assert.deepEqual(findTerms('가나다 님 / Fake.Person@example.com', LIST), ['fake.person@example.com', '가나다']);
});

test('이름 검사: 깨끗한 커밋은 통과, 내용·설명·파일 이름·분기 이름의 실명은 막는다', t => {
  const r = repo(t);
  assert.deepEqual(r.check(r.commit('예시 사람\n')), []);
  assert.match(r.check(r.commit('담당 홍가짜\n'))[0], /홍가짜.*a\.txt/);
  r.git('reset', '-q', '--hard', r.root);
  assert.match(r.check(r.commit('ok\n', '홍가짜 요청 반영'))[0], /설명/);
  r.git('reset', '-q', '--hard', r.root);
  assert.match(r.check(r.commit('ok\n', 'work', '홍가짜.txt'))[0], /파일 이름/);
  assert.match(r.check(r.root, {}, 'refs/heads/fix/홍가짜')[0], /분기/);
});

test('이름 검사: 뒤 커밋에서 지워도 기록에 남으므로 막고, 원격에 이미 있는 커밋은 다시 보지 않는다', t => {
  const r = repo(t);
  const bad = r.commit('홍가짜\n'), fixed = r.commit('예시\n');
  assert.equal(r.check(fixed).length, 1);
  r.git('update-ref', 'refs/remotes/origin/main', bad);
  assert.deepEqual(r.check(fixed), []);
});

test('이름 검사: 새 기록에서 이어지지 않는 커밋은 명단이 없어도 막고, 지우는 push는 통과', t => {
  const r = repo(t);
  assert.match(r.check(r.root, {root: 'f'.repeat(40), list: null})[0], /옛 기록/);
  assert.deepEqual(r.check('0'.repeat(40)), []);
});
