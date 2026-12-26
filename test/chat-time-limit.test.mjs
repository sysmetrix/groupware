// 질문 하나의 시간 한도(일반 45초, 팀 90초). 가짜 시계와 가짜 AI로 화면 조각(ui.js + engine.js + team.js)을 그대로 돌린다. 응답은 지어낸 것이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as C from '../src/live/chat.mjs';
import * as T from '../src/live/agent-team.mjs';

const src = f => readFileSync(new URL('../src/live/wc/chat/' + f, import.meta.url), 'utf8');
const txt = t => ({candidates: [{content: {role: 'model', parts: [{text: t}]}, finishReason: 'STOP'}]});
const call = (...names) => ({candidates: [{content: {role: 'model', parts: names.map(name => ({functionCall: {name, args: {}}}))}, finishReason: 'STOP'}]});
const sysOf = b => ((b.systemInstruction && b.systemInstruction.parts) || []).map(p => p.text).join('');
const answered = b => (b.contents || []).some(c => (c.parts || []).some(p => p.functionResponse));
const START = Date.parse('2026-12-07T01:00:00Z');

/** 가짜 시계: setTimeout을 시각 순서로 돌린다. 진짜 시간은 쓰지 않는다. */
function fakeClock() {
  let now = START, seq = 0;
  const q = new Map();
  class FakeDate extends Date { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return now; } }
  const settle = async () => { for (let i = 0; i < 4; i++) await new Promise(r => setImmediate(r)); };
  return {
    Date: FakeDate, sec: () => (now - START) / 1000,
    setTimeout: (fn, ms = 0) => { q.set(++seq, {at: now + ms, fn}); return seq; },
    clearTimeout: id => q.delete(id),
    settle,
    async run(p, until = Infinity) {
      let over = false; const done = Promise.resolve(p).finally(() => { over = true; }); done.catch(() => {});
      await settle();
      while (!over) {
        const next = [...q].sort((a, b) => a[1].at - b[1].at || a[0] - b[0])[0];
        if (!next) throw new Error('멈춘 약속이 있다');
        if (next[1].at - START > until * 1000) { now = START + until * 1000; return undefined; }
        q.delete(next[0]); now = Math.max(now, next[1].at); next[1].fn(); await settle();
      }
      return done;
    },
  };
}

