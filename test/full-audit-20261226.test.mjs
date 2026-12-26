// 전체 화면 점검(2026-12-26)에서 찾은 결함이 다시 생기지 않게 막는다. 예시는 모두 지어낸 것이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as A from '../src/live/attendance-model.mjs';
import {resDefaultTimes} from '../src/live/resource-model.mjs';
import {dfKind} from '../src/live/doc-find.mjs';
import {homeAwayCount} from '../src/live/home-model.mjs';
import {weeklyReport, fmtDays} from '../src/live/briefing.mjs';

const src = p => readFileSync(new URL('../src/live/' + p, import.meta.url), 'utf8');

test('근태 판정: 연장근무(보상)은 휴가가 아니라 일한 날이고, 보상휴가·외출은 그대로 빠진다', () => {
  const r = {result: '이상근태', item: '연장근무(보상)', applied: true, come: '', leave: '2130'};
  assert.equal(A.attDayState({d8: '20261218', r, apps: [{item: '연장근무(보상)'}], today: '20261226'}).kind, 'work');
  assert.equal(A.attDayState({d8: '20261218', r, apps: [{item: '연장근무(보상)'}, {item: '보상휴가'}], today: '20261226'}).kind, 'part');
  assert.equal(A.attDayState({d8: '20261222', r: {result: '조퇴', item: '외출', applied: true}, apps: [{item: '외출'}], today: '20261226'}).kind, 'part');
});

test('자리 비움: 휴일·시간외로 일하는 사람은 따로 세고, 나와 겹친 줄은 빼거나 한 번만 센다', () => {
  const list = [{emp: '1', kind: 'swap'}, {emp: '2', kind: 'leave'}, {emp: '2', kind: 'trip'}, {emp: '3', kind: 'ot'}, {emp: '9', kind: 'leave', mine: true}, null];
  assert.deepEqual(homeAwayCount(list), {away: 1, duty: 2});
  assert.deepEqual(homeAwayCount(undefined), {away: 0, duty: 0});
  for (const f of ['wc/chat/tools-read.js', 'wc/chat/tools-more.js', 'wc/chat/ui.js', 'wc/home/home-view.js']) assert.match(src(f), /R\.homeAwayCount\(d\.away\)/, f);
});

test('자원 예약 기본 시각: 새벽에 열어도 근무 시작 시각부터, 근무 중에는 지금 뒤부터', () => {
  assert.deepEqual(resDefaultTimes({date: '20261228', now: new Date('2026-12-27T18:30:00Z')}), {start: '09:00', end: '10:00'}); // 03:30 KST
  assert.equal(resDefaultTimes({date: '20261228', now: new Date('2026-12-27T18:30:00Z'), dayStart: 600}).start, '10:00');
  assert.equal(resDefaultTimes({date: '20261228', now: new Date('2026-12-28T05:10:00Z')}).start, '14:30');
});

test('문서 구분: 재단 안에서만 결재하는 양식은 발췌에 수신자가 없어도 기안, 근거 없는 기안문은 확인 불가', () => {
  assert.equal(dfKind({form: '일반기안문', title: '예시 사업 운영물품비 지급 건의', text: ''}), 'draft');
  assert.equal(dfKind({form: '지출결의서(기안포함)(A10)', title: '예시'}), 'draft');
  assert.equal(dfKind({form: '출장신청서', title: '예시'}), 'draft');
  assert.equal(dfKind({form: '일반기안문', title: '예시 보조금 지급 건의', text: '수신자 예시시장 (경유) 제목 예시 보조금 지급 건의'}), 'send');
  assert.equal(dfKind({form: '접수문서', title: '예시 지급 건의'}), 'recv');
  assert.equal(dfKind({form: '일반기안문', title: '예시 자료 제출', text: ''}), 'unknown');
});

