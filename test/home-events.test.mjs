import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {defaultDispatch, isRegistered, handlerOf} from './lib/handlers.mjs';
import {handlerSource} from './lib/handlers.mjs';
import {OWNERS_SRC} from './lib/storage.mjs';

const events = handlerSource();
const home = readFileSync(new URL('../src/live/wc/home/home-view.js', import.meta.url), 'utf8');
test('home and chat actions dispatch to their own registered handlers, not document search', () => {
  // R1 4b: core/events.js 는 case 목록 없이 default 에서 HOME_ACTS 로 넘긴다. 홈·대화 이름은 뼈대 case 가 아니라 등록 처리기여야 한다.
  assert.ok(defaultDispatch(events), 'default dispatches to HOME_ACTS');
  for (const name of ['homeTile','homeNext','homeOpenToday','chatChip','chatSend','chatStop','chatClear','chatConfirm','chatCancel','chatSetupAi','chatFocus','chatOpenItem','chatNav']) {
    assert.ok(isRegistered(name), name + ' is registered');
    assert.doesNotMatch(events, new RegExp("case '" + name + "':"), name + ' is not a core case');
  }
  assert.match(handlerOf('dfSearch'), /dfAct\(/);
});
test('default dispatch calls only own registered functions and returns async handler promises', async () => {
  const line = defaultDispatch(events);
  const HOME_ACTS = {sync: () => 'ok', later: async () => 'done', notFn: 1};
  const run = act => vm.runInNewContext(`(function(){ const actEl = {}, v = '', e = {}; switch (act) { ${line} } return 'ignored'; })()`, {HOME_ACTS, act, Object});
  assert.equal(run('sync'), 'ok');
  assert.equal(await run('later'), 'done');
  for (const act of ['__proto__', 'toString', 'constructor', 'notFn', 'missing']) assert.equal(run(act), 'ignored', act);
});
test('home cards reset old filters and open the correct views', () => {
  const fn = home.match(/HOME_ACTS\.homeTile = \(el, v\) => \{([\s\S]*?)\n  \};/)[0];
  const S = {filter: {showHidden:true, onlyNew:true}, cal: {offset: -2}};
  const calls = [];
  const context = {HOME_ACTS: {}, S, go: v => calls.push(v), teamCfg: () => S.cal, today: () => '2026-11-14'};
  vm.createContext(context); vm.runInContext(OWNERS_SRC + '\n' + fn, context);
  for (const [id, view, level] of [['urgent','today','urgent'],['todo','today','all'],['wait','today','wait']]) {
    context.HOME_ACTS.homeTile(null,id);
    assert.equal(calls.pop(),view); assert.equal(S.filter.level,level);
    assert.equal(S.filter.onlyNew,false); assert.equal(S.filter.showHidden,false);
  }
  context.HOME_ACTS.homeTile(null,'schedule'); assert.equal(calls.pop(),'calendar'); assert.equal(S.cal.offset,0);
  context.HOME_ACTS.homeTile(null,'away'); assert.equal(calls.pop(),'calendar'); assert.equal(S.cal.day,'20261114');
});
