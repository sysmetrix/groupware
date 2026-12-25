// GW 비서 · 비서 대화: 중복 호출·이어가기·두 가지 한 번에·일정 잡기. chat.mjs에서 나눔(R1 6단계, 2026-12-05). 순수 함수: 네트워크·파일·DOM 없음.
// import 줄은 Node(시험·스크립트)용이다. 빌드는 이 줄을 지우고 chat.mjs와 한 범위로 이어 붙인다.
import {CH_STOP, chatIntent, chatNormalize, chatParseDate, chatParseRange} from './chat.mjs';

// ---------- 같은 도구 중복 호출 ----------
/** 한 번의 답에서 같은 도구·같은 인자를 다시 부르는지 확인하는 키. */
export function chatCallKey(name, args) {
  const a = args && typeof args === 'object' ? Object.keys(args).sort().map(k => `${k}=${JSON.stringify(args[k])}`).join('&') : '';
  return `${name}?${a}`;
}
/** 여러 도구 답을 합칠 때 같은 문장을 한 번만 남긴다. */
export function chatJoinTexts(texts = []) {
  const seen = new Set(), out = [];
  for (const t of texts) for (const line of String(t || '').split('\n')) { const k = line.trim(); if (!k || seen.has(k)) continue; seen.add(k); out.push(line); }
  return out.join('\n');
}

// ---------- 대화 이어가기 (v0.96.0) ----------
const CH_ORD = {첫: 1, 두: 2, 세: 3, 네: 4, 다섯: 5, 여섯: 6};
/** "아니 두 번째 거", "말고 3번" 같은 고쳐 말하기 → 순번, 아니면 0. 다른 할 일 낱말이 섞이면 0. */
export function chatCorrectIndex(text) {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim();
  const m = t.match(/^(?:아니(?:야|요)?|아냐|그거\s*말고|말고|그\s*다음|다음)?\s*,?\s*(?:(첫|두|세|네|다섯|여섯)\s*번째|([1-6])\s*번)\s*(?:거|것|꺼|걸로|으로|로)?\s*(?:요|이요)?\s*[.?!]?$/);
  return m ? (m[1] ? CH_ORD[m[1]] : Number(m[2])) : 0;
}
/** "더 짧게", "한 줄로", "간단히" 처럼 말투만 바꿔 달라는 말인지(새 질문 낱말이 없음). */
export function chatStyleOnly(text) {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim();
  return /^(?:좀\s*)?(?:더\s*)?(?:짧게|간단히|간단하게|요약해서|요점만|한\s*줄로|한\s*문장으로|핵심만)(?:\s*(?:한\s*줄로|정리해\s*줘|말해\s*줘|해\s*줘|줘|요|부탁해))*\s*[.?!]?$/.test(t);
}
/** "그날", "그때", "당일"처럼 앞에서 말한 날짜를 가리키는지. */
export function chatRefersDay(text) { return /(그날|그\s+날|그때|그\s+때|당일|같은\s*날)/.test(String(text ?? '')); }

// ---------- v0.99.0: 두 가지를 한 번에, 이어서 거르기 ----------
const CH_MULTI_OK = new Set(['get_schedule', 'list_tasks', 'list_mail', 'get_staff_status', 'list_approvals', 'get_leave_status', 'list_notices', 'list_deadlines', 'get_work_hours', 'list_my_requests', 'list_board_posts', 'list_mail_receipts', 'get_mail_quota']);
/** "내일 일정이랑 할 일 같이 알려줘" → [{tool:'get_schedule',...},{tool:'list_tasks',...}]. 서로 다른 조회 두세 개일 때만. */
export function chatCompound(text, now = new Date()) {
  const t = chatNormalize(text);
  if (!/(이랑|랑|하고|그리고|및|,|와 |과 )/.test(t) || /(신청|보내|예약|삭제|등록|써\s*줘|작성|답장|결재해|비교|차이)/.test(t)) return null;
  const tail = (t.match(/\s*(?:같이|함께|모두|다|둘\s*다)?\s*(?:알려\s*줘|보여\s*줘|정리해\s*줘|확인해\s*줘|있어|뭐야)?[?.!\s]*$/) || [''])[0];
  const body = t.slice(0, t.length - tail.length);
  const parts = body.split(/\s*(?:이랑|(?<=[가-힣])랑|하고|그리고|및|,|(?<=[가-힣])와\s|(?<=[가-힣])과\s)\s*/).map(x => x.trim()).filter(x => x.length >= 2);
  if (parts.length < 2 || parts.length > 3) return null;
  const d0 = chatParseDate(parts[0], now), steps = [];
  for (const p of parts) {
    const q = (!chatParseDate(p, now) && d0 && !/(할\s*일|메일|결재|공지|연차)/.test(p) ? d0.label + ' ' : '') + p + ' 알려줘';
    const it = chatIntent(q, now, true);
    if (!it.tool || it.confidence < 1 || !CH_MULTI_OK.has(it.tool)) return null;
    steps.push({tool: it.tool, args: it.args});
  }
  return new Set(steps.map(x => x.tool + JSON.stringify(x.args))).size === steps.length && new Set(steps.map(x => x.tool)).size >= 2 ? steps : null;
}

