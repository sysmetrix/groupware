import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as home from '../src/live/home-model.mjs';
import * as todo from '../src/live/todo-plan.mjs';
import {approvalDisplayStatus, approvalStatus, approvalStatusSummary, AP_STATUS_KINDS, AP_STATUS_NAME} from '../src/live/briefing.mjs';
import {handlerSource} from './lib/handlers.mjs';
import {segBar} from './lib/ui.mjs';

const source = ['home/today', 'work/approval-mail', 'home/home-view', 'home/home-rail-view', 'todo/todo-views', 'todo/river'].map(name =>
  readFileSync(new URL('../src/live/wc/' + name + '.js', import.meta.url), 'utf8')).join('\n');
const todoSrc = readFileSync(new URL('../src/live/wc/todo/todo.js', import.meta.url), 'utf8');
const day = '2026-11-24';
const action = (key, state = 'todo', extra = {}) => ({key, state, title: key, area: '결재', ...extra});
const mail = (uid, box = 'INBOX') => ({uid, box, subject: uid, date: day, seen: false});
const doc = docId => ({docId, title: '문서 "가"', docNo: 'DOC-' + docId, date: day});
function setup() {
  const lists = Object.fromEntries(['pending', 'deptWaiting', 'distWaiting', 'sendWaiting', 'viewing', 'submitted'].map(k => [k, {docs: []}]));
  const S = {
    a: {actions: [], approval: {lists, counts: []}, mail: {}, failed: []},
    raw: {data: {mail: {inbox: {records: []}, otherUnseen: []}}},
    settings: {}, filter: {level: 'all', area: 'all', q: ''}, apTab: 'pending', apMore: {}, apBusy: {},
    mailSearch: {}, mailFilter: 'all', multi: new Set(), newKeys: new Set(), plan: {},
  };
  const TD = {complete: true, list: [], q: '', imp: 'all', sort: 'smart', doneSpan: 'all'};
  const visibleActions = () => S.a.actions;
  const isMine = x => x.scope !== 'ref';
  const STATE_NAME = {wait: '기다리는 중', todo: '할 일', urgent: '급함', check: '확인', confirm: '끝났는지 확인'};
  const c = {
    todoRow: (t, o) => '<div data-pick="' + !!(o && o.pick) + '">' + t.title + '</div>',
    S, TD, visibleActions, isMine, stateOf: x => x.state, queue: visibleActions,
    mineVisible: () => visibleActions().filter(x => isMine(x) && x.state !== 'wait'),
    STATE_NAME, STATE_GROUP: {...STATE_NAME, overdue: STATE_NAME.urgent},
    R: {...home, ...todo, approvalDisplayStatus, approvalStatus, approvalStatusSummary, AP_STATUS_KINDS, AP_STATUS_NAME, kstNow: () => ({date: day}), isNoiseMail: x => x.subject.includes('광고')},
    GW: {links: {compose: () => ''}}, ic: () => '', segBar, esc: x => String(x ?? '').replaceAll('"', '&quot;'),
    today: () => day, isHidden: () => false, isCompleted: () => false, isSnoozed: () => false, todoMd: String,
    todoNavDue: () => todo.tdWrapUp(TD.list, new Date(day+'T03:00:00Z')).filter(t => !t.readonly),
    $: () => null, dateField: (id, v) => '<i data-date="' + id + '">' + v + '</i>', pgh: (title, sub, tools) => '<h1>' + title + '</h1>' + (sub || '') + (tools || ''),
  };
  vm.runInNewContext(source + '\nthis.view = {vToday, todayQueue, queueRows, batchBar, homeData, homeTopHtml, vApproval, vMail, todoTimelineHtml, apSearch, apFToggle, apFSeg, apFGo, apFReset, apConds};', c);
  return {...c.view, S, TD, lists, ctx: c};
}

