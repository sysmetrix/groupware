// GW 비서 · 구글 캘린더 읽기 도우미 (확장 프로그램 서비스 워커)
// 하는 일: 그룹웨어 화면의 GW 비서가 "이 날짜들의 구글 일정을 읽어 달라"고 하면, 보이지 않는 탭에서 구글 캘린더 일 보기를 열어
//         일정 문장만 읽어 돌려준다. 저장·고치기·지우기는 사용자가 그 단추를 눌렀을 때 그 일정 한 건만 한다(gcal-add, gcal-edit). 구글 로그인 정보·쿠키는 읽지 않는다.
// 안전: 그룹웨어(gw.bwyf.or.kr) 화면에서 온 요청만 받고, 날짜는 형식·범위·개수를 확인한다. 한 번에 한 작업만 한다.
'use strict';

const GW_ORIGIN = 'https://gw.bwyf.or.kr';
const CAL_HOST = 'calendar.google.com';
const AI_BASE = 'https://generativelanguage.googleapis.com/v1beta';
const AI_PATH_RE = /^(?:models\?pageSize=\d{1,3}|models\/[A-Za-z0-9._-]{1,80}:(?:generateContent|streamGenerateContent\?alt=sse))$/;
const AI_KEY_RE = /^(AIza|AQ\.)[A-Za-z0-9_.-]{16,300}$/;
// Claude(Anthropic): 키는 sk-ant-로 시작하고, 대화 한 곳(messages)만 부른다. 나눠 받기(스트리밍)는 쓰지 않는다.
const CLAUDE_BASE = 'https://api.anthropic.com/v1';
const CLAUDE_PATH_RE = /^claude\/messages$/;
const CLAUDE_KEY_RE = /^sk-ant-[A-Za-z0-9_-]{20,300}$/;
// OpenAI(ChatGPT): 키는 sk-(sk-ant- 제외)로 시작하고, 대화 한 곳(chat/completions)만 부른다. 나눠 받기(스트리밍)는 쓰지 않는다.
const OPENAI_BASE = 'https://api.openai.com/v1';
const OPENAI_PATH_RE = /^openai\/chat\/completions$/;
const OPENAI_KEY_RE = /^sk-(?!ant-)[A-Za-z0-9_-]{20,300}$/;
const anyKey = k => AI_KEY_RE.test(k) || CLAUDE_KEY_RE.test(k) || OPENAI_KEY_RE.test(k);
const providerOfKey = k => CLAUDE_KEY_RE.test(k) ? 'claude' : AI_KEY_RE.test(k) ? 'gemini' : OPENAI_KEY_RE.test(k) ? 'openai' : '';
const providerOfPath = p => CLAUDE_PATH_RE.test(p) ? 'claude' : OPENAI_PATH_RE.test(p) ? 'openai' : AI_PATH_RE.test(p) ? 'gemini' : '';
const PROVIDERS = ['gemini', 'openai', 'claude'];
const AI_KEY_STORE = 'aiKeyCfg';
const scrubKey = s => String(s || '').replace(/\b(?:AIza|AQ\.)[A-Za-z0-9_.-]{10,}/g, '[REDACTED]').replace(/sk-ant-[A-Za-z0-9_-]{6,}/g, '[REDACTED]').replace(/\bsk-[A-Za-z0-9_-]{6,}/g, '[REDACTED]');
const MAX_DATES = 60;
const WORKERS = 4;
const SESSION_TABS_KEY = 'gcalWorkerTabs';
const GOOGLE_MAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

let busy = false;
let tabTrackQ = Promise.resolve();
const sleep = ms => new Promise(r => setTimeout(r, ms));
const sessStore = () => (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.session) || null;
const localStore = () => (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) || null;

// 계정별 키: owner(그룹웨어 사용자 번호)가 오면 'aiKeyCfg:<owner>'에 따로 둔다. owner가 없는 옛 호출은 예전 공용 칸(aiKeyCfg)을 그대로 쓴다.
// owner가 있는데 공용 칸에 옛 키만 있으면 그 키를 쓰지 않는다(다른 사람의 키일 수 있다). 사용자가 "내 키로 가져오기"를 눌러야 옮긴다.
const OWNER_RE = /^[0-9A-Za-z_-]{1,40}$/;
const cleanOwner = o => (typeof o === 'string' && OWNER_RE.test(o) && o !== 'default') ? o : '';
const aiSlot = owner => owner ? AI_KEY_STORE + ':' + owner : AI_KEY_STORE;
async function aiRead(st, name) {
  try { const v = st && (await st.get(name))[name]; return v && v.key ? v : null; } catch (e) { return null; }
}
// 여러 회사 키(v1.79.0): 기본 AI는 예전 칸(aiKeyCfg:<owner>)에 그대로 두고, 다른 회사 키는 'aiKeyCfg:<owner>#openai'처럼 회사별 칸에 둔다.
// 옛 화면은 기본 칸만 보므로 그대로 동작한다.
const extraSlot = (owner, p) => aiSlot(owner) + '#' + p;
async function aiLoadCfg(owner = '', slotName = '') {
  const ss = sessStore(), ls = localStore(), name = slotName || aiSlot(owner);
  const s = await aiRead(ss, name); if (s) return {key: s.key, model: s.model || '', sessionOnly: true};
  const l = await aiRead(ls, name); if (l) return {key: l.key, model: l.model || '', sessionOnly: false};
  return {key: '', model: '', sessionOnly: false};
}
async function aiHasLegacy() {
  return !!((await aiRead(sessStore(), AI_KEY_STORE)) || (await aiRead(localStore(), AI_KEY_STORE)));
}
async function aiSaveCfg(cfg, owner = '', slotName = '') {
  const ss = sessStore(), ls = localStore(), name = slotName || aiSlot(owner);
  const clean = {key: cfg.key, model: String(cfg.model || '').slice(0, 80), sessionOnly: !!cfg.sessionOnly};
  if (clean.sessionOnly) {
    if (!ss) throw new Error('no-session-storage');
    await ss.set({[name]: clean});
    if (ls) { try { await ls.remove(name); } catch (e) { /* ignore */ } }
  } else {
    if (!ls) throw new Error('no-local-storage');
    await ls.set({[name]: clean});
    if (ss) { try { await ss.remove(name); } catch (e) { /* ignore */ } }
  }
}
async function aiClearCfg(owner = '', slotName = '') {
  const ss = sessStore(), ls = localStore(), name = slotName || aiSlot(owner);
  if (ss) { try { await ss.remove(name); } catch (e) { /* ignore */ } }
  if (ls) { try { await ls.remove(name); } catch (e) { /* ignore */ } }
}
// 그 회사의 키: 기본 칸이 그 회사면 기본 칸, 아니면 회사별 칸.
async function aiKeyFor(owner, provider) {
  const p = await aiLoadCfg(owner);
  if (p.key && providerOfKey(p.key) === provider) return p;
  return aiLoadCfg(owner, extraSlot(owner, provider));
}
// 연결 상태(키 원문 없이): {primary, providers: {gemini:{hasKey, model, sessionOnly, primary}, ...}}
async function aiProviders(owner) {
  const p = await aiLoadCfg(owner), primary = p.key ? providerOfKey(p.key) : '', out = {};
  for (const id of PROVIDERS) {
    const c = id === primary ? p : await aiLoadCfg(owner, extraSlot(owner, id));
    out[id] = {hasKey: !!c.key && providerOfKey(c.key) === id, model: c.model || '', sessionOnly: !!c.sessionOnly, primary: id === primary};
  }
  return {primary, providers: out};
}
// 옛 공용 키를 이 계정의 칸으로 옮긴다(이 계정에 이미 키가 있으면 옮기지 않는다).
async function aiClaimLegacy(owner) {
  if (!owner || (await aiLoadCfg(owner)).key) return false;
  const c = await aiLoadCfg('');
  if (!c.key) return false;
  await aiSaveCfg(c, owner);
  await aiClearCfg('');
  return true;
}
function trackTab(id, add) {
  const st = sessStore();
  if (!st || typeof id !== 'number') return Promise.resolve();
  tabTrackQ = tabTrackQ.then(async () => {
    try {
      const cur = (await st.get(SESSION_TABS_KEY))[SESSION_TABS_KEY];
      const set = new Set(Array.isArray(cur) ? cur : []);
      if (add) set.add(id); else set.delete(id);
      await st.set({[SESSION_TABS_KEY]: [...set]});
    } catch (e) { /* ignore */ }
  });
  return tabTrackQ;
}
async function cleanupOrphanTabs(force = false) {
  const st = sessStore();
  if (!st || (!force && busy)) return;
  await tabTrackQ;
  try {
    const cur = (await st.get(SESSION_TABS_KEY))[SESSION_TABS_KEY];
    if (!Array.isArray(cur) || !cur.length) return;
    await st.set({[SESSION_TABS_KEY]: []});
    for (const id of cur) { try { await chrome.tabs.remove(id); } catch (e) { /* 이미 닫힘 */ } }
  } catch (e) { /* ignore */ }
}
if (typeof chrome !== 'undefined' && chrome.runtime) {
  if (chrome.runtime.onStartup) chrome.runtime.onStartup.addListener(() => { cleanupOrphanTabs(); });
  // 확장을 설치·새로고침·업데이트하면 이미 열린 그룹웨어 탭의 옛 다리(bridge.js)는 확장과 연결이 끊긴다.
// 새 다리를 넣어 F5 없이도 AI 연결과 구글 대조가 다시 되게 한다. 다리는 메시지 중계만 하며 화면을 바꾸지 않는다.
async function reinjectBridge() {
  let list = [];
  try { list = await chrome.tabs.query({url: GW_ORIGIN + '/*'}); } catch (e) { return 0; }
  let n = 0;
  for (const t of list) {
    if (!t || typeof t.id !== 'number' || t.discarded) continue;
    try { await chrome.scripting.executeScript({target: {tabId: t.id}, files: ['bridge.js']}); n++; } catch (e) { /* 로딩 중·권한 없음 등은 건너뛴다 */ }
  }
  return n;
}
if (chrome.runtime.onInstalled) chrome.runtime.onInstalled.addListener(() => { cleanupOrphanTabs(); reinjectBridge(); });
}

function validDate(s) {
  if (typeof s !== 'string' || !/^\d{8}$/.test(s)) return false;
  const y = +s.slice(0, 4), m = +s.slice(4, 6), d = +s.slice(6, 8);
  if (y < 2020 || y > 2035) return false;
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}
const dayUrl = s => `https://${CAL_HOST}/calendar/u/0/r/day/${s.slice(0, 4)}/${+s.slice(4, 6)}/${+s.slice(6, 8)}?pli=1`;

// 구글 탭 안에서 실행된다(자기 완결 함수여야 한다).
function readDay() {
  const els = [...document.querySelectorAll('[data-eventid]')];
  const texts = [...new Set(els.map(e => e.innerText.replace(/\s+/g, ' ').trim()))].filter(Boolean);
  // 지금 로그인된 구글 계정: 화면 위쪽 계정 버튼의 안내 글자나 data-email에서 이메일만 뽑는다(일정 칸 안의 글자는 보지 않는다). 못 찾으면 빈 글자.
  const mail = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
  let account = '';
  for (const e of document.querySelectorAll('[data-email], a[aria-label], button[aria-label]')) {
    if (e.closest('[role="main"]')) continue;
    const lab = e.getAttribute('aria-label') || '', de = e.getAttribute('data-email') || '';
    if (!de && !(/accounts\.google\.com/.test(e.getAttribute('href') || '') || /^(Google|구글)/.test(lab))) continue;
    const m = (de + ' ' + lab).match(mail);
    if (m) { account = m[0].toLowerCase(); break; }
  }
  return {texts, host: location.host, href: location.href, title: document.title, main: !!document.querySelector('[role="main"]'), account};
}

// 구글 탭은 보이지 않을 때 "로드 완료" 신호가 늦거나 오지 않는다. 신호를 기다리지 않고 주소만 바꾼 뒤, 화면이 정말 그 날짜의 일 보기인지 직접 확인하며 읽는다.
async function readOne(tabId, ymd, careful) {
  const want = new RegExp('/day/' + ymd.slice(0, 4) + '/' + +ymd.slice(4, 6) + '/' + +ymd.slice(6, 8) + '(?:[/?#]|$)');
  try { await chrome.tabs.update(tabId, {url: dayUrl(ymd)}); } catch (e) { return {error: 'timeout', why: 'nav:' + String(e && e.message || e).slice(0, 80)}; }
  // 구글은 오늘을 열면 주소에서 날짜를 뗀다(/r/day). 그때는 화면 제목("Google Calendar - 2026년 12월 22일 (화요일), 오늘")의 날짜가 맞을 때만 받아들인다.
  // 이 PC의 시계로 '오늘'을 판단하면 자정을 넘길 때 앞서 읽던 어제 화면을 오늘 것으로 잘못 받을 수 있다.
  const titleIs = t => { const m = /(\d{4})년 (\d{1,2})월 (\d{1,2})일/.exec(t || ''); return !!m && m[1] + m[2].padStart(2, '0') + m[3].padStart(2, '0') === ymd; };
  const t0 = Date.now();
  let last = '', stable = 0, why = 'no-render', acctAt = 0;
  while (Date.now() - t0 < (careful ? 40000 : 30000)) {
    await sleep(400);
    let r;
    try { const out = await Promise.race([chrome.scripting.executeScript({target: {tabId}, func: readDay}), sleep(8000).then(() => { throw new Error('script-hang'); })]); r = out && out[0] && out[0].result; } catch (e) { why = 'script:' + String(e && e.message || e).slice(0, 80); continue; }
    if (!r) continue;
    if (r.host !== CAL_HOST) return {error: 'login'};
    let path = '';
    try { path = new URL(r.href).pathname; } catch (e) { /* ignore */ }
    if (!want.test(path) && !(/\/r\/day\/?$/.test(path) && titleIs(r.title))) { why = 'old-page'; last = ''; stable = 0; continue; }
    why = r.texts.length ? 'unstable' : (r.main ? 'empty-day-wait' : 'no-main');
    const key = JSON.stringify(r.texts);
    stable = key === last ? stable + 1 : 0;
    last = key;
    const el = Date.now() - t0;
    // 위쪽 계정 단추가 아직 없으면 화면이 덜 그려진 것이다. 이때의 '일정 0건'을 믿으면 있는 일정을 없다고 하게 되므로 받지 않고, 끝내 안 보이면 읽지 못한 날로 둔다(천천히 다시 읽는다).
    if (!r.account) { why = 'no-account'; if (r.main && el >= (careful ? 30000 : 15000)) return {error: 'timeout', why}; continue; }
    if (!acctAt) acctAt = Date.now(); // 계정 단추가 일정보다 먼저 그려질 수 있어, 빈 날은 단추가 보인 뒤에도 잠시 더 비어 있을 때만 받는다
    if (r.texts.length && stable >= (careful ? 10 : 6) && el >= (careful ? 6000 : 3500)) return {texts: r.texts, account: r.account || ''};
    if (!r.texts.length && r.main && el >= (careful ? 14000 : 9000) && Date.now() - acctAt >= (careful ? 5000 : 3000)) return {texts: [], account: r.account || ''};
  }
  return {error: 'timeout', why};
}

