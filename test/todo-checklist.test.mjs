import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {tdFromGw} from '../src/live/todo-plan.mjs';
const src = await fs.readFile(new URL('../src/live/wc/51-todo.js', import.meta.url), 'utf8');
const part = (a,b) => src.slice(src.indexOf(a),src.indexOf(b));

test('가상 하위 항목은 소유·생성·처리 권한이 모두 확인된 경우만 수정 가능', () => {
  const own = {loginUserTodoOwnerYn:'Y',loginUserTodoCreateYn:'Y',proccessYn:'Y'};
  const children = [own, {...own,loginUserTodoCreateYn:'N'}, {...own,proccessYn:'N'}, {...own,prjSeq:'p'}, {}];
  assert.deepEqual(tdFromGw({children}).checklist.map(c=>c.writable), [true,false,false,false,false]);
});

test('31개는 부모 생성 전에 거부하고 30개는 전부 전송', async () => {
  const calls=[];
  const ctx=vm.createContext({GW:{todoList(){},async todoCreate(x){calls.push(x);return {id:'td1'};}},R:{tdFromGw(){},tdMetaCompose(){return {ok:true,text:''}}},todoGwOk:()=>true,todoYmd:x=>x,todoLoad:async()=>{},logError(){}});
  vm.runInContext(part('  async function todoCreate(', '  // 고치기.'),ctx);
  const tooMany=await ctx.todoCreate({title:'가상',checklist:Array(31).fill('항목')});
  assert.equal(tooMany.ok,false); assert.equal(calls.length,0); assert.match(tooMany.text,/30개/);
  const ok=await ctx.todoCreate({title:'가상',checklist:Array(30).fill('항목')}); assert.equal(ok.ok,true); assert.equal(calls.length,31);
});

test('동시 토글은 한 번만 요청하고 실패는 표시하며 읽기 전용 항목은 쓰지 않음', async () => {
  let reject, calls=0;
  const c={id:'td2',title:'가상',done:false,writable:true}, parent={id:'td1',checklist:[c]};
  const TD={sel:'td1',complete:true}, HOME_ACTS={};
  const ctx=vm.createContext({TD,HOME_ACTS,root:{},GW:{todoSetDone(){calls++;return new Promise((_,r)=>{reject=r;});}},todoIsGwId:()=>true,todoFind:()=>parent,todoRefreshList(){},todoRefreshSections(){},todoLoad:async()=>{},todoFail:()=> '저장 실패'});
  vm.runInContext(part('  HOME_ACTS.tdSubToggle =', '  HOME_ACTS.tdSubDel ='),ctx);
  const a=HOME_ACTS.tdSubToggle({dataset:{id:'td2'}}); await HOME_ACTS.tdSubToggle({dataset:{id:'td2'}}); assert.equal(calls,1);
  reject(new Error('실패')); await a; assert.equal(TD.subErrors.td2,'저장 실패'); assert.equal(TD.subBusy.td2,undefined);
  parent.readonly=true; await HOME_ACTS.tdSubToggle({dataset:{id:'td2'}}); assert.equal(calls,1);
});

test('저장 성공 뒤 목록 읽기 실패는 잠금 유지, 성공적 재조회만 잠금 해제', async () => {
  const c={id:'td2',done:false,writable:true}, parent={id:'td1',checklist:[c]}; let calls=0, loadOk=false;
  const TD={sel:'td1',complete:true}, HOME_ACTS={};
  const ctx=vm.createContext({TD,HOME_ACTS,root:{},GW:{async todoSetDone(){calls++;}},todoIsGwId:()=>true,todoFind:()=>parent,todoRefreshList(){},todoRefreshSections(){},todoLoad:async()=>{TD.err=loadOk?'':'읽기 실패';return loadOk;},todoFail:()=>'', $:()=>null});
  vm.runInContext(part('  HOME_ACTS.tdSubToggle =', '  HOME_ACTS.tdSubDel =')+part('  HOME_ACTS.tdReload =', '  HOME_ACTS.tdFilter ='),ctx);
  await HOME_ACTS.tdSubToggle({dataset:{id:'td2'}}); assert.equal(TD.subUnknown.td2,true); assert.match(TD.subErrors.td2,/확인하지 못했습니다/);
  await HOME_ACTS.tdSubToggle({dataset:{id:'td2'}}); assert.equal(calls,1);
  await HOME_ACTS.tdReload(); assert.equal(TD.subUnknown.td2,true);
  loadOk=true; await HOME_ACTS.tdReload(); assert.equal(TD.subUnknown.td2,undefined);
  await HOME_ACTS.tdSubToggle({dataset:{id:'td2'}}); assert.equal(calls,2);
});

