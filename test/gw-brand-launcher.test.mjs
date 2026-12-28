import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {assemble, readSources} from '../scripts/live-build.mjs';

const read = p => fs.readFile(new URL('../' + p, import.meta.url), 'utf8');

test('bundled CI replaces both old marks and is shared with the tab; PNG sizes match their roles', async () => {
  const src = await readSources();
  assert.doesNotMatch(assemble(src).workcenter, /@WC_CI@|mascotImage/);
  assert.match(await read('src/live/wc/core/shell.js'), /draggable="false"/);
  assert.match(await read('src/live/wc/core/lifecycle.js'), /brandFavicon\.href = BRAND_ICON/);
  assert.throws(() => assemble({...src, brand: undefined}), /CI PNG/);
  for (const [name, w, h] of [['bwyf-ci-original',838,886], ['bwyf-ci-ui',56,56], ...[16,32,48,128,256].map(n => ['icon'+n,n,n])]) {
    const png = await fs.readFile(new URL('../src/live/ext/' + name + '.png', import.meta.url));
    assert.equal(png.subarray(0,8).toString('hex'), '89504e470d0a1a0a');
    assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)], [w,h]);
  }
});

test('launcher distinguishes loading, zero, partial and failed reads, capping only the badge', async () => {
  const views = await read('src/live/wc/core/views.js');
  const a = views.indexOf('    const items = S.a ? mineVisible() : [];');
  const b = views.indexOf('\n  }', a);
  assert.ok(a > 0 && b > a);
  const script = new vm.Script(views.slice(a,b));
  const check = (S, items = []) => {
    const fab = {dataset:{}}, fabBadge = {}, fabSummary = {};
    script.runInNewContext({S,fab,fabBadge,fabSummary,mineVisible:()=>items,stateOf:x=>x});
    return [fab.dataset.st,fabBadge.textContent,fabSummary.textContent];
  };
  assert.deepEqual(check({a:{failed:[]}}), ['ok','✓','오늘 처리할 일 없음']);
  assert.deepEqual(check({a:{failed:[]},error:'SESSION'}).slice(0,2), ['unknown','!']);
  assert.deepEqual(check({a:{failed:[{}]}}).slice(0,2), ['unknown','!']);
  assert.deepEqual(check({loading:true}).slice(0,2), ['idle','…']);
  assert.deepEqual(check({a:{failed:[]}}, Array(103).fill('urgent')), ['urgent','99+','긴급 업무 103건 · 전체 103건']);
});

test('hot update replaces the old launcher style without reloading the groupware tab', async () => {
  const shell = await read('src/live/wc/core/shell.js');
  const fn = shell.slice(shell.indexOf('  function fabStyle()'), shell.indexOf('  fabStyle();'));
  const styleId = 'bwyfgw-wc-fab-style';
  const old = {id: styleId, textContent: 'old style', remove() { styles.splice(styles.indexOf(this), 1); }};
  const styles = [old];
  const document = {getElementById: id => styles.find(s => s.id === id), createElement: () => ({}), head: {appendChild: s => styles.push(s)}};
  vm.runInNewContext(fn + 'fabStyle();', {document});
  assert.equal(styles.length, 1);
  assert.equal(styles[0].id, styleId);
  assert.match(styles[0].textContent, /#bwyfgw-wc-fab\[hidden\]\{display:none\}/);
});
