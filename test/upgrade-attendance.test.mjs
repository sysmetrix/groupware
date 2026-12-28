// 근태 고도화: 2026년 새 공휴일, 시간 겹침 안내, 연말연시 휴가, 자주 쓰는 종류, 최근 방문처, 주 52시간, 작년 내역, 관용차량 예약. 이름은 모두 지어낸 것이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as att from '../src/live/attendance-model.mjs';
import * as wh from '../src/live/work-hours.mjs';
import * as res from '../src/live/resource-model.mjs';
import * as home from '../src/live/home-model.mjs';

const read = f => readFileSync(new URL('../src/live/wc/' + f, import.meta.url), 'utf8');
const cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return s.slice(i, j); };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const tick = async () => { for (let i = 0; i < 8; i++) await new Promise(r => setImmediate(r)); };
const app = o => ({empCd: 'ME', approState: '1', deleteReqYn: 'N', docdelYn: '', appTm: 0, appDy: 1, startTm: '0900', endTm: '1800', title: '', endDt: o.startDt, appDt: o.startDt, ...o});
const infosOf = apps => { const idx = att.appInfoIndex(apps); return d => idx['ME|' + d] || []; };

test('2027년 대체공휴일이 정부 달력과 같고, 노동절·제헌절은 2026년부터만 공휴일이다', () => {
  const subs = wh.workHoursKrHolidays('20270101', '20271231').filter(h => /대체/.test(h.title)).map(h => h.date);
  assert.deepEqual(subs, ['20270209', '20270503', '20270719', '20270816', '20271004', '20271011', '20271227']);
  const y = n => wh.workHoursKrHolidays(n + '0101', n + '1231').map(h => h.date);
  assert.deepEqual(y('2025'), ['20250101', '20250128', '20250129', '20250130', '20250301', '20250303', '20250505', '20250506', '20250606', '20250815', '20251003', '20251005', '20251006', '20251007', '20251008', '20251009', '20251225']);
  for (const d of ['20260501', '20260717', '20270501', '20270717']) assert.ok(y(d.slice(0, 4)).includes(d), d);
});

test('겹침: 근무제 기간은 빼고 시간이 실제로 겹칠 때만 알린다', () => {
  const of = infosOf([app({atNm: '1개월단위', startDt: '20261201', endDt: '20261231'}), app({atNm: '대체휴가', startDt: '20261231'}), app({atNm: '연장근무', startDt: '20270104', startTm: '2200', endTm: '0100', endDt: '20270105'})]);
  const f = (from, to, start, end) => att.attOverlaps({from, to, start, end, infosOf: of}).map(x => x.date + ' ' + x.item);
  assert.deepEqual(f('2026-12-30', '2026-12-30', '09:00', '18:00'), []);
  assert.deepEqual(f('2026-12-31', '2026-12-31', '18:00', '21:00'), [], '18시에 끝난 휴가와 18시 연장근무는 겹치지 않는다');
  assert.deepEqual(f('2026-12-30', '2027-01-02', '09:00', '10:00'), ['2026-12-31 대체휴가']);
  assert.deepEqual(f('2027-01-04', '2027-01-04', '18:00', ''), ['2027-01-04 연장근무']);
  assert.deepEqual(f('2027-01-05', '2027-01-05', '00:30', '02:00'), ['2027-01-05 연장근무']);
  assert.deepEqual(f('2027-01-05', '2027-01-05', '18:00', '22:30'), []);
});

test('승인된 종일 휴가 신청만 휴가로 센다: 반차·외출·조퇴·결재 중·보상 연장근무는 아니다', () => {
  const on = o => att.attFullDayLeave(infosOf([app({startDt: '20261230', ...o})])('20261230'));
  assert.equal(on({atNm: '대체휴가'}), true); assert.equal(on({atNm: '병가', startTm: '', endTm: ''}), true);
  assert.equal(on({atNm: '오전반차', endTm: '1400'}), false); assert.equal(on({atNm: '외출'}), false); assert.equal(on({atNm: '조퇴', startTm: '1600'}), false);
  assert.equal(on({atNm: '보상휴가', startTm: '1600'}), false); assert.equal(on({atNm: '연차', approState: '0'}), false);
  assert.equal(on({atNm: '연장근무(보상)'}), false); assert.equal(on({atNm: '근무일대체'}), false); assert.equal(on({atNm: '관외출장'}), false);
});

