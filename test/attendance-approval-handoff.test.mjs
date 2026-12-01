import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const src = readFileSync(new URL('../src/live/wc/27-attendance-request.js', import.meta.url), 'utf8');
const tail = src.slice(src.indexOf('    const bad = steps.filter(s => !s.ok).length, fill'), src.indexOf('    return out;\n  }') + '    return out;'.length);
function finish(steps) {
  const ctx = {ATT_FORM: {leave:'휴가'}, logActionRecord: x => x, overlayYield: () => true, hm: () => '', S: {}, $: () => ({}), esc: String, ic: () => ''};
  return vm.runInNewContext('(function(steps,spec){'+tail+'})',ctx)(steps,{type:'leave',from:'2026-12-02',kind:'연차'});
}
const fill = [{name:'양식 열기',ok:true,keep:1},{name:'기간',ok:true}];
test('신청·팝업·기록물철을 모두 확인한 경우만 성공', () => {
  const done = [{name:'신청완료',ok:true,keep:1},{name:'전자결재 팝업',ok:true,keep:1},{name:'기록물철',ok:true,keep:1}];
  assert.equal(finish([...fill,...done]).status,'success');
  for (const i of [0,1,2]) assert.equal(finish([...fill,...done.filter((_,j)=>i!==j)]).status,'partial');
});
test('신청완료 결과 미확인은 재시도 위험이 있는 부분 완료', () => {
  const result=finish([...fill,{name:'신청완료',ok:false,keep:1},{name:'중단',ok:false,keep:1}]);
  assert.equal(result.status,'partial'); assert.equal(result.submitAttempted,true); assert.equal(result.submitVerified,false);
});
test('기록물철은 명시 선택 필수이며 화면을 생략하지 않는다', () => {
  assert.match(src,/기록물철을 선택해 주세요/);
  assert.match(src,/근무상황부\(전략기획부\)/); assert.match(src,/근무상황부\(경영지원부\)/);
  assert.match(src,/const spec = await askAttendance\(st, model\)/);
});
test('실패나 중복이 있으면 신청하지 않으며 단계별 한번만 실행', () => {
  assert.match(src,/steps\.some\(s => !s\.ok\) \|\| AUTO\.blocked\.length/);
  assert.equal((src.match(/submit\.click\(\)/g)||[]).length,1);
  assert.equal((src.match(/approval\.click\(\)/g)||[]).length,1);
  assert.match(src,/finally \{ AUTO\.allow = false; \}/);
  assert.match(src,/팝업을 감지하지 못했습니다/);
  assert.match(src,/!vis\(dialog\) && String\(inp\.value \|\| ''\)\.includes\(spec\.binder\)/);
  assert.doesNotMatch(src,/btn\('결재'\)/);
});

function popupHarness(fn) {
  const start=src.indexOf('  async function attCapturePopup('), end=src.indexOf('  async function fillAttendanceForm(',start);
  const auto={allow:false}; const ctx={AUTO:auto, waitFor:async pred=>{ await new Promise(resolve=>setTimeout(resolve,15)); return pred(); }, setTimeout};
  const capture=vm.runInNewContext('('+src.slice(start,end).trim()+')',ctx);
  const popup={document:{}}; let opened=0;
  const w={open(){opened++; return fn==='blocked'?null:popup;}}, root={open(){throw Error('unexpected');}};
  const orig=w.open; let clicks=0;
  const approval={click(){clicks++; assert.equal(auto.allow,true); if(fn==='throw') throw Error('click error'); if(fn==='async') setTimeout(()=>w.open(),1); else w.open(); }};
  return {capture,w,root,approval,orig,auto,popup,get clicks(){return clicks;},get opened(){return opened;}};
}
test('실제 window.open 포착은 동기·비동기 팝업을 보존하고 원래 함수를 복원', async () => {
  for (const kind of ['sync','async']) { const h=popupHarness(kind); assert.equal(await h.capture(h.w,h.root,h.approval),h.popup); assert.equal(h.clicks,1); assert.equal(h.w.open,h.orig); assert.equal(h.auto.allow,false); }
});
test('차단·예외 시 재클릭하지 않고 원래 함수와 가드를 복원', async () => {
  const a=popupHarness('blocked'); assert.equal(await a.capture(a.w,a.root,a.approval),null); assert.equal(a.clicks,1); assert.equal(a.w.open,a.orig); assert.equal(a.auto.allow,false);
  const b=popupHarness('throw'); await assert.rejects(b.capture(b.w,b.root,b.approval),/click error/); assert.equal(b.clicks,1); assert.equal(b.w.open,b.orig); assert.equal(b.auto.allow,false);
});

test('실제 GW 휴가 버튼 선택 클래스만 선택된 것으로 확인', () => {
  const match=src.match(/    const selectedChoice = (.*);/); assert.ok(match);
  const selected=vm.runInNewContext('('+match[1]+')');
  const make=className=>({className,disabled:false,getAttribute:()=>null,querySelector:()=>null});
  assert.equal(selected(make('OBTButton_root__k2YuT OBTButtonGroup_button__ZYgcB OBTButtonGroup_focus__ZYgcB')),true);
  assert.equal(selected(make('OBTButton_root__k2YuT OBTButtonGroup_button__ZYgcB')),false);
});
