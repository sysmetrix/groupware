// 위험한 동작의 확인: 화면에서 누르면 앱 확인창, 덮개 창 안에서 누르면 그 창을 지우지 않도록 브라우저 확인창(v1.51 UI 패턴 점검 1번).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {handlerSource} from './lib/handlers.mjs';

const read = f => readFileSync(new URL('../src/live/wc/' + f, import.meta.url), 'utf8');
const ov = read('core/overlays.js');
const pick = (src, name) => { const i = src.indexOf(`function ${name}(`); let d = 0; for (let k = src.indexOf('{', i); k < src.length; k++) { if (src[k] === '{') d++; else if (src[k] === '}' && --d === 0) return src.slice(i, k + 1); } throw new Error(name); };

test('confirmAct uses the in-app dialog on the page and the browser dialog inside an overlay', async () => {
  const calls = [];
  const ctx = {askConfirm: async (...a) => { calls.push(['app', ...a]); return true; }, confirm: m => { calls.push(['native', m]); return false; }};
  vm.createContext(ctx);
  vm.runInContext('async ' + pick(ov, 'confirmAct') + '; globalThis.f = confirmAct;', ctx);
  assert.equal(await ctx.f({closest: () => null}, '지우기', '지울까요?', '지우기', true), true);
  assert.deepEqual(calls[0], ['app', '지우기', '지울까요?', '지우기', true]);
  assert.equal(await ctx.f({closest: sel => (sel === '#overlay' ? {} : null)}, '지우기', '지울까요?'), false);
  assert.deepEqual(calls[1], ['native', '지울까요?']);
});

test('the dialog keeps line breaks, names its action and is announced as an alert dialog', () => {
  const body = pick(ov, 'askConfirm');
  assert.match(body, /role="alertdialog"/);
  assert.match(body, /aria-describedby="cfMsg"/);
  assert.match(body, /white-space:pre-line/);
  assert.match(body, /\$\('#cfNo'\)\?\.focus\(\)/); // 취소에 먼저 포커스
  const ev = handlerSource();
  for (const label of ['미리보기 캐시 지우기', '다른 계정 자료 지우기', '내 자료 모두 지우기', '이전 초안으로 바꾸기', '작업 기록 지우기']) assert.ok(ev.includes(`cAct(el, '${label}'`), label);
});