test('다음 휴가: 올해 원장에 없는 1월 휴가가 연말에 보이고, 원장과 겹치면 한 번만 나온다', () => {
  const ledger = [{start: '20261231', end: '20261231', startTime: '0900', endTime: '1800', kind: '대체휴가', days: 1, approved: true}];
  const apps = [app({atNm: '대체휴가', startDt: '20261231'}), app({atNm: '병가', startDt: '20270104'}), app({atNm: '외출', startDt: '20270105', startTm: '0900', endTm: '1000', appDy: 0, approState: '0'}), app({atNm: '외출', startDt: '20270105', startTm: '1500', endTm: '1600', appDy: 0}),
    app({atNm: '연차', startDt: '20270106', deleteReqYn: 'Y'}), app({atNm: '연차', startDt: '20270107', approState: '3'}), app({atNm: '관내출장', startDt: '20270108'}), app({atNm: '연차', startDt: '20270111', empCd: 'OTHER'}), app({atNm: '연차', startDt: '20261201'})];
  const l = att.leaveUpcoming(ledger, apps, 'ME', '2026-12-26');
  assert.deepEqual(l.map(u => [u.start, u.kind, u.days, u.approved]), [['20261231', '대체휴가', 1, true], ['20270104', '병가', 1, true], ['20270105', '외출', null, false], ['20270105', '외출', null, true]]);
  assert.equal(ledger.length, 1, '원장은 바꾸지 않는다');
  assert.deepEqual(att.leaveUpcoming(null, apps, 'ME', '2027-01-04').map(u => u.start), ['20270104', '20270105', '20270105']);
  const same = app({atNm: '연차', startDt: '20270112', appTm: 480}), cancel = {...same, appTm: -480, appDy: -1};
  assert.deepEqual(att.leaveUpcoming([], [same, cancel], 'ME', '2027-01-01'), [], '취소된 휴가');
});

test('자주 쓰는 휴가: 가장 많은 종류로 시작하되 잔여가 모자라거나 모르면 고르지 않는다', () => {
  const many = (atNm, n, o = {}) => Array.from({length: n}, (_, i) => app({atNm, startDt: '202611' + String(i + 1).padStart(2, '0'), ...o}));
  const apps = [...many('외출', 5), ...many('대체휴가', 3), ...many('연차', 1), ...many('병가', 9), ...many('연차', 9, {empCd: 'OTHER'}), ...many('연장근무', 4), ...many('연장근무(보상)', 1)];
  const f = b => att.usualAttendanceChoice(apps, 'ME', 'leave', b)?.kind;
  assert.equal(f({basic: 3, reward: 0, change: 2}), '외출');
  assert.equal(f({basic: 0.1, reward: 0, change: 2}), '대체휴가', '1시간도 남지 않은 기본연차');
  assert.equal(f({basic: 0.1, reward: 0, change: 0.5}), undefined); assert.equal(f(null), undefined);
  assert.deepEqual(att.usualAttendanceChoice(apps, 'ME', 'overtime'), {kind: '연장근무', pay: '수당'});
  assert.equal(att.usualAttendanceChoice([], 'ME', 'leave', {basic: 9}), null);
});

test('최근 방문처: 취소·반려·빈 방문처를 빼고 같은 곳은 한 번만, 최근 것부터', () => {
  const t = (startDt, place, reason, o = {}) => app({atNm: '관내출장', startDt, place, reason, ...o});
  const apps = [t('20261201', '가람시청', '업무 협의'), t('20261210', '가람시청', '업무 협의'), t('20261212', '', '회의'), t('20261214', '나래센터', '점검', {approState: '3'}), t('20261215', '다온학교', '강의', {empCd: 'OTHER'}), t('20261205', '다온학교', '강의'), t('20261203', '가람시청', '자료 전달'), t('20261101', '라온관', '행사')];
  assert.deepEqual(att.recentTrips(apps, 'ME', 3), [{place: '가람시청', reason: '업무 협의'}, {place: '다온학교', reason: '강의'}, {place: '가람시청', reason: '자료 전달'}]);
});

