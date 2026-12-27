// 자원별 하루 보기: 좁은 창에서는 띠 안의 이름이 잘리므로 예약 시간과 이름을 아래 줄에 적는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const src = fs.readFileSync(new URL('../src/live/wc/schedule/resource.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const css = fs.readFileSync(new URL('../src/live/wc.css', import.meta.url), 'utf8');
const cut = (a, b) => src.slice(src.indexOf(a), src.indexOf(b));
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const ctx = vm.createContext({esc, ymdDash: v => `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}`, wdName: () => '수', resInScope: () => true, resWh: () => ({startMin: 540, endMin: 1080})});
vm.runInContext(cut('  const resHm =', '\n  function resPeriodState').split('\n').slice(0, 2).join('\n') + '\n' + cut('  const RES_FROM', '  async function resSlot') + '\nglobalThis.html = resBoardHtml;', ctx);
const board = all => ctx.html({date: '20261125', sel: '1', list: [{resSeq: '1', name: '회의실'}, {resSeq: '2', name: '승합차'}], all});
const items = h => [...h.matchAll(/<li>(.*?)<\/li>/g)].map(m => m[1]);

test('그날 예약은 시간과 이름을 줄로 적고, 며칠에 걸친 예약만 날짜를 함께 적는다', () => {
  assert.deepEqual(items(board([
    {resSeq: '1', start: '202611251000', end: '202611251100', title: '팀 회의', who: '김하늘'},
    {resSeq: '2', start: '202611241400', end: '202611251200', title: '캠프', who: ''},
  ])), ['10:00~11:00 · 팀 회의 · 김하늘', '2026-11-24 14:00 ~ 2026-11-25 12:00 · 캠프']);
});
test('예약이 없거나 아직 읽는 중이면 줄을 만들지 않고, 이름은 이스케이프한다', () => {
  assert.doesNotMatch(board([]), /rb-l/);
  assert.doesNotMatch(board(null), /rb-l/);
  assert.match(items(board([{resSeq: '1', start: '202611251000', end: '202611251100', title: '<img>', who: ''}]))[0], /&lt;img/);
});
test('넓은 창에서는 줄을 숨기고 900px 이하에서 보인다', () => {
  assert.ok(css.indexOf('.wc .rb-l{display:none}') > 0 && css.indexOf('.wc .rb-l{display:none}') < css.indexOf('.wc .rb-l{display:block'));
});
