import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import * as R from '../src/live/policy-model.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = f => readFile(path.join(root, 'src/live/wc/policy', f), 'utf8');

// 아래 자료는 모두 지어낸 것이다.
const T = '20261222', PV = '20261220';
const notice = (id, due, name = '예시 법률안 ' + id) => ({id, name, date: due, due, sub: '예시위원회', url: 'https://pal.assembly.go.kr/x?id=' + id});
const EMPTY = {t8: T, prevVisit: PV, notices: [], mnotices: [], council: [], city: [], grants: [], noticePrev: [], bills: [], petitions: [], reports: [], gov: [], laws: [], ordins: [], rules: [], expcs: []};
const lead = (o, state) => R.policyFieldLead(R.policyFieldFeed({...EMPTY, ...o}), state).text;
const ordins = [{id: 'O1', name: '예시시 예시 조례', date: '20261221', type: '조례', change: '제정'}], rules = [{id: 'R1', name: '예시 고시', date: '20261222', url: 'https://www.law.go.kr/a', sub: '고시'}];

test('한 문장: 가장 가까운 마감일의 건수와 새 자료 건수를 말한다(오늘·내일·며칠 뒤)', () => {
  const four = ['a', 'b', 'c', 'd'].map(i => notice(i, '20261223')), prev = {noticePrev: ['a', 'b', 'c', 'd', 'e']};
  assert.equal(lead({...prev, notices: [...four, notice('e', '20261227')], ordins, rules}), '7일 안에 마감되는 입법예고 5건(가장 빠른 것은 내일), 새 자료 2건이 있습니다');
  assert.equal(lead({...prev, notices: [notice('a', T)], ordins}), '7일 안에 마감되는 입법예고 1건(가장 빠른 것은 오늘), 새 자료 1건이 있습니다');
  assert.equal(lead({...prev, notices: [notice('a', '20261225')]}), '7일 안에 마감되는 입법예고 1건(가장 빠른 것은 3일 뒤)이 있고, 새 자료는 없습니다');
  assert.equal(lead({...prev, notices: [notice('a', '20261229')], ordins}), '7일 안에 마감되는 입법예고 1건(가장 빠른 것은 7일 뒤), 새 자료 1건이 있습니다');
});

test('한 문장: 7일 안 마감이나 새 자료가 없을 때', () => {
  assert.equal(lead({notices: [notice('a', '20261230')], noticePrev: ['a'], ordins}), '7일 안에 마감되는 입법예고는 없고, 새 자료 1건이 있습니다');
  assert.equal(lead({notices: [notice('a', '20261221')], noticePrev: ['a']}), '7일 안에 마감되는 입법예고와 새 자료가 없습니다'); // 마감이 지난 것은 세지 않는다
});

test('한 문장: 받지 못한 자료를 없다고 말하지 않는다', () => {
  assert.equal(lead({notices: null, mnotices: null, ordins}, '받는 중'), '새 자료 1건이 있습니다');
  assert.equal(lead({notices: null, mnotices: null}, '받는 중'), '입법예고를 받는 중입니다');
  assert.equal(lead({notices: null, mnotices: null}, '연결 필요'), '국회 입법예고를 보려면 열린국회 연결이 필요합니다');
  assert.equal(lead({notices: null, mnotices: null}, '조회 못 함'), '국회 입법예고를 조회하지 못했습니다');
  const none = R.policyFieldFeed({t8: T, prevVisit: PV});
  assert.deepEqual([none.due, none.news, none.items], [null, null, []]);
  assert.equal(R.policyFieldLead(none, '받는 중').text, '자료를 받는 중입니다');
  // 일부만 받았으면 '새 자료는 없습니다'라고 하지 않고, 세지 않은 종류를 밝힌다
  const part = R.policyFieldLead(R.policyFieldFeed({...EMPTY, notices: [notice('a', '20261223')], noticePrev: ['a'], laws: null, gov: undefined}));
  assert.equal(part.text, '7일 안에 마감되는 입법예고 1건(가장 빠른 것은 내일)이 있습니다');
  assert.match(part.notes.join(' '), /받지 못한 자료는 새 자료에 세지 않았습니다\(정부 발표, 법령\)/);
  // 처음 연 날은 비교할 기준이 없다
  const first = R.policyFieldLead(R.policyFieldFeed({...EMPTY, prevVisit: '', ordins}));
  assert.equal(first.text, '7일 안에 마감되는 입법예고가 없습니다');
  assert.match(first.notes[0], /비교할 기준이 없습니다/);
  for (const o of [undefined, {}, {t8: ''}, {t8: T}]) assert.doesNotMatch(JSON.stringify(R.policyFieldLead(R.policyFieldFeed(o))), /undefined|NaN|null/);
});

