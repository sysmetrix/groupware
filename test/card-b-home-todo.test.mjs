import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as B from '../src/live/briefing.mjs';
import * as RM from '../src/live/route-model.mjs';
import * as MM from '../src/live/monitor-model.mjs';
import * as HM from '../src/live/home-model.mjs';
import {segBar} from './lib/ui.mjs';

const read = p => readFileSync(new URL(`../src/live/wc/${p}`, import.meta.url), 'utf8');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

function routeCtx({docs = [], total, more, docLine, submittedRange, docLines = {}, nowMs = Date.UTC(2026, 11, 27, 1, 30, 0)} = {}) {
  const saved = {docLines};
  const FixedDate = class extends Date {
    constructor(...a) { super(...(a.length ? a : [nowMs])); }
    static now() { return nowMs; }
  };
  const submitted = {docs, error: ''};
  if (total !== undefined) submitted.total = total;
  if (more !== undefined) submitted.more = more;
  const c = {
    currentKey: 'u1',
    S: {
      view: 'home', open: true,
      raw: {principal: {name: '홍길동'}, data: {schedule: {holidays: []}}},
      a: {approval: {lists: {submitted}}},
    },
    TD: {list: [], q: '', view: 'route', doneSpan: 'month'},
    GW: {docLine, submittedRange},
    R: {...B, ...RM, workHoursKrHolidays: () => []},
    HOME_ACTS: {},
    Date: FixedDate,
    store: {get: (k, d) => (k in saved ? saved[k] : d), set: (k, v) => { saved[k] = v; }},
    today: () => '2026-12-27',
    todoAddDays: (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10),
    todoMd: iso => iso.slice(5).replace('-', '/'),
    TODO_WD: '일월화수목금토',
    homeOff: () => false,
    esc, segBar,
    $: () => null,
    root: {querySelector: () => null, querySelectorAll: () => [], activeElement: null},
    htmlSet() {}, homeReplaceHtml() {}, logError() {},
    queueMicrotask: () => {},
    setTimeout, clearTimeout,
    CSS: {escape: s => s},
  };
  vm.createContext(c);
  vm.runInContext(
    read('todo/todo-route.js') + '\n' + read('todo/river.js') +
    '\nthis.api={TDR,RV,todoRouteHomeView,todoRouteHomeLoad,todoRouteEnsure,todoRouteHtml,homeLiveHtml,riverPan,riverItems};',
    c,
  );
  return {api: c.api, ctx: c, setNow(ms) { nowMs = ms; }};
}

const mkGoing = (id, title = `문서 ${id}`) => ({
  docId: String(id), title, form: '기안서', status: '결재중(김팀장)',
  date: '2026-12-26 09:00', end: '', url: `https://gw.example/doc/${id}`, approver: '박부장',
});
const mkLine = () => ({
  steps: [
    {name: '홍길동', duty: '주임', role: '기안', at: '2026-12-26 09:00', read: true, seq: 1, by: ''},
    {name: '박부장', duty: '부장', role: '결재', at: '', read: false, seq: 2, by: ''},
  ],
});

test('B1: 홈 내 문서 결재 중은 전체 건수를 세고 그림에 없는 수를 밝히며, 조회 중과 전체 실패를 구분한다', async () => {
  const docs = Array.from({length: 10}, (_, i) => mkGoing(i + 1));
  let lineCalls = 0;
  const {api} = routeCtx({
    docs,
    docLine: async () => { lineCalls++; return mkLine(); },
  });

  // 1) 처음 그릴 때(아직 읽기 전): 구역을 없애지 않고 전체 10건과 읽는 중 표시
  const before = api.homeLiveHtml();
  assert.match(before, /내 문서 결재 중 10건/);
  assert.match(before, /결재선을 조회 중/);
  assert.doesNotMatch(before, /결재선을 조회하지 못했습니다/);

  // 2) 조회는 앞 8건만, 결과는 전체 10건 + 그림에 없는 문서 2건
  await api.todoRouteHomeLoad(() => {});
  assert.equal(lineCalls, 8, '결재선 조회 수는 8건을 늘리지 않는다');
  const after = api.homeLiveHtml();
  assert.match(after, /내 문서 결재 중 10건/);
  assert.match(after, /그림에 없는 문서 2건/);

  // 3) 결재 중 문서가 있는데 결재선을 모두 못 읽었으면 구역을 유지하고 실패 안내
  const failRun = routeCtx({
    docs: [mkGoing(1), mkGoing(2)],
    docLine: async () => { throw new Error('offline'); },
  });
  await failRun.api.todoRouteHomeLoad(() => {});
  const failedHtml = failRun.api.homeLiveHtml();
  assert.match(failedHtml, /내 문서 결재 중 2건/);
  assert.match(failedHtml, /결재선을 조회하지 못했습니다/);
  assert.doesNotMatch(failedHtml, /결재선을 조회 중/);
});

test('B2: todo-route 재조회 실패 시 앞 자료를 유지하고 마지막 성공 KST 시각과 실패 안내를 보인다', async () => {
  let fail = false;
  const docs = [mkGoing(1, '첫 문서')];
  const {api, setNow} = routeCtx({
    docs,
    submittedRange: async () => {
      if (fail) throw new Error('network');
      return {docs};
    },
    docLine: async () => mkLine(),
    nowMs: Date.UTC(2026, 11, 27, 1, 15, 0), // KST 10:15
  });

  api.todoRouteEnsure(false);
  await new Promise(r => setTimeout(r, 10));
  assert.equal(api.TDR.err, '');

  // 11분 뒤 재조회 실패
  setNow(Date.UTC(2026, 11, 27, 1, 26, 0));
  fail = true;
  api.todoRouteEnsure(false);
  await new Promise(r => setTimeout(r, 10));
  assert.ok(api.TDR.err);
  const html = api.todoRouteHtml();
  assert.match(html, /새로 조회하지 못했습니다 · 10:15 기준/);
});

