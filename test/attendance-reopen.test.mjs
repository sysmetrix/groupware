import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

// 근태 신청 자동 입력이 [신청완료] 전에 멈췄을 때 [적은 값으로 다시 열기].
// 준비 창(askAttendance)·결과 창은 실제 조각을 돌리고, 화면은 입력칸만 읽는 작은 가짜로 흉내 낸다. 자료는 모두 지어낸 값이다.
const read = f => readFileSync(new URL('../src/live/wc/' + f, import.meta.url), 'utf8');
const req = read('attendance/request.js'), ui = read('attendance/request-ui.js'), swap = read('attendance/request-swap.js'), acts = read('attendance/actions.js');
const ovSrc = read('core/overlays.js');
const between = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return s.slice(i, j); };
const FORM = between(req, '  const ATT_FORM', '  // 동기 또는 지연 window.open');
const TAIL = between(req, '    const bad = steps.filter(s => !s.ok).length, fill', '    return out;\n  }') + '    return out;';
const GUARD = between(ovSrc, '  let ovMarkSeq', '  // v1.177 내 카드');
const REOPEN_ACT = acts.split('\n').find(l => l.includes('HOME_ACTS.attReopen'));

const enc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);
const dec = s => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const tick = () => new Promise(r => setImmediate(r));

