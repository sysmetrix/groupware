import test from 'node:test';
import assert from 'node:assert/strict';
import {MCP_LIMITS, validateMcpServerUrl, parseMcpJsonRpcResponse, parseMcpTools} from '../src/live/mcp-model.mjs';

const response = (value, id = 1) => parseMcpJsonRpcResponse(JSON.stringify(value), id);
const tool = (name = 'example') => ({name, description: '비신뢰 설명', inputSchema: {type: 'object', properties: {query: {type: 'string'}}}});

test('HTTPS DNS URL만 허용하고 정규화된 주소를 돌려준다', () => {
  assert.equal(validateMcpServerUrl('HTTPS://Example.COM:443/mcp?x=1'), 'https://example.com/mcp?x=1');
  for (const value of ['http://example.com', 'https://user@example.com', 'https://@example.com', 'https://example.com/#x', 'https://example.com/#', 'https://localhost', 'https://a.localhost.', 'https://127.0.0.1', 'https://127.1', 'https://0x7f000001', 'https://[::1]', 'https://[::ffff:127.0.0.1]', 'https://example.com\\@evil.test', ' https://example.com', 'https://example.com\n', null, 'https://example.com/' + 'a'.repeat(MCP_LIMITS.urlBytes)]) {
    assert.throws(() => validateMcpServerUrl(value), undefined, String(value));
  }
});

test('JSON-RPC 응답의 버전, id, 결과와 오류를 엄격히 검사한다', () => {
  assert.deepEqual(response({jsonrpc: '2.0', id: 1, result: {tools: []}}).result, {tools: []});
  assert.equal(response({jsonrpc: '2.0', id: '1', error: {code: -32600, message: 'error'}}, '1').error.code, -32600);
  for (const value of [[], {}, {jsonrpc: '1.0', id: 1, result: {}}, {jsonrpc: '2.0', id: '1', result: {}}, {jsonrpc: '2.0', id: 1}, {jsonrpc: '2.0', id: 1, result: null, error: {}}, {jsonrpc: '2.0', id: 1, result: {}, method: 'x'}, {jsonrpc: '2.0', id: 1, error: {code: '1', message: 'x'}}, {jsonrpc: '2.0', id: 1, error: {code: 1, message: 3}}]) assert.throws(() => response(value));
  assert.throws(() => parseMcpJsonRpcResponse('{', 1));
  assert.throws(() => parseMcpJsonRpcResponse('{}', null));
});

test('응답 바이트, 깊이, 노드 제한을 적용한다', () => {
  assert.throws(() => parseMcpJsonRpcResponse(' '.repeat(MCP_LIMITS.responseBytes + 1), 1));
  assert.throws(() => response({jsonrpc: '2.0', id: 1, result: '한'.repeat(MCP_LIMITS.responseBytes / 2)}));
  let nested = null;
  for (let i = 0; i < MCP_LIMITS.responseDepth + 1; i++) nested = [nested];
  assert.throws(() => response({jsonrpc: '2.0', id: 1, result: nested}));
  assert.throws(() => response({jsonrpc: '2.0', id: 1, result: Array(MCP_LIMITS.responseNodes).fill(0)}));
});

test('도구 메타데이터는 명시적인 타입 및 이름 제한을 적용한다', () => {
  const original = tool();
  const parsed = parseMcpTools({tools: [original], nextCursor: 'next'});
  assert.deepEqual(parsed, {tools: [original], nextCursor: 'next'});
  assert.notEqual(parsed.tools[0].inputSchema, original.inputSchema);
  for (const input of [null, {}, {tools: {}}, {tools: [tool(), tool()]}, {tools: [tool('bad name')]}, {tools: [tool('')]}, {tools: [tool('a'.repeat(MCP_LIMITS.nameBytes + 1))]}, {tools: [{...tool(), description: 1}]}, {tools: [{...tool(), title: null}]}, {tools: [{...tool(), inputSchema: []}]}, {tools: [{...tool(), inputSchema: {type: 'string'}}]}, {tools: [], nextCursor: ''}, {tools: Array(MCP_LIMITS.tools + 1).fill(tool())}]) assert.throws(() => parseMcpTools(input));
});

test('스키마 바이트, 깊이, 노드 및 위험한 키를 제한한다', () => {
  const withSchema = schema => ({tools: [{...tool(), inputSchema: schema}]});
  assert.throws(() => parseMcpTools(withSchema({type: 'object', description: '한'.repeat(MCP_LIMITS.schemaBytes / 2)})));
  let nested = {};
  for (let i = 0; i < MCP_LIMITS.schemaDepth + 1; i++) nested = {items: nested};
  assert.throws(() => parseMcpTools(withSchema({type: 'object', nested})));
  assert.throws(() => parseMcpTools(withSchema({type: 'object', items: Array(MCP_LIMITS.schemaNodes).fill(0)})));
  assert.throws(() => parseMcpTools(withSchema(JSON.parse('{"type":"object","properties":{"__proto__":{"type":"string"}}}'))));
  const circular = {type: 'object'}; circular.self = circular;
  assert.throws(() => parseMcpTools(withSchema(circular)));
});
