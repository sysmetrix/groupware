import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync, statSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

// v1.110.5 홈 관련 뉴스가 안 뜨던 원인: 받기·재시도 코드가 한 줄 주석 안에 '\n' 글자로 들어가 통째로 실행되지 않았다(v1.108.0).
const root = fileURLToPath(new URL('../src/live/wc/', import.meta.url));
const walk = d => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : p.endsWith('.js') ? [p] : []; });

test('한 줄 주석 안에 코드 줄이 \\n 글자로 섞여 들어간 곳이 없다', () => {
  const bad = [];
  for (const f of walk(root)) readFileSync(f, 'utf8').split('\n').forEach((l, i) => { if (/^\s*\/\/.*\\n\s{2,}(let|const|for|if|await|try|return|function|async)\b/.test(l)) bad.push(`${f.slice(root.length)}:${i + 1}`); });
  assert.deepEqual(bad, []);
});

// v1.143: 한 경로(rss2json)의 하루 한도(429)에 걸려 계속 '혼잡합니다'만 뜨던 것을, 두 경로를 동시에 받아 먼저 온 쪽을 쓰도록 바꿨다.
const loadCode = () => { const s = readFileSync(new URL('../src/live/wc/outlook/outlook.js', import.meta.url), 'utf8'); return s.slice(s.indexOf('  const OL_NEWS_SRC'), s.indexOf('  function outlookNewsHtml()')); };
const NOW_RSS = () => { const d = new Date(Date.now() - 3600_000).toUTCString(); return '<?xml version="1.0"?><rss version="2.0"><channel><title>t</title><item><title>청소년 정책 발표 - 연합뉴스</title><link>https://n.example/1</link><pubDate>' + d + '</pubDate><source url="https://x">연합뉴스</source></item></channel></rss>'; };
const JSON_FEED = () => ({status: 'ok', items: [{title: '청소년 정책 발표 - 연합뉴스', link: 'https://n.example/1', pubDate: new Date(Date.now() - 3600_000).toISOString().replace('T', ' ').slice(0, 19)}]});
async function runNews({xml, json, scope = 'nation', hang = false, ext = null, query = () => '청소년'} = {}) {
  const vm = await import('node:vm'), model = await import('../src/live/outlook-model.mjs');
  const o = {news: {}, newsBusy: false, newsErr: '', scope}, calls = [], timers = [];
  // v1.150 확장 직접 받기: ext = null(확장 예전 판) | {ok, text|error}(확장 답)
  const handlers = [];
  const win = {addEventListener: (t, fn) => { if (t === 'message') handlers.push(fn); }, removeEventListener: (t, fn) => { const i = handlers.indexOf(fn); if (i >= 0) handlers.splice(i, 1); },
    postMessage: m => { if (m.bwyfgw !== 'news-read') return; calls.push('ext:' + m.query); setTimeout(() => handlers.slice().forEach(h => h({source: win, data: Object.assign({bwyfgw: 'news-reply', id: m.id, type: 'result'}, ext)})), 0); }};
  const ctx = {R: model, S: {view: 'home'}, window: win, location: {origin: 'https://gw.bwyf.or.kr'}, document: {documentElement: {getAttribute: k => (k === 'data-bwyfgw-news' && ext ? '1' : null)}}, outlookState: () => o, newsQueryNow: () => ({query: query(), label: '청소년'}), olRepaint() {}, olSave() {}, logError() {}, olDemoNews: () => [], clearTimeout() {},
    olGetText: async url => { calls.push('xml:' + url); if (hang) return new Promise(() => {}); return typeof xml === 'function' ? xml(calls) : (xml || {error: '연결하지 못했습니다.'}); },
    olGet: async url => { calls.push('json:' + url); return typeof json === 'function' ? json(calls) : (json || {error: '연결하지 못했습니다.'}); },
    setTimeout: (fn, ms) => { timers.push(ms); if (ms <= 3000) fn(); return timers.length; }, Date, Promise, Math};
  vm.createContext(ctx); vm.runInContext(loadCode() + '\nthis.load = newsLoad; this.race = olNewsRace;', ctx);
  await ctx.load(true);
  return {o, calls, timers};
}

