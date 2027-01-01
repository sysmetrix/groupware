import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const scriptPath = path.join(root, 'scripts', '90-menu-smoke.browser.js');
const viewsPath = path.join(root, 'src', 'live', 'wc', 'core/views.js');
// v1.287: VIEWS 맨 앞 9개는 왼쪽 메뉴에 보이는 순서이며 그대로 숫자 단축키 1~9다.
const sidebar = ['home', 'monitor', 'today', 'calendar', 'attendance', 'budget', 'approval', 'policy', 'settings'];
const subtabs = ['mail', 'notifications', 'bbs', 'search', 'docs', 'people', 'mytodo', 'board', 'resource', 'gcal', 'gsync', 'overview', 'report', 'briefing', 'kpi'];

test('work90 menu smoke is syntactically valid and read-only', async () => {
  const source = await fs.readFile(scriptPath, 'utf8');
  assert.doesNotThrow(() => new vm.Script(source, {filename: '90-menu-smoke.browser.js'}));
  for (const id of [...sidebar, ...subtabs]) assert.match(source, new RegExp(`['\"]${id}['\"]`), `${id} contract missing`);
  for (const required of ['aria-current', 'aria-selected', "querySelector('h1')", 'page error events', 'no visible error']) assert.ok(source.includes(required), `${required} check missing`);
  for (const forbidden of ['fetch(', 'XMLHttpRequest', 'localStorage.', 'sessionStorage.', 'data-act="refresh"', 'submit', 'delete', 'remove(', 'window.open']) {
    assert.ok(!source.includes(forbidden), `read-only smoke must not contain ${forbidden}`);
  }
});

test('work90 menu smoke matches the 9 sidebar and embedded-view contracts', async () => {
  const views = await fs.readFile(viewsPath, 'utf8');
  const declared = [...views.matchAll(/\{id: '([^']+)', label: '([^']+)'\}/g)].map(match => match[1]);
  const parentBlock = views.match(/const VIEW_PARENT = \{([^}]+)\}/)?.[1] ?? '';
  const parents = Object.fromEntries([...parentBlock.matchAll(/(\w+): '([^']+)'/g)].map(match => [match[1], match[2]]));
  const visibleSidebar = declared.filter(id => !parents[id]);
  assert.deepEqual(visibleSidebar, sidebar);
  assert.deepEqual(Object.keys(parents), subtabs);
  assert.deepEqual(parents, {mail: 'approval', notifications: 'approval', bbs: 'approval', search: 'approval', docs: 'approval', people: 'approval', mytodo: 'today', board: 'today', resource: 'calendar', gcal: 'calendar', gsync: 'settings', overview: 'monitor', report: 'monitor', briefing: 'monitor', kpi: 'monitor'});
  // 왼쪽 메뉴 9개가 VIEWS 맨 앞에 있어야 숫자 단축키 1~9가 메뉴 순서와 같다.
  assert.deepEqual(declared.slice(0, 9), sidebar.slice(0, 9));
  // 화면에 그려지는 순서(NAV_GROUPS를 펼친 것 + 맨 아래 설정)가 번호 순서와 같아야 한다.
  const groups = views.match(/const NAV_GROUPS = (\[\[.*\]\]);/)?.[1];
  assert.ok(groups);
  assert.deepEqual([...vm.runInNewContext(groups).flatMap(g => [...g[1]]), 'settings'], declared.slice(0, 9));
});
