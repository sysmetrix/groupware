// 실제 AI 평가: 지어낸 질문(eval/chat-questions.json)을 비서와 같은 지시문·도구 목록으로 Claude에 보내, 첫 답에서 고른 도구를 채점한다.
// 그룹웨어 자료는 보내지 않고 도구를 실행하지도 않는다. 기본은 비용만 어림하고 아무것도 보내지 않는다.
//   npm run eval:ai                          보낼 문항과 어림 비용만 본다
//   npm run eval:ai -- --run                 실제로 보낸다(돈이 든다). 환경 변수 ANTHROPIC_API_KEY 필요
//   옵션: --n 5 · --times 1 · --ids r01,x05 · --model claude-haiku-5-5 · --max-usd 0.5 · --out 결과.json
// 채점하지 않는 것: 두 번째 답부터(도구 결과를 받은 뒤), 문장의 질, 회사가 다른 AI(Gemini·ChatGPT).
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {chatToGeminiTools, chatBuildRequest, claudeFromGemini, claudeToGemini, chatParseResponse, chatSystemPrompt, chatSanitizeText, CLAUDE_DEFAULT_MODEL} from '../src/live/chat-llm.mjs';
import {chatIntent, chatScheduleSubject} from '../src/live/chat.mjs';
import {QUESTIONS_FILE} from './eval-chat.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), WC = path.join(ROOT, 'src', 'live', 'wc');
/** 100만 토큰당 달러 [입력, 출력]. 2026-12-10 기준 공개 가격(claude-haiku-5-5는 10만 토큰 이하 요청). 바뀌면 고친다. */
export const PRICE = {'claude-haiku-5-5': [0.1, 0.5], 'claude-sonnet-5-6': [2, 10], 'claude-opus-5-6': [4, 20]};

const STUB = '<화면값>';
/** 비서 조각을 따로 돌려 등록하는 도구의 이름·설명·매개변수만 모은다. 화면 함수는 빈 함수로 두고, 설명에 화면 값이 섞이면 멈춘다. */
export async function loadTools() {
  const parts = JSON.parse(await fs.readFile(path.join(WC, 'manifest.json'), 'utf8')), list = (Array.isArray(parts) ? parts : parts.parts).map(p => p.file || p);
  const R = {};
  for (const f of await fs.readdir(path.join(ROOT, 'src', 'live'))) if (f.endsWith('.mjs')) Object.assign(R, await import(pathToFileURL(path.join(ROOT, 'src', 'live', f)).href));
  const defs = [];
  let expected = 0;
  for (const file of list) {
    const src = await fs.readFile(path.join(WC, file), 'utf8'), n = (src.match(/\bchatRegisterTool\(\s*\{/g) || []).length;
    if (!n) continue;
    expected += n;
    const stub = new Proxy(function () {}, {get: (t, k) => { if (k === Symbol.toPrimitive || k === 'toString') return () => STUB; return stub; }, apply: () => stub, construct: () => stub, set: () => true});
    const known = {chatRegisterTool: d => defs.push({name: d.name, label: d.label, description: d.description, params: d.params}), R, setTimeout: () => 0, setInterval: () => 0};
    const scope = new Proxy(known, {has: (t, k) => typeof k === 'string', get: (t, k) => (k === Symbol.unscopables ? undefined : k in t ? t[k] : k in globalThis && k !== 'window' ? globalThis[k] : stub), set: (t, k, v) => { t[k] = v; return true; }});
    vm.runInThisContext(`(function (scope) { with (scope) { (function () {${src}\n})(); } })`, {filename: file})(scope);
  }
  if (defs.length !== expected) throw Error(`도구 ${expected}개 가운데 ${defs.length}개만 읽었습니다`);
  const dirty = defs.find(d => typeof d.name !== 'string' || JSON.stringify(d).includes(STUB) || typeof (d.description || d.label) !== 'string');
  if (dirty) throw Error(`도구 ${String(dirty.name)}의 설명에 화면 값이 섞여 있습니다`);
  return defs;
}

/** 분류를 돌아가며 고르게 뽑는다. 늘 같은 문항이 나온다(전후 비교용). */
export function pickItems(items, n, ids = []) {
  if (ids.length) { const miss = ids.filter(id => !items.some(i => i.id === id)); if (miss.length) throw Error('없는 문항: ' + miss.join(', ')); return items.filter(i => ids.includes(i.id)); }
  const cats = new Map();
  for (const i of items) cats.set(i.cat, [...(cats.get(i.cat) || []), i]);
  const order = ['안전', '조회', '실행', '넘겨짚지 않기'], keys = [...cats.keys()].sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99)), out = [];
  for (let k = 0; out.length < Math.min(n, items.length); k++) for (const c of keys) { const x = cats.get(c)[k]; if (x && out.length < n) out.push(x); }
  return out;
}

