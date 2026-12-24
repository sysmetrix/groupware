import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const src=readFileSync(new URL('../src/live/wc/drafting/result-review.js',import.meta.url),'utf8');
function setup(confirmAnswer=false) {
  const handlers={}, win={}, inputs=Array.from({length:5},()=>({value:'',dataset:{},classList:{add(){},remove(){}},addEventListener(k,f){this[k]=f}}));
  const title={value:'기본 제목',focus(){}}, body={value:''}, status={}, meta={checked:false}, cancel={}, apply={}, rebuild={};
  const modal={}, dlg={isConnected:true,parentElement:modal,querySelectorAll(s){return s==='[data-fact]'?inputs:[]},querySelector(s){return {'.ov-discard':asking?{}:null,'#rptTitle':title,'#rptBody':body,'#rptStatus':status,'#rptMeta':meta,'#rptCancel':cancel,'#rptApply':apply,'#rptRebuild':rebuild}[s]}};
  const ov={querySelector(){return dlg},addEventListener(k,f){handlers[k]=f},removeEventListener(k){delete handlers[k]}};
  let prompts=0,closed=0,calendar=false,asking=false,mutation;
  const ctx={S:{},$:()=>ov,dpIsOpen:()=>calendar,esc:x=>x,R:{planToResultTitle:()=> '기본 제목',planFacts:()=>[]},resultReviewedBody:()=>({text:'기본 본문'}),confirm:()=>{prompts++;return confirmAnswer},window:{addEventListener(k,f){win[k]=f},removeEventListener(k){delete win[k]}},MutationObserver:class{constructor(f){mutation=f} observe(){} disconnect(){}},closeOverlay(){closed++;dlg.isConnected=false}};
  const run=vm.runInNewContext(src+'\nreviewResultDraft',ctx);const result=run({title:'계획',body:''},{scope:'',sources:[],suggestions:[]},null);
  const event=(extra={})=>({preventDefault(){},stopPropagation(){},...extra});
  return {result,inputs,title,body,meta,cancel,apply,rebuild,handlers,win,modal,event,setCalendar(v){calendar=v},setAsking(v){asking=v},replaceOverlay(){dlg.isConnected=false;mutation()},get prompts(){return prompts},get closed(){return closed}};
}
test('수정 전 Esc는 경고 없이 닫고 리스너를 해제한다',async()=>{const x=setup();x.win.keydown(x.event({key:'Escape'}));assert.equal(await x.result,null);assert.equal(x.prompts,0);assert.equal(x.closed,1);assert.equal(x.win.keydown,undefined);assert.equal(x.handlers.click,undefined)});
test('실적, 제목, 본문, 분류 변경 시 취소 거부하면 보존한다',async()=>{for(const field of ['fact','title','body','meta']){const x=setup();if(field==='fact')x.inputs[0].value='수정';if(field==='title')x.title.value='수정';if(field==='body')x.body.value='수정';if(field==='meta')x.meta.checked=true;x.win.keydown(x.event({key:'Escape'}));assert.equal(x.prompts,1);assert.equal(x.closed,0);assert.ok(x.win.keydown);}});
test('바깥 클릭과 명시적 취소는 변경 내용을 확인하며 승인 시 닫는다',async()=>{for(const how of ['outside','cancel']){const x=setup(true);x.title.value='수정';if(how==='outside')x.handlers.click(x.event({target:x.modal}));else x.cancel.onclick();assert.equal(await x.result,null);assert.equal(x.prompts,1);assert.equal(x.closed,1)}});
test('검토 반영은 기존 검증을 거치고 확인창 없이 결과만 반환한다',async()=>{const x=setup();x.title.value='검토 제목';x.body.value='검토 본문';x.apply.onclick();const out=await x.result;assert.equal(out.title,'검토 제목');assert.equal(out.body.text,'검토 본문');assert.equal(x.prompts,0);assert.equal(x.closed,1)});

test('한글 조합 중 Esc는 가로채지 않고 검토창을 유지한다',()=>{for(const prop of [{isComposing:true},{keyCode:229}]){const x=setup();x.title.value='편집';let prevented=false,stopped=false;x.win.keydown({key:'Escape',...prop,preventDefault(){prevented=true},stopPropagation(){stopped=true}});assert.equal(prevented,false);assert.equal(stopped,false);assert.equal(x.prompts,0);assert.equal(x.closed,0)}});
test('달력 또는 별도 상위 대화가 열리면 Esc는 넘긴다',()=>{for(const kind of ['calendar','dialog']){const x=setup();x.title.value='편집';if(kind==='calendar')x.setCalendar(true);let prevented=false,stopped=false;const e={key:'Escape',preventDefault(){prevented=true},stopPropagation(){stopped=true},composedPath(){return [{closest(){return kind==='dialog'?{}:null}}]}};x.win.keydown(e);assert.equal(prevented,false);assert.equal(stopped,false);assert.equal(x.prompts,0);assert.equal(x.closed,0)}});
test('명령 팔레트 및 작업센터 닫기 단축키는 검토 중 차단한다',()=>{for(const props of [{ctrlKey:true,code:'KeyK'},{metaKey:true,code:'KeyK'},{altKey:true,code:'Backquote'}]){const x=setup();x.title.value='편집';let prevented=false,stopped=false;x.win.keydown({...props,preventDefault(){prevented=true},stopPropagation(){stopped=true}});assert.equal(prevented,true);assert.equal(stopped,true);assert.equal(x.closed,0)}});
test('외부 오버레이 교체는 이미 발생한 뒤 감지되므로 복구하지 않고 종료한다',async()=>{const x=setup();x.title.value='미저장';x.replaceOverlay();assert.equal(await x.result,null);assert.equal(x.prompts,0);assert.equal(x.closed,0);assert.equal(x.win.keydown,undefined)});
test('전역 핸들러는 결과 검토 위 상위 대화의 Esc를 넘기고 달력은 기존 처리한다',()=>{const keys=readFileSync(new URL('../src/live/wc/core/timers-keys.js',import.meta.url),'utf8');const fn=keys.slice(keys.indexOf('  function handleKey(e) {'),keys.indexOf("  root.addEventListener('keyup'"));let stopped=0,calendar=false,calendarCalls=0;const ctx={$:()=>({}),dpIsOpen:()=>calendar,dpKey:()=>calendarCalls++,S:{},root:{}};const run=vm.runInNewContext(fn+'\nhandleKey',ctx);const target={closest:()=>({classList:{contains:()=>false}})};const e={key:'Escape',composedPath:()=>[target],stopPropagation(){stopped++},preventDefault(){}};run(e);assert.equal(stopped,0);assert.equal(calendarCalls,0);calendar=true;run(e);assert.equal(stopped,1);assert.equal(calendarCalls,1)});

test('물음 줄이 떠 있으면 Esc와 바깥 클릭을 공통 처리에 맡겨 두 번 묻지 않는다',()=>{
  const x=setup();x.title.value='편집';x.setAsking(true);let stopped=0;const e={key:'Escape',target:x.modal,preventDefault(){},stopPropagation(){stopped++}};
  x.win.keydown(e);x.handlers.click(e);assert.equal(stopped,0);assert.equal(x.prompts,0);assert.equal(x.closed,0);
  x.setAsking(false);x.win.keydown(e);assert.equal(x.prompts,1);
});
test('단추로 채운 실적도 적던 내용으로 표시한다',()=>{const x=setup();x.modal.dataset={};x.inputs[0].value='반영값';x.inputs[0].input({target:x.inputs[0]});assert.equal(x.modal.dataset.touched,'1')});
