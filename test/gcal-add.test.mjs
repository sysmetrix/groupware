// 구글 일정 바로 저장(v1.281): 확장이 칸을 모두 확인한 뒤 [저장]을 한 번만 누르고, 확인하지 못한 것을 저장했다고 하지 않는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
import {toastKind} from '../src/live/briefing.mjs';
import {gviewSaved, gviewSame, gviewTwins, gviewNewCheck} from '../src/live/gcal-view.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), read = f => fs.readFileSync(path.join(root, 'src/live', f), 'utf8').replace(/\r\n/g, '\n');
const CAL = 'abc123@group.calendar.google.com', ME = 'me@example.com';
const REQ = {title: '운영회의', dates: '20270104T100000/20270104T110000', details: '메모', location: '회의실', cal: CAL, want: ME};
const plain = x => JSON.parse(JSON.stringify(x)), wait = async (fn, ms = 8000) => { const t = Date.now(); while (!fn()) { if (Date.now() - t > ms) throw new Error('timeout'); await new Promise(r => setTimeout(r, 5)); } };

function background({step = () => null, speed = 60} = {}) {
  const t0 = Date.now(), Clock = class extends Date { static now() { return t0 + (Date.now() - t0) * speed; } };
  const connect = [], tabs = [], calls = [], urls = [], removed = [];
  const chrome = {
    runtime: {onConnect: {addListener: f => connect.push(f)}},
    tabs: {create: async o => { tabs.push(o); urls.push(o.url); return {id: tabs.length}; }, update: async (id, o) => { urls.push(o.url); }, remove: async id => { removed.push(id); }},
    scripting: {executeScript: async o => { calls.push(o.args); const r = step(o.args, calls.length, urls.at(-1)); if (r instanceof Error) throw r; return [{result: r}]; }},
  };
  const ctx = vm.createContext({chrome, setTimeout: (f, ms) => setTimeout(f, ms / speed), clearTimeout, Date: Clock, URL, console, TextEncoder, atob, btoa});
  vm.runInContext(read('ext/background.js'), ctx);
  const ask = async (msg, origin = 'https://gw.bwyf.or.kr') => {
    const on = [], off = [], sent = [], port = {name: msg.op ? 'gcal-edit' : 'gcal-add', sender: {origin}, onMessage: {addListener: f => on.push(f)}, onDisconnect: {addListener: f => off.push(f)}, postMessage: m => sent.push(plain(m)), disconnect() { sent.push('closed'); }};
    connect.forEach(f => f(port)); on.forEach(f => f(msg)); on.forEach(f => f(msg)); // 같은 연결로 두 번 보내도 한 번만 한다
    await wait(() => sent.some(m => m === 'closed' || m.type === 'result'));
    return {res: sent.at(-1), sent};
  };
  return {ask, ctx, tabs, calls, urls, removed};
}
const page = (o = {}) => ({host: 'calendar.google.com', path: '/calendar/u/0/r/eventedit', account: ME, form: true, bad: [], pressed: false, saved: false, ...o});

