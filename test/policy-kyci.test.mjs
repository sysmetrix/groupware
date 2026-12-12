import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = p => JSON.parse(readFileSync(new URL('../src/pages/' + p, import.meta.url)));
const idx = read('policy-kyci.json');
const set = id => read('kyci/' + id + '.json');

test('상담·복지 자료 31종이 모두 있고 열 수와 행 수가 맞는다', () => {
  assert.equal(idx.sets.length, 31);
  assert.equal(new Set(idx.sets.map(s => s.id)).size, 31);
  for (const s of idx.sets) {
    const f = set(s.id);
    assert.equal(f.rows.length, s.n, s.id);
    assert.ok(f.rows.length && f.rows.every(r => r.length === f.cols.length), s.id);
  }
});

test('개인 단위 기록 두 자료는 번호·검사 결과문 없이 건수로 묶고 합계가 원본과 같다', () => {
  const a = set('15152846'), b = set('15153570');
  assert.equal(a.rows.reduce((n, r) => n + Number(r[5]), 0), 8361);
  assert.equal(b.rows.reduce((n, r) => n + Number(r[6]), 0), 30246);
  for (const f of [a, b]) for (const c of ['접수번호', '대상자관리번호', '사용자연번', '웹심리검사결과', '웹심리검사명']) assert.ok(!f.cols.includes(c), c);
});

test('시설·기관 자료: 원본 행 수 그대로, 부천시 기관이 있고 지도·누리집 주소는 http(s)만', () => {
  const want = {'15088388': 239, '15088280': 222, '15154140': 602};
  for (const [id, n] of Object.entries(want)) {
    const f = set(id), m = f.map;
    assert.equal(f.rows.length, n);
    assert.equal(f.kind, 'facility');
    for (const r of f.rows) assert.ok(!r[m.url] || /^https?:\/\//.test(r[m.url]), id);
  }
  const center = set('15088388');
  const bc = center.rows.find(r => r[2] === '부천시');
  assert.equal(bc[0], '부천시청소년상담복지센터');
  assert.ok(Number(bc[center.map.lat]) > 37 && Number(bc[center.map.lon]) > 126);
  assert.ok(set('15154140').rows.filter(r => /^경기.* 부천/.test(r[5])).length >= 4);
});

test('원본이 큰 자료도 줄이지 않았다', () => {
  assert.equal(set('15009633').rows.length, 1999);
  assert.equal(set('15040119').rows.length, 5592);
  assert.equal(set('15152524').rows.length, 4199);
  assert.deepEqual(set('15167728').rows.at(-1), ['2025', '135523', '5377322']);
  for (const id of ['15009633', '15152158']) { const f = set(id); assert.ok(f.rows.every(r => !r[f.link.u] || /^https?:\/\//.test(r[f.link.u]))); }
});
