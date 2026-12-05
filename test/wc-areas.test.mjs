import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {stripNonCode, loadWc} from '../scripts/lib/wc-analyze.mjs';
import {areaUses, checkAreas, readAreas, stateUses, checkState, initState, readState, storageViolations, stateAccessViolations} from '../scripts/lib/wc-areas.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const part = (file, raw) => ({file, raw, code: stripNonCode(raw)});
const model = parts => ({parts});

test('cross-area use is found; property access, object keys and strings are not uses', () => {
  const r = areaUses(model([
    part('todo/todo.js', '  function todoOpen() {}\n  function todoInner() {}\n'),
    part('chat/ui.js', "  function chatGo() { todoOpen(); x.todoInner(); const o = {todoInner: 1}; return 'todoInner'; }\n"),
  ]));
  assert.deepEqual(r.uses.map(u => `${u.from.join()}>${u.to}.${u.name}`), ['chat>todo.todoOpen']);
});

test('private names used from another area fail; core is shared; unused exports warn', () => {
  const r = areaUses(model([
    part('core/shell.js', '  function esc() {}\n'),
    part('todo/todo.js', '  function todoOpen() {}\n  function todoInner() { esc(); }\n  function todoOld() {}\n'),
    part('chat/ui.js', '  function chatGo() { todoOpen(); todoInner(); esc(); }\n'),
  ]));
  const cfg = {areas: {core: {shared: true}, todo: {exports: ['todoOpen', 'todoOld']}, chat: {exports: []}}};
  const {fails, warns} = checkAreas(r, cfg, ['core/shell.js', 'todo/todo.js', 'chat/ui.js']);
  assert.equal(fails.length, 1);
  assert.match(fails[0], /todo 영역의 공개하지 않은 이름 todoInner 을\(를\) chat\/ui\.js/);
  assert.deepEqual(warns, ['todo.exports 의 todoOld 을(를) 다른 영역이 쓰지 않음(공개 목록에서 뺄 수 있음)']);
});

test('typeof guards are classified by where the name lives', () => {
  const r = areaUses(model([
    part('todo/todo.js', "  function todoOpen() {}\n  function a() { if (typeof todoOpen === 'function') todoOpen(); if (typeof chatGo === 'function') chatGo(); if (typeof gone === 'function') gone(); }\n"),
    part('chat/ui.js', '  function chatGo() {}\n'),
  ]));
  assert.deepEqual(r.guards.map(g => `${g.name}:${g.kind}`), ['todoOpen:same-file', 'chatGo:cross-area', 'gone:outside']);
});

test('real fragments keep to src/live/wc/areas.json', async () => {
  const m = await loadWc(root);
  const {fails} = checkAreas(areaUses(m), await readAreas(root), m.parts.map(p => p.file));
  assert.deepEqual(fails, []);
});

test('S keys: owner and listed writers may change a key, core always may, others fail', () => {
  const uses = stateUses(model([
    part('core/storage.js', '  const S = {todos: []};\n  function reset() { S.todos = []; S.view = "home"; }\n'),
    part('todo/todo.js', '  function add(t) { S.todos.push(t); S.todos.sort(); S.todos.splice(9); }\n'),
    part('home/today.js', '  function f() { S.todos.length = 0; const n = S.todos.length; }\n'),
    part('chat/ui.js', '  function g() { return S.todos.length; }\n'),
  ]));
  const keys = initState(uses);
  // R2: 둘 이상의 기능 영역이 바꾸면 공유 화면 상태(주인 core, 이유 필요)
  assert.deepEqual(keys.todos, {owner: 'core', writers: ['home', 'todo'], why: ''});
  assert.deepEqual(keys.view, {owner: 'core'});
  assert.match(checkState(uses, {keys}).fails.join('|'), /S\.todos 를 여러 영역이 함께 바꾸는데 이유\(why\)가 없음/);
  keys.todos.why = '시험: 목록을 두 영역이 함께 씀';
  assert.deepEqual(checkState(uses, {keys}).fails, []);
  const {fails} = checkState(uses, {keys: {todos: {owner: 'todo'}, view: {owner: 'core'}}});
  assert.equal(fails.length, 1);
  assert.match(fails[0], /S\.todos \(주인 todo\) 을\(를\) home 영역\(home\/today\.js\)에서 바꿈/);
  const both = checkState(uses, {keys: {todos: {owner: 'todo', writers: ['home']}}}).fails.join('|');
  assert.match(both, /S\.todos 은\(는\) todo 영역 자료인데 함께 바꾸는 영역\(home\)이 있음/);
  assert.match(both, /S\.view 의 주인이 state\.json 에 없음/);
});

