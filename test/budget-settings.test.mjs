import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {LS_SRC, OWNERS_SRC} from './lib/storage.mjs';

const source = readFileSync(new URL('../src/live/wc/settings/report-settings.js', import.meta.url), 'utf8');
const fn = source.slice(source.indexOf('  function settingsSaveStatus('), source.indexOf('  function resetDoneMarks()'));
function fixture(rows, result = true) {
  const inputs = rows.flatMap((row, i) => Object.entries(row).map(([b, value]) => ({dataset: {i: String(i), b}, value})));
  const original = [{project: 'OLD', label: '기존', filter: '1'}, {project: 'KEEP', label: '', filter: ''}];
  const S = {settings: {budget: original}, budget: {table: {cached: true}}};
  const messages = [], flags = new Set(['on']); let calls = 0;
  const saved = {classList: {add: v => flags.add(v), remove: v => flags.delete(v)}};
  const context = {S, root: {querySelectorAll: () => inputs}, $: () => saved, toast: v => messages.push(v), saveLocal: () => { calls++; return result; }, setTimeout: () => 1, clearTimeout: () => {}};
  const save = runInNewContext(`(function() { ${LS_SRC}\n${OWNERS_SRC}\n${fn}; return saveBudgetRows; })()`, context);
  return {save, S, original, inputs, messages, flags, saved, get calls() { return calls; }};
}
test('invalid or blank project preserves every existing row and input without saving', () => {
  for (const project of ['', '  ', 'bad-code', '코드!']) {
    const f = fixture([{project: 'NEW', label: '변경', filter: ''}, {project, label: '입력 중', filter: 'x'}]);
    const before = JSON.stringify(f.inputs); f.save();
    assert.strictEqual(f.S.settings.budget, f.original);
    assert.deepEqual(f.S.budget.table, {cached: true});
    assert.equal(JSON.stringify(f.inputs), before);
    assert.equal(f.calls, 0); assert.match(f.messages[0], /사업 코드/);
  }
});
test('valid rows save together and trim fields', () => {
  const f = fixture([{project: ' A201 ', label: ' 이름 ', filter: ' 1 '}, {project: '사업2', label: '', filter: ''}]);
  f.save(); assert.equal(f.calls, 1); assert.equal(f.S.budget.table, null);
  assert.equal(JSON.stringify(f.S.settings.budget), JSON.stringify([{project:'A201', filter:'1', label:'이름'}, {project:'사업2', filter:'', label:''}]));
  assert.equal(f.flags.has('on'), true); assert.equal(f.messages.length, 0);
});
test('storage failure is reported without a saved indicator or clearing input', () => {
  const f = fixture([{project: 'A201', label: '입력', filter: ''}], false); const before = JSON.stringify(f.inputs);
  f.save(); assert.equal(f.calls, 1); assert.match(f.S.settings.budget[0].project, /OLD/);
  assert.match(f.saved.textContent, /저장 실패/); assert.doesNotMatch(f.saved.textContent, /^저장됨$/);
  assert.match(f.messages[0], /저장하지 못/); assert.equal(JSON.stringify(f.inputs), before);
});
test('zero rows are deliberately saved as empty', () => {
  const f = fixture([]); f.save(); assert.equal(f.calls, 1); assert.equal(f.S.settings.budget.length, 0);
});
const importFn = source.slice(source.indexOf('  async function settingsImport('), source.indexOf('\n  function saveBudgetRows()'));
function importFixture(read, saveResult = true, initialKey = 'A') {
  const messages = []; let key = initialKey, calls = 0, parsed = 0;
  const context = {currentKey: 'A', getUserKey: () => key, S: {settings: {}, raw: false}, R: {setxParse: () => { parsed++; return {ok: true, changed: [{key: 'theme', label: '설정'}], skipped: [], patch: {theme: 'dark'}}; }}, toast: m => messages.push(m), confirm: () => true, localBaseline: {settings: {}}, DEFAULT_SETTINGS: {}, mergeLocal: (base, local, remote) => ({...remote, ...local}), getPrefix: () => 'A:', localStorage: {getItem: () => null, setItem: () => { calls++; if (!saveResult) throw new Error('quota'); }}, bc: null, applyLook() {}, schedule() {}, renderNav() {}, renderHead() {}, renderMain() {}};
  const run = runInNewContext(`(function() { ${LS_SRC}\n${OWNERS_SRC}\n${importFn}; return settingsImport; })()`, context);
  return {run, messages, context, setKey: v => {key = v;}, get calls() {return calls;}, get parsed() {return parsed;}};
}
test('settings import stops if account changes during file read', async () => {
  let resolve; const promise = new Promise(r => { resolve = r; });
  const f = importFixture(); const run = f.run({files: [{size: 1, text: () => promise}], value: 'file'});
  f.setKey('B'); resolve('{}'); await run;
  assert.equal(f.parsed, 0); assert.equal(f.calls, 0); assert.match(f.messages[0], /계정이 변경/);
});
test('settings import refuses an already mismatched account', async () => {
  const f = importFixture(null, true, 'B'); await f.run({files: [{size: 1, text: () => '{}'}], value: 'file'});
  assert.equal(f.parsed, 0); assert.equal(f.calls, 0); assert.match(f.messages[0], /계정이 변경/);
});
test('settings import does not report success when save fails', async () => {
  const f = importFixture(null, false); await f.run({files: [{size: 1, text: async () => '{}'}], value: 'file'});
  assert.equal(f.calls, 1); assert.match(f.messages[0], /저장하지 못/); assert.equal(f.messages.some(m => /가져왔습니다/.test(m)), false);
});

