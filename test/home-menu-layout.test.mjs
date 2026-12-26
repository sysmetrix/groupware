// v1.23 메뉴 통폐합·홈 리뉴얼: 핵심 4(할 일·일정·예약·근태·연차·예산 집행) 중심 메뉴, 할 일 한 목록, 홈 '오늘 현황'과 맨 아래 비서 대화
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as home from '../src/live/home-model.mjs';
import {handlerSource, isRegistered, defaultDispatch, todoSource} from './lib/handlers.mjs';

const read = f => readFileSync(new URL('../src/live/' + f, import.meta.url), 'utf8');

test('근태 한 줄: 확인하지 못한 값은 확인 불가로 남기고, 근무일이 아니면 출퇴근을 말하지 않는다', () => {
  // v1.25: 출근 지문이 없으면 말하지 않고, 출근 뒤 지난 시간은 nowMin으로 센다(홈에서 30초마다 다시 셈)
  assert.equal(home.homeAttendanceLine({come: '08:52', leave: '', remaining: '6일', check: 0, nowMin: 14 * 60 + 2}).text, '출근 08:52 · 출근 후 5시간 10분 · 남은 연차 6일');
  assert.equal(home.homeAttendanceLine({come: '08:52', leave: '', remaining: '6일'}).live, true);
  assert.equal(home.homeAttendanceLine({come: '', leave: '', remaining: '6일', nowMin: 600}).text, '남은 연차 6일', '출근 기록 없음은 쓰지 않는다');
  assert.equal(home.homeAttendanceLine({come: '', leave: '', remaining: null, nowMin: 470, hours: '09:00~18:00'}).text, '근무 시간 09:00~18:00', 'v1.81: 출근 전에도 줄이 비지 않는다');
  assert.equal(home.homeAttendanceLine({come: '08:52', remaining: null, nowMin: 600, hours: '09:00~18:00'}).text, '출근 08:52 · 출근 후 1시간 8분');
  // v1.81 제목 한 문장과 예산 줄
  assert.equal(home.homeHeadline({overdue: 2, urgent: 3, total: 5}).text, '기한 지난 일 2건이 있습니다');
  assert.equal(home.homeHeadline({urgent: 1, total: 4}).text, '바로 처리할 일 1건이 있습니다');
  assert.equal(home.homeHeadline({personalLate: 2, total: 2}).text, '기한 지난 개인 할 일 2건이 있습니다');
  assert.equal(home.homeHeadline({total: 4, taskGaps: true}).tone, 'warn');
  assert.equal(home.homeHeadline({}).text, '지금 처리할 일이 없습니다');
  assert.equal(home.homeHeadline({total: 1, personalToday: 4}).text, '처리·확인할 일 5건이 있습니다 (그룹웨어 1 · 개인 오늘 마감 4)');
  assert.equal(home.homeHeadline({personalToday: 2}).text, '처리·확인할 일 2건이 있습니다 (개인 오늘 마감)');
  assert.equal(home.homeAttendanceLine({remaining: null, nowMin: 18 * 60 + 33, hours: '09:00~18:00'}).text, '근무 시간 09:00~18:00 (끝남)');
  assert.equal(home.homeAttendanceLine({remaining: null, nowMin: 600, hours: '09:00~18:00'}).text, '근무 시간 09:00~18:00');
  assert.equal(home.homeHeadline({loading: true}).text, '그룹웨어 자료를 읽는 중입니다');
  const cards = home.homeBudgetCards([{project: 'A', rows: [{budget: 1000000, executed: 855000}]}], 93.2);
  const deadline = {phase: 'inner', label: '회계마감 12/15(화)까지 영업일 4일(오늘 포함)'};
  const line = home.homeBudgetLine({cards, money: home.homeMoneyShort, pct: x => x + '%', deadline});
  assert.equal(line.text, '집행 85.5% · 회계마감 12/15(화)까지 영업일 4일(오늘 포함) · 잔액 15만'); assert.equal(line.tone, 'warn'); // 마감 3영업일 전부터 잔액이 남으면 주의
  assert.equal(home.homeBudgetLine({cards, money: home.homeMoneyShort, pct: x => x + '%', deadline: {phase: 'far', label: '회계마감 12/15(화)까지 영업일 80일'}}).tone, 'info');
  assert.doesNotMatch(home.homeBudgetLine({cards, money: home.homeMoneyShort}).text, /경과/);
  assert.match(home.homeBudgetLine({cards: home.homeBudgetCards([], 50)}).text, /관심 사업 없음/);
  assert.equal(home.homeBudgetLine({unknown: true}).tone, 'warn');
  assert.equal(home.homeAttendanceLine({come: '08:50', leave: '18:20', remaining: null}).text, '출근 08:50 · 퇴근 18:20 · 출근부터 9시간 30분');
  assert.equal(home.homeAttendanceLine({error: true, remaining: ''}).text, '오늘 출퇴근 기록 확인 불가 · 남은 연차 확인 불가');
  const w = home.homeAttendanceLine({workday: false, remaining: '3일', check: 2});
  assert.equal(w.text, '오늘은 근무일이 아닙니다 · 남은 연차 3일 · 확인할 근태 2건');
  assert.equal(w.tone, 'todo');
});

