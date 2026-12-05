import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import * as chat from '../src/live/chat.mjs';
import {kstNow} from '../src/live/briefing.mjs';

const source = readFileSync(new URL('../src/live/wc/settings/automation.js', import.meta.url), 'utf8');
const copy = x => structuredClone(x);
function setup(shared = {}) {
  const data = shared.data || {A: [{id:'one', name:'메일', prompt:'안 읽은 메일 보여줘', time:'09:00', days:[1], on:true, last:'', lastAt:0}]};
  let owner = 'A', session = 'A', fail = false, confirmFn = async () => true;
  const tools = new Map();
  const messages = [], S = {view:'none'}, error = {textContent:''};
  const c = {S, R:{...chat,kstNow}, HOME_ACTS:{}, CHAT_TOOLS:new Map([['list_mail',{kind:'read'}],['run_briefing',{kind:'read'}]]), CHAT_AUTO_BLOCK:new Set(),
    getUserKey:()=>session, store:{get:()=>copy(data[owner] || []), set:(_,v)=>{if(fail)return false; data[owner]=copy(v); return true;}},
    setTimeout:()=>0, setInterval:()=>0, chatRegisterTool(t){tools.set(t.name,t);}, toast:x=>messages.push(x), logError(){},
    esc:x=>String(x).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;'), ic:()=>'',
    $:s=>s==='#autoError'?error:null, askConfirm:(...a)=>confirmFn(...a), navigator:{locks: shared.locks || {request:async (_key,_opts,fn)=>fn({})}}, Date,
  };
  Object.defineProperty(c,'currentKey',{get:()=>owner});
  vm.runInNewContext(source+'\nthis.html=autoCardHtml; this.input=autoFormInput;',c);
  const input = (id,value,extra={}) => c.input({id,value,closest:()=>true,...extra});
  return {c,S,data,messages,error,input,tools, fail:x=>fail=x, session:x=>session=x, owner:x=>owner=x, confirm:x=>confirmFn=x};
}

test('입력 중 렌더와 요일 변경 뒤에도 초안과 한국 시간 표시를 보존한다',()=>{
  const w=setup(); w.c.HOME_ACTS.autoEdit(null,'one');
  w.input('autoName','바뀐 이름'); w.input('autoPrompt','안 읽은 메일 보여줘'); w.input('autoTime','14:30');
  w.input('', '2', {name:'autoDay',checked:true});
  const html=w.c.html(); assert.match(html,/바뀐 이름/); assert.match(html,/14:30/); assert.match(html,/한국 시간/); assert.deepEqual([...w.S.autoForm.days],[1,2]);
});
test('다른 탭의 설정 변경이나 삭제는 덮어쓰지 않고 초안을 남긴다',async()=>{
  for (const change of ['edit','delete']) {const w=setup(); w.c.HOME_ACTS.autoEdit(null,'one'); w.input('autoName','내 초안');
    if(change==='edit')w.data.A[0].name='다른 탭'; else w.data.A=[];
    await w.c.HOME_ACTS.autoFormSave(); assert.match(w.error.textContent,/다른 탭/); assert.equal(w.S.autoForm.name,'내 초안'); assert.equal(w.data.A[0]?.name, change==='edit'?'다른 탭':undefined);
  }
});
test('실행 기록만 바뀌면 편집을 허용하고 최신 실행 기록을 보존한다',async()=>{
  const w=setup(); w.c.HOME_ACTS.autoEdit(null,'one'); w.input('autoName','변경'); w.data.A[0].lastAt=12345; w.data.A[0].last='2026-11-16';
  await w.c.HOME_ACTS.autoFormSave(); assert.equal(w.data.A[0].name,'변경'); assert.equal(w.data.A[0].lastAt,12345); assert.equal(w.data.A[0].last,'2026-11-16');
});
test('삭제 확인 중 최신 목록의 다른 항목을 보존하고 변경된 대상은 삭제하지 않는다',async()=>{
  for(const changed of [false,true]) {const w=setup(); let resume; w.confirm(()=>new Promise(r=>resume=r)); const pending=w.c.HOME_ACTS.autoDel(null,'one');
    w.data.A.push({...copy(w.data.A[0]),id:'two',name:'추가'}); if(changed)w.data.A[0].name='다른 탭'; resume(true); await pending;
    assert.deepEqual(w.data.A.map(x=>x.id),changed?['one','two']:['two']);
  }
});
test('저장 실패와 계정 변경에서 성공 표시 없이 데이터를 보존한다',async()=>{
  const w=setup(); w.fail(true); await w.c.HOME_ACTS.autoDel(null,'one'); assert.equal(w.data.A.length,1); assert.match(w.messages.at(-1),/저장하지 못/);
  await w.c.HOME_ACTS.autoToggle(null,'one'); assert.equal(w.data.A[0].on,true); assert.match(w.messages.at(-1),/저장하지 못/);
  w.c.HOME_ACTS.autoEdit(null,'one'); w.input('autoName','초안'); await w.c.HOME_ACTS.autoFormSave(); assert.match(w.error.textContent,/저장하지 못/); assert.equal(w.S.autoForm.name,'초안');
  w.fail(false); w.session('B'); await w.c.HOME_ACTS.autoFormSave(); assert.match(w.error.textContent,/계정이 변경/); assert.equal(w.data.A[0].name,'메일');
});

