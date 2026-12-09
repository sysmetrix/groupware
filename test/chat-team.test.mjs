// 에이전트 팀(chat/team.js)을 화면 조각 그대로(ui.js + engine.js + team.js) 떼어 돌려 본다. AI 응답은 지어낸 것이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
import * as C from '../src/live/chat.mjs';
import * as T from '../src/live/agent-team.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = async f => fs.readFile(path.join(root, 'src/live/wc/chat', f), 'utf8');
const sysOf = body => ((body.systemInstruction && body.systemInstruction.parts) || []).map(p => p.text).join('');
const userOf = body => (body.contents || []).flatMap(c => c.parts || []).map(p => p.text || '').join('\n');
const txt = t => ({candidates: [{content: {role: 'model', parts: [{text: t}]}, finishReason: 'STOP'}]});
const call = (...cs) => ({candidates: [{content: {role: 'model', parts: cs.map(([name, args]) => ({functionCall: {name, args: args || {}}}))}, finishReason: 'STOP'}]});

async function load({connected = ['gemini', 'claude'], settings = {}, reply, single = false}) {
  const [ui, engine, team] = await Promise.all([src('ui.js'), src('engine.js'), src('team.js')]);
  const db = {chatHistV: 3, chatModels: {at: Date.now(), list: ['gemini-test-lite', 'gemini-test']}};
  const calls = [], runs = [], logs = [];
  const ctx = {R: {...C, ...T, kstNow: () => ({date: '2026-12-07'})}, S: {settings: {...settings}, userKey: 'test'}, HOME_ACTS: {}, root: {addEventListener() {}}, setInterval() { return 0; }, clearInterval() {}, setTimeout: (fn, ms) => { const t = setTimeout(fn, ms); t.unref(); return t; }, clearTimeout, AbortController, console,
    store: {get: (k, d) => k in db ? db[k] : d, set: (k, v) => db[k] = v, del: k => delete db[k]}, allowed: () => true, aiReady: () => true, aiCfg: () => ({key: '__SW__', model: ''}), AI_HOST: 'https://example.invalid',
    aiConnected: () => connected.map((id, i) => ({id, model: '', primary: i === 0})),
    aiProviderOf: () => connected[0],
    aiCall: async (provider, model, body) => { calls.push({provider, model, sys: sysOf(body), user: userOf(body), tools: (body.tools || []).flatMap(t => t.functionDeclarations || []).map(f => f.name), body}); return reply({provider, model, sys: sysOf(body), user: userOf(body), body, n: calls.length}); },
    aiGenerate: async (_cfg, model, body) => { if (!single) throw new Error('팀 경로에서는 aiGenerate를 쓰지 않는다'); return ctx.aiCall(connected[0], model, body); },
    aiRequest: async () => { throw new Error('모델 목록을 다시 묻지 않는다'); },
    logActionRecord: r => logs.push(r), logError() {}, $: () => null, esc: x => String(x ?? ''), ic: () => '', fetch: async () => { throw new Error('직접 호출 금지'); }};
  vm.createContext(ctx);
  vm.runInContext(ui + '\n' + engine + '\n' + team + '\nthis.api={chatSend,chatState,chatRegisterTool,chatRunAi,teamWanted,teamTraceHtml,teamAreaCheck,teamAreaBtn,chatGeminiAny,teamDraftResult,teamDraftPlanReview,teamWorker};this.chatStop=chatStop;', ctx);
  const reg = (name, kind, out) => ctx.api.chatRegisterTool({name, label: name, kind, params: {type: 'object', properties: {}}, run: async a => { runs.push(name); return out; }});
  reg('get_leave_status', 'read', {ok: true, text: '연차 잔여 7일(화면 전용)'});
  reg('get_budget', 'read', {ok: true, text: '잔액 1,250,000원 · 집행률 42%', llm: '잔액 1,250,000원, 집행률 42%'});
  reg('list_mail', 'read', {ok: true, text: '안 읽은 메일 2통', llm: '안 읽은 메일 2통'});
  reg('prepare_leave_request', 'act', {ok: true, text: '휴가 신청 준비', cards: []});
  return {ctx, api: ctx.api, calls, runs, logs, db};
}

