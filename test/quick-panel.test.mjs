import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const shell = readFileSync('src/live/wc/core/shell.js', 'utf8');
const views = readFileSync('src/live/wc/core/views.js', 'utf8');
const code = shell.slice(shell.indexOf('  const flowAccount'), shell.indexOf('  function quickRefreshPaint')) +
  views.slice(views.indexOf('  function flowSource('), views.indexOf('  async function flowPrepare('));
const origin = 'https://gw.example', doc = id => `${origin}/#/popup?diKeyCode=${id}&callComp=UCAP001`;
const NOW = Date.now(); // 만드는 사이 1ms가 넘어가면 최근순이 뒤바뀌므로 같은 시각을 쓴다
const recent = (key, label = 'Example item', at = NOW) => ({key, label, at});

function setup({saved = [], load, recall} = {}) {
  const account = {key:'sample-a', live:'sample-a'}, TD = {list:null, complete:false, cached:false, err:''};
  const log = [], byAccount = new Map([[account.key, saved]]);
  const S = {open:false, view:'home', budget:{}};
  const store = {
    get(k) { assert.equal(k, 'flowRecent'); log.push(['get', account.key]); return byAccount.get(account.key); },
    set(k, value) { assert.equal(k, 'flowRecent'); byAccount.set(account.key, value); },
  };
  const api = new Function('account', 'getUserKey', 'location', 'store', 'TD', 'S', 'open', 'todoFind', 'todoLoad', 'todoOpen', 'openUrl', 'loadBudget', 'budgetRecall', 'toast',
    'let currentKey = account.key;\n' + code + '\nreturn {flowRecentKey, flowRecentClean, flowRecentItems, flowRemember, quickNext, setKey: key => {currentKey = account.key = key;}};')(
    account, () => account.live, {origin}, store, TD, S, view => { S.open = true; S.view = view; log.push(['open', view]); },
    id => TD.list?.find(t => t.id === id), async opts => { log.push(['todoLoad', opts]); await load?.(TD, account); },
    id => log.push(['todoOpen', id]), (...args) => log.push(['openUrl', ...args]), () => log.push(['loadBudget']), recall && ((...args) => log.push(['budgetRecall', ...args])), msg => log.push(['toast', msg]));
  return {...api, account, TD, S, log, byAccount, items:() => api.flowRecentItems(account.key)};
}

test('restores a todo after loading, then reports a missing one', async () => {
  const a = setup({saved:[recent('todo:one'), recent('todo:gone')], load: td => { td.list = [{id:'one', title:'Renamed task'}]; td.complete = true; }});
  const [one, gone] = a.items();
  a.log.length = 0;
  await one.run();
  assert.deepEqual(a.log, [['open','today'], ['todoLoad',{sweep:false}], ['todoOpen','one']]);
  assert.deepEqual(a.items().map(x => x.label), ['Renamed task']);
  await gone.run();
  assert.equal(a.log.at(-1)[0], 'toast');
  a.TD.list[0].done = true;
  assert.deepEqual(a.items(), []);
  a.TD.complete = false;
  assert.deepEqual(a.items().map(x => x.label), ['Example item']);
  a.TD.complete = true; a.TD.cached = true;
  assert.deepEqual(a.items().map(x => x.label), ['Example item']);
});

test('validates document and restores document and budget actions after reload', () => {
  const a = setup({saved:[recent(doc(12), 'Example document'), recent('budget:T123:Cost:1', 'Example budget')]});
  const [d,b] = a.items();
  a.log.length = 0;
  d.run(); b.run();
  assert.deepEqual(a.log, [['open','approval'], ['openUrl',doc(12),{title:'Example document'}], ['open','budget'], ['loadBudget']]);
  assert.deepEqual(a.S.budget, {mode:'detail', project:'T123', filter:'Cost:1'});
  const fiscal = setup({saved:[recent('budget:T123:#2025')], recall:true});
  fiscal.items()[0].run();
  assert.deepEqual(fiscal.log.at(-1), ['budgetRecall','T123','',2025]);
});

