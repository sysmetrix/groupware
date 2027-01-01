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
const RADIUS_SCALE = new Set(['0', '4px', '8px', '12px', '999px', '50%', 'var(--r)', 'var(--r-page)', 'var(--r-cell)', 'var(--r-item)', 'inherit']); // 4·8·12·알약·원 + 토큰 네 단계(v1.293: 본문 28·패널 20·메뉴 칸 18·작은 칸 14)

test('글자 크기는 정해진 10단계(px)만 쓴다', () => {
  const bad = new Set();
  for (const m of text.matchAll(/font-size:\s*([\d.]+)px/g)) if (!FONT_SCALE.has(m[1])) bad.add(m[1]);
  assert.deepEqual([...bad], [], '단계 밖 글자 크기');
});

test('고르는 단추·선택칸·본문 폭은 한 가지 모양이고, 개발자 말은 화면에 쓰지 않는다', () => {
  const css = fs.readFileSync(new URL('../src/live/wc.css', import.meta.url), 'utf8'), js = p => fs.readFileSync(new URL('../src/live/wc/' + p, import.meta.url), 'utf8');
  assert.match(css, /\.wc main\{scrollbar-gutter:stable\}/); assert.match(css, /\.wc :is\(select\.inp,select\.f\)[^{]*\{appearance:none/);
  assert.doesNotMatch(js('work/notifications-people.js'), /키 미확인/); assert.doesNotMatch(js('attendance/work-hours.js'), /'primary' : ''\}" data-act="whHl"/);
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

// v1.176: 색은 토큰(--변수)으로만 쓴다. 토큰 정의(--이름: 값) 밖의 16진 색 리터럴은 없다(테마마다 다른 값은 .wc / .wc.dark 두 곳에서 정의).
test('토큰 정의 밖 16진 색 리터럴은 없다', () => {
  const css = fs.readFileSync(path.join(root, 'wc.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const bad = [];
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) for (const d of m[2].split(';')) {
    const k = d.indexOf(':'); if (k < 0) continue;
    if (d.slice(0, k).trim().startsWith('--')) continue;
    for (const h of d.slice(k + 1).matchAll(/#[0-9a-fA-F]{3,8}\b/g)) bad.push(m[1].trim().slice(0, 40) + ' ' + h[0]);
  }
  assert.deepEqual(bad, []);
});
test('쓰는 색 토큰은 모두 정의돼 있다(어두운 테마 전용 토큰은 .wc.dark 규칙에서만 쓴다)', () => {
  const css = fs.readFileSync(path.join(root, 'wc.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const defs = new Set([...css.matchAll(/(--[a-z0-9-]+)\s*:/gi)].map(m => m[1]));
  const lightDefs = new Set([...css.matchAll(/\.wc\{[^}]*\}/g)].flatMap(m => [...m[0].matchAll(/(--[a-z0-9-]+)\s*:/gi)].map(x => x[1])));
  const missing = new Set(), darkOnlyInLight = new Set();
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) for (const u of m[2].matchAll(/var\((--[a-z0-9-]+)/gi)) {
    if (!defs.has(u[1]) && !/^--(c|t1|t2|t3|e-out|e-pop|mpt|navW|r)$/.test(u[1]) && /^--(ev|batch|mark|att|ink|sw|ext|hit|brand|bad|dot|hb|toast)-/.test(u[1])) missing.add(u[1]);
    if (/^--(att-(bad|lv|ok|part)-bg|ink-(warn|accent|danger)|sw-knob)$/.test(u[1]) && !/\.dark/.test(m[1]) && !lightDefs.has(u[1])) darkOnlyInLight.add(u[1] + ' @ ' + m[1].trim().slice(0, 30));
  }
  assert.deepEqual([...missing], []);
  assert.deepEqual([...darkOnlyInLight], [], '어두운 테마 전용 토큰을 밝은 테마 규칙에서 씀');
});
test('낮은 화면(높이 780px 이하)에서는 현황과 대화 칸 간격을 줄인다', () => {
  assert.match(fs.readFileSync(path.join(root, 'wc.css'), 'utf8'), /@media \(max-height:780px\)\{\.wc \.hm3-grid:not\(\.solo\)>\.hm3-chat\{margin-top:12px\}\}/);
});

test('아주 낮은 화면(높이 720px 이하)에서는 이어서 볼 일 줄을 감추고 현황 줄을 줄인다', () => {
  assert.match(fs.readFileSync(path.join(root, 'wc.css'), 'utf8'), /@media \(max-height:720px\)\{\.wc \.hm-next-more\{display:none\}\.wc \.hm3-row\{min-height:36px\}/);
});