/** ai(x) → {sec, reply} 또는 {sec, status}. sec 뒤에 답하고, 그 전에 신호가 끊기면 AbortError(emptyOnAbort면 받다 만 빈 답). */
function load({ai, connected = ['gemini'], models = ['m-one', 'm-two', 'm-three'], settings = {}, fixed = false}) {
  const clock = fakeClock(), calls = [], runs = [], logs = [], db = {chatHistV: 3, chatModels: {at: START, list: models}};
  const request = (provider, model, body, opts) => new Promise((resolve, reject) => {
    const n = calls.length + 1, c = {provider, model, at: clock.sec(), cap: opts.timeoutMs, sys: sysOf(body), body, signal: opts.signal, end: ''};
    calls.push(c);
    const r = ai({...c, n}) || {};
    const tm = clock.setTimeout(() => { c.end = 'ok'; r.status ? reject(Object.assign(new Error('HTTP ' + r.status), {status: r.status})) : resolve(r.reply); }, (r.sec || 0) * 1000);
    const stop = () => { clock.clearTimeout(tm); c.end = 'abort'; c.endAt = clock.sec(); if (r.emptyOnAbort) resolve({}); else reject(Object.assign(new Error('abort'), {name: 'AbortError', aborted: true})); };
    if (opts.signal.aborted) stop(); else opts.signal.addEventListener('abort', stop, {once: true});
  });
  const ctx = {R: {...C, ...T, kstNow: () => ({date: '2026-12-07'})}, S: {settings: {chatSave: false, ...settings}, userKey: 'test'}, HOME_ACTS: {}, root: {addEventListener() {}}, setInterval: () => 0, clearInterval() {}, setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout, Date: clock.Date, AbortController, console,
    store: {get: (k, d) => k in db ? db[k] : d, set: (k, v) => { db[k] = v; }, del: k => delete db[k]}, allowed: () => true, aiReady: () => true, aiCfg: () => ({key: '__SW__', model: ''}), AI_HOST: 'https://example.invalid',
    aiConnected: () => connected.map((id, i) => ({id, model: '', primary: i === 0})), aiProviderOf: () => (fixed ? 'claude' : connected[0]), aiUseSw: () => true,
    aiSwCall: async (p, opts) => ({ok: true, status: 200, data: await request('gemini', p.path.replace(/^models\/|:.*$/g, ''), p.body, opts).catch(e => { if (e.status) return null; throw e; })}),
    aiGenerate: (_c, model, body, opts) => request('claude', model, body, opts),
    aiCall: (provider, model, body, opts) => request(provider, model, body, opts),
    aiRequest: async () => { throw new Error('모델 목록을 다시 묻지 않는다'); },
    logActionRecord: r => logs.push(r), logError() {}, $: () => null, esc: x => String(x ?? ''), ic: () => '', fetch: async () => { throw new Error('직접 호출 금지'); }};
  vm.createContext(ctx);
  vm.runInContext(['ui.js', 'engine.js', 'team.js'].map(src).join('\n') + '\nthis.api={chatSend,chatState,chatRegisterTool,chatRunAi,chatStop,chatConfirm,chatCompose,chatPush,chatGeminiAny,teamDraftResult,teamDraftPlanReview};', ctx);
  const reg = (name, out, sec = 0, label = name) => ctx.api.chatRegisterTool({name, label, kind: 'read', params: {type: 'object', properties: {}}, run: () => { runs.push(name); return new Promise(r => clock.setTimeout(() => r(out), sec * 1000)); }});
  reg('get_leave_status', {ok: true, text: '연차 잔여 7일'}, 0, '연차');
  reg('get_budget', {ok: true, text: '잔액 1,250,000원', llm: '잔액 1,250,000원'}, 0, '예산');
  reg('list_mail', {ok: true, text: '안 읽은 메일 2통', llm: '안 읽은 메일 2통'}, 0, '메일 목록');
  const last = () => ctx.api.chatState().msgs.at(-1);
  const notes = m => m.cards.filter(c => c.type === 'note').map(c => c.text).join('\n');
  return {ctx, api: ctx.api, clock, calls, runs, logs, db, reg, last, notes, cool: () => db.chatCool || {}};
}
const LIMIT = /시간이 길어져 여기서 멈췄습니다/;
const ASK = '예산 잔액이 왜 이런지 자세히 설명해줘';
const single = o => load({settings: {aiTeam: 'off'}, ...o});

test('남은 제한 계산: 호출별 제한과 남은 시간 중 짧은 쪽, 거의 없으면 0', () => {
  assert.deepEqual({...C.CHAT_LIMIT_MS}, {chat: 45000, team: 90000});
  assert.equal(C.chatTimeLeft(45000, 0, 25000), 25000);
  assert.equal(C.chatTimeLeft(45000, 25000, 25000), 20000);
  assert.equal(C.chatTimeLeft(45000, 44000, 25000), 1000);
  assert.equal(C.chatTimeLeft(45000, 44001, 25000), 0, '1초도 남지 않으면 부르지 않는다');
  assert.equal(C.chatTimeLeft(45000, 60000, 25000), 0);
  assert.equal(C.chatTimeLeft(0, 60000, 25000), 25000, '마감이 없으면 호출별 제한 그대로');
  assert.equal(C.chatErrorKind(0, 'time limit', 'limit'), 'limit');
  assert.match(C.chatErrorHint(0, '', 'limit'), LIMIT);
  assert.doesNotMatch(C.chatErrorMessage(0, '', 'limit'), /기본 모드/);
});

