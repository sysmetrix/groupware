// 그룹웨어 일정·자원 예약 한 건 바로 열기: 주소 모양, 빈 값, 이스케이프, 단추의 유무
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as R from '../src/live/briefing.mjs';
import {segBar} from './lib/ui.mjs';

const read = p => readFileSync(new URL('../src/live/' + p, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return s.slice(i, j); };
const esc = s => String(s ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const col = read('collector.browser.js'), cal = read('wc/schedule/calendar.js');
const O = 'https://gw.example';
const EVENT = `${O}/#/popup?MicroModuleCode=schres&callComp=UEAP011&schSeq=123&schmSeq=45`;

function collector(reply = {}) {
  const calls = [];
  const c = vm.createContext({ORIGIN: O, ROUTES: {schedule: '#/x'}, SECRET: /(password=)(\S+)/gi, str: (v, n) => String(v ?? '').slice(0, n), mask: (v, n) => String(v ?? '').slice(0, n), arr: v => (Array.isArray(v) ? v : []), num: Number, snippetAround: () => '',
    GwError: class extends Error {}, context: () => ({empSeq: '9'}), call: async p => { calls.push(p); return reply[p]; }});
  vm.runInContext(cut(col, '  const qs = o =>', '  class GwError') + cut(col, '  async function scheduleBetween(', '  async function resourceList(') + cut(col, '  async function myReservations(', '  async function resourceCheck(')
    + cut(col, '  const indexText =', '  // Foundation budget projects') + '\nthis.api = {LINKS, scheduleBetween, myReservations, normalizeSearch};', c);
  return {...c.api, calls};
}

test('일정·예약 주소는 두 번호가 모두 숫자일 때만 만든다', () => {
  const {LINKS} = collector();
  assert.equal(LINKS.event({schSeq: 123, schmSeq: '45'}), EVENT);
  assert.equal(LINKS.reservation({resSeq: '7', seqNum: 8}), `${O}/#/popup?MicroModuleCode=schres&callComp=UKAP002&resSeq=7&seqNum=8`);
  for (const bad of ['', ' ', null, undefined, 'abc', '1&x=2', '-1', '1.5', '1\n', {}, NaN]) {
    assert.equal(LINKS.event({schSeq: 123, schmSeq: bad}), '', String(bad));
    assert.equal(LINKS.event({schSeq: bad, schmSeq: 45}), '', String(bad));
    assert.equal(LINKS.reservation({resSeq: 7, seqNum: bad}), '', String(bad));
    assert.equal(LINKS.reservation({resSeq: bad, seqNum: 8}), '', String(bad));
  }
  assert.equal(LINKS.event(), ''); assert.equal(LINKS.reservation(null), '');
});

test('수집한 일정·내 예약·검색 결과에 주소가 붙고, 번호가 없으면 비어 있다. 새 조회는 없다', async () => {
  const h = collector({'/schres/sc111A02': {resultList: [{mcalSeq: 1}]}, '/schres/sc111A03': {resultList: [{schSeq: 123, schmSeq: 45, startDate: '202612250900'}, {schSeq: 124, startDate: '202612251000'}]},
    '/schres/rs121A08': {resourceSearchList: [{myResYn: 'Y', resSeq: 7, seqNum: 8}, {myResYn: 'Y', resSeq: 7}, {myResYn: 'N', createSeq: '1', resSeq: 7, seqNum: 9}]}});
  // 휴일 조회는 실패해도 된다(원래 .catch 로 넘긴다)
  assert.deepEqual(Array.from((await h.scheduleBetween({}, '20261225', '20261225')).events, e => e.url), [EVENT, '']);
  assert.deepEqual(Array.from(await h.myReservations({from: '20261201', to: '20261231'}), b => b.url), [`${O}/#/popup?MicroModuleCode=schres&callComp=UKAP002&resSeq=7&seqNum=8`, '']);
  assert.deepEqual(h.calls, ['/schres/sc111A02', '/schres/sc111A03', '/gw/APIHandler/gw114A14', '/schres/rs121A08']);
  assert.equal(h.normalizeSearch('schedule', {schSeq: 123, schmSeq: 45}, '').url, EVENT);
  assert.equal(h.normalizeSearch('schedule', {schSeq: 123}, '').url, '');
  assert.equal(h.normalizeSearch('schedule', {pkSeq: 123, schmSeq: 45}, '').url, '', '색인 번호로 일정 번호를 짐작하지 않는다');
});

function calendar(events, day = '') {
  const S = {cal: {offset: 0, day}, team: {}, a: {actions: [], deadlines: []}, raw: {data: {schedule: {url: ''}}}, pane: {}, todos: []};
  const c = vm.createContext({S, R, Date, esc, ic: () => '', pgh: () => '', segBar, WD: ['일', '월', '화', '수', '목', '금', '토'], HOME_ACTS: {}, today: () => iso, ddayText: String, fmtDays: String, isMine: () => true, stateOf: () => '',
    ymd8: d => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`, dtm12: d => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)} ${d.slice(8, 10)}:${d.slice(10, 12)}`,
    calSchedEnsure: () => ({}), calSchedKnown: () => true, calSchedBusy: () => false, calStatusHtml: () => '', calGoogleOn: () => false, calGoogleItems: () => [{date: iso, text: '구글', tag: '구글', cls: 'g', eid: 'g1'}],
    calSchedData: () => ({events, holidays: [{date: d8, title: '휴일'}]}), calEventDays: e => [`${e.start.slice(0, 4)}-${e.start.slice(4, 6)}-${e.start.slice(6, 8)}`]});
  vm.runInContext(cal + '\nensureTeam = () => {}; teamEntries = () => ({byDate: {}, depts: [], problems: []}); teamBar = () => "";\nthis.view = vCalendar;', c);
  return c.view();
}
const now = new Date(), iso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`, d8 = iso.replaceAll('-', '');
const ev = (title, url) => ({id: '1', title, url, calendar: '팀', start: d8 + '0900', end: d8 + '1000'});
const count = (s, re) => (s.match(re) || []).length;

test('날짜 상세와 다가오는 일정에서는 그 일정을 열고, 달력 칸은 예전처럼 날짜를 고른다', () => {
  const html = calendar([ev('<b>"회의"', EVENT)], d8);
  const grid = html.slice(0, html.indexOf('<aside')), detail = cut(html, '<aside', '</aside>'), agenda = html.slice(html.indexOf('다가오는 일정·기한'));
  assert.equal(count(grid, /data-act="calItem"/g), 0);
  for (const part of [detail, agenda]) {
    assert.equal(count(part, /data-act="calItem"/g), 1, '구글 일정·휴일에는 붙지 않는다');
    assert.ok(part.includes(`data-url="${esc(EVENT)}"`));
    assert.match(part, /aria-label="[^"]*&lt;b&gt;&quot;회의&quot; 일정, 그룹웨어에서 열기"/);
  }
  assert.ok(!html.includes('<b>"회의"'));
});

test('주소가 없는 일정(옛 수집기 포함)에는 여는 단추가 없다', () => {
  for (const url of ['', undefined]) { const html = calendar([ev('회의', url)], d8); assert.equal(count(html, /data-act="calItem"/g), 0); assert.doesNotMatch(html, /그룹웨어에서 열기/); }
});

test('내 예약 줄에만 [열기]가 있고 주소가 없으면 없다. 하루 시간표에는 없다', () => {
  const c = vm.createContext({currentKey: 'A', S: {view: 'resource'}, allowed: () => true, segBar, esc, ic: () => '', pgh: () => '', $: () => null, getUserKey: () => 'A', renderMain() {}, logError() {}, R: {...R, kstNow: () => ({date: '2026-11-24'})}, GW: {links: {route: () => ''}}});
  vm.runInContext(read('wc/schedule/resource.js'), c);
  const s = c.resState(), b = (title, url) => ({resSeq: '1', seqNum: '2', name: '회의실', title, start: '202611240900', end: '202611241000', status: 'CO', who: '다른 사람', url});
  s.list = [{resSeq: '1', name: '회의실'}]; s.sel = '1'; s.date = '20261124'; s.request = {owner: s.owner, date: s.date, sel: s.sel}; s.bookings = [b('남의 예약', `${O}/#/other`)];
  s.mine = [b('<i>내 예약', `${O}/#/popup?a=1&b=2`), b('주소 없음', '')];
  const html = c.vResource();
  assert.match(html, /남의 예약/); assert.ok(!html.includes('#/other'));
  assert.equal(count(html, />열기<\/button>/g), 1);
  assert.match(html, /data-act="openUrl" data-url="https:\/\/gw\.example\/#\/popup\?a=1&amp;b=2" data-title="&lt;i&gt;내 예약" aria-label="[^"]*회의실 &lt;i&gt;내 예약 예약, 그룹웨어에서 열기"/);
});