test('목록: 마감이 가까운 순 뒤에 새 자료, 같은 자료는 한 번만', () => {
  const f = R.policyFieldFeed({...EMPTY, notices: [notice('b', '20261226'), notice('a', '20261223'), notice('a', '20261223'), notice('z', '20270110')], noticePrev: ['b'],
    bills: [{id: 'a', name: '예시 법률안 a', date: '20261221'}, {id: 'z', name: '예시 법률안 z', date: '20261221'}, {id: 'n', name: '새 법률안', date: '20261221', committee: '예시위원회'}], ordins: [...ordins, ...ordins], rules});
  // a 는 새로 올라왔지만 마감 줄에 이미 있고, a·z 의 법률안은 같은 의안의 입법예고가 있어 뺀다
  assert.deepEqual(f.items.map(x => [x.when, x.kind, x.name]), [['D-1', '국회 입법예고', '예시 법률안 a'], ['D-4', '국회 입법예고', '예시 법률안 b'], ['D-19', '국회 입법예고', '예시 법률안 z'], ['12/22', '행정규칙', '예시 고시'], ['12/21', '법률안', '새 법률안'], ['12/21', '자치법규', '예시시 예시 조례']]);
  assert.deepEqual([f.due, f.near, f.nearN, f.news], [2, 1, 1, 4]);
  assert.deepEqual(f.items.map(x => x.hot), [true, false, false, false, false, false]);
  assert.equal(R.policyFieldFeed({...EMPTY, notices: [notice('t', T), notice('u', '20261225'), notice('v', '20261226')]}).items.map(x => x.when + x.hot).join(), '오늘 마감true,D-3true,D-4false');
});

test('목록이 길면 앞의 몇 건만 보이되 새 자료 두 줄은 남긴다', () => {
  const many = Array.from({length: 9}, (_, i) => notice('m' + i, '20261224')), prev = many.map(x => x.id);
  const f = R.policyFieldFeed({...EMPTY, notices: many, noticePrev: prev, ordins, rules});
  assert.deepEqual([f.items.length, f.items.filter(x => x.kind === '국회 입법예고').length, f.more, f.moreNews], [6, 4, [['notice', '국회 입법예고', 9]], false]);
  const g = R.policyFieldFeed({...EMPTY, notices: many.slice(0, 2), noticePrev: prev, rules: Array.from({length: 8}, (_, i) => ({name: '고시 ' + i, date: '20261221', url: ''}))});
  assert.deepEqual([g.items.length, g.more, g.moreNews, g.news], [6, [], true, 8]);
});

test('시설 막대·지원 서비스·인구: 못 받은 값은 0으로 만들지 않는다', () => {
  const f = R.policyFieldFacilities([{id: 'A', name: '가시설', ours: true, act: {n: 11}}, {id: 'B', name: '나시설', ours: false, act: {n: 110}}, {id: 'C', name: '다시설', act: null}]);
  assert.deepEqual([f.rows.map(r => [r.name, r.n, r.w, r.ours]), f.miss, f.ours], [[['나시설', 110, 100, false], ['가시설', 11, 10, true]], 1, 1]);
  assert.deepEqual(R.policyFieldFacilities(null), {rows: [], miss: 0, ours: 0});
  assert.equal(R.policyFieldSupport(null, T), null);
  assert.deepEqual(R.policyFieldSupport([{name: 'a', rank: 0}, {name: 'b', rank: 2}, {name: 'c', rank: 2, due: '20261201'}], T), {total: 2, segs: [{label: '부천시', n: 1}, {label: '경기도', n: 0}, {label: '중앙', n: 1}]});
  assert.equal(R.policyFieldPop(null, null), null);
  assert.deepEqual(R.policyFieldPop([{label: 'a', v: 100}], {pct: null, b: 100}), {pts: [], now: 100, change: ''});
  const p = R.policyFieldPop([{v: 100}, {v: 98}, {v: 96}], {pct: -4.44});
  assert.deepEqual([p.pts.length, p.now, p.change], [3, 96, '1년 전보다 -4.4%']);
});

