import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

async function setup() {
  const src = await readFile(new URL('../src/live/wc/chat/ui.js', import.meta.url), 'utf8');
  const st = {msgs: [], busy: false, draft: ''};
  const listeners = {};
  const root = {activeElement: null, addEventListener(name, fn) { listeners[name] = fn; }};
  const input = {value:'old', style:{}, scrollHeight:30};
  const log = {id:'chLog', scrollHeight:1000, scrollTop:100, clientHeight:200, innerHTML:'', querySelectorAll() { return []; }, querySelector() { return null; }};
  const els = {'#chLog':log, '#chInput':input};
  const timers = new Map(); let timerSeq = 0;
  const ctx = {HOME_ACTS:{}, root, setInterval: () => 123, queueMicrotask: fn => fn(), setTimeout: (fn, ms) => { timers.set(++timerSeq, {fn, ms}); return timerSeq; }, clearTimeout: id => timers.delete(id), esc: s => String(s ?? ''), ic: () => '', chatState:()=>st, chatSuggestions:()=>[], chatMode:()=>({}), $: s=>els[s], chatClear:()=>{st.msgs=[];st.draft='';}, Date};
  vm.runInNewContext(src + '\nthis.card=chatCardHtml;this.refresh=chatRefresh;this.soon=chatRefreshSoon;this.view=chatView;this.timer=chatDayTimer;', ctx);
  return {ctx,st,log,input,listeners,timers,flush: () => { const list = [...timers.values()]; timers.clear(); list.forEach(t => t.fn()); }};
}

test('실행 중 확인 카드에는 재실행 버튼 대신 진행 상태를 표시한다', async () => {
  const {ctx} = await setup();
  const html = ctx.card({type:'confirm', state:'running', title:'처리', result:'진행 중…', id:'x'});
  assert.match(html, /진행 중/); assert.doesNotMatch(html, /data-act="chatConfirm"|data-act="chatCancel"/);
  assert.equal(ctx.timer, 123);
});

test('답변 갱신과 화면 복귀 시 읽던 스크롤을 유지하고 새 대화는 입력을 비운다', async () => {
  const {ctx,st,log,input,listeners} = await setup();
  st.msgs = [{role:'user', text:'질문', at:Date.now()}];
  ctx.refresh(); assert.equal(log.scrollTop, 100);
  log.scrollTop=72; listeners.scroll({target:log});
  log.scrollTop=0; ctx.view(); assert.equal(log.scrollTop,72);
  ctx.HOME_ACTS.chatClear(); assert.equal(input.value,''); assert.equal(st.logTop,0);
});

test('스트리밍 조각 갱신은 60ms 모아 한 번만 그리고, 즉시 갱신은 예약된 갱신을 취소한다', async () => {
  const {ctx,st,log,timers,flush} = await setup();
  st.msgs = [{role:'user', text:'질문', at:Date.now()}, {role:'ai', text:'조각 답', state:'done', at:Date.now()}];
  ctx.soon(); ctx.soon(); ctx.soon();
  assert.equal(timers.size, 1, 'many chunks schedule one refresh');
  assert.equal([...timers.values()][0].ms, 60);
  flush(); assert.match(log.innerHTML, /조각 답/); assert.equal(timers.size, 0);
  ctx.soon(); ctx.soon(); ctx.refresh();
  assert.equal(timers.size, 0, 'an immediate refresh cancels the pending one');
  const eng = await readFile(new URL('../src/live/wc/chat/engine.js', import.meta.url), 'utf8');
  assert.equal((eng.match(/typeof chatRefreshSoon === 'function'\) chatRefreshSoon\(\); else chatRefresh\(\)/g) || []).length, 2, 'both streaming paths coalesce and fall back when the helper is absent');
});