function fakeOverlay() {
  let html = '', child = null, els = [];
  const mk = (attrs, text = '') => ({attrs, dataset: {}, value: dec(attrs.value || ''), checked: 'checked' in attrs, textContent: text, on: {}, addEventListener(ev, fn) { this.on[ev] = fn; }, focus() {}, fire(ev, e = {}) { return this.on[ev]?.({target: this, ...e}); }});
  const parse = () => { els = [...html.matchAll(/<(input|button|div)\b((?:\s+[\w-]+(?:="[^"]*")?)*)\s*>/g)].map(m => mk(Object.fromEntries([...m[2].matchAll(/([\w-]+)(?:="([^"]*)")?/g)].map(x => [x[1], x[2] ?? ''])))); };
  return {
    dataset: {},
    get innerHTML() { return html; }, set innerHTML(v) { html = String(v); child = html.trim() ? {dataset: {}} : null; parse(); },
    get firstElementChild() { return child; },
    byId: id => els.find(e => e.attrs.id === id) || null,
    radios: name => els.filter(e => e.attrs.name === name),
    querySelector(q) {
      let m = q.match(/^input\[name="(\w+)"\]:checked$/); if (m) return this.radios(m[1]).find(e => e.checked) || null;
      m = q.match(/^\[data-act="(\w+)"\]$/); if (m) return els.find(e => e.attrs['data-act'] === m[1]) || null;
      m = q.match(/^#(\w+)$/); if (m) return this.byId(m[1]);
      m = q.match(/^\.([\w-]+)$/); if (m) return els.find(e => (e.attrs.class || '').split(' ').includes(m[1])) || null;
      return null;
    },
    querySelectorAll(q) { const m = q.match(/^input\[name="(\w+)"\]$/); return m ? this.radios(m[1]) : []; },
  };
}

// fill: 자동 입력 흉내. steps를 주면 실제 결과 창 코드(TAIL)로 끝내고, out을 주면 양식을 열지 못한 것처럼 바로 돌려준다.
function setup() {
  const overlay = fakeOverlay(), toasts = [], specs = [], collects = [], saved = [];
  const toastEl = {html: '', insertAdjacentHTML(_p, h) { this.html += h; }};
  const h = {overlay, toasts, toastEl, specs, collects, saved, key: 'U1', steps: null, out: null, before: null};
  const S = {userKey: 'U1', view: 'home', settings: {}, raw: null};
  const ctx = {
    S, HOME_ACTS: {}, setImmediate, setTimeout: () => 0, Promise, Map, Set, Date,
    $: q => (q === '#overlay' ? overlay : q.startsWith('#') ? overlay.byId(q.slice(1)) : null),
    root: {querySelector: q => (q === '.toast' && toasts.length ? toastEl : null)},
    toast: m => { toasts.push(m); toastEl.html = ''; },
    closeOverlay: () => { S.paletteOpen = false; overlay.innerHTML = ''; },
    getUserKey: () => h.key, MutationObserver: class { observe() {} disconnect() {} },
    esc: enc, fmtDays: d => d + '일', ic: () => '', today: () => '2026-12-02', selectedAction: () => null, allowed: () => false,
    parseKoreanDate: s => (/^\d{4}-\d{2}-\d{2}$/.test(s) ? {iso: s} : null), LS: {get: () => '', set: (k, v) => saved.push([k, v])},
    getActionHistory: () => h.log || [], logActionRecord: r => { const x = {...r, id: 'a1'}; h.log = [x]; return x; }, hm: ([a, b]) => String(a).padStart(2, '0') + ':' + String(b).padStart(2, '0'),
    R: {kstNow: () => ({date: '2026-12-02'}), predictAttendanceTitle: (_m, o) => ({title: `${o.kind} ${o.from}`, basis: '예시'}), workHoursKrHolidays: () => [], leaveRequestPreview: () => ({deduction: 60})},
    GW: {collect: async o => { collects.push(o); throw new Error('시험'); }, holidays: async () => []},
    fillAttendanceForm: async spec => { specs.push(spec); h.before?.(); return h.out || ctx.finish(h.steps, spec); },
  };
  vm.createContext(ctx);
  vm.runInContext([GUARD, FORM, ui, swap, REOPEN_ACT, `function finish(steps, spec) {\n${TAIL}\n}`, '\nObject.assign(globalThis, {finish, quick: quickAttendanceApplication, kept: () => attReopen});'].join('\n'), ctx);
  h.ctx = ctx; h.S = S;
  h.pick = (name, v) => { const l = overlay.radios(name); assert.ok(l.some(e => e.value === v), `${name}=${v}`); l.forEach(e => { e.checked = e.value === v; }); l.find(e => e.checked).fire('change'); };
  h.set = (id, v) => { const e = overlay.byId(id); e.value = v; e.fire('input'); };
  h.act = (attAct, data = {}) => overlay.querySelector('.att-dlg').fire('click', {target: {closest: () => ({dataset: {attAct, ...data}})}});
  h.ok = async () => { await tick(); overlay.byId('askOk').fire('click'); for (let i = 0; i < 6; i++) await tick(); assert.equal(overlay.byId('att_err')?.textContent || '', ''); };
  h.button = () => overlay.querySelector('[data-act="attReopen"]');
  h.reopen = async v => { ctx.HOME_ACTS.attReopen({}, v ?? h.button().attrs['data-v']); for (let i = 0; i < 4; i++) await tick(); };
  return h;
}
const STOPPED = [{name: '양식 열기', ok: true, detail: '', keep: 1}, {name: '기간', ok: true, detail: ''}, {name: '중단', ok: false, detail: '입력 확인 필요', keep: 1}];
const TRIED = [...STOPPED.slice(0, 2), {name: '신청완료', ok: false, detail: '미확인', keep: 1}, {name: '중단', ok: false, detail: '', keep: 1}];
const BINDER = '근무상황부(경영지원부)';
const plain = x => JSON.parse(JSON.stringify(x));

const CASES = {
  trip: async h => { h.pick('att_kind', '관외출장'); h.pick('att_tr', '대중교통'); h.act('timePreset', {i: '3'}); h.act('quickSpan', {v: '2'}); h.set('att_visit', '가나시청'); h.set('att_purpose', '업무 협의'); h.set('att_content', '예시 회의 참석'); h.set('att_title', '직접 적은 제목'); },
  leave: async h => { h.pick('att_kind', '보상휴가'); h.act('timePreset', {i: '1'}); h.set('att_reason', '개인 사유'); },
  overtime: async h => { h.pick('att_kind', '휴일근무'); h.pick('att_pay', '보상'); h.act('timePreset', {i: '4'}); h.set('att_reason', '예시 행사 운영'); },
  swap: async h => { h.pick('att_kind', '대체휴무일 지정'); h.set('att_e', '2026-12-08T18:00'); h.set('att_reason', '휴일 행사'); h.set('att_title', '홍길동 휴일대체'); },
};
for (const [type, fill] of Object.entries(CASES)) test(`${type}: 멈춘 뒤 다시 열면 적은 값이 모두 그대로이고 자동으로 신청하지 않는다`, async () => {
  const h = setup(); h.steps = STOPPED;
  const p = h.ctx.quick(type, {date: '2026-12-05'}); await tick();
  assert.equal(h.overlay.firstElementChild.dataset.touched, undefined, '새 창은 적던 내용이 없다');
  await fill(h); h.pick('att_binder', BINDER); await h.ok(); await p;
  assert.equal(h.specs.length, 1);
  assert.ok(h.button(), '결과 창에 단추');
  await h.reopen();
  assert.match(h.overlay.innerHTML, /근태 신청 준비/);
  assert.equal(h.overlay.firstElementChild.dataset.touched, '1', 'Esc로 묻지 않고 닫히지 않는다');
  assert.equal(h.specs.length, 1, '다시 열기만 한다');
  await h.ok();
  assert.equal(h.specs.length, 2);
  assert.deepEqual(plain(h.specs[1]), plain(h.specs[0]), '손대지 않고 누르면 같은 신청');
  if (type === 'overtime') assert.equal(h.specs[1].time, null, '비운 종료 시각(태깅 기준)도 그대로');
  if (type === 'trip') assert.deepEqual([h.specs[1].from, h.specs[1].to, h.specs[1].time.s[0], h.specs[1].title], ['2026-12-05', '2026-12-06', 14, '직접 적은 제목']);
  if (type === 'swap') assert.deepEqual([h.specs[1].kind, h.specs[1].to, h.specs[1].titleTouched], ['대체휴무일 지정', '2026-12-08', true]);
  if (type === 'leave') assert.equal(h.collects.length, 2, '잔여는 다시 열 때 새로 조회한다');
  assert.ok(h.saved.every(([k]) => k === 'gw_att_last_binder'), '적은 값을 저장소에 남기지 않는다');
});

async function stopped(h, type = 'overtime') {
  const p = h.ctx.quick(type, {date: '2026-12-03', reason: '예시 사유', binder: BINDER}); await tick(); await h.ok(); return p;
}

test('자동 입력 도중 계정이 바뀌면 앞 사람의 값을 기록하거나 결과 창에 보이지 않는다', () => {
  const guard = req.indexOf("if (owner !== currentKey || owner !== getUserKey()) return {status: 'failed'");
  assert.ok(guard > req.indexOf('finally { AUTO.running = false; if (popupOpened') && guard < req.indexOf('const rec = logActionRecord({command: `근태신청 준비'));
});

test('다시 연 창은 보던 자동 제목을 그대로 둔다', async () => {
  const h = setup(); h.steps = STOPPED; await stopped(h);
  const before = h.specs[0].title; h.ctx.R.predictAttendanceTitle = () => ({title: '새로 계산한 제목', basis: '예시'});
  await h.reopen(); assert.equal(h.overlay.byId('att_title').value, before);
  h.pick('att_kind', '조기근무'); assert.equal(h.overlay.byId('att_title').value, '새로 계산한 제목', '종류를 바꾸면 다시 계산한다');
});

test('신청완료를 시도했으면 결과가 불확실해도 단추가 없고 값을 지운다', async () => {
  for (const ok of [false, true]) {
    const h = setup(); h.steps = TRIED.map(s => (s.name === '신청완료' ? {...s, ok} : s));
    assert.equal((await stopped(h)).submitAttempted, true);
    assert.match(h.overlay.innerHTML, /근태신청 준비 결과/); assert.equal(h.button(), null);
    assert.doesNotMatch(h.overlay.innerHTML, /다시 열기/); assert.equal(h.ctx.kept(), null);
    await h.reopen('1'); assert.doesNotMatch(h.overlay.innerHTML, /att-dlg/, '남은 단추를 눌러도 열리지 않는다');
  }
  const h = setup(); h.out = {status: 'partial', total: 1}; await stopped(h);
  assert.equal(h.ctx.kept(), null, '시도 여부를 모르면 보이지 않는다'); assert.equal(h.toastEl.html, '');
});

test('다른 창이 떠 있어 알림만 가면 알림에 단추를 붙이고, 시도했으면 붙이지 않는다', async () => {
  for (const [steps, want] of [[STOPPED, true], [TRIED, false]]) {
    const h = setup(); h.steps = steps; h.before = () => { h.overlay.innerHTML = '<div>다른 창</div>'; };
    await stopped(h);
    assert.equal(h.overlay.innerHTML, '<div>다른 창</div>'); assert.match(h.toasts.at(-1), /작업 내역에 있습니다/);
    assert.equal(/data-act="attReopen"/.test(h.toastEl.html), want); assert.match(h.toastEl.html, /openHistory/);
  }
});

test('신청서를 열지 못했거나 이동을 취소해 결과 창이 없어도 알림에서 다시 연다', async () => {
  for (const status of ['failed', 'cancelled']) {
    const h = setup(); h.out = {status, submitAttempted: false}; await stopped(h);
    const v = h.toastEl.html.match(/data-act="attReopen" data-v="(\d+)"/); assert.ok(v, status);
    await h.reopen(v[1]); assert.equal(h.overlay.byId('att_reason').value, '예시 사유');
  }
});

test('다시 여는 사이 다른 창이 열리면 덮지 않고 단추를 다시 준다', async () => {
  const h = setup(); h.steps = STOPPED; await stopped(h);
  let go; h.ctx.GW.teamPlanned = true; h.ctx.wait = () => new Promise(() => {}); h.ctx.loadApps = () => new Promise(r => { go = r; });
  await h.reopen(); h.overlay.innerHTML = '<div>다른 창</div>'; go(null); await tick(); await tick();
  assert.equal(h.overlay.innerHTML, '<div>다른 창</div>'); assert.match(h.toastEl.html, /data-act="attReopen"/);
});

test('계정이 바뀌면 단추가 없고, 이미 보이던 단추와 여는 도중에도 값을 쓰지 않는다', async () => {
  const a = setup(); a.steps = STOPPED; a.before = () => { a.S.userKey = a.key = 'U2'; }; await stopped(a);
  assert.equal(a.button(), null); assert.equal(a.ctx.kept(), null);
  for (const change of [h => { h.S.userKey = 'U2'; }, h => { h.key = 'U2'; }]) {
    const h = setup(); h.steps = STOPPED; await stopped(h); change(h); await h.reopen();
    assert.doesNotMatch(h.overlay.innerHTML, /예시 사유|att-dlg/); assert.match(h.toasts.at(-1), /계정이 바뀌었거나/); assert.equal(h.ctx.kept(), null);
  }
  const h = setup(); h.steps = STOPPED; await stopped(h);
  let go; h.ctx.GW.teamPlanned = true; h.ctx.wait = () => new Promise(() => {}); h.ctx.loadApps = () => new Promise(r => { go = r; });
  await h.reopen(); h.S.userKey = h.key = 'U2'; go(null); await tick(); await tick();
  assert.equal(h.overlay.innerHTML, ''); assert.equal(h.ctx.kept(), null);
});

test('적은 값의 HTML은 이스케이프한 채 되살리고, 옛 단추로는 새 값을 열지 않는다', async () => {
  const h = setup(); h.steps = STOPPED; const bad = '"><img src=x onerror=alert(1)>&';
  const p = h.ctx.quick('overtime', {date: '2026-12-03', binder: BINDER}); await tick();
  h.set('att_reason', bad); h.set('att_title', bad); await h.ok(); await p;
  const old = h.button().attrs['data-v']; await h.reopen();
  assert.doesNotMatch(h.overlay.innerHTML, /<img/); assert.equal(h.overlay.byId('att_reason').value, bad); assert.equal(h.overlay.byId('att_title').value, bad);
  await h.ok(); assert.notEqual(h.button().attrs['data-v'], old);
  await h.reopen(old); assert.match(h.toasts.at(-1), /남아 있지 않습니다/); assert.equal(h.specs.length, 2);
});
