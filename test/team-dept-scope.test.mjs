// 근태 일정 표시 부서 옵션(우리 부서만 · 전체 부서 · 다른 부서 선택): 순수 모델, 설정 옮기기, 달력, 홈, 비서 대화 검증.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as AM from '../src/live/attendance-model.mjs';
import * as TX from '../src/live/settings-transfer.mjs';
import * as HM from '../src/live/home-model.mjs';
import {chatIntent, chatDowName, chatParseDate} from '../src/live/chat.mjs';
import {segBar} from './lib/ui.mjs';

const read = p => readFileSync(new URL('../src/live/' + p, import.meta.url), 'utf8');
const esc = s => String(s ?? '').replace(/[&<>"]/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[ch]);

const ROWS = [
  {emp: '1', name: '김가나', dept: '전략경영실', date: '20261116', item: '연차', mine: false},
  {emp: '2', name: '이다라', dept: '경영지원팀', date: '20261116', item: '관외출장', mine: false, info: {time: '13:00~17:00', place: '시청', reason: '협의'}},
  {emp: '3', name: '박마바', dept: '청소년사업팀', date: '20261116', item: '연차', mine: false},
];

test('attTeamDeptScope·attDeptFilter·attScopeMissingPlanned: 정규화·필터·예정 권한 범위 판정', () => {
  assert.deepEqual(AM.attTeamDeptScope(undefined), {mode: 'mine', depts: []});
  assert.deepEqual(AM.attTeamDeptScope('all'), {mode: 'all', depts: []});
  assert.deepEqual(AM.attTeamDeptScope({mode: 'pick', depts: [' 청소년사업팀 ', '경영지원팀', '경영지원팀', '']}), {mode: 'pick', depts: ['경영지원팀', '청소년사업팀']});

  const avail = ['전략경영실', '경영지원팀', '청소년사업팀'];
  const fMine = AM.attDeptFilter(undefined, {myDept: '전략경영실', availableDepts: avail});
  assert.equal(fMine.match('전략경영실'), true);
  assert.equal(fMine.match('경영지원팀'), false);

  const fAll = AM.attDeptFilter({mode: 'all'}, {myDept: '전략경영실', availableDepts: avail});
  assert.equal(fAll.all, true);
  assert.equal(fAll.match('청소년사업팀'), true);

  const fPick = AM.attDeptFilter({mode: 'pick', depts: ['경영지원팀', '청소년사업팀']}, {myDept: '전략경영실', availableDepts: avail});
  assert.equal(fPick.label, '경영지원팀 외 1곳');
  assert.equal(fPick.match('전략경영실'), false);
  assert.equal(fPick.match('경영지원팀'), true);
  assert.equal(fPick.match('청소년사업팀'), true);

  const fEmpty = AM.attDeptFilter({mode: 'pick', depts: []}, {myDept: '전략경영실', availableDepts: avail});
  assert.equal(fEmpty.empty, true);
  assert.equal(fEmpty.match('전략경영실'), true);
  assert.equal(fEmpty.match('경영지원팀'), false);

  // 예정 신청이 우리 부서만 내려온 경우에만 권한 범위 안내가 켜진다.
  assert.equal(AM.attScopeMissingPlanned({mode: 'mine'}, {myDept: '전략경영실', plannedDepts: ['전략경영실'], allDepts: avail}), false);
  assert.equal(AM.attScopeMissingPlanned({mode: 'all'}, {myDept: '전략경영실', plannedDepts: ['전략경영실'], allDepts: avail}), true);
  assert.equal(AM.attScopeMissingPlanned({mode: 'pick', depts: ['경영지원팀']}, {myDept: '전략경영실', plannedDepts: ['전략경영실'], allDepts: avail}), true);
  assert.equal(AM.attScopeMissingPlanned({mode: 'all'}, {myDept: '전략경영실', plannedDepts: ['전략경영실', '경영지원팀'], allDepts: avail}), false);
});

test('settings-transfer: teamDeptScope 내보내기·가져오기·구역 초기화·오류 건너뛰기', () => {
  const settings = {teamDeptScope: {mode: 'pick', depts: ['청소년사업팀', '경영지원팀', '경영지원팀']}};
  const built = JSON.parse(TX.setxBuild(settings));
  assert.deepEqual(built.settings.teamDeptScope, {mode: 'pick', depts: ['경영지원팀', '청소년사업팀']});
  const parsed = TX.setxParse(JSON.stringify(built), {});
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.patch.teamDeptScope, {mode: 'pick', depts: ['경영지원팀', '청소년사업팀']});
  assert.ok(parsed.changed.some(c => c.key === 'teamDeptScope' && c.label === '근태 일정 표시 부서'));

  assert.deepEqual(TX.setxSectionChanged(settings, 'basic'), ['teamDeptScope']);
  assert.deepEqual(TX.setxSectionReset(settings, 'basic'), {teamDeptScope: undefined});

  const bad = TX.setxParse(JSON.stringify({kind: TX.SETX_KIND, format: 1, settings: {teamDeptScope: {mode: 'invalid'}, theme: 'dark'}}), {});
  assert.equal(bad.ok, true);
  assert.equal('teamDeptScope' in bad.patch, false);
  assert.ok(bad.skipped.includes('근태 일정 표시 부서'));
});

test('일정 달력: 부서 빠른 전환·다중 선택·설정 저장·예정 권한 안내', () => {
  const cal = AM.buildTeamCalendar(ROWS, new Date('2026-11-16T09:00:00+09:00'));
  const S = {
    view: 'calendar',
    cal: {offset: 0, day: '', opts: true},
    settings: {},
    raw: {principal: {deptName: '전략경영실'}},
    team: {202611: {busy: false, rows: ROWS, cal, plannedDepts: ['전략경영실']}},
  };
  let saved = 0;
  const ctx = {
    S, Date, HOME_ACTS: {}, esc, segBar,
    R: {...AM, kstNow: () => ({date: '2026-11-16'})},
    saveLocal: () => { saved++; return true; },
    renderMain() {}, logError() {}, allowed: () => true,
    GW: {},
  };
  vm.createContext(ctx);
  vm.runInContext(read('wc/schedule/calendar.js') + '\n' + read('wc/schedule/actions.js') + '\nthis.api = {teamEntries, teamBar, teamDeptScope, calDeptSelect, acts: HOME_ACTS};', ctx);
  const {api} = ctx;

  // 기본값: 우리 부서만
  assert.deepEqual(api.teamEntries('202611').byDate['20261116'].map(x => x.name), ['김가나']);

  // 전체 부서 전환 + 영구 저장 + 권한 제한 안내 표시
  api.acts.calDeptMode(null, 'all');
  assert.deepEqual(JSON.parse(JSON.stringify(S.settings.teamDeptScope)), {mode: 'all', depts: []});
  assert.equal(saved, 1);
  assert.deepEqual(api.teamEntries('202611').byDate['20261116'].map(x => x.name).sort(), ['김가나', '박마바', '이다라']);
  const barAll = api.teamBar(2026, 10);
  assert.match(barAll, /오늘·예정 근태 신청은 그룹웨어 조회 권한에 따라 우리 부서만 보일 수 있습니다/);

  // 드롭다운으로 특정 다른 부서 선택
  api.calDeptSelect('경영지원팀');
  assert.deepEqual(JSON.parse(JSON.stringify(S.settings.teamDeptScope)), {mode: 'pick', depts: ['경영지원팀']});
  assert.deepEqual(api.teamEntries('202611').byDate['20261116'].map(x => x.name), ['이다라']);

  // 보기 설정에서 부서 다중 선택 토글
  api.acts.calDept({dataset: {v: '청소년사업팀'}}, '청소년사업팀');
  assert.deepEqual(JSON.parse(JSON.stringify(S.settings.teamDeptScope)), {mode: 'pick', depts: ['경영지원팀', '청소년사업팀']});
  assert.deepEqual(api.teamEntries('202611').byDate['20261116'].map(x => x.name).sort(), ['박마바', '이다라']);
  const barMulti = api.teamBar(2026, 10);
  assert.match(barMulti, /경영지원팀 외 1곳/);

  // 우리 부서로 복귀 시 설정 키 정리
  api.acts.calDeptMode(null, 'mine');
  assert.equal(S.settings.teamDeptScope, undefined);
  assert.deepEqual(api.teamEntries('202611').byDate['20261116'].map(x => x.name), ['김가나']);
});

test('홈 근태 · 자원 일정: 부서 전환 컨트롤, 필터링, 부서명 표시(호버·상세·이름 툴팁)', () => {
  const cal = AM.buildTeamCalendar(ROWS, new Date('2026-11-16T09:00:00+09:00'));
  const S = {
    view: 'home',
    cal: {offset: 0, day: ''},
    settings: {},
    mailSearch: {seq: 0},
    a: {failed: [], approval: {lists: {submitted: {docs: []}}}},
    raw: {principal: {deptName: '전략경영실'}, data: {schedule: {start: '20261116', end: '20261122', events: [], holidays: []}}, status: {}},
    team: {202611: {busy: false, rows: ROWS, cal, plannedDepts: ['전략경영실', '경영지원팀', '청소년사업팀']}},
    homeRes: {day: '20261116', items: [], busy: false, partial: false},
  };
  const ctx = {
    S, Date, currentKey: 'u1', esc, segBar,
    fmtDays: x => String(x) + '일',
    homeResEnsure() {}, logError() {}, saveLocal: () => true, renderMain() {}, allowed: () => true,
    mineVisible: () => [], visibleActions: () => [], isMine: () => true, stateOf: x => x.state,
    STATE_NAME: {}, $: () => null, GW: {},
    R: {...AM, ...HM, kstNow: () => ({date: '2026-11-16', hh: 10, mm: 0}), teamHomeSummary: c => AM.teamHomeSummary(c, new Date('2026-11-16T09:00:00+09:00'))},
    go: v => { S.view = v; },
  };
  vm.createContext(ctx);
  vm.runInContext(
    read('wc/work/approval-mail.js') + '\n' +
    read('wc/home/home-view.js') + '\n' +
    read('wc/home/home-rail-view.js') + '\n' +
    read('wc/schedule/calendar.js') + '\n' +
    'this.api = {homeData, homeDashHtml, homeDeptSelect, acts: HOME_ACTS};',
    ctx,
  );
  const {api} = ctx;

  // 기본(우리 부서만): 김가나만 표시, 이름 툴팁에 부서명 안 붙음
  let h = api.homeDashHtml(api.homeData());
  assert.match(h, /id="hmDeptSel"/);
  assert.match(h, /title="김가나">김가나/);
  assert.doesNotMatch(h, /이다라|박마바/);

  // 전체 부서로 전환: 3명 모두 표시 + 툴팁·호버카드·상세에 부서명 표시
  api.acts.homeTeamScope(null, 'all');
  const dAll = api.homeData();
  h = api.homeDashHtml(dAll);
  assert.match(h, /title="이다라 · 경영지원팀">이다라/);
  assert.match(h, /<b>부서<\/b>경영지원팀/);
  assert.match(h, /박마바/);
  api.acts.homeRailSel(null, 'a1.0');
  const picked = api.homeDashHtml(dAll);
  assert.match(picked, /<dt>부서<\/dt><dd>/);

  // 드롭다운으로 특정 다른 부서 선택
  api.homeDeptSelect('청소년사업팀');
  h = api.homeDashHtml(api.homeData());
  assert.match(h, /박마바/);
  assert.doesNotMatch(h, /김가나|이다라/);
});

test('비서 대화: 부서 의도 추출과 get_staff_status 설정 연동·명시 부서·권한 안내', async () => {
  const now = new Date('2026-11-16T09:00:00+09:00');
  assert.equal(chatIntent('오늘 부서 휴가 누구야?', now).args.dept, undefined);
  assert.equal(chatIntent('오늘 전체 부서 휴가 누구야?', now).args.dept, 'all');
  assert.equal(chatIntent('오늘 경영지원팀 휴가 누구야?', now).args.dept, '경영지원팀');
  assert.equal(chatIntent('전 직원 이번 주 출장 가는 사람 있어?', now).args.dept, 'all');

  const cal = AM.buildTeamCalendar(ROWS, now);
  const tools = new Map();
  const S = {
    a: {}, raw: {principal: {deptName: '전략경영실'}}, cal: {offset: 0, day: ''}, settings: {},
    team: {202611: {busy: false, rows: ROWS, cal, plannedDepts: ['전략경영실']}},
  };
  const ctx = {
    S, Date, Map, Set, esc,
    R: {...AM, chatDowName, chatParseDate, kstNow: () => ({date: '2026-11-16'})},
    today: () => '2026-11-16',
    chatRegisterTool: t => tools.set(t.name, t),
    ensureTeam() {}, logError() {}, allowed: () => true, GW: {},
  };
  vm.createContext(ctx);
  vm.runInContext(read('wc/schedule/calendar.js') + '\n' + read('wc/chat/tools-read.js'), ctx);
  const staff = tools.get('get_staff_status');

  // 기본(우리 부서만)
  const rMine = await staff.run({date: '2026-11-16'});
  assert.match(rMine.text, /전략경영실/);
  assert.match(rMine.text, /김가나/);
  assert.doesNotMatch(rMine.text, /이다라|박마바/);

  // 명시적 전체 부서 질의 + 예정 권한 안내 포함
  const rAll = await staff.run({date: '2026-11-16', dept: 'all'});
  assert.match(rAll.text, /전체 부서/);
  assert.match(rAll.text, /김가나\(전략경영실\)/);
  assert.match(rAll.text, /이다라\(경영지원팀\)/);
  assert.match(rAll.text, /그룹웨어 조회 권한에 따라 우리 부서만 보일 수 있습니다/);

  // 명시적 특정 부서 질의
  const rDept = await staff.run({date: '2026-11-16', dept: '경영지원팀'});
  assert.match(rDept.text, /경영지원팀/);
  assert.match(rDept.text, /이다라/);
  assert.doesNotMatch(rDept.text, /김가나/);

  // 설정을 전체 부서로 바꾼 뒤 부서 없이 물으면 설정을 따름
  S.settings.teamDeptScope = {mode: 'all', depts: []};
  const rSavedAll = await staff.run({date: '2026-11-16'});
  assert.match(rSavedAll.text, /전체 부서/);
  assert.match(rSavedAll.text, /박마바\(청소년사업팀\)/);
});
