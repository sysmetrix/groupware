import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MON_AWAY, MON_CHG, MON_SRC, MON_STAGE, monChanges, monFill, monSeen, monShot, monWas, MON_NODE_H, MON_NODE_GAP, monAgentOfTool, monAgents, monGraph, monItems, monLayout, monLeft, monMark, monSize, monSort, monStuck, monTies, netAt, netPath} from '../src/live/monitor-model.mjs';
import {TEAM_AGENT_IDS, TEAM_AREAS, teamAreaOfTitle, teamAreaPlan} from '../src/live/agent-team.mjs';

// 업무 흐름 화면(v1.250). 이름과 문서는 모두 지어낸 것이다.
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const T = '2026-12-26';
const doc = (id, base, state, x = {}) => ({key: `doc:${base}:${id}`, type: 'doc', base, ref: {kind: base, docId: id}, state, scope: 'mine', title: '문서' + id, headline: '결재하기', when: '2026-12-21', bizWait: 4, ...x});
const data = () => ({today: T,
  actions: [doc('1', 'pending', 'urgent'), doc('2', 'deptWaiting', 'info', {scope: 'ref'}), doc('3', 'viewing', 'info', {scope: 'ref'}), doc('4', 'myReceipt', 'todo', {mark: 'done'}), doc('5', 'myReceipt', 'todo', {mark: 'later'}), doc('6', 'myReceipt', 'todo', {mark: 'hide'}),
    {key: 'mail:INBOX:9', type: 'mail', base: 'mailAsk', state: 'check', scope: 'mine', title: '요청 메일', when: '2026-12-20', from: '김하늘'}, {key: 'att:2026-12-24', type: 'attendance', state: 'check', scope: 'mine', title: '지문', when: '2026-12-24'}],
  going: [{docId: '10', title: '상신 문서', who: '예시팀장', age: 5, url: 'https://gw.example/10'}, {docId: '1', title: '겹치는 문서', who: 'x', age: 1}],
  submitted: [{docId: '11', title: '종결 문서', status: '결재완료(예시)', date: '2026-12-22'}, {docId: '12', title: '오래된 문서', status: '결재완료(예시)', date: '2026-12-01'}],
  mails: [{box: 'INBOX', uid: '20', subject: '답장한 메일', answered: true, date: '2026-12-25'}, {box: 'INBOX', uid: '9', subject: '겹치는 메일', answered: true, date: '2026-12-25'}, {box: 'INBOX', uid: '21', subject: '그냥 메일', date: '2026-12-25'}],
  todos: [{id: 'a', title: '오늘', due: T}, {id: 'b', title: '나중', due: '2026-12-30'}, {id: 'c', title: '무기한', due: ''}, {id: 'd', title: '끝냄', done: true, doneDate: '2026-12-24'}, {id: 'e', title: '옛 끝냄', done: true, doneDate: '2026-11-01'}],
  apps: [{id: '1', title: '출장', pending: true, asked: '20261222'}, {id: '2', title: '연차', pending: false}], reservations: [{resSeq: '1', seqNum: '1', name: '예시 차량', title: '점검', status: 'RE', createdAt: '20261225'}, {resSeq: '1', seqNum: '2', name: '예시 차량', status: 'CA'}, {resSeq: '1', seqNum: '3', name: '예시실', status: 'CO', createdAt: '20261224'}],
  evidence: {decide: 3, todo: 0}});
const of = (l, key) => l.find(x => x.key === key), sum = l => l.reduce((s, x) => s + x.n, 0);

