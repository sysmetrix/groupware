import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import * as docs from '../src/live/doc-find.mjs';
import * as plans from '../src/live/todo-plan.mjs';
import {weeklyDraftPeriod} from '../src/live/briefing.mjs';

const read = n => readFileSync(new URL(`../src/live/wc/${n}`, import.meta.url), 'utf8');
const section = (n, end) => read(n).split(end)[0];
const esc = value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const html = {esc, pgh: (title, sub = '', actions = '') => `<h1>${title}</h1>${sub}${actions}`, ic: () => '', segBar: () => '', hl: esc, ymd8: esc, shortWhen: esc};

function searchFixture(responses) {
  const S = {view: 'search', search: {kw: '', period: '', types: ['doc', 'mail'], more: {}, init: true}, raw: {principal: {deptName: '전략경영실'}}};
  const inputs = {}, calls = [];
  const R = {...plans, ...docs, dday: () => 0, kstNow: d => ({date: new Date(d.getTime() + 9 * 3600000).toISOString().slice(0, 10)})};
  const TD = {list: [], complete: true};
  const ctx = {...html, S, R, TD, GW: {searchLabels: {doc: '문서', mail: '메일'}, search: async (kw, opts) => { calls.push({kw, ...opts}); return {keyword: kw, groups: responses.shift()}; }}, $: sel => inputs[sel], render() {}, renderMain() {}, toast() {}, go: v => { S.view = v; }, store: {get: (_, fallback) => fallback, set() {}}};
  const api = runInNewContext(section('work/search-board.js', '  // ----- 할 일 보드') + read('work/docs.js') + '\n({carrySearchInputs, runSearch, searchMore, vSearch, dfRun, dfState, dfChange, vDocs});', ctx);
  return {S, inputs, calls, TD, ...api};
}
const doc = {docId: 'd1', title: '감사 계획', form: '접수문서', dept: '전략경영실'};
const found = {items: [doc], total: 2, reliableTotal: 2};
const zero = {items: [], total: 0, reliableTotal: 0};

test('search tabs carry edited keyword/period without searching or replacing prior results', async () => {
  const h = searchFixture([{doc: found, mail: zero}, {doc: {items: [], total: 2, reliableTotal: 2}}]);
  h.S.search.kw = '실행한 검색'; h.S.search.period = '1'; await h.runSearch();
  h.inputs['#sq'] = {value: '  편집 중인 검색  '}; h.inputs['#speriod'] = {value: '3'};
  h.carrySearchInputs('search', 'docs');
  assert.match(h.vDocs(), /<h1>결재·메일<\/h1>결재문서만 찾고/); // v1.193: 제목은 상위 메뉴 이름(결재·메일), 탭 이름이 결재문서 찾기
  assert.match(h.vDocs(), /value="  편집 중인 검색  "/);
  assert.match(h.vDocs(), /value="3" selected/);
  h.dfChange({id: 'dfPeriod', value: '12'});
  h.inputs['#dfq'] = {value: '반대 방향 검색'}; h.carrySearchInputs('docs', 'search');
  assert.equal(h.S.search.kw, '반대 방향 검색'); assert.equal(h.S.search.period, '12');
  assert.match(h.vSearch(), /“실행한 검색” · \d{4}-\d{2}-\d{2} ~ \d{4}-\d{2}-\d{2}/);
  assert.equal(h.calls.length, 1);
  await h.searchMore('doc');
  assert.equal(h.calls[1].kw, h.calls[0].kw); assert.equal(h.calls[1].from, h.calls[0].from); assert.equal(h.calls[1].to, h.calls[0].to);
  assert.match(h.vSearch(), /추가 응답이 없어 전체 결과를 확인하지 못했습니다/);
});

