// 홈의 훑어보기와 자원 예약 합치기: 한 시각에 걸린 것을 사실대로 말하고, 같은 예약을 두 번 보이지 않으며, 못 읽은 것을 없다고 하지 않는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as model from '../src/live/home-model.mjs';

const read = p => readFileSync(new URL('../src/live/' + p, import.meta.url), 'utf8');
const at = model.homeRailAtMin;
const span = (id, k, name, f, t, who = id) => ({id, k, who, name, f, t});

test('homeRailAtMin: 그 시각의 일정·자리 비움·자원과 빈 시간', () => {
  const sc = {spans: [span('m.0', 'm', '주간 회의', 600, 660), span('a0.0', 'a', '가나다', 0, 1440), span('a1.0', 'a', '라마바', 600, 720), span('a2.0', 'w', '사아자', 1080, 1200), span('r.0', 'r', '회의실', 540, 660)], free: [[660, 720]]};
  assert.deepEqual(at(600, sc), {time: '10:00', at: ['m.0', 'a0.0', 'a1.0', 'r.0'], text: '주간 회의 · 자리 비움 2명(가나다·라마바) · 자원 1건'});
  assert.deepEqual(at(660, sc), {time: '11:00', at: ['a0.0', 'a1.0', 'g.0'], text: '비어 있음 · 자리 비움 2명(가나다·라마바)'}, '끝 시각은 넣지 않는다');
  assert.equal(at(1100, sc).text, '내 일정 없음 · 자리 비움 1명(가나다) · 근무 1명(사아자)');
  assert.equal(at(1440, {}).time, '24:00');
});
test('homeRailAtMin: 확인하지 못한 것은 없다고 하지 않고, 동명이인은 따로 센다', () => {
  assert.equal(at(600, {sched: false, team: false}).text, '내 일정 확인 전 · 자리 비움 확인 전');
  assert.equal(at(600, {}).text, '내 일정 없음 · 자리 비움 없음');
  const five = ['a', 'b', 'c', 'd', 'e'].map((w, i) => span(w + '.0', 'a', i < 2 ? '가나다' : '직원' + i, 0, 1440, w));
  assert.match(at(600, {spans: five}).text, /자리 비움 5명\(가나다·가나다·직원2 외 2\)/);
});

function setup(homeRes, hide = []) {
  const c = {S: {mailSearch: {seq: 0}, a: {failed: [], approval: {lists: {}}}, raw: {data: {schedule: {start: '20261116', end: '20261122', events: [], holidays: []}}, status: {}}, team: {202611: {busy: false, cal: {byDate: {}, depts: []}}}, homeRes: {day: '20261116', items: [], ...homeRes}},
    Date, currentKey: 'u1', fmtDays: String, ensureTeam() {}, homeResEnsure() {}, logError() {}, mineVisible: () => [], visibleActions: () => [], isMine: () => true, stateOf: x => x.state, esc: String, STATE_NAME: {}, $: () => null, homeOff: id => hide.includes(id), allowed: () => true,
    R: {...model, kstNow: () => ({date: '2026-11-16', hh: 10, mm: 0}), dayNumber: s => Date.parse(s) / 86400000, teamHomeSummary: () => ({leave: [], trip: []})}};
  vm.runInNewContext(read('wc/work/approval-mail.js') + '\n' + read('wc/home/home-view.js') + '\n' + read('wc/home/home-rail-view.js') + '\nthis.acts = HOME_ACTS;', c);
  c.html = () => c.homeDashHtml(c.homeData());
  return c;
}
const book = (start, end, n = 1) => ({start, end, label: '패널' + n + ' 가나다 · 홍보', res: '패널' + n + '(1층)', who: '가나다', title: '홍보'});

