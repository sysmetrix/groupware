// 조용한 실패 감사(2026-12-13): 이름으로 사람을 찾은 뒤 전화를 조직도 구성원 목록에서 채우는 보조 단계가 실패하면
// '전화가 등록되어 있지 않습니다'(없다는 사실)가 아니라 '확인하지 못했습니다'(읽지 못함)로 알린다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const src = readFileSync(new URL('../src/live/wc/chat/find.js', import.meta.url), 'utf8');
const m = src.match(/\{ const def = CHAT_TOOLS\.get\('lookup_person'\);[\s\S]*?\n  \}; \} \}/);
assert.ok(m, '전화 채우기 조각을 찾는다');

function run({orgTree, orgMembers, base}) {
  const def = {run: async () => base};
  const ctx = {CHAT_TOOLS: new Map([['lookup_person', def]]), orgTree, orgMembers, telOf: x => x.tel || '', chatCut: s => s};
  vm.runInNewContext(m[0], ctx);
  return def.run({name: '가나다 과장'}, {});
}
const base = {ok: true, text: '가나다 과장 · 기획팀', data: {count: 1}};

test('조직도를 조회하지 못하면 전화가 없다고 하지 않고 확인하지 못했다고 알린다', async () => {
  const r = await run({base, orgTree: async () => { throw new Error('net'); }, orgMembers: async () => []});
  assert.match(r.text, /조직도를 조회하지 못해 전화를 확인하지 못했습니다/);
  assert.doesNotMatch(r.text, /등록되어 있지 않습니다/);
});

test('조직도를 읽었는데 전화가 비어 있으면 등록되어 있지 않다고 알린다', async () => {
  const r = await run({base, orgTree: async () => [{name: '기획팀', count: 1}], orgMembers: async () => [{name: '가나다', tel: '', work: ''}]});
  assert.match(r.text, /전화·내선이 등록되어 있지 않습니다/);
});

test('조직도에 해당 직원이 없으면 기존처럼 전화가 등록되어 있지 않다고 알린다', async () => {
  const r = await run({base, orgTree: async () => [{name: '다른팀', count: 1}], orgMembers: async () => []});
  assert.match(r.text, /조직도에 전화가 등록되어 있지 않습니다/);
});