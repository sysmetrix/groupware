// v1.54.0: 목록 J/K 이동과 근태 신청 기록물철 설정.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {setxBuild, setxParse} from '../src/live/settings-transfer.mjs';

const read = f => fs.readFileSync(new URL('../src/live/' + f, import.meta.url), 'utf8');

function loadListNav(rows, active) {
  const src = read('wc/04-timers-keys.js');
  const a = src.indexOf('  function listNav('), b = src.indexOf('  function handleKey(');
  assert.ok(a >= 0 && b > a, 'listNav 조각을 찾지 못했다');
  const root = {activeElement: active, querySelectorAll: () => rows};
  return vm.runInNewContext(`${src.slice(a, b)}; listNav`, {root});
}
const mkRow = name => { const r = {name, focused: 0, focus() { this.focused++; }, scrollIntoView() {}, getClientRects: () => [1], closest() { return r; }}; return r; };
const ev = () => ({prevented: false, preventDefault() { this.prevented = true; }});

test('J/K: 다음·이전 줄로 초점을 옮기고 양 끝에서 멈춘다', () => {
  const rows = [mkRow('a'), mkRow('b'), mkRow('c')];
  const nav = loadListNav(rows, null);
  const e = ev();
  assert.equal(nav('KeyJ', e), true);       // 초점이 줄에 없으면 첫 줄부터
  assert.equal(rows[0].focused, 1);
  assert.equal(e.prevented, true);
  const nav2 = loadListNav(rows, rows[1]);
  nav2('KeyJ', ev()); assert.equal(rows[2].focused, 1);
  const nav3 = loadListNav(rows, rows[2]);
  nav3('KeyJ', ev()); assert.equal(rows[2].focused, 2, '끝에서는 제자리');
  const nav4 = loadListNav(rows, rows[1]);
  nav4('KeyK', ev()); assert.equal(rows[0].focused, 2);
});

test('방향키는 줄에 초점이 있을 때만 가로채고, 그 밖의 키·빈 목록은 건드리지 않는다', () => {
  const rows = [mkRow('a'), mkRow('b')];
  const e = ev();
  assert.equal(loadListNav(rows, null)('ArrowDown', e), false);
  assert.equal(e.prevented, false, '스크롤을 막지 않는다');
  const e2 = ev();
  assert.equal(loadListNav(rows, rows[0])('ArrowDown', e2), true);
  assert.equal(rows[1].focused, 1);
  assert.equal(loadListNav(rows, rows[0])('KeyZ', ev()), false);
  assert.equal(loadListNav([], null)('KeyJ', ev()), false);
});

test('J/K 연결: 할 일 밖의 화면에서만 호출하고 도움말에 적혀 있다', () => {
  const keys = read('wc/04-timers-keys.js');
  assert.ok(keys.includes("if (S.view !== 'today') { listNav(c, e); return; }"));
  assert.ok(read('wc/15-overlays-palette-help-menus.js').includes('<kbd>J</kbd>/<kbd>K</kbd> 이동'));
});

test('기록물철 설정: 옮기기 왕복·잘못된 값 거부, 화면 조각이 같은 목록을 쓴다', () => {
  const text = setxBuild({attBinders: [' 전략기획부 ', '경영지원부', '경영지원부', '(괄호)', '', 'a'.repeat(40)]}, {version: 't'});
  assert.deepEqual(JSON.parse(text).settings.attBinders, ['전략기획부', '경영지원부']);
  assert.equal(setxParse(text, {}).ok, true);
  assert.deepEqual(setxParse(JSON.stringify({kind: 'bwyf-gw-bisu-settings', format: 1, settings: {attBinders: 'x'}}), {}).patch || {}, {});
  const att = read('wc/27-attendance-request.js'), ui = read('wc/27b-attendance-ui.js');
  for (const s of [att, ui]) assert.ok(!s.includes("['근무상황부(전략기획부)', '근무상황부(경영지원부)'].includes("), '고정 목록이 남아 있다');
  assert.ok(att.includes('attBinders().includes(st.binder)') && att.includes('attBinders().includes(spec.binder)') && ui.includes('attBinders() : ['));
});

test('attBinders: 설정이 없으면 재단 기본 두 곳, 있으면 근무상황부(부서) 모양으로', () => {
  const src = read('wc/27-attendance-request.js');
  const a = src.indexOf('  const attBinders = '), b = src.indexOf('\n', a);
  const mk = S => vm.runInNewContext(`${src.slice(a, b)}; attBinders`, {S});
  const J = f => JSON.stringify(f);
  assert.equal(J(mk({settings: {}})()), J(['근무상황부(전략기획부)', '근무상황부(경영지원부)']));
  assert.equal(J(mk({settings: {attBinders: ['인사팀', 'x(y)', '', 7]}})()), J(['근무상황부(인사팀)']));
  assert.equal(J(mk(undefined)()), J(['근무상황부(전략기획부)', '근무상황부(경영지원부)']));
});
