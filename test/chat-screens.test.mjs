// v1.235 대화로 게시판·수신확인·메일 용량·복지휴가·기록물철·결재라인 묻기. 이름과 번호는 지어낸 것이다.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {chatIntent, chatNotDoing, chatPickBoards, chatPickBinders, chatUnsupportedLeave, chatLeaveRefusal, chatScreenDirect, CHAT_SCREEN_TOOLS} from '../src/live/chat.mjs';
import {teamShouldUse} from '../src/live/agent-team.mjs';
import {approverStatus, appInfoIndex, welfareLeaveView} from '../src/live/attendance-model.mjs';
import {mailQuotaView, mailReceiptSummary} from '../src/live/briefing.mjs';
const src = fs.readFileSync(new URL('../src/live/wc/chat/tools-screens.js', import.meta.url), 'utf8');
const NOW = new Date('2026-11-16T01:00:00Z'), plain = v => JSON.parse(JSON.stringify(v));
const BOARDS = [{no: '1', name: '회의록', group: '회의록·주간업무', unread: 3, total: 40}, {no: '2', name: '행정자료실', group: '자료실', unread: 1, total: 9}, {no: '3', name: '정책자료실', group: '자료실', unread: 0, total: 4}, {no: '4', name: '가상부서', group: '부서게시판', unread: null, total: null}, {no: '5', name: '청렴게시판', group: '윤리경영', unread: 0, total: 2}];
const M = (id, name, duty, role, extra = {}) => ({id, name, duty, position: '', role, absent: false, absentName: '', ...extra});

test('신청서를 준비하지 않는 휴가를 연차 신청으로 바꾸지 않는다', () => {
  for (const q of ['장기근속휴가 신청해줘', '다음 주 월요일 장기근속휴가 신청해줘', '생일휴가 내일 쓸게', '가족돌봄휴가 올려줘']) { assert.notEqual(chatIntent(q, NOW).tool, 'prepare_leave_request', q); assert.match(chatNotDoing(q), /직접 골라 신청/, q); }
  assert.equal(chatIntent('내일 연차 신청해줘', NOW).args.kind, '연차'); assert.equal(chatIntent('보상휴가 신청해줘', NOW).args.kind, '보상휴가'); assert.equal(chatIntent('대체휴가 내일 신청해줘', NOW).args.kind, '대체휴가');
  assert.equal(chatNotDoing('장기근속휴가 신청한 거 승인됐어?'), ''); assert.equal(chatNotDoing('생일휴가 말고 연차로 내일 신청해줘'), '');
  for (const q of ['장기근속휴가 어떻게 신청해?', '장기근속휴가 신청 방법 알려줘', '연차 말고 생일휴가로 내일 신청해줘']) { assert.notEqual(chatIntent(q, NOW).tool, 'prepare_leave_request', q); assert.match(chatNotDoing(q), /직접 골라/, q); }
});
test('게시판 고르기: 같은 이름이 먼저, 묶음 이름은 여러 곳', () => {
  const names = q => chatPickBoards(BOARDS, q).map(b => b.name);
  assert.deepEqual(names('회의록'), ['회의록']); assert.deepEqual(names('자료실'), ['행정자료실', '정책자료실']); assert.deepEqual(names('부서'), ['가상부서']); assert.deepEqual(names('청렴'), ['청렴게시판']); assert.deepEqual(names('없는 이름'), []); assert.deepEqual(names(''), []); assert.deepEqual(chatPickBoards(null, 'x'), []);
});
test('기록물철 고르기: 그 해에 없으면 다른 해를 알려 준다', () => {
  const t = [{key: 'a', name: '경영평가', year: '2026'}, {key: 'b', name: '경영평가 자료', year: '2026'}, {key: 'c', name: '옛 사업', year: '2024'}];
  assert.deepEqual(chatPickBinders(t, '경영평가', '2026').hits.map(b => b.key), ['a']); assert.deepEqual(chatPickBinders(t, '평가', '2026').hits.map(b => b.key), ['a', 'b']); assert.deepEqual(chatPickBinders(t, '옛 사업', 2026), {hits: [], years: ['2024']});
});

