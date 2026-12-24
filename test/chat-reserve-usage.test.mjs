// 비서 대화로 올린 자원 예약의 사용 기록: 확정을 눌러 올릴 때 시작 한 번, 결과 한 번. 자료는 모두 지어낸 것이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as B from '../src/live/briefing.mjs';
import * as CU from '../src/live/chat-understand.mjs';
import {OWNERS_SRC} from './lib/storage.mjs';

const source = readFileSync(new URL('../src/live/wc/chat/tools-act.js', import.meta.url), 'utf8');
async function card(reserve, more = {}) {
  const tools = new Map(), usage = [], sent = [];
  const c = {S: {}, R: {...B, cuJosa: CU.cuJosa}, chatRegisterTool: t => tools.set(t.name, t), allowed: () => true, chatDateArg: v => v, chatMd: v => v, logActionRecord() {}, logError() {},
    usageTask: id => { usage.push(id); return r => usage.push(r); },
    GW: {resourceList: async () => [{resSeq: '1', name: '예시 승용차', attr: '차량', apprYn: 'N', useYn: 'Y'}], resourceDetail: async () => ({apprYn: 'N', limitMin: 0}), resourceCheck: async () => ({}),
      reserveResource: async b => { assert.deepEqual(usage, ['reserve'], '올리기 전에 시작을 적는다'); sent.push(b); return reserve(); }}, ...more};
  vm.runInNewContext(OWNERS_SRC + '\n' + source, c);
  const res = await tools.get('reserve_vehicle').run({date: '2099-03-10', start: '15:00', end: '16:00', kind: 'car'}, {userText: ''});
  assert.deepEqual(usage, [], '카드를 만드는 것만으로는 세지 않는다');
  return {c, usage, sent, ok: res.cards[0].onConfirm};
}
const err = code => () => { throw Object.assign(new Error('예시'), {code}); };

test('저장을 다시 확인했을 때만 완료, 모르면 미확인, 저장 안 됨이 확실하면 실패', async () => {
  const cases = [[() => ({ok: true, identityVerified: true}), 'done'], [() => ({ok: true, verifiedAfterTimeout: true, identityVerified: true}), 'done'],
    [() => ({ok: true}), 'unsure'], [() => ({ok: true, identityVerified: 'Y'}), 'unsure'], [() => ({ok: true, verifiedAfterTimeout: true}), 'unsure'], [() => ({ok: false, identityVerified: true}), 'unsure'], [() => null, 'unsure'],
    ...['UNKNOWN', 'TIMEOUT', 'API_ERROR', undefined].map(x => [err(x), 'unsure']), [() => { throw null; }, 'unsure'],
    ...['CONFLICT', 'LIMIT', 'SAVE_FAILED', 'NO_GESTURE'].map(x => [err(x), 'fail'])];
  for (const [reserve, want] of cases) {
    const w = await card(reserve);
    try { await w.ok(); } catch { /* 결과 기록만 본다 */ }
    assert.deepEqual(w.usage, ['reserve', want], String(reserve)); assert.equal(w.sent.length, 1);
  }
});

test('결과를 남기다 예외가 나도 끝은 한 번 적히고, 권한이 꺼져 시작하지 못하면 세지 않는다', async () => {
  const boom = () => { throw new Error('예시'); };
  let w = await card(() => ({ok: true, identityVerified: true}), {logActionRecord: boom}); await assert.rejects(w.ok()); assert.deepEqual(w.usage, ['reserve', 'done']);
  w = await card(err('CONFLICT'), {logError: boom}); await assert.rejects(w.ok()); assert.deepEqual(w.usage, ['reserve', 'fail']);
  w = await card(() => ({ok: true})); w.c.allowed = () => false; assert.equal((await w.ok()).ok, false); assert.deepEqual(w.usage, []); assert.equal(w.sent.length, 0);
});
