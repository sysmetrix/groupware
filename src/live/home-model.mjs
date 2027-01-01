// GW 비서 · 홈 모델(순수 함수). 화면/DOM/브라우저 값에 의존하지 않는다.
// briefing.mjs 뒤에 이어 붙어 한 범위로 번들되므로 import 금지, 비공개 이름은 hmo 접두, 내보내기 이름은 homeXxx.
import {approvalStatus, dayNumber, kstNow} from './briefing.mjs';
import {budgetFlag, budgetRate, budgetInside} from './budget-model.mjs';
import {workHoursKrHolidays} from './work-hours.mjs';

const hmoN = v => (Number.isFinite(Number(v)) ? Math.max(0, Math.trunc(Number(v))) : 0);
const hmoCut = (s, n) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };

/** 시각(0~23)과 상황에 맞는 인사와 한 줄 요약 */
export function homeGreeting({hour = 9, name = '', urgent = 0, total = 0, loading = false, weekend = false, nextLabel = '', overtime = false} = {}) {
  const h = hmoN(hour);
  // v1.113: 승인 시간외 근무 중에는 '수고하셨습니다'(끝났다는 말)를 쓰지 않는다.
  const hi = overtime ? '연장근무 중입니다' : h < 5 ? '야간 시간입니다' : h < 12 ? '좋은 아침입니다' : h < 18 || weekend ? '안녕하세요' : '수고하셨습니다';
  const who = String(name || '').trim();
  const title = who ? `${hi}, ${who} 님` : hi;
  const u = hmoN(urgent), t = hmoN(total);
  const later = weekend && nextLabel ? ` · 다음 평일 ${nextLabel}에 이어서 보셔도 됩니다` : '';
  const sub = loading ? '그룹웨어 자료를 조회 중입니다' : u ? `즉시 처리 업무 ${u}건이 있습니다` : t ? `잔여 처리·확인 대상은 ${t}건입니다${later}` : '지금 처리할 일이 없습니다';
  return {title, sub, tone: loading ? 'info' : u ? 'urgent' : t ? 'todo' : 'ok'};
}

const HMO_ORDER = ['overdue', 'urgent', 'todo', 'check', 'confirm'];
/** 지금 할 일 한 가지: 상태 우선순위 → 같은 상태면 입력 순서(이미 점수순) */
export function homeNextAction(actions = []) {
  let best = null, bestRank = Infinity;
  // 같은 단계 안에서는 기한이 빠른 것이 먼저, 기한 없는 것은 뒤로 보낸다(같으면 앞선 순서 유지).
  const dl = a => String(a.deadline || '') || String.fromCharCode(0xffff); // not a literal: minifiers print the raw U+FFFF, which Chrome rejects as non-UTF-8 in extension files
  for (const a of Array.isArray(actions) ? actions : []) {
    if (!a || !a.key) continue;
    const rank = HMO_ORDER.indexOf(a.state);
    if (rank >= 0 && (rank < bestRank || (rank === bestRank && dl(a) < dl(best)))) {
      best = a;
      bestRank = rank;
    }
  }
  if (!best) return null;
  return {key: best.key, title: hmoCut(best.title, 70), sub: hmoCut(best.headline || best.area || '', 90), state: best.state, deadline: best.deadline || ''};
}

/**
 * '이어서 볼 일' 목록(v1.204): 먼저 할 일과 같은 순서로 그다음 일들을 고른다.
 * 그룹웨어 기한 지남·급함 → 개인 기한 지남 → 개인 오늘 마감 → 그룹웨어 나머지. skip은 이미 '먼저 할 일'로 보인 것('gw:키' 또는 'my:번호').
 */
export function homeFollowUps({gw = [], late = [], today = [], skip = '', max = 3} = {}) {
  const arr = x => (Array.isArray(x) ? x : []).filter(Boolean), dl = a => String(a.deadline || '') || String.fromCharCode(0xffff), rank = a => HMO_ORDER.indexOf(a.state);
  const g = arr(gw).filter(a => a.key && rank(a) >= 0).map((a, i) => ({a, i})).sort((x, y) => rank(x.a) - rank(y.a) || (dl(x.a) < dl(y.a) ? -1 : dl(x.a) > dl(y.a) ? 1 : x.i - y.i)).map(({a}) => ({src: 'gw', id: a.key, title: hmoCut(a.title, 70), due: String(a.deadline || ''), state: a.state}));
  const my = (t, state) => ({src: 'my', id: t.id, title: hmoCut(t.title, 70), due: String(t.due || '').slice(5), state});
  const hot = x => x.state === 'overdue' || x.state === 'urgent';
  const all = [...g.filter(hot), ...arr(late).map(t => my(t, 'late')), ...arr(today).map(t => my(t, 'today')), ...g.filter(x => !hot(x))].filter(x => x.src + ':' + x.id !== skip);
  const m = Math.max(1, hmoN(max));
  return {rows: all.slice(0, m), more: Math.max(0, all.length - m)};
}
/** 기한 한 줄: '기한 12/17(목) · 5일 지남' · '기한 12/22(화) · 오늘까지'. 날짜가 이상하면 빈 글자. */
export function homeDueText(due = '', today = '') {
  const ok = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s)) && Number.isFinite(Date.parse(s + 'T00:00:00Z'));
  if (!ok(due)) return '';
  const a = Date.parse(due + 'T00:00:00Z'), md = `기한 ${+due.slice(5, 7)}/${+due.slice(8, 10)}(${'일월화수목금토'[new Date(a).getUTCDay()]})`;
  if (!ok(today)) return md;
  const n = Math.round((Date.parse(today + 'T00:00:00Z') - a) / 86400000);
  return `${md} · ${n > 0 ? n + '일 경과' : n === 0 ? '오늘까지' : -n + '일 남음'}`;
}
/** 다음 근무일(주말과 holidays의 법정 공휴일을 건너뛴다). 열흘 안에 없으면 null. off는 오늘에서 며칠 뒤인지. */
export function homeNextWorkday(date = '', holidays = []) {
  const ms = /^\d{4}-\d{2}-\d{2}$/.test(String(date)) ? Date.parse(date + 'T00:00:00Z') : NaN;
  if (!Number.isFinite(ms)) return null;
  const hol = new Set((Array.isArray(holidays) ? holidays : []).map(h => String(h && h.date ? h.date : h).replace(/\D/g, '').slice(0, 8)));
  for (let i = 1; i <= 10; i++) {
    const x = new Date(ms + i * 86400000), w = x.getUTCDay(), d8 = x.toISOString().slice(0, 10).replace(/-/g, '');
    if (w === 0 || w === 6 || hol.has(d8)) continue;
    return {d8, off: i, label: `${+d8.slice(4, 6)}/${+d8.slice(6)}(${HMO_DOW[w]})`};
  }
  return null;
}

