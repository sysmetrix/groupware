// v1.166: 덮개 대화상자 공통 접근성 계약(aria-modal·이름)과 명령 팔레트의 설명문 정리.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const src = readFileSync(new URL('../src/live/wc/core/overlays.js', import.meta.url), 'utf8');
const fn = src.match(/function overlayDialogA11y\(ovEl\) \{[\s\S]*?\n  \}\n/)[0];

function el(attrs = {}, head = null) {
  const a = {...attrs};
  return {getAttribute: k => (k in a ? a[k] : null), setAttribute: (k, v) => { a[k] = String(v); }, querySelector: () => head, attrs: a};
}
function run(dialogs) {
  const ctx = {};
  vm.runInNewContext(fn + '\nthis.f = overlayDialogA11y;', ctx);
  ctx.f({querySelectorAll: () => dialogs});
}

test('열린 대화상자에 aria-modal이 없으면 붙이고 있으면 그대로 둔다', () => {
  const a = el({role: 'dialog', 'aria-label': '가'}), b = el({role: 'alertdialog', 'aria-label': '나', 'aria-modal': 'false'});
  run([a, b]);
  assert.equal(a.attrs['aria-modal'], 'true');
  assert.equal(b.attrs['aria-modal'], 'false', '이미 정한 값은 바꾸지 않는다');
});

test('이름이 없는 대화상자는 창 안 제목으로 이름을 정하고, 제목도 없으면 대화상자라 한다', () => {
  const titled = el({role: 'dialog'}, {textContent: '  결과보고\n  할 일 찾기 '}), bare = el({role: 'dialog'}), named = el({role: 'dialog', 'aria-labelledby': 'x'}, {textContent: '무시'});
  run([titled, bare, named]);
  assert.equal(titled.attrs['aria-label'], '결과보고 할 일 찾기');
  assert.equal(bare.attrs['aria-label'], '대화상자');
  assert.ok(!('aria-label' in named.attrs), 'labelledby가 있으면 이름을 덧붙이지 않는다');
});

test('명령 팔레트는 이름 있는 모달 대화상자이고, 정해진 명령 행은 설명문을 보이지 않는다', () => {
  assert.match(src, /class="dlg pal"[^>]*role="dialog" aria-modal="true" aria-label="명령 찾기"/);
  assert.match(src, /const add = \(label, hint, run[^\n]*hint: ''/, '정해진 명령은 hint를 비운다');
  assert.match(src, /addShown\(dispTitle\(x\)/, '내 할 일·문서 행은 상태 설명을 보인다');
  assert.doesNotMatch(src, /add\(`\$\{v\.label\}`, '화면으로 이동'[^\n]*\n[^\n]*hint: '화면으로 이동'/);
});
test('Tab 순환 후보는 접힌 details 안쪽을 빼서 업데이트 내역에서 초점이 창 밖으로 나가지 않는다', () => {
  const keys = readFileSync(new URL('../src/live/wc/core/timers-keys.js', import.meta.url), 'utf8');
  const line = keys.split('\n').find(l => l.includes("summary, [tabindex]:not([tabindex=\"-1\"])"));
  assert.ok(line && /closest\('details:not\(\[open\]\)'\)/.test(line), '접힌 details 제외 조건');
  // 같은 조건을 가짜 요소로 실행: 접힌 details의 summary는 남고 그 안 링크는 빠진다.
  const keep = new vm.Script('(x => x.getClientRects().length && !(x.closest(\'details:not([open])\') && !(x.tagName === \'SUMMARY\' && x.parentElement.tagName === \'DETAILS\' && x.closest(\'details:not([open])\') === x.parentElement)))').runInNewContext({});
  const det = {tagName: 'DETAILS'};
  const mk = (tag, parent, closedDet) => ({tagName: tag, parentElement: parent, getClientRects: () => [1], closest: () => closedDet});
  assert.ok(keep(mk('SUMMARY', det, det)), '접힌 details의 summary는 초점을 받는다');
  assert.ok(!keep(mk('A', {tagName: 'DIV'}, det)), '접힌 details 안 링크는 뺀다');
  assert.ok(keep(mk('A', {tagName: 'DIV'}, null)), '일반 링크는 그대로');
});
