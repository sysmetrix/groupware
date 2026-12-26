import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

// 근태·일정 달력의 방향키 이동과, 다시 그린 뒤 키보드 초점 복원(core/views.js). 가짜 요소로 논리만 확인한다.
const src = readFileSync(new URL('../src/live/wc/core/views.js', import.meta.url), 'utf8');
const pick = name => { const i = src.indexOf(name); assert.ok(i >= 0, name); return i; };
const code = src.slice(pick('const gridStop'), pick('function viewTabs()'));
const keys = readFileSync(new URL('../src/live/wc/core/timers-keys.js', import.meta.url), 'utf8');

function grid(days) {
  const cells = days.map(v => ({dataset: {v}, tabIndex: v === days[0] ? 0 : -1, hasAttribute: n => n === 'tabindex', focus() { this.owner.focused = this; }}));
  const parent = {querySelectorAll: () => cells, focused: null};
  for (const c of cells) { c.owner = parent; c.closest = () => c; c.parentElement = parent; }
  return {cells, parent};
}
const press = (ctx, key, t, mods = {}) => { let prevented = false; const r = ctx.gridKeyNav({key, preventDefault() { prevented = true; }, ...mods}, t); return {r, prevented}; };

test('날짜 칸: 좌우 하루, 위아래 한 주, Home·End, 달 밖으로는 나가지 않는다', () => {
  const ctx = vm.runInNewContext(code + '\n;({gridKeyNav, gridStop})', {root: {}});
  const days = Array.from({length: 31}, (_, i) => `202612${String(i + 1).padStart(2, '0')}`);
  const {cells, parent} = grid(days);
  let cur = cells[8]; // 12-09
  const go = (key, mods) => { const o = press(ctx, key, cur, mods); if (parent.focused) cur = parent.focused; return o; };
  assert.equal(go('ArrowRight').r, true); assert.equal(cur.dataset.v, '20261210');
  go('ArrowDown'); assert.equal(cur.dataset.v, '20261217');
  go('ArrowLeft'); assert.equal(cur.dataset.v, '20261216');
  go('ArrowUp'); assert.equal(cur.dataset.v, '20261209');
  go('Home'); assert.equal(cur.dataset.v, '20261201');
  go('ArrowLeft'); assert.equal(cur.dataset.v, '20261201'); // 달 밖(11-30)은 칸이 없어 그대로
  go('End'); assert.equal(cur.dataset.v, '20261231');
  go('ArrowDown'); assert.equal(cur.dataset.v, '20261231');
  // 탭 정지점은 지금 칸 하나다
  assert.equal(cells.filter(c => c.tabIndex === 0).length, 1); assert.equal(cur.tabIndex, 0);
});

test('수정키나 다른 키, 칸 안의 다른 단추에서는 가로채지 않는다', () => {
  const ctx = vm.runInNewContext(code + '\n;({gridKeyNav})', {root: {}});
  const {cells} = grid(['20261201', '20261202']);
  assert.equal(press(ctx, 'ArrowRight', cells[0], {shiftKey: true}).r, false);
  assert.equal(press(ctx, 'ArrowRight', cells[0], {ctrlKey: true}).r, false);
  assert.equal(press(ctx, 'a', cells[0]).r, false);
  const inner = {closest: () => cells[0], dataset: {}}; // 칸 안의 일정 칩 단추
  assert.equal(press(ctx, 'ArrowRight', inner).r, false);
  assert.equal(press(ctx, 'ArrowRight', {closest: () => null}).r, false);
});

test('다시 그린 뒤 같은 단추로 초점을 되돌리고, 값이 바뀐 이전·다음 달 단추도 찾는다', () => {
  let active = null;
  const btn = (act, v, label, tag = 'BUTTON') => ({tagName: tag, dataset: {act, v}, textContent: label, getAttribute: n => (n === 'aria-label' ? label : null), closest: () => null, focus() { active = this; }});
  const old = btn('attMonth', '202611', '이전 달');
  const list = [btn('attMonth', '202610', '이전 달'), btn('attMonth', '202612', '다음 달')];
  const el = {contains: x => x === old || list.includes(x), querySelectorAll: () => list};
  const root = {get activeElement() { return active; }};
  active = old;
  const ctx = vm.runInNewContext(code + '\n;({focusKeep, focusBack})', {root});
  const k = ctx.focusKeep(el);
  assert.equal(k.tag, 'BUTTON'); assert.match(k.sig, /^act=attMonth\|v=202611$/);
  active = null; // 다시 그리면서 초점을 잃음
  ctx.focusBack(el, k);
  assert.equal(active, list[0]); // 같은 라벨의 새 단추
  active = list[1]; ctx.focusBack(el, k); assert.equal(active, list[1]); // 이미 안에 초점이 있으면 건드리지 않는다
  // 탭·입력칸·data-act 없는 요소는 복원 대상이 아니다
  active = {tagName: 'INPUT', type: 'text', dataset: {act: 'x'}, closest: () => null, getAttribute: () => null};
  assert.equal(ctx.focusKeep({contains: () => true}), null);
  active = {tagName: 'BUTTON', dataset: {act: 'view'}, closest: s => (s === '[role=tab]' ? {} : null), getAttribute: () => null};
  assert.equal(ctx.focusKeep({contains: () => true}), null);
});

test('전역 키 처리기가 방향키를 달력 이동에 넘긴다', () => {
  assert.match(keys, /typeof gridKeyNav === 'function' && gridKeyNav\(e, t\)/);
  assert.match(src, /normalizeGrids\(el\);/); assert.match(src, /focusBack\(el, keptFocus\);/);
});
