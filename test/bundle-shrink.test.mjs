// R2(2026-12): 번들 줄이기 두 가지(typeof 가드 접기, 긴 글자 묶어 압축)가 동작을 바꾸지 않는지 본다.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import zlib from 'node:zlib';
import {analyzeGuards, foldGuards} from '../scripts/lib/guards.mjs';
import {packTopRegex, packLongStrings, packCss, packCssDeflate, readSources, PACK_MIN_CHARS} from '../scripts/live-build.mjs';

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

test('template pieces: fixed text around ${} is packed, order and values stay, tagged and escaped pieces stay', () => {
  const src = [
    "  const log = []; const n = v => { log.push(v); return v; };",
    "  const list = [1, 2].map(i => `<li class=\"row lean wide\" data-i=\"${n(i)}\"><span class=\"title-text\">${i > 1 ? `<b class=\"strong-text\">${n('둘')}</b>` : '하나'}</span></li>`).join('');",
    "  const lines = `<section class=\"first line\">",
    "    <p>${n('x')}</p>",
    "  </section> 끝나는 글자 여러 개`;",
    "  const esc = `줄바꿈을 글자로 적은 조각입니다\\n${1 + 1}`; const tag = (s, v) => s.raw.join('|') + v; const tagged = tag`태그가 붙은 템플릿은 그대로 둔다 ${3} 뒤쪽 글자도 그대로 둔다`;",
    "  this.v = {list, lines, esc, tagged, log};",
  ].join('\n');
  const texts = ['css'], packed = packLongStrings(src, texts, 'test.js');
  assert.ok(texts.length > 5, '고정 글자가 묶음에 들어간다');
  assert.equal(packed.split('\n').length, src.split('\n').length, '줄 번호 그대로');
  assert.ok(packed.includes('tag`태그가 붙은') && packed.includes('적은 조각입니다\\n'), '태그·이스케이프 조각은 그대로');
  assert.deepEqual(fragmentValues(packed, texts), fragmentValues(src, ['css']));
});

test('template pieces: every real screen part restores to the exact same source', async () => {
  let count = 0;
  for (const p of (await readSources()).parts) {
    const texts = ['css'], packed = packLongStrings(p.src, texts, p.file, Infinity); // 따옴표 문자열은 두고 템플릿 조각만 바꾼다
    const back = packed.replace(/\$\{wcPackedText\[(\d+)\]\n*\}/g, (m, i) => { count++; return texts[i]; });
    assert.ok(back === p.src, p.file + ': 되돌린 소스가 원문과 다르다');
  }
  assert.ok(count > 3000, '바꾼 자리 ' + count);
});

test('inflate: stored, fixed and dynamic blocks and long matches all restore', () => {
  const shell = packCssDeflate('가'), at = shell.lastIndexOf(')("'), alphabet = JSON.parse(shell.slice(shell.lastIndexOf(',"') + 1, -1));
  const b85 = z => { const p = Buffer.concat([z, Buffer.alloc((4 - z.length % 4) % 4)]); let s = ''; for (let i = 0; i < p.length; i += 4) { let v = p.readUInt32BE(i), g = ''; for (let j = 0; j < 5; j++) { g = alphabet[v % 85] + g; v = Math.floor(v / 85); } s += g; } return s; };
  const run = z => (len => vm.runInNewContext(shell.slice(0, at) + ')(' + JSON.stringify(b85(z)) + ',' + len + ',' + JSON.stringify(alphabet) + ')'))(zlib.inflateRawSync(z).length);
  const samples = ['a', 'é가😀\n', 'a'.repeat(1000), '반복😀'.repeat(30000), Array.from({length: 40000}, (_, i) => String.fromCodePoint(33 + (i * 7919) % 50000)).join('')];
  for (const s of samples) for (const o of [{level: 0}, {level: 9}, {level: 9, strategy: zlib.constants.Z_FIXED}, {level: 9, strategy: zlib.constants.Z_HUFFMAN_ONLY}, {level: 1, memLevel: 1}]) assert.ok(run(zlib.deflateRawSync(Buffer.from(s), o)) === s, JSON.stringify(o) + ' ' + s.length);
});

// ---------- v1.267: 계산 모듈의 긴 글자와 짧은 한글도 묶는다 ----------
import {assemble, finalizeChunk, CHANGELOG_SHIP, PACK_MIN_BYTES} from '../scripts/live-build.mjs';

test('짧은 한글은 바이트로 재어 묶고, 영문 자리표시와 짧은 글자는 그대로 둔다', () => {
  const src = "  const a = '처리할 결재'; const b = '짧은'; const c = '/*@WC_CSS@*/'; const d = '@@PCSHA@@'; const e = `대기 문서`; this.v = {a, b, c, d, e};";
  const texts = ['css'], packed = packLongStrings(src, texts, 'test.js');
  assert.ok(PACK_MIN_BYTES > 12, '자리표시(12바이트)보다 커야 한다');
  assert.deepEqual(texts.slice(1).sort(), ['처리할 결재'].concat(Buffer.byteLength('대기 문서') >= PACK_MIN_BYTES ? ['대기 문서'] : []).sort());
  assert.ok(packed.includes("'짧은'") && packed.includes("'/*@WC_CSS@*/'") && packed.includes("'@@PCSHA@@'"));
  assert.deepEqual(fragmentValues(packed, texts), fragmentValues(src, ['css']));
});