test('일반: 한도 안이면 예전처럼 답하고 한도 안내가 없다', async () => {
  const t = single({ai: ({n}) => ({sec: 5, reply: n === 1 ? call('get_budget', 'get_leave_status') : txt('끝')})});
  await t.clock.run(t.api.chatSend(ASK));
  assert.match(t.last().text, /1,250,000원/);
  assert.doesNotMatch(t.last().text + t.notes(t.last()), LIMIT);
  assert.deepEqual(t.calls.map(c => c.cap), [26000, 26000], '호출별 제한은 그대로');
});

test('일반: 첫 모델이 늦으면 다음 모델의 제한은 남은 20초로 줄고, 45초에서 멈춘다', async () => {
  const t = single({ai: () => ({sec: 300})});
  await t.clock.run(t.api.chatSend(ASK));
  assert.equal(t.clock.sec(), 45);
  assert.deepEqual(t.calls.map(c => [c.model, c.at, c.endAt]), [['m-one', 0, 25], ['m-two', 25, 45]], '세 번째 모델로 넘어가지 않는다');
  assert.match(t.last().text, LIMIT);
  assert.doesNotMatch(t.last().text, /이해하지 못했습니다|중지했습니다/);
  assert.equal(t.api.chatState().busy, false);
  assert.deepEqual(Object.keys(t.cool()), ['m-one'], '제 시간을 다 쓴 모델만 쉬고, 남은 시간이 짧아 끊긴 모델은 쉬지 않는다');
  assert.equal(t.cool()['m-one'], START + 25000 + 60000);
});

test('일반: 줄어든 제한 안에 답하면 정상으로 끝난다', async () => {
  const t = single({ai: ({n}) => (n === 1 ? {sec: 300} : n === 2 ? {sec: 5, reply: call('get_budget')} : {sec: 5, reply: txt('끝')})});
  await t.clock.run(t.api.chatSend(ASK));
  assert.deepEqual(t.calls.map(c => c.cap), [26000, 21000, 16000]);
  assert.doesNotMatch(t.last().text + t.notes(t.last()), LIMIT);
});

test('일반: 조회 뒤 한도에 닿으면 조회 결과를 보여 주고 멈췄다고 알린다', async () => {
  const t = single({ai: ({n}) => (n === 1 ? {sec: 20, reply: call('get_budget', 'get_leave_status')} : {sec: 300})});
  await t.clock.run(t.api.chatSend(ASK));
  assert.equal(t.clock.sec(), 45);
  assert.match(t.last().text, /1,250,000원/);
  assert.match(t.last().text, /연차 잔여 7일/);
  assert.match(t.notes(t.last()), LIMIT);
  assert.doesNotMatch(t.last().text, /중지했습니다|이해하지 못했습니다/);
  assert.equal(t.last().state, 'done');
});

test('일반: 조회는 끊지 않고, 끝난 뒤 남은 시간이 없으면 AI도 다음 조회도 새로 부르지 않는다', async () => {
  const t = single({ai: () => ({sec: 24, reply: call('get_budget', 'get_leave_status')})});
  t.reg('get_budget', {ok: true, text: '잔액 1,250,000원', llm: '잔액 1,250,000원'}, 22, '예산');
  await t.clock.run(t.api.chatSend(ASK));
  assert.equal(t.clock.sec(), 46, '시작한 조회는 끝까지 기다린다');
  assert.equal(t.calls.length, 1);
  assert.deepEqual(t.runs, ['get_budget']);
  assert.match(t.last().text, /1,250,000원/);
  assert.match(t.notes(t.last()), /조회하지 못한 것: 연차/);
});

test('일반: 호출 제한과 질문 한도가 같은 때 끝나도 한도 안내와 조회 결과가 남고, 25초를 다 쓴 모델은 쉰다', async () => {
  const t = single({models: ['m-one'], ai: ({n}) => (n === 1 ? {sec: 20, reply: call('get_budget')} : {sec: 300})});
  await t.clock.run(t.api.chatSend(ASK));
  assert.equal(t.clock.sec(), 45);
  assert.match(t.last().text, /1,250,000원/); assert.match(t.notes(t.last()), LIMIT);
  assert.ok(t.cool()['m-one']);
});