// 역할별로 답하는 가짜 AI. 전문 담당은 첫 번째에 도구를 부르고, 도구 결과를 받으면 보고한다.
const roleReply = (over = {}) => ({sys, user, body}) => {
  if (/조정 담당/.test(sys)) return over.plan ? over.plan() : txt('{"goal":"출장 전 점검","steps":[{"agent":"people","task":"연차 현황 확인"},{"agent":"money","task":"예산 잔액 확인"}],"ask":""}');
  if (/검토 담당/.test(sys)) return over.check ? over.check(user) : txt('{"verdict":"ok","issues":[],"missing":[]}');
  const answered = (body.contents || []).some(c => (c.parts || []).some(p => p.functionResponse));
  if (/팀의 근태·인사 담당/.test(sys)) return answered ? txt('연차 결과는 화면 카드로 보여 드림') : call(['get_leave_status'], ['prepare_leave_request', {date: '2026-12-15'}]);
  if (/팀의 예산 담당/.test(sys)) return answered ? txt('예산 결의까지 완료, 기한 9일') : call(['get_budget']);
  if (/팀의 메일·결재 담당/.test(sys)) return answered ? txt('안 읽은 메일 2통') : call(['list_mail']);
  if (/담당별 보고/.test(user)) return over.write ? over.write(user) : txt('예산 잔액은 1,250,000원(집행률 42%)입니다. 연차는 아래 카드를 확인해 주세요. 9일 안에 결의하세요.');
  return txt('?');
};
const J = x => JSON.parse(JSON.stringify(x));
const Q = '다음 주 출장 가기 전에 연차랑 예산 잔액 같이 점검해줘';

test('팀: 같은 도구가 동시에 요청되면 진행 중인 결과를 공유하고 한 번만 실행한다', async () => {
  const t = await load({reply: ({sys, body}) => /팀의 예산 담당/.test(sys) && !(body.contents || []).some(c => (c.parts || []).some(p => p.functionResponse)) ? call(['get_budget']) : txt('완료')});
  let count = 0, release;
  const gate = new Promise(resolve => { release = resolve; });
  t.api.chatRegisterTool({name: 'get_budget', label: '예산', kind: 'read', params: {type: 'object', properties: {}}, run: async () => { count++; await gate; return {ok: true, text: '화면 결과', llm: '잔액 100원'}; }});
  const run = {trace: {steps: []}, cfg: {maxCalls: 8, review: false}, calls: 0, connected: ['gemini'], ctl: new AbortController(), done: new Map(), stopped: () => false};
  const ai = {tools: [], cards: []};
  const a = t.api.teamWorker({agent: 'money', task: '예산 확인'}, '예산 확인', ai, run);
  const b = t.api.teamWorker({agent: 'money', task: '예산 확인'}, '예산 확인', ai, run);
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal(count, 1, '첫 호출이 진행 중이어도 두 번째 호출을 실행하지 않는다');
  release();
  const [one, two] = await Promise.all([a, b]);
  assert.equal(one.ok, true);
  assert.equal(two.ok, true);
  assert.equal(count, 1);
});

test('팀: 같은 담당의 일부 도구가 실패하면 정리 근거와 사용자 경고에 남긴다', async () => {
  const base = roleReply();
  const t = await load({reply: x => {
    if (/팀의 예산 담당/.test(x.sys) && !(x.body.contents || []).some(c => (c.parts || []).some(p => p.functionResponse))) return call(['get_budget'], ['get_unresolved_evidence']);
    return base(x);
  }});
  t.api.chatRegisterTool({name: 'get_unresolved_evidence', label: '증빙', kind: 'read', params: {type: 'object', properties: {}}, run: async () => ({ok: false, text: '조회 실패'})});
  await t.api.chatSend(Q);
  const m = t.api.chatState().msgs.at(-1);
  const writer = t.calls.find(c => /담당별 보고/.test(c.user) && !/검토 담당/.test(c.sys));
  assert.match(writer.user, /일부 도구 확인 실패: get_unresolved_evidence/);
  assert.ok(m.cards.some(c => c.type === 'note' && /일부 확인 실패/.test(c.text) && /예산 담당/.test(c.text)));
});

