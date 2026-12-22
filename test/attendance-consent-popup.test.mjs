import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
// v1.207: 연장근무 동의(본인의 자의에 따라 신청)는 본인이 누른다. 비서는 창이 열린 것을 알리고 기다리기만 한다.
const src = readFileSync(new URL('../src/live/wc/attendance/request.js', import.meta.url), 'utf8');
const code = src.slice(src.indexOf('  async function attCapturePopup('), src.indexOf('  // 실제 선택창은'));
const visible = () => ({width: 10, height: 10});
async function run(kind) {
  const auto = {allow: false}, toasts = []; let clicks = 0, approvals = 0, polls = 0, open = true;
  const popup = {document: {}};
  const w = {open: () => popup};
  const button = {innerText: '확인', disabled: false, getBoundingClientRect: visible, click() { clicks++; }};
  const dialog = {innerText: kind === 'other' ? '다른 확인 필독사항' : '본인은 연장근무를 확인하고 본인의 자의에 따라 동의 필독사항', getBoundingClientRect: visible, querySelectorAll: () => [button]};
  w.document = {querySelectorAll: () => (open ? [dialog] : [])};
  // 안내가 나온 뒤 사용자가 직접 [확인]을 누르거나(user), 창을 닫는다(cancel)
  const waitFor = async pred => { for (let i = 0; i < 6; i++) { polls++; if (toasts.length && polls > 3 && open) { if (kind === 'user') { open = false; w.open(); } if (kind === 'cancel') open = false; } if (pred()) return true; } return false; };
  const capture = vm.runInNewContext('(' + code.trim() + ')', {AUTO: auto, waitFor, toast: x => toasts.push(x)});
  const original = w.open;
  const result = await capture(w, {}, {click() { approvals++; assert.equal(auto.allow, true); if (kind === 'direct') w.open(); }});
  assert.equal(w.open, original); assert.equal(auto.allow, false); assert.equal(approvals, 1); assert.equal(clicks, 0, '비서는 동의 단추를 누르지 않는다');
  return {result, popup, toasts};
}
test('연장근무 동의창은 직접 누르라고 알리고, 사용자가 누르면 이어진 결재창을 잡는다', async () => {
  const x = await run('user'); assert.equal(x.result, x.popup); assert.equal(x.toasts.length, 1); assert.match(x.toasts[0], /직접 눌러/);
});
test('동의하지 않고 닫으면 결재창 없이 끝난다', async () => { const x = await run('cancel'); assert.equal(x.result, null); });
test('동의창이 없으면 안내 없이 바로 열린 결재창을 잡고, 다른 경고에는 손대지 않는다', async () => {
  const d = await run('direct'); assert.equal(d.result, d.popup); assert.equal(d.toasts.length, 0);
  const o = await run('other'); assert.equal(o.result, null); assert.equal(o.toasts.length, 0);
});
