import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const sources = ['budget/card.js', 'budget/etax.js'].map(f => readFileSync(new URL('../src/live/wc/' + f, import.meta.url), 'utf8')).join('\n');
function harness() {
  let live = 'A', tool, opened = 0, downloads = 0;
  const rows = [{status:'open', date:'20261201', place:'A 비밀 사용처', card:'A 카드', amount:123, supplier:'A 비밀 공급자', sum:123}];
  const view = rows => ({rows, cards:[], counts:{open:rows.length, all:rows.length, other:0}, amount:123, openAmount:123});
  const c = {currentKey:'A', getUserKey:()=>live, GW:{}, S:{view:'other'}, HOME_ACTS:{}, R:{cduBackFrom:()=>'20261201', cduPeriod:()=>({from:'20261201',to:'20261231'}), cduView:view, etxView:view, cduDayLabel:x=>x, cduStatusLabel:()=>'', etxStatusLabel:()=>'', etxTaxLabel:()=>'', cduSlipUrl:()=>'', CDU_PERIODS:[], CDU_STATES:[], ETX_STATES:[], toCsv:()=>''}, Date, URL, location:{origin:'https://example.com'}, window:{open:()=>{opened++; return {}; }}, esc:x=>String(x ?? ''), won:x=>String(x), pgh:()=>'', budgetModeTabs:()=>'', ic:()=>'', renderMain(){}, toast(){}, download(){downloads++;}, openPaymentHub(){opened++;}, chatRegisterTool:t=>{tool=t;}, $:()=>null};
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

test('결의 작성자는 뒤에서 한 번만 읽어 보이던 줄에 붙이고, 자료가 바뀌었으면 다시 그리지 않는다', async () => {
  const note = {innerHTML: ''};
  const body = sources.slice(sources.indexOf('const evidenceKey ='), sources.indexOf('const evidenceAuthorCsv ='));
  const {load, html, paint} = new Function('R', 'esc', '$', body + '\nreturn {load: evidenceAuthorLoad, html: evidenceAuthorHtml, paint: evidenceAuthorDraw};')({evidenceAuthorLabel: r => r.resolutionDetail?.author || (r.status === 'done' ? '확인되지 않음' : '')}, String, () => note);
  const row = (status, resolution) => ({status, resolution});
  const data = () => ({from: '20261201', to: '20261224', rows: [row('done', '20261202-1'), row('open', '20261202-1'), row('done', '20261203-2'), {...row('done', '20261202-1'), resolutionDate: '20261130'}]});
  const settle = () => new Promise(r => setTimeout(r, 0));
  const slot = {data: data()}, asked = [];
  let draws = 0;
  const read = async q => { asked.push(q); return {rows: [{status: 'done', resolution: '20261202-1', resolutionDetail: {author: '가나다'}}]}; };
  load(slot, read, () => draws++);
  assert.match(html(slot.data.rows[0], slot.data), /작성자 확인 중/);
  load(slot, read, () => draws++);
  await settle();
  assert.equal(asked.length, 1);
  assert.equal(asked[0].withAuthors, true);
  assert.equal(draws, 1);
  assert.match(html(slot.data.rows[0], slot.data), /작성자: 가나다/);
  assert.equal(slot.data.rows[1].resolutionDetail, undefined);
  assert.match(html(slot.data.rows[2], slot.data), /확인되지 않음/);
  assert.equal(slot.data.rows[3].resolutionDetail, undefined, '결의번호만 같고 결의일이 다른 줄에는 붙이지 않는다');
  // 표와 알림만 바꾸고, 기간이 바뀌었으면 그대로 둔다
  const box = {innerHTML: '이전'};
  paint({from: '20261201', to: '20261224', authorError: true}, {from: '20261101', to: '20261130'}, box, () => '새 표');
  assert.equal(box.innerHTML, '이전');
  paint({from: '20261201', to: '20261224', authorError: true}, {from: '20261201', to: '20261224'}, box, () => '새 표');
  assert.equal(box.innerHTML, '새 표');
  assert.match(note.innerHTML, /모두 읽지 못했습니다/);
  // 실패는 알림으로 남기고 목록은 그대로 둔다
  const bad = {data: data()};
  load(bad, async () => { throw new Error('x'); }, () => draws++);
  await settle();
  assert.equal(bad.data.authorError, true);
  assert.equal(draws, 2);
  // 회계단위가 바뀐 답은 붙이지 않는다
  const other = {data: {...data(), unit: '1'}};
  load(other, async () => ({unit: '2', rows: [{status: 'done', resolution: '20261202-1', resolutionDetail: {author: '가나다'}}]}), () => {});
  await settle();
  assert.equal(other.data.rows[0].resolutionDetail, undefined);
  assert.equal(other.data.authorError, true);
  // 읽는 동안 기간이나 계정이 바뀌면 늦은 답으로 다시 그리지 않는다
  const moved = {data: data()};
  load(moved, read, () => draws++);
  moved.data = null;
  await settle();
  assert.equal(draws, 2);
});