test('팀: 조정 → 전문 담당(동시) → 정리 → 검토 순서로 일하고 진행 단계를 남긴다', async () => {
  const t = await load({reply: roleReply()});
  assert.equal(t.api.teamWanted(Q, C.chatIntent(Q, new Date()), false), true);
  await t.api.chatSend(Q);
  const m = t.api.chatState().msgs.at(-1);
  assert.deepEqual(J(m.team.steps.map(s => s.role)), ['plan', 'work', 'work', 'write', 'check']);
  assert.equal(m.team.steps[0].provider, 'claude', '조정은 Claude부터(자동)');
  assert.deepEqual(J(m.team.steps.filter(s => s.role === 'work').map(s => s.provider)), ['gemini', 'gemini'], '전문 담당은 기본 AI(Gemini)');
  assert.equal(m.team.steps.at(-1).note, '근거와 맞음');
  assert.ok(m.team.endedAt >= m.team.startedAt);
  assert.match(m.text, /1,250,000원/);
  assert.doesNotMatch(m.text, /연차 잔여 7일/, 'v1.81: 담당별 원래 결과는 답 글에 붙이지 않는다');
  const det = m.cards.find(c => c.title === '담당별 조회 결과');
  assert.ok(det && det.sensitive && det.items[0].title === '근태·인사 담당' && /연차 잔여 7일/.test(det.items[0].sub), '외부 AI에 보내지 않은 결과는 접히는 카드로 화면에만');
  assert.equal(m.historyText.includes('7일'), false, '다음 대화에 이어 줄 글에는 화면 전용 결과가 없다');
  assert.ok(m.cards.some(c => c.type === 'note' && /9일/.test(c.text)), '근거에 없는 숫자는 알린다');
  // 담당마다 자기 도구만 받았다.
  const people = t.calls.find(c => /에이전트 팀의 근태·인사 담당/.test(c.sys));
  assert.ok(people.tools.includes('get_leave_status') && !people.tools.includes('get_budget') && !people.tools.includes('list_mail'));
  // 화면 전용 결과(연차)는 정리·검토 담당에게 내용이 가지 않는다.
  const writer = t.calls.find(c => /담당별 보고/.test(c.user) && !/검토 담당/.test(c.sys));
  assert.equal(/연차 잔여 7일/.test(writer.user), false);
  assert.match(writer.user, /잔액 1,250,000원, 집행률 42%/);
  assert.doesNotMatch(writer.user, /예산 결의까지 완료|기한 9일/, '전문 담당의 자유 서술은 근거로 넘기지 않는다');
  assert.doesNotMatch(m.historyText, /9일/, '정리한 답의 미확인 숫자는 다음 요청의 근거가 되지 않는다');
  assert.equal(writer.tools.length, 0);
  assert.match(writer.sys, /도구 없이 답/);
  // 현재 요청과 맞지 않는 실행(휴가 신청 준비)은 막힌다.
  assert.deepEqual([...t.runs].sort(), ['get_budget', 'get_leave_status']);
  assert.ok(t.calls.length <= 8, '질문당 호출 한도 안');
  assert.equal(t.logs.length, 1);
  assert.match(t.logs[0].command, /^AI 팀: /);
  assert.ok(t.logs[0].steps.length >= 5);
  const html = t.api.teamTraceHtml(m);
  assert.match(html, /에이전트 팀 · 담당 2명/);
  assert.match(html, /조정 담당/);
});

