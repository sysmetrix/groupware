// GW 비서 · 근태 순수 함수: 근태 신청 제목 학습, 직원 근태 달력, 결재 중 신청 펼치기. briefing.mjs에서 나눔(R1 6단계, 2026-12-05). 순수 함수: 네트워크·파일·DOM 없음.
// import 줄은 Node(시험·스크립트)용이다. 빌드는 이 줄을 지우고 briefing.mjs와 한 범위로 이어 붙인다.
import {attNonWorkday, dayNumber, fmtYmd, kstNow} from './briefing.mjs';

/** 쉼표·줄바꿈으로 적은 기록물철 부서 이름을 목록으로(괄호가 든 이름·중복은 빼고 6개까지). 설정과 근태 신청 창이 함께 쓴다. */
export const attBinderNames = v => [...new Set(String(v ?? '').split(/[,\n]/).map(w => w.trim()).filter(w => /^[^()\s][^()]{0,28}$/.test(w)))].slice(0, 6);

/**
 * 복지휴가(장기근속·생일·보상휴가) 부여 내역을 종류별로 모은다. today는 YYYYMMDD 또는 YYYY-MM-DD.
 * null = 읽지 못했거나 숫자를 믿을 수 없음(0일로 보이지 않게). overlap은 연차 원장에도 같은 이름이 있어 더하면 안 되는 종류다.
 * end는 남은 날이 있는 부여 가운데 가장 이른 마감(2100년 이후는 사실상 기한 없음), endRest는 그 날 함께 끝나는 일수.
 */
export function welfareLeaveView(rows, today = '') {
  if (!Array.isArray(rows)) return null;
  const t = String(today).replace(/\D/g, '').slice(0, 8), ms = d => Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8)), by = new Map();
  for (const r of rows) {
    if (!r || !r.kind || !Number.isFinite(r.rest) || !/^\d{8}$/.test(r.start) || !/^\d{8}$/.test(r.end)) return null;
    if (r.end < t || r.rest <= 0) continue;
    const k = by.get(r.kind) || {kind: r.kind, rest: 0, future: 0, end: '', endRest: 0, daysLeft: null, overlap: /보상|대체/.test(r.kind)};
    by.set(r.kind, k);
    if (r.start > t || !r.fixed) { k.future += r.rest; continue; }
    k.rest += r.rest;
    if (r.end >= '21000101') continue;
    if (!k.end || r.end < k.end) { k.end = r.end; k.endRest = r.rest; } else if (r.end === k.end) k.endRest += r.rest;
  }
  for (const k of by.values()) if (k.end) k.daysLeft = Math.round((ms(k.end) - ms(t)) / 86400000);
  return [...by.values()].sort((a, b) => Number(a.overlap) - Number(b.overlap) || (a.end || '9').localeCompare(b.end || '9'));
}

const LEAVE_PREVIEW_TYPES = {
  연차: ['basic', '기본연차', 480], 오전반차: ['basic', '기본연차', 240], 오후반차: ['basic', '기본연차', 240],
  외출: ['basic', '기본연차', 0], 조퇴: ['basic', '기본연차', 0], 대체휴가: ['change', '대체휴가', 480],
  보상휴가: ['reward', '보상휴가', 0], '오전반차(보상)': ['reward', '보상휴가', 240], '오후반차(보상)': ['reward', '보상휴가', 240],
};
const leaveIsoDay = iso => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return NaN;
  const d = new Date(iso + 'T00:00:00Z');
  return Number.isFinite(+d) && d.toISOString().slice(0, 10) === iso ? +d : NaN;
};

/** 미리보기용 차감(분). 개인별 근무 일정 및 최종 차감은 그룹웨어 신청서에서 확인한다. */
export function leaveRequestPreview({kind, start, end, ledger, holidays, fresh = false}) {
  const [key, label, unit] = Object.hasOwn(LEAVE_PREVIEW_TYPES, kind) ? LEAVE_PREVIEW_TYPES[kind] : [];
  const reward = kind === '보상휴가';
  const year = start.slice(0, 4), to = unit === 480 || reward ? end : start;
  const a = leaveIsoDay(start.slice(0, 10)), b = leaveIsoDay(to.slice(0, 10));
  const sameYear = year === to.slice(0, 4), matching = sameYear && String(ledger?.year) === year;
  const minutes = val => Number.isFinite(val) ? Math.round(val * 480) : null;
  const balance = matching ? minutes(ledger.balances?.[key]) : null;
  const pending = matching ? minutes(ledger.breakdown?.inApproval) : null;
  const result = {key, label, balance, pending, deduction: null, after: null, issue: ''};
  if (!key || !(a <= b)) return {...result, issue: 'dates'};
  if (!sameYear) return {...result, issue: 'year'};
  if (!Array.isArray(holidays)) return {...result, issue: 'holidays'};
  const rest = new Set(holidays.map(d => d.date));
  let workdays = 0;
  for (let t = a; t <= b; t += 86400000) {
    const d = new Date(t);
    if (d.getUTCDay() % 6 && !rest.has(d.toISOString().slice(0, 10).replace(/-/g, ''))) workdays++;
  }
  if (!workdays) return {...result, issue: 'noWorkdays'};
  let deduction = unit * workdays;
  if (unit === 0) {
    const clock = t => /^([01]\d|2[0-3]):[0-5]\d$/.test(t) ? +t.slice(0, 2) * 60 + +t.slice(3) : NaN;
    const s = clock(start.slice(11)), e = clock(end.slice(11));
    if ((!reward && end.slice(0, 10) !== start.slice(0, 10)) || !(s < e)) return {...result, issue: 'time'};
    if (s < 540 || e > 1080) return {...result, issue: 'hours'};
    deduction = (e - s - Math.max(0, Math.min(e, 780) - Math.max(s, 720))) * workdays;
    if (!deduction) return {...result, issue: 'lunch'};
  }
  return {...result, deduction, after: fresh && pending === 0 && balance !== null ? balance - deduction : null};
}