test('저장: 두 번 확인한 뒤 한 번만 누르고, 구글의 저장 답이 와야 성공이며 탭을 닫는다', async () => {
  let pressed = 0;
  const bg = background({step: ([, press], n) => { if (n === 1) return page({form: false}); if (n === 2) return page({bad: ['calendar']}); if (press) pressed++; return page({pressed: pressed > 0, saved: pressed > 0 && n > 6}); }});
  const {res, sent} = await bg.ask(REQ);
  assert.deepEqual(res, {type: 'result', ok: true}); assert.equal(pressed, 1); assert.equal(bg.tabs.length, 1); assert.equal(bg.tabs[0].active, false); assert.deepEqual(bg.removed, [1]);
  assert.deepEqual(sent.filter(m => m.type === 'progress').map(m => m.step), ['open', 'check', 'save']);
  const u = new URL(bg.urls[0]); assert.equal(u.origin + u.pathname, 'https://calendar.google.com/calendar/u/0/r/eventedit');
  assert.deepEqual([u.searchParams.get('text'), u.searchParams.get('dates'), u.searchParams.get('src'), u.searchParams.get('details'), u.searchParams.get('location'), u.searchParams.get('add')], ['운영회의', REQ.dates, CAL, '메모', '회의실', null]);
});
test('저장: 누른 뒤 답이 없거나 누르는 순간 끊기면 모름으로 돌려주고 다시 누르지 않는다', async () => {
  let n1 = 0; const a = background({speed: 400, step: ([, press]) => { if (press) n1++; return page({pressed: n1 > 0}); }});
  assert.equal((await a.ask(REQ)).res.error, 'unsure'); assert.equal(n1, 1);
  let n2 = 0; const b = background({speed: 400, step: ([, press]) => { if (press) { n2++; return new Error('gone'); } return page(); }});
  assert.equal((await b.ask(REQ)).res.error, 'unsure'); assert.equal(n2, 1); assert.deepEqual(b.removed, [1]);
});
test('저장: 칸이 다르거나 캘린더 권한이 없거나 로그인하지 않았으면 누르지 않는다', async () => {
  for (const [o, error] of [[{bad: ['calendar']}, 'calendar'], [{bad: ['start']}, 'form'], [{account: '', bad: ['account']}, 'account-unknown'], [{host: 'accounts.google.com'}, 'login']]) {
    let press = 0; const bg = background({speed: 400, step: args => { if (args[1]) press++; return page(o); }});
    assert.equal((await bg.ask(REQ)).res.error, error); assert.equal(press, 0, error); assert.equal(bg.removed.length, 1);
  }
});
test('저장: 여러 계정으로 로그인했으면 설정한 계정의 자리를 찾고, 없으면 저장하지 않는다', async () => {
  const at = u => +u.match(/\/u\/(\d)\//)[1]; let done = false;
  const two = background({step: ([, press], n, u) => { const i = at(u); if (press) done = true; return page({path: '/calendar/u/' + i + '/r/eventedit', account: i ? ME : 'other@example.com', bad: i ? [] : ['account'], pressed: done, saved: done}); }});
  assert.equal((await two.ask(REQ)).res.ok, true); assert.deepEqual(two.urls.map(at), [0, 1]);
  const one = background({step: (a, n, u) => page({path: '/calendar/u/' + at(u) + '/r/eventedit', account: 'other@example.com', bad: ['account']})});
  const {res} = await one.ask(REQ); assert.deepEqual([res.error, res.account, res.want], ['account', 'other@example.com', ME]);
});
test('저장: 그룹웨어가 아닌 곳, 모르는 모양의 값은 탭도 열지 않는다', async () => {
  const bg = background();
  assert.equal((await bg.ask(REQ, 'https://evil.example')).res, 'closed');
  for (const bad of [{title: ''}, {title: 'a\nb'}, {title: 'x'.repeat(201)}, {dates: '20270104/20270104'}, {dates: '20270104T100000/20270104T100000'}, {dates: '20270104T100000/20270105'}, {dates: '20271304/20271305'}, {dates: '20270104T250000/20270104T260000'}, {cal: 'x&add=a@b.com'}, {want: ''}, {details: 'x'.repeat(3001)}]) assert.equal((await bg.ask({...REQ, ...bad})).res.error, 'bad-request', JSON.stringify(bad).slice(0, 60));
  assert.equal(bg.tabs.length, 0);
  const job = vm.runInContext('addJob', bg.ctx), day = job({...REQ, dates: '20270103/20270106'});
  assert.deepEqual([day.form.start, day.form.end, day.form.allDay], ['20270103', '20270105', true]); // 종일은 주소의 끝 날이 다음 날이다
  assert.equal(new URLSearchParams(job({...REQ, details: 'R&D <확인>\n둘째 줄'}).q).get('details'), 'R&amp;D &lt;확인&gt;\n둘째 줄');
  assert.equal(job({...REQ, title: 'a&add=x@y.com#'}).q.includes('&add='), false);
});

const EID = Buffer.from('abc123def456 me@m').toString('base64url');
const FORM = {title: '운영회의', start: '20270104', end: '20270104', from: '10:00', to: '11:00', allDay: false, cal: ME, place: '', memo: '새 <메모> & 둘'};
test('고치기: 바뀐 것만 주소에 싣고, 모르는 모양은 탭도 열지 않는다', async () => {
  const bg = background(), job = vm.runInContext('editJob', bg.ctx), one = {op: 'edit', eid: EID, want: ME, form: FORM};
  assert.equal(job({...one, changed: ['title']}).q, 'hl=ko&text=' + encodeURIComponent('운영회의')); assert.equal(job({...one, changed: ['title']}).form.memo, undefined);
  const all = job({...one, changed: ['title', 'dates', 'cal', 'place', 'memo']}), p = new URLSearchParams(all.q);
  assert.equal(all.page, 'eventedit/' + EID); assert.deepEqual([p.get('dates'), p.get('src'), p.get('location'), p.get('details'), all.form.place], ['20270104T100000/20270104T110000', ME, null, '새 &lt;메모&gt; &amp; 둘', '']);
  assert.equal(new URLSearchParams(job({...one, form: {...FORM, allDay: true, end: '20270131'}, changed: ['dates']}).q).get('dates'), '20270104/20270201');
  assert.equal(job({op: 'read', eid: EID, want: ME}).q, 'hl=ko'); assert.equal(job({op: 'delete', eid: EID, want: ME, form: FORM}).q, 'hl=ko');
  for (const bad of [{eid: '../r/settings'}, {eid: EID + '?x=1'}, {op: 'clear'}, {want: ''}, {changed: []}, {changed: ['guests']}, {form: {...FORM, title: ''}}, {form: {...FORM, end: '20270103'}}, {form: {...FORM, to: '09:00'}}, {form: {...FORM, cal: 'x&a'}}]) assert.equal((await bg.ask({...one, changed: ['title'], ...bad})).res.error, 'bad-request', JSON.stringify(bad));
  assert.equal(bg.tabs.length, 0);
  const mid = {...FORM, from: '22:00', to: '00:00'}; assert.equal(job({op: 'delete', eid: EID, want: ME, form: mid}).form.from, '22:00'); assert.equal(job({...one, changed: ['title'], form: mid}), null);
});
test('고치기·지우기: 참석자·다른 시간대·없는 일정·모르는 물음이면 멈추고, 읽기는 내용이 이어질 때 받는다', async () => {
  const at = '/calendar/u/0/r/eventedit/' + EID, del = {op: 'delete', eid: EID, want: ME, form: FORM};
  for (const [o, error] of [[{bad: ['guests']}, 'guests'], [{bad: ['zone']}, 'zone'], [{form: false, gone: true}, 'gone'], [{bad: ['title']}, 'form']]) {
    let press = 0; const bg = background({speed: 400, step: a => { if (a[1]) press++; return page({path: at, ...o}); }}); assert.equal((await bg.ask(del)).res.error, error); assert.equal(press, 0); assert.equal(bg.removed.length, 1);
  }
  let late = 0, hits = 0; const slow = background({step: a => { late++; if (a[1] && late < 3) hits++; return page({path: at, bad: late > 2 ? ['guests'] : []}); }}); assert.equal((await slow.ask(del)).res.error, 'guests'); assert.equal(hits, 0); // 늦게 뜬 참석자도 누르기 전에 본다
  let gone = 0; const other = background({step: () => { gone++; return page({path: '/calendar/u/0/r', account: gone < 9 ? '' : ME, form: false, gone: gone < 9}); }, speed: 400}); assert.notEqual((await other.ask(del)).res.error, 'gone'); // 계정을 모르면 지워졌다고 하지 않는다
  let n = 0; const ask = background({step: a => { if (a[1]) n++; return page({path: at, pressed: n > 0, asked: n > 0}); }}); assert.equal((await ask.ask(del)).res.error, 'asked');
  let k = 0; const rd = background({step: a => { assert.equal(a[1], false); k++; return page({path: at, ready: k > 8, data: {title: '운영회의', memo: k < 9 ? '' : '늦게 온 메모'}}); }}), {res, sent} = await rd.ask({op: 'read', eid: EID, want: ME});
  assert.deepEqual([res.ok, res.data.memo], [true, '늦게 온 메모']); assert.ok(!sent.some(m => m.step === 'save'));
});

function form(over = {}) {
  let clicks = 0; const el = (o, attrs = {}) => ({getAttribute: k => (k in attrs ? attrs[k] : null), closest: () => null, textContent: '', ...o});
  const v = {title: '운영회의', s: '2027년 1월 4일', e: '2027년 1월 4일', a: '오전 10:00', b: '11:00', all: false, cal: CAL, list: true, mail: ME, path: '/calendar/u/0/r/eventedit', live: '', guests: false, place: '', memo: '', menu: 1, zone: '', dialog: null, ...over};
  const place = el({get value() { return v.place; }, set value(x) { v.place = x; }, focus() {}, blur() {}, dispatchEvent() {}}), memoEl = el({get innerText() { return v.memo; }, querySelectorAll: () => v.tags || []});
  const ids = {xSaveBu: el({disabled: false, click() { clicks++; }}), xTiIn: el({value: v.title}), xStDaIn: el({value: v.s}), xEnDaIn: el({value: v.e}), xStTiIn: el({value: v.a}), xEnTiIn: el({value: v.b})};
  const document = {getElementById: k => ids[k] || null, querySelector: q => (q.includes('xGstLst') ? v.guests ? el({}) : null : q.includes('위치') ? place : q.includes('설명') ? memoEl : null), querySelectorAll: q => (q.includes('menuitem') ? Array.from({length: v.menu}, () => el({textContent: '삭제', click() { clicks++; }})) : q.includes('aria-modal') ? v.dialog ? [v.dialog] : [] : q === 'button, [role="button"], [role="combobox"]' ? [el({textContent: v.zone, getClientRects: () => [1]})] : q.includes('data-email') ? [el({}, {href: 'https://accounts.google.com/x', 'aria-label': 'Google 계정: 홍길동 (' + v.mail + ')'})] : q.includes('checkbox') ? [el({checked: v.all}, {'aria-label': '종일'})] : q.includes('role="option"') ? [el({}, {'data-value': '0'}), ...[v.cal, !q.includes('aria-selected') && v.list && v.mail].filter(Boolean).map(c => el({}, {'data-value': Buffer.from(c).toString('base64url')}))] : q.includes('alert') ? [el({textContent: v.live})] : [])};
  const src = read('ext/background.js'), ctx = vm.createContext({document, location: {host: 'calendar.google.com', get pathname() { return v.path; }}, atob, Event: class {}});
  vm.runInContext(src.slice(src.indexOf('function addStep('), src.indexOf('async function addEvent(')), ctx);
  return {run: (press, f = {}) => plain(ctx.addStep({title: '운영회의', start: '20270104', end: '20270104', from: '10:00', to: '11:00', allDay: false, cal: CAL, want: ME, ...f}, press)), clicks: () => clicks, set: o => Object.assign(v, o)};
}
test('작성 화면: 모든 칸이 맞을 때만 한 번 누르고, 저장 문구가 나와야 저장으로 본다', () => {
  const p = form(); assert.deepEqual(p.run(false).bad, []); assert.equal(p.clicks(), 0);
  assert.equal(p.run(true).pressed, true); assert.equal(p.run(true).saved, false); assert.equal(p.clicks(), 1);
  p.set({live: '저장 중...'}); assert.equal(p.run(false).saved, false); p.set({live: '일정이 저장되었습니다.'}); assert.equal(p.run(false).saved, true); assert.equal(p.clicks(), 1);
  for (const [o, name] of [[{title: '다른 제목'}, 'title'], [{s: '2027년 1월 5일'}, 'start'], [{e: '2027년 1월 5일'}, 'end'], [{a: '오후 10:00'}, 'from'], [{b: '12:00'}, 'to'], [{all: true}, 'allDay'], [{cal: 'other@group.calendar.google.com'}, 'calendar'], [{cal: ''}, 'calendar'], [{list: false}, 'calendar'], [{mail: 'x@example.com'}, 'account']]) { const q = form(o); assert.deepEqual(q.run(true).bad, [name]); assert.equal(q.clicks(), 0, name); }
  const no = form({live: '텍스트가 너무 깁니다'}); no.run(true); assert.equal(no.run(false).refused, false); no.set({live: '텍스트가 너무 깁니다 | 이 캘린더에 일정을 저장할 수 없습니다'}); assert.deepEqual([no.run(false).refused, no.run(false).saved], [true, false]);
  const only = form({cal: ''}); assert.deepEqual(only.run(true, {cal: ME}).bad, []); // 캘린더가 하나뿐이면 목록이 없다
  const away = form({path: '/calendar/u/0/r/month'}); assert.equal(away.run(true).form, false); assert.equal(away.clicks(), 0);
});

test('수정 화면: 읽기, 장소 비우기, 참석자·시간대 막기, 삭제 단추 하나만 누르기', () => {
  const path = '/calendar/u/0/r/eventedit/' + EID, E = {op: 'edit', eid: EID}, D = {op: 'delete', eid: EID};
  const r = form({path, memo: ' 첫 줄\n둘째\u00a0줄 ', place: '회의실'}).run(false, {op: 'read', eid: EID});
  assert.deepEqual([r.data.title, r.data.start, r.data.from, r.data.to, r.data.memo, r.data.place, r.data.cal, r.data.rich, r.bad], ['운영회의', '20270104', '10:00', '11:00', '첫 줄\n둘째 줄', '회의실', CAL, false, []]);
  const tag = (tagName, href, textContent) => ({tagName, textContent, getAttribute: () => href}), rich = tags => form({path, tags}).run(false, {op: 'read', eid: EID}).data.rich;
  assert.deepEqual([rich([tag('B', null, '굵게')]), rich([tag('BR')]), rich([tag('A', 'https://a.kr/x', 'https://a.kr/x')]), rich([tag('A', 'https://a.kr/x', '여기')])], [true, false, false, true]);
  assert.deepEqual(form({path, guests: true}).run(false, {op: 'read', eid: EID}).bad, ['guests']); assert.deepEqual(form({path, zone: '(GMT+01:00) 런던'}).run(true, E).bad, ['zone']); assert.deepEqual(form({path, zone: '(GMT+09:00) 서울'}).run(true, E).bad, []);
  const p = form({path, place: '회의실'}); assert.deepEqual(p.run(true, {...E, place: ''}).bad, ['place']); assert.equal(p.clicks(), 0); assert.equal(p.run(true, {...E, place: ''}).pressed, true); assert.equal(p.clicks(), 1);
  assert.deepEqual(form({path, memo: '옛 메모'}).run(true, {...E, memo: '새 메모'}).bad, ['memo']); assert.equal(form({path: '/calendar/u/0/r/eventedit/other'}).run(true, E).form, false);
  const d = form({path, title: '운영 회의'}); assert.equal(d.run(true, D).pressed, true); assert.equal(d.clicks(), 1); d.set({live: '일정이 저장되었습니다.'}); assert.equal(d.run(false, D).saved, false); d.set({live: '일정이 삭제되었습니다.'}); assert.equal(d.run(false, D).saved, true);
  for (const [o, name] of [[{menu: 0}, 'button'], [{menu: 2}, 'button'], [{title: '다른 일'}, 'title'], [{s: '2027년 1월 5일'}, 'start'], [{list: false}, 'calendar'], [{guests: true}, 'guests']]) { const q = form({path, ...o}); assert.deepEqual(q.run(true, D).bad, [name]); assert.equal(q.clicks(), 0); }
  const m = form({path}); m.run(true, E); m.set({live: '일정이 1월 4일, 07:00에 맞게 변경되었습니다.'}); assert.equal(m.run(false, E).saved, true);
});
test('누른 뒤의 물음창: 반복 일정은 이 일정만 고르고, 모르는 물음은 취소한다', () => {
  const path = '/calendar/u/0/r/eventedit/' + EID, dialog = (text, labels) => { const hit = [], radios = labels.map((l, i) => ({checked: i === labels.length - 1, click() { radios.forEach(x => { x.checked = false; }); this.checked = true; }})); return {hit, radios, getClientRects: () => [1], innerText: text, querySelector: q => ({click: () => hit.push(q.includes('"ok"') ? 'ok' : 'cancel')}), querySelectorAll: () => labels.map((l, i) => ({innerText: l, querySelector: () => radios[i]}))}; };
  const go = (dlg, f) => { const p = form({path}); p.run(true, f); p.set({dialog: dlg}); const a = p.run(false, f); p.run(false, f); return a; };
  const d = dialog('반복 일정 삭제 이 일정 이 일정 및 향후 일정 모든 일정 취소 확인', ['이 일정', '이 일정 및 향후 일정', '모든 일정']); assert.equal(go(d, {op: 'delete', eid: EID, one: true}).asked, undefined); assert.deepEqual([d.hit, d.radios.map(x => x.checked)], [['ok'], [true, false, false]]);
  const e = dialog('반복 일정 수정 모든 일정 취소 확인', ['모든 일정']); assert.equal(go(e, {op: 'edit', eid: EID, one: true}).asked, true); assert.deepEqual(e.hit, ['cancel']);
  const h = dialog('반복 일정 수정 이 일정 모든 일정', ['이 일정', '모든 일정']); assert.equal(go(h, {op: 'edit', eid: EID, one: false}).asked, true); assert.deepEqual(h.hit, ['cancel']); // 반복인 줄 모르고 눌렀으면 멈춘다
  const g = dialog('Google Calendar 참석자에게 초대 이메일을 보내시겠습니까?', []); assert.equal(go(g, {op: 'edit', eid: EID, one: true}).asked, true); assert.deepEqual(g.hit, ['cancel']);
});

test('다리: 사용자가 방금 누른 때에만 저장 요청을 넘긴다', () => {
  const run = (active, more = {}) => {
    const on = [], out = [], sent = []; const port = {onMessage: {addListener() {}}, onDisconnect: {addListener() {}}, postMessage: m => sent.push(m), disconnect() {}};
    const win = {addEventListener: (t, f) => t === 'message' && on.push(f), postMessage: m => out.push(m)}; win.top = win;
    vm.runInNewContext(read('ext/bridge.js'), {window: win, navigator: {userActivation: {isActive: active}}, document: {documentElement: {setAttribute() {}}}, location: {origin: 'https://gw.bwyf.or.kr'}, chrome: {runtime: {connect: () => port}}, setTimeout() {}, setInterval() {}});
    on[0]({source: win, origin: 'https://gw.bwyf.or.kr', data: {bwyfgw: 'gcal-add', id: 'x1', ...REQ, guests: 'a@b.com', ...more}});
    return {out, sent};
  };
  assert.equal(run(false).out[0].error, 'gesture'); assert.equal(run(false).sent.filter(m => m.title).length, 0);
  assert.deepEqual(plain(run(true).sent.find(m => m.title)), REQ); // 정한 값만 넘긴다
  assert.equal(run(false, {bwyfgw: 'gcal-edit', op: 'delete'}).sent.filter(m => m.op).length, 0); assert.deepEqual(Object.keys(plain(run(true, {bwyfgw: 'gcal-edit', op: 'delete', eid: EID, form: {}, changed: []}).sent.find(m => m.op))), ['op', 'eid', 'want', 'one', 'form', 'changed']);
});

test('저장한 일정은 다시 읽힐 때까지 먼저 보이고, 읽힌 일정과 같은 것으로 알아본다', () => {
  const f = {title: ' 운영회의  1차 ', start: '2027-01-04', end: '2027-01-04', from: '10:00', to: '11:00', allDay: false, place: ''}, x = gviewSaved(f, {id: CAL, name: '업무'});
  assert.deepEqual([x.title, x.start, x.end, x.from, x.cid, x.ro], ['운영회의 1차', '20270104', '20270104', '10:00', CAL, true]);
  const real = {title: '운영회의 1차', start: '20270104', end: '20270104', from: '10:00', to: '11:00', allDay: false, cid: CAL};
  assert.equal(gviewSame([x, real], x), real); for (const o of [{from: '10:30'}, {cid: 'z'}, {title: '운영회의 2차'}, {start: '20270103'}, {allDay: true}]) assert.equal(gviewSame([{...real, ...o}], x), null);
  const night = gviewSaved({...f, from: '22:00', end: '2027-01-05', to: '00:00'}); assert.equal(gviewTwins([{...real, cid: '', from: '22:00', to: '00:00'}], night).length, 1); // 자정에 끝나는 일정은 구글이 그날로 적기도 한다
  assert.equal(gviewTwins([real, {...real, eid: 'b'}], x).length, 2);
  assert.equal(gviewNewCheck({...f, allDay: true, end: '2027-01-05'}).dates, '20270104/20270106'); assert.equal(gviewSaved({...f, allDay: true, end: '2027-01-05'}).end, '20270105');
});
test('화면: 새 확장이 아니면 예전처럼 구글 화면을 열고, 동기화도 사용자가 누른 한 건만 저장한다', () => {
  const n = read('wc/schedule/new-event.js'), g = read('wc/schedule/gsync.js');
  assert.match(n, /if \(g && !tab && gcalCanAdd\(\)\) return evStore\(f, chk\);/); assert.match(n, /getAttribute\('data-bwyfgw-gcal-add'\) === '1'/); assert.match(read('ext/bridge.js'), /data-bwyfgw-gcal-add/);
  const ctx = vm.createContext({gcalCfg: () => ({email: ME})}); vm.runInContext(n.slice(n.indexOf('  const GADD_ERR'), n.indexOf('  // 구글에 일정 한 건 저장.')) + ';globalThis.fail = gaddFail; globalThis.codes = Object.keys(GADD_ERR);', ctx);
  for (const error of [...ctx.codes, 'account', '모르는 오류']) assert.equal(toastKind(ctx.fail('회의', {error})), 'error', error); // 실패 알림이 성공 모양(초록 체크)으로 나오지 않는다
  assert.match(n, /step === 'save' && \['disconnected', 'no-extension', 'failed'\]/); assert.match(g, /const \[a, b\] = ev\.dates\.split\('\/'\)/);
  const v = read('wc/schedule/gcal-view.js'); assert.match(v, /if \(!await askConfirm\('일정을 지울까요\?'[^\n]+\) return;\n    GV\.del/); assert.equal((v + n + g).match(/gcalEdit\('delete'/g).length, 1); assert.match(n, /if \(ed && !changed\.length\)/);
  assert.equal((g.match(/gcalAdd\(/g) || []).length, 1); assert.match(g, /if \(!tab && ev\.calId && gcalCanAdd\(\)\) return gsyncStore\(ev\);/);
});
