import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const sources = ['56-budget-card.js', '58-budget-etax.js'].map(f => readFileSync(new URL('../src/live/wc/' + f, import.meta.url), 'utf8')).join('\n');
function harness() {
  let live = 'A', tool, opened = 0, downloads = 0;
  const rows = [{status:'open', date:'20261201', place:'A 비밀 사용처', card:'A 카드', amount:123, supplier:'A 비밀 공급자', sum:123}];
  const view = rows => ({rows, cards:[], counts:{open:rows.length, all:rows.length, other:0}, amount:123, openAmount:123});
  const c = {currentKey:'A', getUserKey:()=>live, GW:{}, S:{view:'other'}, HOME_ACTS:{}, R:{cduPeriod:()=>({from:'20261201',to:'20261231'}), cduView:view, etxView:view, cduDayLabel:x=>x, cduStatusLabel:()=>'', etxStatusLabel:()=>'', etxTaxLabel:()=>'', cduSlipUrl:()=>'', CDU_PERIODS:[], CDU_STATES:[], ETX_STATES:[], toCsv:()=>''}, Date, URL, location:{origin:'https://example.com'}, window:{open:()=>{opened++; return {}; }}, esc:x=>String(x ?? ''), won:x=>String(x), pgh:()=>'', budgetModeTabs:()=>'', ic:()=>'', renderMain(){}, toast(){}, download(){downloads++;}, openPaymentHub(){opened++;}, chatRegisterTool:t=>{tool=t;}, $:()=>null};
  vm.createContext(c); vm.runInContext(sources + '\nthis.CDU=CDU; this.ETX=ETX; this.cduSyncOwner=cduSyncOwner; this.etxSyncOwner=etxSyncOwner; this.cduLoad=cduLoad; this.etxLoad=etxLoad; this.vBudgetCard=vBudgetCard; this.vBudgetEtax=vBudgetEtax;', c);
  return {c, rows, tool, setLive:k=>{live=k;}, get opened(){return opened;}, get downloads(){return downloads;}};
}
const data = rows => ({from:'20261201',to:'20261231',rows});
const deferred = () => {let resolve, reject; const promise = new Promise((a,b)=>{resolve=a;reject=b;}); return {promise,resolve,reject};};

for (const type of ['card','etax']) {
  test(type + ': 계정 변경 시 캐시, 검색어, 오류와 진행 상태 폐기 및 CSV 차단', async () => {
    const h=harness(), {c,rows}=h, state=type==='card'?c.CDU:c.ETX, sync=type==='card'?c.cduSyncOwner:c.etxSyncOwner;
    sync(); Object.assign(state,{data:data(rows),q:'개인 검색',busy:true,err:'개인 오류',warn:'개인 경고'});
    h.setLive('B');
    assert.equal(sync(),false); assert.equal(state.data,null); assert.equal(state.busy,false); assert.equal(state.q,''); assert.equal(state.err,''); assert.equal(state.warn,'');
    c.currentKey='B'; sync(); assert.equal(state.owner,'B');
    c.HOME_ACTS[type==='card'?'cduCsv':'etxCsv'](); assert.equal(h.downloads,0);
  });
  test(type + ': 이전 요청 완료가 새 계정의 진행 중 조회를 방해하지 않음', async () => {
    const h=harness(), {c,rows}=h, old=deferred(), fresh=deferred(), state=type==='card'?c.CDU:c.ETX;
    let call=0; c.GW[type==='card'?'cardUsage':'etaxInvoices']=()=>++call===1?old.promise:fresh.promise;
    const load=type==='card'?c.cduLoad:c.etxLoad, first=load(true);
    h.setLive('B'); c.currentKey='B'; const second=load(true);
    old.resolve(data(rows)); await first; assert.equal(state.busy,true); assert.equal(state.data,null);
    fresh.resolve(data([])); await second; assert.equal(state.busy,false); assert.equal(state.data.rows.length,0); assert.equal(state.owner,'B');
  });
  for (const outcome of ['resolve','reject']) test(type + ': 계정 전환 중 이전 요청 ' + outcome + ' 결과 폐기', async () => {
    const h=harness(), {c,rows}=h, d=deferred(), state=type==='card'?c.CDU:c.ETX;
    c.GW[type==='card'?'cardUsage':'etaxInvoices']=()=>d.promise;
    const pending=(type==='card'?c.cduLoad:c.etxLoad)(true);
    h.setLive('B'); c.currentKey='B';
    if(outcome==='resolve') d.resolve(data(rows)); else d.reject(new Error('A 오류'));
    await pending; assert.equal(state.data,null); assert.equal(state.err,''); assert.equal(state.busy,false); assert.equal(state.owner,'B');
  });
}
test('오래된 카드 선택과 매출전표 클릭은 새 계정 데이터에도 적용하지 않음', () => {
  const h=harness(), {c,rows}=h; c.cduSyncOwner(); c.CDU.data=data(rows);
  h.setLive('B'); c.currentKey='B'; c.cduSyncOwner(); c.CDU.data=data(rows);
  c.HOME_ACTS.cduPrepare({dataset:{owner:'A',i:'0'}});
  c.HOME_ACTS.cduSlip({dataset:{owner:'A',url:'/#/popup?x'}});
  assert.equal(h.opened,0);
  c.HOME_ACTS.cduPrepare({dataset:{owner:'B',i:'0'}}); assert.equal(h.opened,1);
});
test('대화 도구는 계정 전환 후 이전 캐시를 재사용하지 않음', async () => {
  const h=harness(), {c,rows,tool}=h; c.cduSyncOwner(); c.etxSyncOwner(); c.CDU.data=data(rows); c.ETX.data=data(rows);
  h.setLive('B'); c.currentKey='B'; c.GW.cardUsage=async()=>data([]); c.GW.etaxInvoices=async()=>data([]);
  const result=await tool.run({kind:'all'}); assert.equal(result.data.card.count,0); assert.equal(result.data.etax.count,0); assert.doesNotMatch(JSON.stringify(result),/A 비밀/);
});
test('대화 도구는 순차 조회 중 전환되면 이미 처리한 증빙도 반환하지 않음', async () => {
  const h=harness(), {c,rows,tool}=h, d=deferred(); c.GW.cardUsage=async()=>data(rows); c.GW.etaxInvoices=()=>d.promise;
  const pending=tool.run({kind:'all'}); await Promise.resolve(); await Promise.resolve(); h.setLive('B'); c.currentKey='B'; d.resolve(data(rows));
  const result=await pending; assert.equal(result.ok,false); assert.equal(result.cards.length,0); assert.doesNotMatch(JSON.stringify(result),/A 비밀/);
});
