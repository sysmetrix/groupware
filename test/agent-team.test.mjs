import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../src/live/agent-team.mjs';
import * as C from '../src/live/chat.mjs';

// 지어낸 키 모양(실제 키 아님)
const OA_KEY = 'sk-proj-' + 'Q'.repeat(40);
const CL_KEY = 'sk-ant-api03-' + 'x'.repeat(40);
const GM_KEY = 'AIza' + 'y'.repeat(35);

test('회사 구분: 키·모델 모양으로 Gemini·ChatGPT·Claude를 가른다', () => {
  assert.equal(T.aiProviderOfKey(OA_KEY), 'openai');
  assert.equal(T.aiProviderOfKey(CL_KEY), 'claude', 'sk-ant-는 ChatGPT 키로 보지 않는다');
  assert.equal(T.aiProviderOfKey(GM_KEY), 'gemini');
  assert.equal(T.aiProviderOfKey('sk-짧음'), '');
  assert.equal(T.isOpenAiKey(CL_KEY), false);
  assert.equal(T.aiProviderOfModel('gpt-6-luna'), 'openai');
  assert.equal(T.aiProviderOfModel('claude-haiku-5-5'), 'claude');
  assert.equal(T.aiProviderOfModel('gemini-3.5-flash'), 'gemini');
  assert.equal(T.aiDefaultModel('openai', 'smart'), T.OPENAI_SMART_MODEL);
  assert.equal(T.aiDefaultModel('gemini'), '');
});

test('ChatGPT 변환: 도구 정의·호출·결과가 같은 번호로 오가고, 추론형 모델은 추론을 끈다', () => {
  const body = C.chatBuildRequest({system: '규칙', maxTokens: 300, toolMode: 'ANY', tools: C.chatToGeminiTools([{name: 'list_mail', description: '메일', params: {type: 'object', properties: {filter: {type: 'string', enum: ['unread']}}}}]), contents: [
    {role: 'user', parts: [{text: '안 읽은 메일'}]},
    {role: 'model', parts: [{functionCall: {name: 'list_mail', args: {filter: 'unread'}}}]},
    {role: 'user', parts: [{functionResponse: {name: 'list_mail', response: {result: {ok: true, text: '3통'}}}}]},
  ]});
  const o = T.openaiFromGemini(body, 'gpt-6-luna');
  assert.equal(o.model, 'gpt-6-luna');
  assert.equal(o.reasoning_effort, 'none');
  assert.equal(o.max_completion_tokens, 300);
  assert.equal(o.temperature, undefined, '추론형 모델이 거절하는 temperature는 보내지 않는다');
  assert.deepEqual(o.messages[0], {role: 'system', content: '규칙'});
  assert.equal(o.messages[2].role, 'assistant');
  const id = o.messages[2].tool_calls[0].id;
  assert.equal(o.messages[3].role, 'tool');
  assert.equal(o.messages[3].tool_call_id, id, '도구 결과가 같은 호출 번호로 돌아간다');
  assert.equal(o.tool_choice, 'required');
  assert.equal(o.tools[0].function.parameters.type, 'object');
  assert.equal(o.tools[0].function.parameters.properties.filter.type, 'string', '형 이름은 소문자');
  assert.equal(T.openaiFromGemini({contents: []}, 'gpt-5.4-mini').reasoning_effort, 'none');
  assert.equal(T.openaiFromGemini({contents: []}, 'gpt-5').reasoning_effort, undefined);
  assert.equal(T.openaiFromGemini({contents: []}, 'gpt-6.1-terra').reasoning_effort, 'none');
  const smart = T.openaiFromGemini({contents: [], generationConfig: {maxOutputTokens: 900}}, T.OPENAI_SMART_MODEL);
  assert.equal(smart.reasoning_effort, 'low', '상위 모델은 none을 거절한다');
  assert.equal(smart.max_completion_tokens, 900 + C.AI_THINK_ROOM);
  assert.equal(T.openaiFromGemini({contents: []}, 'evil/../x').model, T.OPENAI_DEFAULT_MODEL, '모델 이름 모양이 아니면 기본 모델');
  const img = T.openaiFromGemini({contents: [{role: 'user', parts: [{text: '읽어 줘'}, {inlineData: {mimeType: 'image/png', data: 'QUJD'}}]}]}, 'gpt-6-luna');
  assert.deepEqual(img.messages[0].content, [{type: 'text', text: '읽어 줘'}, {type: 'image_url', image_url: {url: 'data:image/png;base64,QUJD'}}], '그림 첨부도 보낸다');
  const cimg = C.claudeFromGemini({contents: [{role: 'user', parts: [{inlineData: {mimeType: 'image/jpeg', data: 'QUJD'}}]}]});
  assert.equal(cimg.messages[0].content[0].type, 'image');
  const json = T.openaiFromGemini({contents: [], generationConfig: {responseMimeType: 'application/json'}}, 'gpt-6-luna');
  assert.deepEqual(json.response_format, {type: 'json_object'});
});

