import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const read = f => fs.readFileSync(new URL('../src/live/wc/' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const cut = (src, from, to) => src.slice(src.indexOf(from), src.indexOf(to, src.indexOf(from)));

test('메뉴 숫자: 1~9는 메뉴, 0은 즐겨찾기, 즐겨찾기 목록이 열려 있으면 그 순서를 연다', () => {
  const log = [], S = {menuOpen: ''}, c = vm.createContext({
    S, VIEWS: [{id: 'home'}, {id: 'monitor'}], go: id => log.push('go:' + id), closeOverlay: () => { log.push('close'); S.menuOpen = ''; },
    favList: () => [{id: 'a'}, {id: 'b'}], favGo: id => log.push('fav:' + id), HOME_ACTS: {favMenu: el => log.push('menu:' + el.name)},
    root: {querySelectorAll: () => [{name: 'hidden', getClientRects: () => []}, {name: 'star', getClientRects: () => [1]}]},
  });
  vm.runInContext(cut(read('core/timers-keys.js'), '  function menuDigit(n) {', '  function handleKey(e) {'), c);
  c.menuDigit(2); c.menuDigit(0); S.menuOpen = 'fav'; c.menuDigit(9); c.menuDigit(2); S.menuOpen = 'fav'; c.menuDigit(0);
  assert.deepEqual(log, ['go:monitor', 'menu:star', 'close', 'fav:b', 'close']);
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
