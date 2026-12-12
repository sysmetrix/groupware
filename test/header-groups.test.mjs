import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// v1.156.0 머리줄 정리: 하는 일 · 상태 · 나 세 묶음, 중복 단추 정리, 더 보기 메뉴 간소화.
const wc = f => readFileSync(new URL('../src/live/wc/' + f, import.meta.url), 'utf8');
const shell = wc('core/shell.js'), overlays = wc('core/overlays.js');
const css = readFileSync(new URL('../src/live/wc.css', import.meta.url), 'utf8');

test('머리줄 오른쪽은 새로 만들기 · 상태 · 나 세 묶음이고, 갱신은 알림 옆 상태 묶음에 있다', () => {
  const doG = shell.indexOf('class="hg hg-do"'), stG = shell.indexOf('class="hg hg-st"'), meG = shell.indexOf('class="hg hg-me"');
  assert.ok(doG > 0 && stG > doG && meG > stG);
  const at = s => shell.indexOf(s);
  assert.ok(doG < at('data-act="menuNew"') && at('data-act="menuNew"') < stG);
  assert.ok(!shell.includes('data-act="openCmd"'), 'AI 지시 단추는 새로 만들기 메뉴로 합쳤다');
  assert.ok(stG < at('id="meta"') && at('id="meta"') < at('id="bell"') && at('id="bell"') < at('data-act="menuView"') && at('data-act="menuView"') < meG);
  assert.ok(meG < at('id="acct"') && at('id="acct"') < at('class="hb back"'));
  assert.equal((shell.match(/id="meta"/g) || []).length, 1);
});

test('돌아가기 단추는 짧은 글자 "그룹웨어"로 보이되 이름과 말풍선은 그대로다', () => {
  assert.match(shell, /aria-label="그룹웨어로 돌아가기"[^>]*>\$\{ic\('back'\)\}그룹웨어<\/button>/);
});

test('더 보기 메뉴: 글자 크기는 한 줄(가−·가+), 설정은 왼쪽 메뉴·계정 칩과 겹쳐 빼고, 항목은 구분선으로 나눈다', () => {
  assert.match(overlays, /class="mrow" role="group" aria-label="글자 크기"/);
  assert.match(overlays, /data-act="fsDown" aria-label="글자 작게"[^>]*>가−<\/div><div class="mi" role="menuitem" data-act="fsUp" aria-label="글자 크게"/);
  assert.doesNotMatch(overlays, /aria-label="보기 및 도구"[^`]*data-v="settings"/);
  assert.match(overlays, /class="msep" role="separator"/);
  assert.match(css, /\.wc header \.hg\+\.hg::before\{/);
});

test('빠른 작업 메뉴: 설명문을 없애고 2열 타일로 정리하며, 근태 및 예약이 전자결재 위에 있고 근태 등록 하나로 합친다', () => {
  assert.match(shell, /data-act="menuNew"[^>]*>\$\{ic\('bolt'\)\}빠른 작업<\/button>/);
  const newMenu = overlays.slice(overlays.indexOf('aria-label="빠른 작업"'), overlays.indexOf("} else if (which.startsWith('row:'))"));
  const attSec = newMenu.indexOf('<div class="new-section">근태 및 예약</div>');
  const draftSec = newMenu.indexOf('<div class="new-section">전자결재</div>');
  assert.ok(attSec > 0 && draftSec > attSec, '근태 및 예약이 전자결재 위에 있어야 한다');
  assert.match(newMenu, /action\('quickAtt','근태 등록',/);
  assert.equal((newMenu.match(/action\('quickAtt',/g) || []).length, 1);
  assert.doesNotMatch(newMenu, /action\('quickAtt','(?:출장 신청|휴가 신청|시간외·휴일근무)'/);
  assert.doesNotMatch(newMenu, /new-heading|<small>/);
  assert.match(newMenu, /class="new-grid"/);
  assert.match(css, /@keyframes hdBell/);
  assert.match(css, /prefers-reduced-motion:reduce\)\{\.wc header :is\(\.hb,\.stat,\.srch\) \.i/);
});