import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
const source = await fs.readFile(new URL('../src/live/wc/core/storage.js', import.meta.url), 'utf8');
const approval = await fs.readFile(new URL('../src/live/wc/work/approval-mail.js', import.meta.url), 'utf8');
function fixture(shared = new Map(), gw = {}) {
  const listeners = {};
  const sandbox = vm.createContext({console, Date, Math, Set, Map, JSON,
    BroadcastChannel: class { constructor() { listeners.channel = this; } postMessage() {} },
    localStorage: {getItem: k => shared.has(k) ? shared.get(k) : null, setItem: (k,v) => shared.set(k,String(v)), removeItem: k => shared.delete(k)},
    sessionStorage: {getItem: () => JSON.stringify({ucUserInfo:{empSeq:'A'}})},
    window: {addEventListener:(k,fn)=>{listeners[k]=fn;}}, previewCache: new Map(), routingFailAt: 0, GW:gw, renderMain:()=>{}, toast:()=>{}, isUserBusy:()=>false, reanalyze:()=>{}, render:()=>{},
  });
  vm.runInContext(source + approval + ';globalThis.api={S,saveLocal,syncLocal,switchUserStorage,loadApprovalMore,store};', sandbox);
  return {api:sandbox.api, shared, listeners, sandbox};
}
const todos = a => JSON.parse(JSON.stringify(a.S.todos));
const key = k => 'bwyfgw:wc:A:' + k;
test('사이드바는 기본 축소, 기존 모드와 구형 선택은 저장·재시작에도 유지한다', () => {
  for (const [raw, expected] of [[{}, 'mini'], [{theme:'dark'}, 'mini'], [{navMode:'open'}, 'open'], [{navMode:'mini'}, 'mini'], [{navMode:'hide'}, 'hide'], [{navMini:false}, 'open'], [{navMini:true}, 'mini']]) {
    const shared = new Map([[key('settings'), JSON.stringify(raw)]]);
    const a = fixture(shared);
    assert.equal(a.api.S.settings.navMode, expected, JSON.stringify(raw));
    assert.equal(a.api.S.settings.navMini, expected !== 'open');
    a.api.S.settings.fontSize = 'l';
    a.api.saveLocal();
    assert.equal(JSON.parse(shared.get(key('settings'))).navMode, expected, '저장 ' + JSON.stringify(raw));
    assert.equal(fixture(shared).api.S.settings.navMode, expected, '재시작 ' + JSON.stringify(raw));
  }
  assert.equal(fixture().api.S.settings.navMode, 'mini');
});
test('기록과 중복 sync는 다시 그리지 않고 실제 state와 모르는 키는 처리한다', () => {
  const {api: {S}, listeners} = fixture();
  S.undo = [{}];
  for (const k of ['usage', 'perf', 'errors', 'hookSeen', 'hookFlow', 'hookLog']) {
    listeners.storage({key: key(k)});
    assert.equal(S.pendingRefresh, false, k);
  }
  listeners.channel.onmessage({data: {type: 'sync', user: 'A'}});
  assert.equal(S.pendingRefresh, false);
  assert.equal(S.undo.length, 1);
  for (const k of ['state', 'flowSeen', 'unknown']) {
    listeners.storage({key: key(k)});
    assert.equal(S.pendingRefresh, true);
    S.pendingRefresh = false;
  }
});
test('열린 탭에서 사용 기록과 중복 sync는 분석과 그리기를 건너뛴다', () => {
  const {api: {S}, listeners, sandbox} = fixture();
  S.open = true;
  S.raw = {};
  const calls = [];
  sandbox.render = () => calls.push('render');
  sandbox.reanalyze = () => calls.push('reanalyze');
  listeners.storage({key: key('usage')});
  listeners.channel.onmessage({data: {type: 'sync', user: 'A'}});
  assert.deepEqual(calls, []);
  listeners.storage({key: key('state')});
  assert.deepEqual(calls, ['reanalyze', 'render']);
});
test('sync로 숨김·미룸·설정이 바뀌면 다시 그리고 되돌리기 기록을 지운다', () => {
  const a = fixture(), b = fixture(a.shared), S = a.api.S;
  S.undo = [{}];
  Object.assign(b.api.S, {hidden: {x: 1}, snooze: {y: 2}});
  b.api.S.settings.theme = 'dark';
  b.api.saveLocal();
  a.listeners.channel.onmessage({data: {type: 'sync', user: 'B'}});
  assert.equal(S.pendingRefresh, false);
  a.listeners.channel.onmessage({data: {type: 'sync', user: 'A'}});
  assert.deepEqual([S.hidden.x, S.snooze.y, S.settings.theme, S.undo.length, S.pendingRefresh], [1, 2, 'dark', 0, true]);
});
test('stale tab save preserves additions and concurrent unrelated settings',()=>{
  const a=fixture(),b=fixture(a.shared);a.api.S.todos.push({id:'one',title:'A task'});a.api.saveLocal();
  b.api.S.settings.theme='dark';b.api.saveLocal();a.api.S.settings.fontSize='l';a.api.saveLocal();
  assert.equal(todos(b.api)[0].id,'one');assert.equal(a.api.S.settings.theme,'dark');assert.equal(a.api.S.settings.fontSize,'l');
  b.api.S.todos.push({id:'two',title:'B task'});b.api.saveLocal();a.api.saveLocal();assert.deepEqual(todos(a.api).map(x=>x.id).sort(),['one','two']);
});
test('deletions are not resurrected by stale tabs and edits merge by todo ID',()=>{
  const a=fixture();a.api.S.todos.push({id:'one',title:'original'},{id:'two',title:'other'});a.api.saveLocal();const b=fixture(a.shared);
  a.api.S.todos.splice(0,1);a.api.saveLocal();b.api.S.todos[1].title='edited';b.api.saveLocal();assert.deepEqual(todos(b.api).map(x=>[x.id,x.title]),[['two','edited']]);a.api.saveLocal();assert.equal(todos(a.api)[0].title,'edited');
});
test('storage notifications do not discard unsaved local changes',()=>{
  const a=fixture(),b=fixture(a.shared);a.api.S.settings.theme='dark';b.api.S.settings.fontSize='l';b.api.saveLocal();a.listeners.storage({key:'bwyfgw:wc:A:settings'});a.api.saveLocal();
  assert.equal(a.api.S.settings.theme,'dark');assert.equal(a.api.S.settings.fontSize,'l');
});
test('conflicting weekly text retains a recoverable copy',()=>{
  const a=fixture(),b=fixture(a.shared);a.api.S.weekly='first';a.api.saveLocal();b.api.S.weekly='second';b.api.saveLocal();
  assert.equal(b.api.store.get('weekly'),'second');assert.equal(b.api.store.get('weeklyRecovery').text,'first');
});
test('user switch clears all sensitive view caches and undo',()=>{
  const a=fixture();a.api.S.apMore.pending=[{docId:'private'}];a.api.S.team={private:true};a.api.S.search.res={private:true};a.api.S.undo=[{private:true}];a.api.S.res={bookings:['private']};a.api.switchUserStorage('B');
  assert.equal(a.api.S.userKey,'B');assert.deepEqual(Object.keys(a.api.S.apMore),[]);assert.equal(a.api.S.search.res,null);assert.equal(a.api.S.res,null);assert.equal(a.api.S.undo.length,0);assert.equal(Object.keys(a.api.S.team).length,0);
});
test('approval pagination locks concurrent clicks, deduplicates, rejects stale results',async()=>{
  let finish,calls=0;const a=fixture(new Map(),{approvalPage:async()=>{calls++;return new Promise(r=>{finish=r;});}});a.api.S.a={approval:{lists:{pending:{docs:[{docId:'1'}]}}}};
  const p=a.api.loadApprovalMore();await a.api.loadApprovalMore();assert.equal(calls,1);finish({docs:[{docId:'1'},{docId:'2'},{docId:'2'}]});await p;assert.equal(a.api.S.apMore.pending.length,1);assert.equal(a.api.S.apPages.pending,2);
  const late=a.api.loadApprovalMore();a.api.switchUserStorage('B');finish({docs:[{docId:'private'}]});await late;assert.equal(Object.keys(a.api.S.apMore).length,0);
});
test('remote clear is observed without resurrecting saved values',()=>{
  const a=fixture();a.api.S.todos.push({id:'one',title:'task'});a.api.S.weekly='report';a.api.saveLocal();a.shared.clear();a.listeners.storage({key:null});a.api.saveLocal();
  assert.equal(a.api.S.todos.length,0);assert.equal(a.api.S.weekly,'');assert.equal(a.shared.has('bwyfgw:wc:A:todos'),false);
});
test('storage quota failure returns false and preserves pending data for retry',()=>{
  const a=fixture();a.api.S.todos.push({id:'one',title:'task'});a.api.store.set=()=>false;assert.equal(a.api.saveLocal(),false);assert.equal(a.api.S.storageError,true);assert.equal(a.api.S.todos.length,1);
});

