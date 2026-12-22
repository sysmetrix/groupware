// GW 비서 · 그룹웨어 → 구글 캘린더 동기화 계획(순수 함수). 스킬 bwyf-gcal-sync의 원칙을 코드로 옮긴 것이다.
//  - 레이어 격리: 근태 → "5 BWYF 근태", 문서에서 읽은 기한 → "4 BWYF 개인". (부서 행사·메신저 일정은 원문 확인이 필요해 자동 계획에서 제외)
//  - 결재완료 건만 등록 후보. 결재 중인 건은 보류. 추측으로 만든 일정은 없다(모든 후보는 그룹웨어의 실제 신청·문서에서 나온다).
//  - 메모 서식: 근태 "{결재문서제목}, {문서번호}\n- 출장목적/근무내용/휴고사유: …", 그 밖은 출처 메타데이터 표준.
//  - 등록은 사용자가 구글 일정 작성 화면에서 [저장]을 직접 누른다(사전 승인 원칙). 이 모듈은 URL과 메모를 만들 뿐이다.
// briefing.mjs 뒤에 이어 붙어 한 범위로 번들되므로 import 금지, 비공개 이름은 gs 접두, 내보내기 이름은 gsyncXxx.
export const GSYNC_LAYERS = {attend: '5 BWYF 근태', personal: '4 BWYF 개인', dept: '3 BWYF 부서'};
const gsDow = ymd => '일월화수목금토'[new Date(Date.UTC(+ymd.slice(0, 4), +ymd.slice(4, 6) - 1, +ymd.slice(6, 8))).getUTCDay()];
const gsDash = ymd => `${ymd.slice(0, 4)}.${ymd.slice(4, 6)}.${ymd.slice(6, 8)}(${gsDow(ymd)})`;
const gsPlus = (ymd, n) => new Date(Date.UTC(+ymd.slice(0, 4), +ymd.slice(4, 6) - 1, +ymd.slice(6, 8) + n)).toISOString().slice(0, 10).replace(/-/g, '');
const gsValidYmd = s => /^\d{8}$/.test(String(s || '')) && gsPlus(String(s), 0) === String(s);
const gsValidTm = s => /^\d{4}$/.test(String(s || '')) && (+String(s).slice(0, 2) < 24 || String(s) === '2400') && +String(s).slice(2) < 60;
const gsHm = s => `${s.slice(0, 2)}:${s.slice(2)}`;
const gsOne = s => String(s ?? '').replace(/\s+/g, ' ').trim();

/** 근태 항목명 → 종류. 일정이 아닌 항목은 ''. */
export function gsyncKind(atNm) {
  const n = String(atNm || '');
  if (/출장|사외교육|교육/.test(n)) return 'trip';
  if (/연장근무|휴일근무|조기근무|시간외|근무일대체|휴일대체/.test(n)) return 'ot';
  if (/휴가|연차|반차|병가|공가|대체|보상|외출|조퇴/.test(n)) return 'leave';
  return '';
}
const GS_REASON_LABEL = {trip: '출장목적', ot: '근무내용', leave: '휴고사유'}; // 스킬 표준 표기(‘휴고사유’)를 그대로 따른다

/** 시간 표기 (8, 3.5 …) : 신청 시간(분) → 없으면 시작·종료 → 없으면 일수×8 */
export function gsyncHours(a) {
  let min = Number(a.appTm);
  if (!(min > 0) && gsValidTm(a.startTm) && gsValidTm(a.endTm) && !(a.startTm === '0000' && a.endTm === '0000')) { const s = +a.startTm.slice(0, 2) * 60 + +a.startTm.slice(2), e = +a.endTm.slice(0, 2) * 60 + +a.endTm.slice(2); min = e > s ? e - s : e + 1440 - s; }
  if (!(min > 0)) min = (Number(a.appDy) > 0 ? Number(a.appDy) : 1) * 480;
  const h = Math.round(min / 30) / 2;
  return Number.isInteger(h) ? String(h) : h.toFixed(1);
}

/** 일정명: 사용자의 실제 구글 캘린더 관례를 따른다 — 출장 관내출장(8), 시간외 시간외(3)·시간외(보상3), 휴일근무(8), 외출(3)·조퇴(2)·오전반차(4), 그 밖의 휴가는 이름만(대체휴가).
 *  v1.61: 휴일근무(N)은 근무일대체(휴일근무명령)만. 주말의 시간외근무신청(항목 ‘휴일근무’)은 시간외(N)이다(주차별 근무시간의 초과근무와 같은 구분). */
