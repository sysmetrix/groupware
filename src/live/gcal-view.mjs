// GW 비서 · 구글 캘린더 달력 화면의 계산(순수 함수). DOM·저장소를 쓰지 않는다.
//  - 확장이 구글 퍼가기 화면(월 보기, 아주 높은 창)에서 읽어 준 일정 문장을 일정 기록으로 바꾸고, 날짜 칸의 '일정 N개'와 맞는지 확인한다.
//    수가 하나라도 다르면 그 날은 '다 읽지 못한 날'로 남긴다(없는 일정을 없다고 하지 않기 위해).
//  - 월·주 화면의 배치(여러 날 막대의 줄, 겹치는 시간의 칸)와 빈 시간, 겹침을 계산한다.
// briefing.mjs 뒤에 이어 붙어 한 범위로 번들되므로 비공개 이름은 gv 접두, 내보내기 이름은 gviewXxx.
import {gsyncDates, gsyncKindOfTitle} from './gcal-sync.mjs';
const gvPad = n => String(n).padStart(2, '0');
const gvAt = d => Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8));
const gvYmd = t => new Date(t).toISOString().slice(0, 10).replace(/-/g, '');
const gvMin = hm => (/^\d{2}:\d{2}$/.test(hm || '') ? +hm.slice(0, 2) * 60 + +hm.slice(3) : null);
export const gviewShift = (d8, n) => gvYmd(gvAt(d8) + n * 86400000);
export const gviewDow = d8 => new Date(gvAt(d8)).getUTCDay();
export const gviewWeekStart = d8 => gviewShift(d8, -gviewDow(d8));
/** 달을 옮긴다. 옮긴 달에 그 날이 없으면 말일로 맞춘다(1/31 → 2/28). */
export function gviewShiftMonth(d8, n) {
  const y = +d8.slice(0, 4), m = +d8.slice(4, 6) - 1 + n, last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return gvYmd(Date.UTC(y, m, Math.min(+d8.slice(6, 8), last)));
}
/** 달력 칸(일요일 시작, 앞뒤 달의 날 포함, 4~6주). mk = YYYYMM */
export function gviewGridDays(mk) {
  const first = mk + '01', start = gviewWeekStart(first), last = gviewShift(gviewShiftMonth(first, 1), -1), out = [];
  for (let d = start; d <= last || out.length % 7; d = gviewShift(d, 1)) out.push(d);
  return out;
}

/** 일정 주소표(data-eventid): "일정ID 캘린더ID"를 base64로 감싼 값. 캘린더 ID의 뒷부분은 @g·@m·@v로 줄어 있다. */
export function gviewEid(eid) {
  try {
    const b = String(eid || '').replace(/-/g, '+').replace(/_/g, '/'), s = atob(b + '==='.slice((b.length + 3) % 4)), i = s.lastIndexOf(' ');
    return i > 0 ? {id: s.slice(0, i), cal: s.slice(i + 1).toLowerCase()} : {id: '', cal: ''};
  } catch { return {id: '', cal: ''}; }
}
const GV_DATE = '(\\d{4})년 (\\d{1,2})월 (\\d{1,2})일';
const GV_LONG = new RegExp(`^${GV_DATE} (\\d{2}:\\d{2})\\s*[~–-]\\s*${GV_DATE} (\\d{2}:\\d{2}), `);
const GV_TAIL = new RegExp(`, ${GV_DATE}(?:\\s*[~–-]\\s*(?:(\\d{4})년 )?(?:(\\d{1,2})월 )?(\\d{1,2})일)?$`);
/**
 * 일정 한 건의 문장 → {title, cal, place, start, end, from, to, allDay}. 모르는 모양이면 null.
 *  "09:00~12:00, 제목, 캘린더: 이름, 위치: 곳, 2026년 11월 29일" · "종일, … 2027년 1월 14일 – 25일" · "17:00, …"(시각만)
 *  "2026년 12월 13일 09:00~2026년 12월 14일 18:00, 제목, 캘린더: 이름, 위치 없음, "(여러 날, 시각 있음)
 */