test('계산 모듈: 배포 번들의 R 은 글자를 묶어도 원문 모듈과 같은 값을 돌려준다', async () => {
  const src = await readSources(), {bundle} = await finalizeChunk(assemble(src, {chunk: true}), {minify: false});
  const mono = assemble(src, {}).bundle;
  const briefingOf = b => { const end = b.indexOf('\n})();\n', b.indexOf('window.BWYFGW_REPORT = Object.freeze(')) + 7, start = b.lastIndexOf('\n(() => {\n', b.indexOf('window.BWYFGW_REPORT = Object.freeze(')) + 1; return b.slice(start, end); };
  const run = b => { const c = {window: {}, console, URL, URLSearchParams, TextEncoder, TextDecoder, Intl}; vm.runInNewContext(briefingOf(b), c); return c.window.BWYFGW_REPORT; };
  const a = run(bundle), m = run(mono), show = v => (typeof v === 'function' ? 'fn' : JSON.stringify(v, (k, x) => (x instanceof RegExp || Object.prototype.toString.call(x) === '[object RegExp]' ? String(x) : Object.prototype.toString.call(x) === '[object Set]' ? [...x] : x)));
  assert.ok(briefingOf(bundle).includes('wcPackedText[') && !briefingOf(mono).includes('wcPackedText['));
  assert.ok(Object.keys(a).length > 500);
  const same = Object.keys(a).filter(k => k in m); // 묶음이 꺼내 쓰려고 남긴 이름은 한 덩어리 조립의 R 에는 없다
  assert.ok(same.length > 500);
  for (const k of same) assert.equal(show(a[k]), show(m[k]), k);
  assert.ok(a.CHANGELOG.length <= CHANGELOG_SHIP);
  for (const [k, ...args] of [['chatSystemPrompt', {}], ['reportAiPrompts', 'formal', '□ 실적'], ['chatErrorHint', 429, '', ''], ['chatIntent', '내일 연차 신청해 줘'], ['chatIntent', '예산 집행 현황 알려줘']]) if (a[k]) assert.equal(JSON.stringify(a[k](...args)), JSON.stringify(m[k](...args)), k);
});

test('긴 정규식: 맨 바깥에서 한 번 만드는 것만 묶고, 되살린 정규식은 원래와 같다', () => {
  const long = '(가나다|라마바|사아자|차카타)\\/[\\w.-]+\\s*=\\s*\\d{2,4}', src = "const A = /" + long + "/giu;\nconst L = [/" + long + "/giu, /짧은/];\nfunction f(x) { return /" + long + "/giu.test(x); }\nconst g = x => /" + long + "/giu.test(x);\n";
  const texts = [''], packed = packTopRegex(src, texts);
  assert.equal(texts.length, 2, '같은 정규식은 한 번만 싣는다');
  assert.equal(packed.match(/new RegExp\(wcPackedText\[1\], 'giu'\)/g).length, 2);
  assert.equal(packed.split('/' + long + '/giu').length - 1, 2, '함수 안의 정규식은 그대로 둔다');
  const run = code => vm.runInNewContext(code + '\n[A, L[0]].map(r => r.source + r.flags + r.test("가나다/a.b = 12"))', {wcPackedText: texts});
  assert.deepEqual([...run(packed)], [...run(src)]);
});
test('배포 조립: 수집기의 긴 글자도 묶고, 되살리면 조회 주소가 그대로 있다', async () => {
  const src = await readSources(), {bundle} = assemble(src, {chunk: true}), {bundle: mono} = assemble(src);
  const at = bundle.indexOf('window.BWYFGW = Object.freeze'), head = bundle.slice(0, at), m = /\n'use strict';const wcPackedText = \(([\s\S]*?)\)\.split\("\\x00"\);/.exec(head);
  assert.ok(m, '묶음은 수집기 범위 안에 따로 있다');
  const texts = vm.runInNewContext('(' + m[1] + ')').split('\0');
  assert.ok(texts.length > 100);
  const urls = s => [...new Set([...s.matchAll(/'(\/[a-z]+\/[a-zA-Z0-9/]{6,})'/g)].map(x => x[1]))], want = urls(src.collector);
  assert.ok(want.length > 40);
  for (const u of want) assert.ok(texts.includes(u) || head.includes("'" + u + "'"), u);
  assert.ok(!mono.slice(0, mono.indexOf('window.BWYFGW = Object.freeze')).includes('wcPackedText'), '시험·검사가 읽는 조립은 원문 그대로다');
  assert.ok(!bundle.includes('BWYFGW_RUN'), '쓰지 않는 옛 북마크 실행 코드는 싣지 않는다');
});
