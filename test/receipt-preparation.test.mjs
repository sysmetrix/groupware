import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const src = readFileSync(new URL('../src/live/wc/16b-receipt-preparation.js', import.meta.url), 'utf8');
const events = readFileSync(new URL('../src/live/wc/16-events.js', import.meta.url), 'utf8');

test('접수 준비는 최종 확인을 누르지 않고 입력값과 세션을 검증한다', () => {
  assert.doesNotMatch(src, /(?:click|press)\([^\n]*확인/);
  assert.match(src, /kind === '관외접수' \? '접수문서\(외부\)'/);
  assert.match(src, /kind === '관내접수' \? '접수문서\(내부\)'/);
  assert.match(src, /if \(!binderName\) throw/);
  assert.match(src, /binder\.inp\.value\.trim\(\) \|\| line\.inp\.value\.trim\(\)/);
  assert.match(src, /e\.isTrusted/);
  assert.match(src, /f\.contentDocument === d/);
  assert.match(src, /owner === getUserKey\(\)/);
  assert.match(src, /\['mousedown', 'mouseup', 'click'\]/);
  assert.match(src, /getDataSource\?\.\(\)\?\.getJsonRows/);
  assert.match(src, /ids\.has\(id\)/);
  assert.match(src, /applied\.replace/);
  assert.match(src, /before\.length !== 1/);
  assert.match(src, /watch\(document\)/);
  assert.match(src, /watch\(d\)/);
  assert.match(events, /prepareMyReceipt\(S\.pane\.url, d\.docId\)/);
});

test('문서 전환이나 중복 요청은 추가 클릭 없이 중단한다', async () => {
  let open = 0, blocked = [];
  const f = {isConnected:true, contentDocument:null, contentWindow:null};
  const S = {pane:{url:'doc'}, sel:{kind:'myReceipt',docId:'1'}};
  let release;
  const waiting = new Promise(resolve => { release = resolve; });
  const document = {addEventListener(){}, removeEventListener(){}};
  const ctx = {document, S, currentKey:'user', getUserKey:()=> 'user', $:()=>f, toast:s=>blocked.push(s), wait:()=>waiting, waitFor:async()=>null};
  const prepare = runInNewContext(src + '\nprepareMyReceipt', ctx);
  const first = prepare('doc','1');
  await prepare('doc','1');
  S.sel.docId = '2'; release(); await first;
  assert.equal(open,0); assert.ok(blocked.some(x=>x.includes('이미 진행'))); assert.ok(blocked.some(x=>x.includes('변경')));
});

test('문서 로딩 중 사용자가 조작하면 창을 열기 전에 중단한다', async () => {
  const listeners = new Map(), notices = [];
  let release, opened = 0;
  const waiting = new Promise(resolve => { release = resolve; });
  const document = {addEventListener:(n,fn)=>listeners.set(n,fn), removeEventListener:(n)=>listeners.delete(n)};
  const S = {pane:{url:'doc'}, sel:{kind:'myReceipt',docId:'1'}};
  const f = {isConnected:true, contentDocument:null, contentWindow:null};
  const ctx = {document,S,currentKey:'user',getUserKey:()=> 'user',$:()=>f,toast:s=>notices.push(s),wait:()=>waiting,waitFor:async()=>{opened++;return null;}};
  const prepare = runInNewContext(src+'\nprepareMyReceipt',ctx);
  const running = prepare('doc','1');
  listeners.get('pointerdown')({isTrusted:true}); release(); await running;
  assert.equal(opened,0); assert.equal(listeners.size,0);
  assert.ok(notices.some(s=>s.includes('중단')));
});


test('기본선 3명 중 2명만 먼저 로딩되면 전체가 연속 확인될 때까지 반영하지 않는다', () => {
  const make = runInNewContext(src + '\nreceiptGridCompletion');
  const members = [['1','가','001','기안'],['2','나','002','검토'],['3','다','003','결재']];
  const rows = members.map(([empSeq,empName,klUserType,klUserTypeName])=>({empSeq,empName,klUserType,klUserTypeName}));
  const ready = make(members); let apply = 0;
  for (const batch of [rows.slice(0,2), rows.slice(0,2), rows, rows, rows.slice(0,2), rows, rows, rows]) if (ready(batch)) apply++;
  assert.equal(apply, 1);
  assert.equal(make(members)([rows[0], rows[2], rows[1]]), null);
});

test('기록물철 선택 대기 중 양쪽 입력 또는 접수창 변경 시 반영을 차단한다', () => {
  const guard = runInNewContext(src + '\nreceiptBinderGuard');
  for (const change of ['binder','line','dialog','binderNode','lineNode']) {
    const receipt = {}, binder = {inp:{value:''}}, line = {inp:{value:''}};
    let currentReceipt = receipt, b = binder, l = line, applied = 0;
    if (change === 'binder') binder.inp.value = '다른 철';
    if (change === 'line') line.inp.value = '다른 결재선';
    if (change === 'dialog') currentReceipt = {};
    if (change === 'binderNode') b = {inp:{value:''}};
    if (change === 'lineNode') l = {inp:{value:''}};
    assert.throws(() => { guard(()=>{},()=>currentReceipt,receipt,(_,label)=>label === '기록물철' ? b : l,binder,line); applied++; });
    assert.equal(applied,0,change);
  }
  const receipt = {}, binder={inp:{value:''}}, line={inp:{value:''}};
  assert.doesNotThrow(()=>guard(()=>{},()=>receipt,receipt,(_,label)=>label==='기록물철'?binder:line,binder,line));
  const binderSrc = readFileSync(new URL('../src/live/wc/27-attendance-request.js', import.meta.url), 'utf8');
  assert.match(binderSrc, /beforeApply\(\);\s*assertLive\(\);\s*apply\[0\]\.click\(\)/);
});
