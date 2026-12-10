import test from 'node:test';
import assert from 'node:assert/strict';
import {approvalStatus, approvalStatusSummary, AP_STATUS_NAME} from '../src/live/briefing.mjs';

test('결재 상태 글자를 종류와 괄호 이름으로 나눈다', () => {
  assert.deepEqual(approvalStatus({status: '결재중(홍길동)'}), {kind: 'going', label: '결재중', who: '홍길동'});
  assert.deepEqual(approvalStatus({status: '결재완료(김철수)'}), {kind: 'done', label: '결재완료', who: '김철수'});
  assert.equal(approvalStatus({status: '반려(김철수)'}).kind, 'rejected');
  assert.equal(approvalStatus({status: '회수'}).kind, 'rejected');
  assert.equal(approvalStatus({status: '임시보관'}).kind, 'draft');
  assert.equal(approvalStatus({status: '상신대기'}).kind, 'draft');
  assert.equal(approvalStatus({status: '접수대기'}).kind, 'wait');
  assert.equal(approvalStatus({status: '진행중', statusCode: '002'}).kind, 'going');
  assert.equal(approvalStatus({status: '', statusCode: '008'}).kind, 'done');
  assert.deepEqual(approvalStatus(null), {kind: 'wait', label: '', who: ''});
});

test('상태 요약은 종류가 둘 이상일 때만 multi', () => {
  const going = {status: '결재중(가)'}, done = {status: '결재완료(나)'};
  assert.equal(approvalStatusSummary([going, going]).multi, false);
  assert.equal(approvalStatusSummary([]).multi, false);
  const s = approvalStatusSummary([going, done, done, {status: '반려'}, {status: '기타'}]);
  assert.deepEqual(s.count, {going: 1, done: 2, rejected: 1, draft: 0, other: 1});
  assert.deepEqual(s.kinds, ['going', 'done', 'rejected']);
  assert.equal(s.multi, true);
  assert.equal(AP_STATUS_NAME.rejected, '반려·회수');
});