test('주 근무시간: 새 신청을 더한 합계, 연초 휴일이 낀 주, 읽지 못한 자료', () => {
  const holidays = wh.workHoursKrHolidays('20261201', '20270131'), base = {item: '연장근무', holidays, today: '20261226'};
  const apps = ['20270111', '20270112', '20270113'].map(d => app({atNm: '연장근무', startDt: d, startTm: '1800', endTm: '2100'})).concat(app({atNm: '연장근무', startDt: '20270114', startTm: '1800', endTm: '2000', approState: '0'}));
  assert.deepEqual(wh.workWeekWith({...base, date: '2027-01-15', time: '18:00~21:00', infosOf: infosOf(apps)}), {range: '1/11~1/17', total: 54});
  assert.deepEqual(wh.workWeekWith({...base, date: '2027-01-01', item: '휴일근무', time: '09:00~18:00', infosOf: infosOf([])}), {range: '12/28~1/3', total: 40});
  assert.equal(wh.workWeekWith({...base, date: '2027-01-15', time: '18:00~21:00', infosOf: () => null}), null);
  assert.equal(wh.workWeekWith({...base, date: '2027-01-15', time: '18:00~', infosOf: infosOf([])}), null);
});

// 신청 창: 실제 조각을 이어 돌리고 화면은 HTML 문자열로 본다
function form({apps = [], today = '2026-12-26', balances = {basic: 5, reward: 1, change: 2}, year = '2026', late = false, extra = {}} = {}) {
  const boxes = new Map(), specs = [];
  let els = [];
  const dec = s => String(s || '').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n));
  const mk = a => ({attrs: a, dataset: {}, value: dec(a.value), checked: 'checked' in a, innerHTML: '', textContent: '', on: {}, addEventListener(ev, fn) { this.on[ev] = fn; }, focus() {}, scrollIntoView() {}, fire(ev, e = {}) { this.on[ev]({target: this, ...e}); }});
  const radios = n => els.filter(e => e.attrs.name === n);
  const overlay = {dataset: {}, html: '', firstElementChild: null, querySelector(q) { const m = /^input\[name="(\w+)"\]:checked$/.exec(q); return m ? radios(m[1]).find(e => e.checked) || null : /^\.[\w-]+$/.test(q) ? els.find(e => (e.attrs.class || '').split(' ').includes(q.slice(1))) || null : boxes.get(q) || null; }, querySelectorAll(q) { const m = /^input\[name="(\w+)"\]$/.exec(q); return m ? radios(m[1]) : []; }, get innerHTML() { return this.html; },
    set innerHTML(v) { this.html = v; boxes.clear(); els = [...v.matchAll(/<(?:input|button|div)\b((?:\s+[\w-]+(?:="[^"]*")?)*)\s*>/g)].map(m => mk(Object.fromEntries([...m[1].matchAll(/([\w-]+)(?:="([^"]*)")?/g)].map(x => [x[1], x[2] ?? ''])))); for (const e of els) if (e.attrs.id) boxes.set('#' + e.attrs.id, e); }};
  const data = {apps, me: 'ME', idx: att.appInfoIndex(apps)};
  const S = {settings: {}, view: 'home', userKey: 'u1', raw: {status: {leave: {ok: true}}, data: {leave: {year, balances, breakdown: {inApproval: 0}}}}, appsC: {data: late ? null : data}};
  let arrive; const p = late ? new Promise(r => { arrive = () => { S.appsC.data = data; r(data); }; }) : Promise.resolve(data);
  const ctx = {S, esc, $: q => (q === '#overlay' ? overlay : boxes.get(q) || null), ic: () => '', fmtDays: v => v + '일', hhmm: () => '09:00', ymd8: v => v.slice(0, 4) + '-' + v.slice(4, 6) + '-' + v.slice(6), today: () => today, closeOverlay() {}, selectedAction: () => null, wait: () => new Promise(r => setImmediate(r)), setTimeout: () => 0,
    MutationObserver: class { observe() {} disconnect() {} }, LS: {get: () => '', set() {}}, dateField: (id, v) => `<input id="${id}" value="${v}">`, root: {querySelector: () => null}, toast() {}, fillAttendanceForm: async s => { specs.push(s); return {status: 'cancelled'}; }, parseKoreanDate: s => ({iso: s}), allowed: () => false, getUserKey: () => 'u1', loadApps: () => p, appsReady: () => !!S.appsC.data, appsError: () => '',
    myAppInfos: d => (S.appsC.data ? S.appsC.data.idx['ME|' + d] || [] : null), R: {...att, ...wh, ...home, kstNow: () => ({date: today})}, GW: {teamPlanned: () => p, collect: async () => { throw new Error('시험'); }, holidays: async () => []}, ...extra};
  vm.runInNewContext([cut(read('attendance/request.js'), '  const ATT_FORM', '  // 동기 또는 지연 window.open'), read('attendance/request-ui.js'), read('attendance/request-swap.js'), cut(read('attendance/work-hours.js'), '  function whRange', '  function workHoursCalc'), cut(read('attendance/work-hours.js'), '  // 시간외 신청 창', '  // 근태 화면 위쪽'), 'Object.assign(globalThis, {open: quickAttendanceApplication, attCarPaint, attIsDayOff, attNextWorkday, attDateQuickChips});'].join('\n'), ctx);
  const kind = () => (overlay.html.match(/name="att_kind" value="([^"]+)" checked/) || [])[1], date = () => (overlay.html.match(/id="att_s" value="(\d{4}-\d{2}-\d{2})/) || [])[1];
  const ui = {pick: (n, v) => { const l = radios(n), e = l.find(x => x.attrs.value === v); l.forEach(x => { x.checked = x === e; }); e.fire('change'); }, setDate: v => { const e = boxes.get('#att_s_d'); e.value = v; e.fire('change'); }, act: (attAct, d = {}) => els.find(e => /att-dlg/.test(e.attrs.class || '')).fire('click', {target: {closest: () => ({dataset: {attAct, ...d}})}}), set: (id, v) => { boxes.get('#' + id).value = v; }, time: () => ['att_s', 'att_e'].map(i => boxes.get('#' + i).value.slice(11)).join('~')};
  return {ctx, overlay, boxes, specs, ...ui, kind, date, arrive: () => arrive(), open: async (t, preset) => { ctx.open(t, preset).catch(e => { overlay.html = 'ERR ' + e.stack; }); await tick(); }};
}

