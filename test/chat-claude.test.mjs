import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../src/live/chat.mjs';

// 지어낸 키 모양만 쓴다(실제 키 아님).
const FAKE_CLAUDE = 'sk-ant-api03-' + 'x'.repeat(40);

test('Claude 키 모양을 구분한다', () => {
  assert.equal(R.isClaudeKey(FAKE_CLAUDE), true);
  assert.equal(R.isClaudeKey(' ' + FAKE_CLAUDE + ' '), true);
  assert.equal(R.isClaudeKey('AIza' + 'x'.repeat(30)), false);
  assert.equal(R.isClaudeKey('sk-ant-짧음'), false);
  assert.equal(R.isClaudeModel(R.CLAUDE_DEFAULT_MODEL), true);
  assert.equal(R.isClaudeModel('gemini-flash-latest'), false);
});

test('Gemini 요청을 Claude 요청으로 바꾼다: 지시문, 대화, 도구, 도구 강제', () => {
  const tools = R.chatToGeminiTools([{name: 'get_leave_status', description: '연차 조회', params: {type: 'object', properties: {year: {type: 'number'}}}}, {name: 'list_tasks', description: '할 일'}]);
  const body = R.chatBuildRequest({system: '규칙입니다', contents: [{role: 'model', parts: [{text: '앞 답'}]}, {role: 'user', parts: [{text: '남은 연차?'}]}], tools, maxTokens: 700, toolMode: 'ANY'});
  const c = R.claudeFromGemini(body, 'claude-haiku-5-5');
  assert.equal(c.model, 'claude-haiku-5-5');
  assert.equal(c.system, '규칙입니다');
  assert.equal(c.max_tokens, 700 + R.AI_THINK_ROOM, '생각에 쓸 여유를 더한다');
  assert.deepEqual(c.output_config, {effort: 'low'});
  assert.equal('temperature' in c, false, 'Claude 5세대는 기본값이 아닌 temperature를 거절한다');
  assert.equal(c.messages[0].role, 'user', '첫 메시지는 사용자여야 한다');
  assert.deepEqual(c.messages.map(m => m.role), ['user', 'assistant', 'user']);
  assert.deepEqual(c.tool_choice, {type: 'any'});
  const leave = c.tools.find(t => t.name === 'get_leave_status');
  assert.equal(leave.input_schema.type, 'object');
  assert.equal(leave.input_schema.properties.year.type, 'number', '형식 이름은 소문자');
  assert.deepEqual(c.tools.find(t => t.name === 'list_tasks').input_schema, {type: 'object', properties: {}});
});

test('Claude 모델마다 받는 설정만 보낸다', () => {
  const rules = m => { const r = R.claudeModelRules(m); return [r.think, r.force]; };
  assert.deepEqual(rules('claude-haiku-5-5'), [true, true]);
  assert.deepEqual(rules('claude-sonnet-5-5'), [true, false]);
  assert.deepEqual(rules('claude-sonnet-5'), [true, true]);
  assert.deepEqual(rules('claude-opus-5-6'), [true, false]);
  assert.deepEqual(rules('claude-fable-5-1'), [true, false]);
  assert.deepEqual(rules('claude-haiku-4-5'), [false, true]);
  assert.deepEqual(rules('claude-sonnet-4-5-20250929'), [false, true]);
  assert.deepEqual(rules('claude-opus-4-20250514'), [false, true]);
  assert.deepEqual(rules('claude-3-7-sonnet-latest'), [false, true]);
  assert.deepEqual(rules('claude-next'), [true, false], '모르는 이름은 최신 규칙');
  const body = R.chatBuildRequest({system: '규칙', contents: [{role: 'user', parts: [{text: '연차'}]}], tools: R.chatToGeminiTools([{name: 'a', description: 'a'}]), maxTokens: 500, toolMode: 'ANY'});
  const s = R.claudeFromGemini(body, 'claude-sonnet-5-5');
  assert.equal(s.tool_choice, undefined); assert.match(s.system, /^규칙\n.*도구를 먼저 호출/);
  const old = R.claudeFromGemini(body, 'claude-haiku-4-5');
  assert.equal(old.max_tokens, 500); assert.equal(old.output_config, undefined); assert.deepEqual(old.tool_choice, {type: 'any'});
});

test('도구 호출과 결과를 같은 번호로 짝짓는다(번호가 없는 Gemini 결과도)', () => {
  const body = {contents: [
    {role: 'user', parts: [{text: '오늘 일정이랑 할 일'}]},
    {role: 'model', parts: [{functionCall: {id: 'toolu_A', name: 'get_schedule', args: {date: 'today'}}}, {functionCall: {name: 'list_tasks', args: {}}}]},
    {role: 'user', parts: [{functionResponse: {name: 'get_schedule', response: {result: {ok: true, text: '10시 회의'}}}}, {functionResponse: {name: 'list_tasks', response: {result: {ok: true, text: '보고서'}}}}]},
  ]};
  const c = R.claudeFromGemini(body);
  const uses = c.messages[1].content, results = c.messages[2].content;
  assert.equal(uses[0].id, 'toolu_A');
  assert.equal(results[0].tool_use_id, uses[0].id);
  assert.equal(results[1].tool_use_id, uses[1].id);
  assert.match(results[0].content, /10시 회의/);
  assert.equal(c.model, R.CLAUDE_DEFAULT_MODEL);
});

test('Claude 응답을 Gemini 모양으로 바꿔 기존 해석기가 읽는다', () => {
  const g = R.claudeToGemini({type: 'message', content: [{type: 'text', text: '확인하겠습니다.'}, {type: 'tool_use', id: 'toolu_1', name: 'list_tasks', input: {due: 'today'}}], stop_reason: 'tool_use', usage: {input_tokens: 10, output_tokens: 5}});
  const r = R.chatParseResponse(g);
  assert.equal(r.text, '확인하겠습니다.');
  assert.deepEqual(r.calls, [{name: 'list_tasks', args: {due: 'today'}}]);
  assert.equal(r.parts[1].functionCall.id, 'toolu_1', '번호가 다음 요청까지 이어진다');
  const cut = R.chatParseResponse(R.claudeToGemini({content: [], stop_reason: 'max_tokens'}));
  assert.match(cut.error, /MAX_TOKENS/);
  const refused = R.chatParseResponse(R.claudeToGemini({content: [], stop_reason: 'refusal'}));
  assert.equal(refused.blocked, true);
  assert.equal(R.chatParseResponse(R.claudeToGemini({type: 'error', error: {type: 'authentication_error', message: 'invalid x-api-key'}})).error, 'invalid x-api-key');
});

test('오류 문구가 특정 회사를 가리키지 않는다', () => {
  assert.doesNotMatch(R.chatErrorMessage(401), /구글/);
  assert.doesNotMatch(R.chatErrorMessage(503), /구글/);
});
