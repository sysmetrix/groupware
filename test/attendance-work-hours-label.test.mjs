import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const source = readFileSync(new URL('../src/live/wc/attendance/work-hours.js', import.meta.url), 'utf8');
const viewCode = source.slice(source.indexOf('  function workHoursView('), source.indexOf('  // 내려받기·복사한 표'));
function render({estimated, ahead, total = 120, view = 'card'}) {
  const week = {range: '01/01~01/07', label: '1주', total, ahead, normal: total, base: total, cuts: [], days: []};
  const result = {ready: true, weeks: [week], total: {total, normal: total}, estimated, ahead, checks: []};
  const S = {att: {rows: []}, settings: {whView: view}};
  const whUi = {open: {}, hl: '', shown: ''};
  return new Function('S', 'R', 'appsReady', 'workHoursCalc', 'whUi', 'WH_CATS', 'whMonthCut', 'whCatWhyAttr', 'esc', 'tip', 'ic', 'whHolHtml', 'whSegs', 'whEdgeNote', 'whTableHtml', 'whWhyAttr', viewCode + '\nreturn workHoursView("202701");')(
    S, {kstNow: () => ({y: 2027, m: 1, d: 1})}, () => true, () => result, whUi,
    [['normal', '소정근로']], () => ({}), () => '', String, () => '', () => '', () => '', () => '', () => '', () => '<table></table>', () => '');
}

test('카드와 표 모두 기존 예정치를 명확히 표시한다', () => {
  for (const view of ['card', 'table']) {
    const html = render({estimated: true, ahead: 120, view});
    assert.match(html, /주차별 근무시간 합계 \(예정 포함\)/);
    assert.match(html, /내일 이후 예정 120시간 포함/);
    assert.match(html, /오늘 근무 종료 전에도 오늘 시간이 포함될 수 있습니다/);
    assert.match(html, /이번 달 근무 집계와 기간이 다를 수 있습니다/);
  }
});

test('미래 합계가 없으면 예정 수치를 만들어 내지 않는다', () => {
  const html = render({estimated: false, ahead: 0, total: 0});
  assert.match(html, /주차별 근무시간 합계<\/span><b>0<\/b>/);
  assert.doesNotMatch(html, /내일 이후 예정/);
  assert.match(html, /오늘 근무 종료 전에도 오늘 시간이 포함될 수 있습니다/);
});