/** 압축 타임라인: 시작 시각순, 종일 먼저, 최대 max개 + 나머지 개수 */
export function homeTimelineCompact(items = [], max = 5) {
  const all = (Array.isArray(items) ? items : []).filter(Boolean).map(i => ({from: String(i.from || ''), to: String(i.to || ''), label: hmoCut(i.label, 40), allDay: !!i.allDay, kind: i.kind || 'etc', ...(i.url ? {url: String(i.url)} : {})}));
  all.sort((a, b) => (b.allDay - a.allDay) || a.from.localeCompare(b.from));
  const m = Math.max(1, hmoN(max));
  return {rows: all.slice(0, m), more: Math.max(0, all.length - m)};
}

const hmoMin = t => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || '')); return m && (+m[1] < 24 || (+m[1] === 24 && +m[2] === 0)) && +m[2] < 60 ? +m[1] * 60 + +m[2] : null; };
/** 본인의 승인된 시간외 신청만 오늘에 반영한다. 자정 이후 종료는 다음 날 분으로 나타낸다. */
function hmoOvertimeCore(apps, {date = '', me = ''} = {}, states = ['1']) {
  const day = String(date).replace(/-/g, '');
  if (!/^\d{8}$/.test(day) || !me || !Array.isArray(apps)) return [];
  const parse = x => { const s = String(x || ''); return /^\d{4}$/.test(s) ? hmoMin(s.slice(0, 2) + ':' + s.slice(2)) : null; };
  const seen = new Set(), out = [];
  for (const a of apps) {
    if (!a || String(a.empCd || '') !== String(me) || !states.includes(String(a.approState)) || a.deleteReqYn === 'Y' || a.docdelYn === 'N' || !/연장근무|휴일근무|조기근무|시간외\s*근무/.test([a.atNm, a.atItemNm].join(' '))) continue;
    const s = String(a.startDt || a.atDt || ''), e = String(a.endDt || s), from = parse(a.startTm), to = parse(a.endTm);
    if (!/^\d{8}$/.test(s) || !/^\d{8}$/.test(e) || e < s || s > day || from === null || from >= 1440 || to === null || (from === 0 && to === 0)) continue;
    const ordinal = x => { const d = Date.UTC(+x.slice(0, 4), +x.slice(4, 6) - 1, +x.slice(6, 8)); return new Date(d).toISOString().slice(0, 10).replace(/-/g, '') === x ? d / 86400000 : NaN; };
    const sd = ordinal(s), ed = ordinal(e), today = ordinal(day); if (![sd, ed, today].every(Number.isFinite)) continue;
    const startAbs = sd * 1440 + from, endAbs = ed * 1440 + to + (sd === ed && to < from ? 1440 : 0), base = today * 1440;
    if (endAbs <= base || startAbs >= base + 1440 || endAbs <= startAbs) continue;
    const fromToday = Math.max(0, startAbs - base), endToday = endAbs - base;
    const key = [s, e, from, to, a.appDt, a.appSq].join('|'); if (seen.has(key)) continue; seen.add(key);
    out.push({from: fromToday, end: endToday, label: String(a.atNm || a.atItemNm || '시간외근무')});
  }
  return out.sort((a, b) => a.from - b.from || a.end - b.end);
}
export const homeOvertime = (apps = [], o = {}) => hmoOvertimeCore(apps, o, ['1']);
// v1.148 결재가 끝나지 않은(결재 중) 내 시간외·휴일근무 신청. 승인된 것과 섞지 않고 따로 받아 '(결재 중)'으로 보인다(예전에는 결재 중이면 홈에 아예 안 보였다).
export const homeOvertimePending = (apps = [], o = {}) => hmoOvertimeCore(apps, o, ['0']).map(x => ({...x, pending: true}));
const hmoHm = n => String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');
/**
 * 하루 띠: 근무 시간대(기본 08~19시)를 한 줄로 놓았을 때 일정 칸·점심·지금 바늘이 놓일 위치(%)를 계산한다.
 * 시간이 정해진 일정만 칸이 되고, 종일 일정은 이름만 따로 돌려준다. 띠 밖(이른 아침·밤)의 일정은 개수만 센다.
 */
// v1.147 하루 띠가 보일 시간 범위: 시작은 근무 시작(기본 8시), 끝은 '늦어도 22시'다. 예전에는 근무 종료(18시)에서 한 시간을 더한 19시까지라
// 퇴근 뒤 일정이 있어도 띠 밖 일정 'N건'으로만 보였다. 이 화면을 보고 있다면 아직 퇴근 전이라 보고, 저녁 일정(최대 22시)과 시간외근무·그 뒤의 일정은 24시까지 늘려 모두 칸으로 보인다.
//  items 는 그날의 시간 일정({from,to}), workEndMin 은 근무 종료(또는 시간외 끝) 분, minEndH 는 최소 끝 시각(기본 22). 반환 {startH, endH}.
export function homeRailHours(items = [], {startMin = 480, workEndMin = 1080, minEndH = 22, nowMin = -1} = {}) {
  let end = Math.max(Number(minEndH) || 22, Math.ceil((Number(workEndMin) || 0) / 60) + 1);
  for (const it of (Array.isArray(items) ? items : []).filter(Boolean)) {
    if (it.allDay) continue;
    const f = hmoMin(it.from);
    if (f === null) continue;
    const t0 = hmoMin(it.to), t = t0 !== null && t0 > f ? t0 : f + 30;
    end = Math.max(end, Math.ceil(t / 60));
  }
  if (nowMin >= 0) end = Math.max(end, Math.ceil((nowMin + 1) / 60));
  return {startH: Math.min(8, Math.floor((Number(startMin) || 0) / 60)), endH: Math.min(24, end)};
}
export function homeDayRail(items = [], {nowMin = 540, startH = 8, endH = 19, workEndH = 18, workEndMin = null} = {}) {
  const s = hmoN(startH) * 60, e = Math.max(s + 60, hmoN(endH) * 60), span = e - s;
  const pct = m => +(((Math.min(e, Math.max(s, m)) - s) / span) * 100).toFixed(2);
  const now = Number.isFinite(Number(nowMin)) ? Math.trunc(Number(nowMin)) : s;
  const blocks = [], allDay = [];
  let outside = 0;
  for (const it of (Array.isArray(items) ? items : []).filter(Boolean)) {
    const f = hmoMin(it.from);
    if (it.allDay || f === null) { allDay.push(hmoCut(it.label, 24)); continue; }
    const t0 = hmoMin(it.to), t = t0 !== null && t0 > f ? t0 : f + 30;
    if (t <= s || f >= e) { outside++; continue; }
    blocks.push({left: pct(f), width: +(pct(t) - pct(f)).toFixed(2), label: hmoCut(it.label, 40), time: hmoHm(f) + '~' + hmoHm(t), kind: ['away', 'car', 'ot', 'otp'].includes(it.kind) ? it.kind : 'etc', done: t <= now, fromMin: f, ...(it.url ? {url: String(it.url)} : {}), ...(it.place ? {place: hmoCut(it.place, 40)} : {}), ...(it.reason ? {reason: hmoCut(it.reason, 80)} : {}), ...(it.ref >= 0 ? {ref: it.ref} : {})});
  }
  blocks.sort((a, b) => a.fromMin - b.fromMin || b.width - a.width);
  const next = blocks.find(b => b.fromMin > now) || null;
  const workEnd = workEndMin === null ? hmoN(workEndH) * 60 : hmoN(workEndMin);
  return {
    blocks: blocks.map(({fromMin, ...b}) => b), allDay, outside,
    ticks: Array.from({length: hmoN(endH) - hmoN(startH) + 1}, (_, i) => ({h: hmoN(startH) + i, left: pct(s + i * 60)})),
    lunch: {left: pct(720), width: +(pct(780) - pct(720)).toFixed(2)},
    now: {left: pct(now), label: hmoHm(((now % 1440) + 1440) % 1440), inRange: now >= s && now <= e, edge: now <= s + span * 0.04 ? 'l' : now >= e - span * 0.04 ? 'r' : ''},
    next: next ? {label: next.label, inMin: next.fromMin - now} : null,
    leftMin: now < workEnd && (now >= s || workEndMin !== null) ? workEnd - now : 0,
  };
}

