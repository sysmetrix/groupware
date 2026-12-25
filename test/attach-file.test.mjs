// 기안 창에 파일 붙이기(v1.237): 숨은 파일 칸에 넣고, 목록과 임시저장된 문서의 첨부 개수로 확인한다
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {GW_SEL_SRC} from './lib/storage.mjs';
const read = p => readFileSync(new URL('../src/live/wc/' + p, import.meta.url), 'utf8');
function setup({names = [], inputs = 1, take = true, dialog = '', live = () => true} = {}) {
  const rows = names.map(title => ({title})), dlgs = [], got = []; let changed = 0;
  const inp = {files: null, dispatchEvent() { changed++; if (dialog) dlgs.push({innerText: dialog}); if (take) for (const x of this.files) { got.push(x); rows.push({title: x.name.replace(' ', '  ') + '(1 KB)'}); } }};
  const w = {DataTransfer: class { constructor() { this.files = []; this.items = {add: x => this.files.push(x)}; } }, File, Event: class {}};
  const ctx = {allDlgs: () => dlgs, guardLive: g => !g || g(), guardStopped: () => ({ok: false, detail: '중단'}), waitFor: async p => p()};
  vm.createContext(ctx); vm.runInContext(GW_SEL_SRC + '\n' + read('drafting/attach-file.js') + '\nthis.sel = GW_SEL;', ctx);
  const d = {querySelectorAll: s => (s === ctx.sel.fileNames ? rows : s === ctx.sel.fileInput ? Array(inputs).fill(inp) : [])};
  return {got, count: () => changed, many: l => ctx.attachDraftFiles({contentDocument: d, contentWindow: w}, l, live), run: file => ctx.attachDraftFile({contentDocument: d, contentWindow: w}, file, live)};
}
const file = (name = '모의 결과보고.hwpx') => new File([new Uint8Array(2048)], name);
test('파일 칸에 넣고 목록에 오른 것을 확인한다. 이미 있으면 두 번 넣지 않는다', async () => {
  const a = setup({names: ['다른 파일.pdf(3 KB)']}), r = await a.run(file()); assert.equal(r.ok, true); assert.match(r.detail, /모의 결과보고\.hwpx \(2KB\)/); assert.equal(a.got[0].name, '모의 결과보고.hwpx'); assert.equal(a.got[0].size, 2048);
  const b = setup({names: ['모의 결과보고.hwpx(2 KB)']}); assert.match((await b.run(file())).detail, /이미/); assert.equal(b.count(), 0);
});
test('여러 파일은 하나씩 확인하며 붙이고, 막히면 어느 파일인지 말하고 멈춘다', async () => {
  const a = setup(), r = await a.many([file('가.hwpx'), file('나.pdf')]); assert.equal(r.ok, true); assert.match(r.detail, /^2개 · 가\.hwpx \(2KB\), 나\.pdf/); assert.deepEqual(a.got.map(x => x.name), ['가.hwpx', '나.pdf']);
  const bad = {name: '다.pdf', size: 1, slice: () => ({arrayBuffer: async () => { throw new Error('x'); }})}, b = setup(), q = await b.many([file('가.hwpx'), bad, file('라.pdf')]); assert.equal(q.ok, false); assert.match(q.detail, /^다\.pdf: .*먼저 붙은 파일 1개/); assert.equal(b.count(), 1);
});
test('붙지 않았거나 경고가 뜨거나 화면이 바뀌면 성공이라고 하지 않는다', async () => {
  assert.match((await setup({take: false}).run(file())).detail, /목록에 파일이 보이지 않습니다/); assert.equal((await setup({inputs: 0}).run(file())).ok, false);
  const w = await setup({take: false, dialog: '첨부할 수 없는 확장자입니다.'}).run(file()); assert.equal(w.ok, false); assert.match(w.detail, /첨부할 수 없는 확장자/);
  const s = setup({live: () => false}); assert.equal((await s.run(file())).detail, '중단'); assert.equal(s.count(), 0);
  const gone = {name: 'a.hwpx', size: 1, slice: () => ({arrayBuffer: async () => { throw new Error('NotReadable'); }})}, g = setup(); assert.match((await g.run(gone)).detail, /바뀌었거나 옮겨져/); assert.equal(g.count(), 0);
});
test('임시저장: 붙임이 서버에 남은 것까지 보고, 없거나 모르면 확인하라고 한다', async () => {
  const save = async files => { let closed = false, n = 0; const row = {docId: '2', title: '보고', at: '2026-12-25 21:00:00', files}, btn = {innerText: '임시저장', getBoundingClientRect: () => ({width: 9, height: 9}), click() { closed = true; }}; const ctx = {GW: {tempDocs: async () => (n++ ? [row] : [])}, AUTO: {}, location: {origin: ''}, wait: async () => {}, waitFor: async p => p()}; vm.createContext(ctx); vm.runInContext(GW_SEL_SRC + '\n' + read('drafting/temp-save.js'), ctx); return ctx.tempSaveDoc({querySelectorAll: s => (s === '.topBtn, button' ? [btn] : [])}, () => closed, '보고', null, 1); };
  const ok = await save(1); assert.equal(ok.ok, true); assert.match(ok.detail, /붙임 1개/); const no = await save(0); assert.equal(no.ok, false); assert.match(no.detail, /임시저장은 했지만.*0개/); assert.match((await save(null)).detail, /확인 불가/);
});
test('붙임은 다른 칸을 다 채운 뒤, 임시저장 앞에 넣는다', () => {
  const s = read('drafting/draft-engine.js'), a = s.indexOf("run('참조문서'"), b = s.indexOf("run('붙임 파일'"), c = s.indexOf("run('임시저장'"); assert.ok(a > 0 && a < b && b < c);
});
