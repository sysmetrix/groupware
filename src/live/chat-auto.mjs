// GW 비서 · 비서 대화: 자동화 일정·비는 시간·되묻기. chat.mjs에서 나눔(R1 6단계, 2026-12-05). 순수 함수: 네트워크·파일·DOM 없음.
// import 줄은 Node(시험·스크립트)용이다. 빌드는 이 줄을 지우고 chat.mjs와 한 범위로 이어 붙인다.
import {CH_DOW, CH_DOW_NAME, chatParseDate, chatParseTime} from './chat.mjs';

// ---------- 자동화 일정("매일 9시에 …", "평일 17시 30분마다 …", "매주 월요일 9시 10분에 …") ----------
export const CH_TIME_RE = /(?:오전|오후|아침|저녁|밤)?\s*\d{1,2}\s*시\s*(?:\d{1,2}\s*분|반)?|\d{1,2}\s*:\s*\d{2}/;
const CH_RECUR_RE = /매일|날마다|매\s*(?:평일|주중|근무일)|(?:평일|주중|근무일)(?:\s*마다)?|매주\s*[월화수목금토일](?:\s*[,·]?\s*[월화수목금토일])*\s*(?:요일|(?=[\s\d]|마다|에|$))(?:\s*마다)?|[월화수목금토일](?:\s*[,·]?\s*[월화수목금토일])*\s*요일\s*마다/;
/** 반복 일정 문장 → {days:[0~6], time:'HH:MM', prompt, label}. 반복 표현이 없거나 시각을 정할 수 없으면 null. */
export function chatParseSchedule(text) {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!t) return null;
  let days = null, m;
  if (/(매일|날마다)/.test(t)) days = [0, 1, 2, 3, 4, 5, 6];
  else if (/매\s*(평일|주중|근무일)|(평일|주중|근무일)\s*(마다|에는|에|아침|저녁|오전|오후|\d)/.test(t)) days = [1, 2, 3, 4, 5];
  else if ((m = t.match(/매주\s*([월화수목금토일](?:\s*[,·]?\s*[월화수목금토일])*)\s*(?:요일|(?=[\s\d]|마다|에|$))/)) || (m = t.match(/([월화수목금토일](?:\s*[,·]?\s*[월화수목금토일])*)\s*요일\s*마다/))) days = [...new Set([...m[1]].filter(c => c in CH_DOW).map(c => CH_DOW[c]))].sort((a, b) => a - b);
  if (!days || !days.length) return null;
  const strong = /(매일|날마다|매주|마다|매\s*(평일|주중|근무일))/.test(t);
  const rest = t.replace(CH_RECUR_RE, ' ');
  const explicit = chatParseTime(rest);
  const time = explicit || (/아침|출근/.test(rest) ? '09:00' : /점심/.test(rest) ? '12:00' : /퇴근/.test(rest) ? '17:30' : /저녁/.test(rest) ? '18:00' : '');
  if (!time || (!strong && !explicit)) return null;
  let p = (explicit ? rest.replace(CH_TIME_RE, ' ') : rest).replace(/\s+/g, ' ').trim();
  for (let i = 0; i < 4; i++) p = p.replace(/^(에는|에|마다|부터|쯤|경|,|:|자동으로|자동화로?|자동화\s*(?:등록|추가|만들어\s*줘|설정)?|예약\s*실행|반복해서|아침에|저녁에|점심에)\s*/, '').trim();
  p = p.replace(/\s*(자동화|자동\s*실행)(으로|로)?\s*(등록|추가|만들어|설정)?\s*(해\s*줘|줘)?\s*$/, '').trim();
  return {days, time, prompt: p.slice(0, 120), label: chatScheduleLabel(days, time)};
}
export function chatScheduleLabel(days = [], time = '') {
  const d = [...new Set((Array.isArray(days) ? days : []).map(Number).filter(n => n >= 0 && n <= 6))].sort((a, b) => a - b);
  const who = d.length === 7 ? '매일' : d.join('') === '12345' ? '평일' : d.length ? '매주 ' + d.map(n => CH_DOW_NAME[n]).join('·') : '';
  return `${who} ${time}`.trim();
}
/** 지금 실행할 차례인가: 오늘이 대상 요일이고, 정한 시각이 지났고, 오늘 아직 실행하지 않았을 때(늦게 켜도 그날 한 번은 실행). */
export function chatAutoDue(rule, now = Date.now()) {
  if (!rule || rule.on === false || !/^([01]\d|2[0-3]):[0-5]\d$/.test(String(rule.time || '')) || !Array.isArray(rule.days) || !Number.isFinite(Number(now))) return false;
  const k = new Date(Number(now) + 9 * 3600000), s = k.toISOString();
  return rule.days.includes(k.getUTCDay()) && s.slice(11, 16) >= rule.time && rule.last !== s.slice(0, 10);
}
/** 다음 실행 예정(KST) → {date:'YYYY-MM-DD', label:'11/16(월) 09:00'} 또는 null */
export function chatAutoNext(rule, now = Date.now()) {
  if (!rule || rule.on === false || !/^([01]\d|2[0-3]):[0-5]\d$/.test(String(rule.time || '')) || !Array.isArray(rule.days) || !rule.days.length || !Number.isFinite(Number(now))) return null;
  const k = new Date(Number(now) + 9 * 3600000), todayIso = k.toISOString().slice(0, 10), hm = k.toISOString().slice(11, 16);
  for (let i = 0; i <= 7; i++) {
    const d = new Date(Date.parse(todayIso + 'T00:00:00Z') + i * 86400000), iso = d.toISOString().slice(0, 10);
    if (!rule.days.includes(d.getUTCDay())) continue;
    if (i === 0 && (rule.last === iso || hm > rule.time)) { if (rule.last !== iso) return {date: iso, label: '곧 실행'}; continue; }
    return {date: iso, label: `${i === 0 ? '오늘' : `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}(${CH_DOW_NAME[d.getUTCDay()]})`} ${rule.time}`};
  }
  return null;
}