/**
 * 하루 띠의 빈 시간(v1.82): 근무 시간(startMin~endMin) 안에서 시간이 정해진 일정이 없는 구간. 점심(12~13시)은 비우지 않은 시간으로 본다.
 * 오늘이면 nowMin 뒤(30분 단위 올림)만 센다. 내 종일 부재(휴가·출장)가 있으면 빈 시간이 없다고 돌려준다.
 */
export function homeFreeGaps(items = [], {startMin = 540, endMin = 1080, nowMin = null, minMin = 30, step = 30, lunch = true} = {}) {
  const list = (Array.isArray(items) ? items : []).filter(Boolean);
  if (list.some(it => it.allDay && it.kind === 'away')) return [];
  const busy = lunch ? [[720, 780]] : [];
  for (const it of list) {
    if (it.allDay) continue;
    const f = hmoMin(it.from); if (f === null) continue;
    const t0 = hmoMin(it.to); busy.push([f, t0 !== null && t0 > f ? t0 : f + 30]);
  }
  busy.sort((a, b) => a[0] - b[0]);
  const st = Math.max(1, hmoN(step) || 30), s = hmoN(startMin), e = hmoN(endMin);
  let cur = nowMin === null || !Number.isFinite(Number(nowMin)) ? s : Math.max(s, Math.ceil(Number(nowMin) / st) * st);
  const out = [];
  for (const [f, t] of busy) {
    if (t <= cur) continue;
    if (f >= e) break;
    if (Math.min(f, e) - cur >= minMin) out.push([cur, Math.min(f, e)]);
    cur = Math.max(cur, t);
  }
  if (e - cur >= minMin) out.push([cur, e]);
  return out.map(([a, b]) => ({from: hmoHm(a), to: hmoHm(b), min: b - a}));
}

/**
 * 하루 띠의 한 시각에 걸린 것: 내 일정(m)·자리 비움(a)·근무(w)·자원(r)과 빈 시간. 칸은 {id, k, who, name, f, t}(분, 끝은 넣지 않음), who는 사람마다 다른 값.
 * 확인하지 못한 것(sched·team이 거짓)은 없다고 하지 않는다. at은 걸린 칸의 id.
 */
export function homeRailAtMin(min, {spans = [], free = [], sched = true, team = true} = {}) {
  const m = Math.trunc(hmoN(min)), hit = spans.filter(x => x.f <= m && m < x.t), of = k => hit.filter(x => x.k === k), gap = free.findIndex(g => g[0] <= m && m < g[1]);
  const people = k => { const u = [...new Map(of(k).map(x => [x.who, x.name])).values()]; return u.length ? `${u.length}명(${u.slice(0, 3).join('·')}${u.length > 3 ? ` 외 ${u.length - 3}` : ''})` : ''; };
  const mine = of('m'), away = people('a'), work = people('w'), res = of('r').length;
  return {time: hmoHm(m), at: [...hit.map(x => x.id), ...(gap >= 0 ? ['g.' + gap] : [])], text: [
    mine.length ? mine[0].name + (mine.length > 1 ? ` 외 ${mine.length - 1}건` : '') : !sched ? '내 일정 확인 전' : gap >= 0 ? '비어 있음' : '내 일정 없음',
    away ? '부재 ' + away : team ? '부재자 없음' : '부재 확인 전', work ? '근무 ' + work : '', res ? `자원 ${res}건` : ''].filter(Boolean).join(' · ')};
}

/** 하루 띠 위의 위치(0~100%)를 시각(분)으로. 30분 단위로 내린다. */
export function homeRailMinute(pct, {startMin = 480, endMin = 1140, step = 30} = {}) {
  const p = Math.min(100, Math.max(0, Number(pct) || 0)), s = hmoN(startMin), e = Math.max(s + 60, hmoN(endMin));
  const m = s + (e - s) * p / 100, st = Math.max(1, hmoN(step) || 30);
  return Math.min(e - st, Math.floor(m / st) * st);
}

/** 자리 비움 한 줄: '(이름) 출장 · (이름) 휴가 외 2명' */
export function homeAwayLine(people = [], max = 3) {
  const p = (Array.isArray(people) ? people : []).filter(x => x && x.name);
  if (!p.length) return '';
  const head = p.slice(0, Math.max(1, hmoN(max))).map(x => `${x.name} ${String(x.label || '').replace(/^(관내|관외)/, '').trim()}`.trim());
  return head.join(' · ') + (p.length > head.length ? ` 외 ${p.length - head.length}명` : '');
}

const HMO_DOW = '일월화수목금토';
/** 오늘의 요일·주말 여부와 다음 평일. 그룹웨어 휴일 기록은 기념일일 수 있어 쉬는 날로 단정하지 않고 이름만 전달한다. */
export function homeDayInfo({date = '', holidays = []} = {}) {
  const none = {date: '', dow: '', weekend: false, holiday: '', next: '', nextLabel: '', label: ''};
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date))) return none;
  const ms = Date.parse(date + 'T00:00:00Z');
  if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 10) !== date) return none;
  const d8 = date.replace(/-/g, '');
  const holiday = (Array.isArray(holidays) ? holidays : []).filter(h => h && String(h.date || '').replace(/-/g, '').slice(0, 8) === d8).map(h => hmoCut(h.title || '휴일', 20)).join(' · ');
  const w = new Date(ms).getUTCDay();
  let next = '';
  for (let i = 1; i <= 7 && !next; i++) { const n = new Date(ms + i * 86400000), nw = n.getUTCDay(); if (nw !== 0 && nw !== 6) next = n.toISOString().slice(0, 10); }
  const nextLabel = next ? `${Number(next.slice(5, 7))}/${Number(next.slice(8, 10))}(${HMO_DOW[new Date(next + 'T00:00:00Z').getUTCDay()]})` : '';
  return {date, dow: HMO_DOW[w], weekend: w === 0 || w === 6, holiday, next, nextLabel, label: `${Number(date.slice(5, 7))}월 ${Number(date.slice(8, 10))}일 ${HMO_DOW[w]}요일`};
}

