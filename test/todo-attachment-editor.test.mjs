import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
const src = await fs.readFile(new URL('../src/live/wc/todo/todo.js',import.meta.url),'utf8');
const cut = (a,b) => src.slice(src.indexOf('  function '+a),src.indexOf('  function '+b));
test('파일 선택 시 로컬 표시만, 연속 저장은 한 번만, 실패 시 선택 유지', async()=>{
  const TD={sel:'new'}, picker={}, hint={}, button={}, calls=[]; let finish;
  const ctx=vm.createContext({TD,root:{querySelector:()=>button}, S:{view:'mytodo'}, $:q=>q==='#tdeFiles'?picker:q==='#tdeFilesHint'?hint:null,
    esc:t=>t.replaceAll('<','&lt;'),todoFind:()=>null, todoReadEditor:()=>({title:'합성',files:TD.edFiles}),
    todoLoadFiles:id=>calls.push({refreshed:id}),toast(){},renderMain(){},todoCreate:o=>{calls.push(o);return new Promise(r=>{finish=r;});}});
  vm.runInContext(cut('todoFilesHint','todoEditorHtml')+cut('todoChange','todoInput')+src.slice(src.indexOf('  async function todoSaveEditor()'),src.indexOf('  function todoRerenderEditor')),ctx);
  ctx.todoChange({id:'tdeFiles',files:[new File(['demo'],'<sample>.txt')]});
  assert.equal(calls.length,0); assert.match(hint.innerHTML,/&lt;sample>/); const chosen=TD.edFiles;
  const first=ctx.todoSaveEditor(); await ctx.todoSaveEditor(); assert.equal(calls.length,1); assert.equal(picker.disabled,true); assert.equal(calls[0].files,chosen);
  finish({ok:false,text:'실패'}); await first; assert.equal(TD.edFiles,chosen); assert.equal(picker.disabled,false);
  const second=ctx.todoSaveEditor(); finish({ok:true,id:'td1'}); await second; assert.equal(TD.edFiles,null); assert.equal(TD.sel,'td1'); assert.equal(calls.at(-1).refreshed,'td1');
});

test('첨부 재조회는 이전 응답과 다른 계정의 응답을 무시한다', async()=>{
  const pending=[]; const box={innerHTML:''}; const TD={sel:'td1'};
  const ctx=vm.createContext({TD,currentKey:'A',todoGwOk:()=>true,GW:{todoAttachments:id=>new Promise((resolve,reject)=>pending.push({id,resolve,reject}))},$:()=>box,todoFind:id=>({id}),todoExistingFilesHtml:t=>TD.fileView.files?.map(f=>f.name).join(',')||'error',Promise});
  vm.runInContext(cut('todoLoadFiles','todoOpen'),ctx);
  ctx.todoLoadFiles('td1'); await Promise.resolve(); ctx.todoLoadFiles('td1'); await Promise.resolve();
  pending[0].resolve([{name:'오래된 파일'}]); await new Promise(setImmediate); assert.equal(box.innerHTML,'');
  pending[1].resolve([{name:'새 파일'}]); await new Promise(setImmediate); assert.equal(box.innerHTML,'새 파일');
  ctx.todoLoadFiles('td1'); await Promise.resolve(); ctx.currentKey='B'; pending[2].resolve([{name:'이전 계정'}]); await new Promise(setImmediate); assert.equal(box.innerHTML,'새 파일');
});
