import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../src/live/todo-plan.mjs';

const O = 'https://gw.bwyf.or.kr';

test('사업명: 끝의 계획을 떼고 참가는 남긴다', () => {
  assert.equal(T.tdReportName('2026. 『부천 청소년활동가‘성장판(FAN)Ⅱ’』 운영계획'), '2026. 『부천 청소년활동가‘성장판(FAN)Ⅱ’』');
  assert.equal(T.tdReportName('2026년「서울청년정책박람회」교육(벤치마킹) 참가 계획'), '2026년「서울청년정책박람회」교육(벤치마킹) 참가');
  assert.equal(T.tdReportName('2026년 재단 성과(KPI)관리 시스템 구축·운영 계획'), '2026년 재단 성과(KPI)관리 시스템 구축·운영');
  assert.equal(T.tdReportName('2026년 한양대 캠프 참가계획'), '2026년 한양대 캠프 참가');
  assert.equal(T.tdReportName('2026년 부천여성청소년재단 연간 운영계획'), '2026년 부천여성청소년재단 연간 운영');
});

test('일정 줄에서 가장 늦은 날짜를 읽는다', () => {
  assert.equal(T.tdPlanEnd('  라. 운영일정: 2026. 8. 4.(화)~11. 19.(목) <총 3회>', '2026-07-30'), '2026-11-19');
  assert.equal(T.tdPlanEnd('  나. 참가일시: 2026. 10. 27.(화) 14:00 ~ 16:30', ''), '2026-10-27');
  assert.equal(T.tdPlanEnd('  다. 기간: 2026. 11. 28.(토) ~ 2027. 2. 13.(토)', ''), '2027-02-13');
  assert.equal(T.tdPlanEnd('  다. 기간: 11. 20.~1. 8.', '2026-11-01'), '2027-01-08');
  assert.equal(T.tdPlanEnd('  가. 사업명: 어떤 사업', '2026-11-01'), '');
  assert.equal(T.tdPlanEnd('', ''), '');
});

test('기한: 끝난 뒤 7일, 지났으면 오늘, 모르면 7일 뒤', () => {
  assert.equal(T.tdReportDue('2026-12-21', '2026-12-08'), '2026-12-28');
  assert.equal(T.tdReportDue('2026-11-20', '2026-12-08'), '2026-12-08');
  assert.equal(T.tdReportDue('', '2026-12-08'), '2026-12-15');
});

const plan = (o = {}) => ({id: '100', docNo: '전략경영실-8330', title: '2026. 『성장판』 운영계획', date: '2026-11-16 10:00:00', body: '  라. 운영일정: 2026. 11. 20.(금) 15:00~18:00', reported: false, similarReport: false, ...o});
const NOW = '2026-12-08';

test('결과보고가 없는 계획서는 보고서 할 일로 제안한다(연결·기한·요약 포함)', () => {
  const r = T.tdReportSync({plans: [plan()], todos: [], today: NOW, origin: O});
  assert.equal(r.create.length, 1);
  const c = r.create[0];
  assert.equal(c.title, '보고서(2026. 『성장판』)');
  assert.equal(c.due, NOW); assert.equal(c.late, true);
  assert.match(c.memo, /^▶ 결과보고 미작성 · 일정 종료 · 전략경영실-8330/);
  assert.match(c.memo, /■ 일정: 2026\. 11\. 20\./);
  assert.deepEqual(c.meta.ln[0], {t: 'doc', k: 'u:100', ti: '[계획서] 2026. 『성장판』 운영계획', no: '전략경영실-8330', u: `${O}/#/popup?MicroModuleCode=ea&diKeyCode=100&callComp=UCAP001`});
  assert.ok(T.tdMetaCompose(c.memo, c.meta).ok);
});

test('이미 할 일이 있거나 결과보고가 있거나 비슷한 보고가 있으면 만들지 않는다', () => {
  const todos = [{id: 'td1', title: '보고서(2026. 『성장판』)', done: false, meta: {}}];
  assert.equal(T.tdReportSync({plans: [plan()], todos, today: NOW, origin: O}).create.length, 0);
  assert.equal(T.tdReportSync({plans: [plan()], reports: [{id: '7', docNo: '전략경영실-9', title: '2026. 『성장판』 운영 결과보고', date: '2026-12-01', refs: ['전략경영실-8330(2026. 11. 16., "x")']}], todos: [], today: NOW, origin: O}).create.length, 0);
  const sim = T.tdReportSync({plans: [plan({similarReport: true})], todos: [], today: NOW, origin: O});
  assert.equal(sim.create.length, 0); assert.equal(sim.skipped.similar, 1);
  const byLink = [{id: 'td2', title: '보고서(다른 이름)', done: false, meta: {ln: [{k: 'u:100'}]}}];
  assert.equal(T.tdReportSync({plans: [plan()], todos: byLink, today: NOW, origin: O}).create.length, 0);
});

test('결과보고가 올라간 계획서의 안 끝낸 할 일은 끝낼 제안으로 나온다', () => {
  const todos = [{id: 'td1', title: '보고서(2026. 『성장판』)', done: false, meta: {ln: [{k: 'u:100', no: '전략경영실-8330'}]}}, {id: 'td9', title: '보고서(다른 일)', done: true, meta: {}}];
  const reports = [{id: '200', docNo: '전략경영실-9000', title: '2026. 『성장판』 운영 결과보고', date: '2026-12-01', refs: ['전략경영실-8330(2026. 11. 16., "2026. 『성장판』 운영계획")']}];
  const r = T.tdReportSync({plans: [plan({reported: true})], reports, todos, today: NOW, origin: O});
  assert.equal(r.create.length, 0);
  assert.equal(r.finish.length, 1);
  assert.equal(r.finish[0].todoId, 'td1');
  assert.equal(r.finish[0].report.docNo, '전략경영실-9000');
  const done = T.tdReportSync({plans: [plan({reported: true})], reports, todos: [{...todos[0], done: true}], today: NOW, origin: O});
  assert.equal(done.finish.length, 0);
});

