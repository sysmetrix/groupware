import fs from 'node:fs'; import {spawnSync} from 'node:child_process';
const [dir, testFile] = process.argv.slice(2);
const f = dir + '/scripts/orch-scope.mjs'; const orig = fs.readFileSync(f, 'utf8');
const muts = [
  ['폴더 허용이 접두사가 아니라 포함으로 판정', s => s.replace("return f.startsWith(p);", "return f.includes(p);")],
  ['스테이지된 변경을 모으지 않음', s => s.replace("    ...git(dir, ['diff', '--name-only', '--cached']),\n", "")],
  ['추적되지 않은 새 파일을 모으지 않음', s => s.replace("    ...git(dir, ['ls-files', '--others', '--exclude-standard']),\n", "")],
  ['커밋된 변경을 모으지 않음', s => s.replace("    ...git(dir, ['diff', '--name-only', `${base}..HEAD`]),\n", "")],
  ['허용 밖이어도 종료 코드 0', s => s.replace("process.exit(r.ok ? 0 : 1);", "process.exit(0);")],
  ['인자 부족 종료 코드 2를 1로', s => s.replace("process.exit(2); }\n  try", "process.exit(1); }\n  try")],
  ['* 패턴이 폴더 경계를 넘음', s => s.replace("join('[^/]*')", "join('.*')")],
];
let killed = 0, valid = 0; const rows = [];
for (const [name, fn] of muts) {
  const m = fn(orig); if (m === orig) { rows.push(name + ': 변이 적용 실패(무효)'); continue; }
  valid++; fs.writeFileSync(f, m);
  const r = spawnSync('node', ['--test', testFile], {cwd: dir, encoding: 'utf8', timeout: 90000});
  const dead = r.status !== 0; if (dead) killed++; rows.push(name + ': ' + (dead ? '잡음' : '놓침'));
  fs.writeFileSync(f, orig);
}
console.log(JSON.stringify({valid, killed, rows}));
