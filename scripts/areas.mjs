// 화면 조각 영역 경계: node scripts/areas.mjs [--write] [--init] [--json]
//   기본      areas.json 과 실제 쓰임을 대조해 위반·경고를 보여 준다(하네스 '영역 경계'와 같은 검사).
//   --write   docs/engineering/wc-areas.md 를 다시 만든다.
//   --init    지금 실제로 쓰이는 이름으로 areas.json 의 exports 를 채운다(처음 한 번, 또는 영역을 새로 만들 때). 기존 role 은 둔다.
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {loadWc} from './lib/wc-analyze.mjs';
import {areaUses, checkAreas, readAreas, areasMarkdown, AREAS_FILE, stateUses, checkState, readState, initState, stateMarkdown, storageViolations, stateAccessViolations, STATE_FILE} from './lib/wc-areas.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export async function areasReport() {
  const model = await loadWc(root);
  const report = areaUses(model);
  const config = await readAreas(root);
  const check = checkAreas(report, config, model.parts.map(p => p.file));
  const state = stateUses(model), stateConfig = await readState(root), sc = checkState(state, stateConfig);
  const storage = storageViolations(model);
  check.fails.push(...sc.fails, ...storage.map(x => `localStorage 를 직접 씀(${x}): core/storage.js 의 LS 를 쓰세요`), ...stateAccessViolations(model).map(x => `화면 상태 S 를 검사가 못 보는 모양으로 씀: ${x} (S.키 로 쓰세요)`));
  check.warns.push(...sc.warns);
  return {model, report, config, check, state, stateConfig};
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argv = new Set(process.argv.slice(2));
  if (argv.has('--init')) {
    const model = await loadWc(root);
    const report = areaUses(model);
    const config = await readAreas(root);
    for (const [a, cfg] of Object.entries(config.areas)) if (!cfg.shared) cfg.exports = [...new Set(report.uses.filter(u => u.to === a).map(u => u.name))].sort();
    await fs.writeFile(path.join(root, AREAS_FILE), JSON.stringify(config, null, 2) + '\n');
    let st = {note: '', keys: {}}; try { st = await readState(root); } catch {}
    st.note = st.note || '화면 상태 S 의 키마다 주인 영역(owner)과 함께 바꾸는 영역(writers). core 는 언제나 바꿀 수 있다(초기화·계정 전환·되돌리기). 하네스 \'영역 경계\'가 검사한다. 새 영역이 남의 키를 바꿔야 하면 writers 에 넣고 PR에 이유를 적는다.';
    st.keys = initState(stateUses(model), st.keys);
    await fs.writeFile(path.join(root, STATE_FILE), JSON.stringify(st, null, 2) + '\n');
    console.log('areas.json exports 를 지금 쓰임으로 채웠습니다.');
  }
  const {report, config, check, state, stateConfig} = await areasReport();
  if (argv.has('--json')) { console.log(JSON.stringify({check, matrix: report.matrix, uses: report.uses.length, guards: report.guards.length}, null, 2)); process.exit(check.fails.length ? 1 : 0); }
  console.log(`# 영역 경계: 다른 영역 이름 쓰임 ${report.uses.length}종, typeof 가드 ${report.guards.length}곳`);
  for (const f of check.fails) console.log('x ' + f);
  for (const w of check.warns) console.log('! ' + w);
  if (argv.has('--write')) {
    await fs.writeFile(path.join(root, 'docs', 'engineering', 'wc-areas.md'), areasMarkdown(report, config) + stateMarkdown(state, stateConfig));
    console.log('docs/engineering/wc-areas.md 갱신');
  }
  process.exit(check.fails.length ? 1 : 0);
}