test('팀: 담당이 사실인 듯 응답해도 조회 없이 쓴 말만 있으면 정리·검토하지 않는다', async () => {
  const base = roleReply();
  const t = await load({reply: x => /팀의 (?:근태·인사|예산) 담당/.test(x.sys) ? txt('잔액 999원, 상신 완료') : base(x)});
  await t.api.chatSend(Q);
  const m = t.api.chatState().msgs.at(-1);
  assert.match(m.text, /자료를 확인하지 못했습니다/);
  assert.doesNotMatch(m.text, /999원|상신 완료/);
  assert.deepEqual(J(m.team.steps.map(s => [s.role, s.state])), [['plan', 'ok'], ['work', 'err'], ['work', 'err']]);
  assert.equal(t.runs.length, 0);
});

test('문장 편집: 이전 답변은 데이터이고 예기치 않은 도구 호출은 실행하지 않는다', async () => {
  const t = await load({connected: ['claude'], single: true, reply: () => call(['get_budget'])});
  const st = t.api.chatState(), request = '직전 답변을 문장으로 다시 설명해줘';
  const prior = {role: 'ai', state: 'done', historySafe: true, at: Date.now()};
  const run = async msg => {
    const ai = {text: '', tools: [], cards: []};
    st.msgs.push({...prior, ...msg}, {role: 'user'}, ai);
    await t.api.chatRunAi(request, ai, st.seq);
    return ai;
  };
  const ai = await run({text: '팀이 표시한 답변', historyText: '담당별 내부 근거', team: {}, composed: true});
  await run({text: '화면 전용 결과', historyText: '잔액 확인 요약'});
  const privateReply = await run({text: '외부 전달 불가', historySafe: false});
  assert.equal(t.calls.length, 2);
  assert.match(t.calls[0].sys, /문장 편집 담당/);
  assert.deepEqual(JSON.parse(t.calls[0].user), {'요청': request, '직전 답변': ['팀이 표시한 답변']});
  assert.deepEqual(JSON.parse(t.calls[1].user), {'요청': request, '직전 답변': ['잔액 확인 요약']});
  assert.ok(t.calls.every(c => c.tools.length === 0));
  assert.equal(t.runs.length, 0);
  assert.match(ai.text, /새 조회나 실행은 하지 않았습니다/);
  assert.match(privateReply.text, /안전하게 이어받을 수 없습니다/);
});

test('팀: 한 회사가 한도(429)에 닿으면 다른 회사로 이어서 답한다', async () => {
  const base = roleReply();
  const t = await load({reply: x => { if (x.provider === 'claude') { throw Object.assign(new Error('rate limit'), {status: 429}); } return base(x); }});
  await t.api.chatSend(Q);
  const m = t.api.chatState().msgs.at(-1);
  assert.equal(m.team.steps[0].provider, 'gemini', 'Claude가 막히면 Gemini가 조정');
  assert.match(m.team.steps[0].note, /출장|근태|예산/);
  assert.match(m.text, /1,250,000원/);
  assert.ok(t.calls.some(c => c.provider === 'claude') && t.calls.some(c => c.provider === 'gemini'));
});

test('팀: 검토 담당이 고친 답을 쓰고, 빠진 분야는 한 번만 더 조회한다', async () => {
  const t = await load({settings: {aiTeamMax: 12}, reply: roleReply({check: user => /메일·결재 담당/.test(user) ? txt('{"verdict":"ok","issues":[]}') : txt('{"verdict":"fix","issues":["메일 확인이 빠짐"],"answer":"잔액 1,250,000원입니다. 메일도 확인이 필요합니다.","missing":["docs"]}')})});
  await t.api.chatSend(Q);
  const m = t.api.chatState().msgs.at(-1);
  const roles = m.team.steps.map(s => s.role + (s.agent ? ':' + s.agent : ''));
  assert.deepEqual(J(roles), ['plan', 'work:people', 'work:money', 'write', 'check', 'plan', 'work:docs', 'write']);
  assert.match(m.team.steps[4].note, /^고침: 메일 확인이 빠짐/);
  assert.ok(t.runs.includes('list_mail'));
  assert.ok(t.calls.length <= 12);
});

