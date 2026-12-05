// 실패를 알리는 짧은 알림은 오래 남고 눈에 띄며, 화면 읽기 프로그램에 바로 알린다(v1.50 UI 패턴 점검 3번). 문구는 지어낸 것이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {toastKind} from '../src/live/briefing.mjs';

test('toastKind marks failures and leaves plain notices alone', () => {
  for (const m of ['새로 고치지 못했습니다: 네트워크', '저장에 실패했습니다', '이 메일의 원문 화면을 열지 못했습니다', '권한이 없어 열 수 없습니다', '자동 기입을 중단했습니다', '조회 오류']) assert.equal(toastKind(m), 'error', m);
  for (const m of ['최신 자료로 새로 고쳤습니다', '변경 사항이 없습니다', '복사했습니다', '설정을 저장했습니다', '', null]) assert.equal(toastKind(m), 'info', String(m));
});

test('toast shows failures longer with a close button and announces them', () => {
  const ev = readFileSync(new URL('../src/live/wc/core/events.js', import.meta.url), 'utf8');
  const body = ev.slice(ev.indexOf('function toast('), ev.indexOf('const toastUndo'));
  assert.match(body, /R\.toastKind\(msg\) === 'error'/);
  assert.match(body, /role', err \? 'alert' : 'status'/);
  assert.match(body, /data-act="toastClose"/);
  assert.match(ev, /case 'toastClose': root\.querySelector\('\.toast'\)\?\.remove\(\); break;/);
  assert.match(readFileSync(new URL('../src/live/wc.css', import.meta.url), 'utf8'), /\.wc \.toast\.err\{/);
});
