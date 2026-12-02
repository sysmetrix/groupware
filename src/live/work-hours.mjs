// GW 비서 · 월별 주차 근무시간 집계(순수 함수). 화면/DOM/브라우저 값에 의존하지 않는다.
// briefing.mjs 뒤에 이어 붙어 한 범위로 번들되므로 import 금지, 비공개 이름은 wh 접두, 내보내기 이름은 workHoursXxx.
//
// 기준(사용자 확정):
//  - 주차는 월~일. 목요일이 그 달에 있는 주를 그 달의 주차로 센다(11월 = 11/2~11/8 … 11/23~11/29).
//  - 평일(주말·공휴일 제외) 하루 8시간(09:00~18:00, 점심 1시간 제외). 출장·교육은 정상근무, 휴가·외출·조퇴는 그 시간만큼 뺀다.
//  - 신청서(결재 완료) 기준으로 센다. 지문은 보지 않는다: 평일 출근 지문이 없어도, 퇴근 지문만 있어도(없어도) 승인된 연장근무는 인정한다.
//  - 근무일대체(휴일대체근무)한 날은 정상근무가 아니라 휴일근무로 센다.
//  - 출퇴근 지문이 하루 종일 하나도 없는 연장·휴일근무·근무일대체 신청일은 사용자가 '현지출퇴근(근무함)'/'근무 안 함'을 골라 표시한다(marks). 근무 안 함이면 그 신청 시간은 세지 않고, 아직 고르지 않았으면 신청대로 세되 확인 대상(checks)으로 알린다.
//  - 시간은 신청서처럼 점심(12~13시)을 빼고 정시간 단위로 내림한다(13:30~18:00 → 4시간).
export const WORK_HOURS_VERSION = 1;