test('settings import stops if account changes during preview', async () => {
  const f = importFixture(); f.context.confirm = () => { f.setKey('B'); return true; };
  await f.run({files: [{size: 1, text: async () => '{}'}], value: 'file'});
  assert.equal(f.calls, 0); assert.equal(f.context.S.settings.theme, undefined); assert.match(f.messages[0], /계정이 변경/);
});
test('settings import reports skipped invalid settings even when others are unchanged', async () => {
  const f = importFixture(); f.context.R.setxParse = () => ({ok: true, changed: [], skipped: ['화면 테마']});
  await f.run({files: [{size: 1, text: async () => '{}'}], value: 'file'});
  assert.equal(f.calls, 0); assert.match(f.messages[0], /건너뛴 항목: 화면 테마/);
});
test('settings import reports a thrown storage error as failure', async () => {
  const f = importFixture(); f.context.localStorage.getItem = () => { throw new Error('storage'); };
  await f.run({files: [{size: 1, text: async () => '{}'}], value: 'file'});
  assert.match(f.messages[0], /저장하지 못/); assert.equal(f.messages.some(m => /가져왔습니다/.test(m)), false);
});


test('settings export blocks changed accounts and reports download errors', () => {
  const exportFn = source.slice(source.indexOf('  function settingsExport()'), source.indexOf('  async function settingsImport('));
  let key = 'B', calls = 0; const messages = [];
  const context = {currentKey: 'A', getUserKey: () => key, S: {settings: {}}, VERSION: '1', R: {setxFileName: () => 'settings.json', setxBuild: () => '{}'}, download: () => { calls++; throw new Error('download'); }, toast: m => messages.push(m)};
  const run = runInNewContext(`(function() { ${LS_SRC}\n${OWNERS_SRC}\n${exportFn}; return settingsExport; })()`, context);
  run(); assert.equal(calls, 0); assert.match(messages.pop(), /계정이 변경/);
  key = 'A'; run(); assert.equal(calls, 1); assert.match(messages.pop(), /내보내지 못/);
});


test('failed settings write leaves runtime, baseline and other pending data untouched', async () => {
  const f = importFixture(null, false); const before = {theme: 'light', budget: [{project: 'A1'}]};
  f.context.S.settings = before; f.context.localBaseline.settings = {theme: 'light'}; f.context.S.todos = ['unsaved'];
  await f.run({files: [{size: 1, text: async () => '{}'}], value: 'file'});
  assert.strictEqual(f.context.S.settings, before); assert.equal(before.theme, 'light');
  assert.equal(f.context.localBaseline.settings.theme, 'light'); assert.deepEqual(f.context.S.todos, ['unsaved']);
  assert.match(f.messages.at(-1), /다른 자료는 저장하지 않았습니다/);
});
test('successful import writes settings only and keeps unrelated pending edits', async () => {
  const f = importFixture(); const writes = []; f.context.S.todos = ['unsaved'];
  f.context.localStorage.getItem = () => JSON.stringify({theme: 'light', navMore: true});
  f.context.localStorage.setItem = (key, value) => writes.push([key, JSON.parse(value)]);
  await f.run({files: [{size: 1, text: async () => '{}'}], value: 'file'});
  assert.equal(writes.length, 1); assert.equal(writes[0][0], 'A:settings');
  assert.equal(writes[0][1].theme, 'dark'); assert.equal(writes[0][1].navMore, true);
  assert.equal(f.context.S.settings.theme, 'dark'); assert.equal(f.context.localBaseline.settings.theme, 'dark');
  assert.deepEqual(f.context.S.todos, ['unsaved']);
});

test('corrupt or unreadable saved settings are not overwritten', async () => {
  for (const stored of ['{bad', null]) {
    const f = importFixture(); let writes = 0;
    f.context.localStorage.getItem = () => { if (stored === null) throw new Error('read'); return stored; };
    f.context.localStorage.setItem = () => { writes++; };
    await f.run({files: [{size: 1, text: async () => '{}'}], value: 'file'});
    assert.equal(writes, 0); assert.equal(f.context.S.settings.theme, undefined);
    assert.match(f.messages.at(-1), /저장하지 못/);
  }
});
