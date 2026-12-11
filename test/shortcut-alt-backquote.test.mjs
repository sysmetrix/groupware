// GW 비서 열기·닫기 단축키는 Alt+`(숫자 1 왼쪽 키). 예전 Alt+G 처리와 안내 문구가 남지 않게 한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync, statSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = rel => readFileSync(path.join(root, rel), 'utf8');
function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out); else if (/\.(js|mjs|html)$/.test(name) && name !== 'changelog.mjs') out.push(p); // 변경 기록은 예전 단축키를 이야기할 수 있다
  }
  return out;
}

test('열기·닫기 단축키는 Alt+Backquote로 처리한다', () => {
  assert.match(read('src/live/wc/core/timers-keys.js'), /e\.altKey && e\.code === 'Backquote'\) \{ e\.preventDefault\(\); e\.stopPropagation\(\); if \(!S\.open\) open\(\)/);
  assert.match(read('src/live/wc/drafting/result-review.js'), /e\.altKey && e\.code === 'Backquote'/);
  assert.match(read('src/live/wc/core/shell.js'), /aria-keyshortcuts', 'Alt\+`'/);
});

test('화면 코드와 README에 예전 Alt+G 단축키가 남지 않는다', () => {
  const left = [];
  for (const f of [...walk(path.join(root, 'src', 'live')), path.join(root, 'README.md')]) {
    const s = readFileSync(f, 'utf8');
    if (/Alt ?\+ ?G\b|code === 'KeyG'|<kbd>Alt<\/kbd>\+<kbd>G<\/kbd>/.test(s)) left.push(path.relative(root, f));
  }
  assert.deepEqual(left, []);
});
