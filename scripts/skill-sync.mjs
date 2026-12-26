// 이 PC의 Aside 스킬 사본(bwyf-groupware/scripts/gw-live.js)을 지금 main 빌드로 바꾼다.
// 출시(main 병합)만으로는 스킬 사본이 바뀌지 않아 v1.67.0에 멈춰 있던 일이 있었다(2026-12-06). .githooks/post-merge 가 main 을 받을 때 부른다.
// 사용: npm run skill:sync   (대상 폴더: 환경 변수 GW_SKILL_DIR, 없으면 ~/.aside/u/0/skills/user/bwyf-groupware/scripts, 그것도 없으면 예전 bwyf-groupware-live/scripts)
// 대상 폴더가 없거나 main 이 아니면 아무것도 하지 않는다. 빌드 결과는 임시 폴더에 만들어 build/ 를 건드리지 않는다.
import {spawnSync} from 'node:child_process';
import {existsSync, mkdtempSync, rmSync, readFileSync, writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {packFiles} from './lib/mcp-pack.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// 2026-12-06 groupware_Skills 에서 bwyf-groupware-live 를 bwyf-groupware 로 합쳤다. 아직 동기화하지 않은 PC는 예전 폴더를 쓴다.
const skillsUser = path.join(os.homedir(), '.aside', 'u', '0', 'skills', 'user');
const target = process.env.GW_SKILL_DIR || ['bwyf-groupware', 'bwyf-groupware-live'].map(n => path.join(skillsUser, n, 'scripts')).find(d => existsSync(d)) || path.join(skillsUser, 'bwyf-groupware', 'scripts');
const force = process.argv.includes('--force');
if (!existsSync(target)) process.exit(0);
const branch = spawnSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], {cwd: root, encoding: 'utf8'}).stdout.trim();
if (branch !== 'main' && !force) { console.log(`스킬 사본: main 이 아니라(${branch}) 건너뜁니다. 바꾸려면 --force`); process.exit(0); }
const out = mkdtempSync(path.join(os.tmpdir(), 'gw-skill-'));
try {
  const r = spawnSync(process.execPath, ['scripts/live-build.mjs', '--out-dir', out, '--copy-to', target], {cwd: root, encoding: 'utf8'});
  if (r.status !== 0) { console.error('스킬 사본: 빌드 실패\n' + (r.stderr || r.stdout).slice(-800)); process.exit(1); }
  const file = path.join(target, 'gw-live.js');
  const sha = createHash('sha256').update(readFileSync(file)).digest('hex');
  const version = (readFileSync(file, 'utf8').slice(0, 200).match(/live bundle v(\d+\.\d+\.\d+)/) || [])[1] || '?';
  for (const [name, text] of Object.entries(packFiles(root))) writeFileSync(path.join(target, name), text); // 명령줄과 MCP 서버(docs/engineering/share-tools.md)
  console.log(`스킬 사본을 v${version}(sha256 ${sha.slice(0, 12)})로 바꿨습니다: ${file}`);
} finally { rmSync(out, {recursive: true, force: true}); }