test('한 건은 한 번만 세고, 상태와 차례를 사실대로 나눈다', () => {
  const l = monItems(data()); assert.equal(new Set(l.map(x => x.key)).size, l.length);
  assert.equal(of(l, 'doc:1').title, '문서1', '내 결재 차례가 상신 진행보다 먼저다'); assert.equal(of(l, 'mail:INBOX:9').stage, 'check', '확인할 메일을 끝난 것으로 다시 세지 않는다');
  assert.deepEqual(['doc:1', 'doc:4', 'doc:5', 'doc:10', 'doc:11', 'mail:INBOX:20', 'todo:a', 'todo:b', 'todo:c', 'todo:d', 'app:1', 'res:1:1', 'res:1:3', 'ev:decide'].map(k => of(l, k).stage), ['now', 'done', 'other', 'other', 'done', 'done', 'now', 'mine', 'mine', 'done', 'other', 'other', 'done', 'check']);
  assert.equal(of(l, 'doc:10').who, '예시팀장'); assert.equal(of(l, 'doc:1').who, '');
  for (const k of ['doc:2', 'doc:3', 'doc:6', 'doc:12', 'mail:INBOX:21', 'todo:e', 'app:2', 'res:1:2', 'ev:todo']) assert.equal(of(l, k), undefined, k);
});
test('공문은 나와의 관계가 기록으로 확인되는 것만 넣고, 넣지 않은 수를 밝힌다', () => {
  const ref = (id, base, x = {}) => doc(id, base, 'info', {scope: 'ref', ...x}), actions = [doc('1', 'pending', 'todo'), doc('2', 'myReceipt', 'todo'), doc('3', 'deptWaiting', 'todo'), ref('4', 'deptWaiting'), ref('5', 'distWaiting'), ref('6', 'sendWaiting'), ref('7', 'viewing'), ref('8', 'distWaiting'), ref('9', 'viewing'), ref('10', 'viewing', {mark: 'later'}), ref('11', 'viewing', {mark: 'done'}),
    {key: 'mail:INBOX:1', type: 'mail', scope: 'mine', state: 'info', title: '(광고) 초대', when: T}, {key: 'notice:1', type: 'notice', scope: 'ref', state: 'info', title: '공지', when: T}, {key: 'leave:1', type: 'leave', scope: 'ref', state: 'info', title: '연차', when: T, ref: {start: '20261230'}}];
  const l = monItems({today: T, actions, links: ['8', '9'], todos: [{id: 'a', title: '내 일', due: T, links: 2}]});
  assert.deepEqual(l.map(x => [x.key, x.stage, x.what]), [['doc:1', 'mine', '내 결재 차례'], ['doc:2', 'mine', '나를 담당자로 지정한 접수'], ['doc:3', 'mine', '내가 처리할 부서 접수'], ['doc:8', 'other', '내 할 일에 연결한 문서'], ['doc:10', 'other', '익일 오전 8시에 다시 표시됩니다'], ['todo:a', 'now', '오늘까지 · 연결한 문서 2건']]);
  assert.equal(of(l, 'doc:8').who, '배부 담당'); assert.equal(monLeft({actions, links: ['8', '9']}), 5); assert.equal(monLeft({}), 0);
});
test('접수 경로·담당·상태의 합은 늘 전체와 같고, 칸을 고르면 그 건수만큼 보인다', () => {
  const l = monItems(data()), g = monGraph(l), total = sum(l); assert.equal(g.total, total);
  for (const nodes of [g.cols[0].nodes, g.cols[1].nodes, g.agents]) assert.equal(sum(nodes), total);
  assert.equal(sum(g.cols[2].nodes), sum(l.filter(x => x.stage !== 'done')));
  for (const n of [...g.agents, ...g.cols.flatMap(c => c.nodes)]) assert.equal(sum(l.filter(x => g.of(x, n.id))), n.n, n.id);
  assert.equal(sum(l.filter(x => g.of(x, 'stuck'))), g.summary.stuck); assert.ok(!l.some(x => g.of(x, '')), '차례가 없는 일이 빈 이름에 걸리지 않는다');
  assert.deepEqual([monLayout(monGraph([]), []).strands, monLayout(monGraph([]), []).nodes], [[], []]); assert.equal(monGraph([]).cols[0].nodes.length, MON_SRC.length);
});
test('차례인 사람이 많으면 많이 쥔 쪽만 이름을 보이고 나머지는 묶는다', () => {
  const l = Array.from({length: 8}, (_, i) => Array.from({length: 8 - i}, (_, k) => ({key: `d${i}-${k}`, src: 'doc', agent: 'docs', stage: 'other', title: 't', who: '예시' + i, days: 5, n: 1}))).flat(), g = monGraph(l), h = g.cols[2].nodes;
  assert.equal(h.length, 6); assert.deepEqual(h.map(n => n.label), ['나', '예시0', '예시1', '예시2', '예시3', '그 밖 4곳']); assert.equal(sum(h), l.length); assert.equal(h[1].stuck, 8);
});
test('읽지 못한 곳은 표시가 남고, 멈춘 일은 타 담당 대기로 사흘 넘은 것만 센다', () => {
  const g = monGraph(monItems(data()), {unknown: {money: '점검 전'}}); assert.equal(g.cols[0].nodes.find(n => n.id === 'src:money').unknown, '점검 전');
  const s = monStuck(monItems(data())); assert.deepEqual(s.map(x => x.key), ['doc:10', 'app:1'], '내가 미룬 문서는 멈춘 일이 아니다'); assert.equal(g.summary.oldest.days, 5);
  assert.deepEqual(monSort(monItems(data())).slice(0, 2).map(x => x.stage), ['now', 'now']);
});
test('일마다 원 하나와 가닥 하나: 원은 자기 상태의 띠 안에서 겹치지 않고, 가닥은 자기 원과 자기 칸을 지난다', () => {
  for (const w of [640, 820, 1200]) {
    const l = monItems(data()), g = monGraph(l), a = monLayout(g, l, w), at = new Map(a.nodes.filter(n => n.key).map(n => [n.key, n])); assert.equal(a.strands.length, sum(l), '묶어 센 일은 그 수만큼 가닥이 있다'); assert.equal(new Set(a.strands.map(s => s.id)).size, a.strands.length);
    for (const x of l) { const n = at.get(x.key), b = a.box['stage:' + x.stage]; if (!n) continue; assert.ok(n.y - n.d / 2 >= b.y && n.y + n.d / 2 <= b.y + b.h && n.x - n.d / 2 > a.side && n.x + n.d / 2 < w - a.side, x.key + ' ' + w); }
    for (const p of a.nodes) for (const q of a.nodes) if (p !== q) assert.ok(Math.hypot(p.x - q.x, p.y - q.y) >= (p.d + q.d) / 2, '원이 겹치지 않는다');
    for (const c of [g.cols[0], g.cols[2]]) { const bs = c.nodes.map(n => a.box[n.id]).sort((p, q) => p.y - q.y); bs.forEach((b, i) => { assert.ok(b.h >= MON_NODE_H && b.y >= 0 && b.y + b.h <= a.height + 1); if (i) assert.ok(b.y >= bs[i - 1].y + bs[i - 1].h + MON_NODE_GAP - 1); }); }
    for (const s of a.strands) { const n = at.get(s.key), [x1, y1, x2, y2] = s.seg[0], b = a.box[s.s]; assert.ok(x1 === a.side && y1 > b.y && y1 < b.y + b.h); if (n) assert.deepEqual([x2, y2], [n.x - n.d / 2, n.y]); if (s.h) { const h = a.box[s.h]; assert.ok(s.seg[1][2] === w - a.side && s.seg[1][3] > h.y && s.seg[1][3] < h.y + h.h); } else assert.equal(s.seg.length, 1, '종결 업무은 차례가 없다'); }
    assert.ok(a.strands.filter(s => s.g === 'stage:now').every(s => s.tone === 'key')); assert.ok(a.strands.filter(s => s.g === 'stage:done').every(s => s.tone === 'faint'));
  }
  const many = Array.from({length: 400}, (_, i) => ({key: 'k' + i, src: 'doc', agent: 'docs', stage: 'mine', title: 't', who: '', days: 1, n: 1})), t = performance.now(), big = monLayout(monGraph(many), many, 820); assert.ok(performance.now() - t < 1000); assert.ok(big.height < 900, '일이 많아도 지도가 끝없이 길어지지 않는다');
  const rest = big.nodes.find(n => n.rest); assert.equal(rest.id, 'stage:mine'); assert.equal(rest.rest + big.nodes.filter(n => n.key).length, 400, '접은 일도 수를 밝힌다'); assert.equal(big.strands.length, 400);
});
test('원 안의 글자와 크기: 지난 날, 남은 날, 묶은 수를 가르고 모르면 비운다', () => {
  const x = o => ({n: 1, stage: 'mine', days: null, ...o}); assert.deepEqual([x({n: 3}), x({stage: 'done', days: 2}), x({left: 3}), x({left: 0}), x({left: -2}), x({days: 5}), x({days: 0}), x({})].map(monMark), ['3건', '끝', 'D-3', '오늘', '2일', '5일', '오늘', '']);
  assert.ok(monSize(x({days: 9})) > monSize(x({days: 1}))); assert.ok(monSize(x({left: -9})) > monSize(x({left: 5}))); assert.equal(monSize(x({days: 99})), monSize(x({days: 14})));
});
test('연계 업무: 사용자가 할 일에 연결한 문서가 지도에 있을 때만 잇는다', () => {
  const l = [{key: 'todo:a'}, {key: 'doc:1'}, {key: 'doc:2'}]; assert.deepEqual(monTies(l, [{id: 'a', links: ['1', '1', '9']}, {id: 'b', links: ['2']}, {id: 'a'}]), [['todo:a', 'doc:1']]); assert.deepEqual(monTies(), []);
});
test('줄의 길은 원 뒤로 이어지고, 마우스에 가장 가까운 것만 잡힌다', () => {
  const s = {key: 'a', seg: [[0, 10, 100, 100], [140, 100, 300, 200]]}, e = {key: 'b', seg: [[0, 60, 100, 60]]};
  assert.equal(netPath(s.seg), 'M0 10C50 10 50 100 100 100L140 100C220 100 220 200 300 200'); assert.equal(netPath(e.seg), 'M0 60C50 60 50 60 100 60');
  assert.equal(netAt([s, e], 2, 12).key, 'a'); assert.equal(netAt([s, e], 98, 99).key, 'a'); assert.equal(netAt([s, e], 20, 60).key, 'b'); assert.equal(netAt([s, e], 298, 198).key, 'a');
  assert.equal(netAt([s, e], 120, 100), null, '원 위에서는 원이 먼저다'); assert.equal(netAt([s, e], 20, 90), null); assert.equal(netAt([e], 250, 60), null); assert.equal(netAt([s], -5, 10), null); assert.equal(netAt([], 1, 1), null);
});
// ---------- 이전 확인 이후 변동 사항(v1.254) ----------
const it = (key, src, stage, who = '', x = {}) => ({key, src, agent: 'docs', stage, title: key, who, what: '', days: 1, n: 1, open: null, ...x});
test('변동 사항: 넘어감·내 차례·끝남·신규을 가르고, 모르는 것은 바뀌었다고 하지 않는다', () => {
  const was = [it('doc:a', 'doc', 'other', '예시과장'), it('doc:b', 'doc', 'other', '예시과장'), it('doc:c', 'doc', 'other', '예시부장'), it('todo:d', 'todo', 'mine'), it('doc:e', 'doc', 'other', '예시과장'), it('doc:f', 'doc', 'other', '예시과장'), it('doc:gone', 'doc', 'other', '예시과장'), it('doc:s', 'doc', 'other', '예시과장'), it('doc:z', 'doc', 'mine')];
  const base = monShot(null, was, {at: 1000}), now = [it('doc:a', 'doc', 'other', '예시부장'), it('doc:b', 'doc', 'now'), it('doc:c', 'doc', 'done'), it('todo:d', 'todo', 'now'), it('doc:e', 'doc', 'other', '결재자 확인 불가'), it('doc:f', 'doc', 'other', '예시과장'), it('mail:n', 'mail', 'check'), it('doc:q', 'doc', 'done'), it('doc:s', 'doc', 'other', '내가 미룸', {self: true}), it('doc:z', 'doc', 'done', '', {self: true}), it('ev:decide', 'money', 'check', '', {n: 5})];
  const c = monChanges(base, now); assert.deepEqual([...c].map(([k, v]) => [k, v.kind, v.text]), [['doc:a', 'moved', '예시과장 → 예시부장'], ['doc:b', 'me', '예시과장 → 즉시 처리'], ['doc:c', 'done', '예시부장 → 종결 업무'], ['todo:d', 'stage', '처리할 일 → 즉시 처리'], ['mail:n', 'new', '확인할 일'], ['doc:q', 'done', '기간 중 발생·종결']]);
  assert.ok([...c.values()].every(v => MON_CHG.some(k => k.id === v.kind))); assert.equal(monChanges(null, now).size, 0); assert.ok(!JSON.stringify(base).includes('title'), '제목은 기억하지 않는다');
  const g = monGraph(now, {changes: c}); assert.equal(g.summary.moved, 6); assert.equal(now.filter(x => g.of(x, 'moved')).length, 6); assert.equal(monGraph(now).summary.moved, 0);
  assert.deepEqual([...monChanges(base, now, {unknown: {doc: '일부만', mail: '못 읽음'}}).keys()], ['doc:a', 'doc:b', 'doc:c', 'todo:d'], '다 읽지 못한 곳에서는 새로 생겼다고 하지 않는다');
});
test('변동 사항의 기준: 늦게 읽힌 곳은 그때부터, 못 읽은 곳은 지난 것을 두고, 30분 넘게 안 봤을 때만 새로 정한다', () => {
  const l = [it('doc:a', 'doc', 'mine'), it('res:1', 'res', 'other', '자원 관리자')], a = monFill(null, l, {unknown: {res: '읽는 중'}, at: 5}); assert.equal(a.at, 5); assert.deepEqual(Object.keys(a.k), ['doc:a']); assert.ok(!a.ok.includes('res') && !a.ok.includes('money'));
  assert.equal(monChanges(a, l).size, 0); const b = monFill(a, l, {at: 9}); assert.equal(b.at, 5); assert.ok(b.k['res:1'] && b.ok.includes('res')); assert.equal(monFill(b, [], {at: 10}), b, '이미 정한 기준은 바꾸지 않는다');
  const s = monShot(b, [it('res:1', 'res', 'done')], {unknown: {doc: '못 읽음'}, at: 20}); assert.deepEqual([s.at, s.k['doc:a'][1], s.k['res:1'][1]], [20, 'mine', 'done']);
  const T0 = 1e12, base = {...b, at: T0}, last = {...s, at: T0 + 1000}; assert.equal(monSeen({base, last}, T0 + 2000).base, base, '일을 열어 보고 곧 돌아오면 그대로다'); assert.equal(monSeen({base, last}, T0 + 1000 + MON_AWAY).base, last); assert.equal(monSeen({last}, T0 + 2000).base, last);
  for (const x of [null, 1, 'x', {}, {base: {at: T0}}, {base: {at: T0 + 9e9, ok: [], k: {}}}, {base: {at: 1, ok: [], k: {a: 1}}}]) assert.deepEqual(monSeen(x, T0 + 1), {base: null, last: null}, '깨진 자료와 앞날의 자료는 쓰지 않는다');
});
test('지난번에 지나던 길: 그때 상태의 띠로 이어지고, 사라진 사람은 그 밖으로, 새로 생긴 일은 길이 없다', () => {
  const l = [it('a', 'doc', 'mine'), it('b', 'doc', 'other', '예시과장'), it('c', 'doc', 'done')], y = monLayout(monGraph(l), l, 820), s = y.strands[0], top = id => y.box[id].y + 17, mid = id => y.box[id].y + y.box[id].h / 2, end = from => monWas(y, s, {from}, 820).seg;
  assert.deepEqual(end({stage: 'other', who: '예시과장'}), [[y.side, s.seg[0][1], 410, top('stage:other')], [410, top('stage:other'), 820 - y.side, mid('hold:w:예시과장')]]); assert.equal(end({stage: 'other', who: '떠난사람'}).length, 1); assert.equal(end({stage: 'mine', who: ''})[1][3], mid('hold:me')); assert.equal(monWas(y, s, {from: null}), null); assert.equal(monWas(y, s, undefined), null);
});
test('담당 상태: 지금 하는 일은 실행 중으로, 종결 업무은 시각과 성공 여부로', () => {
  assert.equal(monAgentOfTool('list_mail'), 'docs'); assert.equal(monAgentOfTool('없음'), ''); assert.deepEqual(['get_expense_audit', 'get_budget_ledger', 'list_temp_docs', 'list_my_reservations', 'get_workflow', 'get_policy_trends', 'small_talk'].map(monAgentOfTool), ['money', 'money', 'docs', 'schedule', 'work', '', ''], 'AI 팀 명단에 없는 조회도 맡은 담당이 있다');
  const labels = {list_mail: '메일 목록 확인', get_budget: '예산 확인'}, a = monAgents({runs: [{at: 1, name: 'list_mail', ok: true}, {at: 2, name: 'get_budget', ok: false}], labels}); assert.deepEqual([a.docs.state, a.docs.text, a.money.state, a.people.state], ['ok', '메일 목록 확인', 'err', '']); assert.ok(TEAM_AGENT_IDS.every(id => !a[id].live));
  const b = monAgents({msg: {tools: [{name: 'list_mail', label: '메일 목록 확인', state: 'run'}, {name: 'get_budget', state: 'ok'}], team: {endedAt: 0, steps: [{role: 'work', agent: 'people', state: 'run'}, {role: 'work', agent: 'docs', state: 'run'}]}}, labels});
  assert.deepEqual([b.docs.live, b.docs.text, b.people.live, b.money.live], [true, '메일 목록 확인', true, false]); assert.equal(monAgents({msg: {tools: [], team: {endedAt: 5, steps: [{role: 'work', agent: 'people', state: 'run'}]}}}).people.live, false);
});
test('겹쳐 세지 않는다: 상신 문서로 이미 센 근태 신청, 신청과 같은 날의 휴가 안내', () => {
  const l = monItems({today: T, going: [{docId: '1', title: '연차 신청서(예시)', who: '예시팀장', age: 1}], apps: [{id: '1', title: '연차', pending: true, asked: '20261225', start: '20261230', doc: '연차 신청서 (예시)'}], actions: [{key: 'leave:20261230:연차', type: 'leave', base: 'leave', ref: {start: '20261230'}, scope: 'ref', state: 'info', title: '연차', when: '2026-12-30'}]}); assert.deepEqual(l.map(x => x.key), ['doc:1']);
});
test('날짜를 지어내지 않는다: 앞날은 오늘이 아니고, 끝난 날을 모르면 비우며, 오래전에 완료 표시한 것은 뺀다', () => {
  const l = monItems({today: T, actions: [{key: 'conflict:x', type: 'conflict', scope: 'mine', state: 'todo', title: '휴가일 마감', when: '2026-12-31', ref: {}}, doc('1', 'pending', 'urgent', {mark: 'done', markAt: '2026-12-25'}), doc('2', 'pending', 'urgent', {mark: 'done', markAt: '2026-12-01'})], submitted: [{docId: '9', title: '종결 문서', status: '결재완료(예시)', date: '2026-12-22'}]});
  assert.equal(of(l, 'conflict:x').days, null); assert.equal(of(l, 'doc:9').days, null); assert.match(of(l, 'doc:9').what, /12\/22 문서/); assert.deepEqual([of(l, 'doc:1').stage, of(l, 'doc:1').days, /남아 있음/.test(of(l, 'doc:1').what)], ['done', 1, true]); assert.equal(of(l, 'doc:2'), undefined);
});
test('결재 차례: 다음 결재자가 나면 내 차례이고, 접수해 상신 문서도 보이며, 모르면 확인 불가다', () => {
  const l = monItems({today: T, me: '예시본인', going: [{docId: '1', title: '가', who: '예시본인', age: 0}, {docId: '2', title: '나', who: '예시부장', age: 0, form: '접수문서'}, {docId: '3', title: '다', who: '', age: 0}]}), h = monGraph(l).cols[2].nodes.map(n => n.label);
  assert.equal(of(l, 'doc:1').stage, 'now'); assert.match(of(l, 'doc:2').what, /접수 문서/); assert.equal(of(l, 'doc:3').who, '결재자 확인 불가'); assert.ok(!h.includes('예시본인'));
});
test('다른 사람이 맡은 할 일은 내 차례가 아니고, 내가 미룬 일은 따로 적는다', () => {
  const l = monItems({today: T, todos: [{id: 'a', title: '맡긴 일', due: '2026-12-20', away: '예시대리'}, {id: 'b', title: '내 일', due: T}], actions: [doc('5', 'myReceipt', 'todo', {mark: 'later'})]}), s = monGraph(l).summary; assert.equal(of(l, 'todo:a').who, '예시대리'); assert.deepEqual([s.me, s.todo, s.other, s.later, s.stuck], [1, 1, 2, 1, 0]);
});
test('이벤트: 켠 뒤 처음 읽은 모습은 알리지 않고, 결재·근태·예약의 차례가 바뀐 것만 한 번 알린다', async () => {
  const {runInNewContext} = await import('node:vm'), M = await import('../src/live/monitor-model.mjs'), db = {}, sent = []; let items = [it('doc:a', 'doc', 'other', '예시과장'), it('todo:t', 'todo', 'mine')];
  const src = read('src/live/wc/monitor/monitor.js'), fn = src.match(/ {2}function monHook\(\) \{[\s\S]*?\n {2}\}\n/)[0], hook = runInNewContext(fn + ';monHook', {R: M, Date, Object, monGather: () => ({items, unknown: {}}), hookEmit: (type, d) => sent.push([type, JSON.parse(JSON.stringify(d))]), store: {get: (k, d) => (k in db ? JSON.parse(db[k]) : d), set: (k, v) => { db[k] = JSON.stringify(v); }}});
  hook(); hook(); assert.deepEqual(sent, []); items = [it('doc:a', 'doc', 'other', '예시부장'), it('todo:t', 'todo', 'done'), it('mail:n', 'mail', 'check'), it('doc:new', 'doc', 'mine')]; hook(); hook();
  assert.deepEqual(sent, [['flow.moved', {count: 1, items: [{title: 'doc:a', sub: '처리자 변경 · 예시과장 → 예시부장'}]}]]);
});
test('읽는 칸: 바로 그 문서의 글만 보이고, 제목만 같은 다른 문서는 쓰지 않는다', async () => {
  const {runInNewContext} = await import('node:vm'), s = read('src/live/wc/monitor/monitor.js'), same = runInNewContext(s.match(/const peekSame = [^\n]*/)[0] + ';peekSame'), d = {id: '7', no: '예시팀-3', title: '운영 계획'};
  assert.ok(same({docId: '7', title: '딴 제목'}, d)); assert.ok(same({docId: '', docNo: '예시팀-3', title: '운영  계획'}, d)); assert.ok(!same({docId: '8', docNo: '예시팀-4', title: '운영 계획'}, d)); assert.ok(!same({docId: '8', docNo: '', title: '운영 계획'}, {...d, no: ''})); assert.ok(!same({docId: '8', docNo: '예시팀-3', title: '다른 문서'}, d));
  assert.match(s, /b\.found && !peekSame\(b, d\) \? \{found: false\}/); assert.match(s, /peekLine\(id, x\.stage === 'done'\)/);
});
test('화면: 그룹웨어 글자는 이스케이프하고, 새 조회 주소 없이 읽기만 하며, 보고 있을 때만 다시 그린다', () => {
  const s = read('src/live/wc/monitor/monitor.js'); assert.doesNotMatch(s, /GW\.call|fetch\(|setInterval/); assert.deepEqual([...new Set([...s.matchAll(/GW\.(\w+)\(/g)].map(m => m[1]))], ['docPreview', 'docLine', 'mailDetail', 'myReservations', 'submittedRange']);
  assert.equal((s.match(/GW\.mailDetail\(/g) || []).length, 1); assert.match(s, /m\.seen === true && [^\n]*GW\.mailDetail\(\{uid, seen: true\}\)/, '미확인 메일은 읽음으로 바뀌므로 여기에서 열지 않는다'); assert.doesNotMatch(s, /store\.set\('(?!flowSeen|hookFlow)/, '읽은 본문은 저장하지 않는다');
  assert.match(s, /if \(S\.view !== 'monitor' \|\| !S\.open \|\| monTimer\) return;/); const css = read('src/live/wc.css'); const mon = css.slice(css.indexOf('/* 업무 흐름(')); assert.match(mon, /prefers-reduced-motion:reduce\)\{\.wc #monWire path[^}]*animation:none/);
  assert.deepEqual([...new Set([...mon.matchAll(/stroke:var\((--[a-z-]+)\)/g)].map(m => m[1]))].sort(), ['--accent', '--fg'], '가닥의 색은 글자색과 청록뿐이다'); assert.doesNotMatch(mon, /--(md|ok|lv|ev)[-)]/, '황토·초록·보라는 쓰지 않는다');
  assert.ok(MON_SRC.every(x => TEAM_AGENT_IDS.includes(x.agent))); assert.equal(new Set(MON_STAGE.map(x => x.id)).size, MON_STAGE.length);
  assert.equal(teamAreaOfTitle('업무 흐름'), 'monitor'); assert.ok(teamAreaPlan('monitor').steps.every(x => TEAM_AGENT_IDS.includes(x.agent))); assert.ok(TEAM_AREAS.monitor.question);
});