test('결과보고 연결은 10개까지, 같은 문서는 한 번만', () => {
  const m = T.tdReportLink({ln: Array.from({length: 10}, (_, i) => ({k: 'u:' + (i + 1)}))}, {id: '9', docNo: '전략경영실-1', title: '결과보고', url: 'https://x/'});
  assert.equal(m.ln.length, 10); assert.equal(m.ln.at(-1).k, 'u:9');
  const again = T.tdReportLink(m, {id: '9', docNo: '전략경영실-1', title: '결과보고', url: 'https://x/'});
  assert.equal(again.ln.filter(l => l.k === 'u:9').length, 1);
});
test('결과보고 할 일 찾기: 버튼·조각·처리기·드래프트 연결이 이어져 있다', () => {
  const rd = f => readFileSync(new URL('../src/live/wc/' + f, import.meta.url), 'utf8');
  assert.match(rd('todo/todo.js'), /data-act="tdReportOpen"/);
  assert.ok(JSON.parse(rd('manifest.json')).parts.includes('todo/report-sync.js'));
  const rs = rd('todo/report-sync.js');
  for (const a of ['tdReportOpen', 'rsPickC', 'rsPickF', 'rsPickR', 'rsApply']) assert.match(rs, new RegExp('HOME_ACTS\\.' + a + ' = '));
  assert.match(rs, /R\.tdReportSync\(/);
  assert.match(rs, /R\.tdReportLink\(/);
  assert.match(rs, /learnPatterns\(\{limit: 12, budgetMs: 60000, quiet: true, onlyPlanReport: true\}\)/);
  assert.match(rd('drafting/draft-engine.js'), /pending\.allPlans = /);
  assert.match(rd('areas.json'), /"getPendingPlansList"/);
});
test('중간·상반기 보고만 있으면 결과보고로 치지 않는다(만들기는 하고 끝내지는 않는다)', () => {
  const interim = [{id: '300', docNo: '전략경영실-6382', title: '2026년 KPI 상반기 추진 현황 결과보고', date: '2026-09-02', refs: ['전략경영실-8330(2026. 11. 16., "x")']}];
  assert.equal(T.tdReportSync({plans: [plan()], reports: interim, todos: [], today: NOW, origin: O}).create.length, 1);
  const todos = [{id: 'td1', title: '보고서(2026. 『성장판』)', done: false, meta: {ln: [{k: 'u:100'}]}}];
  assert.equal(T.tdReportSync({plans: [plan()], reports: interim, todos, today: NOW, origin: O}).finish.length, 0);
});

test('계획서가 여럿 연결된 할 일은 모두 결과보고가 올라갔을 때만 끝내자고 한다', () => {
  const todos = [{id: 'td1', title: '보고서(AX)', done: false, meta: {ln: [{k: 'u:100'}, {k: 'u:101'}]}}];
  const plans = [plan(), plan({id: '101', docNo: '전략경영실-8331', title: '다른 운영계획'})];
  const rep = (no, id) => ({id, docNo: '전략경영실-' + id, title: '결과보고', date: '2026-12-01', refs: [`${no}(2026. 11. 16., "x")`]});
  const one = T.tdReportSync({plans, reports: [rep('전략경영실-8330', '900')], todos, today: NOW, origin: O});
  assert.equal(one.finish.length, 0);
  const both = T.tdReportSync({plans, reports: [rep('전략경영실-8330', '900'), rep('전략경영실-8331', '901')], todos, today: NOW, origin: O});
  assert.equal(both.finish.length, 1); assert.equal(both.finish[0].todoId, 'td1');
});
test('메모 갱신: GW 비서가 만든 메모의 첫 줄만, 일정이 끝났을 때 바꾼다', () => {
  const body = '  라. 운영일정: 2026. 12. 20.(일) 15:00~18:00';
  const made = T.tdReportSync({plans: [plan({body})], todos: [], today: '2026-12-01', origin: O}).create[0];
  assert.match(made.memo, /^▶ 결과보고 미작성 · 일정 ~12\/20 · /);
  const todo = {id: 'td1', title: made.title, done: false, memo: made.memo, meta: made.meta};
  const pl = [plan({body})];
  assert.equal(T.tdReportSync({plans: pl, todos: [todo], today: '2026-12-10', origin: O}).refresh.length, 0);
  const r = T.tdReportSync({plans: pl, todos: [todo], today: '2026-12-21', origin: O}).refresh;
  assert.equal(r.length, 1);
  assert.match(r[0].to, /^▶ 결과보고 미작성 · 일정 종료 · 전략경영실-8330/);
  assert.equal(r[0].memo.split('\n').slice(1).join('\n'), made.memo.split('\n').slice(1).join('\n'));
  // 사용자가 직접 쓴 메모, 끝낸 할 일, 일정을 모르는 계획은 건드리지 않는다
  const own = {...todo, memo: '▶ 결과보고 미작성 · 일정 ~12/20 · 내가 쓴 글'};
  assert.equal(T.tdReportSync({plans: pl, todos: [own], today: '2026-12-21', origin: O}).refresh.length, 0);
  assert.equal(T.tdReportSync({plans: pl, todos: [{...todo, done: true}], today: '2026-12-21', origin: O}).refresh.length, 0);
  assert.equal(T.tdReportSync({plans: [plan({body: ''})], todos: [todo], today: '2026-12-21', origin: O}).refresh.length, 0);
});