test('일반: 마지막 차례의 조회가 한도를 넘겨도 멈췄다고 알린다', async () => {
  const t = single({ai: ({n}) => ({sec: 8, reply: call(['get_budget', 'get_leave_status', 'list_mail'][n - 1])})});
  t.reg('list_mail', {ok: true, text: '안 읽은 메일 2통', llm: '안 읽은 메일 2통'}, 22, '메일 목록');
  await t.clock.run(t.api.chatSend(ASK));
  assert.equal(t.clock.sec(), 46); assert.equal(t.calls.length, 3);
  assert.match(t.last().text, /안 읽은 메일 2통/); assert.match(t.notes(t.last()), LIMIT);
});

test('일반: 모델 목록이 늦으면 10초만 기다리고 기본 후보로 답한다(다시 묻지 않는다)', async () => {
  const t = single({ai: () => ({sec: 3, reply: call('get_budget')})});
  delete t.db.chatModels; const asked = [];
  t.ctx.aiRequest = (_p, _b, _k, o) => { asked.push(o.timeoutMs); return new Promise((_, no) => t.clock.setTimeout(() => no(new Error('늦음')), o.timeoutMs)); };
  await t.clock.run(t.api.chatSend(ASK));
  assert.deepEqual(asked, [10000]); assert.ok(t.calls.length > 0); assert.equal(t.calls[0].at, 10);
  assert.match(t.last().text, /1,250,000원/);
});

test('모델 목록: 동시에 물으면 한 번만 묻고, 비었으면 다시 묻지 않으며, 계정이 바뀌면 새로 묻는다', async () => {
  const t = single({ai: () => ({sec: 1, reply: call('get_budget')})});
  let n = 0; t.ctx.aiRequest = async () => { n++; return {models: []}; };
  const one = () => vm.runInContext("chatListOnce('teamGemModels', 'k', 0)", t.ctx);
  await Promise.all([one(), one()]); assert.equal(n, 1);
  await one(); assert.equal(n, 1);
  t.ctx.S.userKey = 'other'; await one(); assert.equal(n, 2);
  t.ctx.S.userKey = 'test'; await one(); assert.equal(n, 2, '계정을 오가도 유예가 남는다');
  // 남은 시간이 짧은 질문은 자기 한도까지만 기다리고, 함께 쓰는 요청은 끊지 않는다
  t.ctx.S.userKey = 'third'; let sent = 0; t.ctx.aiRequest = () => { sent++; return new Promise(ok => t.clock.setTimeout(() => ok({models: [{name: 'models/gemini-flash-latest', supportedGenerationMethods: ['generateContent']}]}), 5000)); };
  const t0 = t.clock.sec(), short = vm.runInContext("chatListOnce('teamGemModels', 'k', Date.now() + 2000)", t.ctx), full = one();
  assert.equal(await t.clock.run(short), null); assert.equal(t.clock.sec() - t0, 2);
  assert.equal((await t.clock.run(full)).length > 0, true); assert.equal(sent, 1);
});

test('일반: 모델이 하나뿐인 회사도 같은 한도를 쓰고, 받다 만 빈 답을 답으로 보지 않는다', async () => {
  const t = single({fixed: true, connected: ['claude'], ai: ({n}) => (n === 1 ? {sec: 22, reply: call('get_budget', 'get_leave_status')} : {sec: 300, emptyOnAbort: true})});
  await t.clock.run(t.api.chatSend(ASK));
  assert.equal(t.clock.sec(), 45);
  assert.match(t.last().text, /1,250,000원/);
  assert.match(t.notes(t.last()), LIMIT);
  assert.deepEqual(t.cool(), {});
});

test('일반: 사용자의 [중지]는 한도 안내와 섞이지 않는다', async () => {
  const t = single({ai: () => ({sec: 300})});
  const p = t.api.chatSend(ASK);
  await t.clock.run(p, 10);
  const m = t.last();
  t.api.chatStop();
  assert.equal(t.calls[0].signal.aborted, true);
  await t.clock.run(p);
  assert.match(m.text, /^중지했습니다/);
  assert.doesNotMatch(m.text + t.notes(m), LIMIT);
  assert.deepEqual(t.cool(), {});
  assert.equal(t.calls.length, 1);
});

