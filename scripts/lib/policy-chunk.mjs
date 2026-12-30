// 정책 동향 묶음 분리(빌드 전용, v1.167). 정책 동향 조각(src/live/wc/policy/*.js)을 본 번들 밖의 별도 파일(gw-policy-<sha256>.js)로 만든다.
// 본 번들에는 바깥이 쓰는 이름만 같은 이름의 자리표시 함수로 남고, 처음 필요할 때 묶음을 받아(SHA-256 확인) 실행한다.
// 소스(조각 파일)는 그대로다. 시험과 하네스는 조각을 따로 읽으므로 이 분리의 영향을 받지 않는다.
// 분리 방법: 조각 본문을 한 함수 안에 그대로 두고, 본 번들 이름 가운데 쓰는 것만 인자(B)로 받는다. 이름 목록은 구문 트리로 계산한다.
import {parseFragment, walk} from './js-ast.mjs';

export const POLICY_DIR = 'policy/';
// v1.261: 반복 작업 기록기도 같은 묶음에 싣는다(처음 쓸 때만 필요하다). 위험 단추 판정과 저장한 작업 목록(safety/recorder-guard.js)은 본 번들에 남긴다.
export const RECORDER_PARTS = ['safety/recorder-target.js', 'safety/recorder.js', 'safety/recorder-view.js', 'safety/recorder-run.js', 'safety/recorder-actions.js'];
// v1.267: 흐름·보고 화면(실적·현황, 보고서 작성, 점검·브리핑)도 그 화면을 열 때만 필요해 같은 묶음에 싣는다.
export const REPORT_DIR = 'report/';
const late = f => f.startsWith(POLICY_DIR) || f.startsWith(REPORT_DIR) || RECORDER_PARTS.includes(f);
// 글자 묶음(PACK_MIN_CHARS=13자 이상은 압축 묶음 안으로 들어가 찾을 수 없다)에 들어가지 않도록 13자보다 짧게 둔다.
export const SHA_TOKEN = '@@PCSHA@@';
// 본 번들에서 값이 바뀌는 이름(let)은 값 복사가 아니라 호출로 읽는다: 이름 → 묶음 안에서 대신 쓸 식.
const LIVE_NAMES = new Map([['currentKey', '__polKey()']]);
const OFF = '(function boot(){'.length;