test('integrated search distinguishes confirmed zero from unavailable sources or counts', async () => {
  const h = searchFixture([{doc: zero, mail: zero}, {doc: found, mail: {...zero, error: true, message: '읽기 실패'}}, {doc: {...zero, reliableTotal: null}, mail: {...zero, reliableTotal: null}}]);
  h.S.search.kw = '감사 자료'; await h.runSearch();
  assert.match(h.vSearch(), /이 범위에서 결과 0건/);
  await h.runSearch();
  assert.match(h.vSearch(), /일부 조회 실패 또는 범위 미확인/);
  assert.match(h.vSearch(), /<span class="bdg tag">결재문서<\/span>/);
  assert.match(h.vSearch(), /2건 중 1건 확인/);
  assert.doesNotMatch(h.vSearch(), /이 범위에서 결과 0건/);
  await h.runSearch();
  assert.match(h.vSearch(), /전체 건수 미확인/);
  assert.doesNotMatch(h.vSearch(), /이 범위에서 결과 0건/);
});

test('integrated search also finds my to-dos (including finished ones) and shows when they could not be read', async () => {
  const h = searchFixture([{doc: zero, mail: zero}, {doc: zero, mail: zero}, {doc: zero, mail: zero}]);
  h.TD.list = [{id: 't1', title: '감사 자료 취합', due: '2026-12-09', done: false, memo: '', meta: {}, checklist: []}, {id: 't2', title: '지난 감사 자료 정리', done: true, doneDate: '2026-03-01', due: '2026-03-01', memo: '', meta: {}, checklist: []}];
  const fresh = searchFixture([]); fresh.S.search.init = false; fresh.vSearch();
  assert.ok(fresh.S.search.types.includes('schedule')); // 일정은 처음부터 찾을 곳에 들어 있다
  h.S.search.kw = '감사 자료'; await h.runSearch();
  const v = h.vSearch();
  assert.match(v, /내 할 일 <span class="muted">2건/);
  assert.match(v, /data-act="mineOpen" data-id="t1"/); assert.match(v, /data-act="mineOpen" data-id="t2"/);
  assert.match(v, /<span class="bdg tag">완료 업무<\/span>/);
  assert.doesNotMatch(v, /이 범위에서 결과 0건/);
  // 내 할 일 칩을 끄면 그 묶음은 찾지도 보이지도 않는다
  h.S.search.noMine = true; await h.runSearch();
  assert.doesNotMatch(h.vSearch(), /data-act="mineOpen"/);
  // 할 일 목록을 읽지 못했으면 0건이 아니라 조회 실패로 보인다
  h.S.search.noMine = false; h.TD.list = null; await h.runSearch();
  assert.match(h.vSearch(), /내 할 일 <span class="muted">조회 실패/); assert.match(h.vSearch(), /일부 조회 실패 또는 범위 미확인/);
});
test('approval document pagination keeps edited inputs, type text and prior rows on failure', async () => {
  const h = searchFixture([{doc: found}, {doc: {...zero, error: true, message: '접근 오류'}}, {doc: {...zero, reliableTotal: null}}]);
  await h.dfRun('원래 검색');
  h.dfState().kw = '아직 미실행'; h.dfChange({id: 'dfPeriod', value: '1'});
  await h.dfRun('원래 검색', true);
  assert.equal(h.calls.length, 2); assert.equal(h.calls[1].from, h.calls[0].from);
  assert.match(h.vDocs(), /추가 조회 실패.*불러온 결과만 표시/);
  assert.match(h.vDocs(), /df-b df-recv">접수<\/span>/);
  assert.match(h.vDocs(), /value="아직 미실행"/);
  await h.dfRun('새 문서');
  assert.match(h.vDocs(), /결과 유무를 확인하지 못했습니다/);
  assert.doesNotMatch(h.vDocs(), /이 검색 범위에서 결과 0건/);
});

test('budget actual and forecast stay separate and missing plans do not become zero', () => {
  const rows = [{level: '항', code: 'A1', name: '사업'}, {level: '세', code: 'A10', name: '여비', budget: 1000, executed: 400}];
  const b = {project: 'P1', filter: 'A1', table: {rows, year: 2026, asOf: '2026-11-24T03:00:00Z'}};
  const TD = {list: null};
  const ctx = {...html, R: plans, S: {view: 'budget', budget: b, settings: {budget: []}}, TD, won: String, pct: v => `${v}%`, today: () => '2026-11-24'};
  const api = runInNewContext(section('budget/plan.js', '  // ----- 계획서에서 가져오기') + `
    BP.ledger[bpKey('P1','A1')] = {fails:['A10'], rows:[], at:'2026-11-24T03:00:00Z', sum:0, exec:400};
    ({render: () => bpView(S.budget)});`, ctx);
  assert.match(api.render(), /집행 400원 \(40%\) · 잔액 600원/);
  assert.match(api.render(), /회계연도 2026 · 자료 조회 기준 2026-11-24 12:00 KST/);
  assert.match(api.render(), /계획 자료 미확인/);
  assert.match(api.render(), /결의 합계 0원이 집행액 400원과 400원 다릅니다/);
  TD.list = [{id: 'p', title: '출장', meta: {b: {p: 'P1', h: 'A1', c: 'A10', a: 150, d: '2026-12-01'}}}];
  assert.match(api.render(), /연말 예상 집행액<\/b> · 550원/);
  assert.match(api.render(), /확정 집행액이 아닙니다/);
  assert.match(api.render(), /일부 세목의 결의 자료가 없어/);
});

test('report copy and exports preserve scope, as-of time and coverage warnings', () => {
  const S = {weekly: '[자료 범위: 접수 미조회]\n[자료 조회 기준: 2026-11-24 12:00 KST]\n[보고 기간: 20261121 ~ 20261124]\n초안', a: {collectedAt: '2026-11-24T03:00:00Z', sessionExpired: true, summary: {}, failed: [{name: '<메일>&'}]}};
  const R = {weeklyDraftPeriod, kstNow: () => ({y: 2026, m: 11, d: 24}), renderHtml: () => '<h1>그룹웨어 업무 브리핑</h1>', renderMarkdown: () => '# 브리핑'};
  const rpSrc = read('report/report-state.js') + '\n' + read('report/report-editor.js') + '\n' + read('report/report-check.js');
  const api = runInNewContext(rpSrc + '\nreportState().range = {from: "2026-11-21", to: "2026-11-24"};\n({vReport, vBriefing, weeklyExportText, briefHtml, briefExportText, briefExportHtml});', {...html, S, R, store: {get: () => null}, today: () => '2026-11-24', currentKey: 'u1', getUserKey: () => 'u1', mineVisible: () => [], fmtDays: () => '-', STATE_NAME: {todo: '할 일', urgent: '급함'}, stateOf: x => x.state || 'todo', isMine: () => true, isHidden: () => false, isSnoozed: () => false, resurfaced: () => false, ddayText: () => 'D-day', won: String});
  assert.match(api.vReport(), /초안 복사.*한글\(HWPX\).*엑셀\(XLSX\).*HTML 저장/s);
  assert.match(api.vBriefing(), /브리핑 요약 복사.*한글\(HWPX\).*엑셀\(XLSX\).*HTML 저장/s);
  assert.match(api.vReport(), /그룹웨어에는 제출되지 않습니다/);
  assert.match(api.vReport(), /id="wkFrom"[^>]+2026-11-21/);
  assert.doesNotMatch(api.vReport(), /<iframe/);
  assert.doesNotMatch(api.vBriefing(), /<iframe/, '점검·브리핑도 구버전 iframe 없이 네이티브 화면으로 그린다');
  assert.equal(api.weeklyExportText(), S.weekly);
  S.weekly = '메모만 있는 옛 초안';
  assert.match(api.weeklyExportText(), /보고 기간: 확인 불가.*자료 조회 기준: 확인 불가.*자료 범위: 확인 불가/s);
  for (const output of [api.briefHtml(), api.briefExportHtml(), api.briefExportText()]) {
    assert.match(output, /2026-11-24 12:00 KST/);
    assert.match(output, /일부 자료 미조회.*미조회는 0건이 아닙니다/);
  }
  assert.match(api.briefExportHtml(), /&lt;메일&gt;&amp;/);
});
