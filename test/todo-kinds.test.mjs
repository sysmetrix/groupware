import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as R from '../src/live/todo-plan.mjs';
const src = fs.readFileSync(new URL('../src/live/wc/todo/kinds.js', import.meta.url), 'utf8');
function ctx(TD) {
  const c = {R, TD, esc: s => String(s)};
  vm.createContext(c);
  const a = src.indexOf('  const todoQKind'), b = src.indexOf('  // ---------- 자세히(편집기)');
  vm.runInContext(src.slice(a, b) + '\n;globalThis.q = {todoQuickTitle, todoQuickPlaceholder, todoQuickKindHtml};', c);
  return c.q;
}
test('빠른 추가: 고른 종류 탭·사업이 제목이 된다', () => {
  assert.equal(ctx({kind: '', biz: ''}).todoQuickTitle('자료 정리'), '자료 정리');
  assert.equal(ctx({kind: '구매', biz: '', bizName: ''}).todoQuickTitle('성과공유회 / 다과'), '구매(성과공유회) 다과');
  assert.equal(ctx({kind: '지급', biz: 'k', bizName: '소셜리빙랩'}).todoQuickTitle('강사비'), '지급(소셜리빙랩) 강사비');
  assert.equal(ctx({kind: '', biz: 'k', bizName: '소셜리빙랩'}).todoQuickTitle('메모'), '소셜리빙랩 메모');
  assert.equal(ctx({kind: '구매', biz: 'k', bizName: '소셜리빙랩'}).todoQuickTitle('보고서(다른) 직접'), '보고서(다른) 직접', '직접 쓴 종류는 그대로');
  assert.equal(ctx({kind: '지급', biz: 'k', bizName: '소셜리빙랩'}).todoQuickTitle(''), '지급(소셜리빙랩)', '세부를 비워도 사업명으로 만든다');
});
test('빠른 추가: 종류가 없을 때는 예전 안내와 빈 표시줄', () => {
  const q = ctx({kind: '', biz: ''});
  assert.match(q.todoQuickPlaceholder(), /할 일을 쓰고 Enter/);
  assert.equal(q.todoQuickKindHtml(), '');
  assert.match(ctx({kind: '제작', biz: ''}).todoQuickKindHtml(), /제작\(사업·과업명\)/);
});
