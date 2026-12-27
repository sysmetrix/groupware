// GW 비서 · 월별 주차 근무시간 집계(순수 함수). 화면/DOM/브라우저 값에 의존하지 않는다.
// briefing.mjs 뒤에 이어 붙어 한 범위로 번들되므로 import 금지, 비공개 이름은 wh 접두, 내보내기 이름은 workHoursXxx.
//
// 기준(사용자 확정):
//  - 주차는 월~일. 목요일이 그 달에 있는 주를 그 달의 주차로 센다(11월 = 11/2~11/8 … 11/23~11/29).
//  - 평일(주말·공휴일 제외) 하루 8시간(09:00~18:00, 점심 1시간 제외). 출장·교육은 정상근무, 휴가·외출·조퇴는 그 시간만큼 뺀다.
//  - 신청서(결재 완료) 기준으로 센다. 정상근무는 지문을 보지 않는다(평소 평일은 지문이 없어도 8시간).
//  - 휴일근무(시간) 칸은 근무일대체(휴일대체근무 = 휴일근무명령)만 신청 시간대로 센다.
//  - 초과근무(시간) 칸은 시간외근무신청(연장·휴일·조기근무, 보상 포함) 전부다. 주말·공휴일·그룹웨어 휴일이어도 초과근무로 센다.
//    · 평일 연장근무: 신청 시작 ~ min(신청 종료, 퇴근 지문). 출근 지문은 보지 않는다.
//    · 평일 조기근무: max(신청 시작, 출근 지문) ~ 신청 종료. 퇴근 지문은 보지 않는다.
//    · 쉬는 날(주말·공휴일·그룹웨어 휴일): max(신청 시작, 출근 지문) ~ min(신청 종료, 퇴근 지문).
//  - 필요한 지문이 빠진 지난 날은 사용자가 '현지출퇴근(근무함)'/'근무 안 함'을 골라 표시한다(marks). 근무함이면 신청대로, 근무 안 함이면 세지 않고,
//    아직 고르지 않았으면 신청대로 세되 확인 대상(checks)으로 알린다. 근무일대체는 출퇴근 지문이 둘 다 없을 때만 확인한다.
//  - 오늘·앞날은 지문이 아직 다 없으므로 필요한 지문이 없으면 신청 시간을 예정치로 센다. 지문을 조회하지 못한 날도 신청대로 센다.
//  - 자정을 넘는 시간외(22:00~01:00)는 신청 시간 안에서 지문만큼 인정하고, 시간은 모두 신청 시작일에 넣는다(새벽 퇴근 지문 인식).
//  - 근무 시간은 신청서처럼 점심(12~13시)을 빼고 정시간 단위로 내림한다(13:30~18:00 → 4시간).
//  - 휴가·외출·조퇴로 빼는 시간은 그룹웨어 차감과 같이 분 단위 그대로다(09:00~09:30 외출 → 0.5시간). 예전에는 1시간 미만이 0으로 내림된 뒤 하루(8시간)로 바뀌어 소정근로가 통째로 빠졌다.
const whMin = t => { const m = /^(\d{1,2}):?(\d{2})$/.exec(String(t || '').trim()); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
const whSpanHours = (a, b) => (b > a ? Math.floor((b - a - Math.max(0, Math.min(b, 780) - Math.max(a, 720))) / 60) : 0);
function whHours(time, fallback = 0) {
  const [a, b] = String(time || '').split('~').map(x => whMin(x));
  if (a == null || b == null || b <= a) return fallback;
  return whSpanHours(a, b);
}
/** 휴가·외출·조퇴로 빠지는 시간(분 단위, 점심 제외, 소수 둘째 자리). 시각이 없는 종일 신청이면 fallback */
function whLeaveHours(time, fallback = 8) {
  const [a, b] = String(time || '').split('~').map(x => whMin(x));
  if (a == null || b == null || b <= a) return fallback;
  return Math.min(8, (b - a - Math.max(0, Math.min(b, 780) - Math.max(a, 720))) / 60);
}
const wh2 = n => Math.round(n * 100) / 100, wh6 = n => Math.round(n * 1e6) / 1e6; // 셈은 분 단위를 살려 하고(wh6), 둘째 자리 반올림(wh2)은 결과를 낼 때 한 번만 한다
const whHm = n => `${String(Math.floor((n % 1440) / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
/**
 * 시간외근무 1건의 인정 시간. 지문으로 신청 시간을 줄일 뿐 늘리지 않는다.
 * @returns {{hours:number, applied:number, need:string, missing:string, span:string}} need: 확인하는 지문('come'|'leave'|'both'), missing: 빠진 지문 이름('' | '출근' | '퇴근' | '출퇴근')
 */
function whOtHours(x, rest, pu) {
  const [a, b0] = String(x.time || '').split('~').map(t => whMin(t));
  // 자정을 넘는 신청(22:00~01:00): 끝 시각을 다음 날로 보고, 시간은 모두 신청 시작일에 넣는다
  const night = a != null && b0 != null && b0 < a, b = night ? b0 + 1440 : b0;
  const applied = a != null && b != null && b > a ? whSpanHours(a, b) : 0;
  const need = rest ? 'both' : /조기근무/.test(x.item) ? 'come' : 'leave';
  if (a == null || b == null || b <= a || !pu) return {hours: applied, applied, need, missing: '', span: ''};
  const come = whMin(pu.come), leave0 = whMin(pu.leave);
  const leave = night && leave0 != null && leave0 < a ? leave0 + 1440 : leave0; // 새벽 퇴근 지문
  const noCome = need !== 'leave' && come == null, noLeave = need !== 'come' && leave == null;
  if (noCome || noLeave) return {hours: applied, applied, need, missing: noCome && noLeave ? '출퇴근' : noCome ? '출근' : '퇴근', span: ''};
  const s = need === 'leave' ? a : Math.max(a, come), e = need === 'come' ? b : Math.min(b, leave);
  return {hours: whSpanHours(s, e), applied, need, missing: '', span: e > s ? `${whHm(s)}~${whHm(e)}` : ''};
}
const whDow = d8 => new Date(Date.UTC(+d8.slice(0, 4), +d8.slice(4, 6) - 1, +d8.slice(6, 8))).getUTCDay();
const whAdd = (d8, n) => { const d = new Date(Date.UTC(+d8.slice(0, 4), +d8.slice(4, 6) - 1, +d8.slice(6, 8) + n)); return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`; };
const whMd = d8 => `${Number(d8.slice(4, 6))}/${Number(d8.slice(6, 8))}`;
const LEAVE = /휴가|연차|반차|병가|공가|보상|대체휴가|(?<!관)외출|조퇴/; // '관외출장'의 '외출'을 휴가로 보지 않는다
const WH_DOWN = ['일', '월', '화', '수', '목', '금', '토'];

