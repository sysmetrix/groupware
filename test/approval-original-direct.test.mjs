import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read = p => fs.readFileSync(new URL('../src/live/wc/work/' + p, import.meta.url), 'utf8');
test('approval row and open button share direct opening and retain receipt preparation', () => {
  const src = read('actions.js');
  const lines = src.split('\n').filter(x => /HOME_ACTS\.(apOpen|selDoc) =/.test(x)).join('\n');
  let opened = [], prepared = [], rendered = 0, messages = [];
  const doc = {docId:'1', title:'문서', url:'/original', unread:true};
  const S = {apMore:{}, pane:{}, sel:null};
  const ctx = vm.createContext({HOME_ACTS:{}, S, findDoc:()=>doc, leavePane:()=>true, renderMain:()=>rendered++, openUrl:(url, opts)=>{opened.push([url,opts]); S.pane.url=url; return true;}, prepareMyReceipt:(...a)=>prepared.push(a), toast:m=>messages.push(m)});
  vm.runInContext(lines,ctx);
  const el={dataset:{kind:'myReceipt',id:'1'}}; const event={stopPropagation(){}};
  ctx.HOME_ACTS.selDoc(el,'',event);
  assert.equal(opened.length,1); assert.equal(opened[0][0],'/original'); assert.equal(opened[0][1].unread,undefined);
  assert.deepEqual(prepared,[['/original','1']]); assert.equal(rendered,1);
  doc.url=''; ctx.HOME_ACTS.apOpen(el,'',event); assert.equal(opened.length,1); assert.match(messages[0],/주소/);
});
test('search routes documents to original and retains other search item detail', () => {
  const actions=read('actions.js'); const line=actions.split('\n').find(x=>x.includes('HOME_ACTS.selSearch ='));
  let opened=[], pane=0; const S={search:{res:{groups:{doc:{items:[{type:'doc',docId:'1',title:'문서',url:'/doc'}]},board:{items:[{type:'board',id:'2'}]}}}},pane:{}};
  const ctx=vm.createContext({HOME_ACTS:{},S,leavePane:()=>true,renderMain(){},renderPane(){pane++},openUrl:(url)=>opened.push(url),toast(){}}); vm.runInContext(line,ctx);
  ctx.HOME_ACTS.selSearch({dataset:{t:'doc',id:'1'}}); assert.deepEqual(opened,['/doc']); assert.equal(pane,0);
  ctx.HOME_ACTS.selSearch({dataset:{t:'board',id:'2'}}); assert.equal(pane,1); assert.equal(opened.length,1);
  assert.match(read('docs.js'),/case 'dfSel'.*openUrl\(it\.url/);
});
