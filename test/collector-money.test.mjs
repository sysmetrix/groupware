import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const src = readFileSync(new URL('../src/live/collector.browser.js', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const cut = (a, b) => { const i = src.indexOf(a); assert.ok(i >= 0, a); return src.slice(i, src.indexOf(b, i)); };
const f = runInNewContext(cut('  class GwError', '\n\n') + cut('  const str = (v', '  // 영문 낱말은') + 'const mask = str;' + cut('  const budgetRow =', '  async function budgetTable') + cut('  const ymd8 =', '  // 상태는 그룹웨어') + cut('  const etaxRow =', '  async function etaxInvoices') + ';({won, budgetRow, etaxRow})');

test('금액: 숫자·쉼표·빈 값은 읽고, 읽을 수 없는 글자는 0원으로 바꾸지 않는다', () => {
  assert.equal(f.won(1200), 1200); assert.equal(f.won('1200.5'), 1200.5); assert.equal(f.won(' 1,234,000 '), 1234000); assert.equal(f.won('-5,000'), -5000);
  for (const v of [null, undefined, '', ' ', '-', 0]) assert.equal(f.won(v), 0, String(v));
  assert.equal(f.won('0E-10'), 0);
  for (const v of ['abc', '1200원', '1,2', '1 2', '12,34,567', NaN, Infinity, {}]) assert.throws(() => f.won(v), e => e.code === 'BAD_NUMBER' && /금액 형식/.test(e.message), String(v));
});
test('예산·세금계산서 줄도 같은 기준을 쓴다', () => {
  const r = f.budgetRow({bgtCd: 'X', abgtSumAm: '1,000', unitAm: '400', subAm: 600, sumRt: '40'});
  assert.deepEqual([r.budget, r.executed, r.balance, r.rate], [1000, 400, 600, 40]);
  assert.throws(() => f.budgetRow({abgtSumAm: '암호문'}), /금액 형식/);
  assert.equal(f.etaxRow({sumAm: '10,000', abdocuAm: '4,000', balanceAm: '6,000', gisuNb: '1'}).status, 'partial');
  assert.throws(() => f.etaxRow({sumAm: '?'}), /금액 형식/);
});
