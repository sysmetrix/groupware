import test from 'node:test';
import assert from 'node:assert/strict';
import {validateEndpoint, testConnection, setupUI, LIMITS} from '../src/live/ext/agent-hub.js';
import {readFile} from 'node:fs/promises';
const url='https://mcp.example.org/mcp';
const json=(x, extra={}) => new Response(JSON.stringify(x), {status:200,headers:{'content-type':'application/json',...extra}});
const ok=(id,result)=>json({jsonrpc:'2.0',id,result});
function server(list={tools:[{name:'<img>',description:'<script>bad</script>'}]}) { const calls=[]; return {calls, fetch:async (u,o)=>{calls.push({u,o,body:JSON.parse(o.body)}); if(calls.length===1)return json({jsonrpc:'2.0',id:1,result:{protocolVersion:'2025-03-26'}},{'mcp-session-id':'abc'}); if(calls.length===2)return new Response(null,{status:202}); return ok(2,list);}}; }
test('strict URL validation',()=>{ for(const u of ['http://example.com','https://u:p@example.com','https://example.com/#x','https://example.com/#','https://example.com/?secret=1','https://127.0.0.1','https://2130706433','https://[::1]','https://localhost','https://x.localhost','https://example.local','https://host.internal','https://intranet','https://example.com.']) assert.throws(()=>validateEndpoint(u),u); assert.deepEqual(validateEndpoint('https://mcp.example.org:8443/mcp'),{url:'https://mcp.example.org:8443/mcp',permission:'https://mcp.example.org/*'}); });
test('only initialize, initialized and tools/list with safe fetch options',async()=>{const s=server(); assert.deepEqual(await testConnection(url,s.fetch),[{name:'<img>',description:'<script>bad</script>'}]); assert.deepEqual(s.calls.map(c=>c.body.method),['initialize','notifications/initialized','tools/list']); for(const c of s.calls){assert.equal(c.u,url);assert.equal(c.o.credentials,'omit');assert.equal(c.o.redirect,'error');assert.equal(c.o.cache,'no-store');assert.equal(c.o.referrerPolicy,'no-referrer');assert.ok(c.o.signal);} assert.equal(s.calls[1].o.headers['Mcp-Session-Id'],'abc');assert.equal(s.calls[2].o.headers['MCP-Protocol-Version'],'2025-03-26');});
test('rejects oversized, paginated and invalid responses',async()=>{for(const list of [{tools:Array(101).fill({name:'x'})},{tools:[],nextCursor:'more'},{tools:[{name:'x'.repeat(LIMITS.text+1)}]},{tools:'x'}]) await assert.rejects(testConnection(url,server(list).fetch)); await assert.rejects(testConnection(url,async()=>new Response('x'.repeat(LIMITS.bytes+1),{headers:{'content-type':'application/json'}}))); await assert.rejects(testConnection(url,async()=>new Response('{}',{headers:{'content-type':'application/json','content-length':String(LIMITS.bytes+1)}}))); await assert.rejects(testConnection(url,async()=>new Response('bad',{headers:{'content-type':'application/json'}}))); });
test('SSE response supported and JSON-RPC id checked',async()=>{let i=0; const fetch=async()=>{i++; if(i===2)return new Response(null,{status:202}); let data=i===1?{jsonrpc:'2.0',id:1,result:{protocolVersion:'2024-11-05'}}:{jsonrpc:'2.0',id:2,result:{tools:[]}}; return new Response('event: message\ndata: '+JSON.stringify(data)+'\n\n',{headers:{'content-type':'text/event-stream'}})};assert.deepEqual(await testConnection(url,fetch),[]);await assert.rejects(testConnection(url,async()=>ok(999,{})));});
test('UI calls permission only in explicit click, renders text and hides errors',async()=>{const nodes={}; for(const id of ['endpoint','connect','status','tools'])nodes[id]={value:'',textContent:'',children:[],disabled:false,addEventListener(_,f){this.click=f},replaceChildren(){this.children=[]},appendChild(x){this.children.push(x)}};const doc={getElementById:id=>nodes[id],createElement:()=>({textContent:''})}; let requests=0; setupUI(doc,{permissions:{request:()=>{requests++;return Promise.resolve(true)}}},async()=>[{name:'<img>',description:'<script>bad</script>'}]);assert.equal(requests,0);nodes.endpoint.value=url;nodes.connect.click();assert.equal(requests,1);await new Promise(r=>setImmediate(r));assert.equal(nodes.tools.children[0].textContent,'<img> — <script>bad</script>');assert.match(nodes.status.textContent,/도구 목록 조회 성공/);});
test('UI invalid input and secret-bearing failures never exposed',async()=>{const nodes={};for(const id of ['endpoint','connect','status','tools'])nodes[id]={value:'',textContent:'',children:[],disabled:false,addEventListener(_,f){this.click=f},replaceChildren(){this.children=[]},appendChild(x){this.children.push(x)}};const doc={getElementById:id=>nodes[id],createElement:()=>({textContent:''})};let count=0;setupUI(doc,{permissions:{request:()=>{count++;return Promise.resolve(true)}}},async()=>{throw Error('secret-token')});nodes.endpoint.value='http://example.com';nodes.connect.click();assert.equal(count,0);nodes.endpoint.value=url;nodes.connect.click();await new Promise(r=>setImmediate(r));assert.doesNotMatch(nodes.status.textContent,/secret-token/);});
test('HTML uses external script and explicitly declares unsupported capabilities',async()=>{const html=await readFile(new URL('../src/live/ext/agent-hub.html',import.meta.url),'utf8');assert.match(html,/src="agent-hub.js"/);for(const term of ['인증','토큰','도구 실행','스킬 자동실행','지원하지 않습니다']) assert.ok(html.includes(term));const js=await readFile(new URL('../src/live/ext/agent-hub.js',import.meta.url),'utf8');assert.doesNotMatch(js,/innerHTML|insertAdjacentHTML|postMessage/);});

