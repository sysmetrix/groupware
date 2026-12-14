// v1.168(v1.172에서 더 줄임): 글자 크기와 모서리 반경은 정해진 단계만 쓴다(docs/design/principles.md '글자·반경 단계'). 새 값이 필요하면 단계를 먼저 고친다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../src/live', import.meta.url));
const files = [path.join(root, 'wc.css')];
(function walk(d) { for (const e of fs.readdirSync(d, {withFileTypes: true})) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (p.endsWith('.js')) files.push(p); } })(path.join(root, 'wc'));
const text = files.map(f => fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')).join('\n');

const FONT_SCALE = new Set(['12', '13', '14', '16', '20', '24', '34', '44']); // 8단계(v1.172: 18→20, 28→24)
// 반경: 한 값짜리만 본다(여러 값·타원형 꼴은 모양 그리기용이라 제외).
const RADIUS_SCALE = new Set(['0', '4px', '8px', '12px', '999px', '50%', 'var(--r)', 'inherit']); // 4·8·12·알약·원(v1.172: 1→0, 6→8, 10·16→12, --r 12px)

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
// v1.172: 정적 인라인 style="…" 은 자주 쓰는 선언을 공용 클래스(.u-…, wc.css 끝)로 옮겨 497곳에서 줄였다. 새로 늘리지 않는다(필요하면 클래스나 CSS 규칙으로).
test('${} 없는 정적 인라인 style 속성은 170곳 이하', () => {
  let n = 0;
  for (const f of files.filter(f => f.endsWith('.js'))) n += (fs.readFileSync(f, 'utf8').match(/style="[^"$]*"/g) || []).length;
  assert.ok(n <= 170, `정적 인라인 style ${n}곳 (상한 170)`);
});
