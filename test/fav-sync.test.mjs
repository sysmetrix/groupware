import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import * as F from '../src/live/fav-model.mjs';
import * as TP from '../src/live/todo-plan.mjs';

// v1.269 즐겨찾기를 다른 PC와 맞추기. 두 PC가 같은 (흉내 낸) 그룹웨어를 본다. 주소는 지어낸 것이다.
const read = f => readFileSync(new URL('../src/live/' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const frag = read('wc/core/fav-sync.js'), R = {...F, ...TP};
const mk = (...n) => n.reduce((l, x) => F.favAdd(l, {url: `${x}.example.com`, name: x}).list, []);
const names = l => l.map(f => f.name).join('');

function fakeGw() {
  const rows = []; let seq = 900;
  const row = r => ({todoSeq: r.id, todoName: r.title, contents: r.contents, todoLevel: 1, todoStatus: r.done ? '2' : '1', loginUserTodoOwnerYn: 'Y', loginUserTodoCreateYn: 'Y', children: []});
  const find = id => rows.find(x => x.id === id);
  const g = {rows, writes: 0, complete: true, mangle: null, tick: 0,
    todoList: async () => ({todos: rows.map(row), complete: g.complete}),
    todoCreate: async ({title, contents}) => { g.writes++; const id = 'td' + (++seq); rows.push({id, title, contents: g.mangle ? g.mangle(contents) : contents, done: false}); return {id}; },
    todoUpdate: async (id, p, {base}) => { const r = find(id); if (r.contents !== base) throw Object.assign(new Error('그 사이 바뀜'), {code: 'CONFLICT'}); g.writes++; r.contents = g.mangle ? g.mangle(p.contents) : p.contents; },
    todoSetDone: async (id, d) => { find(id).done = d; }};
  return g;
}
let clock = 1_800_000_000_000;
function pc(gw, list = []) {
  const local = new Map(), timers = [], logs = [];
  const put = (k, v) => { local.set(k, JSON.stringify(v)); return true; };
  if (list) put('settings', {favLinks: list});
  const ctx = {S: {settings: {favLinks: list || []}}, R, GW: gw, currentKey: 'u1', getUserKey: () => 'u1', window: {}, HOME_ACTS: {}, root: {activeElement: null}, $: () => null, Error, JSON, Object, Array, Number, String, Math,
    Date: class extends Date { constructor(...a) { super(...(a.length ? a : [clock])); } static now() { return ++clock; } },
    store: {get: (k, d) => local.has(k) ? JSON.parse(local.get(k)) : d, set: put, del: k => local.delete(k)},
    setTimeout: fn => { timers.push(fn); return timers.length; }, todoGwOk: () => true, syncLocal: () => { const s = local.get('settings'); if (s) ctx.S.settings = {...ctx.S.settings, ...JSON.parse(s)}; },
    saveLocal: () => put('settings', ctx.S.settings), renderNav() {}, logError: (w, m) => logs.push(m), esc: String, htmlSet: () => false};
  vm.createContext(ctx);
  vm.runInContext('function favList() { return R.favClean(S.settings.favLinks); }\n' + frag + '\nthis.api = {favSync, favSyncIngest, favSyncRun, favSyncHtml};', ctx);
  return {ctx, local, logs, api: ctx.api,
    get list() { return F.favClean(ctx.S.settings.favLinks); },
    set(l) { ctx.S.settings.favLinks = l; ctx.saveLocal(); },
    sync: () => ctx.api.favSyncRun(), flush: async () => { while (timers.length) await timers.shift()(); },
    err: () => ctx.api.favSync().err};
}
const ids = (p, n) => p.list.find(f => f.name === n).id;

test('기록: 그대로 오가고, 짧은 주소 28개는 한 칸에 들어가며, 넘치면 저장하지 않는다', () => {
  const l = F.favEdit(mk('a', 'b', 'c'), mk('a', 'b', 'c')[1].id, {url: 'http://b2.example.com/x?p=1&q="<2>"', name: '비 & <b>⟧', mark: '⟦비'}).list;
  const c = F.favSyncCompose(l), rec = {title: TP.FAV_SYNC_TITLE, meta: TP.tdMetaParse(c.text).meta};
  assert.equal(c.ok, true); assert.deepEqual(F.favSyncRead([rec]), {ok: true, list: l});
  assert.equal(F.favSyncCompose(Array.from({length: 28}, (_, i) => ({name: `업무 도구${i}`, url: `https://tool-${i}.vercel.app/`}))).ok, true);
  assert.equal(F.favSyncCompose([{url: 'https://a.example.com/' + 'x'.repeat(1500)}]).ok, false);
  assert.equal(F.favSyncRead([]), null); assert.equal(TP.tdIsSystemRecord(rec), true, '할 일 목록에 나오지 않는다');
  assert.equal(F.favSyncRead([{title: TP.FAV_SYNC_TITLE, meta: {}}]).ok, false, '내용이 망가진 기록');
  assert.equal(TP.favSyncIsRecord({...rec, readonly: true}), false, '남이 준 ToDo는 기록이 아니다');
});

test('사무실에서 등록하면 집에서 그대로 보이고, 추가·수정·순서·삭제가 양쪽으로 오간다', async () => {
  const gw = fakeGw(), a = pc(gw, mk('a', 'b', 'c')), b = pc(gw);
  await a.sync(); assert.equal(gw.rows.length, 1); assert.equal(gw.rows[0].done, true); assert.equal(a.err(), '');
  await b.sync(); assert.equal(names(b.list), 'abc'); const w = gw.writes;
  await b.sync(); await a.sync(); assert.equal(gw.writes, w, '바뀐 것이 없으면 쓰지 않는다');
  b.set(F.favMove(b.list, ids(b, 'c'), -2)); await b.sync(); await a.sync(); assert.equal(names(a.list), 'cab');
  a.set(F.favEdit(a.list, ids(a, 'a'), {url: 'a.example.com', name: 'A'}).list); await a.sync(); await b.sync(); assert.equal(names(b.list), 'cAb');
  b.set(F.favDrop(b.list, ids(b, 'b'))); await b.sync(); await a.sync(); assert.equal(names(a.list), 'cA', '삭제한 것이 되살아나지 않는다');
  a.set([]); await a.sync(); await b.sync(); assert.equal(b.list.length, 0, '마지막 하나를 삭제해도 맞춰진다'); assert.equal(gw.rows.length, 1);
});

test('두 PC에서 따로 추가·삭제해도 서로의 것을 지우지 않는다', async () => {
  const gw = fakeGw(), a = pc(gw, mk('a', 'b')), b = pc(gw); await a.sync(); await b.sync();
  a.set(F.favAdd(a.list, {url: 'x.example.com', name: 'x'}).list); b.set(F.favDrop(F.favAdd(b.list, {url: 'y.example.com', name: 'y'}).list, ids(b, 'a')));
  await a.sync(); await b.sync(); await a.sync();
  assert.deepEqual([...names(a.list)].sort(), ['b', 'x', 'y']); assert.equal(names(a.list), names(b.list));
  // 삭제와 수정이 겹치면 수정한 것을 남긴다
  a.set(F.favDrop(a.list, ids(a, 'b'))); b.set(F.favEdit(b.list, ids(b, 'b'), {url: 'b.example.com', name: 'B'}).list);
  await a.sync(); await b.sync(); await a.sync(); assert.ok(names(a.list).includes('B')); assert.equal(names(a.list), names(b.list));
});

test('처음 맞추는 PC는 양쪽 것을 모두 남긴다(이미 따로 등록해 둔 PC)', async () => {
  const gw = fakeGw(), a = pc(gw, mk('a', 'b')), b = pc(gw, mk('b', 'z')); await a.sync(); await b.sync(); await a.sync();
  assert.equal(names(a.list), 'abz'); assert.equal(names(b.list), 'abz');
});

test('이 PC의 자료를 지워도 다른 PC의 즐겨찾기를 지우지 않는다', async () => {
  const gw = fakeGw(), a = pc(gw, mk('a', 'b')); await a.sync();
  a.local.delete('settings'); a.ctx.S.settings = {favLinks: []}; // 기준(favBase)만 남은 경우
  await a.sync(); assert.equal(names(a.list), 'ab'); assert.equal(names(F.favSyncRead([{meta: TP.tdMetaParse(gw.rows[0].contents).meta}]).list), 'ab');
});

test('그룹웨어에서 기록을 지우거나 망가뜨려도 목록을 잃지 않고 다시 만든다', async () => {
  const gw = fakeGw(), a = pc(gw, mk('a', 'b')), b = pc(gw); await a.sync(); await b.sync();
  gw.rows.length = 0; await b.sync(); assert.equal(names(b.list), 'ab'); assert.equal(gw.rows.length, 1);
  gw.rows[0].contents = '메모를 고침'; await a.sync(); assert.equal(names(a.list), 'ab'); assert.equal(gw.rows.length, 1, '기록이 하나 더 생기지 않는다');
  const cut = JSON.parse(gw.rows[0].contents.match(/gwb:(.*)⟧/)[1]); cut.fav.l.pop(); // 한 줄만 사라짐: 확인값이 맞지 않으니 삭제로 보지 않는다
  gw.rows[0].contents = gw.rows[0].contents.replace(/gwb:.*⟧/, 'gwb:' + JSON.stringify(cut) + '⟧'); await b.sync(); assert.equal(names(b.list), 'ab');
});

test('목록을 다 읽지 못했으면 아무것도 바꾸거나 만들지 않는다', async () => {
  const gw = fakeGw(), a = pc(gw, mk('a')); gw.complete = false; await a.sync();
  assert.equal(gw.writes, 0); assert.equal(names(a.list), 'a'); assert.match(a.api.favSyncHtml(), /다 읽지 못했습니다.*다시 시도/);
});

test('늦게 도착한 옛 목록이 방금 추가한 것을 지우지 않는다', async () => {
  const gw = fakeGw(), a = pc(gw, mk('a')); await a.sync();
  const t0 = clock, old = (await gw.todoList()).todos.map(TP.tdFromGw); clock += 10;
  a.set(F.favAdd(a.list, {url: 'n.example.com', name: 'n'}).list); await a.sync();
  a.api.favSyncIngest(old, true, t0); assert.equal(names(a.list), 'an');
});

test('저장하는 사이에 방금 추가한 것을 삭제해도 되살아나지 않는다(응답이 불명확해도)', async () => {
  for (const lost of [false, true]) for (const first of [true, false]) {
    const gw = fakeGw(), a = pc(gw, first ? [] : mk('a')); if (!first) await a.sync();
    a.set(F.favAdd(a.list, {url: 'x.example.com', name: 'x'}).list);
    const key = first ? 'todoCreate' : 'todoUpdate', real = gw[key];
    gw[key] = async (...p) => { const r = await real(...p); a.set(F.favDrop(a.list, ids(a, 'x'))); gw[key] = real; if (lost) throw Object.assign(new Error('불명확'), {code: 'UNKNOWN'}); return r; };
    await a.sync(); await a.sync(); assert.equal(names(a.list), first ? '' : 'a', `${lost} ${first}`); assert.equal(gw.rows.length, 1);
    const b = pc(gw); await b.sync(); assert.equal(names(b.list), first ? '' : 'a');
  }
});

test('저장하는 사이에 이 PC의 자료를 모두 지워도 다른 PC의 즐겨찾기를 지우지 않는다', async () => {
  for (const first of [true, false]) {
    const gw = fakeGw(), a = pc(gw, mk('a', 'b')), b = pc(gw); if (!first) { await a.sync(); await b.sync(); a.set(F.favAdd(a.list, {url: 'c.example.com', name: 'c'}).list); }
    const key = first ? 'todoCreate' : 'todoUpdate', real = gw[key];
    gw[key] = async (...p) => { const r = await real(...p); gw[key] = real; a.local.clear(); a.set([]); return r; }; // 전체 삭제 뒤 새로고침이 빈 설정을 저장한 상태
    await a.sync(); await b.sync(); await a.sync(); assert.equal(names(b.list), first ? 'ab' : 'abc'); assert.equal(names(a.list), names(b.list));
  }
});

test('주소를 고친 항목과, 다른 PC가 옛 주소로 새로 담은 항목은 둘 다 남는다', async () => {
  for (const met of [true, false]) {
    const gw = fakeGw(), a = pc(gw, mk('z')), b = pc(gw, met ? null : []); if (met) { b.set([]); await a.sync(); await b.sync(); }
    a.set(F.favAdd(a.list, {url: 'a.example.com', name: 'a'}).list); a.set(F.favEdit(a.list, ids(a, 'a'), {url: 'a.example.com/login', name: 'L'}).list);
    b.set(F.favAdd(b.list, {url: 'a.example.com', name: 'a'}).list); await a.sync(); await b.sync(); await a.sync();
    assert.deepEqual([...names(a.list)].sort(), ['L', 'a', 'z']); assert.equal(names(a.list), names(b.list));
  }
});

test('꺼 둔 동안 삭제한 것은 다른 PC에서 사라지지 않고, 다시 켜면 양쪽이 모두 남는다', async () => {
  const gw = fakeGw(), a = pc(gw, mk('a', 'b')), b = pc(gw); await a.sync(); await b.sync();
  b.ctx.HOME_ACTS.favSyncSet({checked: false}); b.set(F.favAdd(F.favDrop(b.list, ids(b, 'a')), {url: 'c.example.com', name: 'c'}).list);
  b.ctx.HOME_ACTS.favSyncSet({checked: true}); await b.flush(); await a.sync(); assert.equal(names(a.list), 'abc');
  // 껐다 켜기만 해도 그 사이 다른 PC가 바꾼 이름을 옛 이름으로 되돌리지 않는다
  a.set(F.favEdit(a.list, ids(a, 'b'), {url: 'b.example.com', name: 'B'}).list); await a.sync(); for (const checked of [false, true]) b.ctx.HOME_ACTS.favSyncSet({checked}); await b.flush(); await a.sync(); assert.equal(names(a.list), 'aBc'); assert.equal(names(b.list), 'aBc');
});

test('맞추는 도중에 끄고 삭제해도 다른 PC에 퍼지지 않는다', async () => {
  const gw = fakeGw(), a = pc(gw, mk('a', 'b')), b = pc(gw); await a.sync(); await b.sync(); const real = gw.todoList;
  gw.todoList = async () => { const r = await real(); gw.todoList = real; b.ctx.HOME_ACTS.favSyncSet({checked: false}); b.set(F.favDrop(b.list, ids(b, 'a'))); return r; };
  await b.sync(); await a.sync(); assert.equal(names(a.list), 'ab');
});

test('삭제가 저장됐는데 응답만 끊겼을 때 되돌리면 되돌린 것이 남는다', async () => {
  const gw = fakeGw(), a = pc(gw, mk('a', 'x')); await a.sync(); const was = a.list, real = gw.todoUpdate;
  a.set(F.favDrop(a.list, ids(a, 'x'))); gw.todoUpdate = async (...p) => { await real(...p); gw.todoUpdate = real; throw Object.assign(new Error('불명확'), {code: 'UNKNOWN'}); };
  await a.sync(); a.set(was); await a.sync(); assert.equal(names(a.list), 'ax');
});

test('두 PC가 동시에 기록을 만들면 하나로 모으고, 나머지는 다시 읽지 않는다', async () => {
  const gw = fakeGw(), a = pc(gw, mk('a')), b = pc(gw, mk('b')), real = gw.todoList; let n = 0;
  gw.todoList = async () => (n++ < 2 ? {todos: [], complete: true} : real()); await Promise.all([a.sync(), b.sync()]); gw.todoList = real;
  await a.sync(); await b.sync(); await a.sync();
  assert.equal(gw.rows.filter(r => !/"x":1/.test(r.contents)).length, 1); assert.deepEqual([...names(a.list)].sort(), ['a', 'b']); assert.equal(names(a.list), names(b.list));
  a.set(F.favDrop(a.list, ids(a, 'b'))); await a.sync(); await b.sync(); await a.sync(); assert.equal(names(b.list), 'a', '쓰지 않는 기록 때문에 되살아나지 않는다');
});

test('그 사이 다른 PC가 고쳤으면 다시 읽어 합친다', async () => {
  const gw = fakeGw(), a = pc(gw, mk('a')), b = pc(gw); await a.sync(); await b.sync();
  a.set(F.favAdd(a.list, {url: 'x.example.com', name: 'x'}).list); b.set(F.favAdd(b.list, {url: 'y.example.com', name: 'y'}).list);
  await Promise.all([a.sync(), b.sync()]); await a.sync(); await b.sync(); assert.equal(names(a.list), names(b.list)); assert.equal(a.list.length, 3); assert.equal(a.err() + b.err(), '');
});

test('합치면 30개를 넘거나 주소가 길면 잃는 것 없이 멈추고 이유를 알린다', async () => {
  const many = p => Array.from({length: 20}, (_, i) => ({name: p + i, url: `https://${p}${i}.example.com/`}));
  const gw = fakeGw(), a = pc(gw, F.favClean(many('a'))), b = pc(gw, F.favClean(many('b'))); await a.sync(); await b.sync();
  assert.equal(b.list.length, 20); assert.match(b.err(), /합치면 40개로 30개를 넘습니다/); assert.equal(a.list.length, 20);
  const c = pc(fakeGw(), F.favClean([{url: 'https://a.example.com/' + 'x'.repeat(1600)}])); await c.sync(); assert.match(c.err(), /1,500자/); assert.equal(c.list.length, 1); assert.equal(c.ctx.GW.writes, 0);
});

test('그룹웨어가 글자를 바꿔 저장하면 되풀이해 쓰지 않고 멈춘다', async () => {
  const gw = fakeGw(), a = pc(gw, F.favClean([{name: 'a', url: 'https://a.example.com/?p=1&q=2'}])); gw.mangle = s => s.replace(/&/g, '&amp;'); await a.sync();
  assert.match(a.err(), /달라 멈췄습니다/); assert.equal(gw.writes, 1); assert.equal(a.list.length, 1); await a.sync(); await a.sync(); assert.equal(gw.writes, 1); assert.equal(a.list[0].url, 'https://a.example.com/?p=1&q=2');
});

test('즐겨찾기가 없는 사람에게는 기록을 만들지 않고, 끄면 읽지도 쓰지도 않는다', async () => {
  const gw = fakeGw(), a = pc(gw); await a.sync(); assert.equal(gw.rows.length, 0); assert.equal(a.err(), '');
  const b = pc(gw, mk('a')); b.ctx.S.settings.favSync = false; b.ctx.saveLocal(); await b.sync(); assert.equal(gw.rows.length, 0); assert.match(b.api.favSyncHtml(), /이 브라우저에만 저장합니다/);
  b.ctx.HOME_ACTS.favSyncSet({checked: true}); await b.flush(); assert.equal(gw.rows.length, 1);
});

test('기본 즐겨찾기만 보이는 PC는 다른 PC에서 지운 기본 항목을 되살리지 않고, 바꾸기 전에는 기록도 만들지 않는다', async () => {
  const D = F.FAV_DEFAULTS, gw = fakeGw(), a = pc(gw), b = pc(gw), c = pc(gw), shown = p => names(F.favShown(p.ctx.S.settings.favLinks, p.ctx.S.settings.favOwn));
  await a.sync(); assert.equal(gw.rows.length, 0); assert.equal(shown(a), names(D));
  a.ctx.S.settings.favOwn = 1; a.set(F.favDrop(D, D[0].id)); await a.sync(); // 하나를 지움(favStore가 하는 일)
  await b.sync(); assert.equal(shown(b), names(D.slice(1)), '손대지 않은 PC');
  c.ctx.S.settings.favOwn = 1; c.set(F.favAdd(D, {url: 'x.example.com', name: 'x'}).list); await c.sync(); await a.sync(); // 맞추기 전에 추가한 PC
  assert.equal(shown(c), names(D.slice(1)) + 'x'); assert.equal(shown(a), shown(c));
  a.set([]); await a.sync(); await b.sync(); assert.equal(shown(b), '', '모두 지운 것도 맞춰진다');
  const gw2 = fakeGw(), e = pc(gw2), f = pc(gw2); e.ctx.S.settings.favOwn = 1; e.set([]); await e.sync(); await f.sync(); assert.equal(shown(f), '', '처음부터 모두 지운 사람');
});

test('기본 항목을 지운 뒤 되돌리거나 다시 넣으면 맞추는 중이어도 남고, 맞추기 전에 지운 것은 다른 PC에도 전해진다', async () => {
  const D = F.FAV_DEFAULTS, start = () => { const gw = fakeGw(), a = pc(gw); a.ctx.S.settings.favOwn = 1; a.set(F.favDrop(D, D[0].id)); return {gw, a}; };
  { const {gw, a} = start(), real = gw.todoCreate; gw.todoCreate = async p => { const r = await real(p); a.set(F.favClean(D)); return r; }; await a.sync(); await a.sync(); assert.equal(names(a.list), names(D), '쓰는 사이 되돌림'); }
  { const {gw, a} = start(), real = gw.todoList; let n = 0; gw.todoList = async () => { if (n++ === 1) throw new Error('끊김'); return real(); }; await a.sync(); a.set(F.favMerge(a.list, D)); await a.sync(); await a.sync(); assert.equal(a.list.length, 3, '확인 읽기가 끊긴 뒤 다시 넣음'); const b = pc(gw); await b.sync(); assert.equal(b.list.length, 3); }
  { const gw = fakeGw(), a = pc(gw), b = pc(gw); a.ctx.S.settings.favOwn = 1; a.set(F.favAdd(D, {url: 'x.example.com', name: 'x'}).list); await a.sync(); b.ctx.S.settings.favOwn = 1; b.set(F.favDrop(D, D[0].id)); await b.sync(); await a.sync(); assert.equal(names(b.list), names(D.slice(1)) + 'x', '맞추기 전에 지운 기본 항목'); assert.equal(names(a.list), names(b.list)); }
});

test('계정이 바뀌면 앞 계정의 목록을 쓰지 않는다', async () => {
  const gw = fakeGw(), a = pc(gw, mk('a')), real = gw.todoList; gw.todoList = async () => { const r = await real(); a.ctx.currentKey = 'u2'; return r; };
  await a.sync(); assert.equal(gw.writes, 0);
  const b = pc(gw, mk('b')); b.ctx.getUserKey = () => 'u2'; await b.sync(); assert.equal(gw.writes, 0, '화면의 계정이 먼저 바뀐 때');
});

test('설정 가져오기는 확인 창이 떠 있는 동안 맞춘 것까지 넣고 다시 합친다', () => {
  assert.match(read('wc/settings/report-settings.js'), /R\.setxParse\(text, next\)\.patch\?\.favLinks/);
});

test('연결: 할 일 목록을 읽을 때마다 읽기 시작한 때와 함께 넘긴다', () => {
  assert.match(read('wc/todo/todo.js'), /const t0 = Date\.now\(\), r = await GW\.todoList\(\);/); assert.match(read('wc/todo/todo.js'), /favSyncIngest\(all, r\.complete !== false, t0\)/);
  assert.match(read('wc/core/fav.js'), /if \(ok && typeof favSyncSchedule === 'function'\) favSyncSchedule\(\);/);
});