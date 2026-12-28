// 예산 증빙(카드·세금계산서·지출 점검·증빙 불러오기·비서 대화) 회귀 시험. 자료는 모두 지어낸 것이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as CU from '../src/live/card-usage.mjs';
import {chatIntent} from '../src/live/chat.mjs';

const read = f => readFileSync(new URL('../src/live/wc/budget/' + f, import.meta.url), 'utf8');
const sources = ['card.js', 'etax.js', 'expense.js', 'expense-audit.js'].map(read).join('\n');
const LATE = /회계마감이 지난 결의 전 건이 있습니다\. 처리 방법은 회계 담당자에게 확인하세요\./;
const NOW = '2026-12-10T03:00:00Z';
const card = (date, amount, approvalNo, extra = {}) => ({date, time: '10:00', card: '예시카드1', place: '예시가게' + approvalNo, amount, approvalNo, status: 'open', ...extra});
const inv = (date, sum, balance, status = 'open', extra = {}) => ({date, supplier: '예시상사' + sum, bizNo: '1234567890', issueNo: 'N' + sum, sum, balance, vat: 0, taxType: '2', item: '예시', status, resolution: status === 'open' ? '' : date + '-1', ...extra});
const tick = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };

function world({cards = [], invoices = [], now = NOW, phase = 'far', docs = [], pending = []} = {}) {
  const calls = [], tools = {}, hub = [], toasts = [], files = [], going = [];
  let live = 'A', mode = 'card';
  class FakeDate extends Date { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return Date.parse(now); } }
  const overlay = {innerHTML: '', firstElementChild: null, querySelectorAll: () => []};
  const ask = (kind, rows) => async q => { calls.push({kind, ...q}); return {from: q.from, to: q.to, rows: rows.filter(r => r.date >= q.from && r.date <= q.to), at: now, unit: '1'}; };
  const c = {currentKey: 'A', getUserKey: () => live, Date: FakeDate, URL, setInterval: () => 0, setTimeout, console, document: {visibilityState: 'hidden'}, location: {origin: 'https://example.com'},
    S: {view: 'budget', budget: {}, exp: null}, HOME_ACTS: {}, root: {querySelector: () => null},
    R: {...CU, pendingPayments: () => pending, moneyKo: String, toCsv: rows => String(rows.length)},
    GW: {cardUsage: ask('card', cards), etaxInvoices: ask('etax', invoices)},
    esc: x => String(x ?? '').replace(/</g, '&lt;'), won: n => Number(n || 0).toLocaleString('ko-KR'), ic: () => '', pgh: () => '', budgetModeTabs: () => '', budgetMode: () => mode, budgetSetMode: m => { mode = m; going.push('mode:' + m); },
    bmDeadline: () => ({phase}), renderMain: () => going.push('render'), go: v => { going.push(v); }, closeOverlay: () => going.push('close'), gated: () => false,
    toast: t => toasts.push(t), download: n => files.push(n), patLoad: () => ({docs}), store: {get: (k, f) => f, set() {}},
    openPaymentHub: (...a) => hub.push(a), chatRegisterTool: t => { tools[t.name] = t; }, $: q => q === '#overlay' ? overlay : null};
  vm.createContext(c);
  vm.runInContext(sources + '\nthis.api = {CDU, ETX, cduLoad, etxLoad, vBudgetCard, vBudgetEtax, cduSyncOwner, etxSyncOwner, expLoadEvidence, expRender, expOpenCards, expAuditOpen, exaPick, exaLoad};', c);
  return {c, api: c.api, calls, tools, hub, toasts, files, going, overlay, setMode: m => { mode = m; }, login: k => { live = k; c.currentKey = k; },
    async card() { mode = 'card'; await c.api.cduLoad(); c.api.vBudgetCard(); await tick(); return c.api.vBudgetCard(); },
    async etax() { mode = 'etax'; await c.api.etxLoad(); c.api.vBudgetEtax(); await tick(); return c.api.vBudgetEtax(); }};
}