test('일반: 확인 카드를 기다리는 시간과 누른 뒤의 처리는 한도로 끊지 않는다', async () => {
  const t = single({ai: () => ({sec: 1, reply: txt('?')})});
  t.ctx.navigator = {userActivation: {isActive: true}}; t.ctx.toast = () => {};
  t.ctx.R = {...t.ctx.R, chatIntent: () => ({tool: 'prepare_x', args: {}, confidence: 1})};
  t.api.chatRegisterTool({name: 'prepare_x', label: '신청', kind: 'act', run: async () => ({ok: true, text: '확인해 주세요', cards: [{type: 'confirm', title: '신청', onConfirm: () => new Promise(r => t.clock.setTimeout(() => r({ok: true, text: '저장함'}), 60000))}]})});
  await t.clock.run(t.api.chatSend('신청해줘'));
  const card = t.last().cards[0];
  await t.clock.run(new Promise(r => t.clock.setTimeout(r, 200000)));
  await t.clock.run(t.api.chatConfirm(card.id));
  assert.equal(card.state, 'done');
  assert.equal(card.result, '저장함');
  assert.doesNotMatch(t.notes(t.last()), LIMIT);
});

test('일반: 조회 결과 정리(compose)가 한도에 닿으면 쓰다 만 문장 대신 조회 결과로 되돌린다', async () => {
  const t = single({ai: () => ({sec: 300})});
  const st = t.api.chatState(), ai = t.api.chatPush('ai', '조회 결과', {state: 'pending'});
  await t.clock.run(t.api.chatCompose('질문', {llm: '요약'}, ai, st.seq));
  assert.equal(t.clock.sec(), 45);
  assert.equal(ai.text, '조회 결과');
  assert.match(t.notes(ai), LIMIT);
});

// ---------- 팀 ----------
const Q = '다음 주 출장 가기 전에 연차랑 예산 잔액 같이 점검해줘';
const roleOf = x => /조정 담당/.test(x.sys) ? 'plan' : /검토 담당입니다/.test(x.sys) ? 'check' : /팀의 (?:근태·인사|예산|메일·결재) 담당/.test(x.sys) ? 'work' : 'write';
const teamAi = (secs = {}, over = {}) => x => {
  const role = roleOf(x), sec = typeof secs[role] === 'function' ? secs[role](x) : secs[role] ?? 1;
  if (over[role]) return {sec, reply: over[role](x)};
  if (role === 'plan') return {sec, reply: txt('{"goal":"점검","steps":[{"agent":"people","task":"연차"},{"agent":"money","task":"예산"}],"ask":""}')};
  if (role === 'check') return {sec, reply: txt('{"verdict":"ok","issues":[],"missing":[]}')};
  if (role === 'write') return {sec, reply: txt('잔액은 1,250,000원입니다.')};
  return {sec, reply: answered(x.body) ? txt('끝') : call(/예산 담당/.test(x.sys) ? 'get_budget' : 'get_leave_status')};
};
const step = (m, role) => m.team.steps.filter(s => s.role === role).at(-1);

test('팀: 한도 안이면 검토까지 마치고 한도 안내가 없다', async () => {
  const t = load({ai: teamAi({plan: 10, work: 10, write: 10, check: 10})});
  await t.clock.run(t.api.chatSend(Q));
  const m = t.last();
  assert.match(m.text, /1,250,000원/);
  assert.equal(step(m, 'check').state, 'ok');
  assert.equal(m.review.verdict, 'ok');
  assert.doesNotMatch(t.notes(m), LIMIT);
  assert.equal(t.logs[0].verified, true);
});