test('ChatGPT 응답 → Gemini 모양: 글·도구 호출·중단 이유·사용량', () => {
  const g = T.openaiToGemini({choices: [{message: {content: '안녕하세요', tool_calls: [{id: 'call_1', type: 'function', function: {name: 'get_budget', arguments: '{"project":"A1"}'}}]}, finish_reason: 'tool_calls'}], usage: {prompt_tokens: 10, completion_tokens: 5}});
  const r = C.chatParseResponse(g);
  assert.equal(r.text, '안녕하세요');
  assert.deepEqual(r.calls, [{name: 'get_budget', args: {project: 'A1'}}]);
  assert.equal(g.candidates[0].content.parts[1].functionCall.id, 'call_1');
  assert.equal(g.usageMetadata.promptTokenCount, 10);
  // 깨진 인자·잘린 답의 도구 호출은 기본값으로 실행하지 않고 버린다.
  const broken = T.openaiToGemini({choices: [{message: {content: null, tool_calls: [{id: 'c', function: {name: 'x', arguments: '깨진'}}]}, finish_reason: 'tool_calls'}]});
  assert.equal(broken.candidates[0].content.parts.length, 0);
  assert.equal(broken.candidates[0].finishReason, 'MALFORMED_FUNCTION_CALL');
  assert.match(C.chatParseResponse(broken).error, /중단/);
  assert.equal(T.openaiToGemini({choices: [{message: {content: null, tool_calls: [{id: 'c', function: {name: 'x', arguments: '{"a":'}}]}, finish_reason: 'length'}]}).candidates[0].content.parts.length, 0);
  assert.equal(T.openaiToGemini({choices: [{message: {content: '', refusal: '거절'}, finish_reason: 'stop'}]}).candidates[0].finishReason, 'SAFETY');
  assert.equal(T.openaiToGemini({choices: [{message: {content: '반'}, finish_reason: 'length'}]}).candidates[0].finishReason, 'MAX_TOKENS');
  assert.equal(T.openaiToGemini({error: {message: 'Incorrect API key'}}).error.message, 'Incorrect API key');
});

test('팀이 필요한 질문: 여러 분야·계획 질문만(자동), 끄면 안 씀', () => {
  assert.equal(T.teamShouldUse('다음 주 출장 가는데 그 주 결재 마감이랑 예산 잔액도 같이 봐줘'), true);
  assert.deepEqual(T.teamDomainsOf('예산 잔액이랑 연차 알려줘'), ['money', 'people']);
  assert.equal(T.teamShouldUse('안 읽은 메일 보여줘'), false);
  assert.equal(T.teamShouldUse('이번 주 마감 업무를 빠짐없이 점검해서 계획 세워줘'), true, '한 분야라도 계획·점검 말이 있으면 팀');
  assert.equal(T.teamShouldUse('메일 점검'), false, '짧은 말은 팀으로 보내지 않는다');
  assert.equal(T.teamShouldUse('다음 주 출장이랑 결재 마감', 'off'), false);
  assert.equal(T.teamShouldUse('오늘 날씨 어때', 'always'), true);
});