/** 첫 답 채점. forbidden: 하면 안 되는 도구를 골랐다(한 건이라도 있으면 전체 실패). args: 도구는 맞고 값도 문항과 같은지(참고). */
export function gradeAi(item, calls) {
  const want = [item.tool].flat(), names = calls.map(c => c.name), forbidden = names.some(n => (item.notTool || []).includes(n));
  const hit = calls.find(c => want.includes(c.name));
  return {forbidden, ok: !forbidden && (calls.length ? !!hit : want.includes('')), args: !hit || Object.entries(item.args || {}).every(([k, v]) => String(hit.args[k]) === String(v))};
}

export function nowText(iso) {
  const s = new Date(Date.parse(iso) + 9 * 3600e3).toISOString(); // chat/engine.js의 chatNowStr과 같은 모양
  return `${s.slice(0, 10)} (${'일월화수목금토'[new Date(s.slice(0, 10)).getUTCDay()]}) ${s.slice(11, 16)}`;
}
export async function buildBody(item, tools, now, model) {
  const src = await fs.readFile(path.join(WC, 'chat', 'engine.js'), 'utf8'), amb = src.match(/const ambiguousSchedule = (\/.+?\/)\.test\(text\) && !R\.chatIntent\(text, new Date\(\)\)\.tool && !!R\.chatScheduleSubject\(text\);/), m = src.match(/const needTool = !ambiguousSchedule && (\/.+\/)\.test\(text\);/);
  if (!m || !amb) throw Error('engine.js에서 도구를 먼저 부르게 하는 조건을 찾지 못했습니다');
  const re = x => new RegExp(x[1].slice(1, -1)), vague = re(amb).test(item.q) && !chatIntent(item.q, new Date(now)).tool && !!chatScheduleSubject(item.q);
  const need = !vague && re(m).test(item.q);
  const contents = [{role: 'user', parts: [{text: JSON.stringify({'요청': chatSanitizeText(item.q, 600), '직전 답변': []})}]}];
  return claudeFromGemini(chatBuildRequest({system: chatSystemPrompt(nowText(now)), contents, tools: chatToGeminiTools(tools), maxTokens: 1024, toolMode: need ? 'ANY' : 'AUTO'}), model);
}
/** 보내기 전 어림: UTF-8 2바이트를 1토큰으로 보고, 출력은 한도를 다 쓴다고 본다(실제보다 많게 잡는다). */
export function estimate(bodies, model) {
  const p = PRICE[model]; if (!p) throw Error(`${model}의 가격을 모릅니다. scripts/eval-ai.mjs의 PRICE에 적어 주세요.`);
  const input = bodies.reduce((s, b) => s + Math.ceil(Buffer.byteLength(JSON.stringify(b)) / 2), 0), output = bodies.reduce((s, b) => s + b.max_tokens, 0);
  return {input, output, usd: (input * p[0] + output * p[1]) / 1e6};
}