test('항목 추가 결과 미확인은 초안을 보존하고 재조회 전 중복 전송을 막는다', async () => {
  const TD={sel:'td1',complete:true}, HOME_ACTS={}, input={value:'보존할 가상 항목',disabled:false,focus(){}}; let calls=0;
  const ctx=vm.createContext({TD,HOME_ACTS,$:s=>s==='#tdeSub'?input:null,todoFind:()=>({readonly:false}),GW:{async todoCreate(){calls++;throw Object.assign(new Error('unknown'),{code:'UNKNOWN'});}},todoFail:()=> '목록 확인 필요',todoRefreshSections(){},todoLoad:async()=>true});
  vm.runInContext(part('  HOME_ACTS.tdSubAdd =', '  // 새 할 일을 쓰는 중'),ctx);
  await HOME_ACTS.tdSubAdd(); assert.equal(TD.subDraft,'보존할 가상 항목'); assert.equal(TD.subAddUncertain,true);
  await HOME_ACTS.tdSubAdd(); assert.equal(calls,1);
});


test('실제 todoLoad 실패와 불완전 조회는 복구 잠금을 해제하지 않는다', async () => {
  let mode='fail'; const TD={seq:0,complete:true,subUnknown:{td2:true},subAddUncertain:true}; const HOME_ACTS={};
  const ctx=vm.createContext({TD,HOME_ACTS,currentKey:'owner',GW:{async todoList(){if(mode==='fail') throw Error('읽기 실패'); return {todos:[],complete:mode==='complete'};}},todoGwOk:()=>true,todoNorm:x=>x,R:{},todoMirror(){},todoCacheSave(){},saveLocal(){},todoAlertSweep(){},todoRerender(){},logError(){},todoRefreshList(){},todoRefreshSections(){},$:()=>null});
  vm.runInContext(part('  async function todoLoad(', '  const todoNorm =')+part('  HOME_ACTS.tdReload =', '  HOME_ACTS.tdFilter ='),ctx);
  await HOME_ACTS.tdReload(); assert.equal(TD.err,'읽기 실패'); assert.equal(TD.subUnknown.td2,true);
  mode='incomplete'; await HOME_ACTS.tdReload(); assert.equal(TD.complete,false); assert.equal(TD.subAddUncertain,true);
  mode='complete'; await HOME_ACTS.tdReload(); assert.equal(TD.complete,true); assert.equal(TD.subUnknown.td2,undefined); assert.equal(TD.subAddUncertain,false);
});

test('30개 중 확정 실패와 UNKNOWN은 원문을 보존하고 나머지도 처리한다', async () => {
  let n=0; const ctx=vm.createContext({GW:{async todoCreate(){n++; if(n===5) throw Error('실패'); if(n===12) throw Object.assign(Error('불명'),{code:'UNKNOWN'}); return {id:'td1'};}},R:{tdMetaCompose:()=>({ok:true,text:''})},todoGwOk:()=>true,todoYmd:x=>x,todoLoad:async()=>false,logError(){}});
  vm.runInContext(part('  async function todoCreate(', '  // 고치기.'),ctx);
  const result=await ctx.todoCreate({title:'부모',checklist:Array.from({length:30},(_,i)=>`항목${i+1}`)});
  assert.equal(n,31); assert.equal(result.subFail,1); assert.equal(result.subUnk,1); assert.equal(result.remaining[0].title,'항목4'); assert.equal(result.remaining[1].title,'항목11'); assert.equal(result.remaining[1].uncertain,true);
});