// 법정 공휴일(공휴일에 관한 법률). 설날·부처님오신날·추석은 음력이라 해마다 양력 날짜를 표로 둔다(한국천문연구원 월력).
// 임시공휴일·선거일·회사 휴일(재단 설립 기념일 등)은 여기 없고 그룹웨어 휴일 목록에서 온다. 표에 없는 해는 양력 공휴일만 계산한다.
const WH_LUNAR = {2024: ['0210', '0515', '0917'], 2025: ['0129', '0505', '1006'], 2026: ['0217', '0524', '0925'], 2027: ['0207', '0513', '0915']};
// [월일, 이름, 대체공휴일 종류] w = 토·일·다른 공휴일과 겹치면, s = 일요일·다른 공휴일과 겹치면(설·추석 연휴), '' = 대체 없음
const WH_FIXED = [['0101', '신정', ''], ['0301', '삼일절', 'w'], ['0505', '어린이날', 'w'], ['0606', '현충일', ''], ['0815', '광복절', 'w'], ['1003', '개천절', 'w'], ['1009', '한글날', 'w'], ['1225', '성탄절', 'w']];
// 2026년부터 공휴일이 된 날(대체공휴일 포함). 그 전 해에는 넣지 않는다.
const WH_FIXED_2026 = [['0501', '노동절', 'w'], ['0717', '제헌절', 'w']];
/** from~to(YYYYMMDD) 사이 법정 공휴일과 대체공휴일. [{date:'YYYYMMDD', title}] */
export function workHoursKrHolidays(from, to) {
  const f = String(from || '').replace(/\D/g, '').slice(0, 8), t = String(to || '').replace(/\D/g, '').slice(0, 8);
  if (f.length !== 8 || t.length !== 8 || f > t) return [];
  const out = [];
  for (let y = +f.slice(0, 4) - 1; y <= +t.slice(0, 4); y++) {
    const day = new Map(); // d8 -> [{title, sub}]
    const add = (d8, title, sub) => { if (!day.has(d8)) day.set(d8, []); day.get(d8).push({title, sub}); };
    for (const [md, n, sub] of y >= 2026 ? [...WH_FIXED, ...WH_FIXED_2026] : WH_FIXED) add(`${y}${md}`, n, sub);
    const lu = WH_LUNAR[y];
    if (lu) {
      for (const [md, n] of [[lu[0], '설날'], [lu[2], '추석']]) { const d = `${y}${md}`; add(whAdd(d, -1), `${n === '설날' ? '설' : n} 연휴`, 's'); add(d, n, 's'); add(whAdd(d, 1), `${n === '설날' ? '설' : n} 연휴`, 's'); }
      add(`${y}${lu[1]}`, '부처님오신날', 'w');
    }
    // 잃어버린 쉬는 날 하나마다 대체공휴일 하루: 평일에 둘 이상 겹치면 (겹친 수 - 1), 일요일은 대체 대상 전부, 토요일은 설·추석을 뺀 대체 대상
    const subs = [];
    for (const d8 of [...day.keys()].sort()) {
      const es = day.get(d8), dw = whDow(d8), ok = es.filter(e => e.sub && (dw !== 6 || e.sub === 'w'));
      const lost = dw === 0 || dw === 6 ? ok.length : Math.min(ok.length, es.length - 1);
      for (let k = 0; k < lost; k++) {
        let s = whAdd(d8, 1);
        while (whDow(s) === 0 || whDow(s) === 6 || day.has(s) || subs.some(x => x.date === s)) s = whAdd(s, 1);
        subs.push({date: s, title: `대체공휴일(${lost === 1 ? ok.map(e => e.title).join('·') : ok[ok.length - 1 - k].title})`});
      }
    }
    for (const [d8, es] of day) out.push({date: d8, title: es.map(e => e.title).join('·')});
    out.push(...subs);
  }
  return out.filter(h => h.date >= f && h.date <= t).sort((a, b) => a.date.localeCompare(b.date));
}

