// push 전에 실제 직원 이름과 옛 커밋 기록이 공개 저장소로 나가지 않게 막는다(.githooks/pre-push).
// 명단은 저장소에 두지 않는다: ~/.gw-guard/names.txt (GW_NAME_LIST 로 바꿀 수 있음).
// 한 줄에 이름이나 메일 하나. # 은 주석, !낱말 은 이름이 우연히 들어가는 낱말(검사 전에 지운다).
import {execFileSync} from 'node:child_process';
import {existsSync, readFileSync} from 'node:fs';
import {homedir} from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

/** 2026-12-27 새로 시작한 기록의 첫 커밋. 여기서 이어지지 않는 커밋은 옛 기록이거나 다른 저장소의 것이다. */
export const ROOT = '7b424cdaa6a29be513c5ddb09889744b403cc6a2';
const ZERO = /^0+$/;

export function parseList(text) {
  const terms = [], allow = [];
  for (const raw of String(text).replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const line = raw.trim().normalize('NFC').toLowerCase();
    if (!line || line.startsWith('#')) continue;
    if (line.startsWith('!')) { if (line.length > 1) allow.push(line.slice(1)); }
    else if (line.length > 1) terms.push(line);
  }
  return {terms, allow};
}

export function findTerms(text, {terms, allow}) {
  let t = String(text).normalize('NFC').toLowerCase();
  for (const word of allow) t = t.split(word).join(' ');
  return terms.filter(term => t.includes(term));
}

/** refs: pre-push 가 표준 입력으로 주는 줄들. 돌려주는 값은 막아야 하는 이유 목록(비면 통과). */
export function checkPush({refs, remote = 'origin', list = null, root = ROOT, cwd = process.cwd()}) {
  const git = (...a) => execFileSync('git', ['-c', 'core.quotepath=false', ...a], {cwd, encoding: 'utf8', maxBuffer: 1 << 29, stdio: ['ignore', 'pipe', 'pipe']});
  const known = sha => { try { git('cat-file', '-e', `${sha}^{commit}`); return true; } catch { return false; } };
  const problems = [];
  const shallow = git('rev-parse', '--is-shallow-repository').trim() === 'true';
  for (const line of String(refs).split('\n')) {
    const [, sha, remoteRef, remoteSha] = line.trim().split(/\s+/);
    if (!sha || ZERO.test(sha)) continue; // 지우는 push
    if (!shallow && git('rev-list', '--max-parents=0', sha).trim().split('\n').some(r => r !== root)) {
      problems.push(`${remoteRef}: 새 기록(${root.slice(0, 7)})에서 이어지지 않는 커밋이 있습니다. 옛 기록은 올리지 않습니다.`);
      continue;
    }
    if (!list) continue;
    const hit = (where, text) => { for (const term of findTerms(text, list)) problems.push(`'${term}' ${where}`); };
    hit(`분기·태그 이름 ${remoteRef}`, remoteRef);
    if (git('cat-file', '-t', sha).trim() === 'tag') hit(`태그 설명 ${remoteRef}`, git('cat-file', '-p', sha));
    // 이미 원격에 있는 커밋은 빼고, 새로 올라가는 커밋마다 설명과 더한 줄을 본다(나중 커밋에서 지웠어도 기록에는 남는다).
    const not = [`--remotes=${remote}`, ...(remoteSha && !ZERO.test(remoteSha) && known(remoteSha) ? [remoteSha] : [])];
    const log = git('log', '--format=%x01%h%n%an %ae %cn %ce%n%B%x02', '-p', '-U0', '--no-color', '--no-ext-diff', '--no-textconv', '--diff-merges=first-parent', sha, '--not', ...not);
    for (const commit of log.split('\x01').filter(Boolean)) {
      const [head, diff = ''] = commit.split('\x02');
      const id = head.slice(0, head.indexOf('\n'));
      hit(`커밋 ${id} 설명·작성자`, head);
      let file = '';
      for (const l of diff.split('\n')) {
        if (l.startsWith('diff --git ')) { file = l.slice(l.lastIndexOf(' b/') + 3); hit(`커밋 ${id} 파일 이름`, file); }
        else if (l.startsWith('+') && !l.startsWith('+++ ')) hit(`커밋 ${id} ${file}`, l.slice(1));
      }
    }
  }
  return [...new Set(problems)];
}

function main([remote]) {
  const file = process.env.GW_NAME_LIST || path.join(homedir(), '.gw-guard', 'names.txt');
  const list = existsSync(file) ? parseList(readFileSync(file, 'utf8')) : null;
  if (!list?.terms.length) console.warn(`주의: 직원 명단이 없어 이름 검사를 건너뜁니다(${file}).`);
  const problems = checkPush({refs: readFileSync(0, 'utf8'), remote, list: list?.terms.length ? list : null});
  if (!problems.length) return;
  console.error(`push를 막았습니다(${problems.length}건). 지어낸 이름으로 바꾸고 해당 커밋을 고쳐 주세요.`);
  for (const p of problems.slice(0, 20)) console.error('  ' + p);
  process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2));
