import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {loadWc} from '../scripts/lib/wc-analyze.mjs';
import {unescapedHoles, unescapedAssignments, templates} from '../scripts/lib/wc-escape.mjs';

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

test('real fragments put groupware text into HTML only through esc() or escaping helpers', async () => {
  const m = await loadWc(root);
  assert.deepEqual([...unescapedHoles(m.parts), ...unescapedAssignments(m.parts)], []);
});