/** 소정근로가 주 기준(평일 × 8시간)보다 줄어든 까닭을 말풍선 글로. w는 workHoursMonth의 주(base, cuts, normal) */
export function workHoursNormalWhy(w) {
  if (!w || !Number.isFinite(w.base)) return '';
  const days = w.base / 8, cut = wh2((w.cuts || []).reduce((s, c) => s + c.hours, 0));
  const head = `소정근로 ${w.normal}시간 = 평일 ${days}일 × 8시간(${w.base}시간)` + (cut ? ` − ${cut}시간` : '');
  if (!cut) return head + '\n줄어든 시간이 없습니다.';
  return [head, ...w.cuts.map(c => `· ${whMd(c.date)}(${WH_DOWN[whDow(c.date)]}) ${c.why} −${c.hours}시간`)].join('\n');
}

/**
 * @param {string} month 'YYYYMM'
 * @param {(d8:string)=>Array<{item:string,time:string,pending?:boolean}>|null} infosOf 내 신청(날짜별). null이면 아직 못 읽음
 * @param {Array} rows 일별 근태 행(date, holiday, result). 없는 날은 주말만 쉬는 날로 본다
 * @param {Array<string|{date:string,title:string}>} holidays 공휴일 YYYYMMDD 또는 {date, title}(이름은 화면·말풍선에 쓴다)
 * @param {string} today 오늘 YYYYMMDD(이후 날은 예정치로 표시, 지문 확인은 오늘 이전만)
 * @param {(d8:string)=>{come:string,leave:string}|null} punchOf 그날 출퇴근 지문(조회하지 못한 날은 null)
 * @param {string} until 이 날짜까지만 센다(YYYYMMDD, 비우면 그 주 끝까지). 이번 달 '오늘까지' 합계에 쓴다
 * @param {Record<string,'onsite'|'none'>} marks 지문이 없는 날의 사용자 표시
 */
