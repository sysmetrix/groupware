import test from 'node:test';
import assert from 'node:assert/strict';
import {expandPlanned} from '../src/live/attendance-model.mjs';
const opt = {fromYmd:'20261211', toYmd:'20261211', todayYmd:'20261211'};
const original = {empCd:'1', korNm:'가나다', atNm:'관외출장', startDt:'20261211', endDt:'20261211', startTm:'0900', endTm:'1800', appTm:480, appDy:1, appDt:'20261201', appSq:'1', approState:'1'};
const cancel = {...original, appTm:-480, appDy:-1, appDt:'20261210', appSq:'2'};
test('승인된 취소는 정확히 대응하는 원 신청만 제외하고 다른 휴가는 유지', () => {
  const leave = {...original, atNm:'대체휴가', appSq:'3'};
  assert.deepEqual(expandPlanned([original, cancel, leave],opt).map(x=>x.item), ['대체휴가']);
});
test('미승인 취소는 원 신청을 숨기지 않으며 취소 행을 일정으로 표시하지 않는다', () => {
  assert.equal(expandPlanned([original, {...cancel, approState:'0'}],opt).length, 1);
});
test('취소 대응이 불확실하거나 동명이인·시간이 다르면 원 신청을 지우지 않는다', () => {
  assert.equal(expandPlanned([original, {...original, appSq:'4'}, cancel],opt).length, 2);
  assert.equal(expandPlanned([original, {...cancel, empCd:'2'}],opt).length, 1);
  assert.equal(expandPlanned([original, {...cancel, startTm:'1000'}],opt).length, 1);
});
