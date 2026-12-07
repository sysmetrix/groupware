import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const todo = readFileSync(new URL('../src/live/wc/todo/todo.js', import.meta.url), 'utf8');
const lines = todo.split('\n');
const loadLine = lines.find(l => l.includes("store.get('tdPrefs'"));
const saveLine = lines.find(l => l.includes("const todoPrefsSave = "));
const remember = todo.match(/  function todoSrcRemember\(src\) \{[^\n]*\}/)[0];
const today = readFileSync(new URL('../src/live/wc/home/today.js', import.meta.url), 'utf8');
const setSource = today.match(/  function todaySetSource\(src\) \{[^\n]*\}/)[0];

function boot(saved) {
  const mem = new Map(saved ? [['tdPrefs', saved]] : []);
  const c = {store: {get: (k, d) => (mem.has(k) ? mem.get(k) : d), set: (k, v) => mem.set(k, JSON.parse(JSON.stringify(v)))}, S: {}, mem,
    TD: {view: 'list', sort: 'smart', imp: 'all', doneSpan: 'month'}};
  vm.createContext(c);
  vm.runInContext(`${loadLine}\n${saveLine}\n${remember}\n${setSource}\nthis.todaySetSource = todaySetSource;`, c);
  return c;
}

test('전체·그룹웨어 선택은 개인 목록 환경설정과 함께 저장되고 다시 읽힌다', () => {
  const c = boot();
  c.todaySetSource('gw');
  assert.equal(c.S.todoSrc, 'gw'); assert.equal(c.mem.get('tdPrefs').src, 'gw'); assert.equal(c.mem.get('tdPrefs').view, 'list', '기존 항목을 지우지 않는다');
  c.todaySetSource('all');
  assert.equal(c.mem.get('tdPrefs').src, 'all');
  const again = boot({view: 'kanban', sort: 'due', imp: 'all', doneSpan: 'week', src: 'gw'});
  assert.equal(again.TD.src, 'gw'); assert.equal(again.TD.view, 'kanban');
  assert.equal(boot({view: 'list', src: 42}).TD.src, undefined, '문자열이 아닌 값은 버린다');
});
