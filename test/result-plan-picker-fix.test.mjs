// 결과보고 대상 계획서 선택: 지출결의서/접수문서에 밀려 계획서가 0건이 되는 버그 방지 및 즉시 조회·검색 검증
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as briefing from '../src/live/briefing.mjs';
import {tdReportFits} from '../src/live/todo-plan.mjs';
const B = {...briefing, tdReportFits};

const src = readFileSync(new URL('../src/live/wc/drafting/draft-engine.js', import.meta.url), 'utf8');

test('onlyPlanReport 학습은 지출결의서·접수문서를 건너뛰고 일반기안문 계획·결과보고를 즉시 후보로 올린다', async () => {
  const part = src.slice(src.indexOf('  async function learnPatterns('), src.indexOf('  // ---------- 새 기안 창 열기'));
  const readIds = [];
  const saved = {};
  const subDocs = [
    ...Array.from({length: 15}, (_, i) => ({docId: 'exp' + i, tiKeyCode: '1011', form: '지출결의서(기안포함)(A10)', title: `운영비 지급 ${i}`, docNo: `지출-${i}`, date: '2026-12-01'})),
    {docId: 'rec1', tiKeyCode: '0000000001', form: '-', title: '공문 접수 안내', docNo: '접수-1', date: '2026-12-01'},
    {docId: 'plan1', tiKeyCode: 'mg_20160303185413307', form: '일반기안문', title: '2026년 청년 포럼 운영계획', docNo: '전략-100', date: '2026-11-25'},
    {docId: 'plan2', tiKeyCode: 'mg_20160303185413307', form: '일반기안문', title: 'AI 빌더 참가 계획', docNo: '전략-101', date: '2026-11-20'},
    {docId: 'rep1', tiKeyCode: 'mg_20160303185413307', form: '일반기안문', title: '2026년 청년 포럼 결과보고', docNo: '전략-120', date: '2026-11-28'},
  ];
  const ctx = {
    learning: null, learningOwner: null, learningEpoch: null, currentKey: 'A', getUserKey: () => 'A', S: {apEpoch: 1}, syncPatternSession() {}, reportLearning() {},
    HR_FORMS: /^(36|40|43|1012|1021)$/,
    GW: {submittedRange: async () => ({docs: subDocs})},
    R: B,
    patLoad: () => ({docs: saved}),
    patSaveDoc: d => { saved[d.id] = d; },
    readDocPattern: async it => {
      readIds.push(it.id);
      return {...it, binder: '사업철', refs: it.id === 'rep1' ? ['전략-100(2026.11.25.)'] : [], body: '본문'};
    },
    toast() {}, logError() {}, Date,
  };
  const api = vm.runInNewContext(part + '\n;({learnPatterns, getPendingPlansList})', ctx);
  const res = await api.learnPatterns({limit: 2, budgetMs: 5000, quiet: true, onlyPlanReport: true});
  assert.equal(res.done, 2);
  // 지출결의서/접수문서는 단 1건도 읽지 않고 결과보고서(rep1)를 최우선으로 읽는다
  assert.deepEqual(readIds, ['rep1', 'plan1']);
  // limit=2여서 plan2는 아직 미학습이지만, getPendingPlansList에는 즉시 후보로 올라오고
  // rep1 참조번호(전략-100)와 일치한 plan1은 정확히 제외된다
  const list = api.getPendingPlansList(res);
  assert.equal(list.totalPlans, 2);
  assert.equal(list.excludedCount, 1);
  assert.equal(list.length, 1);
  assert.equal(list[0].id, 'plan2');
  assert.equal(list[0].unlearned, true);
});

test('drafting/draft-engine.js는 600줄 이하이며 미학습 계획서 선택 시 온디맨드 본문 로드를 지원한다', () => {
  assert.ok(src.split('\n').length <= 600);
  assert.match(src, /const subMeta = !plan && getPendingPlansList\.sub/);
  assert.match(src, /const loaded = await readDocPattern\(stale \|\| subMeta\)/);
});
