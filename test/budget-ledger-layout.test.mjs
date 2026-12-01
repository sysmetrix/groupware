import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html = readFileSync(new URL('../src/live/wc/10-calendar-budget.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/live/wc.css', import.meta.url), 'utf8');
test('결의 표는 키보드로 스크롤하고 세목과 적요의 폭을 함께 보장한다', () => {
  assert.match(html, /class="ledger-scroll" role="region" aria-label="결의 내역 표" tabindex="0"/);
  assert.match(html, /class="ledger-subject"/);
  assert.match(css, /\.ledger-scroll\{max-width:100%;overflow-x:auto\}/);
  assert.match(css, /\.ledger-table \.ledger-subject\{min-width:150px;width:17%\}/);
  assert.match(css, /ledgerRow"\]\{white-space:normal;text-align:left;min-width:0\}/);
});