function lockWorld() {
  const held = new Set(), keys = [];
  return {keys, locks: {async request(key, opts, fn) {
    keys.push(key); if (held.has(key)) return fn(null);
    held.add(key); try {return await fn({name:key});} finally {held.delete(key);}
  }}};
}

test('다른 탭이 실행 잠금을 보유하면 모든 관리 변경은 안전하게 거절하고 해제 후 재시도한다',async()=>{
  const l=lockWorld(), a=setup(l), b=setup({data:a.data,locks:l.locks});
  let release; const busy=l.locks.request('bwyfgw:auto:A',{},()=>new Promise(r=>release=r));
  await b.c.HOME_ACTS.autoPreset(null,'mail'); assert.match(b.messages.at(-1),/사용 중/);
  await b.c.HOME_ACTS.autoToggle(null,'one'); assert.match(b.messages.at(-1),/사용 중/);
  await b.c.HOME_ACTS.autoDel(null,'one'); assert.match(b.messages.at(-1),/사용 중/);
  b.c.HOME_ACTS.autoEdit(null,'one'); b.input('autoName','초안'); await b.c.HOME_ACTS.autoFormSave(); assert.match(b.error.textContent,/사용 중/);
  const prep=await b.tools.get('manage_automation').run({action:'delete',index:1});
  assert.match((await prep.cards[0].onConfirm()).text,/사용 중/);
  assert.equal(a.data.A.length,1); assert.equal(a.data.A[0].name,'메일'); assert.equal(a.data.A[0].on,true);
  release(); await busy; await b.c.HOME_ACTS.autoFormSave(); assert.equal(a.data.A[0].name,'초안');
  assert.ok(l.keys.every(k=>k==='bwyfgw:auto:A'));
});

test('잠금 미지원 시 추가·수정·토글·삭제·대화 확인 모두 쓰기를 거절한다',async()=>{
  const w=setup(); w.c.navigator.locks=undefined;
  await w.c.HOME_ACTS.autoPreset(null,'mail'); assert.match(w.messages.at(-1),/동시 저장 방지/);
  await w.c.HOME_ACTS.autoToggle(null,'one'); assert.match(w.messages.at(-1),/동시 저장 방지/);
  await w.c.HOME_ACTS.autoDel(null,'one'); assert.match(w.messages.at(-1),/동시 저장 방지/);
  w.c.HOME_ACTS.autoEdit(null,'one'); w.input('autoName','미저장'); await w.c.HOME_ACTS.autoFormSave(); assert.match(w.error.textContent,/동시 저장 방지/);
  const manage=await w.tools.get('manage_automation').run({action:'off',index:1}); assert.match((await manage.cards[0].onConfirm()).text,/동시 저장 방지/);
  const create=await w.tools.get('create_automation').run({name:'새 메일',prompt:'안 읽은 메일 보여줘',time:'15:00',days:[2]}); assert.match((await create.cards[0].onConfirm()).text,/동시 저장 방지/);
  assert.equal(w.data.A.length,1); assert.equal(w.data.A[0].name,'메일'); assert.equal(w.data.A[0].on,true);
});