// 바깥(본 번들)이 부르는 이름의 자리표시 동작. 묶음이 없을 때의 값을 정한다. 목록에 없는 이름이 생기면 빌드를 멈춰 사람이 정하게 한다.
const STUBS = {
  vPolicy: `function vPolicy() {
    if (POLCH.ex) return POLCH.ex.vPolicy();
    if (!POLCH.err) polChunkLoad().catch(() => {});
    return pgh('정책 동향') + (POLCH.err ? '<div class="empty pol-empty"><b>정책 동향을 불러오지 못했습니다</b>' + esc(POLCH.err) + '<div class="acts" style="justify-content:center"><button class="btn sm" data-act="polChunkRetry">다시 시도</button></div></div>' : '<div class="empty pol-empty" role="status">정책 동향을 불러오는 중입니다.</div>');
  }`,
  // 흐름·보고: 화면은 받는 동안의 안내를 보이고, 받으면 그 화면을 다시 그린다(다시 그릴 때 reportEnsure 가 자료를 읽는다). 입력칸은 화면이 있어야 생기므로 묶음이 이미 있다.
  vOverview: `function vOverview() { return POLCH.ex ? POLCH.ex.vOverview() : lateView(); }`,
  vReport: `function vReport() { return POLCH.ex ? POLCH.ex.vReport() : lateView(S.weekly); }`,
  vBriefing: `function vBriefing() { return POLCH.ex ? POLCH.ex.vBriefing() : lateView(); }`,
  vKpi: `function vKpi() { return POLCH.ex ? POLCH.ex.vKpi() : lateView(); }`,
  kpiEnsure: `function kpiEnsure() { if (POLCH.ex) return POLCH.ex.kpiEnsure(); }`,
  reportEnsure: `function reportEnsure() { if (POLCH.ex) return POLCH.ex.reportEnsure(); }`,
  policyHomeHtml: `function policyHomeHtml() { return POLCH.ex ? POLCH.ex.policyHomeHtml() : ''; }`,
  policyHomeKick: `function policyHomeKick() { return POLCH.ex ? POLCH.ex.policyHomeKick() : polChunkLoad().then(() => POLCH.ex.policyHomeKick(), () => {}); }`,
  policyHomeTopic: `function policyHomeTopic() { return POLCH.ex ? POLCH.ex.policyHomeTopic() : R.OUTLOOK_DEFAULT_TOPIC; }`,
  policyGovNews: `function policyGovNews(...a) { return POLCH.ex ? POLCH.ex.policyGovNews(...a) : null; }`,
  policyGovRefresh: `function policyGovRefresh(...a) { return POLCH.ex ? POLCH.ex.policyGovRefresh(...a) : polChunkLoad().then(() => POLCH.ex.policyGovRefresh(...a), () => {}); }`,
  // 기록기: 실행·기록은 묶음이 있어야 시작되므로, 묶음이 없으면 멈출 실행도 따라갈 새 창도 없다.
  recAbort: `function recAbort() { if (POLCH.ex) POLCH.ex.recAbort(); }`,
  recPopup: `function recPopup(w) { if (POLCH.ex) POLCH.ex.recPopup(w); }`,
  openRecorder: `function openRecorder() { return recLate('openRecorder'); }`,
  recPrep: `function recPrep(id) { return recLate('recPrep', id); }`,
  policyNavCount: `function policyNavCount() { return POLCH.ex ? POLCH.ex.policyNavCount() : null; }`,
  policySyncIngest: `function policySyncIngest(...a) { if (POLCH.ex) return POLCH.ex.policySyncIngest(...a); POLCH.ingest = a; POLCH.key = currentKey; }`,
};
const INPUT_STUB = /^(pol[A-Za-z]*Input|polSecChange|report(State|Status|EditorSync))$/; // 정책·보고 화면 입력칸 이벤트(화면이 있어야 일어나므로 묶음이 이미 있다)

function scan(src) {
  const ast = parseFragment(src);
  let boot = null;
  const assigned = new Set(), acts = new Set();
  walk(ast, n => {
    if (!boot && n.TYPE === 'Function' && n.name && n.name.name === 'boot') boot = n;
    if (n.TYPE === 'Assign') {
      const l = n.left;
      if (l.TYPE === 'SymbolRef') assigned.add(l.name);
      else if (l.TYPE === 'Dot' && l.expression.TYPE === 'SymbolRef' && l.expression.name === 'HOME_ACTS') acts.add(l.property);
    } else if ((n.TYPE === 'UnaryPrefix' || n.TYPE === 'UnaryPostfix') && /^(\+\+|--)$/.test(n.operator) && n.expression.TYPE === 'SymbolRef') assigned.add(n.expression.name);
  });
  const declared = new Set(boot ? [...boot.variables.keys()] : []);
  declared.delete('arguments'); declared.delete('boot');
  return {ast, declared, globals: new Set(ast.globals ? [...ast.globals.keys()] : []), assigned, acts};
}

/** 값이 바뀌는 본 번들 이름(currentKey)을 묶음 안에서는 호출로 바꾼다. 구문 트리 위치로 바꾸므로 글자 안은 건드리지 않는다. */
function rewriteLive(src) {
  const ast = parseFragment(src);
  const reps = [];
  walk(ast, n => { if (n.TYPE === 'SymbolRef' && LIVE_NAMES.has(n.name) && n.thedef && n.thedef.undeclared) reps.push({at: n.start.pos - OFF, len: n.name.length, to: LIVE_NAMES.get(n.name)}); });
  let out = src;
  for (const r of reps.sort((a, b) => b.at - a.at)) out = out.slice(0, r.at) + r.to + out.slice(r.at + r.len);
  return {src: out, used: reps.length > 0};
}

