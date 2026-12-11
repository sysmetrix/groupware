import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {handlerSource} from './lib/handlers.mjs';

const read = p => fs.readFileSync(new URL('../src/live/' + p, import.meta.url), 'utf8');
const data = read('wc/core/data.js');
const cacheCode = data.slice(data.indexOf('  const previewCache ='), data.indexOf('  const isUserBusy ='));
function cacheFixture(docPreview) {
  const c = vm.createContext({currentKey:'A', GW:{docPreview}, Map, Promise, JSON});
  vm.runInContext(cacheCode + '\nthis.api={loadPreview,previewKey,previewCache,setUser:u=>currentKey=u};', c);
  return c.api;
}
test('preview cache isolates users and document identities, and coalesces in-flight requests', async () => {
  let calls=0, finish; const a=cacheFixture(() => {calls++; return new Promise(r=>finish=r);});
  const d={docId:'1',docNo:'N',title:'제목'};
  const p=a.loadPreview(d), q=a.loadPreview(d); await Promise.resolve(); assert.equal(calls,1);
  finish({found:true,text:'A'}); assert.equal((await p).text,'A'); await q;
  a.setUser('B'); const r=a.loadPreview(d); await Promise.resolve(); assert.equal(calls,2); finish({found:true,text:'B'}); assert.equal((await r).text,'B');
  const s=a.loadPreview({...d,docId:'2'}); await Promise.resolve(); assert.equal(calls,3); finish({found:true}); await s;
});
test('failed and ambiguous lookups can be retried without caching the failure', async () => {
  let calls=0; const a=cacheFixture(() => {calls++; if(calls===1) throw Error('offline'); return calls===2 ? {found:false,reason:'ambiguous'} : {found:true};});
  const d={docNo:'N',title:'제목'};
  assert.equal((await a.loadPreview(d)).reason,'error'); assert.equal((await a.loadPreview(d)).reason,'ambiguous'); assert.equal((await a.loadPreview(d)).found,true); assert.equal(calls,3);
});
test('document search index preserves available newlines while masking secrets', () => {
  const src=read('collector.browser.js');
  const helpers=src.slice(src.indexOf('  const indexText ='),src.indexOf('  // Foundation budget projects'));
  const c=vm.createContext({SECRET:/((?:password)\s*[:：=]?\s*)(\S+)/gi,str:(v,max)=>String(v||'').slice(0,max),mask:(v,max)=>String(v||'').slice(0,max),arr:v=>Array.isArray(v)?v:[],snippetAround:()=>'',LINKS:{doc:()=>''}});
  vm.runInContext(helpers+'\nthis.run=normalizeSearch;',c);
  const r=c.run('doc',{docContents:'첫 줄\r\npassword: secret\r마지막 줄',docTitle:'제목'},'제목');
  assert.equal(r.text,'첫 줄\npassword: [MASKED]\n마지막 줄');
});
test('document detail no longer performs an index excerpt lookup', () => {
  const src=read('wc/work/detail-pane.js');
  const doc=src.slice(src.indexOf('  function docPane('),src.indexOf('  function actsFor('));
  assert.doesNotMatch(doc,/loadPreview|pvBox|색인 발췌/);
  assert.doesNotMatch(handlerSource(),/HOME_ACTS\.docPreviewRetry/);
});
