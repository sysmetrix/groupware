// Independent extension page only. Never bridge requests from a web page.
import {reviewSkill, MAX_SKILL_BYTES} from './skill-review.mjs';
export const LIMITS = Object.freeze({ bytes: 262144, tools: 100, text: 1000, timeout: 15000 });
export function validateEndpoint(input) {
  if (typeof input !== 'string' || input.length > 2048 || input !== input.trim() || /[\x00-\x20\x7f]/.test(input) || !/^https:\/\/[^/?#@]+(?:[/?#]|$)/i.test(input)) throw new Error('invalid');
  let u;
  try { u = new URL(input); } catch { throw new Error('invalid'); }
  const host = u.hostname.toLowerCase();
  // URL canonicalizes alternate IPv4 spellings. Also reject all IPv6 literals.
  if (u.protocol !== 'https:' || u.username || u.password || u.hash || u.search ||
      input.includes('#') || input.includes('?') || host.startsWith('[') ||
      /^(?:\d+\.)*\d+$/.test(host) || host === 'localhost' || host.endsWith('.localhost') ||
      host.endsWith('.') || !host.includes('.') || host.endsWith('.local') || host.endsWith('.internal')) throw new Error('invalid');
  return { url: u.href, permission: 'https://' + host + '/*' };
}
async function readLimited(response) {
  const length = response.headers.get('content-length');
  if (length && (!/^\d+$/.test(length) || Number(length) > LIMITS.bytes)) throw new Error('response');
  if (!response.body) throw new Error('response');
  const reader = response.body.getReader(); let total = 0; const parts = [];
  try {
    while (true) { const {done, value} = await reader.read(); if (done) break; total += value.byteLength; if (total > LIMITS.bytes) throw new Error('response'); parts.push(value); }
  } finally { await reader.cancel().catch(() => {}); }
  const bytes = new Uint8Array(total); let offset = 0;
  for (const part of parts) { bytes.set(part, offset); offset += part.byteLength; }
  return new TextDecoder('utf-8', {fatal:true}).decode(bytes);
}
async function readSseRpc(response, id) {
  const length = response.headers.get('content-length');
  if (length && (!/^\d+$/.test(length) || Number(length) > LIMITS.bytes)) throw new Error('response');
  if (!response.body) throw new Error('response');
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8', {fatal:true});
  let total = 0, pending = '', data = [];
  function lineReceived(line) {
    if (line === '') {
      if (!data.length) return undefined;
      const message = JSON.parse(data.join('\n')); data = [];
      if (!message || message.jsonrpc !== '2.0' || message.id !== id) return undefined;
      if (message.error || !message.result || typeof message.result !== 'object') throw new Error('response');
      return message.result;
    }
    if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''));
    else if (line === 'data') data.push('');
    return undefined;
  }
  try {
    while (true) {
      const {done, value} = await reader.read();
      if (done) throw new Error('response');
      total += value.byteLength;
      if (total > LIMITS.bytes) throw new Error('response');
      pending += decoder.decode(value, {stream:true});
      let match;
      while ((match = /\r\n|\r|\n/.exec(pending))) {
        // Hold a trailing CR until the next chunk to distinguish CRLF.
        if (match[0] === '\r' && match.index === pending.length - 1) break;
        const result = lineReceived(pending.slice(0, match.index));
        pending = pending.slice(match.index + match[0].length);
        if (result !== undefined) return result;
      }
    }
  } finally { reader.cancel().catch(() => {}); }
}
function parseRpc(text, type, id) {
  let messages;
  if (type.includes('application/json')) messages = [JSON.parse(text)];
  else if (type.includes('text/event-stream')) {
    messages = text.split(/\r?\n\r?\n/).map(block => block.split(/\r?\n/).filter(line => line.startsWith('data:')).map(line => line.slice(5).trimStart()).join('\n')).filter(Boolean).map(data => JSON.parse(data));
  } else throw new Error('response');
  const matches = messages.filter(m => m && m.jsonrpc === '2.0' && m.id === id);
  if (matches.length !== 1 || matches[0].error || !matches[0].result || typeof matches[0].result !== 'object') throw new Error('response');
  return matches[0].result;
}
export async function testConnection(endpoint, fetchImpl = fetch) {
  const {url} = validateEndpoint(endpoint);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LIMITS.timeout);
  let session = ''; let version = '';
  async function send(method, params, id) {
    const headers = {'Content-Type':'application/json', 'Accept':'application/json, text/event-stream'};
    if (session) headers['Mcp-Session-Id'] = session;
    if (version) headers['MCP-Protocol-Version'] = version;
    const message = {jsonrpc:'2.0', method}; if (params !== undefined) message.params = params; if (id !== undefined) message.id = id;
    const response = await fetchImpl(url, {method:'POST', headers, body:JSON.stringify(message), credentials:'omit', redirect:'error', cache:'no-store', referrerPolicy:'no-referrer', signal:controller.signal});
    if (!response.ok || response.redirected) throw new Error('response');
    const receivedSession = response.headers.get('mcp-session-id');
    if (receivedSession !== null) {
      if (!/^[\x21-\x7e]{1,256}$/.test(receivedSession) || (session && session !== receivedSession)) throw new Error('response');
      session = receivedSession;
    }
    if (id === undefined) { if (response.body) await readLimited(response); return; }
    const type = (response.headers.get('content-type') || '').toLowerCase();
    if (type.includes('text/event-stream')) return readSseRpc(response, id);
    return parseRpc(await readLimited(response), type, id);
  }
  try {
    const init = await send('initialize', {protocolVersion:'2025-03-26', capabilities:{}, clientInfo:{name:'GW Assistant Connection Test', version:'1.0.0'}}, 1);
    if (init.protocolVersion !== '2025-03-26' && init.protocolVersion !== '2024-11-05') throw new Error('response');
    version = init.protocolVersion;
    await send('notifications/initialized');
    const result = await send('tools/list', {}, 2);
    if (!Array.isArray(result.tools) || result.tools.length > LIMITS.tools || result.nextCursor != null) throw new Error('response');
    return result.tools.map(tool => {
      if (!tool || typeof tool.name !== 'string' || !tool.name || tool.name.length > LIMITS.text || (tool.description !== undefined && (typeof tool.description !== 'string' || tool.description.length > LIMITS.text))) throw new Error('response');
      return {name:tool.name, description:tool.description || ''};
    });
  } finally { clearTimeout(timer); }
}
export function setupUI(doc, extension, run = testConnection) {
  const input = doc.getElementById('endpoint'), button = doc.getElementById('connect'), status = doc.getElementById('status'), list = doc.getElementById('tools');
  const revoke = doc.getElementById('revoke');
  if (revoke) revoke.addEventListener('click', async () => {
    try {
      const endpoint = validateEndpoint(input.value);
      const removed = await extension.permissions.remove({origins:[endpoint.permission]});
      status.textContent = removed ? '해당 호스트의 선택적 권한을 해제했습니다. 다른 기능도 이 권한을 사용했다면 다시 허용해야 할 수 있습니다.' : '권한을 해제하지 못했습니다. 확장 프로그램 설정을 확인해 주세요.';
    } catch { status.textContent = '주소 또는 권한 설정을 확인해 주세요.'; }
  });
  button.addEventListener('click', () => {
    let endpoint;
    try { endpoint = validateEndpoint(input.value); } catch { list.replaceChildren(); status.textContent = '공개 HTTPS 주소를 확인해 주세요. 사용자정보, 쿼리, fragment, IP 주소 및 localhost는 사용할 수 없습니다.'; return; }
    button.disabled = true; list.replaceChildren(); status.textContent = '호스트 권한을 요청하는 중입니다.';
    // Must be invoked directly during the user's click, before any await.
    let permission;
    try { permission = extension.permissions.request({origins:[endpoint.permission]}); }
    catch { button.disabled = false; status.textContent = '권한을 요청하지 못했습니다. 확장 프로그램 설정을 확인해 주세요.'; return; }
    Promise.resolve(permission).then(async granted => {
      if (!granted) { status.textContent = '호스트 접근 권한이 허용되지 않았습니다.'; return; }
      status.textContent = '서버에 연결하는 중입니다.';
      const tools = await run(endpoint.url);
      for (const tool of tools) { const li = doc.createElement('li'); li.textContent = tool.name + (tool.description ? ' — ' + tool.description : ''); list.appendChild(li); }
      status.textContent = '도구 목록 조회 성공: ' + tools.length + '개. 도구 실행이나 비서 연결은 지원하지 않습니다.';
    }).catch(() => { list.replaceChildren(); status.textContent = '목록 조회에 실패했습니다. 서버와 네트워크를 확인해 주세요.'; }).finally(() => { button.disabled = false; });
  });
}
export function setupSkillUI(doc) {
  const file = doc.getElementById('skill-file'), button = doc.getElementById('review-skill'), status = doc.getElementById('skill-status');
  button.addEventListener('click', async () => {
    const f = file.files && file.files[0];
    if (!f || f.name.toLowerCase() !== 'skill.md' || f.size > MAX_SKILL_BYTES) { status.textContent = '64KB 이하 SKILL.md 파일을 선택해 주세요.'; return; }
    try {
      const result = reviewSkill(await f.text(), '사용자가 선택한 파일');
      if (!result.ok) { status.textContent = '지원하지 않는 서식이거나 파일이 올바르지 않습니다. 설치·실행하지 않았습니다.'; return; }
      const labels = {'authority-or-priority': '권한·지시 변경', 'secret-exfiltration': '비밀정보 관련', 'script-or-command': '명령·스크립트'};
      status.textContent = `이름: ${result.untrusted.name} · 경고: ${result.warnings.length ? result.warnings.map(w => labels[w]).join(', ') : '탐지된 항목 없음'}. 안전을 보장하지 않으며 설치·실행하지 않았습니다.`;
    } catch { status.textContent = '파일을 읽지 못했습니다. 설치·실행하지 않았습니다.'; }
  });
}
// v1.178 설정 > 외부 연결에서 넘어온 주소(#allow=호스트 / #mcp=주소)를 이 창에서 사용자가 직접 허용·시험하게 한다.
// 접근 권한은 이 창의 단추를 누를 때만 요청한다(주소 이동만으로는 요청하지 않음).
export function setupAllow(doc, extension, hash) {
  const h = String(hash || '').replace(/^#/, ''), eq = h.indexOf('=');
  if (eq < 1) return;
  const kind = h.slice(0, eq);
  let val = ''; try { val = decodeURIComponent(h.slice(eq + 1)); } catch { return; }
  if (kind === 'mcp') {
    try { validateEndpoint(val); } catch { return; }
    const input = doc.getElementById('endpoint'); if (input) input.value = val;
    return;
  }
  if (kind !== 'allow') return;
  if (!/^[A-Za-z0-9.-]{3,253}$/.test(val)) return;
  let endpoint; try { endpoint = validateEndpoint('https://' + val + '/'); } catch { return; }
  const box = doc.getElementById('allow-box'), text = doc.getElementById('allow-text'), btn = doc.getElementById('allow-btn'), status = doc.getElementById('allow-status');
  if (!box || !text || !btn || !status) return;
  box.hidden = false;
  text.textContent = 'GW 비서가 ' + new URL(endpoint.url).hostname + ' 에서 자료를 읽도록 허용할까요? 허용하면 이 호스트에 대해서만 읽기(GET) 요청을 보냅니다. 철회는 아래 MCP 칸의 권한 해제 또는 Chrome 확장 프로그램 설정에서 할 수 있습니다.';
  btn.addEventListener('click', () => {
    let p;
    try { p = extension.permissions.request({origins: [endpoint.permission]}); } catch { status.textContent = '권한을 요청하지 못했습니다.'; return; }
    Promise.resolve(p).then(g => { status.textContent = g ? '허용했습니다. GW 비서 설정 화면에서 연결 시험을 눌러 주세요.' : '허용하지 않았습니다.'; }).catch(() => { status.textContent = '권한을 요청하지 못했습니다.'; });
  });
}
if (typeof document !== 'undefined' && typeof chrome !== 'undefined' && globalThis.location?.protocol === 'chrome-extension:') { setupUI(document, chrome); setupSkillUI(document); setupAllow(document, chrome, globalThis.location.hash); }