test('사용자가 명시적으로 선택한 호스트의 선택 권한만 해제한다', async () => {
  const nodes={}; for(const id of ['endpoint','connect','revoke','status','tools']) nodes[id]={value:'',textContent:'',addEventListener(_,f){this.click=f},replaceChildren(){},appendChild(){}};
  const removed=[]; setupUI({getElementById:id=>nodes[id]}, {permissions:{remove:async value=>{removed.push(value);return true;}}});
  nodes.endpoint.value=url; await nodes.revoke.click();
  assert.deepEqual(removed,[{origins:['https://mcp.example.org/*']}]); assert.match(nodes.status.textContent,/해제했습니다/);
});

test('open SSE streams finish at matching event, including chunked CRLF and UTF-8', async () => {
  let i = 0, cancelled = 0;
  const encoder = new TextEncoder();
  const fetch = async () => {
    i++;
    if (i === 2) return new Response(null, {status:202});
    const result = i === 1 ? {protocolVersion:'2025-03-26'} : {tools:[{name:'도구'}]};
    const text = ': keepalive\r\ndata: '+JSON.stringify({jsonrpc:'2.0',id:999,result:{}})+'\r\n\r\ndata: '+JSON.stringify({jsonrpc:'2.0',id:i === 1 ? 1 : 2,result})+'\r\n\r\n';
    const bytes = encoder.encode(text);
    const stream = new ReadableStream({start(controller) { for (const byte of bytes) controller.enqueue(Uint8Array.of(byte)); }, cancel() { cancelled++; }});
    return new Response(stream,{headers:{'content-type':'text/event-stream'}});
  };
  const result = await Promise.race([testConnection(url,fetch), new Promise((_,reject)=>setTimeout(()=>reject(Error('stream was not closed')),500))]);
  assert.deepEqual(result,[{name:'도구',description:''}]);
  assert.equal(cancelled,2);
});
