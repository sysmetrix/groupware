import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// 디자인 원칙 5번: 한쪽만 색칠한 막대(inset 3px 0 0 / border-left 2~4px)를 쓰지 않는다. 상태는 점·글자색·연한 면으로 알린다(docs/design/principles.md, v1.186).
const css = fs.readFileSync(new URL('../src/live/wc.css', import.meta.url), 'utf8');

test('wc.css has no one-sided colour stripes', () => {
  const hits = [];
  css.split('\n').forEach((line, i) => {
    if (/input\[type=checkbox\]:checked::after/.test(line)) return; // 체크 표시(✓)의 두 변이라 막대가 아니다
    for (const m of line.matchAll(/box-shadow:\s*inset\s+[3-9]px\s+0\s+0\s+[^;}]+|border-left:\s*[2-9]px\s+solid[^;}]*/g)) hits.push(`${i + 1}: ${m[0]}`);
  });
  assert.deepEqual(hits, [], '한쪽 색 막대가 다시 들어왔습니다. 점·글자색·연한 면으로 바꾸세요');
});

test('toast and motion tokens do not bounce', () => {
  assert.doesNotMatch(css, /cubic-bezier\(\s*\.\d+\s*,\s*1\.\d+/, '튀는 이징(두 번째 값이 1 초과)을 쓰지 않는다');
});