test('체크리스트 부분 갱신 시 입력과 커서 및 포커스를 유지한다', () => {
  const TD={sel:'td1'}, old={value:'입력 보존',selectionStart:2,selectionEnd:4}, next={focus(){root.activeElement=this;},setSelectionRange(a,b){this.selectionStart=a;this.selectionEnd=b;}};
  const root={activeElement:old}; let current=old; const section={set innerHTML(v){this.html=v; current=next;}};
  const ctx=vm.createContext({TD,root,todoFind:()=>({}),todoChecklistHtml:()=>'<input>',todoLinksHtml:()=>'', $:s=>s==='#tdeCl'?section:s==='#tdeSub'?current:null});
  vm.runInContext(part('  function todoRefreshSections()', '  const todoDirtyField'),ctx); ctx.todoRefreshSections();
  assert.equal(TD.subDraft,'입력 보존'); assert.equal(root.activeElement,next); assert.equal(next.selectionStart,2); assert.equal(next.selectionEnd,4);
});

test('하위 항목 저장 중에는 확인 대화상자 없이 다른 화면으로 이동하지 않는다', async () => {
  const views=await fs.readFile(new URL('../src/live/wc/05-views.js',import.meta.url),'utf8');
  const code=views.slice(views.indexOf('  const go = v => {'),views.indexOf('\n  };',views.indexOf('  const go = v => {'))+5);
  const S={view:'mytodo'}, TD={subAdding:true,dirty:true}; let confirms=0;
  const ctx=vm.createContext({S,TD,viewAvailable:()=>true,toast(){},confirm(){confirms++;return true;}});
  vm.runInContext(code+'; globalThis.goTest=go;',ctx); assert.equal(ctx.goTest('home'),false); assert.equal(S.view,'mytodo'); assert.equal(confirms,0);
  TD.subAdding=false; TD.subBusy={td2:true}; assert.equal(ctx.goTest('home'),false); assert.equal(confirms,0);
});


test('체크 저장 후 같은 항목에 키보드 포커스를 복구한다', async () => {
  const old={dataset:{id:'td2',parent:'td1'}}, next={dataset:{id:'td2'},disabled:false,focus(){root.activeElement=this;}};
  const root={activeElement:old}, TD={sel:'',complete:true}, HOME_ACTS={}, parent={checklist:[{id:'td2',writable:true,done:false}]};
  const ctx=vm.createContext({TD,HOME_ACTS,root,S:{view:'mytodo'},$:()=>({querySelectorAll:()=>[next]}),GW:{async todoSetDone(){}},todoIsGwId:()=>true,todoFind:()=>parent,todoRefreshList(){},todoRefreshSections(){},todoLoad:async()=>true,todoFail:()=>''});
  vm.runInContext(part('  HOME_ACTS.tdSubToggle =', '  HOME_ACTS.tdSubDel ='),ctx); await HOME_ACTS.tdSubToggle(old); assert.equal(root.activeElement,next);
});


test('펼침은 부모 헤더와 포커스를 교체하지 않고 해당 하위 패널만 연다', () => {
  const TD={}, HOME_ACTS={}, panel={hidden:true}, siblingPanel={hidden:true}, classes=new Set();
  const item={querySelector(sel){assert.equal(sel,'.td-tree'); return panel;},classList:{toggle(name,on){if(on) classes.add(name); else classes.delete(name);}}};
  const header={dataset:{id:'td1'},closest(sel){assert.equal(sel,'.td-with-tree'); return item;},setAttribute(name,value){assert.equal(name,'aria-expanded'); this.expanded=value;}};
  const ctx=vm.createContext({TD,HOME_ACTS,todoRefreshList(){assert.fail('부모 헤더를 다시 그리면 안 됩니다');}});
  vm.runInContext(part('  HOME_ACTS.tdExpand =', '  HOME_ACTS.tdClose ='),ctx);
  HOME_ACTS.tdExpand(header);
  assert.equal(panel.hidden,false); assert.equal(header.expanded,'true'); assert.equal(TD.expanded.td1,true); assert.equal(classes.has('is-open'),true); assert.equal(siblingPanel.hidden,true);
  HOME_ACTS.tdExpand(header);
  assert.equal(panel.hidden,true); assert.equal(header.expanded,'false'); assert.equal(TD.expanded.td1,false); assert.equal(classes.has('is-open'),false);
});

