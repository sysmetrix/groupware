// v1.162.1 예산 집행: 목록에서 사업 상세로 들어갔다 돌아오면 온 곳(재단 전체/내 사업)으로 가서 펼침·스크롤·포커스를 되돌린다
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = f => readFileSync(new URL('../src/live/wc/' + f, import.meta.url), 'utf8');
const home = read('budget/budget-home.js');

test('사업 상세로 들어갈 때 온 곳·스크롤·사업을 기억한다', () => {
  assert.match(home, /const BM = \{[^}]*ret: null/);
  const open = home.slice(home.indexOf('HOME_ACTS.bOpen = '), home.indexOf('HOME_ACTS.bMineReload'));
  assert.match(open, /BM\.ret = \{mode: from, scroll: [^}]*scrollTop[^}]*, p: \(el\.closest/);
  assert.match(open, /from === 'all' \|\| from === 'mine'/);
  assert.match(open, /const from = budgetMode\(\);[\s\S]*from !== 'detail'/);
});

test('돌아가기 단추는 온 곳으로 보내고 라벨도 같다', () => {
  assert.match(home, /const backTo = BM\.ret \? BM\.ret\.mode : \(bmPins\(\)\.length \? 'mine' : 'all'\);/);
  assert.match(home, /data-act="bMode" data-v="\$\{backTo\}">\$\{ic\('back'\)\}\$\{backTo === 'mine' \? '내 사업으로' : '재단 전체로'\}/);
});

test('상세에서 재단 전체로 돌아올 때는 펼침 기록을 지우지 않고 스크롤·포커스를 복원한다', () => {
  const m = home.slice(home.indexOf('HOME_ACTS.bMode = '), home.indexOf('HOME_ACTS.bOpen = '));
  assert.match(m, /const back = S\.budget\.mode === 'detail' && BM\.ret && BM\.ret\.mode === v;/);
  assert.match(m, /if \(v === 'all' && S\.budget\.mode !== 'all' && !back\) BM\.open\.clear\(\);/);
  assert.match(m, /if \(back\) \{[\s\S]*scrollTop = ret\.scroll[\s\S]*focus\(/);
  assert.match(m, /BM\.ret = null/);
});

test('예산 화면에 새로 들어오면 돌아갈 곳 기억을 비운다', () => {
  assert.match(read('core/views.js'), /BM\.open\) \{ BM\.open\.clear\(\); BM\.ret = null; \}/);
});