test('잠금 획득 직전 계정 변경 또는 규칙 변경을 다시 확인한다',async()=>{
  for (const change of ['account','rule']) {
    let resume; const locks={request:(_key,_opts,fn)=>new Promise(r=>{resume=()=>r(fn({}));})};
    const w=setup({locks}); const pending=w.c.HOME_ACTS.autoToggle(null,'one');
    if(change==='account')w.session('B'); else w.data.A[0].name='다른 탭';
    resume(); await pending; assert.equal(w.data.A[0].on,true); assert.match(w.messages.at(-1),change==='account'?/계정이 변경/:/변경되었거나/);
  }
});

test('동시 추가는 잠금을 얻은 쪽만 저장하며 다시 시도하면 양쪽 변경을 보존한다',async()=>{
  const l=lockWorld(), a=setup(l), b=setup({data:a.data,locks:l.locks});
  const [first,second]=await Promise.all([a.c.HOME_ACTS.autoPreset(null,'morning'),b.c.HOME_ACTS.autoPreset(null,'week')]);
  assert.equal(a.data.A.length,2); assert.match(b.messages.at(-1),/사용 중/);
  await b.c.HOME_ACTS.autoPreset(null,'week'); assert.equal(a.data.A.length,3);
});


test('이력이 없거나 예전 기록이면 결과를 추정하지 않고 표시한다', async () => {
  const w = setup(); assert.match(w.c.html(), /실행 이력 없음/);
  w.data.A[0].lastAt = Date.now(); assert.match(w.c.html(), /실행 시도 \(결과 미확인\)/);
  w.data.A[0].lastStatus = 'failed'; assert.match(w.c.html(), /조회 실패/);
  const list = await w.tools.get('list_automations').run({}); assert.match(list.cards[0].items[0].sub, /조회 실패/);
});

test('자동화 폼은 프리셋 채우기·요일 프리셋·실시간 문장 검증·시크 확인 카드를 제공한다', async () => {
  const w = setup();
  w.c.HOME_ACTS.autoNew();
  w.c.HOME_ACTS.autoFillPreset(null, 'morning');
  assert.equal(w.S.autoForm.name, '아침 브리핑');
  assert.equal(w.S.autoForm.prompt, '아침 브리핑 해줘');
  w.c.HOME_ACTS.autoDaysPreset(null, '0,1,2,3,4,5,6');
  assert.deepEqual([...w.S.autoForm.days], [0, 1, 2, 3, 4, 5, 6]);
  const html = w.c.html();
  assert.match(html, /auto-chk ok/);
  assert.match(html, /hm-auto-dot/);
  assert.match(html, /hm-auto-kpi/);
  w.c.HOME_ACTS.autoDup(null, 'one');
  assert.equal(w.S.autoForm.id, '');
  assert.match(w.S.autoForm.name, /복사/);
  await w.c.HOME_ACTS.autoToggleAll(null, 'off');
  assert.equal(w.data.A[0].on, false);
  await w.c.HOME_ACTS.autoToggleAll(null, 'on');
  assert.equal(w.data.A[0].on, true);
  const prep = await w.tools.get('create_automation').run({name: '아침', prompt: '아침 브리핑 해줘', time: '09:00', days: [1, 2, 3, 4, 5]});
  assert.equal(prep.cards[0].variant, 'mail');
  assert.equal(prep.cards[0].confirmLabel, '자동화 등록');
});
