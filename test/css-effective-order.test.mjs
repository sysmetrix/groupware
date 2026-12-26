// 글자만 있고 효과가 없는 규칙을 막는다. 같은 선택자의 같은 속성은 뒤에 온 것이 이기므로,
// 좁은 화면용 규칙은 넓은 화면용 '.wc{--navW}' 정의보다 뒤에 있어야 실제로 작동한다(v1.44.1에서 900px 메뉴 축소가 이 때문에 죽어 있었다).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

const read = () => fs.readFile(new URL('../src/live/wc.css', import.meta.url), 'utf8').then(s => s.replace(/\r\n?/g, '\n'));

/** 최상위(조건 없는) 규칙들의 [선택자, 본문, 위치]를 차례로 돌려준다. @media 등 블록 안은 건너뛴다. */
function topLevelRules(css) {
  const out = [];
  let i = 0;
  while (i < css.length) {
    if (css.startsWith('/*', i)) { i = css.indexOf('*/', i + 2) + 2; continue; }
    const open = css.indexOf('{', i);
    if (open < 0) break;
    const cm = css.indexOf('/*', i);
    if (cm >= 0 && cm < open) { i = cm; continue; }
    let d = 1, j = open + 1;
    while (d && j < css.length) { if (css.startsWith('/*', j)) { j = css.indexOf('*/', j + 2) + 2; continue; } if (css[j] === '{') d++; else if (css[j] === '}') d--; j++; }
    const head = css.slice(i, open).trim();
    if (!head.startsWith('@')) out.push([head, css.slice(open + 1, j - 1), i]);
    i = j;
  }
  return out;
}

test('900px collapse of the side menu comes after every unconditional .wc{--navW} definition', async () => {
  const css = await read();
  const collapse = css.lastIndexOf('@media(max-width:900px){.wc{--navW:72px}');
  assert.ok(collapse > 0, '900px 축소 규칙이 있다');
  const plain = topLevelRules(css).filter(([sel, body]) => sel.split(',').map(s => s.trim()).includes('.wc') && /--navW\s*:/.test(body));
  assert.ok(plain.length, '넓은 화면용 --navW 정의를 찾았다');
  assert.ok(collapse > plain.at(-1)[2], '축소 규칙이 넓은 화면용 정의보다 뒤에 있어야 이긴다');
});

test('narrow menu keeps the count as a small numbered pill on the icon (not a size-less dot)', async () => {
  const css = await read();
  assert.match(css, /@media\(max-width:900px\)\{[\s\S]*#wc nav a \.n\{position:absolute;top:2px;right:5px;width:max-content;min-width:18px;height:18px/);
  assert.doesNotMatch(css, /nav-counted/);
});
