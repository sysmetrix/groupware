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

test('attTeamDeptScope·attDeptFilter·attScopeMissingPlanned·attOrgDepts: 정규화·지점 매칭·전체 조직도 병합', () => {
  assert.equal(AM.attDeptBase('부천시여성회관(지점)'), '부천시여성회관');
  assert.equal(AM.attDeptBase('부천시여성회관（지점）'), '부천시여성회관');
  assert.deepEqual(AM.attTeamDeptScope(undefined), {mode: 'mine', depts: []});
  assert.deepEqual(AM.attTeamDeptScope('all'), {mode: 'all', depts: []});
  assert.deepEqual(AM.attTeamDeptScope({mode: 'pick', depts: [' 청소년사업팀 ', '경영지원팀(지점)', '경영지원팀', '']}), {mode: 'pick', depts: ['경영지원팀', '청소년사업팀']});

  // 조직도(GW.organizationTree) 병합: 지점 중복 제거, 숨긴/비부서 노드 제외, 공식 순서 유지, 근태 기록 없는 부서도 포함
  const tree = [
    {key: 'c1', name: '부천시여성청소년재단', orgGubun: 'c'},
    {key: 'd10', name: '소사청소년센터', orgGubun: 'd'},
    {key: 'd11', name: '부천시여성회관', orgGubun: 'd'},
    {key: 'd12', name: '부천시여성회관(지점)', orgGubun: 'd'},
    {key: 'd13', name: '전략경영실', orgGubun: 'd'},
    {key: 'd14', name: '이사회', orgGubun: 'd'},
    {key: 'd15', name: '고리울청소년센터', orgGubun: 'd'},
    {key: 'd16', name: '산울림청소년센터', orgGubun: 'd'},
    {key: 'd17', name: '신규TF팀', orgGubun: 'd'},
  ];
  const merged = AM.attOrgDepts(tree, {
    myDept: '전략경영실',
    extra: ['부천시여성회관(지점)'],
    official: ['전략경영실', '부천시여성회관', '산울림청소년센터', '소사청소년센터', '고리울청소년센터'],
    hidden: ['이사회', '이사장', '전략기획부', '경영지원부'],
  });
  assert.deepEqual(merged, ['전략경영실', '부천시여성회관', '산울림청소년센터', '소사청소년센터', '고리울청소년센터', '신규TF팀']);

  const avail = ['전략경영실', '경영지원팀', '청소년사업팀', '부천시여성회관(지점)'];
  const fMine = AM.attDeptFilter(undefined, {myDept: '전략경영실', availableDepts: avail});
  assert.equal(fMine.match('전략경영실'), true);
  assert.equal(fMine.match('경영지원팀'), false);

  const fAll = AM.attDeptFilter({mode: 'all'}, {myDept: '전략경영실', availableDepts: avail});
  assert.equal(fAll.all, true);
  assert.equal(fAll.match('청소년사업팀'), true);

  const fPick = AM.attDeptFilter({mode: 'pick', depts: ['부천시여성회관', '청소년사업팀']}, {myDept: '전략경영실', availableDepts: avail});
  assert.equal(fPick.label, '부천시여성회관 외 1곳');
  assert.equal(fPick.match('전략경영실'), false);
  assert.equal(fPick.match('부천시여성회관(지점)'), true, '(지점) 접미사 근태 행도 같은 부서로 매칭된다');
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

test('일정 달력: 조직도 전체 부서 연동·팝오버 다중 선택·설정 저장·예정 권한 안내', async () => {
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
    S, Date, HOME_ACTS: {}, esc, segBar, currentKey: 'u1',
    ic: n => `<i data-ic="${n}"></i>`,
    R: {...AM, kstNow: () => ({date: '2026-11-16'})},
    saveLocal: () => { saved++; return true; },
    renderMain() {}, logError() {}, allowed: () => true, closeOverlay() {},
    GW: {
      organizationTree: async () => [
        {key: 'd1', name: '전략경영실', orgGubun: 'd'},
        {key: 'd2', name: '부천시여성회관', orgGubun: 'd'},
        {key: 'd3', name: '부천시여성회관(지점)', orgGubun: 'd'},
        {key: 'd4', name: '소사청소년센터', orgGubun: 'd'},
        {key: 'd5', name: '고리울청소년센터', orgGubun: 'd'},
      ],
    },
  };
  vm.createContext(ctx);
  vm.runInContext(read('wc/schedule/calendar.js') + '\n' + read('wc/schedule/actions.js') + '\nthis.api = {teamEntries, teamBar, teamDeptScope, teamKnownDepts, teamDeptPopHtml, ensureTeamOrg, acts: HOME_ACTS};', ctx);
  const {api} = ctx;

  // 조직도 불러오기: 근태 기록이 없는 소사·고리울청소년센터까지 모두 표시되고 (지점) 중복은 합쳐진다
  api.ensureTeamOrg();
  await new Promise(r => setImmediate(r));
  const depts = api.teamKnownDepts();
  assert.ok(depts.includes('부천시여성회관') && depts.includes('소사청소년센터') && depts.includes('고리울청소년센터'));
  assert.ok(!depts.some(d => d.includes('지점')), '(지점) 중복 부서가 따로 노출되지 않는다');

  // 기본값: 우리 부서만
  assert.deepEqual(api.teamEntries('202611').byDate['20261116'].map(x => x.name), ['김가나']);

  // 전체 부서 전환 + 영구 저장 + 권한 제한 안내 표시
  api.acts.calDeptMode(null, 'all');
  assert.deepEqual(JSON.parse(JSON.stringify(S.settings.teamDeptScope)), {mode: 'all', depts: []});
  assert.equal(saved, 1);
  assert.deepEqual(api.teamEntries('202611').byDate['20261116'].map(x => x.name).sort(), ['김가나', '박마바', '이다라']);
  const barAll = api.teamBar(2026, 10);
  assert.match(barAll, /오늘·예정 근태 신청은 그룹웨어 조회 권한에 따라 우리 부서만 보일 수 있습니다/);
  assert.doesNotMatch(barAll, /<select\b/, '구식 네이티브 select 대신 팝오버 트리거 버튼을 쓴다');
  assert.match(barAll, /data-act="teamDeptPop"/);

  // 팝오버 HTML에 전체 부서·검색·빠른 전환이 들어 있고 다중 선택 토글이 동작한다
  const pop = api.teamDeptPopHtml();
  assert.match(pop, /소사청소년센터/);
  assert.match(pop, /id="deptPopQ"/);
  api.acts.teamDeptToggle({dataset: {v: '경영지원팀'}});
  assert.deepEqual(JSON.parse(JSON.stringify(S.settings.teamDeptScope)), {mode: 'pick', depts: ['경영지원팀']});
  assert.deepEqual(api.teamEntries('202611').byDate['20261116'].map(x => x.name), ['이다라']);

  api.acts.teamDeptToggle({dataset: {v: '청소년사업팀'}});
  assert.deepEqual(JSON.parse(JSON.stringify(S.settings.teamDeptScope)), {mode: 'pick', depts: ['경영지원팀', '청소년사업팀']});
  assert.deepEqual(api.teamEntries('202611').byDate['20261116'].map(x => x.name).sort(), ['박마바', '이다라']);
  const barMulti = api.teamBar(2026, 10);
  assert.match(barMulti, /경영지원팀 외 1곳/);

  // 초기화·우리 부서 복귀 시 설정 키 정리
  api.acts.teamDeptReset();
  assert.equal(S.settings.teamDeptScope, undefined);
  assert.deepEqual(api.teamEntries('202611').byDate['20261116'].map(x => x.name), ['김가나']);
});

test('홈 근태 · 자원 일정: 깔끔한 부서 선택 버튼, 필터링, 부서명 표시(호버·상세·이름 툴팁)', () => {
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
    ic: n => `<i data-ic="${n}"></i>`,
    fmtDays: x => String(x) + '일',
    homeResEnsure() {}, logError() {}, saveLocal: () => true, renderMain() {}, allowed: () => true, closeOverlay() {},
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
    read('wc/schedule/actions.js') + '\n' +
    'this.api = {homeData, homeDashHtml, acts: HOME_ACTS};',
    ctx,
  );
  const {api} = ctx;

  // 기본(우리 부서만): 깔끔한 팝오버 버튼(네이티브 select 없음), 김가나만 표시, 이름 툴팁에 부서명 안 붙음
  let h = api.homeDashHtml(api.homeData());
  assert.match(h, /data-act="teamDeptPop"/);
  assert.doesNotMatch(h, /<select\b/);
  assert.match(h, /title="김가나">김가나/);
  assert.doesNotMatch(h, /이다라|박마바/);

  // 전체 부서로 전환: 3명 모두 표시 + 툴팁·호버카드·상세에 부서명 표시
  api.acts.teamDeptQuick(null, 'all');
  const dAll = api.homeData();
  h = api.homeDashHtml(dAll);
  assert.match(h, /title="이다라 · 경영지원팀">이다라/);
  assert.match(h, /<b>부서<\/b>경영지원팀/);
  assert.match(h, /박마바/);
  api.acts.homeRailSel(null, 'a1.0');
  const picked = api.homeDashHtml(dAll);
  assert.match(picked, /<dt>부서<\/dt><dd>/);

  // 팝오버 토글로 특정 다른 부서 선택
  api.acts.teamDeptToggle({dataset: {v: '청소년사업팀'}});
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