export function gviewParseText(text) {
  let t = String(text || '').replace(/\s+/g, ' ').trim();
  if (!t) return null;
  const d = (y, m, x) => `${y}${gvPad(m)}${gvPad(x)}`, out = {title: '', cal: '', place: '', start: '', end: '', from: '', to: '', allDay: false};
  const long = t.match(GV_LONG);
  if (long) { out.start = d(long[1], long[2], long[3]); out.from = long[4]; out.end = d(long[5], long[6], long[7]); out.to = long[8]; t = t.slice(long[0].length).replace(/,\s*$/, ''); }
  else {
    const tail = t.match(GV_TAIL);
    if (!tail) return null;
    out.start = d(tail[1], tail[2], tail[3]);
    out.end = tail[6] ? d(tail[4] || tail[1], tail[5] || tail[2], tail[6]) : out.start;
    t = t.slice(0, tail.index);
    const head = t.match(/^(?:(종일)|(\d{2}:\d{2})(?:\s*[~–-]\s*(\d{2}:\d{2}))?), /);
    if (!head) return null;
    out.allDay = !!head[1]; out.from = head[2] || ''; out.to = head[3] || '';
    t = t.slice(head[0].length);
  }
  const body = t.match(/^(.*), 캘린더: (.+?), 위치(?: 없음|: (.*))$/) || t.match(/^(.*), 캘린더: ([^,]+)()$/); // 공휴일 캘린더에는 '위치'가 없다
  if (!body || out.end < out.start) return null;
  out.title = body[1].trim() || '(제목 없음)'; out.cal = body[2].trim(); out.place = (body[3] || '').trim();
  return out;
}
/**
 * 확장이 읽은 한 달 {items:[{t,e,d}], heads:[…]} → {events, days, missing, bad}
 * d는 그 일정이 놓인 날짜 칸 번호, heads는 칸마다의 "일정 3개, 12월 1일 (화요일)".
 * missing: 칸의 건수와 읽은 건수가 다른 날(YYYYMMDD). bad: 다른 달이 그려져 있음 등 믿을 수 없을 때의 이유.
 */
export function gviewReadMonth(raw, mk) {
  const days = gviewGridDays(mk), heads = (raw && raw.heads) || [], items = (raw && raw.items) || [];
  if (heads.length !== days.length) return {events: [], days, missing: days, bad: 'grid'};
  if (raw.ym !== mk) return {events: [], days, missing: days, bad: 'month'}; // 요일 배치가 같은 다른 해의 같은 달을 받지 않는다
  const md = d8 => `${+d8.slice(4, 6)}월 ${+d8.slice(6, 8)}일`;
  if (![0, days.length - 1].every(i => String(heads[i]).includes(md(days[i]) + ' '))) return {events: [], days, missing: days, bad: 'month'};
  const map = new Map(), got = days.map(() => 0), broken = new Set();
  for (const x of items) {
    if (!x || !(x.d >= 0) || !days[x.d]) continue;
    got[x.d]++;
    const p = gviewParseText(x.t);
    if (!p || !gviewOn(p, days[x.d])) { broken.add(days[x.d]); continue; }
    const eid = /^[A-Za-z0-9_-]{8,600}={0,2}$/.test(x.e || '') ? x.e : '', key = (eid || p.title + '|' + p.cal) + '|' + p.start + p.from; // 여러 날 일정은 칸마다 되풀이해 나오므로 한 건으로 모은다
    if (!map.has(key)) { const g = gviewEid(eid); map.set(key, {...p, key, eid, calKey: g.cal, day0: days[x.d]}); }
  }
  const missing = days.filter((d8, i) => broken.has(d8) || got[i] !== Number((String(heads[i]).match(/일정 (\d+)개/) || [])[1] || 0));
  return {events: gviewSort([...map.values()]), days, missing, bad: ''};
}
/** 새 일정 창에서 방금 저장한 일정을, 구글에서 다시 읽기 전까지 달력에 보일 기록으로. 구글 주소표(eid)를 아직 모르므로 고치기 단추는 없다(ro). */
export function gviewSaved(f, cal = {}) {
  const d = v => String(v || '').replace(/-/g, ''), start = d(f.start), title = String(f.title || '').replace(/\s+/g, ' ').trim();
  return {key: `new|${title}|${start}${f.allDay ? '' : f.from}`, title, cal: cal.name || '', cid: cal.id || '', calKey: '', place: f.place || '', start, end: d(f.end || f.start), from: f.allDay ? '' : f.from, to: f.allDay ? '' : f.to, allDay: !!f.allDay, eid: '', ro: true, due: /^\[마감\]\s*\S/.test(title), day0: start};
}
/** 읽은 일정 가운데 방금 저장한 일정과 같은 것(날짜·시각·캘린더·제목). 제목은 글자만 견준다(구글이 띄어쓰기·부호를 다르게 보일 수 있다). */
export const gviewSame = (events, x) => gviewTwins(events, x)[0] || null;
export function gviewTwins(events, x) {
  const n = s => String(s || '').normalize('NFC').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();
  return (events || []).filter(e => e !== x && e.start === x.start && gviewLastDay(e) === gviewLastDay(x) && e.allDay === x.allDay && e.from === x.from && (!x.to || e.to === x.to || !e.to) && (!e.cid || !x.cid || e.cid === x.cid) && n(e.title) === n(x.title));
}
export const gviewSort = list => list.slice().sort((a, b) => a.start.localeCompare(b.start) || (b.allDay - a.allDay) || a.from.localeCompare(b.from) || a.title.localeCompare(b.title, 'ko'));
/** 캘린더 설정 목록에서 이 일정의 캘린더. 주소가 같은 것, 없으면 이름이 같은 것이 하나뿐일 때만. 구분할 수 없으면 null. */
export function gviewCalOf(ev, cals) {
  const list = cals || [], short = id => String(id || '').toLowerCase().replace(/@gmail\.com$/, '@m').replace(/@group\.calendar\.google\.com$/, '@g').replace(/@group\.v\.calendar\.google\.com$/, '@v');
  const byId = ev.calKey && list.find(c => short(c.id) === short(ev.calKey));
  if (byId) return byId;
  const same = list.filter(c => String(c.name || '').trim() === ev.cal);
  return same.length === 1 ? same[0] : null;
}
/** 자정(00:00)에 끝나는 일정은 그 전날까지로 본다. */
export const gviewLastDay = ev => (!ev.allDay && ev.end > ev.start && ev.to === '00:00' ? gviewShift(ev.end, -1) : ev.end);
export const gviewOn = (ev, d8) => ev.start <= d8 && gviewLastDay(ev) >= d8;
/** 그날 보이는 순서: 여러 날·종일 먼저, 그다음 시작 시각. */
export const gviewDayList = (events, d8) => events.filter(e => gviewOn(e, d8)).sort((a, b) => (gviewBar(b) - gviewBar(a)) || a.start.localeCompare(b.start) || a.from.localeCompare(b.from) || a.title.localeCompare(b.title, 'ko'));
/** 막대로 그릴 일정(종일이거나 날을 넘기는 일정). */
export const gviewBar = ev => ev.allDay || gviewLastDay(ev) > ev.start;
/**
 * 한 주의 배치: 막대는 겹치지 않는 가장 위 줄에 두고, 시각 있는 하루 일정은 그 아래 빈 줄에 차례로 놓는다.
 * 반환 {rows, items:[{ev, col, span, row, cutL, cutR}]} (col·row는 0부터)
 */