test('1. 지출 점검에서 고른 카드가 지급 문서 화면으로 넘어간다', async () => {
  const w = world({cards: [card('20261201', 5000, '11')]});
  await w.api.exaLoad(); w.api.exaPick('card:11');
  assert.equal(w.hub.length, 1); assert.equal(w.hub[0][0], false);
  assert.equal(w.hub[0][1].owner, 'A'); assert.equal(w.hub[0][1].card.approval, '11');
});

test('2. 세금계산서: 앞 기간의 결의 전·일부 결의 건을 미결의 금액으로 알리고 함께 보여 준다', async () => {
  const w = world({invoices: [inv('20260310', 100000, 60000, 'partial'), inv('20261105', 30000, 30000), inv('20261106', 9, 0, 'done')]});
  const html = await w.etax();
  assert.match(html, /앞에도 결의 전 세금계산서가 2건 있습니다<\/b> · 미결의 90,000원/); assert.match(html, /2026-01-01부터 확인/); assert.match(html, /data-act="etxBackAll"/);
  assert.deepEqual(w.calls.map(x => [x.from, x.to]), [['20261201', '20261210'], ['20260101', '20261130']]);
  w.c.HOME_ACTS.etxBackAll();
  assert.deepEqual([w.api.ETX.from, w.api.ETX.to, w.api.ETX.period, w.api.ETX.state], ['20260101', '20261210', 'custom', 'open']);
});
test('2. 세금계산서: 앞 기간 확인 실패를 0건과 구분하고 [다시 읽기]로 다시 확인한다', async () => {
  const w = world(), ok = w.c.GW.etaxInvoices;
  w.c.GW.etaxInvoices = q => q.to < '20261201' ? Promise.reject(new Error('예시 오류')) : ok(q);
  assert.match(await w.etax(), /결의 전 세금계산서가 남아 있는지는 확인하지 못했습니다/);
  w.c.HOME_ACTS.etxReload(); assert.equal(w.api.ETX.back, null);
});
test('2. 세금계산서: 앞 기간을 읽는 동안 계정·기간이 바뀌면 이전 결과를 쓰지 않는다', async () => {
  const w = world(), ok = w.c.GW.etaxInvoices, wait = [];
  w.c.GW.etaxInvoices = q => q.to < '20261201' ? new Promise(r => wait.push(r)) : ok(q);
  w.setMode('etax'); await w.api.etxLoad(); w.api.vBudgetEtax(); assert.equal(wait.length, 1);
  w.login('B'); w.api.etxSyncOwner(); assert.equal(w.api.ETX.back, null);
  await w.api.etxLoad(); w.api.vBudgetEtax(); assert.equal(wait.length, 2);
  const before = w.going.length; wait[0]({rows: [inv('20261101', 777, 777)]}); await tick();
  assert.equal(w.going.length, before, '이전 계정의 응답으로 다시 그리지 않는다'); assert.doesNotMatch(w.api.vBudgetEtax(), /777/);
  wait[1]({rows: []}); await tick(); assert.doesNotMatch(w.api.vBudgetEtax(), /앞에도 결의 전/);
});

