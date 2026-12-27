import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as C from '../src/live/card-usage.mjs';
import {kstNow} from '../src/live/briefing.mjs';
import {segBar} from './lib/ui.mjs';

const read = p => readFileSync(new URL(`../src/live/wc/${p}`, import.meta.url), 'utf8');

function budgetCtx() {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const c = {
    currentKey: 'u1', getUserKey: () => 'u1',
    GW: {cardUsage: async () => ({from: '20261201', to: '20261227', rows: [], at: '2026-12-27T01:00:00Z'}),
      etaxInvoices: async () => ({from: '20261201', to: '20261227', rows: [], at: '2026-12-27T01:00:00Z'})},
    S: {view: 'budget'}, HOME_ACTS: {}, R: C, Date, URL, location: {origin: 'https://gw.example'},
    esc, won: n => Number(n || 0).toLocaleString('ko-KR'), pgh: () => '', budgetModeTabs: () => '', budgetMode: () => 'card',
    ic: () => '', segBar, dateField: (id, v) => `<input id="${id}" value="${v}">`,
    renderMain() {}, toast() {}, download() {}, openPaymentHub() {}, chatRegisterTool() {}, $: () => null,
  };
  vm.createContext(c);
  vm.runInContext(read('budget/card.js') + '\n' + read('budget/etax.js') + '\nthis.api={CDU,ETX,vBudgetCard,vBudgetEtax};', c);
  return c.api;
}

test('C6: 카드·세금계산서의 기간·결의 여부는 segBar로 그리고, 카드 고르기는 칩을 유지한다', () => {
  const api = budgetCtx();
  const p = C.cduPeriod('month', new Date());
  api.CDU.owner = 'u1';
  api.CDU.data = {from: p.from, to: p.to, at: '2026-12-27T01:00:00Z', rows: [
    {date: p.from, time: '10:00', card: '법인A', place: '문구점', amount: 12000, status: 'open'},
    {date: p.from, time: '11:00', card: '법인B', place: '식당', amount: 24000, status: 'open'},
    {date: p.from, time: '12:00', card: '법인A', place: '카페', amount: 8000, status: 'done'},
  ]};
  const cardHtml = api.vBudgetCard();
  assert.match(cardHtml, /class="bar cu-period"[^>]*><div class="seg" role="group" aria-label="승인일 기간">/);
  assert.match(cardHtml, /aria-pressed="true" class="on" data-act="cduPeriod" data-v="month">이번 달<\/button>/);
  assert.match(cardHtml, /class="bar cu-state"[^>]*><div class="seg" role="group" aria-label="결의 여부">/);
  assert.match(cardHtml, /aria-pressed="true" class="on" data-act="cduState" data-v="open">결의 전<span class="c">2<\/span><\/button>/);
  assert.match(cardHtml, /class="bar cu-cards"[^>]*><button class="chip on" data-act="cduCard"/, '카드 고르기는 칩 유지');

  // 직접 지정 기간일 때는 어떤 기간 단추도 눌림이 아니고 기간 조회가 on
  api.CDU.period = 'custom'; api.CDU.from = '20261201'; api.CDU.to = '20261215';
  const customHtml = api.vBudgetCard();
  assert.doesNotMatch(customHtml, /aria-pressed="true"[^>]*data-act="cduPeriod"/);
  assert.match(customHtml, /class="btn sm on" data-act="cduCustom">기간 조회<\/button>/);

  api.ETX.owner = 'u1';
  api.ETX.data = {from: p.from, to: p.to, at: '2026-12-27T01:00:00Z', rows: [
    {date: p.from, supplier: '공급사', bizNo: '1234567890', sum: 55000, balance: 55000, status: 'open'},
  ]};
  const etaxHtml = api.vBudgetEtax();
  assert.match(etaxHtml, /class="bar cu-period"[^>]*><div class="seg" role="group" aria-label="발행일 기간">/);
  assert.match(etaxHtml, /aria-pressed="true" class="on" data-act="etxPeriod" data-v="month">이번 달<\/button>/);
  assert.match(etaxHtml, /class="bar cu-state"[^>]*><div class="seg" role="group" aria-label="결의 여부">/);
  assert.match(etaxHtml, /aria-pressed="true" class="on" data-act="etxState" data-v="open">결의 전<span class="c">1<\/span><\/button>/);
});

test('C6: 보고 화면의 조회 기간은 segBar로 그리고 data-act·data-v·aria-pressed가 유지된다', () => {
  const rs = read('settings/report-settings.js');
  const html = vm.runInNewContext(rs.slice(rs.indexOf('  function vReport('), rs.indexOf('  function vBriefing(')) + ';vReport()', {
    S: {weekly: ''}, R: {kstNow: () => ({m: 12})},
    reportState: () => ({preset: 'month', range: {from: '2026-12-01', to: '2026-12-27'}, note: ''}),
    pgh: () => '', ic: () => '', esc: String, segBar, store: {get: () => null},
  });
  assert.match(html, /<div class="seg" role="group" aria-label="조회 기간">/);
  assert.match(html, /aria-pressed="true" class="on" data-act="wkPreset" data-v="month">이번 달<\/button>/);
  assert.match(html, /aria-pressed="false" class="" data-act="wkPreset" data-v="year">올해<\/button>/);
});

test('C7: periodFrom은 KST 기준으로 월말을 넘기지 않고 옮긴 달의 마지막 날로 맞춘다', () => {
  const src = read('work/search-board.js');
  const runAt = (iso, p) => {
    const FixedDate = class extends Date { constructor(...a) { super(...(a.length ? a : [iso])); } };
    const {periodFrom} = vm.runInNewContext(src + '\n;({periodFrom})', {Date: FixedDate, R: {kstNow}});
    return periodFrom(p);
  };
  assert.equal(runAt('2026-12-30T15:30:00Z', '1'), '20261130', 'KST 2026-12-31에서 1개월 전은 11/30');
  assert.equal(runAt('2027-03-30T03:00:00Z', '1'), '20270228', '2027-03-30에서 1개월 전은 2/28');
  assert.equal(runAt('2028-03-30T03:00:00Z', '1'), '20280229', '윤년 2028-03-30에서 1개월 전은 2/29');
  assert.equal(runAt('2028-02-29T03:00:00Z', '12'), '20270228', '윤년 2/29에서 1년 전은 2/28');
  assert.equal(runAt('2026-01-31T03:00:00Z', '1'), '20251231', '연도 경계');
  assert.equal(runAt('2026-12-31T03:00:00Z', ''), '', '전체 기간은 빈 문자열');
});

test('C6: 보고 기간을 바꾸면 눌림 표시와 켜진 모양이 함께 옮겨 간다', () => {
  const src = read('core/overlays.js'), at = src.indexOf('  function reportStatus(');
  const list = ['week', 'month'].map(v => { const x = {dataset: {v}, on: v === 'week', setAttribute(_, p) { x.pressed = p; }, classList: {toggle(_, on) { x.on = on; }}}; return x; });
  const reportStatus = vm.runInNewContext(src.slice(at, src.indexOf('  async function makeWeekly(')) + ';reportStatus', {S: {view: 'report'}, $: () => null, reportEditorSync() {}, root: {querySelector: () => null, querySelectorAll: () => list}});
  reportStatus({preset: 'month', range: {}}, '');
  assert.deepEqual(list.map(x => [x.pressed, x.on]), [['false', false], ['true', true]]);
});
