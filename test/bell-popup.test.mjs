import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {handlerSource} from './lib/handlers.mjs';

const read = p => readFileSync(new URL('../src/live/' + p, import.meta.url), 'utf8');

// work/notifications-people.js에서 종 팝업에 필요한 함수만 떼어 VM에서 돌린다.
function load(items, {at = new Date().toISOString(), error = ''} = {}) {
  const src = read('wc/work/notifications-people.js');
  const cut = (start, end) => { const a = src.indexOf(start), b = src.indexOf(end, a); assert.ok(a >= 0 && b > a, start); return src.slice(a, b); };
  const code = [
    "const NTF = {items: null, loading: false, error: '', filter: 'all', type: 'all', query: '', search: '', page: 1, at: '', seq: 0};",
    cut('  const notificationLabel', '  async function loadNotifications'),
    cut('  function notificationUrl', '  function vNotifications'),
    cut('  let ntfPopBusy', '  function ntfPopDraw'),
    'this.NTF = NTF; this.ntfPopHtml = ntfPopHtml;'
  ].join('\n');
  const ctx = vm.createContext({URL, location: {href: 'https://gw.example/#/', origin: 'https://gw.example'}, esc: s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), ic: n => '<svg data-i="' + n + '"></svg>', hhmm: d => String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0')});
  vm.runInContext(code, ctx);
  ctx.NTF.items = items; ctx.NTF.at = items ? at : ''; ctx.NTF.error = error;
  return ctx;
}
const alert = (n, read, extra = {}) => ({type: 'MAIL', title: '알림 ' + n, time: '2026112' + (n % 10) + '0900', read, ...extra});

test('종 팝업: 안 읽은 알림을 먼저 최신순으로 보이고 숫자를 머리에 적는다', () => {
  const ctx = load([alert(1, true), alert(3, false), alert(2, false, {type: 'EAPPROVAL', url: '/#/popup?x=1'}), alert(4, true)]);
  const html = ctx.ntfPopHtml();
  assert.match(html, /role="dialog" aria-label="통합알림 미리보기"/);
  assert.match(html, /안 읽음 2건/);
  assert.ok(html.indexOf('알림 3') < html.indexOf('알림 2'), '최신 안 읽음이 먼저');
  assert.ok(html.indexOf('안 읽음</div>') < html.indexOf('최근 알림</div>'));
  // 원문 주소가 있으면 원문 열기, 없으면 그룹웨어 알림 목록
  assert.match(html, /data-act="bellOpen" data-i="2"/);
  assert.match(html, /data-act="nativeNotifications"/);
  // 5건까지 채움: 안 읽음 2 + 최근 2(전체가 4건)
  assert.equal((html.match(/class="ntf-pi/g) || []).length, 4);
  assert.match(html, /data-act="bellAll" data-v="unread"/);
});

test('종 팝업: 안 읽은 알림은 8건까지만 보이고 나머지 수를 알려 준다', () => {
  const ctx = load(Array.from({length: 11}, (_, i) => alert(i, false)));
  const html = ctx.ntfPopHtml();
  assert.equal((html.match(/class="ntf-pi unread/g) || []).length, 8);
  assert.match(html, /안 읽음 3건 더/);
  assert.doesNotMatch(html, /최근 알림<\/div>/);
});

test('종 팝업: 모두 읽었으면 새 알림 없음, 아직 못 읽었으면 읽는 중, 실패하면 다시 시도', () => {
  const read = load([alert(1, true)]).ntfPopHtml();
  assert.match(read, /새 알림이 없습니다/); assert.match(read, /모두 읽음/); assert.match(read, /data-act="bellAll" data-v="all"/);
  assert.match(load(null).ntfPopHtml(), /그룹웨어 알림을 읽고 있습니다/);
  assert.match(load(null, {error: '네트워크'}).ntfPopHtml(), /알림을 불러오지 못했습니다[\s\S]*data-act="bellRefresh"/);
});

test('종 팝업: 종 버튼·이벤트·닫기 연결', () => {
  assert.match(read('wc/core/shell.js'), /data-act="menuBell" id="bell"[^>]*aria-haspopup="dialog" aria-expanded="false"/);
  const ev = handlerSource();
  for (const act of ['bellOpen', 'bellAll', 'bellRefresh']) assert.match(ev, new RegExp(`case '${act}':|HOME_ACTS\\.${act} = `));
  assert.doesNotMatch(ev, /case 'bellItem'/);
  const ov = read('wc/core/overlays.js');
  assert.match(ov, /which === 'bell'[\s\S]*ntfPopHtml\(\)[\s\S]*ntfPopRefresh\(false\)/);
  assert.match(ov, /function closeOverlay\(\) \{\s*[^\n]*\$\('#bell'\)\?\.setAttribute\('aria-expanded', 'false'\)/);
});

// ---------- v1.110.4 읽음 처리 ----------
function markCtx(items, {fail = []} = {}) {
  const src = read('wc/work/notifications-people.js');
  const a = src.indexOf('  let ntfMarking'), b = src.indexOf('  function ntfPopHtml');
  assert.ok(a >= 0 && b > a);
  const calls = [], toasts = [];
  const NTF = {items, popType: 'all'};
  const ctx = vm.createContext({NTF, S: {menuOpen: '', view: 'home'}, currentKey: 'u1', toast: m => toasts.push(m), renderHead() {}, renderMain() {}, ntfPopDraw() {},
    GW: {readAlert: async id => { calls.push(id); if (fail.includes(id)) throw new Error('x'); return {ok: true}; }}});
  vm.runInContext(src.slice(a, b) + '\nthis.ntfMarkRead = ntfMarkRead; this.ntfUnreadIn = ntfUnreadIn; this.ntfPopType = ntfPopType;', ctx);
  return {ctx, calls, toasts, NTF};
}
const al = (id, type, read = false) => ({id, type, title: '알림 ' + id, time: '202611200900', read});

test('읽음 처리: 고른 것만 바꾸고 한 건당 한 번 부르며, 실패한 것은 안 읽음으로 되돌린다', async () => {
  const items = [al('a1xxxxxx', 'MAIL'), al('a2xxxxxx', 'MAIL'), al('a3xxxxxx', 'EAPPROVAL'), al('a4xxxxxx', 'MAIL', true)];
  const m = markCtx(items, {fail: ['a2xxxxxx']});
  const r = await m.ctx.ntfMarkRead(m.ctx.ntfUnreadIn('MAIL'));
  assert.deepEqual([...m.calls].sort(), ['a1xxxxxx', 'a2xxxxxx'], '이미 읽은 것·다른 유형은 부르지 않는다');
  assert.equal(r.ok, 1); assert.equal(r.fail, 1);
  assert.deepEqual(items.map(x => x.read), [true, false, false, true], '실패한 a2는 다시 안 읽음, 다른 유형 a3은 그대로');
  assert.match(m.toasts.join(' '), /1건을 읽음으로 바꿨고 1건은 바꾸지 못했습니다/);
});

test('읽음 처리: ID가 없는 알림과 이미 읽은 알림은 부르지 않고, 연결이 없으면 하지 않는다', async () => {
  const m = markCtx([{type: 'MAIL', title: 'ID 없음', read: false}, al('r1xxxxxx', 'MAIL', true)]);
  const r = await m.ctx.ntfMarkRead(m.NTF.items);
  assert.equal(m.calls.length, 0); assert.equal(r.ok, 0);
  assert.match(m.toasts.join(' '), /읽음으로 바꿀 알림이 없습니다/);
  const n = markCtx([al('n1xxxxxx', 'MAIL')]); n.ctx.GW = {};
  const r2 = await n.ctx.ntfMarkRead(n.NTF.items);
  assert.equal(r2.fail, 1); assert.equal(n.NTF.items[0].read, false, '연결이 없으면 읽음으로 바꾸지 않는다');
});

test('종 팝업: 읽음 단추·유형 칸·모두 읽음·확인 줄', () => {
  const ctx = load([{...alert(1, false), id: 'x1xxxxxx'}, {...alert(2, false, {type: 'EAPPROVAL'}), id: 'x2xxxxxx'}, {...alert(3, true), id: 'x3xxxxxx'}]);
  let html = ctx.ntfPopHtml();
  assert.match(html, /class="ntf-pw"/);
  assert.equal((html.match(/data-act="bellRead"/g) || []).length, 2, '안 읽은 줄에만 읽음 단추');
  assert.match(html, /data-act="bellType" data-v="all"[\s\S]*data-act="bellType" data-v="MAIL"[\s\S]*data-act="bellType" data-v="EAPPROVAL"/);
  assert.match(html, /data-act="bellReadAll"[^>]*>[\s\S]*모두 읽음/);
  ctx.NTF.popType = 'MAIL'; html = ctx.ntfPopHtml();
  assert.doesNotMatch(html, /알림 2/, '유형을 고르면 그 유형만 보인다');
  assert.match(html, /메일 읽음/);
  ctx.NTF.popConfirm = true; html = ctx.ntfPopHtml();
  assert.match(html, /<b>1건<\/b>을 읽음으로 바꿉니다[\s\S]*data-act="bellReadAllYes"[\s\S]*data-act="bellReadAllNo"/);
  ctx.NTF.popType = 'HPD'; ctx.NTF.popConfirm = false; html = ctx.ntfPopHtml();
  assert.match(html, /모두 읽음/, '안 읽은 알림이 없는 유형을 가리키면 전체로 돌아간다');
});

test('종 팝업: 읽음 처리 처리기 연결', () => {
  const ev = handlerSource();
  for (const act of ['bellRead', 'bellType', 'bellReadAll', 'bellReadAllYes', 'bellReadAllNo', 'notificationRead', 'notificationsReadAll']) assert.match(ev, new RegExp(`HOME_ACTS\\.${act} = `), act);
});