test('조정 담당 계획 읽기: JSON만 받고, 모르는 담당·중복은 버리고, 최대 3명', () => {
  const p = T.teamParsePlan('```json\n{"goal":"출장 준비","steps":[{"agent":"people","task":"출장 신청 확인"},{"agent":"hacker","task":"x"},{"agent":"people","task":"중복"},{"agent":"docs","task":"결재 마감"},{"agent":"money","task":"예산"},{"agent":"work","task":"할 일"}],"ask":""}\n```');
  assert.deepEqual(p.steps.map(s => s.agent), ['people', 'docs', 'money']);
  assert.equal(p.goal, '출장 준비');
  assert.equal(T.teamParsePlan('{"steps":[],"ask":"어떤 사업의 예산인가요?"}').ask, '어떤 사업의 예산인가요?');
  assert.equal(T.teamParsePlan('계획 없음'), null);
  assert.equal(T.teamParsePlan('{"steps":[]}'), null);
  assert.equal(T.teamJson('앞말 {"a":"}{","b":{"c":1}} 뒷말').b.c, 1, '문자열 속 괄호에 속지 않는다');
  const fb = T.teamFallbackPlan('연차랑 예산 알려줘');
  assert.deepEqual(fb.steps.map(s => s.agent), ['people', 'money']);
  assert.equal(fb.fallback, true);
  assert.deepEqual(T.teamFallbackPlan('뭐든').steps.map(s => s.agent), ['work']);
});

test('담당별 도구: 등록된 도구만, 화면 이동 도구는 팀에 주지 않는다', () => {
  const reg = ['list_mail', 'get_budget', 'open_view', 'open_item', 'get_schedule'];
  assert.deepEqual(T.teamToolsFor('docs', reg), ['list_mail']);
  assert.deepEqual(T.teamToolsFor('money', reg), ['get_budget']);
  assert.deepEqual(T.teamToolsFor('nobody', reg), []);
  for (const a of T.TEAM_AGENTS) for (const n of a.tools) assert.equal(T.TEAM_EXCLUDED_TOOLS.includes(n), false, a.id + ' ' + n);
  assert.deepEqual(T.teamToolsFor('docs', ['read_mail', 'digest_mail', 'read_attachment', 'list_mail']), ['list_mail'], '본문을 따로 AI에 보내는 도구는 팀에 주지 않는다');
  // 한 도구는 한 담당만 맡는다(책임이 겹치지 않게)
  const all = T.TEAM_AGENTS.flatMap(a => a.tools);
  assert.equal(new Set(all).size, all.length);
});

test('역할별 AI 배정: 고른 회사 → 자동 순서, 연결 안 된 회사는 빼고 다음 후보는 빠른 모델', () => {
  assert.deepEqual(T.teamAssign('work', ['gemini', 'claude']), [{provider: 'gemini', tier: 'fast'}, {provider: 'claude', tier: 'fast'}]);
  assert.deepEqual(T.teamAssign('write', ['gemini', 'claude']).map(x => x.provider), ['claude', 'gemini'], '정리·검토는 Claude·ChatGPT부터');
  assert.deepEqual(T.teamAssign('plan', ['openai', 'gemini']).map(x => x.provider), ['openai', 'gemini']);
  assert.deepEqual(T.teamAssign('write', ['gemini', 'claude'])[0].tier, 'smart');
  assert.deepEqual(T.teamAssign('check', ['gemini', 'claude', 'openai'], {lead: 'openai'}).map(x => x.provider), ['openai', 'claude', 'gemini']);
  assert.deepEqual(T.teamAssign('plan', ['gemini'], {lead: 'claude'}), [{provider: 'gemini', tier: 'fast'}], '연결 안 된 회사는 고르지 않는다');
  assert.equal(T.teamAssign('write', ['openai'], {leadTier: 'fast'})[0].tier, 'fast');
  assert.deepEqual(T.teamAssign('work', []), []);
});

test('검토 담당 읽기와 AI 없는 숫자 근거 확인', () => {
  const r = T.teamParseReview('{"verdict":"fix","issues":["잔액 숫자가 보고에 없음"],"answer":"고친 답","missing":["money","evil"]}');
  assert.deepEqual(r, {verdict: 'fix', issues: ['잔액 숫자가 보고에 없음'], answer: '고친 답', missing: ['money']});
  assert.equal(T.teamParseReview('{"verdict":"ok","issues":[]}').verdict, 'ok');
  assert.equal(T.teamParseReview('{"verdict":"maybe"}'), null);
  assert.equal(T.teamParseReview('{"verdict":"fix","issues":[],"answer":""}').verdict, 'ok', '고칠 내용이 없으면 ok');
  const ev = ['예산 확인: 잔액 1,250,000원, 집행률 42%', '2026-12-07 (월) 10:00'];
  assert.deepEqual(T.teamGroundCheck('잔액은 1,250,000원이고 집행률은 42%입니다. 12월 7일 기준.', ev), []);
  assert.deepEqual(T.teamGroundCheck('잔액은 3,000,000원이고 마감까지 9일 남았습니다. 2건 확인.', ev), ['3,000,000원', '9일']);
});