function env(over = {}) {
  const tools = new Map([['open_view', {name: 'open_view', description: '', run: async a => ({ok: true, text: 'view:' + a.view})}], ['open_item', {name: 'open_item', run: async () => ({ok: true, text: '기본 열기'})}], ['prepare_leave_request', {name: 'prepare_leave_request', run: async a => ({ok: true, text: '준비:' + a.kind})}], ['get_leave_status', {name: 'get_leave_status', description: '', params: {properties: {}}, run: async () => ({ok: true, text: '연차'})}]]), opened = [];
  const c = {CHAT_TOOLS: tools, chatRegisterTool: d => tools.set(d.name, d), HOME_ACTS: {}, S: {raw: {data: {mail: {}, leave: {}}, principal: {loginId: '1'}}}, chatState: () => c.st, st: {ctx: {lastItems: []}}, R: {CHAT_SCREEN_TOOLS, chatUnsupportedLeave, chatLeaveRefusal, chatPickBoards, chatPickBinders, mailQuotaView, mailReceiptSummary, approverStatus, welfareLeaveView}, location: {origin: 'https://gw.example'}, openUrl: (u, o) => { opened.push([u, o]); }, chatCut: (s, n) => String(s).slice(0, n), chatMd: s => s, chatNotReady: () => ({ok: false, text: '준비 중'}), chatModuleOk: k => !!c.S.raw.data[k], today: () => '2026-12-25', ymd8: s => s, fmtDays: n => n + '일', myDept: () => '가상부서', bndOpen: k => { opened.push(['binder', k]); },
    GW: {links: {route: v => v}, routes: {absence: 'absence'}, boardList: async () => BOARDS, boardPosts: async () => ({total: 9, posts: [{title: '읽은 글', url: 'u1', read: true}, {title: '새 글', url: 'u2', read: false}]})}, ...over};
  vm.createContext(c); vm.runInContext(src, c); return {c, opened, run: async (n, a = {}) => plain(await tools.get(n).run(a, {}))};
}
test('게시판 답: 한 곳은 글을, 여러 곳은 안 읽은 건수를 보이고 확인 불가를 0건이라 하지 않는다', async () => {
  const e = env(), one = await e.run('list_board_posts', {board: '행정자료실', unread: true});
  assert.match(one.text, /전체 9건, 안 읽은 글 1건/); assert.equal(one.cards[0].items.length, 1); assert.equal(one.cards[0].items[0].act.act, 'chatOpenUnread'); assert.equal(one.cards[1].v, '2');
  const all = await e.run('list_board_posts', {unread: true}); assert.match(all.text, /2곳에 안 읽은 글이 모두 4건/); assert.match(all.text, /1곳은 건수를 확인하지 못했습니다/); assert.equal(all.cards[0].items[0].act.v, 'bbs|1');
  assert.match((await e.run('list_board_posts', {mine: true})).text, /안 읽은 건수는 확인하지 못했습니다/);
  const none = await e.run('list_board_posts', {board: '없는곳'}); assert.match(none.text, /“없는곳” 게시판은 찾지 못해 전체/); assert.ok(none.cards[0].items.length, '찾지 못해도 고를 수 있게 전체를 보인다');
  const bad = await env({GW: {boardList: async () => { throw new Error('끊김'); }}}).run('list_board_posts', {}); assert.equal(bad.ok, false); assert.match(bad.text, /읽지 못했습니다: 끊김/);
  const lost = await env({GW: {boardList: async () => [BOARDS[1]], boardPosts: async () => ({total: null, posts: []})}}).run('list_board_posts', {board: '행정자료실'}); assert.match(lost.text, /글 목록은 확인하지 못했습니다/);
  e.c.HOME_ACTS.chatOpenUnread(null, 'https://gw.example/a'); e.c.HOME_ACTS.chatOpenUnread(null, 'https://evil.example/a'); assert.equal(e.opened.length, 1); assert.equal(e.opened[0][1].unread, true);
});
test('수신확인 답: 안 읽은 사람 이름은 화면에만, 상태를 모르면 모두 읽었다고 하지 않는다', async () => {
  const row = (subject, people) => ({subject, date: '2026-12-20 10:00', people, count: people.length}), p = (name, state) => ({name, email: name + '@example.org', state});
  const e = env({GW: {sentReceipts: async () => ({rows: [row('요청', [p('한지우', 'unread'), p('오세린', 'read')]), row('안내', [p('한지우', 'read')])]})}}), r = await e.run('list_mail_receipts');
  assert.match(r.text, /2통 가운데 1통에 아직 안 읽은/); assert.doesNotMatch(r.text, /한지우/); assert.equal(r.llm, undefined); assert.match(r.cards[0].items[0].sub, /안 읽음: 한지우/);
  assert.match((await e.run('list_mail_receipts', {person: '한지우'})).text, /2통이고, 안 읽은 것은 1통/);
  const u = await env({GW: {sentReceipts: async () => ({rows: [row('모름', [p('가', 'unknown')])]})}}).run('list_mail_receipts'); assert.match(u.text, /확인된 범위에는/); assert.match(u.text, /1통은 일부 상태를 확인하지 못했습니다/);
  const pu = await env({GW: {sentReceipts: async () => ({rows: [row('모름', [p('김지은', 'unknown')])]})}}).run('list_mail_receipts', {person: '김지'}); assert.match(pu.text, /김지은에게 보낸 메일은 1통이고, 읽었는지 확인하지 못했습니다/); assert.doesNotMatch(pu.text, /0통/);
});
test('번호로 열어도 안 읽은 글은 먼저 묻고, 카드 단추가 실제로 눌린다', async () => {
  const e = env({GW: {boardList: async () => [BOARDS[1]], boardPosts: async () => ({total: 2, posts: [{title: '읽은 글', url: 'https://gw.example/1', read: true}, {title: '새 글', url: 'https://gw.example/2', read: false}]})}}), r = await e.run('list_board_posts', {board: '행정자료실'});
  e.c.st.ctx.lastItems = r.data.items; assert.equal((await e.run('open_item', {index: 1})).text, '기본 열기'); await e.run('open_item', {index: 2}); assert.equal(e.opened.at(-1)[1].unread, true);
  const ui = fs.readFileSync(new URL('../src/live/wc/chat/ui.js', import.meta.url), 'utf8'), acts = ui.match(/CHAT_CARD_ACTS = \[([^\]]*)\]/)[1];
  for (const a of new Set([...src.matchAll(/act: (?:p\.read \? )?'(chat\w+)'(?: : '(chat\w+)')?/g)].flatMap(m => m.slice(1).filter(Boolean)))) assert.ok(acts.includes("'" + a + "'"), a + ' 는 카드에서 단추로 그려져야 한다');
});
test('새 화면 질문은 에이전트 팀이나 AI로 새지 않고 바로 조회한다', () => {
  const set = JSON.parse(fs.readFileSync(new URL('../eval/chat-questions.json', import.meta.url), 'utf8')), now = new Date(set.now);
  const hits = set.items.map(i => [i.q, chatIntent(i.q, now)]).filter(([, it]) => CHAT_SCREEN_TOOLS.includes(it.tool));
  assert.ok(hits.length >= 30); assert.ok(hits.some(([q]) => teamShouldUse(q, 'auto')), '두 분야 낱말이 섞인 문항이 있어야 이 시험이 뜻이 있다');
  for (const [q, it] of hits) assert.equal(chatScreenDirect(it, q), true, q);
  assert.equal(chatScreenDirect(chatIntent('메일 용량 알려줘', now), '메일 용량 알려주고 그리고 계획도 세워줘'), false);
  const team = fs.readFileSync(new URL('../src/live/wc/chat/team.js', import.meta.url), 'utf8'); assert.match(team, /function teamWanted[\s\S]*?chatScreenDirect\(it, text\)\) return false[\s\S]*?teamShouldUse/);
  assert.match(src, /CHAT_LOCAL_FIRST\.add/);
});
test('AI가 신청 도구를 골라도 장기근속휴가를 연차로 준비하지 않는다', async () => {
  const e = env(), t = e.c.CHAT_TOOLS.get('prepare_leave_request');
  assert.match((await t.run({kind: '연차'}, {userText: '다음 주에 장기근속휴가 쓰고 싶은데'})).text, /준비하지 않습니다/); assert.match((await t.run({kind: '장기근속휴가'}, {})).text, /준비하지 않습니다/);
  assert.equal((await t.run({kind: '연차'}, {userText: '생일휴가 말고 연차로'})).text, '준비:연차');
});
test('메일 용량·복지휴가 답: 읽지 못하면 확인하지 못했다고 한다', async () => {
  const e = env(); assert.equal((await e.run('get_mail_quota')).ok, false); assert.equal((await e.run('get_leave_status', {welfare: true})).ok, false); assert.equal((await e.run('get_leave_status')).text, '연차');
  e.c.S.raw.data.mail.quota = {used: 2.7 * 2 ** 30, max: 3 * 2 ** 30}; assert.match((await e.run('get_mail_quota')).text, /90%.*휴지통/);
  e.c.S.raw.data.leave.welfare = [{kind: '장기근속휴가', rest: 15, start: '20260101', end: '20351231', fixed: true}, {kind: '보상휴가', rest: 3, start: '20260101', end: '22991231', fixed: true}];
  const w = (await e.run('get_leave_status', {welfare: true})).text; assert.match(w, /장기근속휴가: 15일 남았습니다\(20351231까지\)/); assert.doesNotMatch(w, /보상휴가/, '연차와 겹칠 수 있는 보상휴가는 복지휴가로 세지 않는다');
  assert.match((await e.run('get_leave_status', {welfare: true, kind: '생일'})).text, /생일휴가 부여 내역이 없습니다/);
});
test('기록물철 답: 하나면 문서를, 여럿이면 고르게 하고, 화면 열기로 이어진다', async () => {
  const GW = {binderTree: async () => [{key: 'k1', name: '경영평가', group: '기획', year: '2026'}, {key: 'k2', name: '경영전략', group: '기획', year: '2026'}], binderDocs: async () => ({total: 29, docs: [{title: '보고', url: 'u', docNo: '가-1', flag: '생산문서', drafter: '가', reg: '2026-12-01'}]})}, e = env({GW});
  const one = await e.run('list_binder_docs', {name: '경영평가'}); assert.match(one.text, /문서는 29건/); assert.equal(one.cards[1].v, 'binder:k1');
  assert.equal((await e.run('list_binder_docs', {name: '경영'})).cards[0].items.length, 2); assert.match((await e.run('list_binder_docs', {name: '없음'})).text, /찾지 못했습니다/);
  assert.match((await env({GW: {...GW, binderDocs: async () => ({total: null, docs: []})}}).run('list_binder_docs', {name: '경영평가'})).text, /확인하지 못했습니다/);
  await e.run('open_view', {view: 'binder'}); assert.deepEqual(plain(e.opened.at(-1)), ['binder', '']);
});
test('결재라인 답: 직위로 한 사람만 묻고, 신청이 없어도 자리에 있다고 하지 않는다', async () => {
  const apps = [{empCd: '2', korNm: '나실장', deptNm: '가상부서', atNm: '연차', startDt: '20261226', endDt: '20261226', startTm: '', endTm: '', approState: '1'}], lines = [{name: '기본', members: [M('1', '가대리', '대리', '기안'), M('2', '나실장', '실장', '결재')]}, {name: '대표이사', members: [M('1', '가대리', '대리', '기안'), M('2', '나실장', '실장', '검토'), M('9', '다대표', '대표이사', '결재', {absent: true})]}];
  const e = env({GW: {approvalLines: () => {}}, draftLinesLoad: async () => lines, loadApps: async () => ({apps, idx: appInfoIndex(apps), me: '1'})});
  const t0 = (await e.run('get_approval_lines', {who: '실장'})).text; assert.equal(t0.match(/나실장/g).length, 1); assert.match(t0, /오늘 휴가·출장 신청 없음/); assert.match(t0, /자리에 있는지는 확인할 수 없습니다/);
  assert.match((await e.run('get_approval_lines', {who: '실장', date: '2026-12-26'})).text, /2026-12-26 휴가/);
  assert.match((await e.run('get_approval_lines', {who: '대표'})).text, /부재 설정/); assert.doesNotMatch((await e.run('get_approval_lines', {who: '대표이사', date: '2026-12-28'})).text, /부재 설정/, '지금의 부재 설정을 다른 날에 쓰지 않는다');
  assert.equal((await e.run('get_approval_lines')).cards.length, 2);
  const nm = (await e.run('get_approval_lines', {who: '실장', name: '전략실'})).text; assert.match(nm, /“전략실”\(이\)라는 분은 없어 실장 직위로/); assert.match(nm, /나실장/); assert.doesNotMatch((await e.run('get_approval_lines', {who: '실장', name: '나실장'})).text, /없어/);
  assert.equal((await env({GW: {approvalLines: () => {}}, draftLinesLoad: async () => null}).run('get_approval_lines')).ok, false);
});
test('안 읽은 글이 오래된 쪽에 있어도 찾아 보이고, 못 보인 건수를 빠뜨리지 않는다', async () => {
  const total = 250, unreadAt = new Set([3, 120, 130, 140, 150, 160, 170, 210, 220, 230]), calls = [];
  const post = i => ({title: '글' + i, url: 'https://gw.example/' + i, read: !unreadAt.has(i)}), posts = async ({page = 1, size = 30}) => { calls.push([page, size]); return {total, posts: Array.from({length: Math.max(0, Math.min(size, total - (page - 1) * size))}, (_, i) => post((page - 1) * size + i))}; };
  const board = {...BOARDS[1], total, unread: unreadAt.size}, run = (over = {}, a = {}) => env({GW: {boardList: async () => [board], boardPosts: posts, ...over}}).run('list_board_posts', {board: '행정자료실', unread: true, ...a});
  const r = await run(); assert.equal(r.cards[0].items.length, 8); assert.equal(r.cards[0].more, 2); assert.equal(r.cards[0].items[1].title, '2. 글120'); assert.doesNotMatch(r.text, /찾은/); assert.deepEqual(calls, [[1, 100], [2, 100], [3, 100]]);
  const cut = await run({boardPosts: async o => { if (o.page > 1) throw new Error('끊김'); return posts(o); }}); assert.equal(cut.cards[0].items.length, 1); assert.equal(cut.cards[0].more, 9); assert.match(cut.text, /안 읽은 글 10건입니다\. 최근 100건에서 찾은 1건만 보입니다/);
  calls.length = 0; const every = await run({}, {unread: false}); assert.equal(every.cards[0].more, 242, '전체 건수 기준'); assert.deepEqual(calls, [[1, 30]]);
});
test('한 사람의 수신확인은 안 읽은 메일이 먼저 나온다', async () => {
  const rows = Array.from({length: 12}, (_, i) => ({subject: '메일' + i, date: '2026-12-20 10:00', count: 1, people: [{name: '한지우', email: 'a@example.org', state: i === 10 ? 'unread' : i === 11 ? 'unknown' : 'read'}]}));
  const r = await env({GW: {sentReceipts: async () => ({rows})}}).run('list_mail_receipts', {person: '한지우'});
  assert.deepEqual(r.cards[0].items.slice(0, 3).map(i => i.title), ['메일10', '메일11', '메일0']); assert.equal(r.cards[0].more, 4);
});