/** 오늘 목록에서 자리 비운 사람과 휴일·시간외로 일하는 사람을 나눠 센다(나는 빼고, 한 사람은 한 번). 홈·비서 대화·브리핑이 같은 수를 말하게 한다. */
export function homeAwayCount(list) {
  const key = x => x.emp ? 'id:' + String(x.emp) : 'name:' + String(x.name || '') + '\u0000' + String(x.dept || '');
  const on = (Array.isArray(list) ? list : []).filter(x => x && !x.mine), duty = x => x.kind === 'ot' || x.kind === 'swap';
  return {away: new Set(on.filter(x => !duty(x)).map(key)).size, duty: new Set(on.filter(duty).map(key)).size};
}
/** 비서가 먼저 건네는 브리핑(조회된 숫자만 문장으로 옮긴다. 값이 null이면 '확인 불가'로 남긴다). */
export function homeBriefing({urgent = 0, total = 0, wait = 0, events = 0, away = null, unread = null, leave = '', refN = 0, weekend = false, nextLabel = '', gaps = false, first = ''} = {}) {
  const u = hmoN(urgent), t = hmoN(total);
  let lead = u ? `즉시 확인할 업무가 ${u}건 있습니다.` : t ? `긴급 업무는 없고, 처리·확인할 일이 ${t}건 있습니다.` : gaps ? '확인된 처리할 일은 없습니다.' : '지금 처리할 일이 없습니다.';
  if (weekend) lead = '주말입니다. ' + lead + (!u && t && nextLabel ? ` 다음 평일 ${nextLabel}에 이어서 보셔도 됩니다.` : '');
  const facts = [
    {id: 'schedule', label: '오늘 그룹웨어 일정 (구글 제외)', value: events == null ? '확인 불가' : `${hmoN(events)}건`, tone: 'info'},
    {id: 'away', label: '부재', value: away === null || away === undefined ? '확인 불가' : `${hmoN(away)}명`, tone: 'info'},
    {id: 'mail', label: '미확인 메일', value: unread === null || unread === undefined ? '확인 불가' : `${hmoN(unread)}건`, tone: hmoN(unread) ? 'todo' : 'info'},
    {id: 'wait', label: '대기 중', value: `${gaps ? '확인된 ' : ''}${hmoN(wait)}건`, tone: 'info'},
    {id: 'ref', label: '부서 참고', value: `${gaps ? '확인된 ' : ''}${hmoN(refN)}건`, tone: 'info'},
    {id: 'leave', label: '잔여 연차', value: leave ? String(leave) : '확인 불가', tone: 'info'},
  ];
  return {lead, first: first ? hmoCut(first, 60) : '', note: gaps ? '일부 자료를 조회하지 못해 확인된 범위만 알려 드립니다.' : '', tone: gaps ? 'warn' : u ? 'urgent' : t ? 'todo' : 'ok', facts};
}

/**
 * 홈 '핵심 4'의 근태·연차 한 줄(v1.23, v1.25 바꿈). 시각은 화면 쪽에서 HH:MM으로 바꿔 넘긴다.
 * v1.25: 출근 지문이 없는 것은 말하지 않는다(지문은 시간외·휴일근무 날만 확인한다). 출근 지문이 있고 퇴근 전이면 nowMin(한국 시각, 분)으로 출근 뒤 지난 시간을 센다.
 * remaining이 null이면 남은 연차는 빼고(근태 화면 '오늘 근태'용), 조회하지 못한 값은 '확인 불가'로 남긴다.
 */
/**
 * v1.81 홈 맨 위 한 문장: 인사 대신 지금 상황. 기한 지남 → 급함 → 개인 기한 지남 → 남은 일 → 없음.
 * overdue는 urgent에 포함된 수(그룹웨어 기한 지남), personalLate는 개인 할 일 기한 지남 수.
 */