const session = () => ({p: {kind: '건의', title: '예시', docNo: '1', amount: 0}, planned: 0, cards: [], transfers: []});
test('3. 증빙 불러오기: 최근 3개월에서 취소 짝을 뺀 후보와 조회 기간을 보인다', async () => {
  const w = world({cards: [card('20261015', 5000, '1'), card('20261102', 700, '2'), card('20261103', -700, '2'), card('20261104', -900, '3'), card('20261202', 40, '4', {returned: true})]});
  w.c.S.exp = session(); await w.api.expLoadEvidence('card');
  assert.deepEqual([w.calls[0].from, w.calls[0].to], ['20261001', '20261210']);
  assert.deepEqual(Array.from(w.api.expOpenCards(), r => r.approvalNo), ['1', '4']);
  assert.match(w.overlay.innerHTML, /결의 전 법인카드\(2026-10-01~2026-12-10\)에서 불러오기 \(2건\)/); assert.match(w.overlay.innerHTML, /회수됨/);
});
test('3. 증빙 불러오기: 0건이면 기간과 함께 알린다', async () => {
  const w = world(); w.c.S.exp = session();
  for (const kind of ['card', 'etax']) await w.api.expLoadEvidence(kind);
  assert.equal(w.toasts.length, 2); for (const t of w.toasts) assert.match(t, /결의 전 증빙이 없습니다\(2026-10-01~2026-12-10 조회\)/);
  assert.equal(w.overlay.innerHTML.match(/결의 전 증빙이 없습니다\(2026-10-01/g).length, 2);
});
test('3. 증빙 불러오기: 카드 화면이 좁은 기간을 읽었어도 3개월에서 찾을 수 있고 카드 화면 자료는 그대로다', async () => {
  const w = world({cards: [card('20261015', 5000, '1'), card('20261202', 40, '4')]});
  await w.api.cduLoad(); const shown = w.api.CDU.data;
  w.c.S.exp = session(); w.api.expRender();
  assert.match(w.overlay.innerHTML, /2026-12-01~2026-12-10/); assert.match(w.overlay.innerHTML, /최근 3개월에서 찾기/);
  await w.api.expLoadEvidence('card');
  assert.equal(w.api.expOpenCards().length, 2); assert.doesNotMatch(w.overlay.innerHTML, /최근 3개월에서 찾기/); assert.equal(w.api.CDU.data, shown);
});

test('4. 세금계산서: 결의 전 합계는 미결의 금액이고 표 합계가 위 요약과 같다', async () => {
  const rows = [inv('20261202', 100000, 60000, 'partial'), inv('20261203', 30000, 30000), inv('20261204', 5000, 0, 'done')];
  assert.equal(CU.etxView(rows, {state: 'open'}).amount, 90000); assert.equal(CU.etxView(rows, {state: 'all'}).amount, 135000); assert.equal(CU.etxView(rows, {state: 'all'}).due, 90000);
  const w = world({invoices: rows}); let html = await w.etax();
  assert.match(html, /결의 전 <b>2건<\/b> · 90,000원/); assert.match(html, /합계 2건<\/td><td class="num">90,000/); assert.match(html, /60,000<div class="muted">총액 100,000/); assert.match(html, /미결의\(원\)/);
  w.api.ETX.state = 'all'; html = w.api.vBudgetEtax();
  assert.match(html, /합계 3건<\/td><td class="num">135,000<div class="muted">미결의 90,000/); assert.match(html, /100,000<div class="muted">미결의 60,000/);
  const r = await w.tools.get_unresolved_evidence.run({kind: 'etax'});
  assert.match(r.text, /세금계산서 2건 미결의 90,000원/); assert.equal(r.data.etax.amount, 90000);
});

const ask = {id: 'd1', docNo: '예시부서-1', title: '예시 건의', date: '2026-12-01', amount: 1, expenseTitle: '예시'};
test('5. 지출 점검: 세금계산서 미결의를 보이고 세금계산서 화면으로 간다', async () => {
  const w = world({invoices: [inv('20260310', 100000, 60000, 'partial')], docs: [ask], pending: [ask]});
  await w.api.expAuditOpen();
  assert.match(w.overlay.innerHTML, /결의 전 세금계산서 1건 · 미결의 60,000원/); assert.match(w.overlay.innerHTML, /data-act="exaEtax"/); assert.match(w.overlay.innerHTML, /대조했습니다/); assert.doesNotMatch(w.overlay.innerHTML, /누락/);
  w.c.HOME_ACTS.exaEtax(); assert.deepEqual(w.going.slice(-4), ['close', 'budget', 'mode:etax', 'render']); assert.equal(w.api.ETX.from, '20260101');
  const r = await w.tools.get_expense_audit.run(); assert.match(r.text, /미결의 60,000원/); assert.equal(r.data.etax.count, 1);
});
test('5. 지출 점검: 세금계산서를 읽지 못하면 0건이 아니라 미확인이다', async () => {
  const w = world({docs: [ask], pending: [ask]}); w.c.GW.etaxInvoices = async () => { throw new Error('예시 오류'); };
  await w.api.expAuditOpen();
  assert.match(w.overlay.innerHTML, /결의 전 세금계산서 미확인/); assert.doesNotMatch(w.overlay.innerHTML, /세금계산서 0건/); assert.match(w.overlay.innerHTML, /조회하지 못한 자료: 세금계산서/);
  assert.match((await w.tools.get_expense_audit.run()).text, /세금계산서 미확인/);
});
test('5. 지출 점검: 대조할 건의·품의가 0건이면 대조하지 못했다고 밝힌다', async () => {
  const w = world(); await w.api.expAuditOpen();
  assert.match(w.overlay.innerHTML, /건의·품의 문서가 0건이라 카드와 대조하지 못했습니다/); assert.doesNotMatch(w.overlay.innerHTML, /대조했습니다|처리할 지출결의 일이 없습니다/);
  assert.match((await w.tools.get_expense_audit.run()).text, /대조하지 못했습니다/);
});

test('6. 앞 기간 확인 시작일은 120일 전과 올해 1월 1일 중 이른 날이고 1년을 넘지 않는다', async () => {
  const at = s => CU.cduBackFrom(new Date(s));
  assert.equal(at('2026-12-10T03:00:00Z'), '20260101'); assert.equal(at('2027-01-10T03:00:00Z'), '20260912');
  assert.equal(at('2026-12-31T15:30:00Z'), '20260903', '한국 시간 1월 1일'); assert.equal(at('2028-12-31T03:00:00Z'), '20280101');
  const w = world({cards: [card('20260105', 1000, '9')]});
  assert.match(await w.card(), /결의 전 카드가 1건 있습니다/); assert.equal(w.calls[1].from, '20260101');
  await w.api.expAuditOpen(); assert.ok(w.calls.filter(x => x.kind === 'card').at(-1).from === '20260101'); assert.match(w.overlay.innerHTML, /2026-01-01부터 결의 전 카드/); assert.match(w.overlay.innerHTML, /예시가게9/);
});

test('7. 쉼표가 든 금액과 하이픈 사업자번호로 찾는다', () => {
  const n = q => CU.cduView([card('20261201', 12000, '1'), card('20261201', 500, '12000')], {q}).rows.length, e = q => CU.etxView([inv('20261201', 100000, 12000, 'partial'), inv('20261202', 7, 7, 'open', {bizNo: '9998887776'})], {q}).rows.length;
  assert.equal(n('12,000'), 1, '승인번호의 숫자에는 걸리지 않는다'); assert.equal(n('12,000원'), 1); assert.equal(n('12000'), 2); assert.equal(n('13,000'), 0);
  assert.equal(e('123-45-67890'), 1); assert.equal(e('123-45-67891'), 0); assert.equal(e('100,000'), 1); assert.equal(e('12,000'), 1);
});

test('8. 회계마감이 지났거나 지난해 결의 전 건이 있으면 세 화면에 한 줄로 안내한다', async () => {
  const cards = [card('20261201', 1000, '1')], invoices = [inv('20261201', 5, 5)];
  let w = world({cards, invoices, phase: 'past'});
  assert.match(await w.card(), LATE); assert.match(await w.etax(), LATE); await w.api.expAuditOpen(); assert.match(w.overlay.innerHTML, LATE);
  w = world({cards, invoices}); assert.doesNotMatch(await w.card(), LATE); assert.doesNotMatch(await w.etax(), LATE); await w.api.expAuditOpen(); assert.doesNotMatch(w.overlay.innerHTML, LATE);
  w = world({cards, invoices, now: '2027-01-10T03:00:00Z'}); assert.match(await w.card(), LATE); assert.match(await w.etax(), LATE);
  w = world({cards: [card('20261201', 10, '1'), card('20261202', -10, '1')], phase: 'past'}); assert.doesNotMatch(await w.card(), LATE, '상쇄된 취소 짝은 세지 않는다');
});

test('9. 비서: 올해·금년·연간 증빙은 올해 기간으로 읽는다', async () => {
  for (const q of ['올해 결의 안 한 카드 있어?', '금년 카드 사용내역 보여줘', '연간 세금계산서 내역 알려줘']) { const r = chatIntent(q, new Date(NOW)); assert.equal(r.tool, 'get_unresolved_evidence', q); assert.equal(r.args.period, 'year', q); }
  assert.equal(chatIntent('지난달 결의 안 한 카드 있어?', new Date(NOW)).args.period, 'last'); assert.equal(chatIntent('이번 달 결의 안 한 카드 있어?', new Date(NOW)).args.period, 'month');
  const w = world({cards: [card('20260203', 1000, '1')]}), t = w.tools.get_unresolved_evidence;
  assert.ok(t.params.properties.period.enum.includes('year'));
  const r = await t.run({kind: 'card', period: 'year'}); assert.match(r.text, /^올해\(1\/1/); assert.equal(r.data.card.count, 1); assert.equal(r.data.period, 'year');
});
test('9. 비서: 결의 전이 0건이면 앞 기간의 미결의를 함께 알리고, 읽지 못하면 그렇게 적는다', async () => {
  const w = world({cards: [card('20261103', 1000, '1')], invoices: [inv('20261104', 100, 40, 'partial')]}), t = w.tools.get_unresolved_evidence;
  const r = await t.run({kind: 'all'});
  assert.match(r.llm, /이 기간에는 결의할 증빙이 없습니다/); assert.match(r.llm, /2026-01-01부터\)에 결의 전 카드가 1건 1,000원 있습니다/); assert.match(r.llm, /세금계산서가 1건 40원 있습니다/); assert.doesNotMatch(r.llm, /예시가게|예시상사/);
  const ok = w.c.GW.cardUsage; w.c.GW.cardUsage = q => q.from === '20260101' ? Promise.reject(new Error('예시')) : ok(q);
  const bad = await t.run({kind: 'card'}); assert.equal(bad.ok, true); assert.match(bad.text, /앞 기간의 결의 전 카드는 확인하지 못했습니다/);
});

test('10. 지출 점검은 회수된 결의 전 카드도 포함하고 회수됨을 적는다', () => {
  const r = CU.exaReport({cards: [card('20261201', 1000, '1', {returned: true})], today: '20261210'});
  assert.equal(r.items.length, 1); assert.match(r.items[0].why, /회수됨/);
  const m = CU.exaReport({cards: [card('20261201', 1000, '1', {returned: true})], pending: [{...ask, amount: 1000}], today: '20261210'}); assert.equal(m.items[0].type, 'ready'); assert.match(m.items[0].why, /회수됨/);
});

test('11. CSV 파일 이름에 상태와 필터 적용 여부가 들어간다', async () => {
  const w = world({cards: [card('20261201', 1000, '1')], invoices: [inv('20261201', 5, 5)]}); await w.card(); await w.etax();
  w.c.HOME_ACTS.cduCsv(); w.api.CDU.state = 'done'; w.api.CDU.q = '예시'; w.c.HOME_ACTS.cduCsv(); w.api.ETX.state = 'all'; w.c.HOME_ACTS.etxCsv();
  assert.deepEqual(w.files, ['카드사용내역_결의전_20261201-20261210.csv', '카드사용내역_결의완료_20261201-20261210_필터적용.csv', '세금계산서_전체_20261201-20261210.csv']);
});

test('12. 비서 답의 카드 건수에 취소 전표가 섞이면 밝힌다', async () => {
  const w = world({cards: [card('20261201', 1000, '1'), card('20261202', -1000, '1'), card('20261203', 50, '2')]});
  const r = await w.tools.get_unresolved_evidence.run({kind: 'card'}); assert.match(r.text, /카드 사용 3건 50원 \(취소 전표 1건 포함\)/);
  const clean = world({cards: [card('20261203', 50, '2')]}); assert.doesNotMatch((await clean.tools.get_unresolved_evidence.run({kind: 'card'})).text, /취소 전표/);
});