test('v1.210.3: 받는 동안 범위를 바꾸면 끝난 뒤 새 범위도 받는다', async () => {
  let q = '청소년';
  const r = await runNews({xml: {text: NOW_RSS()}, json: () => { q = '부천 청소년'; return {body: JSON_FEED()}; }, query: () => q});
  for (let i = 0; i < 20 && !r.o.news['부천 청소년']; i++) await new Promise(x => setTimeout(x, 5));
  assert.deepEqual(Object.keys(r.o.news).sort(), ['부천 청소년', '청소년']); assert.equal(r.o.newsBusy, false);
});

test('뉴스 받기: 두 경로를 동시에 받는다(원문 XML과 JSON, 같은 Google 뉴스 검색)', async () => {
  const r = await runNews({xml: {text: NOW_RSS()}, json: {body: JSON_FEED()}});
  assert.equal(r.calls.length, 2); assert.ok(r.calls.some(c => c.startsWith('xml:https://api.allorigins.win/raw?url=')) && r.calls.some(c => c.startsWith('json:https://api.rss2json.com/')));
  assert.equal(r.o.newsErr, ''); assert.equal(r.o.news['청소년'].rows.length, 1); assert.equal(r.o.newsBusy, false);
});

test('뉴스 받기: rss2json 이 하루 한도(429)여도 다른 경로가 받아 목록이 채워진다(원래 문제)', async () => {
  const r = await runNews({xml: {text: NOW_RSS()}, json: {error: '응답 429'}});
  assert.equal(r.o.newsErr, ''); assert.equal(r.o.news['청소년'].rows[0].title, '청소년 정책 발표'); assert.match(r.o.news['청소년'].via, /allorigins/);
  assert.equal(r.calls.length, 2, '성공했으니 다시 시도하지 않는다');
});

test('뉴스 받기: 반대로 allorigins 가 막혀도 rss2json 이 받는다. 한도 응답(JSON 오류)은 실패로 본다', async () => {
  const a = await runNews({xml: {error: '응답 500'}, json: {body: JSON_FEED()}});
  assert.equal(a.o.newsErr, ''); assert.match(a.o.news['청소년'].via, /rss2json/);
  const b = await runNews({xml: {error: '응답 500'}, json: {body: {status: 'error', message: "You have reached today's limit of new feeds"}}});
  assert.match(b.o.newsErr, /2개 경로가 모두 응답하지 않았습니다/); assert.match(b.o.newsErr, /하루 한도에 걸림/);
});

test('뉴스 받기: 한 경로가 끝없이 늦어도 먼저 온 쪽을 바로 쓴다', async () => {
  const r = await runNews({xml: () => new Promise(() => {}), json: {body: JSON_FEED()}});
  assert.equal(r.o.newsErr, ''); assert.equal(r.o.news['청소년'].rows.length, 1);
});

test('뉴스 받기: 모두 실패하면 잠깐 뒤 한 번 더 받고, 그래도 안 되면 경로별 이유를 보이고 40초 뒤 자동 재시도를 잡는다(받아 둔 목록은 건드리지 않음)', async () => {
  const r = await runNews({xml: {error: '응답 503'}, json: {error: '응답 429'}});
  assert.equal(r.calls.length, 4, '두 경로 × 두 번'); assert.match(r.o.newsErr, /경로 1\(allorigins\): 응답 503/); assert.match(r.o.newsErr, /경로 2\(rss2json\): 응답 429/);
  assert.equal(r.o.news['청소년'], undefined); assert.equal(r.o.newsRetryN, 1); assert.ok(r.timers.includes(40000), '40초 뒤 자동 재시도'); assert.equal(r.o.newsBusy, false);
  assert.doesNotMatch(r.o.newsErr, /혼잡/); // 원인을 모르는 '혼잡' 대신 어느 경로가 왜 안 됐는지 말한다
});

