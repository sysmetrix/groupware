import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as TP from '../src/live/todo-plan.mjs';

// v1.74: 할 일의 '확인함' 표시를 그룹웨어 개인 ToDo의 확인 기록 하나로 PC 사이에 맞춘다.
const frag = readFileSync(new URL('../src/live/wc/todo/hide-snooze-undo.js', import.meta.url), 'utf8');
const today = readFileSync(new URL('../src/live/wc/home/today.js', import.meta.url), 'utf8');
const storage = readFileSync(new URL('../src/live/wc/core/storage.js', import.meta.url), 'utf8');
const views = readFileSync(new URL('../src/live/wc/core/views.js', import.meta.url), 'utf8');
const todo = readFileSync(new URL('../src/live/wc/todo/todo.js', import.meta.url), 'utf8');

// 그룹웨어 ToDo 를 흉내 낸다(목록·만들기·고치기(base 비교)·완료·지우기). 세 PC가 같은 그룹웨어를 본다.
function fakeGw() {
  const rows = [];
  let seq = 900;
  const row = r => ({todoSeq: r.id, todoName: r.title, contents: r.contents, todoLevel: 1, todoStatus: r.done ? '2' : '1', processRate: r.done ? 100 : 0, loginUserTodoOwnerYn: 'Y', loginUserTodoCreateYn: 'Y', children: []});
  const api = {
    rows, writes: 0,
    todoList: async () => ({todos: rows.map(row), complete: true, at: ''}),
    todoCreate: async ({title, contents}) => { const id = String(++seq); rows.push({id, title, contents, done: false}); api.writes++; return {id}; },
    todoUpdate: async (id, patch, {base} = {}) => { const r = rows.find(x => x.id === id); if (base !== undefined && r.contents !== base) { const e = new Error('conflict'); e.code = 'CONFLICT'; throw e; } Object.assign(r, patch); api.writes++; },
    todoSetDone: async (id, d) => { rows.find(x => x.id === id).done = d; },
    todoDelete: async id => { rows.splice(rows.findIndex(x => x.id === id), 1); },
  };
  return api;
}

function pc(gw, {actions = []} = {}) {
  const timers = [], toasts = [], local = new Map();
  const R = {...TP, dday: () => 0};
  const ctx = {
    S: {hidden: {}, snooze: {}, plan: {}, todos: [], undo: [], multi: new Set(), settings: {}, a: {actions, status: [{name: 'mail', ok: true}]}, view: 'today'},
    R, GW: gw, currentKey: 'u1', Date, Object, JSON, Set, Number, String, Array, Math,
    store: {get: (k, d) => (local.has(k) ? JSON.parse(local.get(k)) : d), set: (k, v) => { local.set(k, JSON.stringify(v)); return true; }},
    setTimeout: fn => { timers.push(fn); return timers.length; },
    todoGwOk: () => true, todoNorm: x => R.tdFromGw(x), stateOf: x => x.state || 'todo',
    toast: m => toasts.push(m), toastUndo: m => toasts.push(m), saveLocal() {}, afterMark() {}, render() {}, logError: (w, m) => { throw new Error(w + ': ' + m); },
    esc: s => String(s), ic: () => '',
  };
  vm.createContext(ctx);
  vm.runInContext(frag, ctx);
  ctx.afterMark = () => {}; // 화면 다시 그리기는 이 시험 밖
  ctx.isHidden = k => !!ctx.S.hidden[k] || ctx.doneHas(k);
  ctx.flush = async () => { while (timers.length) await timers.shift()(); };
  ctx.load = async () => { const r = await gw.todoList(); ctx.doneSyncIngest(r.todos.map(x => R.tdFromGw(x)), true); };
  ctx.toasts = toasts;
  return ctx;
}

test('dmCompose·dmRead: 키와 시각이 그대로 오가고, 1,500자를 넘으면 오래된 것부터 덜어 낸다', () => {
  const t0 = Date.UTC(2026, 11, 6);
  const c = TP.dmCompose({'mail:INBOX:1': t0, 'att:20261202': t0 + 5000});
  const meta = TP.tdMetaParse(c.text).meta;
  assert.ok(TP.dmIsRecord({meta}));
  assert.deepEqual(TP.dmRead([{meta}]), {'mail:INBOX:1': t0, 'att:20261202': t0 + 5000});
  const big = Object.fromEntries(Array.from({length: 120}, (_, i) => [`mail:INBOX:${10000000 + i}`, t0 + i * 1000]));
  const b = TP.dmCompose(big);
  assert.ok(b.text.length <= 1500 && b.kept > 20 && b.dropped > 0);
  const kept = TP.dmRead([{meta: TP.tdMetaParse(b.text).meta}]);
  assert.ok(kept['mail:INBOX:10000119'] && !kept['mail:INBOX:10000000'], '새 것을 남기고 오래된 것을 덜어 낸다');
  assert.equal(TP.dmIsRecord({meta: {dm: {}}, readonly: true}), false, '남이 준 ToDo는 기록으로 보지 않는다');
});

test('사무실에서 확인함 → 집 PC에서도 사라지고, 하루가 지나도 다시 나오지 않는다', async () => {
  const gw = fakeGw(), x = {key: 'mail:INBOX:11423899', type: 'mail', title: '메일'};
  const office = pc(gw, {actions: [x]}), home = pc(gw, {actions: [x]});
  office.markDoneKeys([x.key]);
  await office.flush();
  assert.equal(gw.rows.length, 1);
  assert.equal(gw.rows[0].title, TP.DM_TITLE);
  assert.equal(gw.rows[0].done, true, '기록 ToDo는 완료 상태(진행 목록·D-day에 안 보임)');
  assert.equal(office.S.hidden[x.key], undefined, '24시간 뒤 다시 나오는 숨기기 표시가 아니다');
  assert.equal(home.isHidden(x.key), false);
  await home.load();
  assert.equal(home.isHidden(x.key), true, '다른 PC에서 확인한 것이 보이지 않는다');
  assert.match(office.toasts.at(-1), /다른 PC/);
});