test('쉬는 날: 평일 공휴일·대체공휴일도 쉬는 날이고 시간외 창은 휴일근무로, 휴가·출장은 다음 근무일로 열린다', async () => {
  const f = form({today: '2027-01-01', year: '2027'});
  assert.equal(f.ctx.attIsDayOff('2027-01-01'), true); assert.equal(f.ctx.attIsDayOff('2027-02-09'), true); assert.equal(f.ctx.attIsDayOff('2027-02-10'), false);
  assert.equal(f.ctx.attNextWorkday('2027-02-05'), '2027-02-10');
  assert.equal(f.ctx.attDateQuickChips('2027-02-05').at(-1).iso, '2027-02-10');
  await f.open('overtime', {}); assert.equal(f.kind(), '휴일근무', f.overlay.html.slice(0, 300)); assert.equal(f.date(), '2027-01-01');
  await f.open('trip', {}); assert.equal(f.date(), '2027-01-04');
  await f.open('overtime', {date: '2027-01-04'}); assert.equal(f.kind(), '연장근무');
});

test('휴가 창: 자주 쓴 종류로 시작하고 표시를 붙이며, 말한 종류와 다른 해의 잔여에는 적용하지 않는다', async () => {
  const f = form({apps: [app({atNm: '외출', startDt: '20261201'}), app({atNm: '외출', startDt: '20261202'}), app({atNm: '연차', startDt: '20261203'})]});
  await f.open('leave', {date: '2026-12-28'}); assert.equal(f.kind(), '외출', f.overlay.html.slice(0, 300)); assert.match(f.overlay.html, /최근 신청 기준/);
  await f.open('leave', {date: '2026-12-28', kind: '연차'}); assert.equal(f.kind(), '연차'); assert.doesNotMatch(f.overlay.html, /최근 신청 기준/);
  await f.open('leave', {date: '2027-01-04'}); assert.equal(f.kind(), '연차', '올해 원장으로 내년 잔여를 판단하지 않는다');
});

