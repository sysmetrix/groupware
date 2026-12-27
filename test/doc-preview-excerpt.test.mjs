import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {handlerSource} from './lib/handlers.mjs';

const read = p => fs.readFileSync(new URL('../src/live/' + p, import.meta.url), 'utf8');
const data = read('wc/core/data.js');
test('결재 상세에서 쓰지 않는 발췌 조회 도우미를 제거한다', () => {
  assert.equal(data.includes('function loadPreview('), false);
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