export function homeHeadline({loading = false, error = false, overdue = 0, urgent = 0, total = 0, personalLate = 0, personalToday = 0, taskGaps = false, weekend = false, nextLabel = ''} = {}) {
  if (error) return {text: '그룹웨어 자료를 조회하지 못했습니다', tone: 'warn'};
  if (loading) return {text: '그룹웨어 자료를 조회 중입니다', tone: 'info'};
  const o = hmoN(overdue), u = hmoN(urgent), p = hmoN(personalLate), t = hmoN(total), pt = hmoN(personalToday);
  const gap = taskGaps ? ' (일부 자료 미확인)' : '';
  if (o) return {text: `기한 경과 업무 ${o}건이 있습니다${gap}`, tone: 'urgent'};
  if (u) return {text: `즉시 처리 업무 ${u}건이 있습니다${gap}`, tone: 'urgent'};
  if (p) return {text: `기한 경과 개인 할 일 ${p}건이 있습니다${gap}`, tone: 'urgent'};
  // 홈 '먼저 할 일'은 개인 오늘 마감도 고르므로 제목 숫자에도 넣고, 출처별로 나눠 적는다.
  const split = t && pt ? ` (그룹웨어 ${t} · 개인 오늘 마감 ${pt})` : pt ? ' (개인 오늘 마감)' : '';
  if (t || pt) return {text: `처리·확인할 일 ${t + pt}건이 있습니다${split}${weekend && nextLabel ? ` · 다음 평일 ${nextLabel}에 이어서 보셔도 됩니다` : ''}${gap}`, tone: taskGaps ? 'warn' : 'todo'};
  return {text: taskGaps ? '확인된 처리할 일이 없습니다 (일부 자료 미확인)' : '지금 처리할 일이 없습니다', tone: taskGaps ? 'warn' : 'ok'};
}
/** v1.81 홈 '오늘 현황' 예산 줄 한 줄(큰 숫자 대신). */
export function homeBudgetLine({unknown = false, why = '', cards = null, money = String, pct = x => Number(x).toFixed(2) + '%', deadline = null} = {}) {
  if (unknown) return {text: (why === 'expired' ? '로그인이 끝나 ' : why === 'error' ? '그룹웨어에서 자료를 받지 못해 ' : '') + '예산 자료를 확인하지 못했습니다', tone: 'warn'};
  if (!cards || cards.empty) return {text: '관심 사업 없음 · 예산 화면에서 별표로 추가', tone: 'info'};
  const t = cards.total;
  if (!t && (cards.items || []).length && cards.items.every(x => x.label === '자료 없음')) return {text: '올해 예산 자료가 아직 그룹웨어에 없습니다', tone: 'info'};
  if (!t && (cards.items || []).some(x => x.gone)) return {text: '올해 예산에 없는 사업·세목 포함 · 예산 화면에서 재선택', tone: 'warn'};
  if (!t && cards.items.every(x => x.wait)) return {text: '추가한 사업은 다음 새로고침 시 반영', tone: 'info'};
  if (!t) return {text: '관심 사업 예산을 조회하지 못했습니다', tone: 'warn'};
  const parts = [`집행 ${pct(t.rate)}`];
  if (deadline && deadline.label) parts.push(deadline.label); // v1.109.3: 올해 경과율 대신 회계마감(12/15)까지 남은 영업일
  parts.push(`잔액 ${money(t.left)}`);
  if (t.count > 1) parts.push(`사업 ${t.count}개 합계`);
  if (cards.failed) parts.push(`${cards.failed}개 사업 미확인`);
  const over = (cards.items || []).some(x => x.state === 'over'), closing = !!deadline && deadline.phase === 'inner' && t.left > 0;
  return {text: parts.join(' · '), tone: over ? 'urgent' : closing || cards.failed ? 'warn' : 'info'};
}
export function homeAttendanceLine({come = '', leave = '', error = false, workday = true, remaining = '', check = 0, nowMin = null, hours = '', overtime = []} = {}) {
  const parts = [], m = hmoMin(come), l = hmoMin(leave);
  if (error) parts.push('오늘 출퇴근 기록 확인 불가');
  else {
    if (!workday && !come && !leave) parts.push('오늘은 근무일이 아닙니다');
    if (come) parts.push(`출근 ${come}`);
    if (leave) parts.push(`퇴근 ${leave}`);
    else if (m !== null && Number.isFinite(nowMin) && nowMin >= m) { const d = Math.round(nowMin) - m; parts.push(`출근 후 ${d >= 60 ? Math.floor(d / 60) + '시간' + (d % 60 ? ' ' + (d % 60) + '분' : '') : d + '분'}`); }
    if (l !== null && m !== null && l > m) { const d = l - m; parts.push(`출근부터 ${Math.floor(d / 60)}시간${d % 60 ? ' ' + (d % 60) + '분' : ''}`); }
  }
  // v1.113: 지금 승인된 시간외 근무 중이면 종료 시각과 남은 시간을 보인다('근무 시간 09:00~18:00 (끝남)'만 보이던 것).
  const ot = Number.isFinite(nowMin) ? (Array.isArray(overtime) ? overtime : []).find(o => o && Number.isFinite(o.from) && Number.isFinite(o.end) && o.from <= nowMin && nowMin < o.end) : null;
  if (ot) {
    const left = Math.ceil(ot.end - nowMin), e = Math.min(ot.end, 1440) % 1440;
    parts.push(`연장근무 ${String(Math.floor(e / 60)).padStart(2, '0')}:${String(e % 60).padStart(2, '0')}까지 ${left >= 60 ? Math.floor(left / 60) + '시간' + (left % 60 ? ' ' + (left % 60) + '분' : '') : left + '분'} 남음`);
  }
  if (remaining !== null) parts.push(remaining ? `잔여 연차 ${remaining}` : '잔여 연차 확인 불가');
  if (hmoN(check)) parts.push(`확인할 근태 ${hmoN(check)}건`);
  // v1.81: 출근 전 등 보일 것이 없으면 줄이 비지 않게 근무 시간을 보인다('출근 기록 없음'이라고 단정하지 않는다).
  const endMin = hmoMin(String(hours || '').split('~')[1] || '');
  if (!parts.length && hours) parts.push(`근무 시간 ${hours}${workday && endMin !== null && Number.isFinite(nowMin) && nowMin >= endMin ? ' (종료)' : ''}`);
  return {text: parts.join(' · '), tone: hmoN(check) ? 'todo' : 'info', live: !error && !leave && m !== null};
}
/** 금액을 짧게: 1.2억 · 6,124만 · 8,500원 (화면 한 줄에 여러 사업을 놓을 때 쓴다) */
export function homeMoneyShort(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return '-';
  const a = Math.abs(v), sign = v < 0 ? '-' : '';
  if (a >= 1e8) return sign + (Math.round(a / 1e7) / 10).toString().replace(/\.0$/, '') + '억';
  if (a >= 1e4) return sign + Math.round(a / 1e4).toLocaleString('ko-KR') + '만';
  return sign + Math.round(a).toLocaleString('ko-KR') + '원';
}

/**
 * v1.47 홈 '내 담당사업 예산 집행률' 카드. projects는 수집기가 읽은 관심 사업 예산(누계)이고 홈은 새로 조회하지 않는다.
 * 사업마다 rows[0]이 그 사업(또는 단위사업) 합계다. 표시 문구는 예산 과목표와 같은 budgetFlag를 쓴다.
 * nameOf(p)가 있으면 사업 이름을 그것으로 만든다.
 */
export function homeBudgetCards(projects = [], elapsedPct = null, nameOf = null) { // elapsedPct는 예전 호출 모양을 지키려고 받기만 한다(v1.109.3: 직선 시간 기준을 쓰지 않는다)
  const list = (Array.isArray(projects) ? projects : []).filter(Boolean);
  const r1 = x => Math.round(x * 10) / 10;
  const items = list.map((p, i) => {
    const name = (typeof nameOf === 'function' && nameOf(p)) || p.label || p.filter || p.project || `사업 ${i + 1}`;
    const base = {key: `${p.project || ''}|${p.filter || ''}`, project: p.project || '', filter: p.filter || '', name: hmoCut(name, 40)};
    if (p.wait) return {...base, state: 'error', wait: true, label: '조회 전', tip: '방금 추가한 항목입니다. 다음 새로고침 때 읽습니다'};
    // 사업 전체를 담은 항목은 rows[0]이 첫 번째 관(款)일 뿐이라 사업 합계(total)를 쓴다
    const top = p.error || !Array.isArray(p.rows) ? null : !p.filter && p.total && Number.isFinite(Number(p.total.budget)) ? p.total : p.rows[0] || null;
    const budget = top ? Number(top.budget) : NaN, executed = top ? Number(top.executed) : NaN;
    if (!p.error && Array.isArray(p.rows) && !p.rows.length && !top) return Number(p.rowCount) > 0 ? {...base, state: 'error', gone: true, label: `${p.h ? '세목' : '단위사업'} 없음`, tip: `${p.year ? p.year + '년 ' : ''}예산에 이 ${p.h ? '세목이' : '단위사업이'} 없습니다. 예산 화면에서 다시 골라 주세요`} : {...base, state: 'error', label: '자료 없음', tip: `${p.year ? p.year + '년 ' : ''}예산 자료가 아직 그룹웨어에 없습니다`};
    if (!top || !Number.isFinite(budget) || !Number.isFinite(executed)) return {...base, state: 'error', label: '조회 실패', tip: '이 사업의 예산을 조회하지 못했습니다'};
    if (!(budget > 0)) return {...base, state: 'error', label: '예산 0원', budget, executed, tip: '조회된 예산이 0원이라 집행률을 계산할 수 없습니다'};
    const left = budget - executed, rate = budgetRate(executed, budget);
    const flag = budgetFlag({budget, executed, balance: left});
    const state = {urgent: 'over', check: 'full', tag: 'spent'}[flag?.tone] || 'ok';
    const label = flag?.label || '집행 중';
    return {...base, state, label, budget, executed, left, rate, leftRate: r1(Math.max(0, left) / budget * 100), tip: ''};
  });
  // 사업 전체나 단위사업과 그 안의 것을 함께 담았으면 합계에는 큰 쪽만 넣는다(예산 화면 '내 사업'과 같은 계산).
  const at = items.map((x, i) => i).filter(i => items[i].state !== 'error'), inside = budgetInside(at.map(i => ({project: items[i].project, filter: items[i].filter, rows: list[i].rows})));
  const read = at.map(i => items[i]), ok = read.filter((x, i) => !inside[i]);
  const budget = ok.reduce((s, x) => s + x.budget, 0), executed = ok.reduce((s, x) => s + x.executed, 0);
  const total = ok.length && budget > 0 ? {budget, executed, left: budget - executed, rate: budgetRate(executed, budget), count: ok.length} : null;
  return {empty: !list.length, items, total, failed: items.filter(x => x.state === 'error' && !x.wait).length};
}