export function gsyncTitle(a, kind) {
  const n = String(a.atNm || ''), h = gsyncHours(a), comp = /보상/.test(n);
  if (kind === 'trip') return `${n}(${h})`;
  if (kind === 'ot') return /근무일대체|휴일대체/.test(n) ? `휴일근무(${comp ? '보상' : ''}${h})` : `시간외(${comp ? '보상' : ''}${h})`;
  if (/외출|조퇴/.test(n)) return `${n}(${h})`;
  if (/반차/.test(n)) return `${n.replace(/\(보상\)/, '')}(${h})`;
  return n;
}

/** 구글 일정 작성 주소의 dates 값. 하루 안의 시간 지정은 로컬 타임스탬프, 그 밖은 종일(종료일 다음 날). */
export function gsyncDates(startYmd, endYmd, startTm, endTm) {
  const s = String(startYmd), e = String(endYmd || startYmd);
  if (!gsValidYmd(s) || !gsValidYmd(e) || e < s) return null;
  if ((startTm && (!gsValidTm(startTm) || startTm === '2400')) || (endTm && !gsValidTm(endTm))) return null;
  const timed = s === e && gsValidTm(startTm) && gsValidTm(endTm) && !(startTm === '0000' && endTm === '0000') && startTm !== endTm;
  if (!timed) return {allDay: true, dates: `${s}/${gsPlus(e, 1)}`};
  const next = endTm <= startTm || endTm === '2400';
  const endDay = next ? gsPlus(s, 1) : s, et = endTm === '2400' ? '0000' : endTm;
  return {allDay: false, dates: `${s}T${startTm}00/${endDay}T${et}00`};
}

export function gsyncAttendMemo(a, kind) {
  const m = String(a.startDt || '').slice(4, 6), d = String(a.startDt || '').slice(6, 8);
  const title = gsOne(a.title) || `(${m}-${d})${a.atNm}(${a.korNm || ''})`;
  const head = a.noDoc ? `${title}, ${a.noDoc}` : title;
  const reason = gsOne(a.reason);
  const lines = [head];
  if (reason) lines.push(`- ${GS_REASON_LABEL[kind]}: ${reason}`);
  if (kind === 'trip' && gsOne(a.place)) lines.push(`- 행선지: ${gsOne(a.place)}`);
  return lines.join('\n');
}

export function gsyncDeadlineMemo(d, now = new Date()) {
  const ymd = String(d.date || '').replace(/-/g, '');
  const k = new Date(now.getTime() + 9 * 3600000).toISOString();
  return [`[일정/업무 상세 안내]`, `• 일정명: ${gsOne(d.title)}`, `• 일시: ${gsDash(ymd)}${d.time ? ' ' + d.time : ''}`, '', `[출처 메타데이터]`, `• 출처 시스템: 그룹웨어 ${gsOne(d.source) || '문서'}`, `• 출처 세부정보: ${gsOne(d.title).slice(0, 80)}`, `• 확인/확정 일시: ${k.slice(0, 10).replace(/-/g, '.')} ${k.slice(11, 16)}`, `• 안내: 문서에서 읽은 기한입니다. 원문을 확인한 뒤 등록하세요.`].join('\n');
}

/** 상태 결정: 사용자가 표시했거나 구글에서 확인되면 synced, 비슷한 일정이 있으면 similar, 대조했는데 없으면 ready, 대조 전이면 unverified. */
function gsyncSettle(ev, synced, existing, ready) {
  if (!ready) { ev.state = 'hold'; return; }
  if (synced[ev.key]) { ev.state = 'synced'; ev.verified = 'user'; return; }
  const m = gsyncMatch(ev, existing);
  ev.match = m;
  ev.state = m.level === 'exact' ? 'synced' : m.level === 'similar' ? 'similar' : m.level === 'none' ? 'ready' : 'unverified';
  if (m.level === 'exact') ev.verified = 'google';
}