test('Home separates personal deadlines from the groupware process/check count', () => {
  const c = setup();
  c.S.a.actions = [action('결재 문서', 'urgent', {base: 'pending', headline: '결재하기'}), ...Array.from({length: 13}, (_, i) => action('그룹웨어 ' + i)), action('대기 중', 'wait'), action('참고 문서', 'info', {scope: 'ref'})];
  c.TD.list = [
    {id: '1', title: '오늘 첫째', due: day}, {id: '2', title: '오늘 둘째', due: day},
    {id: '3', title: '다음 주', due: '2026-11-30'}, {id: '4', title: '언젠가', due: ''},
  ];
  const html = c.homeTopHtml(c.homeData());
  // v1.23: 건수는 '오늘 현황'의 할 일 줄에 출처별로 따로 쓴다(한 숫자로 합치지 않음). 먼저 할 일은 그룹웨어 급함이 개인 오늘 마감보다 먼저다.
  assert.match(html, /그룹웨어 처리·확인 14건\(바로 처리 1\) · 기다리는 중 1건 · 개인 오늘 마감 2건/);
  assert.doesNotMatch(html, /기한 지남 0건/, 'v1.81.2: 전체를 확인한 0건은 쓰지 않는다');
  assert.match(html, /먼저 할 일 · 그룹웨어/);
  assert.doesNotMatch(html, /처리·확인 14건 보기/, '홈에서 같은 숫자는 한 번만');
  assert.match(html, /내 결재가 대기 중입니다 · 확인된 기한 없음<br>다음: 결재하기/);
  assert.match(c.vToday(), /<h1>할 일<\/h1>그룹웨어 처리·확인 14건/);
  c.S.todoSrc = 'gw';
  assert.match(c.vToday(), /그룹웨어 처리·확인 14건.*개인 ToDo 제외/);
  c.S.todoSrc = 'all';
  c.TD.list[0].due = '2026-11-23';
  assert.match(c.homeTopHtml(c.homeData()), /개인 오늘 마감 1건 · 개인 기한 지남 1건/);
  c.S.filter.level = 'wait';
  assert.equal(c.todayQueue().map(x => x.key).join(','), '대기 중');
});

test('partial groupware and personal lists do not imply definitive empty results', () => {
  const c = setup();
  c.S.raw.data.mail.partial = true;
  c.TD.complete = false;
  assert.match(c.vToday(), /확인된 그룹웨어 처리·확인 0건/);
  assert.match(c.queueRows(), /전체 목록을 확인할 수 없습니다/);
  assert.match(c.homeTopHtml(c.homeData()), /개인 확인된 오늘 마감 0건 · 기한 지남 0건 · 전체 목록 확인 불가/);
  assert.match(c.todoTimelineHtml(), /전체 목록을 확인할 수 없습니다/);
  c.TD.list = null; c.TD.err = 'ToDo 조회 실패';
  assert.match(c.homeTopHtml(c.homeData()), /개인 할 일을 읽지 못했습니다/);
});

test('할 일 목록은 출처와 마감을 구분하고 필터 밖 선택을 일괄 처리하지 않는다', () => {
  const c = setup();
  c.S.a.actions = [action('긴급 문서', 'urgent', {type: 'doc'}), action('일반 문서', 'todo', {type: 'doc'})];
  c.TD.list = [{title:'지난 건', due:'2026-11-23'}, {title:'오늘 건', due:day}, {title:'날짜 없는 건'}, {title:'끝낸 건', due:day, done:true}];
  c.S.multi.add('일반 문서'); c.S.multi.add('긴급 문서'); c.S.filter.level = 'urgent';
  const html = c.vToday();
  assert.match(html, /그룹웨어 · 급함[\s\S]*개인 · 기한 지남[\s\S]*지난 건[\s\S]*개인 · 오늘 마감[\s\S]*오늘 건/);
  assert.doesNotMatch(html, /날짜 없는 건|끝낸 건|일반 문서/);
  assert.match(html, /1건 선택됨/); assert.deepEqual([...c.S.multi], ['긴급 문서']);
  assert.match(html, /검색·필터 초기화/); assert.match(html, /그룹웨어 하나씩 처리/);
  c.S.a.actions = []; c.TD.list = null; c.TD.err = '통신 오류';
  assert.match(c.queueRows(), /개인 ToDo를 읽지 못해/);
  assert.doesNotMatch(c.queueRows(), /조회된 할 일이 없습니다|그룹웨어 하나씩 처리/);
});