test('팀: 호출 한도를 넘지 않고, 정리·검토 몫을 남긴다(4회)', async () => {
  const t = await load({settings: {aiTeamMax: 4}, reply: roleReply({plan: () => txt('{"goal":"예산","steps":[{"agent":"money","task":"예산 잔액"}]}')})});
  await t.api.chatSend(Q);
  assert.equal(t.calls.length, 4, '조정1·전문1·정리1·검토1');
  const m = t.api.chatState().msgs.at(-1);
  assert.ok(m.text.length > 0);
  assert.ok(m.team.steps.some(s => s.role === 'check' && s.state === 'ok'));
  assert.ok(m.team.steps.some(s => s.role === 'write' && s.state === 'ok'), '전문 담당이 한도를 다 쓰지 않아 정리 담당이 일했다');
  assert.ok(m.team.endedAt > 0);
  assert.equal(m.team.steps.some(s => s.state === 'run'), false, '끝나면 진행 중 표시가 남지 않는다');
});

test('팀: 앞 단계가 한도를 많이 써도 정리 담당은 남은 호출로 일한다(검토만 건너뜀)', async () => {
  const base = roleReply();
  let first = true;
  // 조정 담당의 첫 모델이 한도(429)로 실패해 호출 1회를 더 쓴 경우
  const t = await load({reply: x => { if (/조정 담당/.test(x.sys) && first) { first = false; throw Object.assign(new Error('rate'), {status: 429}); } return base(x); }});
  await t.api.chatSend('다음 주 출장 전에 연차, 예산 잔액, 안 읽은 메일 같이 점검해줘');
  const m = t.api.chatState().msgs.at(-1);
  assert.ok(t.calls.length <= 8, '호출 ' + t.calls.length);
  assert.ok(m.team.steps.some(s => s.role === 'write' && s.state === 'ok'), JSON.stringify(m.team.steps.map(s => s.role + ':' + s.state)));
});

test('팀: Gemini 상위 모델이 붐비면 바로 전문 담당이 쓰던 빠른 모델로 정리한다', async () => {
  const base = roleReply();
  const t = await load({connected: ['gemini'], reply: x => { if (x.model === 'gemini-test') throw Object.assign(new Error('overloaded'), {status: 503}); return base(x); }});
  await t.api.chatSend(Q);
  const m = t.api.chatState().msgs.at(-1);
  const w = m.team.steps.find(s => s.role === 'write');
  assert.equal(w.state, 'ok');
  assert.equal(w.model, 'gemini-test-lite');
});

test('팀: 중지하면 진행 기록이 닫히고 늦게 온 결과는 버린다', async () => {
  let release;
  const gate = new Promise(r => { release = r; });
  const base = roleReply();
  const t = await load({reply: async x => { if (/팀의 예산 담당/.test(x.sys)) await gate; return base(x); }});
  const p = t.api.chatSend(Q);
  await new Promise(r => setTimeout(r, 30));
  t.ctx.chatStop();
  release();
  await p;
  const m = t.api.chatState().msgs.at(-1);
  assert.ok(m.team.endedAt > 0);
  assert.equal(m.team.steps.some(s => s.state === 'run'), false);
  assert.equal(t.logs.length, 0, '중지한 답은 감사 기록에 남기지 않는다');
});

test('팀: 계획이 깨져도 낱말로 담당을 골라 계속하고, 되묻기는 그대로 전한다', async () => {
  const t = await load({reply: roleReply({plan: () => txt('그냥 글')})});
  await t.api.chatSend(Q);
  const m = t.api.chatState().msgs.at(-1);
  assert.match(m.team.steps[0].note, /낱말로 담당 선택/);
  assert.ok(m.team.steps.some(s => s.agent === 'people') && m.team.steps.some(s => s.agent === 'money'));
  const t2 = await load({reply: roleReply({plan: () => txt('{"steps":[],"ask":"어느 사업의 예산인가요?"}')})});
  await t2.api.chatSend(Q);
  assert.equal(t2.api.chatState().msgs.at(-1).text, '어느 사업의 예산인가요?');
  assert.equal(t2.runs.length, 0);
});

