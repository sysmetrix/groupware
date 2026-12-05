// R2(2026-12): 번들 줄이기 두 가지(typeof 가드 접기, 긴 글자 묶어 압축)가 동작을 바꾸지 않는지 본다.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {analyzeGuards, foldGuards} from '../scripts/lib/guards.mjs';
import {packLongStrings, packCss, PACK_MIN_CHARS} from '../scripts/live-build.mjs';

test('guards: only function declarations inside a function, declared once, never written, outside blocks fold', () => {
  const src = [
    "(function () {",
    "  function f(){ return 1; }",
    "  if (typeof f === 'function') f();",
    "  'function' == typeof f;",
    "  (typeof f) === 'function' && f();", // 괄호로 범위가 어긋나면 접지 않는다
    "  { function g(){} }",
    "  typeof g === 'function' && g();", // 블록 안 선언은 접지 않는다
    "  const h = () => 1; typeof h !== 'function' || h();", // const 는 TDZ 때문에 접지 않는다
    "  function r(){} r = 0; typeof r === 'function' && r();", // 다시 대입
    "  function d(){} [d] = [0]; typeof d === 'function';", // 구조분해 대입
    "  function o(){} for (o of []); typeof o === 'function';", // for…of 대상
    "  typeof setTimeout === 'function' && 1;",
    "  typeof missingFn === 'function' && missingFn();",
    "})();",
    "function top(){} typeof top === 'function';", // 최상위 함수는 전역 속성이라 접지 않는다
  ].join('\n');
  const out = foldGuards(src).code;
  assert.match(out, /if \(!0\) f\(\);/);
  assert.match(out, /^  !0;$/m);
  assert.match(out, /\(typeof f\) === 'function'/);
  for (const n of ['g', 'h', 'r', 'd', 'o', 'setTimeout', 'top']) assert.match(out, new RegExp('typeof ' + n + ' [!=]== .function.'), n);
  assert.equal(out.split('\n').length, src.split('\n').length, '줄 수 그대로');
  const {missing, guards} = analyzeGuards(src);
  assert.deepEqual(missing, [{name: 'missingFn', count: 1}]);
  assert.equal(guards.find(g => g.name === 'setTimeout').kind, 'browser');
  assert.equal(foldGuards("(function(){ function f(){} eval(''); typeof f === 'function'; })();").folded, 0, 'eval 이 있으면 접지 않는다');
});

test('guards: folded code behaves the same', () => {
  const src = "(function (self) { const out = []; function a(){ out.push('a'); } function b(){ out.push('b'); }\n" +
    "typeof a === 'function' && a(); if (typeof b !== 'function') out.push('x'); else b(); typeof c === 'function' && c();\nself.out = out; })(this);";
  const run = code => { const c = {}; vm.runInNewContext(code, c); return JSON.parse(JSON.stringify(c.out)); };
  assert.deepEqual(run(foldGuards(src).code), run(src));
  assert.equal(foldGuards(src).folded, 2);
});

const fragmentValues = (src, texts) => {
  // 조각(boot 본문)을 실행해 this.v 에 담은 값을 돌려준다. wcPackedText 는 묶음과 같은 배열이다.
  const c = {wcPackedText: texts};
  vm.runInNewContext(`(function boot(){${src}\n}).call(this)`, c);
  return JSON.parse(JSON.stringify(c.v));
};

test('long strings: values round-trip, lines stay, keys/directives/tagged templates/short strings stay', () => {
  const long = 'x'.repeat(PACK_MIN_CHARS);
  const src = [
    "  'use strict';",
    `  const a = '${long}\\n\\'q\\' \\u00e9 한글';`,
    `  const b = "${long} \\"dq\\"";`,
    `  const t = \`${long}\nsecond line\`;`,
    `  const d = \`${long} \${1 + 1}\`;`,
    `  const tag = (s) => s.raw[0]; const e = tag\`${long}\\n\`;`,
    `  const o = {'${long}': 1, k: 'short'};`,
    `  function f() { return'${long}'; }`,
    `  const same = '${long}\\n\\'q\\' \\u00e9 한글';`,
    "  this.v = {a, b, t, d, e, key: Object.keys(o)[0], k: o.k, f: f(), same};",
  ].join('\n');
  const texts = ['css'];
  const packed = packLongStrings(src, texts, 'test.js');
  assert.equal(packed.split('\n').length, src.split('\n').length, '줄 번호 그대로');
  assert.match(packed, /'use strict'/);
  assert.match(packed, /return wcPackedText\[\d+\]/);
  assert.ok(packed.includes(`{'${long}': 1, k: 'short'}`), '객체 키는 그대로');
  assert.ok(packed.includes('tag`'), '태그 붙은 템플릿은 그대로');
  assert.ok(packed.includes('${1 + 1}'), '${} 있는 템플릿은 그대로');
  assert.equal(texts.filter(x => x.startsWith(long + '\n')).length, 2, '같은 글자는 한 번만(따옴표 1, 여러 줄 템플릿 1)');
  assert.deepEqual(fragmentValues(packed, texts), fragmentValues(src, ['css']));
});

test('long strings: delete operands stay; the table name is reserved for the build', () => {
  const long = 'y'.repeat(PACK_MIN_CHARS);
  const texts = ['css'];
  const packed = packLongStrings("  const r = delete '" + long + "';\n  const v = '" + long + "';\n", texts);
  assert.ok(packed.includes("delete '" + long + "'"));
  assert.match(packed, /const v = wcPackedText\[1\]/);
});

test('long strings: packed texts restore exactly through packCss (both encodings)', () => {
  const texts = [':host{all:initial}.a{color:red}', 'a'.repeat(50) + ' ~{ 토큰과 겹치는 글자', '한글 '.repeat(30)];
  const joined = texts.join('\0');
  assert.deepEqual([...vm.runInNewContext(packCss(joined)).split('\0')], texts);
});