test('선택 막대는 그룹웨어·개인 선택을 나눠 보여 주고, 화면에서 사라진 선택은 뺀다', () => {
  const c = setup();
  c.S.a.actions = [action('긴급 문서', 'urgent', {type: 'doc'})];
  c.TD.list = [{id:'1', title:'지난 건', due:'2026-11-23'}, {id:'2', title:'다음 달', due:'2026-12-30'}];
  const html = c.queueRows();
  assert.equal((html.match(/data-pick="true"/g) || []).length, 2, '개인 줄은 모두 선택할 수 있다');
  c.S.multi = new Set(['긴급 문서', 'td:1']);
  let bar = c.batchBar();
  assert.match(bar, /2건 선택됨 \(그룹웨어 1 · 개인 1\)/); assert.match(bar, /data-act="batchTdDone"/); assert.match(bar, /data-act="batchTdLater"/); assert.match(bar, /선택한 그룹웨어 업무에만 적용/);
  c.S.multi = new Set(['td:1']); bar = c.batchBar();
  assert.doesNotMatch(bar, /batchFocus|batchSnooze|batchCsv/); assert.match(bar, /1건 선택됨/);
  c.S.multi = new Set(['td:1', 'td:999', '없는 업무']); c.batchBar();
  assert.deepEqual([...c.S.multi], ['td:1'], '목록에 없는 선택은 일괄 처리 대상에서 뺀다');
  c.S.filter.level = 'urgent'; c.S.multi = new Set(['td:2']); assert.equal(c.batchBar(), '', '긴급 거르기에서 안 보이는 개인 선택은 뺀다');
});

test('approval keeps workflow/history routing keys and gives open buttons document names', () => {
  const c = setup();
  c.lists.submitted.docs = [doc('1'), doc('2')];
  assert.match(c.vApproval(), /aria-label="처리 대기".+aria-label="상신·열람 내역"/, '처리할 문서함이 먼저');
  assert.match(c.vApproval(), /data-v="submitted">내 상신문서.+data-v="viewing">열람문서.+data-v="departmentDocs">부서문서함<span class="c">\?<\/span>/s, '부서문서함은 열람문서의 오른쪽(읽지 못하면 건수 ?)');
  c.lists.departmentDocs = {docs: [doc('7')], total: 57};
  assert.match(c.vApproval(), /data-v="departmentDocs">부서문서함<span class="c">57<\/span>/);
  c.S.apTab = 'departmentDocs'; c.S.apTabPinned = true;
  const dd = c.vApproval();
  assert.match(dd, /data-kind="departmentDocs" data-id="7"/); assert.match(dd, /<button class="btn sm " data-act="apOpen" data-kind="departmentDocs"/, '부서문서함은 열기 단추를 강조하지 않는다');
  delete c.lists.departmentDocs; c.S.apTab = 'submitted'; c.S.apTabPinned = false;
  assert.equal(c.S.apTab, 'submitted'); // 처리할 문서가 하나도 없다고 확인되면 내 상신문서로 연다(v1.50)
  // v1.126: 내 접수 대기가 있을 때만 그 탭을 강조(다른 탭은 강조하지 않고, 0건이면 강조 없음)
  assert.doesNotMatch(c.vApproval(), /class="[^"]*\bhot\b/);
  c.lists.myReceipt = {docs: [doc('9')], total: 1};
  const hotHtml = c.vApproval();
  assert.match(hotHtml, /class="hot" data-act="apTab" data-v="myReceipt" title="내 접수 대기 1건"/);
  assert.equal((hotHtml.match(/class="[^"]*\bhot\b/g) || []).length, 1);
  delete c.lists.myReceipt;
  c.S.apTab = 'pending';
  c.lists.deptWaiting.error = true;
  assert.match(c.vApproval(), /다른 처리 목록 중 일부를 확인할 수 없습니다/);
  assert.equal(c.S.apTab, 'pending'); // 못 읽은 목록이 있으면 대기 탭에 남는다
  c.S.apTab = 'submitted'; c.S.apTabPinned = true;
  const html = c.vApproval();
  assert.match(html, /<th>작성일<\/th>/);
  assert.doesNotMatch(html, /받은 날|data-act="focusList"/);
  for (const id of ['1', '2']) assert.ok(html.includes('data-kind="submitted" data-id="' + id + '" aria-label="열기: 문서 &quot;가&quot; · DOC-' + id + '"'));
  c.S.apTab = 'deptWaiting';
  assert.match(c.vApproval(), /결재 목록을 읽지 못했습니다/);
});

