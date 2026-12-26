// 시작 시간 기록: 한 페이지에 한 번, 가려진 탭·말이 안 되는 값·실패한 조회는 빼고, 확인된 계정에만 남긴다. 값은 모두 지어낸 것이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createContext, runInContext} from 'node:vm';
import * as B from '../src/live/briefing.mjs';
import * as U from '../src/live/usage.mjs';
import {parseUsageInput, buildUsageReport, formatUsageReport} from '../scripts/lib/usage-report.mjs';

const read = f => readFileSync(new URL('../src/live/' + f, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const T0 = Date.parse('2026-12-20T01:00:00Z');
const OK = {a: {}, raw: {status: {mail: {ok: true}}}};
const fill = (id, list, log = null) => list.reduce((l, ms) => U.usageStartAdd(l, id, ms, T0), log);

/** 템플릿의 재는 줄과 core/usage.js 를 실제로 돌린다. 시계·그리기·탭 상태는 손으로 움직인다. */
function harness({key = 'U1', booted = null, hidden = false} = {}) {
  const mem = new Map(), frames = [], seen = [], overlay = {innerHTML: ''};
  const c = createContext({
    mem, overlay, clock: 0, wall: T0, currentKey: key, page: key, files: [],
    window: booted === null ? {} : {BWYFGW_WC: {state: () => ({booted})}},
    performance: {now: () => c.clock}, Date: class extends Date { static now() { return c.wall + c.clock; } },
    document: {hidden, addEventListener: (_, f) => seen.push(f)}, requestAnimationFrame: f => frames.push(f), setTimeout: f => f(), setInterval: () => 0,
    R: {...B, ...U}, S: {settings: {}, open: false, view: '', a: null, raw: null}, HOME_ACTS: {}, VIEWS: [], VERSION: '1.0.0', CHAT_TOOLS: new Map(),
    getUserKey: () => c.page, getPrefix: () => c.currentKey + ':', full: false,
    store: {get: (k, d) => (mem.has(c.currentKey + ':' + k) ? JSON.parse(mem.get(c.currentKey + ':' + k)) : d), del: k => mem.delete(c.currentKey + ':' + k)},
    LS: {set: (k, v) => { if (c.full) throw new Error('quota'); mem.set(k, v); }},
    closeOverlay() {}, saveLocal() {}, toast() {}, download: (n, t) => c.files.push(t), copyText() {}, ic: () => '', esc: s => String(s), $: () => overlay,
  });
  const tpl = read('workcenter.browser.js'), i = tpl.indexOf('  const startWatch'), j = tpl.indexOf('  const lazy', i);
  assert.ok(i > 0 && j > i, '템플릿의 재는 줄');
  runInContext(tpl.slice(i, j) + read('wc/core/usage.js') + ';Object.assign(globalThis, {startReady, startOpen, startData, startStop, startFlush, usageViewCheck, openUsage, usageNote});', c);
  c.paint = () => { for (const f of frames.splice(0)) f(); };
  c.hide = on => { c.document.hidden = on; for (const f of seen.splice(0)) f(); };
  c.got = (k = c.currentKey) => { const l = mem.has(k + ':usage') ? JSON.parse(mem.get(k + ':usage')) : {}; return Object.fromEntries(Object.entries(l.start || {}).map(([id, v]) => [id, v.map(x => x.ms)])); };
  return c;
}

test('준비·첫 화면·첫 자료를 한 번씩만 적고, 적는 일은 나중에 한다', () => {
  const c = harness();
  c.clock = 120.4; c.startReady();
  c.clock = 1000; c.startOpen(); c.clock = 1200; c.paint();
  c.clock = 4000; Object.assign(c.S, OK); c.startData(false); c.clock = 4050; c.paint();
  assert.equal(c.mem.size, 0, '시작하는 동안에는 저장하지 않는다');
  c.usageViewCheck();
  assert.deepEqual(c.got(), {ready: [120], open: [200], data: [3050]});
  c.startOpen(); c.paint(); c.startData(false); c.paint(); c.usageViewCheck();
  assert.deepEqual(c.got(), {ready: [120], open: [200], data: [3050]});
});

test('열기 전에 읽어 둔 자료는 첫 화면과 함께 보인 것으로 센다', () => {
  const c = harness(); Object.assign(c.S, OK); c.startData(false); // 닫힌 동안의 조회
  c.startOpen(); c.clock = 90; c.paint(); c.usageViewCheck();
  assert.deepEqual(c.got(), {open: [90], data: [90]});
});

test('실패한 새로 고침은 자료 보임이 아니다. 뒤이은 성공까지 잰다', () => {
  const c = harness(); c.startOpen(); c.paint();
  c.startData(false); c.paint(); // 조회 자체가 실패
  for (const raw of [{sessionExpired: true, status: {mail: {ok: true}}}, {status: {mail: {ok: false}}}]) { Object.assign(c.S, {a: {}, raw}); c.startData(false); c.paint(); }
  c.usageViewCheck(); assert.deepEqual(c.got(), {open: [0]});
  c.clock = 7000; Object.assign(c.S, OK); c.startData(false); c.paint(); c.usageViewCheck();
  assert.deepEqual(c.got(), {open: [0], data: [7000]});
});

test('가려졌던 탭, 먼저 닫은 비서, 미룬 자료, 새 판으로 바뀐 페이지는 재지 않는다', () => {
  let c = harness({hidden: true}); c.hide(false); c.startReady(); // 뒤에서 열린 탭
  c.startOpen(); c.hide(true); c.hide(false); c.paint(); c.usageViewCheck(); assert.deepEqual(c.got(), {});
  c = harness(); c.startOpen(); c.paint(); c.startStop(); Object.assign(c.S, OK); c.startData(false); c.paint(); c.usageViewCheck(); assert.deepEqual(c.got(), {open: [0]});
  c = harness(); c.startOpen(); c.paint(); Object.assign(c.S, OK); c.startData(true); c.startData(false); c.paint(); c.usageViewCheck(); assert.deepEqual(c.got(), {open: [0]});
  c = harness({booted: true}); c.startReady(); c.startOpen(); c.paint(); c.usageViewCheck(); assert.deepEqual(c.got(), {});
  c = harness({booted: false}); c.startReady(); c.usageViewCheck(); assert.deepEqual(c.got(), {ready: [0]}, '켜지기 전에 보관본으로 바뀐 것은 첫 시작이다');
});

test('계정이 확인된 뒤 그 계정에만 적는다', () => {
  let c = harness({key: 'default'}); c.clock = 50; c.startReady(); c.usageViewCheck(); assert.equal(c.mem.size, 0);
  c.page = 'U1'; c.usageViewCheck(); assert.equal(c.mem.size, 0, '저장소가 바뀌기 전');
  c.currentKey = 'U1'; c.usageViewCheck(); assert.deepEqual(c.got('U1'), {ready: [50]});
  c.currentKey = c.page = 'U2'; c.usageViewCheck(); assert.deepEqual(c.got('U2'), {});
  c = harness(); c.startReady(); c.currentKey = c.page = 'U2'; c.usageViewCheck(); assert.equal(c.mem.size, 0);
});

test('끔·지우기·저장 실패를 따른다', () => {
  let c = harness(); c.S.settings.usageLog = false; c.startReady(); c.usageViewCheck(); c.S.settings.usageLog = true; c.usageViewCheck(); assert.equal(c.mem.size, 0);
  c = harness(); c.startReady(); c.usageViewCheck(); c.clock = 10; c.startOpen(); c.clock = 20;
  c.HOME_ACTS.usageClear(); assert.deepEqual(c.got(), {}); c.paint(); c.usageViewCheck(); assert.deepEqual(c.got(), {}, '지우기 전에 재기 시작한 값');
  c = harness(); c.full = true; c.startReady(); c.usageViewCheck(); c.full = false; c.usageViewCheck(); assert.equal(c.mem.size, 0);
});

test('말이 안 되는 값은 버리고, 최근 30개·60일만 남기며, 옛 기록을 그대로 읽는다', () => {
  for (const bad of [-1, NaN, Infinity, '10', null, 600001]) assert.equal(U.usageStartAdd(null, 'ready', bad, T0), null, String(bad));
  assert.equal(U.usageStartAdd(null, '제목', 10, T0), null);
  const log = fill('open', Array.from({length: 40}, (_, i) => i)); assert.deepEqual([log.start.open.length, log.start.open[0].ms], [30, 10]);
  assert.deepEqual(U.usageStartAdd(log, 'ready', 5, T0 + 70 * 86400000).start.open, []);
  const old = {v: 1, days: {'2026-12-20': {view: {home: 3}}}}; assert.deepEqual(U.usageNormalize(old), old);
  const both = U.usageStartAdd(old, 'ready', 12.6, T0); assert.deepEqual(both, {...old, start: {ready: [{at: T0, ms: 13}]}});
  assert.deepEqual(U.usageBump(both, 'view', 'home', T0).start, both.start, '횟수를 적어도 남는다');
  assert.equal('start' in U.usageNormalize({days: {}, start: {ready: 'x', open: [{ms: 5}, null], 이름: [{at: 1, ms: 1}]}}), false);
});

test('가운데값과 90번째 백분위, 5번 미만은 아직 적음', () => {
  const row = l => U.usageSummary(fill('data', l), {now: T0}).starts[2];
  assert.deepEqual(row([1000, 2000, 3000, 4000]), {id: 'data', label: '첫 자료', n: 4, median: null, p90: null});
  assert.deepEqual(U.usageStartCells(row([1, 2])), ['첫 자료', '아직 적음', '아직 적음', '2번']);
  const r = row([10, 1, 9, 2, 8, 3, 7, 4, 6, 5].map(x => x * 1000)); assert.deepEqual([r.median, r.p90, r.n], [5500, 9000, 10]);
  assert.deepEqual(U.usageStartCells({...r, median: 80}), ['첫 자료', '0.08초', '9.0초', '10번']);
});

test('창·내보내기·usage:report 에 같은 값이 보인다', () => {
  const c = harness(), log = U.usageBump(fill('open', [400, 500, 600, 700, 2500]), 'view', 'home', T0);
  c.mem.set('U1:usage', JSON.stringify(log)); c.openUsage();
  assert.match(c.overlay.innerHTML, /첫 화면<\/td><td[^>]*>0\.60초<\/td><td[^>]*>2\.5초<\/td><td[^>]*>5번</);
  assert.match(U.usageReport(log, {now: T0}), /\| 첫 화면 \| 0\.60초 \| 2\.5초 \| 5번 \|\n\| 첫 자료 \| 아직 적음/);
  c.HOME_ACTS.usageExportJson(); assert.deepEqual(JSON.parse(c.files[0]).start, log.start);
  const names = {views: [{id: 'home', label: '홈'}], viewParent: {}, acts: [], tools: [], aiOnly: []};
  const rep = (...t) => { const src = t.map(parseUsageInput); return {src, text: formatUsageReport(buildUsageReport(src, names, {now: T0}))}; };
  const two = rep(c.files[0], c.files[0]); assert.equal(two.src[0].dropped, 0); assert.match(two.text, /\| 첫 화면 \| 0\.60초 \| 2\.5초 \| 10번 \|/);
  const md = rep(U.usageReport(log, {now: T0, views: ['home']})); assert.equal(md.src[0].dropped, 0); assert.match(md.text, /시작 시간은 합칠 수 없어/);
  assert.equal(parseUsageInput(JSON.stringify({...log, start: {open: [{at: T0, ms: -1}], x: [1]}})).dropped, 2);
});

test('재는 곳이 이어져 있다', () => {
  assert.match(read('workcenter.browser.js'), /schedule\(\);\n {2}startReady\(\);\n {2}return/);
  const life = read('wc/core/lifecycle.js');
  assert.match(life, /autoUpdateApply\(true\)\) return;\n[^\n]*startOpen\(\);/);
  for (const f of ['close', 'destroy']) assert.match(life, new RegExp(`function ${f}\\(\\w*\\) \\{[^\\n]*startStop\\(\\);`));
  assert.match(read('wc/core/data.js'), /finally \{ S\.loading = false;[^\n]*\n[^\n]*startData\(deferRender\);/);
});

test('계정 확인 전에 연 측정은 처음 확인된 계정의 것이고, 날짜는 잰 때의 날짜다', () => {
  const c = harness({key: 'default'}); c.startOpen(); c.paint(); c.currentKey = c.page = 'U1'; Object.assign(c.S, OK); c.startData(false); c.paint();
  c.currentKey = c.page = 'U2'; c.usageViewCheck(); assert.deepEqual(c.got('U2'), {}, '적기 전에 바뀐 계정에는 남기지 않는다');
  const d = harness(); d.wall = Date.parse('2026-12-20T14:59:59Z'); // 한국 시각 23:59:59
  d.startOpen(); d.paint(); d.clock = 4000; d.usageViewCheck();
  assert.equal(U.usageDay(JSON.parse(d.mem.get('U1:usage')).start.open[0].at), U.usageDay(d.wall - 0));
});

test('보고서: 화면·버튼 횟수가 없는 파일의 시작 시간도 기간 안이면 센다', () => {
  const names = {views: [], viewParent: {}, acts: [], tools: [], aiOnly: []}, log = fill('open', [10, 20, 30, 40, 50]);
  const src = {type: 'log', log: U.usageNormalize(log), dropped: 0};
  const inside = buildUsageReport([src], names, {now: T0}); assert.equal(inside.starts.find(x => x.id === 'open').n, 5); assert.deepEqual([inside.used, inside.outside], [1, 0]);
  const later = buildUsageReport([src], names, {now: T0 + 50 * 864e5}); assert.equal(later.starts.find(x => x.id === 'open').n, 0); assert.equal(later.outside, 1);
});