test('뉴스 받기: 모든 경로가 정상이지만 기사가 0건이면 오류가 아니라 기사 없음(빈 목록)으로 둔다', async () => {
  const r = await runNews({xml: {text: '<rss version="2.0"><channel><title>t</title></channel></rss>'}, json: {body: {status: 'ok', items: []}}});
  assert.equal(r.o.newsErr, ''); assert.equal(r.o.news['청소년'].rows.length, 0);
});

test('뉴스 받기: 정부 발표 범위는 언론 뉴스 경로를 부르지 않는다(정책 동향의 policyGovRefresh 가 받는다, v1.212)', async () => {
  const r = await runNews({scope: 'gov', xml: {text: NOW_RSS()}, json: {body: JSON_FEED()}});
  assert.equal(r.calls.length, 0);
});

test('뉴스 화면: 정책 뉴스·부천 소식·정부 발표 세 범위, 실패하면 경로별 이유와 정부 발표 대체·다시 받기·자동 재시도 안내', () => {
  const s = readFileSync(new URL('../src/live/wc/outlook/outlook.js', import.meta.url), 'utf8');
  assert.match(s, /\['gov', '정부 발표'\]/); assert.match(s, /policyGovRefresh\(force\)/); assert.match(s, /언론 뉴스를 지금 받지 못해 정부 공식 발표\(정책브리핑\)를 대신 보여 드립니다/);
  assert.match(s, /40초 뒤 자동으로 다시 받습니다/); assert.match(s, /data-act="newsRefresh">지금 다시 받기/); assert.match(s, /뉴스를 두 경로로 동시에 받는 중입니다/);
  assert.match(s, /\['nation', 'local', 'gov'\]\.includes\(v\)/); assert.doesNotMatch(s, /잠시 혼잡합니다/);
});

test('뉴스 받기(확장): 확장이 직접 받으면 중계 사이트는 부르지 않는다', async () => {
  const r = await runNews({ext: {ok: true, text: NOW_RSS()}, xml: {error: '응답 500'}, json: {error: '응답 429'}});
  assert.deepEqual(r.calls, ['ext:청소년']); assert.equal(r.o.newsErr, ''); assert.equal(r.o.news['청소년'].rows.length, 1); assert.match(r.o.news['청소년'].via, /확장/);
});

test('뉴스 받기(확장): 확장이 못 받으면 중계 사이트 두 곳으로 이어 받고, 모두 안 되면 확장 쪽 이유도 보인다', async () => {
  const a = await runNews({ext: {ok: false, error: 'http-503'}, xml: {text: NOW_RSS()}, json: {error: '응답 429'}});
  assert.equal(a.o.newsErr, ''); assert.match(a.o.news['청소년'].via, /allorigins/);
  const b = await runNews({ext: {ok: false, error: 'failed'}, xml: {error: '응답 500'}, json: {error: '응답 429'}});
  assert.match(b.o.newsErr, /3개 경로가 모두 응답하지 않았습니다/); assert.match(b.o.newsErr, /경로 0\(확장 직접\): 확장이 받지 못함/);
});

test('뉴스 받기(확장): 확장이 받은 결과가 기사 0건이면 기사 없음으로 두고 다른 경로를 부르지 않는다', async () => {
  const r = await runNews({ext: {ok: true, text: '<?xml version="1.0"?><rss version="2.0"><channel><title>t</title></channel></rss>'}, xml: {error: '응답 500'}, json: {error: '응답 429'}});
  assert.deepEqual(r.calls, ['ext:청소년']); assert.equal(r.o.news['청소년'].rows.length, 0); assert.equal(r.o.newsErr, '');
});

test('뉴스 받기: 확장이 예전 판이면 안내 문구를 더해 보여 준다', async () => {
  const r = await runNews({xml: {error: '응답 503'}, json: {error: '응답 429'}});
  assert.match(r.o.newsErr, /확장 프로그램을 최신으로/);
});
