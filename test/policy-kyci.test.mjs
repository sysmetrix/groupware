import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import zlib from 'node:zlib';
const idx = JSON.parse(readFileSync(new URL('../src/pages/policy-kyci.json', import.meta.url)));
const load = f => JSON.parse(zlib.gunzipSync(readFileSync(new URL('../src/pages/kyci/' + f + '.json.gz', import.meta.url))));
const fac = load('fac');

test('목록과 자료 파일: 모든 표가 열 수·행 수가 맞고 영역이 있다', () => {
  assert.ok(idx.sets.length >= 70);
  assert.equal(new Set(idx.sets.map(s => s.id)).size, idx.sets.length);
  const secs = new Set(idx.secs.map(s => s.id));
  for (const s of idx.sets) {
    assert.ok(secs.has(s.sec), s.id);
    const f = load(s.id);
    assert.equal(f.rows.length, s.n, s.id);
    assert.ok(f.rows.length && f.rows.every(r => r.length === f.cols.length), s.id);
  }
  assert.ok(idx.docs.length >= 30 && idx.docs.every(d => /^\d+$/.test(d[0])));
});

test('개인 단위 기록 두 자료는 번호·검사 결과문 없이 건수로 묶고 합계가 원본과 같다', () => {
  const a = load('15152846'), b = load('15153570');
  assert.equal(a.rows.reduce((n, r) => n + Number(r[5]), 0), 8361);
  assert.equal(b.rows.reduce((n, r) => n + Number(r[6]), 0), 30246);
  for (const f of [a, b]) for (const c of ['접수번호', '대상자관리번호', '사용자연번', '웹심리검사결과', '웹심리검사명']) assert.ok(!f.cols.includes(c), c);
});

test('큰 자료도 줄이지 않았다', () => {
  assert.equal(load('15009633').rows.length, 1999);
  assert.equal(load('15040119').rows.length, 5592);
  assert.equal(load('15152524').rows.length, 4199);
  assert.equal(load('15171752').rows.length, 29231);
  assert.deepEqual(load('15167728').rows.at(-1), ['2025', '135523', '5377322']);
});

test('시설 허브: 유형·지역·재단 운영·좌표·주소가 올바르다', () => {
  assert.deepEqual(Object.keys(fac.types), ['cnsl', 'drm', 'shl', 'ind', 'trn']);
  assert.equal(idx.fac.n, fac.rows.length);
  assert.ok(fac.rows.length > 1200);
  const sidos = new Set(['서울', '부산', '대구', '인천', '대전', '울산', '세종', '경기', '강원', '충북', '충남', '전북', '경북', '경남', '제주', '전남광주']);
  for (const r of fac.rows) {
    assert.equal(r.length, 12);
    assert.ok(fac.types[r[0]], r[2]);
    assert.ok(sidos.has(r[3]), r[2] + ' ' + r[3]);
    assert.ok(r[2] && r[5], r[2]);
    assert.ok(r[7] === '' || /^https?:\/\//.test(r[7]), r[2]);
    assert.ok(r[8] === '' || (r[8] > 33 && r[8] < 39 && r[9] > 124 && r[9] < 132), r[2]);
    assert.ok(Array.isArray(r[11]) && r[11].every(d => d.length === 2));
  }
  const names = new Set(fac.rows.filter(r => r[0] === 'trn').map(r => r[3] + r[4] + r[2]));
  assert.equal(names.size, fac.rows.filter(r => r[0] === 'trn').length, '수련시설은 이름이 겹치지 않는다');
  const bc = fac.rows.filter(r => r[3] === '경기' && r[4].startsWith('부천'));
  assert.deepEqual(bc.filter(r => r[10]).map(r => r[2]).sort(), ['고리울청소년센터', '부천시청소년상담복지센터', '부천시청소년센터', '부천시학교밖청소년지원센터', '부천여성청소년센터', '산울림청소년센터', '소사청소년센터'].sort());
  for (const t of ['cnsl', 'drm', 'shl', 'trn']) assert.ok(bc.some(r => r[0] === t), t);
  for (const t of Object.keys(fac.types)) for (const s of ['서울', '인천', '경기']) assert.ok(t === 'ind' || fac.rows.some(r => r[0] === t && r[3] === s), t + s);
});

test('시설 허브가 원본 자료를 빠짐없이 합쳤다', () => {
  const by = t => fac.rows.filter(r => r[0] === t).length;
  assert.ok(by('cnsl') >= 239 && by('drm') >= 222 && by('shl') >= 138 && by('ind') >= 15);
  assert.ok(by('trn') >= 580);
});
test('시설 식별자(시도|이름|시군구)는 겹치지 않는다', () => {
  const ids = fac.rows.map(r => r[3] + '|' + r[2] + '|' + r[4]);
  assert.equal(new Set(ids).size, ids.length);
});
