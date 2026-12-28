// v1.82 홈 하루 띠(일정 그래프): 일정 0건이어도 띠를 그리고, 줄·가용 시간·고른 칸·다른 날 보기가 동작한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as model from '../src/live/home-model.mjs';
import {buildTeamCalendar} from '../src/live/attendance-model.mjs';
import * as PM from '../src/live/policy-model.mjs';

const read = p => readFileSync(new URL('../src/live/' + p, import.meta.url), 'utf8');
const home = read('wc/work/approval-mail.js') + '\n' + read('wc/home/home-view.js') + '\n' + read('wc/home/home-rail-view.js');

function setup(events = [], extra = {}) {
  const S = {mailSearch: {seq: 0}, a: {failed: [], approval: {lists: {submitted: {docs: []}}}}, raw: {data: {schedule: {start: '20261116', end: '20261122', events, holidays: []}}, status: {}}, team: {202611: {busy: false, cal: {byDate: {}, depts: []}}}, homeRes: {day: '20261116', items: [], busy: false, partial: false}, ...extra};
  const c = {S, Date, currentKey: 'u1', fmtDays: x => String(x) + '일', ensureTeam() {}, homeResEnsure() {}, logError() {}, mineVisible: () => [], visibleActions: () => [], isMine: () => true, stateOf: x => x.state, esc: x => String(x).replace(/[&<>"]/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[ch]), STATE_NAME: {}, $: () => null,
    R: {...model, kstNow: () => ({date: '2026-11-16'}), teamHomeSummary: () => ({leave: [], trip: []})}, go: v => { S.view = v; }};
  vm.runInNewContext(home + '\nthis.acts = HOME_ACTS; this.homeRailPickDate = homeRailPickDate;', c);
  return c;
}

test('homeFreeGaps: 근무 시간 안 빈 곳(점심 제외), 지금 뒤만, 내 종일 부재면 없음', () => {
  const items = [{from: '10:00', to: '11:00'}, {from: '15:00', to: '15:30'}, {allDay: true, label: '종일 행사'}];
  assert.deepEqual(model.homeFreeGaps(items).map(g => g.from + '~' + g.to), ['09:00~10:00', '11:00~12:00', '13:00~15:00', '15:30~18:00']);
  assert.deepEqual(model.homeFreeGaps(items, {nowMin: 10 * 60 + 40}).map(g => g.from), ['11:00', '13:00', '15:30']);
  assert.deepEqual(model.homeFreeGaps([{from: '09:00', to: '09:20'}], {minMin: 30}).map(g => g.from + '~' + g.to + ' ' + g.min), ['09:20~12:00 160', '13:00~18:00 300']);
  assert.deepEqual(model.homeFreeGaps([{allDay: true, kind: 'away', label: '연차'}]), []);
  assert.deepEqual(model.homeFreeGaps([], {nowMin: 18 * 60}), []);
  assert.deepEqual(model.homeFreeGaps(undefined, {startMin: 600, endMin: 660, lunch: false}).map(g => g.min), [60]);
});

test('homeRailMinute: 띠 위 위치를 30분 단위 시각으로', () => {
  assert.equal(model.homeRailMinute(0), 480);
  assert.equal(model.homeRailMinute(50, {startMin: 480, endMin: 1140}), 810);
  assert.equal(model.homeRailMinute(100), 1110);
  assert.equal(model.homeRailMinute('x'), 480);
});

test('일정이 0건이어도 하루 띠를 그린다(v1.81의 한 줄 대신)', () => {
  const c = setup();
  const h = c.homeDashHtml(c.homeData());
  assert.match(h, /id="dayRail"/);
  assert.match(h, /data-act="homeRailAt"/, '내 일정 줄의 빈 곳을 누를 수 있다');
  assert.match(h, /조회된 그룹웨어 일정이 없습니다/);
  assert.doesNotMatch(h, /hm-today-quiet/);
  assert.match(h, /data-act="homeRailDay" data-v="1"/, '다음 날로 넘길 수 있다');
});

test('부서 사람은 띠의 줄로 보이고, 같은 내용의 부재 글 줄은 뺀다', () => {
  const c = setup();
  c.R.teamHomeSummary = () => ({leave: [{name: '가나다', label: '연차', kind: 'leave', dept: ''}], trip: [{name: '라마바', label: '관외출장', kind: 'trip', time: '13:00~17:00', dept: ''}]});
  c.R.homeAwayLine = model.homeAwayLine;
  const h = c.homeDashHtml(c.homeData());
  assert.match(h, /class="dr-lk" title="가나다">가나다</);
  assert.match(h, /data-tip="종일 가나다 연차"/);
  assert.match(h, /data-tip="13:00~17:00 라마바 출장"/);
  assert.doesNotMatch(h, /hm-away-k/);
});

test('같은 직원의 여러 부재를 한 줄에 표시하고, 직원 수와 나머지 인원을 정확히 센다', () => {
  const c = setup();
  c.R.teamHomeSummary = () => ({leave: [
    {emp: '1', name: '가나다', dept: '부서', label: '외출', time: '09:00~11:00'},
    {emp: '1', name: '가나다', dept: '부서', label: '조퇴', time: '16:00~18:00'},
    ...['2', '3', '4', '5'].map((emp, i) => ({emp, name: '직원' + i, dept: '부서', label: '연차'}))
  ], trip: []});
  const h = c.homeDashHtml(c.homeData());
  assert.equal((h.match(/title="가나다">가나다/g) || []).length, 1);
  assert.match(h, /data-tip="09:00~11:00 가나다 외출"/);
  assert.match(h, /data-tip="16:00~18:00 가나다 조퇴"/);
  assert.match(h, /title="직원3"/, '처음부터 모두 보인다'); assert.match(h, /aria-expanded="true">4명만 표시</);
  c.acts.homeRailPeople(); const few = c.homeDashHtml(c.homeData());
  assert.match(few, /외 1명 모두 보기/); assert.doesNotMatch(few, /title="직원3"/);
});

test('같은 사람의 겹친 부재와 종일 부재는 한 칸에 묶고 세부 시간을 보존한다', () => {
  const c = setup();
  c.R.teamHomeSummary = () => ({leave: [
    {emp: '1', name: '가나다', label: '외출', time: '09:00~11:00'},
    {emp: '1', name: '가나다', label: '조퇴', time: '10:00~12:00'},
    {emp: '1', name: '가나다', label: '연차'}
  ], trip: []});
  const d = c.homeData(), h = c.homeDashHtml(d);
  assert.equal((h.match(/title="가나다">가나다/g) || []).length, 1);
  assert.doesNotMatch(h, /style="height:62px"/);
  assert.match(h, /data-v="a0\.0"/);
  assert.doesNotMatch(h, /data-v="a0\.1"/);
  c.acts.homeRailSel(null, 'a0.0');
  const selected = c.homeDashHtml(d);
  for (const detail of ['외출 09:00~11:00', '조퇴 10:00~12:00', '연차 종일']) assert.ok(selected.includes(detail));
});

test('같은 시각의 중복 출장과 휴가는 한 칸이며 종류를 중복하지 않는다', () => {
  const c = setup();
  c.R.teamHomeSummary = () => ({leave: [{emp: '1', name: '가나다', label: '대체휴가', time: '09:00~18:00'}], trip: [
    {emp: '1', name: '가나다', label: '관외출장', time: '09:00~18:00'},
    {emp: '1', name: '가나다', label: '관외출장', time: '09:00~18:00'}
  ]});
  const h = c.homeDashHtml(c.homeData());
  assert.equal((h.match(/data-v="a0\.\d+"/g) || []).length, 1);
  assert.match(h, /가나다 대체휴가 · 출장/);
});

test('직원 시간표와 선택 상세는 부재·근무·혼합을 같은 이름으로 구분한다', () => {
  const c = setup();
  c.R.teamHomeSummary = () => ({leave: [
    {emp: '1', name: '가나다', label: '연차', kind: 'leave'},
    {emp: '2', name: '라마바', label: '휴일근무', kind: 'ot', time: '09:00~12:00'},
    {emp: '2', name: '라마바', label: '근무일대체', kind: 'swap', time: '14:00~16:00'},
    {emp: '3', name: '사아자', label: '휴일근무', kind: 'ot', time: '09:00~12:00'},
    {emp: '3', name: '사아자', label: '외출', kind: 'leave', time: '10:00~11:00'}
  ], trip: []});
  const d = c.homeData(), h = c.homeDashHtml(d);
  for (const [id, kind, tip] of [
    ['a0.0', '부재', '종일 가나다 연차'],
    ['a1.0', '근무', '09:00~12:00 라마바 휴일근무'],
    ['a1.1', '근무', '14:00~16:00 라마바 근무일대체'],
    ['a2.0', '부재·근무', '09:00~12:00 사아자 휴일근무 · 외출']
  ]) {
    assert.ok(h.includes(`aria-label="${kind}, ${tip}`), tip);
    c.acts.homeRailSel(null, id);
    const selected = c.homeDashHtml(d);
    assert.ok(selected.includes(`<span class="dr-pick-k">${kind}</span>`), id);
    if (id === 'a2.0') for (const detail of ['휴일근무 09:00~12:00', '외출 10:00~11:00']) assert.ok(selected.includes(detail));
  }
});

test('일정을 확인하지 못했으면 가용 시간을 만들지 않고, 확인된 0건은 기존대로 보인다', () => {
  const gapUi = h => (h.match(/data-v="g\.\d+"/g) || []).length;
  const ok = setup(), okHtml = ok.homeDashHtml(ok.homeData());
  assert.equal(gapUi(okHtml), 4, '확인된 0건에는 가용 시간이 보인다');
  const unknown = setup();
  unknown.S.raw.data.schedule = undefined;
  const uh = unknown.homeDashHtml(unknown.homeData());
  assert.equal(gapUi(uh), 0);
  assert.match(uh, /일정을 확인하지 못해 가용 시간을 계산하지 않았습니다/);
  assert.doesNotMatch(uh, /근무 시간 안에 30분 넘게 빈 곳이 없습니다|이 시간 자원 예약/);
  const day = setup();
  day.GW = {scheduleRange: () => new Promise(() => {})};
  const d = day.homeData();
  day.acts.homeRailDay(null, '-1');
  const loading = day.homeDashHtml(d);
  assert.equal(gapUi(loading), 0, '다른 날을 읽는 중에는 가용 시간이 없다');
  assert.match(loading, /불러오는 중/);
});

test('동명이인은 직원 번호가 다르면 서로 다른 줄에 표시한다', () => {
  const c = setup();
  c.R.teamHomeSummary = () => ({leave: [{emp: '1', name: '가나다', dept: '부서', label: '외출', time: '09:00~11:00'}, {emp: '2', name: '가나다', dept: '부서', label: '조퇴', time: '16:00~18:00'}], trip: []});
  assert.equal((c.homeDashHtml(c.homeData()).match(/title="가나다">가나다/g) || []).length, 2);
});

test('내 외출은 내 일정 줄에 그 시간으로 보이고, 가용 시간에서 빠진다(v1.83.2)', () => {
  const rows = [{emp: 'me', name: '나', dept: '', date: '20261116', item: '외출', mine: true, info: {time: '14:00~15:00', place: '', reason: ''}}];
  const cal = buildTeamCalendar(rows, new Date('2026-11-16T09:00:00+09:00'));
  const c = setup([], {team: {202611: {busy: false, cal}}});
  const h = c.homeDashHtml(c.homeData());
  const lane = (h.match(/<div class="dr-lane dr-lane-m">[\s\S]*?<\/div><\/div>/) || [''])[0];
  assert.match(lane, /data-tip="14:00~15:00 외출"/);
  assert.doesNotMatch(h, /data-tip="13:00~18:00 가용 시간"/);
});

test('칸·가용 시간을 고르면 자세히와 다음 동작이 붙고, 다시 누르면 닫힌다', () => {
  const c = setup([{start: '202611171000', end: '202611171100', title: '주간 회의', allDay: false}]);
  const d = c.homeData();
  c.acts.homeRailDay(null, '1');
  let h = c.homeDashHtml(d);
  assert.match(h, /class="dr-rel"[^>]*>내일</);
  assert.match(h, /data-v="g\.0" aria-pressed="false">09:00~10:00</);
  assert.match(h, /<span class="hm-tl-l">주간 회의<\/span>/, '다른 날 목록은 띠 안에서 보인다');
  assert.match(h, /자원 예약은 오늘만 보여 드립니다/);
  c.acts.homeRailSel(null, 'm.0');
  h = c.homeDashHtml(d);
  assert.match(h, /class="dr-pick"[\s\S]*그룹웨어 일정[\s\S]*주간 회의[\s\S]*10:00~11:00/);
  assert.doesNotMatch(h, /data-act="homeRailCal"/, 'v1.188: 홈의 달력에서 보기 버튼은 없앴다');
  c.acts.homeRailSel(null, 'g.1');
  h = c.homeDashHtml(d);
  assert.match(h, /11:00~12:00 비어 있음/);
  assert.match(h, /data-act="homeRailRes" data-v="20261117" data-s="11:00" data-e="12:00"/);
  c.acts.homeRailSel(null, 'g.1');
  assert.doesNotMatch(c.homeDashHtml(d), /class="dr-pick"/);
  c.acts.homeRailDay(null, '0');
  assert.match(c.homeDashHtml(d), /class="dr-rel on"[^>]*>오늘</);
});

test('읽어 둔 범위 밖(지난날·먼 날)도 넘겨 보고, 그 달 일정을 따로 읽는다. 그룹웨어 글자는 이스케이프한다', async () => {
  const c = setup([{start: '202611161000', end: '202611161100', title: '<b>회의</b>', allDay: false}]);
  const asked = [];
  c.GW = {scheduleRange: async q => { asked.push(q); return {events: [{start: '202610201400', end: '202610201500', title: '지난 회의', allDay: false}], holidays: []}; }};
  const d = c.homeData();
  c.acts.homeRailDay(null, '-1');
  let h = c.homeDashHtml(d);
  assert.match(h, /class="dr-rel"[^>]*>어제</);
  assert.doesNotMatch(h, /data-v="-1" aria-label="전날 보기" disabled/);
  assert.match(h, /불러오는 중/);
  assert.equal(JSON.stringify(asked), JSON.stringify([{from: '20261101', to: '20261130'}]));
  for (let i = 0; i < 26; i++) c.acts.homeRailDay(null, '-1');
  c.homeDashHtml(d);
  await new Promise(r => setTimeout(r, 0));
  h = c.homeDashHtml(d);
  assert.match(h, /27일 전/);
  assert.match(h, /data-tip="14:00~15:00 지난 회의"/);
  assert.doesNotMatch(h, /잔여 가용 시간|class="dr-gap/, '지난날에는 가용 시간을 보이지 않는다');
  c.homeRailPickDate('2026-11-16');
  assert.match(c.homeDashHtml(d), /class="dr-rel on"[^>]*>오늘</);
  c.acts.homeRailDay(null, '0');
  const t = c.homeDashHtml(d);
  assert.doesNotMatch(t, /<b>회의<\/b>/);
  assert.match(t, /&lt;b&gt;회의/);
});

test('움직임 조각: 마우스 시각 표시·←/→ 이동은 화면을 다시 그리지 않고, 바늘은 그린 띠의 시각 범위를 따른다', () => {
  const rail = read('wc/home/home-rail.js'), motion = read('wc/core/motion.js'), manifest = read('wc/manifest.json');
  assert.match(rail, /root\.addEventListener\('pointermove'/);
  assert.doesNotMatch(rail, /renderMain|homePartialRefresh|innerHTML/);
  assert.match(motion, /rail\.dataset\.sh/);
  assert.ok(manifest.indexOf('home/home-view.js') < manifest.indexOf('home/home-rail.js'));
});

test('일정 0건인데 띠에 근태(부재·근무) 줄이 있으면 빈 일정 문구가 근태 기준임을 밝힌다', () => {
  const none = setup(), plain = none.homeDashHtml(none.homeData());
  assert.match(plain, /조회된 그룹웨어 일정이 없습니다\. 구글 일정은 별도로 확인하세요\./, '띠에 줄이 없으면 기존 문구');
  const c = setup();
  c.R.teamHomeSummary = () => ({leave: [{emp: '2', name: '라마바', label: '휴일근무', kind: 'ot', time: '09:00~12:00'}], trip: []});
  const h = c.homeDashHtml(c.homeData());
  assert.match(h, /aria-label="근무, 09:00~12:00 라마바 휴일근무/, '띠에는 근무 줄이 보인다');
  assert.match(h, /조회된 그룹웨어 일정은 없고, 일정 막대의 부재·근무는 직원 근태 기준입니다\./);
  assert.doesNotMatch(h, /조회된 그룹웨어 일정이 없습니다/);
});

test('메뉴의 정책 동향 배지는 참고 표시(ref)이며 처리할 일의 빨간 배지(hot)를 쓰지 않는다', () => {
  const src = readFileSync(new URL('../src/live/wc/policy/policy.js', import.meta.url), 'utf8');
  const fn = src.match(/function policyNavCount\(\) \{[\s\S]*?\n  \}\n/)[0];
  const row = (id, soon) => ({id, name: '예시 ' + id, due: soon === null ? '' : '202612' + (13 + soon)}), feed = rows => ({rows});
  const mk = (soon, more = {}) => {
    const cache = {'notice:a': feed([row('x', soon)]), 'notice:b': feed([row('y', soon)]), 'mnotice:b': feed([row('z', soon)]), ...more};
    return vm.runInNewContext(fn + '\npolicyNavCount()', {S: {policy: {cache}}, polYmd8: () => '20261213', polTopicBase: () => ({label: 'a'}), polFeedCache: (k, t) => cache[k + ':' + t.label], R: PM});
  };
  for (const soon of [0, 3, 7]) assert.equal(mk(soon).cls, 'ref', `마감 ${soon}일 남음`);
  assert.equal(mk(3).n, 1, '지금 고른 주제만 센다(다른 주제의 옛 목록은 더하지 않는다)');
  assert.match(mk(3).tip, /^'a' 주제에서.* 국회 입법예고 1건/);
  assert.equal(mk(8), null);
  // 부처 입법예고와 주제 관련 공모도 합쳐 세고(번호가 같아도 따로), 받은 종류만 말한다
  const both = mk(3, {'mnotice:a': feed([row('x', 3), row('w', 3), row('v', null)])});
  assert.equal(both.n, 3); assert.match(both.tip, / 입법예고 3건/);
  const only = mk(3, {'notice:a': undefined, 'mnotice:a': feed([row('w', 3)])});
  assert.equal(only.n, 1); assert.match(only.tip, / 부처 입법예고 1건/);
  const grant = mk(3, {'grant:a': feed([{...row('g', 2), tag: '주제'}, row('h', 2)])});
  assert.equal(grant.n, 2); assert.match(grant.tip, /공모 1건/);
});
