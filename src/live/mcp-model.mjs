// MCP 서버에서 받은 값은 모두 비신뢰 데이터다. 이 모듈은 연결·실행·출력을 하지 않는다.
// 제한은 UTF-8 바이트 기준이며, 네트워크 계층도 수신 중 별도로 제한해야 한다.
export const MCP_LIMITS = Object.freeze({
  urlBytes: 2048, responseBytes: 1024 * 1024, responseDepth: 64,
  responseNodes: 50000, schemaBytes: 64 * 1024, schemaDepth: 32,
  schemaNodes: 10000, tools: 200, nameBytes: 128, textBytes: 8192,
});

const mcpBytes = value => new TextEncoder().encode(value).byteLength;
const mcpOwn = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
const mcpObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const mcpFail = message => { throw new TypeError(message); };
const mcpId = value => typeof value === 'string' || (Number.isSafeInteger(value));
const mcpDangerousKey = key => key === '__proto__' || key === 'constructor' || key === 'prototype';

/** 입력 URL의 명시적인 주소 형식만 검사한다. DNS 해석이나 연결 대상의 안전성은 보장하지 않는다. */
export function validateMcpServerUrl(input) {
  if (typeof input !== 'string' || !input || mcpBytes(input) > MCP_LIMITS.urlBytes ||
      /[\u0000-\u0020\u007f\\#]/.test(input)) mcpFail('Invalid server URL');
  // URL 파서는 빈 사용자정보 및 숫자 표기의 IP를 정규화하므로 원문과 파싱 결과를 모두 검사한다.
  const authority = /^https:\/\/([^/?#]*)/i.exec(input);
  if (!authority || authority[1].includes('@')) mcpFail('Invalid server URL authority');
  let url;
  try { url = new URL(input); } catch { mcpFail('Invalid server URL'); }
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (url.protocol !== 'https:' || url.username || url.password || !host ||
      host === 'localhost' || host.endsWith('.localhost') || host.startsWith('[') ||
      /^\d+(?:\.\d+){3}$/.test(host)) mcpFail('Server URL host is not allowed');
  return url.href;
}

// 반복 순회로 JSON 깊이·노드 수를 제한한다. 스키마의 위험한 객체 키도 거부한다.
function mcpCheckTree(root, maxDepth, maxNodes, rejectKeys = false) {
  const pending = [[root, 0]];
  let count = 0;
  while (pending.length) {
    const [value, depth] = pending.pop();
    if (++count > maxNodes || depth > maxDepth) mcpFail('JSON complexity limit exceeded');
    if (value && typeof value === 'object') {
      for (const key of Object.keys(value)) {
        if (rejectKeys && mcpDangerousKey(key)) mcpFail('Unsafe schema key');
        pending.push([value[key], depth + 1]);
      }
    }
  }
}

/** UTF-8로 디코딩된 단일 JSON-RPC 응답을 검증한다. SSE 프레이밍은 이 함수의 범위가 아니다. */
export function parseMcpJsonRpcResponse(text, expectedId) {
  if (typeof text !== 'string' || mcpBytes(text) > MCP_LIMITS.responseBytes) mcpFail('Response size or type invalid');
  if (!mcpId(expectedId)) mcpFail('Expected request id invalid');
  let body;
  try { body = JSON.parse(text); } catch { mcpFail('Invalid JSON'); }
  mcpCheckTree(body, MCP_LIMITS.responseDepth, MCP_LIMITS.responseNodes);
  if (!mcpObject(body) || body.jsonrpc !== '2.0' || !mcpOwn(body, 'id') ||
      !mcpId(body.id) || body.id !== expectedId || mcpOwn(body, 'method')) mcpFail('Invalid JSON-RPC response');
  const hasResult = mcpOwn(body, 'result');
  const hasError = mcpOwn(body, 'error');
  if (hasResult === hasError) mcpFail('Response must contain exactly one of result or error');
  if (hasError && (!mcpObject(body.error) || !Number.isSafeInteger(body.error.code) ||
      typeof body.error.message !== 'string' || mcpBytes(body.error.message) > MCP_LIMITS.textBytes)) mcpFail('Invalid JSON-RPC error');
  return body;
}

/** tools/list 결과를 검증한다. 반환된 문자열과 스키마는 여전히 비신뢰 자료다. */
export function parseMcpTools(result) {
  if (!mcpObject(result) || !Array.isArray(result.tools) || result.tools.length > MCP_LIMITS.tools) mcpFail('Invalid tools list');
  if (mcpOwn(result, 'nextCursor') && (typeof result.nextCursor !== 'string' || !result.nextCursor || mcpBytes(result.nextCursor) > MCP_LIMITS.textBytes)) mcpFail('Invalid next cursor');
  const names = new Set();
  const tools = result.tools.map(tool => {
    if (!mcpObject(tool) || typeof tool.name !== 'string' || mcpBytes(tool.name) > MCP_LIMITS.nameBytes ||
        !/^[A-Za-z0-9_.-]+$/.test(tool.name) || names.has(tool.name)) mcpFail('Invalid or duplicate tool name');
    names.add(tool.name);
    for (const field of ['title', 'description']) {
      if (mcpOwn(tool, field) && (typeof tool[field] !== 'string' || mcpBytes(tool[field]) > MCP_LIMITS.textBytes)) mcpFail('Invalid tool text');
    }
    if (!mcpObject(tool.inputSchema) || tool.inputSchema.type !== 'object') mcpFail('Invalid input schema');
    // tools/list는 parseMcpJsonRpcResponse의 JSON 결과를 전달해야 한다. 직접 호출에도 순환 등을 거부한다.
    let schemaText;
    try { schemaText = JSON.stringify(tool.inputSchema); } catch { mcpFail('Invalid input schema'); }
    if (typeof schemaText !== 'string' || mcpBytes(schemaText) > MCP_LIMITS.schemaBytes) mcpFail('Input schema size limit exceeded');
    const schema = JSON.parse(schemaText);
    mcpCheckTree(schema, MCP_LIMITS.schemaDepth, MCP_LIMITS.schemaNodes, true);
    const out = {name: tool.name, inputSchema: schema};
    if (mcpOwn(tool, 'title')) out.title = tool.title;
    if (mcpOwn(tool, 'description')) out.description = tool.description;
    return out;
  });
  const out = {tools};
  if (mcpOwn(result, 'nextCursor')) out.nextCursor = result.nextCursor;
  return out;
}