test('stored settings without newer defaults do not look deleted, and legacy to-dos keep stable ids',()=>{
  const shared=new Map([[key('settings'),JSON.stringify({theme:'dark'})],[key('todos'),JSON.stringify([{title:'old',at:5}])],[key('done'),JSON.stringify({'doc:1':1})]]);
  const a=fixture(shared),b=fixture(shared);
  assert.equal(a.api.S.todos[0].id,b.api.S.todos[0].id);assert.equal(a.api.S.settings.refreshMin,5);assert.equal(a.api.S.hidden['doc:1'],1);
  a.api.S.settings.fontSize='l';assert.equal(a.api.saveLocal(),true);assert.equal(b.api.store.get('settings').mailCount,100);
  b.api.S.todos[0].title='edited';b.api.saveLocal();a.api.saveLocal();assert.equal(a.api.S.todos[0].title,'edited');
});
test('a failing key stays pending while later keys such as the weekly draft are still saved',()=>{
  const a=fixture();a.api.S.todos.push({id:'t',title:'x'});a.api.S.weekly='draft';const real=a.api.store.set;let fail=true;a.api.store.set=(k,v)=>k==='todos'&&fail?false:real(k,v);
  assert.equal(a.api.saveLocal(),false);assert.equal(a.api.store.get('weekly'),'draft');assert.equal(a.api.store.get('todos',[]).length,0);
  fail=false;assert.equal(a.api.saveLocal(),true);assert.equal(a.api.store.get('todos').length,1);
});
test('weekly conflict keeps the other draft unless a recovery copy could be saved',()=>{
  const a=fixture(),b=fixture(a.shared);a.api.S.weekly='first';a.api.saveLocal();b.api.S.weekly='second';
  const real=b.api.store.set;b.api.store.set=(k,v)=>k==='weeklyRecovery'?false:real(k,v);assert.equal(b.api.saveLocal(),false);assert.equal(b.api.store.get('weekly'),'first');
  b.api.store.set=real;assert.equal(b.api.saveLocal(),true);assert.equal(b.api.store.get('weekly'),'second');assert.equal(b.api.store.get('weeklyRecovery').text,'first');
});
test('a storage event that merges another tab clears undo; user switch clears mail details',()=>{
  const a=fixture(),b=fixture(a.shared);a.api.S.undo=[{label:'x',todos:[]}];b.api.S.todos.push({id:'n',title:'new'});b.api.saveLocal();a.listeners.storage({key:key('todos')});
  assert.equal(a.api.S.undo.length,0);a.api.S.mailDet={1:{private:true}};a.api.S.mailDetBusy={1:Promise.resolve()};a.api.switchUserStorage('B');assert.equal(Object.keys(a.api.S.mailDet).length,0);assert.equal(Object.keys(a.api.S.mailDetBusy).length,0);
});
