import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {GW_SEL_SRC} from './lib/storage.mjs';
const src = readFileSync(new URL('../src/live/wc/attendance/request.js', import.meta.url), 'utf8');
const start = src.indexOf('  async function attPickBinder('), end = src.indexOf('  async function fillAttendanceForm(', start);
const run = vm.runInNewContext(GW_SEL_SRC + '\n(' + src.slice(start, end).trim() + ')', {waitFor: async fn => { for (let i=0;i<5;i++) { const result=fn(); if (result) return result; } return null; }});
const target = '근무상황부(전략기획부)';
function fixture(opts = {}) {
  let expanded = !opts.collapsed, selected = '', applied = 0, clicks = 0, closed = false;
  const el = (text = '') => ({innerText:text, textContent:text, children:[], shown:true});
  const input = {value:opts.initial || ''}, heading = el('기록물철선택'), label = el('선택한 기록물철 정보');
  const cell = el();
  const table = {...el(), querySelectorAll: s => s === 'td' ? (selected ? [Object.assign(cell,{innerText:selected})] : []) : []};
  const section = {...el(), querySelector: s => s === 'table' ? table : null, querySelectorAll: s => s === 'table' ? [table] : []};
  label.parentElement = section; label.compareDocumentPosition = () => 4;
  const expander = {...el(), getAttribute: () => 'icon-tree-arrow-close-normal.png', click(){}, dispatchEvent(event){ if (event.type === 'mousedown') expanded = true; }}; // 실제처럼 mousedown 에서만 펼친다
  const parent = {...el('근무상황부'), closest: () => ({querySelector: () => expander})};
  const item = {...el(target), dispatchEvent(event){ if (event.type === 'mousedown') { clicks++; if (!opts.noSelection) selected = opts.wrongSelection || target; } }};
  const other = el('근무상황부(경영지원부)');
  const apply = {...el('반영'), click(){ applied++; if (!opts.keepOpen) closed = true; if (!opts.wrongInput) input.value = target + (opts.period ? '(5년)' : ''); }};
  const data = {querySelectorAll: s => s === 'button' ? [parent,...(expanded ? [item, other, ...(opts.duplicate ? [item] : [])] : [])] : []};
  const outer = {...el(), querySelector: s => s === '.dialog_data' ? data : null, querySelectorAll: s => s === 'h1' ? [heading] : s === '*' ? [label] : s === 'button' ? [apply, ...(opts.duplicateApply ? [apply] : [])] : []};
  section.parentElement = outer;
  const content = {...el(), parentElement:outer};
  const doc = {defaultView: {MouseEvent: class { constructor(type) { this.type = type; } }}, querySelectorAll: s => s === '.dialog_content' ? [content] : []};
  const vis = x => x === outer ? !closed : x.shown;
  return {doc,input,vis, get applied(){return applied;},get clicks(){return clicks;}};
}
async function select(f) { return run(f.doc,f.input,target,f.vis,()=>{}); }
test('실제 outer 구조에서 접힌 부모를 펼치고 표 확인 후 반영', async () => {
  for (const collapsed of [true,false]) { const f = fixture({collapsed}); assert.equal(await select(f),true); assert.equal(f.clicks,1); assert.equal(f.applied,1); assert.equal(f.input.value,target); }
});
test('실제 화면의 보존기간 접미사를 허용한다', async () => { const f=fixture({period:true}); assert.equal(await select(f),true); assert.equal(f.input.value,target+'(5년)'); });
test('동일한 트리 항목이 여럿이면 클릭하지 않음', async () => { const f=fixture({duplicate:true}); await assert.rejects(select(f),/유일하게/); assert.equal(f.clicks,0); assert.equal(f.applied,0); });
test('선택 정보 표가 비었거나 다른 이름이면 반영하지 않음', async () => {
  for (const o of [{noSelection:true},{wrongSelection:'근무상황부(경영지원부)'}]) { const f=fixture(o); await assert.rejects(select(f),/정보 표/); assert.equal(f.applied,0); }
});
test('반영 버튼은 유일해야 하며 닫힘과 정확한 입력값 둘 다 필요', async () => {
  const dup=fixture({duplicateApply:true}); await assert.rejects(select(dup),/반영 버튼/); assert.equal(dup.applied,0);
  for (const o of [{keepOpen:true},{wrongInput:true,initial:target+' 복사본'}]) { const f=fixture(o); assert.equal(await select(f),false); assert.equal(f.applied,1); }
});