function homeCtx({resItems = [], timeline = [], away = [], nowIso = '2026-12-27T01:30:00Z'} = {}) {
  const FixedDate = class extends Date {
    constructor(...a) { super(...(a.length ? a : [nowIso])); }
    static now() { return Date.parse(nowIso); }
  };
  const S = {
    view: 'home', open: true, error: '', settings: {},
    raw: {
      principal: {name: '홍길동'},
      status: {schedule: {ok: true}, leave: {ok: true}},
      data: {
        schedule: {start: '20261201', end: '20261231', events: timeline, holidays: []},
        attendance: {today: null},
        leave: null,
        budget: {projects: []},
      },
    },
    a: {today: {isWorkday: true}, actions: [], summary: {}, approval: {lists: {}}, budget: {projects: [], elapsedPct: 0}},
    homeRes: {day: '20261227', busy: false, err: '', partial: false, items: resItems},
    team: {'202612': {busy: false, err: '', cal: {byDate: {'20261227': away}, depts: []}}},
  };
  const c = {
    currentKey: 'u1', S, Date: FixedDate,
    R: {...B, ...HM, teamHomeSummary: () => ({leave: away, trip: [], ot: [], swap: []}), workHoursKrHolidays: () => []},
    esc, ic: () => '', hhmm: () => '10:30', fmtDays: n => n + '일', today: () => '2026-12-27',
    mineVisible: () => [], visibleActions: () => [], isMine: () => true, stateOf: () => 'todo',
    mailSnapshot: () => ({unread: 0}), allowed: () => true, homeOff: () => false,
    workHours: () => ({start: '09:00', end: '18:00', startMin: 540, endMin: 1080, custom: false}),
    $: () => null, root: {activeElement: null, querySelectorAll: () => []},
    htmlSet() {}, logError() {}, renderMain() {}, go() {},
  };
  vm.createContext(c);
  vm.runInContext(
    read('home/home-view.js') + '\n' + read('home/home-rail-view.js') +
    '\nthis.api={homeData,homeDashHtml,homeRailHtml,homeRailFit};',
    c,
  );
  return c.api;
}

test('B3: 홈 오늘 자원 예약은 시작일<=오늘<=종료일로 거르고 다일 예약의 오늘 시각과 띠 위치를 맞춘다', () => {
  const api = homeCtx({
    resItems: [
      {start: '202612261500', end: '202612271200', label: '차량A (어제~오늘)'},
      {start: '202612271400', end: '202612281000', label: '차량B (오늘~내일)'},
      {start: '202612250900', end: '202612291800', label: '회의실C (다일)'},
      {start: '202612250900', end: '202612261800', label: '지난 예약'},
    ],
  });
  const d = api.homeData();
  assert.equal(d.resources.length, 3, '오늘에 걸친 3건만 포함');
  const a = d.resources.find(x => x.label.includes('차량A'));
  const b = d.resources.find(x => x.label.includes('차량B'));
  const c = d.resources.find(x => x.label.includes('회의실C'));
  assert.equal(a.from, '00:00'); assert.equal(a.to, '12:00');
  assert.equal(b.from, '14:00'); assert.equal(b.to, '24:00');
  assert.equal(c.from, '00:00'); assert.equal(c.to, '24:00');

  const dash = api.homeDashHtml(d);
  assert.match(dash, /어제부터 ~ 12:00/);
  assert.match(dash, /14:00 ~ 내일까지/);
  assert.match(dash, /12\/25부터 ~ 12\/29까지/);
  assert.doesNotMatch(dash, /지난 예약/);

  const rail = api.homeRailHtml(d);
  assert.match(rail, /style="left:0%;[^"]*"[^>]*data-v="r\.1"/, '어제 시작한 예약은 띠 왼쪽 끝(0%)에서 시작');
});

test('B4: 홈 하루 띠는 이름을 칸 왼쪽에 놓지 않고, 오른쪽 빈자리에 넘치면 숨기며, 지난 시간 덮개가 글자를 덮지 않는다', () => {
  const api = homeCtx({
    timeline: [
      {start: '202612272100', end: '202612272200', title: '늦은 회의 일정 이름', allDay: false},
    ],
    away: [{name: '김직원', dept: '전략실', label: '연차', time: '', kind: 'leave', mine: false}],
  });
  const d = api.homeData();
  const rail = api.homeRailHtml(d);
  assert.doesNotMatch(rail, /dr-cap-l/, '칸 왼쪽에 이름표를 놓지 않는다');
  assert.match(rail, /aria-label="[^"]*늦은 회의 일정 이름/, 'aria-label 유지');
  assert.match(rail, /title="[^"]*늦은 회의 일정 이름/, 'title 유지');

  // 지난 시간 덮개(#drPast)는 .dr-lanes 보다 앞에 놓여 글자 위를 덮지 않는다
  const pastIdx = rail.indexOf('id="drPast"');
  const lanesIdx = rail.indexOf('class="dr-lanes"');
  assert.ok(pastIdx > 0 && lanesIdx > 0 && pastIdx < lanesIdx, '#drPast 는 .dr-lanes 뒤에 깔려야 한다');

  // homeRailFit: 칸 안에도 안 들어가고 오른쪽 빈자리에도 넘치면 캡션을 숨긴다
  const cap = {dataset: {for: 'm.0'}, hidden: false, scrollWidth: 140, clientWidth: 80};
  const blk = {
    dataset: {v: 'm.0'}, clientWidth: 30,
    classList: {toggle() {}},
    querySelector: () => ({scrollWidth: 120}),
  };
  const fakeRail = {
    id: 'dayRail',
    querySelectorAll: sel => (sel === '.dr-cap' ? [cap] : [blk]),
  };
  api.homeRailFit(fakeRail);
  assert.equal(cap.hidden, true, '오른쪽 빈자리에 다 들어가지 않으면 생략');
});