test('홈: 먼저 할 일 → 오늘 현황(핵심 4 줄) | 오른쪽 일정·참고, 비서 대화는 맨 아래', () => {
  const hv = read('wc/home/home-view.js') + '\n' + read('wc/home/home-rail-view.js');
  const vHome = hv.slice(hv.indexOf('function vHome()'), hv.indexOf('function homeReplaceHtml'));
  assert.ok(vHome.indexOf('hm3-grid') < vHome.indexOf('hm3-chat'), '대화는 현황·일정 묶음 뒤에 온다');
  assert.ok(vHome.indexOf('hm3-rail') < vHome.indexOf('chatView()'));
  assert.doesNotMatch(vHome, /class="desk-start"|data-act="quickDraft"/, '바로 시작 버튼 묶음은 핵심 4 줄의 주 동작으로 옮겼다');
  assert.doesNotMatch(hv, /R\.homeTiles\(/, '숫자 타일은 쓰지 않는다');
  for (const [v, act] of [['todo', 'data-act="homeOpenToday"'], ['schedule', 'data-v="reserve"'], ['leave', 'data-act="quickAtt" data-t="leave"']]) {
    assert.match(hv, new RegExp(`row\\('${v}'`), v + ' 줄');
    assert.ok(hv.includes(act), v + ' 주 동작');
  }
  // 남은 연차는 근태 줄로, 부서 참고는 할 일로 옮겨 오른쪽에서 뺐다(숫자는 한 번만)
  const dash = hv.slice(hv.indexOf('function homeDashHtml'), hv.indexOf('function homeRiskSig'));
  assert.doesNotMatch(dash, /남은 연차 합계|sig\('ref'/);
  assert.doesNotMatch(dash, /autoCardHtml|autoList/, 'v1.47: 자동화 카드는 홈에서 뺐다(관리는 설정)');
  // v1.81: 예산 합계는 다시 '오늘 현황' 넷째 줄(큰 숫자 대신 한 줄, 주 동작 '지출결의 준비'). 사업별 목록은 둘 이상일 때만 카드로.
  assert.match(hv, /row\('budget', '예산 집행'[\s\S]{0,120}data-act="openPay"/);
  assert.match(read('wc/settings/report-settings.js'), /set-auto">\$\{autoCardHtml\(\)\}/, '자동화 관리는 설정에 있다');
  assert.match(hv, /HOME_ACTS\.calReserve = /);
  assert.match(hv, /v === 'reserve'\) \{ if \(go\('resource'\) === false\)/);
});

test('할 일 한 목록: 출처 눌림 버튼(전체·그룹웨어·개인), 건수는 출처별로 따로', () => {
  const today = read('wc/home/today.js');
  assert.match(today, /\[\['all', '전체'\], \['gw', '그룹웨어'\], \['mine', '개인'\]\]/);
  assert.match(today, /function todayAllRows\(all, lvl, gaps\)/);
  assert.match(today, /개인 ToDo · 내일 이후·기한 없음/);
  assert.match(today, /if \(S\.todoSrc === 'gw' && \(S\.todayTab \|\| 'mine'\) === 'ref'\)/, '부서 참고는 그룹웨어 보기에서만');
  assert.match(todoSource(), /<div class="bar td-top">\$\{list && typeof todoSrcSeg === 'function' \? todoSrcSeg\(\) : ''\}/, '출처는 목록에서만 고른다');
  assert.match(read('wc/todo/todo-views.js'), /HOME_ACTS\.todoSrc = \(el, v\) => \{\n    if \(v === 'mine'\) \{ TD\.view = 'list'; go\('mytodo'\); return; \}/);
  for (const n of ["todoSrc","calReserve"]) assert.ok(isRegistered(n), n + ' 처리기 등록'); assert.ok(defaultDispatch());
});

test('메뉴 안 탭: 결재·메일 / 찾기 / 설정 > 구글 연동, 달력 출처는 같은 탭 안 눌림 버튼', () => {
  const v = read('wc/core/views.js');
  assert.match(v, /tab\('approval', '결재·문서유통'\)\}\$\{tab\('mail', '메일'\)\}\$\{tab\('notifications', '알림'\)\}/);
  assert.match(v, /tab\('search', '통합검색'\)\}\$\{tab\('docs', '결재문서 찾기'\)\}\$\{tab\('people', '사람·조직'\)\}/);
  assert.match(v, /p === 'settings' && allowed\('googleCalendar'\) && \(S\.view === 'gsync' \|\| .*settingsAdv\(\)/);
  assert.match(v, /tabOf\([^\n]*calSources\(\) : \['calendar', 'gcal'\], '달력'\)/);
  assert.match(v, /aria-label="달력 출처"/);
  // 결재·메일 메뉴 숫자: 결재 대기와 안 읽은 메일(조회분)을 따로 쓴다
  assert.match(v, /parts: \{ap, rec, ml\}/); // v1.106.9: 메뉴에는 합계 한 숫자, 종류별 건수는 펼침 목록과 말풍선
  assert.match(v, /subLink\('결재 대기'/);
  assert.match(v, /subLink\('메일', 'view', 'mail'/);
  assert.match(v, /lists\.myReceipt/);
  assert.match(v, /receipt\.error \? null/);
  assert.match(v, /subLink\('내 접수 대기'/);
  assert.match(v, /내 접수 대기 확인 불가/);
  assert.match(v, /data-act="toggleApprovalNav" aria-expanded=/);
  assert.match(v, /subLink\('내 상신문서', 'goApproval', 'submitted'\)/);
  assert.match(v, /subLink\('내 접수 대기', 'goApproval', 'myReceipt'/);
  assert.match(v, /subLink\('메일', 'view', 'mail'/);
  assert.match(handlerSource(), /(?:case 'toggleApprovalNav':|HOME_ACTS\.toggleApprovalNav = (?:HOME_ACTS\.\w+ = )*(?:async )?(?:\([^)]*\)|\w+) => \{?) approvalNavOpen = !approvalNavOpen; renderNav\(\)/);
  assert.match(v, /if \(v === 'approval'\) \{ S\.apTab = 'submitted'; S\.apTabPinned = false;/, '내 상신문서부터 연다(v1.126)');
});

test('일정·근태·예산 다음 단계: 달력 → 자원 예약, 근태 신청 준비, 증빙 → 지출결의 준비', () => {
  assert.match(read('wc/schedule/calendar.js'), /data-act="calReserve"[^`]*이 날 자원 예약/);
  const att = read('wc/attendance/attendance.js');
  assert.match(att, /aria-label="근태 신청 준비"/);
  for (const t of ['leave', 'trip', 'overtime']) assert.match(att, new RegExp(`\\['${t}', `));
  const card = read('wc/budget/card.js'), etax = read('wc/budget/etax.js');
  const helper = card.slice(card.indexOf('  function evidenceHead('), card.indexOf('\n', card.indexOf('  function evidenceHead(')));
  const render = new Function('pgh', 'ic', 'esc', helper + '; return evidenceHead;')((title, sub, body) => body, () => '', String);
  for (const prefix of ['cdu', 'etx']) {
    const result = render('', {rows: [{}]}, false, 'https://example.test/', prefix);
    assert.match(result, /data-act="openPay"[^>]*>지출결의 준비/);
    assert.ok(result.includes(`data-act="${prefix}Reload"`));
    assert.ok(result.includes(`data-act="${prefix}Csv"`));
  }
  assert.match(card, /evidenceHead\(sub, d, CDU\.busy, entry, 'cdu'\)/);
  assert.match(etax, /evidenceHead\(sub, d, ETX\.busy, entry, 'etx'\)/);
});
