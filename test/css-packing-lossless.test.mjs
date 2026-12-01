import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {packCss} from '../scripts/live-build.mjs';

test('CSS 사전은 기존 토큰이 포함된 반복 구간도 정확히 복원한다', () => {
  const css = Array.from({length: 80}, (_, i) => `.item-${i}{background:var(--bg-subtle);color:var(--muted);padding:12px 16px}`).join('');
  const expr = packCss(css);
  assert.equal(vm.runInNewContext(expr), css);
  assert.ok(Buffer.byteLength(expr) < Buffer.byteLength(JSON.stringify(css)), '반복 CSS가 원문보다 작아야 한다');
});

test('원문에 확장 토큰 후보가 있어도 CSS를 변경하지 않는다', () => {
  const css = '.x{content:"āĂą";color:var(--muted)}'.repeat(20);
  assert.equal(vm.runInNewContext(packCss(css)), css);
});