export function workHoursMonth({month, infosOf, rows = [], holidays = [], today = '', punchOf = null, marks = {}, until = ''} = {}) {
  if (!/^\d{6}$/.test(String(month || '')) || typeof infosOf !== 'function') return {ready: false, weeks: [], total: null, pending: 0, estimated: false, checks: []};
  const y = +month.slice(0, 4), m = +month.slice(4, 6), last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const off = new Set(), names = new Map();
  for (const h of holidays || []) {
    const d8 = String(h && typeof h === 'object' ? h.date : h).replace(/\D/g, '').slice(0, 8), title = h && typeof h === 'object' ? String(h.title || '').trim() : '';
    if (d8.length !== 8) continue;
    off.add(d8);
    if (title && !String(names.get(d8) || '').includes(title)) names.set(d8, names.get(d8) ? `${names.get(d8)}·${title}` : title);
  }
  for (const r of rows || []) if (r && r.date && (r.holiday === true || /휴일/.test(r.result || ''))) off.add(String(r.date).slice(0, 8));
  const weeks = [], seen = new Set();
  let pending = 0, estimated = false;
  const checks = [];
  for (let d = 1; d <= last; d++) {
    const d8 = `${month}${String(d).padStart(2, '0')}`;
    const mon = whAdd(d8, -((whDow(d8) + 6) % 7));
    if (seen.has(mon)) continue;
    seen.add(mon);
    if (!whAdd(mon, 3).startsWith(month)) continue; // 목요일이 다른 달이면 그 달 주차
    // base: 센 평일 × 8시간, cuts: 소정근로에서 빠진 시간과 까닭(말풍선), holidays: 그 주 평일 공휴일
    const w = {label: `${weeks.length + 1}주차`, range: `${whMd(mon)}~${whMd(whAdd(mon, 6))}`, normal: 0, ot: 0, duty: 0, hol: 0, etc: 0, total: 0, unread: false, days: [], base: 0, cuts: [], holidays: []};
    for (let i = 0; i < 7; i++) {
      const day = whAdd(mon, i), dow = whDow(day);
      if (until && day > until) continue;
      const all = infosOf(day);
      if (all === null) { w.unread = true; continue; }
      if (today && day > today) estimated = true;
      const holName = off.has(day) ? names.get(day) || '휴일' : '';
      const dd = {date: day, dow, rest: false, normal: 0, ot: 0, duty: 0, hol: 0, etc: 0, tags: [], holiday: holName};
      const weekday = dow >= 1 && dow <= 5, cuts = [];
      if (weekday && holName) w.holidays.push({date: day, title: holName});
      const OT = /휴일근무|연장근무|조기근무|시간외/;
      // 전날 시작해 자정을 넘긴 시간외는 시작일에서 이미 셈다(이 날에는 이름만 보인다)
      const carried = all.filter(x => x && x.item && x.start && x.start !== day && OT.test(x.item));
      const mine = all.filter(x => x && x.item && !carried.includes(x)), ok = mine.filter(x => !x.pending);
      for (const x of carried) dd.tags.push(`${x.item}(전날부터)`);
      pending += mine.length - ok.length;
      for (const x of mine) if (x.pending) dd.tags.push(`${x.item}(결재 전)`);
      const swap = ok.find(x => /근무일대체|휴일대체/.test(x.item));
      const rest = dow === 0 || dow === 6 || off.has(day);
      dd.rest = rest && !ok.some(x => /근무일대체|휴일대체/.test(x.item));
      let deduct = 0;
      const isOt = x => x !== swap && OT.test(x.item);
      const past = !today || day < today;
      const pu = typeof punchOf === 'function' ? punchOf(day) : null;
      // 시간외근무별 인정 시간(지문 반영). 쉬는 날이어도 근무일대체가 아닌 날이면 출퇴근을 모두 본다
      const otRes = new Map(ok.filter(isOt).map(x => [x, whOtHours(x, dd.rest, pu)]));
      // 지난 날인데 필요한 지문이 빠진 신청은 사용자가 근무함/근무 안 함을 고른다. 근무일대체는 출퇴근 지문이 하나도 없을 때만
      const swapMiss = !!(swap && pu && !pu.come && !pu.leave);
      const flagged = past && pu ? [...(swapMiss ? [swap] : []), ...ok.filter(x => isOt(x) && otRes.get(x).missing)] : [];
      const mark = flagged.length && marks && (marks[day] === 'onsite' || marks[day] === 'none') ? marks[day] : '';
      if (flagged.length) checks.push({date: day, items: flagged.map(x => (x === swap ? '근무일대체' : x.item) + (x.time ? ' ' + x.time : '') + (x === swap ? '' : ` (${otRes.get(x).missing} 지문 없음)`)), hours: flagged.reduce((s, x) => s + (x === swap ? whHours(x.time, 8) : otRes.get(x).applied), 0), mark});
      const skip = mark === 'none';
      const swapSkip = skip && flagged.includes(swap);
      if (swap && !swapSkip) dd.hol += whHours(swap.time, 8); // 근무일대체(휴일근무명령) → 휴일근무
      if (swap) dd.tags.push(swapSkip ? '근무일대체(근무 안 함)' : '근무일대체');
      for (const x of ok) {
        const leaveLike = !/당직|프리데이|해피데이/.test(x.item) && LEAVE.test(x.item);
        const h = leaveLike ? whLeaveHours(x.time, 0) : whHours(x.time, 0);
        if (swap && (x === swap || /휴일근무/.test(x.item))) continue;
        if (skip && flagged.includes(x)) { dd.tags.push(`${x.item}(근무 안 함)`); continue; }
        if (isOt(x)) { // 시간외근무신청은 평일·쉬는 날 모두 초과근무
          const o = otRes.get(x), oh = o.missing ? o.applied : o.hours;
          dd.ot += oh;
          dd.tags.push(`${x.item} ${oh}h` + (o.missing ? (past ? `(${o.missing} 지문 없음)` : '(예정)') : oh !== o.applied ? `(신청 ${o.applied}h${o.span ? ', 지문 ' + o.span : ''})` : ''));
          continue;
        }
        const tag = x.item + (h && h < 8 ? ` ${h}h` : '');
        dd.tags.push(tag);
        if (/당직/.test(x.item)) dd.duty += h;
        else if (/프리데이|해피데이/.test(x.item)) { dd.etc += h || 8; deduct += h || 8; cuts.push([`${x.item}(기타 칸으로)`, h || 8]); }
        else if (leaveLike) { const cut = whLeaveHours(x.time, 8); deduct += cut; if (cut > 0) cuts.push([x.item + (x.time ? ` ${x.time}` : ''), cut]); }
      }
      if (!rest && !swap) dd.normal += wh6(Math.max(0, 8 - deduct));
      if (weekday) {
        w.base += 8;
        if (swap) w.cuts.push({date: day, hours: 8, why: (holName ? holName + ' · ' : '') + '근무일대체(휴일근무 칸으로)'});
        else if (rest) w.cuts.push({date: day, hours: 8, why: holName === '휴일' ? '그룹웨어 근태 휴일' : `${holName}(공휴일)`});
        else { let left = 8; for (const [why, hh] of cuts) { const n = wh6(Math.min(left, hh)); if (n > 0) w.cuts.push({date: day, hours: n, why}); left -= n; } }
      }
      for (const k of ['normal', 'ot', 'duty', 'hol', 'etc']) w[k] = wh6(w[k] + dd[k]);
      dd.total = wh6(dd.normal + dd.ot + dd.duty + dd.hol + dd.etc);
      w.days.push(dd);
    }
    w.total = wh6(w.normal + w.ot + w.duty + w.hol + w.etc);
    weeks.push(w);
  }
  const total = weeks.reduce((s, w) => ({normal: wh6(s.normal + w.normal), ot: wh6(s.ot + w.ot), duty: wh6(s.duty + w.duty), hol: wh6(s.hol + w.hol), etc: wh6(s.etc + w.etc), total: wh6(s.total + w.total)}), {normal: 0, ot: 0, duty: 0, hol: 0, etc: 0, total: 0});
  // ahead: 오늘 뒤 날짜에 미리 센 시간(예정치). 합계에 섞여 있으므로 화면·내려받기에서 따로 알린다
  const ahead = today ? wh2(weeks.reduce((s, w) => s + w.days.reduce((n, d) => n + (d.date > today ? d.total : 0), 0), 0)) : 0;
  for (const w of weeks) w.ahead = today ? wh2(w.days.reduce((n, d) => n + (d.date > today ? d.total : 0), 0)) : 0;
  const show = o => { for (const k of ['normal', 'ot', 'duty', 'hol', 'etc', 'total']) o[k] = wh2(o[k]); };
  for (const w of weeks) { show(w); w.days.forEach(show); for (const c of w.cuts) c.hours = wh2(c.hours); }
  show(total);
  return {ready: !weeks.some(w => w.unread), weeks, total, pending, estimated, checks, ahead};
}

