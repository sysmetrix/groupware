// 홈의 일정 줄과 하루 띠 자세히에서 그룹웨어 일정 한 건을 원래 화면으로 연다: 단추의 유무, 이스케이프, 띠의 누름과 겹치지 않음, 초점 유지
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as model from '../src/live/home-model.mjs';

const read = p => readFileSync(new URL('../src/live/' + p, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return s.slice(i, j); };
const src = ['wc/work/approval-mail.js', 'wc/home/home-view.js', 'wc/home/home-rail-view.js'].map(read).join('\n');
const esc = x => String(x ?? '').replace(/[&<>"]/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[ch]);
const url = n => `https://gw.example/#/popup?MicroModuleCode=schres&callComp=UEAP011&schSeq=${n}&schmSeq=45`;
const ev = (title, from, to, u, extra = {}) => ({title, start: from, end: to, allDay: false, url: u, ...extra});

function setup(events, {mine = [], items = []} = {}) {
  const S = {view: 'home', mailSearch: {seq: 0}, a: {failed: [], approval: {lists: {submitted: {docs: []}}}}, raw: {data: {schedule: {start: '20261116', end: '20261122', events, holidays: []}}, status: {}},
    team: {202611: {busy: false, cal: {byDate: {20261116: mine}, depts: []}}}, homeRes: {day: '20261116', items, busy: false, partial: false}};
  const c = {S, Date, currentKey: 'u1', fmtDays: String, ensureTeam() {}, homeResEnsure() {}, logError() {}, mineVisible: () => [], visibleActions: () => [], isMine: () => true, stateOf: x => x.state, esc, STATE_NAME: {}, $: () => null, root: {activeElement: null},
    R: {...model, kstNow: () => ({date: '2026-11-16', hh: 9, mm: 0}), teamHomeSummary: () => ({leave: [], trip: []})}};
  vm.runInNewContext(src + '\nthis.acts = HOME_ACTS; this.replace = homeReplaceHtml;', c);
  return c;
}
const opens = h => h.match(/<button[^>]*data-act="openUrl"[^>]*>[^<]*<\/button>/g) || [];
const rows = h => h.match(/<li class="hm-tl-[\s\S]*?<\/li>/g) || [];
/** 단추 안에 단추가 없는지 */
const nested = h => { let n = 0; for (const t of h.match(/<button\b|<\/button>/g) || []) { n += t === '</button>' ? -1 : 1; if (n > 1) return true; } return false; };

test('오늘 일정 줄: 주소가 있는 그룹웨어 일정만 누를 수 있고, 제목과 주소는 이스케이프한다', () => {
  const c = setup([ev('<b>"회의"', '202611161000', '202611161100', url(1)), ev('주소 없는 일정', '202611161300', '202611161400', ''), ev('옛 자료', '202611161500', '202611161600', undefined), ev('종일 행사', '202611160000', '202611160000', url(2), {allDay: true})],
    {mine: [{mine: true, kind: 'leave', label: '외출', time: '16:00~17:00', url: url(9)}], items: [{start: '202611161000', end: '202611161100', label: '회의실', url: url(8)}]});
  c.acts.homeRailResAll(); const h = c.homeDashHtml(c.homeData());
  assert.deepEqual(opens(h).map(b => b.match(/data-url="([^"]*)"/)[1]), [esc(url(2)), esc(url(1))], '근태·자원·주소 없는 일정에는 붙지 않는다');
  assert.match(h, /<button type="button" class="hm-tl-l hm-tl-open"[^>]*aria-label="10:00~11:00 &lt;b&gt;&quot;회의&quot; 일정, 그룹웨어에서 열기">&lt;b&gt;&quot;회의&quot;<\/button>/);
  assert.match(h, /aria-label="종일 종일 행사 일정, 그룹웨어에서 열기"/);
  assert.ok(!h.includes('<b>"회의"'));
  for (const t of ['주소 없는 일정', '옛 자료', '외출', '회의실']) assert.ok(rows(h).some(r => r.includes(`<span class="hm-tl-l">${t}</span>`)), t);
  assert.equal(nested(h), false);
});

test('다른 날 일정 줄도 같다', () => {
  const c = setup([ev('내일 회의', '202611171000', '202611171100', url(3)), ev('번호 없음', '202611171300', '202611171400', '')]);
  const d = c.homeData();
  c.acts.homeRailDay(null, '1');
  const h = c.homeDashHtml(d);
  assert.equal(opens(h).length, 1);
  assert.match(opens(h)[0], /data-title="내일 회의"/);
  assert.match(h, /<span class="hm-tl-l">번호 없음<\/span>/);
});

test('하루 띠: 칸을 누르면 지금처럼 자세히가 열리고, 여는 단추는 그 안에 그 일정 것만 있다', () => {
  const c = setup([ev('회의 가', '202611161000', '202611161100', url(1)), ev('회의 나', '202611161030', '202611161130', url(2)), ev('회의 다', '202611161400', '202611161500', '')], {mine: [{mine: true, kind: 'leave', label: '외출', time: '16:00~17:00'}], items: [{start: '202611161000', end: '202611161100', label: '회의실'}]});
  const d = c.homeData();
  const pick = id => { c.acts.homeRailSel(null, id); const h = c.homeDashHtml(d); assert.equal(nested(h), false); return cut(h, 'class="dr-pick"', '닫기</button>'); };
  assert.doesNotMatch(cut(c.homeDashHtml(d), 'class="dr-lanes"', 'class="dr-over"'), /openUrl/, '칸의 누름은 그대로 자세히 열기다');
  for (const [id, n] of [['m.0', 1], ['m.1', 2]]) { const p = pick(id); assert.equal(opens(p).length, 1); assert.ok(p.includes(`data-url="${esc(url(n))}"`)); assert.match(p, />그룹웨어에서 열기<\/button>/); }
  for (const id of ['m.2', 'm.3', 'r.0', 'g.0']) assert.equal(opens(pick(id)).length, 0, id);
});

test('누르면 달력·검색과 같은 처리기로 열고, 허용되지 않은 주소는 열지 않는다', () => {
  const opened = [], said = [];
  const c = vm.createContext({HOME_ACTS: {}, URL, location: {origin: 'https://gw.example', href: 'https://gw.example/'}, S: {pane: {}, sel: null}, closeOverlay() {}, leavePane: () => true, toast: m => said.push(m), renderPane() { opened.push(c.S.pane.url); }});
  vm.runInContext(cut(read('wc/work/detail-pane.js'), '  function paneUrlSafe(', '  // Leave the original screen') + cut(read('wc/work/actions.js'), '  HOME_ACTS.openUrl =', '\n'), c);
  const press = u => { const h = setup([ev('회의', '202611161000', '202611161100', u)]); const b = opens(h.homeDashHtml(h.homeData()))[0], at = k => (b.match(new RegExp(`data-${k}="([^"]*)"`)) || [])[1]?.replaceAll('&amp;', '&'); c.HOME_ACTS.openUrl({dataset: {url: at('url'), title: at('title')}, textContent: ''}); };
  press(url(1)); assert.deepEqual(opened, [url(1)]); assert.equal(c.S.sel.title, '회의');
  press('javascript:alert(1)'); press('https://evil.example/'); assert.equal(opened.length, 1); assert.equal(said.length, 2);
});

test('일정이 늘어 다시 그려도 초점은 보던 일정에 남는다', () => {
  const list = h => opens(h).map(b => ({tagName: 'BUTTON', dataset: {act: 'openUrl', v: (b.match(/data-v="([^"]*)"/) || [])[1]}, focus() { c.root.activeElement = this; }}));
  const c = setup([ev('회의 나', '202611161100', '202611161200', url(2))]);
  const before = c.homeDashHtml(c.homeData());
  c.S.raw.data.schedule.events.unshift(ev('회의 가', '202611161000', '202611161100', url(1)));
  let els = list(before);
  const region = {contains: e => els.includes(e), querySelectorAll: q => (q.startsWith('details') ? [] : els), set innerHTML(h) { els = list(h); }};
  c.root.activeElement = els[0];
  c.replace(region, c.homeDashHtml(c.homeData()));
  assert.equal(els.length, 2);
  assert.equal(c.root.activeElement, els[1]);
  assert.equal(c.root.activeElement.dataset.v, esc(url(2)));
});

test('모델: 주소는 있을 때만 그대로 넘긴다', () => {
  const it = [{from: '10:00', to: '11:00', label: '가', url: url(1)}, {from: '12:00', to: '13:00', label: '나', url: ''}];
  assert.deepEqual(model.homeTimelineCompact(it).rows.map(x => x.url), [url(1), undefined]);
  assert.deepEqual(model.homeDayRail(it).blocks.map(x => x.url), [url(1), undefined]);
});

test('하루 띠: 새로 고쳐 앞에 일정이 끼어도 고른 일정이 바뀌지 않고, 그 일정이 없어지면 자세히를 닫는다', () => {
  const c = setup([ev('회의 나', '202611161100', '202611161200', url(2))]);
  const events = c.S.raw.data.schedule.events, html = () => c.homeDashHtml(c.homeData());
  html(); c.acts.homeRailSel(null, 'm.0');
  const pick = () => cut(html(), 'class="dr-pick"', '닫기</button>');
  assert.ok(pick().includes(`data-url="${esc(url(2))}"`));
  events.unshift(ev('회의 가', '202611161000', '202611161100', url(1)));
  assert.ok(pick().includes(`data-url="${esc(url(2))}"`));
  events.pop();
  assert.doesNotMatch(html(), /class="dr-pick"/);
});