/**
 * v1.47 홈 '잔여 연차' 고리 그림. lv는 수집기가 읽은 개인연차현황(granted·used·remaining·balances·breakdown).
 * 유형별 남은 값(balances)은 결재 중 차감 전 값이므로, 그림은 [유형별 남은 연차 + 사용]으로 그리고 결재 중은 따로 알린다.
 * 확인하지 못한 값은 0으로 채우지 않고 ok:false 또는 segs에서 뺀다.
 */
export function homeLeaveRing(lv) {
  const n = v => (v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
  const granted = n(lv && lv.granted), remaining = n(lv && lv.remaining), used = n(lv && lv.used);
  if (granted === null || !(granted > 0) || remaining === null) return {ok: false, remaining, granted, used, segs: [], pending: 0};
  const b = (lv && lv.balances) || {}, typed = ['basic', 'reward', 'change'].map(k => [k, n(b[k])]);
  const typedKnown = typed.every(([, v]) => v !== null);
  const pending = Math.max(0, n(lv && lv.breakdown && lv.breakdown.inApproval) || 0);
  const labels = {basic: '기본연차', reward: '보상휴가', change: '대체휴가'};
  const segs = [];
  let left = 0;
  if (typedKnown) {
    for (const [k, v] of typed) { const d = Math.max(0, v); left += d; if (d > 0) segs.push({key: k, label: labels[k], days: d}); }
  } else { left = Math.max(0, remaining + pending); if (left > 0) segs.push({key: 'basic', label: '잔여 연차', days: left}); }
  const spent = Math.max(0, granted - left);
  if (spent > 0) segs.push({key: 'used', label: '사용', days: spent});
  const sum = segs.reduce((s, x) => s + x.days, 0) || 1;
  let acc = 0;
  for (const s of segs) { s.pct = s.days / sum * 100; s.from = acc; acc += s.pct; }
  return {ok: true, remaining, granted, used: used === null ? spent : used, pending, typed: typedKnown, segs, usedRate: Math.round(Math.min(100, Math.max(0, (granted - Math.max(0, remaining)) / granted * 100)) * 10) / 10};
}

/**
 * 올해 월별 휴가 사용(승인 완료 / 아직 안 지남 / 결재 중). history 항목은 start(YYYYMMDD)·days·approved.
 * 다음 승인 휴가 한 건(next)도 함께 돌려준다. today는 YYYY-MM-DD 또는 YYYYMMDD.
 */
export function homeLeaveMonths(history = [], year = '', today = '', nowHm = '') {
  const y = String(year || String(today).replace(/-/g, '').slice(0, 4));
  const t = String(today || '').replace(/-/g, '').slice(0, 8);
  const months = Array.from({length: 12}, (_, i) => ({m: i + 1, done: 0, planned: 0, pending: 0}));
  let next = null;
  for (const u of Array.isArray(history) ? history : []) {
    const s = String(u && u.start || '').replace(/\D/g, '').slice(0, 8), days = Number(u && u.days);
    if (s.length < 8 || s.slice(0, 4) !== y || !Number.isFinite(days) || days <= 0) continue;
    const row = months[Number(s.slice(4, 6)) - 1];
    // v1.113: 오늘 안에 이미 끝난 시간 단위 휴가(예: 09:00~10:00)는 '다음 휴가'가 아니라 사용 완료다.
    const e8 = String(u.end || '').replace(/\D/g, '').slice(0, 8), eTm = String(u.endTime || '').replace(/\D/g, '').slice(0, 4), nh = String(nowHm || '').replace(/\D/g, '').slice(0, 4);
    const over = !!t && s === t && (!e8 || e8 === t) && eTm.length === 4 && nh.length === 4 && eTm <= nh;
    if (!u.approved) row.pending += days;
    else if (t && s >= t && !over) { row.planned += days; if (!next || s < next.start) next = {start: s, days, kind: String(u.kind || '휴가')}; }
    else row.done += days;
  }
  const max = Math.max(1, ...months.map(x => x.done + x.planned + x.pending));
  return {months, max, next, any: months.some(x => x.done + x.planned + x.pending > 0)};
}

/**
 * 원장의 '사용'과 월별 합계가 다른 까닭. 신청일이 없는 내역(엑셀업로드 등)·다른 해 내역은 달에 넣을 수 없어 월별 그림에서 빠진다.
 * {gap 전체 차이, undated {days, count, titles}, other 설명되지 않은 나머지}. 차이가 없거나 원장을 확인하지 못했으면 null.
 */
export function homeLeaveGap(lv, year = '') {
  if (!lv || !Array.isArray(lv.history) || lv.used === null || lv.used === undefined || !Number.isFinite(Number(lv.used))) return null;
  const y = String(year || lv.year || ''), r4 = x => Math.round(x * 100000) / 100000;
  let shown = 0; const undated = {days: 0, count: 0, titles: []};
  for (const u of lv.history) {
    const s = String(u && u.start || '').replace(/\D/g, '').slice(0, 8), days = Number(u && u.days);
    if (!Number.isFinite(days) || days <= 0) continue;
    if (s.length === 8 && s.slice(0, 4) === y) { shown += days; continue; }
    undated.days += days; undated.count++;
    const t = String(u.title || u.kind || '').trim(); if (t && !undated.titles.includes(t)) undated.titles.push(t);
  }
  const gap = r4(Number(lv.used) - shown), other = r4(gap - undated.days);
  if (Math.abs(gap) < 0.001) return null;
  undated.days = r4(undated.days);
  return {gap, undated, other: Math.abs(other) < 0.001 ? 0 : other, partial: Number.isFinite(Number(lv.usedCount)) && Number(lv.usedCount) > lv.history.length};
}

// ---- 왼쪽 메뉴 순서·숨기기와 숫자·G 단축키 ----
/** 기본 순서(VIEWS 앞 9개와 같다). 홈은 맨 위, 설정은 맨 아래에 고정이고 나머지는 옮기거나 숨길 수 있다. */
export const NAV_MENU = ['home', 'monitor', 'today', 'calendar', 'attendance', 'budget', 'approval', 'policy', 'settings'];
export const NAV_MOVABLE = NAV_MENU.slice(1, -1);
/** 저장한 순서·숨김을 적용한다. ids 는 화면에 보이는 순서이며 숫자 단축키가 이 순서를 따른다. 모르는 id 는 버리고 새로 생긴 메뉴는 뒤에 붙는다. */
export function navMenuModel(st = {}) {
  const saved = Array.isArray(st.navOrder) ? st.navOrder.filter((v, i, a) => NAV_MOVABLE.includes(v) && a.indexOf(v) === i) : [];
  const order = [...saved, ...NAV_MOVABLE.filter(v => !saved.includes(v))];
  const hidden = NAV_MOVABLE.filter(v => Array.isArray(st.navHidden) && st.navHidden.includes(v));
  return {order, hidden, ids: ['home', ...order.filter(v => !hidden.includes(v)), 'settings'], custom: hidden.length > 0 || order.join() !== NAV_MOVABLE.join()};
}
/** G 를 누른 다음 글자(e.code)로 여는 번호 없는 화면. */
export const NAV_GO = {KeyM: 'mail', KeyN: 'notifications', KeyB: 'bbs', KeyD: 'docs', KeyP: 'people', KeyS: 'search', KeyT: 'mytodo', KeyL: 'board', KeyR: 'resource', KeyC: 'gcal', KeyY: 'gsync', KeyO: 'overview', KeyW: 'report', KeyV: 'briefing', KeyK: 'kpi'};

// ---- v1.53.0 개인화: 시작 화면·홈 구성·근무시간 -------------------------------------------------
export const HOME_START_VIEWS = ['home', 'today', 'calendar', 'attendance', 'budget', 'approval', 'last'];
/** 홈에서 끌 수 있는 구역. 먼저 할 일과 오늘 현황은 홈의 뼈대라 끌 수 없다. */
export const HOME_CARDS = [['live', '업무 현황'], ['signals', '유의 사항'], ['budget', '예산 집행률'], ['today', '오늘 일정 막대'], ['resources', '오늘 자원 예약'], ['leave', '잔여 연차'], ['weather', '날씨'], ['policy', '정책 동향'], ['news', '관련 뉴스'], ['chat', '비서에게 묻기']];
/** 근무시간 설정(HH:MM)을 검증해 돌려준다. 형식이 틀리거나 종료가 시작보다 이르면 기본 09:00~18:00. */
export function homeWorkHours(st = {}) {
  const ok = v => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v), m = v => Number(v.slice(0, 2)) * 60 + Number(v.slice(3));
  const s = st && ok(st.workStart) ? st.workStart : '09:00', e = st && ok(st.workEnd) ? st.workEnd : '18:00';
  return m(e) - m(s) >= 60 ? {start: s, end: e, startMin: m(s), endMin: m(e), custom: s !== '09:00' || e !== '18:00'} : {start: '09:00', end: '18:00', startMin: 540, endMin: 1080, custom: false};
}
/** 숨긴 홈 구역 id 목록(알려진 id만, 중복 제거). */
export function homeHiddenCards(st = {}) {
  const ids = new Set(HOME_CARDS.map(c => c[0]));
  return [...new Set(Array.isArray(st && st.homeHide) ? st.homeHide.filter(x => ids.has(x)) : [])];
}
/** 추천 질문 맨 앞에 둘 시간대 질문: 퇴근 1시간 전부터 퇴근 점검, 출근 후 2시간까지 아침 브리핑. 근무일이 아니면 없음. */
export function homeTimedQuestion(nowMin, wh, workday = true) {
  if (!workday || !Number.isFinite(nowMin) || !wh) return '';
  if (nowMin >= wh.endMin - 60 && nowMin < wh.endMin + 120) return '퇴근 전 점검해줘';
  if (nowMin >= wh.startMin - 30 && nowMin < wh.startMin + 120) return '아침 브리핑 해줘';
  return '';
}

