import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const src = readFileSync(new URL('../src/live/wc/schedule/calendar.js', import.meta.url), 'utf8');
const code = src.slice(src.indexOf('  const CAL_CELL_ROWS'), src.indexOf('  function teamBar('));
function ctx(full = false) {
  const c = {esc: s => String(s), teamChip: x => `<span class="ev one">${x.name} ${x.label}</span>`, teamCfg: () => ({full})};
  vm.createContext(c); vm.runInContext(code + '\nthis.cell=calCellHtml;', c); return c.cell;
}
const e = (name, label, kind = 'ot', mine = false) => ({name, label, kind, mine});
const count = (html, re) => (html.match(re) || []).length;
test('같은 종류의 직원 근태는 한 칩으로 묶고, 내 근태는 따로 둔다', () => {
  const tm = [e('나', '시간외', 'ot', true), ...Array.from({length: 6}, (_, i) => e('직원' + i, '연장근무')), e('혼자', '연차', 'leave')];
  const html = ctx()(tm, '20261201', []);
  assert.match(html, /연장근무 6명/); assert.match(html, /직원0, 직원1/); assert.equal(count(html, /class="ev /g), 3, '내 것 1 + 묶음 1 + 단독 1');
  assert.ok(html.indexOf('나 시간외') < html.indexOf('연장근무 6명'), '내 것이 먼저');
});
test('한 칸은 최대 5줄이고 넘으면 +N건 더 보기로 하루 상세를 연다', () => {
  const tm = Array.from({length: 9}, (_, i) => e('직원' + i, '종류' + i, 'trip'));
  const html = ctx()(tm, '20261201', ['<button class="ev e">일정</button>']);
  assert.equal(count(html, /class="ev /g), 5, '4줄 + 더 보기');
  assert.match(html, /\+6건 더 보기/); assert.match(html, /data-act="calDay" data-v="20261201"/);
});
test('일정·기한이 직원 근태보다 먼저 보인다', () => {
  const html = ctx()([e('가', '연차', 'leave')], '20261201', ['<button class="ev d">기한</button>']);
  assert.ok(html.indexOf('기한') < html.indexOf('가 연차'));
});
test('모두 펼치기를 켜면 줄이 잘리지 않는다', () => {
  const tm = Array.from({length: 9}, (_, i) => e('직원' + i, '종류' + i, 'trip'));
  const html = ctx(true)(tm, '20261201', []); assert.equal(count(html, /class="ev /g), 9); assert.doesNotMatch(html, /더 보기/);
});
test('모두 펼치기 처리기와 설정 칸이 있다', () => {
  assert.match(readFileSync(new URL('../src/live/wc/schedule/actions.js', import.meta.url), 'utf8'), /HOME_ACTS\.calFull = /);
  assert.match(src, /data-act="calFull"/);
});