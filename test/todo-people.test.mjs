import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync, readdirSync} from 'node:fs';
import {TD_MAX_PP, tdMetaCompose, tdMetaParse, tdPeople, tdPeopleAdd, tdPeopleCheck} from '../src/live/todo-plan.mjs';
import {attBindersOf, attDeptFilter} from '../src/live/attendance-model.mjs';
import {buildPlanSkeleton} from '../src/live/draft-model.mjs';

// 할 일 관계자와, 조건을 로그인한 사람 기준으로 정하는지(v1.255). 이름은 모두 지어낸 것이다.
const read = p => readFileSync(new URL('../src/live/' + p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const NOW = new Date('2026-12-26T14:05:00Z'); // 한국 시각 23:05

test('관계자: 이름과 직위를 넣고, 같은 사람과 여덟 명 넘는 것은 넣지 않으며, 확인한 때를 적었다 푼다', () => {
  const a = tdPeopleAdd([], '예시가 팀장, 예시나 · 예시가 팀장'); assert.deepEqual([a.pp, a.added, a.skipped], [[['예시가', '팀장', ''], ['예시나', '', '']], 2, 1]);
  const c = tdPeopleCheck(a.pp, 0, true, NOW); assert.deepEqual(tdPeople({pp: c}), [{name: '예시가', duty: '팀장', at: '2026-12-26 23:05'}, {name: '예시나', duty: '', at: ''}]); assert.equal(a.pp[0][2], '', '원래 목록은 바꾸지 않는다'); assert.equal(tdPeople({pp: tdPeopleCheck(c, 0, false, NOW)})[0].at, '');
  assert.equal(tdPeopleAdd([], Array.from({length: 12}, (_, i) => '사람' + i).join(',')).pp.length, TD_MAX_PP); assert.deepEqual(tdPeople(null), []); assert.deepEqual(tdPeople({pp: ['x', [], ['가', '', '깨짐']]}), [{name: '가', duty: '', at: ''}]);
});
test('관계자는 그룹웨어 ToDo 내용에 남고 다시 읽히며, 그룹웨어 화면에서도 사람이 읽을 수 있다', () => {
  const pp = tdPeopleCheck(tdPeopleAdd([], '예시가 팀장, 예시나 센터장').pp, 0, true, NOW), c = tdMetaCompose('메모', {pp}); assert.ok(c.ok); assert.match(c.text, /관계자: 예시가 팀장\(확인 12\/26\) · 예시나 센터장/); const back = tdMetaParse(c.text); assert.equal(back.memo, '메모'); assert.deepEqual(back.meta.pp, pp); assert.equal(tdMetaCompose('메모', {pp: []}).text, '메모', '모두 빼면 정보 줄도 없어진다');
  assert.ok(!tdPeopleAdd([], '가⟧나 팀장').pp[0][0].includes('⟧')); assert.match(read('wc/todo/todo.js'), /pp: \(t\.meta\.pp \|\| \[\]\)\.map\(p => \[p\[0\], p\[1\] \|\| '', ''\]\)/, '반복 할 일의 다음 회차는 확인을 다시 받는다');
  const s = read('wc/todo/people.js'); assert.match(s, /알림이 가지 않습니다/); assert.match(s, /t\.readonly \|\| todoPpBusy/);
});
test('부서 조건은 로그인한 사람의 것: 다른 부서 직원에게 남의 부서가 나오지 않는다', () => {
  for (const d of ['예시청소년센터', '예시상담센터']) { const sk = buildPlanSkeleton(null, {title: '2027년 예시 운영계획', keepContent: true, dept: d}); assert.ok(sk.lines[0].startsWith('1. ' + d + '-'), sk.lines[0]); const f = attDeptFilter({mode: 'mine'}, {myDept: d, availableDepts: ['전략경영실', d]}); assert.deepEqual(f.depts, [d]); assert.equal(f.match('전략경영실'), false); }
  assert.match(buildPlanSkeleton(null, {title: '2027년 예시 운영계획', keepContent: true}).lines[0], /^1\. \[부서명\]-/); assert.deepEqual(attDeptFilter({mode: 'mine'}, {availableDepts: ['전략경영실']}).depts, [], '부서를 모르면 특정 부서로 단정하지 않는다');
  const tree = [{name: '근무상황부(예시운영부)', year: '2026'}, {name: '근무상황부(예시기획부)', year: '2026'}, {name: '근무상황부(옛부서)', year: '2025'}, {name: '계약', year: '2026'}]; assert.deepEqual(attBindersOf(tree, '2026'), ['근무상황부(예시운영부)', '근무상황부(예시기획부)']); assert.deepEqual(attBindersOf(tree, '2025'), ['근무상황부(옛부서)']); assert.deepEqual(attBindersOf(null, '2026'), []);
});
test('근태 기록물철은 로그인한 사람의 부서에서 읽고, 계정이나 부서가 바뀌면 다시 읽는다', async () => {
  const rq = read('wc/attendance/request.js'), ui = read('wc/attendance/request-ui.js'), at = rq.indexOf('  const attBinders = '), src = ui.slice(ui.indexOf('  const ATT_BND = '), ui.indexOf('  function attReadBinder() {')) + rq.slice(at, rq.indexOf('\n', at)), S = {settings: {}, raw: {principal: {deptSeq: '1'}}}; let calls = 0;
  const ctx = {S, currentKey: 'u1', R: {attBindersOf}, today: () => '2026-12-26', logError: () => {}, GW: {binderTree: async () => { calls++; return [{name: `근무상황부(부서${S.raw.principal.deptSeq})`, year: '2026'}]; }}}, api = vm.runInNewContext(src + ';({attBinders, attBinderLoad})', ctx), J = x => JSON.stringify(x);
  assert.equal(await api.attBinderLoad(), true); assert.equal(J(api.attBinders()), J(['근무상황부(부서1)'])); assert.equal(await api.attBinderLoad(), false); assert.equal(calls, 1);
  S.raw.principal.deptSeq = '2'; assert.equal(await api.attBinderLoad(), true); assert.equal(J(api.attBinders()), J(['근무상황부(부서2)'])); S.settings.attBinders = ['직접정함']; assert.equal(J(api.attBinders()), J(['근무상황부(직접정함)']), '설정이 먼저다');
});
test('실행 코드에 특정 부서를 기본값으로 박아 두지 않는다', () => {
  const dir = new URL('../src/live/', import.meta.url), bad = []; for (const f of readdirSync(dir, {recursive: true}).map(String).filter(f => /\.m?js$/.test(f) && !/changelog|demo|policy/.test(f))) read(f.replaceAll('\\', '/')).split('\n').forEach((l, i) => { const code = l.replace(/^\s*(\/\/|\*|\/\*).*$/, '').replace(/\s\/\/\s.*$/, ''); if (/(\|\||\?|:|(?<![=!])=)\s*['"`](?:\d+\. )?전략경영실/.test(code) && !/name:\s*'전략경영실'/.test(code)) bad.push(f + ':' + (i + 1)); }); assert.deepEqual(bad, []);
  assert.match(read('wc/monitor/dept.js'), /\[currentKey, p\.compSeq, p\.deptSeq\]\.join/, '부서 전체는 사람과 부서가 함께 바뀌었는지 본다');
});
