import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const keys = readFileSync(new URL('../src/live/wc/core/timers-keys.js', import.meta.url), 'utf8');
const detail = readFileSync(new URL('../src/live/wc/work/detail-pane.js', import.meta.url), 'utf8');
const chunk = (s, a, b) => s.slice(s.indexOf(a), s.indexOf(b, s.indexOf(a)));
function harness({preview = false, dirty = false, confirm = false} = {}) {
  const original = {hidden: preview, isConnected: true};
  const viewer = {removed: false, remove() { this.removed = true; }};
  const frame = {querySelector: s => s.includes('data-pane-preview') ? viewer : original};
  const previous = {type: 'mail', key: 'original'};
  const S = {pane: {url: preview ? '/viewer' : '/compose', mounted: preview ? '/viewer' : '/compose', expanded: true, dirty: preview ? false : dirty, originalBack: {sel: previous, view: 'mail'}}, sel: {type:'frame'}, view:'today'};
  if (preview) S.pane.previewBack = {url:'/compose', mounted:'/compose', expanded:false, dirty, frame:original};
  let confirms = 0, renders = 0, paneRenders = 0;
  const ctx = {S, AUTO:{running:false}, $: s => s === '#frame' ? frame : s === '#frame iframe' ? (preview ? viewer : original) : null, confirm: () => { confirms++; return confirm; }, render: () => renders++, renderPane: () => paneRenders++};
  const src = chunk(detail, '  function leavePane()', '  // After the user') + chunk(detail, '  function returnFromOriginalScreen()', '  // Would opening this item') + chunk(keys, '  function handleKey(e)', "  root.addEventListener('keyup'") + ';handleKey';
  const handle = runInNewContext(src, ctx);
  return {S, original, viewer, previous, esc: (target = {}) => handle({key:'Escape', composedPath:()=>[target], stopPropagation(){}, preventDefault(){}}), counts:()=>({confirms,renders,paneRenders})};
}
test('Esc from attachment preview restores the same mounted compose iframe and unsaved state', () => {
  const h = harness({preview:true, dirty:true}); h.esc();
  assert.equal(h.S.pane.url, '/compose'); assert.equal(h.S.pane.mounted, '/compose'); assert.equal(h.S.pane.dirty, true);
  assert.equal(h.original.hidden, false); assert.equal(h.original.isConnected, true); assert.equal(h.viewer.removed, true);
  assert.equal(h.S.pane.previewBack, undefined); assert.equal(h.S.pane.expanded, false); assert.deepEqual(h.counts(), {confirms:0,renders:0,paneRenders:1});
});
test('Esc from dirty original screen respects cancellation and leaves all state intact', () => {
  const h = harness({dirty:true}); const back = h.S.pane.originalBack; h.esc();
  assert.equal(h.S.pane.url, '/compose'); assert.equal(h.S.pane.dirty, true); assert.equal(h.S.pane.originalBack, back);
  assert.deepEqual(h.counts(), {confirms:1,renders:0,paneRenders:0});
});
test('Esc after confirmation restores original selection and view', () => {
  const h = harness({dirty:true, confirm:true}); h.esc();
  assert.equal(h.S.sel, h.previous); assert.equal(h.S.view, 'mail'); assert.equal(h.S.pane.url, '');
  assert.equal(h.S.pane.originalBack, undefined); assert.equal(h.S.pane.expanded, false); assert.equal(h.S.pane.dirty, false);
  assert.deepEqual(h.counts(), {confirms:1,renders:1,paneRenders:0});
});
test('Esc while typing only blurs the editor and leaves preview intact', () => {
  const h = harness({preview:true, dirty:true}); let blurred = false; h.esc({tagName:'TEXTAREA', blur(){blurred = true;}});
  assert.equal(blurred, true); assert.equal(h.S.pane.url, '/viewer'); assert.equal(h.viewer.removed, false); assert.deepEqual(h.counts(), {confirms:0,renders:0,paneRenders:0});
});
