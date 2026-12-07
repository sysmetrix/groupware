import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {OWNERS_SRC} from './lib/storage.mjs';
const source = f => readFileSync(new URL('../src/live/wc/' + f, import.meta.url), 'utf8');
const board = source('todo/board.js'), settings = source('settings/report-settings.js'), todo = source('home/today.js');
function setup() {
 const calls = [], badge = {textContent:'', classList:{add(){},remove(){}}}, overlay = {innerHTML:''};
 let inputs = [];
 const S = {todos:[{id:'1',title:'작업',due:'2027-03-17',status:'todo'}],plan:{},hidden:{},snooze:{},undo:[],a:{actions:[]},settings:{budget:[{project:'A201',label:'원본',filter:''}]},budget:{table:{old:true}},filter:{level:'all'},todayTab:'mine'};
 const c = {S,calls,lastOverlayFocus:null,addTodoFromInput(){},R:{dday:()=>3,kstNow:()=>({date:'2026-11-15',y:2026})},today:()=> '2026-11-15',isHidden:k=>!!S.hidden[k],isSnoozed:k=>!!S.snooze[k],resurfaced:()=>false,stateOf:x=>x.state,isMine:x=>x.scope!=='ref',STATE_GROUP:{overdue:'긴급',urgent:'긴급',todo:'할 일',check:'확인',confirm:'완료 확인',wait:'대기'},queue:()=>S.a.actions,
 pushUndo:label=>{S.undo.push(JSON.parse(JSON.stringify({label,todos:S.todos,plan:S.plan,hidden:S.hidden,snooze:S.snooze})));calls.push('undo');},saveLocal:()=>c.saveOK,saveOK:true,render:()=>calls.push('render'),renderMain:()=>calls.push('renderMain'),renderNav(){},renderHead(){},toast:x=>calls.push(x),toastUndo:x=>calls.push(x),esc:x=>String(x),$:id=>id==='#setSaved'?badge:id==='#overlay'?overlay:id==='#overlay button:not(:disabled)'?{focus:()=>calls.push('focus')}:null,root:{querySelectorAll:selector=>selector==='#budgetRows input'?inputs:[]},applyLook(){},schedule(){},setTimeout:()=>1,clearTimeout(){},window:{},Notification:{},reanalyze(){}};
 vm.createContext(c); vm.runInContext(OWNERS_SRC+'\n'+board+'\n'+settings+'\n'+todo+'\nthis.api={vBoard,dropTo,boardMove,bucketOfTodo,todayQueue,saveSettingField,saveBudgetRows,budgetSettingRows,budgetRowAdd,resetDoneMarks};',c);
 return {c,S,calls,badge,overlay,setRows(rows){inputs=rows.flatMap((row,i)=>Object.entries(row).map(([b,value])=>({dataset:{b,i:String(i)},value})));}};
}
test('board plans preserve due across movement completion and reopening; undo retains original',()=>{
 const {c,S}=setup();
 for(const b of ['today','tomorrow','week','later','late','done','today']) {c.api.dropTo('todo:1',b);assert.equal(S.todos[0].due,'2027-03-17');assert.equal(c.api.bucketOfTodo(S.todos[0]),b);}
 assert.equal(S.undo[0].todos[0].due,'2027-03-17');assert.deepEqual(Object.keys(S.undo[0].plan),[]);
});
test('legacy due-only fallback works; invalid destinations and wait moves do nothing',()=>{
 const {c,S,calls}=setup();assert.equal(c.api.bucketOfTodo(S.todos[0]),'later');
 S.a.actions=[{key:'doc:wait',state:'wait'}];for(const [id,b] of [['todo:1','bogus'],['todo:1','wait'],['missing','today'],['doc:wait','today']]) c.api.dropTo(id,b);
 assert.equal(calls.length,0);assert.equal(S.todos[0].due,'2027-03-17');
});
test('keyboard plan dialog exposes named destination buttons excluding waiting',()=>{
 const {c,overlay,calls}=setup();c.api.boardMove('todo:1');assert.match(overlay.innerHTML,/role="dialog"/);assert.equal((overlay.innerHTML.match(/data-act="boardMoveTo"/g)||[]).length,6);assert.doesNotMatch(overlay.innerHTML,/data-v="wait"/);assert.ok(calls.includes('focus'));
});
test('save failure is never announced as saved',()=>{
 const {c,badge,calls}=setup();c.saveOK=false;c.api.saveSettingField({dataset:{k:'theme'},value:'dark'});assert.match(badge.textContent,/저장 실패/);assert.ok(calls.some(x=>typeof x==='string'&&x.includes('저장하지 못')));
 c.saveOK=true;c.api.saveSettingField({dataset:{k:'theme'},value:'light'});assert.equal(badge.textContent,'저장됨');
});
test('setting enum validation rejects unsupported values',()=>{
 const {c,S,badge}=setup();c.api.saveSettingField({dataset:{k:'refreshMin'},value:'-1'});assert.equal(S.settings.refreshMin,undefined);assert.match(badge.textContent,/저장하지 않았/);
});
test('incomplete budget rows stay drafts without changing committed settings',()=>{
 const {c,S,setRows,badge}=setup();setRows([{project:'',label:'미완성',filter:''}]);assert.equal(c.api.saveBudgetRows(),false);assert.equal(S.settings.budget[0].project,'A201');assert.equal(c.api.budgetSettingRows()[0].label,'미완성');assert.match(badge.textContent,/저장하지 않음/);
 setRows([{project:'A202',label:'완성',filter:''}]);assert.equal(c.api.saveBudgetRows(),true);assert.equal(S.settings.budget[0].project,'A202');assert.equal(S.budget.table,null);
});
test('budget save failure preserves committed data and draft; account settings replace draft',()=>{
 const {c,S,setRows,badge}=setup();c.saveOK=false;setRows([{project:'A203',label:'편집',filter:''}]);assert.equal(c.api.saveBudgetRows(),false);assert.equal(S.settings.budget[0].project,'A201');assert.equal(c.api.budgetSettingRows()[0].project,'A203');assert.match(badge.textContent,/저장 실패/);
 S.settings={budget:[{project:'B1'}]};assert.equal(c.api.budgetSettingRows()[0].project,'B1');
});
test('reset hidden/snooze preserves plans todos due and takes undo snapshot',()=>{
 const {c,S}=setup();S.hidden.x=1;S.snooze.y=1;S.plan['todo:1']='week';c.api.resetDoneMarks();assert.deepEqual(Object.keys(S.hidden),[]);assert.deepEqual(Object.keys(S.snooze),[]);assert.equal(S.plan['todo:1'],'week');assert.equal(S.todos[0].due,'2027-03-17');assert.equal(S.undo[0].hidden.x,1);
});
test('todo keyboard model matches displayed mine/ref filters and grouped order',()=>{
 const {c,S}=setup();S.a.actions=[{key:'wait',state:'wait'},{key:'todo',state:'todo'},{key:'ref',scope:'ref',state:'info'},{key:'urgent',state:'urgent'},{key:'check',state:'check'},{key:'overdue',state:'overdue'}];
 assert.equal(c.api.todayQueue().map(x=>x.key).join(','),'urgent,overdue,todo,check');S.filter.level='urgent';assert.equal(c.api.todayQueue().map(x=>x.key).join(','),'urgent,overdue');S.todayTab='ref';assert.equal(c.api.todayQueue().map(x=>x.key).join(','),'urgent,overdue','전체 보기에서는 부서 참고 탭이 없다');S.todoSrc='gw';assert.equal(c.api.todayQueue().map(x=>x.key).join(','),'ref');
});

