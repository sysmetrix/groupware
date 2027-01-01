import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {favUrl, favClean, favAdd, favEdit, favMove, favDrop, favPut, favMerge, favMark, favHost, favShown, favMissing, favIconOk, favIconSite, favIconPale, favNoFrame, favOpenAs, favHow, favHowAll, favHowOf, favSame, favSyncCompose, favSyncRead, favSyncMerge, favSyncOpens, FAV_DEFAULTS, FAV_MAX, FAV_NAME} from '../src/live/fav-model.mjs';
import {setxBuild, setxParse} from '../src/live/settings-transfer.mjs';

// v1.268 왼쪽 메뉴 즐겨찾기. 주소는 지어낸 것이다.
const mk = (...hosts) => hosts.reduce((l, h) => favAdd(l, {url: h, name: h.split('.')[0]}).list, []);

test('주소: https를 붙여 주고, 웹 주소가 아니면 받지 않는다', () => {
  assert.equal(favUrl(' survey.example.com ').url, 'https://survey.example.com/');
  assert.equal(favUrl('http://a.example.com:8080/x#/start').url, 'http://a.example.com:8080/x#/start');
  assert.equal(favUrl('localhost:3000').url, 'https://localhost:3000/');
  for (const bad of ['', 'javascript:alert(1)', ' JavaScript:alert(1)', 'java\nscript:alert(1)', 'data:text/html,x', 'file:///c:/x', 'ftp://a.example.com', 'chrome://settings', 'hello', 'https://', 'https://user:pw@a.example.com', 'https://a.example.com/' + 'x'.repeat(2000), null, {}, 3])
    assert.equal(favUrl(bad).ok, false, String(bad).slice(0, 40));
});

test('추가: 이름이 비면 주소에서, 같은 주소는 한 번만, 정해진 수까지만', () => {
  const a = favAdd([], {url: 'https://www.survey-tool.example.com/'});
  assert.equal(a.item.name, 'survey-tool'); assert.equal(favHost(a.item.url), 'survey-tool.example.com');
  assert.match(favAdd(a.list, {url: 'www.survey-tool.example.com'}).error, /이미 있는 주소입니다: survey-tool/);
  assert.equal(favAdd([], {url: 'a.example.com', name: '가'.repeat(60)}).item.name.length, FAV_NAME);
  const full = favClean(Array.from({length: FAV_MAX + 5}, (_, i) => ({url: `https://s${i}.example.com`})));
  assert.equal(full.length, FAV_MAX); assert.equal(new Set(full.map(f => f.id)).size, FAV_MAX);
  assert.match(favAdd(full, {url: 'new.example.com'}).error, /30개까지/);
});

test('저장된 값은 믿지 않는다: 잘못된 주소·겹친 id·모양이 다른 값을 정리한다', () => {
  assert.deepEqual(favClean(undefined), []); assert.deepEqual(favClean('x'), []);
  const l = favClean([null, 1, {url: 'javascript:alert(1)', name: 'x'}, {id: '"><img', url: 'https://a.example.com', name: ' 가  나 '}, {id: 'f1', url: 'https://b.example.com'}, {id: 'f1', url: 'https://c.example.com'}, {url: 'https://a.example.com/'}]);
  assert.deepEqual(l.map(f => f.name), ['가 나', 'b', 'c']);
  for (const f of l) assert.match(f.id, /^f[a-z0-9]+$/);
  assert.equal(new Set(l.map(f => f.id)).size, 3);
  assert.deepEqual(favClean(l), l, '두 번 정리해도 같다');
});

test('고치기·옮기기·지우기·되돌리기는 다른 항목을 건드리지 않는다', () => {
  const l = mk('a.example.com', 'b.example.com', 'c.example.com'), names = x => x.map(f => f.name).join('');
  const e = favEdit(l, l[1].id, {url: 'b2.example.com', name: 'B', mark: '비'});
  assert.equal(e.list[1].id, l[1].id); assert.equal(names(e.list), 'aBc'); assert.equal(favMark(e.item), '비');
  assert.match(favEdit(l, l[1].id, {url: 'a.example.com'}).error, /이미 있는 주소/);
  assert.equal(favEdit(l, 'fnone', {url: 'z.example.com'}).ok, false);
  assert.equal(names(favMove(l, l[2].id, -1)), 'acb'); assert.equal(names(favMove(l, l[0].id, -1)), 'abc'); assert.equal(names(favMove(l, l[2].id, 1)), 'abc');
  const gone = favDrop(l, l[1].id); assert.equal(names(gone), 'ac');
  assert.equal(names(favPut(gone, l[1], 1)), 'abc');
  assert.equal(names(favPut(favAdd(gone, {url: 'd.example.com', name: 'd'}).list, l[1], 1)), 'abcd', '그 사이 넣은 것도 남는다');
});