test('업무 실적: 상신문서함에 함께 온 접수문서는 기안·보고가 아니라 접수로 한 번만 센다', () => {
  const docs = [{title: '예시 운영계획', form: '일반기안문', statusCode: '008', docNo: '예시실-1'}, {title: '예시 자료 제출 요청', form: '접수문서', statusCode: '008', docNo: '예시실-2'}, {title: '예시 홍보 요청', form: '접수문서', statusCode: '008', docNo: '예시실-3'}];
  const t = weeklyReport({submitted: docs, receipts: [{title: '예시 홍보 요청', sendOrg: '예시시청'}], from: '20261221', to: '20261226'});
  assert.match(t, /기안·보고 1건 \(결재완료 1, 진행 0\)/);
  assert.match(t, /접수 처리 2건/);
  assert.equal(t.split('예시 홍보 요청').length - 1, 1);
  const long = '가'.repeat(140);
  assert.match(weeklyReport({submitted: [{title: long, form: '접수문서'}], receipts: [{title: long.slice(0, 100)}], from: '20261221', to: '20261226'}), /접수 처리 1건/, '접수 이력의 잘린 제목');
  assert.match(src('collector.browser.js'), /tiKeyCode === '0000000001' && \(!doc\.form \|\| doc\.form === '-'\)\) doc\.form = '접수문서'/);
});

test('남은 연차: 하루가 안 되면 0일을 붙이지 않고, 0이면 0일', () => {
  assert.equal(fmtDays(0.03125), '15분');
  assert.equal(fmtDays(0), '0일');
  assert.equal(fmtDays(1.5), '1일 4시간');
});

test('화면: 로그인 대기는 읽기에 성공하면 오류 기록에서 지우고, 보드의 끝낸 카드는 접어 둔다', () => {
  assert.match(src('wc/core/data.js'), /logError\(waiting \? '로그인 대기' : '자료 읽기'/);
  assert.match(src('wc/core/data.js'), /S\.errors\.filter\(x => !loginWait\(x\)\)/);
  assert.match(src('wc/todo/board.js'), /cs\.slice\(0, BOARD_DONE_MAX\)/);
  assert.match(src('wc/todo/actions.js'), /HOME_ACTS\.boardDoneAll/);
});

test('오늘 브리핑: 완료·숨김·미룬 일을 빼고 홈과 같은 건수를 쓴다', () => {
  const s = src('wc/settings/report-settings.js'), a = s.indexOf('  function briefData()'), b = s.indexOf('  const briefExportHtml');
  const actions = [{key: 'a', state: 'todo', area: '메일'}, {key: 'b', state: 'todo', area: '메일'}, {key: 'c', state: 'urgent', area: '결재'}, {key: 'd', state: 'wait', area: '결재'}, {key: 'e', state: 'info', scope: 'ref', area: '결재'}, {key: 'z', state: 'todo', area: '메일'}];
  const S = {a: {actions, deadlines: [{key: 'b'}, {key: 'c'}, {key: 'x'}], summary: {leaveRemaining: 1, ref: 1, mine: {total: 4, byArea: {결재: 1, 메일: 3}}}}};
  const r = vm.runInNewContext("'use strict';" + s.slice(a, b) + ';briefData()', {S, isHidden: k => k === 'b', resurfaced: () => false, isSnoozed: k => k === 'z', stateOf: x => x.state});
  assert.deepEqual(JSON.parse(JSON.stringify(r.summary)), {leaveRemaining: 1, ref: 1, mine: {total: 2, urgent: 1, todo: 1, check: 0, confirm: 0, wait: 1, byArea: {결재: 1, 메일: 1}}});
  assert.deepEqual(Array.from(r.deadlines, x => x.key), ['c', 'x'], '끝낸 일의 기한도 뺀다');
  assert.equal(S.a.actions.length, 6, '원자료는 그대로 둔다');
  assert.doesNotMatch(s, /new ResizeObserver/, '본문 높이 맞추기가 되풀이 경고를 내지 않는다');
});
