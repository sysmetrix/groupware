// 작업자 복제본의 변경 파일이 카드의 '소유 파일' 안에 있는지 검사한다.
// 사용: node scripts/orch-scope.mjs [--committed] <복제본 폴더> <기준 커밋> <허용 경로...>
//   --committed: 기준 커밋 이후 **커밋된 변경만** 본다(작업자 시험이 복제본에 남긴 임시 폴더·캐시를 무시할 때). 기본은 커밋·미커밋·스테이지·미추적 모두.
//   허용 경로: 정확한 파일 경로, 끝이 '/'인 폴더, 또는 '*'가 든 간단한 패턴(예: test/usage-*.test.mjs)
// 종료 코드 0: 모두 허용 안, 1: 허용 밖 파일 있음, 2: 사용법·실행 오류
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';

const norm = p => String(p).replace(/\\/g, '/').replace(/^\.\//, '');

export function allowedBy(file, pattern) {
  const f = norm(file), p = norm(pattern);
  if (p.endsWith('/')) return f.startsWith(p);
  if (!p.includes('*')) return f === p;
  const re = new RegExp('^' + p.split('*').map(s => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*') + '$');
  return re.test(f);
}

export function scopeCheck(files, allowed) {
  const list = [...new Set(files.map(norm).filter(Boolean))].sort();
  const outside = list.filter(f => !allowed.some(p => allowedBy(f, p)));
  return {files: list, outside, ok: outside.length === 0};
}

function git(cwd, args) {
  return execFileSync('git', args, {cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024}).split('\n').map(s => s.trim()).filter(Boolean);
}

export function changedFiles(dir, base, {committedOnly = false} = {}) {
  if (committedOnly) return git(dir, ['diff', '--name-only', `${base}..HEAD`]);
  return [
    ...git(dir, ['diff', '--name-only', `${base}..HEAD`]),
    ...git(dir, ['diff', '--name-only']),
    ...git(dir, ['diff', '--name-only', '--cached']),
    ...git(dir, ['ls-files', '--others', '--exclude-standard']),
  ];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2), committedOnly = args.includes('--committed');
  const [dir, base, ...allowed] = args.filter(a => a !== '--committed');
  if (!dir || !base || !allowed.length) { console.error('사용: node scripts/orch-scope.mjs [--committed] <복제본 폴더> <기준 커밋> <허용 경로...>'); process.exit(2); }
  try {
    const r = scopeCheck(changedFiles(dir, base, {committedOnly}), allowed);
    console.log(JSON.stringify(r, null, 2));
    process.exit(r.ok ? 0 : 1);
  } catch (e) { console.error('범위 검사 실패: ' + e.message); process.exit(2); }
}