test('되돌리기는 다른 PC에도 반영되고, 두 PC가 따로 확인해도 서로 지우지 않는다', async () => {
  const gw = fakeGw();
  const a = pc(gw), b = pc(gw);
  a.markDoneKeys(['mail:INBOX:1']); await a.flush();
  await b.load();
  b.markDoneKeys(['mail:INBOX:2']);
  a.markDoneKeys(['notice:7']);
  await b.flush(); await a.flush(); // a 는 b 가 쓴 뒤의 기록에 덧붙인다
  await a.load(); await b.load();
  for (const c of [a, b]) for (const k of ['mail:INBOX:1', 'mail:INBOX:2', 'notice:7']) assert.equal(c.doneHas(k), true, k);
  a.undo(); await a.flush(); // notice:7 확인을 되돌림
  await b.load();
  assert.equal(b.doneHas('notice:7'), false);
  assert.equal(b.doneHas('mail:INBOX:1'), true);
  assert.equal(gw.rows.length, 1, '기록은 하나');
});

test('그 사이 다른 PC가 기록을 고쳤으면(CONFLICT) 다시 읽어 합친다', async () => {
  const gw = fakeGw();
  const a = pc(gw), b = pc(gw);
  a.markDoneKeys(['mail:INBOX:1']); await a.flush();
  const realList = gw.todoList; let once = true;
  gw.todoList = async () => { const r = await realList(); if (once) { once = false; const rec = gw.rows[0]; rec.contents = TP.dmCompose({...TP.dmRead([{meta: TP.tdMetaParse(rec.contents).meta}]), 'mail:INBOX:9': Date.now()}).text; } return r; };
  b.markDoneKeys(['mail:INBOX:2']); await b.flush();
  const map = TP.dmRead([{meta: TP.tdMetaParse(gw.rows[0].contents).meta}]);
  assert.deepEqual(Object.keys(map).sort(), ['mail:INBOX:1', 'mail:INBOX:2', 'mail:INBOX:9']);
});

test('결재·접수 문서는 기록하지 않고(그룹웨어에서 처리해야 빠짐) 예전처럼 이 PC에서만 숨긴다', async () => {
  const gw = fakeGw();
  const a = pc(gw, {actions: [{key: 'doc:pending:1', type: 'doc'}, {key: 'doc:sent:2', type: 'doc', state: 'confirm'}]});
  a.markDoneKeys(['doc:pending:1', 'doc:sent:2']); await a.flush();
  assert.ok(a.S.hidden['doc:pending:1'] > 0);
  assert.equal(a.doneHas('doc:pending:1'), false);
  assert.equal(a.doneHas('doc:sent:2'), true, "'끝났는지 확인' 문서는 기록한다");
});

test('확인 단추: 메일·공지·끝났는지 확인·근태 확인에 있고, 결재 문서와 참고 항목에는 없다', () => {
  const a = pc(fakeGw());
  assert.equal(a.doneOffered({key: 'mail:INBOX:1', type: 'mail'}), true);
  assert.equal(a.doneOffered({key: 'notice:1', type: 'notice'}), true);
  assert.equal(a.doneOffered({key: 'doc:x:1', type: 'doc', state: 'confirm'}), true);
  assert.equal(a.doneOffered({key: 'att:20261202', type: 'attendance', state: 'check'}), true);
  assert.equal(a.doneOffered({key: 'doc:pending:1', type: 'doc'}), false);
  assert.equal(a.doneOffered({key: 'mail:INBOX:2', type: 'mail', scope: 'ref'}), false);
  assert.match(a.doneBtnHtml({key: 'mail:INBOX:1', type: 'mail'}), /data-act="markDone"[^>]*>.*확인함/);
});

test('화면 연결: 목록 줄·숨김 판정·다시 나오기·ToDo 목록 제외', () => {
  assert.match(today, /doneOffered\(x\)/);
  assert.match(today, /data-act="batchDone"/);
  assert.match(storage, /const isHidden = k => !!S\.hidden\[k\] \|\| \(typeof doneHas === 'function' && doneHas\(k\)\)/);
  assert.match(views, /const resurfaced = k => isHidden\(k\) && !\(typeof doneHas === 'function' && doneHas\(k\)\)/);
  assert.match(todo, /TD\.list = all\.filter\(t => !R\.tdIsSystemRecord\(t\)\)/); // v1.95: 확인 기록(dmIsRecord)과 정책 동향 설정 기록을 함께 뺀다(todo-plan.mjs tdIsSystemRecord)
  assert.match(todo, /doneSyncIngest\(all, r\.complete !== false\)/);
});

test('숨긴 항목에서 다시 보이기: 확인함이면 다른 PC에서도 다시 보인다', async () => {
  const gw = fakeGw();
  const a = pc(gw), b = pc(gw);
  a.markDoneKeys(['mail:INBOX:5']); await a.flush();
  await b.load(); assert.equal(b.doneHas('mail:INBOX:5'), true);
  b.unhideKeys(['mail:INBOX:5']); await b.flush();
  await a.load();
  assert.equal(a.doneHas('mail:INBOX:5'), false);
  b.undo(); await b.flush(); // 다시 보이기를 되돌리면 다시 확인함
  await a.load();
  assert.equal(a.doneHas('mail:INBOX:5'), true);
  assert.match(today, /data-act="unhide"/);
});
