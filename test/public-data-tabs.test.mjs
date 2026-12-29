// v1.182 설정 > 외부 연결 > 자동으로 받는 공개 자료: 기관→경로→화면 연결 지도(순수 함수, 경로별 차선)와 요약·탭·연결 지도 화면의 약속을 확인한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {outlookPublicMap} from '../src/live/outlook-model.mjs';

const root = new URL('../', import.meta.url);
const read = p => fs.readFile(new URL(p, root), 'utf8');
const tab = (m, id) => m.tabs.find(t => t.id === id);
const item = (m, tid, did) => tab(m, tid).items.find(i => i.id === did);
const lane = (m, id) => m.lanes.find(l => l.id === id);

test('탭은 경로 3개(공공데이터포털·열린국회정보·온통청년), 기관 3개(정책연구원·활동진흥원·상담복지개발원), 키 없는 3개(날씨·뉴스, 입법·의회·공모) 순서이고 짧은 이름이 있다', () => {
  const m = outlookPublicMap({});
  assert.deepEqual(m.tabs.map(t => t.id), ['dataGo', 'assembly', 'youth', 'nypi', 'kyci', 'kywa', 'weather', 'news', 'polsrc']);
  assert.deepEqual(m.tabs.map(t => t.kind), ['path', 'path', 'path', 'org', 'org', 'org', 'free', 'free', 'free']);
  assert.deepEqual(m.tabs.map(t => t.short), ['공공데이터포털', '열린국회정보', '온통청년', '정책연구원', '활동진흥원', '상담복지개발원', '날씨·공기질', '관련 뉴스', '입법·의회·공모']);
});

