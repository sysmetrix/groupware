import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const src = readFileSync(new URL('../src/live/wc/27-attendance-request.js', import.meta.url), 'utf8');
const code = src.slice(src.indexOf('  async function attCapturePopup('), src.indexOf('  // 실제 선택창은'));
const visible = () => ({width: 10, height: 10});
async function run(kind) {
  const auto = {allow:false}; let clicks = 0, approvals = 0, polls = 0;
  const popup = {document:{}};
  const w = {open: () => popup};
  const button = {innerText:'확인', disabled:false, getBoundingClientRect:visible, click() { assert.equal(auto.allow,true); clicks++; w.open(); }};
  const dialog = {innerText:kind === 'other' ? '다른 확인 필독사항' : '본인은 연장근무를 확인하고 본인의 자의에 따라 동의 필독사항', getBoundingClientRect:visible, querySelectorAll:() => kind === 'buttons' ? [button,button] : [button]};
  w.document = {querySelectorAll:() => kind === 'duplicate' ? [dialog,dialog] : [dialog]};
  const waitFor = async pred => { for (let i=0;i<5;i++) { polls++; if (pred()) return true; } return false; };
  const capture = vm.runInNewContext('('+code.trim()+')',{AUTO:auto, waitFor});
  const original = w.open;
  const result = await capture(w, {}, {click(){ approvals++; assert.equal(auto.allow,true); }});
  assert.equal(w.open,original); assert.equal(auto.allow,false); assert.equal(approvals,1);
  return {result, clicks, popup, polls};
}
test('연장근무 동의창을 한 번 확인하고 이어진 팝업을 포착한다', async () => { const x=await run('consent'); assert.equal(x.result,x.popup); assert.equal(x.clicks,1); });
test('다른 경고 또는 모호한 확인창은 누르지 않는다', async () => { for (const kind of ['other','duplicate','buttons']) { const x=await run(kind); assert.equal(x.result,null); assert.equal(x.clicks,0); } });