test('approval v1.134: sticky head, auto-continue sentinel, compact menu chips', () => {
  const c = setup();
  c.S.apTab = 'submitted'; c.S.apTabPinned = true;
  c.lists.submitted = {docs: [doc('1'), doc('2')], total: 5};
  c.S.a.approval.counts = [{name: '임시보관문서', count: 2}, {name: '반려/회수문서', count: 0}, {name: '상신문서', count: 9}, {name: '완료문서', count: 4}, {name: '11009999', count: 3}];
  let html = c.vApproval();
  assert.match(html, /<div class="ap-head"><div class="bar">.+<\/div>\s*<div class="ap-sum"><span class="ap-mc"/s, '탭 묶음과 메뉴 칩이 고정 머리 안에 있다');
  assert.match(html, /임시보관 <b>2<\/b>.+완료 <b>4<\/b>/s);
  assert.doesNotMatch(html, /반려\/회수 <b>|상신 <b>9|11009999|<details/, '0건·이미 탭에 있는 메뉴·알 수 없는 메뉴는 빼고, 옳 건수 표는 없애다');
  assert.match(html, /id="apMoreEnd" data-auto="1"[^>]*>.*2\/5건/s, '더 있으면 자동 이어불러오기 끝점');
  assert.doesNotMatch(html, /data-act="apMore"/);
  c.S.apFail = {submitted: true};
  html = c.vApproval();
  assert.doesNotMatch(html, /data-auto="1"/, '실패한 탭은 자동으로 다시 걸지 않는다');
  assert.match(html, /data-act="apMore">다시 불러오기 \(2\/5\)/);
  c.lists.submitted.docs = [{...doc('1'), status: ''}];
  assert.doesNotMatch(c.vApproval(), /<span class="ap-chip ap-c-wait"><\/span>/, '상태 글자가 없으면 빈 칩을 그리지 않는다');
  c.lists.submitted.docs = [doc('1'), doc('2')];
  c.S.apFail = {}; c.lists.submitted.total = 2;
  assert.doesNotMatch(c.vApproval(), /apMoreEnd/, '다 불러왔으면 끝점도 없다');
});

test('총건수를 모르는 결재 목록도 다시 읽기에 실패하면 재시도할 수 있다', () => {
  const c = setup();
  c.S.apTab = 'submitted'; c.S.apTabPinned = true;
  c.lists.submitted = {docs: [doc('1')], total: null};
  c.S.apFail = {submitted: true};
  assert.match(c.vApproval(), /data-act="apMore">다시 불러오기<\/button>/);
});

test('결재 상세는 새 기본 목록을 먼저 찾고 검색 결과는 그다음에 찾는다', () => {
  const c = setup();
  const fresh = {...doc('1'), unread: false};
  const stale = {...doc('1'), unread: true};
  const searchOnly = doc('2');
  c.lists.submitted = {docs: [fresh]};
  c.S.apQ = {submitted: '문서'};
  c.S.apSrch = {submitted: {docs: [stale, searchOnly]}};
  const detail = readFileSync(new URL('../src/live/wc/work/detail-pane.js', import.meta.url), 'utf8');
  const findDoc = vm.runInContext(detail + '\nfindDoc', c.ctx);
  assert.equal(findDoc('submitted', '1'), fresh);
  assert.equal(findDoc('submitted', '2'), searchOnly);
});

