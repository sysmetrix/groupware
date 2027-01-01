import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as R from '../src/live/doc-find.mjs';

const q = {kw:'운영', page:1, from:'20260101', to:'20261231'};
test('출처별 결과는 확인된 식별자만 병합하고 원본 주소와 출처를 보존한다', () => {
 const a={type:'doc',docId:'1',title:'운영 계획',url:'index',files:[],text:'발췌'};
 const b={type:'doc',docId:'1',title:'다른 표시',url:'native',tiKeyCode:'2',unread:true};
 const c={type:'doc',docId:'2',title:'운영 계획',url:'other'};
 const list=R.dfMergeResources([{label:'색인',items:[a,c]},{label:'열람',items:[b]},{label:'오류',items:[{type:'doc',title:'식별자 없음'}]}]);
 assert.equal(list.length,2);assert.equal(list[0].url,'native');assert.equal(list[0].unread,true);assert.deepEqual(list[0].sources,['색인','열람']);assert.equal(list[1].docId,'2');
});
test('문서함 조회는 서버 검색과 최대 3년, 열람은 불러온 목록만 검색',async()=>{
 const calls=[];const api={approvalPage:async (...args)=>{calls.push(args);return {reliableTotal:80,from:'20260101',to:'20261231',docs:[{docId:'1',title:'운영 계획',drafterDept:'사업팀'},{docId:'2',title:'다른 문서'}]}}};
 const dep=await R.dfFetchSource(api,{id:'departmentDocs'},q);assert.equal(calls[0][0],'departmentDocs');assert.equal(calls[0][2].query,'운영');assert.equal(calls[0][2].from,'2026-01-01');assert.equal(dep.items.length,2);assert.equal(dep.more,true);
 const viewing=await R.dfFetchSource(api,{id:'viewing'},q);assert.equal(calls[1][2].query,undefined);assert.equal(viewing.local,true);assert.equal(viewing.items.length,1);
 await R.dfFetchSource(api,{id:'submitted'},{...q,from:'',to:''});assert.equal(calls[2][2].days,1095);
});
test('공유철·게시판은 선택한 범위만 조회하며 기간 미적용을 알린다',async()=>{
 const calls=[];const api={binderDocs:async x=>{calls.push(x);return {total:51,docs:[{docId:'3',title:'운영',reg:'2010-01-01'}]}},boardPosts:async x=>{calls.push(x);return {total:null,posts:[{id:'4',cat:'22',title:'운영',files:1}]}}};
 const b=await R.dfFetchSource(api,{id:'binder',key:'abc'},q);const p=await R.dfFetchSource(api,{id:'board',no:'22'},q);
 assert.equal(b.items.length,1);assert.match(b.scope,/기간 조건 미적용/);assert.equal(b.more,true);assert.equal(p.items[0].files.length,0);assert.equal(p.total,null);assert.deepEqual(calls,[{key:'abc',page:1,size:50,scope:'dept'},{no:'22',page:1,size:50}]);
});
test('누락된 색인 응답과 실패를 0건으로 오인하지 않는다',async()=>{
 const api={search:async()=>({groups:{doc:{error:'DENIED',message:'조회 실패'}}})};
 await assert.rejects(R.dfFetchSource(api,{id:'indexDoc'},q),/조회 실패/);
 await assert.rejects(R.dfFetchSource({search:async()=>({groups:{}})},{id:'indexFile'},q),/확인하지 못했습니다/);
});
test('화면은 계정 전환이나 신규 검색 뒤 늦게 오는 결과를 폐기한다',async()=>{
 const text=readFileSync(new URL('../src/live/wc/work/docs.js',import.meta.url),'utf8');
 let resolve;const pending=new Promise(r=>{resolve=r});let user='A';
 const ctx={R,console,Date,Math,Set,Map,JSON,S:{view:'docs',raw:{principal:{deptName:'시험'}},userKey:'A'},GW:{search:()=>pending},currentKey:'A',getUserKey:()=>user,periodFrom:()=>'',store:{get:(_k,d)=>d,set:()=>{}},$:()=>null,renderMain:()=>{},toast:()=>{},go:()=>{},esc:s=>String(s),hl:s=>String(s),ic:()=>'',segBar:()=>'',pgh:()=>''};
 vm.createContext(ctx);vm.runInContext(text+'\nthis.api={dfState,dfResources,dfResourcesRun};',ctx);
 const rs=ctx.api.dfResources();rs.selected=['indexDoc'];rs.kw='운영';const run=ctx.api.dfResourcesRun();user='B';ctx.S.docs=null;resolve({groups:{doc:{items:[{type:'doc',docId:'1',title:'운영'}],total:1}}});await run;assert.equal(ctx.S.docs,null);
});