test('신청 자료가 늦게 와도 같은 창의 겹침 안내와 최근 방문처가 채워진다', async () => {
  const f = form({late: true, apps: [app({atNm: '대체휴가', startDt: '20261231'}), app({atNm: '관내출장', startDt: '20261201', place: '가람<시청>', reason: '업무 협의'})]});
  await f.open('trip', {date: '2026-12-31'});
  assert.match(f.overlay.html, /이미 낸 신청을 확인하는 중입니다\./); assert.doesNotMatch(f.overlay.html, /겹치는 신청/);
  f.arrive(); await tick();
  assert.match(f.boxes.get('#att_note_box').innerHTML, /시간이 겹치는 신청이 있습니다: 12\/31 대체휴가 09:00~18:00\./);
  assert.match(f.boxes.get('#att_recent').innerHTML, /data-place="가람&#60;시청&#62;" data-reason="업무 협의"/);
});

test('시간외 창: 주 52시간을 넘을 때만 한 줄 나온다', async () => {
  const apps = ['20270111', '20270112', '20270113', '20270114'].map(d => app({atNm: '연장근무', startDt: d, startTm: '1800', endTm: d === '20270114' ? '2000' : '2100'}));
  const f = form({apps});
  await f.open('overtime', {date: '2027-01-15', time: '18:00~21:00'});
  assert.match(f.overlay.html, /이 신청을 더하면 1\/11~1\/17 근무시간이 54시간입니다\(주 52시간 초과\)\./); assert.doesNotMatch(f.overlay.html, /위반/);
  await f.open('overtime', {date: '2027-01-15', time: '18:00~19:00'}); assert.match(f.overlay.html, /att_note/); assert.doesNotMatch(f.overlay.html, /52시간/);
});

test('시간외 창에서 날짜를 바꾸면 비서가 고른 종류와 기본 시간이 따라가고, 직접 맞춘 시간은 그대로다', async () => {
  const f = form(); await f.open('overtime', {date: '2026-12-31', reason: '행사 준비'});
  assert.equal(f.kind(), '연장근무');
  f.setDate('2027-01-01'); assert.equal(f.kind(), '휴일근무'); assert.equal(f.time(), '09:00~18:00'); assert.doesNotMatch(f.overlay.html, /맞는지 확인하세요/);
  f.act('quickDate', {v: '2027-01-04'}); assert.equal(f.kind(), '연장근무'); assert.equal(f.time(), '18:00~21:00');
  f.act('timePreset', {i: '0'}); f.act('quickDate', {v: '2027-01-02'}); assert.equal(f.kind(), '휴일근무'); assert.equal(f.time(), '18:00~19:00');
  f.pick('att_binder', '근무상황부(전략기획부)'); f.boxes.get('#askOk').fire('click'); await tick();
  assert.deepEqual([f.specs[0].kind, f.specs[0].from], ['휴일근무', '2027-01-02'], '신청서에도 바뀐 종류가 들어간다');
});

test('사용자가 고른 시간외 종류는 날짜를 바꿔도 두고, 날짜와 맞지 않으면 알린다', async () => {
  const f = form(); await f.open('overtime', {date: '2026-12-31'});
  f.pick('att_kind', '조기근무'); f.pick('att_kind', '연장근무'); f.setDate('2027-01-01');
  assert.equal(f.kind(), '연장근무'); assert.match(f.overlay.html, /1\/1은 휴일입니다\. 휴일근무가 맞는지 확인하세요\./);
  f.pick('att_kind', '휴일근무'); assert.doesNotMatch(f.overlay.html, /맞는지 확인하세요/);
  f.act('quickDate', {v: '2027-01-04'}); assert.equal(f.kind(), '휴일근무'); assert.match(f.overlay.html, /1\/4은 평일입니다\. 연장근무가 맞는지 확인하세요\./);
});

test('휴가 창: 잔여를 모르는 해로 옮겨도 보고 있던 종류를 말없이 연차로 바꾸지 않는다', async () => {
  const apps = [app({atNm: '외출', startDt: '20261201'})], f = form({apps});
  await f.open('leave', {date: '2026-12-28'}); assert.equal(f.kind(), '외출'); f.setDate('2027-01-04'); assert.equal(f.kind(), '외출');
  const g = form({apps}); await g.open('leave', {date: '2026-12-28'}); g.pick('att_kind', '조퇴'); g.setDate('2027-01-04'); assert.equal(g.kind(), '조퇴');
});

