import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as R0 from '../src/live/work-hours.mjs';

const src = readFileSync(new URL('../src/live/wc/attendance/work-hours.js', import.meta.url), 'utf8');
const apps = {'20261105': [{item: '근무일대체', time: '09:00~18:00'}], '20261110': [{item: '연장근무', time: '18:00~21:00'}], '20261122': [{item: '휴일근무', time: '13:00~17:00'}]}; // 지어낸 자료
function run(view, open = {}) {
  const S = {settings: {whView: view}, raw: {principal: {name: '홍길동', deptName: '기획팀'}, data: {}}, att: {month: '202611', rows: [{date: '20261110', come: '', leave: ''}], busy: false, error: false}};
  const ctx = {S, R: {...R0, kstNow: () => ({y: 2026, m: 12, d: 2})}, esc: v => String(v ?? '').replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';'), ic: () => '<svg></svg>', WD: ['일', '월', '화', '수', '목', '금', '토'],
    appsReady: () => true, myAppInfos: d => apps[d] || [], today: () => '2026-12-02', attShiftIso: (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10), Date, Math, Object, document: {}, URL: {}, Blob: class {}, setTimeout: () => 0, HOME_ACTS: {}, tip: t => '<span class="tip">i</span>', toast() {}, copyText() {}, copyRich() {}, saveLocal() {}, renderMain() {}};
  vm.createContext(ctx);
  vm.runInContext(src + '\nthis.view = workHoursView; this.ui = whUi;', ctx);
  Object.assign(ctx.ui.open, open);
  return {html: ctx.view('202611'), ctx};
}

test('주차별 근무시간: 카드 보기와 표 보기가 같은 합계를 그린다', () => {
  const card = run('card').html, table = run('table').html;
  for (const h of [card, table]) { assert.match(h, /<section class="wh/); assert.match(h, /data-act="whView"/); assert.match(h, /167/); }
  assert.match(card, /class="wh-row"/);
  assert.match(table, /<table class="wh-tbl">/);
  assert.match(table, /<th scope="col" class="num c-normal">소정근로시간<br>\(정상근무\)<\/th>/);
  assert.match(table, /<tr class="wh-sumrow"><th scope="row" colspan="2">합계<\/th>[\s\S]*?<td class="num wh-tot">167<\/td>/);
  assert.match(table, /rowspan="5"/); // 이름 칸은 4주 + 합계 줄
  assert.match(card, /지문이 빠진 신청일 확인 필요 1건/);
  for (const h of [card, table]) assert.match(h, /근태 기록을 확인하지 못한 신청일 2일은 신청대로 셌습니다/); // 11/5·11/22는 날짜별 기록이 없다
  assert.match(card, /연장근무 18:00~21:00 \(퇴근 지문 없음\) · 3시간/); // 평일 연장은 퇴근 지문만 본다
  assert.match(card, /초과근무<\/span><b>7<\/b>/); // 11/22 휴일근무 신청(시간외)은 초과근무 칸
  assert.match(card, /휴일근무<\/span><b>8<\/b>/); // 근무일대체만 휴일근무
});

test('주를 펼치면 일별 칸이 나오고 표 보기에서는 이름 칸이 넓어진다', () => {
  const t = run('table', {'11/9~11/15': true}).html;
  assert.match(t, /<tr class="wh-dtr"><td colspan="8">/);
  assert.match(t, /rowspan="6"/);
  assert.match(t, /연장근무 3h/);
  assert.match(run('card', {'11/2~11/8': true}).html, /근무일대체/);
});

test('소정근로 칸에 줄어든 까닭(data-why)과 그 주 공휴일 이름을 보인다', () => {
  for (const view of ['card', 'table']) {
    const {ctx} = run(view, {'11/2~11/8': true});
    ctx.S.raw.data.schedule = {holidays: [{date: '20261103', title: '재단 설립 기념일'}]};
    const h = ctx.view('202611');
    assert.match(h, /<small class="wh-hol">11\/3 재단 설립 기념일<\/small>/);
    assert.match(h, /data-why="소정근로 \d+시간 = 평일 5일 × 8시간\(40시간\) − \d+시간\n[^"]*11\/3\(화\) 재단 설립 기념일\(공휴일\) −8시간/);
    assert.match(h, /<span class="wh-hn">재단 설립 기념일<\/span>/);
    assert.match(h, /<div class="wh-why-pop" role="tooltip" hidden><\/div>/);
  }
});
