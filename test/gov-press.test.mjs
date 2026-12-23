// v1.212 정부 발표: 정책브리핑 부처 보도자료(확장)와 정책뉴스를 합쳐 보이고, 홈에서 새로고침·자동 갱신·실패 안내가 되는지 확인한다. 자료는 모두 지어낸 것이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import * as R0 from '../src/live/policy-model.mjs';
import * as O from '../src/live/outlook-model.mjs';

const R = {...O, ...R0}, root = new URL('../', import.meta.url), read = p => readFile(new URL(p, root), 'utf8');
const [bgSrc, bridgeSrc, build, olSrc, homeSrc] = await Promise.all(['src/live/ext/background.js', 'src/live/ext/bridge.js', 'scripts/live-build.mjs', 'src/live/wc/outlook/outlook.js', 'src/live/wc/home/home-view.js'].map(read));
const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[m]);
const listeners = () => { const a = []; return {add: fn => a.push(fn), fire: (...x) => a.forEach(f => f(...x))}; };
function fakePort(name) { const m = listeners(), d = listeners(), sent = []; return {name, sender: {origin: 'https://gw.bwyf.or.kr'}, sent, onMessage: {addListener: m.add}, onDisconnect: {addListener: d.add}, postMessage: x => sent.push(x), disconnect() {}, _msg: x => m.fire(x)}; }
async function ask(msg, body) {
  const on = listeners(), calls = [], port = fakePort('polsrc-read');
  vm.runInContext(bgSrc, vm.createContext({chrome: {runtime: {onConnect: {addListener: on.add}}, tabs: {}, scripting: {}}, setTimeout, clearTimeout, URL, AbortController, atob: s => Buffer.from(s, 'base64').toString('binary'),
    fetch: async (url, o) => { calls.push([url, o]); return {ok: true, status: 200, headers: {get: () => null}, text: async () => body(new URL(url))}; }}));
  on.fire(port); port._msg(msg);
  for (let i = 0; i < 300 && !port.sent.length; i++) await new Promise(r => setTimeout(r, 5));
  return {r: JSON.parse(JSON.stringify(port.sent[0])), calls};
}
const li = (id, title, date = '2026-12-22', org = '예시부') => `<li>\n<a href="/briefing/pressReleaseView.do?newsId=${id}&amp;pageIndex=1&srchWord=x">\n<span class="text"><strong>${title}</strong>\n<span class="lead">\n앞말 <span class="highlight">청소년</span>의 요지 &middot; 끝\n</span>\n<span class="source">\n<span>${date}</span>\n<span>${org}</span>\n</span></span></a></li>`;
const pageOf = (total, items) => `<div class="result">검색결과 총 <strong>${total}</strong>건</div><div class="list_type">\n<ul>${items || '<li class="no_data"><span>등록된 정보가 없습니다.</span></li>'}</ul></div>`;

test('확장 보도자료: 주소는 고정, 최근 30일, 쿠키 없이, 모든 쪽을 읽고 강조 태그가 낱말을 끊지 않는다', async () => {
  const {r, calls} = await ask({src: 'press', word: '청소년', url: 'https://evil.example'}, u => { const p = +u.searchParams.get('pageIndex'); return pageOf(45, Array.from({length: p === 3 ? 5 : 20}, (_, i) => li(p * 100 + i, `예시 <span class="highlight">청소년</span>의 &quot;발표&quot; ${i}`)).join('')); });
  assert.deepEqual([r.ok, r.total, r.seen, r.rows.length, calls.length], [true, 45, 45, 45, 3]);
  assert.deepEqual(r.rows[0], {id: '100', name: '예시 청소년의 "발표" 0', sum: '앞말 청소년의 요지 · 끝', org: '예시부', date: '20261222'});
  const u = new URL(calls[0][0]); assert.equal(u.origin + u.pathname, 'https://www.korea.kr/briefing/pressReleaseList.do'); assert.equal(u.searchParams.get('srchWord'), '청소년');
  assert.equal((Date.parse(u.searchParams.get('endDate')) - Date.parse(u.searchParams.get('startDate'))) / 86400000, 29);
  assert.ok(calls.every(c => c[1].credentials === 'omit' && c[1].redirect === 'error'));
});

