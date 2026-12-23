// 휴대폰: 비서가 열려 있는 동안만 화면 폭을 기기에 맞추고, 닫으면 그룹웨어 문서를 원래대로 돌린다.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const src = readFileSync(new URL('../src/live/wc/core/lifecycle.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const part = src.slice(src.indexOf('  const PHONE_VIEW'), src.indexOf("  window.addEventListener('resize', phoneFab);"));

const box = (over = {}) => { const m = new Map(Object.entries(over)); return {style: {m, getPropertyValue: k => m.get(k)?.[0] || '', getPropertyPriority: k => m.get(k)?.[1] || '', setProperty(k, v, p = '') { if (v) m.set(k, [v, p]); else m.delete(k); }}}; };

function phone({w = 390, h = 844, coarse = true, view = 'width=1280', layout = 1280} = {}) {
  const meta = view === undefined || view === null ? null : {content: view, getAttribute() { return this.content; }, setAttribute(k, v) { this.content = v; }};
  const made = [];
  const document = {
    documentElement: box(), body: box({'overflow-x': ['auto', 'important']}), head: {append: m => made.push(m)},
    querySelector: () => meta,
    createElement: () => ({content: '', gone: false, setAttribute(k, v) { this.content = v; }, remove() { this.gone = true; }}),
  };
  const fab = {style: {}, dataset: {side: 'right'}};
  const ctx = {document, fab, screen: {width: w, height: h}, innerWidth: layout, matchMedia: () => ({matches: coarse})};
  vm.createContext(ctx);
  vm.runInContext(part + '\nthis.api = {phoneFit, phoneFab, phoneIs};', ctx);
  return {...ctx.api, meta, made, document, fab};
}

test('휴대폰에서 열면 기기 폭, 닫으면 원래 폭과 스크롤 설정으로 돌아온다', () => {
  const p = phone();
  p.phoneFit(true); p.phoneFit(true);
  assert.match(p.meta.content, /width=device-width/);
  assert.equal(p.document.body.style.getPropertyValue('overflow-y'), 'hidden');
  p.phoneFit(false); p.phoneFit(false);
  assert.equal(p.meta.content, 'width=1280');
  assert.deepEqual([...p.document.body.style.m], [['overflow-x', ['auto', 'important']]]);
  assert.equal(p.document.documentElement.style.m.size, 0);
});

test('PC와 태블릿, 작은 PC 창은 건드리지 않는다', () => {
  for (const o of [{w: 1366, h: 768, coarse: false}, {w: 820, h: 1180}, {w: 500, h: 800, coarse: false}]) {
    const p = phone(o);
    p.phoneFit(true);
    assert.equal(p.meta.content, 'width=1280');
    p.phoneFit(false);
    assert.equal(p.fab.style.scale, '');
  }
});

test('폭 설정이 없던 문서에는 임시로 넣었다가 뺀다', () => {
  const p = phone({view: null});
  p.phoneFit(true);
  assert.match(p.made[0].content, /device-width/);
  p.phoneFit(false);
  assert.equal(p.made[0].gone, true);
});

test('닫혀 있을 때 여는 단추는 줄어든 만큼 커지고 기기 폭이면 그대로다', () => {
  const small = phone(); small.phoneFit(false);
  assert.equal(small.fab.style.scale, '3.00');
  const same = phone({layout: 390}); same.phoneFit(false);
  assert.equal(same.fab.style.scale, '');
});
