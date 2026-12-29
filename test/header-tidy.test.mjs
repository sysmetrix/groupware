import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {agoText, firstUseAt, helpButtonOn} from '../src/live/usage.mjs';

// v1.271 머리줄 덜어 내기: 오래된 자료는 한 곳에서만 알리고, 도움말 단추는 처음 2주만 둔다.
const read = f => readFileSync(new URL('../src/live/' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const views = read('wc/core/views.js'), css = read('wc.css');
const cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return s.slice(i, j); };
const DAY = 86400000, now = Date.parse('2026-12-29T10:00:00+09:00');

test('지난 시간은 한 시간부터 시간으로 적는다', () => {
  assert.deepEqual([0, 12, 59, 60, 150].map(agoText), ['0분 전', '12분 전', '59분 전', '1시간 전', '2시간 전']);
});

test('도움말 단추: 처음 쓴 날부터 2주만 보이고, 이미 쓰던 사람은 사용 기록의 첫날로 센다', () => {
  assert.equal(helpButtonOn(undefined, now), true, '아직 모르면 보인다');
  assert.equal(helpButtonOn(now - 13 * DAY, now), true); assert.equal(helpButtonOn(now - 14 * DAY, now), false);
  assert.equal(firstUseAt(null, now), now);
  const log = {days: {'2026-12-20': {act: {home: 1}}, '2026-11-27': {act: {home: 2}}}};
  assert.equal(firstUseAt(log, now), Date.parse('2026-11-27T00:00:00+09:00'));
  assert.equal(helpButtonOn(firstUseAt(log, now), now), false);
  assert.equal(firstUseAt({days: {'2027-01-05': {act: {home: 1}}}}, now), now, '앞날로 적힌 기록은 믿지 않는다');
});

function help({firstUse, acctHidden = false} = {}) {
  const b = {hidden: false};
  vm.runInNewContext(cut(views, '  function helpBtnPaint() {', '  // 설치된 버전과') + '\nhelpBtnPaint();', {S: {settings: {firstUse}}, $: s => s === '#acct' ? {hidden: acctHidden} : b, R: {helpButtonOn}});
  return b.hidden;
}
test('2주가 지나면 숨기되, 계정 메뉴를 열 수 없을 때는 남겨 둔다', () => {
  assert.equal(help(), false); assert.equal(help({firstUse: Date.now()}), false);
  assert.equal(help({firstUse: Date.now() - 20 * DAY}), true);
  assert.equal(help({firstUse: Date.now() - 20 * DAY, acctHidden: true}), false);
  assert.match(read('wc/core/lifecycle.js'), /if \(!S\.settings\.firstUse\) S\.settings\.firstUse = R\.firstUseAt\(store\.get\('usage', null\)\); saveLocal\(\);/, '따로 저장하지 않고 버전이 바뀔 때의 저장에 싣는다');
});

function band({min, shown}) {
  const el = {}; const ctx = {S: {lastRefresh: new Date(Date.now() - min * 60000), settings: {}}, R: {agoText, contractMessage: () => ''}, esc: String, ic: () => '', htmlSet: (e, h) => { e.html = h; },
    $: s => s === '#meta' ? {getClientRects: () => shown ? [1] : []} : el};
  vm.runInNewContext(cut(views, '  function renderBand() {', '  const MODNAME') + '\nrenderBand();', ctx);
  return el.html;
}
test('오래된 자료 띠는 갱신 단추가 안 보이는 휴대폰 폭에서만 뜬다', () => {
  assert.equal(band({min: 40, shown: true}), '');
  assert.match(band({min: 12, shown: false}), /12분 전 자료입니다/);
  assert.equal(band({min: 5, shown: false}), '');
  assert.doesNotMatch(views, /'stale' : ''; if \(hb/, '로고 점은 없앴다'); assert.doesNotMatch(css, /data-st="stale"/);
});

test('밝은 테마와 어두운 테마의 머리줄 여백이 같고, 알림 숫자는 종에 붙는다', () => {
  assert.doesNotMatch(css, /\.dark header\{[^}]*padding/);
  assert.match(css, /\.wc header #bell \.dot\{top:1px;right:auto;left:17px;/);
  assert.equal((css.match(/header #bell \.dot\{[^}]*top:/g) || []).length, 1);
});

test('새로 읽지 못해도 지난 시간은 분이 바뀔 때마다 다시 쓴다', () => {
  const keys = read('wc/core/timers-keys.js'); let now = 0, drawn = 0;
  const S = {open: true, loading: false, lastRefresh: new Date(0)};
  const ctx = {S, Date: Object.assign(function () {}, {now: () => now}), $: () => ({}), renderMeta: () => { drawn++; }, renderBand: () => {}};
  vm.createContext(ctx); vm.runInContext(cut(keys, '  let ageSeen = 0;', '  const pendingTimer') + '\nthis.tick = ageTick;', ctx);
  now = 5 * 60000; ctx.tick(); assert.equal(drawn, 0, '10분 전에는 그대로 둔다');
  now = 10 * 60000; ctx.tick(); ctx.tick(); assert.equal(drawn, 1);
  now = 11 * 60000; ctx.tick(); assert.equal(drawn, 2);
  S.open = false; now = 12 * 60000; ctx.tick(); assert.equal(drawn, 2);
});

test('머리줄 안쪽 모양은 wc.css 의 머리줄 구역에만 적는다', () => {
  const a = css.indexOf('/* ===== 머리줄 ====='), b = css.indexOf('/* ===== 머리줄 끝 ===== */');
  assert.ok(a > 0 && b > a);
  const rest = (css.slice(0, a) + css.slice(b)).replace(/\/\*[\s\S]*?\*\//g, '');
  const out = [...rest.matchAll(/([^{}]+)\{/g)].flatMap(m => m[1].split(',')).map(s => s.trim()).filter(s => /^(?:[.#]wc[^\s>]*[\s>]+)?header[^\s>]*[\s>]+[.#\[:a-z]/.test(s));
  assert.deepEqual(out, [], '이 선택자는 머리줄 구역으로 옮겨 주세요');
});

test('휴대폰 폭의 검색은 돋보기 단추였다가 초점이 가면 머리줄 전체 폭으로 펼쳐진다(큰 글자는 640px까지)', () => {
  const at = css.indexOf('/* 휴대폰 폭: 검색은 돋보기'), part = css.slice(at, css.indexOf('/* ===== 머리줄 끝 ===== */'));
  assert.ok(at > 0);
  assert.match(part, /@media\(max-width:480px\)\{\s*#wc header \.srch\{flex:0 0 36px;/);
  assert.match(part, /@media\(max-width:640px\)\{\s*#wc:is\(\[data-fs="l"\],\[data-fs="xl"\]\) header \.srch\{flex:0 0 36px;/);
  assert.equal((part.match(/\.srch:focus-within\{position:absolute;inset:0 8px;/g) || []).length, 2);
  assert.equal((part.match(/:has\(\.srch:focus-within\)>:not\(\.srch,\.srch-pop\)\{opacity:0;pointer-events:none\}/g) || []).length, 2, '후보 목록은 숨기지 않고, 다른 단추는 Tab 순서에 남긴다');
  assert.doesNotMatch(part, /\.srch input\{[^}]*(?:display:none|visibility:hidden)/, '숨기면 눌러도 초점이 가지 않는다');
});