test('팀 끄기·한 가지 조회는 기존 길로 간다', async () => {
  const t = await load({settings: {aiTeam: 'off'}, reply: roleReply()});
  assert.equal(t.api.teamWanted(Q, C.chatIntent(Q, new Date()), false), false);
  const t2 = await load({reply: roleReply()});
  assert.equal(t2.api.teamWanted('안 읽은 메일 보여줘', C.chatIntent('안 읽은 메일 보여줘', new Date()), true), false);
  assert.equal(t2.api.teamWanted('12월 15일 연차 신청해줘', C.chatIntent('12월 15일 연차 신청해줘', new Date()), false), false, '한 가지 신청은 확인 카드 길로');
});

// ---------- v1.80.0 다른 영역 ----------
test('화면별 AI 팀 점검: 조정 담당 없이 정해 둔 담당이 일하고, 대화 기록에 남는다', async () => {
  const t = await load({reply: roleReply()});
  assert.match(t.api.teamAreaBtn('budget'), /data-act="teamArea" data-v="budget"/);
  assert.equal(t.api.teamAreaBtn('nope'), '');
  await t.api.teamAreaCheck('budget');
  assert.equal(t.calls.some(c => /조정 담당/.test(c.sys)), false, '조정 담당을 부르지 않는다');
  const msgs = t.api.chatState().msgs, m = msgs.at(-1);
  assert.equal(msgs.at(-2).area, '예산 집행');
  assert.equal(m.team.steps[0].note, '정해 둔 계획');
  assert.deepEqual(J(m.team.steps.filter(s => s.role === 'work').map(s => s.agent)), ['money', 'work']);
  assert.equal(t.api.chatState().busy, false);
  assert.equal(m.state, 'done');
  const off = await load({settings: {aiTeam: 'off'}, reply: roleReply()});
  assert.equal(off.api.teamAreaBtn('budget'), '', '에이전트 팀을 끄면 단추도 없다');
});

test('자동화 팀 정리: 켠 자동화만 팀이 정리하고, 실행 도구는 막는다', async () => {
  const t = await load({reply: roleReply({plan: () => txt('{"goal":"아침","steps":[{"agent":"people","task":"연차"}]}')})});
  await t.api.chatSend('오늘 요약해줘', {auto: '아침 브리핑', team: true});
  const m = t.api.chatState().msgs.at(-1);
  assert.ok(m.team, '팀이 정리했다');
  assert.equal(t.runs.includes('prepare_leave_request'), false, '자동화에서는 신청 준비를 실행하지 않는다');
  const t2 = await load({reply: roleReply()});
  await t2.api.chatSend('오늘 요약해줘', {auto: '아침 브리핑'});
  assert.equal(t2.calls.length, 0, '팀을 켜지 않은 자동화는 외부 AI를 부르지 않는다');
});

test('화면별 AI 팀 점검: 처음 동의하지 않으면 아무것도 보내지 않는다', async () => {
  const t = await load({reply: roleReply()});
  let asked = 0;
  t.ctx.askConfirm = async () => { asked++; return false; };
  await t.api.teamAreaCheck('budget');
  assert.equal(asked, 1);
  assert.equal(t.calls.length, 0);
  assert.equal(t.api.chatState().msgs.length, 0);
  t.ctx.askConfirm = async () => { asked++; return true; };
  await t.api.teamAreaCheck('budget');
  await t.api.teamAreaCheck('todo');
  assert.equal(asked, 2, '한 번 동의하면 이 창을 연 동안 다시 묻지 않는다');
  assert.ok(t.calls.length > 0);
});

test('자동화 조회 중에는 본문 전송 표시(autoTool)가 켜지고 끝나면 꺼진다', async () => {
  const t = await load({reply: roleReply()});
  let seen = null;
  t.api.chatRegisterTool({name: 'probe_tool', label: 'p', kind: 'read', run: async () => { seen = t.api.chatState().autoTool; return {ok: true, text: 'ok', data: {count: 1}}; }});
  t.ctx.R = {...t.ctx.R, chatIntent: (s) => /프로브/.test(s) ? {tool: 'probe_tool', args: {}, confidence: 1} : C.chatIntent(s)};
  await t.api.chatSend('프로브 보여줘', {auto: '시험'});
  assert.equal(seen, 1);
  assert.equal(t.api.chatState().autoTool, 0);
});

