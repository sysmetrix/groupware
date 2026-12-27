import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const src = readFileSync(new URL('../src/live/wc/attendance/attendance.js', import.meta.url), 'utf8');
test('근태의 사용 연차는 결재 중인 만큼이 들어 있음을 함께 적는다', () => {
  const line = src.split('\n').find(l => l.includes('const leaveUsedText ='));
  const text = runInNewContext(line + '\nleaveUsedText;', {fmtDays: n => `${n}일`});
  assert.equal(text({used: 11, breakdown: {inApproval: 0.5}}), '사용 11일(결재 중 0.5일 포함)');
  assert.equal(text({used: 11, breakdown: {inApproval: 0}}), '사용 11일');
  assert.equal(text({used: 11}), '사용 11일');
  assert.equal(src.split('leaveUsedText(lv)').length - 1, 2);
});