async function readDays(dates, careful, onProgress, aborted, want = '') {
  const days = {}, why = {}, queue = dates.slice(), accounts = new Set();
  let done = 0, loginError = false, mismatch = '', accountUnknown = false, noAcct = 0;
  const tabs = [];
  const worker = async () => {
    let tab;
    try { tab = await chrome.tabs.create({url: 'about:blank', active: false}); tabs.push(tab.id); await trackTab(tab.id, true); } catch (e) { return; }
    // 처음 네 날에서 모두 계정 단추를 못 찾으면 더 읽어도 같으므로 멈춘다(계정을 확인하지 못했다는 안내가 빨리 나온다).
    while (queue.length && !aborted() && !loginError && !mismatch && !(noAcct >= WORKERS && !accounts.size)) {
      const ymd = queue.shift();
      const r = await readOne(tab.id, ymd, careful);
      if (r.error === 'login') loginError = true;
      // 설정한 구글 계정과 다른 계정이 열려 있으면 이 날짜의 결과는 버리고 읽기를 멈춘다(다른 사람 일정을 내 일정으로 대조하지 않기 위해).
      if (r.account) { accounts.add(r.account); if (want && r.account !== want) { mismatch = r.account; break; } }
      if (Array.isArray(r.texts) && !r.account) accountUnknown = true;
      days[ymd] = r.texts || null; // null = 읽지 못함(대조 화면에서 "미확인"으로 남는다)
      if (r.why) why[ymd] = r.why;
      if (r.why === 'no-account') noAcct++;
      done++;
      onProgress(done, dates.length);
    }
  };
  try { await Promise.all(Array.from({length: Math.min(careful ? 2 : WORKERS, dates.length)}, worker)); }
  finally { for (const id of tabs) { try { await chrome.tabs.remove(id); } catch (e) { /* 이미 닫힘 */ } await trackTab(id, false); } }
  return {days, why, loginError, accounts: [...accounts], mismatch, accountUnknown};
}

