import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {handlerSource} from './lib/handlers.mjs';
import * as attModel from '../src/live/attendance-model.mjs';

const source = readFileSync(new URL('../src/live/wc/attendance/attendance.js', import.meta.url), 'utf8');
function setup({day = '', actions = [], apps = []} = {}) {
  const S = {raw: {data: {attendance: {requestUrl: '/apply', overtime: {me: {}, apps: [], days: []}}, leave: {history: []}}}, a: {actions}, att: {month: '202612', rows: [], day}};
  const {vAttendance} = vm.runInNewContext(source + '\n;({vAttendance})', {S, workHoursView: () => '', workHoursToDate: () => null, tip: t => t, pgh: () => '', esc: v => String(v ?? ''), ic: () => '', today: () => '2026-12-09',
    R: {...attModel, kstNow: () => ({y: 2026, m: 12, d: 9}), appInfoLine: i => i?.time || '', attendanceAnomalies: () => []}, hm4: String, fmtDays: v => v + '일', mins: String, ymd8: v => String(v ?? ''),
    myAppInfos: d => (d === '20261209' ? apps : []), appInfoHtml: a => a.map(i => i.item).join(', '), WD: [], appsReady: () => true, actionRow: () => '<button data-act="markDone">완료 처리</button>'});
  return {S, render: vAttendance};
}

test('날짜를 고르지 않아도 이번 달은 오늘의 상세와 신청 준비가 한 곳에 보인다', () => {
  const {render} = setup({apps: [{item: '연장근무', time: '18:00~21:00'}]});
  const html = render();
  assert.match(html, /class="att-day-preview"[^>]*data-date="20261209"[\s\S]*연장근무[\s\S]*att-preview-foot/);
  assert.equal((html.match(/data-act="openUrl"[^>]*>그룹웨어에서 직접 신청/g) || []).length, 1);
});

test('날짜 상세에서는 휴가 신청 준비만 주 단추이고, 그룹웨어 직접 신청은 날짜를 넘기는 것처럼 말하지 않는다', () => {
  const {render} = setup({day: '20261209', apps: [{item: '연장근무', time: '18:00~21:00'}]});
  const html = render();
  const foot = html.match(/<div class="att-preview-foot">[\s\S]*?<\/div><\/div>/)?.[0] || '';
  assert.match(foot, /<button class="btn sm primary" data-act="quickAtt" data-t="leave">[^<]*휴가 신청 준비<\/button>/);
  assert.equal((foot.match(/\bprimary\b/g) || []).length, 1);
  assert.match(foot, /<button class="btn sm" data-act="openUrl"[^>]*data-title="근태신청">그룹웨어에서 직접 신청<\/button>/);
  assert.doesNotMatch(foot, /이 날짜 근태신청|data-title="근태신청 2026/);
});

test('다른 달에는 오늘을 억지로 고르지 않고 안내만 보인다', () => {
  const {S, render} = setup();
  S.att.month = '202611';
  const html = render();
  assert.match(html, /class="att-day-preview"[^>]*data-date=""[\s\S]*날짜를 선택하면/);
  assert.doesNotMatch(html, /att-preview-foot/);
});

test('지문 확인은 할 항목이 없으면 한 줄로 줄고, 있으면 목록 구역이 된다', () => {
  const {S, render} = setup();
  S.raw.data.attendance.overtime.days = [];
  let html = render();
  assert.match(html, /class="att-fp-ok" role="status" aria-label="시간외·휴일근무 지문 확인">확인할 시간외·휴일근무 지문이 없습니다/);
  assert.doesNotMatch(html, /<h2>시간외·휴일근무 지문 확인/);
  const withItem = setup({actions: [{type: 'attendance', ref: {date: '2026-12-08'}}]});
  html = withItem.render();
  assert.match(html, /<section aria-label="시간외·휴일근무 지문 확인"><h2>/);
  assert.doesNotMatch(html, /att-fp-ok/);
});

test('이 화면 바로가기는 세 구역을 가리키고 그 구역에 표시가 있다', () => {
  const {render} = setup();
  const html = render();
  for (const k of ['cal', 'hist']) {
    assert.match(html, new RegExp(`data-act="attJump" data-v="${k}"`));
    assert.match(html, new RegExp(`data-att-sec="${k}"`));
  }
  assert.match(html, /data-act="attJump" data-v="wh"/);
  assert.match(readFileSync(new URL('../src/live/wc/attendance/work-hours.js', import.meta.url), 'utf8'), /data-att-sec="wh"/);
  assert.match(handlerSource(), /attJump/);
});

test('날짜 상세 하나만 남기고 예전 아래쪽 중복 상자는 없다', () => {
  const {render} = setup({day: '20261209', apps: [{item: '연장근무', time: '18:00~21:00'}]});
  const html = render();
  assert.doesNotMatch(html, /<div class="box[^"]*">[\s\S]{0,120}근태 신청을 준비할 수/);
  assert.equal((html.match(/data-t="leave"/g) || []).length, 2); // 상단 신청 준비 + 날짜 상세
});


test('신청 준비 설명을 도움말을 열지 않아도 볼 수 있다', () => {
  const html = setup().render();
  assert.match(html, /서식 확인 후 신청완료와 결재 팝업 열기까지 진행합니다\. 최종 결재는 직접 합니다\./);
});

test('휴일에 기록이 없으면 근무 여부를 단정하지 않고 조회 결과를 설명한다', () => {
  const {S, render} = setup();
  S.a.today = {isWorkday: false};
  S.raw.data.attendance.today = {};
  const html = render();
  assert.match(html, /오늘은 근무일이 아니며, 조회된 출퇴근 기록이 없습니다\./);
  assert.doesNotMatch(html, /오늘 출퇴근 기록은 아직 없습니다/);
});