test('신청 유형을 바꾸면 앞 유형에서 맞춘 시간 대신 새 종류의 기본 시간을 쓴다', async () => {
  const f = form({apps: [app({atNm: '보상휴가', startDt: '20261201', endTm: '1000'})]});
  await f.open('trip', {date: '2026-12-28'}); f.act('timePreset', {i: '0'}); assert.equal(f.time(), '09:00~18:00');
  f.pick('att_type', 'leave'); assert.equal(f.kind(), '보상휴가'); assert.equal(f.time(), '09:00~10:00');
  f.act('timePreset', {i: '2'}); f.pick('att_type', 'overtime'); assert.equal(f.time(), '18:00~21:00');
});

test('최근 방문처를 누르면 빈칸만 채우고 날짜·시간은 그대로다', async () => {
  const f = form(); await f.open('trip', {date: '2026-12-28', visit: '직접 적은 곳'});
  f.act('recentTrip', {place: '가람시청', reason: '업무 협의'});
  assert.equal(f.boxes.get('#att_visit').value, '직접 적은 곳'); assert.equal(f.boxes.get('#att_purpose').value, '업무 협의'); assert.equal(f.date(), '2026-12-28'); assert.equal(f.time(), '09:00~18:00');
});

test('시각이 비어 있는 신청: 반차는 정해진 시간으로 보고, 알 수 없는 것은 겹친다고 하지 않는다', async () => {
  const none = {startDt: '20261230', startTm: '0000', endTm: '0000'}, at = (atNm, start, end) => att.attOverlaps({from: '2026-12-30', start, end, infosOf: infosOf([app({atNm, ...none})])}).map(x => [x.item, !!x.unknown]);
  assert.deepEqual(at('오전반차', '15:00', '16:00'), []); assert.deepEqual(at('오전반차', '13:00', '15:00'), [['오전반차', false]]);
  assert.deepEqual(at('오후반차(보상)', '09:00', '14:00'), []); assert.deepEqual(at('오후반차(보상)', '15:00', '16:00'), [['오후반차(보상)', false]]);
  assert.deepEqual(at('연차', '15:00', '16:00'), [['연차', false]]); assert.deepEqual(at('외출', '15:00', '16:00'), [['외출', true]]);
  assert.equal(att.attFullDayLeave(infosOf([app({atNm: '보상휴가', ...none})])('20261230')), false);
  const f = form({apps: [app({atNm: '외출', ...none})]}); await f.open('trip', {date: '2026-12-30'});
  assert.match(f.overlay.html, /시각을 알 수 없는 신청이 있어 겹치는지 확인하세요: 12\/30 외출\./); assert.doesNotMatch(f.overlay.html, /시간이 겹치는 신청/);
  assert.equal(att.attOverlaps({from: '2027-01-04', to: '2027-01-18', start: '09:00', end: '18:00', infosOf: infosOf([app({atNm: '연차', startDt: '20270118'})])}).length, 1, '15일째');
});

