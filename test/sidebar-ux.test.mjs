import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// v1.106.9 사이드바: 숫자 배지 한 개, 한 벌의 아이콘, 좁은 폭의 이름 있는 막대, 결재·메일 펼침 목록의 종류별 건수, 버전 표시.
const wc = f => readFileSync(new URL('../src/live/wc/' + f, import.meta.url), 'utf8');
const views = wc('core/views.js'), shell = wc('core/shell.js');
const css = readFileSync(new URL('../src/live/wc.css', import.meta.url), 'utf8');

test('메뉴 건수는 한 숫자 알약이고, 종류별 건수는 문구로 늘어놓지 않는다', () => {
  assert.match(views, /const badge = shown \? `<span class="n \$\{c\.cls \|\| ''\}" aria-hidden="true">\$\{esc\(c\.n\)\}<\/span>` : '';/);
  assert.doesNotMatch(views, /nav-counted/);
  assert.doesNotMatch(views, /c\.text\.map/);
  // 하나라도 확인하지 못한 결재·접수·메일은 합계 뒤에 '+'로 최소 건수임을 알린다
  assert.match(views, /\(sum \|\| '\?'\) \+ \(sum && unknown \? '\+' : ''\)/);
});

test('메뉴 아이콘은 같은 이름 규칙의 한 벌이고, 면(fill-opacity)은 활성일 때 진해진다', () => {
  for (const id of ['n-home', 'n-todo', 'n-cal', 'n-clock', 'n-wallet', 'n-doc', 'n-find', 'n-report', 'n-gear'])
    assert.match(views, new RegExp(`'${id}'`), id);
  for (const id of ['n-home', 'n-todo', 'n-cal', 'n-clock', 'n-wallet', 'n-doc', 'n-find', 'n-report'])
    assert.match(shell, new RegExp(`'${id}': '[^']*fill-opacity=".14"`), id);
  assert.match(shell, /ICONS\['n-gear'\] = ICONS\.gear\.replace\(/); // 톱니 모양은 한 번만 적는다
  assert.match(css, /#wc nav a\.on \.i \[fill-opacity\]\{fill-opacity:\.26\}/);
});

test('결재·메일 펼침 목록은 종류별 건수를 보이고, 읽지 못한 것은 ?로 보인다', () => {
  assert.match(views, /subLink\('결재 대기', 'goApproval', 'pending'/);
  assert.match(views, /subLink\('내 접수 대기', 'goApproval', 'myReceipt'/);
  assert.match(views, /subLink\('내 상신문서', 'goApproval', 'submitted'\)/);
  assert.match(views, /n === null \? '\?' : n/);
  assert.match(views, /\$\{ic\('chev'\)\}<\/button>/);
  assert.doesNotMatch(views, /'▴' : '▾'/);
});

test('900px 이하와 접은 상태는 아이콘 아래에 이름을 남기고 건수는 모서리 알약으로 둔다', () => {
  assert.match(css, /@media\(max-width:900px\)\{\.wc\{--navW:72px\}/);
  assert.match(css, /#wc\.navmini nav a \.lb\{display:block;/);
  assert.match(css, /@media\(max-width:900px\)\{[\s\S]*#wc nav a \.lb\{display:block;[\s\S]*#wc nav a \.n\{position:absolute;top:2px;right:5px;width:max-content;/);
  assert.match(css, /@media\(min-width:901px\) and \(max-width:1050px\)\{#wc\{--navW:204px\}\}/);
});

test('버전 표시: 상태 점 + 버전, 좁은 막대에서는 v와 상태 글자를 뺀다', () => {
  assert.match(views, /<i class="vdot" aria-hidden="true"><\/i><b><span class="vv">v<\/span>\$\{esc\(VERSION\)\}<\/b>/);
  assert.match(views, /aria-label="\$\{esc\('설치된 버전 v'/);
  assert.match(css, /#wc nav \.foot \.navver \.vv\{display:none\}/);
});
