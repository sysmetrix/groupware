import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {recentAdd, quickBump, quickTop} from '../src/live/usage.mjs';

// v1.214 머리줄 검색 한 칸, 접은 메뉴의 하위 메뉴, 늘 보이는 설정·버전.
const wc = f => readFileSync(new URL('../src/live/wc/' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const shell = wc('core/shell.js'), overlays = wc('core/overlays.js'), views = wc('core/views.js'), keys = wc('core/timers-keys.js');
const css = readFileSync(new URL('../src/live/wc.css', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return s.slice(i, j); };
const key = (k, extra = {}) => ({key: k, prevented: 0, preventDefault() { this.prevented++; }, ...extra});

function search({value = '', cmds = [], command = false, recent} = {}) {
  const log = [];
  const node = () => ({hidden: true, value: '', style: {}, attrs: {}, innerHTML: '', setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; }, querySelectorAll: () => [], blur() { log.push('blur'); }, focus() { log.push('focus'); }, select() {}, closest: () => null, getClientRects: () => [1]});
  const els = {'#srchPop': node(), '#gsearch': Object.assign(node(), {value})};
  const S = {settings: {srchRecent: recent}, search: {}, menuOpen: '', paletteOpen: false, helpOpen: false};
  const ctx = {S, $: s => els[s] || null, root: {querySelector: () => null}, wcEl: null, esc: s => String(s).replace(/</g, '&lt;'), ic: () => '', R: {looksLikeCommand: () => command, recentAdd}, currentKey: 'A', saveLocal: () => log.push('save'), usageNote: (k, v) => log.push('count:' + v), allowed: () => true,
    palMatch: () => cmds.map(l => ({label: l, work: l.startsWith('할 일:') ? 2 : 0, hint: '', run: () => log.push('run:' + l)})), palExec: c => { log.push('exec:' + c.label); c.run(); }, runSearch: () => log.push('search:' + S.search.kw), closeOverlay: () => { S.menuOpen = ''; log.push('closeOverlay'); }, go: v => log.push('go:' + v), chatSend: q => log.push('chat:' + q), setTimeout: f => f()};
  vm.createContext(ctx);
  vm.runInContext(cut(overlays, '  let srchItems = []', "  { const inp = $('#gsearch')") + '\nthis.api = {srchForget, items: () => srchItems.map(c => c.label), srchOpen, srchKey, srchFocus, srchIsOpen};', ctx);
  return {...ctx.api, ctx, S, log, pop: els['#srchPop'], inp: els['#gsearch']};
}

test('Enter는 언제나 첫 줄인 통합검색이고, 후보가 같은 이름을 되풀이하지 않는다', () => {
  const h = search({value: '예산', cmds: ['예산 집행', '통합검색: 예산']});
  h.srchOpen();
  assert.equal(h.srchIsOpen(), true); assert.equal(h.inp.attrs['aria-expanded'], 'true'); assert.equal(h.inp.attrs['aria-activedescendant'], 'srchIt0');
  assert.equal((h.pop.innerHTML.match(/통합검색: 예산/g) || []).length, 1);
  assert.equal(h.srchKey(key('Enter'), h.inp), true);
  assert.ok(h.log.includes('search:예산')); assert.equal(h.srchIsOpen(), false);
});

test('↓로 고른 명령을 실행하고, 끝에서 처음으로 돈다', () => {
  const h = search({value: '예산', cmds: ['예산 집행']});
  h.srchOpen(); h.srchKey(key('ArrowDown'), h.inp); assert.equal(h.inp.attrs['aria-activedescendant'], 'srchIt1');
  h.srchKey(key('ArrowDown'), h.inp); assert.equal(h.inp.attrs['aria-activedescendant'], 'srchIt0');
  h.srchKey(key('ArrowUp'), h.inp); h.srchKey(key('Enter'), h.inp);
  assert.ok(h.log.includes('run:예산 집행')); assert.equal(h.inp.value, '');
});

test('맡기는 말은 비서로 보내고, 검색어는 이스케이프한다', () => {
  const h = search({value: '내일 휴가 신청해 줘', command: true}); h.srchOpen(); h.srchKey(key('Enter'), h.inp);
  assert.ok(h.log.includes('go:home') && h.log.includes('chat:내일 휴가 신청해 줘'));
  const x = search({value: '<img>'}); x.srchOpen(); assert.doesNotMatch(x.pop.innerHTML, /<img>/);
});

test('Esc는 후보만 닫고(열려 있을 때만), 후보가 닫힌 채 Enter를 눌러도 검색한다', () => {
  const h = search({value: '공문'}); h.srchOpen();
  assert.equal(h.srchKey(key('Escape'), h.inp), true); assert.equal(h.srchIsOpen(), false);
  assert.equal(h.srchKey(key('Escape'), h.inp), false, '닫힌 뒤의 Esc는 전역 처리로 넘긴다');
  h.srchKey(key('Enter'), h.inp); assert.ok(h.log.includes('search:공문'));
});

test('Ctrl+K는 머리줄 검색칸으로 가고, 대화상자가 열려 있으면 명령 찾기 창에 맡긴다', () => {
  const h = search(); assert.equal(h.srchFocus(), true); assert.equal(h.srchIsOpen(), true);
  h.S.paletteOpen = true; assert.equal(h.srchFocus(), false);
  h.S.paletteOpen = false; h.inp.closest = () => ({}); assert.equal(h.srchFocus(), false, '처리 창이 열려 머리줄이 잠긴 때');
  assert.match(keys, /!srchFocus\(\)\) openPalette\(''\)/);
});

test('후보는 최근 검색 · 화면·명령 · 할 일로 묶고, 보이는 순서와 ↑↓ 순서가 같다', () => {
  const h = search({value: '예산', cmds: ['할 일: 예산 정리', '예산 집행']}); h.srchOpen();
  assert.deepEqual([...h.items()], ['통합검색: 예산', '예산 집행', '할 일: 예산 정리']);
  assert.deepEqual([...h.pop.innerHTML.matchAll(/id="srchIt(\d)"/g)].map(m => m[1]), ['0', '1', '2']);
  assert.match(h.pop.innerHTML, /화면·명령[\s\S]*할 일·문서/); assert.doesNotMatch(h.pop.innerHTML, /최근 검색/);
  const e = search({recent: ['연차', '<b>'], cmds: ['예산 집행']}); e.srchOpen();
  assert.deepEqual([...e.items()], ['연차', '<b>', '예산 집행']); assert.doesNotMatch(e.pop.innerHTML, /<b>/);
});

test('검색어는 두 글자부터 다섯 개까지 이 브라우저에 남고, 하나씩 또는 모두 지운다', () => {
  const h = search({value: '공문', recent: ['a1', 'b1', '공문', 'c1', 'd1']}); h.srchOpen(); h.srchKey(key('Enter'), h.inp);
  assert.deepEqual([...h.S.settings.srchRecent], ['공문', 'a1', 'b1', 'c1', 'd1']); assert.ok(h.log.includes('count:srchRun'), '키보드 검색도 횟수만 센다');
  const one = search({value: '공'}); one.srchOpen(); one.srchKey(key('Enter'), one.inp); assert.equal(one.S.settings.srchRecent, undefined);
  const ai = search({value: '내일 휴가 신청해 줘', command: true}); ai.srchOpen(); ai.srchKey(key('Enter'), ai.inp); assert.equal(ai.S.settings.srchRecent, undefined, '맡기는 말은 남기지 않는다');
  const d = search({recent: ['연차', '예산']}); d.srchOpen(); d.srchKey(key('ArrowDown'), d.inp);
  assert.equal(d.srchKey(key('Delete'), d.inp), true); assert.deepEqual([...d.S.settings.srchRecent], ['연차']);
  d.srchForget(''); assert.equal(d.S.settings.srchRecent.length, 0);
  const all = search({recent: ['연차', '예산']}); all.srchOpen(); all.srchKey(key('Delete', {shiftKey: true}), all.inp); assert.equal(all.S.settings.srchRecent.length, 0);
  const gone = search({recent: ['연차']}); gone.srchOpen(); gone.S.settings.srchRecent = []; gone.srchKey(key('Enter'), gone.inp); assert.ok(!gone.log.includes('search:연차'), '다른 탭에서 지운 말은 되살리지 않는다');
  const sw = search({recent: ['연차']}); sw.srchOpen(); sw.ctx.currentKey = 'B'; sw.S.settings = {}; sw.srchKey(key('Enter'), sw.inp); assert.ok(!sw.log.includes('search:연차')); assert.equal(sw.S.settings.srchRecent, undefined, '앞 계정의 검색어를 옮기지 않는다');
  const run = search({recent: ['연차']}); run.srchOpen(); run.srchKey(key('Enter'), run.inp); assert.ok(run.log.includes('search:연차')); assert.equal(run.inp.value, '연차');
});

test('빠른 작업: 두 번 넘게 쓴 것만 많이 쓴 순서로 셋까지, 메뉴에 없는 이름은 뺀다', () => {
  let use; for (const k of ['a', 'b', 'b', 'c', 'c', 'c', 'd', 'd', 'e', 'e']) use = quickBump(use, k, Object.keys(use || {}).length + 1);
  assert.deepEqual(quickTop(use, ['a', 'b', 'c', 'd', 'e']), ['c', 'e', 'd']); assert.deepEqual(quickTop(use, ['a', 'b']), ['b']);
  assert.deepEqual(quickTop(undefined, ['a']), []); assert.deepEqual(quickTop({}, ['constructor']), []);
  let many = {x: {n: 40, at: 1}, y: {n: 6, at: 1}}; many = quickBump(many, 'x', 2); assert.deepEqual([many.x.n, many.y.n], [20, 3]);
  assert.match(overlays, /quickFreq\(\$\('#overlay \.new-menu'\)\)/);
  assert.match(wc('core/events.js'), /classList\.contains\('new-action'\) && act !== 'openCmd'[^\n]*quickUsed\(el\)/);
});

test('검색칸은 콤보박스로 읽히고 후보 목록과 이어진다', () => {
  assert.match(shell, /id="gsearch"[^>]*role="combobox"[^>]*aria-expanded="false" aria-controls="srchPop"/);
  assert.match(shell, /id="srchPop" class="srch-pop" role="listbox"/);
  assert.match(overlays, /role="option"/);
});

test('접은 메뉴의 결재·메일은 안내에서 하위 메뉴를 열고, 편 메뉴의 목록과 같은 단추를 쓴다', () => {
  assert.match(shell, /<div id="navFly" class="nav-fly"/);
  assert.match(views, /\$\('#navApprovalLinks'\)\.children\]\.map\(n => n\.cloneNode\(true\)\)/);
  const nav = cut(views, '  function renderNav() {', '  function renderMain() {');
  assert.doesNotMatch(nav, / title="/, '메뉴는 브라우저 기본 말풍선을 쓰지 않는다');
  assert.match(nav, /aria-keyshortcuts="Alt\+/);
});

test('메뉴 키: ↑↓는 돌고, 수정키가 있으면 받지 않는다', () => {
  let focused = '';
  const mk = v => ({dataset: {v}, matches: () => false, closest(s) { return s === '#nav a, #nav button' ? this : null; }, getClientRects: () => [1], focus() { focused = v; }});
  const links = ['home', 'today', 'settings'].map(mk);
  const ctx = {root: {querySelectorAll: () => links, querySelector: () => null}, $: () => ({hidden: true}), HOME_ACTS: {}, approvalNavOpen: false};
  vm.createContext(ctx);
  vm.runInContext("let navFlyId = '';" + cut(views, '  function navKey(e, t) {', "  { const nv = $('#nav')") + '\nthis.navKey = navKey;', ctx);
  assert.equal(ctx.navKey(key('ArrowUp'), links[0]), true); assert.equal(focused, 'settings');
  ctx.navKey(key('ArrowDown'), links[2]); assert.equal(focused, 'home');
  ctx.navKey(key('End'), links[0]); assert.equal(focused, 'settings');
  assert.equal(ctx.navKey(key('ArrowDown', {altKey: true}), links[0]), false);
});

test('설정과 버전은 아래에 붙어 늘 보이고, 낮은 화면에서는 칸을 줄인다', () => {
  assert.match(views, /<div class="nav-end">/);
  assert.match(css, /#wc nav \.nav-end\{position:sticky;bottom:0;/);
  assert.match(css, /@media\(max-height:740px\)\{#wc\.navmini nav a\{min-height:48px;/);
});

test('갱신 시각은 한 가지만 보이고 폭이 고정된다', () => {
  assert.ok(views.includes("age >= 10 ? `${R.agoText(age)}<span class=\"st-w\"> 자료</span>` : `${hhmm(S.lastRefresh)} 기준`"));
  assert.match(css, /#wc header \.stat\{min-width:100px;/);
});