const car = {resSeq: '1', name: '관용차량', useYn: 'Y'};
function cars(bookings, list = [car]) {
  return vm.runInNewContext(read('schedule/resource.js') + '\n;resCarSlots', {S: {userKey: 'u1'}, getUserKey: () => 'u1', allowed: () => true, R: res, GW: {resourceList: async () => list, resourceBookings: async () => { if (bookings instanceof Error) throw bookings; return bookings; }}, HOME_ACTS: {}, root: {}, $: () => null});
}
test('관용차량: 겹치는 예약과 가용 시간을 가르고, 읽지 못하면 비었다고 하지 않는다', async () => {
  const b = {resSeq: '1', start: '202701121000', end: '202701121200', title: '점검'};
  const at = await cars([b])(['20270112']);
  assert.deepEqual({...at('11:00', '13:00')}, {date: '20270112', start: '10:00', end: '12:00'}); assert.equal(at('12:00', '13:00'), null);
  assert.equal((await cars([b], [car, {...car, resSeq: '2', name: '업무용 승합차'}])(['20270112']))('10:00', '11:00'), null, '다른 차가 비어 있다');
  await assert.rejects(cars(new Error('조회 실패'))(['20270112'])); await assert.rejects(cars([{...b, end: '이상'}])(['20270112'])); await assert.rejects(cars([], [])(['20270112']));

  const box = {textContent: ''}, st = {transport: '관용차량', s: '2027-01-12T09:00', e: '2027-01-12T18:00'};
  const show = async fn => { const f = form({extra: {resCarSlots: fn}}), ui = {}; f.boxes.set('#att_car', box); f.ctx.attCarPaint(st, ui, () => true); const first = box.textContent; await tick(); return [first, box.textContent]; };
  assert.deepEqual(await show(async () => at), ['관용차량 예약을 확인하는 중입니다.', '관용차량 10:00~12:00 예약 있음 · 조회 시점 기준']);
  assert.equal((await show(async () => () => null))[1], '이 시간 비어 있음 · 조회 시점 기준');
  assert.equal((await show(async () => { throw new Error('실패'); }))[1], '관용차량 예약을 확인하지 못했습니다.');
  // 15일 출장: 마지막 날 예약까지 본다. 너무 긴 기간은 확인하지 않았다고 말한다.
  let asked = []; const lastDay = cars([{...b, start: '202701261000', end: '202701261200'}]); st.e = '2027-01-26T18:00';
  assert.equal((await show(async days => { asked = days; return lastDay(days); }))[1], '관용차량 1.26(화) 10:00~12:00 예약 있음 · 조회 시점 기준'); assert.equal(asked.length, 15);
  asked = null; st.e = '2027-12-26T18:00'; assert.match((await show(async days => { asked = days; return () => null; }))[1], /확인하지 않았습니다/); assert.equal(asked, null);
});

// 근태 화면
function view({today = '2027-01-15', collect, apps = null} = {}) {
  const history = [{kind: '연차', start: '20270108', end: '20270108', days: 1, title: '올해 것', approved: true}], calls = [];
  const S = {view: 'attendance', userKey: 'u1', raw: {collectedAt: today + 'T00:00:00Z', principal: {name: '홍길동'}, data: {attendance: {}, leave: {year: today.slice(0, 4), history, granted: 15, used: 1, remaining: 14, upcoming: []}}}, a: {actions: []}, att: {month: today.slice(0, 7).replace('-', ''), rows: [], day: '', lvOpen: true}, appsC: apps && {data: {apps, me: 'ME'}}};
  const [y, m, d] = today.split('-').map(Number), of = infosOf(apps || []);
  const ctx = {S, esc, workHoursView: () => '', workHoursToDate: () => null, tip: () => '', pgh: () => '', ic: () => '', today: () => today, hhmm: () => '09:00', mins: String, WD: [], fmtDays: v => v + '일', ymd8: v => String(v || '').replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3'), myAppInfos: of, getUserKey: () => 'u1', root: {querySelector: () => null}, renderMain: () => {}, HOME_ACTS: {}, toast: t => calls.push(t),
    whHolidays: mm => wh.workHoursKrHolidays(mm + '01', mm + '31'), R: {...att, ...home, kstNow: () => ({y, m, d, hh: 9, mm: 0, date: today}), docExportXlsx: t => { calls.push(t); return ''; }}, Blob: class {}, GW: {collect: async o => { calls.push(o); return collect(o); }, submittedRange: async o => { calls.push(o); return {docs: []}; }, saveBlob: (_b, n) => calls.push(n)}};
  vm.runInNewContext(read('attendance/attendance.js') + cut(read('attendance/request-ui.js'), '  function attLeaveOwner', '  function attLeavePreviewHtml') + read('attendance/actions.js') + '\n;Object.assign(globalThis, {vAttendance, attDayJudge});', ctx);
  return {S, ctx, calls, html: () => ctx.vAttendance()};
}
const last = {status: {leave: {ok: true}}, principal: {empSeq: 'u1'}, collectedAt: '2027-01-15T00:00:00Z', data: {leave: {year: '2026', granted: 15, used: 13, remaining: 2, upcoming: [], history: [{kind: '대체휴가', start: '20261230', end: '20261230', days: 1, title: '작년 것', approved: true}]}}};

