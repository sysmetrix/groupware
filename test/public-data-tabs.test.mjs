// v1.179 설정 > 외부 연결 > 자동으로 받는 공개 자료 탭: 연결 상태 계산(순수 함수)과 화면 약속을 확인한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {outlookPublicStatus} from '../src/live/outlook-model.mjs';

const root = new URL('../', import.meta.url);
const read = p => fs.readFile(new URL(p, root), 'utf8');
const by = (tabs, id) => tabs.find(t => t.id === id);

test('탭은 출처 다섯 개(공공데이터포털·열린국회정보·온통청년·날씨·뉴스) 순서로 나온다', () => {
  assert.deepEqual(outlookPublicStatus({}).map(t => t.id), ['dataGo', 'assembly', 'youth', 'weather', 'news']);
});

test('키가 없으면 연결 안 됨, 날씨·뉴스는 받은 기록이 없으면 연결됨이라 하지 않고 아직 받기 전이라 한다', () => {
  const t = outlookPublicStatus({});
  for (const id of ['dataGo', 'assembly', 'youth']) { assert.equal(by(t, id).state, 'off'); assert.equal(by(t, id).label, '연결 안 됨'); assert.ok(by(t, id).hint, id + ' 안내'); }
  assert.equal(by(t, 'weather').state, 'idle'); assert.equal(by(t, 'weather').label, '아직 받기 전');
  assert.equal(by(t, 'news').state, 'idle');
});

test('키가 있고 묶음이 받아졌으면 연결됨과 마지막 받은 시각, 묶음별 상태를 보인다', () => {
  const t = by(outlookPublicStatus({keys: {dataGo: true, assembly: true}, cache: {'law:a': {ok: true, at: 100}, 'law:b': {ok: true, at: 300}, govall: {ok: true, at: 200}, 'bill:a': {ok: true, at: 50}}}), 'dataGo');
  assert.equal(t.state, 'ok'); assert.equal(t.label, '연결됨'); assert.equal(t.at, 300);
  assert.equal(t.items.find(i => i.id === 'law').at, 300);
  assert.equal(t.items.find(i => i.id === 'govall').state, 'ok');
  assert.equal(t.items.find(i => i.id === 'facility').state, 'idle', '받은 기록이 없는 묶음은 아직 받지 않음');
});

test('일부 묶음이 오류면 일부 받지 못함, 전부 오류면 받지 못함이고 오류 글을 80자까지 보인다', () => {
  const warn = by(outlookPublicStatus({keys: {dataGo: true}, cache: {govall: {ok: true, at: 9}}, err: {'law:a': '오류 ' + 'x'.repeat(200)}}), 'dataGo');
  assert.equal(warn.state, 'warn'); assert.equal(warn.label, '일부 받지 못함');
  assert.ok(warn.items.find(i => i.id === 'law').error.length <= 80);
  const err = by(outlookPublicStatus({keys: {dataGo: true}, err: {govall: '실패'}}), 'dataGo');
  assert.equal(err.state, 'err'); assert.equal(err.label, '받지 못함');
});

test('같은 묶음을 다시 받아 성공하면(오류 글이 비면) 오류로 보지 않는다', () => {
  const t = by(outlookPublicStatus({keys: {dataGo: true}, cache: {govall: {ok: true, at: 9}}, err: {govall: ''}}), 'dataGo');
  assert.equal(t.state, 'ok');
});

test('온통청년은 키가 있어도 확장이 예전 판이면 확장 업데이트 필요로 알린다', () => {
  const t = by(outlookPublicStatus({keys: {youth: true}, ext: {youth: false}}), 'youth');
  assert.equal(t.label, '확장 업데이트 필요'); assert.equal(t.state, 'warn');
  assert.equal(by(outlookPublicStatus({keys: {youth: true}, cache: {ythall: {ok: true, at: 5}}, ext: {youth: true}}), 'youth').state, 'ok');
});

test('날씨·뉴스: 받았으면 연결됨, 받았는데 최근 실패했으면 최근 갱신 실패, 한 번도 못 받았으면 받지 못함', () => {
  assert.equal(by(outlookPublicStatus({wx: {at: 5}, news: {q: {at: 7}}}), 'weather').state, 'ok');
  assert.equal(by(outlookPublicStatus({wx: {at: 5}, wxErr: '실패'}), 'weather').label, '최근 갱신 실패');
  assert.equal(by(outlookPublicStatus({wxErr: '실패', newsErr: '실패'}), 'weather').state, 'err');
  assert.equal(by(outlookPublicStatus({newsErr: '실패'}), 'news').label, '받지 못함');
  assert.equal(by(outlookPublicStatus({news: {a: {at: 3}, b: {at: 9}}}), 'news').at, 9);
});

test('둘러보기는 예시 자료로 표시한다', () => {
  for (const t of outlookPublicStatus({demo: true})) { assert.equal(t.state, 'demo'); assert.equal(t.label, '예시 자료'); }
});

test('화면: 탭 목록·탭 패널 역할, 선택 상태, 방향키, 키 넣기 연결, 값 이스케이프, 영역 공개 이름', async () => {
  const ec = await read('src/live/wc/settings/external-conn.js');
  assert.match(ec, /role="tablist"[^>]*data-pubtabs/);
  assert.match(ec, /role="tab"[^>]*aria-selected="\$\{t\.id === cur\.id\}"[^>]*aria-controls="xcPanel"/);
  assert.match(ec, /role="tabpanel" id="xcPanel" aria-labelledby/);
  assert.match(ec, /data-act="polConnOpen" data-v="\$\{cur\.id\}"/);
  assert.match(ec, /R\.outlookPublicStatus\(/);
  assert.doesNotMatch(ec, /공개 자료\(자동 연결\)/);
  const acts = await read('src/live/wc/settings/actions.js'); assert.match(acts, /HOME_ACTS\.extConnPubTab = /);
  const keys = await read('src/live/wc/core/timers-keys.js'); assert.match(keys, /closest\('\[data-pubtabs\]'\)/);
  const areas = JSON.parse(await read('src/live/wc/areas.json')).areas;
  assert.ok(!areas.policy.exports.includes('policyStatusInput'), '정책 묶음의 공개 이름은 늘리지 않는다'); assert.ok(areas.outlook.exports.includes('outlookStatusInput'));
  assert.match(ec, /keys: \{dataGo: has\(k\.dataGo\), assembly: has\(k\.assembly\), youth: has\(k\.youth\)\}/, '키 값 자체는 넘기지 않고 있음 여부만 넘긴다');
  const css = await read('src/live/wc.css'); assert.match(css, /@media\(prefers-reduced-motion:reduce\)\{\.wc \.xc-tab\{transition:none\}/);
});