test('B5: 시간 띠는 현재 폭과 이동량(--w, --pan, --lw)을 반영해 이름을 말줄임하고 남은 날·진행률을 항상 보인다', () => {
  const css = readFileSync(new URL('../src/live/wc.css', import.meta.url), 'utf8');
  assert.match(css, /\.wc \.rv-l\{[^}]*max-width:calc\(var\(--lw/, '.rv-l max-width 는 남은 가로 폭(--lw)을 반영한다');
  assert.match(css, /\.wc \.rv-l b\{[^}]*min-width:0/, '.rv-l b 는 말줄임되도록 min-width:0');
  assert.match(css, /\.wc \.rv-l small\{[^}]*flex-shrink:0/, '.rv-l small(남은 날·진행률)은 줄어들지 않는다');

  const rvSrc = read('todo/river.js');
  assert.match(rvSrc, /setProperty\('--w'/, 'riverDraw 에서 --w 설정');
  assert.match(rvSrc, /setProperty\('--pan'/, 'riverPan 에서 --pan 설정');
  assert.match(rvSrc, /setProperty\('--lw'/, 'riverPan 에서 --lw 설정');
});

test('B6: 할 일 화면은 긴급 업무 N건으로 표시하고, 업무 흐름은 즉시 처리에 개인 할 일이 섞이면 안내 줄에 밝힌다', () => {
  // 1) home/today.js: '즉시 처리 2건'
  const c = {
    S: {
      view: 'today', todoSrc: 'all', todayTab: 'mine',
      filter: {q: '', level: 'all', area: 'all', showHidden: false, onlyNew: false},
      a: {actions: []}, multi: new Set(), newKeys: new Set(), hidden: {}, plan: {},
    },
    TD: {list: [], err: '', busy: false},
    R: {...B, tdImpRank: () => 0},
    esc, ic: () => '', segBar, pgh: (t, s, a) => `<header>${t}|${s}|${a || ''}</header>`,
    today: () => '2026-12-27',
    mineVisible: () => [{key: 'd1', title: '긴급1', area: '결재', type: 'doc'}, {key: 'd2', title: '긴급2', area: '결재', type: 'doc'}],
    visibleActions: () => [], isMine: () => true,
    stateOf: () => 'urgent',
    isCompleted: () => false, isHidden: () => false, isSnoozed: () => false,
    groupwareTaskGaps: () => false,
    queue: () => [],
    todoGwOk: () => true, getPendingPlansList: () => [],
    todoRow: () => '',
    STATE_NAME: {urgent: '급함'}, STATE_GROUP: {urgent: '긴급 업무'}, BUCKET_NAME: {},
    $: () => null, root: {activeElement: null}, htmlSet() {}, renderNav() {}, renderHead() {},
  };
  vm.createContext(c);
  vm.runInContext(read('home/today.js') + '\nthis.html=vToday();', c);
  assert.match(c.html, /긴급 업무 2건/);
  assert.doesNotMatch(c.html, /즉시 처리 2건/);

  // 2) monitor-model.mjs + monitor/monitor.js
  const items = MM.monItems({
    today: '2026-12-27', me: '홍길동',
    actions: [{key: 'doc:1', type: 'doc', scope: 'mine', state: 'urgent', title: '결재1', ref: {docId: '1'}}],
    todos: [{id: 't1', title: '오늘 할 일', due: '2026-12-27', done: false, mine: true}],
  });
  const g = MM.monGraph(items);
  assert.equal(g.summary.now, 2);
  assert.equal(g.summary.nowTodo, 1);

  const mc = {
    currentKey: 'u1',
    S: {
      view: 'monitor', open: true, raw: {principal: {name: '홍길동', empSeq: '1'}, data: {schedule: {holidays: []}, mail: {inbox: {records: []}}}},
      a: {actions: [{key: 'doc:1', type: 'doc', scope: 'mine', state: 'urgent', title: '결재1', ref: {docId: '1'}}], unknown: {}, approval: {lists: {}}},
      hidden: {},
    },
    TD: {list: [{id: 't1', title: '오늘 할 일', due: '2026-12-27', done: false, mine: true}], who: 'u1', complete: true},
    GW: {}, R: {...B, ...MM, tdMemoLinks: () => [], tdMemoToLn: x => x},
    HOME_ACTS: {}, CHAT_TOOLS: new Map(), Date,
    store: {get: () => null, set() {}},
    today: () => '2026-12-27', esc, segBar, pgh: () => '',
    isCompleted: () => false, resurfaced: () => false, isSnoozed: () => false, isHidden: () => false,
    allowed: () => true, appsError: () => false, ymd8: s => s,
    chatRegisterTool() {}, $: () => null, root: {activeElement: null, querySelectorAll: () => []},
    document: {hidden: true}, location: {origin: 'https://gw.example'},
  };
  vm.createContext(mc);
  vm.runInContext(read('monitor/monitor.js') + '\nthis.parts=monParts();', mc);
  assert.match(mc.parts.lens, /즉시 처리에 개인 할 일 1건 포함/);
});

test('B7: 할 일 전체·개인의 출처→추가 줄 순서와 단추 문구를 맞추고, 560px 이하 더 보기 토글과 고른 값 표시를 둔다', () => {
  // 1) home/today.js (전체)
  const tc = {
    S: {
      view: 'today', todoSrc: 'all', todayTab: 'mine',
      filter: {q: '', level: 'all', area: 'all', showHidden: false, onlyNew: false},
      a: {actions: []}, multi: new Set(), newKeys: new Set(), hidden: {}, plan: {},
    },
    TD: {list: [], err: '', busy: false, addOpen: false},
    R: {...B, tdImpRank: () => 0},
    esc, ic: () => '', segBar, pgh: (t, s, a) => `<header>${t}|${s}|${a || ''}</header>`,
    today: () => '2026-12-27',
    mineVisible: () => [], visibleActions: () => [], isMine: () => true, stateOf: () => 'todo',
    isCompleted: () => false, isHidden: () => false, isSnoozed: () => false,
    groupwareTaskGaps: () => false, queue: () => [],
    todoGwOk: () => true, getPendingPlansList: () => [], todoRow: () => '',
    STATE_NAME: {}, STATE_GROUP: {}, BUCKET_NAME: {},
    $: () => null, root: {activeElement: null}, htmlSet() {}, renderNav() {}, renderHead() {},
  };
  vm.createContext(tc);
  vm.runInContext(read('home/today.js') + '\nthis.html=vToday();', tc);
  const srcPos = tc.html.indexOf('data-act="todoSrc"');
  const addPos = tc.html.indexOf('class="bar td-add');
  assert.ok(srcPos > 0 && addPos > srcPos, '전체 보기: 출처 단추가 추가 줄보다 먼저 나온다');
  assert.match(tc.html, /data-act="tdNew"[^>]*>자세히<\/button>/, '문구 통일: 자세히');
  assert.doesNotMatch(tc.html, /자세히 추가/);
  assert.match(tc.html, /data-act="tdReportOpen"[^>]*>결과보고 찾기<\/button>/, '문구 통일: 결과보고 찾기');
  assert.doesNotMatch(tc.html, /결과보고 할 일 찾기/);
  assert.match(tc.html, /data-act="tdAddMore"/, '좁은 화면 더 보기 단추');

  // 2) todo/todo.js (개인)
  const mc = {
    currentKey: 'u1',
    S: {view: 'mytodo', todos: [], multi: new Set(), settings: {}},
    GW: {todoList: async () => ({todos: []}), links: {route: () => ''}, routes: {schedule: ''}},
    R: {
      ...B, tdFromGw: x => x, tdIsSystemRecord: () => false,
      tdSummary: () => ({total: 0, late: 0, today: 0}), tdWrapUp: () => [],
      tdSortBy: l => l, tdState: () => 'todo',
      TD_IMPS: [['0', '보통'], ['1', '중요']], TD_SORTS: [['smart', '기본']], TD_BUCKETS: [],
    },
    HOME_ACTS: {}, Date,
    store: {get: () => null, set() {}},
    today: () => '2026-12-27', esc, ic: () => '', segBar, pgh: () => '',
    todoSrcSeg: () => '<div class="seg" data-act="todoSrc"></div>',
    dateField: (id, v) => `<span class="td-date"><input id="${id}" value="${v}"></span>`,
    getPendingPlansList: () => [],
    $: () => null, root: {querySelector: () => null, activeElement: null},
    queueMicrotask: () => {},
  };
  vm.createContext(mc);
  vm.runInContext(read('todo/todo.js') + '\nthis.api={TD,vMyTodo,HOME_ACTS};', mc);
  mc.api.TD.list = [];
  mc.api.TD.kind = '보고서';
  const myHtml = mc.api.vMyTodo();
  assert.ok(myHtml.indexOf('data-act="todoSrc"') < myHtml.indexOf('class="bar td-add'), '개인 보기: 출처 단추 -> 추가 줄');
  assert.match(myHtml, /data-act="tdAddMore"/, '개인 보기: 더 보기 단추');
  assert.match(myHtml, /td-add-hint[^>]*>[^<]*12\/27/, '접혀 있어도 저장에 쓰이는 기한 표시');
  assert.match(myHtml, /td-add-hint[^>]*>[^<]*보고서/, '접혀 있어도 저장에 쓰이는 종류 표시');
  assert.equal(typeof mc.api.HOME_ACTS.tdAddMore, 'function', 'tdAddMore 처리기 등록');

  // CSS 규칙 확인 (560px 이하 숨김·표시)
  const css = readFileSync(new URL('../src/live/wc.css', import.meta.url), 'utf8');
  assert.match(css, /\.wc \.td-add-more[^{]*\{[^}]*display:none/);
  assert.match(css, /@media\s*\(max-width:\s*560px\)\{[^\n]*\.wc \.td-add:not\(\.open\) \.td-add-x/);
});

test('B8: 날씨는 위치 확인 실패 시 실제 사용하는 위치 이름으로 안내하고, 새로 받기 실패 시 날짜와 실패 문구를 보인다', async () => {
  const saved = {outlookLoc: {lat: 37.56, lon: 126.97, name: '서울특별시 중구', src: 'gps'}, outlookLocAsked: 1};
  const c = {
    S: {view: 'home', outlook: null},
    HOME_ACTS: {}, Date,
    store: {get: (k, d) => (k in saved ? saved[k] : d), set: (k, v) => { saved[k] = v; }},
    window: {BWYFGW_DEMO: false, addEventListener() {}, removeEventListener() {}, postMessage() {}},
    navigator: {
      geolocation: {getCurrentPosition: (_ok, err) => err({code: 3})},
    },
    document: {documentElement: {getAttribute: () => ''}},
    location: {origin: 'https://gw.example'},
    R: {
      OUTLOOK_DEFAULT_LOC: {lat: 37.5, lon: 126.76, name: '부천시', src: 'default'},
      outlookLocClean: x => x,
      outlookWx: () => ({kind: 'sun', label: '맑음'}),
      outlookAdvice: () => '',
    },
    fetch: async () => { throw new Error('offline'); },
    today: () => '2026-12-27',
    esc, ic: () => '', homeInfoRefresh() {}, logError() {},
  };
  vm.createContext(c);
  vm.runInContext(read('outlook/outlook.js') + '\nthis.api={outlookState,weatherLocate,weatherHomeHtml};', c);

  // 1) 위치 확인 실패(비허용 아님): 이전 저장 위치('서울특별시 중구')를 유지하며 그 이름으로 안내
  await c.api.weatherLocate(false);
  const o = c.api.outlookState();
  assert.equal(o.loc.name, '서울특별시 중구');
  assert.match(o.locNote, /서울특별시 중구 날씨를 보여 드립니다/);
  assert.doesNotMatch(o.locNote, /부천시 날씨/);

  // 2) 지난 자료(어제) + 새로 받기 실패: 날짜(12/26)와 '새로 받지 못했습니다' 표시
  o.wx = {
    key: '37.56,126.97', at: Date.UTC(2026, 11, 26, 5, 0, 0),
    data: {
      now: {time: '2026-12-26T14:00', temp: 3, feels: 1, code: 0, isDay: true, hum: 50, wind: 2},
      days: [{date: '2026-12-26', code: 0, max: 5, min: -1, pop: 10, sunrise: '07:40', sunset: '17:20'}],
      hours: [], air: null,
    },
  };
  o.wxErr = '연결하지 못했습니다.';
  o.wxBusy = false;
  const html = c.api.weatherHomeHtml();
  assert.match(html, /12\/26 14:00/);
  assert.match(html, /새로 받지 못했습니다/);
});

test('B2-1: 홈 내 문서 결재 중은 상신문서 범위를 밝히고, 첫 쪽 0건이어도 뒤가 더 있으면 없음으로 단정하지 않는다', () => {
  // 1) 목록이 더 있음 (total > docs.length): '최근 상신 문서 N건 중 M건'
  const docs30 = [mkGoing(1), mkGoing(2), ...Array.from({length: 28}, (_, i) => ({...mkGoing(i + 3), status: '완료', statusCode: '008', end: '2026-12-26 12:00'}))];
  const r1 = routeCtx({docs: docs30, total: 55, docLine: async () => mkLine()});
  const h1 = r1.api.homeLiveHtml();
  assert.match(h1, /최근 상신 문서 30건 중 2건/);

  // 2) 더 있는지 알 수 없음 (total/more 없음): '최근 상신 문서 기준'
  const r2 = routeCtx({docs: [mkGoing(1)], docLine: async () => mkLine()});
  const h2 = r2.api.homeLiveHtml();
  assert.match(h2, /최근 상신 문서 기준/);

  // 3) 첫 쪽에 결재 중 0건이지만 뒤가 더 있음: 구역을 숨기거나 '없음'으로 단정하지 않는다
  const doneOnly = Array.from({length: 30}, (_, i) => ({...mkGoing(i + 1), status: '완료', statusCode: '008', end: '2026-12-26 12:00'}));
  const r3 = routeCtx({docs: doneOnly, total: 80, docLine: async () => mkLine()});
  const h3 = r3.api.homeLiveHtml();
  assert.match(h3, /최근 상신 문서 30건 중 0건/);
  assert.doesNotMatch(h3, /없음|결재선을 조회하지 못했습니다/);
});

test('B2-2: 저장된 결재선이 있어도 결재선 재조회 실패 시 가장 오래된 성공 시각(KST)과 실패 건수를 보인다', async () => {
  const docs = [mkGoing(1, '문서A'), mkGoing(2, '문서B')];
  const oldAt1 = Date.UTC(2026, 11, 27, 0, 5, 0);  // KST 09:05
  const oldAt2 = Date.UTC(2026, 11, 27, 0, 40, 0); // KST 09:40
  const cachedLines = {
    '1': {f: 0, a: oldAt1, s: [['홍길동', '주임', '기안', '2026-12-26 09:00', 1, 1, ''], ['박부장', '부장', '결재', '', 0, 2, '']]},
    '2': {f: 0, a: oldAt2, s: [['홍길동', '주임', '기안', '2026-12-26 09:00', 1, 1, ''], ['박부장', '부장', '결재', '', 0, 2, '']]},
  };
  const {api} = routeCtx({
    docs,
    docLines: cachedLines,
    submittedRange: async () => ({docs}),
    docLine: async () => { throw new Error('line fail'); },
    nowMs: Date.UTC(2026, 11, 27, 1, 30, 0),
  });

  // 할 일 결재 진행 화면
  api.todoRouteEnsure(true);
  await new Promise(r => setTimeout(r, 20));
  const routeHtml = api.todoRouteHtml();
  assert.match(routeHtml, /결재선 2건은 새로 조회하지 못했습니다 · 09:05 기준/);

  // 홈 결재 진행
  await api.todoRouteHomeLoad(() => {});
  const homeHtml = api.homeLiveHtml();
  assert.match(homeHtml, /결재선 2건은 새로 조회하지 못했습니다 · 09:05 기준/);
});

test('B2-3: 접힌 추가 줄 안내는 실제 저장 해석과 같고, 입력·복원·비우기·날짜만 고른 경우를 모두 맞춘다', async () => {
  const TP = await import('../src/live/todo-plan.mjs');
  const els = {
    tdQuick: {id: 'tdQuick', value: '', dataset: {}, disabled: false, focus() {}},
    tdQuickDue: {id: 'tdQuickDue', value: '2026-12-27', dataset: {}},
    tdQuickImp: {id: 'tdQuickImp', value: '0', dataset: {}},
    tdAddHint: {id: 'tdAddHint', textContent: ''},
  };
  const listeners = {};
  let created = null;
  const c = {
    currentKey: 'u1',
    S: {view: 'mytodo', todos: [], multi: new Set(), settings: {}},
    GW: {
      todoList: async () => ({todos: []}),
      todoCreate: async p => { created = p; return {id: 'td99'}; },
      links: {route: () => ''}, routes: {schedule: ''},
    },
    // '내일'을 실제 시계가 아니라 today()와 같은 날 기준으로 읽는다
    R: {...B, ...TP, tdParseQuick: t => TP.tdParseQuick(t, new Date('2026-12-27T10:00:00+09:00')), tdFromGw: x => x, tdIsSystemRecord: () => false},
    HOME_ACTS: {}, Date,
    store: {get: () => null, set() {}},
    today: () => '2026-12-27', esc, ic: () => '', segBar, pgh: () => '',
    toast() {}, logError() {}, dateFieldSync() {},
    $: sel => els[sel.replace(/^#/, '')] || null,
    root: {
      querySelector: () => null, activeElement: null,
      addEventListener: (ev, fn) => { (listeners[ev] ||= []).push(fn); },
    },
    queueMicrotask: () => {}, setTimeout: () => {},
  };
  vm.createContext(c);
  vm.runInContext(
    read('todo/todo.js') + '\n' + read('todo/editor.js') +
    '\nthis.api={TD,todoAddHintText,todoAddHintSync,todoDraftKeep,todoDraftPut,todoQuickAdd};',
    c,
  );

  // 1) '회의 내일 !긴급' 입력 시 안내가 실제 저장값(12/28 · 긴급)과 일치
  els.tdQuick.value = '회의 내일 !긴급';
  for (const fn of listeners.input || []) fn({target: els.tdQuick, composedPath: () => [els.tdQuick]});
  assert.match(els.tdAddHint.textContent, /12\/28/);
  assert.match(els.tdAddHint.textContent, /긴급/);

  // 2) 제목 없이 날짜·중요도만 고른 경우도 todoDraftKeep/Put 이 잃지 않고 안내도 맞춘다
  els.tdQuick.value = '';
  els.tdQuickDue.value = '2026-12-30';
  els.tdQuickDue.dataset.userSet = '1';
  els.tdQuickImp.value = '3';
  const kept = c.api.todoDraftKeep();
  assert.ok(kept, '제목 없이 날짜·중요도만 고른 경우도 보존한다');
  els.tdQuickDue.value = '2026-12-27'; delete els.tdQuickDue.dataset.userSet; els.tdQuickImp.value = '0'; els.tdAddHint.textContent = '';
  c.api.todoDraftPut(kept);
  assert.equal(els.tdQuickDue.value, '2026-12-30');
  assert.equal(els.tdQuickImp.value, '3');
  assert.match(els.tdAddHint.textContent, /12\/30/);
  assert.match(els.tdAddHint.textContent, /긴급/);

  // 3) 추가 후 비울 때 안내도 오늘 기준으로 되돌아간다
  els.tdQuick.value = '회의 내일 !긴급';
  delete els.tdQuickDue.dataset.userSet; els.tdQuickDue.value = '2026-12-27'; els.tdQuickImp.value = '0';
  await c.api.todoQuickAdd();
  assert.equal(created.due, '20261228');
  assert.equal(created.importance, '3');
  assert.match(els.tdAddHint.textContent, /12\/27/);
  assert.doesNotMatch(els.tdAddHint.textContent, /긴급/);
});

test('B2-4: 저장된 날씨가 다른 위치이거나 위치 키가 없으면 현재 위치(부천시 등) 날씨로 보이지 않는다', async () => {
  const saved = {
    outlookLoc: {lat: 37.56, lon: 126.97, name: '서울특별시 중구', src: 'gps'},
    outlookCache: {
      wx: {
        key: '37.56,126.97', at: Date.UTC(2026, 11, 27, 1, 0, 0),
        data: {
          now: {time: '2026-12-27T10:00', temp: 9, feels: 7, code: 0, isDay: true, hum: 40, wind: 2},
          days: [{date: '2026-12-27', code: 0, max: 11, min: 1, pop: 0, sunrise: '07:40', sunset: '17:20'}],
          hours: [], air: null,
        },
      },
    },
  };
  const c = {
    S: {view: 'home', outlook: null},
    HOME_ACTS: {}, Date,
    store: {get: (k, d) => (k in saved ? saved[k] : d), set: (k, v) => { saved[k] = v; }},
    window: {BWYFGW_DEMO: false, addEventListener() {}, removeEventListener() {}, postMessage() {}},
    navigator: {geolocation: {getCurrentPosition: (_ok, err) => err({code: 1})}},
    document: {documentElement: {getAttribute: () => ''}},
    location: {origin: 'https://gw.example'},
    R: {
      OUTLOOK_DEFAULT_LOC: {lat: 37.5, lon: 126.76, name: '부천시', src: 'default'},
      outlookLocClean: x => x,
      outlookWx: () => ({kind: 'sun', label: '맑음'}),
      outlookAdvice: () => '',
    },
    fetch: async () => { throw new Error('offline'); },
    today: () => '2026-12-27',
    esc, ic: () => '', homeInfoRefresh() {}, logError() {},
  };
  vm.createContext(c);
  vm.runInContext(read('outlook/outlook.js') + '\nthis.api={outlookState,weatherLocate,weatherHomeHtml};', c);

  // 1) 위치 거부로 부천시로 바뀐 뒤 날씨 받기가 실패하면 서울 날씨(9°)를 부천시 날씨로 보이지 않는다
  await c.api.weatherLocate(false);
  await new Promise(r => setTimeout(r, 10));
  const html1 = c.api.weatherHomeHtml();
  assert.doesNotMatch(html1, /9°/);
  assert.match(html1, /연결하지 못했습니다/);

  // 2) 위치 키가 없는 예전 저장본도 현재 위치 날씨로 보이지 않는다
  c.api.outlookState().wx = {
    at: Date.UTC(2026, 11, 27, 1, 0, 0),
    data: {
      now: {time: '2026-12-27T10:00', temp: 15, feels: 14, code: 0, isDay: true, hum: 40, wind: 2},
      days: [{date: '2026-12-27', code: 0, max: 16, min: 5, pop: 0}],
      hours: [], air: null,
    },
  };
  const html2 = c.api.weatherHomeHtml();
  assert.doesNotMatch(html2, /15°/);
});

test('B2-5: 시간 띠는 390px 좁은 폭에서 종류 숨김 → 말줄임 → 막대 왼쪽(var(--card)) 이동 순으로 이름과 남은 날을 지킨다', () => {
  const css = readFileSync(new URL('../src/live/wc.css', import.meta.url), 'utf8');
  assert.match(css, /\.wc \.rv-i\.no-k \.rv-l em\{display:none\}/, '좁을 때 종류(em) 숨김 규칙');
  assert.match(css, /\.wc \.rv-i\.flip \.rv-l\{[^}]*background:var\(--card\)/, '왼쪽 이동 시 바탕 var(--card)');

  const {api} = routeCtx({});
  const makeItem = (id, cls = new Set(), style = {}) => ({
    dataset: {id},
    hidden: false,
    classList: {
      toggle(k, on) { if (on) cls.add(k); else cls.delete(k); },
      contains(k) { return cls.has(k); },
      has: k => cls.has(k),
    },
    style: {
      setProperty(k, v) { style[k] = String(v); },
      getPropertyValue(k) { return style[k] || ''; },
      _map: style,
    },
  });
  const elA = makeItem('a');
  const elB = makeItem('b');
  const rvEl = {
    dataset: {rv: 'home'},
    clientWidth: 340,
    rvOn: true,
    classList: {contains: k => k === 'mini', add() {}, remove() {}},
    style: {setProperty() {}},
    querySelector: sel => sel === '.rv-in' ? {style: {}} : {hidden: false, textContent: '', setAttribute() {}},
    querySelectorAll: sel => sel === '.rv-i' ? [elA, elB] : [],
  };
  const items = [
    // a: 오늘~8일 뒤 -> 오른쪽 여유 거의 없음 -> flip 되어 왼쪽으로 이동해야 함
    {id: 'a', start: '2026-12-30', due: '2027-01-03', state: 'doing', rate: 40, kind: '보고서', name: '연간 사업 성과 보고서 작성', title: '연간 사업 성과 보고서 작성', tail: '40% · 7일 남음', move: true, w: 260, kw: 46, nw: 140, tw: 78},
    // b: 오늘~2일 뒤 -> 오른쪽에 약 190px 여유 -> 종류 숨기고 오른쪽 유지
    {id: 'b', start: '2026-12-27', due: '2026-12-28', state: 'doing', rate: 20, kind: '계획서', name: '분기 운영 계획 점검', title: '분기 운영 계획 점검', tail: '20% · 내일까지', move: true, w: 230, kw: 46, nw: 110, tw: 74},
  ];
  api.RV.home.items = items;
  api.RV.home.lo = -28; api.RV.home.hi = 60;
  api.RV.home.px = 34; api.RV.home.pan = 54;
  api.RV.home.lay = RM.riverLay(items, {today: '2026-12-27', px: 34, now: 0.5});

  api.riverPan(rvEl, api.RV.home, 54);
  assert.equal(elA.classList.contains('flip'), true, '오른쪽 여유가 부족하면 막대 왼쪽으로 이동(flip)');
  assert.ok(Number(elA.style.getPropertyValue('--lw')) >= 120, '왼쪽 이동 시 이름과 남은 날이 들어갈 폭 확보');
  assert.equal(elB.classList.contains('flip'), false, '오른쪽 여유가 있으면 오른쪽 유지');
  assert.equal(elB.classList.contains('no-k'), true, '종류까지 안 들어가면 종류(em)부터 숨김');
});

test('B2-6: 하루 띠 겹친 예약의 오른쪽 이름은 자기 줄 세로 위치에 놓이고 같은 줄 오른쪽 요소와 겹치면 생략한다', () => {
  const api = homeCtx({
    resItems: [
      {start: '202612270900', end: '202612271000', label: '차량1'},
      {start: '202612270900', end: '202612271030', label: '차량2'},
    ],
  });
  const d = api.homeData();
  const rail = api.homeRailHtml(d);
  // 두 예약이 겹쳐 2줄(rows=2)로 쌓이고, 각 dr-cap 의 top 이 25% 와 75% 로 서로 다른 줄 위치에 놓인다
  const caps = [...rail.matchAll(/<span class="dr-cap[^>]*style="([^"]+)"[^>]*>([^<]+)<\/span>/g)];
  assert.equal(caps.length, 2, '겹친 두 예약 모두 이름표 생성');
  assert.match(caps[0][1], /top:25(\.00)?%/, '첫째 줄 세로 가운데(25%)');
  assert.match(caps[1][1], /top:75(\.00)?%/, '둘째 줄 세로 가운데(75%)');

  // 같은 줄 오른쪽에 다른 막대가 가까이 있으면 homeRailFit 이 겹치는 이름표를 숨긴다
  const cap0 = {dataset: {for: 'r.0', row: '0'}, hidden: false, scrollWidth: 60, clientWidth: 60, offsetLeft: 50, offsetWidth: 60};
  const blk0 = {dataset: {v: 'r.0', row: '0'}, clientWidth: 20, offsetLeft: 30, offsetWidth: 20, classList: {toggle() {}}, querySelector: () => ({scrollWidth: 80})};
  const blk1 = {dataset: {v: 'r.1', row: '0'}, clientWidth: 20, offsetLeft: 100, offsetWidth: 20, classList: {toggle() {}}, querySelector: () => ({scrollWidth: 80})};
  const fakeRail = {
    id: 'dayRail',
    querySelectorAll: sel => (sel === '.dr-cap' ? [cap0] : sel === '.dr-b' ? [blk0, blk1] : [blk0, blk1]),
  };
  api.homeRailFit(fakeRail);
  assert.equal(cap0.hidden, true, '같은 줄 오른쪽 막대와 겹치는 이름표는 숨긴다');
});

test('통합 검토 1: 홈은 이번에 읽는 8건 밖으로 밀린 문서의 옛 결재선을 지금 차례로 보이지 않는다', async () => {
  const now = Date.UTC(2026, 11, 27, 1, 30, 0), line = a => ({f: 0, a, s: [['홍길동', '주임', '기안', '2026-12-26 09:00', 1, 1, ''], ['박부장', '부장', '결재', '', 0, 2, '']]});
  const docs = Array.from({length: 9}, (_, i) => mkGoing(i + 1)), docLines = Object.fromEntries(docs.map(d => [d.docId, line(now - 3600000)]));
  const {api} = routeCtx({docs, docLines, docLine: async () => mkLine(), nowMs: now});
  await api.todoRouteHomeLoad(() => {});
  const v = api.todoRouteHomeView();
  assert.equal(v.total, 9); assert.equal(v.missing, 1);
  assert.equal(v.flows.some(x => x.docId === '9'), false);
});

test('통합 검토 2: 시간 띠의 왼쪽으로 옮긴 이름표는 같은 줄 앞 이름표를 덮지 않는다', () => {
  const lay = RM.riverLay([{id: 'a', start: '2027-01-04', due: '2027-01-04', w: 60}, {id: 'b', start: '2027-01-08', due: '2027-01-08', w: 330}], {today: '2026-12-27', px: 44, now: 0.5});
  const [a, b] = lay.items; assert.equal(a.lane, b.lane);
  assert.equal(a.free, -1e9); assert.equal(b.free, a.end * 44 + 8 + 60);
  assert.match(read('todo/river.js'), /edge = Math\.max\(8, x\.free \+ st\.pan\)/);
});

test('통합 검토 3: 날씨를 받는 사이 위치가 바뀌면 그 응답을 버리고 새 위치로 다시 받는다', async () => {
  const saved = {outlookLoc: {lat: 37.56, lon: 126.97, name: '서울특별시 중구', src: 'gps'}}, urls = [], waits = [];
  const c = {
    S: {view: 'home', outlook: null}, HOME_ACTS: {}, Date, AbortController, setTimeout, clearTimeout,
    store: {get: (k, d) => (k in saved ? saved[k] : d), set: (k, v) => { saved[k] = v; }},
    window: {BWYFGW_DEMO: false, addEventListener() {}, removeEventListener() {}, postMessage() {}}, navigator: {}, document: {documentElement: {getAttribute: () => ''}}, location: {origin: 'https://gw.example'},
    R: {OUTLOOK_DEFAULT_LOC: {lat: 37.5, lon: 126.76, name: '부천시', src: 'default'}, outlookLocClean: x => x, outlookWeatherParse: b => ({from: b.from})},
    fetch: url => new Promise(res => { urls.push(url); waits.push(() => res({ok: true, json: async () => ({from: url.includes('37.56') ? '서울' : '부천'})})); }),
    today: () => '2026-12-27', esc, ic: () => '', homeInfoRefresh() {}, logError() {},
  };
  vm.createContext(c);
  vm.runInContext(read('outlook/outlook.js') + '\nthis.api={outlookState,weatherLoad};', c);
  const o = c.api.outlookState(), first = c.api.weatherLoad(true);
  o.loc = {...c.R.OUTLOOK_DEFAULT_LOC};
  waits.splice(0).forEach(f => f()); await first;
  assert.equal(o.wx?.data?.from, undefined);
  waits.splice(0).forEach(f => f()); await new Promise(r => setTimeout(r, 10));
  assert.equal(o.wx.data.from, '부천'); assert.equal(o.wxBusy, false); assert.equal(urls.length, 4);
});

const mkDone = (id, end = '2026-12-26 14:00') => ({...mkGoing(id), status: '종결', statusCode: '008', end});
const mkDoneLine = () => ({steps: mkLine().steps.map(s => ({...s, at: s.at || '2026-12-26 14:00', read: true}))});
const endNode = html => html.match(/class="mr-p end[^>]*><i>([^<]*)<\/i><b>종결<\/b><small>([^<]*)<\/small>/)?.slice(1);

test('B2-4: 홈은 저장된 결재선이 없는 종결 문서를 한 번 읽어, 읽기 전에는 0 대신 확인 중을 보인다', async () => {
  const calls = [];
  const {api, ctx} = routeCtx({
    docs: [mkGoing(1), mkDone(2), mkDone(3, '2026-12-01 10:00')],
    docLine: async id => { calls.push(id); return id === '1' ? mkLine() : mkDoneLine(); },
    docLines: {'1': {f: 0, a: 1, s: [['홍길동', '주임', '기안', '2026-12-26 09:00', 1, 1, ''], ['박부장', '부장', '결재', '', 0, 2, '']]}},
  });

  assert.deepEqual(endNode(api.homeLiveHtml()), ['…', '확인 중']);
  await api.todoRouteHomeLoad(() => {});
  assert.deepEqual(endNode(api.homeLiveHtml()), ['1', '최근 7일']);
  assert.deepEqual([...calls].sort(), ['1', '2', '3']);
  assert.equal(ctx.store.get('docLines')['2'].f, 1, '종결 결재선은 저장해 다시 읽지 않는다');

  calls.length = 0;
  await api.todoRouteHomeLoad(() => {});
  assert.deepEqual(calls, [], '저장한 종결 문서와 방금 읽은 결재 중 문서는 다시 읽지 않는다');
});

test('B2-5: 종결 문서 결재선을 읽지 못하면 0건으로 단정하지 않고 확인하지 못한 수를 보인다', async () => {
  let calls = 0;
  const {api} = routeCtx({
    docs: [mkGoing(1), mkDone(2), mkDone(3)],
    docLine: async id => { if (id === '1') return mkLine(); calls++; throw new Error('offline'); },
  });

  await api.todoRouteHomeLoad(() => {});
  assert.deepEqual(endNode(api.homeLiveHtml()), ['?', '2건 확인 못 함']);
  await api.todoRouteHomeLoad(() => {});
  assert.equal(calls, 2, '실패한 문서는 10분 안에 다시 읽지 않는다');
});

test('B2-6: 결재 중이 0건이어도 최근 종결 문서가 있으면 지나간 길을 그린다', async () => {
  const run = routeCtx({docs: [mkDone(1), mkDone(2)], total: 2, docLine: async () => mkDoneLine()});
  assert.match(run.api.homeLiveHtml(), /결재선을 조회 중/);
  await run.api.todoRouteHomeLoad(() => {});
  const html = run.api.homeLiveHtml();
  assert.match(html, /내 문서 결재 중 0건/);
  assert.match(html, /id="hmRoute"/);
  assert.deepEqual(endNode(html), ['2', '최근 7일']);

  const fail = routeCtx({docs: [mkDone(1)], total: 1, docLine: async () => { throw new Error('offline'); }});
  await fail.api.todoRouteHomeLoad(() => {});
  assert.match(fail.api.homeLiveHtml(), /종결 문서 1건의 결재선을 확인하지 못했습니다/);

  const old = routeCtx({docs: [mkDone(1, '2026-12-01 10:00')], total: 1, docLine: async () => mkDoneLine()});
  assert.doesNotMatch(old.api.homeLiveHtml(), /내 문서 결재 중/, '결재 중도 최근 종결도 없으면 구역을 두지 않는다');
});
