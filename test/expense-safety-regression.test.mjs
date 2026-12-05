import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {checkPaymentEntry} from '../src/live/briefing.mjs';
const src = readFileSync(new URL('../src/live/wc/budget/expense.js', import.meta.url), 'utf8');

test('건의 금액 누락과 잘못된 형식은 대조 성공이 아니다', () => {
  const entry = {cards:[{merchant:'예시',amount:'100',date:'20261105',approval:'123'}]};
  for (const value of ['', 0, '-100', '1e6', '1.5']) assert.equal(checkPaymentEntry(entry,value,new Date('2026-12-01T00:00:00Z')).ok,false,String(value));
  assert.equal(checkPaymentEntry(entry,'100',new Date('2026-12-01T00:00:00Z')).ok,true);
});

test('부분 결의 계산서는 남은 금액만 불러오고 부정확한 잔액은 차단', () => {
  const fn = src.slice(src.indexOf('  function expImportEtax('),src.indexOf('  async function expLoadEvidence('));
  const r = {status:'partial',sum:100000,balance:60000,supplier:'예시',date:'20261101'};
  const e = {transfers:[]}; let notice = '';
  const c = {S:{exp:e}, expSync(){}, expOpenEtax:()=>[r], expRender(){}, toast:s=>notice=s};
  const f = runInNewContext(fn+'; expImportEtax',c); f(0);
  assert.equal(e.transfers[0].amount,'60000');
  e.transfers=[]; r.balance=undefined; f(0);
  assert.equal(e.transfers.length,0); assert.match(notice,/확인할 수 없어/);
});

test('닫힌 창의 비동기 증빙 결과는 다시 렌더링하지 않는다', async () => {
  const fn=src.slice(src.indexOf('  async function expLoadEvidence('),src.indexOf('  function expRender('));
  let resolve, draws=0; const session={}; const c={S:{exp:session}, currentKey:'A', CDU:{owner:'A'}, cduSyncOwner:()=>true, expSync(){}, overlayMark:()=>1, overlayLive:()=>true, expRender(){draws++}, toast(){}, R:{cduPeriod:()=>({from:'1',to:'2'})}, GW:{cardUsage:()=>new Promise(r=>resolve=r)}};
  const f=runInNewContext(fn+'; expLoadEvidence',c); const pending=f('card'); c.S.exp=null; resolve({rows:[]}); await pending;
  assert.equal(draws,0); assert.equal(c.CDU.data,undefined);
});