test('할 일 부모에 완료·제목·펼침을 분리하고 0/4 진행과 연결된 하위 목록을 표시한다', () => {
  const TD={complete:true}, ctx=vm.createContext({TD,R:{tdState:()=>''},esc:s=>String(s).replaceAll('<','&lt;').replaceAll('"','&quot;'),ic:()=>'',todoImpBadge:()=>''});
  vm.runInContext(part('  function todoChecklistItem(', '  function todoListHtml()'),ctx);
  const parent={id:'td1',title:'<할 일>',canProgress:true,done:false,checklist:Array.from({length:4},(_,i)=>({id:`td${i+2}`,title:`항목 ${i+1}`,writable:true}))};
  const closed=ctx.todoRow(parent);
  assert.match(closed,/data-act="tdToggle".*data-act="tdSel".*data-act="tdExpand"/);
  assert.match(closed,/aria-expanded="false" aria-controls="td-tree-td1" aria-label="&lt;할 일> 체크리스트: 4개 중 0개 완료"/);
  assert.match(closed,/>0\/4</); assert.doesNotMatch(closed,/체크 0\/4/);
  assert.match(closed,/id="td-tree-td1" hidden>.*<ul class="td-tree-list"/);
  assert.equal((closed.match(/<li class="td-cl">/g)||[]).length,4);
  TD.expanded={td1:true}; parent.checklist[0].done=true;
  const opened=ctx.todoRow(parent);
  assert.match(opened,/td-with-tree is-open/); assert.match(opened,/aria-expanded="true".*>1\/4</);
  assert.match(opened,/id="td-tree-td1">/); assert.match(opened,/data-parent="td1" data-id="td2" checked/);
  assert.doesNotMatch(ctx.todoRow({...parent,checklist:[]}),/tdExpand|td-tree/);
});

test('하위 항목의 저장 중·권한·조회 실패·반영 불명·일반 오류를 구별한다', () => {
  const TD={complete:true}, ctx=vm.createContext({TD,esc:s=>String(s).replaceAll('<','&lt;'),ic:()=>''});
  vm.runInContext(part('  function todoChecklistItem(', '  function todoRow('),ctx);
  const parent={id:'td1'}, child={id:'td2',title:'<세부 작업>',writable:true};
  const render=(c=child,t=parent,opts={inList:true})=>ctx.todoChecklistItem(t,c,opts);
  assert.match(render(),/type="checkbox"/); assert.doesNotMatch(render(),/disabled|tdSubDel/); assert.match(render(),/&lt;세부 작업>/);
  assert.match(render({...child,writable:false}),/disabled.*읽기 전용/);
  assert.match(render(child,{...parent,readonly:true}),/disabled.*읽기 전용/);
  TD.cached=true; assert.match(render(),/disabled.*변경 불가/); TD.cached=false;
  TD.subBusy={td2:true}; assert.match(render(),/disabled.*role="status".*저장 중/); assert.match(render({...child,id:'td3'}),/disabled/); TD.subBusy={};
  TD.subErrors={td2:'<저장 실패>'}; assert.match(render(),/role="alert".*&lt;저장 실패>/); assert.doesNotMatch(render(),/disabled/);
  TD.subUnknown={td2:true}; assert.match(render(),/disabled.*확인 필요.*role="alert"/);
  TD.subUnknown={}; assert.match(render(child,parent,{isNew:true}),/type="checkbox"[^>]*disabled.*data-act="tdSubDel"/);
});
