import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {gsyncNormalizeExisting, gsyncMatch, gsyncPlan} from '../src/live/gcal-sync.mjs';
import {handlerSource} from './lib/handlers.mjs';
import {LS_SRC} from './lib/storage.mjs';
const item = {startYmd:'20261115',endYmd:'20261115',layer:'5 BWYF 근태',kind:'trip',time:'09:00~10:00',source:'attend'};
const event = {title:'관내출장(1)',cal:'5 BWYF 근태',from:'09:00',to:'10:00'};
test('calendar comparison distinguishes verified empty days from malformed and partial payloads', () => {
  for (const list of [null, {}, 'bad', ['unrecognized event'], [event, 'unrecognized event'], [{...event,from:'29:00'}], [{title:'missing calendar'}]]) {
    const ex=gsyncNormalizeExisting({days:{'20261115':list}});
    assert.equal(gsyncMatch(item,ex).level,'unknown');
    assert.deepEqual(ex.unknownDates,['20261115']);
  }
  assert.equal(gsyncMatch(item,gsyncNormalizeExisting({days:{'20261115':[]}})).level,'none');
  assert.equal(gsyncMatch(item,gsyncNormalizeExisting({days:{'20261115':[event]}})).level,'exact');
});
test('comparison caps do not establish absence, missing end time is not exact, long ranges remain unknown', () => {
  const capped=gsyncNormalizeExisting({days:{'20261115':Array(5001).fill(event)}});
  assert.equal(gsyncMatch(item,capped).level,'unknown');
  const ex=gsyncNormalizeExisting({days:{'20261115':[{...event,to:''}]}});
  assert.notEqual(gsyncMatch(item,ex).level,'exact');
  assert.equal(gsyncMatch({...item,endYmd:'20270101'}, {dates:['20261115'],records:[]}).level,'unknown');
});
test('failed imported days stay unverified and produce no orphan/cancel assertions', () => {
  const ex=gsyncNormalizeExisting({days:{'20261115':[event,'bad']}});
  const plan=gsyncPlan({me:'1', now:new Date('2026-11-15T00:00Z'), existing:ex,apps:[{empCd:'1',atNm:'관내출장',startDt:'20261115',endDt:'20261115',startTm:'0900',endTm:'1000',approState:'1',noDoc:'d'}]});
  assert.equal(plan.items[0].state,'unverified'); assert.deepEqual(plan.diffs,[]); assert.equal(plan.compared,false);
});
const source=readFileSync(new URL('../src/live/wc/schedule/resource.js',import.meta.url),'utf8');
// v1.26 자원 예약은 [예약하기] 한 번: 누른 순간 화면의 값(예약명·일시·내용)을 고정해 그룹웨어에 올린다.
function setup(out, {valid = true} = {}) {
  let finish, calls=0; const wait=new Promise(r=>finish=r); const sent=[];
  const s={owner:'A',date:'20261115',list:[{resSeq:'r',name:'Car',apprYn:'Y'}],sel:'r',bookings:[],busy:false,err:'',form:{title:'original',start:'09:00',end:'10:00',desc:'행선지 시청',auto:false},check:null,confirm:false,done:null,seq:0,rev:1,request:{owner:'A',date:'20261115',sel:'r'}};
  const records=[],toasts=[],timers=[];
  const c={S:{res:s,view:'other'},currentKey:'A', setTimeout:(f,ms)=>timers.push([f,ms]),ic:n=>'['+n+']', gated:()=>false,$:()=>null,renderMain:()=>{},toast:x=>toasts.push(x),logError:()=>{},logActionRecord:x=>records.push(x),GW:{reserveResource:async a=>{calls++;sent.push(a);await wait;return out},resourceBookings:async()=>[]},R:{validateBooking:()=>(valid?{ok:true,errors:[]}:{ok:false,errors:['이미 지난 시각은 예약할 수 없습니다']}),kstNow:()=>({date:'2026-11-15'}),bookingSpanOnDay:()=>null}};
  vm.createContext(c);vm.runInContext(source+'\nthis.api={resBook,vResource};',c);
  return {c,s,records,toasts,timers,finish,sent,calls:()=>calls,...c.api};
}
test('booking sends the on-screen title, time and 내용 in one click',async()=>{
  const h=setup({ok:true,needsApproval:true});const pending=h.resBook({isTrusted:true});h.finish();await pending;
  assert.equal(h.calls(),1);assert.deepEqual(JSON.parse(JSON.stringify(h.sent[0])),{resSeq:'r',title:'original',start:'202611150900',end:'202611151000',desc:'행선지 시청'});
  assert.match(h.s.done.head,/승인 대기/);assert.match(h.s.done.text,/2026-11-15\(일\) 09:00~10:00/);
});
test('예약 단추: 누른 자리에서 진행과 결과를 보이고, 잠깐 뒤나 칸을 고치면 원래 단추로 돌아간다',async()=>{
  for (const [apprYn,going,done,label] of [['Y','신청 중','승인 대기','예약 신청 (승인 요청)'],['N','예약 중','예약됨','예약하기']]) {
    const h=setup({ok:true,needsApproval:apprYn==='Y'}); h.s.list[0].apprYn=apprYn; h.c.S.view='resource'; vm.runInContext('this.html=resBtnHtml;this.busy=resBtnBusy;this.paint=resPaintStatus;',h.c);
    assert.equal(h.c.html(h.s),label);
    const pending=h.resBook({isTrusted:true}); assert.equal(h.c.html(h.s),'<span class="spin"></span>'+going); assert.equal(h.c.busy(h.s),true);
    h.finish(); await pending; assert.equal(h.c.html(h.s),'[check]'+done); assert.equal(h.c.busy(h.s),true,'결과를 보이는 동안은 다시 눌리지 않는다');
    assert.equal(h.toasts.length,0,'예약 화면에서는 단추와 그 아래 글로 알린다');
    const b={disabled:true,innerHTML:'',style:{minWidth:'150px'},classList:{on:new Set(['keep','new']),contains(x){return this.on.has(x);},remove(...x){x.forEach(y=>this.on.delete(y));}}}; h.c.$=q=>q==='#resBookBtn'?b:null;
    const t=h.timers.find(x=>x[1]===4000); t[0](); assert.equal(b.innerHTML,label); assert.equal(b.style.minWidth,''); assert.equal(h.c.busy(h.s),false); assert.ok(h.s.done,'예약한 내용은 계속 보인다');
  }
});
test('예약 단추: 기다리는 사이 날짜나 자원을 바꿨으면 앞 예약의 결과를 단추에 붙이지 않는다',async()=>{
  for (const change of [s=>{s.date='20261116';},s=>{s.sel='r2';},s=>{s.rev++;},s=>{s.form.start='13:00';s.form.end='14:00';},s=>{s.form.desc='고친 내용';}]) {
    const h=setup({ok:true}); h.s.list.push({resSeq:'r2',name:'Room'}); vm.runInContext('this.busy=resBtnBusy;',h.c);
    const pending=h.resBook({isTrusted:true}); change(h.s); h.finish(); await pending;
    const now=JSON.stringify(h.s.form); assert.equal(h.c.busy(h.s),false); if(/13:00|고친/.test(now)) assert.match(now,/original/,'새로 적은 값을 지우지 않는다'); assert.match(h.s.done.text,/2026-11-15/,'결과 글에는 예약한 날짜가 그대로 적힌다');
  }
  const h=setup({ok:true}), pending=h.resBook({isTrusted:true}); h.finish();
  h.c.GW.resourceBookings=async()=>{h.s.done=null;return [];}; await pending; assert.equal(h.s.done,null,'다시 읽는 사이 지운 결과를 되살리지 않는다');
});
test('예약 단추: 실패하면 완료로 보이지 않는다',async()=>{
  const h=setup({ok:false}); vm.runInContext('this.html=resBtnHtml;',h.c); const pending=h.resBook({isTrusted:true}); h.finish(); await pending;
  assert.equal(h.s.done,null); assert.equal(h.c.html(h.s),'예약 신청 (승인 요청)');
});
test('invalid or past time is stopped before anything is sent',async()=>{
  const h=setup({ok:true},{valid:false});await h.resBook({isTrusted:true});assert.equal(h.calls(),0);assert.match(h.s.check.errors[0],/이미 지난 시각/);
  const u=setup({ok:true});await u.resBook({isTrusted:false});assert.equal(u.calls(),0,'사람이 직접 누른 클릭만');
});
test('booking completion and audit use submitted values when current form changes',async()=>{
  const h=setup({ok:true});const pending=h.resBook({isTrusted:true});h.s.date='20261116';h.s.form.start='12:00';h.s.form.title='next booking';h.s.rev++;h.finish();await pending;
  assert.match(h.records[0].summary,/2026-11-15 09:00~10:00/);assert.equal(h.s.form.title,'next booking');
});
test('typing a new title during confirmation preserves it after the previous booking succeeds',async()=>{
  const h=setup({ok:true}); const pending=h.resBook({isTrusted:true});
  const input={id:'resTitle',value:'next booking'};
  h.c.$ = sel => sel === '#resTitle' ? input : null;
  const events=handlerSource();
  const line=events.split('\n').find(l=>l.includes("if (t.id === 'resTitle')"));
  assert.ok(line); h.c.t=input; vm.runInContext(line,h.c);
  h.finish(); await pending; assert.equal(h.s.form.title,'next booking');
});
test('unproven timeout success remains unknown and is not logged as saved',async()=>{
  const h=setup({ok:true,verifiedAfterTimeout:true});const pending=h.resBook({isTrusted:true});h.finish();await pending;assert.equal(h.s.done,null);assert.equal(h.records.length,0);assert.match(h.s.check.errors[0],/저장 여부 미확인/);
});
test('late booking response cannot write into a different account state',async()=>{
  const h=setup({ok:true});const pending=h.resBook({isTrusted:true});h.c.currentKey='B';h.c.S.res={date:'new'};h.finish();await pending;assert.deepEqual(h.c.S.res,{date:'new'});assert.equal(h.records.length,0);
});test('calendar/resource controls expose selected, expanded and live status semantics',()=>{
  const sync=readFileSync(new URL('../src/live/wc/schedule/gsync.js',import.meta.url),'utf8');
  const gcal=readFileSync(new URL('../src/live/wc/schedule/gcal.js',import.meta.url),'utf8');
  for(const text of [source,sync,gcal]) assert.match(text,/aria-pressed|segBar\(/); // segBar가 aria-pressed를 붙인다(test/ui-parts.test.mjs)
  assert.match(sync,/aria-controls/); assert.match(source,/aria-live="polite"/);assert.match(gcal,/aria-describedby="gcalHelp"/);
  new vm.Script('(function(){'+sync+'})');new vm.Script('(function(){'+gcal+'})');
});

test('대조 재시도 실패와 전부 미확인은 이전 성공을 덮어쓰지 않는다', async () => {
  const code = readFileSync(new URL('../src/live/wc/schedule/gsync.js', import.meta.url), 'utf8');
  for (const responses of [
    [{ok:true,account:'a@example.com',accountVerified:true,days:{'20261115':[]}}, {ok:false,error:'timeout'}],
    [{ok:true,account:'a@example.com',accountVerified:true,days:{'20261115':null}}, {ok:true,account:'a@example.com',accountVerified:true,days:{'20261115':null}}, {ok:true,account:'a@example.com',accountVerified:true,days:{'20261115':null}}],
  ]) {
    const previous = {at:1,dates:['20261114'],records:[],unknownDates:[]};
    let saved=previous, writes=0, n=0;
    const ctx = {S:{settings:{gcal:{email:'a@example.com'}},appsC:{user:'u',data:{}},open:false},currentKey:'u',HOME_ACTS:{},
      store:{get:()=>saved,set:(_k,v)=>{saved=v;writes++}}, renderMain:()=>{},toast:()=>{},
      document:{documentElement:{getAttribute:()=> '1'}},
      gcalList:()=>[], R:{gsyncNeedDates:()=>['20261115'],gsyncNormalizeExisting,gsyncPlan:()=>({items:[{state:'unverified'}],counts:{}})}};
    vm.createContext(ctx);
    vm.runInContext(code+'\ngsyncRead = async () => responses.shift(); this.run = gsyncCompare; this.state = gsyncState; this.stale = gsyncIsStale;',Object.assign(ctx,{responses}));
    await ctx.run();
    assert.equal(writes,0); assert.equal(saved,previous); assert.match(ctx.state().err,/이번 조회/);
    assert.equal(ctx.stale({compared:true,comparedAt:NaN}),true);
  }
});

test('다시 읽기가 늦거나 덜 그려져도 첫 회차에서 확인한 결과는 반영한다', async () => {
  const code = readFileSync(new URL('../src/live/wc/schedule/gsync.js', import.meta.url), 'utf8');
  const first = {ok:true,account:'a@example.com',accountVerified:true,days:{'20261115':[],'20261116':null}};
  for (const second of [{ok:false,error:'timeout'},{ok:true,account:'',accountVerified:false,days:{'20261116':null}}]) {
    let saved; const responses=[first,second];
    const ctx={responses,S:{settings:{gcal:{email:'a@example.com'}},appsC:{user:'u',data:{}},open:false},currentKey:'u',HOME_ACTS:{},
      store:{get:()=>saved,set:(_k,v)=>{saved=v;return true}},renderMain:()=>{},toast:()=>{},document:{documentElement:{getAttribute:()=> '1'}},
      gcalList:()=>[],R:{gsyncNeedDates:items=>items.map(i=>i.d),gsyncNormalizeExisting,gsyncPlan:()=>({items:[],counts:{}})}};
    vm.createContext(ctx);vm.runInContext(code+"\ngsyncGet = existing => ({items: existing ? [{state:'synced',d:'20261115'},{state:'unverified',d:'20261116'}] : [{state:'unverified',d:'20261115'},{state:'unverified',d:'20261116'}], counts:{}}); gsyncRead = async () => responses.shift() || {ok:false,error:'timeout'}; this.run=gsyncCompare; this.state=gsyncState;",ctx);
    await ctx.run(); assert.ok(saved, JSON.stringify(second)); assert.deepEqual([saved.dates,saved.unknownDates],[['20261115'],['20261116']]); assert.equal(ctx.state().err,'');
  }
});

test('대조 성공 시 확인 범위와 미확인 날짜를 따로 저장한다', async () => {
  const code=readFileSync(new URL('../src/live/wc/schedule/gsync.js',import.meta.url),'utf8'); let saved, n=0;
  const ctx={S:{settings:{gcal:{email:'a@example.com'}},appsC:{user:'u',data:{}},open:false},currentKey:'u',HOME_ACTS:{},
    store:{get:()=>saved,set:(_k,v)=>{saved=v;return true}},renderMain:()=>{},toast:()=>{},document:{documentElement:{getAttribute:()=> '1'}},
    gcalList:()=>[], R:{gsyncNeedDates:items=>items.length?['20261115','20261116']:[],gsyncNormalizeExisting,gsyncPlan:()=>({items:[],counts:{}})}};
  vm.createContext(ctx);vm.runInContext(code+"\ngsyncGet = existing => ({items: existing ? [] : [{}], counts:{}}); gsyncRead = async () => ({ok:true,account:'a@example.com',accountVerified:true,days:{'20261115':[],'20261116':null}}); this.run=gsyncCompare; this.datesText=gsyncDatesText;",ctx);
  await ctx.run(); assert.deepEqual(saved.dates,['20261115']);assert.deepEqual(saved.unknownDates,['20261116']);assert.ok(saved.at>0);assert.equal(ctx.datesText(saved.dates),'11/15');
});

test('여러 pass에서 계정 변경과 계정 미확인은 결과를 저장하지 않는다', async () => {
  const code = readFileSync(new URL('../src/live/wc/schedule/gsync.js', import.meta.url),'utf8');
  const response = (account, accountVerified=true) => ({ok:true,account,accountVerified,days:{'20261115':[]}});
  for (const replies of [
    [response('a@example.com'),response('b@example.com')],
    [response('a@example.com'),response('',false)],
    [response('',false),response('a@example.com')],
    [response('a@example.com',false)],
    [{ok:true,account:'a@example.com',days:{'20261115':[]}}],
    [response('other@example.com')],
  ]) {
    const previous={at:1,dates:['20261114'],records:[],unknownDates:[]}; let saved=previous,writes=0;
    const ctx={replies,S:{settings:{gcal:{email:'a@example.com'}},appsC:{user:'u',data:{}},open:false},currentKey:'u',HOME_ACTS:{},
      store:{get:()=>saved,set:(_k,v)=>{saved=v;writes++;return true}},renderMain:()=>{},toast:()=>{},document:{documentElement:{getAttribute:()=> '1'}},
      gcalList:()=>[],R:{gsyncNeedDates:()=>['20261115'],gsyncNormalizeExisting,gsyncPlan:()=>({items:[{state:'unverified'}],counts:{}})}};
    vm.createContext(ctx);vm.runInContext(code+'\ngsyncRead=async()=>replies.shift(); this.run=gsyncCompare; this.state=gsyncState;',ctx);
    await ctx.run();assert.equal(saved,previous);assert.equal(writes,0);assert.match(ctx.state().err,/이번 조회 실패/);
  }
});

test('저장 실패는 직접 가져오기와 화면 대조에서 실패로 표시한다', async () => {
  const code=readFileSync(new URL('../src/live/wc/schedule/gsync.js',import.meta.url),'utf8');
  for (const fail of [()=>false,()=>{throw Error('quota')}]) {
    let toastMessage='', render=0;
    const ctx={S:{settings:{gcal:{email:'a@example.com'}},appsC:{user:'u',data:{}},open:false},currentKey:'u',HOME_ACTS:{},
      store:{get:()=>null,set:fail},renderMain:()=>{render++},toast:s=>{toastMessage=s},document:{documentElement:{getAttribute:()=> '1'}},
      gcalList:()=>[], R:{gsyncNeedDates:items=>items.length?['20261115']:[],gsyncNormalizeExisting,gsyncPlan:()=>({items:[],counts:{}})}};
    vm.createContext(ctx);vm.runInContext(code+"\ngsyncGet = existing => ({items: existing ? [] : [{}],counts:{}}); gsyncRead=async()=>({ok:true,account:'a@example.com',accountVerified:true,days:{'20261115':[]}}); this.run=gsyncCompare; this.import=gsyncImport; this.scope=()=>gsyncScope(gsyncCfg()); this.state=gsyncState;",ctx);
    assert.equal(ctx.import({scope:ctx.scope(),days:{'20261115':[]}}).ok,false);
    await ctx.run(); assert.match(ctx.state().err,/저장하지 못했습니다/);assert.match(toastMessage,/저장하지 못했습니다/);assert.doesNotMatch(toastMessage,/조회 완료/);assert.equal(ctx.state().acct,null);
  }
});

function scopeFixture() {
  const code=readFileSync(new URL('../src/live/wc/schedule/gsync.js',import.meta.url),'utf8');
  const calendar=readFileSync(new URL('../src/live/wc/schedule/gcal.js',import.meta.url),'utf8');
  const values={}; const messages=[]; let last;
  const ctx={S:{settings:{gcal:{email:'a@example.com',cals:[{id:'one@example.com',name:'근태'},{id:'two@example.com',name:'개인'}],layers:{attend:'one@example.com'}}},appsC:{user:'u',data:{}},open:false},currentKey:'u',HOME_ACTS:{},
    store:{get:k=>values[k]||null,set:(k,v)=>{values[k]=v;return true}},R:{gsyncNormalizeExisting,gsyncPlan:x=>(last=x,{items:[{key:'k',state:x.synced.k?'synced':'unverified'}],counts:{}})},
    saveLocal:()=>true,renderMain:()=>{},toast:s=>messages.push(s)};
  vm.createContext(ctx);vm.runInContext(calendar+'\n'+code+'\nthis.get=gsyncGet;this.scope=()=>gsyncScope(gsyncCfg());this.import=gsyncImport;this.save=gcalSave;this.pick=gsyncPick;',ctx);
  return {ctx,values,messages,get last(){return last}};
}

test('계정·목록·레이어가 바뀌면 이전 수동 표시와 대조 결과를 사용하지 않는다',()=>{
  for (const change of [c=>c.email='b@example.com',c=>c.cals[0].id='other@example.com',c=>c.layers.attend='two@example.com',c=>c.cals[0].name='다른 이름']) {
    const h=scopeFixture(), {ctx,values}=h, c=ctx.S.settings.gcal, old=ctx.scope();
    c.synced={k:1};c.syncedScope=old;values.gsyncExisting={scope:old,dates:['20261115'],records:[]};
    ctx.get();assert.equal(h.last.synced.k,1);assert.ok(h.last.existing);
    change(c);ctx.get();assert.equal(h.last.synced.k,undefined);assert.equal(h.last.existing,null);
    assert.equal(ctx.import({scope:old,days:{'20261115':[]}}).ok,false);
  }
  const h=scopeFixture();h.ctx.S.settings.gcal.synced={k:1};h.values.gsyncExisting={dates:['20261115'],records:[]};h.ctx.get();assert.equal(h.last.synced.k,undefined);assert.equal(h.last.existing,null);
});

test('직접 캘린더 저장과 레이어 선택은 이전 표시를 새 설정에 재사용하지 않는다',()=>{
  for(const which of ['account','layer']) {
    const h=scopeFixture(),{ctx,values}=h,c=ctx.S.settings.gcal,old=ctx.scope();
    c.synced={k:1};c.syncedScope=old;values.gsyncExisting={scope:old,dates:['20261115'],records:[]};
    if(which==='account') {ctx.$=sel=>({value:sel==='#gcalEmail'?'b@example.com':'one@example.com #123456 근태\ntwo@example.com 개인'});ctx.save();}
    else ctx.pick('attend','two@example.com');
    ctx.get();assert.equal(h.last.synced.k,undefined);assert.equal(h.last.existing,null);
  }
});

test('설정 변경 중 진행하던 구글 조회를 저장하지 않는다',async()=>{
  const h=scopeFixture(),{ctx,values}=h;let finish;
  ctx.document={documentElement:{getAttribute:()=> '1'}};ctx.R.gsyncNeedDates=()=>['20261115'];
  ctx.reply=new Promise(r=>{finish=r});vm.runInContext('gsyncRead=()=>reply; this.compare=gsyncCompare;',ctx);
  const pending=ctx.compare();ctx.S.settings.gcal.email='b@example.com';finish({ok:true,account:'a@example.com',accountVerified:true,days:{'20261115':[]}});await pending;
  assert.equal(values.gsyncExisting,undefined);assert.match(ctx.S.gsync.err,/설정이 바뀌었습니다/);
});

test('출처 없는 반영과 계정 미설정 수동 표시는 차단한다',()=>{
  const h=scopeFixture(),{ctx}=h;assert.equal(ctx.import({days:{'20261115':[]}}).ok,false);
  ctx.S.settings.gcal.email='';ctx.HOME_ACTS.gsyncMark(null,'k');assert.match(h.messages.at(-1),/구글 계정/);assert.equal(ctx.S.settings.gcal.synced,undefined);
});

test('구글 설정 가져오기는 수동 표시의 원래 범위를 보존하고 저장 실패 시 아무것도 적용하지 않는다',async()=>{
  const {setxParse,setxBuild}=await import('../src/live/settings-transfer.mjs');
  const source=readFileSync(new URL('../src/live/wc/settings/report-settings.js',import.meta.url),'utf8');
  const fn=source.slice(source.indexOf('  async function settingsImport('),source.indexOf('\n  function settingsSaveStatus('));
  for (const [email,fail] of [['a@example.com',false],['b@example.com',false],['b@example.com',true]]) {
    const h=scopeFixture(),{ctx,values}=h,c=ctx.S.settings.gcal,old=ctx.scope();
    c.synced={k:1};c.syncedScope=old;values.gsyncExisting={scope:old,dates:['20261115'],records:[]};
    let stored=JSON.stringify({gcal:c}),messages=[];
    Object.assign(ctx,{getUserKey:()=> 'u',getPrefix:()=> 'u:',localBaseline:{settings:JSON.parse(stored)},DEFAULT_SETTINGS:{},mergeLocal:(_b,l)=>l,
      localStorage:{getItem:()=>stored,setItem:(_k,v)=>{if(fail)throw Error('quota');stored=v;}},confirm:()=>true,bc:null,applyLook:()=>{},schedule:()=>{},renderNav:()=>{},renderHead:()=>{},toast:m=>messages.push(m)});
    ctx.R.setxParse=setxParse;vm.runInContext(LS_SRC+'\n'+fn+'\nthis.settingsImport=settingsImport;',ctx);
    const file=setxBuild({gcal:{email,cals:c.cals,layers:c.layers,mode:'MONTH'}});
    await ctx.settingsImport({files:[{size:file.length,text:async()=>file}],value:'file'});ctx.get();
    if(fail) {assert.equal(ctx.S.settings.gcal.email,'a@example.com');assert.equal(h.last.synced.k,1);assert.ok(h.last.existing);assert.match(messages.at(-1),/저장하지 못/);}
    else if(email==='a@example.com'){assert.equal(h.last.synced.k,1);assert.ok(h.last.existing);assert.match(messages.at(-1),/가져왔습니다/);}
    else {assert.equal(h.last.synced.k,undefined);assert.equal(h.last.existing,null);assert.equal(ctx.S.settings.gcal.syncedScope,old);assert.match(messages.at(-1),/가져왔습니다/);}
  }
});