export function gviewWeekLayout(events, week0) {
  const week = Array.from({length: 7}, (_, i) => gviewShift(week0, i)), used = [], items = [];
  const put = (ev, a, b) => {
    let r = 0;
    while (used[r] && used[r].slice(a, b + 1).some(Boolean)) r++;
    used[r] = used[r] || Array(7).fill(false);
    for (let i = a; i <= b; i++) used[r][i] = true;
    items.push({ev, col: a, span: b - a + 1, row: r, cutL: ev.start < week[a], cutR: gviewLastDay(ev) > week[b]});
  };
  const mine = events.filter(e => e.start <= week[6] && gviewLastDay(e) >= week0);
  const at = e => [Math.max(0, week.indexOf(e.start)), gviewLastDay(e) > week[6] ? 6 : week.indexOf(gviewLastDay(e))];
  for (const e of mine.filter(gviewBar).sort((a, b) => a.start.localeCompare(b.start) || gviewLastDay(b).localeCompare(gviewLastDay(a)) || a.title.localeCompare(b.title, 'ko'))) { const [a, b] = at(e); put(e, a, b); }
  for (const e of gviewSort(mine.filter(e => !gviewBar(e)))) { const [a, b] = at(e); put(e, a, b); }
  return {rows: used.length, items};
}
/** 하루의 시간 칸 배치: 겹치는 일정은 옆 칸으로 나눈다. 반환 [{ev, top, end, col, cols}] (분) */
export function gviewDayColumns(events, d8) {
  const list = events.filter(e => !gviewBar(e) && e.start === d8 && e.from).map(ev => { const s = gvMin(ev.from), e = gvMin(ev.to); return {ev, top: s, end: Math.max(s + 30, e === null || e < s ? (e !== null && ev.to === '00:00' ? 1440 : s + 30) : e)}; }).sort((a, b) => a.top - b.top || b.end - a.end);
  let group = [], until = -1;
  const close = () => { const n = Math.max(1, ...group.map(g => g.col + 1)); for (const g of group) g.cols = n; group = []; };
  for (const x of list) {
    if (x.top >= until) close();
    const ends = []; for (const g of group) ends[g.col] = Math.max(ends[g.col] || 0, g.end);
    let c = ends.findIndex(e => e <= x.top); if (c < 0) c = ends.length;
    x.col = c; group.push(x); until = Math.max(until, x.end);
  }
  close();
  return list;
}
/** 근태 일정(출장·휴가·시간외)인지. 회의와 겹쳐도 정상이고, 빈 시간 계산에서도 뺀다. */
export const gviewAttend = (e, cal) => (cal && cal.layer === 'attend') || (!!gsyncKindOfTitle(e.title) && /근태/.test(e.cal));
/** 그날 서로 시간이 겹치는 일정 쌍의 key → 겹치는 상대 제목. 근태 일정은 세지 않는다. */
export function gviewClashes(events, d8, calOf = () => null) {
  const l = events.filter(e => !gviewBar(e) && e.start === d8 && e.from && e.to && !gviewAttend(e, calOf(e))), out = {};
  for (const a of l) for (const b of l) if (a !== b && a.from < b.to && b.from < a.to) (out[a.key] = out[a.key] || []).push(b.title);
  return out;
}
/** 근무시간 안의 빈 시간(30분 이상). 휴가·출장처럼 자리를 비우는 일정은 종일이어도 바쁜 시간으로 본다. 그 밖의 종일 일정(기념일·마감)은 시간을 차지하지 않는다. */
export function gviewFree(events, d8, from = '09:00', to = '18:00') {
  if (events.some(e => e.allDay && gviewOn(e, d8) && ['trip', 'leave'].includes(gsyncKindOfTitle(e.title)))) return [];
  const a = gvMin(from), b = gvMin(to), busy = events.filter(e => gviewOn(e, d8) && !(gviewBar(e) && e.allDay)).map(e => [e.start < d8 ? 0 : gvMin(e.from) ?? 0, e.end > d8 ? 1440 : gvMin(e.to) ?? (gvMin(e.from) ?? 0)]).sort((x, y) => x[0] - y[0]), out = [];
  let cur = a; const hm = m => `${gvPad(Math.floor(m / 60))}:${gvPad(m % 60)}`;
  for (const [s, e] of busy) { if (s - cur >= 30 && s <= b) out.push([hm(cur), hm(s)]); else if (s > b) break; cur = Math.max(cur, e); }
  if (b - cur >= 30) out.push([hm(cur), hm(b)]);
  return out;
}
/** 찾기: 제목·장소·캘린더 이름에 낱말이 모두 들어 있는 일정. */
export function gviewSearch(events, q) {
  const w = String(q || '').toLowerCase().split(/\s+/).filter(Boolean);
  return w.length ? events.filter(e => { const t = `${e.title} ${e.place} ${e.cal}`.toLowerCase(); return w.every(x => t.includes(x)); }) : [];
}
/** 새 일정 입력 확인. 반환 {ok, error} 또는 {ok:true, allDay, dates}(구글 일정 작성 주소의 dates 값) */
export function gviewNewCheck({title = '', start = '', end = '', from = '', to = '', allDay = false} = {}) {
  const s = String(start).replace(/-/g, ''), e = String(end || start).replace(/-/g, '');
  if (!String(title).trim()) return {ok: false, error: '제목을 입력해 주세요.', field: 'title'};
  if (!/^\d{8}$/.test(s) || !/^\d{8}$/.test(e)) return {ok: false, error: '날짜를 골라 주세요.', field: 'start'};
  if (e < s) return {ok: false, error: '끝나는 날이 시작하는 날보다 빠릅니다.', field: 'end'};
  if (allDay) { const d = gsyncDates(s, e); return d ? {ok: true, ...d} : {ok: false, error: '날짜를 확인해 주세요.', field: 'start'}; }
  if (gvMin(from) === null || gvMin(to) === null) return {ok: false, error: '시작·끝 시각을 골라 주세요.', field: 'from'};
  if (s === e && to <= from) return {ok: false, error: '끝나는 시각이 시작보다 빠릅니다.', field: 'to'};
  return {ok: true, allDay: false, dates: `${s}T${from.replace(':', '')}00/${e}T${to.replace(':', '')}00`};
}
