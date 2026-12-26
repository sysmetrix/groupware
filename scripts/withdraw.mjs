// 문제 있는 버전을 거둬들인다(배포 작업 .github/workflows/pages.yml 전용, 사용법은 docs/engineering/handover.md).
// 저장소 변수 GW_WITHDRAWN 에 거둬들일 버전을 쉼표로 적으면(예: 1.230.0) 그 버전이 아닌 가장 최근 커밋을 배포하고,
// current.json 에 withdrawn 목록을 붙인다. 각 PC는 이 목록에 자기 버전이 있을 때만 낮은 번호로 돌아간다.
// 저장소 변수 GW_EARLY_HOURS 에 시간(1~72)을 적으면 새 버전은 '먼저 받기'를 켠 PC에만 바로 가고, 나머지는 그 시간이 지난 뒤 저절로 바뀐다(holdUntil).
//   node scripts/withdraw.mjs pick <커밋>          -> 배포할 커밋을 GITHUB_OUTPUT 의 ref·back 으로
//   node scripts/withdraw.mjs stamp <current.json> -> 목록과 대기 시각 붙이기
import {execFileSync} from 'node:child_process';
import {appendFileSync, readFileSync, writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const VER = /^\d+\.\d+\.\d+$/;
export const WITHDRAW_MAX = 20;

/** 'v1.2.3, 1.2.4' -> ['1.2.3', '1.2.4']. 잘못 적은 값은 조용히 넘기지 않고 멈춘다(거둬들였다고 믿게 하지 않으려고). */
export function parseWithdrawn(text) {
  const list = [...new Set(String(text || '').split(/[\s,]+/).filter(Boolean).map(v => v.replace(/^v/, '')))];
  const bad = list.find(v => !VER.test(v));
  if (bad) throw Error(`GW_WITHDRAWN 값이 올바르지 않습니다: ${bad.slice(0, 30)} (예: 1.230.0)`);
  if (list.length > WITHDRAW_MAX) throw Error(`GW_WITHDRAWN 은 ${WITHDRAW_MAX}개까지 적을 수 있습니다`);
  return list;
}

/** commits: 최신순 [{sha, version}]. 거둬들이지 않은 버전 가운데 CI를 통과한(passed) 가장 최근 커밋. */
export function pickCommit(commits, withdrawn, passed = () => true) {
  const hit = commits.find(c => VER.test(c.version || '') && !withdrawn.includes(c.version) && passed(c.sha));
  if (!hit) throw Error('돌아갈 버전을 찾지 못했습니다. GW_WITHDRAWN 을 확인하세요.');
  return hit;
}

/** 먼저 받는 PC만 받는 시간. 비우거나 0이면 없음. */
export function parseEarlyHours(text) {
  const t = String(text || '').trim();
  if (!t) return 0;
  if (!/^\d{1,2}$/.test(t) || +t > 72) throw Error(`GW_EARLY_HOURS 값이 올바르지 않습니다: ${t.slice(0, 30)} (0~72 사이 시간)`);
  return +t;
}

/** committedAt(ms): 배포하는 커밋이 main에 합쳐진 때. 배포를 다시 실행해도 대기 시각이 늘어나지 않게 이 때부터 잰다. */
export function stampMeta(meta, withdrawn, hours = 0, committedAt = 0) {
  if (withdrawn.includes(meta.version)) throw Error(`거둬들인 v${meta.version} 을 배포하려고 해서 멈췄습니다`);
  return {...meta, ...(withdrawn.length ? {withdrawn} : {}), ...(hours && committedAt ? {holdUntil: committedAt + hours * 3600e3} : {})};
}

const git = (...a) => execFileSync('git', a, {encoding: 'utf8', maxBuffer: 1 << 24}).trim();
function versionAt(sha) { try { return JSON.parse(git('show', `${sha}:package.json`)).version; } catch { return ''; } }

/** main에 합쳐질 때 CI를 통과했는지. 최신 커밋은 gate 작업이 이미 확인했다. */
function ciPassed(sha) {
  const n = execFileSync('gh', ['api', `repos/${process.env.REPO}/actions/workflows/ci.yml/runs?head_sha=${sha}&branch=main&event=push&status=success`, '--jq', '.total_count'], {encoding: 'utf8'}).trim();
  if (!(+n > 0)) console.log(`${sha.slice(0, 7)}은 CI 통과 기록이 없어 건너뜁니다.`);
  return +n > 0;
}

function main([cmd, arg]) {
  const withdrawn = parseWithdrawn(process.env.GW_WITHDRAWN);
  if (cmd === 'pick') {
    const shas = git('log', '--first-parent', '--format=%H', '-n', '60', arg).split('\n');
    const hit = pickCommit(shas.map(sha => ({sha, version: versionAt(sha)})), withdrawn, sha => !process.env.REPO || sha === shas[0] || ciPassed(sha)), back = hit.sha !== shas[0];
    console.log(back ? `v${versionAt(shas[0])} 을 거둬들이고 v${hit.version}(${hit.sha.slice(0, 7)})을 배포합니다.` : `v${hit.version} 을 배포합니다.`);
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `ref=${hit.sha}\nback=${back}\n`);
  } else if (cmd === 'stamp') {
    const hours = parseEarlyHours(process.env.GW_EARLY_HOURS), at = hours ? Number(git('show', '-s', '--format=%ct', 'HEAD')) * 1000 : 0;
    writeFileSync(arg, JSON.stringify(stampMeta(JSON.parse(readFileSync(arg, 'utf8')), withdrawn, hours, at)));
    if (hours) console.log(`먼저 받는 PC가 아닌 곳은 ${new Date(at + hours * 3600e3).toISOString()} 뒤에 바뀝니다.`);
    console.log(withdrawn.length ? `거둬들인 버전: ${withdrawn.join(', ')}` : '거둬들인 버전 없음');
  } else throw Error('사용법: withdraw.mjs pick <커밋> | stamp <current.json>');
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { main(process.argv.slice(2)); } catch (e) { console.error(`::error::${e.message}`); process.exit(1); }
}