test('자원 예약은 띠 한 곳에만 있고, 고르면 자원·사용자·목적·기간이 모두 나온다', () => {
  const c = setup({items: [book('202611010000', '202612312359')]}), h = c.html();
  assert.doesNotMatch(h, /오늘 자원 예약 \(직원 전체\)|hm-res/); assert.equal((h.match(/class="dr-bt">패널1/g) || []).length, 1);
  assert.match(h, /class="dr-w">11\/1~12\/31</, '여러 날 쓰는 것은 기간을 막대에 적는다'); assert.match(h, /data-tip="11\/1부터 ~ 12\/31까지 패널1 가나다 · 홍보"/);
  c.acts.homeRailSel(null, 'r.0');
  const pick = c.html().match(/class="dr-pick"[\s\S]*?닫기<\/button>/)[0];
  for (const [k, v] of [['자원', '패널1(1층)'], ['사용자', '가나다'], ['목적', '홍보'], ['기간', '11/1부터 ~ 12/31까지']]) assert.ok(pick.includes('<dt>' + k + '</dt><dd>' + v + '</dd>'), k);
  assert.match(pick, /자원 예약 보기/);
});
test('띠에 못 담은 예약이 있으면 [모두 보기]가 늘 보이고, 누르면 빠짐없이 펼친다', () => {
  const c = setup({items: [...[1, 2, 3, 4, 5].map(n => book('202611160900', '202611161000', n)), book('202611160600', '202611160700', 6)]});
  assert.match(c.html(), /dr-rmore must"[^>]*>자원 예약 6건 모두 보기/); assert.doesNotMatch(c.html(), /hm-tl-car/);
  c.acts.homeRailResAll(); assert.equal((c.html().match(/hm-tl-car/g) || []).length, 6);
  assert.match(setup({items: [book('202611160900', '202611161000')]}).html(), /dr-rmore" data-act/, '다 보이면 좁은 화면에서만 나온다');
});
test('읽는 중·실패·일부만 읽음을 없음으로 말하지 않는다', () => {
  assert.match(setup({busy: true, items: []}).html(), /자원 예약을 확인하는 중입니다/);
  const bad = setup({err: 'x'}).html(); assert.match(bad, /자원 예약을 조회하지 못했습니다\. <button[^>]*data-v="reserve"/); assert.doesNotMatch(bad, /자원 예약이 없|자원 예약 0건/);
  assert.match(setup({partial: true, items: [book('202611160900', '202611161000')]}).html(), /일부 자원만 조회했습니다/);
  assert.doesNotMatch(setup({items: []}).html(), /자원 예약을|자원 예약 \d/, '예약이 없으면 전처럼 아무 말도 두지 않는다');
});
test('띠를 숨기면 목록이 따로 남고, 자원 예약을 숨기면 띠에서도 빠진다', () => {
  const items = [book('202611160900', '202611161000')];
  assert.match(setup({items}, ['today']).html(), /오늘 자원 예약 \(직원 전체\)[\s\S]*패널1/);
  assert.doesNotMatch(setup({items}, ['resources']).html(), /패널1/);
});

// 화살표 키: 눈금은 10분, 달별 막대는 옆 막대. home/home-rail.js를 그대로 부른다.
function rail() {
  const c = {moved: [], S: {view: 'home'}, HOME_ACTS: {}, R: model, root: {addEventListener() {}}, wcEl: {addEventListener() {}}, $: () => null, homeRailSt: {at: null, pos: 543}, homeRailLast: {}, setTimeout};
  vm.runInNewContext(read('wc/home/home-rail.js') + '\nrailAt = m => { moved.push(m); }; this.key = homeKey;', c);
  return c;
}
test('homeKey: 눈금 훑기와 막대 사이 옮기기, 조합 키와 다른 화면에서는 듣지 않는다', () => {
  const c = rail(), el = cls => ({matches: s => s.split(',').includes(cls)}), press = (key, t, more = {}) => c.key({key, preventDefault() {}, ...more}, t);
  assert.equal(press('ArrowRight', el('.dr-scrub')), true); assert.equal(press('ArrowLeft', el('.dr-scrub')), true); press('PageUp', el('.dr-scrub'));
  assert.deepEqual(c.moved, [550, 530, 600]);
  assert.equal(press('Escape', el('.dr-scrub')), false, '훑는 중이 아니면 Esc는 원래대로');
  c.homeRailSt.at = 600; assert.equal(press('Escape', el('.dr-scrub')), true); assert.equal(c.moved.at(-1), null);
  assert.equal(press('ArrowRight', el('.dr-scrub'), {altKey: true}), false); assert.equal(press('n', el('.dr-scrub')), false);
  let hit = 0; const bars = [{...el('.hmp-b')}, {focus() { hit++; }}]; bars[0].closest = () => ({querySelectorAll: () => bars});
  assert.equal(press('ArrowRight', bars[0]), true); assert.equal(hit, 1);
  c.S.view = 'today'; assert.equal(press('ArrowRight', el('.dr-scrub')), false);
});
test('움직임은 사용자가 바꿨을 때만: 앞 값에서 새 값으로, 움직임 줄이기면 그대로', () => {
  const run = off => {
    const log = []; let w = '30%';
    const el = {animate: k => log.push(k.map(x => x.width).join('>'))}, c = setup({});
    Object.assign(c, {root: {querySelectorAll: () => [el]}, getComputedStyle: () => ({getPropertyValue: () => w}), motionOff: () => off});
    c.homeMorph('i', 'width', '--w', () => {}); c.homeMorph('i', 'width', '--w', () => { w = '70%'; });
    return log;
  };
  assert.deepEqual(run(false), ['30%>70%']); assert.deepEqual(run(true), []);
});
