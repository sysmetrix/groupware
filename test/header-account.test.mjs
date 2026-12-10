import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// v1.110.1 머리줄 계정 칩: 지금 어느 계정으로 읽고 있는지 이름·부서로 보이고, 누르면 설정이 열린다.
const wc = f => readFileSync(new URL('../src/live/wc/' + f, import.meta.url), 'utf8');
const shell = wc('core/shell.js'), views = wc('core/views.js');
const css = readFileSync(new URL('../src/live/wc.css', import.meta.url), 'utf8');

test('계정 칩은 더 보기 단추 뒤, 돌아가기 단추 앞에 있고 처음엔 숨겨져 있다', () => {
  const more = shell.indexOf('data-act="menuView"'), acct = shell.indexOf('id="acct"'), back = shell.indexOf('class="hb back"');
  assert.ok(more > 0 && acct > more && back > acct);
  assert.match(shell, /<button class="hb acct" id="acct" data-act="view" data-v="settings" hidden><\/button>/);
});

test('이름과 부서로 그리고(이스케이프), 이름을 모르면 숨기며, 이름은 접근 가능한 이름에도 담는다', () => {
  assert.match(views, /const ac = \$\('#acct'\), pr = S\.raw && S\.raw\.principal, nm = pr && String\(pr\.name \|\| ''\)\.trim\(\), dp = pr && String\(pr\.deptName \|\| ''\)\.trim\(\);/);
  assert.match(views, /if \(!nm\) \{ if \(!ac\.hidden\) ac\.hidden = true; \}/);
  assert.match(views, /<span class="av" aria-hidden="true">\$\{esc\(nm\.slice\(0, 1\)\)\}<\/span><span class="an">\$\{esc\(nm\)\}<\/span>/);
  assert.match(views, /attrSet\(ac, 'aria-label', `\$\{nm\}\$\{dp \? ', ' \+ dp : ''\}, 설정 열기`\)/);
});

test('폭: 1200px 이하는 동그라미만, 640px 이하는 숨기고, 둘러보기 알약은 헤더 규칙으로 줄인다', () => {
  assert.match(css, /@media\(max-width:1200px\)\{#wc header \.acct\{padding:0 4px\}#wc header \.acct \.an\{display:none\}\}/);
  assert.match(css, /@media\(max-width:640px\)\{#wc header \.acct\{display:none\}\}/);
  assert.match(css, /\.wc header \.demo-pill\{font-size:0;padding:0 9px\}\.wc header \.demo-pill::before\{content:'둘러보기';font-size:12px\}\}/);
});