// ---------------------------------------------------------------------------
// 근태신청 제목: 내 지난 근태 문서 제목에서 규칙(형식·종류별 문구·이름)을 읽어 새 신청의 제목을 정한다.
// 지난 제목 예: "(11-09)대체휴가(이름)", "(10-08~10-09)관외출장(이름)", "(10-21)시간외근무신청(이름)"
// ---------------------------------------------------------------------------
const ATT_TITLE_RE = /^\(([^)]+)\)(.+)\(([^()]+)\)$/;
export function attendanceCategory(a = {}) {
  const s = `${a.atItemNm || ''} ${a.atNm || ''}`;
  if (/근무일대체|휴일대체/.test(s)) return 'swap';
  if (/출장/.test(s)) return 'trip';
  if (/초과근무|연장근무|휴일근무|조기근무/.test(s)) return 'overtime';
  return 'leave';
}
const bump = (m, k, v) => { const o = m[k] || (m[k] = {}); o[v] = (o[v] || 0) + 1; };
const topOf = o => { const e = Object.entries(o || {}).sort((a, b) => b[1] - a[1])[0]; return e ? {mid: e[0], count: e[1]} : null; };
export function learnAttendanceTitles(apps = [], meCd = '') {
  const kind = {}, cat = {}, names = {};
  let n = 0;
  for (const a of apps) {
    if (!a || !meCd || String(a.empCd) !== String(meCd)) continue;
    const m = ATT_TITLE_RE.exec(String(a.title || '').replace(/\s+/g, ' ').trim());
    if (!m || /취소신청/.test(a.title) || Number(a.appTm) < 0) continue;
    const c = attendanceCategory(a);
    if (c === 'swap') continue;
    n++; bump(kind, a.atNm, m[2]); bump(cat, c, m[2]);
    if (a.korNm) bump(names, 'name', a.korNm);
  }
  const name = (topOf(names.name) || {}).mid || '';
  return {n, name, kind: Object.fromEntries(Object.entries(kind).map(([k, v]) => [k, topOf(v)])), cat: Object.fromEntries(Object.entries(cat).map(([k, v]) => [k, topOf(v)]))};
}
const attMd = ymd => ymd.slice(5, 10);
const CAT_LABEL = {trip: '출장', leave: '휴가', overtime: '시간외·휴일근무', swap: '근무일대체'};
/** type: trip|leave|overtime, kind: 그룹웨어 근태항목명(관내출장·오전반차·연장근무(보상) …), from/to: YYYY-MM-DD */
export function predictAttendanceTitle(model, {type = 'leave', kind = '', from = '', to = ''} = {}) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from)) return null;
  const end = type !== 'swap' && /^\d{4}-\d{2}-\d{2}$/.test(to) && to > from ? to : from; // 근무일대체 제목은 휴일근무일 하나만 쓴다
  const m = model || {n: 0, name: '', kind: {}, cat: {}};
  let mid = kind, basis = '지난 신청 기록이 없어 기본 형식을 씁니다(확인 필요)';
  if (type === 'overtime') mid = '시간외근무신청';
  if (type === 'swap') return {title: `(${attMd(from)})휴일대체근무신청${m.name ? `(${m.name})` : ''}`, basis: '그룹웨어 근무일대체 문서의 기본 제목(휴일대체근무신청)에 날짜를 붙였습니다', confidence: 'default'};
  const byKind = m.kind && m.kind[kind], byCat = m.cat && m.cat[type];
  if (byKind) { mid = byKind.mid; basis = `내 지난 “${kind}” 신청 ${byKind.count}건의 제목 형식과 같게 정했습니다`; }
  else if (byCat) { mid = type === 'leave' ? kind : byCat.mid; basis = `“${kind}” 신청 이력이 없어 내 지난 ${CAT_LABEL[type] || ''} 신청 ${byCat.count}건의 형식을 따랐습니다`; }
  const dates = end === from ? attMd(from) : `${attMd(from)}~${attMd(end)}`;
  return {title: `(${dates})${mid}${m.name ? `(${m.name})` : ''}`, basis, confidence: byKind ? 'kind' : byCat ? 'category' : 'default'};
}
// ---------------------------------------------------------------------------
// 직원 근태 달력: 휴가·출장(교육 포함)·시간외 근무만 골라 표시하고, 시간외 종료 후 퇴근 지문 누락을 확인한다(근무일이 아닌 날은 출근 지문도).
// 출근 지문과 퇴근 지문을 찍은 시각은 판정하지 않는다.
// ---------------------------------------------------------------------------
const hmMin = s => { const m = String(s || '').match(/^(\d{2})(\d{2})$/); if (!m) return null; const h = Number(m[1]), min = Number(m[2]); return min < 60 && (h < 24 || (h === 24 && min === 0)) ? h * 60 + min : null; };
const hmFmt = s => (String(s || '').length === 4 ? `${s.slice(0, 2)}:${s.slice(2)}` : '');
// 신청 한 건의 시간·장소·사유(근태 달력과 근태 화면에 보여 주는 세부 내역)
export function appInfo(a = {}) {
  const s = String(a.startTm || ''), e = String(a.endTm || '');
  const time = s.length === 4 && e.length === 4 && !(s === '0000' && e === '0000') ? `${hmFmt(s)}~${hmFmt(e)}` : '';
  return {item: String(a.atNm || ''), time, start: String(a.startDt || ''), place: String(a.place || ''), route: [a.depart, a.stop, a.arrive].filter(Boolean).join(' → '), reason: String(a.reason || ''), transport: String(a.transport || ''), title: String(a.title || ''), noDoc: String(a.noDoc || ''), pending: String(a.approState) !== '1'};
}
export const appInfoLine = i => (i ? [i.time, i.place, i.reason].filter(Boolean).join(' · ') + (i.pending ? ' (신청 상태 확인 필요)' : '') : '');
// 신청 목록을 사번|날짜별로 색인한다(날짜별 하루씩 펼침, 과거 포함).
export function appInfoIndex(apps = []) {
  const idx = {};
  for (const r of expandPlanned(apps, {fromYmd: '20200101', toYmd: '20991231', todayYmd: '20200101', includePast: true})) (idx[`${r.emp}|${r.date}`] = idx[`${r.emp}|${r.date}`] || []).push({...r.info, name: r.name, dept: r.dept});
  return idx;
}
/** 신청 기간에 자리를 비우는 같은 부서 직원(이름만, 휴가 종류·사유는 넘기지 않는다). idx: appInfoIndex 결과, days: YYYYMMDD 목록. */
export function deptAwayOn(idx, {days = [], dept = '', me = ''} = {}) {
  const out = {leave: new Map(), trip: new Map()}, want = new Set(days);
  for (const [key, list] of Object.entries(idx || {})) {
    const [emp, date] = key.split('|');
    if (!want.has(date) || emp === String(me)) continue;
    for (const i of list || []) { const kind = attKindOf(i.item); if (out[kind] && i.dept === dept) out[kind].set(emp, String(i.name || '')); }
  }
  const names = m => [...m.values()].sort((a, b) => a.localeCompare(b, 'ko'));
  return {leave: names(out.leave), trip: names(out.trip)};
}
/**
 * 결재선에 있는 사람이 오늘 자리에 있는지. members: 수집기 approvalLines의 구성원, apps·idx: loadApps 결과, today: YYYYMMDD 또는 YYYY-MM-DD.
 * 근태 신청은 우리 부서 것만 보이므로, 최근 신청이 한 건도 없는 사람(다른 부서·대표이사)은 '있음'이 아니라 unknown이다.
 * 휴가 종류와 사유는 넘기지 않는다.
 */