test('writes through an alias of S.key count; S itself may not be aliased, indexed, destructured or Object.assign-ed outside core', () => {
  const m = model([
    part('core/storage.js', '  const S = {budget: {}};\n  function init() { Object.assign(S, {budget: {}}); }\n'),
    part('chat/ui.js', '  function f() { const b = S.budget; b.mode = "x"; b.list.push(1); }\n'),
    part('home/a.js', '  function g() { const s = S; const {view} = S; S["view"] = 1; Object.assign(S, {x: 1}); }\n'),
  ]);
  assert.equal(stateUses(m).get('budget').writes.get('chat'), 2);
  assert.deepEqual(stateAccessViolations(m).map(x => x.replace(/^home\/a\.js:1 /, '')), ['S 를 다른 이름으로 받음', 'S[…] 대괄호 접근', 'S 구조분해', 'core 밖에서 Object.assign(S, …)']);
});

test('localStorage is used directly only in core/storage.js; strings and comments do not count', () => {
  const v = storageViolations(model([
    part('core/storage.js', '  const LS = {get: k => localStorage.getItem(k)};\n'),
    part('core/shell.js', "  // localStorage 를 쓰지 않는다\n  const t = 'localStorage';\n  const p = LS.get('x');\n"),
    part('safety/governance.js', '  const n = localStorage.length;\n'),
  ]));
  assert.deepEqual(v, ['safety/governance.js:1']);
});

test('real fragments keep to src/live/wc/state.json and use LS', async () => {
  const m = await loadWc(root);
  assert.deepEqual(checkState(stateUses(m), await readState(root)).fails, []);
  assert.deepEqual(storageViolations(m), []);
  assert.deepEqual(stateAccessViolations(m), []);
});

// R2 독립 검토 반영: 접근 함수(return S.키)로 받은 객체를 바꾸는 것도 그 키를 바꾸는 것이고, 같은 이름의 다른 변수와는 헷갈리지 않는다.
test('alias writes follow accessor functions and lexical bindings', () => {
  const m = model([
    part('core/storage.js', '  const S = {res: null, budget: {}};\n'),
    part('schedule/resource.js', '  function resState() { if (!S.res) S.res = {}; return S.res; }\n'),
    part('chat/ui.js', '  function f() { const rs = resState(); rs.sel = 1; }\n  function g() { const rs = {}; rs.sel = 2; }\n  function h() { let b = S.budget; { const b = {}; b.mode = 1; } }\n'),
  ]);
  const u = stateUses(m);
  assert.equal(u.get('res').writes.get('chat'), 1);
  assert.equal(u.get('budget').writes.get('chat'), undefined);
});

test('storage access is read from the syntax tree; workcenter may touch it only inside install', () => {
  const m = model([
    part('core/storage.js', '  const S = {};\n'),
    part('home/a.js', "  // localStorage 는 쓰지 않는다\n  const s = 'localStorage';\n  const x = window[\n    'localStorage'];\n"),
  ]);
  assert.deepEqual(storageViolations(m), ['home/a.js:3']);
  m.workcenter = "const api = { install(src) { try { localStorage.setItem('k', src); } catch {} } };\n";
  assert.deepEqual(storageViolations(m), ['home/a.js:3']);
  m.workcenter += "localStorage.clear();\n";
  assert.match(storageViolations(m)[1], /밖 1곳/);
});

test('accessor that returns a local alias of S.key, and writes rooted in the accessor call, count', () => {
  const m = model([
    part('core/storage.js', '  const S = {cal: {}};\n'),
    part('schedule/calendar.js', '  function teamCfg() { const cs = S.cal; cs.day = cs.day || ""; return cs; }\n'),
    part('home/home-view.js', '  function f() { teamCfg().day = "20261206"; teamCfg().layers.x = 1; }\n'),
  ]);
  assert.equal(stateUses(m).get('cal').writes.get('home'), 2);
});
