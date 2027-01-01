// v1.234 결재라인 고르기·결재자 부재, 기록물철별 문서, 게시판. 이름과 번호는 지어낸 것이다.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {approverStatus, approvalSeqMatches, approvalDutiesMatch, appInfoIndex} from '../src/live/attendance-model.mjs';
const read = p => fs.readFileSync(new URL('../src/live/' + p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const plain = v => JSON.parse(JSON.stringify(v));
const col = read('collector.browser.js');
const block = col.slice(col.indexOf('  async function approvalLines()'), col.indexOf('  // 수신확인함(읽기 전용, 본문 없음).'));
const art = col.slice(col.indexOf('  const boardListBody'), col.indexOf('  async function collectNotice'));
const base = {arr: a => Array.isArray(a) ? a : [], num: v => Number(v) || 0, str: (v, n = 300) => v == null ? '' : String(v).trim().slice(0, n), mask: v => String(v ?? ''), LINKS: {article: a => 'post:' + a.id}, GwError: class extends Error { constructor(c, m) { super(m); this.code = c; } }, URLSearchParams,
  context: () => ({groupSeq: 'g', compSeq: '1', langCode: 'kr'}), approvalBase: (c, f, t, n) => ({co_id: c.compSeq, sfrDt: f, stoDt: t, pageSize: String(n)}), toDoc: (r, k) => ({docId: r.diKeyCode, title: r.diTitle, kind: k})};
const run = (expr, call) => vm.runInNewContext(art + block + ';' + expr, {...base, call});
const M = (id, name, duty, role, extra = {}) => ({id, name, duty, position: '', role, absent: false, absentName: '', ...extra});
const app = (empCd, korNm, atNm, extra = {}) => ({empCd, korNm, deptNm: '가상부서', atNm, startDt: '20261225', endDt: '20261225', startTm: '1000', endTm: '1200', approState: '1', ...extra});

test('결재자 부재: 휴가·출장·부재 설정은 알리고, 신청을 볼 수 없는 사람은 있다고 하지 않는다', () => {
  const apps = [app('2', '나부장', '관내출장'), app('3', '다실장', '연장근무'), app('5', '마팀장', '연차', {reason: '개인 사정'})];
  const st = approverStatus([M('1', '가대리', '대리', '기안'), M('2', '나부장', '부장', '검토'), M('3', '다실장', '실장', '검토'), M('4', '라대표', '대표이사', '결재'), M('5', '마팀장', '팀장', '검토'), M('6', '바이사', '이사', '검토', {absent: true, absentName: '휴가'})], {apps, idx: appInfoIndex(apps), me: '1', today: '2026-12-25'});
  assert.deepEqual(st.map(x => x.state), ['self', 'away', 'ok', 'unknown', 'away', 'away']);
  assert.match(st[1].text, /오늘 출장 10:00~12:00/); assert.match(st[3].text, /확인 불가/); assert.match(st[5].text, /부재 설정\(휴가\)/);
  assert.doesNotMatch(st[4].text, /개인 사정|연차/, '다른 직원의 휴가 종류와 사유는 보이지 않는다');
});
test('결재자 부재: 처음 보는 종류의 신청이나 다른 이름이면 자리에 있다고 하지 않는다', () => {
  const apps = [app('2', '나부장', '육아휴직'), app('3', '딴사람', '연차')], st = approverStatus([M('2', '나부장', '부장', '검토'), M('3', '다실장', '실장', '결재')], {apps, idx: appInfoIndex(apps), me: '1', today: '20261225'});
  assert.ok(st.every(x => x.state !== 'ok'), JSON.stringify(st));
});
test('결재자 부재: 선택적 근로시간제 기간은 부재으로도 확인 불가로도 보지 않고, 그 안의 휴가는 알린다', () => {
  const flex = app('2', '나부장', '1개월단위', {startDt: '20261207', endDt: '20270103', startTm: '', endTm: ''}), of = apps => approverStatus([M('2', '나부장', '부장', '검토')], {apps, idx: appInfoIndex(apps), me: '1', today: '20261225'})[0].state;
  assert.equal(of([flex]), 'ok'); assert.equal(of([flex, app('2', '나부장', '연차')]), 'away'); assert.equal(of([flex, app('2', '나부장', '육아휴직')]), 'unknown');
});
test('결재자 부재: 신청 자료를 읽지 못하면 모두 확인 불가', () => {
  assert.deepEqual(approverStatus([M('2', '나부장', '부장', '검토')], {today: '20261225'}).map(x => x.state), ['unknown']);
});
test('결재선 대조: 직위가 같아도 사람이 다르면 다르다고 한다', () => {
  const m = [M('1', '가', '차장', '기안'), M('2', '나', '부장', '검토'), M('3', '다', '실장', '결재')];
  assert.equal(approvalSeqMatches(m, ['[차장]가', '[부장]라', '[실장]다']), false); assert.equal(approvalSeqMatches(m, ['차장', '부장', '실장']), false, '이름을 읽을 수 없으면 통과시키지 않는다');
  assert.equal(approvalDutiesMatch(m, ['차장', '부장', '실장']), true);
  assert.equal(approvalDutiesMatch([M('1', '가', '이사', '결재')], ['대표이사']), false); assert.equal(approvalDutiesMatch([M('1', '가', '부장', '결재')], ['본부장']), false);
  assert.equal(approvalSeqMatches(m, ['[차장]가', '[부장]나', '[실장]다']), true);
  for (const bad of [['차장'], ['차장', '실장', '부장'], ['차장', '부장', '실장', '대표이사'], [], null]) { assert.equal(approvalSeqMatches(m, bad), false); assert.equal(approvalDutiesMatch(m, bad), false); }
  assert.equal(approvalSeqMatches([], []), false);
});
test('수집기 approvalLines: 쓰는 라인만 순서대로, 구성원을 못 읽으면 null', async () => {
  const call = (p, b) => p.endsWith('A03') ? Promise.resolve({list: [{C_GIGROUPNAME: '둘째', C_GIGROUPCODE: 'b', C_GIUSEYN: 'Y', C_GIDISPLAY: 2}, {C_GIGROUPNAME: '안 씀', C_GIGROUPCODE: 'c', C_GIUSEYN: 'N', C_GIDISPLAY: 0}, {C_GIGROUPNAME: '기본', C_GIGROUPCODE: 'a', C_GIUSEYN: 'Y', C_GIDISPLAY: 1}]})
    : b.giGroupCode === 'b' ? Promise.reject(new Error('x')) : Promise.resolve({list: [{giSeqNum: '2', loginId: '2', empName: '나', dutyName: '부장', absentFlag: 'Y'}, {giSeqNum: '1', loginId: '1', empName: '가', dutyName: '차장', absentFlag: 'N'}]});
  const l = plain(await run('approvalLines()', call));
  assert.deepEqual(l.map(x => x.name), ['기본', '둘째']); assert.deepEqual(l[0].members.map(m => [m.duty, m.absent]), [['차장', false], ['부장', true]]); assert.equal(l[1].members, null);
  await assert.rejects(run('approvalLines()', () => Promise.resolve({})), e => e.code === 'BAD_RESPONSE');
});
test('수집기 binderTree·binderDocs: 철만 펴고, 고른 철과 쪽만 묻는다', async () => {
  const tree = {list: [{gbn: 't', children: [{gbn: 'y', labelText: '2026', children: [{gbn: 'w', labelText: '기획', children: [{gbn: 'a', aiKeyCode: 'mg_1', labelText: '평가', aiStopYear: '2026'}]}]}]}]};
  assert.deepEqual(plain(await run('binderTree()', () => Promise.resolve(tree))), [{key: 'mg_1', name: '평가', group: '기획', year: '2026', scope: 'dept'}]);
  let body; const d = plain(await run("binderDocs({key: 'mg_1', page: 2})", (p, b) => { body = b; return Promise.resolve({totalCount: 101, list: [{diKeyCode: '9', diTitle: '제목', riRegDate: '2026-12-01'}]}); }));
  assert.equal(body.searchAiKeyCode, 'mg_1'); assert.equal(body.page, '2'); assert.equal(body.sfrDt, ''); assert.deepEqual(d, {total: 101, docs: [{docId: '9', title: '제목', kind: 'departmentDocs', reg: '2026-12-01'}]});
  await assert.rejects(run("binderDocs({key: '../x'})", () => { throw new Error('부르면 안 됨'); }), e => e.code === 'BAD_QUERY');
});
test('수집기 boardList: 메뉴를 단계별로 읽고 미확인/전체를 나눈다', async () => {
  const menus = {3000300: [{name: '관리', menuNo: 'A', childCount: 2, menuDepth: 10, urlPath: 'temp'}], A: [{name: '자료실', menuNo: 'B', childCount: 1, menuDepth: 11, urlPath: 'temp'}, {name: '공지', menuNo: 'C', childCount: 0, menuDepth: 11, urlPath: 'UFA3000?boardNo=22&catType=L', count: '0/9'}], B: [{name: '행정', menuNo: 'D', childCount: 0, menuDepth: 12, urlPath: 'UFA3000?boardNo=33&catType=L', count: ''}]};
  const asked = [], l = plain(await run('boardList()', (p, b) => { asked.push([b.upperMenuNo, b.level]); return Promise.resolve(menus[b.upperMenuNo]); }));
  assert.deepEqual(asked, [['3000300', 9], ['A', 10], ['B', 11]]);
  assert.deepEqual(l.map(b => [b.group, b.name, b.no, b.unread, b.total]), [['자료실', '행정', '33', null, null], ['', '공지', '22', 0, 9]]);
  await assert.rejects(run('boardList()', () => Promise.resolve({})), e => e.code === 'BAD_RESPONSE');
  await assert.rejects(run('boardList()', () => Promise.resolve([{name: '끝없음', menuNo: 'X', childCount: 1, menuDepth: 9}])), e => e.code === 'BAD_RESPONSE', '메뉴가 끝없이 이어져도 멈춘다');
});

// ----- 화면 -----
const esc = v => String(v ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
function wb(over = {}) {
  const c = {currentKey: 'me', user: 'me', S: {view: 'bbs', docs: {mode: 'binder'}}, esc, ic: () => '', segBar: () => '', pgh: (t, s = '', x = '') => t + s + x, tip: () => '', renders: 0, today: () => '2026-12-25', myDept: () => '가상부서', toast() {}, Date, GW: {links: {route: v => v}, routes: {board: 'board', notice: 'notice'}, boardList: async () => [], boardPosts: async () => ({total: 0, posts: []}), binderTree: async () => [], binderDocs: async () => ({total: 0, docs: []})}, ...over};
  c.getUserKey = () => c.user; c.renderMain = () => { c.renders++; }; c.dfState = () => c.S.docs;
  vm.createContext(c); vm.runInContext(read('wc/work/boards.js') + ';Object.assign(this, {BBS, BND, vBbs, bndHtml, bbsLoad, bbsPick, bbsEnsure, bndLoad, bndPick});', c);
  return c;
}
const tick = () => new Promise(r => setTimeout(r, 0));
const post = (id, title, readYn = true) => ({id, title, writer: '<i>글쓴이', dept: '부서', date: '2026-12-01 10:00', files: 0, read: readYn, url: 'post:' + id});

test('게시판 화면: 내 부서 게시판부터 열고 글을 이스케이프하며, 미확인 글은 읽음 확인을 거친다', async () => {
  const c = wb(); c.GW.boardList = async () => [{no: '1', name: '회의록', group: '회의', unread: 2, total: 5}, {no: '2', name: '가상부서', group: '부서게시판', unread: null, total: null}];
  c.GW.boardPosts = async ({no}) => ({total: 1, posts: [post(no, '<b>글', false)]});
  await c.bbsLoad(); await tick(); const html = c.vBbs();
  assert.equal(c.BBS.no, '2'); assert.match(html, /미확인 2/); assert.match(html, /확인 불가/); assert.match(html, /&lt;b>글/); assert.doesNotMatch(html, /<b>글|<i>글쓴이/); assert.match(html, /data-unread="1"/);
});
test('게시판 화면: 늦게 온 앞 게시판의 글이 지금 게시판에 섞이지 않는다', async () => {
  const c = wb(), wait = {}; c.BBS.owner = 'me'; c.BBS.list = [{no: '1', name: 'A', total: 1}, {no: '2', name: 'B', total: 1}];
  c.GW.boardPosts = ({no}) => new Promise(r => { wait[no] = r; });
  c.bbsPick('1'); c.bbsPick('2'); wait['2']({total: 1, posts: [post('b', 'B글')]}); await tick(); wait['1']({total: 1, posts: [post('a', 'A글')]}); await tick();
  assert.deepEqual(plain(c.BBS.posts.map(p => p.id)), ['b']);
});
test('게시판·기록물철: 조회하지 못하면 빈 목록이 아니라 실패로, 계정이 바뀌면 앞 사람 자료를 가린다', async () => {
  const c = wb(); c.GW.boardList = async () => { throw new Error('끊김'); }; await c.bbsLoad(); assert.match(c.vBbs(), /게시판 목록을 조회하지 못했습니다: 끊김/);
  const n = c.renders; c.bbsEnsure(); assert.equal(c.renders, n, '실패한 뒤 저절로 되풀이해 부르지 않는다');
  c.GW.boardList = async () => [{no: '1', name: '비밀게시판', total: 1}]; c.GW.boardPosts = async () => { throw new Error('글 끊김'); }; await c.bbsLoad(); await tick();
  assert.match(c.vBbs(), /글 목록을 조회하지 못했습니다: 글 끊김/); assert.doesNotMatch(c.vBbs(), /글이 없습니다/);
  c.user = 'you'; assert.doesNotMatch(c.vBbs(), /비밀게시판/);
  const b = wb({S: {view: 'docs', docs: {mode: 'binder'}}}); b.GW.binderTree = async () => [{key: 'k1', name: '<평가', group: '기획', year: '2026'}, {key: 'k0', name: '옛 철', group: '기획', year: '2025'}];
  await b.bndLoad(); assert.equal(b.BND.year, '2026'); assert.match(b.bndHtml(), /&lt;평가/); assert.doesNotMatch(b.bndHtml(), /옛 철/);
  b.GW.binderDocs = async () => { throw new Error('문서 끊김'); }; b.bndPick('k1'); await tick(); assert.match(b.bndHtml(), /문서를 조회하지 못했습니다: 문서 끊김/); assert.doesNotMatch(b.bndHtml(), /등록된 문서가 없습니다/);
  b.user = 'you'; assert.doesNotMatch(b.bndHtml(), /평가/);
});

// ----- 결재라인 적용 -----
const lineSame = {name: '둘째', members: [M('1', '가', '차장', '기안'), M('9', '하', '부장', '검토'), M('4', '라', '대표이사', '결재')]};
const line4 = {name: '대표이사', members: [M('1', '가', '차장', '기안'), M('2', '나', '부장', '검토'), M('4', '라', '대표이사', '결재')]};
function lineEnv({expandOnly = 1, wrong = false, twins = 1, start = ['[차장]가'], asks = false} = {}) {
  let dbl = 0, grid = start, okBtn = null; const done = ['[차장]가', '[부장]나', '[대표이사]라'];
  const okOf = text => ({textContent: '확인', getBoundingClientRect: () => ({width: 1, height: 1}), parentElement: {textContent: text}, click() { grid = done; okBtn = null; }});
  const el = {textContent: '대표이사', getBoundingClientRect: () => ({width: 1, height: 1}), clicks: 0, click() { this.clicks++; }, dispatchEvent() { if (++dbl > expandOnly && asks) okBtn = okOf('추가된 결재자가 존재합니다. 취소확인'); else if (dbl > expandOnly) grid = wrong ? ['[차장]가', '[부장]나'] : ['[차장]가', '[부장]나', '[대표이사]라']; }};
  const c = {R: {approvalSeqMatches}, guardLive: g => g(), guardStopped: () => ({ok: false, detail: '중단'}), btnIn: () => null, allDlgs: () => [], waitFor: async fn => fn(), wait: async () => {}};
  vm.createContext(c); vm.runInContext(read('wc/drafting/approval-line.js') + ';this.pickNamedLine = pickNamedLine; this.askDraftLine = askDraftLine;', c);
  const dlg = {querySelectorAll: s => { assert.match(s, /templateSelected/, '지금 고른 탭 안에서만 찾는다'); return Array(twins).fill(el); }};
  return {c, el, go: (guard = () => true) => c.pickNamedLine({contentWindow: {MouseEvent: class {}}, contentDocument: {querySelectorAll: () => [{...okOf('조직도 내결재라인 결재자'), click() { throw new Error('결재라인 창의 단추를 눌렀다'); }}, okBtn].filter(Boolean)}}, dlg, line4, guard, () => grid)};
}
test('결재라인 적용: 접힌 라인은 펼친 뒤 다시 적용하고, 결재선이 같을 때만 통과한다', async () => {
  const a = lineEnv(); assert.equal(await a.go(), ''); assert.equal(a.el.clicks, 2);
  const w = lineEnv({wrong: true}); assert.match(await w.go(), /반영하지 않았습니다/); assert.equal(w.el.clicks, 3);
  const q = lineEnv({asks: true, start: ['[차장]가', '[부장]하', '[실장]다']}); assert.equal(await q.go(), '', '이미 있는 결재선을 바꿀지 묻는 창에 답하고 다시 대조한다');
  const s0 = lineEnv({start: ['[차장]가', '[부장]나', '[대표이사]라']}); assert.equal(await s0.go(), ''); assert.equal(s0.el.clicks, 0, '이미 그 결재선이면 건드리지 않는다');
  const t = lineEnv({twins: 2}); assert.match(await t.go(), /하나로 찾지 못했습니다/); assert.equal(t.el.clicks, 0);
  const old = lineEnv({start: ['[차장]가', '[부장]하', '[대표이사]라']}); assert.equal(await old.go(), ''); assert.equal(old.el.clicks, 2, '앞서 들어 있던, 직위만 같은 결재선을 고른 라인으로 착각하지 않는다');
  assert.equal(approvalSeqMatches(lineSame.members, ['[차장]가', '[부장]나', '[대표이사]라']), false);
  const s = lineEnv(); assert.equal(await s.go(() => false), '중단'); assert.equal(s.el.clicks, 0);
});
function askEnv(lines) {
  const c = {currentKey: 'me', getUserKey: () => 'me', S: {}, GW: {approvalLines: async () => { if (lines instanceof Error) throw lines; return lines; }}, R: {approverStatus}, wait: ms => new Promise(r => setTimeout(r, Math.min(ms, 5))), today: () => '2026-12-25', Date};
  vm.createContext(c); vm.runInContext(read('wc/drafting/approval-line.js') + ';this.askDraftLine = askDraftLine;', c); return c;
}
test('결재라인 고르기: 하나뿐이면 묻지 않고, 목록을 읽지 못하면 예전처럼 기본을 쓴다', async () => {
  const one = plain(await askEnv([{name: '기본', members: line4.members}]).askDraftLine('t')); assert.equal(one.name, '기본'); assert.equal(one.members.length, 3);
  for (const bad of [new Error('x'), [], [{name: '기본', members: null}]]) assert.deepEqual(plain(await askEnv(bad).askDraftLine('t')), {name: '기본', members: null, note: ''});
  assert.match(one.note, /확인 불가/, '하나뿐이어도 확인하지 못한 결재자를 알린다');
  assert.equal(await askEnv([{name: '기본', members: line4.members}]).askDraftLine('t', () => false), null, '기다리는 동안 그만두면 고른 것으로 치지 않는다');
});
test('기안 자동 입력: 고른 라인을 넘기고, 취소하면 아무것도 넣지 않는다', () => {
  const src = read('wc/drafting/draft-engine.js');
  assert.match(src, /applyMyApprovalLine\(f, guard, line\)/);
  const fill = src.slice(src.indexOf('async function fillDraft')); assert.ok(fill.indexOf('await askDraftLine(spec.title, still)') < fill.indexOf('await preflight(f, spec)'), '묻는 동안 적은 글도 덮어쓰기 확인을 거친다');
  const ex = read('wc/budget/expense-entry.js'), run = ex.slice(ex.indexOf('async function expAutoRun')); assert.ok(run.indexOf('e.running = true') < run.indexOf('await askDraftLine') && run.indexOf('await askDraftLine') < run.indexOf('openUrl(url'), '두 번 눌러도 한 번만, 고르기 전에는 결의서 화면을 열지 않는다');
  assert.match(run, /firstElementChild === box && same\(\)/, '기다리는 동안 [뒤로]를 눌러도 멈춘다'); assert.match(run, /exq_pick[^\n]*disabled = true/, '확인하는 동안 복사할 결의서를 바꾸지 못한다');
  assert.match(src, /if \(line === null\) return \[\{name: '사전점검'/);
});
test('휴가·출장을 모를 때는 이유를 함께 말하고, 다른 부서라고 단정하지 않는다', () => {
  const app = {empCd: '2', korNm: '나부장', atItemNm: '연차', startDt: '20261201', endDt: '20261201'}, text = (members, o) => approverStatus(members, {me: '1', today: '20261225', ...o}).map(x => x.state + ':' + x.text), boss = {id: '4', name: '라대표', duty: '대표이사', position: '', role: '결재'};
  assert.deepEqual(text([boss], {apps: [app], idx: appInfoIndex([app])}), ['unknown:우리 부서 근태 신청 자료에 없는 분(다른 부서 등)이라 휴가·출장 확인 불가']);
  assert.deepEqual(text([boss], {}), ['unknown:받은 근태 신청 자료가 없어 휴가·출장 확인 불가']); assert.deepEqual(text([boss], {apps: [], idx: {}}), ['unknown:받은 근태 신청 자료가 없어 휴가·출장 확인 불가']);
  assert.deepEqual(text([{...boss, id: ''}], {apps: [app], idx: appInfoIndex([app])}), ['unknown:사번을 읽지 못해 휴가·출장 확인 불가']);
});
