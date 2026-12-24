// 문제 있는 버전 거둬들이기: 배포 작업 쪽(어느 커밋을 배포할지, current.json 표시). PC 쪽은 update-withdrawn.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {parseWithdrawn, pickCommit, stampMeta} from '../scripts/withdraw.mjs';

const C = [{sha: 'd', version: '1.231.0'}, {sha: 'c', version: '1.230.0'}, {sha: 'b2', version: '1.229.0'}, {sha: 'b1', version: '1.229.0'}];

test('비어 있으면 평소대로 최신 커밋을 배포하고 배포 정보도 그대로다', () => {
  assert.deepEqual(parseWithdrawn(undefined), []);
  assert.equal(pickCommit(C, []).sha, 'd');
  const m = {version: '1.231.0', sha256: 'x'};
  assert.deepEqual(stampMeta(m, []), m);
});
test('거둬들인 버전은 건너뛰고 직전 버전의 마지막 커밋을 고른다', () => {
  assert.deepEqual(parseWithdrawn('v1.231.0, 1.230.0 1.230.0'), ['1.231.0', '1.230.0']);
  assert.equal(pickCommit(C, ['1.231.0']).sha, 'c');
  assert.equal(pickCommit(C, ['1.231.0', '1.230.0']).sha, 'b2');
  assert.equal(pickCommit(C, ['1.231.0', '1.230.0'], sha => sha !== 'b2').sha, 'b1', 'CI를 통과하지 못한 커밋은 건너뛴다');
  assert.deepEqual(stampMeta({version: '1.230.0'}, ['1.231.0']), {version: '1.230.0', withdrawn: ['1.231.0']});
});
test('잘못 적었거나 돌아갈 곳이 없으면 멈춘다', () => {
  for (const bad of ['1.230', 'latest', '1.230.0;x', '$(id)']) assert.throws(() => parseWithdrawn(bad), /올바르지 않습니다/);
  assert.throws(() => parseWithdrawn(Array.from({length: 21}, (_, i) => `1.0.${i}`).join(',')), /20개까지/);
  assert.throws(() => pickCommit(C, ['1.231.0', '1.230.0', '1.229.0']), /찾지 못했습니다/);
  assert.throws(() => pickCommit([{sha: 'x', version: ''}], []), /찾지 못했습니다/);
  assert.throws(() => stampMeta({version: '1.230.0'}, ['1.230.0']), /멈췄습니다/);
});
test('배포 작업은 돌아갈 커밋의 CI를 확인하고, 거둬들이는 배포로는 릴리스를 만들지 않는다', () => {
  const y = fs.readFileSync(new URL('../.github/workflows/pages.yml', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.match(y, /GW_WITHDRAWN: \$\{\{ vars\.GW_WITHDRAWN \}\}/);
  const at = s => { const i = y.indexOf(s); assert.ok(i > 0, s); return i; };
  assert.ok(at('REPO: ${{ github.repository }}\n          SHA: ${{ needs.gate.outputs.sha }}\n        run: |\n          cp scripts/withdraw.mjs') < at('withdraw.mjs" pick') && at('withdraw.mjs" pick') < at('git checkout --detach "$REF"'));
  assert.match(y, /pages\.yml\/runs\?head_sha=\$SHA&event=workflow_dispatch/, '나중에 시작한 실행이 있으면 그 실행에 맡긴다');
  assert.ok(at('git checkout --detach "$REF"') < at('npm run live:build') && at('run: node scripts/quick-install-page.mjs') < at('withdraw.mjs" stamp') && at('withdraw.mjs" stamp') < at('upload-pages-artifact'));
  assert.match(y, /needs\.build\.outputs\.back != 'true'/);
});