// 내 구글 캘린더 목록(설정 화면의 "내 캘린더"·"다른 캘린더")에서 이름·ID·색만 읽는다. 구글 탭 안에서 실행되는 자기 완결 함수다.
// 줄 항목의 data-calendarid는 캘린더 ID를 base64(URL 안전)로 감싼 값이다. 목록에서 숨긴 캘린더는 눈 모양 아이콘(visibility_off)으로 알아본다.
function readCalList() {
  const mail = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
  let account = '';
  for (const e of document.querySelectorAll('[data-email], a[aria-label], button[aria-label]')) {
    if (e.closest('[role="main"]')) continue;
    const lab = e.getAttribute('aria-label') || '', de = e.getAttribute('data-email') || '';
    if (!de && !(/accounts\.google\.com/.test(e.getAttribute('href') || '') || /^(Google|구글)/.test(lab))) continue;
    const m = (de + ' ' + lab).match(mail);
    if (m) { account = m[0].toLowerCase(); break; }
  }
  const hex = c => { const m = String(c || '').match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/); return m ? '#' + [m[1], m[2], m[3]].map(n => (+n).toString(16).padStart(2, '0')).join('') : ''; };
  const cals = [];
  for (const t of document.querySelectorAll('[role="treeitem"][data-calendarid]')) {
    const b = String(t.getAttribute('data-calendarid') || '').replace(/-/g, '+').replace(/_/g, '/');
    let id = '';
    try { id = atob(b + '==='.slice((b.length + 3) % 4)); } catch (e) { continue; }
    const sw = t.querySelector('div[style*="background-color"]');
    const ic = t.querySelector('i');
    cals.push({id, name: String(t.getAttribute('aria-label') || '').trim(), color: sw ? hex(getComputedStyle(sw).backgroundColor) : '', hidden: !!(ic && /visibility_off/.test(ic.textContent || ''))});
  }
  return {cals, account, host: location.host, href: location.href};
}
const CAL_ID_RE = /^[A-Za-z0-9._#+-]+@[A-Za-z0-9._-]+$/;
async function listCalendars(want) {
  let tab;
  try { tab = await chrome.tabs.create({url: `https://${CAL_HOST}/calendar/u/0/r/settings`, active: false}); await trackTab(tab.id, true); } catch (e) { return {ok: false, error: 'failed'}; }
  try {
    const t0 = Date.now();
    let last = '', stable = 0;
    while (Date.now() - t0 < 30000) {
      await sleep(500);
      let r;
      try { const out = await Promise.race([chrome.scripting.executeScript({target: {tabId: tab.id}, func: readCalList}), sleep(8000).then(() => { throw new Error('script-hang'); })]); r = out && out[0] && out[0].result; } catch (e) { continue; }
      if (!r) continue;
      if (r.host !== CAL_HOST) return {ok: false, error: 'login'};
      const cals = [], seen = new Set();
      for (const c of r.cals) {
        if (!CAL_ID_RE.test(c.id) || c.id.length > 200 || seen.has(c.id)) continue;
        seen.add(c.id);
        cals.push({id: c.id, name: c.name.slice(0, 60), color: /^#[0-9a-f]{6}$/.test(c.color) ? c.color : '', hidden: !!c.hidden});
      }
      const key = JSON.stringify(cals);
      stable = cals.length && key === last ? stable + 1 : 0;
      last = key;
      if (cals.length && stable >= 3) {
        // 설정한 구글 계정과 다른 계정이 열려 있으면 그 계정의 캘린더를 내 것으로 담지 않도록 멈춘다.
        if (want && r.account && r.account !== want) return {ok: false, error: 'account', account: r.account, want};
        return {ok: true, calendars: cals.slice(0, 60), account: r.account || '', accountVerified: !!r.account && (!want || r.account === want)};
      }
    }
    return {ok: false, error: 'timeout'};
  } finally { try { await chrome.tabs.remove(tab.id); } catch (e) { /* 이미 닫힘 */ } await trackTab(tab.id, false); }
}
// v1.218 한 달 보기 읽기: 그룹웨어 화면이 띄운 구글 퍼가기 창(같은 탭 안의 iframe)에서 일정 문장만 읽는다. 새 탭을 열지 않는다.
// 창은 이름(window.name)으로 찾고, 이름이 다른 창과 구글이 아닌 창에서는 아무것도 읽지 않고 null을 돌려준다. 구글 창 안에서 실행되는 자기 완결 함수다.
// net: 구글이 일정을 받아 온 캘린더 수(주소에서 캘린더 구분만 센다). 모든 캘린더의 답이 온 뒤의 화면만 다 읽은 것으로 본다.
function readMonthFrame(name) {
  if (location.host !== 'calendar.google.com' || window.name !== name || !/^\/calendar\/(?:u\/\d+\/)?embed$/.test(location.pathname)) return null;
  const cells = [...document.querySelectorAll('[role="gridcell"]')], body = document.body ? document.body.innerText : '';
  const heads = cells.map(c => { const h = c.querySelector('h2'); return h ? h.textContent.trim().slice(0, 60) : ''; });
  const items = [...document.querySelectorAll('[data-eventchip][data-eventid]')].map(e => {
    const t = [...e.querySelectorAll('span')].map(s => (s.children.length ? '' : s.textContent.trim())).find(x => /, 캘린더: /.test(x)) || e.innerText;
    return {t: String(t).slice(0, 600), e: String(e.getAttribute('data-eventid') || '').slice(0, 620), d: cells.indexOf(e.closest('[role="gridcell"]'))};
  });
  const more = [...document.querySelectorAll('[role="gridcell"] [role="button"], [role="gridcell"] button')].filter(b => /^추가 일정|더보기$/.test((b.getAttribute('aria-label') || '') + b.textContent.trim())).length;
  const net = new Set(performance.getEntriesByType('resource').map(r => (r.name.match(/\/calendar\/v3\/calendars\/([^/?]+)\/events/) || [])[1]).filter(Boolean)).size;
  const head = document.querySelector('header, [role="banner"]'), ym = ((head && head.innerText) || '').match(/(\d{4})년 (\d{1,2})월/);
  return {ym: ym ? ym[1] + ym[2].padStart(2, '0') : '', heads, items, more, net, denied: /볼 수 있는 권한이 없기 때문/.test(body), signin: /accounts\.google\.com/.test(location.href)};
}
const FRAME_NAME_RE = /^bwyfgw-[a-z0-9]{8,40}$/;
async function readMonth(tabId, name, cals, aborted) {
  const t0 = Date.now();
  let target = {tabId, allFrames: true}, last = '', since = 0, seen = null;
  while (Date.now() - t0 < 25000 && !aborted()) {
    await sleep(250);
    let hit;
    try { hit = (await chrome.scripting.executeScript({target, func: readMonthFrame, args: [name]}) || []).find(x => x && x.result); } catch (e) { target = {tabId, allFrames: true}; continue; }
    if (!hit) { target = {tabId, allFrames: true}; continue; }
    if (typeof hit.frameId === 'number') target = {tabId, frameIds: [hit.frameId]};
    const r = hit.result, key = JSON.stringify([r.ym, r.heads, r.items.length, r.net, r.more, r.denied]);
    if (key !== last) { last = key; since = Date.now(); }
    if (!r.heads.length) continue;
    seen = r;
    const still = Date.now() - since, all = r.net >= cals;
    // 모든 캘린더의 답이 왔으면 0.7초, 아직이면 6초 동안 변화가 없을 때 받는다(그때는 덜 읽었을 수 있다고 알린다).
    if (all ? still >= 700 : still >= 6000) return {ok: true, ym: r.ym || '', heads: r.heads.slice(0, 42), items: r.items.slice(0, 1500), more: r.more, denied: r.denied, settled: all};
  }
  return aborted() ? {ok: false, error: 'aborted'} : {ok: false, error: seen && seen.denied ? 'denied' : seen ? 'slow' : 'no-frame'};
}
let monthReads = 0; // 읽는 중인 한 달 일정 수. 읽는 동안에는 스스로 새로고침하지 않는다(reloadIfDiskNewer)
function handleCalMonthPort(port) {
  let gone = false;
  port.onDisconnect.addListener(() => { gone = true; });
  port.onMessage.addListener(async msg => {
    const tabId = port.sender && port.sender.tab && port.sender.tab.id, name = msg && msg.name, cals = Math.max(1, Math.min(12, Math.floor(Number(msg && msg.cals)) || 1));
    let r = {ok: false, error: 'bad-request'};
    if (typeof tabId === 'number' && typeof name === 'string' && FRAME_NAME_RE.test(name)) { 
      let limit; monthReads++;
      // 구글 창이 답하지 않아도 30초면 끝낸다(화면은 32초까지 기다린다). 끝나지 않는 읽기가 자기 새로고침을 계속 막지 않게 한다.
      try { r = await Promise.race([readMonth(tabId, name, cals, () => gone), new Promise(res => { limit = setTimeout(() => res({ok: false, error: 'slow'}), 30000); })]); } catch (e) { r = {ok: false, error: 'failed'}; } finally { clearTimeout(limit); monthReads--; }
    }
    if (!gone) { try { port.postMessage(Object.assign({type: 'result'}, r)); } catch (e) { /* ignore */ } }
  });
}
// v1.281 구글 일정 저장: 그룹웨어 화면의 새 일정 창에서 사용자가 [저장]을 눌렀을 때만, 보이지 않는 탭에서 구글 작성 화면을 채워 열고 저장까지 한다.
// 안전: 값은 형식·길이를 확인하고 주소는 여기서 직접 만든다(참석자·반복은 받지 않는다). 로그인 계정과 제목·날짜·시각·캘린더가 화면에 그대로 들어간 것을
//       두 번 확인한 뒤 [저장]을 한 번만 누른다. 구글이 저장했다고 답해야 성공이고, 누른 뒤 답을 못 받으면 '모름(unsure)'으로 돌려준다(다시 누르지 않는다).
const ADD_FORM_MS = 40000, ADD_SAVE_MS = 25000, ADD_ALL_MS = 95000, ADD_ACCOUNTS = 4; // 화면은 150초까지 기다린다
function addJob(m) {
  const text = (v, n) => (typeof v === 'string' && v.length <= n ? v.replace(/\r\n?/g, '\n').replace(/[\x00-\x09\x0b-\x1f\x7f]/g, ' ').trim() : null);
  if (!m || typeof m !== 'object') return null;
  const title = text(m.title, 200), details = text(m.details || '', 3000), place = text(m.location || '', 300);
  const cal = typeof m.cal === 'string' && m.cal.length <= 200 && CAL_ID_RE.test(m.cal) ? m.cal.toLowerCase() : '', want = typeof m.want === 'string' && m.want.length <= 200 && GOOGLE_MAIL_RE.test(m.want.trim()) ? m.want.trim().toLowerCase() : '';
  const d = /^(\d{8})(?:T([01]\d|2[0-3])([0-5]\d)00)?\/(\d{8})(?:T([01]\d|2[0-3])([0-5]\d)00)?$/.exec(typeof m.dates === 'string' ? m.dates : '');
  if (!title || title.includes('\n') || details === null || place === null || !cal || !want || !d || !validDate(d[1]) || !validDate(d[4]) || !d[2] !== !d[5]) return null;
  const allDay = !d[2], from = allDay ? '' : d[2] + ':' + d[3], to = allDay ? '' : d[5] + ':' + d[6];
  if (d[4] + to <= d[1] + from) return null;
  // 종일 일정의 주소는 끝나는 날의 다음 날을 적고, 작성 화면은 끝나는 날을 보인다.
  const e = new Date(Date.UTC(+d[4].slice(0, 4), +d[4].slice(4, 6) - 1, +d[4].slice(6) - (allDay ? 1 : 0))).toISOString().slice(0, 10).replace(/-/g, '');
  // 구글은 설명을 서식(HTML)으로 읽으므로 꺾쇠를 글자로 바꿔 넣는다(그대로 넣으면 <…>가 지워진다).
  const q = 'hl=ko&text=' + encodeURIComponent(title) + '&dates=' + d[0] + '&ctz=Asia%2FSeoul&src=' + encodeURIComponent(cal) + (details ? '&details=' + encodeURIComponent(details.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')) : '') + (place ? '&location=' + encodeURIComponent(place) : '');
  return {page: 'eventedit', q, want, form: {op: 'add', title, start: d[1], end: e, from, to, allDay, cal, want}};
}
// v1.285 있는 일정 한 건 읽기·고치기·지우기: 사용자가 그 일정의 [수정]·[저장]·[삭제]를 눌렀을 때만 한다. 고치기는 바뀐 것만 주소에 실어 구글 수정 화면을 열고,
// 나머지 칸이 비서 화면이 알던 값과 같을 때만 저장한다(그사이 구글에서 바뀌었으면 멈춘다). 참석자가 있는 일정은 메일이 나갈 수 있어 손대지 않는다.
const EDIT_EID_RE = /^[A-Za-z0-9_-]{8,600}={0,2}$/;
function editJob(m) {
  const text = (v, n) => (typeof v === 'string' && v.length <= n ? v.replace(/\r\n?/g, '\n').replace(/[\x00-\x09\x0b-\x1f\x7f]/g, ' ').trim() : null), enc = encodeURIComponent;
  if (!m || typeof m !== 'object' || !['read', 'edit', 'delete'].includes(m.op) || typeof m.eid !== 'string' || !EDIT_EID_RE.test(m.eid)) return null;
  const want = typeof m.want === 'string' && m.want.length <= 200 && GOOGLE_MAIL_RE.test(m.want.trim()) ? m.want.trim().toLowerCase() : '';
  if (!want) return null;
  const job = {page: 'eventedit/' + m.eid, q: 'hl=ko', want, form: {op: m.op, eid: m.eid.replace(/=+$/, ''), want, one: m.one === true}};
  if (m.op === 'read') return job;
  const f = m.form && typeof m.form === 'object' ? m.form : {}, title = text(f.title, 1000), hm = v => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v), allDay = f.allDay === true;
  if (!title || title.includes('\n') || !validDate(f.start) || !validDate(f.end) || f.end < f.start || (!allDay && (!hm(f.from) || !hm(f.to) || (m.op !== 'delete' && f.end === f.start && f.to < f.from)))) return null; // 자정에 끝나는 일정은 달력이 끝을 같은 날 00:00으로 적기도 한다
  Object.assign(job.form, {title, start: f.start, end: f.end, from: allDay ? '' : f.from, to: allDay ? '' : f.to, allDay});
  if (m.op === 'delete') return job;
  const cal = typeof f.cal === 'string' && f.cal.length <= 200 && CAL_ID_RE.test(f.cal) ? f.cal.toLowerCase() : '', ch = Array.isArray(m.changed) ? m.changed : [];
  if (!cal || !ch.length || !ch.every(k => ['title', 'dates', 'cal', 'place', 'memo'].includes(k))) return null;
  job.form.cal = cal;
  if (ch.includes('title')) job.q += '&text=' + enc(title);
  if (ch.includes('dates')) { const next = new Date(Date.UTC(+f.end.slice(0, 4), +f.end.slice(4, 6) - 1, +f.end.slice(6) + 1)).toISOString().slice(0, 10).replace(/-/g, ''), at = (d, h) => d + 'T' + h.replace(':', '') + '00'; job.q += '&ctz=Asia%2FSeoul&dates=' + (allDay ? f.start + '/' + next : at(f.start, f.from) + '/' + at(f.end, f.to)); }
  if (ch.includes('cal')) job.q += '&src=' + enc(cal);
  // 빈 장소는 주소로 지워지지 않아 화면에서 칸을 비운다(addStep).
  if (ch.includes('place')) { const p = text(f.place, 300); if (p === null) return null; job.form.place = p; if (p) job.q += '&location=' + enc(p); }
  if (ch.includes('memo')) { const t = text(f.memo, 3000); if (t === null) return null; job.form.memo = t; job.q += '&details=' + enc(t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')); }
  return job;
}
// 구글 작성 화면 안에서 실행된다(자기 완결 함수). press가 참이고 모든 칸이 맞을 때만 [저장]을 누른다. 확인과 누르기가 한 번에 일어나 그 사이에 값이 바뀌지 않는다.
function addStep(f, press) {
  const g = globalThis, norm = s => String(s || '').normalize('NFC').replace(/\s+/g, ' ').trim(), at = id => document.getElementById(id);
  const mail = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
  let account = '';
  for (const e of document.querySelectorAll('[data-email], a[aria-label], button[aria-label]')) {
    if (e.closest('[role="main"]')) continue;
    const lab = e.getAttribute('aria-label') || '', de = e.getAttribute('data-email') || '';
    if (!de && !/accounts\.google\.com/.test(e.getAttribute('href') || '') && !/^(Google|구글) 계정/.test(lab)) continue;
    const m = (de + ' ' + lab).match(mail);
    if (m) { account = m[0].toLowerCase(); break; }
  }
  const out = {host: location.host, path: location.pathname, account, form: false, bad: [], pressed: !!g.__bwyfgwPressed, saved: false};
  const liveText = () => [...document.querySelectorAll('[role="alert"], [role="status"], [aria-live]')].map(e => norm(e.textContent)).filter(Boolean).join(' | ');
  if (out.pressed) {
    // 누른 뒤의 물음창: 반복 일정이면 '이 일정'(한 건)만 고른다. 모르는 물음(참석자에게 메일 보내기 등)은 취소하고 알린다.
    const dlg = [...document.querySelectorAll('[role="dialog"][aria-modal="true"]')].find(e => e.getClientRects().length), ask = dlg ? norm(dlg.innerText).slice(0, 80) : '';
    if (dlg && ask !== g.__bwyfgwAsk) {
      const act = k => dlg.querySelector('[data-mdc-dialog-action="' + k + '"]'), one = f.one && /^반복 일정 (수정|삭제)/.test(ask) && [...dlg.querySelectorAll('label')].find(l => norm(l.innerText) === '이 일정'), radio = one && one.querySelector('input[type="radio"]');
      if (radio && !radio.checked) radio.click();
      g.__bwyfgwAsk = ask;
      if (radio && radio.checked && act('ok')) act('ok').click();
      else { if (act('cancel')) act('cancel').click(); g.__bwyfgwNo = true; }
    }
    if (g.__bwyfgwNo) { out.asked = true; return out; }
    const live = liveText(), fresh = live.replace(g.__bwyfgwLive || '', '');
    out.saved = f.op === 'delete' ? /일정이 삭제되었습니다|일정이 삭제됨|일정을 삭제했습니다/.test(fresh) : f.op === 'edit' ? /일정이 [^|]{0,60}(저장|변경)되었습니다|일정이 저장됨|일정을 저장했습니다/.test(fresh) : /일정이 저장되었습니다|일정이 저장됨|일정을 저장했습니다/.test(live);
    out.refused = !out.saved && live !== g.__bwyfgwLive && /저장할 수 없|저장하지 못|삭제할 수 없|삭제하지 못|권한이 없|문제가 발생|오류가 발생/.test(fresh);
    return out;
  }
  const btn = at('xSaveBu'), t = at('xTiIn');
  if (f.eid && !t && /일정을 찾을 수 없/.test(liveText())) { out.gone = true; return out; }
  if (!btn || !t || (f.eid ? !location.pathname.replace(/=+$/, '').endsWith('/eventedit/' + f.eid) : !/\/eventedit$/.test(location.pathname))) return out;
  out.form = true;
  const day = id => { const m = /(\d{4})\D+(\d{1,2})\D+(\d{1,2})/.exec((at(id) || {}).value || ''); return m ? m[1] + m[2].padStart(2, '0') + m[3].padStart(2, '0') : ''; };
  const hm = id => { const v = norm((at(id) || {}).value), m = /(\d{1,2}):(\d{2})/.exec(v); return m ? String(/오후|PM/i.test(v) ? +m[1] % 12 + 12 : /오전|AM/i.test(v) ? +m[1] % 12 : +m[1]).padStart(2, '0') + ':' + m[2] : ''; };
  const need = (name, ok) => { if (!ok) out.bad.push(name); };
  const all = [...document.querySelectorAll('input[type="checkbox"]')].find(e => e.getAttribute('aria-label') === '종일');
  need('account', account === f.want);
  const placeEl = document.querySelector('input[aria-label="위치 추가"], input[aria-label="위치"]'), memoEl = document.querySelector('[contenteditable="true"][aria-label="설명"]'), memo = () => String((memoEl && memoEl.innerText) || '').replace(/\u00a0/g, ' ').trim();
  if (f.eid) {
    out.ready = !!memoEl && !!placeEl; // 메모 칸이 늦게 그려진 것을 빈 메모로 읽지 않는다
    if (f.op !== 'read') need('ready', out.ready);
    need('guests', !document.querySelector('#xGstLst [role="treeitem"][data-email]'));
    need('zone', ![...document.querySelectorAll('button, [role="button"], [role="combobox"]')].some(e => { const z = /\(GMT([+-]\d{2}:\d{2})\)/.exec(e.textContent || ''); return z && z[1] !== '+09:00' && e.getClientRects().length; })); // 다른 시간대로 적힌 일정은 시각을 잘못 옮길 수 있다
  }
  if (f.op !== 'read') {
    need('title', f.op === 'delete' ? (norm(t.value) || '제목 없음').replace(/[^\p{L}\p{N}]/gu, '') === norm(f.title).replace(/[^\p{L}\p{N}]/gu, '') : norm(t.value) === norm(f.title));
    need('allDay', !!all && all.checked === f.allDay);
    need('start', day('xStDaIn') === f.start);
    if (!f.allDay) need('from', hm('xStTiIn') === f.from);
    if (f.op !== 'delete') { need('end', day('xEnDaIn') === f.end); if (!f.allDay) need('to', hm('xEnTiIn') === f.to); } // 달력에서 읽은 끝은 자정·길이 0에서 표기가 달라 지울 때는 보지 않는다
  }
  // 고른 캘린더: 목록에서 선택된 항목의 값은 캘린더 ID를 base64로 감싼 것이다. 캘린더가 하나뿐이라 목록이 없으면 내 기본 캘린더일 때만 맞다고 본다.
  // 쓸 권한이 없는 캘린더를 넘기면 구글은 내 캘린더 목록 대신 그 캘린더 하나만 보인다. 목록에 내 기본 캘린더가 없으면 저장하지 않는다.
  const calIds = on => [...document.querySelectorAll('[role="option"]' + (on ? '[aria-selected="true"]' : '') + '[data-value]')].map(e => { try { const b = e.getAttribute('data-value').replace(/-/g, '+').replace(/_/g, '/'); return atob(b + '==='.slice((b.length + 3) % 4)).toLowerCase(); } catch (x) { return ''; } }).filter(x => /^[^\s@]+@[^\s@]+$/.test(x));
  const ids = calIds(true);
  if (f.op === 'read' || f.op === 'delete') need('calendar', !ids.length || (ids.length === 1 && (ids[0] === account || calIds(false).includes(account))));
  else need('calendar', ids.length ? ids.length === 1 && ids[0] === f.cal && (f.cal === account || calIds(false).includes(account)) : f.cal === account);
  if (f.op === 'read') {
    // 서식이나 이름 붙은 링크가 있는 메모는 글자로 다시 저장하면 서식이 사라지므로 표시해 둔다. 주소가 그대로 링크가 된 것은 서식으로 보지 않는다.
    const rich = !!memoEl && [...memoEl.querySelectorAll('*')].some(e => !/^(BR|DIV|P|SPAN|WBR)$/.test(e.tagName) && !(e.tagName === 'A' && String(e.getAttribute('href') || '').replace(/\/$/, '').endsWith(norm(e.textContent).replace(/\/$/, ''))));
    const allDay = !!all && all.checked;
    out.data = {title: norm(t.value), start: day('xStDaIn'), end: day('xEnDaIn'), from: allDay ? '' : hm('xStTiIn'), to: allDay ? '' : hm('xEnTiIn'), allDay, place: norm(placeEl && placeEl.value).slice(0, 2000), memo: memo().slice(0, 9000), rich, cal: ids[0] || account};
    return out;
  }
  if (f.op === 'edit') {
    if (f.place === '' && placeEl && placeEl.value) { placeEl.focus(); placeEl.value = ''; for (const n of ['input', 'change']) placeEl.dispatchEvent(new Event(n, {bubbles: true})); placeEl.blur(); out.bad.push('place'); }
    else if (f.place !== undefined) need('place', !!placeEl && norm(placeEl.value) === norm(f.place));
    if (f.memo !== undefined) need('memo', !!memoEl && norm(memo()) === norm(f.memo));
  }
  const hit = f.op === 'delete' ? [...document.querySelectorAll('[role="menuitem"]')].filter(e => norm(e.textContent).replace(/^delete/, '') === '삭제') : [btn];
  need('button', hit.length === 1 && !hit[0].disabled && hit[0].getAttribute('aria-disabled') !== 'true');
  if (press && !out.bad.length) { g.__bwyfgwPressed = true; g.__bwyfgwLive = liveText(); out.pressed = true; hit[0].click(); }
  return out;
}
async function addEvent(job, step, aborted) {
  let tab;
  const url = n => 'https://' + CAL_HOST + '/calendar/u/' + n + '/r/' + job.page + '?' + job.q, op = job.form.op;
  // 있는 일정은 참석자·메모가 늦게 그려질 수 있어 더 오래 지켜본 뒤 누른다.
  const sure = (good, okAt) => (job.form.eid ? good >= 3 && Date.now() - okAt > 1500 : good >= 1);
  const run = async press => { const o = await Promise.race([chrome.scripting.executeScript({target: {tabId: tab.id}, func: addStep, args: [job.form, press]}), sleep(8000).then(() => { throw new Error('script-hang'); })]); return o && o[0] && o[0].result; };
  try { tab = await chrome.tabs.create({url: url(0), active: false}); await trackTab(tab.id, true); } catch (e) { return {ok: false, error: 'failed'}; }
  try {
    const begin = Date.now();
    let seen = '', n = 0, t0 = begin, told = false, good = 0, same = 0, goneN = 0, okAt = 0, last = null, first = '', pressed = false;
    step('open');
    while (!pressed) {
      if (aborted()) return {ok: false, error: 'aborted'};
      if (Date.now() - t0 > ADD_FORM_MS || Date.now() - begin > ADD_ALL_MS) return {ok: false, error: !last ? 'timeout' : !last.account ? 'account-unknown' : last.form ? 'form' : 'timeout', bad: last ? last.bad : []};
      await sleep(300);
      let r;
      const press = op !== 'read' && sure(good, okAt);
      if (press && !told) { told = true; step('save'); } // 누르기 전에 알린다. 이 뒤에 연결이 끊기면 화면은 '모름'으로 다룬다
      try { r = await run(press); } catch (e) { if (press) { pressed = true; break; } continue; } // 누르는 차례에 답이 끊기면 눌렸을 수 있으므로 다시 누르지 않는다
      if (!r) continue;
      if (r.pressed) { pressed = true; break; }
      if (r.host !== CAL_HOST) return n ? {ok: false, error: 'account', account: first, want: job.want} : {ok: false, error: 'login'};
      last = r;
      // 구글에 여러 계정으로 로그인했으면 설정한 계정의 자리(u/0~u/3)를 찾는다. 같은 계정이 다시 나오면 더 없는 것이다.
      if (r.account && r.account !== job.want && r.path.includes('/u/' + n + '/')) {
        if (n && r.account === first || n + 1 >= ADD_ACCOUNTS) return {ok: false, error: 'account', account: first || r.account, want: job.want};
        first = first || r.account; n++; good = 0; okAt = 0; goneN = 0; t0 = Date.now(); last = null;
        try { await chrome.tabs.update(tab.id, {url: url(n)}); } catch (e) { return {ok: false, error: 'failed'}; }
        continue;
      }
      if (n && !r.path.includes('/u/' + n + '/') && r.account === first && Date.now() - t0 > 6000) return {ok: false, error: 'account', account: first, want: job.want};
      if (r.gone) { if (r.account === job.want && ++goneN > 2) return {ok: false, error: 'gone'}; continue; }
      if (!r.form || (n && !r.path.includes('/u/' + n + '/'))) continue;
      okAt = okAt || Date.now();
      if (op === 'read' && r.data) { // 같은 내용이 0.9초 이어질 때 받는다(참석자·메모가 늦게 그려질 수 있다)
        const k = JSON.stringify([r.data, r.bad]); same = k === seen ? same + 1 : 0; seen = k;
        if (same >= 3 && (r.ready ? !r.bad.length || Date.now() - okAt > 2500 : r.bad.length && Date.now() - okAt > 2500)) return {ok: true, data: r.data, bad: r.bad};
        if (Date.now() - okAt > 12000) return {ok: false, error: 'timeout'};
        continue;
      }
      if (r.bad.some(x => x === 'guests' || x === 'zone')) return {ok: false, error: r.bad.includes('guests') ? 'guests' : 'zone'};
      good = r.bad.length ? 0 : good + 1;
      if (good === 1) step('check');
      if (r.bad.length && Date.now() - okAt > (r.bad.join() === 'calendar' ? 5000 : 12000)) return {ok: false, error: r.bad.includes('account') ? 'account-unknown' : r.bad.includes('calendar') ? 'calendar' : 'form', bad: r.bad};
    }
    const s0 = Date.now();
    while (Date.now() - s0 < ADD_SAVE_MS) { await sleep(250); try { const r = await run(false); if (r && r.pressed && r.saved) return {ok: true}; if (r && r.pressed && r.asked) return {ok: false, error: 'asked'}; if (r && r.pressed && r.refused) return {ok: false, error: 'refused'}; } catch (e) { /* 화면이 바뀌는 중 */ } }
    return {ok: false, error: 'unsure'};
  } finally { try { await chrome.tabs.remove(tab.id); } catch (e) { /* 이미 닫힘 */ } await trackTab(tab.id, false); }
}
function handleCalAddPort(port, toJob = addJob) {
  let gone = false, used = false;
  port.onDisconnect.addListener(() => { gone = true; });
  const send = m => { if (!gone) { try { port.postMessage(m); } catch (e) { /* ignore */ } } };
  port.onMessage.addListener(async msg => {
    if (used) return; // 연결 하나에 저장 한 번
    used = true;
    const job = toJob(msg);
    if (!job) { send({type: 'result', ok: false, error: 'bad-request'}); return; }
    if (busy) { send({type: 'result', ok: false, error: 'busy'}); return; }
    busy = true;
    try { await cleanupOrphanTabs(true); send(Object.assign({type: 'result'}, await addEvent(job, s => send({type: 'progress', step: s}), () => gone))); }
    catch (e) { send({type: 'result', ok: false, error: 'failed'}); }
    finally { busy = false; }
  });
}
async function handleCalListPort(port) {
  let gone = false;
  port.onDisconnect.addListener(() => { gone = true; });
  const send = m => { if (!gone) { try { port.postMessage(m); } catch (e) { /* ignore */ } } };
  port.onMessage.addListener(async msg => {
    if (busy) { send({type: 'result', ok: false, error: 'busy'}); return; }
    busy = true;
    try {
      await cleanupOrphanTabs(true);
      const want = msg && typeof msg.want === 'string' && msg.want.length <= 200 && GOOGLE_MAIL_RE.test(msg.want.trim()) ? msg.want.trim().toLowerCase() : '';
      send(Object.assign({type: 'result'}, await listCalendars(want)));
    } catch (e) {
      send({type: 'result', ok: false, error: 'failed'});
    } finally { busy = false; }
  });
}

// v1.150 홈 '관련 뉴스' 읽기: 그룹웨어 화면은 다른 사이트(Google 뉴스)를 직접 읽을 수 없어 무료 중계 사이트(allorigins·rss2json)에 기대 왔는데,
// 두 곳이 모두 막혀(하루 한도·응답 없음) 뉴스가 계속 안 받아졌다. 확장은 호스트 권한으로 직접 받을 수 있다.
// 안전: 검색어(글자 1~120자)만 받아 Google 뉴스 RSS 검색 주소를 여기서 직접 만들고, 다른 주소는 받지 않는다. 쿠키·로그인 정보를 보내지 않고(credentials omit) 읽기만 한다.
const NEWS_MAX_BYTES = 800000;
const newsUrl = q => 'https://news.google.com/rss/search?q=' + encodeURIComponent(q) + '&hl=ko&gl=KR&ceid=KR:ko';
async function newsRead(query) {
  const q = typeof query === 'string' ? query.replace(/\s+/g, ' ').trim() : '';
  if (!q || q.length > 120) return {ok: false, error: 'bad-query'};
  const ctl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ctl ? setTimeout(() => ctl.abort(), 15000) : 0;
  try {
    const r = await fetch(newsUrl(q), {credentials: 'omit', redirect: 'follow', signal: ctl ? ctl.signal : undefined});
    if (!r.ok) return {ok: false, error: 'http-' + r.status};
    const text = await r.text();
    return {ok: true, text: text.length > NEWS_MAX_BYTES ? text.slice(0, NEWS_MAX_BYTES) : text};
  } catch (e) { return {ok: false, error: e && e.name === 'AbortError' ? 'timeout' : 'failed'}; }
  finally { if (timer) clearTimeout(timer); }
}
function handleNewsPort(port) {
  let gone = false;
  port.onDisconnect.addListener(() => { gone = true; });
  port.onMessage.addListener(async msg => {
    const res = await newsRead(msg && msg.query);
    if (!gone) { try { port.postMessage(Object.assign({type: 'result'}, res)); } catch (e) { /* ignore */ } }
  });
}

// v1.171 온통청년 청년정책 읽기: 온통청년 API 는 그룹웨어 화면에서 직접 부르면 CORS 로 막혀(403) 확장이 대신 받는다. 이 API 는 목록 거르기(plcyNm·zipCd 등)를 받지 않고
// 한 번에 최대 1000건씩 전체 약 4000건을 주므로, 확장이 넉 장(최대 6쪽)을 받아 '부천시 거주자가 신청할 수 있는 것'(zipCd 에 부천 코드)만 필요한 칸만 남겨 돌려준다.
// 안전: 인증키 모양(영문·숫자·-)만 받고 주소는 여기서 고정으로 만든다. 읽기(GET)만, 쿠키 없이(credentials omit). 키는 응답·오류 글에 넣지 않는다.
const YOUTH_KEY_RE = /^[0-9A-Za-z-]{20,64}$/;
const YOUTH_BASE = 'https://www.youthcenter.go.kr/go/ythip/getPlcy';
const YOUTH_PAGE = 1000, YOUTH_MAX_PAGES = 6, YOUTH_MAX_CHARS = 6000000;
const YOUTH_BUCHEON = /4119[0246]/;
const yClip = (v, n) => String(v === null || v === undefined ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n);
function youthSlim(r) {
  return {id: yClip(r.plcyNo, 30), name: yClip(r.plcyNm, 100), kw: yClip(r.plcyKywdNm, 80), sum: yClip(r.plcyExplnCn, 160), cat: yClip(r.lclsfNm, 20), cat2: yClip(r.mclsfNm, 20),
    org: yClip(r.sprvsnInstCdNm, 50), op: yClip(r.operInstCdNm, 50), grp: yClip(r.pvsnInstGroupCd, 10), apl: yClip(r.aplyYmd, 40), seApl: yClip(r.aplyPrdSeCd, 10),
    minAge: yClip(r.sprtTrgtMinAge, 4), maxAge: yClip(r.sprtTrgtMaxAge, 4), mod: yClip(r.lastMdfcnDt, 10), reg: yClip(r.frstRegDt, 10)};
}
async function youthRead(key, test) {
  if (typeof key !== 'string' || !YOUTH_KEY_RE.test(key)) return {ok: false, error: 'bad-key'};
  const size = test ? 1 : YOUTH_PAGE, rows = [];
  let total = 0;
  for (let page = 1; page <= (test ? 1 : YOUTH_MAX_PAGES); page++) {
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctl ? setTimeout(() => ctl.abort(), 25000) : 0;
    try {
      const r = await fetch(YOUTH_BASE + '?apiKeyNm=' + key + '&pageNum=' + page + '&pageSize=' + size + '&rtnType=json', {credentials: 'omit', redirect: 'follow', signal: ctl ? ctl.signal : undefined});
      if (!r.ok) return {ok: false, error: 'http-' + r.status};
      const text = await r.text();
      if (text.length > YOUTH_MAX_CHARS) return {ok: false, error: 'too-big'};
      let j; try { j = JSON.parse(text); } catch (e) { return {ok: false, error: 'bad-json'}; }
      if (!j || Number(j.resultCode) !== 200 || !j.result || !Array.isArray(j.result.youthPolicyList)) return {ok: false, error: 'api-' + yClip(j && j.resultCode, 6)};
      total = Number(j.result.pagging && j.result.pagging.totCount) || total;
      const list = j.result.youthPolicyList;
      for (const x of list) if (x && YOUTH_BUCHEON.test(String(x.zipCd || ''))) rows.push(youthSlim(x));
      if (test || list.length < size) break;
    } catch (e) { return {ok: false, error: e && e.name === 'AbortError' ? 'timeout' : 'failed'}; }
    finally { if (timer) clearTimeout(timer); }
  }
  return {ok: true, total, rows};
}
function handleYouthPort(port) {
  let gone = false;
  port.onDisconnect.addListener(() => { gone = true; });
  port.onMessage.addListener(async msg => {
    const res = await youthRead(msg && msg.key, !!(msg && msg.test));
    if (!gone) { try { port.postMessage(Object.assign({type: 'result'}, res)); } catch (e) { /* ignore */ } }
  });
}

// v1.212 정부 부처 보도자료(정책브리핑)도 같은 길로 읽는다: 낱말로 최근 30일을 찾아 제목·요지·부처·날짜만 돌려준다.
// v1.202 정책 동향 공개 자료 읽기: 국민참여입법센터의 부처 입법예고 목록과 부천시의회 의안 목록은 그룹웨어 화면에서 직접 읽을 수 없어(CORS 없음) 확장이 대신 읽는다. 보조금통합포털의 접수 중 공모 목록도 같다.
// 안전: 자료 이름(mnotice·press·council·grant·city·citydoc)과 낱말(한글·영문·숫자·가운뎃점·띄어쓰기 20자)·대수·연도(숫자)만 받고 주소와 본문은 여기서 만든다. 조회만 하고(공모 목록은 사이트가 POST 조회만 받는다), 쿠키 없이, 다른 주소로 넘기면 거부하고 크기·시간을 제한한다.
// 표에서 필요한 칸만 돌려준다. 의회 표의 발의자·대표발의·공동발의(개인 이름) 칸과 공모 목록의 담당자·연락처 칸은 돌려주지 않는다. 줄을 하나라도 못 읽으면 0건이 아니라 bad-shape 로 알린다.
const PS_WORD_RE = /^[가-힣A-Za-z0-9· ]{1,20}$/, PS_TERM_RE = /^[1-9]\d?$/;
const PS_NOTICE = 'https://opinion.lawmaking.go.kr/gcom/ogLmPp', PS_COUNCIL = 'https://council.bucheon.go.kr/assembly/bill/bill.do', PS_GRANT = 'https://www.bojo.go.kr/da/retrieveTaskReqstList.do', PS_PRESS = 'https://www.korea.kr/briefing/pressReleaseList.do', PS_CITY = 'https://www.bucheon.go.kr/site/program/gosi/', PS_CITY_MENU = 'menuid=148002003001';
const PS_PAGES = 3, PS_PRESS_PAGES = 6, PS_PRESS_DAYS = 30, PS_MAX_CHARS = 5000000, PS_MS = 25000;
const PS_ENT = {amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', middot: '·', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”'};
// 주석을 한 번만 훑어 지운다(닫히지 않은 '<!--'가 많아도 느려지지 않게 정규식을 쓰지 않는다)
const psNoCmt = s => { let out = '', i = 0; for (;;) { const a = s.indexOf('<!--', i), z = a < 0 ? -1 : s.indexOf('-->', a + 4); if (z < 0) return out + s.slice(i); out += s.slice(i, a) + ' '; i = z + 3; } };
const psText = (h, n) => yClip(psNoCmt(String(h || '')).replace(/<[^<>]*>/g, ' ').replace(/&(?:#(\d{1,6})|#x([0-9a-f]{1,5})|([a-z]+));/gi, (m, d, x, w) => (d || x ? String.fromCodePoint(Math.min(0x10ffff, d ? +d : parseInt(x, 16))) : PS_ENT[w.toLowerCase()] || m)), n);
const psDates = s => [...String(s).matchAll(/(\d{4})\.\s*(\d{1,2})\.\s*(\d{1,2})/g)].map(m => m[1] + m[2].padStart(2, '0') + m[3].padStart(2, '0'));
const psTds = tr => [...tr.matchAll(/<td\b([^>]*)>([\s\S]*?)<\/td>/g)];
const psTrs = body => psNoCmt(body).split(/<tr\b[^<>]*>/).slice(1); // 의회 표는 줄을 닫지 않아 여는 태그로 나눈다
const psBody = html => { const m = String(html).match(/<tbody\b[^>]*>([\s\S]*?)<\/tbody>/); return m ? m[1] : null; };
const PS_BAD = {ok: false, error: 'bad-shape'};
// 부처 입법예고 목록 한 쪽 → {ok, total, rows:[{id, name, org, kind, from, due}]}
function psNoticeParse(html) {
  const body = psBody(html), tot = String(html).match(/전체\s*<span>\s*([\d,]+)\s*<\/span>\s*건/), total = tot ? Number(tot[1].replace(/,/g, '')) : -1;
  if (body === null || !/법령 제명/.test(html)) return PS_BAD;
  if (/class="nullData"/.test(body)) return {ok: true, total: Math.max(0, total), rows: []};
  const rows = [];
  for (const tr of psTrs(body)) {
    const td = psTds(tr), cell = k => { const c = td.find(x => x[1].includes('data-th="' + k)); return c ? c[2] : ''; };
    const a = cell('법령 제명').match(/<a\b[^>]*href="\/gcom\/ogLmPp\/(\d{1,12})[^"]*"[^>]*>([\s\S]*?)<\/a>/), who = psText(cell('소관부처'), 80).match(/^(.*?)\s*(?:\(([^()]*)\))?$/), d = psDates(psText(cell('입법의견 접수기간'), 80));
    const name = a ? psText(a[2], 200).replace(/\s*입법예고$/, '') : '';
    if (!name || !who || !who[1] || d.length !== 2) return PS_BAD;
    rows.push({id: a[1], name, org: who[1], kind: who[2] || '', from: d[0], due: d[1]});
  }
  return rows.length && total >= rows.length ? {ok: true, total, rows} : PS_BAD;
}
// 정책브리핑 보도자료 목록 한 쪽(20건, 최신순) → {ok, total, rows:[{id, name, sum, org, date}]}
function psPressParse(html) {
  const s = String(html), tot = s.match(/검색결과\s*총\s*<strong>\s*([\d,]+)\s*<\/strong>\s*건/), box = s.match(/<div class="list_type">\s*<ul>([\s\S]*?)<\/ul>/);
  if (!tot || !box) return PS_BAD;
  const total = Number(tot[1].replace(/,/g, '')), rows = [];
  if (/class="no_data"/.test(box[1])) return {ok: true, total, rows};
  for (const li of box[1].split(/<li\b[^>]*>/).slice(1)) {
    const id = li.match(/href="\/briefing\/pressReleaseView\.do\?newsId=(\d{1,12})/), name = li.match(/<strong>([\s\S]*?)<\/strong>/), lead = li.match(/<span class="lead">([\s\S]*?)<span class="source">/), src = li.match(/<span class="source">\s*<span>\s*(\d{4})-(\d\d)-(\d\d)\s*<\/span>\s*(?:<span>([\s\S]*?)<\/span>)?/);
    // 검색어 강조 태그는 낱말 가운데 들어가므로 빈칸으로 바꾸지 않고 없앤다(다른 태그는 psText 가 빈칸으로)
    const text = (h, n) => psText(String(h || '').replace(/<\/?span\b[^>]*>/g, ''), n);
    if (!id || !name || !src || !text(name[1], 200)) return PS_BAD;
    rows.push({id: id[1], name: text(name[1], 200), sum: text(lead && lead[1], 200), org: psText(src[4], 40), date: src[1] + src[2] + src[3]});
  }
  return rows.length && total >= rows.length ? {ok: true, total, rows} : PS_BAD;
}
async function psPressRead(word) {
  const day = k => new Date(Date.now() + 9 * 3600000 - k * 86400000).toISOString().slice(0, 10), base = PS_PRESS + '?srchWord=' + encodeURIComponent(word) + '&startDate=' + day(PS_PRESS_DAYS - 1) + '&endDate=' + day(0) + '&pageIndex=';
  const page = async n => { const r = await psFetch(base + n); return r.ok ? psPressParse(r.text) : r; };
  const first = await page(1);
  if (!first.ok) return first;
  if (first.total && !first.rows.length) return PS_BAD;
  const last = Math.min(PS_PRESS_PAGES, Math.ceil(first.total / (first.rows.length || 1))), rows = new Map(first.rows.map(r => [r.id, r]));
  const rest = await Promise.all(Array.from({length: Math.max(0, last - 1)}, (_, i) => page(i + 2))), bad = rest.find(x => !x.ok);
  if (bad) return bad;
  for (const p of rest) for (const r of p.rows) rows.set(r.id, r);
  return {ok: true, total: first.total, seen: last * first.rows.length >= first.total ? first.total : rows.size, rows: [...rows.values()]};
}
// 부천시의회 의안 표 → {ok, total, rows:[{th, no, kind, name, by, date, com, comR, plen, plenR}]}. 칸은 머리글 이름으로 찾는다.
const PS_BILL = {th: '대수', no: '의안번호', kind: '의안종류', name: '의안제목', by: '발의구분', date: '발의일', com: '소관위원회', comR: '소관위원회-처리결과', plen: '본회의-처리일', plenR: '본회의-처리결과'};
function psCouncilParse(html, th) {
  const head = [...String(html).matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/g)].map(m => psText(m[1], 40)), at = Object.entries(PS_BILL).map(([k, n]) => [k, head.indexOf(n)]), body = psBody(html);
  if (body === null || at.some(x => x[1] < 0)) return PS_BAD;
  const trs = psTrs(body), rows = [];
  if (trs.length === 1 && /조회된 목록이 없습니다/.test(trs[0])) return {ok: true, total: 0, rows};
  for (const tr of trs) {
    const td = psTds(tr), r = {};
    if (td.length !== head.length) return PS_BAD;
    for (const [k, i] of at) { const v = psText(td[i][2], k === 'name' ? 160 : 30); r[k] = k === 'date' || k === 'plen' ? psDates(v)[0] || '' : v === '-' || (v === '0' && k !== 'no') ? '' : v; }
    if (r.th !== th || !r.no || !r.name) return PS_BAD;
    rows.push(r);
  }
  return rows.some(r => r.date) ? {ok: true, total: rows.length, rows} : PS_BAD;
}
// 보조금통합포털 접수 중 공모(JSON) → {ok, total, rows:[{id, name, org, type, from, due, time, by, reg}]}
function psGrantParse(text) {
  let j; try { j = JSON.parse(text); } catch (e) { return {ok: false, error: 'bad-json'}; }
  const list = j && j.ntbdList;
  if (!Array.isArray(list)) return PS_BAD;
  const rows = list.map(r => ({id: yClip(r && r.nttId, 40), name: psText(r && r.sjCn, 160), org: psText(r && r.pssrpInsttNm, 60), type: psText(r && r.insttTyCodeNm, 30), from: psDates(r && r.rceptBeginDe)[0] || '', due: psDates(r && r.rceptEndDe)[0] || '', time: /^\d\d:\d\d$/.test(r && r.rceptEndTm) ? r.rceptEndTm : '', by: psText(r && r.pblancSeNm, 20), reg: /^\d{8}$/.test(r && r.registDt) ? r.registDt : ''}));
  if (rows.some((r, i) => !/^[0-9A-Za-z]+$/.test(r.id) || !r.name || !r.org || (list[i].rceptEndDe && !r.due))) return PS_BAD;
  return {ok: true, total: Math.max(rows.length, ...list.map(r => Number(r.totCnt) || 0)), rows};
}
// v1.279 부천시 누리집 고시·공고: 최근 700건 한 쪽을 읽어 게재 중이거나 최근 60일 안에 올라온 것만 돌려준다.
// 개인에게 하는 알림(공시송달·과태료·주민등록 직권조치·합격자 등)은 제목에 이름이 들어갈 수 있어 화면으로 넘기지 않는다.
const PS_CITY_ROWS = 700, PS_CITY_DAYS = 60, PS_CITY_CHARS = 1500000;
const PS_CITY_SKIP = /공시\s*송달|과태료|이행강제금|체납|압류|주민등록|직권|무단|방치|합격자|인적사항|기간제|근로자|채용|등록말소|폐업|청문|사망|무연고|분묘|수용재결|사용재결|명단/;
const PS_CITY_KEEP = /(?:운영|수탁|수행|추진|제공|참여|참가)\s*(?:기관|단체|기업|법인)\s*(?:공개\s*)?모집/; // '외국인근로자 지원사업 수행기관 모집'처럼 기관을 모집하는 공고는 남긴다
const psIso = s => [...String(s).matchAll(/(\d{4})-(\d\d)-(\d\d)/g)].map(m => m[1] + m[2] + m[3]);
const psKst = k => new Date(Date.now() + 9 * 3600000 - k * 86400000).toISOString().slice(0, 10).replace(/-/g, '');
// → {ok, total(돌려준 건수), rows:[{id, no, name, org, date, from, due}]}. due 는 신청 마감이 아니라 게재 종료일이다.
function psCityParse(html) {
  const s = String(html), at = s.indexOf('id="gosiForm"'), body = at < 0 ? null : psBody(s.slice(at));
  if (body === null) return PS_BAD;
  const rows = [], t8 = psKst(0), old = psKst(PS_CITY_DAYS), trs = psTrs(body);
  for (const tr of trs) {
    const td = psTds(tr).map(x => x[2]);
    if (td.length !== 7) return PS_BAD;
    const id = td[2].match(/ancmt_mgt_no=(\d{1,12})/), name = psText(td[2], 200), date = psIso(td[4])[0], term = psIso(td[5]);
    if (!id || !name || !date) return PS_BAD;
    if ((PS_CITY_SKIP.test(name) && !PS_CITY_KEEP.test(name)) || (date < old && !(term[1] >= t8))) continue; // 게재가 먼저 끝나도 신청은 받고 있을 수 있어 최근 것은 남긴다
    rows.push({id: id[1], no: psText(td[1], 60), name, org: psText(td[3], 40), date, from: term[0] || date, due: term[1] || ''});
  }
  return trs.length ? {ok: true, total: rows.length, rows} : PS_BAD;
}
// 공고 한 건의 본문(줄 나눔 유지, 4,000자). 전화번호·이메일은 가린다. 첨부파일은 받지 않는다.
function psCityDocParse(html, id) {
  const s = String(html), at = s.indexOf('id="gosiSiteForm"'), part = at < 0 ? '' : s.slice(at), a = part.indexOf('<div class="board-cons">'), z = part.indexOf('첨부파일</th>');
  if (a < 0 || z < a || !part.slice(0, a).includes('ancmt_mgt_no=' + id + '"')) return PS_BAD;
  const text = part.slice(a, z).replace(/<br\b[^>]*>|<\/(?:p|div|li|tr|h\d)>/gi, '\u0001').split('\u0001').map(x => psText(x, 600)).filter(Boolean).join('\n').slice(0, 4000)
    .replace(/(?<!\d)0\d{1,2}[\s.)\-–—]{0,3}\d{3,4}[\s.\-–—]{0,3}\d{4}(?!\d)/g, '(전화번호)').replace(/((?:☎|전화|문의|연락처)[^\d\n]{0,8})\d{3,4}[\s.\-–—]{1,2}\d{4}(?!\d)/g, '$1(전화번호)').replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '(이메일)');
  return {ok: true, total: 1, rows: [{id, text}]};
}
async function psFetch(url, body) {
  const ctl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ctl ? setTimeout(() => ctl.abort(), PS_MS) : 0;
  try {
    const r = await fetch(url, Object.assign({credentials: 'omit', redirect: 'error', signal: ctl ? ctl.signal : undefined}, body ? {method: 'POST', headers: {'Content-Type': 'application/x-www-form-urlencoded'}, body} : {}));
    if (!r.ok) return {ok: false, error: 'http-' + r.status};
    if (Number(r.headers && r.headers.get('content-length')) > PS_MAX_CHARS * 3) return {ok: false, error: 'too-big'};
    const text = await r.text();
    return text.length > PS_MAX_CHARS ? {ok: false, error: 'too-big'} : {ok: true, text};
  } catch (e) { return {ok: false, error: e && e.name === 'AbortError' ? 'timeout' : 'failed'}; }
  finally { if (timer) clearTimeout(timer); }
}
async function polSrcRead(msg) {
  const m = msg && typeof msg === 'object' ? msg : {};
  if (m.src === 'council') {
    const th = String(m.th ?? '');
    if (!PS_TERM_RE.test(th)) return {ok: false, error: 'bad-term'};
    const r = await psFetch(PS_COUNCIL + '?reform=download&sTh=' + th);
    return r.ok ? psCouncilParse(r.text, th) : r;
  }
  if (m.src === 'grant') {
    const y = String(m.year ?? '');
    if (!/^20\d\d$/.test(y)) return {ok: false, error: 'bad-year'};
    const r = await psFetch(PS_GRANT, 'curPage=1&perPage=100&searchBsnsYear=' + y + '&searchPssrpSttus=1&searchPssrp=&searchFilterYn=N&asstnSe=&sort=1&fileDownYn=N');
    return r.ok ? psGrantParse(r.text) : r;
  }
  if (m.src === 'city') {
    const r = await psFetch(PS_CITY + 'list?' + PS_CITY_MENU + '&pagesize=' + PS_CITY_ROWS);
    return !r.ok ? r : r.text.length > PS_CITY_CHARS ? {ok: false, error: 'too-big'} : psCityParse(r.text);
  }
  if (m.src === 'citydoc') {
    const id = String(m.id ?? '');
    if (!/^\d{1,12}$/.test(id)) return {ok: false, error: 'bad-id'};
    const r = await psFetch(PS_CITY + 'view?' + PS_CITY_MENU + '&ancmt_mgt_no=' + id);
    return !r.ok ? r : r.text.length > PS_CITY_CHARS ? {ok: false, error: 'too-big'} : psCityDocParse(r.text, id);
  }
  if (m.src !== 'mnotice' && m.src !== 'press') return {ok: false, error: 'bad-src'};
  const word = typeof m.word === 'string' ? m.word.trim() : '';
  if (!PS_WORD_RE.test(word)) return {ok: false, error: 'bad-word'};
  if (m.src === 'press') return psPressRead(word);
  const rows = new Map();
  let total = 0;
  for (let page = 1; page <= PS_PAGES; page++) {
    const r = await psFetch(PS_NOTICE + '?lsNm=' + encodeURIComponent(word) + '&pageIndex=' + page), p = r.ok ? psNoticeParse(r.text) : r;
    if (!p.ok) return p;
    if (page === 1) { total = p.total; if (total && !p.rows.length) return PS_BAD; }
    for (const x of p.rows) rows.set(x.id, x);
    if (!p.rows.length || rows.size >= total) break;
  }
  return {ok: true, total, rows: [...rows.values()]};
}
function handlePolSrcPort(port) {
  let gone = false;
  port.onDisconnect.addListener(() => { gone = true; });
  port.onMessage.addListener(async msg => {
    let res; try { res = await polSrcRead(msg); } catch (e) { res = {ok: false, error: 'failed'}; }
    if (!gone) { try { port.postMessage(Object.assign({type: 'result'}, res)); } catch (e) { /* ignore */ } }
  });
}

// v1.178 외부 데이터 연결(API 읽기·MCP 주소 목록): 설정 > 외부 연결에서 사용자가 등록한 공개 HTTPS 주소를 확장이 대신 읽어 준다.
// 안전: 읽기(GET)만, 쿠키 없이(credentials omit), 리디렉션 거부, 응답 크기·시간 제한. 인증 키는 이 확장 저장소에만 두고 화면에는 '저장됨'만 돌려주며,
// 응답·오류 글에 키가 들어 있으면 가린다. 접속 권한(호스트)은 확장 설정 창(agent-hub)에서 사용자가 직접 허용한 곳만 쓴다. MCP 는 목록 보관만 하고 도구를 실행하지 않는다.
const XC_MAX = 10, XC_FETCH_BYTES = 300000, XC_FETCH_MS = 15000;
const XC_NAME_RE = /^[A-Za-z0-9_.-]{1,40}$/, XC_HDR_RE = /^[A-Za-z0-9-]{1,40}$/, XC_HDR_OK = /^(authorization|x-api-key|api-key|apikey|x-[a-z0-9-]*(key|token|auth)[a-z0-9-]*)$/i;
const xcKey = owner => 'extConn:' + owner;
const xcClip = (v, n) => String(v === null || v === undefined ? '' : v).slice(0, n);
function xcCheckUrl(input) {
  if (typeof input !== 'string' || input.length > 300 || input !== input.trim() || /[\x00-\x20\x7f]/.test(input) || !/^https:\/\/[^/?#@]+(?:[/?#]|$)/i.test(input)) return null;
  let u; try { u = new URL(input); } catch (e) { return null; }
  const host = u.hostname.toLowerCase();
  if (u.protocol !== 'https:' || u.username || u.password || u.hash || u.search || input.includes('#') || input.includes('?') || host.startsWith('[') || /^(?:\d+\.)*\d+$/.test(host) ||
    host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.') || !host.includes('.') || host.endsWith('.local') || host.endsWith('.internal') || host === 'gw.bwyf.or.kr' || u.port !== '' ||
    /(^|\.)(nip\.io|sslip\.io|xip\.io|localtest\.me|lan|home\.arpa|corp|intranet|private|home)$/.test(host)) return null;
  return {url: u.href, host, perm: 'https://' + host + '/*'};
}
function xcClean(c, old) {
  if (!c || typeof c !== 'object') return {error: 'bad-input'};
  const kind = c.kind === 'mcp' ? 'mcp' : c.kind === 'api' ? 'api' : '';
  const name = xcClip(c.name, 30).trim(), chk = xcCheckUrl(typeof c.url === 'string' ? c.url.trim() : '');
  if (!kind || !name || !chk) return {error: 'bad-input'};
  const out = {id: old ? old.id : Math.random().toString(36).slice(2, 10), kind, name, url: chk.url, authIn: 'none', authName: '', key: '', params: [], askParams: []};
  if (kind === 'api') {
    out.authIn = c.authIn === 'query' ? 'query' : c.authIn === 'header' ? 'header' : 'none';
    if (out.authIn !== 'none') {
      out.authName = xcClip(c.authName, 40).trim();
      if (out.authIn === 'query' ? !XC_NAME_RE.test(out.authName) : (!XC_HDR_RE.test(out.authName) || !XC_HDR_OK.test(out.authName))) return {error: 'bad-auth'};
      const given = typeof c.key === 'string' ? c.key.trim() : '';
      if (c.keyClear === true) out.key = '';
      else if (given) { if (!/^[\x20-\x7e]{8,300}$/.test(given)) return {error: 'bad-key'}; out.key = given; }
      else out.key = old && old.authIn === out.authIn && old.authName === out.authName && old.url && xcCheckUrl(old.url) && xcCheckUrl(old.url).host === chk.host ? old.key : '';
      if (!out.key) return {error: 'need-key'};
    }
    const seen = new Set(out.authIn === 'query' ? [out.authName.toLowerCase()] : []);
    for (const p of Array.isArray(c.params) ? c.params.slice(0, 8) : []) {
      const k = xcClip(p && p.k, 40).trim(), v = xcClip(p && p.v, 120);
      if (!k) continue;
      if (!XC_NAME_RE.test(k) || /[\x00-\x1f\x7f]/.test(v) || seen.has(k.toLowerCase())) return {error: 'bad-params'};
      seen.add(k.toLowerCase()); out.params.push({k, v});
    }
    for (const k0 of Array.isArray(c.askParams) ? c.askParams.slice(0, 6) : []) {
      const k = xcClip(k0, 40).trim();
      if (!k) continue;
      if (!XC_NAME_RE.test(k) || seen.has(k.toLowerCase())) return {error: 'bad-params'};
      seen.add(k.toLowerCase()); out.askParams.push(k);
    }
  }
  return {conn: out, perm: chk.perm};
}
async function xcLoad(owner) { const ls = localStore(); if (!ls) return null; const r = await ls.get(xcKey(owner)); const v = r && r[xcKey(owner)]; return Array.isArray(v) ? v : []; }
async function xcHasPerm(url) {
  try { const chk = xcCheckUrl(url); if (!chk || !chrome.permissions || typeof chrome.permissions.contains !== 'function') return false; return !!(await chrome.permissions.contains({origins: [chk.perm]})); } catch (e) { return false; }
}
async function xcPub(c) {
  const chk = xcCheckUrl(c.url);
  return {id: c.id, kind: c.kind, name: c.name, url: c.url, host: chk ? chk.host : '', authIn: c.authIn, authName: c.authName, hasKey: !!c.key, params: c.params, askParams: c.askParams, perm: await xcHasPerm(c.url)};
}
function xcRedact(text, c) {
  let t = String(text);
  if (c && c.key) { const forms = new Set([c.key, encodeURIComponent(c.key)]); const sp = c.key.indexOf(' '); if (sp > 0 && c.key.length - sp - 1 >= 6) forms.add(c.key.slice(sp + 1)); try { forms.add(decodeURIComponent(c.key)); } catch (e) { /* ignore */ } for (const f of forms) if (f) t = t.split(f).join('●●●●'); }
  return t;
}
function xcBuild(c, values) {
  const q = [];
  for (const p of c.params) q.push(encodeURIComponent(p.k) + '=' + encodeURIComponent(p.v));
  for (const k of c.askParams) {
    const v = values && typeof values[k] === 'string' ? values[k].trim() : '';
    if (!v) continue;
    if (v.length > 200 || /[\x00-\x1f\x7f]/.test(v)) return null;
    q.push(encodeURIComponent(k) + '=' + encodeURIComponent(v));
  }
  const headers = {Accept: 'application/json, application/xml;q=0.9, text/*;q=0.8'};
  if (c.authIn === 'query') q.push(encodeURIComponent(c.authName) + '=' + (/%[0-9A-Fa-f]{2}/.test(c.key) && /^[A-Za-z0-9._~%+\/=-]+$/.test(c.key) ? c.key : encodeURIComponent(c.key)));
  if (c.authIn === 'header') headers[c.authName] = c.key;
  return {url: c.url + (q.length ? '?' + q.join('&') : ''), headers};
}
async function xcReadCapped(r) {
  const len = r.headers && typeof r.headers.get === 'function' ? r.headers.get('content-length') : null;
  if (len && /^\d+$/.test(len) && Number(len) > XC_FETCH_BYTES * 4) return {tooBig: true};
  if (r.body && typeof r.body.getReader === 'function') {
    const reader = r.body.getReader(), dec = new TextDecoder('utf-8'); let total = 0, text = '', cut = false;
    try { while (true) { const {done, value} = await reader.read(); if (done) break; total += value.byteLength; text += dec.decode(value, {stream: true}); if (total > XC_FETCH_BYTES) { cut = true; break; } } } finally { try { await reader.cancel(); } catch (e) { /* ignore */ } }
    return {text: text + dec.decode(), bytes: total, cut};
  }
  const t = await r.text();
  return {text: t.slice(0, XC_FETCH_BYTES), bytes: t.length, cut: t.length > XC_FETCH_BYTES};
}
async function xcFetch(c, values, maxText) {
  if (!(await xcHasPerm(c.url))) return {ok: false, error: 'no-permission'};
  const b = xcBuild(c, values);
  if (!b) return {ok: false, error: 'bad-param'};
  const ctl = typeof AbortController === 'function' ? new AbortController() : null, timer = ctl ? setTimeout(() => ctl.abort(), XC_FETCH_MS) : 0;
  try {
    const r = await fetch(b.url, {method: 'GET', headers: b.headers, credentials: 'omit', redirect: 'error', cache: 'no-store', referrerPolicy: 'no-referrer', signal: ctl ? ctl.signal : undefined});
    if (!r.ok) return {ok: false, error: 'http-' + r.status, status: r.status};
    const ctype = String((r.headers && typeof r.headers.get === 'function' && r.headers.get('content-type')) || '').toLowerCase();
    if (/html/.test(ctype) || (ctype && !/json|xml|text\/(plain|csv)|csv/.test(ctype))) return {ok: false, error: 'bad-type'};
    const body = await xcReadCapped(r);
    if (body.tooBig) return {ok: false, error: 'too-big'};
    const text = xcRedact(body.text, c), kind = /json/.test(ctype) ? 'json' : /xml/.test(ctype) ? 'xml' : 'text';
    return {ok: true, status: r.status, kind, bytes: body.bytes, text: text.slice(0, maxText), truncated: body.cut || text.length > maxText};
  } catch (e) { return {ok: false, error: e && e.name === 'AbortError' ? 'timeout' : 'failed'}; }
  finally { if (timer) clearTimeout(timer); }
}
async function xcOp(m) {
  const owner = cleanOwner(m.owner);
  if (!owner) return {ok: false, error: 'no-owner'};
  try {
    const list = await xcLoad(owner);
    if (!list) return {ok: false, error: 'no-storage'};
    const pubAll = async () => ({ok: true, list: await Promise.all(list.map(xcPub))});
    if (m.op === 'list') return pubAll();
    if (m.op === 'save') {
      const old = typeof m.conn === 'object' && m.conn && typeof m.conn.id === 'string' ? list.find(x => x.id === m.conn.id) : null;
      if (m.conn && m.conn.id && !old) return {ok: false, error: 'not-found'};
      const r = xcClean(m.conn, old);
      if (r.error) return {ok: false, error: r.error};
      if (list.some(x => x.id !== r.conn.id && x.name.toLowerCase() === r.conn.name.toLowerCase())) return {ok: false, error: 'dup-name'};
      if (!old && list.length >= XC_MAX) return {ok: false, error: 'too-many'};
      if (old) list[list.indexOf(old)] = r.conn; else list.push(r.conn);
      await localStore().set({[xcKey(owner)]: list});
      return Object.assign(await pubAll(), {savedId: r.conn.id});
    }
    const c = typeof m.id === 'string' ? list.find(x => x.id === m.id) : null;
    if (!c) return {ok: false, error: 'not-found'};
    if (m.op === 'remove') { await localStore().set({[xcKey(owner)]: list.filter(x => x !== c)}); list.splice(list.indexOf(c), 1); return pubAll(); }
    if (m.op === 'test') {
      if (c.kind !== 'api') return {ok: false, error: 'use-hub'};
      const r = await xcFetch(c, {}, 400);
      return r.ok ? {ok: true, status: r.status, kind: r.kind, bytes: r.bytes, preview: r.text} : r;
    }
    if (m.op === 'call') {
      if (c.kind !== 'api') return {ok: false, error: 'not-api'};
      return xcFetch(c, m.values && typeof m.values === 'object' ? m.values : {}, 20000);
    }
    if (m.op === 'openHub') {
      const chk = xcCheckUrl(c.url);
      if (!chk || !chrome.tabs || typeof chrome.tabs.create !== 'function' || !chrome.runtime || typeof chrome.runtime.getURL !== 'function') return {ok: false, error: 'no-tabs'};
      await chrome.tabs.create({url: chrome.runtime.getURL('agent-hub.html') + (c.kind === 'mcp' ? '#mcp=' + encodeURIComponent(c.url) : '#allow=' + encodeURIComponent(chk.host))});
      return {ok: true};
    }
    return {ok: false, error: 'bad-op'};
  } catch (e) { return {ok: false, error: 'failed'}; }
}
let xcChain = Promise.resolve();
function handleExtConnPort(port) {
  let gone = false;
  port.onDisconnect.addListener(() => { gone = true; });
  port.onMessage.addListener(async msg => {
    const m = msg && typeof msg === 'object' ? msg : {};
    const run = () => xcOp(m);
    const res = m.op === 'save' || m.op === 'remove' ? await (xcChain = xcChain.then(run, run)) : await run();
    if (!gone) { try { port.postMessage(Object.assign({type: 'result'}, res)); } catch (e) { /* ignore */ } }
  });
}

async function handleAiPort(port) {
  let gone = false;
  let activeCtl = null;
  port.onDisconnect.addListener(() => { gone = true; if (activeCtl) { try { activeCtl.abort(); } catch (e) { /* ignore */ } activeCtl = null; } });
  const send = m => { if (!gone) { try { port.postMessage(m); } catch (e) { /* ignore */ } } };
  port.onMessage.addListener(async msg => {
    const op = msg && typeof msg.op === 'string' ? msg.op : '';
    try {
      // owner를 보낸 호출(새 화면)은 그 계정의 칸만 본다. 보내지 않은 호출(옛 화면)은 예전 공용 칸을 그대로 쓴다.
      const ownerGiven = msg && msg.owner !== undefined && msg.owner !== null;
      const owner = ownerGiven ? cleanOwner(msg.owner) : '';
      if (ownerGiven && !owner && op !== 'status' && !(op === 'request' && typeof msg.key === 'string' && msg.key.trim())) { send({type: 'result', ok: false, error: 'no-owner'}); return; }
      if (op === 'status') {
        // 세션 전용 기본 키가 브라우저를 닫아 사라지고 다른 회사 키만 남았으면 그 키를 기본으로 올린다.
        if (owner && !(await aiLoadCfg(owner)).key) { for (const id of PROVIDERS) { const ex = await aiLoadCfg(owner, extraSlot(owner, id)); if (ex.key) { await aiSaveCfg(ex, owner); await aiClearCfg(owner, extraSlot(owner, id)); break; } } }
        const c = ownerGiven && !owner ? {key: '', model: '', sessionOnly: false} : await aiLoadCfg(owner);
        const out = {type: 'result', ok: true, hasKey: !!c.key, model: c.model, sessionOnly: c.sessionOnly};
        // 계정을 보내는 새 화면에만 회사별 연결 상태를 더한다(옛 화면은 예전 응답 모양 그대로).
        if (owner) Object.assign(out, {multi: true}, await aiProviders(owner));
        if (ownerGiven) { out.perOwner = true; out.legacy = !c.key && (await aiHasLegacy()); }
        send(out);
        return;
      }
      if (op === 'claimLegacy') {
        const ok = await aiClaimLegacy(owner);
        const c = await aiLoadCfg(owner);
        send({type: 'result', ok, hasKey: !!c.key, model: c.model, sessionOnly: c.sessionOnly, perOwner: true, legacy: await aiHasLegacy()});
        return;
      }
      if (op === 'dropLegacy') {
        await aiClearCfg('');
        send({type: 'result', ok: true, perOwner: true, legacy: false});
        return;
      }
      if (op === 'save') {
        const key = typeof msg.key === 'string' ? msg.key.trim() : '';
        if (!anyKey(key)) { send({type: 'result', ok: false, error: 'bad-key'}); return; }
        const model = typeof msg.model === 'string' ? msg.model.slice(0, 80) : '';
        const sessionOnly = msg.sessionOnly === true;
        const prov = providerOfKey(key), cur = await aiLoadCfg(owner), curProv = cur.key ? providerOfKey(cur.key) : '';
        if (msg.extra === true && curProv && curProv !== prov) {
          // 추가 연결: 기본 AI는 그대로 두고 이 회사 칸에만 넣는다.
          await aiSaveCfg({key, model, sessionOnly}, owner, extraSlot(owner, prov));
        } else {
          // 기본 AI로 저장. 다른 회사였던 이전 기본 키는 지우지 않고 그 회사 칸으로 옮긴다.
          if (curProv && curProv !== prov) await aiSaveCfg(cur, owner, extraSlot(owner, curProv));
          await aiSaveCfg({key, model, sessionOnly}, owner);
          await aiClearCfg(owner, extraSlot(owner, prov));
        }
        send(Object.assign({type: 'result', ok: true, hasKey: true, model, sessionOnly}, owner ? Object.assign({provider: prov}, await aiProviders(owner)) : {}));
        return;
      }
      if (op === 'setPrimary') {
        const prov = PROVIDERS.includes(msg.provider) ? msg.provider : '';
        const cur = await aiLoadCfg(owner), curProv = cur.key ? providerOfKey(cur.key) : '';
        if (!prov) { send({type: 'result', ok: false, error: 'bad-provider'}); return; }
        if (prov !== curProv) {
          const ex = await aiLoadCfg(owner, extraSlot(owner, prov));
          if (!ex.key) { send({type: 'result', ok: false, error: 'no-key'}); return; }
          if (curProv) await aiSaveCfg(cur, owner, extraSlot(owner, curProv));
          await aiSaveCfg(ex, owner);
          await aiClearCfg(owner, extraSlot(owner, prov));
        }
        const now = await aiLoadCfg(owner);
        send(Object.assign({type: 'result', ok: true, hasKey: !!now.key, model: now.model, sessionOnly: now.sessionOnly}, owner ? await aiProviders(owner) : {}));
        return;
      }
      if (op === 'setModel') {
        const prov = PROVIDERS.includes(msg.provider) ? msg.provider : '';
        const p = await aiLoadCfg(owner), onPrimary = !prov || (p.key && providerOfKey(p.key) === prov);
        const slot = onPrimary ? '' : extraSlot(owner, prov);
        const c = onPrimary ? p : await aiLoadCfg(owner, slot);
        if (!c.key) { send({type: 'result', ok: false, error: 'no-key'}); return; }
        const model = typeof msg.model === 'string' ? msg.model.slice(0, 80) : '';
        await aiSaveCfg({key: c.key, model, sessionOnly: c.sessionOnly}, owner, slot);
        send({type: 'result', ok: true, hasKey: true, model, sessionOnly: c.sessionOnly});
        return;
      }
      if (op === 'clear') {
        const prov = PROVIDERS.includes(msg.provider) ? msg.provider : '';
        const p = await aiLoadCfg(owner), pProv = p.key ? providerOfKey(p.key) : '';
        if (!prov) { await aiClearCfg(owner); for (const id of PROVIDERS) await aiClearCfg(owner, extraSlot(owner, id)); }
        else if (prov !== pProv) await aiClearCfg(owner, extraSlot(owner, prov));
        else {
          // 기본 AI를 지우면 남은 다른 회사 키 하나를 기본으로 올린다.
          await aiClearCfg(owner);
          for (const id of PROVIDERS) { const ex = await aiLoadCfg(owner, extraSlot(owner, id)); if (ex.key) { await aiSaveCfg(ex, owner); await aiClearCfg(owner, extraSlot(owner, id)); break; } }
        }
        const now = await aiLoadCfg(owner);
        send(Object.assign({type: 'result', ok: true, hasKey: !!now.key, model: now.model, sessionOnly: now.sessionOnly}, owner ? await aiProviders(owner) : {}));
        return;
      }
      if (op === 'request') {
        const path = typeof msg.path === 'string' ? msg.path : '';
        const prov = providerOfPath(path), claude = prov === 'claude', openai = prov === 'openai';
        if (!prov) { send({type: 'result', ok: false, status: 400, error: 'bad-path'}); return; }
        if ((claude || openai) && (msg.body === undefined || msg.body === null)) { send({type: 'result', ok: false, status: 400, error: 'bad-path'}); return; }
        let key = typeof msg.key === 'string' && msg.key.trim() ? msg.key.trim() : '';
        if (key && !anyKey(key)) { send({type: 'result', ok: false, status: 400, error: 'bad-key'}); return; }
        let someKey = !!key;
        if (!key) { const c = await aiKeyFor(owner, prov); key = c.key; someKey = !!key || !!(await aiLoadCfg(owner)).key; }
        if (!key && !someKey) { send({type: 'result', ok: false, status: 401, error: 'no-key'}); return; }
        // 키와 보낼 곳이 맞아야 한다(구글 키를 Anthropic·OpenAI에, Claude 키를 구글에 보내지 않는다).
        if (!key || providerOfKey(key) !== prov) { send({type: 'result', ok: false, status: 400, error: 'wrong-provider'}); return; }
        const ctl = typeof AbortController === 'function' ? new AbortController() : null;
        activeCtl = ctl;
        const tm = setTimeout(() => { if (ctl) ctl.abort(); }, msg.stream ? 25000 : 30000);
        try {
          const hasBody = msg.body !== undefined && msg.body !== null;
          const r = await fetch(claude ? `${CLAUDE_BASE}/messages` : openai ? `${OPENAI_BASE}/chat/completions` : `${AI_BASE}/${path}`, {
            method: hasBody ? 'POST' : 'GET',
            headers: Object.assign(claude ? {'x-api-key': key, 'anthropic-version': '2023-06-01'} : openai ? {'Authorization': 'Bearer ' + key} : {'x-goog-api-key': key}, hasBody ? {'Content-Type': 'application/json'} : {}),
            body: hasBody ? JSON.stringify(msg.body) : undefined,
            redirect: 'error',
            signal: ctl ? ctl.signal : undefined,
          });
          if (msg.stream && prov === 'gemini' && r.ok && r.body && typeof r.body.getReader === 'function') {
            const reader = r.body.getReader(), dec = new TextDecoder();
            let buf = '';
            while (!gone) {
              const {done, value} = await reader.read();
              if (done || gone) break;
              buf += dec.decode(value, {stream: true});
              const lines = buf.split('\n'); buf = lines.pop() || '';
              for (const ln of lines) {
                if (!ln.startsWith('data:')) continue;
                try {
                  const j = JSON.parse(ln.slice(5));
                  const chunk = (j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts || []).map(p => p.text || '').join('');
                  if (chunk) send({type: 'chunk', text: chunk});
                } catch (e) { /* ignore */ }
              }
            }
            send({type: 'result', ok: true, status: r.status, streamed: true});
            return;
          }
          const j = await r.json().catch(() => ({}));
          if (!r.ok) {
            const errMsg = scrubKey((j.error && j.error.message) || ('HTTP ' + r.status));
            // 세부 정보는 재시도 대기 시간만 넘긴다(다른 내용에 키·요청이 섞일 수 있다).
            const details = Array.isArray(j.error && j.error.details) ? j.error.details.filter(d => d && /RetryInfo/.test(String(d['@type'] || ''))).map(d => ({'@type': String(d['@type']).slice(0, 80), retryDelay: String(d.retryDelay || '').slice(0, 12)})).slice(0, 2) : null;
            send({type: 'result', ok: false, status: r.status, error: errMsg, details});
            return;
          }
          send({type: 'result', ok: true, status: r.status, data: j});
        } catch (e) {
          const aborted = e && e.name === 'AbortError';
          send({type: 'result', ok: false, status: 0, error: aborted ? 'abort' : scrubKey((e && e.message) || e).slice(0, 120), aborted});
        } finally {
          clearTimeout(tm);
          if (activeCtl === ctl) activeCtl = null;
        }
        return;
      }
      send({type: 'result', ok: false, error: 'bad-op'});
    } catch (e) {
      send({type: 'result', ok: false, error: scrubKey((e && e.message) || e).slice(0, 120)});
    }
  });
}

// v1.268 왼쪽 메뉴 즐겨찾기: 새 탭으로 열고, 다시 누르면 전에 연 그 탭을 앞으로 가져온다(다시 불러오지 않아 하던 작업이 남는다).
// 화면(페이지)이 직접 열면 연 사이트가 그룹웨어 탭을 바꿀 수 있는 연결(opener)을 남겨야만 그 탭으로 돌아갈 수 있어, 연결 없이 여기서 탭 번호로 찾는다.
// 안전: 사용자가 누른 http·https 주소만 받고, 여기서 연 탭만 다룬다. 탭의 주소나 내용은 읽지 않는다. 탭 번호는 브라우저를 닫으면 지워진다.
const FAV_TABS = 'favTabs';
let favQ = Promise.resolve(); // 빠르게 두 번 눌러도 탭이 하나만 열리게 차례로 처리한다
function favTabUrl(raw) {
  if (typeof raw !== 'string' || raw.length > 2000) return '';
  try { const u = new URL(raw); return (u.protocol === 'https:' || u.protocol === 'http:') && !u.username && !u.password ? u.href : ''; } catch (e) { return ''; }
}
// v1.286 win = {w, h}: 새 탭 대신 주소줄 없는 새 창. 기억은 따로 한다(같은 주소를 탭으로 연 것과 섞이지 않게).
async function favTabOpen(url, from, win) {
  const key = win ? 'win ' + url : url;
  const ss = sessStore();
  let map = {};
  try { map = (ss && (await ss.get(FAV_TABS))[FAV_TABS]) || {}; } catch (e) { /* 기억을 못 읽으면 새로 연다 */ }
  if (Object.hasOwn(map, key)) {
    try {
      const t = await chrome.tabs.update(map[key], {active: true});
      if (t && t.windowId !== undefined && (!from || t.windowId !== from.windowId) && chrome.windows) await chrome.windows.update(t.windowId, {focused: true});
      return {ok: true, reused: true};
    } catch (e) { /* 닫힌 탭 */ }
  }
  const size = (v, d, max) => Math.round(Math.min(max, Math.max(320, Number(v) || d)));
  const tab = win ? (await chrome.windows.create({url, type: 'popup', focused: true, width: size(win.w, 1200, 2400), height: size(win.h, 860, 1600)})).tabs[0]
    : await chrome.tabs.create(Object.assign({url, active: true}, from && from.id !== undefined ? {windowId: from.windowId, index: from.index + 1, openerTabId: from.id} : {}));
  try { if (ss) await ss.set({[FAV_TABS]: Object.fromEntries([...Object.entries(map).filter(([k]) => k !== key).slice(-59), [key, tab.id]])}); } catch (e) { /* 다음에 새로 열릴 뿐이다 */ }
  return {ok: true, reused: false};
}
function handleFavPort(port) {
  let gone = false;
  port.onDisconnect.addListener(() => { gone = true; });
  port.onMessage.addListener(msg => {
    const url = favTabUrl(msg && msg.url), from = port.sender && port.sender.tab;
    favQ = favQ.then(async () => {
      let r = {ok: false, error: 'bad-url'};
      if (url) { try { r = await favTabOpen(url, from, msg.win === true ? {w: msg.w, h: msg.h} : null); } catch (e) { r = {ok: false, error: 'failed'}; } }
      if (!gone) { try { port.postMessage(Object.assign({type: 'result'}, r)); } catch (e) { /* ignore */ } }
    });
  });
}

// v1.280 즐겨찾기 아이콘: 브라우저가 이미 가진 사이트 아이콘(Favicon API, 'favicon' 권한)만 읽는다. 사이트나 바깥 서버에 묻지 않는다.
// 가 본 적 없는 사이트에는 크롬이 지구본 그림을 준다. 있을 수 없는 주소의 답과 같으면 없는 것으로 본다.
async function favIconRead(url) {
  const r = await fetch(chrome.runtime.getURL('/_favicon/?pageUrl=' + encodeURIComponent(url) + '&size=48'));
  const b = r.ok ? new Uint8Array(await r.arrayBuffer()) : [];
  if (b.length < 60 || b.length > 20000 || b[0] !== 0x89 || b[1] !== 0x50) return '';
  let s = '';
  for (const x of b) s += String.fromCharCode(x);
  return 'data:image/png;base64,' + btoa(s);
}
async function favIcons(urls) {
  const none = await favIconRead('https://none.invalid/'), icons = {};
  await Promise.all(urls.map(async u => { const d = await favIconRead(u).catch(() => ''); if (d && d !== none) icons[u] = d; }));
  return icons;
}
// 방금 추가한 처음 보는 사이트: 뒤쪽 탭으로 잠깐 열어 크롬이 아이콘을 받게 한 뒤 닫는다(아이콘 위치는 사이트마다 달라 열어 봐야 안다). 한 번에 하나, 다 열린 뒤 8초(모두 12초)까지 기다린다. 아이콘이 화면보다 늦게 오는 사이트가 있다.
// 그 사이 사용자가 그 탭을 한 번이라도 눌러 봤으면 닫지 않는다.
let favVisitQ = Promise.resolve(), favVisitWait = 500, favVisits = 0; // favVisits: 열어 보는 중이면 확장이 스스로 새로고침하지 않는다(탭이 남는다)
async function favIconVisit(url, from) {
  const none = await favIconRead('https://none.invalid/'), look = async () => { const d = await favIconRead(url).catch(() => ''); return d === none ? '' : d; };
  let d = await look();
  if (d) return d;
  const tab = await chrome.tabs.create(Object.assign({url, active: false}, from && from.id !== undefined ? {windowId: from.windowId, index: from.index + 1} : {}));
  let seen = false;
  try {
    await chrome.tabs.update(tab.id, {muted: true});
    for (let i = 0, idle = 0; i < 24 && !d && idle < 16; i++) {
      await new Promise(r => setTimeout(r, favVisitWait));
      const t = await chrome.tabs.get(tab.id);
      if (t.active && !seen) { seen = true; await chrome.tabs.update(tab.id, {muted: false}); }
      if (t.status === 'complete') idle++;
      d = await look();
    }
  } catch (e) { /* 사용자가 먼저 닫았다 */ }
  for (let i = 0; i < 2 && !seen; i++) { // 탭을 끌고 있으면 닫기가 실패할 수 있어 한 번 더
    try { if ((await chrome.tabs.get(tab.id)).active) await chrome.tabs.update(tab.id, {muted: false}); else await chrome.tabs.remove(tab.id); break; } catch (e) { await new Promise(r => setTimeout(r, favVisitWait * 2)); }
  }
  if (!d) { await new Promise(r => setTimeout(r, favVisitWait * 2)); d = await look(); } // 닫는 사이에 저장된 것
  return d;
}
function handleFavIconPort(port) {
  let gone = false;
  port.onDisconnect.addListener(() => { gone = true; });
  port.onMessage.addListener(async msg => {
    let r = {ok: false, error: 'failed'};
    const visit = favTabUrl(msg && msg.visit);
    if (visit) {
      favVisits++;
      const job = favVisitQ.then(() => gone ? '' : favIconVisit(visit, port.sender && port.sender.tab)); // 기다리는 사이 화면이 닫혔으면 열지 않는다
      favVisitQ = job.catch(() => {}).then(() => { favVisits--; });
      try { const d = await job; r = {ok: true, icons: d ? {[msg.visit]: d} : {}}; } catch (e) { /* 열지 못함 */ }
    } else try { r = {ok: true, icons: await favIcons((msg && Array.isArray(msg.urls) ? msg.urls : []).slice(0, 30).filter(favTabUrl))}; } catch (e) { /* 권한이 없는 옛 설치 등 */ }
    if (!gone) { try { port.postMessage(Object.assign({type: 'result'}, r)); } catch (e) { /* ignore */ } }
  });
}

// v1.162: 자동 교체가 설치 폴더의 확장 파일을 새 판으로 바꿨는데 크롬이 아직 옛 판을 돌리고 있으면 스스로 새로고침한다(사람이 chrome://extensions 에서 [새로고침]을 누르지 않아도 된다).
// 디스크의 manifest.json 버전이 실행 중인 버전보다 높을 때만 하고, 작업 중(구글 일정 읽기·AI 연결)이면 미루며, 같은 판으로는 한 시간에 한 번만 시도해 되풀이를 막는다. 그룹웨어 화면의 다리(bridge.js)가 열릴 때와 10분마다 부른다.
const extNewer = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 4; i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d > 0; } return false; };
let aiOpen = 0, selfRunning = false, selfSettleMs = 3000;
const diskFile = f => fetch(chrome.runtime.getURL(f), {cache: 'no-store'});
async function diskVersion() { const r = await diskFile('manifest.json'); return r.ok ? String((await r.json()).version || '') : ''; }
// 확장을 새로고침하면 chrome.storage.session 이 지워져 '이번 세션만' 저장한 AI 키가 사라진다. 그런 키가 있으면 사람이 직접 새로고침할 때까지 미룬다.
async function sessionHoldsKeys() { const ss = sessStore(); if (!ss) return false; const all = await ss.get(null); return Object.keys(all || {}).some(k => k.startsWith(AI_KEY_STORE)); }
async function reloadIfDiskNewer() {
  if (selfRunning || busy || monthReads || favVisits || aiOpen) return false; // 탭이 여러 개여도 한 번에 하나만
  selfRunning = true;
  try {
    const running = chrome.runtime.getManifest().version, disk = await diskVersion();
    if (!/^\d+(\.\d+){1,3}$/.test(disk) || !extNewer(disk, running)) return false;
    // 교체가 파일을 하나씩 쓰는 도중에 읽지 않도록: 잠깐 뒤에도 같은 판이고 나머지 파일도 읽혀야 한다.
    await new Promise(r => setTimeout(r, selfSettleMs));
    if ((await diskVersion()) !== disk) return false;
    for (const f of ['background.js', 'bridge.js', 'mount.js', 'gw-live.js']) { if (!(await diskFile(f)).ok) return false; }
    if (await sessionHoldsKeys()) return false;
    const K = 'selfReload', last = (await chrome.storage.local.get(K))[K] || {};
    if (last.to === disk && Date.now() - (last.at || 0) < 3600_000) return false; // 같은 판으로 한 시간 안에 이미 시도했으면 되풀이하지 않는다
    if (busy || monthReads || favVisits || aiOpen) return false; // 기다리는 사이 작업이 시작됐으면 미룬다
    await chrome.storage.local.set({[K]: {to: disk, at: Date.now()}});
    if (busy || monthReads || favVisits || aiOpen) { await chrome.storage.local.set({[K]: last}); return false; } // 적는 사이 시작된 작업도 끊지 않는다. 미룬 것은 시도로 세지 않는다
    chrome.runtime.reload();
    return true;
  } catch (e) { return false; } finally { selfRunning = false; }
}

chrome.runtime.onConnect.addListener(port => {
  if (!port.sender || port.sender.origin !== GW_ORIGIN) { try { port.disconnect(); } catch (e) { /* ignore */ } return; }
  if (port.name === 'self-check') { reloadIfDiskNewer().then(() => { try { port.disconnect(); } catch (e) { /* ignore */ } }); return; }
  if (port.name === 'ai-proxy') { aiOpen++; port.onDisconnect.addListener(() => { aiOpen = Math.max(0, aiOpen - 1); }); handleAiPort(port); return; }
  if (port.name === 'gcal-list') { handleCalListPort(port); return; }
  if (port.name === 'gcal-month') { handleCalMonthPort(port); return; }
  if (port.name === 'fav-icons') { handleFavIconPort(port); return; }
  if (port.name === 'gcal-add') { handleCalAddPort(port); return; }
  if (port.name === 'gcal-edit') { handleCalAddPort(port, editJob); return; }
  if (port.name === 'news-read') { handleNewsPort(port); return; }
  if (port.name === 'youth-read') { handleYouthPort(port); return; }
  if (port.name === 'polsrc-read') { handlePolSrcPort(port); return; }
  if (port.name === 'ext-conn') { handleExtConnPort(port); return; }
  if (port.name === 'fav-open') { handleFavPort(port); return; }
  if (port.name !== 'gcal-read') { try { port.disconnect(); } catch (e) { /* ignore */ } return; }
  let gone = false;
  port.onDisconnect.addListener(() => { gone = true; });
  const send = m => { if (!gone) { try { port.postMessage(m); } catch (e) { /* ignore */ } } };
  port.onMessage.addListener(async msg => {
    const dates = msg && Array.isArray(msg.dates) ? [...new Set(msg.dates)] : [];
    if (!dates.length || dates.length > MAX_DATES || !dates.every(validDate)) { send({type: 'result', ok: false, error: 'bad-dates'}); return; }
    if (busy) { send({type: 'result', ok: false, error: 'busy'}); return; }
    busy = true;
    try {
      await cleanupOrphanTabs(true);
      const want = typeof msg.want === 'string' && msg.want.length <= 200 && GOOGLE_MAIL_RE.test(msg.want.trim()) ? msg.want.trim().toLowerCase() : '';
      const {days, why, loginError, accounts, mismatch, accountUnknown} = await readDays(dates.sort(), !!msg.careful, (done, total) => send({type: 'progress', done, total}), () => gone, want);
      if (loginError) send({type: 'result', ok: false, error: 'login'});
      else if (mismatch) send({type: 'result', ok: false, error: 'account', account: mismatch, want});
      else if (accounts.length > 1) send({type: 'result', ok: false, error: 'account-mixed'});
      else send({type: 'result', ok: true, days, why, account: accounts[0] || '', accountVerified: !accountUnknown && accounts.length === 1});
    } catch (e) {
      send({type: 'result', ok: false, error: 'failed'});
    } finally { busy = false; }
  });
});
