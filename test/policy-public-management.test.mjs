import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = await readFile(path.join(root, 'src/live/wc/policy/public-management.js'), 'utf8');

test('공공·경영 관점은 저장·복구되고 전용 자료 화면과 두 공공 OpenAPI에 연결된다', async () => {
  const policy = await readFile(path.join(root, 'src/live/wc/policy/policy.js'), 'utf8');
  const modes = await readFile(path.join(root, 'src/live/wc/policy/modes.js'), 'utf8');
  const manifest = await readFile(path.join(root, 'src/live/wc/manifest.json'), 'utf8');
  assert.match(policy, /\['plan', 'public-management'\]\.includes\(last\.role\)/);
  assert.match(policy, /polJob\('public-management', 'pm1', force, \(\) => polPublicManagementLoad\(keys\.dataGo\)/);
  assert.match(policy, /keys\.dataGo && p\.role === 'public-management'/);
  assert.match(modes, /\['public-management', '공공·경영'\]/);
  assert.match(modes, /p\.role === 'public-management'/);
  assert.match(modes, /\['field', 'plan', 'public-management'\]\.includes\(v\)/);
  assert.match(modes, /if \(v === 'public-management'\) p\.mode = 'local'/);
  assert.match(manifest, /policy\/public-management\.js/);
  assert.match(source, /openApiIptFincMngGoal/);
  assert.match(source, /openApiIptMemberStatus/);
  assert.match(source, /serviceKey: key[\s\S]*ac_year: year/);
  assert.match(source, /pageNo <= 10[\s\S]*numOfRows: 300/);
  assert.match(source, /parsererror/);
  assert.match(source, /if \(!key\)[\s\S]*데이터 연결하기/);
  assert.match(source, /조회하지 못했습니다[\s\S]*다시 조회/);
  assert.match(source, /cleaneye\.go\.kr[\s\S]*alio\.go\.kr/);
});