// ---- v1.282.0 홈 화면 레이아웃 커스텀(순수 함수) ------------------------------------------------
export const HOME_LAYOUT_ZONES = ['top', 'left', 'right', 'bottom'];
export const HOME_LAYOUT_RATIOS = [['wide-left', '왼쪽 넓게'], ['equal', '같게'], ['wide-right', '오른쪽 넓게'], ['single', '한 열']];
/** [id, 표시 이름, 필수 여부(true면 숨김 불가, 이동은 가능)] */
export const HOME_LAYOUT_WIDGETS = [
  ['live', '예정 일정 · 내 결재', false],
  ['first', '우선 처리 업무', true],
  ['core', '오늘 현황', true],
  ['signals', '메일 · 유의 사항', false],
  ['budget', '예산 집행률', false],
  ['today', '근태 · 자원 일정', false],
  ['leave', '잔여 연차', false],
  ['weather', '날씨', false],
  ['news', '관련 뉴스', false],
  ['policy', '정책 동향', false],
  ['chat', '비서에게 묻기', false],
];
export const HOME_LAYOUT_DEFAULT = Object.freeze({
  ratio: 'wide-left',
  top: Object.freeze(['live']),
  left: Object.freeze(['first', 'core', 'signals', 'budget', 'chat', 'policy']),
  right: Object.freeze(['today', 'leave', 'weather', 'news']),
  bottom: Object.freeze([]),
});
export const HOME_LAYOUT_PRESETS = Object.freeze({
  default: {label: '기본', layout: HOME_LAYOUT_DEFAULT},
  schedule: {label: '일정 중심', layout: {ratio: 'equal', top: ['today', 'live'], left: ['first', 'core', 'signals', 'chat'], right: ['leave', 'budget', 'weather', 'news'], bottom: ['policy']}},
  focus: {label: '한 열', layout: {ratio: 'single', top: ['first', 'core', 'today', 'live', 'signals', 'budget', 'leave', 'weather', 'news', 'policy', 'chat'], left: [], right: [], bottom: []}},
});
const hmoWidgetSet = new Set(HOME_LAYOUT_WIDGETS.map(w => w[0]));
const hmoRatioSet = new Set(HOME_LAYOUT_RATIOS.map(r => r[0]));
/** 저장된 홈 레이아웃을 검증·정규화한다. 빠진 위젯은 기본 영역 뒤에 채우고 중복·미지 id는 버린다. */
export function homeLayoutClean(raw) {
  const out = {ratio: hmoRatioSet.has(raw && raw.ratio) ? raw.ratio : HOME_LAYOUT_DEFAULT.ratio, top: [], left: [], right: [], bottom: []};
  const seen = new Set();
  if (raw && typeof raw === 'object') {
    for (const z of HOME_LAYOUT_ZONES) {
      const list = Array.isArray(raw[z]) ? raw[z] : [];
      for (const id of list) {
        if (typeof id === 'string' && hmoWidgetSet.has(id) && !seen.has(id)) { seen.add(id); out[z].push(id); }
      }
    }
  }
  for (const z of HOME_LAYOUT_ZONES) {
    for (const id of HOME_LAYOUT_DEFAULT[z]) {
      if (!seen.has(id)) { seen.add(id); out[z].push(id); }
    }
  }
  return out;
}
export function homeLayoutIsDefault(raw) {
  const cur = homeLayoutClean(raw);
  if (cur.ratio !== HOME_LAYOUT_DEFAULT.ratio) return false;
  return HOME_LAYOUT_ZONES.every(z => cur[z].length === HOME_LAYOUT_DEFAULT[z].length && cur[z].every((id, i) => id === HOME_LAYOUT_DEFAULT[z][i]));
}
/** 위젯 id를 toZone의 toIndex(생략 시 맨 끝)로 옮긴 새 레이아웃을 돌려준다. */
export function homeLayoutMove(raw, id, toZone, toIndex = null) {
  const cur = homeLayoutClean(raw);
  if (!hmoWidgetSet.has(id) || !HOME_LAYOUT_ZONES.includes(toZone)) return cur;
  let fromZone = '', fromIdx = -1;
  for (const z of HOME_LAYOUT_ZONES) {
    const i = cur[z].indexOf(id);
    if (i >= 0) { fromZone = z; fromIdx = i; cur[z].splice(i, 1); break; }
  }
  const list = cur[toZone];
  let idx = toIndex === null || toIndex === undefined ? list.length : Math.max(0, Math.min(list.length, Math.trunc(Number(toIndex) || 0)));
  if (fromZone === toZone && fromIdx >= 0 && toIndex !== null && toIndex !== undefined && fromIdx < toIndex) idx = Math.max(0, idx - 1);
  list.splice(idx, 0, id);
  return cur;
}
/** 같은 영역 안에서 위젯을 위(-1)·아래(+1)로 한 칸 옮긴다. */
export function homeLayoutStep(raw, id, dir = 1) {
  const cur = homeLayoutClean(raw);
  const d = dir < 0 ? -1 : 1;
  for (const z of HOME_LAYOUT_ZONES) {
    const i = cur[z].indexOf(id);
    if (i < 0) continue;
    const j = i + d;
    if (j < 0 || j >= cur[z].length) return cur;
    [cur[z][i], cur[z][j]] = [cur[z][j], cur[z][i]];
    return cur;
  }
  return cur;
}
/** 화면에 보이는 카드 기준으로 위(-1)·아래(+1) 한 칸. 구역 끝이면 이웃 구역(위→왼쪽→오른쪽→아래)으로 넘어간다. */
export function homeLayoutNudge(raw, id, dir, hidden = []) {
  const cur = homeLayoutClean(raw), d = dir < 0 ? -1 : 1, off = new Set(hidden);
  const zi = HOME_LAYOUT_ZONES.findIndex(z => cur[z].includes(id));
  if (zi < 0) return cur;
  const zone = HOME_LAYOUT_ZONES[zi], seen = cur[zone].filter(x => x === id || !off.has(x)), other = seen[seen.indexOf(id) + d];
  if (other) return homeLayoutMove(cur, id, zone, cur[zone].indexOf(other) + (d > 0 ? 1 : 0));
  const next = HOME_LAYOUT_ZONES[zi + d];
  return next ? homeLayoutMove(cur, id, next, d > 0 ? 0 : null) : cur;
}
export function homeLayoutPreset(name) {
  const p = HOME_LAYOUT_PRESETS[name];
  return homeLayoutClean(p ? p.layout : HOME_LAYOUT_DEFAULT);
}