test('전체 건수가 없는 빈 응답은 전체 확인으로 표시하지 않는다',async()=>{
 const g=await R.dfFetchSource({binderDocs:async()=>({total:null,docs:[]})},{id:'binder',key:'abc'},q);
 assert.equal(g.partial,true);assert.equal(g.more,false);assert.equal(g.total,null);
});
test('출처 조회가 나중에 실패하면 이전 목록을 비우고 재검색해야 한다',async()=>{
 const text=readFileSync(new URL('../src/live/wc/work/docs.js',import.meta.url),'utf8');let calls=0;
 const GW={search:async()=>{calls++;if(calls>1)throw new Error('권한 확인 실패');return {groups:{doc:{items:[{type:'doc',docId:'1',title:'운영'}],total:2}}}}};
 const ctx={R,console,Date,Math,Set,Map,JSON,S:{view:'docs',raw:{principal:{deptName:'시험'}},userKey:'A'},GW,currentKey:'A',getUserKey:()=> 'A',periodFrom:()=>'',store:{get:(_k,d)=>d,set:()=>{}},$:()=>null,renderMain:()=>{},toast:()=>{},go:()=>{},esc:s=>String(s),hl:s=>String(s),ic:()=>'',segBar:()=>'',pgh:()=>''};
 vm.createContext(ctx);vm.runInContext(text+'\nthis.api={dfResources,dfResourcesRun};',ctx);const rs=ctx.api.dfResources();rs.selected=['indexDoc'];rs.kw='운영';await ctx.api.dfResourcesRun();assert.equal(rs.groups[0].items.length,1);await ctx.api.dfResourcesRun('indexDoc');assert.equal(rs.groups[0].items.length,0);assert.match(rs.groups[0].error,/권한/);
});

test('메일은 보관함과 메일 번호를 함께 식별하고 색인만 조회한다',async()=>{
 const opt=[];const api={search:async (_kw,o)=>{opt.push(o);return {groups:{mail:{total:1,items:[{type:'mail',uid:'42',box:'INBOX',subject:'운영 안내'}]}}}}};
 const r=await R.dfFetchSource(api,{id:'indexMail'},q);assert.equal(opt[0].types[0],'mail');assert.equal(r.items.length,1);assert.equal(R.dfResourceKey(r.items[0]),'mail:INBOX:42');assert.notEqual(R.dfResourceKey({...r.items[0],box:'SENT'}),R.dfResourceKey(r.items[0]));assert.equal(R.dfResourceKey({...r.items[0],box:''}),'');
});

test('메일 페이지의 지문은 보관함과 번호로 만들어 서로 다른 쪽을 구분한다',async()=>{
 const api={search:async(_k,o)=>({groups:{mail:{total:150,items:Array.from({length:50},(_,i)=>({type:'mail',box:'INBOX',uid:String((o.page-1)*50+i)}))}}})};
 const a=await R.dfFetchSource(api,{id:'indexMail'},{...q,page:1});const b=await R.dfFetchSource(api,{id:'indexMail'},{...q,page:2});assert.notEqual(a.fingerprint,b.fingerprint);assert.equal(b.more,true);
});
