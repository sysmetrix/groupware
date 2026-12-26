// 메일·문서를 연 상세 창의 좁은 폭: 원본이 잘리지 않게 줄이고, 입력 화면은 건드리지 않으며, 첨부 뷰어를 '입력 중'으로 세지 않는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = p => fs.readFileSync(new URL('../src/live/' + p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const src = read('wc/work/mail-compose.js'), pane = read('wc/work/detail-pane.js'), css = read('wc.css');
const fit = src.slice(src.indexOf('  const paneDocNeed'), src.indexOf('  // v1.14.0: 그룹웨어 전체 화면'));
const compose = pane.split('\n').find(l => l.includes('const isMailCompose'));

const G = 'https://gw.bwyf.or.kr/#/popup?';
const DOC = G + 'MicroModuleCode=ea&callComp=UCAP001&diKeyCode=9', MAIL = G + 'callComp=UDAP002&muid=ab&keep=false&MicroModuleCode=mail', VIEW = 'https://gw.bwyf.or.kr/SynapDocViewServer/viewer/doc.html?key=a';

function make() {
  const timers = [], obs = [];
  const ctx = vm.createContext({ResizeObserver: class { constructor(fn) { this.fn = fn; obs.push(this); } observe() {} disconnect() { this.off = true; } }, setTimeout: fn => { timers.push(fn); }});
  vm.runInContext(compose + '\n' + fit + '\nglobalThis.api = {paneDocNeed, fitPaneDoc};', ctx);
  const open = (url, w) => { const f = {isConnected: true, hidden: false, style: {}, parentElement: {clientWidth: w, scrollLeft: 0}}; ctx.api.fitPaneDoc(f, url); obs.at(-1)?.fn(); return f; };
  return {ctx, timers, obs, open};
}

test('결재 문서·메일 원문·게시글·첨부 미리보기만 줄이고, 메일 쓰기·새 기안·다른 화면은 그대로 둔다', () => {
  const {ctx} = make(), n = ctx.api.paneDocNeed;
  assert.deepEqual([n(DOC), n(MAIL), n(VIEW), n(G + 'callComp=UFAP001&art_seq_no=5&cat_seq_no=2&MicroModuleCode=board')], [860, 680, 940, 680]);
  for (const u of [G + 'MicroModuleCode=mail&callComp=UDAP001&mailKind=reply&uid=1', G + 'MicroModuleCode=ea&callComp=UCAP001&tiKeyCode=20', 'https://gw.bwyf.or.kr/#/HP/HPD/HPD0110']) assert.equal(n(u), 0, u);
});

test('넓으면 원래 크기, 좁으면 폭에 맞추고, 55%보다 더 줄이지 않고 가운데부터 보인다', () => {
  const {open, obs} = make();
  const wide = open(DOC, 1182); assert.equal(wide.style.zoom, ''); assert.equal(wide.style.width, '100%');
  const mid = open(DOC, 662); assert.equal(Number(mid.style.zoom).toFixed(3), (662 / 860).toFixed(3)); assert.equal(mid.style.width, '100%');
  const slim = open(DOC, 372); assert.equal(slim.style.zoom, '0.55'); assert.equal(slim.style.width, '860px'); assert.ok(slim.parentElement.scrollLeft > 0);
  slim.parentElement.clientWidth = 1000; obs.at(-1).fn(); assert.equal(slim.style.zoom, '', '창을 넓히면 원래 크기로 돌아온다'); assert.equal(slim.parentElement.scrollLeft, 0);
  slim.isConnected = false; obs.at(-1).fn(); assert.equal(obs.at(-1).off, true, '닫으면 지켜보기를 멈춘다');
});

test('첨부 뷰어는 첫 쪽이 들어오거나 더 줄지 않을 때까지만 [축소]를 누른다', () => {
  for (const [sizes, clicks] of [[[3066, 1808, 640], 2], [[3066, 904, 904], 2], [[600], 0], [[720], 0]]) {
    const {open, timers} = make(), f = open(VIEW, 372); let i = 0, n = 0;
    const area = {clientWidth: 673, scrollLeft: 0};
    f.contentDocument = {querySelector: s => s === '#contents' ? area : s === '#controlbar-zoomout-btn' ? {click: () => { n++; i = Math.min(i + 1, sizes.length - 1); }} : {getBoundingClientRect: () => ({width: sizes[i]})}};
    for (let k = 0; k < 60 && timers.length; k++) timers.shift()();
    assert.equal(n, clicks); assert.equal(timers.length, 0, '끝나면 더 돌지 않는다');
  }
});

test('첨부 뷰어의 쪽 번호·찾기 칸은 입력으로 세지 않고, 메모 칸에 직접 쓴 것만 센다', () => {
  assert.match(pane, /const synap = doc => \/SynapDocViewServer\/i/);
  assert.match(pane, /viewer\(doc\) \|\| synap\(doc\) \? \[\]/);
  assert.match(pane, /if \(synap\(doc\) && target\?\.tagName !== 'TEXTAREA'\) return;/);
});

test('휴대폰 폭의 높이 제한은 요약 상태에만 걸리고, 전체 높이 보기를 줄이지 않는다', () => {
  assert.match(css, /#wc>#pane\[data-mode="summary"\]\{max-height:72dvh\}/);
  assert.doesNotMatch(css, /#wc>#pane\{[^}]*max-height/);
});
