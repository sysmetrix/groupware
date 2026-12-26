import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import * as R from '../src/live/briefing.mjs';
import {homeBudgetCards} from '../src/live/home-model.mjs';

const read = p => readFileSync(new URL('../src/live/' + p, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const row = (code, name, level, path, budget, executed) => ({code, name, level, path, budget, executed, balance: budget - executed});
const ALL = [
  row('가1', '사업비', '관', '가1|', 1000, 600),
  row('가11', '자치활동', '항', '가1|가11|', 700, 400),
  row('가111', '201 경비', '목', '가1|가11|가111|', 700, 400),
  row('가1111', '○ 강사수당', '세', '가1|가11|가111|가1111|', 300, 200),
  row('가1112', '○ 회의비', '세', '가1|가11|가111|가1112|', 400, 200),
];
const cut = f => (f ? ALL.filter(r => r.path.split('|').includes(f)) : ALL);
const item = (filter, project = 'P') => ({project, filter, label: filter || project, rows: cut(filter), total: {budget: 1000, executed: 600, balance: 400}});

test('세목이 든 단위사업을 찾는다', () => {
  assert.equal(R.budgetHangOf(ALL[3]), '가11');
  assert.equal(R.budgetHangOf(ALL[1]), ''); assert.equal(R.budgetHangOf(undefined), '');
  assert.equal(R.budgetHangOf(row('나', '세목뿐', '세', '나|', 1, 1)), '');
});

test('큰 항목에 이미 든 세목은 합계에 두 번 더하지 않는다', () => {
  assert.deepEqual(R.budgetInside([item('가11'), item('가1111')]), [false, true]);
  assert.deepEqual(R.budgetInside([item(''), item('가11'), item('가1111')]), [false, true, true]);
  assert.deepEqual(R.budgetInside([item('가1111'), item('가1112')]), [false, false], '세목끼리는 겹치지 않는다');
  assert.deepEqual(R.budgetInside([item('가11', 'Q'), item('가1111')]), [false, false], '사업이 다르면 겹치지 않는다');
  assert.equal(homeBudgetCards([item('가11'), item('가1111')]).total.budget, 700);
  assert.equal(homeBudgetCards([item('가1111'), item('가1112')]).total.executed, 400);
  const failed = {project: 'P', filter: '가11', error: 'X', rows: []};
  assert.equal(homeBudgetCards([failed, item('가1111')]).total.budget, 300, '단위사업을 읽지 못했으면 읽은 세목을 센다');
});

test('같은 사업에서 단위사업과 세목을 함께 읽어도 지난 집행액을 잃지 않는다', () => {
  const st = R.nextState({collectedAt: '2026-12-26T00:00:00Z', status: {budget: {ok: true}}, data: {budget: {projects: [{...item('가11'), year: 2026}, {...item('가1111'), year: 2026}]}}});
  assert.deepEqual(st.budget['2026:P'], {가11: 400, 가111: 400, 가1111: 200, 가1112: 200});
});

test('별을 누르면 세목이 단위사업 정보와 함께 담기고, 다시 누르면 빠진다', () => {
  const src = read('wc/budget/actions.js'), S = {settings: {budget: [{project: 'P', filter: '가11', label: '자치활동'}]}}, toasts = [];
  const line = src.slice(src.indexOf('  HOME_ACTS.bPin ='), src.indexOf('  HOME_ACTS.bUnpin ='));
  const ctx = {S, HOME_ACTS: {}, saveLocal: () => true, toast: t => toasts.push(t), renderMain() {}};
  runInNewContext(line, ctx);
  const btn = {dataset: {p: 'P', f: '가1111', l: '강사수당', h: '가11', hn: '자치활동'}}, ev = {stopPropagation() {}};
  ctx.HOME_ACTS.bPin(btn, '', ev);
  assert.deepEqual(JSON.parse(JSON.stringify(S.settings.budget[1])), {project: 'P', filter: '가1111', label: '강사수당', h: '가11', hn: '자치활동'});
  assert.match(toasts[0], /세목을 내 사업에 추가/);
  ctx.HOME_ACTS.bPin(btn, '', ev);
  assert.equal(S.settings.budget.length, 1); assert.equal(S.settings.budget[0].filter, '가11', '단위사업은 그대로');
});

test('별 단추는 이름을 이스케이프하고 눌린 상태를 알린다', () => {
  const src = read('wc/budget/budget.js'), a = src.indexOf('  const isPinned ='), b = src.indexOf('  function ledgerView(b)');
  const ctx = {S: {settings: {budget: [{project: 'P', filter: '가1111'}]}}, R, ic: () => '', esc: s => String(s ?? '').replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`)};
  const f = runInNewContext(src.slice(a, b) + ';({budgetRowPin, budgetPinBtn})', ctx);
  const on = f.budgetRowPin('P', ALL[3], ALL), off = f.budgetRowPin('P', {...ALL[4], name: '○ <b>"회의비'}, ALL, true);
  assert.match(on, /aria-pressed="true"/); assert.match(on, /data-h="가11" data-hn="자치활동"/); assert.match(on, /강사수당 내 사업에서 빼기/);
  assert.match(off, /aria-pressed="false"/); assert.doesNotMatch(off, /<b>/); assert.match(off, /내 사업에 추가<\/button>/);
  assert.doesNotMatch(f.budgetRowPin('P', ALL[1], ALL), /data-h=/, '단위사업에는 상위 정보를 붙이지 않는다');
});

test('할 일의 예산 연결은 같은 세목을 한 번만 보이고 단위사업으로 잇는다', () => {
  const src = read('wc/todo/editor.js'), a = src.indexOf('  function todoBudgetOptions(cur)'), b = src.indexOf('  function todoLinkCandidates');
  const run = budget => runInNewContext(src.slice(a, b) + ';todoBudgetOptions()', {S: {settings: {budget}}, bpRows: (p, f) => cut(f)});
  const leaf = {project: 'P', filter: '가1111', label: '강사수당', h: '가11', hn: '자치활동'};
  assert.deepEqual([...run([leaf])].map(o => [o.v, o.label]), [['P|가11|가1111', '자치활동 · 강사수당']]);
  assert.deepEqual([...run([leaf, {project: 'P', filter: '가11', label: '자치활동'}])].map(o => o.v), ['P|가11|가1111', 'P|가11|가1112']);
});

test('설정 파일로 옮겨도 세목이 든 단위사업을 잃지 않는다', () => {
  const src = read('settings-transfer.mjs');
  assert.match(src, /hn: setxStr\(b\.hn, 60\)/);
  assert.match(read('wc/settings/report-settings.js'), /was\.h \? \{h: was\.h/);
});

test('같은 사업을 여러 개 담아도 그룹웨어에는 한 번만 묻는다', async () => {
  const src = read('collector.browser.js'), a = src.indexOf('  const budgetReading ='), b = src.indexOf('  async function budgetTable(');
  let calls = 0; const done = [];
  const f = runInNewContext(src.slice(a, b) + ';budgetRead', {call: () => { calls++; return new Promise((r, j) => done.push({r, j})); }});
  const [x, y, z] = [f({p: 1}), f({p: 1}), f({p: 2})];
  assert.equal(calls, 2); done[0].r('A'); done[1].r('B');
  assert.deepEqual(await Promise.all([x, y, z]), ['A', 'A', 'B']);
  const again = f({p: 1}); assert.equal(calls, 3, '끝난 조회는 다시 읽는다');
  done[2].j(new Error('x')); await assert.rejects(again); f({p: 1}).catch(() => {}); assert.equal(calls, 4, '실패한 조회를 붙잡지 않는다');
});
