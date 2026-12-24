// [적은 값으로 다시 열기]가 든 알림은 저절로 사라지지 않는다. core/events.js 의 toast 와 근태 조각을 함께 돌린다. 자료는 지어낸 것이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {toastKind} from '../src/live/briefing.mjs';

const read = f => readFileSync(new URL('../src/live/wc/' + f, import.meta.url), 'utf8');
const ev = read('core/events.js'), ui = read('attendance/request-ui.js');
const TOAST = ev.slice(ev.indexOf('  let toastTimer = null;'));
const REOPEN = ui.slice(ui.indexOf('  let attReopen = null'));
const CLOSE = /<button data-act="toastClose"[^>]*>닫기<\/button>/g;

function world() {
  let el = null, now = 0, seq = 0; const timers = new Map(), opened = [];
  const make = () => ({innerHTML: '', setAttribute() {}, remove() { if (el === this) el = null; },
    insertAdjacentHTML(_p, h) { this.innerHTML += h; }, append(x) { this.innerHTML += x.html; },
    querySelector(q) { const re = new RegExp(`<button (?=[^>]*${q.match(/\[(data-[^\]]+)\]/)[1]})[^>]*>[^<]*</button>`), t = this, hit = t.innerHTML.match(re); return hit ? {html: hit[0], remove() { t.innerHTML = t.innerHTML.replace(re, ''); }, closest: () => t} : null; }});
  const c = vm.createContext({
    R: {toastKind}, S: {userKey: 'U1'}, key: 'U1', getUserKey: () => c.key, esc: String, $: () => null, HOME_ACTS: {},
    document: {createElement: make}, wcEl: {append(x) { el = x; }},
    root: {querySelector: q => (q === '.toast' ? el : q.startsWith('.toast ') ? el && el.querySelector(q) : null)},
    setTimeout: (fn, ms) => { timers.set(++seq, {fn, at: now + ms}); return seq; }, clearTimeout: id => timers.delete(id),
    quickAttendanceApplication: (type, p) => { opened.push([type, p.draft.st.reason]); },
  });
  vm.runInContext(TOAST + '\n' + REOPEN + '\nObject.assign(globalThis, {toast, attReopenKeep, attReopenAfter, attReopenOpen, rec: () => attReopen});', c);
  c.pass = ms => { now += ms; for (const [id, t] of [...timers]) if (t.at <= now) { timers.delete(id); t.fn(); } };
  c.html = () => (el ? el.innerHTML : null);
  c.stop = status => { const spec = {}; c.attReopenKeep(spec, {owner: 'U1', type: 'trip', reason: '예시 사유'}); c.attReopenAfter({status, submitAttempted: false}, spec); };
  c.opened = opened;
  return c;
}

test('다시 열기 단추가 든 알림은 시간이 지나도 남고 닫기 단추는 맨 끝에 하나뿐이다', () => {
  for (const status of ['failed', 'cancelled']) {
    const c = world(); c.stop(status); c.pass(600000);
    assert.match(c.html() || '', /data-act="attReopen"/, status);
    assert.equal(c.html().match(CLOSE).length, 1); assert.match(c.html(), /닫기<\/button>$/);
  }
});

test('단추를 누르면 알림을 치우고 준비 창을 한 번 연다', () => {
  const c = world(); c.stop('failed'); c.attReopenOpen(c.rec().id);
  assert.equal(c.html(), null); assert.deepEqual(c.opened, [['trip', '예시 사유']]);
  c.toast('복사했습니다'); c.attReopenOpen(c.rec().id); assert.match(c.html(), /복사했습니다/, '상관없는 알림은 치우지 않는다');
});

test('계정이 바뀌면 남아 있던 단추를 눌러도 열리지 않는다', () => {
  const c = world(); c.stop('failed'); c.pass(60000); const id = c.rec().id; c.S.userKey = c.key = 'U2'; c.attReopenOpen(id);
  assert.deepEqual(c.opened, []); assert.match(c.html(), /계정이 바뀌었거나/);
});

test('다른 알림의 시간은 그대로이고, 남겨 둔 단추는 다음 알림에도 이어진다', () => {
  for (const [args, ms] of [[['복사했습니다'], 6000], [['저장하지 못했습니다'], 12000], [['지웠습니다', true], 9000]]) {
    let c = world(); c.toast(...args); c.pass(ms - 1); assert.ok(c.html(), args[0]); c.pass(1); assert.equal(c.html(), null, args[0]);
    c = world(); c.stop('failed'); c.toast(...args); c.toast(...args); c.pass(600000);
    assert.match(c.html(), new RegExp(args[0])); assert.equal(c.html().match(/data-act="attReopen"/g).length, 1); assert.equal(c.html().match(CLOSE).length, 1);
    c.attReopenOpen(c.rec().id); assert.equal(c.html(), null); assert.equal(c.opened.length, 1);
  }
});

test('새 신청을 시작하면 이전 신청의 단추는 없어진다', () => {
  const c = world(); c.stop('failed'); c.stop('failed'); c.pass(1000);
  assert.equal(c.html().match(/data-act="attReopen"/g).length, 1);
  assert.ok(c.html().includes(`data-v="${c.rec().id}"`));
});

test('되돌리기를 눌러도 남겨 둔 단추는 지우지 않고, 없으면 알림을 닫는다', () => {
  const src = ev.match(/case 'toastUndo': (.*?) break;/)[1];
  for (const keep of [true, false]) {
    const gone = [], btn = {remove: () => gone.push('undo')}, t = {remove: () => gone.push('toast'), querySelector: q => (q === '[data-keep]' ? (keep ? {} : null) : btn)};
    vm.runInNewContext(src, {undo: () => gone.push('실행'), root: {querySelector: () => t}});
    assert.deepEqual(gone, ['실행', keep ? 'undo' : 'toast']);
  }
});