/**
 * 시간외 신청 1건을 더했을 때 그 주(월~일)의 근무시간. 이미 낸 신청은 결재 중인 것도 함께 센다(앞으로 일할 시간을 보는 것이라).
 * @returns {{range:string, total:number}|null} 신청 자료를 읽지 못한 날이 있으면 null
 */
export function workWeekWith({date = '', item = '', time = '', infosOf, ...rest} = {}) {
  const d8 = String(date).replace(/\D/g, '');
  if (d8.length !== 8 || !/^\d{2}:\d{2}~\d{2}:\d{2}$/.test(time) || typeof infosOf !== 'function') return null;
  const month = whAdd(d8, 3 - ((whDow(d8) + 6) % 7)).slice(0, 6); // 그 주 목요일이 있는 달의 주차
  const withNew = d => { const l = infosOf(d); return l && [...l.map(x => ({...x, pending: false})), ...(d === d8 ? [{item, time, start: d8}] : [])]; };
  const w = workHoursMonth({...rest, month, infosOf: withNew}).weeks.find(x => x.days.some(d => d.date === d8));
  return w && !w.unread ? {range: w.range, total: w.total} : null;
}

/**
 * 월요일(mon)부터 until까지 그 주의 근무시간. 주차별 근무시간 표와 같은 계산이다.
 * @returns {{total:number, ot:number, unsure:number}|null} 신청 자료를 읽지 못한 날이 있거나 날짜가 맞지 않으면 null
 */