/** "그중에 안 읽은 거만", "거기서 첨부 있는 거" → 직전 목록 조건에 더할 것. 앞말이 없으면 null. */
export function chatRefine(text) {
  const t = chatNormalize(text);
  if (!/^(?:그\s*중|그\s*가운데|거기서|여기서|이\s*중|그것\s*중|그\s*목록에서)/.test(t) || t.length > 30) return null;
  if (/안\s*읽/.test(t)) return {filter: 'unread'};
  if (/첨부/.test(t)) return {filter: 'attach'};
  if (/(중요|급한|챙길|봐야)/.test(t)) return {important: true};
  if (/출장|외근/.test(t)) return {kind: 'trip'};
  if (/휴가|연차|반차/.test(t)) return {kind: 'leave'};
  if (/교육|연수/.test(t)) return {kind: 'edu'};
  if (/반려/.test(t)) return {status: '반려'};
  return null;
}

// ---------- v1.0.0: 일정 잡기 ----------
/** "내일 3시 김소연이랑 회의 잡아줘" → {date, start:'15:00', end:'16:00', title:'회의', memo:'함께: 김소연'}. 시각 1~7시는 오전·새벽이라고 하지 않으면 오후로 본다. */
export function chatScheduleRequest(text, now = new Date()) {
  const t = chatNormalize(text);
  const dt = chatParseDate(t, now), rg = chatParseRange(t.replace(/(\d{1,2})\s*시\s*(?=[~\-–])/g, '$1시'));
  const pm = h => (/(오전|아침|새벽)/.test(t) || h >= 8 || h === 0 ? h : h + 12);
  const fix = x => { if (!x) return ''; const [h, m] = x.split(':').map(Number); return String(pm(h)).padStart(2, '0') + ':' + String(m).padStart(2, '0'); };
  let start = fix(rg.start), end = fix(rg.end);
  if (start && end && end <= start) end = '';
  if (start && !end) { const [h, m] = start.split(':').map(Number); end = String(Math.min(h + 1, 23)).padStart(2, '0') + ':' + String(m).padStart(2, '0'); }
  const who = [...t.matchAll(/([가-힣]{2,4}?)(?:\s*(?:팀장|과장|차장|부장|실장|주임|주무관|선생|대리|사원|님))*\s*(?:이랑|랑|하고|와|과)(?=\s)/g)].map(m => m[1]).filter(n => !CH_STOP.has(n) && !/^(오늘|내일|모레|회의|미팅|일정|점심|저녁)$/.test(n));
  let title = t.replace(/(다다음|다음|이번|지난)\s*주\s*[월화수목금토일]?(?:요일)?|오늘|내일|모레|글피|\d{1,2}\s*월\s*\d{1,2}\s*일|\d{1,2}\s*일(?!\s*(?:간|동안))|\d{1,2}[/.]\d{1,2}|[월화수목금토일]요일|(?:오전|오후|아침|저녁|새벽)|\d{1,2}\s*시(?:\s*\d{1,2}\s*분|\s*반)?|\d{1,2}:\d{2}|[~\-–]|부터|까지|에서/g, ' ');
  for (const n of who) title = title.replace(new RegExp(n + '[가-힣\\s]*?(?:이랑|랑|하고|와|과)(?=\\s)'), ' ');
  title = title.replace(/(일정|으로|로|을|를|에|좀|하나|새로)?\s*(잡아|등록|추가|넣어|만들어|예약|올려)\S*/g, ' ').replace(/\s*일정\s*/g, ' ').replace(/[?.!]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^(?:에서|에는|에|은|는|을|를)\s+/, '');
  return {date: dt && !dt.end ? dt.date : '', start, end, title: title.slice(0, 60) || '일정', memo: who.length ? '함께: ' + who.join(', ') : ''};
}

/** v1.3.0: "내일 회의 취소됐" → {subject:'[안내] 11/22 회의 취소', body:'11/22 회의가 취소되었습니다.'}. 상대 날짜는 실제 날짜로 바꾼다. */
export function chatMailFromPoint(point, now = new Date()) {
  let x = chatNormalize(point).replace(/[.!?]+$/, '');
  const dt = chatParseDate(x, now);
  if (dt && !dt.end && /(오늘|내일|모레|어제)/.test(dt.label)) { const [, mo, d] = dt.date.split('-').map(Number); x = x.replace(dt.label, `${mo}/${d}`); }
  const stem = x.replace(/\s*(됐|되었|됩니|된다|했|합니|한다|한|하는|이었|였|이다|이에요|예요)$/, '').trim();
  const josa = w => /[가은는을를]$|[가-힣]이$/.test(w) && w.length > 2 ? w : w + ((w.charCodeAt(w.length - 1) - 0xac00) % 28 ? '이' : '가');
  let body;
  if (/(부탁|요청)\s*한$|(부탁|요청)\s*하는$/.test(x)) body = stem.replace(/\s*(부탁|요청)$/, '') + ' 부탁드립니다.';
  else if (/한다$/.test(x)) body = stem + '합니다.';
  else if (/된다$/.test(x)) body = stem + '됩니다.';
  else if (/(됐|되었)$/.test(x)) body = stem.replace(/(\S+)\s+(\S+)$/, (m, n, v) => josa(n) + ' ' + v) + (/\s/.test(stem) ? '' : '') + '되었습니다.';
  else if (/(했|한)$/.test(x)) body = stem + '했습니다.';
  else body = /(니다|요)$/.test(x) ? x + '.' : /다$/.test(x) ? x + '는 점 알려드립니다.' : x + '입니다.'; // v1.15.0: '테스트라고' 같은 명사는 '테스트입니다.'
  return {subject: '[안내] ' + stem.replace(/\s*(부탁|요청)$/, '').slice(0, 40), body: body.replace(/\s+/g, ' ')};
}
