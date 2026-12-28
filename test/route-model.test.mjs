import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {deptGraph, deptIn, deptKind, deptLayout, deptOrg, deptPrivate, deptSigns, deptWeek, flowCases, flowHours, flowRoute, riverLay, riverText} from '../src/live/route-model.mjs';

// 할 일의 이어보기·결재 진행과 업무 흐름의 부서 전체(v1.255). 이름과 문서는 모두 지어낸 것이다.
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const NOW = '2026-12-23 15:00', st = (seq, name, duty, at = '', x = {}) => ({seq, name, duty, role: '검토', at, read: false, by: '', ...x});
const going = (docId, x = {}) => ({docId, title: '문서' + docId, form: '일반기안문', status: '결재중(예시본인)', approver: '예시팀장', date: '2026-12-23 09:00:00', ...x}), fin = (docId, end, x = {}) => ({docId, title: '문서' + docId, form: '일반기안문', status: '결재완료(예시센터장)', date: '2026-12-21 09:00:00', end, ...x});

test('걸린 시간은 주말과 쉬는 날을 뺀다', () => {
  assert.equal(flowHours('2026-12-23 09:00', '2026-12-23 12:30'), 3.5); assert.equal(flowHours('2026-12-24 18:00', '2026-12-28 09:00', new Set(['2026-12-25'])), 15); assert.equal(flowHours('2026-12-26 10:00', '2026-12-26 20:00'), 0); assert.equal(flowHours('2026-12-23 09:00', '2026-12-22 09:00'), null); assert.equal(flowHours('', NOW), null);
});
test('결재선은 문서마다 적힌 그대로: 사람과 단계 수가 다르고, 병렬 합의는 여럿이 함께 차례다', () => {
  const lines = {1: [st(1, '예시본인', '대리', '2026-12-23 09:00'), st(2, '예시팀장', '팀장'), st(3, '예시센터장', '센터장')], 2: [st(1, '예시본인', '대리', '2026-12-23 09:00'), st(2, '예시가', '과장', '2026-12-23 10:00'), st(2, '예시나', '과장'), st(2, '예시다', '과장', '', {read: true}), st(3, '예시대표', '대표')], 3: [st(1, '예시본인', '대리', '2026-12-23 09:00'), st(2, '예시협조부', '')]};
  const r = flowRoute({docs: [going('1'), going('2'), going('3')], lines, now: NOW}), f = id => r.flows.find(x => x.docId === id), p = id => r.people.find(x => x.id === id);
  assert.deepEqual([f('1').at, f('1').cur.map(s => s.name), f('1').wait], [1, ['예시팀장'], 6]); assert.deepEqual(f('2').cur.map(s => s.name), ['예시나', '예시다'], '아직 합의하지 않은 사람 모두가 차례다'); assert.equal(f('2').path.length, 3); assert.equal(f('2').path[1], '예시나 과장'); assert.deepEqual(f('3').cur.map(s => s.id), ['예시협조부'], '부서로 지정한 협조');
  assert.deepEqual([p('예시나 과장').hold, p('예시나 과장').unread, p('예시다 과장').hold, p('예시다 과장').unread, p('예시가 과장').hold], [1, 1, 1, 0, 0]); assert.equal(p('예시본인 대리').rank, 0); assert.equal(p('예시대표 대표').rank, 2);
});
test('사람이 바뀌면 결과도 바뀐다: 남의 결재선이 섞이지 않고, 결재선이 없는 문서는 지어내지 않는다', () => {
  const a = flowRoute({docs: [going('1')], lines: {1: [st(1, '가', '대리', '2026-12-23 09:00'), st(2, '나', '팀장')], 9: [st(1, '남', '대리', '2026-12-23 09:00'), st(2, '남의상사', '팀장')]}, now: NOW}); assert.deepEqual(a.people.map(p => p.name), ['가', '나']); assert.deepEqual(flowRoute({docs: [going('1')], lines: {}, now: NOW}), {people: [], flows: []});
  const src = ['src/live/route-model.mjs', 'src/live/wc/todo/todo-route.js'].map(read).join('\n'); assert.doesNotMatch(src.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, ''), /팀장|실장|부장|대표이사/, '코드에 결재자 직위를 박아 두지 않는다'); assert.match(read('src/live/wc/todo/todo-route.js'), /if \(TDR\.owner !== currentKey\) Object\.assign\(TDR, \{owner: currentKey, docs: null/);
});
test('종결 문서: 최근 7일 것만, 반려는 빼고, 전결로 지나가지 않은 줄은 보이지 않으며, 보통값은 다섯 건부터', () => {
  const line = end => [st(1, '예시본인', '대리', '2026-12-21 09:00'), st(2, '예시팀장', '팀장', end), st(3, '예시센터장', '센터장', '')], docs = [fin('1', '2026-12-21 11:00:00'), fin('2', '2026-12-10 11:00:00', {date: '2026-12-10 09:00:00'}), fin('3', '2026-12-21 11:00:00', {status: '반려(예시팀장)'})], r = flowRoute({docs, lines: {1: line('2026-12-21 11:00'), 2: line('2026-12-10 11:00'), 3: line('2026-12-21 11:00')}, now: NOW});
  assert.deepEqual(r.flows.map(f => f.docId), ['1']); assert.equal(r.flows[0].steps.length, 2); assert.equal(r.flows[0].took, 2); assert.equal(r.people.find(p => p.name === '예시팀장').mid, null);
  const many = Array.from({length: 6}, (_, i) => fin('m' + i, '2026-12-21 11:00:00')), late = going('L', {date: '2026-12-21 09:00:00'}), q = flowRoute({docs: [...many, late], lines: {L: [st(1, '예시본인', '대리', '2026-12-21 09:00'), st(2, '예시센터장', '센터장')]}, now: NOW}); assert.deepEqual([q.flows[0].typ.mid, q.flows[0].typ.n, q.flows[0].slow], [2, 6, true]);
});
test('이어보기: 할 일에 연결한 것만 날짜순으로 잇고, 같은 문서를 연결한 할 일은 한 줄이며, 제목이 비슷해도 잇지 않는다', () => {
  const l = (id, kind, title = kind) => ({t: 'doc', id, kind, no: '', title, url: ''}), item = (key, stage, x = {}) => ({key, src: key.split(':')[0], stage, title: key, who: '', what: '', days: 1, n: 1, open: null, ...x});
  const todos = [{id: 'a', title: '보고서(예시 사업)', biz: '예시 사업', kind: '보고서', due: '2026-12-25', done: false, links: [l('30', '중간보고'), l('10', '계획서')]}, {id: 'b', title: '완료 업무', done: true, links: [l('10', '계획서'), l('20', '상반기 결과보고')]}, {id: 'c', title: '예시 사업 정리', kind: '제출', due: '', done: false, links: []}];
  const docs = [{docId: '10', title: '예시 계획', date: '2026-03-01'}, {docId: '20', title: '상반기', date: '2026-07-01'}, {docId: '30', title: '중간', date: '2026-06-01'}], c = flowCases({items: [item('todo:a', 'mine'), item('todo:c', 'mine')], todos, docs, today: '2026-12-23'});
  assert.deepEqual(c.map(x => x.name), ['예시 사업', '예시 사업 정리']); assert.deepEqual(c[0].nodes.map(n => n.kind), ['계획서', '중간보고', '상반기 결과보고'], '번호가 아니라 날짜순'); assert.equal(c[0].nows[0].left, 2); assert.deepEqual(c[1].nodes, []);
});

const dd = (id, key, x = {}) => ({id, title: '제목' + id, no: '', date: '2026-12-22 10:00:00', in: false, sent: false, inside: false, form: '일반기안문', who: '예시가', duty: '대리', key, task: '업무' + key, group: '기획', from: '', to: '', secret: false, url: '', ...x});
test('부서 전체: 근태 신청은 넣지 않고, 업무와 기관과 담당을 문서에 적힌 대로 잇는다', () => {
  const docs = [...Array.from({length: 6}, (_, i) => dd('a' + i, 'A', {who: i % 2 ? '예시가' : '예시나'})), dd('r1', 'A', {in: true, from: '예시시장/청년과'}), dd('s1', 'A', {sent: true, to: '예시시장(청년과장), 예시대학교총장'}), dd('b1', 'B'), dd('c1', 'C'), dd('h1', 'H', {group: '근무상황부', task: '근무상황부(예시)'}), dd('h2', 'B', {form: '연차휴가신청서'}), dd('m1', 'A', {form: '물품매입 품의'}), dd('m2', 'A', {form: '지출결의서(예시)'})];
  const g = deptGraph(docs, {today: '2026-12-23'}), A = g.tasks.find(t => t.key === 'A'), few = g.tasks.find(t => t.few); assert.equal(g.skipped, 2); assert.equal(g.n, 12); assert.equal(g.tasks.reduce((s, t) => s + t.n, 0), g.n); assert.deepEqual(A.kinds, {make: 6, in: 1, out: 1, ask: 1, money: 1}); assert.deepEqual(A.orgs, ['예시시', '예시대학교']); assert.equal(few.name, '그 밖 2개');
  const l = g.links.find(x => x.a === 'o:예시시' && x.b === 't:A'); assert.deepEqual([l.n, l.in, l.out, l.recent], [2, 1, 1, 2]); assert.ok(g.people.every(p => Object.keys(p).join() === 'id,duty'), '사람마다의 처리 건수는 돌려주지 않는다'); assert.deepEqual(deptGraph([]).tasks, []);
  assert.equal(deptKind(dd('x', 'A', {form: '환불결의서'})), 'money'); assert.ok(deptPrivate(dd('x', 'A', {form: '임산부및육아기단축근무신청서'}))); assert.equal(deptWeek('2026-12-27'), '2026-12-21'); assert.equal(deptWeek('2026-12-21'), '2026-12-21');
  assert.deepEqual(['예시시장/예산과', '예시재단/예시센터', '예시위원회위원장/민원과', '예시교육원장', '-'].map(x => deptOrg(x, {comp: '예시재단'})), ['예시시', '우리 기관 안', '예시위원회', '예시교육원', '']);
});
test('부서 전체: 자리는 서로 겹치지 않고, 눈여겨볼 업무는 근거가 있을 때만 말한다', () => {
  const docs = Array.from({length: 12}, (_, k) => Array.from({length: 6 + k * 9}, (_, i) => dd(`${k}-${i}`, 'K' + k, {group: k % 2 ? '기획' : '재무', who: '예시' + (k + i) % 5}))).flat(), g = deptGraph(docs, {today: '2026-12-23'}), y = deptLayout(g, 1200), t = Object.entries(y.at).filter(([k]) => k.startsWith('t:')).map(x => x[1]);
  for (let i = 0; i < t.length; i++) for (let j = 0; j < i; j++) assert.ok(Math.hypot(t[i].x - t[j].x, t[i].y - t[j].y) >= (t[i].d + t[j].d) / 2, '원이 겹치지 않는다'); assert.ok(t.every(a => a.x > 196 && a.x < 1200 - 176 && a.y + a.d / 2 < y.height));
  const wk = i => new Date(Date.UTC(2026, 9, 5 + i * 7)).toISOString().slice(0, 10), base = Array.from({length: 10}, (_, i) => dd('q' + i, 'Q', {date: wk(i % 5)})), busy = [...Array.from({length: 10}, (_, i) => dd('p' + i, 'P', {date: wk(i), who: i % 2 ? '예시가' : '예시나'})), ...Array.from({length: 5}, (_, i) => dd('n' + i, 'P'))], s = deptSigns(deptGraph([...base, ...busy], {today: '2026-12-23'}), '2026-12-23');
  assert.deepEqual([s.busy.map(x => x.key), s.quiet.map(x => x.key), s.solo.map(x => x.key)], [['P'], ['Q'], ['Q']]);
});
test('시간 띠: 자리는 날수로 정하고, 지난 일은 지금까지 밀리며, 이름이 겹치지 않게 줄을 나눈다', () => {
  const today = '2026-12-23', t = (id, start, due, state = 'todo', w = 120) => ({id, start, due, state, w}), at = (l, id) => l.items.find(x => x.id === id);
  const l = riverLay([t('late', '2026-12-20', '2026-12-21', 'late'), t('now', '2026-12-22', '2026-12-24', 'doing'), t('soon', '2026-12-26', '2026-12-26'), t('far', '2027-01-20', '2027-01-20'), t('done', '2026-12-10', '2026-12-10', 'done'), t('none', '', '')], {today, px: 40, now: .5});
  assert.equal(l.items.length, 5, '날짜가 없으면 띠에 놓지 않는다'); assert.deepEqual([at(l, 'late').d, at(l, 'late').n, at(l, 'late').trail, at(l, 'late').end], [-3, 2, [-1, .5], .5]); assert.deepEqual([at(l, 'now').d, at(l, 'now').n, at(l, 'now').trail], [-1, 3, null]); assert.deepEqual([at(l, 'soon').trail, at(l, 'soon').soon, at(l, 'far').soon], [[.5, 3], true, false]);
  assert.ok(at(l, 'done').lane > Math.max(...l.items.filter(x => !x.done).map(x => x.lane)), '완료 업무은 남은 일 아래'); assert.equal(at(l, 'done').trail, null); assert.equal(at(l, 'far').lane, 0, '멀리 있는 일은 빈 줄에 놓인다');
  for (const px of [8, 40, 90]) { const many = Array.from({length: 60}, (_, i) => t('m' + i, '', new Date(Date.UTC(2026, 11, 1 + i * 7 % 50)).toISOString().slice(0, 10), i % 5 ? 'todo' : 'done', 60 + i * 3)), m = riverLay(many, {today, px, now: .5}); for (const a of m.items) for (const b of m.items) if (a !== b && a.lane === b.lane && a.d <= b.d) assert.ok((a.d === b.d && a.id === b.id) || a.end * px + 8 + a.w + 14 <= (b.soon ? Math.min(b.d, .5) : b.d) * px + .01 || (b.end * px + 8 + b.w + 14 <= (a.soon ? .5 : a.d) * px + .01), `${px} ${a.id} ${b.id}`); }
  assert.ok(riverText('가나') > riverText('ab')); assert.deepEqual(riverLay([], {today}), {items: [], lanes: 0});
  const s = read('src/live/wc/todo/river.js'); assert.match(s, /HOME_ACTS\.rvYes = /); assert.equal((s.match(/todoSave\(/g) || []).length, 2, '기한 저장은 [바꾸기]와 되돌리기에서만'); assert.doesNotMatch(s, /GW\.|setInterval/); assert.match(read('src/live/wc.css'), /prefers-reduced-motion:reduce\)\{\.wc \.rv \*/);
  const r = read('src/live/wc/todo/todo-route.js'); assert.doesNotMatch(r, /더 보기/, '최근 문서는 접지 않는다');
});
test('화면: 홈의 업무 현황은 메일 줄이 쓰는 이름(hl)과 겹치지 않는다', () => {
  assert.doesNotMatch(read('src/live/wc.css'), /\.wc \.hl[\s.>{]/); assert.match(read('src/live/wc/todo/river.js'), /class="hm-live/);
});
test('부서 전체: 업무·기관·사람·선을 고르면 그 문서만 남고, 선의 건수와 맞는다', () => {
  const docs = [...Array.from({length: 5}, (_, i) => dd('a' + i, 'A', {who: i % 2 ? '예시가' : '예시나'})), dd('r1', 'A', {in: true, from: '예시시장/청년과'}), dd('s1', 'A', {sent: true, to: '예시시장(청년과장), 예시대학교총장'}), ...Array.from({length: 5}, (_, i) => dd('b' + i, 'B', {in: true, from: i ? '예시구청장' : '예시교육원장'}))], g = deptGraph(docs, {today: '2026-12-23', orgMax: 2}), ids = sel => docs.filter(d => deptIn(d, sel, g)).map(d => d.id);
  assert.equal(ids('').length, docs.length); assert.equal(ids('t:B').length, 5); assert.deepEqual(ids('p:예시나'), ['a0', 'a2', 'a4']); assert.deepEqual(ids('o:예시시'), ['r1', 's1']); assert.deepEqual(ids('l:o:예시시\tt:A'), ['r1', 's1']); assert.deepEqual(ids('l:o:예시시\tt:B'), []); assert.deepEqual(ids('o:기타 기관').sort(), ['b0', 's1'], '이름을 따로 보이지 않는 기관은 묶인 칸에서 보인다');
  for (const l of g.links) assert.equal(ids(`l:${l.a}\t${l.b}`).length, l.n, l.a + l.b);
});
test('화면: 새 조회는 목록과 결재선 둘뿐이고, 비공개 문서의 제목은 보이지 않는다', () => {
  const s = read('src/live/wc/monitor/dept.js'), r = read('src/live/wc/todo/todo-route.js'); assert.deepEqual([...new Set([...(s + r).matchAll(/GW\.(\w+)\(/g)].map(m => m[1]))].sort(), ['binderTree', 'context', 'deptDocs', 'docLine', 'submittedRange']); assert.match(s, /d\.secret \? 'disabled'/); assert.match(s, /if \(deptSolo\(p\.sel\)\) week = kind = ''/); assert.match(s, /solo \? list\.slice\(0, 8\) : list/, '사람을 고르면 끝까지 넘겨 셀 수 없다'); assert.match(s, /if \(d && !d\.secret && !R\.deptPrivate\(d\)\) return deptDocHtml/, '비공개·근태 문서의 본문은 열지 않는다'); assert.doesNotMatch(s + r, /GW\.call|setInterval/); assert.match(s, /d\.secret \? '비공개 문서' : d\.title/);
  const css = read('src/live/wc.css'); assert.match(css, /prefers-reduced-motion:reduce\)\{\.wc \.dp path\.f\{animation:none/); assert.match(css, /prefers-reduced-motion:reduce\)\{\.wc \.mr-b path\.lit,\.wc \.mr-p\.on i::after\{animation:none/);
});test('부서 전체: 화면이 낮으면 줄 간격만 좁히고 원과 이름은 겹치지 않는다', () => {
  const docs = ['재무', '기획', '인사', '시설'].flatMap((group, k) => Array.from({length: 10 + k}, (_, i) => dd(`f${k}-${i}`, 'F' + k, {group, who: '예시' + (i % 3)}))), g = deptGraph(docs, {today: '2026-11-25'});
  const wide = deptLayout(g, 1200), low = deptLayout(g, 1200, wide.height - 40), tiny = deptLayout(g, 1200, 100);
  assert.ok(low.height <= wide.height - 40 && tiny.height < low.height);
  for (const l of [low, tiny]) l.bands.slice(1).forEach((b, i) => { const above = g.tasks.filter(t => t.group === l.bands[i].name).map(t => l.at['t:' + t.key]); assert.ok(above.every(a => a.y + a.d / 2 + 19 <= b.y), '이름(원 아래 19px)이 다음 띠에 닿지 않는다'); });
});
