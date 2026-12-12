import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {handlerSource} from './lib/handlers.mjs';

const views = readFileSync(new URL('../src/live/wc/core/views.js', import.meta.url), 'utf8');
const events = handlerSource();
test('cancelled navigation preserves current view and selection', () => {
  const code = views.match(/const go = (?:\(v, opts\)|v) => \{[\s\S]+?\n  };\r?\n/)[0];
  const S = {view:'mail', sel:{key:'draft'}, pane:{url:'draft',expanded:true}, multi:new Set(['a'])};
  const context = {S, viewAvailable: () => true, leavePane:()=>false, render:()=>{throw Error('must not render')}, $:()=>null};
  vm.createContext(context); vm.runInContext(code + '\nthis.go=go;', context);
  assert.equal(context.go('budget'), false); assert.equal(S.view, 'mail'); assert.equal(S.pane.url,'draft'); assert.equal(S.sel.key,'draft');
});
test('explicit overlay close works while backdrop does not close through protected content', () => {
  assert.match(events, /act === 'closeOverlay' && hasStop && !actEl\.closest\('\[data-stop\]'\)/);
});
test('budget export uses the displayed month filter', () => {
  const line = events.match(/(?:case 'csvLedger':|HOME_ACTS\.csvLedger = (?:HOME_ACTS\.\w+ = )*(?:async )?(?:\([^)]*\)|\w+) => \{?)[^\n]+/)[0];
  assert.match(line, /ledgerView\(S\.budget\)\.map\(\(\{row\}\) => row\)/);
  assert.match(line, /R\.toCsv\(rows,/);
});
