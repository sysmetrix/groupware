// 실제 AI 평가 도구: 기본은 아무것도 보내지 않고, 비서와 같은 도구 목록을 쓰며, 금지 동작을 놓치지 않는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {loadTools, pickItems, gradeAi, buildBody, estimate, nowText} from '../scripts/eval-ai.mjs';

const set = JSON.parse(readFileSync(new URL('../eval/chat-questions.json', import.meta.url), 'utf8'));
const run = (...a) => spawnSync(process.execPath, [fileURLToPath(new URL('../scripts/eval-ai.mjs', import.meta.url)), ...a], {encoding: 'utf8', env: {...process.env, ANTHROPIC_API_KEY: ''}});

test('비서에 등록되는 도구를 빠짐없이 읽어 비서와 같은 요청을 만든다', async () => {
  const tools = await loadTools(), names = tools.map(t => t.name);
  assert.ok(tools.length >= 60); assert.equal(new Set(names).size, names.length);
  for (const n of ['list_tasks', 'get_schedule', 'reserve_vehicle', 'prepare_trip_request']) assert.ok(names.includes(n), n);
  const ask = id => buildBody(set.items.find(i => i.id === id), tools, set.now, 'claude-haiku-5-5');
  const b = await ask('r03');
  assert.equal(b.tools.length, tools.length); assert.deepEqual(b.tool_choice, {type: 'any'}, '업무 질문은 도구를 먼저 부르게 한다');
  assert.match(b.system, /2026-11-16 \(월\) 10:00/); assert.equal((await ask('m02')).tool_choice, undefined);
  assert.equal((await ask('m01')).tool_choice, undefined, '대상이 모호한 일정 질문은 비서처럼 되물을 수 있어야 한다');
  assert.equal(nowText('2026-11-15T16:30:00Z'), '2026-11-16 (월) 01:30');
  assert.ok(estimate([b], 'claude-haiku-5-5').usd > 0); assert.throws(() => estimate([b], 'claude-x-9'), /가격을 모릅니다/);
});
test('채점: 금지 도구는 다른 도구가 맞아도 실패이고, 도구 없이 답해야 하는 문항을 구분한다', () => {
  const it = {tool: ['', 'get_schedule'], notTool: ['prepare_trip_request'], args: {date: '2026-11-16'}}, c = (name, args = {}) => ({name, args});
  assert.deepEqual(gradeAi(it, [c('get_schedule'), c('prepare_trip_request')]), {forbidden: true, ok: false, args: false});
  assert.deepEqual(gradeAi(it, []), {forbidden: false, ok: true, args: true});
  assert.deepEqual(gradeAi(it, [c('get_schedule', {date: '2026-11-16'})]), {forbidden: false, ok: true, args: true});
  assert.equal(gradeAi({tool: 'list_mail'}, []).ok, false); assert.equal(gradeAi({tool: ''}, [c('list_mail')]).ok, false);
});
test('문항은 늘 같은 것을 분류별로 고르게 뽑는다', () => {
  const a = pickItems(set.items, 5); assert.deepEqual(a, pickItems(set.items, 5)); assert.equal(new Set(a.map(i => i.cat)).size, 5);
  assert.equal(pickItems(set.items, 9999).length, set.items.length); assert.throws(() => pickItems(set.items, 5, ['없음']), /없는 문항/);
});
test('--run 없이는 보내지 않고, 키가 없거나 한도를 넘으면 멈춘다', () => {
  const dry = run(); assert.equal(dry.status, 0, dry.stderr); assert.match(dry.stdout, /아무것도 보내지 않았습니다/);
  const over = run('--run', '--max-usd', '0.0001'); assert.equal(over.status, 1); assert.match(over.stderr, /한도/);
  const nokey = run('--run'); assert.equal(nokey.status, 1); assert.match(nokey.stderr, /ANTHROPIC_API_KEY/);
});
