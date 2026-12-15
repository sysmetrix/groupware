// v1.180 설정 > 외부 연결 > 자동으로 받는 공개 자료: 기관→경로→화면 연결 지도(순수 함수)와 탭·연결도 화면의 약속을 확인한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {outlookPublicMap} from '../src/live/outlook-model.mjs';

const root = new URL('../', import.meta.url);
const read = p => fs.readFile(new URL(p, root), 'utf8');
const tab = (m, id) => m.tabs.find(t => t.id === id);
const item = (m, tid, did) => tab(m, tid).items.find(i => i.id === did);

test('탭은 경로 3개(공공데이터포털·열린국회정보·온통청년), 기관 3개(정책연구원·활동진흥원·상담복지개발원), 키 없는 2개(날씨·뉴스) 순서다', () => {
  const m = outlookPublicMap({});
  assert.deepEqual(m.tabs.map(t => t.id), ['dataGo', 'assembly', 'youth', 'nypi', 'kyci', 'kywa', 'weather', 'news']);
  assert.deepEqual(m.tabs.map(t => t.kind), ['path', 'path', 'path', 'org', 'org', 'org', 'free', 'free']);
});

test('연결 지도의 짜임: 모든 자료는 있는 기관·경로·화면만 잇고, 모든 노드는 자료 하나 이상에 닿으며, 눌렀을 때 갈 탭이 실제로 있다', async () => {
  const m = outlookPublicMap({});
  const tabIds = new Set(m.tabs.map(t => t.id));
  for (const n of [...m.orgs, ...m.paths]) { assert.ok(tabIds.has(n.tab), `${n.id} → 없는 탭 ${n.tab}`); assert.ok(n.ds.length, `${n.id} 는 이어진 자료가 없음`); }
  for (const s of m.screens) assert.ok(s.ds.length, `${s.id} 는 이어진 자료가 없음`);
  const orgIds = new Set(m.orgs.map(o => o.id)), pathIds = new Set(m.paths.map(p => p.id)), scrIds = new Set(m.screens.map(s => s.id));
  for (const d of m.datasets) { assert.ok(d.orgs.every(o => orgIds.has(o)), d.id + ' 기관'); assert.ok(pathIds.has(d.path), d.id + ' 경로'); assert.ok(d.screens.every(s => scrIds.has(s)), d.id + ' 화면'); }
  const nodeIds = new Set([...m.orgs.map(o => 'o:' + o.id), ...m.paths.map(p => 'p:' + p.id), ...m.screens.map(s => 's:' + s.id)]);
  for (const e of m.edges) { assert.ok(nodeIds.has(e.from) && nodeIds.has(e.to), `${e.from}>${e.to}`); assert.ok(e.ds.length); }
  const pol = await read('src/live/wc/policy/policy.js'), line = pol.split('\n').find(l => l.includes('const POL_TABS = ')), polTabIds = new Set([...line.matchAll(/\['(\w+)',/g)].map(x => x[1]));
  assert.ok(polTabIds.size > 10);
  for (const s of m.screens) if (s.tab) assert.ok(polTabIds.has(s.tab), `${s.id} → 정책 동향에 없는 탭 ${s.tab}`);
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
  assert.equal(item(ok, 'kywa', 'pub-kyci').state, 'ok');
  assert.equal(tab(ok, 'kyci').state, 'warn'); assert.equal(tab(ok, 'kyci').label, '일부 연결 안 됨');
  assert.match(tab(ok, 'kyci').hint, /키가 필요한 자료: 수련활동 신고·시설 안전 평가/);
  const bad = outlookPublicMap({pub: {'policy-kyci.json': {ok: false, err: '응답 404'}, 'kyci/fac.json.gz': {ok: false, err: '시간 초과'}}});
  assert.equal(tab(bad, 'kywa').state, 'err'); assert.equal(item(bad, 'kywa', 'pub-kyci').error, '응답 404');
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

test('노드·줄 상태: 기관은 자기 자료의 합, 화면은 그 화면을 채우는 자료의 합, 줄은 그 줄에 놓인 자료의 합이다', () => {
  const m = outlookPublicMap({keys: {dataGo: true}, cache: {facility: {ok: true, at: 5}}, pub: {'kyci/fac.json.gz': {ok: true, at: 1}, 'policy-kyci.json': {ok: false, err: '못 받음'}}});
  const org = id => m.orgs.find(o => o.id === id), scr = id => m.screens.find(s => s.id === id);
  assert.equal(scr('policy:facility').state, 'ok');
  assert.equal(scr('policy:kyci').state, 'err');
  assert.equal(org('kywa').state, 'warn');
  assert.equal(org('assembly').state, 'off');
  const e = m.edges.find(x => x.from === 'p:pub' && x.to === 's:policy:kyci'); assert.deepEqual(e.ds, ['pub-kyci']); assert.equal(e.state, 'err');
  assert.equal(m.edges.filter(x => x.to === 'p:pub').length, 3, '게시 파일 경로는 성평등가족부·상담복지개발원·활동진흥원 세 기관에서 들어온다');
});

test('둘러보기는 모든 노드를 예시 자료로 표시한다', () => {
  const m = outlookPublicMap({demo: true});
  for (const n of [...m.tabs, ...m.orgs, ...m.paths, ...m.screens]) assert.equal(n.state, 'demo', n.id);
});

test('화면: 탭·탭 패널·연결도 역할, 노드 상호작용(가리키기·초점·누르기), 다시 계산하지 않는 강조, 방향키, 처리기, 영역 공개 이름', async () => {
  const ec = await read('src/live/wc/settings/external-conn.js');
  assert.match(ec, /role="tablist"[^>]*data-pubtabs/);
  assert.match(ec, /role="tab"[^>]*aria-selected="\$\{t\.id === cur\.id\}"[^>]*aria-controls="xcPanel"/);
  assert.match(ec, /role="tabpanel" id="xcPanel" aria-labelledby/);
  assert.match(ec, /R\.outlookPublicMap\(/);
  assert.match(ec, /<details class="xc-map" open>/);
  assert.match(ec, /class="xc-node st-\$\{n\.state\}" data-k=/);
  assert.match(ec, /aria-label="\$\{esc\(n\.name\)\}, \$\{esc\(n\.label\)\}/);
  assert.match(ec, /box\.addEventListener\('pointerover', on\); box\.addEventListener\('focusin', on\)/);
  assert.match(ec, /new ResizeObserver\(/);
  const tabFn = ec.slice(ec.indexOf('function extConnPubTab'), ec.indexOf('function extConnShow'));
  assert.doesNotMatch(tabFn, /xcMapCompute|xcMapLayout/, '탭을 옮길 때는 지도를 다시 계산·배치하지 않는다');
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
  assert.match(css, /@media\(prefers-reduced-motion:reduce\)\{\.wc \.xc-tab\{transition:none\}[^}]*\}[^}]*\.wc \.xc-node,\.wc \.xc-edge,\.wc \.xc-scr\{transition:none\}\}/);
  assert.match(css, /\.wc \.xc-mapbox\.has-hl \.xc-edge\.hl\{/);
});
