import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const d = JSON.parse(readFileSync(new URL('../src/pages/policy-kyci.json', import.meta.url)));
test('상담·복지 출처 31종과 공개 집계·서지의 형식을 유지한다', () => {
  const ids = new Set(d.catalog.map(([id]) => id));
  assert.equal(d.catalog.length, 31);
  assert.equal(ids.size, 31);
  assert.ok(ids.has('15009633'));
  assert.ok(d.biblio.length >= 1998);
  assert.ok(d.biblio.every(([name, , url]) => name && (!url || /^https:\/\/www\.kyci\.or\.kr\//.test(url))));
  assert.equal(d.stats.length, 6);
  for (const [id, , [head, ...rows]] of d.stats) {
    assert.ok(ids.has(id));
    assert.ok(rows.length && rows.every(r => r.length === head.length));
  }
  assert.deepEqual(d.stats.find(([id]) => id === '15167728')[2].at(-1), ['2025', '135523', '5377322']);
});