test('표시 글자는 한 글자(그림 글자 포함)이고 영문은 크게', () => {
  assert.equal(favMark({name: 'kpi'}), 'K'); assert.equal(favMark({name: '설문', mark: '분석'}), '분'); assert.equal(favMark({name: '👨‍👩‍👧 가족'}), '👨‍👩‍👧');
});

test('설정 가져오기는 지금 즐겨찾기를 지우지 않고 없는 주소만 더한다', () => {
  const mine = mk('a.example.com', 'b.example.com'), file = setxBuild({favLinks: mk('b.example.com', 'c.example.com')});
  const r = setxParse(file, {favLinks: mine});
  assert.deepEqual(r.patch.favLinks.map(f => f.name), ['a', 'b', 'c']);
  assert.match(r.changed[0].label, /즐겨찾기\(지금 목록에 더함\)/);
  assert.equal(setxParse(setxBuild({favLinks: mine}), {favLinks: mine}).changed.length, 0);
  assert.deepEqual(favMerge(mine, undefined), mine);
  assert.equal(setxParse(JSON.stringify({kind: 'bwyf-gw-bisu-settings', format: 1, settings: {theme: 'dark', favLinks: 'x'}}), {}).skipped[0], '즐겨찾기');
});

test('화면: 새 탭 링크로 두고, 저장소에는 기본 즐겨찾기 3개 말고 실제 주소를 넣지 않는다', () => {
  const src = readFileSync(new URL('../src/live/wc/core/fav.js', import.meta.url), 'utf8'), model = readFileSync(new URL('../src/live/fav-model.mjs', import.meta.url), 'utf8');
  assert.match(src, /target="_blank" rel="noopener noreferrer" data-act="favOpen"/);
  assert.match(src, /'_blank', 'noopener,noreferrer'/);
  assert.doesNotMatch(src + model, /fetch\(|https?:\/\/(?!example\.com|bwyf-kpi\.vercel\.app\/'|youth-survey-tool\.vercel\.app\/'|to-hwpx\.vercel\.app\/#\/start')[a-z]/);
  const css = readFileSync(new URL('../src/live/wc.css', import.meta.url), 'utf8');
  assert.match(css, /#wc\.fav-head header \.fav-hb\{display:inline-flex\}/);
});
test('기본 즐겨찾기: 손대지 않은 사람에게만 보이고, 지운 것은 되살아나지 않으며, 다시 넣을 수 있다', () => {
  assert.deepEqual(FAV_DEFAULTS.map(f => f.name), ['KPI 실적관리', '설문 분석기', '한글 변환기']);
  assert.deepEqual(favShown([], undefined), FAV_DEFAULTS); assert.deepEqual(favShown(undefined, undefined), FAV_DEFAULTS);
  favShown([], undefined)[0].name = '바꿈'; assert.equal(FAV_DEFAULTS[0].name, 'KPI 실적관리', '기본 목록은 화면에서 바뀌지 않는다');
  assert.deepEqual(favShown([], 1), [], '모두 지웠으면 빈 채로 둔다'); assert.deepEqual(favShown(mk('a.example.com'), undefined).map(f => f.name), ['a'], '전부터 쓰던 목록에 끼워 넣지 않는다');
  const two = favDrop(FAV_DEFAULTS, FAV_DEFAULTS[1].id); assert.deepEqual(favMissing(two).map(f => f.name), ['설문 분석기']);
  assert.deepEqual(favMissing(favMerge(two, favMissing(two))), []);
});

test('아이콘 값: 확장이 준 PNG 자료만, 사이트 주소는 https 공개 이름만', () => {
  assert.equal(favIconOk('data:image/png;base64,iVBORw0KGgo='), true);
  for (const bad of ['', null, {}, 'https://a.example.com/x.png', 'data:image/svg+xml;base64,AAAA', 'data:image/png;base64,AA"onerror=1', 'data:image/png;base64,' + 'A'.repeat(30000)]) assert.equal(favIconOk(bad), false);
  assert.equal(favIconSite('https://a.example.com/deep/page?x=1#y'), 'https://a.example.com/favicon.ico');
  for (const no of ['http://a.example.com/', 'https://10.0.0.5/', 'https://[::1]/', 'https://localhost:3000/', 'https://nas.local/', 'x']) assert.equal(favIconSite(no), '', no);
});

const dots = (n, on, [r, g, b]) => Array.from({length: n}, (_, i) => i < on ? [r, g, b, 255] : [0, 0, 0, 0]).flat();
function iconFrag({icons = null, site = () => false, list = [], saved = {}, tone = dots(100, 50, [10, 90, 200])} = {}) {
  const mem = {favIco: saved}, asked = [], probed = [], on = [], win = {addEventListener: (t, f) => on.push(f), removeEventListener() {}, postMessage: m => { asked.push([...m.urls]); on.splice(0).forEach(f => f({source: win, origin: 'o', data: {bwyfgw: 'fav-icons-reply', id: m.id, ok: true, icons}})); }};
  class Image { async decode() {} set src(v) { if (v.startsWith('data:')) return; probed.push(v); this.naturalWidth = 16; queueMicrotask(() => site(v) ? this.onload() : this.onerror()); } }
  const ctx = vm.createContext({R: {favHost, favMark, favIconOk, favIconSite, favIconPale}, esc: s => String(s).replace(/"/g, '&quot;'), currentKey: 'u1', BRAND_ICON: 'data:image/png;base64,LOGO', favList: () => list, root: {querySelectorAll: () => []}, store: {get: (k, d) => mem[k] || d, set: (k, v) => { mem[k] = JSON.parse(JSON.stringify(v)); }},
    document: {documentElement: {getAttribute: () => icons ? '1' : null}, createElement: () => ({getContext: () => ({drawImage() {}, getImageData: () => ({data: tone})})})}, window: win, location: {origin: 'o'}, Image, setTimeout: () => 0, clearTimeout() {}, encodeURIComponent, Date, Math, Object, Array, Promise, Set, JSON});
  vm.runInContext(readFileSync(new URL('../src/live/wc/core/fav-icon.js', import.meta.url), 'utf8') + ';this.api = {favIcoSrc, favGlyph, favIcoLoad, map: favIcoMap};', ctx);
  return {...ctx.api, mem, asked, probed};
}
const PNG = 'data:image/png;base64,iVBORw0KGgo=';

test('아이콘: 기본 3개는 넣어 둔 그림을 쓰고 아무 데도 묻지 않는다. 표시 글자를 정하면 글자', async () => {
  const t = iconFrag({icons: {}, list: favClean(FAV_DEFAULTS)}); await t.favIcoLoad();
  assert.deepEqual([t.asked, t.probed], [[], []]);
  for (const f of FAV_DEFAULTS) assert.match(t.favGlyph(f), /class="fav-g pic".*<img src="data:image\//);
  assert.match(t.favGlyph({...FAV_DEFAULTS[0], mark: 'K'}), />K<\/span>$/);
});

test('아이콘: 확장 → 사이트 favicon.ico → 글자 순서로 찾고, 사이트에는 하루 한 번만 묻는다', async () => {
  const [a, b, c] = mk('a.example.com', 'b.example.com', 'c.example.com');
  const t = iconFrag({icons: {[a.url]: PNG, [c.url]: 'javascript:x'}, site: u => u.includes('b.example'), list: [a, b, c]}); await t.favIcoLoad();
  assert.equal(t.favIcoSrc(a), PNG); assert.equal(t.favIcoSrc(b), 'https://b.example.com/favicon.ico'); assert.equal(t.favIcoSrc(c), ''); assert.match(t.favGlyph(c), />C<\/span>$/);
  assert.deepEqual(t.probed, ['https://b.example.com/favicon.ico', 'https://c.example.com/favicon.ico']);
  const again = iconFrag({icons: {[c.url]: PNG}, list: [a, b, c], saved: t.mem.favIco}); await again.favIcoLoad();
  assert.deepEqual(again.asked, [[b.url, c.url]]); assert.deepEqual(again.probed, []); assert.equal(again.favIcoSrc(c), PNG, '한 번 열고 나면 확장이 준 아이콘으로 바뀐다');
  const old = iconFrag({site: () => true, list: [a]}); await old.favIcoLoad(); assert.equal(old.favIcoSrc(a), 'https://a.example.com/favicon.ico', '옛 확장이나 확장이 없을 때');
  const race = iconFrag({icons: null, site: () => { race.saved[a.url] = {t: 2, d: PNG}; return false; }, list: [a]}); race.saved = race.map(); await race.favIcoLoad(); assert.equal(race.favIcoSrc(a), PNG, '늦게 끝난 확인이 받아 온 아이콘을 지우지 않는다');
  const gone = iconFrag({icons: {}, list: [a], saved: {...t.mem.favIco, 'https://gone.example.com/': {t: 1}}}); await gone.favIcoLoad(); assert.equal(gone.asked.length, 0);
});

const ext = f => readFileSync(new URL('../src/live/ext/' + f, import.meta.url), 'utf8');
const hub = () => { const a = []; return {add: fn => a.push(fn), fire: (...x) => a.forEach(f => f(...x))}; };
function port(name, origin = 'https://gw.bwyf.or.kr') {
  const m = hub(), d = hub(), sent = [];
  return {name, sent, sender: {origin, tab: {id: 7, windowId: 1, index: 3}}, onMessage: {addListener: m.add}, onDisconnect: {addListener: d.add}, postMessage: x => sent.push(x), disconnect() { d.fire(); }, _msg: x => m.fire(x)};
}
function background() {
  const on = hub(), mem = {}, open = new Map(), log = []; let next = 100;
  const chrome = {runtime: {onConnect: {addListener: on.add}}, scripting: {}, storage: {session: {get: async k => ({[k]: mem[k]}), set: async o => { Object.assign(mem, o); }}},
    windows: {update: async (id, o) => { log.push(['window', id, o.focused]); }, create: async o => { const id = next++; open.set(id, {windowId: 9}); log.push(['popup', o.url, o.type, o.width, o.height]); return {id: 9, tabs: [{id, windowId: 9}]}; }},
    tabs: {create: async o => { const id = next++; open.set(id, o); log.push(['create', o.url, o.openerTabId, o.index]); return {id, windowId: 1}; }, update: async (id, o) => { if (!open.has(id)) throw new Error('No tab'); log.push(['front', id, o.active]); return {id, windowId: open.get(id).windowId}; }}};
  const ctx = vm.createContext({chrome, setTimeout, clearTimeout, Date, JSON, Promise, Array, Set, Object, Error, URL, RegExp, String, Math, Number, AbortController, fetch: async () => { throw new Error('no fetch'); }, atob: x => x});
  vm.runInContext(ext('background.js'), ctx, {filename: 'background.js'});
  const ask = async (url, more = {}) => { const p = port('fav-open'); on.fire(p); p._msg({url, ...more}); for (let i = 0; i < 100 && !p.sent.length; i++) await new Promise(r => setTimeout(r, 5)); return p.sent[0]; };
  return {ask, log, open, on};
}

test('확장: 다시 누르면 전에 연 탭을 앞으로, 닫혔으면 새로 열고, 빠르게 두 번 눌러도 하나만 연다', async () => {
  const b = background(), u = 'https://a.example.com/';
  const two = await Promise.all([b.ask(u), b.ask(u)]);
  assert.deepEqual(two.map(x => x.reused), [false, true]);
  assert.deepEqual(b.log.map(x => x[0]), ['create', 'front']); assert.deepEqual(b.log[0], ['create', u, 7, 4]);
  b.open.get(100).windowId = 2; await b.ask(u); assert.deepEqual(b.log.at(-1), ['window', 2, true], '다른 창이면 그 창도 앞으로');
  b.open.delete(100); assert.equal((await b.ask(u)).reused, false);
  assert.equal(b.log.filter(x => x[0] === 'create').length, 2);
});

test('확장: 웹 주소가 아니거나 다른 출처면 열지 않는다', async () => {
  const b = background();
  for (const bad of ['javascript:alert(1)', 'chrome://settings', 'file:///c:/', 'https://u:p@a.example.com/', 'x'.repeat(2001), null, {}]) assert.equal((await b.ask(bad)).ok, false, String(bad).slice(0, 30));
  assert.equal(b.log.length, 0);
  const evil = port('fav-open', 'https://evil.example'); let cut = false; evil.disconnect = () => { cut = true; }; b.on.fire(evil); assert.equal(cut, true);
});

test('다리: 방금 누른 때만 주소 하나를 전하고 한 번만 답한다', () => {
  const run = active => {
    const posted = [], hs = [], at = {}, p = port('x'), win = {addEventListener: (t, f) => { if (t === 'message') hs.push(f); }, postMessage: m => posted.push(m)}; win.top = win;
    let as = '';
    const ctx = vm.createContext({window: win, navigator: {userActivation: {isActive: active}}, document: {documentElement: {setAttribute: (k, v) => { at[k] = v; }, getAttribute: k => at[k]}}, location: {origin: 'https://gw.bwyf.or.kr'}, chrome: {runtime: {connect: o => { as = o.name; return p; }, getManifest: () => ({version: '1.268.0'})}}, Object, Math, Date, String});
    vm.runInContext(ext('bridge.js'), ctx, {filename: 'bridge.js'});
    const send = data => hs[0]({source: win, origin: 'https://gw.bwyf.or.kr', data});
    send({bwyfgw: 'fav-open', id: 'a', url: 'javascript:alert(1)'}); assert.equal(as, '');
    send({bwyfgw: 'fav-open', id: 'a', url: 'https://a.example.com/', extra: 1});
    return {at, as, p, posted};
  };
  const idle = run(false); assert.equal(idle.as, ''); assert.equal(idle.posted[0].error, 'no-gesture');
  const r = run(true); assert.equal(r.at['data-bwyfgw-favtab'], '1'); assert.equal(r.as, 'fav-open'); assert.equal(JSON.stringify(r.p.sent), '[{"url":"https://a.example.com/"}]');
  r.p._msg({type: 'result', ok: true}); r.p.disconnect(); assert.deepEqual(r.posted.map(x => [x.bwyfgw, x.id, x.ok]), [['fav-reply', 'a', true]]);
});

test('흰색 아이콘은 어두운 바탕에 그려 빈칸처럼 보이지 않게 한다', async () => {
  assert.equal(favIconPale(dots(100, 40, [255, 255, 255])), true); assert.equal(favIconPale(dots(100, 40, [20, 20, 20])), false);
  assert.equal(favIconPale(dots(100, 100, [255, 255, 255])), false, '흰 바탕까지 그린 아이콘은 그대로'); assert.equal(favIconPale(dots(100, 0, [0, 0, 0])), false);
  const [a] = mk('a.example.com'), white = iconFrag({icons: {[a.url]: PNG}, list: [a], tone: dots(100, 40, [255, 255, 255])}); await white.favIcoLoad(); assert.match(white.favGlyph(a), /class="fav-g pic pale"/);
  const blue = iconFrag({icons: {[a.url]: PNG}, list: [a]}); await blue.favIcoLoad(); assert.match(blue.favGlyph(a), /class="fav-g pic"/);
  const before = iconFrag({icons: {}, list: [a], saved: {[a.url]: {t: Date.now(), d: PNG}}, tone: dots(100, 40, [255, 255, 255])}); await before.favIcoLoad(); assert.match(before.favGlyph(a), / pale"/, 'v1.280.0에서 받아 둔 아이콘도 다시 본다');
});

test('확장 아이콘: 브라우저가 가진 것만 주고, 모르는 사이트(지구본 그림)는 뺀다', async () => {
  const src = ext('background.js'), i = src.indexOf('async function favIconRead'), j = src.indexOf('function handleFavIconPort'), seen = [];
  const png = n => Uint8Array.from([0x89, 0x50, ...Array(80).fill(n)]), body = u => u.includes('a.example') ? png(7) : u.includes('html.example') ? Uint8Array.from(Array(90).fill(60)) : png(1);
  const ctx = vm.createContext({chrome: {runtime: {getURL: p => 'chrome-extension://x' + p}}, fetch: async u => { seen.push(u); if (u.includes('bad.example')) throw new Error('x'); return {ok: true, arrayBuffer: async () => body(decodeURIComponent(u)).buffer}; }, Uint8Array, btoa, encodeURIComponent, Promise, String});
  const got = await vm.runInContext(src.slice(i, j) + ';favIcons', ctx)(['https://a.example.com/', 'https://never.example.com/', 'https://html.example.com/', 'https://bad.example.com/']);
  assert.deepEqual(Object.keys(got), ['https://a.example.com/']); assert.equal(favIconOk(got['https://a.example.com/']), true);
  assert.ok(seen.every(u => u.startsWith('chrome-extension://x/_favicon/?pageUrl=')), '바깥에 묻지 않는다');
});

test('방금 추가한 처음 보는 사이트: 뒤쪽 탭으로 잠깐 열어 받고 닫는다. 아는 사이트는 열지 않고, 보고 있는 탭은 닫지 않는다', async () => {
  const src = ext('background.js'), i = src.indexOf('async function favIconRead'), j = src.indexOf('function handleFavIconPort');
  const run = async ({known = false, after = 2, active = false} = {}) => {
    const log = []; let n = 0; const png = c => 'data:image/png;base64,' + c;
    const ctx = vm.createContext({chrome: {tabs: {create: async o => { log.push(['create', o.active]); return {id: 5}; }, update: async (id, o) => { log.push(['muted', o.muted]); }, get: async () => { n++; return {active: active && n < 3, status: 'complete'}; }, remove: async id => { log.push(['remove', id]); }}}, setTimeout, Promise, Object});
    const visit = vm.runInContext(src.slice(i, j) + ';favVisitWait = 1; favIconVisit', ctx); ctx.favIconRead = async u => u.includes('none.invalid') ? png('NONE') : known || n >= after ? png('ICON') : png('NONE');
    return {d: await visit('https://new.example.com/', {id: 1, windowId: 1, index: 0}), log};
  };
  assert.deepEqual(await run({known: true}), {d: 'data:image/png;base64,ICON', log: []});
  assert.deepEqual(await run(), {d: 'data:image/png;base64,ICON', log: [['create', false], ['muted', true], ['remove', 5]]});
  assert.deepEqual((await run({after: 999})).log.at(-1), ['remove', 5], '아이콘이 없는 사이트도 닫는다'); assert.equal((await run({after: 999})).d, '');
  assert.deepEqual((await run({active: true, after: 5})).log, [['create', false], ['muted', true], ['muted', false]], '한 번이라도 눌러 본 탭은 다른 탭으로 돌아갔어도 닫지 않는다');
});

test('다리 아이콘: 방금 누른 때만, 웹 주소만 전한다', () => {
  const run = active => {
    const posted = [], hs = [], p = port('x'), win = {addEventListener: (t, f) => { if (t === 'message') hs.push(f); }, postMessage: m => posted.push(m)}; win.top = win; let as = '';
    const ctx = vm.createContext({window: win, navigator: {userActivation: {isActive: active}}, document: {documentElement: {setAttribute() {}, getAttribute: () => null}}, location: {origin: 'https://gw.bwyf.or.kr'}, chrome: {runtime: {connect: o => { as = o.name; return p; }, getManifest: () => ({version: '1.278.0'})}}, Object, Array, Math, Date, String});
    vm.runInContext(ext('bridge.js').replace(/getAttribute\('data-bwyfgw-bridge'\) === token/, "getAttribute('data-bwyfgw-bridge') === null"), ctx, {filename: 'bridge.js'});
    for (const id of ['a', 'b']) hs[0]({source: win, origin: 'https://gw.bwyf.or.kr', data: {bwyfgw: 'fav-icons', id, urls: ['https://a.example.com/', 'javascript:x', 3, ...Array(40).fill('https://b.example.com/')]}});
    return {as, p, posted};
  };
  const idle = run(false); assert.equal(idle.as, ''); assert.equal(idle.posted[0].error, 'no-gesture');
  const r = run(true); assert.equal(r.as, 'fav-icons'); assert.equal(r.p.sent.length, 1); assert.deepEqual(r.posted.map(x => [x.id, x.error]), [['b', 'busy']], '연달아 묻지 못한다'); assert.equal(r.p.sent[0].urls.length, 30); assert.ok(r.p.sent[0].urls.every(u => /^https:/.test(u)));
});

test('30개를 채운 뒤 되돌려도 다른 항목을 밀어내지 않는다', () => {
  const full = favClean(Array.from({length: FAV_MAX}, (_, i) => ({url: `https://s${i}.example.com`}))), gone = full[0];
  const again = favAdd(favDrop(full, gone.id), {url: 'new.example.com'}).list;
  assert.deepEqual(favPut(again, gone, 0), again);
});

test('빈 상태에서 두 탭이 저마다 추가해도 둘 다 남는다', () => {
  const src = readFileSync(new URL('../src/live/wc/core/storage.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.match(src, /const DEFAULT_SETTINGS = \{[^\n]*favLinks: \[\]/, '기준값이 배열이어야 합쳐진다');
  const ctx = vm.createContext({}), i = src.indexOf('  const sameLocal ='), j = src.indexOf('  // Stored values read', i);
  vm.runInContext(src.slice(i, j) + '\nthis.m = mergeLocal;', ctx);
  const a = {favLinks: mk('a.example.com')}, b = {favLinks: mk('b.example.com')};
  assert.deepEqual(JSON.parse(JSON.stringify(ctx.m({favLinks: []}, a, b).favLinks.map(f => f.name))).sort(), ['a', 'b']);
});

test('메뉴 맨 아래(설정 밑)에 즐겨찾기 단추 하나만 둔다: 담은 수와 상관없이 링크를 늘어놓지 않는다', () => {
  assert.match(readFileSync(new URL('../src/live/wc/core/views.js', import.meta.url), 'utf8'), /item\(settingsView\) : ''\) \+ \(typeof favNavHtml === 'function' \? favNavHtml\(\) : ''\)/);
  const src = readFileSync(new URL('../src/live/wc/core/fav.js', import.meta.url), 'utf8'), i = src.indexOf('  function favNavHtml() {'), j = src.indexOf('  // 단추 한 칸도', i);
  for (const list of [[], mk('a.example.com'), mk('a.example.com', 'b.example.com', 'c.example.com')]) {
    const ctx = vm.createContext({favList: () => list, ic: () => ''}); const html = vm.runInContext(src.slice(i, j) + ';favNavHtml()', ctx);
    assert.equal((html.match(/<(a|button)\b/g) || []).length, 1); assert.doesNotMatch(html, /href|example\.com/); assert.match(html, list.length ? /data-act="favMenu"/ : /data-act="favManage"/);
  }
});

test('여는 방식: 고른 것만 저장하고, 막힌 사이트는 비서 안을 골라도 새 탭으로 연다', () => {
  const l = mk('a.example.com', 'b.example.com'), kpi = favClean(FAV_DEFAULTS)[0];
  assert.equal(favOpenAs(l[0]), 'tab'); assert.equal('open' in favHow(l, l[0].id, 'tab')[0], false);
  const one = favHow(l, l[0].id, 'in'); assert.deepEqual(one.map(favOpenAs), ['in', 'tab']); assert.equal(favHowOf(one), ''); assert.equal(favHowOf(l), 'tab'); assert.equal(favHowOf([]), '');
  assert.equal(favOpenAs({...kpi, open: 'in'}), 'tab'); assert.equal(favOpenAs({...kpi, open: 'win'}), 'win');
  const all = favHowAll([...l, kpi], 'in'); assert.deepEqual(all.map(favOpenAs), ['in', 'in', 'tab']); assert.equal(favHowOf(all), 'in', '열 수 없는 것 때문에 섞인 것으로 보지 않는다');
  assert.deepEqual(favHowAll(favHowAll(all, 'win'), 'tab'), [...l, kpi]);
  assert.equal(favEdit(one, l[0].id, {url: 'a.example.com', name: '새 이름'}).item.open, 'in', '이름을 고쳐도 남는다'); assert.equal(favMove(one, l[0].id, 1)[1].open, 'in');
  assert.equal(favAdd(l, {url: 'c.example.com', open: 'win'}).item.open, 'win'); assert.equal('open' in favClean([{url: 'a.example.com', open: '"><x'}])[0], false);
});

test('비서 안에서 열 수 없는 주소: http, 그룹웨어 자신, 막아 둔 사이트. 퍼가기 주소와 모르는 사이트는 연다', () => {
  for (const no of ['http://a.example.com/', 'https://gw.bwyf.or.kr/#/x', 'https://www.google.com/', 'https://docs.google.com/spreadsheets/d/1', 'https://github.com/x', 'https://bwyf-kpi.vercel.app/', 'x']) assert.ok(favNoFrame(no), no);
  for (const ok of ['https://a.example.com/', 'https://youth-survey-tool.vercel.app/', 'https://to-hwpx.vercel.app/#/start', 'https://www.youtube.com/embed/abc', 'https://docs.google.com/forms/d/e/1/viewform?embedded=true', 'https://notgithub.com/']) assert.equal(favNoFrame(ok), '', ok);
});

test('여는 방식도 다른 PC와 맞춘다. 예전 기록과 섞여도 목록을 잃지 않는다', () => {
  const l = mk('a.example.com', 'b.example.com'), mine = favHow(l, l[1].id, 'in');
  const meta = t => ({title: '[GW 비서] 즐겨찾기 - 지우지 마세요', meta: {fav: JSON.parse(/\{.*\}/s.exec(t)[0]).fav}});
  const c = favSyncCompose(mine), back = favSyncRead([meta(c.text)]);
  assert.equal(back.ok, true); assert.equal(favSame(back.list, mine), true); assert.equal(favSame(l, mine), false, '방식만 바꿔도 맞출 것이 있다');
  assert.equal(favSyncMerge(l, l, mine).list[1].open, 'in', '다른 PC에서 바꾼 방식을 받는다'); assert.equal(favSyncMerge(l, mine, l).list[1].open, 'in', '이 PC에서 바꾼 방식을 지킨다');
  const old = favSyncRead([meta(c.text.replace(/,"m":"\w*"/, ''))]); assert.equal(old.ok, true); assert.equal(old.old, true); assert.equal(back.old, undefined);
  assert.equal(favSyncOpens(old.list, mine)[1].open, 'in', '예전 버전이 고쳐 쓴 기록이 이 PC의 방식을 지우지 않는다');
  assert.equal(favSyncRead([meta(favSyncCompose(l).text)]).old, undefined, '모두 새 탭으로 바꾼 것은 지운 것이 아니라 고른 것이다');
});

test('확장: 새 창은 주소줄 없는 창으로 열고, 다시 누르면 그 창을 앞으로. 탭으로 연 것과 섞이지 않는다', async () => {
  const b = background(), u = 'https://a.example.com/', win = {win: true, w: 1200, h: 99999};
  assert.equal((await b.ask(u)).reused, false); assert.equal((await b.ask(u, win)).reused, false);
  assert.deepEqual(b.log[1], ['popup', u, 'popup', 1200, 1600]);
  assert.equal((await b.ask(u, win)).reused, true); assert.deepEqual(b.log.at(-1), ['window', 9, true]);
  assert.equal((await b.ask('javascript:alert(1)', win)).ok, false);
});

test('비서 안: 연 사이트가 그룹웨어 탭을 옮기지 못하고, 새 버전 교체는 쓰는 동안 미룬다', () => {
  const box = readFileSync(new URL('../src/live/wc/core/fav-box.js', import.meta.url), 'utf8'), gov = readFileSync(new URL('../src/live/wc/safety/governance.js', import.meta.url), 'utf8');
  const sand = /setAttribute\('sandbox', '([^']+)'/.exec(box)[1].split(' ');
  assert.ok(sand.includes('allow-scripts')); assert.equal(sand.some(x => x.startsWith('allow-top-navigation')), false);
  assert.match(gov, /favBoxHold\(\)\)\) return false/); assert.ok(box.indexOf('el.src = f.url') < box.indexOf('lastElementChild.append(el)'));
});