test('자동화 팀 정리가 실패하면 기본 조회로 남긴다', async () => {
  const t = await load({reply: () => { throw Object.assign(new Error('rate'), {status: 429}); }});
  await t.api.chatSend('안 읽은 메일 보여줘', {auto: '메일 확인', team: true});
  const m = t.api.chatState().msgs.at(-1);
  assert.match(m.text, /안 읽은 메일 2통/);
  assert.match(m.text, /기본 조회 결과만/);
  assert.equal(m.autoOutcome, 'result', '자동화 상태는 기본 조회 결과 기준');
});

test('메일·첨부 AI 정리: 기본 AI가 막히면 다른 연결 회사로 넘긴다(키 거절은 넘기지 않음)', async () => {
  const t = await load({connected: ['gemini', 'claude'], reply: () => txt('요약')});
  const body = C.chatBuildRequest({system: 's', contents: [{role: 'user', parts: [{text: '본문'}]}]});
  // 동의 목록 없이(설정 '항상 허용' 경로)는 다른 회사로 넘기지 않는다.
  await assert.rejects(() => t.api.chatGeminiAny(body, new AbortController()));
  await assert.rejects(() => t.api.chatGeminiAny(body, new AbortController(), ['gemini']), undefined, '동의 목록에 없는 회사로는 넘기지 않는다');
  assert.equal(t.calls.length, 0);
  const j = await t.api.chatGeminiAny(body, new AbortController(), ['gemini', 'claude']);
  assert.equal(C.chatParseResponse(j).text, '요약');
  assert.equal(t.calls[0].provider, 'claude');
  const solo = await load({connected: ['gemini'], reply: () => txt('x')});
  await assert.rejects(() => solo.api.chatGeminiAny(body, new AbortController()));
  assert.equal(solo.calls.length, 0);
});

test('기안 문장 작성: 정리 담당 초안을 검토 담당이 고치고, 실적에 없는 숫자를 알린다', async () => {
  const t = await load({reply: ({sys}) => /검토 담당/.test(sys) ? txt('{"verdict":"fix","issues":["참여 인원이 실적과 다름"],"answer":"- 청소년 30명이 참여함\\n- 만족도 90%를 보임"}') : txt('초안입니다\n- 청소년 35명이 참여함\n- 프로그램을 운영함')});
  const r = await t.api.teamDraftResult('2026년 『청소년 리빙랩』 운영계획', [['실제 추진 일시', '2026-11-20'], ['실제 참여 인원', '30명'], ['주요 성과·특이사항', '']]);
  assert.equal(r.ok, true);
  assert.equal(r.text, '- 청소년 30명이 참여함\n- 만족도 90%를 보임');
  assert.deepEqual(J(r.issues), ['참여 인원이 실적과 다름']);
  assert.deepEqual(J(r.unknown), ['90%'], '실적에 없는 숫자는 알린다');
  assert.equal(t.logs.length, 1);
  const w = t.calls.find(c => /정리 담당/.test(c.sys));
  assert.match(w.user, /실제 참여 인원: 30명/);
});

test('운영계획 검토: 본문을 가려 보내고 고칠 점 목록만 돌려준다', async () => {
  const t = await load({reply: () => txt('{"items":[{"where":"4. 예산","problem":"세부 합계와 총액이 다름","fix":"총액을 1,200,000원으로"}],"summary":"예산 확인 필요"}')});
  const r = await t.api.teamDraftPlanReview('2026년 운영계획', '담당: 홍길동 010-1234-5678\n4. 예산: 총 1,000,000원');
  assert.equal(r.ok, true);
  assert.equal(r.items.length, 1);
  assert.equal(r.items[0].where, '4. 예산');
  assert.equal(/010-1234-5678/.test(t.calls[0].user), false, '전화번호는 가려서 보낸다');
});