test('검색한 일정은 주소가 있으면 바로 열고, 없으면 예전처럼 내용을 보인다', () => {
  const item = (id, url) => ({type: 'schedule', id, title: '<i>회의', start: '20261225', snippet: '', url});
  const S = {search: {kw: '회의', period: '', types: ['schedule'], init: true, res: {keyword: '회의', groups: {schedule: {items: [item('1', EVENT), item('2', '')], total: 2}}}}};
  const c = vm.createContext({S, R, Date, esc, hl: esc, ic: () => '', pgh: () => '', GW: {searchLabels: {schedule: '일정'}}});
  vm.runInContext(read('wc/work/search-board.js') + '\nthis.view = vSearch;', c);
  const html = c.view();
  assert.equal(count(html, /data-act="openUrl"/g), 1); assert.ok(html.includes(`data-act="openUrl" data-url="${esc(EVENT)}" data-title="&lt;i&gt;회의"`));
  assert.equal(count(html, /data-act="selSearch"/g), 1); assert.match(html, /data-act="selSearch" data-t="schedule" data-id="2"/);
});

test('둘러보기 수집기도 일정·내 예약·검색에 같은 모양의 주소를 준다', async () => {
  const window = {};
  vm.runInNewContext(read('demo/demo-collector.browser.js'), {window, location: {origin: 'http://127.0.0.1', href: 'http://127.0.0.1/'}, performance, setTimeout, URL, URLSearchParams, Date, Math, Intl});
  const G = window.BWYFGW;
  const events = (await G.scheduleRange({from: '20000101', to: '20991231'})).events, mine = await G.myReservations({});
  assert.ok(events.length && events.every(e => e.url)); assert.ok(mine.length && mine.every(b => b.url && /^\d+$/.test(b.seqNum)));
  assert.ok((await G.search('회의', {types: ['schedule']})).groups.schedule.items.every(x => x.url));
  assert.equal(G.links.event({schSeq: 1}), ''); assert.equal(G.links.reservation({}), '');
});
