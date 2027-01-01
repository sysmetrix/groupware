import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// v1.160.0 머리줄 계정 칩: 지금 어느 계정으로 읽고 있는지 이름·부서로 보이고, 누르면 내 카드(프로필·근태·접속 상태) 팝오버가 열린다.
const wc = f => readFileSync(new URL('../src/live/wc/' + f, import.meta.url), 'utf8');
const shell = wc('core/shell.js'), views = wc('core/views.js'), overlays = wc('core/overlays.js');
const css = readFileSync(new URL('../src/live/wc.css', import.meta.url), 'utf8');

test('계정 칩은 더 보기 단추 없이 알림 뒤, 돌아가기 단추 앞에 있고 처음엔 숨겨져 있다', () => {
  const bell = shell.indexOf('id="bell"'), acct = shell.indexOf('id="acct"'), back = shell.indexOf('class="hb back"');
  assert.ok(bell > 0 && acct > bell && back > acct);
  assert.doesNotMatch(shell, /data-act="menuView"/);
  assert.match(shell, /<button class="hb acct" id="acct" data-act="menuAcct" aria-haspopup="dialog" aria-expanded="false" hidden><\/button>/);
});

test('이름과 부서로 그리고(이스케이프), 이름을 모르면 숨기며, 누르면 내 카드 팝오버를 연다', () => {
  assert.match(views, /const ac = \$\('#acct'\), pr = S\.raw && S\.raw\.principal, nm = pr && String\(pr\.name \|\| ''\)\.trim\(\), dp = pr && String\(pr\.deptName \|\| ''\)\.trim\(\);/);
  assert.match(views, /if \(!nm\) \{ if \(!ac\.hidden\) ac\.hidden = true; \}/);
  assert.match(views, /<span class="av"\$\{cst \? ` data-st="\$\{cst\}"` : ''\} aria-hidden="true">\$\{esc\(nm\.slice\(0, 1\)\)\}<\/span><span class="an">\$\{esc\(nm\)\}<\/span>/);
  assert.match(views, /attrSet\(ac, 'aria-label', `\$\{nm\}\$\{dp \? ', ' \+ dp : ''\}, 내 정보·접속 상태 보기`\)/);
  assert.match(overlays, /else if \(which === 'acct'\)/);
  assert.match(overlays, /aria-label="내 정보 및 접속 상태"/);
});

// v1.177 내 카드 개편: 홈·머리줄과 겹치던 칸은 빼고, 지금 한 줄·화면 모드·글자 크기·연결·바로가기를 둔다.
test('내 카드: 겹치던 ID·근태·연차·세션·동기화 칸과 세션 새로고침 단추는 없고, 만료·오류 때만 다시 불러오기 띠가 뜬다', () => {
  const card = overlays.slice(overlays.indexOf("which === 'acct'"), overlays.indexOf("setAttribute('aria-expanded', 'true');", overlays.indexOf("which === 'acct'")));
  for (const gone of ['로그인 아이디 복사', '오늘 근태', '남은 연차', '그룹웨어 세션', '마지막 동기화', '세션 새로고침', 'data-v="attendance"']) assert.ok(!card.includes(gone), gone + ' 은(는) 지워졌어야 한다');
  assert.match(card, /acct-band \$\{sessCls\}" role="alert"/);
  assert.match(card, /expired \|\| S\.error \?/);
});

test('내 카드: 화면 모드·글자 크기·바로가기(설정·작업 내역·사용법)를 두고 할 일·연결 칩·업데이트 내역은 뺀다', () => {
  assert.doesNotMatch(overlays, /data-act="view" data-v="today"/);
  assert.doesNotMatch(overlays, /acct-conn|acctGo/);
  assert.match(overlays, /\['light', '밝게', 'sun'\], \['dark', '어둡게', 'moon'\]/);
  assert.match(overlays, /\['s', '작게'\], \['m', '보통'\], \['l', '크게'\], \['xl', '아주 크게'\]/);
  for (const act of ['openHistory', 'help']) assert.ok(overlays.includes('data-act="' + act + '"') || overlays.includes("li('" + act + "'"), act);
  assert.doesNotMatch(overlays.slice(overlays.indexOf('acct-list'), overlays.indexOf('</div>', overlays.indexOf('acct-list'))), /외부 연결|acctGo|openChangelog/);
  assert.match(overlays, /li\('view', 'settings', 'gear', '설정'\)/);
  assert.match(overlays, /class="help-cards"/);
  assert.match(overlays, /class="help-keygrid"/);
  assert.match(overlays, /<kbd>Ctrl<\/kbd><kbd>K<\/kbd><span>명령 찾기/);
  assert.match(overlays, /<kbd>1–9<\/kbd><span>왼쪽 메뉴 열기/);
  assert.doesNotMatch(overlays, /Alt\+1–9|<kbd>Alt<\/kbd><kbd>1–9/);
  const keyHandler = wc('core/timers-keys.js');
  assert.match(keyHandler, /const id = R\.navMenuModel\(S\.settings\)\.ids\[n - 1\];/);
  assert.match(keyHandler, /if \(num >= 0\) \{ e\.preventDefault\(\); if \(!e\.repeat\) menuDigit\(num\); return; \}/);
  assert.match(css, /\.help-keygrid\{display:grid/);
  assert.match(css, /@media\(max-width:640px\)\{\.wc \.help-dlg/);
});

test('내 카드: 화면 모드·글자 크기는 닫지 않고 그 자리에서 바뀌고, 처리기가 있다', () => {
  const ev = wc('core/events.js');
  assert.match(ev, /case 'acctTheme':[^\n]*applyLook\(\)[^\n]*acctSegSync\(\)/);
  assert.match(ev, /case 'acctFs':[^\n]*applyLook\(\)[^\n]*acctSegSync\(\)/);
  assert.match(overlays, /function acctSegSync\(\)/);
  assert.match(overlays, /setProperty\('--i'/);
});

test('내 카드: 방향키(위아래 줄 이동·좌우 고르기)와 작은 화면 접근성', () => {
  const keys = wc('core/timers-keys.js');
  assert.match(keys, /S\.menuOpen === 'acct' && \['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End'\]/);
  assert.doesNotMatch(overlays, /acct-entry/);
  assert.match(css, /@media\(max-width:640px\)\{#wc header \.acct\{display:flex;/);
  assert.match(overlays, /uiPlace\(\$\('#overlay \.menu'\), at,/); // 자리는 공통 함수가 잰다(popup-place.test)
});

test('내 카드: 모션은 움직임 줄이기에서 끈다', () => {
  assert.match(css, /@media\(prefers-reduced-motion:no-preference\)\{\.wc \.menu\.acct-pop\{animation:acctPop/);
  assert.match(css, /@media\(prefers-reduced-motion:reduce\)\{\.wc \.acct-pop,\.wc \.acct-pop \*\{animation:none!important/);
});

test('폭: 1200px 이하는 동그라미만, 640px 이하에서도 계정 칩은 보이고, 둘러보기 알약은 헤더 규칙으로 줄인다', () => {
  assert.match(css, /@media\(max-width:1200px\)\{#wc header \.acct\{padding:0 4px\}#wc header \.acct \.an\{display:none\}\}/);
  assert.match(css, /@media\(max-width:640px\)\{#wc header \.acct\{display:flex;flex:0 0 34px;width:34px;height:34px;justify-content:center;padding:0\}#wc header \.acct \.av\{flex:0 0 26px\}\}/);
  assert.match(css, /\.wc header \.demo-pill\{font-size:0;padding:0 9px\}\.wc header \.demo-pill::before\{content:'둘러보기';font-size:12px\}\}/);
});
