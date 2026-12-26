import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MON_SRC, MON_STAGE, MON_NODE_H, MON_NODE_GAP, monAgentOfTool, monAgents, monGraph, monItems, monLayout, monLog, monSort, monStuck} from '../src/live/monitor-model.mjs';
import {TEAM_AGENT_IDS, TEAM_AREAS, teamAreaOfTitle, teamAreaPlan} from '../src/live/agent-team.mjs';

// 업무 흐름 화면(v1.250). 이름과 문서는 모두 지어낸 것이다.
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const T = '2026-12-26';
const doc = (id, base, state, x = {}) => ({key: `doc:${base}:${id}`, type: 'doc', base, ref: {kind: base, docId: id}, state, scope: 'mine', title: '문서' + id, headline: '결재하기', when: '2026-12-21', bizWait: 4, ...x});
const data = () => ({today: T,
  actions: [doc('1', 'pending', 'urgent'), doc('2', 'deptWaiting', 'info', {scope: 'ref'}), doc('3', 'viewing', 'info', {scope: 'ref'}), doc('4', 'myReceipt', 'todo', {mark: 'done'}), doc('5', 'myReceipt', 'todo', {mark: 'later'}), doc('6', 'myReceipt', 'todo', {mark: 'hide'}),
    {key: 'mail:INBOX:9', type: 'mail', base: 'mailAsk', state: 'check', scope: 'mine', title: '요청 메일', when: '2026-12-20', from: '김하늘'}, {key: 'att:2026-12-24', type: 'attendance', state: 'check', scope: 'mine', title: '지문', when: '2026-12-24'}],
  going: [{docId: '10', title: '올린 문서', who: '예시팀장', age: 5, url: 'https://gw.example/10'}, {docId: '1', title: '겹치는 문서', who: 'x', age: 1}],
  submitted: [{docId: '11', title: '끝난 문서', status: '결재완료(예시)', date: '2026-12-22'}, {docId: '12', title: '오래된 문서', status: '결재완료(예시)', date: '2026-12-01'}],
  mails: [{box: 'INBOX', uid: '20', subject: '답장한 메일', answered: true, date: '2026-12-25'}, {box: 'INBOX', uid: '9', subject: '겹치는 메일', answered: true, date: '2026-12-25'}, {box: 'INBOX', uid: '21', subject: '그냥 메일', date: '2026-12-25'}],
  todos: [{id: 'a', title: '오늘', due: T}, {id: 'b', title: '나중', due: '2026-12-30'}, {id: 'c', title: '무기한', due: ''}, {id: 'd', title: '끝냄', done: true, doneDate: '2026-12-24'}, {id: 'e', title: '옛 끝냄', done: true, doneDate: '2026-11-01'}],
  apps: [{id: '1', title: '출장', pending: true, asked: '20261222'}, {id: '2', title: '연차', pending: false}], reservations: [{resSeq: '1', seqNum: '1', name: '예시 차량', title: '점검', status: 'RE', createdAt: '20261225'}, {resSeq: '1', seqNum: '2', name: '예시 차량', status: 'CA'}, {resSeq: '1', seqNum: '3', name: '예시실', status: 'CO', createdAt: '20261224'}],
  evidence: {decide: 3, todo: 0}});
const of = (l, key) => l.find(x => x.key === key), sum = l => l.reduce((s, x) => s + x.n, 0);