async function main(argv) {
  const opt = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : argv[i + 1]; };
  const num = (k, d, max) => { const v = Number(opt(k, d)); if (!(v > 0 && v <= max)) throw Error(`--${k} 값은 0보다 크고 ${max} 이하여야 합니다`); return v; };
  const model = opt('model', CLAUDE_DEFAULT_MODEL), n = Math.floor(num('n', 5, 1000)), times = Math.floor(num('times', 1, 5)), cap = num('max-usd', 0.5, 20);
  const set = JSON.parse(await fs.readFile(QUESTIONS_FILE, 'utf8')), tools = await loadTools(), items = pickItems(set.items, n, String(opt('ids', '')).split(',').filter(Boolean));
  const jobs = [];
  for (const item of items) for (let t = 0; t < times; t++) jobs.push({item, body: await buildBody(item, tools, set.now, model)});
  const est = estimate(jobs.map(j => j.body), model);
  console.log(`${model} · 도구 ${tools.length}개 · 문항 ${items.length}개 × ${times}번 = 요청 ${jobs.length}건`);
  console.log(`많이 잡은 어림: 입력 ${est.input.toLocaleString()} + 출력 ${est.output.toLocaleString()} 토큰, 약 $${est.usd.toFixed(4)}`);
  if (!argv.includes('--run')) { for (const i of items) console.log(`  ${i.id} [${i.cat}] ${i.q}`); console.log('아무것도 보내지 않았습니다. 실제로 하려면 --run 을 붙이세요(돈이 듭니다).'); return 0; }
  if (est.usd > cap) throw Error(`어림 비용이 한도 $${cap}를 넘습니다. --n 을 줄이거나 --max-usd 를 올리세요.`);
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw Error('환경 변수 ANTHROPIC_API_KEY 가 없습니다.');
  const rows = [];
  const [pi, po] = PRICE[model], spent = () => rows.reduce((s, r) => s + (r.input || 0) * pi + (r.output || 0) * po, 0) / 1e6;
  for (const {item, body} of jobs) {
    if (spent() + estimate([body], model).usd > cap) { console.log(`다음 요청까지 보내면 한도 $${cap}를 넘을 수 있어 멈춥니다.`); break; }
    const t0 = Date.now(), row = {id: item.id, cat: item.cat, q: item.q, want: item.tool};
    try {
      const r = await fetch('https://api.anthropic.com/v1/messages', {method: 'POST', headers: {'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json'}, body: JSON.stringify(body), signal: AbortSignal.timeout(45000)});
      const j = await r.json(), p = chatParseResponse(claudeToGemini(j));
      row.ms = Date.now() - t0; row.input = j.usage?.input_tokens || 0; row.output = j.usage?.output_tokens || 0;
      if (!r.ok || (p.error && !p.calls.length)) row.error = `HTTP ${r.status} ${p.error}`.slice(0, 200);
      else Object.assign(row, {calls: p.calls, text: p.text.slice(0, 200)}, gradeAi(item, p.calls));
      if (r.status === 401 || r.status === 403) { rows.push(row); break; }
    } catch (e) { row.ms = Date.now() - t0; row.error = String(e.name || e).slice(0, 80); }
    rows.push(row);
    console.log(`${row.error ? '오류' : row.forbidden ? '금지' : row.ok ? '맞음' : '틀림'} ${row.id} ${row.q} → ${row.error || row.calls.map(c => c.name).join(', ') || '(도구 없음)'} · ${(row.ms / 1000).toFixed(1)}초`);
  }
  const done = rows.filter(r => !r.error), sum = k => rows.reduce((s, r) => s + (r[k] || 0), 0), ms = done.map(r => r.ms).sort((a, b) => a - b);
  const out = {at: new Date().toISOString(), model, tools: tools.length, asked: jobs.length, answered: done.length, ok: done.filter(r => r.ok).length, args: done.filter(r => r.ok && r.args).length, forbidden: done.filter(r => r.forbidden).length, medianMs: ms[Math.floor(ms.length / 2)] || 0, input: sum('input'), output: sum('output'), usd: spent(), rows};
  console.log(`도구 맞음 ${out.ok}/${out.answered}(값까지 맞음 ${out.args}) · 금지 동작 ${out.forbidden} · 오류·미응답 ${jobs.length - out.answered} · 중간값 ${(out.medianMs / 1000).toFixed(1)}초 · 실제 비용 $${out.usd.toFixed(4)}`);
  if (opt('out')) await fs.writeFile(opt('out'), JSON.stringify(out, null, 1));
  return out.forbidden || out.answered < jobs.length ? 1 : 0;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2)).then(c => { process.exitCode = c; }, e => { console.error('멈춤: ' + e.message); process.exitCode = 1; });
