import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {handlerSource} from './lib/handlers.mjs';
import * as attModel from '../src/live/attendance-model.mjs';
const source = readFileSync(new URL('../src/live/wc/attendance/attendance.js', import.meta.url), 'utf8');
const events = handlerSource();
function setup(history) {
  const S = {raw:{data:{attendance:{}, leave:{history}}}, a:{actions:[]}, att:{month:'202611',rows:[],day:''}};
  const {vAttendance} = vm.runInNewContext(source + '\n;({vAttendance})', {S, workHoursView:()=>'', workHoursToDate:()=>null, tip:()=>'', pgh:()=>'', esc:v=>String(v ?? '').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'), ic:()=>'', today:()=> '2026-11-24', R:{...attModel, kstNow:()=>({y:2026,m:11,d:24}),appInfoLine:()=>''}, fmtDays:v=>v+'일', mins:String, ymd8:v=>String(v ?? ''), myAppInfos:()=>[], WD:[]});
  return {S, render:vAttendance};
}
const item = (kind,n) => ({kind,start:'202611'+String(n).padStart(2,'0'),end:'202611'+String(n).padStart(2,'0'),days:1,title:'항목'+n,approved:true});
test('건수 비중과 선택 상태, 선택 유형 기준 최근 5건과 전체 보기가 일관된다',()=>{
  const {S,render}=setup([...Array.from({length:7},(_,i)=>item('연차',i+1)),item('반차',8)]);
  let html=render();
  assert.match(html,/연차<b>7<\/b>/); assert.doesNotMatch(html,/att-hist-cards|att-total/);
  assert.match(html,/data-v="" aria-pressed="true"/); assert.match(html,/전체 8건 중 5건 표시/);
  S.att.histKind='연차'; html=render();
  assert.match(html,/data-v="연차" aria-pressed="true"/); assert.match(html,/연차 7건 중 5건 표시 · 일수 7일/); assert.doesNotMatch(html,/>항목8</);
  assert.match(html,/전체 7건 보기/); S.att.histAll=true; html=render(); assert.match(html,/연차 7건 중 7건 표시/); assert.match(html,/최근 5건만 보기/);
  S.att.histKind='반차'; html=render(); assert.match(html,/반차 1건 중 1건 표시/); assert.doesNotMatch(html,/data-act="attHistToggle"/);
  S.att.histKind=''; assert.match(render(),/전체 8건 중 8건 표시/);
  assert.match(events,/(?:case 'attHistKind':|HOME_ACTS\.attHistKind = (?:HOME_ACTS\.\w+ = )*(?:async )?(?:\([^)]*\)|\w+) => \{?) S\.att\.histKind = v; renderMain\(\)/);
  assert.match(events,/(?:case 'attHistToggle':|HOME_ACTS\.attHistToggle = (?:HOME_ACTS\.\w+ = )*(?:async )?(?:\([^)]*\)|\w+) => \{?) S\.att\.histAll = !S\.att\.histAll; renderMain\(\)/);
});
test('자료 갱신으로 선택 유형이 없어지면 전체로 돌아가며 빠진 필드와 빈 내역을 구분한다',()=>{
  const {S,render}=setup([item('연차',1)]); S.att.histKind='연차'; S.raw.data.leave.history=[{kind:' ',days:null,title:'<x>'}];
  let html=render(); assert.match(html,/data-v="" aria-pressed="true"/); assert.match(html,/미분류/); assert.match(html,/일부 확인 불가/); assert.match(html,/&#60;x&#62;/); assert.match(html,/확인 불가/);
  S.raw.data.leave.history=[]; html=render(); assert.match(html,/올해 사용한 연차·휴가 내역이 없습니다/); assert.doesNotMatch(html,/att-hist-chips/);
  S.raw.data.leave.history=null; html=render(); assert.match(html,/연차 사용 내역을 확인하지 못했습니다/);
  S.raw.data.leave.history=[null,item('연차',1)]; assert.match(render(),/전체 1건 중 1건 표시/);
});
test('합산 일수를 두 자리로 반올림하지 않고 최근 조회 범위와 전체 건수를 밝힌다',()=>{
  const {S,render}=setup([{...item('시간휴가',1),days:0.125},{...item('시간휴가',2),days:0.03125}]);
  S.raw.data.leave.usedCount=125;
  let html=render();
  assert.match(html,/일수 0\.15625일/);
  const storage = readFileSync(new URL('../src/live/wc/core/storage.js', import.meta.url), 'utf8');
  const formatter = storage.match(/const fmtDays = v => \{[\s\S]*?\n  \};/)[0];
  const fmt = vm.runInNewContext(formatter + '\nfmtDays');
  assert.equal(fmt(0.15625), '1시간 15분');
  assert.match(html,/전체 125건 중 최근 조회된 2건 기준/);
  S.raw.data.leave.usedCount=2; html=render();
  assert.doesNotMatch(html,/최근 조회된 2건 기준/);
  assert.doesNotMatch(html,/전체 125건 중/);
  S.raw.data.leave.history=[]; html=render(); assert.match(html,/조회된 연차·휴가 내역이 없습니다/); assert.doesNotMatch(html,/올해 사용한 연차·휴가 내역이 없습니다/);
  delete S.raw.data.leave.usedCount; assert.doesNotMatch(render(),/최근 조회된 2건 기준/);
});

test('사용 내역 목록: 달별로 묶고, 자동 제목은 숨기며, 줄을 누르면 달력의 그날로 간다', () => {
  const {S, render} = setup([{kind: '외출', start: '20261207', end: '20261207', days: 0.125, title: '(12-07)외출(홍길동)', approved: true}, {kind: '연차', start: '20261130', end: '20261130', days: 1, title: '가족 행사', approved: false}]);
  const html = render();
  assert.match(html, /<ul class="ah-list" id="attHistTable"/);
  assert.match(html, /<b>12월<\/b><span>1건 · 합계 /); assert.match(html, /<b>11월<\/b>/);
  assert.match(html, /data-act="goAttendanceDay" data-v="20261207"/);
  assert.doesNotMatch(html, /\(12-07\)외출\(홍길동\)/); assert.match(html, /가족 행사/);
  assert.match(html, /ah-st wait">진행 중/); assert.match(html, /class="ah-row k-out"/);
});

test('사용 내역 내려받기: 엑셀·한글 단추가 있고, 고른 유형의 전체 내역을 같은 열로 만든다', () => {
  const {S, render} = setup([{kind: '외출', start: '20261207', end: '20261207', days: 0.125, title: '(12-07)외출(홍길동)', approved: true}, ...Array.from({length: 6}, (_, i) => item('연차', i + 1))]);
  const html = render();
  assert.match(html, /data-act="attHistFile" data-v="xlsx"/); assert.match(html, /data-act="attHistFile" data-v="hwpx"/);
  S.raw.data.leave.history = []; assert.doesNotMatch(render(), /attHistFile/);
});

test('사용 내역 ↔ 상신 문서번호: 같은 제목끼리, 같은 날 둘이면 올린 순서대로, 취소 문서는 빼고, 없으면 비운다', async () => {
  const {leaveDocNos} = await import('../src/live/attendance-model.mjs');
  const h = [{title: '(06-17)외출(홍길동)', applied: '20260617', start: '20260617', startTime: '1330'}, {title: '(06-17)외출(홍길동)', applied: '20260617', start: '20260617', startTime: '0900'}, {title: '(03-06)외출(홍길동)', applied: '20260306'}, {title: '(11-30)연차(홍길동)', applied: '20261127'}];
  const docs = [{title: '(06-17)외출(홍길동)', docNo: '기획팀-2', date: '2026-06-17 13:45:48'}, {title: '(06-17)외출(홍길동)', docNo: '기획팀-1', date: '2026-06-17 08:59:39'}, {title: '(11-30)연차(홍길동)', docNo: '기획팀-9', date: '2026-11-26 10:00:00', status: '상신취소'}, {title: '(11-30)연차(홍길동)', docNo: '기획팀-10', date: '2026-11-27 09:00:00', status: '결재완료'}]; // 지어낸 자료
  assert.deepEqual(leaveDocNos(h, docs), [{docNo: '기획팀-2', date: '20260617'}, {docNo: '기획팀-1', date: '20260617'}, null, {docNo: '기획팀-10', date: '20261127'}]);
});
