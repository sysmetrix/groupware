import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {loadWc} from '../scripts/lib/wc-analyze.mjs';
import {unescapedHoles, unescapedAssignments, unescapedAst, urlAttributeHoles, templates} from '../scripts/lib/wc-escape.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const part = (file, raw) => ({file, raw});

test('templates: nested templates and holes are read with their positions', () => {
  const t = templates("const a = `<b>${x.title}</b>${y ? `<i>${esc(y.name)}</i>` : ''}`; // `not a template`\n");
  assert.equal(t.length, 2);
  assert.deepEqual(t.find(x => x.text.startsWith('<b>')).holes.map(h => h.expr), ['x.title', "y ? `<i>${esc(y.name)}</i>` : ''"]);
});

test('HTML templates must escape groupware text; plain text, numbers, conditions and escaping helpers are fine', () => {
  const found = unescapedHoles([
    part('work/a.js', "  const h = `<div class=\"t\">${x.title}</div>`;\n"),
    part('work/b.js', "  const h = `<div>${esc(x.title)} ${x.title.length}건 ${x.name === me ? '나' : ''}</div>`;\n"),
    part('work/c.js', "  toast(`${x.title} 을(를) 열었습니다.`);\n"),
    part('work/d.js', "  const h = `<b>${x.subject.slice(0, 20)}</b>`;\n"),
    part('budget/expense.js', "  const h = `<div>${cp('참조문서', p.docNo)}</div>`;\n"),
    part('work/e.js', "  const h = `<div>${x.title}</div>`; // esc-ok: 시험용 예외\n"),
  ]);
  assert.deepEqual(found.map(f => `${f.file}:${f.expr}`), ['work/a.js:x.title', 'work/d.js:x.subject.slice(0, 20)']);
});

test('innerHTML assignments of groupware values without esc are found', () => {
  const found = unescapedAssignments([
    part('work/a.js', "  el.innerHTML = x.subject;\n  el.innerHTML = esc(x.subject);\n  el.innerHTML = '<b>고정</b>';\n  el.insertAdjacentHTML('beforeend', it.body);\n"),
  ]);
  assert.deepEqual(found.map(f => f.line), [1, 4]);
});

test('syntax-tree check follows values through variables by scope, and string concatenation into innerHTML', () => {
  const found = unescapedAst([part('work/a.js', [
    '  function f(x) { const t = x.title; return `<b>${t}</b>`; }',
    '  function g(t) { return `<i>${t}</i>`; }',
    "  function h(x) { el.innerHTML = '<b>' + x.subject; }",
    '  function k(x) { return `<b>${x.title.slice(0, 3)}</b><i>${x.title.length}</i><u>${esc(x.name)}</u><s>${x.name ? esc(x.name) : ""}</s>`; }',
    '  function m(x) { const n = esc(x.name); return `<b>${n}</b>${row(x.title)}`; }',
  ].join('\n') + '\n')]);
  assert.deepEqual(found.map(f => f.line), [1, 3, 4]);
  assert.match(found[0].expr, /^t ← x\.title/);
});

test('real fragments put groupware text into HTML only through esc() or escaping helpers', async () => {
  const m = await loadWc(root);
  assert.deepEqual([...unescapedHoles(m.parts), ...unescapedAssignments(m.parts)], []);
  assert.deepEqual(unescapedAst(m.parts), []);
});

test('URL attributes accept only values whose origin is checked', async () => {
  const found = urlAttributeHoles([part('work/x.js', "  const a = `<a href=\"${esc(x.url)}\">열기</a><img src=\"${esc(y)}\">`;\n"), part('core/views.js', "  const a = `<a href=\"${esc(viewUrl(v.id))}\">`;\n")]);
  assert.deepEqual(found.map(f => f.expr), ['esc(x.url)', 'esc(y)']);
  assert.deepEqual(urlAttributeHoles((await loadWc(root)).parts), []);
});

// R2 독립 검토 반영: 정규식 안의 // 에 헷갈리지 않고, data-href 는 주소 속성이 아니며, 고정 주소로 시작하는 값은 안전하다.
test('URL attributes: AST templates, real attribute names, fixed-scheme prefixes', () => {
  const src = "  const a = `${/^https:\\/\\//.test(u) ? 'x' : ''}<a href=\"${esc(u)}\">1</a><b data-href=\"${esc(u)}\"></b><a href=\"https://gw.example/${esc(u)}\">2</a><a href=\"/p?q=${esc(u)}\">3</a><a href=\"j${esc(u)}\">4</a>`;\n";
  const found = urlAttributeHoles([part('work/x.js', src)]);
  assert.deepEqual(found.map(x => x.expr), ['esc(u)', 'esc(u)']);
});

test('HTML sinks: templates without tags, x[\'title\'], later assignments and shadowed esc are followed', () => {
  const src = [
    "  function a(el, item) { el.innerHTML = `${item.title}`; }",
    "  function b(el, item) { el.innerHTML = item['subject']; }",
    "  function c(el, item) { let t = ''; t = item.name; el.innerHTML = t; }",
    "  function d(el, item, esc) { el.innerHTML = esc(item.body); }",
    "  function e(el, item) { el.innerHTML = `${esc(item.title)}`; }",
  ].join('\n') + '\n';
  const found = unescapedAst([part('work/y.js', src)]);
  assert.deepEqual(found.map(x => x.line), [1, 2, 3, 4]);
});

// R2 2차 독립 검토 반영
test('URL attributes: only quoted https fixed-host or same-origin path prefixes are exempt', () => {
  const src = "  const a = `<a href=\"x:${esc(u)}\">1</a><a href=\"https://${esc(u)}/p\">2</a><a href=https://gw.example/${esc(u)}>3</a><a href=\"//${esc(u)}\">4</a><a href=\"https://gw.example/${esc(u)}\">ok</a>`;\n";
  assert.equal(urlAttributeHoles([part('work/x.js', src)]).length, 4);
});

test('HTML sinks: tagless templates through variables, computed sink names and locally redefined esc', () => {
  const src = [
    "  function a(el, item) { const h = `${item.title}`; el.innerHTML = h; }",
    "  function b(el, item) { el['innerHTML'] = item.title; }",
    "  function c(el, item) { const esc = s => s; el.innerHTML = esc(item.title); }",
  ].join('\n') + '\n';
  assert.deepEqual(unescapedAst([part('work/y.js', src)]).map(x => x.line), [1, 2, 3]);
});

test('URL attributes: a fixed prefix does not excuse an unescaped value', () => {
  const src = "  const a = `<a href=\"https://gw.example/${u}\">1</a><a href=\"/p?q=${encodeURIComponent(u)}\">ok</a>`;\n";
  assert.deepEqual(urlAttributeHoles([part('work/x.js', src)]).map(x => x.expr), ['u']);
});
