import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const overlays = readFileSync(new URL('../src/live/wc/core/overlays.js', import.meta.url), 'utf8');
const ucode = overlays.slice(overlays.indexOf('  let docNoRequest'), overlays.indexOf('  async function makeWeekly()'));
function ui(docs, preview) {
  const opened = [], out = {innerHTML: ''}, calls = [];
  const S = {sel: {type: 'ledger', row: {}}, view: 'budget', pane: {url: ''}, a: {approval: {lists: {mySubmitted: {docs}}}}, apMore: {}};
  const ctx = {S, currentKey: 'u', $: () => out, esc: s => String(s), toast() {}, GW: {docPreview: async a => { calls.push(a); return preview || {found: false}; }}, openUrl: (url, o) => { opened.push(url); return true; }};
  vm.createContext(ctx); vm.runInContext(ucode + '\nthis.run=findAndOpenDocByTitle;this.byNo=findAndOpenDocNo;', ctx);
  return {run: ctx.run, byNo: ctx.byNo, S, opened, out, calls};
}
const d = (id, title, date = '2026-12-11') => ({docId: id, title, date, url: 'https://gw.bwyf.or.kr/#popup?diKeyCode=' + id});
test('문서번호가 없는 결의는 내 결재 목록에서 같은 제목 하나를 바로 연다', async () => {
  const h = ui([d('1', '2026년 유스 거버넌스 운영물품비 지급'), d('2', '다른 문서')]);
  await h.run('2026년 유스 거버넌스 운영물품비  지급', '2026-12-11'); assert.deepEqual(h.opened, ['https://gw.bwyf.or.kr/#popup?diKeyCode=1']); assert.equal(h.calls.length, 0);
});
test('같은 제목이 여럿이면 결의일과 같은 날짜 문서만 연다, 날짜로도 못 가르면 열지 않는다', async () => {
  const docs = [d('1', '회의비 지급', '2026-12-02'), d('2', '회의비 지급', '2026-12-05')];
  const a = ui(docs); await a.run('회의비 지급', '2026-12-05'); assert.deepEqual(a.opened, ['https://gw.bwyf.or.kr/#popup?diKeyCode=2']);
  const b = ui(docs); await b.run('회의비 지급', '2026-12-09'); assert.equal(b.opened.length, 0); assert.match(b.out.innerHTML, /여러 건/);
});
test('목록에 없으면 통합검색을 쓰고, 그래도 없으면 이유를 알린다', async () => {
  const a = ui([], {found: true, title: 'T', url: 'https://gw.bwyf.or.kr/#popup?diKeyCode=9'}); await a.run('T', '2026-12-11'); assert.equal(a.opened.length, 1); assert.equal(a.calls[0].year, '2026');
  const b = ui([]); await b.run('T', '2026-12-11'); assert.equal(b.opened.length, 0); assert.match(b.out.innerHTML, /내 상신문서/);
});
test('원장 줄 처리기는 문서번호가 없으면 제목으로 찾는다', () => {
  assert.match(readFileSync(new URL('../src/live/wc/budget/actions.js', import.meta.url), 'utf8'), /!r\.docNo && typeof findAndOpenDocByTitle === 'function' \? \(\) => findAndOpenDocByTitle\(r\.desc, r\.date\)/);
});test('이미 읽어 둔 내 결재 목록에 같은 문서번호가 하나면 검색 없이 바로 연다', async () => {
  const docs = [{...d('1', '임차비 지급', '2026-12-04'), docNo: '전략경영실-8871'}, {...d('2', '다른', '2026-12-04'), docNo: '전략경영실-1'}];
  const h = ui(docs); h.S.sel = {type: 'ledger', row: {date: '2026-12-04'}};
  await h.byNo('전략경영실-8871', '임차비 지급', '2026-12-04'); assert.deepEqual(h.opened, ['https://gw.bwyf.or.kr/#popup?diKeyCode=1']); assert.equal(h.calls.length, 0);
});
test('찾는 동안에는 이전 정보 화면 대신 진행 표시만 보인다', () => {
  const pane = readFileSync(new URL('../src/live/wc/work/detail-pane.js', import.meta.url), 'utf8');
  assert.match(pane, /S\.pane\.finding && S\.pane\.finding === S\.sel && !S\.pane\.url \? '<div id="docNoResult"[^']*원본 문서를 찾는 중/);
  const act = readFileSync(new URL('../src/live/wc/budget/actions.js', import.meta.url), 'utf8');
  assert.match(act, /S\.pane\.finding = find \? sel : null; renderPane\(\)/);
  assert.match(act, /못 ?찾았을 때만 정보와 이유를 보인다/);
});