/**
 * 하루의 비는 시간대. busy=[{from:'HH:MM', to:'HH:MM'|''}] (to가 없으면 assumeMin분으로 본다), 근무시간 안에서 점심(기본 12~13시)과 busy를 뺀 minMin분 이상 구간.
 * 반환 {slots:[{start,end,min}], assumed:n(끝 시각을 몰라 가정한 일정 수)}
 */
export function chatFreeSlots(busy = [], {start = '09:00', end = '18:00', lunch = ['12:00', '13:00'], minMin = 30, assumeMin = 60} = {}) {
  const mm = s => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || '')); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
  const hm = n => String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');
  const s0 = mm(start), e0 = mm(end);
  if (s0 == null || e0 == null || e0 <= s0) return {slots: [], assumed: 0};
  let assumed = 0;
  const blocks = [];
  for (const b of Array.isArray(busy) ? busy : []) {
    const f = mm(b && b.from); if (f == null) continue;
    let t = mm(b.to); if (t == null || t <= f) { t = f + assumeMin; assumed++; }
    blocks.push([Math.max(f, s0), Math.min(t, e0)]);
  }
  const ls = mm(lunch && lunch[0]), le = mm(lunch && lunch[1]); if (ls != null && le != null && le > ls) blocks.push([Math.max(ls, s0), Math.min(le, e0)]);
  const merged = [];
  for (const b of blocks.filter(x => x[1] > x[0]).sort((a, b) => a[0] - b[0])) { const last = merged[merged.length - 1]; if (last && b[0] <= last[1]) last[1] = Math.max(last[1], b[1]); else merged.push([...b]); }
  const slots = []; let cur = s0;
  for (const [a, b] of [...merged, [e0, e0]]) { if (a - cur >= minMin) slots.push({start: hm(cur), end: hm(a), min: a - cur}); cur = Math.max(cur, b); }
  return {slots, assumed};
}
/** "다음 주 월요일에 회의 잡기 좋은 시간대", "내일 비는 시간" 같은 문장인지(회의실·차량 등 자원 말은 제외). */
export const CH_FREE_TIME_RE = /(비는|빈|여유\s*(?:있는|로운)?|한가한|잡기\s*좋은|가능한|괜찮은|될\s*만한|비어\s*있는|안\s*바쁜)\s*시간(?:대|이|은)?|시간(?:대)?\s*(?:이|가)?\s*(?:비어|비는|되나|되는지|괜찮|여유|남|있는지|있어|있나|있을까|돼|되니|될까)|(?:회의|미팅|면담|통화)\s*(?:를|을)?\s*잡(?:기|을|아|으려|고)\s*(?:좋|가능|괜찮|될|언제|몇)|몇\s*시(?:에|가|쯤)\s*(?:비|가능|괜찮|여유)/;
/** "결재 있을 때만 알려줘"처럼 알릴 내용이 있을 때만 올려 달라는 말인지. */
export const CH_AUTO_QUIET_RE = /(?:있을\s*때(?:에)?만|있으면\s*만|있는\s*경우에만|있는\s*날만|없으면\s*(?:알리지|말아|조용|올리지|보여주지)\S*|조용히)/;
/**
 * 자동화를 오늘 건너뛸 이유(공휴일, 내 종일 휴가). 없으면 ''.
 * rule.skipOff === false 이면 항상 ''. 결재 중인 휴가·반차·시간연차는 건너뛰지 않는다(확정되지 않았거나 일부만 쉬므로).
 */
