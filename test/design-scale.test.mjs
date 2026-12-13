// v1.168: 글자 크기와 모서리 반경은 정해진 단계만 쓴다(docs/design/principles.md '글자·반경 단계'). 새 값이 필요하면 단계를 먼저 고친다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../src/live', import.meta.url));
const files = [path.join(root, 'wc.css')];
(function walk(d) { for (const e of fs.readdirSync(d, {withFileTypes: true})) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (p.endsWith('.js')) files.push(p); } })(path.join(root, 'wc'));
const text = files.map(f => fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')).join('\n');

const FONT_SCALE = new Set(['12', '13', '14', '16', '18', '20', '24', '28', '34', '44']);
// 반경: 한 값짜리만 본다(여러 값·타원형 꼴은 모양 그리기용이라 제외).
const RADIUS_SCALE = new Set(['0', '1px', '4px', '6px', '8px', '10px', '12px', '16px', '999px', '50%', 'var(--r)', 'inherit']);

test('글자 크기는 정해진 10단계(px)만 쓴다', () => {
  const bad = new Set();
  for (const m of text.matchAll(/font-size:\s*([\d.]+)px/g)) if (!FONT_SCALE.has(m[1])) bad.add(m[1]);
  assert.deepEqual([...bad], [], '단계 밖 글자 크기');
});

test('모서리 반경(한 값)은 정해진 단계만 쓴다', () => {
  const bad = new Set();
  for (const m of text.matchAll(/border-radius:\s*([^;}"'`!\s]+)(?=\s*[;}"'`!])/g)) if (!RADIUS_SCALE.has(m[1])) bad.add(m[1]);
  assert.deepEqual([...bad].filter(v => !/[\s/]/.test(v)), [], '단계 밖 반경');
});