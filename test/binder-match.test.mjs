// 기록물철 이름 맞추기: 경로·보존기간이 붙은 이름도 찾고, 같은 이름이 여럿이면 고르지 않는다. 이름은 지어낸 것이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {binderKey, binderMatch} from '../src/live/briefing.mjs';

test('binderKey keeps only the last name without the retention period', () => {
  assert.equal(binderKey('인사관리 > 직원교육'), '직원교육');
  assert.equal(binderKey('직원교육(5년)'), '직원교육');
  assert.equal(binderKey('사업 > 샘플 사업 운영 (10년)'), '샘플 사업 운영');
  assert.equal(binderKey('문서철(영구)'), '문서철');
  assert.equal(binderKey(''), '');
});

test('binderMatch finds the leaf for a path name and refuses ambiguous ones', () => {
  assert.deepEqual(binderMatch('인사관리 > 직원교육', ['회계', '직원교육', '샘플 운영']), {index: 1, why: 'normalized'});
  assert.deepEqual(binderMatch('직원교육', ['직원교육(5년)']), {index: 0, why: 'normalized'});
  assert.deepEqual(binderMatch('직원교육', ['직원교육(3년)', '직원교육']), {index: 1, why: 'exact'});
  assert.equal(binderMatch('직원교육', ['직원교육(3년)', '직원교육(5년)']).why, 'ambiguous');
  assert.equal(binderMatch('없는 철', ['직원교육']).why, 'missing');
  assert.equal(binderMatch('', ['직원교육']).why, 'empty');
});