test('정리·검토에 넘기는 근거는 가림 처리된 요약뿐이고 화면 전용 결과는 내용 없이 표시만', () => {
  const t = T.teamEvidenceText([{agent: 'docs', facts: ['메일: 문의 a@b.kr 010-1234-5678'], shown: true}, {agent: 'money', facts: [], report: '조회 없이 생성한 잔액 700원', ok: false}]);
  assert.match(t, /메일·결재 담당/);
  assert.equal(/a@b\.kr|010-1234-5678/.test(t), false);
  assert.match(t, /화면 카드로 사용자에게 바로 보여 줌/);
  assert.match(t, /예산 담당\n확인하지 못함/);
  assert.doesNotMatch(t, /700원/);
  const w = JSON.parse(T.teamWriterPrompt('질문', []));
  assert.deepEqual(w, {'질문': '질문', '담당별 보고': ''});
  assert.match(T.TEAM_WRITER_SYSTEM, /실패·미조회·화면 전용은 0건이나 완료가 아닙니다/);
  const recent = T.teamEvidenceText([{agent: 'schedule', facts: ['가'.repeat(500)]}, {agent: 'people', facts: ['2026-12-08 근태 확인']}, {agent: 'docs', facts: ['메일 확인']}], 400);
  assert.ok(recent.length <= 400);
  assert.match(recent, /2026-12-08 근태 확인[\s\S]*메일 확인/);
});

test('부분 조회 뒤 담당 오류도 정리 근거에서 확인 실패로 표시한다', () => {
  const evidence = T.teamEvidenceText([{agent: 'money', facts: ['예산 확인'], err: new Error('secret')}]);
  assert.match(evidence, /추가 확인 중단/);
  assert.doesNotMatch(evidence, /secret/);
  const long = T.teamEvidenceText([{agent: 'money', facts: ['가'.repeat(500), '나'.repeat(500), '다'.repeat(500)], failed: ['get_budget']}, {agent: 'work', facts: []}, {agent: 'docs', facts: []}]);
  assert.match(long, /일부 도구 확인 실패: get_budget/);
});

test('진행 기록 요약과 감사 기록 문장', () => {
  const tr = {calls: 5, startedAt: 1000, endedAt: 10200, steps: [{role: 'plan', state: 'ok', provider: 'claude'}, {role: 'work', agent: 'people', state: 'ok', provider: 'gemini'}, {role: 'work', agent: 'money', state: 'err', provider: 'gemini', note: '한도'}, {role: 'check', state: 'ok', provider: 'claude'}]};
  assert.equal(T.teamTraceSummary(tr), '담당 2명 · AI 호출 5회 · 9.2초 · Claude·Gemini');
  const s = T.teamTraceSteps(tr);
  assert.equal(s[1], '전문 담당(근태·인사 담당): 완료 · Gemini');
  assert.equal(s[2], '전문 담당(예산 담당): 실패 · Gemini · 한도');
});

test('화면별 점검 계획과 기안 검토 읽기(v1.80.0)', () => {
  assert.equal(T.teamAreaOfTitle('예산 집행'), 'budget');
  assert.equal(T.teamAreaOfTitle('설정'), '');
  for (const id of T.TEAM_AREA_IDS) { const p = T.teamAreaPlan(id); assert.ok(p.fixed && p.steps.length >= 1); for (const s of p.steps) assert.ok(T.TEAM_AGENT_IDS.includes(s.agent), id + ' ' + s.agent); }
  assert.equal(T.teamAreaPlan('nope'), null);
  assert.equal(T.teamDraftLines('초안입니다\n• 행사 운영함\n- 30명 참여함\n끝'), '- 행사 운영함\n- 30명 참여함');
  assert.equal(T.teamParsePlanReview('{"items":[{"where":"x","problem":""},{"problem":"기간 모순","fix":"고침"}]}').items.length, 1);
  assert.equal(T.teamParsePlanReview('없음'), null);
  assert.equal(/a@b\.kr/.test(T.teamDraftResultPrompt('제목', [['메모', '문의 a@b.kr']])), false);
});
