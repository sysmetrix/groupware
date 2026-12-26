import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, mkdtempSync, writeFileSync, rmSync, existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import {GW_SEL_SRC} from './lib/storage.mjs';

const chrome = [process.env.CHROME_PATH, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => p && existsSync(p));
const src = readFileSync(new URL('../src/live/wc/attendance/request.js', import.meta.url), 'utf8');
const start = src.indexOf('  async function attPickBinder('), end = src.indexOf('  async function fillAttendanceForm(', start);

test('실제 DOM에서 비동기 트리 로딩, 확장, 중복과 선택 반영을 검증', {skip: !chrome, timeout: 60000}, () => {
  const dir = mkdtempSync(join(tmpdir(), 'att-binder-'));
  try {
    const html = `<!doctype html><meta charset="utf-8"><body><pre id="result">pending</pre><script>
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const waitFor = async (pred, ms = 8000, step = 150) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const r = pred(); if (r) return r; await wait(step); } return null; };
${GW_SEL_SRC}
${src.slice(start, end)}
const name = '근무상황부(전략기획부)';
async function scenario(mode) {
  const host = document.createElement('div'); document.body.append(host);
  host.innerHTML = '<input><div class="outer"><div class="dialog_content"><h1>기록물철선택</h1><div class="dialog_data"></div><section><div>선택한 기록물철 정보</div><table><tbody></tbody></table></section><button class="apply">반영</button></div></div>';
  const input = host.querySelector('input'), outer = host.querySelector('.outer'), data = host.querySelector('.dialog_data');
  let expand = 0, clicked = 0, applied = 0;
  const addItem = () => { const b = document.createElement('button'); b.textContent = name; b.onmousedown = () => { clicked++; setTimeout(() => { host.querySelector('tbody').innerHTML = '<tr><td>' + (mode === 'wrong' ? '다른 철' : name) + '</td></tr>'; }, 170); }; data.append(b); };
  const addParent = () => { const n = document.createElement('div'); n.dataset.treeNodeKey = 'parent'; n.innerHTML = '<img class="OBTTreeView_expander_x" src="icon-tree-arrow-' + (mode === 'expanded' ? 'open' : 'close') + '-normal.png"><button>근무상황부</button>'; data.append(n); n.querySelector('img').onmousedown = () => { expand++; /* 실제 OBTTreeView 처럼 mousedown 에서만 펼친다 */ n.querySelector('img').setAttribute('src','icon-tree-arrow-open-normal.png'); setTimeout(addItem, 450); }; };
  host.querySelector('.apply').onclick = () => { applied++; input.value = mode === 'wrongInput' ? name + ' 복사본' : name; outer.hidden = true; };
  if (mode === 'collapsed') setTimeout(addParent, 350);
  if (mode === 'expanded') { setTimeout(addParent, 350); setTimeout(addItem, 1250); }
  if (mode === 'initial') setTimeout(() => { addParent(); addItem(); }, 500);
  if (mode === 'lateDuplicate') { setTimeout(addItem, 200); setTimeout(addItem, 380); }
  if (mode === 'wrong' || mode === 'wrongInput') setTimeout(addItem, 100);
  let result, error = '';
  try { result = await attPickBinder(document, input, name, el => !el.hidden && !el.closest('[hidden]'), () => {}); } catch (e) { error = e.message; }
  host.remove(); return {mode, result, error, expand, clicked, applied, value:input.value};
}
(async () => { const results = []; for (const mode of ['initial','collapsed','expanded','lateDuplicate','wrong','wrongInput']) results.push(await scenario(mode)); document.querySelector('#result').textContent = JSON.stringify(results); })().catch(e => { document.querySelector('#result').textContent = 'ERROR:' + e.stack; });
</script></body>`;
    const file = join(dir, 'test.html'); writeFileSync(file, html);
    const result = spawnSync(chrome, ['--headless', '--disable-gpu', '--no-sandbox', '--disable-extensions', `--user-data-dir=${join(dir, 'profile')}`, '--virtual-time-budget=40000', '--dump-dom', pathToFileURL(file).href], {encoding:'utf8', timeout:50000});
    assert.equal(result.status, 0, result.stderr);
    const match = result.stdout.match(/<pre id="result">([^<]*)<\/pre>/); assert.ok(match, result.stdout);
    const results = JSON.parse(match[1]);
    for (const [i, mode] of ['initial','collapsed','expanded'].entries()) { assert.equal(results[i].mode, mode); assert.equal(results[i].result, true, JSON.stringify(results[i])); assert.equal(results[i].clicked, 1); assert.equal(results[i].applied, 1); assert.equal(results[i].expand, mode === 'collapsed' ? 1 : 0); assert.equal(results[i].value, '근무상황부(전략기획부)'); }
    assert.match(results[3].error, /유일하게/); assert.equal(results[3].clicked, 0); assert.equal(results[3].applied, 0);
    assert.match(results[4].error, /정보 표/); assert.equal(results[4].applied, 0);
    assert.equal(results[5].result, false); assert.equal(results[5].applied, 1);
  } finally { rmSync(dir, {recursive:true, force:true, maxRetries:5, retryDelay:200}); }
});