export function workWeekTo({mon = '', until = '', ...rest} = {}) {
  if (!/^\d{8}$/.test(mon) || !/^\d{8}$/.test(until) || until < mon) return null;
  const r = workHoursMonth({...rest, month: whAdd(mon, 3).slice(0, 6), until}), w = r.weeks.find(x => x.days.some(d => d.date === mon)); // 그 주 목요일이 있는 달의 주차
  return w && !w.unread ? {total: w.total, ot: w.ot, unsure: r.checks.filter(c => !c.mark && c.date >= mon && c.date <= until).length} : null;
}

/** 탭으로 나눈 표(엑셀·한글 표에 그대로 붙여넣기). 재단 양식처럼 합계 줄 없이 주차별 줄만. 0은 빈칸, 계 0은 '-' */
export function workHoursTsv(result, name = '') {
  const c = n => (n ? String(n) : '');
  const head = ['이름', '주차', '해당일', '소정근로시간(정상근무)', '초과근무(시간)', '당직(시간)', '휴일근무(시간)', '기타(프리데이 대체근무 등)', '근무시간 계'];
  const rows = (result?.weeks || []).map((w, i) => [i === 0 ? name : '', w.label, w.range, c(w.normal), c(w.ot), c(w.duty), c(w.hol), c(w.etc), w.total ? String(w.total) : '-']);
  return [head, ...rows].map(r => r.join('\t')).join('\n');
}