// ---------- briefing.mjs에서 옮김(R1 6단계): 홈: 내 상신문서 결재 지연, 퇴근 정리 ----------
// ---------------------------------------------------------------------------
// 홈: 내 상신문서 결재 지연, 퇴근 정리
// ---------------------------------------------------------------------------
// 내 상신문서 중 결재가 끝나지 않았는데 오래 머문 것. 상태 문구의 괄호 안 이름은 마지막으로 처리한 사람이고(막 올렸으면 나),
// 지금 결재할 사람은 approver 칸이다(2026-12-26 실제 자료: 결재 중 4건 모두 결재라인의 다음 사람, 끝난 216건은 빈칸). who 는 지금 차례인 사람이며 모르면 ''.
// receipts: 내가 접수해 결재가 도는 문서도 넣는다(업무 흐름).
// 결재중인지는 상신문서 목록의 상태 칩과 같은 기준(approvalStatus)으로 본다(상신대기·취소·삭제·부결은 아니다).
// age·days 는 근무일로 센다(주말, 법정 공휴일, holidays 로 받은 그룹웨어 휴일은 빼고). 내가 접수한 문서는 내가 올린 것이 아니라 뺀다.
export function stalledSubmitted(docs = [], now = new Date(), {days = 2, holidays = [], receipts = false} = {}) {
  const t0 = kstNow(now).date, today = dayNumber(t0), y = Number(t0.slice(0, 4));
  const off = new Set([...workHoursKrHolidays(`${y - 1}0101`, `${y}1231`), ...(Array.isArray(holidays) ? holidays : [])].map(h => String(h && h.date ? h.date : h).replace(/\D/g, '').slice(0, 8)));
  const workdays = from => { let n = 0; for (let i = Math.max(from, today - 400) + 1; i <= today; i++) { const x = new Date(i * 86400000), w = x.getUTCDay(); if (w && w !== 6 && !off.has(x.toISOString().slice(0, 10).replace(/-/g, ''))) n++; } return n; };
  const out = [];
  for (const d of Array.isArray(docs) ? docs : []) {
    if (!d || (d.form === '접수문서' && !receipts)) continue;
    const st = String(d.status || ''), info = approvalStatus(d);
    if (info.kind !== 'going') continue;
    const m = String(d.date || '').match(/^(\d{4}-\d{2}-\d{2})/);
    if (!m) continue;
    const age = workdays(dayNumber(m[1]));
    if (age < days) continue;
    out.push({docId: d.docId || '', title: String(d.title || '').slice(0, 80), docNo: d.docNo || '', form: d.form || '', status: st, who: String(d.approver || '').trim(), age, date: m[1], url: d.url || ''});
  }
  return out.sort((a, b) => b.age - a.age);
}
// 헤더 검색창 Enter: 업무 지시처럼 보이면 빠른 업무 실행(명령 콘솔), 아니면 통합검색.
export const looksLikeCommand = q => /(작성|기안|신청|예약|회신|답장)\s*(해\s*줘|해\s*주세요|하기|해)$|(작성|기안|신청|예약|회신|답장)\s*(해\s*줘|해\s*주세요)|올려\s*줘|만들어\s*줘|써\s*줘|보내\s*줘|확인해\s*줘|확인해\s*주세요|준비해\s*줘|보냈는지/.test(String(q || '').trim());