test('확장 보도자료: 많으면 6쪽까지만, 정말 0건과 모양이 바뀐 것을 가르고, 이상한 낱말은 부르지 않는다', async () => {
  const many = await ask({src: 'press', word: '청년'}, u => pageOf(700, Array.from({length: 20}, (_, i) => li(+u.searchParams.get('pageIndex') * 100 + i, '청년 ' + i)).join('')));
  assert.deepEqual([many.calls.length, many.r.rows.length, many.r.seen], [6, 120, 120]);
  assert.deepEqual((await ask({src: 'press', word: '없는말'}, () => pageOf(0, ''))).r.rows, []);
  for (const bad of ['<html>점검 중</html>', pageOf(3, ''), pageOf(1, li('1', '제목').replace('2026-12-22', '어제')), pageOf(1, li('x', '제목'))]) assert.equal((await ask({src: 'press', word: '청소년'}, () => bad)).r.error, 'bad-shape');
  const no = await ask({src: 'press', word: '청소년&x=1'}, () => ''); assert.deepEqual([no.r.error, no.calls.length], ['bad-word', 0]);
  assert.match(bridgeSrc, /data-bwyfgw-press', '1'/); assert.ok(build.includes("'https://www.korea.kr/*'"));
});

test('보도자료 고르기: 제목에 낱말이 든 것만, 부처 이름에 든 낱말은 세지 않는다', () => {
  const row = (id, name, org = '예시부') => ({id, name, org, date: '20261222', sum: '청소년 여성 교육'});
  const pick = (ws, ...names) => R.policyPressParse(ws)({ok: true, total: names.length, rows: names.map((n, i) => row(String(i + 1), n))}).rows.map(r => r.name);
  assert.deepEqual(pick(['청소년'], '[보도자료] 청소년 참여단 모집', '예산 확정'), ['청소년 참여단 모집']);
  assert.deepEqual(pick(['여성', '성평등'], '성평등가족부, 예산 확정', '성평등가족부, 성평등 정책 발표'), ['성평등가족부, 성평등 정책 발표']);
  assert.deepEqual(pick(['교육', '진로'], '교육부 장관 현장 방문', '진로 체험 확대'), ['진로 체험 확대']);
  assert.deepEqual(pick(R.policyGovWords(R.policyTopic('ai')), 'KAIST 방문', 'AI 기반 상담 도입', '인공지능 윤리 점검'), ['AI 기반 상담 도입', '인공지능 윤리 점검']);
  const p = R.policyPressParse(['청소년'])({ok: true, total: 2, rows: [row('7', '청소년 발표'), row('x"', '청소년 나쁜 번호')]});
  assert.deepEqual([p.rows.length, p.rows[0].url, p.rows[0].sub], [1, 'https://www.korea.kr/briefing/pressReleaseView.do?newsId=7', '예시부 · 보도자료']);
});

test('합치기: 최신순, 여러 부처가 같은 제목으로 낸 합동 발표는 한 줄', () => {
  const pr = (id, name, org, date) => ({id, name, org, date, sub: org + ' · 보도자료', url: 'https://www.korea.kr/' + id});
  const m = R.policyGovMerge([{id: 'n', name: '정책뉴스', date: '20261210', sub: '예시부', url: ''}], [pr('1', '[부처합동] 청소년 캠페인', '가부', '20261211'), pr('2', '청소년 캠페인', '나부', '20261211'), pr('3', '청소년 새 발표', '다부', '20261222')]);
  assert.deepEqual(m.map(r => [r.name.replace(/^\[.*?\] /, ''), r.sub.replace(/^[가나]부/, '○')]), [['청소년 새 발표', '다부 · 보도자료'], ['청소년 캠페인', '○ 외 1곳 · 보도자료'], ['정책뉴스', '예시부']]);
});

test('날짜만 있는 발표는 몇 시간 전이라고 하지 않는다(한국 날짜 기준)', () => {
  const now = Date.parse('2026-12-23T00:30:00+09:00');
  assert.deepEqual(['20261223', '20261222', '20261218', '20261216', '20261204', ''].map(d => O.outlookDay(d, now)), ['오늘', '어제', '5일 전', '12/16', '12/4', '']);
  assert.equal(O.outlookNewsFromGov([{name: 'a', url: 'https://k.example/1', date: '20261222'}])[0].day, '20261222');
});

// ---------- 받기: 정책 동향 조각 전체를 이어 붙여 실제로 돌린다 ----------
const base = new URL('src/live/wc/', root), manifest = await readFile(new URL('manifest.json', base), 'utf8');
const code = (await Promise.all(manifest.match(/policy\/[\w-]+\.js/g).map(f => readFile(new URL(f, base), 'utf8')))).join('\n');
function app({press = true, key = false, reply, fetchReply = () => ({error: '응답 500'})} = {}) {
  const asked = [], mem = {policyKeys: key ? {dataGo: 'k'.repeat(40)} : {}}, attr = {'data-bwyfgw-polsrc': '1', 'data-bwyfgw-press': press ? '1' : null}, clock = {now: Date.parse('2026-12-23T03:00:00Z')};
  class FakeDate extends Date { constructor(...a) { super(...(a.length ? a : [clock.now])); } static now() { return clock.now; } }
  const env = {R, S: {view: 'home'}, HOME_ACTS: {}, esc, ic: () => '', Date: FakeDate, today: () => '2026-12-23', window: {document: {documentElement: {getAttribute: k => attr[k] ?? null}}, location: {origin: 'x'}}, store: {get: (k, d) => mem[k] ?? d, set: (k, v) => { mem[k] = v; return true; }},
    root: {getElementById: () => null, querySelector: () => null}, $: () => null, setTimeout: () => 1, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, renderMain() {}, renderNav() {}, toast() {}, pgh: t => t, logError() {}};
  const api = new Function('env', `with (env) { ${code}
    polFetch = async u => { env.asked.push('news'); return env.fetchReply(u); };
    polExtAsk = async (name, a) => { env.asked.push(a.src + ':' + (a.word || a.th || a.year)); return env.reply(a); };
    return {policyGovRefresh, policyGovNews, policyState, polTopicBase, polCtx, polFeedCache, policyLoad}; }`)(Object.assign(env, {asked, reply: reply || (() => ({ok: true, total: 1, seen: 1, rows: [{id: '1', name: '청소년 새 발표', org: '예시부', date: '20261222', sum: ''}]})), fetchReply}));
  return {...api, asked, attr, clock, p: api.policyState(), env};
}

test('새로고침: 1시간 안에는 자동으로 다시 받지 않고, 누르면 받으며, 1시간이 지나면 스스로 받는다', async () => {
  const a = app(); assert.equal(a.policyGovNews(a.polTopicBase()).rows, null);
  await a.policyGovRefresh(); assert.deepEqual(a.asked, ['press:청소년'], '공공데이터 키가 없어도 보도자료는 받는다');
  const g = a.policyGovNews(a.polTopicBase()); assert.deepEqual([g.rows.length, g.total, g.busy, g.err, g.press, g.key], [1, 1, false, '', true, false]);
  await a.policyGovRefresh(); assert.equal(a.asked.length, 1);
  await a.policyGovRefresh(true); assert.equal(a.asked.length, 2);
  a.clock.now += 3700_000; await a.policyGovRefresh(); assert.equal(a.asked.length, 3);
});

test('실패: 받아 둔 목록은 남기고 까닭을 알리며, 자동으로는 10분 쉬고 누르면 바로 다시 받는다', async () => {
  let ok = true; const a = app({reply: () => (ok ? {ok: true, total: 1, rows: [{id: '1', name: '청소년 발표', org: '예시부', date: '20261222'}]} : {ok: false, error: 'http-503'})});
  await a.policyGovRefresh(); ok = false; await a.policyGovRefresh(true);
  const g = a.policyGovNews(a.polTopicBase()); assert.equal(g.rows.length, 1); assert.match(g.err, /보도자료: 사이트 응답 오류\(503\)/);
  a.clock.now += 3700_000; await a.policyGovRefresh(); const n = a.asked.length; await a.policyGovRefresh(); assert.equal(a.asked.length, n, '실패 직후 자동으로 되풀이하지 않는다');
  ok = true; await a.policyGovRefresh(true); assert.equal(a.policyGovNews(a.polTopicBase()).err, '');
});

test('받는 사이 주제를 바꾸면 그 주제도 받고, 같은 묶음을 동시에 두 번 부르지 않는다', async () => {
  let go; const gate = new Promise(r => { go = r; }), a = app({reply: async x => { await gate; return {ok: true, total: 1, rows: [{id: '1', name: x.word + ' 발표', org: '예시부', date: '20261222'}]}; }});
  const one = a.policyGovRefresh(), two = a.policyGovRefresh(true); a.p.topic = 'young'; go(); await Promise.all([one, two]);
  assert.deepEqual(a.asked, ['press:청소년', 'press:청년']); assert.equal(a.p.govBusy, false);
});

test('확장이 예전 판이면 정책뉴스만으로 보이고, 정책뉴스 한 기간이 잠깐 실패해도 다시 받아 채운다', async () => {
  let n = 0; const xml = '<response><body><NewsItem><NewsItemId>9</NewsItemId><Title>청소년 정책뉴스</Title><ApproveDate>12/20/2026 10:00:00</ApproveDate><MinisterCode>예시부</MinisterCode><OriginalUrl>https://www.korea.kr/n/9</OriginalUrl></NewsItem></body></response>';
  const a = app({press: false, key: true, fetchReply: () => (++n === 3 ? {error: '응답 502'} : {body: xml})});
  await a.policyGovRefresh(); const g = a.policyGovNews(a.polTopicBase());
  assert.deepEqual([g.rows.length, g.err, g.press, n], [1, '', false, 11]);
});

test('추이: 보도자료를 다 받지 못한 주제는 정책뉴스로만 세어 늘었다고 잘못 말하지 않는다', () => {
  const a = app(), t = a.polTopicBase(), row = (id, d) => ({id, name: '청소년 ' + id, date: d, sub: '예시부 · 보도자료', org: '예시부', url: ''});
  a.p.cache.govall = {ok: true, at: 5, rows: [{id: 'n', name: '청소년 뉴스', date: '20261201', sub: '예시부', url: ''}]};
  a.p.cache['press:청소년'] = {ok: true, at: 9, capped: true, rows: [row('a', '20261222'), row('b', '20261221')]};
  assert.deepEqual([a.polFeedCache('gov', t).rows.length, a.polCtx().govStat.length, a.polFeedCache('gov', t).at], [3, 1, 5]);
  const kpi = o => R.policyKpis({t8: '20261223', gov: [row('a', '20261222')], ...o}).find(k => k.id === 'gov').label;
  assert.deepEqual([kpi({}), kpi({govNews: true})], ['정부 발표(30일)', '정책뉴스(30일)'], '센 것의 이름을 바르게 적는다');
  const news = a.p.cache.govall; delete a.p.cache.govall; assert.equal(a.polCtx().govStat, null, '정책뉴스가 없으면 0건이 아니라 세지 않는다'); a.p.cache.govall = news;
  a.p.cache['press:청소년'].capped = false; assert.equal(a.polCtx().govStat.length, 3);
});

// ---------- 홈 카드 ----------
function card(gi, extra = {}) {
  const from = olSrc.indexOf('  function outlookNewsHtml()'), to = olSrc.indexOf('  // 홈이 그려진 뒤 한 번'), saved = [], loads = [];
  const o = {scope: 'gov', news: {}, newsErr: '', newsBusy: false, ...extra}, ctx = {R, esc, HOME_ACTS: {}, Date, Math, outlookState: () => o, newsQueryNow: () => ({topic: {}, query: 'q', label: '청소년'}), policyGovNews: () => gi, olRepaint() {}, olSave: () => saved.push(o.scope), newsLoad: f => loads.push(f)};
  vm.runInNewContext(olSrc.match(/  const OL_SCOPES = .*\n/)[0] + olSrc.slice(from, to) + '\nthis.html = outlookNewsHtml;', ctx);
  return {html: () => ctx.html(), acts: ctx.HOME_ACTS, o, saved, loads};
}
const rows = n => Array.from({length: n}, (_, i) => ({title: '발표<' + i + '>', source: '예시부 · 보도자료', at: 1, day: '20261201', link: 'https://www.korea.kr/' + i}));
const info = o => ({rows: rows(12), total: 12, capped: false, at: Date.parse('2026-12-23T03:00:00Z'), busy: false, err: '', press: true, key: true, ...o});

test('홈 카드: 정부 발표에도 새로고침·기준 시각·더 보기·모두 보기가 있다', () => {
  const c = card(info()), h = c.html();
  assert.match(h, /data-act="newsRefresh" >새로고침</); assert.match(h, /기준 · 정책브리핑 보도자료·정책뉴스\(최근 30일\) 12건/); assert.match(h, /4건 더 보기/); assert.match(h, /data-act="hmPolOpen" data-v="gov"/);
  assert.equal(h.split('class="nw-row"').length - 1, 8); assert.match(h, /발표&lt;0&gt;/); assert.match(h, /예시부 · 보도자료 · 12\/1</);
  c.acts.newsGovMore(); assert.equal(c.html().split('class="nw-row"').length - 1, 12); assert.match(c.html(), />접기</);
  c.acts.newsRefresh(); assert.deepEqual(c.loads, [true]);
  c.acts.newsScope(null, 'local'); assert.deepEqual([c.saved, c.o.govMore], [['local'], false], '고른 범위를 저장한다');
});

test('홈 카드: 받는 중·실패·0건·예전 확장·키 없음을 구별해 말한다', () => {
  assert.match(card(info({busy: true})).html(), /disabled>받는 중</);
  assert.match(card(info({rows: null, err: '보도자료: 응답이 늦어 멈췄습니다.'})).html(), /정부 발표를 받지 못했습니다\(보도자료: 응답이 늦어 멈췄습니다\.\)\. <button/);
  assert.match(card(info({err: '정책뉴스: 응답 500'})).html(), /일부를 새로 받지 못했습니다\(정책뉴스: 응답 500\)/);
  assert.match(card(info({rows: [], total: 0})).html(), /관련 정부 발표가 없습니다/);
  assert.match(card(info({press: false})).html(), /확장을 최신으로 바꾸면 부처 보도자료도/);
  assert.match(card(info({rows: null, press: false, key: false})).html(), /연결하기/);
  assert.match(card(null).html(), /정부 발표를 받는 중입니다/);
});

test('홈 자동 갱신: 열어 둔 홈의 가벼운 갱신이 처음 받기 예약을 지우지 않는다', () => {
  const s = homeSrc.slice(homeSrc.indexOf('  let homeInfoTimer = 0,'), homeSrc.indexOf('  // 홈이 이미 그려져 있으면 입력창을')), got = []; let fn;
  const ctx = {S: {view: 'home'}, hmOff: () => false, policyHomeKick: () => got.push('policy'), outlookKick: () => got.push('news'), clearTimeout() {}, setTimeout: f => { fn = f; return 1; }};
  vm.runInNewContext(s + '\nthis.kick = homeInfoKick;', ctx);
  ctx.kick(); ctx.kick(true); fn(); assert.deepEqual(got, ['policy', 'news']);
  got.length = 0; ctx.kick(true); fn(); assert.deepEqual(got, ['news']);
});