export function approverStatus(members, {apps = null, idx = null, me = '', today = ''} = {}) {
  const t = String(today).replace(/\D/g, '').slice(0, 8), seen = new Set((Array.isArray(apps) ? apps : []).map(a => String(a.empCd || '')));
  return (Array.isArray(members) ? members : []).map(m => {
    const who = [m.name, m.duty || m.position].filter(Boolean).join(' '), id = String(m.id || '');
    if (id && id === String(me)) return {who, state: 'self', text: ''};
    if (m.absent) return {who, state: 'away', text: '부재 설정' + (m.absentName ? `(${m.absentName})` : '')};
    // 왜 모르는지 함께 말한다. 신청 자료에 없다는 것만으로 다른 부서라고 단정하지 않는다(같은 부서도 최근 신청이 없으면 없다).
    if (!Array.isArray(apps) || !apps.length || !idx) return {who, state: 'unknown', text: '받은 근태 신청 자료가 없어 휴가·출장 확인 불가'};
    if (!id) return {who, state: 'unknown', text: '사번을 읽지 못해 휴가·출장 확인 불가'};
    if (!seen.has(id)) return {who, state: 'unknown', text: '우리 부서 근태 신청 자료에 없는 분(다른 부서 등)이라 휴가·출장 확인 불가'};
    const day = (idx[`${id}|${t}`] || []).filter(i => !/^\d+개월\s*단위$/.test(String(i.item || '').trim())), hits = day.filter(i => !i.name || i.name === m.name).map(i => [{leave: '휴가', trip: '출장', swap: '근무일대체'}[attKindOf(i.item)], i]).filter(([k]) => k);
    // 선택적 근로시간제(1개월단위 등)는 근무제 적용 기간이라 자리 비움이 아니므로 위에서 뺐다. 처음 보는 종류의 신청(휴직 등)이 있거나 이름이 다르면 자리에 있다고 하지 않는다. 연장·휴일근무만 있으면 근무 중이다.
    if (!hits.length) return day.every(i => attKindOf(i.item) === 'ot' && (!i.name || i.name === m.name)) ? {who, state: 'ok', text: ''} : {who, state: 'unknown', text: '오늘 근태 신청 종류 확인 불가'};
    return {who, state: 'away', text: '오늘 ' + [...new Set(hits.map(([k, i]) => k + (i.time ? ' ' + i.time : '') + (i.pending ? '(결재 중)' : '')))].join(', ')};
  });
}
const seqEach = (members, seq, same) => Array.isArray(members) && Array.isArray(seq) && members.length > 0 && members.length === seq.length && members.every((m, i) => same(m, String(seq[i] || '').replace(/\s+/g, ' ').trim()));
/** 결재선 표의 줄('[직위]이름')이 고른 결재라인과 사람·직위·순서까지 같은지. 형식을 읽을 수 없으면 같다고 하지 않는다. */
export function approvalSeqMatches(members, seq) {
  return seqEach(members, seq, (m, row) => { const x = row.match(/^\[([^\]]+)\]\s*(.+)$/); return !!x && !!m.name && x[2].trim() === m.name && [m.duty, m.position].includes(x[1].trim()); });
}
/** 한글 결재란에서 읽은 직위가 순서까지 같은지(이름은 결재란에 없다). '이사'와 '대표이사'처럼 일부만 같은 것은 다르다. */
export function approvalDutiesMatch(members, seq) {
  return seqEach(members, seq, (m, v) => !!v && [m.duty, m.position].includes(v));
}
// v1.148 근태 종류: 휴가·출장(교육 포함)·시간외(연장·휴일·조기)에 근무일대체를 더했다. 근무일대체는 휴일에 일하고 다른 날을 쉬는 것(또는 그 반대)으로, 예전에는 어느 화면에도 나오지 않았다.
// 선택적 근로시간제('1개월단위'·'3개월단위')는 하루 일정이 아니라 몇 달짜리 근무제 적용 기간이라 달력에 올리지 않는다(날마다 찍히면 오히려 가린다).
export const attKindOf = item => (/근무일\s*대체/.test(item) ? 'swap' : /휴가|연차|반차|병가|공가|대체휴가|보상휴가|(?<!관)외출|조퇴/.test(item) ? 'leave' : /출장|교육/.test(item) ? 'trip' : /연장근무|휴일근무|조기근무|시간외\s*근무/.test(item) ? 'ot' : '');
const kindOfItem = attKindOf;
function pickInfo(idx, r) {
  const list = idx && idx[`${r.emp}|${r.date}`];
  if (!list || !list.length) return null;
  return list.find(i => i.item === r.item) || list.find(i => kindOfItem(i.item) && kindOfItem(i.item) === kindOfItem(r.item)) || null;
}
export function classifyTeamRow(r, now = new Date()) {
  const c = classifyCore(r, now);
  if (!c) return c;
  // v1.219 다른 직원의 휴가·외출·조퇴 사유는 개인 사정이라 어느 화면에도 넘기지 않는다(시간과 종류만). 내 것과 출장 목적은 그대로 보인다.
  const i = r.info && c.kind === 'leave' && !c.mine ? {...r.info, reason: ''} : r.info || null;
  const detail = c.kind === 'ot' ? c.detail + (i && i.reason ? ` · 사유 ${i.reason}` : '') : appInfoLine(i);
  return {...c, info: i, time: i ? i.time : '', place: i ? i.place : '', reason: i ? i.reason : '', detail};
}
function classifyCore(r, now = new Date()) {
  const item = String(r.item || '');
  // v1.83.2: 외출·조퇴도 그 시간 동안 자리를 비운 것이라 휴가와 같이 센다(홈 하루 띠에 내 외출이 안 보이던 것, 사용자 지적 2026-12-07). '관외출장'의 '외출'은 제외.
  const kind = attKindOf(item);
  if (!kind) return null;
  const base = {kind, label: item, name: r.name, dept: r.dept, date: r.date, mine: !!r.mine, emp: r.emp};
  if (kind !== 'ot') return {...base, state: 'info', detail: ''};
  const s = hmMin(r.appStart), e = hmMin(r.appEnd), leave = hmMin(r.leave);
  const span = `${hmFmt(r.appStart)}~${hmFmt(r.appEnd)}`;
  if (s === null || s === 1440 || e === null) return {...base, state: 'wait', detail: '신청 시각 확인 필요'};
  // 날짜 경계: 신청 종료가 시작보다 이르거나 24:00이면 다음 날 새벽까지로 본다. 지문에는 날짜가 없어 24시간 넘는 근무는 판별하지 못한다.
  const midnight = dayNumber(fmtYmd(r.date)) * 1440;
  const end = midnight + e + (e < s ? 1440 : 0);
  const current = Math.floor(now.getTime() / 60000) + 540;
  if (current < end) return {...base, state: 'wait', detail: `신청 ${span}${leave !== null ? ` · 현재 지문 ${hmFmt(r.leave)}` : ''}`};
  if (r.fingerprintChecked === false) return {...base, state: 'wait', detail: `신청 ${span} · 퇴근 지문 미조회`};
  if (r.leave && (leave === null || leave === 0 || leave === 1440)) return {...base, state: 'wait', detail: `신청 ${span} · 퇴근 지문 시각 확인 필요`};
  // v1.25: 근무일이 아닌 날의 시간외는 출근 지문도 본다(평일 시간외는 퇴근 지문만). v1.61부터 연장근무도 같다.
  const nonWork = attNonWorkday(r.date, {item, rows: [r]}), noCome = nonWork && hmMin(r.come) === null;
  if (leave === null || noCome) return {...base, state: 'miss', nonWork, detail: `신청 ${span} · ${[noCome ? '출근' : '', leave === null ? '퇴근' : ''].filter(Boolean).join('·')} 지문 없음`};
  return {...base, state: 'ok', nonWork, detail: `신청 ${span} · ${nonWork ? `출근 지문 ${hmFmt(r.come)} · ` : ''}퇴근 지문 ${hmFmt(r.leave)}`};
}
export function buildTeamCalendar(rows = [], now = new Date(), idx = null) {
  const byDate = {}, problems = [];
  const expanded = rows.flatMap(r => String(r.item || '').split(/\s*[,;/+·]\s*/).filter(Boolean).map(item => ({...r, item})));
  for (const r0 of expanded) {
    const r = r0.info ? r0 : {...r0, info: pickInfo(idx, r0)};
    const c = classifyTeamRow(r, now);
    if (!c) continue;
    // v1.153 다른 직원의 시간외·휴일근무도 '그날 근무한다'는 사실로 보인다(주말 휴일근무가 홈·달력에 아무것도 안 나오던 것). 지문 판정은 내 것만 하므로 상태는 정보로 둔다.
    if (c.kind === 'ot' && !c.mine) { c.state = 'info'; c.detail = c.info && c.info.time ? '신청 ' + c.info.time : ''; }
    (byDate[c.date] = byDate[c.date] || []).push(c);
    if (c.kind === 'ot' && c.mine && c.state === 'miss') problems.push(c);
  }
  const order = {ot: 0, leave: 1, trip: 2, swap: 3};
  for (const d of Object.keys(byDate)) byDate[d].sort((a, b) => (b.mine - a.mine) || (order[a.kind] - order[b.kind]) || String(a.name ?? '').localeCompare(String(b.name ?? ''), 'ko'));
  problems.sort((a, b) => (b.mine - a.mine) || b.date.localeCompare(a.date));
  return {byDate, problems, depts: [...new Set(rows.map(r => r.dept).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ko'))};
}

// 홈 요약: 오늘 부재(휴가·출장)와 최근 7일 시간외 퇴근 지문 확인 필요
export function teamHomeSummary(cal, now = new Date()) {
  const today = kstNow(now).date.replace(/-/g, '');
  const day = (cal && cal.byDate && cal.byDate[today]) || [];
  const from = new Date(now.getTime() - 7 * 86400000), f8 = kstNow(from).date.replace(/-/g, '');
  const problems = ((cal && cal.problems) || []).filter(p => p.date >= f8 && p.date <= today);
  return {leave: day.filter(x => x.kind === 'leave'), trip: day.filter(x => x.kind === 'trip'), ot: day.filter(x => x.kind === 'ot'), swap: day.filter(x => x.kind === 'swap'), problems};
}

// ---------------------------------------------------------------------------
// 도래하지 않은 날짜: 근태/출장 신청 현황(결재 중 포함)을 날짜별 행으로 펼친다. 지문은 아직 없으므로 신청만 보여 준다.
// ---------------------------------------------------------------------------
/** 살아 있는 신청만 남긴다: 취소 신청 자체, 취소된 원 신청, 삭제 요청·삭제된 문서를 뺀다. */
function attLiveApps(apps) {
  // 승인된 취소(음수 근태량)는 같은 직원·종류·기간·시간의 원 신청과 1:1로 상쇄한다.
  // 정확한 대응이 여러 건이면 임의로 삭제하지 않는다. 취소 신청 자체는 자리 비움이 아니다.
  const input = (Array.isArray(apps) ? apps : []).filter(Boolean);
  const negative = a => Number(a.appTm) < 0 || Number(a.appDy) < 0;
  const identity = a => [a.empCd, a.atNm, a.startDt, a.endDt || a.startDt, a.startTm, a.endTm].map(x => String(x || ''));
  const cancelled = new Set();
  for (const a of input.filter(x => negative(x) && String(x.approState) === '1')) {
    const key = identity(a);
    if (key.some(x => !x)) continue;
    const matches = input.filter(x => !negative(x) && !cancelled.has(x) && String(x.approState) === '1' && identity(x).every((v, i) => v === key[i]) && Number(x.appTm) === -Number(a.appTm) && Number(x.appDy) === -Number(a.appDy));
    if (matches.length === 1) cancelled.add(matches[0]);
  }
  return input.filter(a => !negative(a) && !cancelled.has(a) && a.deleteReqYn !== 'Y' && a.docdelYn !== 'N');
}
export function expandPlanned(apps = [], {fromYmd, toYmd, todayYmd, meCd = '', includePast = false} = {}) {
  const out = [];
  const toDay = s => Math.floor(Date.parse(fmtYmd(s) + 'T00:00:00Z') / 86400000);
  const ymdOf = n => new Date(n * 86400000).toISOString().slice(0, 10).replace(/-/g, '');
  const seen = new Set();
  for (const a of attLiveApps(apps)) {
    const s = String(a.startDt || a.atDt || ''), e = String(a.endDt || a.startDt || a.atDt || '');
    if (!/^\d{8}$/.test(s) || !/^\d{8}$/.test(e)) continue;
    const key = [a.empCd, a.appDt, a.appSq, s, e, a.atNm, a.startTm, a.endTm].join('|');
    if (seen.has(key)) continue; seen.add(key);
    const leaveLike = /휴가|연차|반차|병가|공가|보상|대체/.test(String(a.atNm || ''));
    // 조회 범위와 오늘로 먼저 잘라서(수개월짜리 신청도 안전하게) 하루씩 펼친다
    const lo = Math.max(toDay(s), toDay(String(fromYmd)), includePast ? -Infinity : toDay(String(todayYmd))), hi = Math.min(toDay(e), toDay(String(toYmd)));
    for (let d = lo; d <= hi; d++) {
      const ymd = ymdOf(d), dow = new Date(d * 86400000).getUTCDay();
      if (leaveLike && s !== e && (dow === 0 || dow === 6)) continue; // 여러 날 휴가는 주말을 쉬는 날로 세지 않는다(출장·휴일근무는 주말도 포함)
      out.push({emp: String(a.empCd || ''), name: a.korNm || a.empNm || '', dept: a.deptNm || '', date: ymd, item: a.atNm || '', appStart: a.startTm || '', appEnd: a.endTm || '', come: '', leave: '', fingerprintChecked: false, result: '', mine: !!meCd && String(a.empCd) === String(meCd), pending: String(a.approState) !== '1', info: appInfo(a)});
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// v1.148 지난 날의 근태: '일별 근태 기록'(직원·날짜마다 한 줄, 대표 근태 하나만 담김)과 '근태 신청 현황'(신청마다 한 줄)을 합친다.
// 예전에는 지난 날을 일별 기록만으로 그려서, 같은 날 출장과 연장근무·조퇴처럼 근태가 둘 이상이면 하나만 보이고 나머지(특히 시간외·휴일근무)가 사라졌다
// (2026-12-12 실제 자료: 12/1·12/10·12/11·11/19 등 내 시간외가 달력에서 빠짐). 신청 현황을 모두 살리고, 일별 기록은 지문(출근·퇴근)과 신청이 없는 날의 기록을 채운다.
//  daily: 일별 기록 행, planned: expandPlanned 행(includePast), todayYmd: 오늘(이전 날짜에만 지문을 붙인다). 반환: 달력(buildTeamCalendar)에 넣을 행.
export function mergeAttendanceRows(daily = [], planned = [], {todayYmd = ''} = {}) {
  const split = r => String(r.item || '').split(/\s*[,;/+·]\s*/).filter(Boolean);
  const have = new Set(), dayRow = new Map();
  const nm = s => String(s || '').replace(/\([^)]*\)/g, '').replace(/\s+/g, '');
  for (const p of planned || []) { if (attKindOf(String(p.item || ''))) for (const it of split(p)) have.add(`${p.emp}|${p.date}|${nm(it)}`); }
  for (const r of daily || []) { const k = `${r.emp}|${r.date}`; if (!dayRow.has(k)) dayRow.set(k, r); }
  const out = [];
  for (const r of daily || []) {
    const parts = split(r), keep = parts.filter(it => !attKindOf(it) || !have.has(`${r.emp}|${r.date}|${nm(it)}`));
    if (!keep.length) continue; // 신청 현황에 같은 이름의 근태가 있으면 그쪽(시간·장소·사유까지 있는 것)을 쓴다
    out.push(keep.length === parts.length ? r : {...r, item: keep.join(', ')});
  }
  for (const p of planned || []) {
    const d = p.date < String(todayYmd || '99999999') ? dayRow.get(`${p.emp}|${p.date}`) : null;
    out.push(d ? {...p, come: d.come || '', leave: d.leave || '', fingerprintChecked: true, result: d.result || '', otMin: d.otMin, holiOtMin: d.holiOtMin, recognizedMin: d.recognizedMin} : p);
  }
  return out;
}

// ---------------------------------------------------------------------------
// 연차·휴가 사용 내역 ↔ 내 상신 문서(문서번호): 제목이 같은 문서끼리 짝짓는다(v1.89, 내려받기 파일의 '문서번호(일자)').
// 같은 날 같은 제목이 둘이면(오전·오후 외출) 신청일이 같은 문서를 먼저, 그다음 올린 시각 순으로 하나씩 짝짓는다. 못 찾으면 비운다.
// ---------------------------------------------------------------------------
/** @returns {Array<{docNo:string, date:string}|null>} history와 같은 순서 */
export function leaveDocNos(history = [], docs = []) {
  const d8 = v => String(v || '').replace(/\D/g, '').slice(0, 8);
  const pool = new Map();
  for (const d of Array.isArray(docs) ? docs : []) {
    const k = String(d && d.title || '').trim(), no = String(d && d.docNo || '').trim();
    if (!k || !no || no === '-' || /취소|반려|회수/.test(String(d.status || '') + String(d.form || ''))) continue;
    if (!pool.has(k)) pool.set(k, []);
    pool.get(k).push({docNo: no, date: d8(d.date), at: String(d.date || ''), used: false});
  }
  for (const list of pool.values()) list.sort((a, b) => a.at.localeCompare(b.at));
  const list = Array.isArray(history) ? history : [];
  const order = list.map((u, i) => i).sort((a, b) => `${d8(list[a]?.applied)}${d8(list[a]?.start)}${list[a]?.startTime || ''}`.localeCompare(`${d8(list[b]?.applied)}${d8(list[b]?.start)}${list[b]?.startTime || ''}`));
  const out = list.map(() => null);
  for (const i of order) {
    const u = list[i], cand = (pool.get(String(u && u.title || '').trim()) || []).filter(x => !x.used);
    const hit = cand.find(x => x.date && x.date === d8(u.applied)) || cand[0];
    if (hit) { hit.used = true; out[i] = {docNo: hit.docNo, date: hit.date}; }
  }
  return out;
}

const ATT_LEAVE_ITEM = /휴가|연차|반차|병가|공가|보상|외출|조퇴|근무일대체/;
/** 휴가처럼 근무에서 빠지는 신청인지. '연장근무(보상)'은 이름에 보상이 있어도 일한 것이다. */
const attIsLeaveItem = item => ATT_LEAVE_ITEM.test(item) && !/(연장|휴일|조기|야간|시간외)\s*근무/.test(item);
/** 평소 근무하는 평일인지. 재단은 평일 출퇴근 지문을 찍지 않으므로 그룹웨어가 '결근'으로 적은 날도 신청이 없으면 정상 근무다. */
export function attPlainWorkday(r, dow, apps) {
  return !!r && dow >= 1 && dow <= 5 && !r.holiday && !/휴일|휴가|조퇴|지각/.test(String(r.result || '')) && !(apps || []).some(x => attIsLeaveItem(x.item));
}
/** 승인된 하루 이상 휴가가 낀 날짜(yyyymmdd) 모음. */
export function attLeaveDays(history) {
  const out = new Set(), day = v => String(v || '').replace(/\D/g, '').slice(0, 8);
  const at = d8 => (/^\d{8}$/.test(d8) ? Date.UTC(+d8.slice(0, 4), +d8.slice(4, 6) - 1, +d8.slice(6, 8)) : NaN);
  for (const u of Array.isArray(history) ? history : []) {
    if (!u?.approved || !(Number(u.days) >= 1)) continue;
    const a = at(day(u.start)), b = at(day(u.end || u.start));
    if (!(a <= b)) continue;
    for (let t = a; t <= b; t += 86400000) out.add(new Date(t).toISOString().slice(0, 10).replace(/-/g, ''));
  }
  return out;
}
/** 그날 신청 가운데 승인된 종일 휴가가 있는지(반차·외출·조퇴·결재 중은 아니다). 연차 원장은 올해 것만 읽으므로 지난 연말 등은 신청으로 판정한다. */
export function attFullDayLeave(infos) {
  return (infos || []).some(x => {
    if (!x || x.pending || attKindOf(x.item) !== 'leave' || /반차|외출|조퇴/.test(x.item)) return false;
    const [a, b] = attDaySpan(x) || [0, 0];
    return b - a - Math.max(0, Math.min(b, 780) - Math.max(a, 720)) >= 480;
  });
}
// 신청 한 건이 그날 차지하는 [시작, 끝) 분. 시각이 비어 있으면(0000~0000 포함) 반차는 정해진 시간, 종일 휴가는 09:00~18:00, 그 밖(외출·출장·시간외 등)은 알 수 없어 null.
// 자정을 넘기면 첫날은 자정까지·다음 날은 끝 시각까지다.
function attDaySpan(x, d8 = '') {
  const m = /^(\d{2}):(\d{2})~(\d{2}):(\d{2})$/.exec(x.time || '');
  const a = m ? +m[1] * 60 + +m[2] : 0, b = m ? +m[3] * 60 + +m[4] : 0;
  if (a === b) return /오전반차/.test(x.item) ? [540, 840] : /오후반차/.test(x.item) ? [840, 1080] : /휴가|연차|병가|공가/.test(x.item) && !/보상/.test(x.item) ? [540, 1080] : null;
  return b > a ? [a, b] : d8 && x.start && x.start !== d8 ? [0, b] : [a, 1440];
}
/** 고른 기간(YYYY-MM-DD, 최대 1년)의 start~end(HH:MM)와 시간이 실제로 겹치는 내 신청. 시각을 알 수 없는 신청은 겹친다고 하지 않고 unknown으로 따로 표시한다. end가 비면 자정까지로 본다. 근무제 기간('1개월단위')처럼 근태 종류가 아닌 것은 뺀다. */
export function attOverlaps({from, to = from, start, end = '', infosOf}) {
  const min = v => +v.slice(0, 2) * 60 + +v.slice(3), a = min(start), b = end ? min(end) : 1440, out = [];
  for (let i = 0, t = Date.parse(from + 'T00:00:00Z'), z = Date.parse(to + 'T00:00:00Z'); i < 366 && t <= z; i++, t += 86400000) {
    const date = new Date(t).toISOString().slice(0, 10), d8 = date.replace(/-/g, '');
    for (const x of infosOf(d8) || []) {
      if (!attKindOf(x.item)) continue;
      const span = attDaySpan(x, d8);
      if ((!span || span[0] < b && span[1] > a) && !out.some(o => o.date === date && o.item === x.item && o.time === x.time)) out.push({date, item: x.item, time: x.time || '', ...(span ? {} : {unknown: true})});
    }
  }
  return out;
}

// 내 신청(결재 중 포함). 취소·반려된 것은 뺀다.
const attMyApps = (apps, me) => attLiveApps(apps).filter(a => me && String(a.empCd) === String(me) && ['0', '1', '5'].includes(String(a.approState)) && !/취소신청/.test(a.title || ''));
const attHm4 = v => (/^\d{4}$/.test(v || '') && v !== '0000' ? v : '');
/** 다가오는 휴가: 연차 원장(그 해 것만 있음)에 내 신청을 더한다. 같은 날·같은 종류는 한 번만. days가 null이면 일수를 모르는 것이다. */
export function leaveUpcoming(ledger, apps, me, today) {
  const t8 = String(today).replace(/\D/g, ''), out = (Array.isArray(ledger) ? ledger : []).filter(Boolean);
  for (const a of attMyApps(apps, me)) {
    const kind = String(a.atNm || ''), start = String(a.startDt || ''), end = String(a.endDt || a.startDt || ''), st = attHm4(a.startTm);
    if (attKindOf(kind) !== 'leave' || !/^\d{8}$/.test(start) || end < t8) continue;
    if (out.some(u => u.start === start && u.kind === kind && (!st || !attHm4(u.startTime) || u.startTime === st))) continue;
    out.push({start, end, startTime: st, endTime: attHm4(a.endTm), kind, days: Number(a.appDy) > 0 ? Number(a.appDy) : null, title: a.title || '', approved: String(a.approState) === '1'});
  }
  return out.sort((a, b) => `${a.start}${attHm4(a.startTime)}`.localeCompare(`${b.start}${attHm4(b.startTime)}`));
}
const ATT_START_MIN = {외출: 60, 조퇴: 120, 보상휴가: 60}; // 시간으로 정하는 휴가의 처음 값(분)
/**
 * 최근 내 신청에서 가장 많이 쓴 종류(같으면 최근 것). type: leave|trip|overtime, balances: 유형별 남은 일수({basic, reward, change}).
 * 휴가는 잔여가 처음 값보다 적거나 잔여를 모르면 고르지 않는다.
 */
export function usualAttendanceChoice(apps, me, type = 'leave', balances = null) {
  const by = new Map();
  for (const a of attMyApps(apps, me)) {
    if (attendanceCategory(a) !== type) continue;
    const name = String(a.atNm || '').replace(/\s+/g, ''), pay = type !== 'overtime' ? '' : /\(보상\)$/.test(name) ? '보상' : '수당', kind = pay ? name.replace(/\(보상\)$/, '') : name;
    if (type === 'leave') {
      const [key, , unit] = Object.hasOwn(LEAVE_PREVIEW_TYPES, kind) ? LEAVE_PREVIEW_TYPES[kind] : [];
      if (!key || !(balances?.[key] * 480 >= (unit || ATT_START_MIN[kind]))) continue;
    }
    const k = kind + pay, o = by.get(k) || {kind, pay, n: 0, last: ''};
    by.set(k, o); o.n++;
    if (String(a.startDt) > o.last) o.last = String(a.startDt);
  }
  const top = [...by.values()].sort((a, b) => b.n - a.n || b.last.localeCompare(a.last))[0];
  return top ? {kind: top.kind, pay: top.pay} : null;
}
/** 최근 방문처: 내 출장 신청을 최근 것부터, 방문처와 목적이 같으면 한 번만. */
export function recentTrips(apps, me, max = 3) {
  const seen = new Set(), at = a => `${a.appDt || ''}${a.startDt || ''}${a.startTm || ''}`;
  return attMyApps(apps, me).filter(a => attendanceCategory(a) === 'trip' && String(a.place || '').trim()).sort((a, b) => at(b).localeCompare(at(a)))
    .map(a => ({place: a.place.trim(), reason: String(a.reason || '').trim()}))
    .filter(x => { const k = x.place + '\n' + x.reason; return !seen.has(k) && seen.add(k); }).slice(0, max);
}

/**
 * 하루의 근태 판정. 근태 달력과 업무 현황이 같은 함수를 쓴다(두 화면이 다른 답을 내지 않게).
 * kind: leave 휴가 · missing 지문 확인 필요 · work 정상 근무 · part 일부 근무 · off 휴일 · applied 신청 있음 · none 자료 없음
 * label: 달력 칸 글자, system: 판정과 다른 그룹웨어 원래 값(날짜 상세에 그대로 보인다).
 */
export function attDayState({d8, r = null, apps = [], leave = false, miss = null, holiday = '', today = ''}) {
  const dow = new Date(Date.UTC(+d8.slice(0, 4), +d8.slice(4, 6) - 1, +d8.slice(6, 8))).getUTCDay();
  const weekend = dow === 0 || dow === 6, list = apps || [], result = String(r?.result || '').trim();
  const rest = !!r && (!!r.holiday || /휴일/.test(result));
  const worked = !!r && (!!r.come || (/정상/.test(result) && !/휴일/.test(result)));
  const plain = attPlainWorkday(r, dow, list);
  const pastNoRow = !r && !holiday && d8 < today && !weekend && !leave && !list.some(x => attIsLeaveItem(x.item)); // 근태 자료가 아직 안 들어온 지난 평일(어제 등)
  const kind = leave ? 'leave' : !r ? (pastNoRow ? 'work' : weekend || (holiday && !list.length) ? 'off' : list.length ? 'applied' : 'none') : miss ? 'missing' : plain || (worked && /정상/.test(result)) ? 'work' : worked ? 'part' : rest ? 'off' : 'part';
  const base = leave ? '휴가' : !r ? (pastNoRow ? '근무' : weekend ? '휴일' : list.length ? '신청' : '') : miss ? (miss.missing || ['퇴근']).join('·') + ' 지문 확인 필요' : worked || plain ? '근무' : rest ? '휴일' : r.item || (!r.come && !r.leave) ? '' : result.slice(0, 8);
  return {kind, label: holiday && (!base || base === '휴일') ? holiday : base, plain, system: kind === 'work' && result && !/정상/.test(result) ? result : ''};
}

// ---------------------------------------------------------------------------
// 직원 근태 일정 표시 부서 범위(우리 부서만 / 전체 부서 / 다른 부서 선택).
// 달력·홈·설정·비서 대화가 같은 규칙으로 부서를 거르고, 예정 신청 권한 범위를 정직하게 판정한다.
// ---------------------------------------------------------------------------
/** 그룹웨어 조직도·근태의 `(지점)` 꼬리를 떼어 같은 부서를 하나로 맞춘다. */
export const attDeptBase = name => String(name || '').replace(/\s*[（(]\s*지점\s*[)）]/g, '').trim();
const attCleanDepts = list => [...new Set((Array.isArray(list) ? list : []).filter(x => typeof x === 'string').map(attDeptBase).filter(x => x && x.length <= 30))].sort((a, b) => a.localeCompare(b, 'ko')).slice(0, 30);

/**
 * 조직도(GW.organizationTree)와 조회된 근태 부서를 합쳐 전체 부서 목록을 만든다.
 * - `(지점)` 분리 키는 본 부서 이름으로 합쳐 중복을 없앤다.
 * - 회사/사업장 최상위(orgGubun c·b)와 d 숫자 키가 아닌 항목·숨긴 조직은 제외하되, 근태 기록에 실제로 있는 부서와 내 부서는 유지한다.
 * - 내 부서 → 공식 조직 순서(실제로 존재하는 부서만) → 나머지 가나다순.
 */
export function attOrgDepts(tree = [], {myDept = '', extra = [], official = [], hidden = []} = {}) {
  const mine = attDeptBase(myDept), hide = new Set((Array.isArray(hidden) ? hidden : []).map(attDeptBase).filter(Boolean));
  const out = new Set();
  if (mine) out.add(mine);
  for (const raw of Array.isArray(extra) ? extra : []) { const d = attDeptBase(raw); if (d) out.add(d); }
  for (const n of Array.isArray(tree) ? tree : []) {
    if (!n || typeof n !== 'object') continue;
    const key = String(n.key || ''), gubun = String(n.orgGubun || '').toLowerCase();
    if (key && !/^d[0-9]+$/.test(key)) continue;
    if (gubun === 'c' || gubun === 'b') continue;
    const d = attDeptBase(n.name);
    if (!d || d.length > 30 || hide.has(d)) continue;
    out.add(d);
  }
  const rank = new Map((Array.isArray(official) ? official : []).map((n, i) => [attDeptBase(n), i]));
  return [...out].sort((a, b) => {
    if (a === mine) return -1;
    if (b === mine) return 1;
    const ra = rank.has(a) ? rank.get(a) : 1e6, rb = rank.has(b) ? rank.get(b) : 1e6;
    if (ra !== rb) return ra - rb;
    return a.localeCompare(b, 'ko');
  });
}

/** 근태 일정 표시 부서 설정을 `{mode:'mine'|'all'|'pick', depts:string[]}`으로 정리한다. */
export function attTeamDeptScope(v) {
  if (v === 'all') return {mode: 'all', depts: []};
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    if (v.mode === 'all') return {mode: 'all', depts: []};
    if (v.mode === 'pick') return {mode: 'pick', depts: attCleanDepts(v.depts)};
  }
  return {mode: 'mine', depts: []};
}

/** 우리 부서 기록물철 가운데 올해(없으면 가장 최근 해)의 근무상황부. */
export function attBindersOf(tree = [], year = '') {
  const l = (Array.isArray(tree) ? tree : []).filter(b => b && /^근무상황부\([^()]{1,28}\)$/.test(b.name || '') && (!year || String(b.year) <= String(year))), y = l.map(b => String(b.year)).sort().pop();
  return [...new Set(l.filter(b => String(b.year) === y).map(b => b.name))].slice(0, 8);
}
/**
 * 기록물철을 고르기 쉬운 순서로: 내가 최근에 쓴 철이 먼저, 쓴 적이 없으면 여러 사람이 함께 쓰는 철이 먼저(한 사람만 쓰는 철은 뒤로).
 * docs: {철 이름: 최근 문서 [{drafter, date}]}. 문서를 읽지 못한 철은 순서를 짐작하지 않고 뒤에 원래 순서로 둔다.
 */
export function attBinderSort(names = [], docs = {}, me = '') {
  const info = new Map(names.map((n, i) => { const l = Array.isArray(docs[n]) ? docs[n] : []; return [n, {i, mine: me ? l.filter(d => d.drafter === me).map(d => String(d.date || '')).sort().pop() || '' : '', many: new Set(l.map(d => d.drafter).filter(Boolean)).size}]; }));
  return [...names].sort((a, b) => { const x = info.get(a), y = info.get(b); return y.mine.localeCompare(x.mine) || y.many - x.many || x.i - y.i; });
}

/**
 * 현재 부서 범위 설정에 따라 어떤 부서의 직원 근태를 보여 줄지 계산한다.
 * myDept: 로그인 계정의 실제 부서명(모르면 ''), availableDepts: 조회된 부서 목록.
 */
export function attDeptFilter(scope, {myDept = '', availableDepts = [], fallbackDept = ''} = {}) {
  const sc = attTeamDeptScope(scope), list = (Array.isArray(availableDepts) ? availableDepts : []).map(attDeptBase).filter(Boolean);
  const real = attDeptBase(myDept), fb = attDeptBase(fallbackDept);
  const own = real || (!list.length || list.includes(fb) ? fb : '');
  if (sc.mode === 'all') return {mode: 'all', depts: [], all: true, empty: false, label: '전체 부서', match: () => true};
  if (sc.mode === 'pick') {
    if (sc.depts.length) {
      const set = new Set(sc.depts.map(attDeptBase)), label = sc.depts.length === 1 ? sc.depts[0] : `${sc.depts[0]} 외 ${sc.depts.length - 1}곳`;
      return {mode: 'pick', depts: sc.depts, all: false, empty: false, label, match: d => set.has(attDeptBase(d))};
    }
    return {mode: 'pick', depts: own ? [own] : [], all: !own, empty: true, label: own ? `${own} (부서 미선택)` : '부서 미선택', match: own ? d => attDeptBase(d) === own : () => true};
  }
  return {mode: 'mine', depts: own ? [own] : [], all: !own, empty: false, label: own || '우리 부서', match: own ? d => attDeptBase(d) === own : () => true};
}

/**
 * 전체 또는 다른 부서를 보는 중인데, 근태 신청 현황(오늘·예정)이 우리 부서 것만 내려온 것으로 보이면 true.
 * 그룹웨어 권한 제한을 숨기지 않고 안내하기 위한 판정이다.
 */
export function attScopeMissingPlanned(scope, {myDept = '', plannedDepts = [], allDepts = []} = {}) {
  const sc = attTeamDeptScope(scope);
  if (sc.mode === 'mine') return false;
  const mine = attDeptBase(myDept);
  const planned = new Set((Array.isArray(plannedDepts) ? plannedDepts : []).map(attDeptBase).filter(Boolean));
  if (!mine || planned.size !== 1 || !planned.has(mine)) return false;
  const all = new Set((Array.isArray(allDepts) ? allDepts : []).map(attDeptBase).filter(Boolean));
  if (sc.mode === 'all') return [...all].some(d => d !== mine);
  return sc.depts.some(d => attDeptBase(d) !== mine);
}
