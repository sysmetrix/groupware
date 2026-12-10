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

test('뉴스 받기: 재시도 반복과 결과 처리가 각자 한 줄의 코드로 있고, 한 번 받는 시간은 짧다', () => {
  const s = readFileSync(new URL('../src/live/wc/outlook/outlook.js', import.meta.url), 'utf8');
  assert.match(s, /^\s{6}let r = \{error: ''\};$/m);
  assert.match(s, /^\s{6}for \(let i = 0; i < 3; i\+\+\) \{ r = await olGet\(R\.outlookNewsUrl\(q\.query\), 8000\);/m);
  assert.match(s, /^\s{6}const rows = r\.error \? null : R\.outlookNewsParse\(r\.body\);$/m);
  assert.match(s, /^\s{6}if \(rows\) \{ o\.news\[q\.query\] = \{at: Date\.now\(\), rows\}; olSave\(\); \}/m);
});

test('뉴스 받기를 실제로 돌리면 한 번에 목록이 채워지고, 혼잡하면 다시 받으며, 끝내 실패하면 오류 문구를 둔다', async () => {
  const vm = await import('node:vm'), model = await import('../src/live/outlook-model.mjs');
  const s = readFileSync(new URL('../src/live/wc/outlook/outlook.js', import.meta.url), 'utf8');
  const code = s.slice(s.indexOf('  async function newsLoad('), s.indexOf('  function outlookNewsHtml()'));
  const feed = {status: 'ok', items: [{title: '청소년 정책 발표 - 연합뉴스', link: 'https://n.example/1', pubDate: new Date().toISOString().replace('T', ' ').slice(0, 19), author: '연합뉴스'}]};
  const run = async replies => {
    const o = {news: {}, newsBusy: false, newsErr: ''}, calls = [];
    const ctx = {R: model, window: {}, outlookState: () => o, newsQueryNow: () => ({query: '청소년', label: '청소년'}), olRepaint() {}, olSave() {}, logError() {}, olDemoNews: () => [],
      olGet: async url => { calls.push(url); return replies.shift() || {error: '연결하지 못했습니다.'}; }, setTimeout: fn => { fn(); return 0; }, Date, Promise};
    vm.createContext(ctx); vm.runInContext(code + '\nthis.load = newsLoad;', ctx); await ctx.load(true); return {o, calls};
  };
  let r = await run([{body: feed}]);
  assert.equal(r.calls.length, 1); assert.equal(r.o.newsErr, ''); assert.ok(r.o.news['청소년'].rows.length >= 1, '목록이 채워진다'); assert.equal(r.o.newsBusy, false);
  r = await run([{error: '응답 503'}, {body: feed}]);
  assert.equal(r.calls.length, 2); assert.ok(r.o.news['청소년'].rows.length >= 1, '혼잡하면 다시 받는다');
  r = await run([{error: '응답 429'}, {error: '응답 429'}, {error: '응답 429'}]);
  assert.equal(r.calls.length, 3); assert.match(r.o.newsErr, /혼잡/); assert.equal(r.o.news['청소년'], undefined);
});
