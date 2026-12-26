import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// v1.106.11 화면 점검: 예산 '재단 전체' 표가 1180~1300px에서 넘치던 것, 할 일의 '하나씩 처리' 단추 위치.
const wc = f => readFileSync(new URL('../src/live/wc/' + f, import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/live/wc.css', import.meta.url), 'utf8');
const today = wc('home/today.js');

test('재단 전체 표의 칸은 최소 폭 합이 본문보다 커지지 않는다(0까지 줄 수 있는 칸이 있다)', () => {
  const m = css.match(/\.wc \.bm-phead,\.wc \.bm-proj>summary\{display:grid;grid-template-columns:([^;]+);/);
  assert.ok(m, '표 머리와 사업 줄의 격자 규칙');
  const cols = m[1].match(/minmax\([^)]*\)/g) || [];
  assert.equal(cols.length, 5);
  assert.match(cols[0], /^minmax\(0,/); // 이름 칸은 0까지 줄어든다
  const fixedMin = cols.slice(1).map(c => Number((c.match(/minmax\((\d+)px/) || [])[1])).reduce((a, b) => a + b, 0);
  assert.ok(fixedMin + 4 * 12 + 42 <= 640, `고정 최소 폭 ${fixedMin}px는 640px 본문에도 들어가야 한다`);
});

test('하나씩 처리 단추는 필터줄 오른쪽 끝 자리에 있고, 필터가 바뀌면 그 자리만 다시 그린다', () => {
  assert.match(today, /<span id="focusSlot" class="today-focus">\$\{focusBtnHtml\(\)\}<\/span>\n<\/div>/);
  assert.match(today, /const fs = \$\('#focusSlot'\); if \(fs\) htmlSet\(fs, focusBtnHtml\(\)\)/);
  // 목록 위에 혼자 한 줄을 차지하던 예전 자리에는 더 이상 없다
  assert.doesNotMatch(today.match(/const tools = [^\n]*/)[0], /focusStart/);
  assert.match(css, /\.wc \.today-focus\{margin-left:auto;display:inline-flex\}\.wc \.today-focus:empty\{display:none\}/);
});