export function chatAutoSkipReason(rule, dateIso, {holidays = [], leaves = [], days = []} = {}) {
  if (!rule || rule.skipOff === false || !/^\d{4}-\d{2}-\d{2}$/.test(String(dateIso || ''))) return '';
  const d8 = dateIso.replace(/-/g, ''), dow = new Date(dateIso + 'T00:00:00Z').getUTCDay();
  const hol = (Array.isArray(holidays) ? holidays : []).find(h => h && String(h.date || '').replace(/-/g, '').slice(0, 8) === d8);
  if (hol) return `공휴일(${String(hol.title || '휴일').slice(0, 16)})`;
  const lv = (Array.isArray(leaves) ? leaves : []).find(u => u && u.approved === true && String(u.start || '') <= d8 && d8 <= String(u.end || u.start || '') && /(연차|휴가)/.test(u.kind || '') && !/(반차|시간|반반|오전|오후)/.test(u.kind || '') && !(u.startTime && u.endTime && !(u.startTime <= '0900' && u.endTime >= '1800')));
  if (lv) return `내 ${String(lv.kind).slice(0, 10)}`;
  const row = (Array.isArray(days) ? days : []).find(r => r && String(r.date || '').slice(0, 8) === d8);
  if (row && row.holiday === true && dow !== 0 && dow !== 6) return '휴일';
  return '';
}
// 직전의 일정 날짜를 이어 받아 사업·행사 제목을 찾는다. 직원 근태나 쓰기는 제외한다.
export function chatScheduleFollowup(text, previous) {
  const t = String(text || '').trim();
  if (!previous || previous.tool !== 'get_schedule' || !previous.args || chatParseDate(t) || /신청|예약|등록|보내|취소|삭제|작성|수정|변경|직원|님|씨|출장|휴가|연차|근태|구글/.test(t)) return null;
  const m = t.match(/^([가-힣A-Za-z0-9][가-힣A-Za-z0-9\s]{1,28}?)\s*(?:의\s*)?(?:일정|행사|회의)(?:\s*(?:있잖아|있지|말이야|알려줘|보여줘|찾아줘|있어|뭐야|확인해줘))?[?？!\s]*$/);
  if (!m) return null;
  const query = m[1].trim();
  if (query.length < 2 || /^(내일|오늘|모레|이번|다음|우리|그|그거|해당)$/.test(query)) return null;
  return {tool:'get_schedule', args:{...previous.args, query}, confidence:1};
}

// 직전 조회의 범위만 이어받는다. 실행·신청·발송이나 새로운 주제는 절대 이어받지 않는다.
export function chatFollowupIntent(text, previous, now = new Date()) {
  const t = String(text || '').trim();
  const allowed = new Set(['get_schedule', 'get_staff_status', 'get_resource_status']);
  if (!previous || !allowed.has(previous.tool) || t.length > 35) return null;
  if (/(신청|예약해|등록|보내|작성|삭제|취소|결재|연차 써|구글|검색|메일|예산)/.test(t)) return null;
  const dt = chatParseDate(t, now);
  if (!dt) return null;
  const remainder = t.replace(/^(그럼|그러면|그렇다면|그때는)\s*/, '').replace(/\d{4}[-./]\d{1,2}[-./]\d{1,2}|\d{1,2}\s*[/.월]\s*\d{1,2}\s*일?|\d{1,2}일|다음\s*주\s*[월화수목금토일]요일|이번\s*주\s*[월화수목금토일]요일|다음\s*주|이번\s*주|[월화수목금토일]요일|오늘|내일|모레|어제/g, '').replace(/[\s?？!.,은는에는도요알려줘보여줘확인해줘어때있어뭐]/g, '');
  if (remainder) return null;
  return {tool: previous.tool, args: {...previous.args, date: dt.date, days: dt.end ? 5 : 1}, confidence: 1};
}

// 복합 지시나 직전 답변을 가리키는 요청은 단일 키워드 라우터가 형식을 버리지 않도록 AI에 맡긴다.
export function chatPreferGemini(text) {
  const t = String(text || '');
  // v1.5.0: "목록 보여줘", "발표·점검표", "다시 알려줘"는 형식 요청이 아니다(로컬로 바로 답한다)
  return /(?:문장|서술|(?<![가-힣])표\s*(?:로|형태|처럼)|목록\s*(?:으로|형태|처럼)|간단|자세히|요약|정리|비교|차이|이유|설명|문단|줄글|다시\s*(?:말해|설명|정리|써)|방금|위에|그것|그거|이어서|앞서)/.test(t) || /(?:그리고|그다음|동시에|함께|각각)/.test(t);
}