function gwBoard(status = 'todo') {
 const h = setup(), {c,S,calls} = h, t = S.todos[0];
 t.id = 'td10'; t.status = status; S.userKey = 'synthetic';
 const id = 'todo:td10'; S.plan[id] = 'week';
 c.saveLocal = () => { calls.push('save'); return c.saveOK; };
 c.todoToggle = async (key, done) => { assert.equal(key,t.id); calls.push(['toggle',done]); t.status = done ? 'done' : 'todo'; return {ok:true}; };
 return {...h,id,t};
}
test('그룹웨어 완료·해제는 성공한 뒤에만 계획을 저장하고 기한을 유지한다',async()=>{
 const {c,S,calls,id,t}=gwBoard(); const due=t.due;
 await c.api.dropTo(id,'done'); assert.equal(S.plan[id],undefined); assert.deepEqual(calls[0],['toggle',true]); assert.match(calls.at(-1),/그룹웨어 개인 ToDo/);
 calls.length=0; await c.api.dropTo(id,'tomorrow'); assert.equal(S.plan[id],'tomorrow'); assert.deepEqual(calls[0],['toggle',false]); assert.match(calls.at(-1),/완료를 해제/);
 calls.length=0; await c.api.dropTo(id,'today'); assert.equal(S.plan[id],'today'); assert.ok(!calls.some(Array.isArray)); assert.equal(t.due,due);
});
test('원격 응답 전 중복 이동을 막고 실패하면 계획·되돌리기를 보존한다',async()=>{
 for(const [status,bucket] of [['todo','done'],['done','today']]) {
  const {c,S,calls,id}=gwBoard(status); let finish, writes=0;
  c.todoToggle=()=>{writes++;return new Promise(r=>{finish=r;});};
  const pending=c.api.dropTo(id,bucket); await c.api.dropTo(id,'later'); assert.equal(writes,1); assert.deepEqual(calls,[]); assert.equal(S.plan[id],'week');
  finish({ok:false,text:'합성 권한 오류'}); await pending; assert.equal(S.plan[id],'week'); assert.deepEqual(calls,['합성 권한 오류']);
  c.todoToggle=async()=>{throw Error('synthetic');}; await c.api.dropTo(id,bucket); assert.equal(S.plan[id],'week'); assert.match(calls.at(-1),/확인하지 못/); assert.ok(!calls.includes('save'));
 }
});
test('원격 성공 뒤 로컬 실패와 일반 이동의 로컬 실패는 성공 안내와 구분한다',async()=>{
 const {c,S,calls,id}=gwBoard('done'); c.saveOK=false;
 await c.api.dropTo(id,'today'); assert.equal(S.plan[id],'today'); assert.match(calls.at(-1),/그룹웨어.*해제했습니다.*이 PC.*저장하지 못/);
 calls.length=0; await c.api.dropTo(id,'later'); assert.match(calls.at(-1),/이 PC.*저장하지 못/); assert.ok(!calls.some(Array.isArray));
});
test('그룹웨어 응답을 기다리는 동안 계정이 바뀌면 새 계정의 계획을 쓰지 않는다',async()=>{
 const {c,S,calls,id}=gwBoard(); let finish; c.todoToggle=()=>new Promise(r=>{finish=r;});
 const pending=c.api.dropTo(id,'done'); S.userKey='other'; S.plan={[id]:'today'}; finish({ok:true}); await pending; assert.equal(S.plan[id],'today'); assert.deepEqual(calls,[]);
});
test('참고 업무도 숨김 칸에 남고, 다시 옮겨도 그룹웨어 처리를 호출하지 않는다',async()=>{
 const {c,S,calls}=gwBoard(); const key='doc:ref'; S.a.actions=[{key,title:'참고',scope:'ref'}]; S.plan[key]='today';
 await c.api.dropTo(key,'done'); assert.ok(S.hidden[key]); assert.match(calls.at(-1),/그룹웨어 업무는 처리되지/);
 Object.assign(c,{pgh:()=>'',ic:()=>'',ddayText:()=>''}); assert.match(c.api.vBoard(),/aria-label="끝냄·숨김, 1건"/);
 await c.api.dropTo(key,'tomorrow'); assert.equal(S.hidden[key],undefined); assert.match(calls.at(-1),/숨김을 해제/); assert.equal(S.plan[key],'tomorrow'); assert.ok(!calls.some(Array.isArray));
});
test('카드 종류·저장 경로·대기 칸과 키보드 이동 효과를 글자로 제공한다',()=>{
 const {c,S,overlay}=gwBoard(); S.a.actions=[{key:'doc:wait',title:'대기 업무',state:'wait'},{key:'doc:open',title:'처리할 업무'}]; S.todos.push({id:'old',title:'로컬 메모'});
 Object.assign(c,{pgh:(a,b)=>b,ic:()=>'',ddayText:()=>'',todoGwOk:()=>true}); const html=c.api.vBoard(); assert.match(html,/새 할 일 저장 위치: 그룹웨어 개인 ToDo/); assert.match(html,/이 PC의 개인 할 일/); assert.match(html,/그룹웨어 업무/); assert.match(html,/aria-label="로컬 메모 지우기"/); assert.doesNotMatch(html,/aria-label="로컬 메모 내용 보기"|data-drag="doc:wait"/); assert.match(html,/role="button"[^>]*aria-label="대기 업무 내용 보기"/);
 c.api.boardMove('doc:open'); assert.match(overlay.innerHTML,/aria-modal="true"/); assert.match(overlay.innerHTML,/이 PC에서 숨기기/);
 c.api.boardMove('todo:td10'); assert.match(overlay.innerHTML,/그룹웨어 개인 ToDo에 완료로 저장/); assert.match(overlay.innerHTML,/data-v="week" disabled/); c.todoGwOk=()=>false; assert.match(c.api.vBoard(),/새 할 일 저장 위치: 이 PC/);
});
