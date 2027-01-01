import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import {navMenuModel, NAV_MENU, NAV_MOVABLE, NAV_GO} from '../src/live/home-model.mjs';

const read = f => fs.readFileSync(new URL('../src/live/wc/' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const cut = (src, from, to) => src.slice(src.indexOf(from), src.indexOf(to, src.indexOf(from)));

test('메뉴 숫자: 1~9는 메뉴, 0은 즐겨찾기, 즐겨찾기 목록이 열려 있으면 그 순서를 연다', () => {
  const log = [], S = {menuOpen: '', settings: {}}, c = vm.createContext({
    S, R: {navMenuModel}, go: id => log.push('go:' + id), closeOverlay: () => { log.push('close'); S.menuOpen = ''; },
    favList: () => [{id: 'a'}, {id: 'b'}], favGo: id => log.push('fav:' + id), HOME_ACTS: {favMenu: el => log.push('menu:' + (el?.name || 'current'))},
    getComputedStyle: el => ({visibility: el.name === 'hidden' ? 'hidden' : 'visible'}),
    root: {querySelectorAll: () => [{name: 'hidden', getClientRects: () => [1]}, {name: 'star', getClientRects: () => [1]}]},
  });
  vm.runInContext(cut(read('core/timers-keys.js'), '  function menuDigit(n) {', '  function handleKey(e) {'), c);
  c.menuDigit(2); c.menuDigit(0); S.menuOpen = 'fav'; c.menuDigit(9); c.menuDigit(2); S.menuOpen = 'fav'; c.menuDigit(0);
  assert.deepEqual(log, ['go:monitor', 'menu:star', 'close', 'fav:b', 'close']);
  log.length = 0; S.settings = {navOrder: ['approval', 'today'], navHidden: ['monitor']}; c.menuDigit(2); c.menuDigit(3);
  assert.deepEqual(log, ['go:approval', 'go:today']);
  log.length = 0; c.root.querySelectorAll = () => [{name: 'hidden', getClientRects: () => [1]}]; c.menuDigit(0);
  assert.deepEqual(log, ['menu:current']);
});

test('메뉴 순서·숨기기: 홈과 설정은 고정, 모르는 값은 버리고 새 메뉴는 뒤에 붙는다', () => {
  assert.deepEqual(navMenuModel({}).ids, NAV_MENU);
  assert.equal(navMenuModel({}).custom, false);
  const m = navMenuModel({navOrder: ['today', 'home', 'xx', 'today', 'budget'], navHidden: ['settings', 'policy']});
  assert.deepEqual(m.order, ['today', 'budget', ...NAV_MOVABLE.filter(v => !['today', 'budget'].includes(v))]);
  assert.deepEqual(m.ids.slice(0, 3), ['home', 'today', 'budget']);
  assert.equal(m.ids.at(-1), 'settings');
  assert.deepEqual(m.hidden, ['policy']);
  assert.equal(m.custom, true);
});

test('G 다음 글자는 번호 없는 화면 전부를 열고, 글자·기호 단축키는 끄기 설정 뒤에 있다', () => {
  const views = [...read('core/views.js').matchAll(/\{id: '([^']+)', label: '[^']+'\}/g)].map(x => x[1]);
  assert.deepEqual(Object.values(NAV_GO).sort(), views.filter(v => !NAV_MENU.includes(v)).sort());
  const src = read('core/timers-keys.js'), off = src.indexOf('if (S.settings.singleKeyShortcuts === false) return;');
  assert.ok(off > 0);
  for (const key of ["c === 'KeyD' && e.shiftKey", "c === 'Slash' && e.shiftKey", "c === 'KeyG' &&"]) assert.ok(src.indexOf(key) > off, key);
});

test('결재 경로: 결재 중은 한 건에 한 줄, 종결 문서는 같은 길을 한 줄로 그린다', () => {
  const svg = {parentNode: {clientWidth: 420}, setAttribute: () => {}, innerHTML: ''};
  const c = vm.createContext({todoRouteOn: () => true});
  vm.runInContext(cut(read('todo/todo-route.js'), '  function todoRoutePaint(', '  const todoRouteDraw'), c);
  const done = id => ({docId: id, path: ['a', 'b'], at: 2, going: false}), pos = {a: {x: 0, y: 0}, b: {x: 1, y: 0}, end: {x: 2, y: 0}};
  c.todoRoutePaint({monOn: true, querySelector: () => svg}, {flows: ['1', '2', '3', '4', '5', '6', '7'].map(done), pos, max: 2, high: 132, gap: 44});
  assert.equal(svg.innerHTML.match(/class="was"/g).length, 2); // 나 → 결재자 → 종결, 7건이어도 한 길
  const going = {docId: 'g', path: ['a', 'b'], at: 1, going: true};
  delete svg.monKey;
  c.todoRoutePaint({monOn: true, querySelector: () => svg}, {flows: [going, {...going, docId: 'h'}, done('1'), done('2')], pos, max: 2, high: 132, gap: 44});
  assert.equal(svg.innerHTML.match(/class="cur"/g).length, 2);
  assert.equal(svg.innerHTML.match(/class="was"/g).length, 2);
});
