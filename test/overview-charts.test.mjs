// 흐름·보고 > 실적·현황 (v1.258): 기간·범위(내 업무/우리 부서) 연동 분석·드릴다운·바구니 담기 테스트.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import * as B from '../src/live/briefing.mjs';
import * as RP from '../src/live/report-model.mjs';

const dashSrc = readFileSync(new URL('../src/live/wc/report/report-dash.js', import.meta.url), 'utf8');
const esc = v => String(v ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const segBar = (label, act, opts, cur) => `<div class="seg" role="group" aria-label="${esc(label)}">${opts.map(([v, t]) => `<button type="button" data-act="${act}" data-v="${esc(v)}" aria-pressed="${cur === v}">${esc(t)}</button>`).join('')}</div>`;
const renderDash = (w, extra = {}) => runInNewContext(dashSrc + '\nvOverview()', {
  R: {...B, ...RP},
  S: {a: {budget: {projects: []}}, settings: {budget: []}},
  GW: {context: () => ({compName: '예시재단'})},
  TD: {list: []},
  esc, segBar, pgh: t => `<h1>${esc(t)}</h1>`, won: n => Number(n || 0).toLocaleString('ko-KR'),
  reportState: () => w,
  reportCurrentBudgetRows: () => extra.budgetRows || [],
  ...extra,
});

const baseState = (over = {}) => ({
  scope: 'mine', preset: 'month', busy: false,
  range: {from: '2026-12-01', to: '2026-12-26'},
  basket: new Set(), filter: {bucket: '', project: '', kind: ''},
  cache: {docs: [], receipts: [], dept: [], err: '', deptErr: '', partial: false, deptPartial: false},
  ...over,
});

test('실적·현황(내 업무): 기간 추이·사업 비중·예산·목록 드릴다운과 보고서 담기를 제공한다', () => {
  const docs = [
    {docId: '1', title: '『청소년 사업』 운영계획', date: '2026-12-03', form: '일반기안문', status: '결재완료', docNo: '예시-1', url: 'https://gw.bwyf.or.kr/#/popup?x=1'},
    {docId: '2', title: '『청소년 사업』 강사비 지급', date: '2026-12-10', form: '지출결의서', status: '결재중', docNo: '예시-2', url: 'https://gw.bwyf.or.kr/#/popup?x=2'},
    {docId: '3', title: '연차휴가 신청', date: '2026-12-12', form: '연차휴가신청서', status: '결재완료'},
  ];
  const html = renderDash(baseState({cache: {docs, receipts: [], dept: [], err: '', deptErr: ''}}), {
    budgetRows: [{project: 'A201', code: '노121', name: '청소년 사업', budget: 1000000, executed: 650000, balance: 350000, rate: 65, rateText: '65.00%', status: '집행 중'}],
  });
  assert.match(html, /<h1>흐름·보고<\/h1>/);
  assert.match(html, /기간별 상신 추이/);
  assert.match(html, /사업별 추진 비중/);
  assert.match(html, /관심 사업 예산 집행/);
  assert.match(html, /65\.00%/);
  assert.match(html, /data-act="rpBasketToggle" data-k="sub:1"/);
  assert.doesNotMatch(html, /연차휴가 신청/, '복무 신청은 기안 실적 목록에서 제외한다');
});

test('실적·현황(우리 부서): 근태 신청을 제외하고 비공개 제목을 숨기며 직원별 건수를 보이지 않는다', () => {
  const dept = [
    {id: 'd1', title: '청소년 정책 협의', date: '2026-12-05', task: '청소년 정책', group: '기획', form: '일반기안문', who: '예시직원A', no: '부서-10'},
    {id: 'd2', title: '민감 인사 문건', date: '2026-12-06', task: '인사 관리', group: '경영', form: '일반기안문', who: '예시직원B', secret: true, no: '부서-11'},
    {id: 'd3', title: '연차 신청', date: '2026-12-07', task: '근무상황부(기획)', group: '근무상황부', form: '휴가신청서', who: '예시직원A'},
  ];
  const html = renderDash(baseState({scope: 'dept', cache: {docs: [], receipts: [], dept, err: '', deptErr: ''}}));
  assert.match(html, /부서문서함 완료 2건/);
  assert.match(html, /근태 신청 1건 제외\(개인 사정\)/);
  assert.match(html, /직원별 처리 건수는 비교하지 않습니다/);
  assert.match(html, /비공개 문서/);
  assert.doesNotMatch(html, /민감 인사 문건|예시직원A|예시직원B/);
});

test('실적·현황: 읽는 중과 오류 상태를 정직하게 보인다', () => {
  assert.match(renderDash(baseState({busy: true, cache: {docs: null}})), /aria-busy="true"/);
  assert.match(renderDash(baseState({cache: {docs: null, err: '상신 문서를 읽지 못했습니다.'}})), /상신 문서를 읽지 못했습니다/);
});