/** 구글에서 읽은 일정의 캘린더 이름이 이 레이어의 것인지. 기본 이름("5 BWYF 근태"·"근태")이거나, 사용자가 직접 고른 캘린더의 이름·주소와 같으면 맞다. */
const gsPlain = s => String(s ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
const gsInCal = (cal, layer, own) => { if (!cal) return false; const bare = String(layer).replace(/^\d+\s*/, '').replace(/^BWYF\s*/, ''); return cal.includes(layer) || cal.includes(bare) || (own || []).some(n => gsPlain(n) === gsPlain(cal)); };
/** 캘린더 설정 목록에서 레이어 이름에 맞는 항목을 찾는다. */
// 이름 비교용: 띄어쓰기·번호·기호·기관 머리글(BWYF)을 떼고 본다. "5 BWYF 근태" → "근태", "BWYF근태" → "근태".
const gsNorm = s => String(s ?? '').toLowerCase().replace(/[\s\d._\-·()[\]]+/g, '').replace(/bwyf/g, '');
/**
 * 레이어(근태·개인·부서)에 쓸 캘린더 ID.
 * ① 사용자가 직접 고른 캘린더(항목의 layer가 레이어 이름 또는 키)가 가장 먼저다.
 * ② 고른 적이 없으면 이름으로 찾는다. 이름을 "근태"·"BWYF근태"처럼 조금 다르게 적어도 같은 것으로 본다.
 * 이름도 없고 고르지도 않았으면 빈 문자열(연결 안 됨).
 */
export function gsyncCalendarId(cals, layerName) {
  const list = (Array.isArray(cals) ? cals : []).filter(c => c && c.id);
  const key = Object.keys(GSYNC_LAYERS).find(k => GSYNC_LAYERS[k] === layerName) || '';
  const picked = list.find(c => c.layer && (c.layer === layerName || c.layer === key));
  if (picked) return picked.id;
  const bare = String(layerName).replace(/^\d+\s*/, ''), want = gsNorm(layerName);
  const hit = list.find(c => { const n = String(c.name || ''); return n === layerName || n.includes(layerName) || (bare && n.includes(bare)) || (want && gsNorm(n).includes(want)); });
  return hit ? hit.id : '';
}

/** 구글 일정 작성 화면 주소(저장은 사용자가 직접). calId가 있으면 그 캘린더가 미리 선택되도록 src를 붙인다. */
export function gsyncUrl(ev, calId = '') {
  const q = [`text=${encodeURIComponent(ev.title)}`, `dates=${ev.dates}`, `details=${encodeURIComponent(ev.details || '')}`];
  if (ev.location) q.push(`location=${encodeURIComponent(ev.location)}`);
  q.push('ctz=Asia%2FSeoul');
  if (calId) q.push(`src=${encodeURIComponent(calId)}`);
  return 'https://calendar.google.com/calendar/u/0/r/eventedit?' + q.join('&');
}

// ---------------------------------------------------------------------------
// 구글 캘린더 대조: 구글 캘린더의 "일 보기"에서 읽은 일정 문장을 기록으로 바꾸고, 그룹웨어 후보와 맞춰 본다.
// (월 보기는 칸마다 일정이 가려져 누락되므로 후보 날짜의 일 보기만 근거로 삼는다.)
// ---------------------------------------------------------------------------
export function gsyncKindOfTitle(title) {
  const t = String(title || '');
  if (/출장|교육/.test(t)) return 'trip';
  if (/시간외|휴일근무|연장근무|조기근무|근무일대체|휴일대체/.test(t)) return 'ot';
  if (/휴가|연차|반차|병가|공가|대체휴|보상|외출|조퇴/.test(t)) return 'leave'; // gsyncKind 가 아는 항목은 여기서도 알아야 올린 일정을 다시 찾는다(대체공휴일은 휴가가 아니다)
  return '';
}
/** 일 보기 일정 한 건의 문장 → {date, cal, title, from, to}. 일정이 아닌 문장(할 일 등)은 null. */
export function gsyncParseDayText(text, ymd) {
  let t = String(text || '').replace(/\s+/g, ' ').trim();
  if (!t || /^할 일|, 완료됨,|, 완료되지 않음,/.test(t) || /^cake /.test(t)) return null;
  t = t.replace(/^\d{4}년 \d{1,2}월 \d{1,2}일 \d{2}:\d{2}~\d{4}년 \d{1,2}월 \d{1,2}일 \d{2}:\d{2}, /, '');
  const m = t.match(/^(?:(\d{2}:\d{2})(?:~(\d{2}:\d{2}))?, )?(.+?), (?:캘린더: )?([^,]+), 위치(?: 없음|:)/)
    || t.match(/^(?:(\d{2}:\d{2})(?:~(\d{2}:\d{2}))?, )?(.+), 캘린더: ([^,]+), \d{4}년 \d{1,2}월 \d{1,2}일/); // 공휴일 캘린더의 일정에는 '위치' 가 없다
  if (!m) return null;
  let title = m[3].trim();
  const dup = title.match(/^(.+?) 종일, (.+)$/); // 종일 일정은 "제목 종일, 제목" 꼴로 읽힌다
  if (dup && dup[1] === dup[2]) title = dup[1];
  title = title.replace(/, 종일$/, '').replace(/ 종일$/, '');
  if (!title) return null;
  return {date: String(ymd), cal: m[4].trim(), title, from: m[1] || '', to: m[2] || ''};
}
export function gsyncNormalizeExisting(payload) {
  const days = payload && payload.days, records = [], dates = [], unknownDates = [];
  if (!days || typeof days !== 'object' || Array.isArray(days)) return {at: Date.now(), dates, records, unknownDates};
  for (const [d, list] of Object.entries(days)) {
    if (!gsValidYmd(d)) continue;
    if (!Array.isArray(list) || dates.length >= 500) { unknownDates.push(d); continue; }
    const parsed = []; let complete = true;
    for (const x of list) {
      if (typeof x === 'string' && /^(?:할 일|cake )|, 완료(?:되지 않음|됨),/.test(x.trim())) continue;
      const r = typeof x === 'string' ? gsyncParseDayText(x, d) : (x && typeof x.title === 'string' && x.title.trim() && typeof x.cal === 'string' && x.cal.trim() ? {date: d, cal: x.cal, title: x.title, from: String(x.from || ''), to: String(x.to || '')} : null);
      if (!r || !r.cal || (r.from && !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(r.from)) || (r.to && !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(r.to))) complete = false;
      else parsed.push(r);
    }
    // A partial or truncated day can never establish absence or an exact match.
    if (!complete || records.length + parsed.length > 5000) { unknownDates.push(d); continue; }
    dates.push(d); records.push(...parsed);
  }
  return {at: Number(payload && payload.at) || Date.now(), dates, records, unknownDates};
}
const gsDays = (s, e) => { const out = []; for (let d = String(s); d <= String(e) && out.length < 40; d = gsPlus(d, 1)) out.push(d); return out; };
/** 대조해야 할 날짜(후보들의 모든 날). 이 날짜들의 일 보기를 읽어 gsyncNormalizeExisting에 넣는다. */
export function gsyncNeedDates(items) { return [...new Set((items || []).filter(i => i.state !== 'hold').flatMap(i => gsDays(i.startYmd, i.endYmd)))].sort(); }
const gsMin = hm => (/^\d{2}:\d{2}$/.test(hm || '') ? +hm.slice(0, 2) * 60 + +hm.slice(3) : null);
/**
 * 후보 하나를 대조한다. 반환 level: 'exact'(해당 레이어에 같은 종류·시간의 일정) | 'similar'(다른 캘린더나 다른 이름으로 같은 시간·종류) | 'none' | 'unknown'(그 날을 읽지 않음)
 */
export function gsyncMatch(item, existing) {
  if (!existing || !Array.isArray(existing.dates) || !existing.dates.length) return {level: 'unknown'};
  const days = gsDays(item.startYmd, item.endYmd);
  if (!days.length || days[days.length - 1] !== item.endYmd || !days.every(d => existing.dates.includes(d) && !(existing.unknownDates || []).includes(d))) return {level: 'unknown'};
  const recs = (existing.records || []).filter(r => days.includes(r.date));
  const inLayer = r => gsInCal(r.cal, item.layer, item.calNames);
  const [is, ie] = String(item.time || '').split('~').map(gsMin);
  const timeExact = r => {
    if (item.allDay) return !r.from;
    if (is === null || !r.from) return false;
    const rs = gsMin(r.from), re = gsMin(r.to);
    if (rs !== is) return false;
    if (ie !== null) return re !== null && re === ie;
    return true;
  };
  const timeOverlap = r => {
    if (is === null || !r.from) return true;
    const rs = gsMin(r.from), re = gsMin(r.to);
    return rs === is || (re !== null && ie !== null && rs < ie && re > is);
  };
  if (item.source === 'deadline') {
    const core = String(item.title).replace(/^\[마감\]\s*/, '').replace(/\s+/g, '').slice(0, 10);
    const has = r => core.length >= 4 && String(r.title).replace(/\s+/g, '').includes(core);
    const e = recs.find(r => inLayer(r) && has(r)); if (e) return {level: 'exact', title: e.title, cal: e.cal};
    const s = recs.find(has); return s ? {level: 'similar', title: s.title, cal: s.cal} : {level: 'none'};
  }
  const sick = s => /병가/.test(s || ''), sameKind = r => gsyncKindOfTitle(r.title) === item.kind && (!item.title || sick(r.title) === sick(item.title)); // 병가와 연차는 같은 날이어도 서로 다른 신청이다
  const ex = days.every(d => recs.some(r => r.date === d && inLayer(r) && sameKind(r) && timeExact(r)))
    ? recs.find(r => inLayer(r) && sameKind(r) && timeExact(r))
    : null;
  if (ex) return {level: 'exact', title: ex.title, cal: ex.cal};
  const sim = recs.find(r => gsyncKindOfTitle(r.title) === item.kind && timeOverlap(r));
  return sim ? {level: 'similar', title: sim.title, cal: sim.cal} : {level: 'none'};
}

/**
 * 동기화 계획. 입력은 이미 읽어 둔 그룹웨어 자료뿐이다(네트워크·DOM 접근 없음).
 * synced: {key: 시각} 사용자가 "올렸다"고 표시한 것. 반환 items는 날짜순.
 */
export function gsyncPlan({apps = [], me = '', deadlines = [], cals = [], synced = {}, existing = null, now = new Date(), sinceDays = 30} = {}) {
  const today = new Date(now.getTime() + 9 * 3600000).toISOString().slice(0, 10).replace(/-/g, '');
  const since = gsPlus(today, -Math.abs(sinceDays));
  const items = [], seen = new Set();
  const calNames = layer => { const id = gsyncCalendarId(cals, layer), c = id && cals.find(x => x && x.id === id); return c ? [cals.filter(x => x && gsPlain(x.name) === gsPlain(c.name)).length === 1 ? c.name : '', c.id].filter(Boolean) : []; }; // 같은 이름이 둘이면 어느 쪽인지 알 수 없어 이름으로는 확정하지 않는다
  for (const a of Array.isArray(apps) ? apps : []) {
    if (!a || !me || String(a.empCd) !== String(me)) continue;
    if (a.deleteReqYn === 'Y' || a.docdelYn === 'N') continue;
    const kind = gsyncKind(a.atNm);
    if (!kind) continue;
    const s = String(a.startDt || ''), e = String(a.endDt || a.startDt || '');
    const dt = gsyncDates(s, e, a.startTm, a.endTm);
    if (!dt || e < since) continue;
    const key = `gs:${a.noDoc || a.appDt + '-' + a.appSq}:${s}:${a.atNm}`;
    if (seen.has(key)) continue; seen.add(key);
    const ready = String(a.approState) === '1';
    const layer = GSYNC_LAYERS.attend;
    const ev = {key, source: 'attend', kind, layer, calId: gsyncCalendarId(cals, layer), calNames: calNames(layer), title: gsyncTitle(a, kind), startYmd: s, endYmd: e, allDay: dt.allDay, dates: dt.dates, time: dt.allDay ? '' : `${gsHm(a.startTm)}~${gsHm(a.endTm)}`, location: kind === 'trip' ? gsOne(a.place) : '', details: gsyncAttendMemo(a, kind), docNo: a.noDoc || '', pending: !ready, label: a.atNm};
    gsyncSettle(ev, synced, existing, ready);
    items.push(ev);
  }
  for (const d of Array.isArray(deadlines) ? deadlines : []) {
    const ymd = String((d && d.date) || '').replace(/-/g, '');
    if (!d || !d.title || !gsValidYmd(ymd) || ymd < since) continue;
    const key = `gs:dl:${d.key || gsOne(d.title).slice(0, 40)}:${ymd}`;
    if (seen.has(key)) continue; seen.add(key);
    const tm = /^(\d{2}):(\d{2})$/.test(d.time || '') ? d.time.replace(':', '') : '';
    const endTm = tm ? (+tm.slice(0, 2) * 60 + +tm.slice(2) + 30 >= 1440 ? '2359' : String(Math.floor((+tm.slice(0, 2) * 60 + +tm.slice(2) + 30) / 60)).padStart(2, '0') + String((+tm.slice(0, 2) * 60 + +tm.slice(2) + 30) % 60).padStart(2, '0')) : '';
    const dt = gsyncDates(ymd, ymd, tm, endTm);
    if (!dt) continue;
    const layer = GSYNC_LAYERS.personal;
    items.push({key, source: 'deadline', kind: 'deadline', layer, calId: gsyncCalendarId(cals, layer), calNames: calNames(layer), title: `[마감] ${gsOne(d.title).slice(0, 80)}`, startYmd: ymd, endYmd: ymd, allDay: dt.allDay, dates: dt.dates, time: dt.allDay ? '' : `${tm.slice(0, 2)}:${tm.slice(2)}`, location: '', details: gsyncDeadlineMemo(d, now), docNo: '', pending: false, label: '마감'});
    gsyncSettle(items[items.length - 1], synced, existing, true);
  }
  for (const ev of items) {
    if (ev.source !== 'attend' || ev.verified !== 'google') continue;
    if (items.some(other => other !== ev && !other.pending && other.source === 'attend' && other.layer === ev.layer && other.kind === ev.kind && other.startYmd === ev.startYmd && other.endYmd === ev.endYmd && other.time === ev.time)) { ev.state = 'similar'; ev.match = {...ev.match, level: 'similar'}; delete ev.verified; }
  }
  items.sort((x, y) => x.startYmd.localeCompare(y.startYmd) || x.title.localeCompare(y.title, 'ko'));
  const counts = {ready: 0, hold: 0, synced: 0, similar: 0, unverified: 0};
  for (const i of items) counts[i.state]++;
  const diffs = [];
  if (existing && Array.isArray(existing.dates) && existing.dates.length) {
    for (const ev of items) {
      if (ev.state === 'similar' && ev.match) {
        const gTm = [ev.match.from || '', ev.match.to || ''].filter(Boolean).join('~') || '종일';
        diffs.push({action: 'update', date: ev.startYmd, title: ev.title, googleTitle: ev.match.title || '', detail: `구글(${ev.match.cal || ''} ${gTm}) ↔ 그룹웨어(${ev.time || '종일'})`, docNo: ev.docNo || ''});
      }
    }
    const cancelled = (Array.isArray(apps) ? apps : []).filter(a => a && String(a.empCd) === String(me) && (a.deleteReqYn === 'Y' || a.docdelYn === 'N') && gsyncKind(a.atNm));
    const activeAttend = items.filter(i => i.source === 'attend');
    for (const r of existing.records || []) {
      if (r.date < since) continue; // 그룹웨어 근태는 since 부터만 견주므로, 그 전에 읽어 둔 구글 기록은 짝이 없다고 말할 수 없다
      if (!existing.dates.includes(r.date) || (existing.unknownDates || []).includes(r.date)) continue;
      if (!gsInCal(r.cal, GSYNC_LAYERS.attend, calNames(GSYNC_LAYERS.attend))) continue;
      const rk = gsyncKindOfTitle(r.title);
      if (!rk) continue;
      const matchedActive = activeAttend.some(ev => ev.startYmd <= r.date && ev.endYmd >= r.date && ev.kind === rk);
      if (matchedActive) continue;
      const canc = cancelled.find(a => String(a.startDt || '') <= r.date && String(a.endDt || a.startDt || '') >= r.date && gsyncKind(a.atNm) === rk);
      diffs.push({action: canc ? 'cancel' : 'orphan', date: r.date, title: r.title, googleTitle: r.title, detail: canc ? `그룹웨어에서 취소·삭제된 근태(${canc.atNm})가 구글에 남아 있습니다` : '해당 날짜의 그룹웨어 결재완료·진행 근태와 짝이 맞지 않습니다', docNo: (canc && canc.noDoc) || ''});
    }
  }
  return {items, counts, diffs, today, compared: !!(existing && existing.dates && existing.dates.length), comparedAt: existing ? existing.at || 0 : 0, comparedDates: existing && existing.dates || [], unknownDates: existing && existing.unknownDates || []};
}