// ---- 화면 조각: 저장소의 조각을 그대로 이어 붙이고 바깥 도우미만 흉내 낸다 ----
const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[m]);
async function screen() {
  const code = (await Promise.all(['modes.js', 'board.js', 'dash.js', 'actions.js'].map(src))).join('\n');
  const p = {topic: 'youth', role: 'field', custom: null, mode: 'brief', basket: [], cache: {}, err: {}, snap: null, prev: PV, busy: 0, gt: {}, customDraft: '', tried: new Set(), region: 'bucheon'};
  const acts = {}, env = {
    HOME_ACTS: acts, R, S: {policy: p}, esc, ic: () => '<svg></svg>', policyState: () => p, renderMain: () => { env.drawn++; }, polViewSave: () => {}, store: {get: () => null, set: () => {}}, toast: () => {}, setTimeout: f => { env.later.push(f); }, later: [], drawn: 0,
    root: {getElementById: () => null}, $: q => (q === '#polCustom' ? {value: env.typed, focus: () => {}} : null), typed: '',
    polCk: t => t.label, polNum: n => (Number(n) || 0).toLocaleString('ko-KR'), polPopSeriesFor: () => env.pop, pop: null, policyLocalChange: x => { env.saved.push(x); }, saved: [], polTopicGroup: t => R.policyPopProfile(t.id).main, polTopicNow: () => R.policyTopic(p.topic, p.custom), polKeys: () => env.keys, keys: {}, polAt: () => '12/22 17:06', polTrySig: () => 'sig', POL_TTL: 6 * 3600_000, policyLoad: () => { env.loads++; }, loads: 0,
    POL_TABS: [['notice', '입법예고'], ['ordin', '자치법규']], POL_GROUPS: [['g', ['notice', 'ordin']]],
  };
  const api = new Function('env', `with (env) { ${code}\n return {polPickHtml, polDashMode, polFieldDash, polFailBox, polTotalsChart}; }`)(env);
  const ctx = (o = {}) => { const topic = R.policyTopic(p.topic, p.custom), feeds = o.feeds || {}; return {p, keys: {}, topic, t8: T, ym: '202612', demo: false, noKey: false, youth: p.topic === 'youth', age: ['youth', '청소년(9~24세)'], rows: k => feeds[k] || null, bill: null, law: null, fview: null, fac: null, cert: null, pc: null, trend: null, narr: [], ...o}; };
  return {p, env, acts, api, ctx};
}
const BROKEN = /undefined|NaN|\[object|null/;

test('주제 줄: 기본은 한 줄로 접히고, 단추로 펼치며, 고르거나 찾으면 접힌다', async () => {
  const {p, env, acts, api, ctx} = await screen(), draw = () => api.polPickHtml(p, ctx().topic);
  assert.match(draw(), /class="pol-pick fold"/);
  assert.equal(draw().split('id="polPickBtn"')[0].match(/data-act="polTopic"/g).length, 7);
  assert.match(draw(), /aria-expanded="false" aria-controls="polPickBody">분야·직접 입력/);
  assert.match(draw(), /id="polPickBody" class="pol-pick-b" hidden>/);
  acts.polPickToggle();
  assert.equal(p.pickOpen, true);
  assert.match(draw(), /class="pol-pick open"[\s\S]*aria-expanded="true"[\s\S]*id="polPickBody" class="pol-pick-b" >/);
  assert.equal((draw().match(/data-act="polTopic"/g) || []).length, 18);
  p.customDraft = '디지털 "안전'; // 쓰던 글자는 접었다 펴도 남는다
  acts.polPickToggle(); acts.polPickToggle();
  assert.match(draw(), /value="디지털 &quot;안전"/);
  acts.polTopic(null, 'child');
  assert.deepEqual([p.topic, p.pickOpen], ['child', false]);
  p.pickOpen = true; env.typed = 'ㄱ'; acts.polCustomApply(); // 찾을 수 없는 글자면 펼친 채로 둔다
  assert.equal(p.pickOpen, true);
  env.typed = '디지털 성범죄'; acts.polCustomApply();
  assert.deepEqual([p.topic, p.pickOpen, p.customDraft], ['custom', false, '']);
  assert.ok(env.drawn >= 5);
});

test('시설·현장 첫 화면: 문장·링크·담기·재단 표시·접힌 현황 표', async () => {
  const {p, env, acts, api, ctx} = await screen();
  const fview = [{id: '가센터|부천시', name: '가센터', ours: true, act: {n: 1100, cert: 1}, type: '수련관'}, {id: '나센터|부천시', name: '나센터', ours: false, act: {n: 62, cert: 0}, type: '문화의집'}];
  env.pop = [{label: '24.12', v: 108022}, {label: '25.12', v: 103033}, {label: '26.11', v: 98515}];
  const c = ctx({fview, pc: {b: 98515, diff: -4518, pct: -4.4}, feeds: {notice: [notice('a', '20261223', '예시 <b>법률안</b>')], benefit: [{name: '지원', rank: 0}, {name: '지원2', rank: 2}]}});
  const h = api.polDashMode(c);
  assert.match(h, /<h2 class="pol-ff-h" id="polFfH">7일 안에 마감되는 국회 입법예고 1건\(가장 빠른 것은 내일\)이 있습니다<\/h2>/);
  assert.match(h, /<button type="button" class="pol-row" data-act="polItem" data-v="국회 입법예고\|https:\/\/pal\.assembly\.go\.kr\/x\?id=a" aria-expanded="false"><span class="pol-d"><b class="hot">D-1<\/b> 국회 입법예고/);
  acts.polItem(null, '국회 입법예고|https://pal.assembly.go.kr/x?id=a'); // 누르면 그 자리에서 기한·출처와 원문 링크가 펼쳐진다
  assert.match(api.polDashMode(c), /aria-expanded="true"[\s\S]*의견 제출 ~2026-12-23[\s\S]*열린국회정보[\s\S]*href="https:\/\/pal\.assembly\.go\.kr\/x\?id=a"[^>]*rel="noopener noreferrer">원문 열기/);
  acts.polItem(null, '국회 입법예고|https://pal.assembly.go.kr/x?id=a'); assert.doesNotMatch(api.polDashMode(c), /원문 열기/);
  assert.match(h, /예시 &lt;b&gt;법률안/);
  assert.match(h, /data-act="polPin"/);
  assert.match(h, /<button type="button" class="me" data-act="polFacGo" data-v="가센터\|부천시" aria-label="가센터, 재단 운영, 신고된 수련활동 1,100개, 시설 상세 보기"><span class="pol-ff-n"><span class="bdg check">재단<\/span> 가센터/);
  assert.match(h, /<button type="button" class="" data-act="polFacGo" data-v="나센터\|부천시"[^>]*><span class="pol-ff-n">나센터/);
  assert.match(h, /시민이 신청하는 지원 서비스 2건: 부천시 1건, 경기도 0건, 중앙 1건/);
  assert.match(h, /부천시 청소년\(9~24세\) 인구: 24\.12 108,022명에서 26\.11 98,515명, 1년 전보다 -4\.4%/);
  assert.match(h, /class="pol-qk"/); // 여정 검사가 첫 화면이 그려졌는지 보는 자리
  assert.match(h, /<details class="pol-ff-b" ><summary data-act="polFieldBoard">[\s\S]*class="pol-tbl pol-board"/);
  assert.doesNotMatch(h, /이전 차트/);
  assert.doesNotMatch(h, BROKEN);
  // 펼친 상태는 다시 그려도 남는다(누르는 순간의 open 은 바뀌기 전 값)
  acts.polFieldBoard({closest: () => ({open: false})});
  assert.equal(p.fieldBoard, true);
  assert.match(api.polDashMode(c), /<details class="pol-ff-b" open>/);
  acts.polFieldBoard({closest: () => ({open: true})});
  assert.match(api.polDashMode(c), /<details class="pol-ff-b" >/);
});

test('시설·현장 첫 화면: 아무것도 못 받았거나 키가 없거나 다른 주제여도 깨진 값이나 0건이 없다', async () => {
  const {p, api, ctx} = await screen();
  const wait = api.polDashMode(ctx({keys: {assembly: 'x'}}));
  assert.match(wait, /아직 받은 자료가 없습니다[\s\S]*data-act="polRefresh">받기</); // 받고 있지 않을 때는 받는 중이라고 하지 않는다
  p.busy = 1; assert.match(api.polDashMode(ctx({keys: {assembly: 'x'}})), /자료를 받는 중입니다/); p.busy = 0;
  assert.doesNotMatch(wait, /pol-ff-f|<b>0<\/b>/);
  const noKey = api.polDashMode(ctx({noKey: true}));
  assert.match(noKey, /입법예고를 보려면 열린국회 연결이 필요합니다[\s\S]*data-act="polConnOpen"/);
  assert.match(noKey, /지원 서비스 <span>데이터를 연결하면 보입니다/);
  p.err['notice:청소년'] = '오류';
  assert.match(api.polDashMode(ctx({keys: {assembly: 'x'}})), /입법예고를 조회하지 못했습니다[\s\S]*data-act="polRefresh"/);
  p.prev = '';
  p.topic = 'senior';
  const other = api.polDashMode(ctx({fview: [{id: 'x', name: '가센터', ours: true, act: {n: 3}}], feeds: {notice: []}}));
  assert.doesNotMatch(other, /polFacGo|수련시설 <b>|인증 프로그램/); // 청소년 자료는 청소년 주제에서만
  for (const h of [wait, noKey, other]) assert.doesNotMatch(h, BROKEN);
});

test('정책·기획 첫 화면: 같은 그림을 두 번 두지 않고, 긴 현황 표는 접어 둔다', async () => {
  const {p, env, api, ctx} = await screen();
  env.polCompareTopics = () => []; p.role = 'plan';
  const h = api.polDashMode(ctx({feeds: {notice: [notice('a', '20261223')]}}));
  assert.match(h, /입법예고 마감 띠[\s\S]*지난 방문 이후 새 자료[\s\S]*<details class="pol-ff-b" ><summary data-act="polFieldBoard">/);
  assert.doesNotMatch(h, /이전 차트|class="pol-kpi [^>]*입법예고/); // 입법예고는 마감 띠 한 곳에서 이름까지 보인다
  assert.equal(h.split('입법예고 마감 띠').length, 2);
  const modes = await src('modes.js');
  assert.match(modes, /pick = pm \? '' : polPickHtml\(p\)/); // 공공·경영에는 주제 줄이 없다
});

test('지난 입법예고 목록이 없으면 새 입법예고가 없다고 하지 않고 가려내지 못했다고 알린다', () => {
  const say = o => R.policyFieldLead(R.policyFieldFeed({...EMPTY, noticePrev: undefined, ...o})), BLIND = /새 국회 입법예고는 비교할 지난 목록이 없어 가려내지 못했습니다/;
  const a = say({notices: [notice('a', '20261223')]}), b = say({notices: [notice('a', '20270110')]}), c = say({notices: [notice('a', '20261223')], ordins});
  assert.equal(a.text, '7일 안에 마감되는 입법예고 1건(가장 빠른 것은 내일)이 있습니다');
  assert.equal(b.text, '7일 안에 마감되는 입법예고가 없습니다');
  assert.equal(c.text, '7일 안에 마감되는 입법예고 1건(가장 빠른 것은 내일), 새 자료 1건이 있습니다');
  for (const x of [a, b, c]) assert.match(x.notes.join(' '), BLIND);
  assert.doesNotMatch(say({noticePrev: ['a'], notices: [notice('a', '20261223')]}).notes.join(' '), BLIND);
  assert.doesNotMatch(say({notices: []}).notes.join(' '), BLIND); // 받은 입법예고가 0건이면 가려낼 것도 없다
});

test('새로 받는 중이거나 일부를 새로 받지 못했으면 옛 저장본만 보고 없다고 하지 않는다', () => {
  const say = (o, st) => R.policyFieldLead(R.policyFieldFeed({...EMPTY, ...o}), '받는 중', st), one = {notices: [notice('a', '20261223')], noticePrev: ['a']};
  assert.equal(say({}, {busy: true}).text, '최신 자료를 받는 중입니다');
  assert.equal(say(one, {busy: true}).text, '7일 안에 마감되는 입법예고 1건(가장 빠른 것은 내일)이 있습니다');
  assert.equal(say({...one, ordins}, {busy: true}).text, '7일 안에 마감되는 입법예고 1건(가장 빠른 것은 내일), 새 자료 1건이 있습니다'); // 건수를 말하는 문장은 그대로
  assert.match(say({...one, ordins}, {busy: true}).notes.join(' '), /최신 자료를 받는 중이라/);
  assert.equal(say({ordins}, {errs: ['국회 입법예고', '부처 입법예고']}).text, '새 자료 1건이 있습니다');
  assert.equal(say({}, {errs: ['국회 입법예고', '부처 입법예고']}).text, '입법예고를 새로 받지 못했습니다');
  const law = say({}, {errs: ['법령']});
  assert.equal(law.text, '7일 안에 마감되는 입법예고가 없습니다'); // 입법예고는 새로 받았으므로 말할 수 있다
  assert.match(law.notes.join(' '), /일부를 새로 받지 못해 예전 자료로 보여 드립니다\(법령\)/);
  assert.equal(say({}, {}).text, '7일 안에 마감되는 입법예고와 새 자료가 없습니다');
});

test('새 자료가 마감 목록에 이미 있으면 그 밖의 새 자료가 없다고 말한다', () => {
  assert.equal(lead({notices: [notice('a', '20261223')], noticePrev: []}), '7일 안에 마감되는 입법예고 1건(가장 빠른 것은 내일)이 있고, 그 밖의 새 자료는 없습니다');
  assert.equal(lead({notices: [notice('a', '20261223')], noticePrev: ['a'], bills: [{id: 'a', name: '예시 법률안 a', date: '20261221'}]}), '7일 안에 마감되는 입법예고 1건(가장 빠른 것은 내일)이 있고, 그 밖의 새 자료는 없습니다');
});

test('첫 화면: 받는 중·받기 실패를 알리고, 인구는 쓰는 자료의 실패를 본다', async () => {
  const {p, api, ctx} = await screen(), feeds = {notice: []};
  p.busy = 1;
  assert.match(api.polDashMode(ctx({feeds})), /id="polFfH">최신 자료를 받는 중입니다</);
  p.busy = 0; p.err['notice:청소년'] = '오류';
  assert.match(api.polDashMode(ctx({feeds})), /id="polFfH">국회 입법예고를 새로 받지 못했습니다<[\s\S]*예전 자료로 보여 드립니다\(국회 입법예고\)/);
  // 종류 이름과 오류 이름의 짝이 맞는지 하나씩 본다
  const all = {feeds: {notice: [], mnotice: [], council: [], grant: [], petition: [], report: [], gov: [], rule: [], expc: []}, bill: {rows: []}, law: {rows: []}};
  p.cache['ordin:bucheon:청소년'] = {rows: []};
  for (const [name, label] of [['bill:청소년', '법률안'], ['petition:청소년', '청원'], ['report:청소년', '연구보고서'], ['govall', '정부 발표'], ['law:청소년', '법령'], ['ordin:bucheon:청소년', '자치법규'], ['rule:청소년', '행정규칙'], ['expc:청소년', '법령해석'], ['mnotice:청소년', '부처 입법예고'], ['council', '부천시의회'], ['grantall', '공모사업']]) { p.err = {[name]: '오류'}; assert.ok(api.polDashMode(ctx(all)).includes(`보여 드립니다(${label}).`), label); }
  p.err = {};
  const pop = () => api.polDashMode(ctx()).match(/인구 <span>([^<]*)</)[1];
  p.err.popg = '오류'; assert.equal(pop(), '받는 중입니다'); // 청소년은 부천시 자료를 쓴다
  p.topic = 'senior'; assert.equal(pop(), '조회하지 못했습니다');
  p.err.popg = ''; p.err.pop = '오류'; assert.equal(pop(), '받는 중입니다');
});

test('첫 화면의 부천시 자치법규: 없으면 한 번만 받고, 누르면 저장 없이 화면만 부천시로 연다', async () => {
  const {p, env, acts, api, ctx} = await screen(), c = () => ctx({keys: {dataGo: 'k'}}), run = () => { env.later = []; api.polDashMode(c()); env.later.forEach(f => f()); return env.loads; };
  p.region = 'gyeonggi';
  assert.equal(run(), 1);
  p.tried.add('sig'); assert.equal(run(), 1); // 실패해도 같은 조건에서 되풀이하지 않는다
  p.tried.clear(); p.busy = 1; assert.equal(run(), 1);
  p.busy = 0; p.cache['ordin:bucheon:청소년'] = {sig: R.policyTopic('youth').words.join(','), at: Date.now(), rows: ordins};
  assert.equal(run(), 1);
  assert.match(api.polDashMode(c()), /data-act="polOrdinCity" data-v="library\|ordin\|">부천시 자치법규 <b>1<\/b>/);
  acts.polOrdinCity(null, 'library|ordin|');
  assert.deepEqual([p.region, p.mode, p.tab, env.saved], ['bucheon', 'library', 'ordin', []]);
});

test('받기: 시설·현장은 경기도를 골라도 부천시 자치법규를 함께 받고, 두 번 받지 않는다', async () => {
  const code = await src('policy.js'), calls = [], p = {topic: 'youth', role: 'field', region: 'gyeonggi', cache: {}, err: {}, tried: new Set(), busy: 0, custom: null};
  const env = {R, S: {policy: p, view: ''}, HOME_ACTS: {}, store: {get: k => (k === 'policyKeys' ? {dataGo: 'k'.repeat(64)} : null), set: () => true}, today: () => '2026-12-22', root: {}, $: () => null, window: {}, esc, ic: () => '', renderMain: () => {}, setInterval: () => 0, clearInterval: () => {}, calls};
  const api = new Function('env', `with (env) { ${code}
    const none = async () => ({ok: true, total: 0, rows: []});
    polBillsWord = polAsmFeed = polGovAll = polBenefitFeed = polRuleFeed = polPopLoad = none;
    polLawWord = async (kind, q) => { if (kind === 'ordin' && /^(부천시|경기도) /.test(q)) calls.push(q); return none(); };
    return {policyLoad, polTrySig}; }`)(env);
  const n = R.policyTopic('youth').words.length, count = () => ['부천시', '경기도'].map(r => calls.filter(q => q.startsWith(r)).length);
  await api.policyLoad(false);
  assert.deepEqual(count(), [n, n]);
  await api.policyLoad(false);
  assert.deepEqual(count(), [n, n], '6시간 안에는 다시 받지 않는다');
  const field = api.polTrySig(); p.role = 'plan';
  assert.notEqual(api.polTrySig(), field, '정책·기획에서 받은 뒤 시설·현장으로 바꾸면 한 번 더 받을 수 있다');
  p.cache = {}; calls.length = 0; await api.policyLoad(false);
  assert.deepEqual(count(), [0, n]);
  p.role = 'field'; p.region = 'bucheon'; p.cache = {}; calls.length = 0; await api.policyLoad(false);
  assert.deepEqual(count(), [n, 0]);
});

test('화면 위 알림: 못 받은 종류를 모두 말하고, 전에 받은 자료가 있는지와 까닭을 적는다', async () => {
  const {p, api, ctx} = await screen(), c = (o = {}) => ctx({region: {id: 'bucheon'}, ...o}), box = () => api.polFailBox(c());
  assert.equal(box(), '');
  // 종류 이름과 오류 이름의 짝을 하나씩 본다
  for (const [name, label] of [['bill:청소년', '법률안'], ['notice:청소년', '입법예고'], ['petition:청소년', '청원'], ['report:청소년', '연구보고서'], ['law:청소년', '법령'], ['ordin:bucheon:청소년', '자치법규'], ['rule:청소년', '행정규칙'], ['expc:청소년', '법령해석'], ['govall', '정부 발표'], ['benefit:청소년', '지원 서비스'], ['ythall', '온통청년'], ['facility', '청소년 시설'], ['cert', '인증 프로그램'], ['pop', '인구']]) {
    p.err = {[name]: '연결하지 못했습니다.'}; p.cache = {}; assert.match(box(), new RegExp(`${label}: 받아 둔 자료가 없습니다\\. 까닭: 연결하지 못했습니다\\. <button`), label);
    p.cache = {[name]: {at: 1, rows: []}}; assert.match(box(), new RegExp(`${label}: 전에 받은 자료\\(12/22 17:06\\)를 보여 드립니다`), label);
  }
  p.err = {'notice:청소년': '<b>오류', facility: '오류', cert: '오류'};
  assert.match(box(), /&lt;b&gt;오류 \/ 오류\. /);
  p.topic = 'senior'; assert.equal(box(), ''); // 다른 주제에서는 청소년 시설·인증을 말하지 않는다
  p.topic = 'youth'; p.role = 'public-management'; p.err = {pop: '오류', ythall: '오류'};
  assert.equal(api.polFailBox(c({topic: R.POLICY_TOPIC_MGMT})), '');
});

test('달별 흐름을 못 그릴 때: 이미 연결한 사람에게 키를 연결하라고 하지 않는다', async () => {
  const {p, env, api} = await screen();
  env.polCompareTopics = () => [R.policyTopic('youth'), R.policyTopic('housing')];
  assert.match(api.polTotalsChart(), /키를 연결하면 달별 추이/);
  env.keys = {assembly: 'x'}; p.err['bill:청소년'] = '응답 500';
  const h = api.polTotalsChart();
  assert.doesNotMatch(h, /키를 연결하면/); assert.match(h, /받지 못했습니다: 응답 500 <button[^>]*data-act="polRefresh"/);
  assert.match(h, /조회 못 함<\/text>[\s\S]*아직 받지 않음<\/text>/);
  p.busy = 1; assert.match(api.polTotalsChart(), /법률안을 받는 중입니다/);
});

test('카드가 말한 처리 결과로 목록을 열고, 다른 이동은 거르기를 남기지 않는다', async () => {
  const {p, env, acts} = await screen();
  env.POL_TABS.push(['bill', '법률안']); env.POL_GROUPS[0][1].push('bill');
  acts.polNarrGo(null, 'library|bill||계류 중'); assert.deepEqual([p.mode, p.tab, p.st], ['library', 'bill', '계류 중']);
  acts.polNarrGo(null, 'library|bill|'); assert.equal(p.st, '');
});

// ---- 부처 입법예고·부천시의회·공모사업을 함께 세는 첫 화면 ----
const min = (id, due, from, name = '예시 시행령 ' + id) => ({id, name, date: due, due, from, sub: '예시부', url: 'https://opinion.lawmaking.go.kr/gcom/ogLmPp/' + id});
const OLD_EXT = '확장 프로그램이 예전 판이라 이 자료를 받을 수 없습니다. GW 비서 확장을 최신 판으로 바꿔 주세요.';

test('입법예고는 국회·부처를 합쳐 세고 줄에는 나눠 적으며, 전체 단추는 여는 목록마다 건수가 맞는다', () => {
  const o = {notices: [notice('a', '20261223'), notice('b', '20261226'), notice('c', '20270110')], noticePrev: ['a', 'b', 'c'], mnotices: ['1', '2', '3', '4'].map(i => min(i, i === '4' ? '20270201' : '20261223', '20261101'))};
  const f = R.policyFieldFeed({...EMPTY, ...o});
  assert.equal(R.policyFieldLead(f).text, '7일 안에 마감되는 입법예고 5건(가장 빠른 것은 내일)이 있고, 새 자료는 없습니다');
  assert.deepEqual([f.due, f.nearN, f.items.map(x => x.when + x.kind.slice(0, 2)).join()], [5, 4, 'D-1국회,D-1부처,D-1부처,D-1부처,D-4국회']);
  assert.deepEqual(f.more, [['notice', '국회 입법예고', 3], ['mnotice', '부처 입법예고', 4]]);
  assert.equal(R.policyFieldFeed({...EMPTY, notices: [notice('7', '20261223', '같은 이름')], mnotices: [min('7', '20261223', '20261101', '같은 이름')]}).due, 2, '국회와 부처의 번호가 같아도 따로 센다');
});

test('입법예고를 한쪽만 받았으면 그 이름으로 말하고, 못 받은 쪽을 없다고 하지 않는다', () => {
  const say = (o, st, m, x) => { const r = R.policyFieldLead(R.policyFieldFeed({...EMPTY, ...o}), st, {m, ...x}); return [r.text, r.notes.join(' ')]; }, one = {notices: [notice('a', '20261223')], noticePrev: ['a'], mnotices: null};
  let [t, n] = say(one, '받는 중', '조회 못 함');
  assert.equal(t, '7일 안에 마감되는 국회 입법예고 1건(가장 빠른 것은 내일)이 있습니다'); assert.match(n, /^부처 입법예고는 조회하지 못해 세지 않았습니다\./);
  [t, n] = say({mnotices: null}, '받는 중', '받는 중');
  assert.equal(t, '7일 안에 마감되는 국회 입법예고가 없습니다'); assert.match(n, /부처 입법예고는 아직 받지 않아/);
  [t, n] = say({notices: null, mnotices: [min('1', T, '20261101')]}, '연결 필요');
  assert.equal(t, '7일 안에 마감되는 부처 입법예고 1건(가장 빠른 것은 오늘)이 있습니다'); assert.match(n, /국회 입법예고는 열린국회를 연결하면 함께 셉니다/);
  assert.equal(say({notices: null, mnotices: null}, '조회 못 함', '조회 못 함')[0], '입법예고를 조회하지 못했습니다');
  assert.match(say({notices: null, mnotices: null}, '연결 필요', '조회 못 함')[1], /부처 입법예고는 조회하지 못해/);
  // 한쪽만 예전 자료면 새로 받은 쪽만 없다고 말한다
  [t, n] = say({}, '받는 중', '받는 중', {errs: ['부처 입법예고']});
  assert.equal(t, '7일 안에 마감되는 국회 입법예고가 없습니다'); assert.match(n, /예전 자료로 보여 드립니다\(부처 입법예고\)/);
});

test('확장이 예전 판이면 국회 자료만으로 말하고, 못 받는 세 종류를 한마디로 묶는다', () => {
  const gone = {mnotices: null, council: null, grants: null}, r = R.policyFieldLead(R.policyFieldFeed({...EMPTY, ...gone, notices: [notice('a', '20261223')], noticePrev: ['a'], ordins}), '받는 중', {m: '확장 확인 필요'});
  assert.equal(r.text, '7일 안에 마감되는 국회 입법예고 1건(가장 빠른 것은 내일), 새 자료 1건이 있습니다');
  assert.equal(r.notes[0], '확장을 최신으로 바꾸면 부처 입법예고·부천시의회·공모사업도 함께 셉니다.');
  assert.doesNotMatch(r.notes.join(' '), /받지 못한 자료|조회하지 못해/);
  const zero = R.policyFieldLead(R.policyFieldFeed({...EMPTY, ...gone}), '받는 중', {m: '확장 확인 필요'}).text;
  assert.equal(zero, '7일 안에 마감되는 국회 입법예고가 없습니다', '못 받은 것이 있으면 새 자료가 없다고 하지 않는다');
});

test('첫 화면: 재단 관련 의안이 새 자료 맨 앞에 표시와 함께 나오고, 바로가기에 건수가 보인다', async () => {
  const {p, api, ctx} = await screen(), bill = (id, name, tag) => ({id, name, date: '20261221', tag, sub: '기타 · 예시위원회', url: 'https://council.bucheon.go.kr/x'});
  const feeds = {notice: [], mnotice: [min('1', '20261223', '20261221', '예시 <i>시행령')], council: [bill('10-2', '예시시 여성청소년재단 출연안', '재단'), bill('10-3', '예시 조례안', '')], grant: [{id: 'g', name: '무관 공모', from: '20261221', due: '', date: '20261221', tag: '', url: ''}]};
  const h = api.polDashMode(ctx({feeds}));
  assert.match(h, /id="polFfH">7일 안에 마감되는 입법예고 1건\(가장 빠른 것은 내일\), 새 자료 2건이 있습니다</);
  assert.match(h, /D-1<\/b> 부처 입법예고<\/span><span class="pol-t">예시 &lt;i&gt;시행령/);
  assert.match(h, /부천시의회<\/span><span class="pol-t"><span class="bdg check">재단<\/span> 예시시 여성청소년재단 출연안[\s\S]*예시 조례안/);
  assert.match(h, /data-k="부천시의회" data-s="부천시의회"/); assert.match(h, /data-k="부처 입법예고" data-s="국민참여입법센터"/);
  assert.match(h, /data-v="library\|council\|">부천시의회\(재단 관련 1건 포함\) <b>2<\/b>/); assert.match(h, /data-v="library\|grant\|">공모사업\(주제 관련 없음\) <b>1<\/b>/);
  assert.doesNotMatch(h, /무관 공모/); assert.doesNotMatch(h, BROKEN);
  assert.match(api.polDashMode(ctx({feeds: {council: []}})), />부천시의회 <b>0<\/b>/, '제목으로 못 찾은 것을 없다고 단정하지 않는다');
  assert.match(api.polDashMode(ctx()), />부천시의회<\/button><button[^>]*>공모사업<\/button>/, '못 받았으면 건수를 적지 않는다');
  p.err = {'mnotice:청소년': OLD_EXT, council: OLD_EXT, grantall: OLD_EXT};
  const old = api.polDashMode(ctx({keys: {assembly: 'x'}, feeds: {notice: [notice('a', '20261223')]}}));
  assert.match(old, /id="polFfH">7일 안에 마감되는 국회 입법예고 1건\(가장 빠른 것은 내일\)이 있습니다</); assert.match(old, /확장을 최신으로 바꾸면 부처 입법예고·부천시의회·부천시 공고·공모사업도 함께 셉니다/);
});

test('정책·기획의 새 자료 카드도 같은 규칙이고, 없을 때는 실제로 받은 종류만 말한다', async () => {
  const {p, env, api, ctx} = await screen(), draw = (feeds, o = {}) => api.polDashMode(ctx({feeds, ...o})).match(/<span>지난 방문 이후 새 자료[\s\S]*?<details/)[0];
  env.polCompareTopics = () => []; p.role = 'plan';
  const h = draw({notice: [], council: [{id: 'c', name: '예시청소년센터 위탁 동의안', date: '20261221', tag: '재단', sub: '', url: ''}], mnotice: [min('1', '20270120', '20261221')]});
  assert.match(h, /<span class="bdg info">부천시의회<\/span> <span class="bdg check">재단<\/span> 예시청소년센터[\s\S]*D-29[\s\S]*<span class="bdg info">부처 입법예고/);
  const none = draw({notice: [], mnotice: [], gov: []});
  assert.match(none, /받은 자료\(국회 입법예고·부처 입법예고·정부 발표\)에는 새로 나온 것이 없습니다/); assert.match(none, /아직 받지 못해 세지 않은 자료: 법률안, 청원,[^<]*부천시의회, 부천시 공고, 공모사업/);
  assert.match(draw({}), /아직 받은 자료가 없습니다/);
  p.snap = null; assert.match(draw({notice: [notice('a', '20270110')]}), /비교할 지난 목록이 없어 가려내지 못했습니다/);
});

test('화면 위 알림: 확장이 예전 판인 것은 오류가 아니라 한 줄 안내로 묶고, 진짜 실패와 섞이면 나눠 적는다', async () => {
  const {p, api, ctx} = await screen(), box = () => api.polFailBox(ctx({region: {id: 'bucheon'}}));
  p.err = {'mnotice:청소년': OLD_EXT, council: OLD_EXT, grantall: OLD_EXT};
  assert.equal(box(), '<p class="muted pol-note" role="status">GW 비서 확장을 최신으로 바꾸면 부처 입법예고, 부천시의회, 공모사업 자료도 볼 수 있습니다.</p>');
  p.err['bill:청소년'] = '응답 500';
  assert.match(box(), /새로 받지 못한 자료가 있습니다\.<\/b> 법률안: 받아 둔 자료가 없습니다\. 까닭: 응답 500\. GW 비서 확장을 최신으로 바꾸면 부처 입법예고, 부천시의회, 공모사업 자료도 볼 수 있습니다\. <button/);
  p.err = {council: '확장 프로그램이 응답하지 않습니다. GW 비서 확장을 최신 판으로 바꿔 주세요.'};
  assert.match(box(), /data-act="polRefresh"/, '응답이 없는 것은 다시 받아 볼 수 있다');
});