test('팀: 검토 중 90초가 되면 답은 보여 주되 검토하지 못했다고 알린다', async () => {
  const t = load({ai: teamAi({plan: 24, work: 11, write: 24, check: 300})});
  await t.clock.run(t.api.chatSend(Q));
  const m = t.last(), last = t.calls.at(-1);
  assert.equal(t.clock.sec(), 90);
  assert.deepEqual([last.at, last.cap, last.end], [70, 21000, 'abort'], '검토 호출의 제한은 남은 20초');
  assert.match(m.text, /1,250,000원/);
  assert.equal(step(m, 'check').state, 'skip');
  assert.match(step(m, 'check').note, /시간 한도로 검토하지 못함/);
  assert.equal(m.review, undefined);
  assert.match(t.notes(m), LIMIT);
  assert.match(t.notes(m), /검토 담당의 확인을 거치지 않았습니다/);
  assert.match(T.teamTraceSummary(m.team), /시간 한도로 멈춤/);
  assert.equal(t.logs[0].verified, false);
  assert.deepEqual(t.cool(), {}, '남은 시간이 짧아 끊긴 모델은 쉬지 않는다');
});

test('팀: 정리 전에 한도에 닿으면 담당별 결과를 버리지 않는다', async () => {
  const t = load({ai: teamAi({plan: 24, work: 24, write: 300})});
  await t.clock.run(t.api.chatSend(Q));
  const m = t.last();
  assert.equal(t.clock.sec(), 90);
  assert.match(m.text, /1,250,000원/);
  assert.match(m.text, /연차 잔여 7일/);
  assert.equal(step(m, 'write').state, 'skip');
  assert.equal(step(m, 'check'), undefined, '검토는 시작하지 않는다');
  assert.match(t.notes(m), /담당별로 확인한 결과만/);
});

test('팀: 첫 모델이 늦으면 25초 제한으로 넘기고 쉬게 하지만, 한도 때 끊긴 모델은 쉬지 않는다', async () => {
  const t = load({connected: ['gemini', 'claude'], ai: teamAi({plan: 300, work: 300})});
  await t.clock.run(t.api.chatSend(Q));
  assert.equal(t.clock.sec(), 90);
  const short = new Set(t.calls.filter(c => c.end === 'abort' && c.cap < 26000).map(c => c.model)), full = new Set(t.calls.filter(c => c.cap === 26000).map(c => c.model));
  assert.ok(short.size, '남은 시간으로 줄어든 호출이 있다');
  assert.deepEqual(Object.keys(t.cool()).sort(), [...full].sort());
  for (const m of short) assert.equal(m in t.cool(), false);
  assert.match(t.last().text, LIMIT, '얻은 것이 없으면 멈췄다고만 말한다');
  assert.equal(t.api.chatState().busy, false);
});

test('팀: 조회가 한도를 넘겨 끝나면 결과를 보여 주고 AI를 더 부르지 않는다', async () => {
  const t = load({ai: teamAi({plan: x => (x.n === 1 ? 300 : x.n === 2 ? 300 : 20), work: 15})});
  t.reg('get_budget', {ok: true, text: '잔액 1,250,000원', llm: '잔액 1,250,000원'}, 24, '예산');
  await t.clock.run(t.api.chatSend(Q));
  const m = t.last(), after = t.calls.filter(c => c.at >= 90);
  assert.equal(after.length, 0);
  assert.match(m.text, /1,250,000원/);
  assert.match(t.notes(m), LIMIT);
});

test('팀: 보완 조회 뒤 다시 정리하지 못하면 새로 조회한 결과를 카드로 보여 준다', async () => {
  let writes = 0;
  const t = load({settings: {aiTeamMax: 12}, ai: teamAi({plan: 20, work: 10, write: () => (++writes === 1 ? 10 : 300), check: 10}, {
    check: () => txt('{"verdict":"ok","issues":[],"missing":["docs"]}'),
    work: x => answered(x.body) ? txt('끝') : call(/예산 담당/.test(x.sys) ? 'get_budget' : /메일·결재/.test(x.sys) ? 'list_mail' : 'get_leave_status')})});
  await t.clock.run(t.api.chatSend(Q));
  const m = t.last(), card = m.cards.find(c => c.title === '담당별 조회 결과');
  assert.equal(writes, 2);
  assert.match(m.text, /1,250,000원/);
  assert.ok(card.items.some(i => /안 읽은 메일 2통/.test(i.sub)));
  assert.match(t.notes(m), /추가로 확인하던 내용은 답에 넣지 못했습니다/);
});