test('approval v1.137: department box looks like my submitted list, and has search', async () => {
  const c = setup();
  c.S.apTab = 'departmentDocs'; c.S.apTabPinned = true; c.S.apPages = {}; c.S.apEpoch = 0; c.S.apFail = {};
  const prod = id => ({docId: id, title: '생산 ' + id, docNo: '전략-' + id, date: day, drafter: '표다미', drafterDept: '전략경영실', sender: '', status: '결재완료(홍길동)', statusCode: '008', flag: '생산문서'});
  const recv = id => ({...prod(id), title: '접수 ' + id, sender: '부천시장/청년청소년과', status: '접수완료(표민재)', flag: '접수문서'});
  c.lists.departmentDocs = {docs: [prod('1'), recv('2')], total: 50, label: '부서문서함', url: ''};
  let html = c.vApproval();
  assert.doesNotMatch(html, /- ·|>-</, "'-' 값이 화면에 나오지 않는다");
  assert.match(html, /표다미 · 전략경영실/, '생산문서는 기안자·부서');
  assert.match(html, /부천시장\/청년청소년과 → 표다미/, '접수문서는 보낸 곳 → 담당');
  assert.match(html, /ap-chip ap-c-done.*결재완료/s);
  assert.match(html, /aria-label="문서 구분으로 거르기".+생산문서<span class="c">1<\/span>.+접수문서<span class="c">1<\/span>/s, '생산·접수 막대와 거르기');
  assert.match(html, /<th>작성일<\/th>/); assert.match(html, /id="apQuery"[^>]*placeholder="키워드로 찾기/); assert.match(html, /data-act="apFToggle"[^>]*aria-expanded="false"/);
  c.S.apStatus = {departmentDocs: 'recv'};
  html = c.vApproval(); assert.match(html, /접수 2/); assert.doesNotMatch(html, /생산 1<\/div>/);
  c.S.apStatus = {};
  // 서버 검색(부서문서함): 전체에서 물어본다
  const calls = [];
  Object.assign(c.ctx, {currentKey: 'u', renderMain() {}, toast() {}});
  c.ctx.GW.approvalPage = async (kind, page, opt) => { calls.push([kind, page, opt]); return {docs: [prod('9')], total: 1}; };
  await c.apSearch('건강검진');
  assert.equal(JSON.stringify(calls[0]), JSON.stringify(['departmentDocs', 1, {query: '건강검진', filters: {}, from: '', to: '', days: 1095}]));
  html = c.vApproval(); assert.match(html, /키워드 “건강검진” · 그룹웨어 부서문서함 전체에서.*<b>1건<\/b>/s); assert.match(html, /생산 9/); assert.doesNotMatch(html, /생산 1</);
  assert.match(html, /data-act="apFReset">검색 지우기/);
  await c.apSearch(''); html = c.vApproval(); assert.match(html, /생산 1/); assert.doesNotMatch(html, /apFReset/);
  // 다른 탭은 불러온 문서 안에서 거른다(서버 호출 없음)
  c.S.apTab = 'viewing'; c.lists.viewing = {docs: [{...doc('1'), title: '휴가 신청'}, {...doc('2'), title: '출장 보고'}], total: 2};
  calls.length = 0; await c.apSearch('출장');
  html = c.vApproval(); assert.match(html, /출장 보고/); assert.doesNotMatch(html, /휴가 신청/); assert.equal(calls.length, 0);
  await c.apSearch('없는말'); assert.match(c.vApproval(), /검색 결과가 없습니다/);
});

test('결재 목록과 상세는 진행 중이면 다음 차례를, 완료·반려면 처리한 사람을 보인다', () => {
  const c = setup();
  c.S.apTab = 'submitted';
  const detail = readFileSync(new URL('../src/live/wc/work/detail-pane.js', import.meta.url), 'utf8');
  const docPane = vm.runInNewContext(detail.slice(detail.indexOf('  function docPane('), detail.indexOf('  function actsFor(')) + '\ndocPane', {
    ...c.ctx, actsFor: () => '', relatedQ: () => '', extractHtml: () => '',
  });
  for (const [status, approver, chipWho, detailText] of [
    ['결재중(앞사람)', '뒷사람', '뒷사람 차례', '결재중 · 뒷사람 차례'],
    ['결재중(앞사람)', '', '', '결재중'],
    ['결재완료(처리자)', '뒷사람', '처리자', '결재완료(처리자)'],
    ['반려(처리자)', '뒷사람', '처리자', '반려(처리자)'],
  ]) {
    const d = {...doc('1'), status, approver};
    c.lists.submitted.docs = [d];
    const html = c.vApproval();
    assert.equal(html.match(/class="ap-who muted">([^<]*)/)?.[1] || '', chipWho);
    assert.ok(docPane(d, 'submitted').body.includes('<b>상태</b><span>' + detailText + '</span>'));
  }
});

test('approval v1.139: detail search panel for submitted/department docs', async () => {
  const c = setup();
  Object.assign(c.ctx, {currentKey: 'u', renderMain() {}, toast() {}});
  c.S.apTab = 'submitted'; c.S.apTabPinned = true; c.S.apPages = {}; c.S.apEpoch = 0; c.S.apFail = {}; c.S.apQ = {}; c.S.apF = {}; c.S.apFD = {}; c.S.apSrch = {};
  c.lists.submitted = {docs: [{...doc('1'), status: '결재중(팀장)'}], total: 1, label: '내 상신문서', url: ''};
  let html = c.vApproval();
  assert.match(html, /data-act="apFToggle"[^>]*aria-expanded="false"/); assert.doesNotMatch(html, /id="apFPanel"/);
  const calls = [];
  c.ctx.GW.approvalPage = async (kind, page, opt) => { calls.push([kind, page, opt]); return {docs: [{...doc('7'), title: '지급 결의', status: '결재완료(팀장)'}], total: 26, from: '20260101', to: '20261211'}; };
  // 열기: 상세검색 칸이 보이고 탭에 맞는 칸만 있다
  c.apFToggle(); html = c.vApproval();
  assert.match(html, /id="apFPanel"/); assert.match(html, /id="apf_title"/); assert.match(html, /id="apf_sender"/); assert.doesNotMatch(html, /id="apf_drafter"/, '상신문서에는 기안자 칸이 없다');
  assert.match(html, /data-date="apfFrom"/); assert.match(html, /aria-label="결재상태".+결재중.+결재보류.+결재완료.+삭제/s); assert.match(html, /모든문서.+생산문서.+접수문서/s);
  // 결재상태 고르기는 서버를 부르지 않고 초안만 바꾼다
  c.apFSeg('status', 'done'); assert.equal(calls.length, 0); assert.match(c.vApproval(), /aria-checked="true" class="on" data-act="apFSeg" data-k="status" data-v="done"/);
  c.S.apFD.submitted.title = '결의'; c.S.apFD.submitted.from = '2026-01-01';
  await c.apFGo();
  assert.equal(calls.length, 1);
  assert.equal(JSON.stringify(calls[0]), JSON.stringify(['submitted', 1, {query: '', filters: {title: '결의', status: 'done'}, from: '2026-01-01', to: '', days: 1095}]));
  assert.equal(c.S.apFOpen, false, '조회하면 칸은 접히고 조건 요약이 나온다');
  html = c.vApproval();
  assert.match(html, /기간 2026-01-01 ~ \d{4}-\d{2}-\d{2} · 제목 “결의” · 결재완료 · 그룹웨어 상신문서 전체에서.*<b>26건<\/b>/s);
  assert.match(html, /지급 결의/); assert.doesNotMatch(html, /문서 &quot;가&quot;/); assert.match(html, /조건 바꾸기/); assert.match(html, /<span class="c">3<\/span>/, '조건 개수 표시(기간·제목·상태)');
  // 같은 조건을 다시 돌리면 5분 안에는 서버를 다시 부르지 않는다
  await c.apSearch(''); await c.apFGo(); assert.equal(calls.length, 1, '캐시');
  // 이어불러오기도 같은 조건을 쓴다
  c.ctx.loadApprovalMore && await c.ctx.loadApprovalMore();
  // 초기화
  await c.apFReset(); html = c.vApproval(); assert.doesNotMatch(html, /그룹웨어 상신문서 전체에서/); assert.match(html, /문서 &quot;가&quot;/);
  // 기간이 거꾸로면 막는다
  c.apFToggle(); c.S.apFD.submitted.from = '2026-05-01'; c.S.apFD.submitted.to = '2026-02-01'; calls.length = 0;
  const toasts = []; c.ctx.toast = m => toasts.push(m);
  await c.apFGo(); assert.equal(calls.length, 0); assert.match(toasts[0] || '', /시작일이 끝날보다 뒤/);
});

test('recent Mail scope and one-step ad filtering preserve partial results', () => {
  const c = setup(), m = c.S.raw.data.mail;
  m.inbox.records = [mail('업무'), mail('광고 A')];
  m.otherUnseen = [mail('광고 B', 'OTHER')];
  assert.match(c.vMail(), /최근 조회 범위: 받은메일함의 최근 메일 2통과/);
  assert.match(c.vMail(), /data-v="ads">광고·소식만/);
  assert.match(c.vMail(), /<details class="mail-ads">/);
  c.S.mailFilter = 'ads';
  assert.match(c.vMail(), /data-uid="광고 A"/);
  assert.match(c.vMail(), /data-uid="광고 B"/);
  assert.doesNotMatch(c.vMail(), /data-uid="업무"|<details class="mail-ads"/);
  m.partial = true;
  assert.match(c.vMail(), /메일함 일부를 확인할 수 없습니다/);
  assert.match(c.vMail(), /data-uid="광고 A"/);
  m.inbox.records.length = 0; m.otherUnseen.length = 0;
  assert.doesNotMatch(c.vMail(), /메일이 없습니다/);
});

test('메일 화면 첫 필터: 안 읽은 메일이 있으면 안 읽음, 없으면 전체, 고른 뒤에는 바뀌지 않는다', () => {
  const read = mail('읽음 A'); read.seen = true;
  // 1) 안 읽은 메일이 있다 → 안 읽음
  let c = setup(), m = c.S.raw.data.mail;
  m.inbox.records = [mail('새 메일'), read]; c.S.mailFilter = 'unread'; c.S.mailFilterAuto = true;
  let html = c.vMail(); assert.equal(c.S.mailFilter, 'unread'); assert.equal(c.S.mailFilterAuto, false);
  assert.match(html, /data-uid="새 메일"/); assert.doesNotMatch(html, /data-uid="읽음 A"/);
  // 2) 안 읽은 메일이 없다 → 최근 전체
  c = setup(); m = c.S.raw.data.mail; m.inbox.records = [read, {...read, uid: '읽음 B', seen: true}]; c.S.mailFilter = 'unread'; c.S.mailFilterAuto = true;
  html = c.vMail(); assert.equal(c.S.mailFilter, 'all'); assert.match(html, /data-uid="읽음 A"/); assert.match(html, /data-uid="읽음 B"/);
  // 3) 한 번 정해지면 그 뒤 새 메일이 와도 고정(보는 중 목록이 갑자기 바뀌지 않음)
  m.inbox.records.push(mail('늦게 온 새 메일')); html = c.vMail(); assert.equal(c.S.mailFilter, 'all');
  // 4) 사용자가 칩을 직접 고르면 자동 정하기는 꺼진다
  c = setup(); c.S.raw.data.mail.inbox.records = [read]; c.S.mailFilter = 'unread'; c.S.mailFilterAuto = false; c.vMail(); assert.equal(c.S.mailFilter, 'unread', '자동 표시가 없으면 고른 값을 존중');
  // 5) 자료가 아직 없으면(읽는 중) 정하지 않고 기다린다
  c = setup(); c.S.raw = null; c.S.mailFilter = 'unread'; c.S.mailFilterAuto = true; try { c.vMail(); } catch {} assert.equal(c.S.mailFilterAuto, true);
});

test('메일 화면 진입 경로(왼쪽 메뉴·홈 칸·시작 화면)와 칩 선택이 자동 정하기를 켜고 끈다', () => {
  const rd = f => readFileSync(new URL('../src/live/wc/' + f, import.meta.url), 'utf8');
  assert.match(rd('work/approval-mail.js'), /S\.mailFilter = 'unread'; S\.mailFilterAuto = true;/);
  assert.match(rd('core/lifecycle.js'), /S\.mailFilter = 'unread'; S\.mailFilterAuto = true;/);
  assert.match(handlerSource(), /(?:case 'mailFilter':|HOME_ACTS\.mailFilter = (?:HOME_ACTS\.\w+ = )*(?:async )?(?:\([^)]*\)|\w+) => \{?) S\.mailFilter = v; S\.mailFilterAuto = false;/);
});

test('개인 ToDo 줄: 선택 상자는 요청할 때만, 내일로 버튼은 내 할 일 중 기한이 오늘이거나 지난 것에만', () => {
  const ctx = {R: {tdState: () => 'todo', tdRepeatLabel: String}, esc: x => String(x ?? ''), ic: () => '', TD: {sel: '', expanded: {}}, S: {multi: new Set(['td:a'])}, today: () => '2026-12-08',
    todoPeriod: () => '12/08', todoDdayText: () => '오늘', todoProg: () => '', todoImpBadge: () => '', won: String, todoChecklistItem: () => ''};
  vm.createContext(ctx);
  vm.runInContext(todoSrc.match(/  const todoCanLater = [^\n]+\n  const todoLaterPatch = [^\n]+\n/)[0] + todoSrc.match(/  function todoRow\(t, opts = \{\}\) \{[\s\S]*?\n  \}\n/)[0] + 'this.row = todoRow;', ctx);
  const t = {id: 'a', title: '가', due: '2026-12-08', canProgress: true, done: false, meta: {}, checklist: []};
  assert.doesNotMatch(ctx.row(t), /data-act="multi"/);
  assert.match(ctx.row(t, {pick: true}), /data-act="multi" data-k="td:a" checked/);
  assert.match(ctx.row(t, {pick: true}), /<label class="task-pick"><input[^>]*aria-label="선택: 가 \(여러 건 처리용\)"><\/label>/);
  assert.match(ctx.row(t), /data-act="tdToggle"[^>]*aria-label="완료 처리: 가">(?:<svg[\s\S]*?<\/svg>)?완료<\/button>/);
  assert.match(ctx.row({...t, done: true}), /data-act="tdToggle"[^>]*>완료 취소<\/button>/);
  assert.doesNotMatch(ctx.row({...t, canProgress: false}), /data-act="tdToggle"/);
  assert.match(ctx.row({...t, canProgress: false}), /미완료 · 변경 불가/);
  assert.match(ctx.row(t), /data-act="tdLater"[^>]*aria-label="기한을 내일로: [^"]*"[^>]*>(?:<svg[\s\S]*?<\/svg>)?내일로<\/button>/);
  assert.match(ctx.row({...t, due: '2026-12-07'}), /data-act="tdLater"/);
  for (const x of [{due: '2026-12-09'}, {due: ''}, {readonly: true}, {done: true}]) assert.doesNotMatch(ctx.row({...t, ...x}), /data-act="tdLater"/, JSON.stringify(x));
});

test('할 일 화면: 같은 기한이면 중요한 일이 먼저, 한 줄 추가는 전체 보기에서만, 조건이 있으면 건수를 보여 주고, 전체·그룹웨어 선택은 처음 한 번만 복원한다', () => {
  const c = setup();
  c.TD.list = [{id: '1', title: '일반건', due: day, imp: '0'}, {id: '2', title: '긴급건', due: day, imp: '3'}, {id: '3', title: '즉시건', due: day, imp: '1'}, {id: '4', title: '중요건', due: day, imp: '2'}];
  assert.doesNotMatch(c.vToday(), /id="tdQuick"/, '그룹웨어에 연결되지 않으면 한 줄 추가를 보이지 않는다');
  c.ctx.todoGwOk = () => true;
  const html = c.queueRows(), at = t => html.indexOf('>' + t + '<');
  assert.ok(at('즉시건') < at('긴급건') && at('긴급건') < at('중요건') && at('중요건') < at('일반건'), '즉시 > 긴급 > 중요 > 일반');
  const top = c.vToday();
  assert.match(top, /id="tdQuick"[^>]*placeholder="개인 할 일을 쓰고 Enter/); assert.match(top, /data-act="tdAdd"/); assert.match(top, /data-act="tdNew"[^>]*>자세히<\/button>/);
  assert.doesNotMatch(c.queueRows(), /조건에 맞는 \d+건/, '조건이 없으면 건수를 쓰지 않는다');
  c.S.filter.q = '긴급건'; assert.match(c.queueRows(), /조건에 맞는 1건/); c.S.filter.q = '';
  c.S.todoSrc = 'gw'; assert.doesNotMatch(c.vToday(), /id="tdQuick"/, '그룹웨어 보기에는 개인 할 일 추가칸이 없다');
  c.S.todoSrc = undefined; c.TD.src = 'gw'; assert.match(c.vToday(), /개인 ToDo 제외/); assert.equal(c.S.todoSrc, 'gw', '저장된 선택을 처음 한 번 복원');
  c.S.todoSrc = 'all'; c.TD.src = 'gw'; assert.doesNotMatch(c.vToday(), /개인 ToDo 제외/, '링크가 정한 값은 덮어쓰지 않는다');
});
