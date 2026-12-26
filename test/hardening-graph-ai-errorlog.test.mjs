import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {loadWc, analyze} from '../scripts/lib/wc-analyze.mjs';

// v1.69 다듬기: 코드 그래프의 동적 data-act 인식, 설정 AI 상태 즉시 반영, 반복 오류 기록 줄이기
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const wc = f => readFileSync(path.join(root, 'src', 'live', 'wc', f), 'utf8');

test('코드 그래프: data-act="${prefix}Csv"처럼 앞부분을 넣어 만드는 단추도 처리기와 이어진 것으로 본다', async () => {
  const res = analyze(await loadWc(root));
  for (const a of ['cduCsv', 'etxCsv', 'cduCustom', 'etxCustom']) assert.ok(!res.handlersNoTrigger.includes(a), `${a} 오탐`);
  assert.deepEqual(res.handlersNoTrigger, []);
});

test('설정: AI 연결 줄은 확장 답이 늦게 와도 그 줄만 고친다', () => {
  const settings = wc('settings/report-settings.js'), ai = wc('chat/ai.js');
  assert.match(settings, /data-live="ai-line"/);
  assert.match(ai, /function aiStatusPaint\(\)/);
  assert.match(ai, /\$\('\[data-live="ai-line"\]'\)/);
  assert.equal((ai.match(/aiStatusPaint\(\);/g) || []).length >= 2, true, '성공·실패 모두에서 고친다');
});

test('오류 기록: 화면이 안 뜨는 동안의 같은 오류는 한 번만, 배포 직후 404는 한 번 봐준다', () => {
  const data = wc('core/data.js'), gov = wc('safety/governance.js');
  assert.match(data, /e\.code === 'APP_NOT_LOADED' \|\| e\.code === 'NOT_LOGGED_IN'/);
  assert.match(data, /waiting && S\.notLoadedLogged/);
  assert.match(data, /S\.notLoadedTries = 0; S\.notLoadedLogged = false;/);
  assert.match(gov, /\/HTTP 404\$\/\.test\(msg\) && !S\.upd404/);
  assert.match(gov, /S\.upd404 = false;/);
});
