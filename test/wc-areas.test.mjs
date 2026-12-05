import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {stripNonCode, loadWc} from '../scripts/lib/wc-analyze.mjs';
import {areaUses, checkAreas, readAreas, stateUses, checkState, initState, readState, storageViolations} from '../scripts/lib/wc-areas.mjs';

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
  assert.deepEqual(keys.todos, {owner: 'todo', writers: ['home']});
  assert.deepEqual(keys.view, {owner: 'core'});
  assert.deepEqual(checkState(uses, {keys}).fails, []);
  const {fails} = checkState(uses, {keys: {todos: {owner: 'todo'}, view: {owner: 'core'}}});
  assert.equal(fails.length, 1);
  assert.match(fails[0], /S\.todos \(주인 todo\) 을\(를\) home 영역\(home\/today\.js\)에서 바꿈/);
  assert.match(checkState(uses, {keys: {todos: {owner: 'todo', writers: ['home']}}}).fails[0], /S\.view 의 주인이 state\.json 에 없음/);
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
});