test('작년 내역: 1~3월에만 전환이 보이고, 화면·파일 이름·내용이 고른 해를 따르며 홈 자료는 그대로다', async () => {
  const v = view({collect: () => last}), raw = JSON.stringify(v.S.raw);
  assert.match(v.html(), /data-act="attLvYear">2026년 보기/); assert.match(v.html(), /올해 것/);
  v.ctx.HOME_ACTS.attLvYear(); await tick();
  assert.equal(JSON.stringify(v.calls[0]), '{"modules":["leave"],"leaveYear":"2026"}');
  const h = v.html(); assert.match(h, /올해 보기/); assert.match(h, /2026년 연차·휴가 사용 내역/); assert.match(h, /작년 것/); assert.doesNotMatch(h, /올해 것/); assert.match(h, /2027년 연차<\/span>/, '맨 위 줄은 올해 잔여 그대로');
  await v.ctx.HOME_ACTS.attHistFile({innerHTML: ''}, 'xlsx');
  assert.equal(v.calls.find(c => c?.from)?.from, '20260101'); assert.equal(v.calls.find(c => c?.rows).title, '2026년 연차·휴가 사용 내역 (홍길동)'); assert.ok(v.calls.includes('2026_연차휴가_사용내역_홍길동.xlsx'));
  assert.equal(JSON.stringify(v.S.raw), raw);
  v.ctx.HOME_ACTS.attLvYear(); await tick(); assert.match(v.html(), /올해 것/);
  assert.doesNotMatch(view({today: '2027-04-01'}).html(), /attLvYear/);
});

test('작년 내역을 조회하지 못하면 그렇게 알리고 올해 내역을 남긴다. 다른 사람·다른 해 응답도 쓰지 않는다', async () => {
  for (const collect of [() => { throw new Error('실패'); }, () => ({...last, principal: {empSeq: 'u2'}}), () => ({...last, data: {leave: {...last.data.leave, year: '2027'}}}), () => ({...last, data: {leave: {...last.data.leave, history: null}}})]) {
    const v = view({collect}); v.ctx.HOME_ACTS.attLvYear(); await tick();
    assert.match(v.html(), /2026년 내역을 조회하지 못했습니다\./); assert.match(v.html(), /올해 것/); assert.doesNotMatch(v.html(), /작년 것/);
  }
});

test('해가 바뀌어도 지난 12월의 승인된 종일 휴가는 휴가로, 반차와 결재 중은 휴가로 세지 않는다', () => {
  const v = view({apps: [app({atNm: '대체휴가', startDt: '20261230'}), app({atNm: '오후반차', startDt: '20261229', startTm: '1400'}), app({atNm: '연차', startDt: '20261228', approState: '0'})]});
  const judge = v.ctx.attDayJudge('202612', new Map());
  assert.equal(judge('20261230', {result: '휴가'}).kind, 'leave'); assert.notEqual(judge('20261229', {result: '정상'}).kind, 'leave'); assert.notEqual(judge('20261228', {result: '정상'}).kind, 'leave');
});

test('연말 다음 휴가 줄에 1월 휴가가 나온다', () => {
  const v = view({today: '2026-12-26', apps: [app({atNm: '병가', startDt: '20270104'})]});
  assert.match(v.html(), /다음 휴가 01\/04 병가 1일/); assert.doesNotMatch(v.html(), /attLvYear/);
});

test('비서에게 말한 시간외: 평일 공휴일은 휴일근무 신청으로 준비한다', async () => {
  const tools = {}, src = read('chat/tools-act.js'), hol = new Set(wh.workHoursKrHolidays('20270101', '20271231').map(h => h.date));
  vm.runInNewContext(cut(src, '  const chatDow', "  chatRegisterTool({\n    name: 'draft_mail_reply'"), {chatRegisterTool: t => { tools[t.name] = t; }, chatDateArg: v => v, today: () => '2026-12-26', attIsDayOff: d => [0, 6].includes(new Date(d + 'T00:00:00Z').getUTCDay()) || hol.has(d.replace(/-/g, ''))});
  const say = async date => (await tools.prepare_overtime_request.run({date})).cards[0].rows[0][1];
  assert.equal(await say('2027-01-01'), '휴일근무'); assert.equal(await say('2027-07-19'), '휴일근무'); assert.equal(await say('2027-01-04'), '연장근무'); assert.equal(await say('2027-01-02'), '휴일근무');
});