test('팀: 사용자의 [중지]는 그대로이고 한도 안내를 붙이지 않는다', async () => {
  const t = load({ai: teamAi({plan: 300})});
  const p = t.api.chatSend(Q);
  await t.clock.run(p, 10);
  const m = t.last();
  t.api.chatStop();
  await t.clock.run(p);
  assert.match(m.text, /^중지했습니다/);
  assert.doesNotMatch(m.text + t.notes(m), LIMIT);
  assert.deepEqual(t.cool(), {});
  assert.equal(t.calls.length, 1);
  assert.match(m.team.steps[0].note, /중지됨/);
});

// ---------- 그 밖의 AI 경로 ----------
const BODY = C.chatBuildRequest({system: 's', contents: [{role: 'user', parts: [{text: '본문'}]}]});

test('메일·첨부 정리: 45초가 되면 다른 회사로 넘기지 않고, 중지가 아닌 시간 초과로 알린다', async () => {
  const t = load({connected: ['gemini', 'claude'], ai: () => ({sec: 300})});
  const e = await t.clock.run(t.api.chatGeminiAny(BODY, new AbortController(), ['gemini', 'claude']).then(() => null, x => x));
  assert.equal(t.clock.sec(), 45);
  assert.equal(e.kind, 'limit');
  assert.ok(!e.aborted);
  assert.ok(t.calls.every(c => c.provider === 'gemini'));
});

test('메일·첨부 정리: 넘겨받은 회사의 제한도 남은 시간으로 줄고, 중지는 중지로 남는다', async () => {
  const slow = () => load({connected: ['gemini', 'claude'], models: ['m-one'], ai: () => ({sec: 300})});
  const t = slow();
  const e = await t.clock.run(t.api.chatGeminiAny(BODY, new AbortController(), ['gemini', 'claude']).then(() => null, x => x));
  assert.deepEqual(t.calls.map(c => [c.provider, c.cap]), [['gemini', 26000], ['claude', 21000]]);
  assert.equal(e.kind, 'limit');
  assert.deepEqual(Object.keys(t.cool()), ['m-one']);
  const u = slow(), ctl = new AbortController(), p = u.api.chatGeminiAny(BODY, ctl, ['gemini', 'claude']).then(() => null, x => x);
  await u.clock.run(p, 30);
  ctl.abort();
  assert.equal((await u.clock.run(p)).aborted, true);
});

test('기안 문장: 검토가 한도에 닿으면 초안은 주되 검토하지 못했다고 알린다', async () => {
  const t = load({connected: ['gemini', 'claude'], ai: ({sys}) => (/검토 담당/.test(sys) && !/정리 담당입니다/.test(sys) ? {sec: 300} : {sec: 20, reply: txt('- 30명이 참여함')})});
  const r = await t.clock.run(t.api.teamDraftResult('운영계획', [['실제 참여 인원', '30명']]));
  assert.equal(t.clock.sec(), 90);
  assert.equal(r.ok, true);
  assert.equal(r.text, '- 30명이 참여함');
  assert.match(r.issues[0], /하지 못했습니다/);
  assert.match(t.logs[0].summary, /검토 없이/);
  assert.equal(t.logs[0].verified, false);
});

test('기안 문장: 초안도 얻지 못하면 시간이 길어져 멈췄다고 알린다', async () => {
  const t = load({connected: ['gemini', 'claude', 'openai'], ai: () => ({sec: 300, emptyOnAbort: true})});
  const r = await t.clock.run(t.api.teamDraftResult('운영계획', [['실제 참여 인원', '30명']]));
  assert.equal(t.clock.sec(), 90);
  assert.equal(r.ok, false);
  assert.match(r.text, LIMIT);
});