test('한 건은 한 번만 세고, 상태와 차례를 사실대로 나눈다', () => {
  const l = monItems(data()); assert.equal(new Set(l.map(x => x.key)).size, l.length);
  assert.equal(of(l, 'doc:1').title, '문서1', '내 결재 차례가 상신 진행보다 먼저다'); assert.equal(of(l, 'mail:INBOX:9').stage, 'check', '확인할 메일을 끝난 것으로 다시 세지 않는다');
  assert.deepEqual(['doc:1', 'doc:2', 'doc:3', 'doc:4', 'doc:5', 'doc:10', 'doc:11', 'mail:INBOX:20', 'todo:a', 'todo:b', 'todo:c', 'todo:d', 'app:1', 'res:1:1', 'res:1:3', 'ev:decide'].map(k => of(l, k).stage), ['now', 'other', 'ref', 'done', 'other', 'other', 'done', 'done', 'now', 'mine', 'mine', 'done', 'other', 'other', 'done', 'check']);
  assert.equal(of(l, 'doc:2').who, '부서 문서담당'); assert.equal(of(l, 'doc:10').who, '예시팀장'); assert.equal(of(l, 'doc:1').who, '');
  for (const k of ['doc:6', 'doc:12', 'mail:INBOX:21', 'todo:e', 'app:2', 'res:1:2', 'ev:todo']) assert.equal(of(l, k), undefined, k);
});
test('앞 세 단의 합은 늘 같고, 연결의 합도 노드와 맞는다', () => {
  const l = monItems(data()), g = monGraph(l), total = sum(l); assert.equal(g.total, total);
  for (const c of g.cols.slice(0, 3)) assert.equal(sum(c.nodes), total, c.id);
  assert.equal(sum(g.cols[3].nodes), sum(l.filter(x => !['ref', 'done'].includes(x.stage))));
  for (const i of [0, 1]) { assert.equal(sum(g.edges.filter(e => e.col === i)), total); for (const n of g.cols[i].nodes) assert.equal(sum(g.edges.filter(e => e.col === i && e.from === n.id)), n.n, n.id); for (const n of g.cols[i + 1].nodes) assert.equal(sum(g.edges.filter(e => e.col === i && e.to === n.id)), n.n, n.id); }
  for (const c of g.cols) for (const n of c.nodes) assert.equal(sum(l.filter(x => g.of(x, n.id))), n.n, n.id + ' 를 고르면 그만큼 보인다');
  assert.deepEqual(monGraph([]).edges, []); assert.equal(monGraph([]).cols[0].nodes.length, MON_SRC.length);
});
test('차례인 사람이 많으면 많이 쥔 쪽만 이름을 보이고 나머지는 묶는다', () => {
  const l = Array.from({length: 8}, (_, i) => Array.from({length: 8 - i}, (_, k) => ({key: `d${i}-${k}`, src: 'doc', agent: 'docs', stage: 'other', title: 't', who: '예시' + i, days: 5, n: 1}))).flat(), g = monGraph(l), h = g.cols[3].nodes;
  assert.equal(h.length, 6); assert.deepEqual(h.map(n => n.label), ['나', '예시0', '예시1', '예시2', '예시3', '그 밖 4곳']); assert.equal(sum(h), l.length); assert.equal(h[1].stuck, 8);
});
test('읽지 못한 곳은 표시가 남고, 멈춘 일은 남의 차례로 사흘 넘은 것만 센다', () => {
  const g = monGraph(monItems(data()), {unknown: {money: '점검 전'}}); assert.equal(g.cols[0].nodes.find(n => n.id === 'src:money').unknown, '점검 전');
  const s = monStuck(monItems(data())); assert.deepEqual(s.map(x => x.key), ['doc:10', 'doc:2', 'app:1'], '내가 미룬 문서는 멈춘 일이 아니다'); assert.equal(g.summary.oldest.days, 5);
  assert.deepEqual(monSort(monItems(data())).slice(0, 2).map(x => x.stage), ['now', 'now']);
});
test('노드 자리는 겹치지 않고, 하나를 고르면 이어진 것만 남는다', () => {
  const l = monItems(data()), g = monGraph(l), a = monLayout(g, l); for (const c of g.cols) for (let i = 1; i < c.nodes.length; i++) assert.ok(a.y[c.nodes[i].id] - a.y[c.nodes[i - 1].id] >= MON_NODE_H + MON_NODE_GAP - 1);
  assert.ok(Object.values(a.y).every(y => y >= MON_NODE_H / 2 - 1 && y <= a.height)); assert.ok(a.edges.every(e => e.on && /^M0 \d+C50 \d+ 50 \d+ 100 \d+$/.test(e.d)));
  const b = monLayout(g, l, 'hold:w:예시팀장'); assert.deepEqual([...b.lit].sort(), ['agent:docs', 'hold:w:예시팀장', 'src:doc', 'stage:other']); assert.equal(b.edges.filter(e => e.on).length, 3); assert.equal(b.part['src:doc'], 1); assert.equal(b.part['src:mail'], 0);
});
test('담당 상태: 지금 하는 일은 실행 중으로, 끝난 일은 시각과 성공 여부로', () => {
  assert.equal(monAgentOfTool('list_mail'), 'docs'); assert.equal(monAgentOfTool('없음'), '');
  const labels = {list_mail: '메일 목록 확인', get_budget: '예산 확인'}, a = monAgents({runs: [{at: 1, name: 'list_mail', ok: true}, {at: 2, name: 'get_budget', ok: false}], labels}); assert.deepEqual([a.docs.state, a.docs.text, a.money.state, a.people.state], ['ok', '메일 목록 확인', 'err', '']); assert.ok(TEAM_AGENT_IDS.every(id => !a[id].live));
  const b = monAgents({msg: {tools: [{name: 'list_mail', label: '메일 목록 확인', state: 'run'}, {name: 'get_budget', state: 'ok'}], team: {endedAt: 0, steps: [{role: 'work', agent: 'people', state: 'run'}, {role: 'work', agent: 'docs', state: 'run'}]}}, labels});
  assert.deepEqual([b.docs.live, b.docs.text, b.people.live, b.money.live], [true, '메일 목록 확인', true, false]); assert.equal(monAgents({msg: {tools: [], team: {endedAt: 5, steps: [{role: 'work', agent: 'people', state: 'run'}]}}}).people.live, false);
});
test('최근 기록: 시간순으로 섞고, 이어진 같은 줄은 묶으며, 확인하지 않은 결과를 확인했다고 하지 않는다', () => {
  const l = monLog({arrivals: [{at: 5, title: '새 공문', kind: '결재 대기', area: '결재'}], history: [{at: 9, type: '기안', command: '결과보고', status: 'success', verified: false}, {at: 8, type: '근태', command: '휴가', status: 'error'}], runs: [{at: 3, name: 'list_mail', ok: true}, {at: 4, name: 'list_mail', ok: true}], autos: [{name: '아침 브리핑', lastAt: 7, lastStatus: 'failed'}, {name: '안 돎'}], labels: {list_mail: '메일 목록 확인'}});
  assert.deepEqual(l.map(x => x.text), ['결과보고', '휴가', '아침 브리핑', '새 공문', '메일 목록 확인']); assert.equal(l[0].note, '결과 미확인'); assert.equal(l[1].ok, false); assert.equal(l[2].ok, false); assert.equal(l[4].times, 2);
  assert.deepEqual(monLog({arrivals: [{at: 5, title: '새 공문', area: '결재'}], runs: [{at: 1, name: 'get_budget', ok: true}], agent: 'money'}).map(x => x.agent), ['money']);
});
test('겹쳐 세지 않는다: 상신 문서로 이미 센 근태 신청, 신청과 같은 날의 휴가 안내', () => {
  const l = monItems({today: T, going: [{docId: '1', title: '연차 신청서(예시)', who: '예시팀장', age: 1}], apps: [{id: '1', title: '연차', pending: true, asked: '20261225', start: '20261230', doc: '연차 신청서 (예시)'}], actions: [{key: 'leave:20261230:연차', type: 'leave', base: 'leave', ref: {start: '20261230'}, scope: 'ref', state: 'info', title: '연차', when: '2026-12-30'}]}); assert.deepEqual(l.map(x => x.key), ['doc:1']);
});
test('날짜를 지어내지 않는다: 앞날은 오늘이 아니고, 끝난 날을 모르면 비우며, 오래전에 끝냄 표시한 것은 뺀다', () => {
  const l = monItems({today: T, actions: [{key: 'leave:x', type: 'leave', scope: 'ref', state: 'info', title: '휴가', when: '2026-12-31', ref: {}}, doc('1', 'pending', 'urgent', {mark: 'done', markAt: '2026-12-25'}), doc('2', 'pending', 'urgent', {mark: 'done', markAt: '2026-12-01'})], submitted: [{docId: '9', title: '끝난 문서', status: '결재완료(예시)', date: '2026-12-22'}]});
  assert.equal(of(l, 'leave:x').days, null); assert.equal(of(l, 'doc:9').days, null); assert.match(of(l, 'doc:9').what, /12\/22 문서/); assert.deepEqual([of(l, 'doc:1').stage, of(l, 'doc:1').days, /남아 있음/.test(of(l, 'doc:1').what)], ['done', 1, true]); assert.equal(of(l, 'doc:2'), undefined);
});
test('결재 차례: 다음 결재자가 나면 내 차례이고, 접수해 올린 문서도 보이며, 모르면 확인 불가다', () => {
  const l = monItems({today: T, me: '예시본인', going: [{docId: '1', title: '가', who: '예시본인', age: 0}, {docId: '2', title: '나', who: '예시부장', age: 0, form: '접수문서'}, {docId: '3', title: '다', who: '', age: 0}]}), h = monGraph(l).cols[3].nodes.map(n => n.label);
  assert.equal(of(l, 'doc:1').stage, 'now'); assert.match(of(l, 'doc:2').what, /접수한 문서/); assert.equal(of(l, 'doc:3').who, '결재자 확인 불가'); assert.ok(!h.includes('예시본인'));
});
test('다른 사람이 맡은 할 일은 내 차례가 아니고, 내가 미룬 일은 따로 적는다', () => {
  const l = monItems({today: T, todos: [{id: 'a', title: '맡긴 일', due: '2026-12-20', away: '예시대리'}, {id: 'b', title: '내 일', due: T}], actions: [doc('5', 'myReceipt', 'todo', {mark: 'later'})]}), s = monGraph(l).summary; assert.equal(of(l, 'todo:a').who, '예시대리'); assert.deepEqual([s.me, s.todo, s.other, s.later, s.stuck], [1, 1, 2, 1, 0]);
});
test('화면: 그룹웨어 글자는 이스케이프하고, 새 조회 주소 없이 읽기만 하며, 보고 있을 때만 다시 그린다', () => {
  const s = read('src/live/wc/monitor/monitor.js'); assert.doesNotMatch(s, /GW\.call|fetch\(|setInterval/); assert.deepEqual([...new Set([...s.matchAll(/GW\.(\w+)\(/g)].map(m => m[1]))], ['myReservations', 'submittedRange']);
  assert.match(s, /if \(S\.view !== 'monitor' \|\| !S\.open \|\| monTimer\) return;/); const css = read('src/live/wc.css'); assert.match(css, new RegExp(`\\.mon-n\\{[^}]*height:${MON_NODE_H}px`)); assert.match(css, /prefers-reduced-motion:reduce\)\{\.wc \.mon-w path\.live\{animation:none/);
  assert.ok(MON_SRC.every(x => TEAM_AGENT_IDS.includes(x.agent))); assert.equal(new Set(MON_STAGE.map(x => x.id)).size, MON_STAGE.length);
  assert.equal(teamAreaOfTitle('업무 흐름'), 'monitor'); assert.ok(teamAreaPlan('monitor').steps.every(x => TEAM_AGENT_IDS.includes(x.agent))); assert.ok(TEAM_AREAS.monitor.question);
});
