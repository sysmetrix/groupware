// v1.171: 홈 첫 화면에서 '비서에게 묻기'가 오늘 현황 바로 아래에 오고, 근태 합계 칩이 24px 이상이다(CSS 규칙 존재와 구조 보존을 본다. 배치 수치는 둘러보기 측정).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const css = readFileSync(new URL('../src/live/wc.css', import.meta.url), 'utf8');
const view = readFileSync(new URL('../src/live/wc/home/home-view.js', import.meta.url), 'utf8');

test('홈 격자: 오늘 현황 → 챙겨 둘 것 → 예산 → 대화 → 정책 동향이 왼쪽 열에 차례로 놓인다(760px 이상, solo 제외)', () => {
  const blk = css.slice(css.indexOf('v1.171 홈 첫 화면'));
  assert.match(blk, /grid-template-areas:"next rail" "core rail" "sigs rail" "bud rail" "chat rail" "info rail"/);
  assert.match(blk, /#hmTop>\.hmx-budget\{grid-area:bud/, '사업별 예산 집행률은 대화 칸 바로 위에 놓인다');
  assert.match(blk, /"next" "core" "sigs" "bud" "rail"/, '대화·정보를 끈 한 단 배치에도 예산 칸이 있다');
  assert.match(blk, /#hmTop>\.hm3-core\{grid-area:core\}/);
  assert.match(blk, /\.hm3-chat\{grid-area:chat\}/);
  assert.match(blk, /@container \(min-width:760px\)/);
  assert.match(blk, /:not\(\.solo\)/, 'solo(오른쪽 열 없음)는 건드리지 않는다');
});
test('홈 DOM 순서는 그대로다(CSS로만 옮긴다): hmTop 안에 먼저 할 일·오늘 현황·놓치기 쉬운 일이 있고 대화는 격자의 따로 있는 칸', () => {
  assert.match(view, /<div class="hm3-main"><div id="hmTop">/);
  assert.match(view, /hm3-chat/);
});
test('v1.204: 관련 뉴스는 오른쪽 열 날씨 아래, 정책 동향은 왼쪽 열에 있다', () => {
  const v = view.slice(view.indexOf('function vHome()'));
  assert.ok(v.indexOf('id="hmWx"') < v.indexOf('id="hmNews"') && v.indexOf('id="hmNews"') < v.indexOf('</aside>'));
  assert.doesNotMatch(view.slice(view.indexOf('const homeInfoHtml'), view.indexOf('const homeNewsHtml')), /outlookNewsHtml/);
});
test('대화가 비어 있을 때만 입력줄을 제목 아래로 올린다(대화가 시작되면 기존 순서)', () => {
  assert.match(css, /\.ch:has\(#chLog>\.ch-welcome:only-child\) \.ch-dock \.ch-composer\{order:-1\}/);
});
test('근태 합계 칩은 24px 이상', () => assert.match(css, /\.wc \.wh-n\{min-height:24px\}/));
test('본문 상한 해제는 컨테이너 폭 1300px부터다(1540px 화면의 여백 제거)', () => {
  assert.match(css, /@container \(min-width:1300px\)\{\s*\.wc main>\*\{max-width:min\(100%,1760px\)\}/);
});