const whMin = t => { const m = /^(\d{1,2}):?(\d{2})$/.exec(String(t || '').trim()); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
function whHours(time, fallback = 0) {
  const [a, b] = String(time || '').split('~').map(x => whMin(x));
  if (a == null || b == null || b <= a) return fallback;
  const lunch = Math.max(0, Math.min(b, 780) - Math.max(a, 720));
  return Math.floor((b - a - lunch) / 60);
}
const whDow = d8 => new Date(Date.UTC(+d8.slice(0, 4), +d8.slice(4, 6) - 1, +d8.slice(6, 8))).getUTCDay();
const whAdd = (d8, n) => { const d = new Date(Date.UTC(+d8.slice(0, 4), +d8.slice(4, 6) - 1, +d8.slice(6, 8) + n)); return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`; };
const whMd = d8 => `${Number(d8.slice(4, 6))}/${Number(d8.slice(6, 8))}`;
const LEAVE = /휴가|연차|반차|병가|공가|보상|대체휴가|외출|조퇴/;

/**
 * @param {string} month 'YYYYMM'
 * @param {(d8:string)=>Array<{item:string,time:string,pending?:boolean}>|null} infosOf 내 신청(날짜별). null이면 아직 못 읽음
 * @param {Array} rows 일별 근태 행(date, holiday, result). 없는 날은 주말만 쉬는 날로 본다
 * @param {string[]} holidays 공휴일 YYYYMMDD
 * @param {string} today 오늘 YYYYMMDD(이후 날은 예정치로 표시, 지문 확인은 오늘 이전만)
 * @param {(d8:string)=>{come:string,leave:string}|null} punchOf 그날 출퇴근 지문(조회하지 못한 날은 null)
 * @param {string} until 이 날짜까지만 센다(YYYYMMDD, 비우면 그 주 끝까지). 이번 달 '오늘까지' 합계에 쓴다
 * @param {Record<string,'onsite'|'none'>} marks 지문이 없는 날의 사용자 표시
 */
export function workHoursMonth({month, infosOf, rows = [], holidays = [], today = '', punchOf = null, marks = {}, until = ''} = {}) {
  if (!/^\d{6}$/.test(String(month || '')) || typeof infosOf !== 'function') return {ready: false, weeks: [], total: null, pending: 0, estimated: false, checks: []};
  const y = +month.slice(0, 4), m = +month.slice(4, 6), last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const off = new Set((holidays || []).map(h => String(h).replace(/\D/g, '').slice(0, 8)));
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
    const w = {label: `${weeks.length + 1}주차`, range: `${whMd(mon)}~${whMd(whAdd(mon, 6))}`, normal: 0, ot: 0, duty: 0, hol: 0, etc: 0, total: 0, unread: false, days: []};
    for (let i = 0; i < 7; i++) {
      const day = whAdd(mon, i), dow = whDow(day);
      if (until && day > until) continue;
      const all = infosOf(day);
      if (all === null) { w.unread = true; continue; }
      if (today && day > today) estimated = true;
      const dd = {date: day, dow, rest: false, normal: 0, ot: 0, duty: 0, hol: 0, etc: 0, tags: []};
      const mine = all.filter(x => x && x.item), ok = mine.filter(x => !x.pending);
      pending += mine.length - ok.length;
      for (const x of mine) if (x.pending) dd.tags.push(`${x.item}(결재 전)`);
      const swap = ok.find(x => /근무일대체|휴일대체/.test(x.item));
      const rest = dow === 0 || dow === 6 || off.has(day);
      dd.rest = rest && !ok.some(x => /근무일대체|휴일대체/.test(x.item));
      let deduct = 0;
      const otish = ok.filter(x => x === swap || /휴일근무|연장근무|조기근무|시간외/.test(x.item));
      let skip = false;
      if (otish.length && typeof punchOf === 'function' && (!today || day < today)) {
        const pu = punchOf(day);
        if (pu && !pu.come && !pu.leave) { // 출퇴근 지문이 하나도 없다: 현지출퇴근인지 근무 안 함인지 사용자가 표시한다
          const mark = marks && (marks[day] === 'onsite' || marks[day] === 'none') ? marks[day] : '';
          checks.push({date: day, items: otish.map(x => (x === swap ? '근무일대체' : x.item) + (x.time ? ' ' + x.time : '')), hours: otish.reduce((s, x) => s + whHours(x.time, x === swap ? 8 : 0), 0), mark});
          skip = mark === 'none';
        }
      }
      if (swap && !skip) dd.hol += whHours(swap.time, 8); // 근무일대체 → 휴일근무
      if (swap) dd.tags.push(skip ? '근무일대체(근무 안 함)' : '근무일대체');
      for (const x of ok) {
        const h = whHours(x.time, 0);
        if (swap && (x === swap || /휴일근무/.test(x.item))) continue;
        const tag = x.item + (h && h < 8 ? ` ${h}h` : '');
        if (skip && otish.includes(x)) { dd.tags.push(`${x.item}(근무 안 함)`); continue; }
        dd.tags.push(tag);
        if (/휴일근무/.test(x.item)) dd.hol += h;
        else if (/연장근무|조기근무|시간외/.test(x.item)) dd.ot += h; // 지문(출근·퇴근) 없이도 승인된 신청은 인정
        else if (/당직/.test(x.item)) dd.duty += h;
        else if (/프리데이|해피데이/.test(x.item)) { dd.etc += h || 8; deduct += h || 8; }
        else if (LEAVE.test(x.item)) deduct += h || 8;
      }
      if (!rest && !swap) dd.normal += Math.max(0, 8 - deduct);
      for (const k of ['normal', 'ot', 'duty', 'hol', 'etc']) w[k] += dd[k];
      dd.total = dd.normal + dd.ot + dd.duty + dd.hol + dd.etc;
      w.days.push(dd);
    }
    w.total = w.normal + w.ot + w.duty + w.hol + w.etc;
    weeks.push(w);
  }
  const total = weeks.reduce((s, w) => ({normal: s.normal + w.normal, ot: s.ot + w.ot, duty: s.duty + w.duty, hol: s.hol + w.hol, etc: s.etc + w.etc, total: s.total + w.total}), {normal: 0, ot: 0, duty: 0, hol: 0, etc: 0, total: 0});
  return {ready: !weeks.some(w => w.unread), weeks, total, pending, estimated, checks};
}

/** 탭으로 나눈 표(엑셀·한글 표에 그대로 붙여넣기). 재단 양식처럼 합계 줄 없이 주차별 줄만. 0은 빈칸, 계 0은 '-' */
export function workHoursTsv(result, name = '') {
  const c = n => (n ? String(n) : '');
  const head = ['이름', '주차', '해당일', '소정근로시간(정상근무)', '초과근무(시간)', '당직(시간)', '휴일근무(시간)', '기타(프리데이 대체근무 등)', '근무시간 계'];
  const rows = (result?.weeks || []).map((w, i) => [i === 0 ? name : '', w.label, w.range, c(w.normal), c(w.ot), c(w.duty), c(w.hol), c(w.etc), w.total ? String(w.total) : '-']);
  return [head, ...rows].map(r => r.join('\t')).join('\n');
}
