import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const read = f => readFileSync(new URL('../src/live/wc/' + f, import.meta.url), 'utf8');
const gcal = read('schedule/gcal.js');
// v1.141 사용자 요청: 구글 캘린더 기본 보기는 월, '더보기'가 나오지 않게 높이를 조절한다.
const start = gcal.indexOf('  const GCAL_MODES'), end = gcal.indexOf('  function gcalSizeHtml');
assert.ok(start >= 0 && end > start);
const make = (win = {innerHeight: 1000}) => { const ctx = {window: win, S: {settings: {}}}; vm.createContext(ctx); vm.runInContext(gcal.slice(start, end) + '\nglobalThis.api = {GCAL_MODES, gcalModeOf, gcalHOk, gcalHForPerCell, gcalPerCell, gcalHeightCss, gcalHNow, gcalUrl: typeof gcalUrl === "function" ? gcalUrl : null};', ctx); return ctx.api; };

test('기본 보기는 월이고, 저장한 선택(주·목록)은 그대로 따르며, 모르는 값은 월', () => {
  const a = make();
  assert.equal(a.gcalModeOf({}), 'MONTH'); assert.equal(a.gcalModeOf({mode: 'WEEK'}), 'WEEK'); assert.equal(a.gcalModeOf({mode: 'AGENDA'}), 'AGENDA'); assert.equal(a.gcalModeOf({mode: 'zzz'}), 'MONTH');
  assert.match(gcal, /'mode=' \+ gcalModeOf\(c\)/); assert.doesNotMatch(gcal, /\|\| 'WEEK'|: 'WEEK'\)/);
  assert.match(read('schedule/actions.js'), /\{WEEK: 'week', AGENDA: 'agenda'\}\[gcalModeOf\(gcalCfg\(\)\)\] \|\| 'month'/); // 구글 캘린더 열기도 월이 기본
});

test('높이: 한 칸에 보일 건수 ↔ 높이가 서로 맞고, 범위를 넘지 않는다', () => {
  const a = make();
  assert.equal(a.gcalHForPerCell(5), 70 + 6 * (26 + 110)); assert.equal(a.gcalHForPerCell(5), 886);
  for (const n of [5, 8, 12, 20]) assert.equal(a.gcalPerCell(a.gcalHForPerCell(n)), n); // 되돌려도 같은 건수
  assert.ok(a.gcalHForPerCell(1) >= 520 && a.gcalHForPerCell(9999) <= 3600);
  assert.ok(a.gcalHForPerCell(12) > a.gcalHForPerCell(8) && a.gcalHForPerCell(8) > a.gcalHForPerCell(5)); // 건수가 많을수록 높다
  assert.deepEqual([519, 520, 3600, 3601, NaN, '700'].map(a.gcalHOk), [false, true, true, false, false, false]);
});

test('높이 자동값: 월은 일정 5건이 보이는 높이 이상, 그 밖은 화면에 맞춤, 정한 높이가 있으면 그것', () => {
  const a = make({innerHeight: 800});
  assert.equal(a.gcalHeightCss({}), 'max(calc(100vh / var(--vz,1) - 270px), 886px)'); assert.equal(a.gcalHeightCss({mode: 'WEEK'}), 'calc(100vh / var(--vz,1) - 270px)'); assert.equal(a.gcalHeightCss({mode: 'AGENDA'}), 'calc(100vh / var(--vz,1) - 270px)');
  assert.equal(a.gcalHeightCss({h: 1500}), '1500px'); assert.equal(a.gcalHeightCss({h: 100}), 'max(calc(100vh / var(--vz,1) - 270px), 886px)'); // 범위 밖은 무시
  assert.equal(a.gcalHNow({}), 886); assert.equal(a.gcalHNow({mode: 'WEEK'}), 530); assert.equal(a.gcalHNow({h: 1500}), 1500);
  assert.equal(make({innerHeight: 1600}).gcalHNow({}), 1330); // 큰 화면은 화면 높이를 따른다
});

test('화면: 높이 조절 줄(자동·5·8·12·20건·막대), 다시 그리지 않고 높이만 바꾸는 처리기, 설정 옮기기가 높이도 옮김', () => {
  assert.match(gcal, /data-act="gcalSize" data-v="auto"/); assert.match(gcal, /id="gcalH" type="range"/); assert.match(gcal, /const GCAL_PER_CELL = \[5, 8, 12, 20\]/);
  assert.match(gcal, /\$\{gcalSizeHtml\(c\)\}\s*\n\s*<iframe id="gcalFrame"/); assert.match(gcal, /height:\$\{gcalHeightCss\(c\)\};min-height:520px/);
  assert.match(gcal, /function gcalApplyH\(commit\) \{[^]*fr\.style\.height = gcalHeightCss\(c\)/); // 높이만 바꿈(구글 화면을 다시 불러오지 않음)
  assert.doesNotMatch(gcal.slice(gcal.indexOf('function gcalApplyH'), gcal.indexOf('function gcalHInput')), /renderMain\(\)/);
  assert.match(read('schedule/actions.js'), /HOME_ACTS\.gcalSize = \(el, v\) =>/); // 처리기는 HOME_ACTS 가 만들어진 뒤에 읽히는 actions.js 에 둔다
  const ev = readFileSync(new URL('../src/live/wc/core/events.js', import.meta.url), 'utf8');
  assert.match(ev, /t\.id === 'gcalH' && typeof gcalHInput === 'function'\) gcalHInput\(t, false\)/); assert.match(ev, /gcalHInput\(t, true\); return;/);
  assert.match(readFileSync(new URL('../src/live/settings-transfer.mjs', import.meta.url), 'utf8'), /v\.h >= 520 && v\.h <= 3600\) out\.h = Math\.round\(v\.h\)/);
});
