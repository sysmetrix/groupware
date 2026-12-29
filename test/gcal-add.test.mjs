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
    const on = [], off = [], sent = [], port = {name: 'gcal-add', sender: {origin}, onMessage: {addListener: f => on.push(f)}, onDisconnect: {addListener: f => off.push(f)}, postMessage: m => sent.push(plain(m)), disconnect() { sent.push('closed'); }};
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

function form(over = {}) {
  let clicks = 0; const el = (o, attrs = {}) => ({getAttribute: k => (k in attrs ? attrs[k] : null), closest: () => null, textContent: '', ...o});
  const v = {title: '운영회의', s: '2027년 1월 4일', e: '2027년 1월 4일', a: '오전 10:00', b: '11:00', all: false, cal: CAL, list: true, mail: ME, path: '/calendar/u/0/r/eventedit', live: '', ...over};
  const ids = {xSaveBu: el({disabled: false, click() { clicks++; }}), xTiIn: el({value: v.title}), xStDaIn: el({value: v.s}), xEnDaIn: el({value: v.e}), xStTiIn: el({value: v.a}), xEnTiIn: el({value: v.b})};
  const document = {getElementById: k => ids[k] || null, querySelectorAll: q => (q.includes('data-email') ? [el({}, {href: 'https://accounts.google.com/x', 'aria-label': 'Google 계정: 홍길동 (' + v.mail + ')'})] : q.includes('checkbox') ? [el({checked: v.all}, {'aria-label': '종일'})] : q.includes('role="option"') ? [el({}, {'data-value': '0'}), ...[v.cal, !q.includes('aria-selected') && v.list && v.mail].filter(Boolean).map(c => el({}, {'data-value': Buffer.from(c).toString('base64url')}))] : q.includes('alert') ? [el({textContent: v.live})] : [])};
  const src = read('ext/background.js'), ctx = vm.createContext({document, location: {host: 'calendar.google.com', pathname: v.path}, atob});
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

test('다리: 사용자가 방금 누른 때에만 저장 요청을 넘긴다', () => {
  const run = active => {
    const on = [], out = [], sent = []; const port = {onMessage: {addListener() {}}, onDisconnect: {addListener() {}}, postMessage: m => sent.push(m), disconnect() {}};
    const win = {addEventListener: (t, f) => t === 'message' && on.push(f), postMessage: m => out.push(m)}; win.top = win;
    vm.runInNewContext(read('ext/bridge.js'), {window: win, navigator: {userActivation: {isActive: active}}, document: {documentElement: {setAttribute() {}}}, location: {origin: 'https://gw.bwyf.or.kr'}, chrome: {runtime: {connect: () => port}}, setTimeout() {}, setInterval() {}});
    on[0]({source: win, origin: 'https://gw.bwyf.or.kr', data: {bwyfgw: 'gcal-add', id: 'x1', ...REQ, guests: 'a@b.com'}});
    return {out, sent};
  };
  assert.equal(run(false).out[0].error, 'gesture'); assert.equal(run(false).sent.filter(m => m.title).length, 0);
  assert.deepEqual(plain(run(true).sent.find(m => m.title)), REQ); // 정한 값만 넘긴다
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
  assert.equal((g.match(/gcalAdd\(/g) || []).length, 1); assert.match(g, /if \(!tab && ev\.calId && gcalCanAdd\(\)\) return gsyncStore\(ev\);/);
});
