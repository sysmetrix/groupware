import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {assemble, packCss, packCssDeflate} from '../scripts/live-build.mjs';

test('셸 문자열과 CSS를 그대로 복원하고 동적 표현·이스케이프는 거부한다', () => {
  const css = ':host{all:initial}', html = '<p title="도움말">한글 &amp; Ω</p>\n다음 줄';
  const marker = '/*@WC_TEXT@*/';
  const make = textSource => assemble({collector: '', briefing: '', css,
    template: `(() => {\n  /*@WC_PARTS@*/\n})();`,
    parts: Array.from({length: 10}, (_, i) => ({file: `part${i}.js`, src: i === 0
      ? `const first = ${marker}\`\`;` : i === 9
        ? `result.push(first, '/*@WC_CSS@*/', ${textSource}, \`dyn:\${1+2}\`);` : ''})),
  }).workcenter;
  const result = [];
  vm.runInNewContext(make(marker + '`' + html + '`'), {result});
  assert.deepEqual(result, ['', css, html, 'dyn:3']);
  assert.throws(() => make(marker + '`x${danger()}`'), /dynamic WC_TEXT/);
  assert.throws(() => make(marker + '`a\\nb`'), /invalid WC_TEXT/);
  assert.throws(() => make(marker + '`a\0b`'), /separator collision/);
});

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

test('deflate 포장은 한글·따옴표·역슬래시·백틱·줄바꿈·이모지가 섞인 큰 CSS를 그대로 복원한다', () => {
  const rules = Array.from({length: 3000}, (_, i) => `.row-${i % 97} .cell-${i}{content:"한글 ${i} \\"따옴표\\" ā";padding:${i % 13}px;color:var(--muted)}`).join('');
  const css = ':host{all:initial}' + rules + '\u{1F600}\u2028\u2029\\`${x}</style>&amp;\r\n\0';
  const expr = packCssDeflate(css);
  assert.equal(vm.runInNewContext(expr), css);
  assert.equal(packCssDeflate(css), expr, '같은 입력은 같은 출력');
  assert.equal(vm.runInNewContext(packCss(css)), css);
  assert.ok(Buffer.byteLength(packCss(css)) <= Buffer.byteLength(expr));
  assert.ok(Buffer.byteLength(expr) < Buffer.byteLength(css) / 4, '반복 CSS는 크게 줄어야 한다');
});

test('압축이 안 되는 입력과 짝 없는 서로게이트도 원문을 바꾸지 않는다', () => {
  let seed = 7;
  const noise = Array.from({length: 4000}, () => String.fromCharCode(33 + (seed = (seed * 1103515245 + 12345) % 2147483648) % 90)).join('');
  for (const css of [':host{all:initial}', ':host{all:initial}' + noise, 'a'.repeat(70000)]) {
    assert.equal(vm.runInNewContext(packCssDeflate(css)), css);
    assert.equal(vm.runInNewContext(packCss(css)), css);
  }
  const lone = ':host{all:initial}.a{content:"\ud800"}';
  assert.throws(() => packCssDeflate(lone), /mismatch/);
  assert.equal(vm.runInNewContext(packCss(lone)), lone);
});