test('연결 지도의 짜임: 모든 자료는 있는 기관·경로·화면만 잇고, 모든 노드는 자료 하나 이상에 닿으며, 눌렀을 때 갈 탭이 실제로 있다', async () => {
  const m = outlookPublicMap({});
  const tabIds = new Set(m.tabs.map(t => t.id));
  for (const n of [...m.orgs, ...m.paths]) { assert.ok(tabIds.has(n.tab), `${n.id} → 없는 탭 ${n.tab}`); assert.ok(n.ds.length, `${n.id} 는 이어진 자료가 없음`); }
  for (const o of m.orgs) assert.ok(o.short && o.short.length <= 10, o.id + ' 짧은 이름');
  for (const s of m.screens) assert.ok(s.ds.length, `${s.id} 는 이어진 자료가 없음`);
  const orgIds = new Set(m.orgs.map(o => o.id)), pathIds = new Set(m.paths.map(p => p.id)), scrIds = new Set(m.screens.map(s => s.id));
  for (const d of m.datasets) { assert.ok(d.orgs.every(o => orgIds.has(o)), d.id + ' 기관'); assert.ok(pathIds.has(d.path), d.id + ' 경로'); assert.ok(d.screens.every(s => scrIds.has(s)), d.id + ' 화면'); }
  const pol = await read('src/live/wc/policy/policy.js'), line = pol.split('\n').find(l => l.includes('const POL_TABS = ')), polTabIds = new Set([...line.matchAll(/\['(\w+)',/g)].map(x => x[1]));
  assert.ok(polTabIds.size > 10);
  for (const s of m.screens) if (s.tab) assert.ok(polTabIds.has(s.tab), `${s.id} → 정책 동향에 없는 탭 ${s.tab}`);
});

test('차선: 경로마다 한 줄이고, 그 경로의 자료가 잇는 기관·화면만 담으며, 모든 자료는 자기 경로 차선에 정확히 한 번 나온다', () => {
  const m = outlookPublicMap({});
  assert.deepEqual(m.lanes.map(l => l.id), ['dataGo', 'assembly', 'youth', 'pub', 'direct', 'ext']);
  const seen = new Map();
  for (const l of m.lanes) for (const id of l.ds) seen.set(id, (seen.get(id) || 0) + 1);
  assert.equal(seen.size, m.datasets.length); assert.ok([...seen.values()].every(n => n === 1));
  assert.deepEqual(lane(m, 'pub').orgs.map(o => o.id), ['mogef', 'kyci', 'kywa'], '게시 파일 경로는 성평등가족부·활동진흥원·상담복지개발원이 들어온다');
  assert.deepEqual(lane(m, 'pub').screens.map(s => s.id), ['policy:kyci', 'policy:facility'].sort((a, b) => m.screens.findIndex(s => s.id === a) - m.screens.findIndex(s => s.id === b)));
  assert.deepEqual(lane(m, 'direct').screens.map(s => s.chip), ['홈 · 날씨 카드']);
  assert.deepEqual(lane(m, 'ext').orgs.map(o => o.short), ['정책브리핑', '구글 뉴스', '입법센터', '부천시의회', '보조금포털', '부천시청']);
  // 같은 기관·화면이 여러 차선에 나와도 칩의 자료는 그 차선 것만이다
  const mogefDataGo = lane(m, 'dataGo').orgs.find(o => o.id === 'mogef'), mogefPub = lane(m, 'pub').orgs.find(o => o.id === 'mogef');
  assert.deepEqual(mogefDataGo.ds.sort(), ['cert', 'fac-api', 'stat']); assert.deepEqual(mogefPub.ds, ['pub-fac']);
  assert.ok(lane(m, 'dataGo').screens.find(s => s.id === 'home:policy').ds.includes('pop'));
});

test('기관 탭: 정책연구원은 조사 문항, 활동진흥원은 신고·평가+게시 파일, 상담복지개발원은 게시 파일(시설·상담 통계)만 담는다', () => {
  const m = outlookPublicMap({});
  assert.deepEqual(tab(m, 'nypi').items.map(i => i.id), ['survey']);
  assert.deepEqual(tab(m, 'kyci').items.map(i => i.id).sort(), ['act-api', 'pub-fac', 'pub-kyci']);
  assert.deepEqual(tab(m, 'kywa').items.map(i => i.id).sort(), ['pub-fac', 'pub-kyci']);
  assert.deepEqual(item(m, 'kywa', 'pub-kyci').screens, ['policy:kyci']);
  assert.ok(item(m, 'nypi', 'survey').screens.includes('policy:survey'));
});

test('키가 없으면 키 경로 탭은 연결 안 됨, 날씨·뉴스·게시 파일은 받기 전(확인 전)이다', () => {
  const m = outlookPublicMap({});
  for (const id of ['dataGo', 'assembly', 'youth', 'nypi']) { assert.equal(tab(m, id).state, 'off', id); assert.equal(tab(m, id).label, '연결 안 됨'); assert.ok(tab(m, id).hint, id + ' 안내'); }
  assert.equal(tab(m, 'weather').label, '아직 받기 전'); assert.equal(tab(m, 'news').state, 'idle'); assert.equal(tab(m, 'kywa').state, 'idle');
  assert.equal(tab(m, 'kyci').state, 'idle', '활동진흥원: 신고·평가는 키가 필요해 꺼져 있고 게시 파일은 확인 전이라, 연결된 것이 아직 없다');
});

test('게시 파일 확인: 성공하면 연결됨과 사이트 갱신 시각, 실패하면 받지 못함(오류 글), 일부만 실패하면 일부 문제', () => {
  const ok = outlookPublicMap({pub: {'policy-kyci.json': {ok: true, at: 77}, 'kyci/fac.json.gz': {ok: true, at: 88}}});
  assert.equal(tab(ok, 'kywa').state, 'ok'); assert.equal(tab(ok, 'kywa').at, 88);
  assert.equal(lane(ok, 'pub').state, 'ok');
  assert.equal(tab(ok, 'kyci').state, 'warn'); assert.equal(tab(ok, 'kyci').label, '일부 연결 안 됨');
  assert.match(tab(ok, 'kyci').hint, /키가 필요한 자료: 수련활동 신고·시설 안전 평가/);
  const bad = outlookPublicMap({pub: {'policy-kyci.json': {ok: false, err: '응답 404'}, 'kyci/fac.json.gz': {ok: false, err: '시간 초과'}}});
  assert.equal(tab(bad, 'kywa').state, 'err'); assert.equal(item(bad, 'kywa', 'pub-kyci').error, '응답 404'); assert.equal(lane(bad, 'pub').state, 'err');
  const half = outlookPublicMap({pub: {'policy-kyci.json': {ok: true, at: 1}, 'kyci/fac.json.gz': {ok: false, err: '못 받음'}}});
  assert.equal(tab(half, 'kywa').state, 'warn'); assert.equal(tab(half, 'kywa').label, '일부 문제');
});

test('키가 있고 받았으면 연결됨, 묶음 일부 오류는 일부 문제, 전부 오류는 받지 못함, 같은 묶음 재시도 성공은 오류 아님', () => {
  const keys = {dataGo: true, assembly: true};
  const ok = outlookPublicMap({keys, cache: {'law:a': {ok: true, at: 100}, 'law:b': {ok: true, at: 300}, govall: {ok: true, at: 200}, 'bill:a': {ok: true, at: 50}}});
  assert.equal(item(ok, 'dataGo', 'law').at, 300); assert.equal(item(ok, 'dataGo', 'gov').state, 'ok'); assert.equal(item(ok, 'dataGo', 'ordin').state, 'idle');
  assert.equal(tab(ok, 'dataGo').state, 'ok'); assert.equal(tab(ok, 'assembly').at, 50);
  const warn = outlookPublicMap({keys, cache: {govall: {ok: true, at: 9}}, err: {'law:a': '오류 ' + 'x'.repeat(200)}});
  assert.equal(tab(warn, 'dataGo').state, 'warn'); assert.ok(item(warn, 'dataGo', 'law').error.length <= 80);
  assert.equal(tab(outlookPublicMap({keys: {dataGo: true}, err: {govall: '실패'}}), 'dataGo').state, 'warn', '다른 자료는 아직 받기 전이어도 연결된 키가 있으니 일부 문제로 본다');
  assert.equal(item(outlookPublicMap({keys, cache: {govall: {ok: true, at: 9}}, err: {govall: ''}}), 'dataGo', 'gov').state, 'ok');
});

test('키만 연결된 정책연구원 조사 문항은 연결됨(검색할 때만 받음), 시설 묶음은 성평등가족부·활동진흥원 두 자료가 같은 결과를 쓴다', () => {
  const m = outlookPublicMap({keys: {dataGo: true}, cache: {facility: {ok: true, at: 5}}});
  assert.equal(item(m, 'nypi', 'survey').state, 'ok'); assert.equal(item(m, 'nypi', 'survey').onDemand, true); assert.equal(tab(m, 'nypi').state, 'ok');
  assert.equal(item(m, 'kyci', 'act-api').at, 5); assert.equal(item(m, 'dataGo', 'fac-api').at, 5);
});

test('온통청년은 키가 있어도 확장이 예전 판이면 확장 업데이트 필요, 날씨·뉴스는 받은 기록·실패에 따라 달라진다', () => {
  assert.equal(tab(outlookPublicMap({keys: {youth: true}, ext: {youth: false}}), 'youth').label, '확장 업데이트 필요');
  assert.equal(tab(outlookPublicMap({keys: {youth: true}, cache: {ythall: {ok: true, at: 5}}, ext: {youth: true}}), 'youth').state, 'ok');
  assert.equal(tab(outlookPublicMap({wx: {at: 5}, news: {q: {at: 7}}}), 'weather').state, 'ok');
  assert.equal(tab(outlookPublicMap({wx: {at: 5}, wxErr: '실패'}), 'weather').label, '일부 문제');
  assert.equal(tab(outlookPublicMap({wxErr: '실패'}), 'weather').label, '받지 못함');
  assert.equal(tab(outlookPublicMap({newsErr: '실패'}), 'news').label, '받지 못함');
  assert.equal(tab(outlookPublicMap({news: {a: {at: 3}, b: {at: 9}}}), 'news').at, 9);
});

test('노드 상태: 차선 칩은 그 차선 자료의 합, 기관·화면(전체)은 모든 자료의 합이다', () => {
  const m = outlookPublicMap({keys: {dataGo: true}, cache: {facility: {ok: true, at: 5}}, pub: {'kyci/fac.json.gz': {ok: true, at: 1}, 'policy-kyci.json': {ok: false, err: '못 받음'}}});
  const org = id => m.orgs.find(o => o.id === id), scr = id => m.screens.find(s => s.id === id);
  assert.equal(scr('policy:facility').state, 'ok');
  assert.equal(scr('policy:kyci').state, 'err');
  assert.equal(org('kywa').state, 'warn');
  assert.equal(org('assembly').state, 'off');
  const pubKyci = lane(m, 'pub').screens.find(s => s.id === 'policy:kyci'); assert.deepEqual(pubKyci.ds, ['pub-kyci']); assert.equal(pubKyci.state, 'err');
  assert.equal(lane(m, 'pub').screens.find(s => s.id === 'policy:facility').state, 'ok', '시설 목록 파일은 받았으니 이 차선의 시설 칩은 연결됨');
  assert.equal(lane(m, 'dataGo').state, 'ok');
});

test('둘러보기는 모든 노드를 예시 자료로 표시한다', () => {
  const m = outlookPublicMap({demo: true});
  for (const n of [...m.tabs, ...m.orgs, ...m.paths, ...m.screens, ...m.lanes]) assert.equal(n.state, 'demo', n.id);
});

test('화면: 요약·탭·차선 연결 지도의 역할과 상호작용, 다시 계산하지 않는 강조, 그림·크기 측정 없음, 방향키, 처리기, 영역 공개 이름', async () => {
  const ec = await read('src/live/wc/settings/external-conn.js');
  assert.match(ec, /role="tablist"[^>]*data-pubtabs/);
  assert.match(ec, /role="tab"[^>]*aria-selected="\$\{t\.id === cur\.id\}"[^>]*aria-controls="xcPanel"/);
  assert.match(ec, /role="tabpanel" id="xcPanel" aria-labelledby/);
  assert.match(ec, /R\.outlookPublicMap\(/);
  assert.match(ec, /class="xc-sum" role="group" aria-label="연결 요약"/);
  assert.match(ec, /class="xc-lane st-\$\{l\.state\}" data-ds=/);
  assert.match(ec, /class="xc-nd st-\$\{n\.state\}" data-ds=/);
  assert.match(ec, /aria-label="\$\{esc\(n\.name\)\}, \$\{esc\(n\.label\)\}"/);
  assert.match(ec, /box\.addEventListener\('pointerover', on\); box\.addEventListener\('focusin', on\)/);
  assert.doesNotMatch(ec, /ResizeObserver|createElementNS|getBoundingClientRect/, '차선 배치는 CSS 만으로 하고 크기를 재거나 그림을 그리지 않는다');
  const tabFn = ec.slice(ec.indexOf('function extConnPubTab'), ec.indexOf('function extConnShow'));
  assert.doesNotMatch(tabFn, /xcMapCompute/, '탭을 옮길 때는 지도를 다시 계산하지 않는다');
  assert.match(ec, /H\.polNarrGo\(null, s\.tab \? 'library\|' \+ s\.tab : 'local\|\|pop'\)/, '정책 동향 화면은 자료 모드로 연다');
  assert.match(ec, /if \(\+\+tries < 25\) setTimeout\(run, 120\)/, '정책 묶음이 올 때까지 기다린다');
  assert.match(ec, /method: 'HEAD'[^}]*credentials: 'omit'/);
  assert.match(ec, /Date\.now\(\) - EXTC\.pubAt < 30 \* 60000/);
  assert.match(ec, /keys: \{dataGo: has\(k\.dataGo\), assembly: has\(k\.assembly\), youth: has\(k\.youth\)\}/, '키 값 자체는 넘기지 않고 있음 여부만 넘긴다');
  const acts = await read('src/live/wc/settings/actions.js');
  for (const a of ['extConnPubTab', 'extConnShow']) assert.match(acts, new RegExp('HOME_ACTS\\.' + a + ' = '));
  const keys = await read('src/live/wc/core/timers-keys.js'); assert.match(keys, /closest\('\[data-pubtabs\]'\)/);
  const areas = JSON.parse(await read('src/live/wc/areas.json')).areas;
  assert.ok(!areas.policy.exports.includes('policyStatusInput')); assert.ok(areas.outlook.exports.includes('outlookStatusInput'));
  const css = await read('src/live/wc.css');
  assert.match(css, /@media\(prefers-reduced-motion:no-preference\)\{\.wc \.xc-lane\.hl \.xc-ln\{[^}]*animation:xcFlow/);
  assert.match(css, /@media\(prefers-reduced-motion:reduce\)\{\.wc \.xc-lane,\.wc \.xc-nd,\.wc \.xc-hub,\.wc \.xc-tab,\.wc \.xc-scr,\.wc \.xc-ln\{transition:none\}/);
  assert.match(css, /@container \(max-width:640px\)\{\.wc \.xc-lh\{display:none\}/, '좁은 폭에서는 차선이 세로로 쌓인다');
  assert.match(css, /\.wc \.xc-mapbox\.has-hl \.xc-lane:not\(\.hl\)\{opacity:/);
  assert.match(css, /\.wc \.xc-lane:not\(\.sel\) \.xc-grp\{display:none\}/, '좁은 폭에서는 고른 탭의 차선만 펼친다');
  assert.match(ec, /function xcMapSel\(\)/); assert.match(tabFn, /xcMapSel\(\)/);
});