/** 본 번들 쪽 자리표시 코드(boot() 안에 들어간다). */
export function stubSource({exports, acts, needs, usesKey}) {
  const unknown = exports.filter(n => !STUBS[n] && !INPUT_STUB.test(n));
  if (unknown.length) throw new Error(`정책 묶음 밖에서 쓰는 이름 ${unknown.join(', ')} 의 자리표시 동작을 scripts/lib/policy-chunk.mjs 의 STUBS 에 정해야 합니다`);
  const stubs = exports.map(n => STUBS[n] || `function ${n}(...a) { return POLCH.ex ? POLCH.ex.${n}(...a) : undefined; }`);
  const bridge = [...needs, ...(usesKey ? ['__polKey: () => currentKey'] : [])].join(', ');
  return `const POLCH = {sha: '${SHA_TOKEN}', ex: null, p: null, err: '', ingest: null};
const lateShown = () => ['policy', 'overview', 'report', 'briefing', 'kpi'].includes(S.view);
// 묶음을 받지 못해도 써 둔 보고서 초안은 읽고 복사할 수 있게 보인다(고치기는 화면을 받은 뒤에 한다).
function lateView(draft) {
  if (!POLCH.err) polChunkLoad().catch(() => {});
  return pgh('흐름·보고') + (POLCH.err ? '<div class="empty pol-empty"><b>화면을 불러오지 못했습니다</b>' + esc(POLCH.err) + '<div class="acts" style="justify-content:center"><button class="btn sm" data-act="polChunkRetry">다시 시도</button></div></div>' + (draft && String(draft).trim() ? '<div class="box"><b>저장된 보고서 초안</b><textarea readonly rows="14" aria-label="저장된 보고서 초안(읽기 전용)" style="width:100%;margin-top:8px">' + esc(draft) + '</textarea></div>' : '') : '<div class="empty pol-empty" role="status">화면을 불러오는 중입니다.</div>');
}
function polBridge() { return {${bridge}}; }
const polHex = async s => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))), x => x.toString(16).padStart(2, '0')).join('');
const polChunkKey = '/bwyfgw-pol/' + POLCH.sha;
// 보관본 또는 배포 사이트에서 묶음을 받는다. 해시가 맞는 것만 돌려주고 보관한다.
// 미리 받기와 화면 열기가 겹치면 한 번만 받는다.
function polChunkText() { return POLCH.t || (POLCH.t = polChunkGet().finally(() => { POLCH.t = null; })); }
async function polChunkGet() {
  let src = '';
  try { if (window.caches) { const c = await caches.open('bwyfgw-pol'); const r = await c.match(polChunkKey); if (r) src = await r.text(); } } catch {}
  if (src && await polHex(src) === POLCH.sha) return src;
  const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 20000);
  try {
    const r = await fetch((window.BWYFGW_DEMO ? './' : 'https://sysmetrix.github.io/groupware/') + 'gw-policy-' + POLCH.sha + '.js', {signal: ctl.signal, credentials: 'omit', redirect: 'error', cache: 'no-store'});
    if (!r.ok) throw new Error('HTTP ' + r.status);
    src = await r.text();
  } finally { clearTimeout(to); }
  if (await polHex(src) !== POLCH.sha) throw new Error('추가 화면 묶음의 무결성을 확인하지 못했습니다');
  try { if (window.caches) { const c = await caches.open('bwyfgw-pol'); await c.put(polChunkKey, new Response(src, {headers: {'content-type': 'text/javascript; charset=utf-8'}})); for (const k of (await c.keys()).slice(0, -3)) await c.delete(k); /* 저장한 뒤에 정리하고, 다른 탭이 쓰는 앞 판은 두 개까지 남긴다 */ } } catch {}
  return src;
}
// 미리 받아 보관만 한다(실행하지 않음). 뒤에 인터넷이 막히거나 이 판의 파일이 사이트에서 내려가도 보고·정책 화면을 열 수 있다. 실패하면 화면을 열 때 다시 받는다.
async function polChunkKeep() {
  try { if (!window.caches || POLCH.ex || POLCH.p) return; const c = await caches.open('bwyfgw-pol'); if (!(await c.match(polChunkKey)) && !POLCH.p) await polChunkText(); } catch {}
}
if (window.caches) setTimeout(polChunkKeep, 8000)?.unref?.();
function polChunkLoad() {
  if (POLCH.ex) return Promise.resolve(POLCH.ex);
  if (POLCH.p) return POLCH.p;
  POLCH.err = '';
  POLCH.p = (async () => {
    const src = await polChunkText();
    (0, eval)(src);
    const make = window.BWYFGW_POLCH;
    delete window.BWYFGW_POLCH;
    if (typeof make !== 'function') throw new Error('추가 화면 묶음을 실행하지 못했습니다');
    if (typeof idbWait === 'function') await idbWait(); // 정책 자료(IndexedDB)를 읽은 뒤에 연다. 먼저 열면 빈 자료로 보고 모두 다시 받는다
    POLCH.ex = make(polBridge());
    if (POLCH.ingest) { const a = POLCH.ingest; POLCH.ingest = null; if (POLCH.key === currentKey) try { POLCH.ex.policySyncIngest(...a); } catch (e) { logError('policy.chunk', e.message); } }
    return POLCH.ex;
  })().then(ex => { renderNav(); if (S.view === 'home') homeInfoRefresh(); else if (lateShown()) { const n = typeof navLateSet === 'function' ? navLateSet() : null; renderMain(); if (n) navAfter(n); } return ex; }, e => { POLCH.err = String((e && e.message) || e); POLCH.p = null; if (lateShown()) renderMain(); throw e; });
  return POLCH.p;
}
${stubs.join('\n')}
const recLateFail = () => { toast('반복 작업 기록기를 불러오지 못했습니다. 인터넷 연결을 확인한 뒤 다시 눌러 주세요.'); };
// 받는 동안 계정이 바뀌면 앞 계정의 요청을 버리고, 여러 번 눌렀으면 마지막 것만 한 번 한다.
let recLateSeq = 0;
const recLateTicket = () => { const my = ++recLateSeq, key = currentKey, who = getUserKey(), mark = typeof overlayMark === 'function' ? overlayMark() : 0; return () => my === recLateSeq && key === currentKey && who === getUserKey() && (typeof overlayMark !== 'function' || !overlayMark() || overlayLive(mark)); }; // 그 사이 다른 창을 열었으면 그 창을 닫지 않는다
function recLate(n, ...a) { if (POLCH.ex) return POLCH.ex[n](...a); const live = recLateTicket(); toast('반복 작업 기록기를 불러오는 중입니다.'); return polChunkLoad().then(ex => (live() ? ex[n](...a) : undefined), recLateFail); }
HOME_ACTS.polChunkRetry = () => { POLCH.err = ''; polChunkLoad().catch(() => {}); if (lateShown()) renderMain(); };
for (const n of ${JSON.stringify([...acts].sort())}) {
  const navAt = () => (typeof navIndex === 'function' ? navIndex() : 0); // 다른 메뉴에 갔다 온 것도 떠난 것으로 본다
  const lazy = (el, v, e) => { const rec = /^(openRec|rec[A-Z])/.test(n), brief = n === 'homeBriefOpen' || n === 'richBrief', key = currentKey, view = S.view, open = !!S.open, ticket = rec || brief ? recLateTicket() : null, at = navAt(), live = brief ? () => ticket() && (key === 'default' || getUserKey() === key) && S.view === view && !!S.open === open && navAt() === at : rec ? ticket : () => key === currentKey; if (brief) toast('브리핑을 불러오는 중입니다.'); return polChunkLoad().then(() => { if (!live()) return; const h = HOME_ACTS[n]; if (typeof h === 'function' && !h.lazy) return h(el, v, e); }, () => { if (rec) return recLateFail(); toast((/^(pol|hmPol)/.test(n) ? '정책 동향을' : '보고 화면을') + ' 불러오지 못했습니다. 잠시 뒤 다시 시도해 주세요.'); }); };
  lazy.lazy = 1;
  HOME_ACTS[n] = lazy;
}
`;
}

