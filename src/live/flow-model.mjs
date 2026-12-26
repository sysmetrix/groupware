// GW 비서 · 원래 화면의 문서·메일에서 할 일·일정으로 잇는 순수 계산(날짜 읽기, 연결 맞추기, 할 일 고르기, 메일 찾기).
// DOM과 localStorage를 쓰지 않는다. 한 범위로 이어 붙으므로 최상위 이름은 모두 flow/FLOW_ 로 시작한다.
import {kstNow, dday, extractDeadlineInfo, extractAllDeadlines, nextDeadline} from './briefing.mjs';
import {chatParseDate, chatParseRange, chatDowName} from './chat.mjs';
import {tdMemoLinks, tdIsSystemRecord} from './todo-plan.mjs';

// ---------- 날짜 읽기 ----------
// 날짜로 볼 모양만 여기서 고른다. 해석기에 문장을 통째로 주면 '1.5배', '3/4분기', 'v1.12.3', '5일차'까지 날짜가 된다.
const FLOW_YMD_RE = /(?<![\d.])(?:(20\d\d)\s*(?:년|[./-])|[’'‘](\d\d)\s*\.)\s*(\d{1,2})\s*(?:월|[./-])\s*(\d{1,2})(?!\d)/g;
const FLOW_YY_RE = /(?<![A-Za-z\d.])(\d{2})\.\s*(\d{1,2})\.\s*(\d{1,2})\.(?!\d)/g; // '26. 12. 31.' 공문식 두 자리 연도
const FLOW_MD_RE = /(?<!\d)(\d{1,2})\s*월\s*(\d{1,2})\s*일(?!\s*차)/g;
const FLOW_NUM_RE = /(?<![A-Za-z\d.,/])(\d{1,2})\s*([./])\s*(\d{1,2})(?![\d/]|[.,]\d)/g;
const FLOW_DAY_RE = /(?<![\d./])(\d{1,2})\s*일(?=\s*(?:\([월화수목금토일]\)|까지))/g;
const FLOW_WORD_RE = /(?<![가-힣])(?:(?:다다음|다음|이번|지난)\s*주\s*[월화수목금토일](?:요일|(?![가-힣]))|[월화수목금토일]요일|(?:오늘|내일|모레|글피)(?=$|[^가-힣]|까지|부터|은|도|중|오전|오후))/g;
// 날짜 바로 뒤의 '.', '일', '(수)'를 건너뛴 다음에야 시각과 '까지'가 온다.
const FLOW_SKIP_RE = /^\s*\.?(?:\s*일(?!\s*[차정시자요]))?\s*(?:\([월화수목금토일](?:요일)?\)|[월화수목금토일]요일)?\s*,?\s*/;
const FLOW_TIME_RE = /^(?:오전|오후|아침|저녁|밤)?\s*(?:\d{1,2}\s*:\s*\d{2}|\d{1,2}\s*시(?!간)(?:\s*\d{1,2}\s*분|\s*반)?)/;
const FLOW_LEAD_RE = /(?:~|기한|마감(?:일시?)?|(?:제출|회신|신청|접수)(?:기한|마감|일시?)?)\s*[:：]?\s*$/;

const FLOW_FIRM_RE = /(?:~|기한|마감(?:일시?)?)\s*[:：]?\s*$/; // '제출(1/5 설명회)'처럼 가까이 있을 뿐인 말보다 앞세울 분명한 마감

const flowIso = (y, m, d, now) => chatParseDate(`${y}-${m}-${d}`, now)?.date || ''; // 없는 날짜(2/30)는 ''
// 연도 없는 월·일: 넉 달 전까지는 지난 날짜로 두고('9. 30.자 공문'), 그보다 오래면 다음 해. 1월에 읽는 '12/30'은 지난해다.
function flowNear(m, d, now) {
  const {y} = kstNow(now);
  return [y - 1, y, y + 1].map(year => flowIso(year, m, d, now)).find(iso => iso && dday(iso, now) >= -120) || '';
}
function flowClock(text) {
  let t = chatParseRange(text).start; // 오전·오후 없는 '2시'는 업무 시간으로 보아 14시
  if (t && /오후|저녁|밤/.test(text) && +t.slice(0, 2) < 12) t = `${+t.slice(0, 2) + 12}${t.slice(2)}`;
  return t;
}
function flowLabel(date, time, now) {
  const year = +date.slice(0, 4);
  const day = `${+date.slice(5, 7)}/${+date.slice(8, 10)}(${chatDowName(date)})`;
  return `${year === kstNow(now).y ? '' : `${year}. `}${day}${time ? ' ' + time : ''}`;
}
// 점·빗금만 있는 '1.5'는 배수·분수일 수 있어, 점은 날짜라는 단서가 있을 때만 읽는다.
function flowLooksDate(s, m) {
  const tail = s.slice(m.index + m[0].length);
  if (/^(?:1\/[2-4]|2\/3|3\/4)$/.test(m[0].replace(/\s/g, '')) && !/^\s*(?:\([월화수목금토일]|까지|,|오전|오후|\d{1,2}\s*[:시])/.test(tail) && !/[(~]\s*$/.test(s.slice(0, m.index)) && !FLOW_LEAD_RE.test(s.slice(0, m.index))) return false; // 1/3 지급, 1/2층
  if (m[2] === '/') return !/^\s*(?:분기|반기|차|배|%|학기|씩|수준|지분)/.test(tail);
  return /^\s*(?:\.(?!\d)|\([월화수목금토일]\)|까지|\d{1,2}\s*[:시])/.test(tail) || /(?:~|기한|마감|제출|회신|일시|일자|날짜)\s*[:：]?\s*$/.test(s.slice(0, m.index));
}
// 글을 쓴 날(base): 받은 지 오래된 메일의 '내일까지'·'12/16'은 읽는 날이 아니라 쓴 날에서 센다. 모르면(null) 상대 날짜는 읽지 않는다.
function flowBase(at, now) {
  if (at === undefined) return now;
  const d = /^\d{4}-\d{2}-\d{2}/.exec(String(at || ''));
  return d ? new Date(d[0] + 'T09:00:00+09:00') : null;
}
// 글 속의 날짜를 나온 순서대로 모두 읽는다.
function flowScan(text, real, at) {
  const base = flowBase(at, real), now = base || real;
  const s = String(text ?? '');
  const found = [];
  const add = (re, read) => { for (const m of s.matchAll(re)) { const date = read(m); if (date) found.push({at: m.index, end: m.index + m[0].length, date}); } };
  add(FLOW_YMD_RE, m => flowIso(m[1] || 2000 + +m[2], m[3], m[4], now));
  add(FLOW_YY_RE, m => Math.abs(2000 + +m[1] - kstNow(now).y) <= 1 ? flowIso(2000 + +m[1], m[2], m[3], now) : '');
  add(FLOW_MD_RE, m => flowNear(m[1], m[2], now));
  add(FLOW_NUM_RE, m => flowLooksDate(s, m) ? flowNear(m[1], m[3], now) : '');
  for (const m of s.matchAll(FLOW_DAY_RE)) found.push({at: m.index, end: m.index + m[0].length, day: +m[1]}); // 달은 앞말을 봐야 안다
  if (base) add(FLOW_WORD_RE, m => chatParseDate(m[0], now)?.date);
  // 브리핑이 마감으로 읽는 날짜도 마감이다. 연도 규칙이 조금 달라 월·일만 견준다.
  const known = new Set([extractDeadlineInfo(s, now).date, ...extractAllDeadlines(s, now).map(x => x.date)].filter(Boolean).map(d => d.slice(5)));
  const k = kstNow(real), clockNow = `${String(k.hh).padStart(2, '0')}:${String(k.mm).padStart(2, '0')}`;
  let used = 0, prev = null;
  const hits = [];
  // '28일부터 30일까지'의 30일은 앞 날짜의 달, '다음 달 5일'은 다음 달이다.
  const dayOf = f => {
    const lead = s.slice(0, f.at);
    if (/(?:매월|매달)\s*$/.test(lead)) return '';
    if (prev && /^\s*(?:[~–-]|부터)\s*$/.test(s.slice(used, f.at))) {
      const [py, pm, pd] = prev.split('-').map(Number), next = f.day < pd; // '12월 30일~2일'은 다음 달 2일
      return flowIso(next && pm === 12 ? py + 1 : py, next ? pm % 12 + 1 : pm, f.day, now);
    }
    if (!base) return '';
    if (!/(?:다음\s*달|내달|익월)\s*$/.test(lead)) return chatParseDate(`${f.day}일`, now)?.date || '';
    const [y, m] = kstNow(now).date.split('-').map(Number);
    return flowIso(m === 12 ? y + 1 : y, m === 12 ? 1 : m + 1, f.day, now);
  };
  for (const f of found.sort((a, b) => a.at - b.at || b.end - a.end)) {
    if (f.at < used) continue; // '2027.1.5' 안의 '1.5'처럼 겹친 것은 앞의 것만
    if (f.day && !(f.date = dayOf(f))) continue;
    prev = f.date;
    let rest = s.slice(f.end).replace(FLOW_SKIP_RE, '');
    used = s.length - rest.length; // 날짜에 붙은 '금요일'을 따로 읽지 않게 건너뛴 데까지 쓴 것으로 본다
    const tm = FLOW_TIME_RE.exec(rest);
    const time = tm ? flowClock(tm[0]) : '';
    if (tm) rest = rest.slice(tm[0].length);
    const rangeStart = /^\s*\)?\s*(?:[~–-]\s*\d|~|부터)/.test(rest); // 기간의 시작일은 마감이 아니다
    const firm = !rangeStart && (/^\s*\)?\s*(?:까지|마감)/.test(rest) || FLOW_FIRM_RE.test(s.slice(Math.max(0, f.at - 14), f.at)));
    const deadline = !rangeStart && (firm || /^\s*\)?\s*(?:까지|마감|제출)/.test(rest) || FLOW_LEAD_RE.test(s.slice(Math.max(0, f.at - 14), f.at)) || known.has(f.date.slice(5)));
    const past = f.date < k.date || (f.date === k.date && !!time && time <= clockNow);
    hits.push({date: f.date, time, deadline, past, label: flowLabel(f.date, time, real), firm, held: /(?:일\s*시|일\s*자|날\s*짜)\s*[:：|]?\s*$/.test(s.slice(Math.max(0, f.at - 10), f.at))});
  }
  return hits;
}
const flowOut = ({firm: _firm, held: _held, ...hit}) => hit;
// 마감이 있으면 지나지 않은 가장 가까운 것(없으면 가장 늦은 것), 마감이 없으면 처음 나온 날짜.
function flowPick(hits, now) {
  const all = hits.filter(h => h.deadline), firm = all.filter(h => h.firm && !h.past);
  const due = (firm.length ? firm : all).sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
  if (!due.length) return hits[0] ? flowOut(hits[0]) : null;
  const {dday: _left, ...hit} = nextDeadline(due.map(h => ({...h, dday: h.past ? -1 : dday(h.date, now)})));
  return flowOut(hit);
}
/** 제목이나 고른 문장이 가리키는 날짜 → {date, time, deadline, past, label} | null */
export function flowWhen(text, now = new Date(), at) {
  return flowPick(flowScan(text, now, at), now);
}
/** sources=[{text, from, body?, at?, dues?}] (앞선 것이 우선). 본문(body)은 안내 날짜가 많아 마감으로 적힌 것만 본다.
    at: 글을 쓴 날. dues: 이미 뽑아 둔 마감([{date, time}]). 잘린 문장을 다시 읽으면 '11. 25.'가 '1. 25.'가 될 수 있어 그대로 쓴다.
    event: 일정으로 만들 때. 신청 마감이 아니라 행사 날(제목의 날짜, 본문의 '일시:')을 먼저 본다. */
export function flowWhenFrom(sources = [], now = new Date(), {event = false} = {}) {
  if (event) {
    const all = (sources || []).filter(s => s && !s.dues).map(s => ({from: s.from || '', body: s.body === true, hits: flowScan(s.text, now, s.at).filter(h => !h.past)}));
    for (const s of all) {
      const hit = s.hits.find(h => s.body ? h.held : !h.deadline);
      if (!hit) continue;
      const same = hit.time ? hit : all.flatMap(x => x.hits).find(h => h.date === hit.date && h.time) || hit; // 제목에 시각이 없으면 본문의 같은 날 시각
      return {...flowOut(same), deadline: false, from: s.from};
    }
  }
  const list = (sources || []).map(src => ({from: src?.from || '', body: src?.body === true, hits: src?.dues ? src.dues.map(d => ({date: d.date, time: d.time || '', deadline: true, past: dday(d.date, now) < 0, label: flowLabel(d.date, d.time, now)})) : flowScan(src?.text, now, src?.at).filter(h => src?.body !== true || h.deadline)}));
  for (const src of list) {
    const hit = flowPick(src.hits, now);
    if (hit && hit.deadline && !hit.past) return {...hit, from: src.from};
  }
  const first = list[0];
  const plain = first && !first.body && first.hits.find(h => !h.deadline && !h.past);
  if (plain) return {...flowOut(plain), from: first.from};
  for (const src of list) {
    const hit = flowPick(src.hits.filter(h => h.past), now);
    if (hit) return {...hit, from: src.from};
  }
  return null;
}

// ---------- 문서·메일 연결 ----------
const FLOW_GW_ORIGIN = 'https://gw.bwyf.or.kr';
const flowUrlDocId = url => (/[?&]diKeyCode=(\d+)(?!\d)/.exec(String(url || '')) || [])[1] || '';
const flowDocId = l => (/^(?:u|sub):(\d+)$/.exec(String(l.k || '')) || [])[1] || flowUrlDocId(l.u);
function flowMailId(l) {
  const k = /^mail:(.+):(\d+)$/.exec(String(l.k || '')); // 처리할 일에서 연결한 메일은 uid 없이 키만 있을 수 있다
  const uid = String(l.uid || (k && k[2]) || '');
  return uid ? `${l.mb || (k && k[1]) || 'INBOX'}\n${uid}` : '';
}
export function flowSameLink(a, b) {
  if (!a || !b || a.t !== b.t) return false;
  const idOf = a.t === 'doc' ? flowDocId : a.t === 'mail' ? flowMailId : null;
  if (!idOf) return false;
  const id = idOf(a);
  return !!id && id === idOf(b);
}
const flowDueOrder = (a, b) => String(a.due || '9999').localeCompare(String(b.due || '9999'));
/** 이 문서·메일에 이미 이어진 할 일. 열린 것 먼저, 기한 빠른 순. */
export function flowLinked(todos = [], link) {
  if (!link) return [];
  const docId = link.t === 'doc' ? flowDocId(link) : '';
  const inMemo = memo => !!docId && tdMemoLinks(memo, FLOW_GW_ORIGIN).some(m => flowUrlDocId(m.url) === docId);
  return (todos || []).filter(t => t && !t.broken && (
    (t.meta?.ln || []).some(l => flowSameLink(l, link)) || (!!link.k && t.meta?.k === link.k) || inMemo(t.memo)
  )).sort((a, b) => (!!a.done - !!b.done) || flowDueOrder(a, b));
}

// ---------- 할 일 고르기 ----------
const FLOW_STOP = new Set(['요청', '안내', '제출', '관련', '협조', '결과보고', '결과', '보고', '계획', '계획서', '알림', '회신', '참석', '홍보', '작성', '확인', '송부', '위한', '대한', '따른', '및']);
const flowFlat = s => String(s || '').toLowerCase().replace(/\s+/g, '');
// 연결할 글의 제목에서 할 일을 가려낼 낱말. 연도·날짜·공문에 늘 붙는 말은 뺀다.
const flowTitleWords = title => [...new Set(String(title || '').toLowerCase().split(/[^0-9a-z가-힣]+/)
  .map(w => w.length >= 3 ? w.replace(/(?:을|를|의|에|와|과)$/, '') : w)
  .filter(w => w.length >= 2 && !FLOW_STOP.has(w) && !/^\d+(?:년|월|일|차|회|분기)?$/.test(w)))];
export function flowFind(todos = [], q = '', {link, limit = 40} = {}) {
  const words = String(q || '').toLowerCase().split(/\s+/).filter(Boolean);
  const keys = words.length ? [] : flowTitleWords(link?.ti);
  return (todos || []).filter(t => {
    if (!t || t.done || t.broken || tdIsSystemRecord(t)) return false;
    const hay = [t.title, t.memo, t.due].map(flowFlat).join('\n');
    return words.every(w => hay.includes(w));
  }).map(t => ({t, score: keys.filter(w => flowFlat(t.title).includes(w)).length}))
    .sort((a, b) => b.score - a.score || flowDueOrder(a.t, b.t))
    .slice(0, limit).map(x => x.t);
}

// ---------- 원래 메일 화면 → 모은 메일 ----------
const flowSubject = s => { const v = String(s ?? '').replace(/\s+/g, ' ').trim(); return /^\(제목 ?없음\)$/.test(v) ? '' : v; };
function flowMinute(s) {
  const m = /(\d{4})\s*[./-]\s*(\d{1,2})\s*[./-]\s*(\d{1,2})\.?\s*(?:\([월화수목금토일]\))?[\sT]*(오전|오후)?\s*(\d{1,2}):(\d{2})/.exec(String(s ?? ''));
  if (!m) return '';
  const hour = m[4] ? (+m[5] % 12) + (m[4] === '오후' ? 12 : 0) : +m[5];
  return [m[1], m[2], m[3]].map(x => x.padStart(2, '0')).join('-') + ` ${String(hour).padStart(2, '0')}:${m[6]}`;
}
const flowAddress = s => (/[^\s<>()"',;]+@[^\s<>()"',;]+/.exec(String(s ?? '')) || [''])[0].toLowerCase();
// 받은 시각은 records[].date 다. collector toMail 이 tooltipDate(없으면 rfc822date)를 그대로 담으며 'YYYY-MM-DD HH:MM[:SS]' 모양이다.
// 보낸 사람 주소는 fromEmail, 제목은 가림(mask) 처리된 subject 다. 하나로 좁혀지지 않으면 엉뚱한 메일을 잇지 않도록 null.
export function flowMailMatch(records = [], {subject, from, at} = {}) {
  const want = flowMinute(at), title = flowSubject(subject);
  if (!want) return null;
  const same = new Map(); // 같은 메일이 두 목록에 있을 수 있어 메일함·번호로 한 번만 센다
  for (const r of records || []) if (r && flowSubject(r.subject) === title && flowMinute(r.date) === want) same.set(r.uid ? `${r.box}:${r.uid}` : r, r);
  let hits = [...same.values()];
  const addr = flowAddress(from);
  if (hits.length > 1 && addr) hits = hits.filter(r => flowAddress(r.fromEmail || r.from) === addr);
  return hits.length === 1 ? hits[0] : null;
}
