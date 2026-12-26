import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const src = readFileSync(new URL('../src/live/wc/chat/tools-todo.js', import.meta.url), 'utf8');
test('예상 집행률은 마감 후 계획과 결의 확인 전 다른 사업의 확정 수치를 내지 않는다', async () => {
  const tools = {};
  runInNewContext(src, {chatRegisterTool: x => { tools[x.name] = x; }});
  for (const project of ['', '존재하지 않는 사업', 'A201']) {
    const r = await tools.budget_forecast.run({project});
    assert.equal(r.ok, false);
    assert.match(r.text, /확정하지 않습니다/);
    assert.equal(r.data, undefined);
    assert.equal(r.cards[0].view, 'budget');
  }
});