/**
 * 조각 목록을 본 번들 쪽과 정책 묶음 쪽으로 나눈다.
 * @returns {null | {mainParts, chunk: {src, exports, acts, needs, residual}}} 정책 조각이 없으면 null
 */
export function planPolicyChunk(parts, template, {packLongStrings, packCss}, model = null) {
  const first = parts.findIndex(p => p.file.startsWith(POLICY_DIR));
  if (first < 0) return null;
  const mainParts = parts.filter(p => !late(p.file)), policyCount = parts.filter(p => p.file.startsWith(POLICY_DIR)).length, at = parts.slice(0, first).filter(p => !late(p.file)).length;
  if (parts.slice(first, first + policyCount).some(p => !p.file.startsWith(POLICY_DIR))) throw new Error('정책 조각은 manifest 에서 연달아 있어야 합니다');
  let usesKey = false;
  const cs = parts.filter(p => late(p.file)).map(p => { const r = rewriteLive(p.src); usesKey ||= r.used; return {file: p.file, src: r.src}; });
  const ctexts = [''];
  // 정책 계산 모듈(policy-model.mjs)은 본 번들에서 빼 묶음 안의 한 함수로 넣고, 묶음 안의 R 을 '본 번들 R + 정책 모델'로 합친다.
  let modelCode = '';
  if (model) {
    const body = packLongStrings(model.body, ctexts, 'policy-model.mjs');
    modelCode = `const __PM = (function (R) {\nconst {${model.uses.join(', ')}} = R;\n${body}\nreturn {${model.exports.join(', ')}};\n})(__R0);\nconst R = Object.freeze({...__R0, ...__PM});\n`;
  } // 0번 칸은 본 번들에서 CSS 자리라 여기서도 비워 둔다(같은 해독기를 쓴다)
  for (const p of cs) p.src = packLongStrings(p.src, ctexts, p.file);
  const mainScan = mainParts.map(p => scan(p.src));
  const chunkScan = cs.map(p => scan(p.src));
  const union = (list, key) => { const s = new Set(); for (const x of list) for (const n of x[key]) s.add(n); return s; };
  const chunkDeclared = union(chunkScan, 'declared'), chunkGlobals = union(chunkScan, 'globals'), chunkAssigned = union(chunkScan, 'assigned'), acts = union(chunkScan, 'acts');
  const mainDeclared = union(mainScan, 'declared'), mainGlobals = union(mainScan, 'globals'), mainAssigned = union(mainScan, 'assigned');
  for (const n of ['GW', 'R', 'VERSION']) mainDeclared.add(n); // workcenter.browser.js 머리에서 선언한다
  const inTemplate = n => new RegExp(`(?<![\\w$.])${n}(?![\\w$])`).test(template);
  const exports = [...chunkDeclared].filter(n => mainGlobals.has(n) || inTemplate(n)).sort();
  const needs = [...chunkGlobals].filter(n => mainDeclared.has(n) && !chunkDeclared.has(n) && n !== 'wcPackedText').sort();
  const changing = needs.filter(n => mainAssigned.has(n));
  if (changing.length) throw new Error(`정책 묶음이 쓰는 본 번들 이름 ${changing.join(', ')} 의 값이 바뀝니다. LIVE_NAMES(scripts/lib/policy-chunk.mjs)에 읽는 방법을 정하세요`);
  const writes = needs.filter(n => chunkAssigned.has(n));
  if (writes.length) throw new Error(`정책 묶음이 본 번들 이름 ${writes.join(', ')} 에 값을 씁니다(묶음 안에서는 불가)`);
  const residual = [...chunkGlobals].filter(n => !needs.includes(n) && !chunkDeclared.has(n) && n !== 'wcPackedText').sort(); // 브라우저 기본 이름이어야 한다(시험이 목록을 지킨다)
  const prologue = `'use strict';\nconst {${[...needs.filter(n => !(model && n === 'R')), ...(usesKey ? ['__polKey'] : [])].join(', ')}} = B;\n` + (model ? 'const __R0 = B.R;\n' : '') + (ctexts.length > 1 ? `const wcPackedText = (${packCss(ctexts.join('\0'))}).split("\\x00");\n` : '') + modelCode;
  const src = `window.BWYFGW_POLCH = function (B) {\n${prologue}${cs.map(p => p.src).join('\n')}\nreturn {${exports.join(', ')}};\n};\n`;
  const stub = {file: 'core/policy-lazy.generated.js', src: stubSource({exports, acts, needs, usesKey})};
  return {mainParts: [...mainParts.slice(0, at), stub, ...mainParts.slice(at)], chunk: {src, exports, acts: [...acts].sort(), needs, residual}};
}