test('drops expired, malformed, future, and unrecognized entries', () => {
  const {flowRecentClean} = setup();
  const now = Date.now(), week = 7 * 864e5;
  const good = recent('todo:one','Example task',now-week);
  assert.deepEqual(flowRecentClean(null, now), []);
  assert.deepEqual(flowRecentClean([good, null, 3, {}, recent('todo:', 'Empty id', now), recent('todo:new', 'New task', now),
    recent('todo:gone','Old',now-week-1), recent('todo:soon','Future',now+1), recent('todo:bad','',now),
    recent('todo:bad','Invalid time',String(now)), recent('note:one','Unknown',now), recent('budget:T123','Missing filter separator',now),
    recent('https://other.example/#/popup?diKeyCode=1&callComp=UCAP001','Wrong origin',now),
    recent(origin + '/#/popup?muid=7&boxName=INBOX','Mail',now)], now), [good]);
});

test('stores only five metadata records and shows up to three eligible items', () => {
  const a = setup({saved:Array.from({length:7}, (_,i) => recent('todo:' + i, 'Task ' + i, Date.now()-100-i))});
  let ran = false;
  a.flowRemember(doc(8),'Example document', () => { ran = true; });
  const saved = a.byAccount.get(a.account.key);
  assert.deepEqual(saved.map(x => x.key), [doc(8), 'todo:0', 'todo:1', 'todo:2', 'todo:3']);
  assert.ok(saved.every(x => Object.keys(x).sort().join(',') === 'at,key,label'));
  a.TD.list = [{id:'0',done:true}];
  assert.deepEqual(a.items().map(x => x.label), ['Example document','Task 1','Task 2']);
  a.items()[0].run();
  assert.equal(ran, true);
  a.flowRemember(doc(8), 'Updated title', () => {});
  assert.equal(a.byAccount.get(a.account.key).filter(x => x.key === doc(8)).length, 1);
});

test('checks the account before reading, writing, running, and after loading', async () => {
  const a = setup({saved:[recent('todo:one'), recent(doc(4))], load: (_,account) => { account.live = 'sample-b'; }});
  const [t,d] = a.items();
  a.log.length = 0;
  await t.run();
  assert.deepEqual(a.log, [['open','today'], ['todoLoad',{sweep:false}]]);
  a.log.length = 0;
  assert.deepEqual(a.items(), []);
  a.flowRemember(doc(6), 'Wrong account', () => {});
  d.run();
  assert.deepEqual(a.log, []);
  assert.equal(a.byAccount.get('sample-a').length, 2);
  a.setKey('sample-b');
  assert.deepEqual(a.items(), []);
  a.setKey('default'); a.account.live = 'default';
  a.log.length = 0;
  assert.deepEqual(a.items(), []);
  assert.deepEqual(a.log, []);
});

test('navigates to the nearest button in the adjacent row, with endpoints and launcher return', () => {
  const {quickNext} = setup();
  const rects = [[0,0,300], [40,0,95], [40,103,197], [40,205,300], [90,0,197], [90,205,300]]
    .map(([top,left,right]) => ({top,left,right}));
  assert.equal(quickNext(rects, 0, 'ArrowUp'), -1);
  assert.equal(quickNext(rects, 0, 'ArrowDown'), 2);
  assert.equal(quickNext(rects, 5, 'ArrowUp'), 3);
  assert.equal(quickNext(rects, 2, 'ArrowDown'), 4);
  assert.equal(quickNext(rects, 4, 'ArrowDown'), 4);
  assert.equal(quickNext(rects, 3, 'ArrowRight'), 4);
  assert.equal(quickNext(rects, 4, 'ArrowLeft'), 3);
  assert.equal(quickNext(rects, 0, 'ArrowLeft'), 0);
  assert.equal(quickNext(rects, 5, 'ArrowRight'), 5);
  assert.equal(quickNext(rects, 4, 'Home'), 0);
  assert.equal(quickNext(rects, 4, 'End'), 5);
});
