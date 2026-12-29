// GW 비서 · 사회정책 동향(정책 동향(왼쪽 메뉴))의 순수 함수. 화면/DOM/브라우저 값에 의존하지 않는다.
// briefing.mjs 뒤에 이어 붙어 한 범위로 번들되므로 import 금지, 비공개 이름은 pol 접두, 내보내기 이름은 policyXxx.
//
// 출처(2026-12-08 실제 호출로 확인):
//  - 열린국회정보 의원 발의 법률안(open.assembly.go.kr nzmimeepazxkubdpn): JSON. 키 없이는 건수와 최근 5건만 온다.
//  - 법제처 국가법령정보 공유서비스(apis.data.go.kr/1170000/law): XML. data.go.kr 판은 sort·공포일 범위·지자체 변수를 무시하고
//    이름 검색어만 받는다. 그래서 지자체는 검색어 앞에 붙이고("부천시 청소년"), 날짜 정렬·월별 묶음은 여기서 한다. 목록은 현행본만이다.
//  - 행정안전부 지역별(행정동) 성별 연령별 주민등록 인구수(data.go.kr 15097972, api.odcloud.kr 자동변환 API): 행정동 행마다 0세~110세 1세 단위 남녀 인구.
//    달마다 따로인 주소(uddi)는 명세(infuser.odcloud.kr/oas/docs)의 요약 '_YYYYMMDD'로 찾는다. 조건 거르기가 없고 한 번에 1,000행까지라,
//    행정기관코드 오름차순인 점을 써서 부천시(4119) 행이 든 쪽만 찾아 받는다. 청소년 9~24세(청소년기본법)·청년 19~34세(청년기본법).
// 실제 기관·사람 자료는 저장소에 넣지 않는다. 시험의 예시는 지어낸 것이다.
import {tdMetaCompose} from './todo-plan.mjs';

export const POLICY_TOPICS = [
  {id: 'youth', label: '청소년', words: ['청소년']},
  {id: 'young', label: '청년', words: ['청년']},
  {id: 'women', label: '여성·양성평등', words: ['여성', '성평등'], nq: ['성평등 정책', '여성 정책']}, // '성평등'이 '양성평등'을 포함하므로 둘을 따로 조회하지 않는다
  {id: 'local', label: '지역', words: ['지역'], nq: ['지역사회 복지', '지방소멸 대응']},
  {id: 'care', label: '돌봄·고립', words: ['돌봄', '고립', '은둔'], nq: ['통합돌봄', '고립 은둔 청년', '돌봄 정책']},
  {id: 'ai', label: 'AI·AX', words: ['인공지능', '지능정보', '디지털'], news: ['공공 AX', '인공지능 정책', 'AI 기본법'], gw: ['인공지능', 'AI']}, // news: 뉴스 검색어(법률안 이름 낱말과 다르다). gw: 정부 발표에서 찾을 낱말(news 는 문구가 길어 발표 제목과 거의 맞지 않는다)
];
// v1.123 주제 넓히기: 기본 여섯 주제는 늘어남 비교의 기준이라 처음부터 모두 받고, 아래 주제는 고를 때 그 주제만 받는다(호출 한도 보호).
// 낱말은 법률안·법령 이름에 들어가는 말이다(이름에 낱말이 든 것만 센다). 너무 흔한 낱말은 피한다.
export const POLICY_TOPICS_MORE = [
  {id: 'child', label: '아동·보육', words: ['아동', '보육', '영유아'], nq: ['아동 보육', '영유아 정책', '아이돌봄']},
  {id: 'family', label: '가족·다문화', words: ['가족', '다문화', '한부모'], nq: ['다문화가족', '한부모 가족', '가족센터']},
  {id: 'disab', label: '장애·포용', words: ['장애'], nq: ['장애인 정책', '장애인 복지']}, // '장애'가 '장애인'을 포함하므로 한 낱말로 충분하다
  {id: 'senior', label: '노인·세대', words: ['노인', '고령', '어르신'], nq: ['노인 일자리', '고령사회 정책', '노인 돌봄']},
  {id: 'edu', label: '교육·진로', words: ['교육', '진로'], nq: ['진로교육', '학교 밖 청소년', '교육 정책']},
  {id: 'job', label: '일자리·창업', words: ['일자리', '고용', '창업'], nq: ['청년 일자리', '고용 정책', '창업 지원']},
  {id: 'health', label: '건강·마음', words: ['정신건강', '자살예방'], nq: ['청소년 정신건강', '자살예방 정책', '마음건강']},
  {id: 'safety', label: '안전·폭력예방', words: ['폭력', '학대', '스토킹'], nq: ['학교폭력', '스토킹 가정폭력', '아동학대 예방']},
  {id: 'culture', label: '문화·여가', words: ['문화예술', '여가', '체육'], nq: ['청소년 문화예술', '문화 여가 정책']},
  {id: 'rights', label: '인권·권리', words: ['인권', '권리'], nq: ['인권 정책', '청소년 참여권', '아동 권리']},
  {id: 'housing', label: '주거', words: ['주거', '주택'], nq: ['청년 주거', '공공임대 주택', '주거 지원']},
  {id: 'climate', label: '환경·기후', words: ['기후', '환경', '탄소중립'], nq: ['기후위기 대응', '탄소중립 정책', '환경 교육']},
];
// 고르는 화면의 묶음(제목, 주제 id 차례). 직접 입력은 화면에서 따로 붙인다.
export const POLICY_TOPIC_GROUPS = [
  ['대상', ['youth', 'young', 'child', 'women', 'family', 'disab', 'senior']],
  ['분야', ['edu', 'job', 'care', 'health', 'safety', 'culture', 'rights', 'housing', 'local', 'ai', 'climate']],
];
// '공공·경영' 관점이 보는 주제(주제 고르기에는 나오지 않는다). 낱말은 2026-12-18 실제 검색으로 확인: 법령 '출자·출연'→지방자치단체 출자·출연 기관의 운영에 관한 법률, 자치법규 '부천시 출연'→우리 재단 설립·운영 조례 포함 7건.
export const POLICY_TOPIC_MGMT = {id: 'mgmt', label: '출자·출연 기관 운영', words: ['출자·출연', '출연'], nq: ['출자출연기관 운영', '출연기관 경영평가']};
// '출연'으로 찾으면 딸려 오는 정부출연연구기관·지자체출연 연구원 자료는 지방 출자·출연 재단의 운영과 무관해 뺀다.
export const policyMgmtRows = rows => (rows || []).filter(r => !/정부\s*출연|출연\s*연구(?:원|기관)/.test(String((r && r.name) || '')));
export const policyTopicAll = () => POLICY_TOPICS.concat(POLICY_TOPICS_MORE);
// nq: 홈 관련 뉴스 검색어(법률안 이름 낱말(words)은 기사 검색에는 너무 넓다: '체육'→스포츠 기사, '주택'·'권리'·'지역'은 무관한 기사). 없으면 news, 그것도 없으면 words.
// 비교표·막대에 올릴 주제: 기본 여섯 + 지금 고른 주제(기본이 아니면) + 이미 받아 둔 넓힌 주제 + 직접 입력. has(주제)는 받아 둔 자료가 있는지.
export function policyCompareTopics(curId, custom, has) {
  const more = POLICY_TOPICS_MORE.filter(t => t.id === curId || (typeof has === 'function' && has(t)));
  return POLICY_TOPICS.concat(more, custom && custom.words ? [{...custom, id: 'custom'}] : []);
}
export const POLICY_REGIONS = [
  {id: 'bucheon', label: '부천시', prefix: '부천시'},
  {id: 'gyeonggi', label: '경기도(도 단위)', prefix: '경기도'},
];
// 늘어남 판단: 최근 3개월 월평균이 앞선 9개월 월평균의 1.5배 이상이고, 최근 3개월 합이 5건 이상.
export const POLICY_RISE = {recent: 3, base: 9, ratio: 1.5, min: 5};

// 직접 입력한 주제: 띄어 쓴 낱말은 모두 든 것만, 쉼표(·)로 나눈 것은 하나라도 든 것을 찾는다. words 는 쉼표로 나눈 묶음(예: ['디지털 성범죄', '딥페이크']). 낱말은 모두 합해 최대 3가지(여러 묶음에 같은 낱말이 있으면 한 가지로 센다), 각 2~20자. 쓸 수 없으면 null.
// dropped: 세 가지를 넘겨 뺀 낱말이나 묶음(부르는 쪽이 알린다). words·label 을 다시 넣어도 같은 값이 나온다(저장·다른 PC와 맞추기).
export function policyCustomTopic(text) {
  const seen = new Set(), words = [], dropped = [];
  for (const g of String(text || '').replace(/[<>"'`&;]/g, ' ').split(/[,·]+/)) {
    const all = [...new Set(g.split(/\s+/))].filter(x => x.length >= 2 && x.length <= 20);
    // 세 가지가 다 찼는데 새 낱말이 든 묶음은 덜어 내면 앞 묶음까지 넓어지므로('청소년 상담' → '청소년') 묶음째 뺀다.
    if (seen.size > 2 && !all.every(x => seen.has(x))) { dropped.push(...(all.some(x => seen.has(x)) ? [all.join(' ')] : all)); continue; }
    const w = all.filter(x => seen.has(x) || (seen.size < 3 ? seen.add(x) : !dropped.push(x))).join(' ');
    if (w && !words.includes(w)) words.push(w);
  }
  return words.length ? {id: 'custom', label: words.join('·'), words, custom: true, dropped: [...new Set(dropped)]} : null;
}
// 사이트에 물을 낱말: 묶음마다 가장 긴 낱말 하나(같으면 뒤엣것). 받은 뒤 policyNeed 로 나머지 낱말까지 든 것만 남긴다.
export const policyAsk = t => (t.custom ? [...new Set(t.words.map(w => w.split(' ').reduce((a, x) => (x.length >= a.length ? x : a))))] : t.words);
// 거를 때 쓰는 낱말: 직접 입력은 묶음마다 낱말 배열(모두 들어야 함), 정해 둔 주제는 낱말 그대로(띄어쓰기를 뺀 한 덩어리).
export const policyNeed = t => (t.custom ? t.words.map(w => w.split(' ')) : t.words);
const polFlat = s => String(s ?? '').toLowerCase().replace(/[^\p{L}\p{N}·ㆍ・･‧∙•]/gu, ''); // 띄어쓰기와 하이픈·괄호 같은 기호는 무시한다(가운뎃점은 다른 낱말을 나누므로 남긴다)
// 확장이 받는 글자(한글·영문·숫자·가운뎃점)로만 묻는다. 기호가 든 낱말은 기호로 나눈 가장 긴 조각으로 묻고(사이트가 글자 그대로 찾는다) 받은 뒤 거른다. 두 글자가 안 되면 묻지 않는다.
export const policyAskPlain = t => [...new Set(policyAsk(t).map(w => w.split(/[^가-힣A-Za-z0-9· ]+/).reduce((a, x) => (x.trim().length > a.length ? x.trim() : a), '')).filter(w => w.length > 1))];
// 두 글자 낱말은 띄어쓰기를 남긴 글에서 찾는다('참여 성과'를 여성 자료로 세지 않게). 'AI'처럼 짧은 영문 낱말은 앞뒤가 영문이 아닐 때만 맞는 것으로 본다('KAIST').
export const policyHit = (text, need) => { const t = String(text ?? '').toLowerCase(), s = polFlat(t); return (need || []).some(w => [].concat(w).every(x => { const k = polFlat(x); return /^[a-z]{1,3}$/.test(k) ? new RegExp('(^|[^a-z])' + k + '(?![a-z])').test(t) : k && (k.length > 2 ? s : t).includes(k); })); };
export function policyTopic(id, custom) {
  if (id === 'custom') return custom && custom.words && custom.words.length ? custom : null;
  if (id === 'mgmt') return POLICY_TOPIC_MGMT;
  return policyTopicAll().find(t => t.id === id) || null;
}

// 공공데이터포털 인증키: 'Decoding' 키를 쓴다. 'Encoding' 키(%2B 등)를 넣으면 풀어서 쓴다. 쓸 수 없으면 ''.
export function policyKeyClean(raw) {
  let k = String(raw || '').trim();
  if (/%[0-9A-Fa-f]{2}/.test(k)) { try { k = decodeURIComponent(k); } catch { return ''; } }
  return /^[A-Za-z0-9+/=_-]{20,200}$/.test(k) ? k : '';
}
// 화면에 보일 때: 끝 2자만(어느 키를 넣었는지 구별할 만큼만).
export const policyKeyMask = k => (k ? '…' + String(k).slice(-2) : '');

const polDate8 = s => { const d = String(s || '').replace(/\D/g, ''); return d.length === 8 ? d : ''; };
export const policyDateText = s => { const d = polDate8(s); return d ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}` : ''; };
const polUnxml = s => String(s || '').replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (m, n) => String.fromCharCode(+n)).replace(/&amp;/g, '&').trim();
const polTag = (xml, tag) => { const m = String(xml).match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`)); return m ? polUnxml(m[1]) : ''; };

// 법제처 응답 머리 검사: 오류면 {ok:false,...}, 정상이면 null.
function polLawHead(s) {
  if (!s.trim()) return {ok: false, total: 0, rows: [], msg: '응답이 비어 있습니다.'};
  if (/<OpenAPI_ServiceResponse>/.test(s)) {
    const why = polTag(s, 'returnAuthMsg') || polTag(s, 'errMsg') || '알 수 없는 오류';
    return {ok: false, total: 0, rows: [], msg: /SERVICE_KEY|등록되지 않은|NOT_REGISTERED/i.test(why) ? '인증키가 아직 등록되지 않았거나 맞지 않습니다.' : /LIMITED|초과/i.test(why) ? '오늘 조회 한도를 넘었습니다.' : why};
  }
  const code = polTag(s, 'resultCode');
  if (code && code !== '00') return {ok: false, total: 0, rows: [], msg: polTag(s, 'resultMsg') || `결과 코드 ${code}`};
  return null;
}
// 법제처(data.go.kr) 목록 XML → {ok, total, rows, msg}. kind: 'law'(법령) | 'ordin'(자치법규)
export function policyLawParse(xml, kind) {
  const s = String(xml || ''), bad = polLawHead(s);
  if (bad) return bad;
  const total = Number(polTag(s, 'totalCnt')) || 0;
  const rows = [];
  for (const m of s.matchAll(/<law id="\d+">([\s\S]*?)<\/law>/g)) {
    const b = m[1];
    if (kind === 'ordin') {
      const name = polTag(b, '자치법규명');
      if (name) rows.push({id: polTag(b, '자치법규ID') || polTag(b, '자치법규일련번호'), name, date: polDate8(polTag(b, '공포일자')), change: polTag(b, '제개정구분명'), org: polTag(b, '지자체기관명'), type: polTag(b, '자치법규종류'), field: polTag(b, '자치법규분야명')});
    } else {
      const name = polTag(b, '법령명한글');
      if (name) rows.push({id: polTag(b, '법령ID') || polTag(b, '법령일련번호'), name, date: polDate8(polTag(b, '공포일자')), change: polTag(b, '제개정구분명'), org: polTag(b, '소관부처명'), type: polTag(b, '법령구분명'), enforce: polDate8(polTag(b, '시행일자'))});
    }
  }
  return {ok: true, total, rows, msg: ''};
}

// 열린국회 법률안 JSON → {ok, total, rows, msg}. 자료가 없을 때(INFO-200)는 0건으로 본다.
export function policyBillsParse(json) {
  const j = json && typeof json === 'object' ? json : {};
  const blk = j.nzmimeepazxkubdpn;
  if (!Array.isArray(blk)) {
    const r = j.RESULT || {};
    if (r.CODE === 'INFO-200') return {ok: true, total: 0, rows: [], msg: ''};
    return {ok: false, total: 0, rows: [], msg: r.CODE === 'ERROR-290' || r.CODE === 'ERROR-300' ? '열린국회 인증키가 맞지 않습니다.' : r.MESSAGE || '국회 자료를 조회하지 못했습니다.'};
  }
  const head = (blk[0] && blk[0].head) || [];
  const total = Number((head.find(h => h && h.list_total_count !== undefined) || {}).list_total_count) || 0;
  const res = (head.find(h => h && h.RESULT) || {}).RESULT || {};
  if (res.CODE && !/^INFO-000$/.test(res.CODE)) return {ok: res.CODE === 'INFO-200', total: 0, rows: [], msg: res.CODE === 'INFO-200' ? '' : res.MESSAGE || res.CODE};
  const rows = ((blk[1] && blk[1].row) || []).map(r => ({id: String(r.BILL_ID || ''), no: String(r.BILL_NO || ''), name: String(r.BILL_NAME || ''), date: polDate8(r.PROPOSE_DT), committee: String(r.COMMITTEE || ''), proposer: String(r.PROPOSER || ''), result: String(r.PROC_RESULT || '')})).filter(r => r.name);
  return {ok: true, total, rows, msg: ''};
}

// 여러 낱말로 받은 목록을 하나로(같은 id는 한 번), 최신 날짜 먼저.
export function policyMerge(lists) {
  const seen = new Map();
  for (const list of lists || []) for (const r of list || []) { const k = r.id || r.name; if (k && !seen.has(k)) seen.set(k, r); }
  return [...seen.values()].sort((a, b) => (b.date || '').localeCompare(a.date || '') || a.name.localeCompare(b.name));
}

// 끝 달(YYYYMM)에서 거슬러 n개월 목록(오래된 달 먼저).
export function policyMonths(endYm, n) {
  const y = +String(endYm).slice(0, 4), m = +String(endYm).slice(4, 6);
  if (!y || !m) return [];
  return Array.from({length: n}, (_, i) => { const t = (y * 12 + (m - 1)) - (n - 1 - i); return `${Math.floor(t / 12)}${String(t % 12 + 1).padStart(2, '0')}`; });
}
// 날짜(YYYYMMDD) 목록을 달별 건수로.
export function policyMonthly(rows, endYm, n = 12) {
  const months = policyMonths(endYm, n), cnt = Object.fromEntries(months.map(ym => [ym, 0]));
  for (const r of rows || []) { const ym = String(r.date || '').slice(0, 6); if (ym in cnt) cnt[ym]++; }
  return months.map(ym => ({ym, n: cnt[ym]}));
}
// 늘어남 판단(POLICY_RISE). series 는 policyMonthly 결과(오래된 달 먼저). 이번 달이 끝나지 않았으면 partial=true 로 마지막 달을 빼고 본다.
export function policyRise(series, opt = {}) {
  const R0 = {...POLICY_RISE, ...opt};
  const s = (series || []).slice(0, opt.partial ? -1 : undefined);
  if (s.length < R0.recent + R0.base) return {rising: false, recentSum: 0, recentAvg: 0, baseAvg: 0, ratio: null, enough: false};
  const recent = s.slice(-R0.recent), base = s.slice(-(R0.recent + R0.base), -R0.recent);
  const recentSum = recent.reduce((a, x) => a + x.n, 0), baseSum = base.reduce((a, x) => a + x.n, 0);
  const recentAvg = recentSum / R0.recent, baseAvg = baseSum / R0.base;
  const ratio = baseAvg > 0 ? recentAvg / baseAvg : recentSum > 0 ? Infinity : null;
  return {rising: recentSum >= R0.min && ratio !== null && ratio >= R0.ratio, recentSum, recentAvg, baseAvg, ratio, enough: true};
}
// 최근 d일 안의 건수(공포·발의일 기준).
export function policyRecentCount(rows, todayYmd8, days) {
  const t = polDate8(todayYmd8);
  if (!t) return 0;
  const from = new Date(Date.UTC(+t.slice(0, 4), +t.slice(4, 6) - 1, +t.slice(6) - days)).toISOString().slice(0, 10).replace(/-/g, '');
  return (rows || []).filter(r => r.date && r.date >= from && r.date <= t).length;
}
// 지자체 범위: 검색어 앞 접두가 이름 아무 곳에나 걸리므로, 지자체 기관명으로 한 번 더 거른다.
export function policyRegionRows(rows, region) {
  const r = POLICY_REGIONS.find(x => x.id === region);
  if (!r) return rows || [];
  return (rows || []).filter(x => region === 'gyeonggi' ? String(x.org || '').trim() === '경기도' : String(x.org || '').includes(r.prefix));
}

// 법정 연령: 청소년기본법 제3조(9세 이상 24세 이하), 청년기본법 제3조(19세 이상 34세 이하).
export const POLICY_AGES = {youth: [9, 24], young: [19, 34]};
// 한 행(행정동)의 from~to세 남녀 합.
export function policyAgeSum(row, from, to) {
  let n = 0;
  // 열 이름이 2023년 무렵 바뀌었다: 예전 달은 '만10세남자', 새 달은 '10세남자'. 둘 다 읽는다.
  const g = k => (row && (row[k] !== undefined ? row[k] : row['만' + k]));
  for (let a = from; a <= to; a++) n += (Number(g(a + '세남자')) || 0) + (Number(g(a + '세여자')) || 0);
  return n;
}
// 행정동 행 → 한 지역(행정기관코드 앞자리) 합계 {ym, total, youth, young, dongs}. 해당 행이 없으면 null.
export function policyPopLegal(rows, codePrefix, withDongs = false) {
  const mine = (rows || []).filter(r => String(r && r['행정기관코드'] || '').startsWith(codePrefix));
  if (!mine.length) return null;
  const ym = String(mine[0]['기준연월'] || '').replace(/\D/g, '').slice(0, 6);
  const o = {ym, total: 0, youth: 0, young: 0, dongs: mine.length};
  for (const r of mine) { o.total += Number(r['계']) || 0; o.youth += policyAgeSum(r, ...POLICY_AGES.youth); o.young += policyAgeSum(r, ...POLICY_AGES.young); }
  // 행정동별(v1.114): 가장 최근 달만. n 이름, y 청소년, g 청년, t 전체.
  if (withDongs) o.dl = mine.map(r => ({n: String(r['읍면동명'] || '').trim(), y: policyAgeSum(r, ...POLICY_AGES.youth), g: policyAgeSum(r, ...POLICY_AGES.young), t: Number(r['계']) || 0})).filter(d => d.n);
  return o;
}
// 자동변환 API 명세 → 달별 주소 [{ym, path}] (오래된 달 먼저). 요약 끝의 _YYYYMMDD(기준일)로 달을 정한다.
export function policyOdMonths(doc) {
  const out = new Map();
  for (const [path, v] of Object.entries((doc && doc.paths) || {})) {
    const m = String((v && v.get && v.get.summary) || '').match(/_(\d{6})\d{2}\s*$/);
    if (m && /^\/\d+\/v\d+\/uddi:[\w-]+$/.test(path)) out.set(m[1], path);
  }
  return [...out.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([ym, path]) => ({ym, path}));
}
// 처음 달 대비 끝 달 변화.
export function policyPopChange(rows, key) {
  if (!rows || rows.length < 2) return null;
  const a = rows[0][key], b = rows[rows.length - 1][key];
  return {from: rows[0].ym, to: rows[rows.length - 1].ym, a, b, diff: b - a, pct: a ? (b - a) / a * 100 : null};
}

// ---------- 다른 PC와 맞추기 (v1.95) ----------
// 인증키·직접 입력 주제·자치법규 지역을 그룹웨어 개인 ToDo 하나(완료 상태)의 정보 묶음 pol 에 둔다(확인 기록 DM 과 같은 방식).
// 두 PC가 다르게 고쳤으면 나중에 고친 쪽(at)이 이긴다. 키를 뺀 것도 빈 값으로 맞춘다.
export const POLICY_SYNC_TITLE = '[GW 비서] 정책 동향 설정 - 지우지 마세요';
export const POLICY_SYNC_MEMO = 'GW 비서가 집·사무실·노트북에서 정책 동향의 공공데이터 인증키와 직접 입력 주제를 맞추는 데 씁니다. 지우면 각 PC에서 키를 다시 넣어야 합니다.';
export const policySyncIsRecord = t => !!(t && !t.readonly && t.meta && t.meta.pol && typeof t.meta.pol === 'object' && !Array.isArray(t.meta.pol));
// 저장값 하나를 고른 모양으로: {dataGo, assembly, custom: [낱말], region, at}. 모양이 틀린 칸은 빈 값.
export function policySyncNorm(o) {
  const x = o && typeof o === 'object' ? o : {};
  const custom = policyCustomTopic(Array.isArray(x.custom) ? x.custom.join(',') : '');
  return {dataGo: policyKeyClean(x.dataGo), assembly: policyKeyClean(x.assembly), youth: policyKeyClean(x.youth), custom: custom ? custom.words : [], region: POLICY_REGIONS.some(r => r.id === x.region) ? x.region : '', at: Number.isFinite(Number(x.at)) && Number(x.at) > 0 ? Number(x.at) : 0};
}
// 기록(여러 개면 가장 나중 것) → 고른 모양, 없으면 null. 기록에는 짧은 이름(d·a·c·r·t)으로 둔다.
export function policySyncRead(records = []) {
  let best = null;
  for (const r of Array.isArray(records) ? records : []) {
    if (!policySyncIsRecord(r)) continue;
    const p = r.meta.pol, n = policySyncNorm({dataGo: p.d, assembly: p.a, youth: p.y, custom: p.c, region: p.r, at: parseInt(String(p.t || ''), 36) * 1000});
    if (!best || n.at > best.at) best = n;
  }
  return best;
}
// 저장할 내용 칸. {ok, text}
export function policySyncCompose(state) {
  const n = policySyncNorm(state);
  return tdMetaCompose(POLICY_SYNC_MEMO, {pol: {d: n.dataGo, a: n.assembly, y: n.youth, c: n.custom, r: n.region, t: Math.floor((n.at || 0) / 1000).toString(36)}});
}
// 이 PC에서 아직 올리지 않은 변경(dirty: 바꾼 칸만 + at)을 기록 값 위에 얹는다. 안 바꾼 칸은 기록(없으면 이 PC) 값을 둔다.
// 키가 없는 새 PC가 지역만 바꿔도 다른 PC의 키를 지우지 않게 하려는 것. at 은 기록보다 늦게(PC 시계가 느려도 이기게) 잡는다.
export const POLICY_SYNC_FIELDS = ['dataGo', 'assembly', 'youth', 'custom', 'region'];
export function policySyncOverlay(base, dirty) {
  const b = policySyncNorm(base), d = dirty && typeof dirty === 'object' ? dirty : {};
  const patch = {};
  for (const f of POLICY_SYNC_FIELDS) if (Object.prototype.hasOwnProperty.call(d, f)) patch[f] = d[f];
  const n = policySyncNorm({...b, ...patch});
  n.at = Math.max(Number(d.at) || 0, b.at + 1000); // 기록은 초 단위라 1초를 더해야 남는다
  return n;
}
export const policySyncDirty = d => !!(d && typeof d === 'object' && POLICY_SYNC_FIELDS.some(f => Object.prototype.hasOwnProperty.call(d, f)));
// 이 PC 값과 기록 값 가운데 쓸 것(올리지 않은 변경이 없을 때): {use, from: 'local'|'remote'|'same', push}. push 면 이 PC 값을 기록에 써야 한다.
export function policySyncPick(local, remote) {
  const l = policySyncNorm(local), r = remote ? policySyncNorm(remote) : null;
  const same = r && l.dataGo === r.dataGo && l.assembly === r.assembly && l.youth === r.youth && l.region === r.region && l.custom.join() === r.custom.join();
  if (same) return {use: l.at >= r.at ? l : r, from: 'same', push: false};
  if (!r) return {use: l, from: 'local', push: !!(l.at && (l.dataGo || l.assembly || l.youth || l.custom.length || l.region))};
  if (l.at > r.at) return {use: l, from: 'local', push: true};
  return {use: r, from: 'remote', push: false};
}

// 원문 바로가기(고정 주소 + encodeURIComponent).
export const policyLawUrl = (kind, name) => 'https://www.law.go.kr/' + encodeURIComponent(kind === 'ordin' ? '자치법규' : '법령') + '/' + encodeURIComponent(String(name || ''));
export const policyBillUrl = id => 'https://likms.assembly.go.kr/bill/billDetail.do?billId=' + encodeURIComponent(String(id || ''));

// 캐시가 쓸 만한지: 같은 조건으로 ttl 안에 받은 것.
export const policyFresh = (entry, sig, now, ttlMs) => !!(entry && entry.sig === sig && entry.at && now - entry.at < ttlMs);

// 저장 공간 보호: 주제를 바꿔 볼 때마다 그 주제의 목록이 쌓여 브라우저 저장 한도(약 5MB)를 채웠다(2026-12-22 실측 묶음 228개·320만 자).
// 주제에 딸린 묶음만 정리한다. 지금 주제(keep: 캐시 이름의 뒷부분 배열)와 기본 주제의 법률안(늘어남 비교의 기준)은 남기고, 7일이 지난 것을 뺀 뒤 그래도 크면 오래된 것부터 뺀다.
// 뺀 자료는 그 주제를 다시 고르면 새로 받는다. 뺄 것이 없으면 받은 그대로 돌려준다.
export const POLICY_CACHE_KEEP = {days: 7, chars: 1_500_000};
const POL_TOPIC_CACHE = /^(?:bill|law|ordin|ordinAll|rule|expc|m?notice|press|petition|report|benefit|field):/;
export function policyCachePrune(cache, keep, now, opt = POLICY_CACHE_KEEP) {
  const c = cache && typeof cache === 'object' ? cache : {}, tails = (keep || []).map(k => ':' + k), base = new Set(POLICY_TOPICS.map(t => 'bill:' + t.label));
  const loose = k => POL_TOPIC_CACHE.test(k) && !base.has(k) && !tails.some(t => k.endsWith(t)), at = k => Number(c[k] && c[k].at) || 0;
  const drop = new Set(Object.keys(c).filter(k => loose(k) && now - at(k) > opt.days * 86400_000));
  const size = Object.fromEntries(Object.keys(c).filter(k => !drop.has(k)).map(k => [k, k.length + JSON.stringify(c[k] ?? null).length]));
  let sum = Object.values(size).reduce((a, n) => a + n, 0);
  for (const k of Object.keys(size).filter(loose).sort((a, b) => at(a) - at(b))) { if (sum <= opt.chars) break; drop.add(k); sum -= size[k]; }
  return drop.size ? Object.fromEntries(Object.entries(c).filter(([k]) => !drop.has(k))) : c;
}


// 홈 '정책 동향' 카드용 요약(v1.107). cache 는 화면이 받아 둔 법률안 묶음 {full, total, rows}. 계산만 하고 그리지 않는다.
// 월별 막대는 12개월(이번 달 포함, 이번 달은 집계 중), 늘어남 판단은 지난달까지(partial). 키 없이 받은 자료(full=false)는 건수만 말한다.
export function policyHomeSummary(cache, todayYmd8, popChange) {
  if (!cache || !Array.isArray(cache.rows)) return null;
  const t8 = polDate8(todayYmd8), ym = t8.slice(0, 6);
  const full = !!cache.full;
  const latest = cache.rows.filter(r => r && r.name).slice().sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))).slice(0, 3);
  const series = full ? policyMonthly(cache.rows, ym, 12) : [];
  const rise = full ? policyRise(policyMonthly(cache.rows, ym, 13), {partial: true}) : null;
  return {
    total: Number(cache.total) || cache.rows.length, full, approx: !!cache.approx,
    recent3: rise ? rise.recentSum : null, // 정책 동향 화면과 같은 기준(이번 달을 뺀 지난 3개월)
    series, ym, max: Math.max(1, ...series.map(x => x.n)), rise, latest,
    pop: popChange && Number.isFinite(popChange.b) ? popChange : null,
  };
}

// ---------- v1.108 정책 피드: 입법예고·청원·국회입법조사처 보고서(열린국회), 정책브리핑 정책뉴스·청소년정책연구원 조사(공공데이터포털) ----------
// 모두 '목록 한 줄' 모양 {id, name, date(YYYYMMDD), sub, url, due?}으로 줄여, 화면은 한 가지 줄 그리기로 보인다. 계산만 하고 DOM·저장소·네트워크는 쓰지 않는다.
export const POLICY_FEEDS = {
  notice: {label: '국회 입법예고', code: 'nknalejkafmvgzmpt', key: 'asm', hint: '진행 중인 법률안 입법예고(의견 제출 마감 순)'},
  mnotice: {label: '부처 입법예고', key: 'ext', hint: '국민참여입법센터에서 의견을 받고 있는 시행령·시행규칙 등(의견 제출 마감 순)'},
  council: {label: '부천시의회', key: 'ext', hint: '이번 대 부천시의회 의안 가운데 제목에 주제 낱말이 든 것과 재단 관련 의안(재단 관련 먼저, 그다음 최신순)'},
  grant: {label: '공모사업', key: 'ext', hint: '기관·단체가 신청하는 공모. 보조금통합포털의 접수 중 공모(다른 지역 것은 제외)와 부천시 누리집의 모집·공모 공고를 합쳐 마감 순으로 봅니다'},
  city: {label: '부천시 공고', key: 'ext', hint: '부천시 누리집 고시·공고 최근 700건 가운데 게재 중이거나 60일 안에 올라온 것(제목이나 담당부서에 주제 낱말이 든 것, 최신순). 공시송달·채용처럼 개인에게 하는 알림은 뺍니다'},
  petition: {label: '청원', code: 'nvqbafvaajdiqhehi', key: 'asm', hint: '국회에 계류 중인 청원'},
  report: {label: '연구보고서', code: 'nxlcxbbkapsrjayur', key: 'asm', hint: '국회입법조사처 이슈와 논점'},
  gov: {label: '정부 발표', key: 'dataGo', hint: '정책브리핑에 최근 30일 동안 올라온 부처 보도자료(제목 기준)와 정책뉴스'},
  benefit: {label: '지원 서비스', key: 'dataGo', hint: '시민이 신청하는 지원. 정부24 공공서비스와 복지로 복지서비스(지자체·중앙부처) 가운데 이름·대상에 주제 낱말이 든 것(부천시 → 경기도 → 중앙 순)'},
  ythp: {label: '온통청년', key: 'youth', hint: '온통청년 청년정책 가운데 부천시 거주자가 신청할 수 있는 것(부천시 → 경기도 → 중앙 순, 신청 기간이 지난 것은 숨김)'},
  rule: {label: '행정규칙', key: 'dataGo', hint: '법제처 행정규칙(고시·훈령·예규) 중 이름에 주제 낱말이 든 현행 규칙'},
  expc: {label: '법령해석', key: 'dataGo', hint: '법제처 법령해석례(지자체·부처의 질의와 법제처 회신) 중 안건명에 주제 낱말이 든 것'},
  survey: {label: '조사 문항', key: 'dataGo', hint: '청소년정책연구원 아동·청소년·청년 조사 문항 검색(패널·실태조사 7종)'},
};
const polHttps = (u, hosts) => { try { const x = new URL(String(u || '').replace(/^http:\/\//i, 'https://')); return x.protocol === 'https:' && hosts.includes(x.hostname) ? x.href : ''; } catch { return ''; } };
// 열린국회 공통 JSON → {ok, total, rows(원본 행), msg}. 자료 없음(INFO-200)은 0건.
export function policyAsmParse(json, code) {
  const j = json && typeof json === 'object' ? json : {};
  const blk = j[code];
  if (!Array.isArray(blk)) {
    const r = j.RESULT || {};
    if (r.CODE === 'INFO-200') return {ok: true, total: 0, rows: [], msg: ''};
    return {ok: false, total: 0, rows: [], msg: /ERROR-290|ERROR-300|INFO-100/.test(r.CODE || '') ? '열린국회 인증키가 맞지 않습니다.' : /INFO-300|ERROR-337/.test(r.CODE || '') ? '열린국회 조회 한도를 넘었습니다.' : r.MESSAGE || '국회 자료를 조회하지 못했습니다.'};
  }
  const head = (blk[0] && blk[0].head) || [];
  const total = Number((head.find(h => h && h.list_total_count !== undefined) || {}).list_total_count) || 0;
  const res = (head.find(h => h && h.RESULT) || {}).RESULT || {};
  if (res.CODE && res.CODE !== 'INFO-000') return {ok: res.CODE === 'INFO-200', total: 0, rows: [], msg: res.CODE === 'INFO-200' ? '' : res.MESSAGE || res.CODE};
  return {ok: true, total, rows: (blk[1] && blk[1].row) || [], msg: ''};
}
// 입법예고: 날짜는 의견 제출 마감일(due), 링크는 국회 입법예고시스템.
export function policyNoticeRow(r) {
  const id = String(r.BILL_ID || ''), name = String(r.BILL_NAME || '');
  if (!id || !name) return null;
  return {id, name, date: polDate8(r.NOTI_ED_DT), due: polDate8(r.NOTI_ED_DT), sub: [r.CURR_COMMITTEE || '소관위 미정', String(r.PROPOSER || '').replace(/\s+/g, ' '), r.PROPOSER_KIND_CD].filter(Boolean).join(' · '), url: polHttps(r.LINK_URL, ['pal.assembly.go.kr', 'likms.assembly.go.kr'])};
}
export function policyPetitionRow(r) {
  const id = String(r.BILL_ID || ''), name = String(r.BILL_NAME || '');
  if (!id || !name) return null;
  return {id, name, date: polDate8(r.PROPOSE_DT), sub: [r.CURR_COMMITTEE || '소관위 미정', r.APPROVER ? r.APPROVER + ' 소개' : ''].filter(Boolean).join(' · '), url: policyBillUrl(id)};
}
export function policyReportRow(r) {
  const name = String(r.BOOKNM || '').replace(/\s+/g, ' ').trim(), url = polHttps(r.PDFFILEURL, ['www.nars.go.kr']);
  if (!name) return null;
  return {id: name + polDate8(r.INSERTDT), name, date: polDate8(r.INSERTDT), sub: '국회입법조사처 · 이슈와 논점', url};
}
const POLICY_ROW = {notice: policyNoticeRow, petition: policyPetitionRow, report: policyReportRow};
export const policyFeedRows = (kind, rows) => (rows || []).map(POLICY_ROW[kind] || (() => null)).filter(Boolean);
// 마감까지 남은 날(오늘이면 0). 날짜가 없으면 null.
export function policyDday(due8, today8) {
  const a = polDate8(due8), b = polDate8(today8);
  if (!a || !b) return null;
  const ms = d => Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8));
  return Math.round((ms(a) - ms(b)) / 86400000);
}
// 입법예고·공모사업은 마감 임박(가까운 마감) 순, 다른 피드는 최신 순. 마감이 지난 것은 뺀다. 의회 의안은 재단 관련을 앞에 둔다.
export function policyFeedSort(kind, rows, today8) {
  const list = (rows || []).slice();
  if (kind === 'benefit' || kind === 'ythp') return list.filter(r => !r.due || r.due >= polDate8(today8)).sort((a, b) => (a.rank ?? 9) - (b.rank ?? 9) || (b.date || '').localeCompare(a.date || '') || a.name.localeCompare(b.name));
  if (kind === 'grant') return list.filter(r => !r.due || r.due >= polDate8(today8)).sort((a, b) => !!b.tag - !!a.tag || (a.due || '9').localeCompare(b.due || '9') || a.name.localeCompare(b.name));
  if (/notice$/.test(kind)) return list.filter(r => r.due && policyDday(r.due, today8) >= 0).sort((a, b) => a.due.localeCompare(b.due) || a.name.localeCompare(b.name));
  return list.sort((a, b) => !!b.tag - !!a.tag || (b.date || '').localeCompare(a.date || '') || a.name.localeCompare(b.name));
}
/** 의견 받는 입법예고를 국회·부처 합쳐 마감순으로: {feeds:[{k(탭), kind, rows}], rows, soon(7일 안), name(둘 다 받았으면 '입법예고', 아니면 받은 쪽 이름), split('국회 4 · 부처 3'), goes(종류마다 여는 곳)}. 둘 다 못 받았으면 null. */
export function policyNotices(notices, mnotices, today8) {
  const feeds = [['notice', notices], ['mnotice', mnotices]].filter(x => Array.isArray(x[1])).map(([k, l]) => { const kind = POLICY_FEEDS[k].label; return {k, kind, rows: policyFeedSort(k, l.filter(r => r && r.due), today8).map(r => ({...r, k, kind, date: r.due}))}; });
  const rows = feeds.flatMap(f => f.rows).sort((a, b) => a.due.localeCompare(b.due)), two = feeds.length > 1, short = f => f.kind.slice(0, 2);
  return feeds.length ? {feeds, rows, soon: rows.filter(r => policyDday(r.due, today8) <= 7), name: two ? '입법예고' : feeds[0].kind, split: two ? feeds.map(f => short(f) + ' ' + f.rows.length).join(' · ') : '', goes: feeds.filter(f => f.rows.length).map((f, i, l) => ({mode: 'library', tab: f.k, ...(l.length > 1 ? {label: short(f)} : {})}))} : null;
}
export const policyDdayText = d => (d === null || d === undefined ? '' : d === 0 ? '오늘 마감' : d > 0 ? `D-${d}` : '마감');

// 공공데이터포털 공통: 키·오류를 한국어로. XML 오류 본문과 JSON 오류 본문을 모두 읽는다. 정상이면 null.
export function policyDataGoError(body) {
  const s = typeof body === 'string' ? body : JSON.stringify(body || {});
  if (!/OpenAPI_ServiceResponse|returnAuthMsg|errMsg/.test(s)) return null;
  const why = (s.match(/returnAuthMsg[">:\s]+([^<"]+)/) || s.match(/errMsg[">:\s]+([^<"]+)/) || [])[1] || '알 수 없는 오류';
  if (/NOT_REGISTERED|등록되지 않은|PERMISSION_DENIED|SERVICE_ACCESS_DENIED/i.test(s)) return "이 자료의 활용신청이 필요합니다(공공데이터포털 '활용신청', 자동 승인).";
  if (/LIMITED|초과/.test(s)) return '오늘 조회 한도를 넘었습니다.';
  return why.trim();
}
// 정책브리핑 정책뉴스(XML) → {ok, rows:[{id,name,date,sub,url}]}. 부처·원문 주소가 있으면 붙인다. 제목에 낱말(words)이 하나라도 들어간 기사만(없으면 전부).
export function policyGovParse(xml, words) {
  const s = String(xml || '');
  if (!s.trim()) return {ok: false, rows: [], msg: '응답이 비어 있습니다.'};
  const err = policyDataGoError(s);
  if (err) return {ok: false, rows: [], msg: err};
  const ws = (words || []).map(w => String(w).toLowerCase()).filter(Boolean);
  const rows = [];
  for (const m of s.matchAll(/<NewsItem>([\s\S]*?)<\/NewsItem>/g)) {
    const b = m[1], name = polTag(b, 'Title');
    if (!name) continue;
    const sum = polTag(b, 'SubTitle1').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().slice(0, 110), hay = (name + ' ' + sum).toLowerCase();
    if (ws.length && !ws.some(w => hay.includes(w))) continue;
    const d = polTag(b, 'ApproveDate').match(/(\d{2})\/(\d{2})\/(\d{4})/);
    rows.push({id: polTag(b, 'NewsItemId') || name, name, sum, date: d ? d[3] + d[1] + d[2] : '', sub: [polTag(b, 'MinisterCode'), polTag(b, 'GroupingCode') === 'fact' ? '사실은 이렇습니다' : ''].filter(Boolean).join(' · ') || '정책브리핑', url: polHttps(polTag(b, 'OriginalUrl'), ['www.korea.kr'])});
  }
  return {ok: true, rows};
}

// 기관 이름에 주제 낱말이 든 부처('성평등가족부'의 성평등·가족, '교육부'의 교육)는 이름만으로 그 주제의 발표라고 보지 않는다.
const POL_GOV_ORG = /성평등가족부|교육부|고용노동부|문화체육관광부|기후에너지환경부|행정안전부|보건복지부|국가인권위(?:원회)?/g;
// 받아 둔 정책뉴스 목록에서 주제 낱말(띄어쓰기 무시)이 제목·요약에 든 것만. 직접 입력한 낱말이 부처 이름 그대로면 그 부처의 발표도 찾는다.
export function policyGovFilter(rows, words) {
  const ws = (words || []).filter(w => polFlat(w)), own = ws.flat();
  return (rows || []).filter(r => !ws.length || policyHit([r.name, r.sum, ...String(r.sub || '').split(' · ').filter(x => own.includes(x))].join(' ').replace(POL_GOV_ORG, m => (own.includes(m) ? m : ' ')), ws));
}
/** 정부 발표에서 찾을 낱말(거르는 모양). 직접 입력은 묶음마다 낱말 배열. */
export const policyGovWords = t => t.gw || t.news || policyNeed(t);
/** 정책브리핑 부처 보도자료(확장이 읽은 것) → 정부 발표 줄. 본문에 한 번 스친 것까지 오므로 제목에 낱말이 든 것만 남긴다. */
export const policyPressParse = words => res => polSrcRows(res, r => {
  const id = String(r.id || ''), name = polStr(r.name, 200).replace(/^\[보도(?:참고|설명)?자료\]\s*/, ''), date = polD8(r.date), org = polStr(r.org, 40);
  return /^\d+$/.test(id) && name && date && policyGovFilter([{name}], words).length ? {id, name, sum: polStr(r.sum, 110), date, org, sub: [org, '보도자료'].filter(Boolean).join(' · '), url: 'https://www.korea.kr/briefing/pressReleaseView.do?newsId=' + id} : null;
});
/** 정책뉴스와 보도자료를 최신순 한 목록으로. 여러 부처가 같은 날 같은 제목으로 낸 합동 발표('[부처합동]' 같은 앞말은 무시)는 한 줄로 묶고 '외 N곳'으로 적는다. */
export function policyGovMerge(news, press) {
  const seen = new Map();
  for (const r of policyMerge([news, press])) {
    const k = r.date + polFlat(r.name.replace(/^\s*(?:\[[^\]]{1,12}\]\s*)+/, '')), org = r.org || String(r.sub || '').split(' · ')[0], old = seen.get(k);
    if (!old) seen.set(k, {r, orgs: new Set([org])}); else old.orgs.add(org);
  }
  return [...seen.values()].map(({r, orgs}) => (orgs.size > 1 && r.org ? {...r, sub: `${r.org} 외 ${orgs.size - 1}곳 · 보도자료`} : r));
}
// 청소년정책연구원 조사 문항 통합조회(JSON) → {ok, total, rows:[{id,name,year,sub,url}]}. name 은 문항 내용.
export function policySurveyParse(body) {
  const err = policyDataGoError(body);
  if (err) return {ok: false, total: 0, rows: [], msg: err};
  const b = (body && body.response && body.response.body) || null, h = (body && body.response && body.response.header) || {};
  if (!b) return {ok: false, total: 0, rows: [], msg: '조사 문항 자료를 조회하지 못했습니다.'};
  if (h.resultCode && h.resultCode !== '0000' && h.resultCode !== '00') return {ok: false, total: 0, rows: [], msg: h.resultMsg || `결과 코드 ${h.resultCode}`};
  const raw = b.items && b.items.item, list = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const rows = list.map(r => {
    const name = String(r.cbookQitemCn || '').replace(/\s+/g, ' ').trim();
    if (!name) return null;
    return {id: `${r.opnDataCd || ''}|${r.srvyQitemId || ''}|${r.srvyYr || ''}|${r.rspnsMnbdNm || ''}`, name, year: Number(r.srvyYr) || 0, sub: [r.otptDataSeNm, r.rspnsMnbdNm, r.otptCtgryNm].map(x => String(x || '').trim()).filter(Boolean).join(' · '), url: 'https://www.nypi.re.kr/archive/mps'};
  }).filter(Boolean);
  const seen = new Set();
  return {ok: true, total: Number(b.totalCount) || rows.length, rows: rows.filter(r => (seen.has(r.id) ? false : seen.add(r.id))).sort((a, c) => c.year - a.year || a.name.localeCompare(c.name))};
}
// 신청기한 글(예: '2026.05.04~2026.05.20', '신청기간 : 2026. 1. 15. ~ 11. 30.', '상시신청')에서 마지막 날짜를 찾는다. 연도가 있는 날짜만 믿고, 없으면 ''.
// '2026. 1. 15. ~ 11. 30.'처럼 뒤쪽 날짜에 연도가 없으면 앞쪽 연도를 이어 쓰고, '2026. 12. 1. ~ 1. 31.'처럼 해를 넘기면 다음 해로 본다. 시작일만 있으면('2026. 3. 2.부터 상시') 마감이 아니다.
export function policyBenefitDue(text) {
  const s = String(text || ''), till = (a, b) => /[~∼～]|부터/.test(s.slice(a, b));
  let year = 0, last = '', at = 0, to = false;
  for (const m of s.matchAll(/(?:(\d{4})\s*[.\-/년]\s*)?(\d{1,2})\s*[.\-/월]\s*(\d{1,2})/g)) {
    if (m[1]) year = +m[1];
    if (!year) continue;
    const mo = +m[2], d = +m[3];
    if (mo < 1 || mo > 12 || d < 1 || d > 31) continue;
    const md = String(mo).padStart(2, '0') + String(d).padStart(2, '0');
    to = !!last && till(at, m.index);
    if (to && !m[1] && md < last.slice(4)) year++;
    last = year + md; at = m.index + m[0].length;
  }
  const from = !to && /^(?:\([^)]*\)|[\s.일\d:시분])*(?:[~∼～]|부터)(?!\s*\d{1,2}\s*[:시])/.test(s.slice(at)) ? last : '';
  // 날 없이 달만 적은 마감('2026년 3월중', '2026년 3월~5월까지')은 그 달의 마지막 날로 본다. 해마다 받는 것과 시작만 적은 것('3월부터')은 마감으로 보지 않는다.
  if (!/매년|매월|연중/.test(s)) {
    let y = from ? year : 0, pm = +from.slice(4, 6);
    for (const m of s.matchAll(/(?:(\d{4})\s*[.년]\s*)?(\d{1,2})\s*월\s*(중|말|까지|내)?/g)) {
      const mo = +m[2];
      if (m[1]) y = +m[1]; else if (y && mo < pm && till(at, m.index)) y++;
      pm = mo; at = m.index + m[0].length;
      if (!y || !m[3] || mo < 1 || mo > 12) continue;
      const end = String(y) + String(mo).padStart(2, '0') + String(new Date(Date.UTC(y, mo, 0)).getUTCDate());
      if (end > last) last = end;
    }
  }
  return last === from ? '' : last;
}
// 정부24 공공서비스(혜택) 목록(공공데이터포털 15113968, api.odcloud.kr/api/gov24/v3/serviceList) → {ok, total, rows}.
// 오류는 {code, msg} 모양이다(-4 등록되지 않은 인증키, -401 권한 없음). 상세 주소는 정부24(www.gov.kr) 것만 남긴다.
export function policyBenefitParse(body) {
  const j = body && typeof body === 'object' ? body : null;
  if (!j) return {ok: false, total: 0, rows: [], msg: '공공서비스 자료를 조회하지 못했습니다.'};
  if (j.code !== undefined && !Array.isArray(j.data)) {
    const m = String(j.msg || '');
    return {ok: false, total: 0, rows: [], msg: /등록되지 않은|인증키|권한|-4$|^-4|-401/.test(m + String(j.code)) ? "이 자료의 활용신청이 필요합니다(공공데이터포털 '활용신청', 자동 승인)." : m || `결과 코드 ${j.code}`};
  }
  if (!Array.isArray(j.data)) return {ok: false, total: 0, rows: [], msg: '공공서비스 자료를 조회하지 못했습니다.'};
  const clip = (s, n) => String(s || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
  const rows = j.data.map(r => {
    const id = String(r['서비스ID'] || ''), name = clip(r['서비스명'], 90), org = clip(r['소관기관명'], 30), orgType = clip(r['소관기관유형'], 20);
    if (!id || !name) return null;
    const end = clip(r['신청기한'], 40), due = policyBenefitDue(r['신청기한']);
    return {id, name, org, orgType, due, sum: clip(String(r['지원대상'] || r['서비스목적요약'] || '').replace(/[○●ㆍ·▪■□◦]/g, ' '), 110), date: polDate8(String(r['수정일시'] || r['등록일시'] || '').replace(/\D/g, '').slice(0, 8)), sub: [org, clip(String(r['지원유형'] || '').replace(/\s*\|\|\s*/g, '·'), 30), end && end !== '상시신청' ? '신청 ' + end : end].filter(Boolean).join(' · '), url: polHttps(r['상세조회URL'], ['plus.gov.kr', 'www.gov.kr']) || polHttps(`https://www.gov.kr/portal/rcvfvrSvc/dtlEx/${encodeURIComponent(id)}`, ['www.gov.kr'])};
  }).filter(Boolean);
  return {ok: true, total: Number(j.matchCount !== undefined ? j.matchCount : j.totalCount) || rows.length, rows};
}

// 정부24 공공서비스는 전국 지자체 것이 섞여 오므로 부천 재단에 쓸모 있는 범위만 남긴다: 중앙행정기관, 경기도, 부천시(시 본청과 (재)부천시여성청소년재단 같은 부천시 출연기관).
// 순서는 부천시 → 경기도 → 중앙행정기관(rank 0·1·2), 같은 범위에서는 최근 수정 순. words 는 주제 낱말: 이름·대상에 하나라도 들어야 한다(부천 전체 목록에서 걸러 올 때 쓴다).
export function policyBenefitScope(rows, words, city = '부천시') {
  const ws = (words || []).filter(w => polFlat(w));
  const hit = r => !ws.length || policyHit([r.name, r.sum, r.tag].join(' '), ws); // tag: 복지로의 생애주기(예: 청소년·청년)도 주제 판정에 쓴다
  const rank = r => ((r.orgType === '시군구' || r.orgType === '지방출자_출연기관') && (r.org || '').includes(city) ? 0 : r.orgType === '광역시도' && r.org === '경기도' ? 1 : r.orgType === '중앙행정기관' ? 2 : -1);
  const seen = new Set(), nm = r => r.rank + '|' + String(r.name || '').replace(/\s+/g, '');
  return (rows || []).map(r => ({...r, rank: rank(r)})).filter(r => r.rank >= 0 && hit(r) && !seen.has(r.id) && !seen.has(nm(r)) && seen.add(r.id) && seen.add(nm(r)))
    .sort((a, b) => a.rank - b.rank || (b.date || '').localeCompare(a.date || '') || a.name.localeCompare(b.name));
}

// ---------- v1.114 정책 동향 고도화: 행정규칙·법령해석·복지로 복지서비스·인구 추이·처리 현황·핵심 한눈에 ----------
// 법제처 행정규칙(고시·훈령·예규, admrul)·법령해석례(expc) 목록 XML → {ok, total, rows:[{id,name,date,sub,url}]}. 같은 공공데이터 키로 받는다(2026-12-10 실측).
export function policyRuleParse(xml, kind) {
  const s = String(xml || ''), bad = polLawHead(s);
  if (bad) return bad;
  const tag = kind === 'expc' ? 'expc' : 'admrul', rows = [];
  for (const m of s.matchAll(new RegExp(`<${tag} id="\\d+">([\\s\\S]*?)</${tag}>`, 'g'))) {
    const b = m[1];
    if (kind === 'expc') {
      const name = polTag(b, '안건명').replace(/\s+/g, ' '), id = polTag(b, '법령해석례일련번호'), ask = polTag(b, '질의기관명'), ans = polTag(b, '회신기관명');
      if (name && id) rows.push({id, name, date: polDate8(polTag(b, '회신일자')), sub: [ask && ask + ' 질의', ans && ans + ' 회신', polTag(b, '안건번호')].filter(Boolean).join(' · '), url: 'https://www.law.go.kr/LSW/expcInfoP.do?expcSeq=' + encodeURIComponent(id)});
    } else {
      const name = polTag(b, '행정규칙명'), id = polTag(b, '행정규칙일련번호') || polTag(b, '행정규칙ID');
      if (name && id) rows.push({id, name, date: polDate8(polTag(b, '발령일자')), sub: [polTag(b, '행정규칙종류'), polTag(b, '소관부처명'), polTag(b, '제개정구분명')].filter(Boolean).join(' · '), url: 'https://www.law.go.kr/LSW/admRulInfoP.do?admRulSeq=' + encodeURIComponent(id)});
    }
  }
  return {ok: true, total: Number(polTag(s, 'totalCnt')) || rows.length, rows};
}

// 복지로(한국사회보장정보원) 복지서비스 목록 XML → {ok, total, rows}. kind: 'local'(지자체복지서비스, 15108347) | 'central'(중앙부처복지서비스, 15090532).
// 행은 정부24 공공서비스(policyBenefitParse)와 같은 모양이라 policyBenefitScope 로 같이 거른다(부천시 → 경기도 → 중앙). 신청기한은 목록에 없다.
export function policyWelfareParse(xml, kind) {
  const s = String(xml || '');
  if (!s.trim()) return {ok: false, total: 0, rows: [], msg: '응답이 비어 있습니다.'};
  const err = policyDataGoError(s);
  if (err) return {ok: false, total: 0, rows: [], msg: err};
  const code = polTag(s, 'resultCode');
  if (code && code !== '0' && code !== '00') return {ok: false, total: 0, rows: [], msg: polTag(s, 'resultMessage') || `결과 코드 ${code}`};
  const clip = (t, n) => String(t || '').replace(/<[^>]+>/g, ' ').replace(/[○●ㆍ·▪■□◦？]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
  const rows = [];
  for (const m of s.matchAll(/<servList>([\s\S]*?)<\/servList>/g)) {
    const b = m[1], sid = polTag(b, 'servId'), name = clip(polTag(b, 'servNm'), 90);
    if (!sid || !name) continue;
    const local = kind !== 'central', sgg = polTag(b, 'sggNm'), ctpv = polTag(b, 'ctpvNm');
    const org = local ? [ctpv, sgg].filter(Boolean).join(' ') : polTag(b, 'jurMnofNm');
    const dept = local ? clip(polTag(b, 'bizChrDeptNm'), 40) : [polTag(b, 'jurMnofNm'), polTag(b, 'jurOrgNm')].filter(Boolean).join(' ');
    const life = polTag(b, local ? 'lifeNmArray' : 'lifeArray'), cyc = polTag(b, 'sprtCycNm'), how = [polTag(b, 'srvPvsnNm'), cyc === '월' ? '매월' : cyc === '년' ? '매년' : cyc].filter(Boolean).join(' · ');
    rows.push({id: sid, name, org, orgType: local ? (sgg ? '시군구' : '광역시도') : '중앙행정기관', due: '', sum: clip(polTag(b, 'servDgst'), 110), tag: life, date: polDate8(polTag(b, local ? 'lastModYmd' : 'svcfrstRegTs')), sub: [dept, life, how, '복지로'].filter(Boolean).join(' · '), url: polHttps(polTag(b, 'servDtlLink'), ['www.bokjiro.go.kr'])});
  }
  return {ok: true, total: Number(polTag(s, 'totalCount')) || rows.length, rows};
}

// 2025-10-01 국회법 개정으로 이름만 바뀐 상임위원회. 처리가 끝난 법안에는 옛 이름이 남아 있어 그대로 세면 같은 위원회가 둘로 나뉜다.
const POL_COMMITTEE_NOW = {'여성가족위원회': '성평등가족위원회', '환경노동위원회': '기후에너지환경노동위원회', '기획재정위원회': '재정경제기획위원회'};
export const policyCommittee = name => { const n = String(name || '').trim(); return Object.hasOwn(POL_COMMITTEE_NOW, n) ? POL_COMMITTEE_NOW[n] : n; };
// 법률안 처리 현황: 결과가 비어 있으면 '계류 중'. 소관 위원회도 센다(많은 순, 이름이 바뀐 위원회는 지금 이름으로 합친다).
export function policyBillStats(rows) {
  const st = new Map(), cm = new Map();
  for (const r of rows || []) {
    const s = r.result || '계류 중', c = policyCommittee(r.committee) || '소관위 미정';
    st.set(s, (st.get(s) || 0) + 1); cm.set(c, (cm.get(c) || 0) + 1);
  }
  const arr = m => [...m.entries()].map(([label, n]) => ({label, n})).sort((a, b) => b.n - a.n || a.label.localeCompare(b.label));
  return {total: (rows || []).length, status: arr(st), committees: arr(cm)};
}

// 행정동별 인구 상위(key: 'y' 청소년 | 'g' 청년 | 't' 전체). 이름 순 보조 정렬.
export function policyDongTop(dl, key, n = 8) {
  const k = ['y', 'g', 't'].includes(key) ? key : 't', list = (dl || []).filter(d => d && Number.isFinite(d[k]));
  const sum = list.reduce((a, d) => a + d[k], 0);
  return {sum, top: list.slice().sort((a, b) => b[k] - a[k] || a.n.localeCompare(b.n)).slice(0, n).map(d => ({n: d.n, v: d[k], pct: sum ? d[k] / sum * 100 : 0}))};
}

// 마지막 방문일 갱신: 같은 날 다시 열어도 '지난 방문'은 오늘이 아니라 이전 날을 유지한다. visit = {cur, prev}.
export function policyVisitNext(visit, today8) {
  const t = polDate8(today8), v = visit && typeof visit === 'object' ? visit : {};
  if (!t) return {cur: polDate8(v.cur), prev: polDate8(v.prev)};
  if (polDate8(v.cur) === t) return {cur: t, prev: polDate8(v.prev)};
  return {cur: t, prev: polDate8(v.cur)};
}


// ---------- v1.116 청소년 시설(수련시설)·수련활동 신고·본회의 표결 ----------
// 성평등가족부 청소년수련시설(공공데이터포털 15109777, apis.data.go.kr/1383000/gmis/teenTrftServiceV2/getTeenTrftListV2): 시도·시군구로 거른다(경기 200곳, 부천 6곳, 2026-12-10 실측).
// 응답은 {response:{header:{resultCode:'0'}, body:{totalCount, items:{item:[…]}}}}. 홈페이지 주소는 외부 임의 주소라 링크로 쓰지 않는다.
export function policyFacilityParse(json) {
  const r = json && json.response;
  if (!r || !r.header) return {ok: false, total: 0, rows: [], msg: '청소년 시설 자료를 조회하지 못했습니다.'};
  if (String(r.header.resultCode) !== '0' && String(r.header.resultCode) !== '00') return {ok: false, total: 0, rows: [], msg: /NO_OPENAPI|SERVICE_KEY|등록되지|NOT_REGISTERED/i.test(JSON.stringify(r.header)) ? "이 자료의 활용신청이 필요합니다(공공데이터포털 '활용신청', 자동 승인)." : r.header.resultMsg || `결과 코드 ${r.header.resultCode}`};
  const raw = r.body && r.body.items && r.body.items.item, list = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const clip = (s, n) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n);
  const rows = list.map(x => {
    const name = clip(x.fcltNm, 40);
    if (!name) return null;
    const op = clip(x.operMbyCn, 40);
    return {id: name + '|' + clip(x.sggNm, 12), name, type: clip(x.fcltTypeNm, 10), own: clip(x.fndnSbjtCn, 8), pub: clip(x.instlTypeCn, 6), op, mode: clip(x.operModeCn, 6), sgg: clip(x.sggNm, 12), ctpv: clip(x.ctpvNm, 8), addr: clip(x.roadNmAddr || x.lotnoAddr, 60), tel: clip(x.rprsTelno, 16), fax: clip(x.fxno, 16), hours: clip(x.operHrCn, 120), hol: clip(x.hldyCn, 40), park: x.pknFcltYn === 'Y' ? '가능' : x.pknFcltYn === 'N' ? '불가' : '', lat: Number(x.lat) || 0, lon: Number(x.lot) || 0, url: policySafeUrl(x.hmpgAddr), cap: Number(x.cpctCnt) || 0, stay: Number(x.stayCpctCnt) || 0, since: polDate8(x.frstRegYmd), ours: /부천여성청소년재단/.test(op)};
  }).filter(Boolean);
  return {ok: true, total: Number(r.body && r.body.totalCount) || rows.length, rows, msg: ''};
}
// 한국청소년활동진흥원 신고프로그램·수련시설 정보(15156313, apis.data.go.kr/B552713/svc002/getYthActvtyRprtPrgmTrFcltyInfo, 응답 {header:{resultCode:'A01001'},body:{items:{item}}}).
// 한 활동이 처리 단계(신고접수·수리·변경…)마다 여러 줄로 오므로 건수는 '활동 이름' 기준으로만 센다. 시설별로 모아 {활동 수, 인증 활동 수, 안전 종합평가 등급·연도}만 남긴다.
export function policyActAgg(pages) {
  const by = new Map();
  for (const it of [].concat(...(pages || []).map(p => { const raw = p && p.body && p.body.items && p.body.items.item; return Array.isArray(raw) ? raw : raw ? [raw] : []; }))) {
    const f = String(it.fcltNm || '').trim();
    if (!f) continue;
    const a = by.get(f) || {acts: new Set(), cert: new Set(), yr: '', grade: '', det: {}};
    const nm = String(it.trnActvNm || '').trim();
    if (nm) { a.acts.add(nm); if (it.certYn === 'Y') a.cert.add(nm); }
    const yr = String(it.evlYr || '');
    if (it.snthsEvlGrd && yr >= a.yr) {
      a.yr = yr; a.grade = String(it.snthsEvlGrd).trim().slice(0, 8);
      // 분야별 등급(건축·토목·소방·가스·위생·기계): '해당없음'은 뺀다. 영문 필드 이름(arch·civil·ff·gas·san·mchn)이 분명한 것만 쓴다.
      a.det = Object.fromEntries([['건축', it.archEvlGrd], ['토목', it.civilEvlGrd], ['소방', it.ffEvlGrd], ['가스', it.gasEvlGrd], ['위생', it.sanEvlGrd], ['기계', it.mchnEvlGrd]].map(([k, v]) => [k, String(v == null ? '' : v).trim().slice(0, 8)]).filter(([, v]) => v && v !== '해당없음'));
    }
    by.set(f, a);
  }
  return Object.fromEntries([...by.entries()].map(([f, a]) => [f, {n: a.acts.size, cert: a.cert.size, grade: a.grade, yr: a.yr, det: a.det, names: [...a.acts].slice(0, 8).map(x => x.slice(0, 60))}]));
}
export const policyActOk = json => !!(json && json.header && /^A0100[01]$|^0+$/.test(String(json.header.resultCode)));
// 시설 목록(지역별) + 활동 집계 붙이기. region: 'bucheon' | 'gyeonggi'. 재단 운영 시설이 먼저, 그다음 시설 종류·이름 순.
export function policyFacilityView(rows, act, region) {
  const ra = POLICY_REGIONS.find(r => r.id === region) || POLICY_REGIONS[0];
  return (rows || []).filter(r => region === 'gyeonggi' || r.sgg === ra.prefix).map(r => ({...r, act: act && act[r.name] ? act[r.name] : null}))
    .sort((a, b) => (b.ours ? 1 : 0) - (a.ours ? 1 : 0) || (region === 'gyeonggi' ? a.sgg.localeCompare(b.sgg) : 0) || a.type.localeCompare(b.type) || a.name.localeCompare(b.name));
}
// 열린국회 의안별 표결현황(ncocpgfiaoituanbr) 행 → {의안ID: {d: 처리일, y: 찬성, n: 반대, b: 기권, r: 결과}}.
export function policyVoteMap(rows) {
  const m = {};
  for (const r of rows || []) { const id = String(r.BILL_ID || ''); if (id) m[id] = {d: polDate8(r.PROC_DT), y: Number(r.YES_TCNT) || 0, n: Number(r.NO_TCNT) || 0, b: Number(r.BLANK_TCNT) || 0, r: String(r.PROC_RESULT_CD || '')}; }
  return m;
}
export const policyVoteText = v => (v ? `본회의 ${policyDateText(v.d)} ${v.r || '처리'} · 찬성 ${v.y} · 반대 ${v.n} · 기권 ${v.b}` : '');
// 시설 요약(핵심 한눈에): 부천시 시설 수, 재단 운영 수, 재단 운영 시설의 안전 종합평가 등급(모두 같을 때만 '모두 X', 다르면 비움).
export function policyFacilitySummary(view) {
  const v = view || [], ours = v.filter(r => r.ours), gs = [...new Set(ours.map(r => r.act && r.act.grade).filter(Boolean))], ys = [...new Set(ours.map(r => r.act && r.act.yr).filter(Boolean))];
  return {n: v.length, ours: ours.length, grade: gs.length === 1 && ours.every(r => r.act && r.act.grade) ? '모두 ' + gs[0] : '', yr: ys.length === 1 ? ys[0] : ''};
}

// ---------- v1.117 청소년 활동 인증프로그램·청소년 종합 실태조사 통계 ----------
// 성평등가족부 청소년 활동정보 인증프로그램(공공데이터포털 15069276, apis.data.go.kr/1383000/YouthActivInfoCertiSrvc2/getCertiProgrmList, XML만).
// 항목: nums 인증번호, organNm 기관, pgmNm 프로그램, price 참가비(원), sdate 등록일(YYYY/MM/DD), target 참가대상. 시도(sido)·시군구(sigungu) 거르기가 된다(경기도 936건·부천시 15건, 2026-12-10 실측).
export function policyCertParse(xml) {
  const s = String(xml || '');
  if (!s.trim()) return {ok: false, total: 0, rows: [], msg: '응답이 비어 있습니다.'};
  const err = policyDataGoError(s);
  if (err) return {ok: false, total: 0, rows: [], msg: err};
  const code = polTag(s, 'resultCode');
  if (code && code !== '00') return {ok: false, total: 0, rows: [], msg: polTag(s, 'resultMsg') || `결과 코드 ${code}`};
  const clip = (t, n) => String(t || '').replace(/\s+/g, ' ').trim().slice(0, n);
  const rows = [];
  for (const m of s.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const b = m[1], id = polTag(b, 'nums'), name = clip(polTag(b, 'pgmNm'), 90);
    if (!id || !name) continue;
    const price = Number(String(polTag(b, 'price')).replace(/\D/g, ''));
    rows.push({id, name, org: clip(polTag(b, 'organNm'), 40), price: Number.isFinite(price) ? price : null, target: clip(polTag(b, 'target'), 30), date: polDate8(polTag(b, 'sdate'))});
  }
  return {ok: true, total: Number(polTag(s, 'totalCount')) || rows.length, rows, msg: ''};
}
// 청소년 종합 실태조사 통계 데이터(15125173, apis.data.go.kr/1383000/cois/MogefSurvYouthTotStatsDataService/getMogefSurvYouthTotStatsDataList, type=json).
// 자료는 2020년 조사 한 해 32,431줄·통계 111개다. 거르기는 통계명(statsNm) 정확히 같은 것만 되고 한 번에 1,000줄까지 받는다.
// 줄: 대분류(전체·연령별·성별 …) · 중분류(소계·집단) · 소분류1·2 · 문항 · 값. 줄이 많아 짧은 키로 줄인다 {c, m, s1, s2, q, v}.
export function policyStatParse(body) {
  const err = policyDataGoError(body);
  if (err) return {ok: false, total: 0, rows: [], msg: err};
  const r = body && body.response, h = (r && r.header) || {}, b = r && r.body;
  if (!b) return {ok: false, total: 0, rows: [], msg: '실태조사 통계를 읽지 못했습니다.'};
  if (h.resultCode !== undefined && String(h.resultCode) !== '0' && String(h.resultCode) !== '00') return {ok: false, total: 0, rows: [], msg: h.resultMsg || `결과 코드 ${h.resultCode}`};
  const raw = b.items && b.items.item, list = Array.isArray(raw) ? raw : raw ? [raw] : [], s = x => String(x == null ? '' : x).trim();
  return {ok: true, total: Number(b.totalCount) || list.length, rows: list.map(x => ({n: s(x.statsNm), y: s(x.exmnYr), c: s(x.lclsfNm), m: s(x.mclsfNm), s1: s(x.sclsf1Nm), s2: s(x.sclsf2Nm), q: s(x.qitemCn), v: s(x.dataVl)})), msg: ''};
}
// 통계 이름 목록(검색용): 줄들에서 통계명과 줄 수만 모은다. acc 는 {이름: 줄 수}, 계속 합쳐 간다.
export function policyStatIndexAdd(acc, rows) {
  for (const r of rows || []) if (r && r.n) acc[r.n] = (acc[r.n] || 0) + 1;
  return acc;
}
export const policyStatIndexList = acc => Object.entries(acc || {}).map(([n, c]) => [n, c]).sort((a, b) => a[0].localeCompare(b[0], 'ko'));
// 한 통계의 표: 거르는 기준(대분류) 목록과, 고른 기준의 열(중분류)·행(소분류·문항). 값이 비어 있으면 '–'.
export function policyStatTable(rows, group) {
  const list = (rows || []).filter(r => r && r.q !== undefined), groups = [...new Set(list.map(r => r.c).filter(Boolean))];
  const g = groups.includes(group) ? group : groups.includes('전체') ? '전체' : groups[0] || '';
  const inG = list.filter(r => r.c === g), cols = [...new Set(inG.map(r => r.m || '소계'))];
  const lines = new Map();
  for (const r of inG) {
    const label = [r.s1, r.s2, r.q].filter(Boolean).join(' · ') || '(항목 없음)', ln = lines.get(label) || {label, vals: {}};
    ln.vals[r.m || '소계'] = r.v === '' ? '–' : r.v;
    lines.set(label, ln);
  }
  return {groups, group: g, cols, lines: [...lines.values()].map(l => ({label: l.label, vals: cols.map(c => (l.vals[c] === undefined ? '–' : l.vals[c]))})), year: (inG[0] || list[0] || {}).y || ''};
}
// 인증프로그램 보기: 지역 구분은 받을 때 정했으므로 여기서는 참가비 글자와 재단 운영 기관 표시만.
export const policyCertPrice = p => (p === null || p === undefined ? '' : p === 0 ? '무료' : `${Number(p).toLocaleString('ko-KR')}원`);
export function policyCertView(rows, oursNames) {
  const ours = new Set(oursNames || []);
  return (rows || []).map(r => ({...r, ours: ours.has(r.org)})).sort((a, b) => (b.ours ? 1 : 0) - (a.ours ? 1 : 0) || (b.date || '').localeCompare(a.date || '') || a.name.localeCompare(b.name));
}

// ---------- v1.118 정책 동향 모드화: 브리핑·추이·재단·지역·자료실·보고서 ----------
// 화면을 '무엇을 하려는지'에 따라 다섯 모드로 나눈다. 아래는 모드가 쓰는 계산(순수 함수)이다. 화면·저장소·네트워크는 쓰지 않는다.
// v1.121: 클릭해서 찾아가는 단계를 줄이려고 브리핑과 추이를 '한눈에' 한 화면으로 합쳤다(결론→현황판→새 자료→해석→주제 비교→추이 차트 순서, 위쪽 바로가기). 예전 'trend' 값은 'brief'로 본다.
// v1.122: 첫 화면은 줄글 없이 눈으로 읽는 대시보드(지표 카드·미니 차트·마감 띠·처리 도넛·주제 비교), 자세한 것은 탭(추이·자료·재단·지역·보고서·근거)에서 본다. 해석 문장은 보고서·근거 탭으로 옮겼다.
export const POLICY_MODES = [['brief', '오늘의 동향'], ['local', '부천 현장·지역'], ['library', '자료 찾기'], ['insight', '분석 모음'], ['report', '보고서·근거']];
export const policyModeOk = m => POLICY_MODES.some(x => x[0] === m);
export const policyModeNorm = m => (policyModeOk(m) ? m : 'brief');
// 줄어듦 판단(늘어남 policyRise 의 반대): 앞선 9개월 월평균이 2건 이상이고 최근 3개월 월평균이 그 2/3 이하.
export const POLICY_COOL = {ratio: 0.67, minBase: 2};
const polF1 = n => (Math.round(n * 10) / 10).toFixed(1);
// 한 주제의 법률안 흐름: rows(법률안 목록), ym(이번 달 YYYYMM). 키 없이 받은 목록(full=false)은 흐름을 판단하지 않는다.
export function policyTopicTrend(rows, ym, full = true) {
  const list = rows || [], total = list.length;
  if (!full) return {full: false, total, level: null, series: [], recent3: 0, avgRecent: 0, avgBase: 0, ratio: null};
  const s13 = policyMonthly(list, ym, 13), rise = policyRise(s13, {partial: true}), series = policyMonthly(list, ym, 12).map(x => x.n);
  let level = null;
  if (rise.enough) level = rise.rising ? 'up' : rise.baseAvg >= POLICY_COOL.minBase && rise.ratio !== null && rise.ratio <= POLICY_COOL.ratio ? 'down' : 'flat';
  return {full: true, total, level, series, recent3: rise.recentSum, avgRecent: rise.recentAvg, avgBase: rise.baseAvg, ratio: rise.ratio};
}
// 주제 비교표: items = [{id, label, bills: 캐시({full, rows}) 또는 null, notices: 목록 또는 null}], prevSnap = 지난 방문 스냅샷({t: {id: {n}}}) 또는 null.
export function policyTopicMatrix(items, ym, t8, prevSnap) {
  return (items || []).map(it => {
    const b = it.bills, tr = b && Array.isArray(b.rows) ? policyTopicTrend(b.rows, ym, !!b.full) : null;
    const nrows = Array.isArray(it.notices) ? policyFeedSort('notice', it.notices, t8) : null, prev = prevSnap && prevSnap.t && prevSnap.t[it.id];
    return {id: it.id, label: it.label, trend: tr, total: b ? Number(b.total) || (b.rows || []).length : null, notice: nrows ? {n: nrows.length, soon: nrows.filter(r => policyDday(r.due, t8) <= 7).length} : null, delta: prev && b && Number.isFinite(prev.n) ? (Number(b.total) || (b.rows || []).length) - prev.n : null};
  });
}
// 지난 방문 스냅샷 돌리기: 같은 날 다시 열면 오늘 값만 갱신하고 '지난 방문'은 그대로 둔다. snap = {cur: {d, t}, prev: {d, t}}, t = {주제id: {n}}.
export function policySnapNext(snap, today8, t) {
  const s = snap && typeof snap === 'object' ? snap : {}, d = polDate8(today8), cur = s.cur && polDate8(s.cur.d) ? s.cur : null;
  if (!d) return {cur: cur || null, prev: s.prev || null};
  if (cur && cur.d === d) return {cur: {d, t: {...cur.t, ...t}}, prev: s.prev || null};
  return {cur: {d, t: {...t}}, prev: cur};
}
// 최근 weeks 주의 주별 건수(오래된 주 먼저). 마지막 주는 today8 까지 7일.
export function policyWeekly(rows, today8, weeks = 5) {
  const t = polDate8(today8);
  if (!t) return [];
  const day = d => Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8)), end = day(t), out = [];
  for (let w = weeks - 1; w >= 0; w--) {
    const to = end - w * 7 * 86400000, from = to - 6 * 86400000, f = new Date(from).toISOString().slice(5, 10).replace('-', '.');
    out.push({label: f, n: (rows || []).filter(r => { const d = polDate8(r && r.date); return d && day(d) >= from && day(d) <= to; }).length});
  }
  return out;
}
// 지난 방문 뒤에 나온 자료 최신순 최대 limit건. 지난 방문일 당일 자료도 넣는다(그날 화면을 본 뒤에 올라온 것을 놓치지 않으려고).
// 국회 입법예고에는 시작일이 없어 지난 방문 때 받아 둔 목록(noticePrev: id 배열)에 없던 것만 새 것으로 본다(목록이 없으면 말하지 않는다). 부처 입법예고는 예고 시작일, 의회 의안은 발의일,
// 공모사업은 주제 낱말이 든 것만 접수 시작일로 본다(시작 전인 것은 시작하는 날부터). 재단 관련 의안(tag)이 맨 앞, 그다음 새 입법예고(마감순), 나머지는 최신순. 새 입법예고와 같은 의안의 법률안은 뺀다.
export function policyNewItems(o, limit = 8) {
  const pv = polDate8(o && o.prevVisit), t8 = polDate8(o && o.t8);
  if (!pv) return [];
  const had = Array.isArray(o.noticePrev) ? new Set(o.noticePrev.map(String)) : null, live = (kind, rows, ok) => (t8 ? policyFeedSort(kind, rows, t8).filter(r => r.name && ok(r)) : []);
  const nt = live('notice', o.notices, r => had && !had.has(String(r.id))), ids = new Set(nt.map(r => String(r.id))), dday = r => policyDdayText(policyDday(r.due, t8));
  const fresh = [['notice', nt], ['mnotice', live('mnotice', o.mnotices, r => r.from >= pv)]].flatMap(([k, rows]) => rows.map(r => ({kind: POLICY_FEEDS[k].label, name: String(r.name), date: r.due, when: dday(r), url: r.url || '', sub: String(r.sub || '')}))).sort((a, b) => a.date.localeCompare(b.date));
  const law = r => [r.type, r.change, r.org].filter(Boolean).join(' · '), G = '공모사업';
  const src = [['법률안', (o.bills || []).filter(r => r && !ids.has(String(r.id))), r => policyBillUrl(r.id)], ['청원', o.petitions, r => r.url], ['연구보고서', o.reports, r => r.url], ['정부 발표', o.gov, r => r.url],
    ['법령', o.laws, r => policyLawUrl('law', r.name), law], ['자치법규', o.ordins, r => policyLawUrl('ordin', r.name), law], ['행정규칙', o.rules, r => r.url], ['법령해석', o.expcs, r => r.url], ['부천시의회', o.council, r => r.url], ['부천시 공고', (o.city || []).filter(r => r.kind !== 'call'), r => r.url], [G, (o.grants || []).filter(r => r.tag && r.from <= t8), r => r.url]];
  const out = [], seen = new Set();
  for (const [kind, rows, url, sub] of src) for (const r of rows || []) {
    const at = r && (kind === G && r.src !== 'city' ? r.from : r.date);
    if (at && r.name && at >= pv) out.push([at, {kind, name: String(r.name), date: r.date || at, when: kind === G ? policyDdayText(policyGrantDday(r, t8)) : '', ...polGrantInfo(r), url: url(r) || '', sub: String((sub ? sub(r) : r.sub || r.committee) || ''), tag: r.tag === '재단' ? r.tag : ''}]);
  }
  const rest = out.sort((a, b) => b[0].localeCompare(a[0]) || a[1].name.localeCompare(b[1].name)).map(x => x[1]);
  return [...rest.filter(n => n.tag), ...fresh, ...rest.filter(n => !n.tag)].filter(n => !seen.has(polNewKey(n)) && seen.add(polNewKey(n))).slice(0, limit);
}
// 공모 줄에서 펼쳐 볼 것(대상·금액·기한의 근거). 다른 종류에는 붙이지 않는다.
const polGrantInfo = r => (r && r.state !== undefined && r.org !== undefined ? {org: r.org, due: r.due || '', who: r.who || '', money: r.money || '', by: r.by || '', src: r.src || '', state: r.state, term: policyGrantTerm(r)} : {});
const polNewKey = n => [n.kind, n.name, n.date, n.url || ''].join('|');
// 정부 발표의 늘어남(1)·줄어듦(-1): 건수가 적으면 한두 건 차이도 커 보이므로, 4주 합이 10건 이상이고 1.5배 이상 벌어질 때만 말한다.
export const policyGovShift = (recent, before) => (recent + before < 10 ? 0 : recent >= before * 1.5 ? 1 : before >= recent * 1.5 ? -1 : 0);
// 인구를 견준 시점('2025년 11월').
const polSince = from => (from ? `${String(from).slice(0, 4)}년 ${+String(from).slice(4, 6)}월` : '1년 전');
// 해석 문장: 숫자를 문장으로 풀고, 어떤 기준으로 그렇게 판단했는지와 눌러서 볼 곳(go: {mode, tab})을 함께 준다. 받지 못한 자료는 문장을 만들지 않는다.
// 입법예고처럼 여는 곳이 둘이면 goes 에 모두 적는다(go 는 첫 번째).
// o = {label, t8, trend, bills(목록 rows), notices[], mnotices[], petitions[], gov[], popChange, ageLabel, facility{n,ours,grade,yr}, cert{n,last}, benefits[], cool?}
export function policyNarrative(o) {
  const out = [], t8 = polDate8(o && o.t8), L = (o && o.label) || '', num = n => Number(n).toLocaleString('ko-KR');
  if (!t8) return out;
  const tr = o.trend;
  if (tr && tr.full && tr.level) {
    const ratio = tr.avgBase > 0 ? `${polF1(tr.avgRecent / tr.avgBase)}배` : '';
    const none = !tr.avgBase && !tr.recent3, first = none ? `‘${L}’ 법률안은 지난달까지 1년 동안 나오지 않았습니다.` : tr.avgBase > 0 ? `‘${L}’ 법률안은 최근 3개월 월 ${polF1(tr.avgRecent)}건으로, 앞선 9개월(월 ${polF1(tr.avgBase)}건)의 ${ratio}입니다.` : `‘${L}’ 법률안은 앞선 9개월에는 없다가 최근 3개월에 ${num(tr.recent3)}건이 나왔습니다.`;
    const why = none ? '' : tr.level === 'up' ? ' 뚜렷하게 늘었습니다(기준: 1.5배 이상이고 3개월 5건 이상).' : tr.level === 'down' ? ' 눈에 띄게 줄었습니다(기준: 앞선 9개월 월 2건 이상에서 2/3 이하).' : ' 큰 변화는 없습니다(기준: 늘어남은 1.5배 이상이고 5건 이상, 줄어듦은 2/3 이하).';
    out.push({id: 'bill', g: 'law', tone: tr.level === 'up' ? 'up' : tr.level === 'down' ? 'down' : '', text: first + why, v: {level: tr.level, recent3: tr.recent3, avgRecent: tr.avgRecent, avgBase: tr.avgBase, ratio: tr.avgBase > 0 ? tr.avgRecent / tr.avgBase : null, total: tr.total}, go: {mode: 'library', tab: 'bill'}});
  }
  const st = o.bills && o.bills.length ? policyBillStats(o.bills) : null;
  if (st && st.total) {
    const n = l => (st.status.find(x => x.label === l) || {n: 0}).n, pend = n('계류 중'), ok = st.status.filter(x => /가결/.test(x.label)).reduce((a, x) => a + x.n, 0), off = st.status.filter(x => /폐기|철회|부결/.test(x.label)).reduce((a, x) => a + x.n, 0), alt = st.status.filter(x => /대안반영/.test(x.label)).reduce((a, x) => a + x.n, 0), top = st.committees[0];
    out.push({id: 'status', g: 'law', tone: '', v: {total: st.total, pend, pct: Math.round(pend / st.total * 100), ok, off}, text: `22대 국회에서 이 주제의 법률안 ${num(st.total)}건 중 계류 중 ${num(pend)}건(${Math.round(pend / st.total * 100)}%), 가결 ${num(ok)}건, 폐기·철회 ${num(off)}건${alt ? `(이 가운데 대안에 내용이 담긴 대안반영폐기 ${num(alt)}건)` : ''}입니다.${pend / st.total >= 0.7 ? ' 대부분 아직 심사 중이라 시행까지는 시간이 걸립니다.' : ''}${top ? ` 소관은 ${top.label}에 ${num(top.n)}건(${Math.round(top.n / st.total * 100)}%)이 모여 있습니다.` : ''}`, go: {mode: 'library', tab: 'bill'}});
  }
  const nt = policyNotices(o.notices, o.mnotices, t8);
  if (nt && nt.rows.length) {
    const {rows, soon, name, split, goes} = nt;
    out.push({id: 'notice', g: 'law', tone: soon.length ? 'hot' : '', v: {n: rows.length, soon: soon.length, d: policyDday(rows[0].due, t8), name, split}, goes, text: `의견을 받고 있는 ${name}가 ${num(rows.length)}건${split ? `(${split})` : ''}입니다.${soon.length ? ` 7일 안에 마감되는 것이 ${soon.length}건이고 가장 빠른 것은 ${policyDdayText(policyDday(rows[0].due, t8))}입니다.` : ` 가장 빠른 마감은 ${policyDdayText(policyDday(rows[0].due, t8))}입니다.`}`, go: goes[0]});
  }
  if (Array.isArray(o.petitions) && o.petitions.length) {
    const last = o.petitions.map(r => r.date || '').sort().pop();
    out.push({id: 'petition', g: 'law', tone: '', text: `국회에 계류 중인 청원이 ${num(o.petitions.length)}건입니다${last ? `(가장 최근 ${policyDateText(last)})` : ''}.`, go: {mode: 'library', tab: 'petition'}});
  }
  if (Array.isArray(o.gov) && o.gov.length) {
    const w = policyWeekly(o.gov, t8, 4), recent = w[3].n + w[2].n, before = w[1].n + w[0].n, sh = policyGovShift(recent, before);
    out.push({id: 'gov', g: 'support', tone: '', v: {recent, before, name: o.govNews ? '정책뉴스' : '정부 발표'}, text: `최근 4주 ${o.govNews ? '정책뉴스' : '정부 발표'}(정책브리핑) ${num(recent + before)}건은 최근 2주 ${num(recent)}건, 그 앞 2주 ${num(before)}건입니다.${sh ? ` 뚜렷하게 ${sh > 0 ? '늘었습니다' : '줄었습니다'}(기준: 4주 10건 이상이고 1.5배 이상 차이).` : ''}`, go: {mode: 'library', tab: 'gov'}});
  }
  if (Array.isArray(o.benefits) && o.benefits.length) {
    const rows = policyFeedSort('benefit', o.benefits, t8), by = [0, 1, 2].map(k => rows.filter(r => r.rank === k).length);
    if (rows.length) out.push({id: 'benefit', g: 'support', tone: '', v: {n: rows.length, city: by[0]}, text: `관련 지원 서비스가 ${num(rows.length)}건(부천시 ${by[0]}건, 경기도 ${by[1]}건, 중앙부처 ${by[2]}건)입니다. 신청 기간이 지난 것은 뺐습니다.`, go: {mode: 'library', tab: 'benefit'}});
  }
  const pc = o.popChange;
  if (pc && Number.isFinite(pc.b)) out.push({id: 'pop', g: 'local', tone: pc.diff < 0 ? 'down' : '', v: {from: pc.from, diff: pc.diff, pct: pc.pct, b: pc.b, rel: !!o.popRelevant, age: o.ageLabel || '', region: o.regionLabel || '부천시'}, text: `${o.regionLabel || '부천시'} ${o.ageLabel ? o.ageLabel + ' 인구' : '인구'}는 ${num(pc.b)}명으로, ${polSince(pc.from)}${pc.diff ? `보다 ${num(Math.abs(pc.diff))}명${pc.pct !== null && pc.pct !== undefined ? `(${Math.abs(pc.pct).toFixed(1)}%)` : ''} ${pc.diff < 0 ? '줄었습니다' : '늘었습니다'}` : '과 같이 그대로입니다'}.`, go: {mode: 'local', at: 'pop'}});
  const f = o.facility;
  if (f && f.n) out.push({id: 'facility', g: 'local', tone: '', text: `부천시 청소년수련시설은 ${num(f.n)}곳이고 이 중 재단 운영이 ${num(f.ours)}곳입니다.${f.grade ? ` 재단 운영 시설의 안전 종합평가는 ${f.grade}(${f.yr}년)입니다.` : ''}`, go: {mode: 'local', at: 'found'}});
  if (o.cert && o.cert.n) out.push({id: 'cert', g: 'local', tone: '', text: `부천시 청소년 활동 인증프로그램은 ${num(o.cert.n)}개입니다${o.cert.last ? `(가장 최근 등록 ${policyDateText(o.cert.last)})` : ''}.`, go: {mode: 'library', tab: 'cert'}});
  return out;
}
// 한 줄 결론(v1.133): 가장 먼저 볼 것부터 최대 두 문장으로, 숫자를 넣어 말한다. 예전에는 입법 관심·마감·인구를 고정된 세 문장에 보통/늘고/줄고만 바꿔 넣어서 주제와 날이 달라도 같은 말이 나왔고,
// 숫자가 없어 '보통 수준'이 무슨 뜻인지 알 수 없었으며, 주제와 상관없는 인구가 늘 붙어 있었다. 이제:
//  1) 지금 할 일(7일 안 마감 입법예고)  2) 법률안 흐름(월평균끼리 비교·배수)  3) 정부 발표의 달라짐  4) 계류 비율이 높을 때  5) 주제와 관련 있을 때만 인구(1% 이상 변할 때)
// 문장 두 개를 채우지 못하면 '눈에 띄는 변화는 없습니다'와 가진 숫자를 말한다. 근거가 없으면 ''.
export function policyHeadParts(label, narr) {
  if (!narr || !narr.length) return [];
  const by = id => narr.find(x => x.id === id), num = n => Number(n).toLocaleString('ko-KR'), out = [], b = by('bill'), n = by('notice'), g = by('gov'), st = by('status'), pop = by('pop'), bv = (b && b.v) || {};
  if (n && n.v && n.v.soon) out.push({w: 9, tone: 'hot', go: n.go, goes: n.goes, text: `7일 안에 마감되는 ${n.v.name || '입법예고'}가 ${num(n.v.soon)}건입니다(가장 빠른 것 ${policyDdayText(n.v.d)}). 의견 제출 여부를 먼저 확인하세요`});
  if (b && b.v) {
    const avg = `최근 3개월 월평균 ${polF1(bv.avgRecent)}건으로 앞선 9개월(월 ${polF1(bv.avgBase)}건)`; // 3개월 합계와 월평균을 나란히 두면 늘어난 것으로 읽힌다
    if (bv.level === 'up') out.push({w: 8, tone: 'up', go: b.go, text: bv.avgBase > 0 ? `법률안이 ${avg}의 ${polF1(bv.ratio)}배로 늘었습니다` : `법률안이 앞선 9개월에는 없다가 최근 3개월에 ${num(bv.recent3)}건 나왔습니다`});
    else if (bv.level === 'down') out.push({w: 7, tone: 'down', go: b.go, text: `법률안이 ${avg}의 ${polF1(bv.ratio)}배로 줄었습니다`});
    else out.push({w: 3, tone: '', go: b.go, text: bv.recent3 || bv.avgBase ? `법률안은 ${avg}과 뚜렷한 차이가 없습니다` : '법률안은 지난달까지 1년 동안 나오지 않았습니다'});
  }
  if (g && g.v && policyGovShift(g.v.recent, g.v.before)) out.push({w: 6, tone: '', go: g.go, text: `${g.v.name === '정책뉴스' ? '정책뉴스가' : '정부 발표가'} 최근 2주 ${num(g.v.recent)}건으로 그 앞 2주(${num(g.v.before)}건)보다 ${g.v.recent > g.v.before ? '늘었습니다' : '줄었습니다'}`});
  if (st && st.v && st.v.total >= 5 && st.v.pct >= 70) out.push({w: 2, tone: '', go: {...st.go, st: '계류 중'}, text: `22대 법률안 ${num(st.v.total)}건 중 ${st.v.pct}%가 아직 계류 중이라 시행까지는 시간이 걸립니다`});
  if (pop && pop.v && pop.v.rel && pop.v.pct !== null && pop.v.pct !== undefined && Math.abs(pop.v.pct) >= 1) out.push({w: 4, tone: pop.v.diff < 0 ? 'down' : 'up', go: pop.go, text: `${pop.v.region || '부천시'} ${pop.v.age ? pop.v.age + ' 인구' : '인구'}는 ${polSince(pop.v.from)}보다 ${Math.abs(pop.v.pct).toFixed(1)}% ${pop.v.diff < 0 ? '줄었습니다' : '늘었습니다'}`});
  if (!out.length && !b) return [{w: 0, tone: '', calm: true, go: null, text: '법률안 자료가 없어 늘고 줄었는지는 아직 말할 수 없습니다'}]; // 받지 못한 것을 '변화 없음'이라고 하지 않는다
  if (!out.length) { const facts = []; if (b && b.v && b.v.total !== undefined) facts.push(`법률안 ${num(b.v.total)}건`); if (n && n.v) facts.push(`의견 받는 ${n.v.name || '입법예고'} ${num(n.v.n)}건`); return [{w: 0, tone: '', calm: true, go: null, text: `눈에 띄는 변화는 없습니다${facts.length ? ' (' + facts.join(', ') + ')' : ''}`}]; }
  return out.sort((x, y) => y.w - x.w).slice(0, 2);
}
// 근거 바구니: 보고서에 쓸 자료를 담아 둔다(이 PC에만 저장). 같은 제목·날짜는 한 번만, 최대 POLICY_BASKET_MAX개, 주소는 https 만.
export const POLICY_BASKET_MAX = 40;
const polBasketUrl = u => { try { const x = new URL(String(u || '')); return x.protocol === 'https:' ? x.href : ''; } catch { return ''; } };
// v1.140 근거 바구니 → 근거 노트: 자료마다 '보고서의 어느 자리에 쓸지(g)'와 '이 자료로 말하려는 것(m, 한 줄)'을 붙인다. 제목만 모아 두면 쓸 수 없다는 지적(사용자 2026-12-11)에서.
//  g 가 비어 있으면 자료 종류(k)로 자리를 정한다: 법령·자치법규·행정규칙·법령해석 → 법적 근거, 법률안·입법예고·청원·연구보고서·정부 발표 → 동향, 지원 서비스 → 지원·사업, 인증프로그램·시설 → 현장·사례, 통계 → 현황.
export const POLICY_BASKET_SECTIONS = [['law', '법적 근거·제도'], ['trend', '입법·정책 동향'], ['stat', '현황·통계'], ['field', '현장·사례'], ['support', '지원·사업 연계']];
// 같은 자료라도 담는 곳마다 종류 이름이 조금씩 다르다('법령'·'현행 법령', '자치법규'·'부천시 자치법규', '인증프로그램'·'인증 프로그램'). 띄어쓰기를 빼고 낱말로 가른다.
const POL_BK_AUTO = [[/법령|자치법규|행정규칙/, 'law'], [/지원서비스|온통청년|청년정책|공모|부천시공고/, 'support'], [/인증프로그램|수련시설|청소년시설/, 'field'], [/통계|실태조사/, 'stat']];
export const policyBasketSection = kind => { const k = String(kind || '').replace(/\s+/g, ''), hit = POL_BK_AUTO.find(([re]) => re.test(k)); return hit ? hit[1] : 'trend'; };
// 근거에 적는 날짜. 입법예고의 날짜는 자료가 나온 날이 아니라 의견 제출 마감일이라 그렇게 적는다. '지난 공모'(지난 자료에서 담은 것)의 날짜는 접수 마감일이다.
export const policyBasketDate = x => (x && x.d ? (/입법예고/.test(x.k) ? '의견 제출 ~' : x.k === POL_PAST_KIND.grant ? '접수 ~' : '') + policyDateText(x.d) : '');
const polBkSecOk = g => POLICY_BASKET_SECTIONS.some(x => x[0] === g);
export function policyBasketClean(raw) {
  return (Array.isArray(raw) ? raw : []).map(x => {
    if (!x || typeof x !== 'object') return null;
    const k = String(x.k || '').slice(0, 12);
    return {t: String(x.t || '').replace(/\s+/g, ' ').trim().slice(0, 160), s: String(x.s || '').trim().slice(0, 60), d: polDate8(x.d), u: polBasketUrl(x.u), k, x: String(x.x || '').replace(/\s+/g, ' ').trim().slice(0, 100), m: String(x.m || '').replace(/\s+/g, ' ').trim().slice(0, 140), g: polBkSecOk(x.g) ? x.g : policyBasketSection(k)};
  }).filter(x => x && x.t).slice(0, POLICY_BASKET_MAX);
}
export function policyBasketAdd(list, item) {
  const cur = policyBasketClean(list), it = policyBasketClean([item])[0];
  if (!it) return {list: cur, added: false, why: 'bad'};
  if (cur.some(x => x.t === it.t && x.d === it.d)) return {list: cur, added: false, why: 'dup'};
  if (cur.length >= POLICY_BASKET_MAX) return {list: cur, added: false, why: 'full'};
  return {list: [...cur, it], added: true, why: ''};
}
export const policyBasketRemove = (list, i) => policyBasketClean(list).filter((x, k) => k !== i);
// 메모(m)·자리(g)만 바꾼다. 모르는 자리는 무시한다.
export function policyBasketSet(list, i, patch) {
  const cur = policyBasketClean(list);
  if (!cur[i] || !patch) return cur;
  return cur.map((x, k) => (k === i ? {...x, ...(typeof patch.m === 'string' ? {m: patch.m} : {}), ...(polBkSecOk(patch.g) ? {g: patch.g} : {})} : x)).map(x => policyBasketClean([x])[0]);
}
const polBkLine = (x, n) => `[${n}] ${x.t}${x.s || x.d ? ` (${[x.s, policyBasketDate(x)].filter(Boolean).join(', ')})` : ''}${x.x ? ' · ' + x.x : ''}${x.u ? ' ' + x.u : ''}`;
export function policyBasketText(list, at) {
  const cur = policyBasketClean(list);
  if (!cur.length) return '';
  const mark = n => (n <= 20 ? String.fromCharCode(0x2460 + n - 1) : `${n}.`);
  return `[참고 자료]\n${cur.map((x, i) => `${mark(i + 1)} ${x.t}${x.s || x.d ? ` (${[x.s, policyBasketDate(x)].filter(Boolean).join(', ')})` : ''}${x.x ? ' · ' + x.x : ''}${x.u ? ' ' + x.u : ''}`).join('\n')}${at ? `\n(조회 ${at})` : ''}`;
}
// 보고서 초안(개조식). 받은 숫자로 만든 해석 문장(narr)과 담아 둔 근거(basket, 자리·메모 포함), 직접 쓴 시사점(insight)을 한 문서로 묶는다.
//  □ 자리 제목 / ○ 문장 [근거 번호] … / 참고 자료 [번호] 제목 (출처, 날짜) · 보충 주소. 복사해서 한글 문서에 붙인다.
//  해석 문장의 묶음(g)은 law → 입법·정책 동향, local → 현황·통계, support → 지원·사업 연계 로 간다. 근거의 번호는 자리 차례로 매긴다.
//  반환 {text, secs:[{id,title,lines:[{text,n}]}], refs:[근거], noMemo(메모 없는 근거 수), noInsight(시사점이 비었는지), n(근거 수), legalNote(법적 근거 자동 문장 안내)}
//  legal: policyLegalBasis 에 넘길 받은 법령·조례. 없으면 자동 문장을 만들지 않는다.
export function policyBriefDraft(o) {
  const label = String((o && o.label) || ''), at = o && o.at ? String(o.at) : '', basket = policyBasketClean(o && o.basket), narr = (o && o.narr) || [], insight = String((o && o.insight) || '').replace(/\r/g, '').split('\n').map(x => x.trim()).filter(Boolean);
  const role = o && o.role ? policyRole(o.role) : null, mg = (o && Array.isArray(o.mgmt) ? o.mgmt : []).map(x => String(x || '').trim()).filter(Boolean);
  const NG = {law: 'trend', support: 'support', local: 'stat'}, secs = POLICY_BASKET_SECTIONS.map(([id, title]) => ({id, title, lines: []}));
  if (mg.length) secs.unshift({id: 'mgmt', title: '경영 비교(공시)', lines: mg.map(text => ({text, n: 0}))});
  if (role) secs.sort((a, b) => (role.order.indexOf(a.id) + 1 || 99) - (role.order.indexOf(b.id) + 1 || 99)); // 관점마다 앞세우는 절이 다르다(안정 정렬)
  const by = Object.fromEntries(secs.map(x => [x.id, x]));
  for (const n of narr) { const sec = by[NG[n.g]]; if (sec && n.text) sec.lines.push({text: String(n.text), n: 0}); }
  const refs = [];
  for (const sec of secs) for (const x of basket) if (x.g === sec.id) { refs.push(x); sec.lines.push({text: x.m || x.t, n: refs.length}); }
  const lg = o && o.legal ? policyLegalBasis({...o.legal, basket}) : null; // 자동 문장은 담은 근거(번호 있음) 뒤에 둔다
  if (lg) for (const text of lg.lines) by.law.lines.push({text, n: 0});
  const out = [`[정책 동향 · ${label}${role ? ' · ' + role.name + ' 관점' : ''}]${at ? ` ${at} 조회 기준` : ''}`];
  for (const sec of secs) if (sec.lines.length) { out.push(`□ ${sec.title}`); for (const l of sec.lines) out.push(`  ○ ${l.text}${l.n ? ` [${l.n}]` : ''}`); }
  out.push('□ 시사점·제안');
  if (insight.length) for (const l of insight) out.push(`  ○ ${l}`); else out.push('  ○ (직접 작성)');
  if (refs.length) { out.push('참고 자료'); refs.forEach((x, i) => out.push(polBkLine(x, i + 1))); }
  return {text: out.join('\n'), secs: secs.filter(x => x.lines.length), refs, noMemo: refs.filter(x => !x.m).length, noInsight: !insight.length, n: refs.length, legalNote: lg ? lg.note : ''};
}
// 초안 '법적 근거·제도' 절의 자동 문장. 이미 받은 현행 법령(laws)·부천시 자치법규(ordins)에서 이름만 보고 고른다(조문 내용·판단은 쓰지 않는다). 받지 못한 자료는 null 로 넘긴다.
//  법률 최대 4개(시행령·시행규칙 제외): 기본법 → 이름이 주제 낱말로 시작 → 든 낱말이 많은 것 → 짧은 이름 → 최근 공포. 조례 최대 3개: 우리 재단 설립·운영 조례가 맨 앞, 나머지는 같은 규칙('부천시'는 떼고 본다).
//  공공·경영 주제에서는 정부출연연구기관·과학기술 법을 뺀다(지방 출연기관과 무관). 담은 근거와 이름이 같으면 뺀다(띄어쓰기·가운뎃점 차이는 무시).
//  반환 {lines:[문장], note(화면 안내)}
const polNmKey = s => String(s || '').replace(/[\s·ㆍ・･‧∙•]/g, '');
// 낱말이 다른 말 속에 우연히 걸린 이름을 가른다. 앞 글자만으로는 '실권리자'(아님)와 '북한인권·물환경'(맞음)을 나눌 수 없어, 걸리는 말만 낱말마다 적어 두고 그 말을 지운 뒤 찾는다.
//  권리: 부동산 '실권리자'명의. 환경: 자연환경이 아니라 여건을 뜻하는 말(통상환경·수련환경 등). '순환경제'는 우연히 걸리지만 내용이 환경 법률이라 남긴다.
const POL_NOT = {권리: /실권리자/g, 환경: /(통상|수련|안전|사회|교육|주거)환경/g};
const polNmHas = (key, w) => (POL_NOT[w] ? key.replace(POL_NOT[w], '|') : key).includes(w);
export function policyLegalBasis(o) {
  const {topic, laws, ordins, t8, capped, busy, noKey} = o || {}, bk = policyBasketClean(o && o.basket), mine = new Set(bk.map(x => polNmKey(x.t)));
  const words = ((topic && topic.words) || []).flatMap(w => (topic.custom ? w.split(' ') : w)).map(polNmKey).filter(Boolean), gov = r => topic && topic.id === 'mgmt' && /정부출연|과학기술/.test(polNmKey(r.name));
  const pick = (rows, max) => {
    const seen = new Set(), all = rows.map(r => {
      const key = polNmKey(r.name), k = key.replace(/^부천시/, '');
      return {r, key, s: [/여성청소년재단.*(설립|운영)/.test(k) ? 0 : 1, /기본법$/.test(k) ? 0 : 1, words.some(w => k.startsWith(w)) ? 0 : 1, -words.filter(w => polNmHas(k, w)).length, k.length, -(Number(r.date) || 0)]};
    }).sort((a, b) => { const i = a.s.findIndex((v, j) => v !== b.s[j]); return i < 0 ? 0 : a.s[i] - b.s[i]; }).filter(x => x.key && !seen.has(x.key) && seen.add(x.key));
    const top = all.filter(x => !mine.has(x.key)).slice(0, max);
    return {n: all.length, k: top.length, t: top.map(({r}) => `「${String(r.name).replace(/\s+/g, ' ').trim()}」${policyRecentCount([r], t8, 365) ? `(${policyDateText(r.date)} ${r.change || '공포'})` : ''}`).join(', ')};
  };
  const say = (x, what, unit) => (!x.k ? '' : x.n > x.k ? `${x.t} 등 ${what} ${x.n}${unit}` : `${what}: ${x.t}`);
  const act = (laws || []).filter(r => r.type === '법률' && words.some(w => polNmHas(polNmKey(r.name), w)));
  const lines = [say(pick(act.filter(r => !gov(r)), 4), '이름에 주제 낱말이 든 현행 법률', capped ? '개 이상' : '개'), say(pick((ordins || []).filter(r => r.type === '조례' && !/규칙$/.test(polNmKey(r.name))), 3), '주제 낱말로 찾은 부천시 조례', '건')].filter(Boolean);
  const miss = [laws ? '' : '법령', ordins ? '' : '부천시 조례'].filter(Boolean).join('·'), some = lines.length || bk.some(x => x.g === 'law');
  const note = [lines.length ? `법적 근거의 법령·조례는 이름으로 골랐으니 조문은 직접 확인해 주세요.${act.some(gov) ? ' 정부출연연구기관 법은 뺐습니다.' : ''}` : '',
    miss ? `${!busy && noKey ? '공공데이터가 연결되지 않아 ' : ''}${miss} 자료를 ${busy ? '받는 중이라' : '받지 못해'} ${some ? '그 부분은 빠져' : '법적 근거는 비어'} 있습니다.` : some ? '' : '이름에 주제 낱말이 든 법률·조례가 없어 법적 근거는 비어 있습니다.'].filter(Boolean).join(' ');
  return {lines, note};
}
// 인증프로그램처럼 공공데이터에 상세 주소가 없는 자료를 확인할 수 있게, 이름과 기관으로 검색하는 바로가기(네이버 검색, 키 없이 열림).
export function policySearchUrl(...words) {
  const q = words.map(w => String(w || '').replace(/[<>"'`&]/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean).join(' ').slice(0, 120);
  return q ? 'https://search.naver.com/search.naver?query=' + encodeURIComponent(q) : '';
}

// ---------- v1.119 시설 링크: 홈페이지·지도·전화 ----------
// 공공데이터의 홈페이지 칸은 손으로 적은 글이라 'www.x.kr', 'http//:x.kr', '정보없음' 같은 값이 섞여 있다. 쓸 수 있는 http(s) 주소만 남기고, 머리가 없으면 http:// 를 붙인다(기관 누리집 중 https 가 없는 곳이 많다).
export function policySafeUrl(raw) {
  const s = String(raw == null ? '' : raw).trim();
  if (!s || s.length > 200 || /\s/.test(s)) return '';
  const m = s.match(/^(https?)?[:/]*(.+)$/i);
  if (!m) return '';
  try {
    const x = new URL((m[1] || 'http').toLowerCase() + '://' + m[2]);
    if (x.username || x.password || !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(x.hostname)) return '';
    return x.href;
  } catch { return ''; }
}
// 지도 링크(카카오맵, 키 없이 열림). 좌표가 우리나라 안이면 위치로, 아니면 주소 검색으로. 둘 다 없으면 ''.
export function policyMapUrl(name, lat, lon, addr) {
  const n = String(name || '').replace(/[,/\\?#]/g, ' ').trim();
  if (Number.isFinite(lat) && Number.isFinite(lon) && lat > 33 && lat < 39 && lon > 124 && lon < 132 && n) return 'https://map.kakao.com/link/map/' + encodeURIComponent(n) + ',' + lat + ',' + lon;
  const a = String(addr || '').replace(/[/\\?#]/g, ' ').trim();
  return a ? 'https://map.kakao.com/link/search/' + encodeURIComponent(a) : '';
}
// 전화번호 모양 다듬기: 0323263856 → 032-326-3856, 025503600 → 02-550-3600. 모르는 모양은 그대로.
export function policyTelText(raw) {
  const d = String(raw == null ? '' : raw).replace(/\D/g, '');
  const m = d.match(/^(02)(\d{3,4})(\d{4})$/) || d.match(/^(0\d{2})(\d{3,4})(\d{4})$/) || d.match(/^(1\d{3})(\d{4})$/);
  return m ? m.slice(1).join('-') : String(raw || '').trim();
}

// ---------- v1.120 부천시 인구: 월별·연도별 시계열과 표 ----------
// months = {YYYYMM: {total, youth, young}}. 기본 7개 달(policyPopLegal 행)과 더 받은 달(popx)을 합친다.
export function policyPopMonths(rows, extra) {
  const m = {};
  for (const [ym, v] of Object.entries(extra || {})) if (/^\d{6}$/.test(ym) && v && Number.isFinite(v.total)) m[ym] = {total: v.total, youth: v.youth, young: v.young};
  for (const r of rows || []) if (r && /^\d{6}$/.test(String(r.ym)) && Number.isFinite(r.total)) m[r.ym] = {total: r.total, youth: r.youth, young: r.young};
  return m;
}
// 더 받을 달 목록: 최근 maxMonths 개 달 + 해마다 마지막 달(연도별 보기용) 가운데 아직 없는 것. list = policyOdMonths 결과(오래된 달 먼저).
export function policyPopWanted(list, have, maxMonths = 24) {
  const all = (list || []).filter(x => x && /^\d{6}$/.test(x.ym)), want = new Set(all.slice(-maxMonths).map(x => x.ym)), lastOf = {};
  for (const x of all) lastOf[x.ym.slice(0, 4)] = x.ym;
  for (const ym of Object.values(lastOf)) want.add(ym);
  return all.filter(x => want.has(x.ym) && !(have && have[x.ym]));
}
// 시계열: unit 'm'(월별, 최근 maxMonths 개) | 'y'(연도별, 해마다 마지막 달). key 'youth'|'young'|'total'. 오래된 달 먼저.
export function policyPopSeries(months, unit, key, maxMonths = 24) {
  const k = ['youth', 'young', 'total', 'rng'].includes(key) ? key : 'total', yms = Object.keys(months || {}).sort();
  const pick = unit === 'y' ? Object.values(yms.reduce((o, ym) => { o[ym.slice(0, 4)] = ym; return o; }, {})).sort() : yms.slice(-maxMonths);
  return pick.map(ym => ({ym, label: unit === 'y' ? (ym.slice(4) === '12' ? `${ym.slice(0, 4)}년` : `${ym.slice(0, 4)}년(${+ym.slice(4)}월)`) : `${ym.slice(2, 4)}.${ym.slice(4)}`, v: months[ym][k], youth: months[ym].youth, young: months[ym].young, total: months[ym].total}));
}
const polPrevYear = ym => String(+ym.slice(0, 4) - 1) + ym.slice(4);
// 견주는 앞 점의 이름: 줄이 한 달(한 해)씩 이어질 때만 '전 달'('전년')이고, 건너뛴 달이 있으면 '앞 시점'.
export const policyPopStep = (rows, unit) => { const y = unit === 'y', at = r => +r.ym.slice(0, 4) * (y ? 1 : 12) + (y ? 0 : +r.ym.slice(4)); return (rows || []).some((r, i) => i && Math.abs(at(rows[i - 1]) - at(r)) !== 1) ? '앞 시점' : y ? '전년' : '전 달'; };
// 표: 최신 달이 맨 위. diff·pct 는 앞 점(이름은 policyPopStep) 대비, yoy 는 월별에서만 1년 전 같은 달 대비.
export function policyPopTable(points, unit, months, key) {
  const k = ['youth', 'young', 'total', 'rng'].includes(key) ? key : 'total', rows = (points || []).map((pt, i) => {
    const prev = i ? points[i - 1].v : null, y1 = unit === 'm' && months && months[polPrevYear(pt.ym)] ? months[polPrevYear(pt.ym)][k] : null;
    return {...pt, diff: prev === null ? null : pt.v - prev, pct: prev ? (pt.v - prev) / prev * 100 : null, yoy: y1 === null ? null : pt.v - y1, yoyPct: y1 ? (pt.v - y1) / y1 * 100 : null};
  });
  return rows.reverse();
}
// 그래프 위 요약: 최신 값, 기간 처음 대비, 최고·최저.
export function policyPopSummary(points) {
  if (!points || points.length < 2) return null;
  const first = points[0], last = points[points.length - 1], hi = points.reduce((a, b) => (b.v > a.v ? b : a)), lo = points.reduce((a, b) => (b.v < a.v ? b : a));
  return {last, first, diff: last.v - first.v, pct: first.v ? (last.v - first.v) / first.v * 100 : null, hi, lo};
}
// 표를 엑셀·보고서에 붙여 넣을 탭 구분 글.
export function policyPopTsv(rows, unit, ageLabel) {
  const f = x => (x === null || x === undefined ? '' : String(x)), st = policyPopStep(rows, unit), h = ['기간', ageLabel + ' 인구(명)', st + ' 대비 증감', st + ' 대비 증감률(%)'].concat(unit === 'm' ? ['전년 같은 달 대비 증감', '전년 같은 달 대비 증감률(%)'] : []);
  return [h].concat((rows || []).map(r => [r.label, r.v, f(r.diff), r.pct === null ? '' : r.pct.toFixed(2)].concat(unit === 'm' ? [f(r.yoy), r.yoyPct === null ? '' : r.yoyPct.toFixed(2)] : []))).map(l => l.join('\t')).join('\n');
}

// ---------- v1.133 지역 인구: 경기도 시·군, 연령 직접 지정, 행정동 표, 시·군 비교 ----------
// 행안부 주민등록 인구(행정동·1세 단위)는 전국 자료라 지역은 행정기관코드 앞자리·시군구명으로 가른다. 기본 지역은 부천시.
// 시·군 이름은 자료의 시군구명 첫 낱말('수원시 장안구' → '수원시')로 맞추므로 코드는 보이는 순서와 확인용이다.
export const POLICY_POP_AREAS = ['서부', '북부', '남부', '동부'];
const polPR = (code, name, area) => ({id: 'c' + code, label: name, code, name, area});
export const POLICY_POP_REGIONS = [
  polPR('4119', '부천시', '서부'), polPR('4139', '시흥시', '서부'), polPR('4121', '광명시', '서부'), polPR('4157', '김포시', '서부'), polPR('4127', '안산시', '서부'), polPR('4117', '안양시', '서부'), polPR('4141', '군포시', '서부'), polPR('4143', '의왕시', '서부'), polPR('4129', '과천시', '서부'),
  polPR('4128', '고양시', '북부'), polPR('4148', '파주시', '북부'), polPR('4115', '의정부시', '북부'), polPR('4163', '양주시', '북부'), polPR('4125', '동두천시', '북부'), polPR('4165', '포천시', '북부'), polPR('4180', '연천군', '북부'), polPR('4182', '가평군', '북부'), polPR('4136', '남양주시', '북부'), polPR('4131', '구리시', '북부'),
  polPR('4111', '수원시', '남부'), polPR('4113', '성남시', '남부'), polPR('4146', '용인시', '남부'), polPR('4159', '화성시', '남부'), polPR('4137', '오산시', '남부'), polPR('4122', '평택시', '남부'), polPR('4155', '안성시', '남부'),
  polPR('4145', '하남시', '동부'), polPR('4161', '광주시', '동부'), polPR('4150', '이천시', '동부'), polPR('4167', '여주시', '동부'), polPR('4183', '양평군', '동부'),
];
export const POLICY_POP_GG = {id: 'gg', label: '경기도 전체', code: '41', name: '경기도', area: ''};
export const POLICY_POP_DEFAULT = 'c4119';
export const policyPopRegion = id => (id === 'gg' ? POLICY_POP_GG : POLICY_POP_REGIONS.find(r => r.id === id) || null);
export const policyPopRegionNorm = id => (policyPopRegion(id) ? id : POLICY_POP_DEFAULT);
// 같은 권역의 다른 시·군(비교 후보로 한 번에 담기)
export const policyPopSameArea = id => { const r = policyPopRegion(id); return r && r.area ? POLICY_POP_REGIONS.filter(x => x.area === r.area && x.id !== id).map(x => x.id) : []; };
// 비교에 담은 시·군을 고른 모양으로: 알려진 시·군, 중복 없음, 지금 보는 지역 제외, 최대 max개.
export const policyPopCmpNorm = (list, cur, max = 4) => [...new Set((Array.isArray(list) ? list : []).filter(x => x !== cur && POLICY_POP_REGIONS.some(r => r.id === x)))].slice(0, max);
// 연령 범위: 0~110세, 앞이 뒤보다 크면 서로 바꾼다. 쓸 수 없으면 null.
export function policyPopRangeNorm(from, to) {
  if (from === null || to === null || from === undefined || to === undefined) return null;
  const a = Math.round(Number(from)), b = Math.round(Number(to));
  if (!Number.isFinite(a) || !Number.isFinite(b) || String(from).trim() === '' || String(to).trim() === '') return null;
  const lo = Math.max(0, Math.min(110, Math.min(a, b))), hi = Math.max(0, Math.min(110, Math.max(a, b)));
  return {from: lo, to: hi};
}
export const policyPopRangeLabel = (from, to) => (from === 0 && to >= 110 ? '전체' : from === POLICY_AGES.youth[0] && to === POLICY_AGES.youth[1] ? '청소년(9~24세)' : from === POLICY_AGES.young[0] && to === POLICY_AGES.young[1] ? '청년(19~34세)' : to >= 110 ? `${from}세 이상` : from === to ? `${from}세` : `${from}~${to}세`);
// 한 행(행정동)의 나이별 인구 111칸(0~109세, 110세 이상). 남녀 합. 열 이름은 policyAgeSum 과 같이 두 가지를 읽는다.
export function policyPopAges(row) {
  const out = [], g = k => (row && (row[k] !== undefined ? row[k] : row['만' + k]));
  for (let a = 0; a <= 109; a++) out.push((Number(g(a + '세남자')) || 0) + (Number(g(a + '세여자')) || 0));
  out.push((Number(g('110세이상 남자')) || Number(g('110세이상남자')) || Number(g('110세남자')) || 0) + (Number(g('110세이상 여자')) || Number(g('110세이상여자')) || Number(g('110세여자')) || 0));
  return out;
}
export const policyPopAgesPack = ages => (Array.isArray(ages) ? ages : []).map(n => (Number(n) || 0).toString(36)).join(',');
export const policyPopAgesUnpack = s => (typeof s === 'string' && s ? s.split(',').map(x => parseInt(x, 36) || 0) : []);
// 나이 합: from~to세(둘 다 포함, 110은 110세 이상).
export function policyPopRangeSum(ages, from, to) {
  let n = 0;
  for (let a = Math.max(0, from); a <= Math.min(110, to); a++) n += Number(ages && ages[a]) || 0;
  return n;
}
// 5살 묶음(0~4, 5~9, … 100세 이상) 인구: 그림과 연령 범위 고르기에 쓴다.
export function policyPopBands(ages, step = 5) {
  const out = [];
  for (let a = 0; a <= 100; a += step) { const to = a >= 100 ? 110 : a + step - 1; out.push({from: a, to, label: a >= 100 ? '100+' : String(a), n: policyPopRangeSum(ages, a, to)}); }
  return out;
}
// 행정동 행 → 한 지역 합계. 나이별 인구는 전체(ages)와 여성(fem) 두 줄로 쌓는다(남성 = 전체 − 여성). v1.138: 주제(대상)마다 알맞은 나이·성별 무리를 보기 위해 여성 칸을 더했다.
// 반환 {ym, cities: {시·군 이름: {code, total, youth, young, ages[111], fem[111], n, dl:[{n, t, a(묶음), f(묶음)}]}}}
// 시·군 이름은 시군구명 첫 낱말, 구가 있는 시('수원시 장안구')는 동 이름 앞에 구를 붙인다.
export function policyPopFem(row) {
  const out = [], g = k => (row && (row[k] !== undefined ? row[k] : row['만' + k]));
  for (let a = 0; a <= 109; a++) out.push(Number(g(a + '세여자')) || 0);
  out.push(Number(g('110세이상 여자')) || Number(g('110세이상여자')) || Number(g('110세여자')) || 0);
  return out;
}
const polIsGg = code => String(code || '').startsWith(POLICY_POP_GG.code);
// 예전 판이 저장한 자료에 섞인 경기도 밖 시·군(청주·충주·제천·보은·울주)을 뺀다. 뺄 것이 없으면 받은 그대로 돌려준다.
export function policyPopGTrim(g) {
  if (!g || !g.cities || typeof g.cities !== 'object') return g;
  const bad = Object.keys(g.cities).filter(n => !polIsGg(g.cities[n] && g.cities[n].code));
  if (!bad.length) return g;
  const drop = o => Object.fromEntries(Object.entries(o || {}).filter(([n]) => !bad.includes(n)));
  return {...g, cities: drop(g.cities), dongs: drop(g.dongs)};
}
export function policyPopCities(rows, withDongs = false) {
  const cities = {};
  let ym = '';
  for (const r of rows || []) {
    if (!r || !polIsGg(r['행정기관코드'])) continue; // 받은 쪽에 이웃한 다른 시·도 행이 섞여 온다
    // 시군구명 열이 없는 옛 달은 행정기관코드 앞 네 자리로 시·군을 찾는다(구 이름은 알 수 없다)
    const sg = String(r['시군구명'] || '').trim() || ((POLICY_POP_REGIONS.find(x => String(r['행정기관코드']).startsWith(x.code)) || {}).name || '');
    if (!sg) continue;
    const [name, ...gu] = sg.split(/\s+/), c = cities[name] || (cities[name] = {code: String(r['행정기관코드']).slice(0, 4), total: 0, youth: 0, young: 0, ages: new Array(111).fill(0), fem: new Array(111).fill(0), n: 0, dl: []});
    ym = ym || String(r['기준연월'] || '').replace(/\D/g, '').slice(0, 6);
    const ages = policyPopAges(r), fem = policyPopFem(r);
    c.total += Number(r['계']) || 0; c.n++;
    for (let i = 0; i <= 110; i++) { c.ages[i] += ages[i]; c.fem[i] += fem[i]; }
    if (withDongs) { const dn = String(r['읍면동명'] || '').trim(); if (dn) c.dl.push({n: (gu.length ? gu.join(' ') + ' ' : '') + dn, t: Number(r['계']) || 0, a: policyPopAgesPack(ages), f: policyPopAgesPack(fem)}); }
  }
  for (const c of Object.values(cities)) { c.youth = policyPopRangeSum(c.ages, ...POLICY_AGES.youth); c.young = policyPopRangeSum(c.ages, ...POLICY_AGES.young); }
  return {ym, cities};
}
// 달별 시·군 합계 모음(policyPopCities 결과 여러 달, 오래된 달 먼저) → 저장 모양
// {v:2, yms:[...], cities:{이름:{code, rows:[{ym,total,a,f}]}}, dongs:{이름:[{n,t,a,f}]}} (행정동은 마지막 달만)
export function policyPopGBuild(months) {
  const list = (months || []).filter(m => m && m.ym && m.cities), out = {v: 2, yms: list.map(m => m.ym), cities: {}, dongs: {}};
  for (const m of list) for (const [name, c] of Object.entries(m.cities)) {
    const o = out.cities[name] || (out.cities[name] = {code: c.code, rows: []});
    o.rows.push({ym: m.ym, total: c.total, a: policyPopAgesPack(c.ages), f: policyPopAgesPack(c.fem)});
  }
  const last = list[list.length - 1];
  if (last) for (const [name, c] of Object.entries(last.cities)) if (c.dl && c.dl.length) out.dongs[name] = c.dl;
  return out;
}
// 저장된 시·군 자료가 쓸 만한 모양인지(v:2 = 여성 칸 포함. 옛 저장본은 다시 받는다).
export const policyPopGOk = g => !!(g && g.v === 2 && Array.isArray(g.yms) && g.yms.length >= 2 && g.cities && typeof g.cities === 'object' && Object.keys(g.cities).length >= 5);
// ---------- v1.138 대상별 인구 무리 ----------
// 주제(대상)마다 알맞은 나이·성별로 인구를 본다. 예전에는 청소년·청년 주제만 해당 나이를 보고 나머지는 모두 '전체'라 대상이 달라도 같은 화면이었다.
// 무리 = {id, label, ranges:[[from,to]...](0~110, 110은 110세 이상), sex:'a'|'f'|'m'}. 기준은 법·통계 정의를 따르고, 주민등록 자료에 없는 것(장애 여부, 가구, 외국인)은 있는 것처럼 말하지 않는다.
const polGrp1 = (id, label, ranges, sex = 'a') => ({id, label, ranges, sex});
export const POLICY_POP_GROUPS = Object.fromEntries([
  polGrp1('total', '전체', [[0, 110]]),
  polGrp1('youth', '청소년(9~24세)', [[9, 24]]), polGrp1('young', '청년(19~34세)', [[19, 34]]),
  polGrp1('child', '아동(0~17세)', [[0, 17]]), polGrp1('infant', '영유아(0~5세)', [[0, 5]]),
  polGrp1('elem', '초등 연령(6~11세)', [[6, 11]]), polGrp1('midsch', '중학 연령(12~14세)', [[12, 14]]), polGrp1('highsch', '고교 연령(15~17세)', [[15, 17]]),
  polGrp1('school', '학령인구(6~21세)', [[6, 21]]), polGrp1('univ', '대학 연령(18~21세)', [[18, 21]]),
  polGrp1('y1529', '15~29세', [[15, 29]]), polGrp1('y1924', '19~24세', [[19, 24]]), polGrp1('y2529', '25~29세', [[25, 29]]), polGrp1('y3034', '30~34세', [[30, 34]]),
  polGrp1('work', '생산연령(15~64세)', [[15, 64]]), polGrp1('parent', '양육 세대(30~49세)', [[30, 49]]), polGrp1('mid50', '신중년(50~64세)', [[50, 64]]),
  polGrp1('senior', '65세 이상', [[65, 110]]), polGrp1('senior75', '75세 이상', [[75, 110]]), polGrp1('senior85', '85세 이상', [[85, 110]]),
  polGrp1('care', '돌봄 대상(0~5세·65세 이상)', [[0, 5], [65, 110]]),
  polGrp1('women', '여성', [[0, 110]], 'f'), polGrp1('wyouth', '여성 청소년·청년(9~34세)', [[9, 34]], 'f'), polGrp1('wfert', '가임기 여성(15~49세)', [[15, 49]], 'f'), polGrp1('wsenior', '여성 65세 이상', [[65, 110]], 'f'),
].map(g => [g.id, g]));
// 주제 id → {main: 기본으로 볼 무리, alts: 함께 고를 수 있는 무리, why: 왜 그 나이인지(근거), note: 이 자료로 알 수 없는 것}
const POL_POP_PROFILES = {
  youth: {main: 'youth', alts: ['elem', 'midsch', 'highsch', 'young'], why: '청소년기본법 제3조: 9세 이상 24세 이하'},
  young: {main: 'young', alts: ['y1924', 'y2529', 'y3034', 'youth'], why: '청년기본법 제3조: 19세 이상 34세 이하'},
  women: {main: 'women', alts: ['wyouth', 'wfert', 'wsenior'], why: '여성 인구(성별 칸)를 기본으로 봅니다. 가임기는 통계청 기준 15~49세'},
  child: {main: 'child', alts: ['infant', 'elem', 'midsch', 'highsch'], why: '아동복지법: 18세 미만. 보육 대상은 영유아(0~5세)'},
  family: {main: 'total', alts: ['child', 'parent', 'senior'], why: '가족 정책은 아동·양육 세대·고령 세대로 나눠 봅니다', note: '가구 수와 다문화(외국인) 인구는 이 자료에 없어 연령대로 대신 봅니다'},
  disab: {main: 'total', alts: ['senior', 'work', 'child'], why: '장애 인구는 연령대로 짐작할 수 없어 전체를 기본으로 합니다', note: '장애 여부는 주민등록 연령별 자료에 없습니다. 등록장애인 수는 보건복지부 통계를 따로 봐야 합니다'},
  senior: {main: 'senior', alts: ['senior75', 'senior85', 'mid50', 'wsenior'], why: '노인복지법·통계청 고령 인구 기준 65세 이상. 85세 이상은 돌봄 수요가 큽니다'},
  edu: {main: 'school', alts: ['elem', 'midsch', 'highsch', 'univ'], why: '통계청 학령인구: 6~21세(초·중·고·대학 연령)'},
  job: {main: 'work', alts: ['y1529', 'young', 'mid50'], why: '통계청 생산연령인구: 15~64세', note: '취업·창업 여부는 이 자료에 없어 일할 수 있는 나이의 인구만 봅니다'},
  care: {main: 'care', alts: ['infant', 'senior', 'senior75'], why: '돌봄이 필요한 영유아(0~5세)와 65세 이상을 합쳐 봅니다', note: '고립·은둔 여부는 인구 자료로 알 수 없어 대상 연령만 봅니다'},
  health: {main: 'total', alts: ['youth', 'young', 'senior'], why: '마음건강은 전 연령에 걸쳐 있어 전체를 기본으로 하고, 위기 연령대를 함께 봅니다'},
  safety: {main: 'total', alts: ['child', 'women', 'senior'], why: '폭력·학대 예방의 주된 대상인 아동·여성·고령자를 함께 봅니다'},
  culture: {main: 'total', alts: ['youth', 'young', 'senior'], why: '문화·여가는 전 연령에 걸쳐 있어 전체를 기본으로 합니다'},
  rights: {main: 'total', alts: ['child', 'youth', 'senior'], why: '인권·권리는 전 연령에 걸쳐 있어 전체를 기본으로 하고, 아동·청소년·고령자를 함께 봅니다'},
  housing: {main: 'total', alts: ['young', 'parent', 'senior'], why: '주거 수요가 큰 청년·양육 세대·고령자를 함께 봅니다', note: '주택·가구 수는 이 자료에 없습니다'},
  climate: {main: 'total', alts: ['child', 'youth', 'senior'], why: '폭염·한파에 취약한 아동·고령 인구를 함께 봅니다'},
  local: {main: 'total', alts: ['youth', 'young', 'senior'], why: '지역 전체 인구를 기본으로 합니다'},
  ai: {main: 'total', alts: ['young', 'work', 'senior'], why: '디지털 격차를 가늠하려고 청년·생산연령·고령 인구를 함께 봅니다', note: '디지털 이용 능력은 이 자료에 없어 연령대만 봅니다'},
};
// 주제에 맞는 무리 묶음: {main, groups:[main, ...alts, 전체], why, note}. 모르는 주제(직접 입력)는 전체가 기본.
export function policyPopProfile(topicId) {
  const p = POL_POP_PROFILES[topicId] || {main: 'total', alts: ['youth', 'young', 'senior'], why: '직접 입력한 주제는 전체 인구를 기본으로 합니다'}, ids = [...new Set([p.main, ...p.alts, 'total'])];
  return {main: POLICY_POP_GROUPS[p.main], groups: ids.map(id => POLICY_POP_GROUPS[id]), why: p.why, note: p.note || ''};
}
// 직접 지정 무리: range({from,to}) 한 구간과 성별('a'|'f'|'m').
export function policyPopCustomGroup(range, sex = 'a') {
  const r = range && Number.isFinite(range.from) && Number.isFinite(range.to) ? range : {from: 0, to: 110}, sx = sex === 'f' || sex === 'm' ? sex : 'a';
  return {id: 'rng', label: (sx === 'f' ? '여성 ' : sx === 'm' ? '남성 ' : '') + policyPopRangeLabel(r.from, r.to), ranges: [[r.from, r.to]], sex: sx};
}
// 무리 정규화: 무리 객체·{from,to} 구간·없음(전체)을 모두 받는다.
const polGrpNorm = x => (x && Array.isArray(x.ranges) ? x : x && Number.isFinite(x.from) ? {id: 'rng', label: '', ranges: [[x.from, x.to]], sex: 'a'} : POLICY_POP_GROUPS.total);
// 나이 합 한 줄(전체·여성)로 무리의 인구: 남성 = 전체 − 여성.
export function policyPopGroupSum(ages, fem, grp) {
  const g = polGrpNorm(grp);
  return g.ranges.reduce((s, [a, b]) => s + (g.sex === 'f' ? policyPopRangeSum(fem, a, b) : g.sex === 'm' ? policyPopRangeSum(ages, a, b) - policyPopRangeSum(fem, a, b) : policyPopRangeSum(ages, a, b)), 0);
}
export const policyPopGroupIsLegacy = grp => { const g = polGrpNorm(grp); return g.sex === 'a' && (g.id === 'youth' || g.id === 'young' || g.id === 'total'); };
// 한 지역(시·군 이름 또는 '경기도')의 달별 {ym: {total, youth, young, rng, ages, fem}}. rng 는 무리(grp)의 인구. 경기도는 모든 시·군의 합.
export function policyPopGMonths(g, name, grp) {
  if (!policyPopGOk(g)) return {};
  const gp = polGrpNorm(grp), out = {};
  const add = (ym, total, ages, fem) => {
    const o = out[ym] || (out[ym] = {total: 0, youth: 0, young: 0, rng: 0, ages: new Array(111).fill(0), fem: new Array(111).fill(0)});
    o.total += total; for (let i = 0; i <= 110; i++) { o.ages[i] += ages[i] || 0; o.fem[i] += fem[i] || 0; }
  };
  const names = name === '경기도' ? Object.keys(g.cities) : [name];
  for (const nm of names) for (const r of (g.cities[nm] || {rows: []}).rows) add(r.ym, r.total, policyPopAgesUnpack(r.a), policyPopAgesUnpack(r.f));
  for (const o of Object.values(out)) { o.youth = policyPopRangeSum(o.ages, ...POLICY_AGES.youth); o.young = policyPopRangeSum(o.ages, ...POLICY_AGES.young); o.rng = policyPopGroupSum(o.ages, o.fem, gp); }
  return out;
}
// 가장 최근 달의 나이별 111칸(지역 합계). sex 'f' 여성, 'm' 남성, 그 밖은 전체.
export function policyPopGAges(g, name, sex = 'a') {
  const m = policyPopGMonths(g, name, null), yms = Object.keys(m).sort();
  if (!yms.length) return [];
  const o = m[yms[yms.length - 1]];
  return sex === 'f' ? o.fem : sex === 'm' ? o.ages.map((n, i) => n - o.fem[i]) : o.ages;
}
// 행정동 표: 무리의 인구와 전체, 비중·비율. sort 'n'(인구) | 'r'(그 동 안 비율) | 'name'. 반환 {rows:[{n, v, t, share(지역 안 비중%), ratio(그 동 인구 중 무리 %)}], sum}
export function policyPopDongTable(dl, grp, sort = 'n') {
  const gp = polGrpNorm(grp), rows = (dl || []).map(d => ({n: d.n, v: policyPopGroupSum(policyPopAgesUnpack(d.a), policyPopAgesUnpack(d.f), gp), t: d.t})), sum = rows.reduce((a, r) => a + r.v, 0);
  for (const r of rows) { r.share = sum ? r.v / sum * 100 : 0; r.ratio = r.t ? r.v / r.t * 100 : 0; }
  rows.sort(sort === 'name' ? (a, b) => a.n.localeCompare(b.n, 'ko') : sort === 'r' ? (a, b) => b.ratio - a.ratio || b.v - a.v : (a, b) => b.v - a.v || a.n.localeCompare(b.n, 'ko'));
  return {rows, sum};
}
// 시·군 표(경기도 전체 보기): 모든 시·군의 무리 인구, 1년(맨 처음 시점) 대비, 그 시·군 안 비율.
export function policyPopCityTable(g, grp, sort = 'n') {
  if (!policyPopGOk(g)) return [];
  const rows = Object.keys(g.cities).map(nm => {
    const m = policyPopGMonths(g, nm, grp), yms = Object.keys(m).sort(), a = m[yms[0]], b = m[yms[yms.length - 1]];
    return {name: nm, v: b.rng, t: b.total, ratio: b.total ? b.rng / b.total * 100 : 0, diff: b.rng - a.rng, pct: a.rng ? (b.rng - a.rng) / a.rng * 100 : null, from: yms[0], to: yms[yms.length - 1]};
  });
  rows.sort(sort === 'pct' ? (x, y) => (y.pct ?? -1e9) - (x.pct ?? -1e9) : sort === 'name' ? (x, y) => x.name.localeCompare(y.name, 'ko') : sort === 'r' ? (x, y) => y.ratio - x.ratio : (x, y) => y.v - x.v);
  return rows;
}
// 시·군 비교: items=[{id,label,pts:[{ym,v}]}]. 모두에 있는 달만 쓰고 첫 시점을 100으로 맞춘 지수와 변화를 준다. 증감률 큰 순.
export function policyPopCompare(items) {
  const list = (items || []).filter(x => x && Array.isArray(x.pts) && x.pts.length >= 2);
  if (list.length < 1) return null;
  const common = list.map(x => new Set(x.pts.map(p => p.ym))).reduce((a, s) => new Set([...a].filter(y => s.has(y))));
  const yms = [...common].sort();
  if (yms.length < 2) return null;
  const lines = list.map(x => {
    const by = Object.fromEntries(x.pts.map(p => [p.ym, p.v])), first = by[yms[0]], last = by[yms[yms.length - 1]];
    return {id: x.id, label: x.label, vals: yms.map(y => by[y]), idx: yms.map(y => (first ? by[y] / first * 100 : 100)), first, last, diff: last - first, pct: first ? (last - first) / first * 100 : null};
  });
  const ranked = lines.slice().sort((a, b) => (b.pct ?? -1e9) - (a.pct ?? -1e9)).map((l, i) => ({...l, rank: i + 1}));
  return {yms, lines, ranked};
}

// ---------- v1.121 한눈에: 자료 현황판과 모아보기 ----------
const polLatest = rows => (rows || []).reduce((m, r) => (r && r.date && r.date > m ? r.date : m), '');
const polNewest = (rows, n, url, sub) => (rows || []).filter(r => r && r.name).slice().sort((a, b) => (b.date || '').localeCompare(a.date || '') || a.name.localeCompare(b.name)).slice(0, n).map(r => ({name: String(r.name), date: r.date || '', when: policyDateText(r.date), url: (url ? url(r) : r.url) || '', sub: String((sub ? sub(r) : r.sub) || '')}));
// 현황판: 자료 종류를 중요한 순서(지금 확인 → 국회 → 법령·제도 → 지원·정부 → 현장 → 조사·통계)로 한 표에 늘어놓는다.
// o = {t8, youth, bills:{full,total,rows}|null, law, ordin, rule, expc, notice, petition, report, gov, benefit, facility(시설 보기 줄)|null, cert(부천 인증 줄)|null, statN, miss:{종류id: '연결 필요'|'받는 중'|'조회 못 함'}}
// 받지 못한 종류는 n:null 과 state 로 보이고 0건이라고 말하지 않는다. 줄 {id(=자료 탭), label, n, latest, gist, tone, top:[{name, when, url, sub}], state}.
export function policyBoard(o) {
  const t8 = polDate8(o && o.t8);
  if (!t8) return [];
  const num = n => Number(n).toLocaleString('ko-KR'), miss = (o && o.miss) || {};
  const R1 = (id, label, rows, f) => (Array.isArray(rows) ? {id, label, n: rows.length, latest: polLatest(rows), tone: '', state: '', ...f(rows)} : {id, label, n: null, latest: '', gist: '', tone: '', top: [], state: miss[id] || '받는 중'});
  const g = [];
  const due = (id, label, none) => R1(id, label, Array.isArray(o[id]) ? policyFeedSort(id, o[id], t8) : null, rows => { const ds = rows.filter(r => r.due && r.by !== 'post').map(r => policyDday(r.due, t8)), soon = ds.filter(d => d <= 7).length, first = policyDdayText(Math.min(...ds)), hit = rows.filter(r => r.tag).length; return {latest: '', tone: soon ? 'hot' : '', gist: rows.length ? (id === 'grant' ? `주제 관련 ${hit}건 · ` : '') + (soon ? `7일 안 마감 ${soon}건 · 가장 빠른 ${first}` : ds.length ? `가장 빠른 마감 ${first}` : '마감일 표시 없음') : none, top: rows.slice(0, 3).map(r => ({name: r.name, date: r.date || (id === 'grant' ? '' : r.due) || '', when: policyDdayText(policyGrantDday(r, t8)), url: r.url || '', sub: r.sub || ''}))}; });
  g.push({id: 'now', label: '지금 확인', rows: [due('notice', '국회 입법예고(의견 제출 중)', '의견을 받는 입법예고가 없습니다'), due('mnotice', '부처 입법예고(의견 제출 중)', '의견을 받는 부처 입법예고가 없습니다')]});
  const b = o.bills, full = b && b.full;
  g.push({id: 'law', label: '국회', rows: [
    R1('bill', '법률안(22대)', b && Array.isArray(b.rows) ? b.rows : null, rows => { const st = full ? policyBillStats(rows) : null, pend = st ? (st.status.find(x => x.label === '계류 중') || {n: 0}).n : 0; return {n: full ? rows.length : Number(b.total) || rows.length, latest: full ? polLatest(rows) : '', gist: full ? `최근 3개월 ${num(policyTopicTrend(rows, t8.slice(0, 6)).recent3)}건(이번 달 제외) · 계류 중 ${st && st.total ? Math.round(pend / st.total * 100) : 0}%` : '키 없이 받은 건수(최근 5건만 보임)', top: polNewest(rows, 3, r => policyBillUrl(r.id), r => [r.committee, r.result].filter(Boolean).join(' · '))}; }),
    R1('petition', '청원(계류)', o.petition, rows => ({gist: rows.length ? `가장 최근 ${policyDateText(polLatest(rows))}` : '계류 중인 청원이 없습니다', top: polNewest(rows, 3)})),
    R1('report', '국회입법조사처 보고서', o.report, rows => ({gist: '이슈와 논점', top: polNewest(rows, 3)})),
  ]});
  g.push({id: 'rules', label: '법령·제도', rows: [
    R1('law', '현행 법령', o.law, rows => ({gist: `최근 1년 제·개정 ${num(policyRecentCount(rows, t8, 365))}개`, top: polNewest(rows, 3, r => policyLawUrl('law', r.name), r => [r.type, r.change, r.org].filter(Boolean).join(' · '))})),
    R1('ordin', '부천시 자치법규', o.ordin, rows => ({gist: `최근 1년 제·개정 ${num(policyRecentCount(rows, t8, 365))}건`, top: polNewest(rows, 3, r => policyLawUrl('ordin', r.name), r => [r.type, r.change].filter(Boolean).join(' · '))})),
    R1('council', '부천시의회 의안', o.council, rows => { const n = rows.filter(r => r.tag).length; return {gist: n ? `재단 관련 ${n}건 · 그 밖의 주제 관련 ${rows.length - n}건` : rows.length ? `주제 관련 ${rows.length}건` : '제목으로 찾은 의안이 없습니다', top: rows.slice(0, 3).map(r => ({name: r.name, date: r.date, when: policyDateText(r.date), url: r.url, sub: (r.tag ? '재단 관련 · ' : '') + r.sub}))}; }),
    R1('rule', '행정규칙(고시·훈령·예규)', o.rule, rows => ({gist: `최근 1년 발령 ${num(policyRecentCount(rows, t8, 365))}건`, top: polNewest(rows, 3)})),
    R1('expc', '법령해석례', o.expc, rows => ({gist: `최근 1년 회신 ${num(policyRecentCount(rows, t8, 365))}건`, top: polNewest(rows, 3)})),
  ]});
  const bn = Array.isArray(o.benefit) ? policyFeedSort('benefit', o.benefit, t8) : null, gv = Array.isArray(o.gov) ? o.gov : null;
  g.push({id: 'support', label: '지원·정부', rows: [
    R1('gov', '정부 발표(30일)', gv, rows => { const w = policyWeekly(rows, t8, 4), a = w[3].n + w[2].n, c = w[1].n + w[0].n; return {gist: o.govCapped ? '발표가 많아 최근 것부터 일부' : `최근 2주 ${a}건(그 앞 2주 ${c}건)`, top: polNewest(rows, 3, null, r => r.sub)}; }),
    R1('benefit', '지원 서비스(시민 신청)', bn, rows => ({latest: '', gist: `부천시 ${rows.filter(r => r.rank === 0).length} · 경기도 ${rows.filter(r => r.rank === 1).length} · 중앙 ${rows.filter(r => r.rank === 2).length}`, top: rows.slice(0, 3).map(r => ({name: r.name, date: '', when: '', url: r.url || '', sub: r.sub || ''}))})),
    due('grant', '공모사업(기관·단체 신청)', '신청할 수 있는 공모가 없습니다'),
    R1('city', '부천시 공고', o.city, rows => ({gist: rows.length ? Object.entries(POLICY_CITY_KIND).map(([k, n]) => [n, rows.filter(r => r.kind === k).length]).filter(x => x[1]).map(([n, c]) => n + ' ' + c).join(' · ') : '제목·담당부서로 찾은 공고가 없습니다', top: polNewest(rows, 3)})),
  ]});
  if (o.youth) g.push({id: 'field', label: '현장(부천시)', rows: [
    R1('facility', '청소년수련시설', Array.isArray(o.facility) ? o.facility : null, rows => { const ours = rows.filter(r => r.ours), gs = [...new Set(ours.map(r => r.act && r.act.grade).filter(Boolean))]; return {latest: '', gist: `재단 운영 ${ours.length}곳${gs.length === 1 && ours.every(r => r.act && r.act.grade) ? ' · 안전 종합평가 모두 ' + gs[0] : ''}`, top: rows.slice(0, 3).map(r => ({name: (r.ours ? '[재단] ' : '') + r.name, date: '', when: '', url: r.url || '', sub: [r.type, r.cap ? '정원 ' + num(r.cap) + '명' : ''].filter(Boolean).join(' · ')}))}; }),
    R1('cert', '청소년 활동 인증프로그램', Array.isArray(o.cert) ? o.cert : null, rows => ({gist: rows.length ? `가장 최근 등록 ${policyDateText(polLatest(rows))}` : '인증프로그램이 없습니다', top: polNewest(rows, 3, null, r => [r.org, policyCertPrice(r.price)].filter(Boolean).join(' · '))})),
  ]});
  g.push({id: 'research', label: '조사·통계', rows: [
    Number.isFinite(o.statN) ? {id: 'stat', label: '청소년 종합 실태조사 통계', n: o.statN, latest: '', gist: '2020년 조사 · 낱말로 찾아 성별·연령별 표로', tone: '', top: [], state: ''} : {id: 'stat', label: '청소년 종합 실태조사 통계', n: null, latest: '', gist: '', tone: '', top: [], state: miss.stat || '열면 목록을 만듭니다'},
    {id: 'survey', label: '청소년정책연구원 조사 문항', n: null, latest: '', gist: '낱말(우울·스마트폰 등)로 문항 검색', tone: '', top: [], state: '검색형'},
  ]});
  return g;
}
// 모아보기: 여러 종류의 받아 둔 목록을 한 줄 모양으로 합쳐 최신순(기본)으로 보인다. kind 는 탭 id, label 은 화면 이름. 날짜 없는 것은 맨 뒤.
// 입법예고의 date 는 마감일이 아니라 부처 예고의 시작일이고(국회 예고는 시작일을 주지 않아 비운다), 마감일은 due 와 sub 에 있다. 근거에 담을 때는 due 를 쓴다(policyBasketDate).
export function policyAllFeed(o, perKind = Infinity) {
  const out = [], add = (tab, label, rows, f) => { for (const r of (rows || []).slice(0, perKind)) { if (!r || !r.name) continue; const x = f(r); out.push({tab, label, name: String(r.name), date: r.date || '', url: '', ...x, sub: String(x.sub || '')}); } };
  const b = o && o.bills, live = (kind, rows) => (o && polDate8(o.t8) && rows ? policyFeedSort(kind, rows, o.t8) : rows); // 기간이 지난 입법예고·지원 서비스는 종류 탭과 같이 뺀다
  add('bill', '법률안', b && b.rows, r => ({sub: [r.committee, r.result].filter(Boolean).join(' · '), url: policyBillUrl(r.id)}));
  for (const k of ['notice', 'mnotice']) add(k, POLICY_FEEDS[k].label, live(k, o && o[k]), r => ({date: r.from || '', due: r.due, sub: r.due ? '의견 제출 ~' + policyDateText(r.due) : '', url: r.url || ''}));
  add('council', '부천시의회', o && o.council, r => ({sub: (r.tag ? '재단 관련 · ' : '') + r.sub, url: r.url}));
  add('grant', '공모사업', live('grant', o && o.grant && o.grant.filter(r => r.tag)), r => ({sub: r.sub, url: r.url})); // 주제와 무관한 공모는 공모사업 탭에서만
  add('city', '부천시 공고', o && o.city && o.city.filter(r => r.kind !== 'call'), r => ({sub: r.sub, url: r.url})); // 모집·공모는 공모사업으로 이미 들어 있다
  add('petition', '청원', o && o.petition, r => ({sub: r.sub, url: r.url}));
  add('report', '연구보고서', o && o.report, r => ({sub: r.sub, url: r.url}));
  add('law', '법령', o && o.law, r => ({sub: [r.type, r.change, r.org].filter(Boolean).join(' · '), url: policyLawUrl('law', r.name)}));
  add('ordin', '자치법규', o && o.ordin, r => ({sub: [r.type, r.change, r.org].filter(Boolean).join(' · '), url: policyLawUrl('ordin', r.name)}));
  add('rule', '행정규칙', o && o.rule, r => ({sub: r.sub, url: r.url}));
  add('expc', '법령해석', o && o.expc, r => ({sub: r.sub, url: r.url}));
  add('gov', '정부 발표', o && o.gov, r => ({sub: r.sub, url: r.url}));
  add('benefit', '지원 서비스', live('benefit', o && o.benefit), r => ({sub: r.sub, url: r.url}));
  add('cert', '인증 프로그램', o && o.cert, r => ({sub: [r.org, policyCertPrice(r.price), r.target].filter(Boolean).join(' · '), url: ''}));
  return out.sort((a, b) => (b.date > a.date) - (b.date < a.date) || a.name.localeCompare(b.name, 'ko')); // 최신순(날짜 없는 것은 뒤). 날짜를 localeCompare 로 견주면 수천 건에서 눈에 띄게 느리다
}

// ---------- v1.122 대시보드: 지표 카드와 마감 띠 ----------
// 마감 띠: 입법예고를 의견 제출 마감까지 남은 날(0~span)에 점으로 놓는다. 마감이 지난 것은 뺀다. rows 는 R.policyFeedSort('notice') 결과 모양.
export function policyDueStrip(rows, today8, span = 30) {
  const t = polDate8(today8);
  if (!t) return {pts: [], over: 0, span};
  const all = policyFeedSort('notice', rows || [], t).map(r => ({id: r.id, name: String(r.name), d: policyDday(r.due, t), url: r.url || ''}));
  return {pts: all.filter(x => x.d <= span), over: all.filter(x => x.d > span).length, span};
}
// 대시보드 지표 카드. 카드마다 큰 숫자·한 줄 보조·눈으로 읽는 작은 그림(viz)·눌러서 갈 곳(go). 받지 못한 자료는 카드를 만들지 않는다(0이라고 말하지 않는다).
// o = {t8, trend, bills(전체를 받은 법률안 줄), notices, mnotices, gov, benefits, popPts([{label, v}]), popChange, ageLabel, facility{n,ours,grade,yr}, certN}
export function policyKpis(o) {
  const t8 = polDate8(o && o.t8), out = [], num = n => Number(n).toLocaleString('ko-KR');
  if (!t8) return out;
  const tr = o.trend, LV = {up: '늘어남', down: '줄어듦', flat: '보통'};
  if (tr) out.push({id: 'bill', label: '법률안(22대)', value: num(tr.total), sub: tr.full ? `최근 3개월 ${num(tr.recent3)}건(이번 달 제외)` : '키 없이 받은 건수', tone: tr.level === 'up' ? 'up' : tr.level === 'down' ? 'down' : '', badge: LV[tr.level] || '', viz: tr.full ? {type: 'spark', series: tr.series, note: '최근 12개월'} : null, go: {mode: 'library', tab: 'bill'}});
  const st = o.bills && o.bills.length ? policyBillStats(o.bills) : null;
  if (st && st.total) {
    const n = f => st.status.filter(x => f(x.label)).reduce((a, x) => a + x.n, 0), pend = n(l => l === '계류 중'), ok = n(l => /가결/.test(l)), alt = n(l => /대안반영/.test(l)), wd = n(l => /철회/.test(l)), off = n(l => /폐기|부결/.test(l) && !/대안반영/.test(l)), oth = st.total - pend - ok - alt - wd - off;
    out.push({id: 'status', label: '법안 처리', value: Math.round(pend / st.total * 100) + '%', sub: `${num(st.total)}건 중 ${num(pend)}건 계류 중`, tone: '', badge: '', viz: {type: 'stack', segs: [{k: 'pend', label: '계류', n: pend}, {k: 'ok', label: '가결', n: ok}, {k: 'alt', label: '대안반영폐기', n: alt}, {k: 'off', label: '폐기·부결', n: off}, {k: 'wd', label: '철회', n: wd}, {k: 'oth', label: '기타', n: oth}].filter(x => x.n > 0)}, go: {mode: 'library', tab: 'bill', ...(pend ? {st: '계류 중'} : {})}});
  }
  const nt = policyNotices(o.notices, o.mnotices, t8);
  if (nt) {
    const rows = nt.rows, soon = nt.soon.length;
    out.push({id: 'notice', label: nt.name, value: num(rows.length), sub: rows.length ? (nt.split ? nt.split + ' · ' : '') + (soon ? `7일 안 마감 ${soon}건` : `가장 빠른 ${policyDdayText(policyDday(rows[0].due, t8))}`) : '의견 받는 예고 없음', tone: soon ? 'hot' : '', badge: soon ? '임박' : '', viz: rows.length ? {type: 'due', ...policyDueStrip(rows, t8)} : null, go: {mode: 'library', tab: rows.length ? rows[0].k : nt.feeds[0].k}});
  }
  if (Array.isArray(o.gov)) {
    const w = policyWeekly(o.gov, t8, 4), a = w[3].n + w[2].n, b = w[1].n + w[0].n, sh = policyGovShift(a, b);
    out.push({id: 'gov', label: o.govNews ? '정책뉴스(30일)' : '정부 발표(30일)', value: num(o.gov.length), sub: `최근 2주 ${a}건 · 그 앞 2주 ${b}건`, tone: '', badge: sh > 0 ? '늘어남' : sh < 0 ? '줄어듦' : '', viz: {type: 'bars', bars: w, note: '주별'}, go: {mode: 'library', tab: 'gov'}});
  }
  if (Array.isArray(o.benefits)) {
    const rows = policyFeedSort('benefit', o.benefits, t8), by = [0, 1, 2].map(k => rows.filter(r => r.rank === k).length);
    out.push({id: 'benefit', label: '지원 서비스', value: num(rows.length), sub: `부천시 ${by[0]} · 경기도 ${by[1]} · 중앙 ${by[2]}`, tone: '', badge: '', viz: rows.length ? {type: 'stack', segs: [{k: 'pend', label: '부천시', n: by[0]}, {k: 'ok', label: '경기도', n: by[1]}, {k: 'oth', label: '중앙', n: by[2]}].filter(x => x.n > 0)} : null, go: {mode: 'library', tab: 'benefit'}});
  }
  const pc = o.popChange;
  if (pc && Number.isFinite(pc.b)) out.push({id: 'pop', label: `부천시 ${o.ageLabel || '인구'}`, value: num(pc.b) + '명', sub: `${pc.diff > 0 ? '+' : ''}${num(pc.diff)}명${pc.pct !== null && pc.pct !== undefined ? ` (${pc.pct > 0 ? '+' : ''}${pc.pct.toFixed(1)}%)` : ''} · ${polSince(pc.from)}보다`, tone: pc.diff < 0 ? 'down' : pc.diff ? 'up' : '', badge: pc.diff < 0 ? '감소' : pc.diff ? '증가' : '그대로', viz: Array.isArray(o.popPts) && o.popPts.length > 2 ? {type: 'spark', series: o.popPts.map(x => x.v), note: '인구 추이', zoom: true} : null, go: {mode: 'local', at: 'pop'}});
  const f = o.facility;
  if (f && f.n) out.push({id: 'field', label: '청소년 시설(부천시)', value: num(f.n) + '곳', sub: `재단 운영 ${num(f.ours)}곳${o.certN ? ` · 인증 프로그램 ${num(o.certN)}개` : ''}`, tone: '', badge: f.grade ? '안전 ' + f.grade.replace(/^모두 /, '') : '', viz: null, go: {mode: 'local', at: 'found'}});
  return out;
}
// ---- 시설·현장 첫 화면('오늘 챙길 것') ----
const POL_NEW_SRC = [['notices', '국회 입법예고'], ['mnotices', '부처 입법예고'], ['bills', '법률안'], ['petitions', '청원'], ['reports', '연구보고서'], ['gov', '정부 발표'], ['laws', '법령'], ['ordins', '자치법규'], ['rules', '행정규칙'], ['expcs', '법령해석'], ['council', '부천시의회'], ['city', '부천시 공고'], ['grants', '공모사업']];
// 7일 안 마감 건수를 말로: '입법예고 2건, 공모 1건'. 한쪽 예고만 받았으면 그 이름으로 적는다.
const polDueSay = (kinds, rows) => { const g = rows.filter(r => r.k === 'grant').length, n = rows.length - g; return [n && `${kinds.length === 1 ? kinds[0] : '입법예고'} ${n}건`, g && `공모 ${g}건`].filter(Boolean).join(', '); };
// 챙길 것 목록: 7일 안에 마감되는 국회·부처 입법예고와 주제 관련 공모(tag, 가까운 순) + 지난 방문 이후 새 자료(policyNewItems). 마감 줄에 있는 것과 그 의안의 법률안은 새 자료에서 뺀다.
// 공모 줄의 date 는 마감일이 아니라 등록일(없으면 접수 시작일)이라 근거에 담아도 자료 날짜로 적힌다. dueSay·nearSay 는 7일 안 전체와 가장 가까운 날의 건수를 말로 적은 것(왼쪽 메뉴 설명도 쓴다).
// due·news 는 건수이고 null 은 '모름'(국회·부처를 모두 못 받고 마감이 가까운 공모도 없음 / 비교할 지난 방문이 없거나 받은 자료가 하나도 없음). kinds 는 받은 입법예고 종류, more 는 목록에 다 싣지 못한 종류 [탭, 이름, 전체 건수].
// 줄이 limit 를 넘어도 새 자료 두 줄은 자리를 남긴다.
export function policyFieldFeed(o, limit = 6) {
  const x = o || {}, t8 = polDate8(x.t8), pv = polDate8(x.prevVisit), miss = POL_NEW_SRC.filter(([k]) => !Array.isArray(x[k])).map(s => s[1]), ids = new Set();
  const nt = t8 && policyNotices(x.notices, x.mnotices, t8), feeds = nt ? nt.feeds : [], G = '공모사업', gr = t8 ? policyFeedSort('grant', x.grants, t8) : [];
  const soon = (nt ? nt.soon : []).concat(gr.filter(r => r.tag && r.by !== 'post' && r.due && policyDday(r.due, t8) <= 7).map(r => ({...r, k: 'grant', kind: G, date: r.date || r.from || ''}))).filter(r => r.name && !ids.has(r.kind + r.id) && ids.add(r.kind + r.id)).sort((a, b) => a.due.localeCompare(b.due)), gone = new Set(soon.flatMap(r => [polNewKey(r), policyBillUrl(r.id)]));
  const raw = pv && miss.length < POL_NEW_SRC.length ? policyNewItems(x, 999) : null, nw = (raw || []).filter(n => !gone.has(polNewKey(n)) && !(n.kind === '법률안' && gone.has(n.url)));
  const nDue = Math.min(soon.length, limit - Math.min(nw.length, 2)), near = soon.length ? policyDday(soon[0].due, t8) : null, first = soon.filter(r => r.due === soon[0].due), kinds = feeds.map(f => f.kind);
  const items = [
    ...soon.slice(0, nDue).map(r => { const d = policyDday(r.due, t8); return {g: 'due', kind: r.kind, name: String(r.name), date: r.date, when: policyDdayText(d), due: r.due, ...polGrantInfo(r), url: r.url || '', sub: String(r.sub || ''), hot: d <= 3}; }),
    ...nw.slice(0, limit - nDue).map(n => ({...n, when: n.when || `${+n.date.slice(4, 6)}/${+n.date.slice(6)}`, g: 'new', hot: false})),
  ];
  if (soon.slice(nDue).some(r => r.k === 'grant')) feeds.push({k: 'grant', kind: G, rows: gr}); // 마감이 가까운 공모를 다 싣지 못했을 때만 전체 단추를 둔다
  return {due: kinds.length || soon.length ? soon.length : null, near, nearN: first.length, nearSay: polDueSay(kinds, first), dueSay: polDueSay(kinds, soon), kinds, more: feeds.filter(f => f.rows.length > items.filter(i => i.kind === f.kind).length).map(f => [f.k, f.kind, f.rows.length]),
    news: raw ? nw.length : null, dup: !!raw && raw.length > nw.length, blind: !!pv && !Array.isArray(x.noticePrev) && feeds.some(f => f.k === 'notice' && f.rows.length), since: pv, miss, items, moreNews: nw.length > limit - nDue};
}
// 첫 화면의 큰 한 문장과 덧붙이는 말. f = policyFieldFeed 결과, state·m = 국회·부처 입법예고를 못 받은 까닭('연결 필요'|'조회 못 함'|'받는 중'|'아직 받지 않음'|'확장 확인 필요'). 확인하지 못한 것은 '없다'고 말하지 않는다.
// 한쪽만 받았으면 그 이름(국회·부처)으로 세고, 다른 쪽은 덧붙이는 말로 알린다.
// o = {m, busy: 새로 받는 중, errs: 새로 받지 못한 종류 이름}. 이때 가진 자료는 예전 것이므로 건수는 말하되 '없다'고 하지 않는다. f.dup 은 새 자료가 마감 줄과 겹쳐 빠진 것, f.blind 는 새 국회 입법예고를 가릴 지난 목록이 없는 것.
export function policyFieldLead(f, state = '받는 중', {m = '받는 중', busy = false, errs = []} = {}) {
  const num = n => Number(n).toLocaleString('ko-KR'), nw = f.news, KN = POL_NEW_SRC[0][1], KM = POL_NEW_SRC[1][1], name = ks => (ks.length === 1 ? ks[0] : '입법예고'), notes = [], old = errs.filter(e => !f.miss.includes(e)), sure = f.kinds.filter(k => !old.includes(k));
  const ext = m === '확장 확인 필요' ? f.miss.filter(k => [KM, '부천시의회', '공모사업', '부천시 공고'].includes(k)) : [], rest = f.miss.filter(k => k !== KN && k !== KM && !ext.includes(k)), told = f.due !== null || nw;
  let text;
  if (f.due === null) {
    const who = name(state === m ? [KN, KM] : [KN]), yet = state === '아직 받지 않음';
    text = nw ? `새 자료 ${num(nw)}건이 있습니다` : state === '연결 필요' ? KN + '를 보려면 열린국회 연결이 필요합니다' : state === '조회 못 함' ? who + '를 조회하지 못했습니다' : f.miss.length === POL_NEW_SRC.length ? (yet ? '아직 받은 자료가 없습니다' : '자료를 받는 중입니다') : who + (yet ? '를 아직 받지 않았습니다' : '를 받는 중입니다');
  } else {
    const due = f.due ? `7일 안에 마감되는 ${f.dueSay}(가장 빠른 것은 ${f.near === 0 ? '오늘' : f.near === 1 ? '내일' : f.near + '일 뒤'})` : '', none = nw === 0 && !f.miss.length && !f.blind && !busy && !old.length, L = '7일 안에 마감되는 ' + name(sure); // none: 모든 자료를 새로 받아 보고도 새 것이 없을 때만 참
    text = due ? (nw ? `${due}, 새 자료 ${num(nw)}건이 있습니다` : none ? `${due}이 있고, ${f.dup ? '그 밖의 ' : ''}새 자료는 없습니다` : `${due}이 있습니다`)
      : busy || !sure.length ? (nw ? `새 자료 ${num(nw)}건이 있습니다` : busy ? '최신 자료를 받는 중입니다' : name(f.kinds) + '를 새로 받지 못했습니다')
      : nw ? `${L}는 없고, 새 자료 ${num(nw)}건이 있습니다` : none ? L + '와 새 자료가 없습니다' : L + '가 없습니다';
  }
  for (const [k, s] of [[KN, state], [KM, m]]) if (f.miss.includes(k) && !ext.includes(k) && (told || (k === KM && s === '조회 못 함' && s !== state))) notes.push(k + (s === '연결 필요' ? '는 열린국회를 연결하면 함께 셉니다.' : s === '조회 못 함' ? '는 조회하지 못해 세지 않았습니다.' : '는 아직 받지 않아 세지 않았습니다.'));
  if (ext.length) notes.push(`확장을 최신으로 바꾸면 ${ext.join('·')}도 함께 셉니다.`);
  if (busy && f.due !== null) notes.push('최신 자료를 받는 중이라 내용이 달라질 수 있습니다.');
  if (old.length) notes.push(`일부를 새로 받지 못해 예전 자료로 보여 드립니다(${old.join(', ')}).`);
  if (f.blind) notes.push('새 국회 입법예고는 비교할 지난 목록이 없어 가려내지 못했습니다.');
  if (!f.since) notes.push('처음 열어서 새 자료를 비교할 기준이 없습니다. 다음에 열 때부터 보여 드립니다.');
  else {
    if (nw) notes.push(`새 자료는 지난 방문(${policyDateText(f.since)}) 이후 나온 것입니다.`);
    if (rest.length && f.miss.length < POL_NEW_SRC.length) notes.push(`받지 못한 자료는 새 자료에 세지 않았습니다(${rest.join(', ')}).`);
  }
  return {text, notes};
}
/** 첫 화면의 세 구역: due(7일 안 마감) · city(주제와 관련된 부천시 모집·공모, 마감까지 남은 날과 상관없이) · news(지난 방문 이후 새 자료). 한 공고는 한 곳에만 나온다.
 *  f = policyFieldFeed(o, 큰 수) 결과, grants = 주제로 거른 공모 줄. */
export function policyFieldSplit(f, grants, today8) {
  const t = polDate8(today8), due = f.items.filter(x => x.g === 'due'), seen = new Set(due.map(x => x.url).filter(Boolean));
  const city = !Array.isArray(grants) || !t ? null : policyFeedSort('grant', grants, t).filter(r => r.src === 'city' && r.tag).map(r => ({g: 'city', kind: '공모사업', name: String(r.name), date: r.date, when: policyDdayText(policyGrantDday(r, t)) || '기한 확인', hot: false, url: r.url, sub: r.sub, ...polGrantInfo(r)}));
  const rest = city && city.filter(x => !seen.has(x.url));
  for (const x of rest || []) seen.add(x.url);
  return {due, city: rest, cityAll: city ? city.length : null, news: f.items.filter(x => x.g !== 'due' && !(x.url && seen.has(x.url)))};
}
// 시설별 신고된 수련활동 막대: 많은 순. 신고 자료가 붙지 않은 시설은 0건으로 그리지 않고 miss 로 센다. view = policyFacilityView 결과.
export function policyFieldFacilities(view) {
  const all = (Array.isArray(view) ? view : []).filter(r => r && r.name), rows = all.filter(r => r.act && Number.isFinite(r.act.n)).map(r => ({id: String(r.id || ''), name: String(r.name), n: r.act.n, ours: !!r.ours})).sort((a, b) => b.n - a.n || b.ours - a.ours || a.name.localeCompare(b.name, 'ko'));
  const max = Math.max(1, ...rows.map(r => r.n));
  return {rows: rows.map(r => ({...r, w: r.n ? Math.max(2, Math.round(r.n / max * 100)) : 0})), miss: all.length - rows.length, ours: rows.filter(r => r.ours).length};
}
// 지원 서비스 띠: 신청 기간이 지난 것은 뺀다. 못 받았으면 null.
export function policyFieldSupport(rows, today8) {
  if (!Array.isArray(rows) || !polDate8(today8)) return null;
  const live = policyFeedSort('benefit', rows, today8);
  return {total: live.length, segs: ['부천시', '경기도', '중앙'].map((label, i) => ({label, n: live.filter(r => r.rank === i).length}))};
}
// 인구 추이 선: 점이 셋 이상일 때만 선을 그린다. points = policyPopSeries 결과, ch = policyPopChange 결과. 둘 다 없으면 null.
export function policyFieldPop(points, ch) {
  const pts = (Array.isArray(points) ? points : []).filter(x => x && Number.isFinite(x.v)), now = pts.length ? pts[pts.length - 1].v : ch && Number.isFinite(ch.b) ? ch.b : null;
  if (now === null) return null;
  const pct = ch && Number.isFinite(ch.pct) ? ch.pct : null;
  return {pts: pts.length > 2 ? pts : [], now, change: pct === null ? '' : Math.abs(pct) < 0.05 ? polSince(ch.from) + '과 비슷함' : `${polSince(ch.from)}보다 ${pct > 0 ? '+' : ''}${pct.toFixed(1)}%`};
}

// ---------- v1.144 대상·분야별 하위 탭(현장 탭) ----------
// 설계: D:\Coding\Aside\2026-12-11_정책동향_대상별탭_설계\설계.md
// 자료 종류 탭 가운데 청소년 시설·인증 프로그램·실태조사 통계는 청소년 자료이고, 조사 문항은 청소년·청년·아동 조사다. 다른 주제에서는 보이지 않고,
// 대신 주제마다 이름이 다른 "현장" 탭(시설·기관 바로가기, 활용신청이 된 공공데이터, 관련 통계 찾기)을 둔다. 계산만 하며 DOM·저장소·네트워크는 쓰지 않는다.
const POL_TAB_BASE = ['all', 'bill', 'law', 'ordin', 'rule', 'expc', 'notice', 'mnotice', 'council', 'petition', 'report', 'gov', 'benefit', 'grant', 'city'];
const POL_SURVEY_TOPICS = ['youth', 'young', 'child']; // 청소년정책연구원 아동·청소년·청년 조사
// 온통청년은 청년(19~34세) 정책 목록이다. 청년, 나이가 겹치는 청소년(9~24세, policyYouthTopic 이 한 번 더 거른다), 낱말에 '청년'을 넣은 직접 입력 주제에서만 보인다.
const polYouthTab = (id, words) => id === 'young' || id === 'youth' || (id === 'custom' && (words || []).some(w => /청년/.test(polFlat(w))));
/** 그 주제에서 보이는 자료 종류 탭 id(차례는 화면 묶음 순서를 따로 정한다). 모르는 주제(직접 입력 포함)는 공통 + 현장.
 *  topic 은 주제 객체나 id. 직접 입력 주제는 낱말을 봐야 하므로 화면에서는 객체를 넘긴다. 탭·묶음 이름·설명·바로가기·홈 카드가 모두 이 답을 쓴다. */
export function policyTabsFor(topic) {
  const o = topic && typeof topic === 'object' ? topic : {id: topic}, t = String(o.id || (o.custom ? 'custom' : ''));
  if (t === 'mgmt') return ['all', 'bill', 'law', 'ordin', 'rule', 'expc', 'notice', 'mnotice', 'council', 'gov']; // 청원·보고서·지원 서비스·현장은 이 주제와 무관
  const ids = POL_TAB_BASE.slice();
  if (polYouthTab(t, o.words)) ids.push('ythp');
  if (t === 'youth') ids.push('facility', 'cert'); else ids.push('field');
  if (POL_SURVEY_TOPICS.includes(t)) ids.push('survey');
  if (t === 'youth') ids.push('stat');
  if (['youth', 'child', 'health', 'care'].includes(t)) ids.push('kyci');
  return ids;
}
export const policyTabOk = (topic, tab) => policyTabsFor(topic).includes(String(tab || ''));
/** 보던 탭이 이 주제에 없으면 '전체 최신'으로. */
export const policyTabFit = (topic, tab) => (policyTabOk(topic, tab) ? String(tab) : 'all');
/** 그 탭이 있는 대표 주제 id(설정의 연결 지도처럼 주제를 모르고 탭을 여는 곳). 온통청년은 청년, 나머지는 기본 주제 차례. 없으면 ''. */
export const policyTabTopic = tab => (tab === 'ythp' ? 'young' : (policyTopicAll().find(t => policyTabOk(t, tab)) || {id: ''}).id);

// 공식 누리집 바로가기. 2026-12-11 직접 응답(200)을 확인한 주소만 둔다. 시설 "검색 결과"가 아니라 그 시설·서비스를 찾는 공식 입구다.
const polLnk = (n, u, d) => ({n, u, d});
export const POLICY_LINKS = {
  childInfo: polLnk('어린이집 정보공개 포털', 'https://info.childcare.go.kr', '어린이집 위치·평가·안전'),
  childLove: polLnk('아이사랑(임신육아종합포털)', 'https://www.childcare.go.kr', '보육 서비스·육아 정보'),
  idolbom: polLnk('아이돌봄서비스', 'https://idolbom.go.kr', '아이 돌보미 신청'),
  familyNet: polLnk('가족센터', 'https://www.familynet.or.kr', '가족센터 위치·프로그램'),
  danuri: polLnk('다문화 가족지원 포털 다누리', 'https://www.liveinkorea.kr', '다문화가족 정착 지원'),
  womenCareer: polLnk('여성경력온센터', 'https://saeil.mogef.go.kr', '경력단절 여성 취업 지원'),
  women1366: polLnk('여성폭력 사이버 상담', 'https://www.women1366.kr', '폭력 피해 상담·지원기관'),
  mogef: polLnk('성평등가족부', 'https://www.mogef.go.kr', '성평등·가족 정책 공지'),
  koddi: polLnk('한국장애인개발원', 'https://www.koddi.or.kr', '장애인 복지·정책 정보'),
  kead: polLnk('한국장애인고용공단', 'https://www.kead.or.kr', '장애인 구인·구직'),
  seniorJob: polLnk('노인일자리여기', 'https://www.seniorro.or.kr', '노인 일자리 사업'),
  kordi: polLnk('한국노인인력개발원', 'https://www.kordi.or.kr', '노인 일자리 정책·통계'),
  bokjiro: polLnk('복지로', 'https://www.bokjiro.go.kr', '복지 서비스 신청·시설'),
  youthCenter: polLnk('온통청년', 'https://www.youthcenter.go.kr', '청년정책·공간·일자리'),
  ggoomgil: polLnk('꿈길', 'https://www.ggoomgil.go.kr', '진로체험 기관·신청'),
  career: polLnk('커리어넷', 'https://www.career.go.kr', '진로검사·직업 정보'),
  work24: polLnk('고용24', 'https://www.work24.go.kr', '구인·구직·직업훈련'),
  kstartup: polLnk('K-Startup', 'https://www.k-startup.go.kr', '창업 지원사업 공고'),
  ncmh: polLnk('국립정신건강센터', 'https://www.ncmh.go.kr', '정신건강 정보·센터 안내'),
  kfsp: polLnk('한국생명존중희망재단', 'https://www.kfsp.or.kr', '자살예방 상담·사업'),
  safe182: polLnk('안전Dream', 'https://www.safe182.go.kr', '아동·여성 안전 정보'),
  culture: polLnk('문화포털', 'https://www.culture.go.kr', '공연·전시 정보'),
  mnuri: polLnk('문화누리카드', 'https://www.mnuri.kr', '문화누리카드 안내'),
  humanRights: polLnk('국가인권위원회', 'https://www.humanrights.go.kr', '인권 상담·진정'),
  myhome: polLnk('마이홈포털', 'https://www.myhome.go.kr', '공공임대·주거 지원'),
  nia: polLnk('한국지능정보사회진흥원(NIA)', 'https://www.nia.or.kr', 'AI·디지털 격차 사업'),
  index: polLnk('지표누리(e-나라지표)', 'https://www.index.go.kr', '분야별 국가 지표'),
};
// 공공데이터포털 오픈API(활용신청 자동 승인). 응답 항목명은 공공데이터포털 문서의 영문 항목명(2026-12-11 확인)이다.
// 활용신청이 안 된 키는 "등록되지 않은 서비스키"(403)가 돌아와 화면에 신청 방법이 보인다. style: 'std' 표준데이터(시도·시군구 조건 있음), 'hp' 건강증진센터(조건 없음, 받아서 주소로 거름).
export const POLICY_LIVE = {
  localChild: {name: '지역아동센터', unit: '곳', ds: '15129438', api: 'https://api.data.go.kr/openapi/tn_pubr_public_local_child_center_api', page: 'https://www.data.go.kr/data/15129438/openapi.do', style: 'std', org: '보건복지부·지방자치단체'},
  disabProg: {name: '장애인복지관 운영 프로그램', unit: '개', ds: '15155700', api: 'https://api.data.go.kr/openapi/tn_pubr_public_disabled_welfare_center_program_api', page: 'https://www.data.go.kr/data/15155700/openapi.do', style: 'std', org: '보건복지부·지방자치단체', cover: '자료를 올린 일부 지방자치단체(2026-12 기준 경기도는 이천시 등)만 들어 있어, 없는 지역은 "자료 없음"이 아니라 아직 올리지 않은 것일 수 있습니다.'},
  hpCenter: {name: '건강증진센터(정신건강복지센터 등)', unit: '곳', ds: '15021137', api: 'https://api.data.go.kr/openapi/tn_pubr_public_hp_cnter_api', page: 'https://www.data.go.kr/data/15021137/openapi.do', style: 'hp', org: '보건복지부·지방자치단체'},
};
const polFd = (label, intro, links, live = []) => ({label, intro, links, live});
export const POLICY_FIELD = {
  young: polFd('청년 공간·일자리', '청년 정책·공간·일자리는 온통청년에서 한곳에 찾습니다. 19~24세는 청소년 시설·인증도 쓸 수 있습니다(주제를 청소년으로).', ['youthCenter', 'work24', 'kstartup']),
  child: polFd('아동·보육 시설', '지역아동센터(공공데이터)와 어린이집 정보공개 포털에서 아동·보육 시설을 찾습니다.', ['childInfo', 'childLove', 'idolbom'], ['localChild']),
  women: polFd('여성 지원 기관', '경력단절 여성 지원, 폭력 피해 지원기관, 가족센터를 찾습니다.', ['womenCareer', 'women1366', 'familyNet', 'mogef']),
  family: polFd('가족·다문화 센터', '가족센터와 다문화가족 정착 지원 정보를 찾습니다.', ['familyNet', 'danuri', 'childLove']),
  disab: polFd('장애인 시설·프로그램', '장애인복지관 운영 프로그램(공공데이터)과 장애인 고용·복지 기관을 찾습니다.', ['koddi', 'kead', 'bokjiro'], ['disabProg']),
  senior: polFd('노인 일자리·시설', '노인 일자리와 노인복지 시설·서비스를 찾습니다.', ['seniorJob', 'kordi', 'bokjiro']),
  edu: polFd('진로·학습 기관', '진로체험 기관과 진로 검사·정보를 찾습니다.', ['ggoomgil', 'career']),
  job: polFd('일자리·창업 지원', '일자리·직업훈련·창업 지원 정보를 찾습니다.', ['work24', 'kstartup', 'youthCenter']),
  care: polFd('돌봄·마음건강 기관', '건강증진센터·정신건강복지센터(공공데이터)와 복지 서비스를 찾습니다. 고립·은둔 여부는 통계로 알 수 없어 기관 안내 중심입니다.', ['bokjiro', 'ncmh'], ['hpCenter']),
  health: polFd('마음건강 기관', '건강증진센터·정신건강복지센터(공공데이터)와 자살예방 상담 기관을 찾습니다.', ['ncmh', 'kfsp'], ['hpCenter']),
  safety: polFd('안전·폭력예방 기관', '폭력 피해 상담·지원기관과 아동 안전 정보를 찾습니다.', ['women1366', 'safe182', 'mogef']),
  culture: polFd('문화·여가', '문화 행사와 문화누리카드 정보를 찾습니다.', ['culture', 'mnuri']),
  rights: polFd('인권·권리 기관', '인권 상담·진정과 교육 자료를 찾습니다.', ['humanRights']),
  housing: polFd('주거 지원', '공공임대·청약 등 주거 지원 정보를 찾습니다.', ['myhome']),
  ai: polFd('AI·디지털 기관', 'AI·지능정보 정책과 디지털 격차 해소 사업을 찾습니다.', ['nia']),
  local: polFd('지역 현장·통계', '지역 주제는 특정 시설이 없어 관련 통계 바로가기만 있습니다.', ['index']),
  climate: polFd('환경·기후 통계', '확인된 기관 누리집이 없어 관련 통계 바로가기만 있습니다.', ['index']),
};
/** 그 주제의 현장 탭 구성 {label, intro, links:[링크], live:[소스 id], statUrl, statLabel}. 직접 입력 주제는 통계 찾기만. 청소년은 null(기존 시설·인증 탭). */
export function policyFieldFor(topicId, words) {
  const id = String(topicId || '');
  if (id === 'youth') return null;
  const f = POLICY_FIELD[id] || polFd('통계 찾기', '이 주제의 현장 기관 목록은 따로 없어 관련 통계를 찾는 바로가기를 둡니다.', []);
  return {label: f.label, intro: f.intro, links: f.links.map(k => POLICY_LINKS[k]).filter(Boolean), live: f.live.filter(k => POLICY_LIVE[k]), statUrl: policyStatUrl(words), statLabel: String((words || [])[0] || '').slice(0, 20)};
}
/** KOSIS 국가통계포털 검색 주소. 낱말은 글자·길이를 제한한다. 쓸 낱말이 없으면 ''. */
export function policyStatUrl(words) {
  const q = (Array.isArray(words) ? words : []).map(w => String(w || '').replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, 2).join(' ').slice(0, 40);
  return q ? 'https://kosis.kr/search/search.do?query=' + encodeURIComponent(q) : '';
}

const polFdClip = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const polFdNum = v => { const n = Number(String(v == null ? '' : v).replace(/,/g, '')); return Number.isFinite(n) && String(v).trim() !== '' ? n : null; };
const polFdDate = v => { const d = String(v == null ? '' : v).replace(/\D/g, ''); return d.length >= 8 ? d.slice(0, 8) : ''; };
const polFdItems = body => {
  const it = body && body.items;
  const raw = Array.isArray(it) ? it : it && Array.isArray(it.item) ? it.item : it && it.item ? [it.item] : it && typeof it === 'object' && Object.keys(it).length ? [it] : [];
  return raw.filter(x => x && typeof x === 'object');
};
/** 현장 공공데이터 응답 → {ok, total, rows, msg}. 실제 응답(2026-12-12 확인)은 {header, body:{items:{item:[…]}, totalCount}} 모양이고 항목명은 camelCase(cntrNm)다(문서는 대문자 CNTR_NM). 둘 다 읽는다.
 *  응답이 약속된 모양이 아니면 읽지 못했다고 하고, 짐작한 값을 만들지 않는다. */
export function policyFieldParse(json, srcId) {
  const src = POLICY_LIVE[srcId];
  const need = "이 자료의 활용신청이 필요합니다(공공데이터포털 '활용신청', 자동 승인).";
  if (!src) return {ok: false, total: 0, rows: [], msg: '알 수 없는 자료입니다.'};
  const e = json && json.OpenAPI_ServiceResponse && json.OpenAPI_ServiceResponse.cmmMsgHeader;
  if (e) return {ok: false, total: 0, rows: [], msg: /NOT_REGISTERED|ACCESS_DENIED|등록되지/i.test(JSON.stringify(e)) ? need : polFdClip(e.returnAuthMsg || e.errMsg, 80) || '자료를 조회하지 못했습니다.'};
  const r = json && typeof json === 'object' ? (json.response && typeof json.response === 'object' ? json.response : json) : null;
  if (!r || !r.header || typeof r.header !== 'object') return {ok: false, total: 0, rows: [], msg: '자료를 조회하지 못했습니다(응답 모양이 달랐습니다).'};
  const code = String(r.header.resultCode == null ? '' : r.header.resultCode);
  if (code === '03') return {ok: true, total: 0, rows: [], msg: ''};
  if (code !== '00' && code !== '0') return {ok: false, total: 0, rows: [], msg: /SERVICE_KEY|NOT_REGISTERED|ACCESS_DENIED|등록되지/i.test(JSON.stringify(r.header)) ? need : polFdClip(r.header.resultMsg, 80) || '자료를 조회하지 못했습니다.'};
  const body = r.body || {}, total = polFdNum(body.totalCount) ?? 0;
  const rows = polFdItems(body).slice(0, 1500).map(x => polFdRow(x, srcId)).filter(Boolean);
  return {ok: true, total, rows, msg: ''};
}
// 같은 칸을 camelCase(실제)와 대문자 밑줄(문서) 두 이름으로 찾는다.
const polFdGet = (x, ...names) => { for (const n of names) { if (x[n] != null && x[n] !== '') return x[n]; const u = n.replace(/[A-Z]/g, c => '_' + c).toUpperCase(); if (x[u] != null && x[u] !== '') return x[u]; } return ''; };
function polFdRow(x, srcId) {
  const g = (...n) => polFdGet(x, ...n);
  if (srcId === 'localChild') {
    const name = polFdClip(g('cntrNm'), 40); if (!name) return null;
    return {name, type: polFdClip(g('operInstType'), 12), ctpv: polFdClip(g('ctpvNm'), 12), sgg: polFdClip(g('sggNm'), 14), addr: polFdClip(g('lctnRoadNm') || g('lctnLotnoAddr'), 70), tel: polFdClip(g('telno'), 20), cap: polFdNum(g('pscpCnt')), now: polFdNum(g('nowNope')), staff: polFdNum(g('tnoemp')), date: polFdDate(g('dataCrtrYmd')), lat: polFdNum(g('lat')), lon: polFdNum(g('lot')), note: ''};
  }
  if (srcId === 'disabProg') {
    const name = polFdClip(g('prgrmNm'), 50); if (!name) return null;
    const amt = polFdNum(g('utztnAmt')), time = g('utztnBgngTm') && g('utztnEndTm') ? polFdClip(g('utztnBgngTm'), 5) + '~' + polFdClip(g('utztnEndTm'), 5) : '';
    return {name, type: polFdClip(g('wlfcNm'), 30), ctpv: polFdClip(g('ctpvNm'), 12), sgg: polFdClip(g('sggNm'), 14), addr: polFdClip(g('lctnRoadNmAddr') || g('lctnLotnoAddr'), 70), tel: polFdClip(g('telno'), 20), cap: null, now: null, staff: null, date: polFdDate(g('dataCrtrYmd')), lat: polFdNum(g('lat')), lon: polFdNum(g('lot')), note: [polFdClip(g('utztnTrgtNm'), 20), polFdClip(g('utztnTrgtDtlCndNm'), 24), polFdClip(g('utztnDtlCn'), 20), time, amt === null ? '' : amt === 0 ? '무료' : amt.toLocaleString('ko-KR') + '원'].filter(Boolean).join(' · ')};
  }
  if (srcId === 'hpCenter') {
    const name = polFdClip(g('hpCnterNm'), 40); if (!name) return null;
    const addr = polFdClip(g('rdnmadr') || g('lnmadr'), 70), parts = addr.split(' ');
    return {name, type: polFdClip(g('hpCnterSe'), 14), ctpv: parts[0] || '', sgg: parts[1] || '', addr, tel: polFdClip(g('operPhoneNumber') || g('phoneNumber'), 20), cap: null, now: null, staff: null, date: polFdDate(g('referenceDate')), lat: polFdNum(g('latitude')), lon: polFdNum(g('longitude')), note: [polFdClip(g('hpCnterJob'), 60), g('operOpenHhmm') && g('operColseHhmm') ? polFdClip(g('operOpenHhmm'), 5) + '~' + polFdClip(g('operColseHhmm'), 5) : ''].filter(Boolean).join(' · ')};
  }
  return null;
}
/** 지역으로 거른 현장 표 줄. region: 'bucheon'(부천시) | 'gyeonggi'(경기도 전체). 이름순. */
const polFdSgg = r => String(r.sgg || String(r.addr || '').split(' ')[1] || '');
export function policyFieldView(rows, region) {
  const gg = region === 'gyeonggi';
  return (Array.isArray(rows) ? rows : []).filter(r => r && (gg ? /^경기/.test(r.ctpv || r.addr || '') : /부천시/.test(r.sgg || '') || (!r.sgg && /부천시/.test(r.addr || '')))).slice().sort((a, b) => (gg ? polFdSgg(a).localeCompare(polFdSgg(b)) : 0) || a.name.localeCompare(b.name));
}

// ---------- v1.171 온통청년 청년정책(확장이 받아 온 부천 거주자용 목록) ----------
// 확장(ext/background.js youthRead)이 전체 약 4000건 가운데 zipCd 에 부천 코드가 든 것만 돌려준다. 여기서는 이름·기관을 보고 범위(부천시 0 → 경기도 1 → 중앙 2)를 정하고,
// 다른 시·군·광역시 것(전국 지역 코드를 넣은 타 지자체 사업)은 뺀다. 계산만 하고 DOM·저장소·네트워크는 쓰지 않는다.
const polYAplDue = s => { const m = String(s || '').match(/\d{8}/g); return m && m.length >= 2 ? m[m.length - 1] : ''; };
export function policyYouthRank(org, op, grp) {
  const o = String(org || ''), p = String(op || '');
  if (/부천/.test(o + ' ' + p)) return 0;
  if (/경기도/.test(o) && !/^(재단법인)?경기도\s+[가-힣]+(시|군)(\s|$)/.test(o)) return 1;
  return grp === '0054001' ? 2 : -1;
}
const polYAge = (lo, hi) => { const a = Number(lo) || 0, b = Number(hi) || 0; if (!a && !b) return ''; if (a <= 1 && b >= 99) return ''; return b && a ? `만 ${a}~${b}세` : a ? `만 ${a}세 이상` : `만 ${b}세 이하`; };
/** 확장이 준 행 → 목록 한 줄 {id, name, sum, kw, org, rank, due, date, sub, url}. 이름·번호가 없거나 범위 밖이면 null. */
export function policyYouthRow(r) {
  const x = r && typeof r === 'object' ? r : null;
  if (!x) return null;
  const id = String(x.id || '').replace(/[^0-9A-Za-z]/g, ''), name = String(x.name || '').trim(), org = String(x.org || x.op || '').trim();
  const rank = policyYouthRank(x.org, x.op, x.grp);
  if (!id || !name || rank < 0) return null;
  const clip = (s, n) => String(s || '').replace(/<[^>]+>/g, ' ').replace(/[○●ㆍ▪■□◦]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
  const cat = [x.cat, x.cat2].map(v => String(v || '').trim()).filter(Boolean).join('·'), age = polYAge(x.minAge, x.maxAge), due = polYAplDue(x.apl);
  const aplText = due ? '신청 ~' + policyDateText(due) : '상시·기간 별도';
  return {id, name: clip(name, 90), sum: clip(x.sum, 110), kw: clip(x.kw, 60), org: clip(org, 30), rank, due, date: polDate8(String(x.mod || x.reg || '').replace(/\D/g, '').slice(0, 8)),
    sub: [clip(org, 30), cat, age, aplText].filter(Boolean).join(' · '), url: 'https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/' + id};
}
/** 확장이 받은 행들 → 목록(중복 번호 한 번). words 가 있으면 이름·키워드·설명 가운데 낱말이 하나라도 든 것만(띄어쓰기·대소문자 무시). all 이면 거르지 않는다. */
export function policyYouthScope(rows, words, all = false) {
  const ws = all ? [] : (words || []).filter(w => polFlat(w)), seen = new Set(), out = [];
  for (const raw of rows || []) {
    const r = raw && raw.rank !== undefined && raw.sub ? raw : policyYouthRow(raw);
    if (!r || seen.has(r.id)) continue;
    if (ws.length && !policyHit([r.name, r.kw, r.sum].join(' '), ws)) continue;
    seen.add(r.id); out.push(r);
  }
  return out;
}
/** 그 주제의 온통청년 목록. 청년은 모두, 다른 주제는 낱말이 든 것만. 청소년은 24세가 넘어야 신청하는 것(만 25~39세 등)도 뺀다. */
export function policyYouthTopic(rows, topic) {
  const list = policyYouthScope(rows, policyNeed(topic).concat(topic.news || []), topic.id === 'young');
  return topic.id === 'youth' ? list.filter(r => { const m = / 만 (\d+)(?:~\d+세|세 이상)/.exec(r.sub); return !m || +m[1] <= 24; }) : list;
}
/** 확장 응답 → {ok, total, rows(받아 둘 줄), msg}. 오류 이름을 한국어로. */
export function policyYouthParse(res) {
  const r = res && typeof res === 'object' ? res : null;
  if (!r) return {ok: false, total: 0, rows: [], msg: '확장이 응답하지 않았습니다.'};
  if (!r.ok) {
    const e = String(r.error || '');
    const msg = e === 'no-extension' ? '확장 프로그램이 응답하지 않습니다. GW 비서 확장을 최신 판으로 바꿔 주세요.' : e === 'timeout' ? '온통청년이 늦게 응답해 멈췄습니다.' : /^http-(\d+)$/.test(e) ? '온통청년 응답 오류(' + e.slice(5) + ')' : e === 'bad-key' ? '온통청년 인증키 모양이 아닙니다.' : e === 'disconnected' ? '확장 연결이 끊겼습니다.' : e.startsWith('api-') ? '온통청년이 오류를 돌려 줬습니다(' + e.slice(4) + ').' : '온통청년 자료를 조회하지 못했습니다.';
    return {ok: false, total: 0, rows: [], msg};
  }
  const rows = (Array.isArray(r.rows) ? r.rows : []).map(policyYouthRow).filter(Boolean);
  return {ok: true, total: Number(r.total) || rows.length, rows};
}

// ---------- v1.202 부처 입법예고·부천시의회 의안·보조금통합포털 공모(확장이 읽어 온 목록) ----------
const POL_SRC_ERR = {'no-extension': '확장 프로그램이 응답하지 않습니다. GW 비서 확장을 최신 판으로 바꿔 주세요.', timeout: '응답이 늦어 멈췄습니다.', 'bad-shape': '사이트의 표 모양이 바뀌어 읽지 못했습니다.', 'too-big': '자료가 너무 커서 읽지 못했습니다.', 'bad-word': '이 주제 낱말로는 찾을 수 없습니다(한글·영문·숫자 20자까지).', disconnected: '확장 연결이 끊겼습니다.'};
const polSrcRows = (res, f) => { const r = res || {}, e = String(r.error || ''); return r.ok && Array.isArray(r.rows) ? {ok: true, total: Number(r.total) || 0, rows: r.rows.map(f).filter(Boolean)} : {ok: false, total: 0, rows: [], msg: POL_SRC_ERR[e] || (/^http-\d+$/.test(e) ? '사이트 응답 오류(' + e.slice(5) + ')' : '자료를 조회하지 못했습니다.')}; };
const polStr = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n), polD8 = v => polDate8(String(v ?? '').replace(/\D/g, '').slice(0, 8));
/** 부처 입법예고: 국회 입법예고와 같은 줄 모양(date·due 는 의견 마감일, from 은 접수 시작일). */
export const policyMnoticeParse = res => polSrcRows(res, r => { const id = String(r.id || ''), name = polStr(r.name, 200), due = polD8(r.due); return /^\d+$/.test(id) && name && due ? {id, name, date: due, due, from: polD8(r.from), sub: [r.org, r.kind].map(x => polStr(x, 40)).filter(Boolean).join(' · '), url: 'https://opinion.lawmaking.go.kr/gcom/ogLmPp/' + id} : null; });
/** 지금 부천시의회 대수: 10대가 2026년 7월에 시작했고 4년마다 바뀐다. */
export const policyCouncilTerm = today8 => { const d = polDate8(today8); return d ? 10 + Math.floor(((+d.slice(0, 4) - 2026) * 12 + +d.slice(4, 6) - 7) / 48) : 0; };
export const policyCouncilParse = res => polSrcRows(res, r => (r.no && r.name ? {id: polStr(r.th, 160) + '-' + polStr(r.no, 160), ...Object.fromEntries(['th', 'no', 'kind', 'name', 'by', 'date', 'com', 'comR', 'plen', 'plenR'].map(k => [k, polStr(r[k], 160)]))} : null));
// 재단 운영 시설 이름(ours)에서 견줄 말: '부천시'를 뗀 이름 전체, 그리고 고유 이름 바로 뒤에 '청소년'이 붙은 것('예시내청소년센터' → '예시내청소년', '예시내동청소년'). 동네 이름과 '청소년'이 따로 든 의안은 재단 것이라고 하지 않는다.
const polOursNeed = ours => (ours || []).flatMap(n => { const s = polFlat(n).replace(/^부천(시립|시)?/, ''), core = s.replace(/여성|아동|청소년|수련관|수련원|문화의집|센터|야영장|유스호스텔/g, ''); return [...(s.length > 4 ? [s] : []), ...(core.length > 1 ? [core + '청소년', core + '동청소년'] : [])]; });
/** 제목에 주제 낱말이 든 의안과 재단 관련 의안(tag '재단': 재단 이름, 청소년센터, 받아 둔 재단 운영 시설 이름). 재단 것이 먼저, 그다음 최신순. */
export const policyCouncilScope = (rows, words, ours, need = ['여성청소년재단', '청소년센터', ...polOursNeed(ours)]) => policyFeedSort('council', (rows || []).map(r => ({...r, tag: policyHit(r.name, need) ? '재단' : ''})).filter(r => r.tag || policyHit(r.name, words)).map(r => ({id: r.th + '-' + r.no, name: r.name, date: r.date, tag: r.tag,
  sub: [r.kind, r.com, r.plenR ? '본회의 ' + r.plenR + (r.plen ? '(' + policyDateText(r.plen) + ')' : '') : r.comR ? '위원회 ' + r.comR : '처리 전', r.by ? r.by + ' 발의' : ''].filter(Boolean).join(' · '), url: 'https://council.bucheon.go.kr/assembly/bill/bill.do?sTh=' + encodeURIComponent(r.th) + '&subject=' + encodeURIComponent(r.name)})));
// 다른 시·도, 시·군·구가 자기 지역에 내는 공모는 신청할 수 없어 뺀다(경기도 본청과 부천시만 남긴다). 중앙부처·공공기관·민간 보조사업자 것은 남긴다.
const POL_SIDO = /^(서울특별시|(부산|대구|인천|광주|대전|울산)광역시|세종특별자치시|경기도|(강원|충청[남북]|전라[남북]|경상[남북]|전북|제주)(특별자치)?도)/, POL_SGG = /^[가-힣]{1,4}[시군구](?=[\s(]|청|$)/;
// 다른 지역 진흥원·농협 등이 그 지역 사업으로 낸 것(기관 유형은 지자체가 아니다)도 뺀다: 이름이 '2026년 ○○시 …'로 시작하거나, 지역 이름으로 시작하는 진흥원·재단·센터.
const POL_FAR_NAME = /^(?:\d{2,4}년?도?\s*)?(?!부천시|서울시)[가-힣]{2}[시군]\s/, POL_FAR_ORG = /^(?:\(재\)|재단법인\s*)?(?:서울|부산|대구|인천|광주|대전|울산|세종|강원|충북|충남|전북|전남|경북|경남|제주).*(?:진흥원|재단|센터|테크노파크)$/;
export const policyGrantFar = (name, org) => POL_FAR_NAME.test(String(name || '')) || POL_FAR_ORG.test(String(org || '').trim());
export const policyGrantLocal = (org, type) => (/기초|광역/.test(type) || POL_SIDO.test(org) || POL_SGG.test(org) ? /^(경기도\s*)?부천시|^경기도(?!\s*[가-힣]+[시군](?=[\s(]|청|$))/.test(org) : true);
/** 보조금통합포털 접수 중 공모 → {id, name, org, from, due, time, date(등록일, 없으면 접수 시작일), url}. '기관자체(AI)' 는 원문 주소를 확인하지 못해 목록 화면으로 연다. */
export const policyGrantParse = res => polSrcRows(res, r => { const id = String(r.id || ''), name = polStr(r.name, 160), org = polStr(r.org, 60); return /^[0-9A-Za-z]+$/.test(id) && name && policyGrantLocal(org, String(r.type || '')) && !policyGrantFar(name, org) ? {id, name, org, from: polD8(r.from), due: polD8(r.due), time: polStr(r.time, 5), date: polD8(r.reg) || polD8(r.from),
  url: 'https://www.bojo.go.kr/' + (/AI/.test(r.by) ? 'da/getDA001200View.do' : 'bojo.do?popShareUrl=/ia/getIA005100Popup.do?&bsnsyear=&wdrLcgvCode=&labSfrndCode=&manageBsnsId=&nttId=' + id + '&pid=POPUP&title=%EA%B3%B5%EB%AA%A8%EC%A0%95%EB%B3%B4')} : null; });
/** 이름에 주제 낱말이 든 공모(tag '주제', 기관 이름은 보지 않는다. 부천시 공고만 담당부서도 본다)를 앞에, 나머지도 마감순으로. 같은 이름·기관·마감은 한 줄이고, 보조금통합포털에도 올라온 부천시 공고는 자격·기한이 있는 부천시 것만 남긴다. */
// now: 지금 시각('HH:MM'). 주면 오늘 마감 가운데 시각이 지난 것을 뺀다. id: 기본 주제의 id. 주면 주제 판정을 policyGrantTopics 하나로 해 첫 화면·왼쪽 메뉴 숫자와 공모 화면의 주제별 건수가 같아진다.
export function policyGrantScope(rows, words, today8, id = '', now = '') {
  const seen = new Set(), t8 = polDate8(today8), open = policyFeedSort('grant', rows || [], t8).filter(r => !(now && r.by !== 'post' && r.due === t8 && /^\d\d:\d\d$/.test(r.time || '') && r.time <= now)); // 끝난 것을 먼저 빼야 지난 공고가 새 공모를 지우지 않는다
  // 같은 공고: 이름(연도·'공고' 같은 말 빼고)이 같고, 적힌 연도가 다르지 않고, 기한이 같거나 한쪽 기한을 모를 때. 신청기간을 확인한 쪽을 남긴다.
  const same = n => polFlat(n).replace(/\d{4}년도?|부천시|공고|모집|공모|계획/g, ''), year = n => (/(20\d\d)년/.exec(n) || [])[1] || '', twin = (c, r) => /부천/.test(r.org) && same(c.name) === same(r.name) && (!year(c.name) || !year(r.name) || year(c.name) === year(r.name)) && (c.by === 'post' || !r.due || (c.due === r.due && (!c.time || !r.time || c.time === r.time)));
  const city = open.filter(r => r.src === 'city'), portal = open.filter(r => r.src !== 'city'), known = c => c.by !== 'post';
  const keep = [...city.filter(c => known(c) || !portal.some(r => r.due && twin(c, r))), ...portal.filter(r => !city.some(c => twin(c, r) && (known(c) || !r.due)))];
  return policyFeedSort('grant', keep.filter(r => { const k = [r.name, r.org, r.due].join('|'); return !seen.has(k) && seen.add(k); }).map(r => ({...r, tag: (id ? policyGrantTopics(r).includes(id) : policyHit(r.src === 'city' ? [r.name, r.org, r.who].join(' ') : r.name, words)) ? '주제' : '', state: policyGrantState(r, t8),
    sub: [r.from > t8 && r.by !== 'post' ? '접수 예정(' + policyDateText(r.from) + '부터)' : '', policyGrantTerm(r), r.org, r.who ? '대상 ' + r.who : ''].filter(Boolean).join(' · ')})), t8);
}

// ---------- v1.279 부천시 누리집 고시·공고(확장이 읽어 온 목록과 본문) ----------
// 목록의 기간은 '게재기간'이지 신청기간이 아니다. 본문에서 신청기간을 찾으면 그것을 마감(by 'doc')으로, 못 찾으면 게재 종료일(by 'post')로 두고 화면에 그 사실을 적는다.
const POL_CITY_END = /결과|선정자|체결|취소|마감\s*공고|공시|현황|명단|평가/, POL_CITY_ORG = /(?:운영|수탁|위탁|추진|수행|제공|참여|보조|협력)\s*(?:기관|단체|업체|법인|사업자)|참[여가]\s*기업|(?:기관|단체|법인|기업)\s*(?:을\s*)?모집/;
const POL_CITY_SEAT = /통장|위원(?!회)|위원\s*모집|강사|변호사|감리자|자문단|전문가|서포터|기자단|참[여가]자|신청자|수강생|교육생|훈련생|이용자|입주자|대상자|회원|봉사자|[가-힣]*가정\s*모집|명칭|슬로건/, POL_CITY_CALL = /모집|공모|지원\s*사업|보조금|수탁|위탁|기금/;
/** 공고 제목으로 가른 종류: law(입법예고) | call(기관·단체가 신청할 모집·공모) | seat(위원·참여자처럼 개인을 모집) | etc(결과·알림). 신청하는 쪽이 기관이라고 적혀 있으면 그것을 먼저 본다. */
export const policyCityKind = name => { const s = String(name || ''); return /입법\s*예고/.test(s) ? 'law' : POL_CITY_END.test(s) ? 'etc' : POL_CITY_ORG.test(s) && POL_CITY_CALL.test(s) ? 'call' : POL_CITY_SEAT.test(s) ? 'seat' : POL_CITY_CALL.test(s) ? 'call' : 'etc'; };
export const POLICY_CITY_KIND = {law: '입법예고', call: '모집·공모', seat: '개인·위원 모집', etc: '알림'};
export const policyCityUrl = id => 'https://www.bucheon.go.kr/site/program/gosi/view?menuid=148002003001&ancmt_mgt_no=' + encodeURIComponent(id);
export const policyCityParse = res => polSrcRows(res, r => { const id = String(r.id || ''), name = polStr(r.name, 200), date = polD8(r.date); return /^\d{1,12}$/.test(id) && name && date ? {id, no: polStr(r.no, 60), name, org: '부천시' + (r.org ? ' ' + polStr(r.org, 40) : ''), date, from: polD8(r.from) || date, due: polD8(r.due), kind: policyCityKind(name)} : null; });
/** 본문을 읽어 볼 공고: 게재 중이거나 최근에 올라온 모집·공모, 최신순. 게재가 끝났어도 신청은 받고 있을 수 있어 빼지 않는다. 상한을 넘긴 수는 부르는 쪽이 알린다. */
export const POLICY_CITY_ASK = 40;
export const policyCityAsk = rows => (rows || []).filter(r => r.kind === 'call').sort((a, b) => b.date.localeCompare(a.date));
// '2026. 12. 28.(월) ~ 2027. 1. 18.(월) 18:00', '12. 23. ~ 1. 13.'처럼 적힌 기간 → {from, due, time}. 하나로 정할 수 없으면(끝나는 날 없음, 1차·2차처럼 기간이 둘) null.
// 연도가 없으면 공고일과 가장 가까운 해로 본다(1월 공고의 '12. 23. ~ 1. 13.'은 지난해 12월부터).
const POL_HM = '(?:(오전|오후|낮)\\s*)?(\\d{1,2})\\s*(?::\\s*(\\d\\d)|시(?:\\s*(\\d{1,2})\\s*분)?)', POL_HM_RE = new RegExp('(?<!\\d)' + POL_HM + '(?:\\s*[~∼～〜-]\\s*' + POL_HM + ')?');
function polTermOf(text, base8) {
  const s = String(text || ''), ds = [...s.matchAll(/(?:(20\d\d)\s*[.년-]\s*)?(\d{1,2})\s*[.월-]\s*(\d{1,2})\s*(?:[.일]|(?=\s*\())/g)].filter(m => +m[2] >= 1 && +m[2] <= 12 && +m[3] >= 1 && +m[3] <= 31);
  const cut = s.search(/[~∼～〜–]|부터/), pre = cut < 0 ? [] : ds.filter(m => m.index < cut), post = cut < 0 ? ds : ds.filter(m => m.index > cut), end = post[0], b = polDate8(base8);
  if (!end || pre.length > 1 || (cut < 0 && !/까지|마감|기한/.test(s))) return null;
  for (let i = 1; i < post.length - 1; i++) if (/[~∼～〜–]|부터/.test(s.slice(post[i].index, post[i + 1].index))) return null;
  const p2 = n => String(n).padStart(2, '0'), at = (m, y) => y + p2(m[2]) + p2(m[3]), near = m => (b ? [-1, 0, 1].map(k => at(m, String(+b.slice(0, 4) + k))).sort((x, y) => Math.abs(policyDday(x, b)) - Math.abs(policyDday(y, b)))[0] : '');
  const from = pre[0] ? (pre[0][1] ? at(pre[0], pre[0][1]) : end[1] ? [at(pre[0], end[1]), at(pre[0], String(+end[1] - 1))].find(x => x <= at(end, end[1])) || '' : near(pre[0])) : '';
  let due = end[1] ? at(end, end[1]) : from ? at(end, from.slice(0, 4)) : near(end);
  if (!end[1] && from && due < from) due = at(end, String(+from.slice(0, 4) + 1)); // 해를 넘기며 연도를 적지 않은 것
  if (!due || (from && due < from)) return null;
  const tail = s.slice(end.index + end[0].length, post[1] ? post[1].index : undefined).split(/\s\/\s|발표|심사|선정/)[0], hm = POL_HM_RE.exec(tail), h = hm && (hm[6] ? hm.slice(5, 9) : hm.slice(1, 5)), pm = h && (h[0] || (hm[6] && hm[1])), hour = h ? +h[1] + (/오후|낮/.test(pm || '') && +h[1] < 12 && !(pm === '낮' && +h[1] > 6) ? 12 : 0) : 0; // 시각은 끝나는 날에 붙은 것만(다음 날짜나 다른 일정의 시각은 아니다)
  return {from, due, time: h && hour <= 24 ? p2(hour) + ':' + p2(h[2] || h[3] || 0) : ''};
}
const POL_DOC_LABEL = /^\s*(?:[□○◦ㅇ❍●■▶※*\-·•]|\(?[0-9]{1,2}[.)]|\(?[가-하][.)]|[①-⑳])?\s*([가-힣][가-힣·\s및]{1,16}?)\s*[:：]\s*(.*)$/;
/** 공고 본문 → {who(지원 대상), money(지원 금액), from, due, time}. 적혀 있지 않은 것은 빈 값(지어내지 않는다). */
export function policyCityDoc(text, base8) {
  const lines = String(text || '').split('\n').map(x => x.trim()).filter(Boolean), out = {who: '', money: '', from: '', due: '', time: ''};
  let rank = 0; // '신청기간'처럼 접수만 적은 항목이 '공고 및 접수기간'보다 먼저다
  for (let i = 0; i < lines.length; i++) {
    const bare = /^\s*(?:\(?[0-9]{1,2}[.)]|\(?[가-하][.)]|[□○◦ㅇ❍■▶])\s*([가-힣][가-힣·\s및]{1,16})$/.exec(lines[i]), m = POL_DOC_LABEL.exec(lines[i]) || (bare ? [0, bare[1], ''] : null);
    if (!m) continue;
    const label = m[1].replace(/\s+/g, ''), more = [];
    if (!m[2].trim()) for (let k = i + 1; k < lines.length && more.length < 3 && /^(?:[-·•∙*○◦ㅇ▪]|[가-하][.)])/.test(lines[k]) && !(bare && /^[가-하]/.test(lines[i])) && !POL_DOC_LABEL.test(lines[k]); k++) more.push(lines[k].replace(/^(?:[-·•∙*○◦ㅇ▪]|[가-하][.)])\s*/, ''));
    const val = polStr(m[2].trim() || more.join(' / '), 300).replace(/\s*[(（,·/]?\s*(?:문의|담당자?|연락처)\s*(?:처|:|：|\s).*$/, ''); // 담당자 이름·연락처는 담지 않는다
    if (!val) continue;
    if (!out.who && /^(지원|신청|공모|참여|모집|응모|사업)?(대상|자격)(자|기관|단체)?$|^(지원|신청|공모|참여|응모)(대상|자격)/.test(label)) out.who = polStr(val, 140);
    else if (!out.money && /^(총)?(지원|보조|사업)(금액|규모|예산|비|한도)$|^지원금$/.test(label)) out.money = polStr(val, 80);
    else if (rank < (/공고/.test(label) ? 1 : 2) && /(접수|신청|공모|모집|응모|제출)(기간|기한|일시|일정|마감)|공고및(접수|신청)|(접수|신청)및공고|^(공모|신청|모집)접수$/.test(label)) { const t = polTermOf(val, base8); rank = /공고/.test(label) ? 1 : 2; Object.assign(out, t || {from: '', due: '', time: ''}); }
  }
  return out;
}
/** 본문에서 읽은 것을 목록 줄에 붙인다. 신청기간이 게재 시작보다 앞서 끝나면 잘못 읽은 것으로 보고 쓰지 않는다. */
export const policyCityMerge = (r, d) => { const ok = d && d.due && d.due >= r.from; return {...r, kind: d && /^(?:관심\s*있는\s*)?(?:시민|국민|주민|누구나)/.test(d.who) && !/단체|기관|법인|기업|자치회|협의회|조합/.test(d.who) ? 'seat' : r.kind, who: (d && d.who) || '', money: (d && d.money) || '', by: ok ? 'doc' : 'post', ...(ok ? {from: d.from || r.from, due: d.due, time: d.time, post: r.due} : {})}; };
/** 모집·공모 공고를 공모사업 목록의 줄로. 기간을 모르는 것은 넣지 않는다. */
export const policyCityGrants = rows => (rows || []).filter(r => r.kind === 'call' && r.due).map(r => ({id: 'bc' + r.id, name: r.name, org: r.org, from: r.from, due: r.due, time: r.time || '', date: r.date, url: policyCityUrl(r.id), src: 'city', no: r.no, by: r.by || 'post', who: r.who || '', money: r.money || ''}));
/** 부천시 공고 탭: 제목이나 담당부서에 주제 낱말이 든 것, 최신순. 동마다 같은 제목으로 올린 공고는 가장 최근 것 하나만. */
export const policyCityScope = (rows, words, seen = new Set()) => policyFeedSort('city', (rows || []).filter(r => policyHit(r.name + ' ' + r.org, words)).sort((a, b) => b.date.localeCompare(a.date)).filter(r => { const k = polFlat(r.name).replace(/[^가-힣0-9a-z]|안내|공고/g, ''); return !seen.has(k) && seen.add(k); }).map(r => ({id: r.id, name: r.name, date: r.date, from: r.from, due: r.due, kind: r.kind, org: r.org, tag: '', url: policyCityUrl(r.id), sub: [POLICY_CITY_KIND[r.kind], r.org, r.due ? (r.by === 'doc' ? '신청 ~' : '게재 ~') + policyDateText(r.due) : '', r.no].filter(Boolean).join(' · ')})));
// ---- 공모를 대상·분야별로 나눠 보기 ----
// 공모 제목은 법률안 이름과 말이 달라(예: '꿈의 전통예술단', '고용평등상담실') 주제 낱말에 공모에서 쓰는 말을 더한다. 너무 흔한 말(지역·교육·환경)은 넣지 않는다.
const POL_GRANT_MORE = {youth: ['학교 밖', '학교밖', '방과후', '수련활동', '꿈드림'], young: ['대학생', '사회초년생'], child: ['어린이', '유아', '아이돌봄', '돌봄교실'], women: ['양성평등', '고용평등', '경력단절', '경력보유', '가정폭력', '성폭력'], family: ['이주민', '결혼이민', '귀환여성', '이주배경', '아이돌봄'], disab: ['발달장애'], senior: ['시니어', '치매', '경로'],
  edu: ['평생학습', '학교 밖', '학교밖', '문해'], job: ['취업', '스타트업', '소상공인', '사회적기업'], care: ['고독사', '1인가구', '1인 가구'], health: ['심리', '중독', '마음건강'], safety: ['피해자', '피해지원', '이용자보호', '성범죄'], culture: ['예술', '문예', '공연', '전시', '영화', '축제', '콘텐츠'], rights: ['참여권', '차별'], housing: ['임대', '집수리'], local: ['마을', '주민', '도시재생'], ai: ['AI', '데이터', '소프트웨어', '스마트'], climate: ['에너지', '자원순환', '친환경']};
/** 공모 한 건이 해당하는 기본 주제 id 들. 제목을 보고, 부천시 공고는 담당부서와 지원 대상도 본다. */
export function policyGrantTopics(r) {
  const hay = [r && r.name, ...(r && r.src === 'city' ? [r.org, r.who] : [])].filter(Boolean).join(' ');
  return policyTopicAll().filter(t => policyHit(hay, [...t.words, ...(t.gw || []), ...(POL_GRANT_MORE[t.id] || [])])).map(t => t.id);
}
/** 어디서 낸 공모인지: bucheon(부천시) | gyeonggi(경기도) | nation(중앙·공공기관·민간). */
export const policyGrantArea = r => (/부천/.test((r && r.org) || '') ? 'bucheon' : /^경기/.test((r && r.org) || '') ? 'gyeonggi' : 'nation');
export const POLICY_GRANT_AREAS = [['', '전체 지역'], ['bucheon', '부천시'], ['gyeonggi', '경기도'], ['nation', '전국·중앙']];
/** 공모 화면: 고른 주제(facet: 주제 id | 'all' | 'custom')와 지역(area)의 목록, 대상·분야 묶음별 건수, 지역별 건수. 건수는 서로 다른 쪽의 거르기를 반영해 누르면 그만큼 나온다.
 *  rows 는 policyGrantScope 결과(tag = 지금 주제). custom 은 직접 입력 주제라 tag 로 본다. */
export function policyGrantFacets(rows, facet, area, today8) {
  const live = policyFeedSort('grant', rows || [], today8).map(r => ({...r, topics: policyGrantTopics(r), area: policyGrantArea(r)}));
  const inT = r => facet === 'all' || (facet === 'custom' ? !!r.tag : r.topics.includes(facet)), inA = r => !area || r.area === area;
  const name = id => (policyTopicAll().find(t => t.id === id) || {label: ''}).label, inArea = live.filter(inA), inTopic = live.filter(inT);
  return {rows: inTopic.filter(inA).sort((a, b) => (a.due || '9').localeCompare(b.due || '9') || a.name.localeCompare(b.name)), total: inArea.length, custom: inArea.filter(r => r.tag).length,
    groups: POLICY_TOPIC_GROUPS.map(([label, ids]) => ({label, items: ids.map(id => ({id, label: name(id), n: inArea.filter(r => r.topics.includes(id)).length}))})), areas: POLICY_GRANT_AREAS.map(([id, label]) => ({id, label, n: id ? inTopic.filter(r => r.area === id).length : inTopic.length}))};
}
/** 신청 마감까지 남은 날. 게재 종료일만 아는 공고는 마감을 모르는 것이므로 null. */
export const policyGrantDday = (r, today8) => (!r || r.by === 'post' ? null : policyDday(r.due, today8));
/** 공모 한 줄의 기한 문구. 게재 종료일을 신청 마감처럼 말하지 않는다. */
export const policyGrantTerm = r => (!r || !r.due ? '마감일 표시 없음' : r.by === 'post' ? '게재 ~' + policyDateText(r.due) + '(신청 기한은 공고문 확인)' : '접수 ~' + policyDateText(r.due) + (r.time ? ' ' + r.time : ''));
export const policyGrantState = (r, today8) => { const t = polDate8(today8); return !r || !t ? '' : r.by === 'post' ? '기한 확인 필요' : r.due && r.due < t ? '마감' : r.from && r.from > t ? '접수 예정' : r.due ? '접수 중' : '기한 확인 필요'; };

// ---------- v1.279 부천 지역 지표와 본예산(공개 원문을 사람이 읽고 대조한 집계표, 2026-12-30 확인) ----------
// 실시간 조회가 아니다. 값마다 기준 시점·모집단·원문 주소를 함께 두고, next(다음 자료가 나올 만한 때, YYYYMM)가 지나면 화면이 '새 자료 확인 필요'라고 알린다.
// 고칠 때: 원문 표에서 값을 다시 읽고 val·prev·at·pop·url 을 한꺼번에 바꾼다. 부천시 값이 직접 나오는 표만 쓴다(경기도·전국 값을 부천 것으로 쓰지 않는다).
const POL_BC_BASIC = 'https://stat.bucheon.go.kr/site/program/board/webzineboard/view?menuid=175002&pagesize=10&boardtypeid=28614&boardid=1204249';
export const POLICY_BC_STATS = [
  {id: 'emp', label: '고용률', unit: '%', dec: 1, val: 59.0, f: 52.0, m: 66.5, at: '2026년 상반기', prev: 58.6, prevAt: '2025년 하반기', pop: '15세 이상 인구 가운데 취업자', src: '국가데이터처 지역별고용조사', url: 'https://kosis.kr/statHtml/statHtml.do?conn_path=I2&orgId=101&tblId=INH_1ES3A02S_03', note: '앞 값은 직전 반기라 계절 차이가 섞일 수 있습니다', topics: ['women', 'family', 'job', 'care', 'young'], next: '202703'},
  {id: 'lab', label: '경제활동참가율', unit: '%', dec: 1, val: 61.0, f: 53.1, m: 69.3, at: '2026년 상반기', prev: 60.9, prevAt: '2025년 하반기', pop: '15세 이상 인구 가운데 취업자와 실업자', src: '국가데이터처 지역별고용조사', url: 'https://kosis.kr/statHtml/statHtml.do?orgId=101&tblId=INH_1ES3A02S_02', note: '앞 값은 직전 반기라 계절 차이가 섞일 수 있습니다', topics: ['women', 'job'], next: '202703'},
  {id: 'head', label: '여성가구주 가구 비율', unit: '%', dec: 1, val: 35.14, at: '2024년', prev: 34.52, prevAt: '2023년', pop: '일반가구 322,370가구 가운데 113,284가구', src: '부천시 기본통계(인구총조사)', url: POL_BC_BASIC, note: '1인 가구를 포함하고 집단가구·외국인 가구는 뺀 값입니다', topics: ['women', 'family', 'care'], next: '202712'},
  {id: 'fear', label: '밤에 동네 골목길이 두렵다', unit: '%', dec: 1, val: 29.2, f: 46.9, m: 10.8, at: '2026년', prev: 29.6, prevAt: '2024년', pop: '부천시 사회조사 응답자', src: '2026년 부천시 사회조사', url: 'https://stat.bucheon.go.kr/site/program/board/webzineboard/view?menuid=175002&pagesize=10&boardtypeid=28614&boardid=1218596', note: "'두려운 편이다'와 '매우 두렵다'를 더한 값입니다(표본조사)", topics: ['women', 'safety', 'youth', 'rights'], next: '202812'},
  {id: 'stu', label: '초·중·고 학생 수', unit: '명', dec: 0, val: 67621, f: 33127, m: 34494, at: '2025년 4월', prev: 70057, prevAt: '2024년 4월', pop: '부천시 초·중·고등학교 학생(유치원·대학·특수학교 제외)', src: '부천시 기본통계(교육기본통계)', url: POL_BC_BASIC, note: '원문의 세 학교급을 더한 값입니다', topics: ['youth', 'child', 'edu'], next: '202712'},
];
// 부천시 일반회계 본예산(당초) 세출예산사업명세서, 천원. 추경·결산은 섞지 않는다. now 2027, was 2026(2027년 명세서의 전년도 예산액과 같음을 확인). old: 2026년 명세서의 이름(이름이나 범위가 달라 증감을 말하지 않는다).
export const POLICY_BC_BUDGET = {year: 2027, prev: 2026, stage: '본예산', at: '20261230', next: '202801', url: 'https://budget.bucheon.go.kr/docs/budget/depth1_1/2027/depth/3_6.pdf', rows: [
  {n: '부천여성청소년재단 출연금', d: '여성다문화과', now: 6427991, was: 6219828, pg: 216, ours: true},
  {n: '부천여성청소년재단(청소년분야) 출연금', d: '청년청소년과', now: 1239129, was: 1149507, pg: 322, ours: true},
  {n: '아이돌봄 지원', d: '여성다문화과', now: 9652088, was: 9906417, pg: 227, topics: ['women', 'family', 'child', 'care']},
  {n: '첫만남이용권 지원사업', d: '여성다문화과', now: 4875000, was: 7330000, pg: 228, topics: ['family', 'child']},
  {n: '부천시육아종합지원센터 운영', d: '아동보육과', now: 1913537, was: 1816225, pg: 257, topics: ['child', 'family']},
  {n: '일·쉼지원센터 운영', d: '여성다문화과', now: 530964, was: 511548, pg: 217, topics: ['women', 'job']},
  {n: '이주배경가족 지원', d: '여성다문화과', now: 419375, was: 240080, pg: 232, old: '다문화가족 자녀 지원', topics: ['family']},
  {n: '청소년 건강지원(여성청소년 생리용품 지원)', d: '청년청소년과', now: 357032, was: 387718, pg: 324, topics: ['youth', 'women', 'health']},
  {n: '성폭력상담소 운영', d: '여성다문화과', now: 337442, was: 326480, pg: 224, topics: ['women', 'safety']},
  {n: '경기여성 재도약 취업지원', d: '여성다문화과', now: 100000, was: 315000, pg: 217, old: '경력보유 여성 취업지원', topics: ['women', 'job']},
]};
const polStale6 = (next, t8) => !!next && polDate8(t8).slice(0, 6) >= next;
/** 이 주제의 부천 지표. diff 는 앞 시점과의 차이(%는 %p). */
export const policyBcStats = (topicId, today8) => POLICY_BC_STATS.filter(x => x.topics.includes(topicId)).map(x => { const k = 10 ** x.dec, d = Math.round((x.val - x.prev) * k) / k; return {...x, diff: d, diffText: d === 0 ? '변화 없음' : (d > 0 ? '+' : '-') + Math.abs(d).toLocaleString('ko-KR', {minimumFractionDigits: x.dec, maximumFractionDigits: x.dec}) + (x.unit === '%' ? '%p' : x.unit), stale: polStale6(x.next, today8)}; });
/** 이 주제의 예산 줄(재단 출연금은 늘 함께). diff 는 전년도 본예산 대비, 이름·범위가 달라진 사업은 null. sum 은 재단 출연금 두 건의 합. */
export function policyBcBudget(topicId, today8) {
  const b = POLICY_BC_BUDGET, own = b.rows.filter(r => r.ours), sum = k => own.reduce((a, r) => a + r[k], 0), row = r => ({...r, diff: r.old ? null : r.now - r.was, pct: r.old || !r.was ? null : (r.now - r.was) / r.was * 100});
  return {year: b.year, prev: b.prev, stage: b.stage, url: b.url, at: b.at, stale: polStale6(b.next, today8), sum: {now: sum('now'), was: sum('was')}, rows: b.rows.filter(r => r.ours || (r.topics || []).includes(topicId)).map(row)};
}
/** 부천시 누리집 '청소년시설 현황'(14개소, 2026-12-22 수정)을 유형별로 센 것. 공공데이터의 '수련시설'은 이 가운데 청소년센터만 가리킨다. */
export const POLICY_BC_YOUTH_FAC = {n: 14, at: '20261222', url: 'https://www.bucheon.go.kr/site/homepage/menu/viewMenu?menuid=148006003020007', types: [['청소년센터', 6], ['청소년카페', 3], ['쉼터', 2], ['상담복지센터', 1], ['학교밖청소년지원센터', 1], ['성문화센터', 1]]};

// ---------- v1.279 자료별 수집 상태 ----------
/** 자료 한 종류의 상태. c = 받아 둔 묶음({at, capped, notes, msg}) 또는 null, err = 마지막 오류, miss = 못 받은 까닭, maxAge = 이 시간이 지나면 '이전 자료'.
 *  ok 정상 수집 · part 일부 수집 · old 이전 자료 · fail 조회 실패 · wait 받는 중·아직 · off 미연결. 키가 있다는 것과 자료를 받았다는 것은 다르다. */
export function policySrcState(c, err, miss, now, maxAge = 26 * 3600_000) {
  const why = x => String(x || '').slice(0, 160);
  if (!c) return miss === '연결 필요' ? {k: 'off', label: '미연결', why: '인증키를 연결하면 받습니다'} : err || miss === '조회 못 함' ? {k: 'fail', label: '조회 실패', why: why(err)} : miss === '확장 확인 필요' ? {k: 'fail', label: '확장 갱신 필요', why: why(err)} : {k: 'wait', label: miss || '아직 받지 않음', why: ''};
  if (err) return {k: 'old', label: '이전 자료', why: why(err)};
  const say = (c.notes || []).concat(c.tips || []);
  if (c.capped || say.length) return {k: 'part', label: '일부 수집', why: why(say[0] || '자료가 많아 앞쪽 일부만 받았습니다')};
  return c.at && now - c.at > maxAge ? {k: 'old', label: '이전 자료', why: '받은 지 하루가 지났습니다'} : {k: 'ok', label: '정상 수집', why: ''};
}
/** 화면에 함께 밝히는 범위 밖 자료. link: 바로가기만 두는 것, none: 아직 연결하지 않은 것. */
export const POLICY_SRC_OUT = {link: ['국가통계포털 KOSIS 실시간 조회', '청소년정책연구원 원자료', '클린아이·알리오'], none: ['부천시 추경·결산', '교육지원청·경기도교육청 공고', '보탬e 접수 현황']};

// ---------- v1.196 공공·경영: 지방출자·출연기관 재무관리목표·인원현황(행정안전부 한국지역정보개발원, 공공데이터포털 15162416·15156857) ----------
// 항목 이름은 공공데이터포털 Swagger 명세(2026-12-18 확인)를 그대로 쓴다. 응답 뿌리는 openXml…-header / openXml…-body 이고, 키가 등록되지 않으면 OpenAPI_ServiceResponse 로 온다.
export const POLICY_PM_SELF = '부천시여성청소년재단'; // 공시상 이름(2026-12-18 실제 응답에서 확인)
// 같은 기관이 '재단법인 ', '(재)' 같은 앞말과 띄어쓰기만 달리 올라오므로 비교는 이 열쇠로 한다.
export const policyPmKey = name => String(name || '').replace(/^\s*(?:재단법인|사단법인|\(재\)|\(사\))\s*/, '').replace(/\s+/g, '');
export const policyPmIsSelf = (name, self = POLICY_PM_SELF) => policyPmKey(name) === policyPmKey(self);
export const policyPmPeer = name => /여성|청소년/.test(String(name || '')) && !policyPmIsSelf(name);
const PM_ENT = {amp: '&', lt: '<', gt: '>', quot: '"', apos: "'"};
const pmText = s => String(s ?? '').replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1').replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (m, e) => (e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : PM_ENT[e.toLowerCase()] ?? m)).trim();
const pmTag = (xml, name) => { const m = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i').exec(xml); return m ? pmText(m[1]) : null; };
const PM_GATE = {'30': '이 API의 활용신청이 필요합니다(공공데이터포털에서 신청하고 승인되면 같은 키로 바로 쓸 수 있습니다).', '12': '요청 주소가 맞지 않습니다. GW 비서를 최신 판으로 바꿔 주세요.', '22': '오늘 호출 한도를 넘었습니다. 내일 다시 시도해 주세요.', '31': '이 키는 사용이 중지되었습니다.', '32': '이 키로는 이 서버에서 호출할 수 없습니다(허용 IP 설정).'};
/** XML 문자열 → {ok, code, msg, total, rows:[{TAG: 값}]}. DOM 없이 읽는다(시험 가능). */
export function policyPmParse(xml) {
  const t = String(xml ?? '');
  if (!t.trim()) return {ok: false, msg: '응답이 비어 있습니다.', rows: [], total: 0};
  if (/<OpenAPI_ServiceResponse[\s>]/i.test(t)) {
    const code = pmTag(t, 'returnReasonCode') || '', raw = pmTag(t, 'returnAuthMsg') || pmTag(t, 'errMsg') || '';
    return {ok: false, code, msg: PM_GATE[code] || `${raw || '공공데이터포털 오류'}(${code || '코드 없음'})`, rows: [], total: 0};
  }
  const code = pmTag(t, 'resultCode');
  if (code === null && !/<item[\s>]/i.test(t)) return {ok: false, msg: '자료 형식을 읽지 못했습니다.', rows: [], total: 0};
  const n = Number(code);
  if (code !== null && !(n === 0 || n === 3)) return {ok: false, code, msg: `${pmTag(t, 'resultMsg') || '응답 오류'}(${code})`, rows: [], total: 0};
  const rows = [...t.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)].map(m => { const o = {}; for (const f of m[1].matchAll(/<([A-Za-z_][\w.-]*)(?:\s[^>]*)?>([\s\S]*?)<\/\1>|<([A-Za-z_][\w.-]*)\s*\/>/g)) o[f[1] || f[3]] = f[1] ? pmText(f[2]) : ''; return o; });
  return {ok: true, code: code ?? '', msg: '', total: Number(pmTag(t, 'totalCount')) || rows.length, perPage: Number(pmTag(t, 'numOfRows')) || 0, rows};
}
export const policyPmNum = v => { const s = String(v ?? '').replace(/[,\s]/g, ''); if (!s || s === '-') return null; const n = Number(s); return Number.isFinite(n) ? n : null; };
/** 재무관리목표 한 줄(명세 항목: ENT_NAME·ACCYEAR·GOAL_ACCYEAR·FINC_ASTS·FINC_LBLT·FINC_CPTL·FINC_LBLT_RT·MNGM_SLS_AMT·MNGM_SLS_PTLS·MNGM_NCMLOS). */
export const policyPmFin = r => ({name: String(r.ENT_NAME || '').trim(), year: String(r.ACCYEAR || ''), goalYear: String(r.GOAL_ACCYEAR || ''), assets: policyPmNum(r.FINC_ASTS), debt: policyPmNum(r.FINC_LBLT), capital: policyPmNum(r.FINC_CPTL), ratio: policyPmNum(r.FINC_LBLT_RT), sales: policyPmNum(r.MNGM_SLS_AMT), opProfit: policyPmNum(r.MNGM_SLS_PTLS), netIncome: policyPmNum(r.MNGM_NCMLOS)});
/** 인원현황 한 줄(AC_YEAR·ENT_NAME·IL_PERSON 일반정규직 정원·SANG_PERSON 무기계약직 정원). */
export const policyPmMem = r => ({name: String(r.ENT_NAME || '').trim(), year: String(r.AC_YEAR || ''), regular: policyPmNum(r.IL_PERSON), fixed: policyPmNum(r.SANG_PERSON)});
const pmHead = m => (m.regular || 0) + (m.fixed || 0);
// 정원 두 칸이 모두 비면 0명이 아니라 모르는 값(null)이다. 비중은 두 칸이 모두 있고 합계가 0보다 클 때만 낸다.
const pmTotal = m => (m && (Number.isFinite(m.regular) || Number.isFinite(m.fixed)) ? pmHead(m) : null);
const pmShare = m => (m && Number.isFinite(m.regular) && Number.isFinite(m.fixed) && pmHead(m) > 0 ? m.fixed / pmHead(m) : null);
/** 받은 전체 줄에서 화면에 쓸 기관만 남긴다(저장 공간 보호): 우리 재단, 이름에 여성·청소년이 든 기관, 정원 큰 상위 50곳. */
export function policyPmTrim(finRows, memRows, self = POLICY_PM_SELF) {
  const fin = (finRows || []).map(policyPmFin).filter(r => r.name), mem = (memRows || []).map(policyPmMem).filter(r => r.name);
  const keep = new Set();
  for (const r of [...fin, ...mem]) if (policyPmIsSelf(r.name, self) || policyPmPeer(r.name)) keep.add(r.name);
  for (const m of [...mem].sort((a, b) => pmHead(b) - pmHead(a)).slice(0, 50)) keep.add(m.name);
  return {fin: fin.filter(r => keep.has(r.name)), mem: mem.filter(r => keep.has(r.name)), nFin: new Set(fin.map(r => r.name)).size, nMem: new Set(mem.map(r => r.name)).size};
}
// 한 기관의 재무 줄이 여럿(목표 회계연도별)이면 목표 연도가 회계연도와 같은 줄, 없으면 가장 이른 목표 연도 줄을 쓴다.
const pmPickFin = rows => { const by = new Map(); for (const r of rows) { const a = by.get(r.name); if (!a || (r.goalYear === r.year && a.goalYear !== a.year) || (a.goalYear !== a.year && r.goalYear < a.goalYear)) by.set(r.name, r); } return [...by.values()]; };
const pmMedian = xs => { const v = xs.filter(Number.isFinite).sort((a, b) => a - b); if (!v.length) return null; const h = v.length >> 1; return v.length % 2 ? v[h] : (v[h - 1] + v[h]) / 2; };
/** 화면 데이터: scope 'peer'(우리 재단+이름에 여성·청소년) | 'top'(정원 큰 50곳). 요약은 비교 기관(우리 재단 제외) 중앙값과 견준다. */
export function policyPmView(fin, mem, scope = 'peer', self = POLICY_PM_SELF) {
  const fins = pmPickFin(fin || []), mems = mem || [];
  const topNames = new Set([...mems].sort((a, b) => pmHead(b) - pmHead(a)).slice(0, 50).map(m => m.name));
  const isSelf = n => policyPmIsSelf(n, self);
  const inScope = n => (scope === 'top' ? topNames.has(n) : isSelf(n) || policyPmPeer(n));
  const order = (a, b) => (isSelf(a.name) ? -1 : isSelf(b.name) ? 1 : 0) || a.name.localeCompare(b.name, 'ko');
  const finRows = fins.filter(r => inScope(r.name)).sort(order), memRows = mems.filter(r => inScope(r.name)).map(r => ({...r, total: pmTotal(r)})).sort(scope === 'top' ? (a, b) => b.total - a.total : order);
  const peers = n => !isSelf(n) && policyPmPeer(n), selfMem = mems.find(r => isSelf(r.name)), selfFin = fins.find(r => isSelf(r.name));
  const known = mems.filter(r => peers(r.name) && pmTotal(r) !== null), peerRatio = fins.filter(r => peers(r.name)).map(r => r.ratio).filter(Number.isFinite); // 표본이 적으면 중앙값이 뜻이 없어(부채비율은 자본잠식이면 음수) 3곳부터 낸다
  const selfHead = pmTotal(selfMem), shares = known.map(pmShare).filter(x => x !== null);
  return {rank: selfHead === null ? null : 1 + known.filter(r => pmHead(r) > selfHead).length, rankOf: known.length + (selfHead === null ? 0 : 1), selfShare: pmShare(selfMem), peerShareN: shares.length, peerShareMedian: shares.length >= 3 ? pmMedian(shares) : null, finRows, memRows, selfName: self, selfMem: selfMem ? {...selfMem, total: selfHead} : null, selfFin: selfFin || null, peerN: known.length, peerHeadMedian: pmMedian(known.map(pmHead)), peerRatioN: peerRatio.length, peerRatioMedian: peerRatio.length >= 3 ? pmMedian(peerRatio) : null};
}
// ---------- v1.196 관점별 보기 ----------
// 관점(시설·현장 / 정책·기획 / 공공·경영)마다 '보기' 탭의 이름·구성, 자료 찾기의 처음 자리·묶음 차례, 보고서 초안의 절 차례가 다르다.
// modes: [보기 id, 탭 이름, 한 줄 설명]. 보기 id 는 저장값(brief·local·library·report)을 그대로 쓴다. 공공·경영에는 지역·시설 보기가 없다.
// narr: 이 관점의 해석 문장·초안에 남길 문장 id(없으면 모두). 공공·경영에는 부천시 인구·지원 서비스·시설 문장이 맞지 않아 입법·정부 발표만 남긴다.
// tab: 이 관점으로 바꿀 때 자료 찾기가 처음 여는 종류. cats: 자료 묶음 차례. local: 지역 보기의 처음 칸. order: 보고서 초안에서 앞세우는 절.
export const POLICY_ROLES = [
  {id: 'field', name: '시설·현장', modes: [['brief', '금일 확인', '마감이 가까운 입법예고와 새 자료, 부천시 지원 현황을 한눈에 봅니다'], ['local', '시설·지원', '부천시 현장 자료·지원 서비스·자치법규'], ['library', '지원·자료', '지원 서비스·공모사업·현장 자료를 먼저 보여 줍니다'], ['insight', '분석 모음', '법률안 흐름·처리 단계·마감·주제 비교와 쓰임별 자료, 지난 자료를 모아 봅니다'], ['report', '현장 보고', '현장 사례와 지원 연계를 앞세운 보고서 초안을 만듭니다']], tab: 'benefit', cats: ['support', 'law', 'gov', 'stat'], local: 'found', order: ['field', 'support', 'stat', 'trend', 'law']},
  {id: 'plan', name: '정책·기획', modes: [['brief', '정책 흐름', '법률안 추이·처리 현황·입법예고 마감과 주제 비교를 봅니다'], ['local', '지역·인구', '부천시와 경기도 시·군의 연령별 인구 변화'], ['library', '법령·자료', '입법예고·법률안·법령·자치법규를 먼저 보여 줍니다'], ['insight', '분석 모음', '첫 화면보다 자세한 표와 문장, 주제 비교, 지난 자료를 모아 보고서에 담습니다'], ['report', '기획 보고', '법적 근거와 입법 동향을 앞세운 보고서 초안을 만듭니다']], tab: 'notice', cats: ['law', 'gov', 'stat', 'support'], local: 'pop', order: ['law', 'trend', 'stat', 'support', 'field']},
  {id: 'public-management', name: '공공·경영', modes: [['brief', '경영 비교', '우리 재단과 지방 출자·출연기관의 정원·재무 공시를 견줍니다'], ['library', '규정·근거', '출자·출연 기관 운영에 쓰는 법령·조례·행정규칙·해석'], ['insight', '분석 모음', '출자·출연 기관 관련 법률안의 흐름·처리 단계·마감과 지난 자료를 모아 봅니다'], ['report', '경영 보고', '경영 비교 요약과 근거를 묶은 보고서 초안을 만듭니다']], tab: 'law', cats: ['law', 'gov'], local: '', order: ['mgmt', 'law', 'trend', 'stat', 'support', 'field'], narr: ['bill', 'status', 'notice', 'petition', 'gov']},
];
export const policyRole = id => POLICY_ROLES.find(r => r.id === id) || POLICY_ROLES[0];
export const policyRoleOk = id => POLICY_ROLES.some(r => r.id === id);
export const policyRoleNorm = id => (policyRoleOk(id) ? id : POLICY_ROLES[0].id);
/** 그 관점에 있는 보기만 허용한다. 없는 보기(공공·경영의 지역·시설 등)는 '오늘의 동향'으로. */
export const policyModeFit = (role, mode) => (policyRole(role).modes.some(m => m[0] === mode) ? mode : 'brief');
export const policyModeLabel = (role, mode) => (policyRole(role).modes.find(m => m[0] === mode) || [0, ''])[1];
/** 보기의 한 줄 설명. 주제를 주면 시설·현장 관점의 설명에 그 주제에서 실제로 보이는 자료 이름을 쓴다. */
export function policyModeHint(role, mode, topic) {
  const r = policyRole(role), hint = (r.modes.find(m => m[0] === mode) || [0, '', ''])[2];
  if (!topic || r.id !== 'field') return hint;
  const field = policyFieldFor(topic.id, topic.words), name = id => (POLICY_FEEDS[id] || {label: {facility: '청소년 시설', cert: '인증 프로그램'}[id] || (field && field.label)}).label;
  if (mode === 'library') return policyLibCats(role, policyTabsFor(topic)).find(c => c[0] === 'support')?.[2].map(name).join(', ').concat(' 순으로 먼저 보여 줍니다') || hint;
  return mode === 'local' && policyTabOk(topic, 'facility') ? '부천시 청소년 시설·인증 프로그램·지원 서비스·자치법규' : hint;
}
// 자료 찾기의 묶음(화면 이름, 들어 있는 종류). 관점이 차례를 정한다('전체 최신'은 늘 맨 앞).
export const POLICY_LIB_CATS = [['all', '전체 최신', ['all']], ['support', '지원·현장', ['benefit', 'grant', 'city', 'ythp', 'facility', 'cert', 'field']], ['law', '법령·입법예고·조례', ['notice', 'mnotice', 'ordin', 'council', 'bill', 'law', 'rule', 'expc']], ['gov', '정부·연구', ['gov', 'report', 'petition']], ['stat', '통계·조사', ['stat', 'survey', 'kyci']]];
// 지원 묶음의 이름은 그 주제에서 보이는 종류를 따른다: 시설·인증이 있으면(청소년) 지원·시설·인증, 온통청년이 있으면(청년) 지원·청년·현장, 나머지는 지원·현장.
const polSupportName = has => (has.has('facility') ? '지원·시설·인증' : has.has('ythp') ? '지원·청년·현장' : '지원·현장');
/** tabIds: 그 주제에서 보이는 종류. 관점의 차례로 늘어놓고, 비는 묶음은 뺀다. */
export function policyLibCats(role, tabIds) {
  const has = new Set(tabIds || []), order = ['all', ...policyRole(role).cats];
  const rank = id => (order.includes(id) ? order.indexOf(id) : order.length);
  return POLICY_LIB_CATS.map(([id, name, ids]) => [id, id === 'support' ? polSupportName(has) : name, ids.filter(x => has.has(x))]).filter(([, , ids]) => ids.length).sort((a, b) => rank(a[0]) - rank(b[0]));
}
/** 관점을 바꿀 때 자료 찾기가 처음 여는 종류(그 주제에 없으면 '전체 최신'). */
export const policyRoleTab = (role, topic) => policyTabFit(topic, policyRole(role).tab);
const pmFmtN = x => String(Math.round(x)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
/** 경영 비교 해석 문장. v = policyPmView 결과, o = {memYear, nFin}. 기준을 문장에 적는다. */
export function policyPmNarr(v, o = {}) {
  const out = [], yr = o.memYear ? o.memYear + '년 ' : '';
  if (!v || !v.selfMem) return [{id: 'pm-self', g: 'mgmt', tone: 'warn', text: `${yr}인원현황에서 '${(v && v.selfName) || POLICY_PM_SELF}'를 찾지 못했습니다.`}];
  const t = v.selfMem.total;
  if (t === null) return [{id: 'pm-self', g: 'mgmt', tone: 'warn', text: `${yr}인원현황에 우리 재단의 정원 값이 비어 있습니다.`}];
  if (v.peerN) out.push({id: 'pm-head', g: 'mgmt', tone: '', text: `정원은 ${pmFmtN(t)}명으로 이름에 여성·청소년이 든 ${pmFmtN(v.rankOf)}개 기관(우리 재단 포함) 가운데 ${v.rank}위이고, 비교 기관 중앙값 ${pmFmtN(v.peerHeadMedian)}명${v.peerHeadMedian > 0 ? `의 ${(t / v.peerHeadMedian).toFixed(1)}배` : ''}입니다(${yr}인원현황 기준).`});
  else out.push({id: 'pm-head', g: 'mgmt', tone: '', text: `정원은 ${pmFmtN(t)}명입니다(${yr}인원현황 기준, 비교할 기관이 없습니다).`});
  if (v.selfShare !== null && v.peerShareMedian !== null) {
    const a = Math.round(v.selfShare * 100), b = Math.round(v.peerShareMedian * 100), d = a - b;
    out.push({id: 'pm-fixed', g: 'mgmt', tone: '', text: `무기계약직 비중은 ${a}%로 비교 기관 중앙값 ${b}%${Math.abs(d) < 3 ? '와 비슷합니다' : d > 0 ? '보다 높습니다' : '보다 낮습니다'}(정원 기준, 비교 기관 ${pmFmtN(v.peerShareN)}곳).`});
  }
  if (!v.selfFin) out.push({id: 'pm-fin', g: 'mgmt', tone: '', text: o.nFin ? `재무관리목표는 전국 ${pmFmtN(o.nFin)}개 기관만 공시해 우리 재단은 대상이 아니므로 부채비율은 견줄 수 없습니다.` : policyPmFinLine(v, o)});
  else if (v.selfFin.ratio !== null) out.push({id: 'pm-fin', g: 'mgmt', tone: '', text: `재무관리목표의 부채비율은 ${v.selfFin.ratio}입니다(목표 연도 ${v.selfFin.goalYear || '–'}).`});
  return out;
}

// ---------- 공공·경영 첫 화면(정원 분포·비중·비슷한 기관) ----------
// 순위·중앙값·비중은 policyPmView 의 값을 그대로 쓴다(보고서 초안 문장과 숫자가 갈라지지 않게). 정원이 빈 기관은 그리지 않고 blank 로 센다.
/** 화면에 짧게 쓰는 기관 이름(재단법인 같은 앞말만 뺀다). */
export const policyPmShort = name => String(name || '').replace(/^\s*(?:재단법인|사단법인|\(재\)|\(사\))\s*/, '').trim();
/** 0부터 최대값을 덮는 둥근 눈금(칸 4개 이하, 1·2·5 배수). 282 → [0, 100, 200, 300]. */
export function policyPmTicks(max) {
  const m = Number.isFinite(max) && max > 0 ? max : 1, base = 10 ** Math.floor(Math.log10(m / 4));
  const step = Math.max(1, [1, 2, 5, 10].map(k => k * base).find(s => m / s <= 4) || 10 * base);
  return Array.from({length: Math.ceil(m / step) + 1}, (_, i) => i * step);
}
/** 점 쌓기: 작은 값부터 놓되, 같은 층의 앞 점과 gap 보다 가까우면 한 층 위로 올린다. xs 와 같은 차례의 층 번호(0부터). */
export function policyPmStack(xs, gap) {
  const last = [], out = new Array(xs.length);
  for (const i of xs.map((_, k) => k).sort((a, b) => xs[a] - xs[b] || a - b)) {
    let lv = last.findIndex(x => xs[i] - x >= gap - 1e-9);
    if (lv < 0) lv = last.length;
    last[lv] = xs[i]; out[i] = lv;
  }
  return out;
}
/** 정원이 가장 가까운 위 n곳·아래 n곳을 정원 큰 순으로. 정원이 같은 기관은 우리 재단 바로 아래에 둔다. 모자라면 있는 만큼만 보인다. */
export function policyPmNear(mem, self = POLICY_PM_SELF, n = 3) {
  const rows = (mem || []).map(m => ({name: m.name, total: pmTotal(m)})).filter(r => r.total !== null), me = rows.find(r => policyPmIsSelf(r.name, self));
  if (!me) return [];
  const peers = rows.filter(r => policyPmPeer(r.name) && !policyPmIsSelf(r.name, self)).sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, 'ko'));
  const up = peers.filter(r => r.total > me.total).slice(-n), down = peers.filter(r => r.total <= me.total).slice(0, n);
  return up.length + down.length ? [...up, {...me, me: true}, ...down] : [];
}
/** 첫 화면 자료: 첫 문장, 점(정원), 비중, 비슷한 기관. o = {memYear} */
export function policyPmFirst(mem, self = POLICY_PM_SELF, o = {}) {
  const v = policyPmView([], mem, 'peer', self), rows = mem || [], yr = o.memYear ? o.memYear + '년 ' : '';
  const peerRows = rows.filter(r => policyPmPeer(r.name) && !policyPmIsSelf(r.name, self)), peers = peerRows.filter(r => pmTotal(r) !== null), found = v.selfMem, me = found ? found.total : null;
  const tie = me === null ? 0 : peers.filter(r => pmHead(r) === me).length, median = v.peerHeadMedian, blank = peerRows.length - peers.length;
  const head = me === null
    ? found ? `${yr}인원현황에 우리 재단의 정원 값이 비어 있습니다` : peers.length ? `${yr}인원현황에서 우리 재단을 찾지 못했습니다` : `${yr}인원현황에 우리 재단과 비교 기관이 모두 없습니다`
    : peers.length ? `정원 ${pmFmtN(me)}명, 여성·청소년 기관 ${pmFmtN(v.rankOf)}곳 중 ${tie ? '공동 ' : ''}${v.rank}위입니다` : `정원 ${pmFmtN(me)}명이며, 자료에 비교할 여성·청소년 기관이 없습니다`;
  const dots = [...peers.map(r => ({name: r.name, total: pmHead(r), me: false})), ...(me === null ? [] : [{name: found.name, total: me, me: true}])].sort((a, b) => a.total - b.total);
  const vals = peers.map(pmHead), lo = Math.min(...vals), hi = Math.max(...vals);
  const label = peers.length ? `기관별 정원 분포. 비교 기관 ${pmFmtN(peers.length)}곳의 정원은 ${pmFmtN(lo)}명에서 ${pmFmtN(hi)}명 사이이고 중앙값은 ${pmFmtN(median)}명입니다. ${me === null ? `우리 재단은 ${found ? '정원 값이 비어 있습니다' : '자료에 없습니다'}.` : `우리 재단은 ${pmFmtN(me)}명으로 ${pmFmtN(v.rankOf)}곳 중 ${tie ? '공동 ' : ''}${v.rank}위입니다.`}` : '';
  const pct = x => (x === null ? null : Math.round(x * 100));
  return {head, label, dots, median, me, peerN: peers.length, blank, share: {self: pct(v.selfShare), peer: pct(v.peerShareMedian)}, near: policyPmNear(rows, self)};
}
/** 점그림 자리. width = 그 그림이 보일 가장 좁은 폭(px). x 는 퍼센트, up 은 축에서 위로 잰 px 라 폭이 늘어도 점과 글자가 찌그러지지 않는다. */
export function policyPmPlot(first, width) {
  const ticks = policyPmTicks(Math.max(0, ...first.dots.map(d => d.total), first.median || 0)), top = ticks[ticks.length - 1], pad = 3;
  const X = v => Math.round((pad + v / top * (100 - pad * 2)) * 100) / 100, px = d => d / 100 * width;
  const peers = first.dots.filter(d => !d.me), lv = policyPmStack(peers.map(d => X(d.total)), 10 / width * 100);
  const dots = peers.map((d, i) => ({...d, x: X(d.total), up: 6 + lv[i] * 10})), mine = first.dots.find(d => d.me);
  if (mine) { const x = X(mine.total), near = dots.filter(d => Math.abs(px(d.x - x)) < 13).map(d => d.up); dots.push({...mine, x, up: near.length ? Math.max(...near) + 13 : 9}); }
  const side = (x, prefer, w) => (prefer === 'end' ? (px(x) >= w ? 'end' : 'start') : (px(100 - x) >= w ? 'start' : 'end'));
  const mx = first.median === null ? null : X(first.median), self = dots.find(d => d.me) || null;
  // 글자 두 줄: 윗줄은 중앙값, 아랫줄은 우리 재단. 우리 재단 글자는 중앙값 점선 반대쪽으로 뻗는다.
  return {ticks: ticks.map(t => ({v: t, x: X(t)})), dots, median: mx === null ? null : {x: mx, side: side(mx, self && self.x > mx ? 'end' : 'start', 150)}, self: self && {x: self.x, up: self.up, side: side(self.x, mx !== null && self.x < mx ? 'end' : 'start', 105)}, h: Math.max(20, ...dots.map(d => d.up + (d.me ? 9 : 6)))};
}
/** 재무관리목표 한 줄. 자료가 있으면 그 값을, 없으면 왜 없는지를 말한다. o = {nFin} */
export function policyPmFinLine(v, o = {}) {
  if (!o.nFin) return '재무관리목표는 받은 자료가 없어 견주지 못했습니다.';
  if (!v.selfFin) return '우리 재단은 재무관리목표 공시 대상이 아닙니다.';
  if (v.selfFin.ratio === null) return '재무관리목표에 우리 재단의 부채비율 값이 비어 있습니다.';
  return `재무관리목표의 부채비율은 ${v.selfFin.ratio}입니다(목표 연도 ${v.selfFin.goalYear || '–'}${v.peerRatioMedian === null ? '' : `, 비교 기관 ${pmFmtN(v.peerRatioN)}곳 중앙값 ${Math.round(v.peerRatioMedian * 10) / 10}`}).`;
}

// ---------- v1.208 분석 모음 ----------
// 분석 하나 = {id, name(카드 제목), title(근거 제목), src(출처), say(보고서에 그대로 쓸 문장, 메모 한도 140자 안), how(읽는 법), head, rows(표)}. 자료가 없으면 그 분석은 null 이다(0건이라고 하지 않는다).
const polCnt = n => Number(n).toLocaleString('ko-KR'), polPct = (n, t) => (t ? Math.round(n / t * 100) : 0) + '%', polSay = s => (s.length > 140 ? s.slice(0, 139) + '…' : s);
const POL_DUE_BANDS = [['3일 안', 0, 3], ['4~7일', 4, 7], ['8~14일', 8, 14], ['15일 이후', 15, Infinity]];
/** o = {label, t8, trend, bills(전체를 받은 법률안 목록 또는 null), capped(1,000건에서 잘렸는지), gov, govCapped(900건에서 잘렸는지), notices, mnotices, matrix(policyTopicMatrix 결과 또는 null)} */
export function policyInsights(o) {
  const t8 = polDate8(o && o.t8), L0 = String((o && o.label) || ''), L = L0.length > 24 ? L0.slice(0, 23) + '…' : L0, out = {month: null, gov: null, status: null, committee: null, passed: [], due: null, dueRows: [], compare: null};
  if (!t8) return out;
  const mk = (id, name, src, say, how, head, rows) => ({id, name, title: `‘${L0}’ ${name}`, src, say: polSay(say), how, head, rows}), bills = Array.isArray(o.bills) ? o.bills : null, tr = o.trend, cut = o.capped ? ' 낱말마다 최근 1,000건까지만 받아 실제보다 적을 수 있습니다.' : '';
  if (bills) {
    const s = policyMonthly(bills, t8.slice(0, 6), 12), sum = s.reduce((a, x) => a + x.n, 0), top = s.reduce((a, x) => (x.n > a.n ? x : a), s[0]), ties = s.filter(x => x.n === top.n).length, ym = x => `${x.slice(0, 4)}년 ${Number(x.slice(4, 6))}월`;
    out.month = mk('month', '법률안 달별 발의', '열린국회정보', sum ? `의원 발의 ‘${L}’ 법률안은 최근 12개월 동안 ${polCnt(sum)}건이고, 가장 많은 달은 ${ym(top.ym)}${ties > 1 ? ` 등 ${ties}개 달(각 ${polCnt(top.n)}건)` : `(${polCnt(top.n)}건)`}입니다.${tr && tr.full && tr.level ? ` 최근 3개월은 월 ${polF1(tr.avgRecent)}건, 앞선 9개월은 월 ${polF1(tr.avgBase)}건입니다.` : ''}` : `의원 발의 ‘${L}’ 법률안은 최근 12개월 동안 없습니다.`,
      '국회의원이 낸 법률안 가운데 이름에 주제 낱말이 든 것만 셉니다(정부가 낸 법률안은 들어 있지 않습니다). 이번 달은 아직 끝나지 않아 최근 3개월 평균에서 뺍니다.' + cut, ['달', '발의(건)'], s.map(x => [ym(x.ym), x.n]));
    const st = policyBillStats(bills);
    if (st.total) {
      const row = x => [x.label, x.n, polPct(x.n, st.total)];
      out.status = mk('status', '법률안 처리 단계', '열린국회정보', `제22대 국회 의원 발의 ‘${L}’ 법률안 ${polCnt(st.total)}건은 ${st.status.slice(0, 3).map(x => `${x.label} ${polCnt(x.n)}건(${polPct(x.n, st.total)})`).join(', ')}${st.status.length > 3 ? ' 등' : ''}입니다.`,
        '계류 중은 위원회나 본회의에서 아직 심사하고 있다는 뜻입니다. 대안반영폐기는 내용이 위원회 대안에 담겨 처리된 것이라 단순 폐기와 다릅니다. 정부가 낸 법률안은 들어 있지 않습니다.' + cut, ['처리 결과', '건수', '비율'], st.status.map(row));
      out.committee = mk('committee', '소관 위원회', '열린국회정보', `제22대 국회 의원 발의 ‘${L}’ 법률안을 가장 많이 맡은 곳은 ${st.committees.slice(0, 3).map(x => `${x.label} ${polCnt(x.n)}건(${polPct(x.n, st.total)})`).join(', ')}입니다.`,
        '의견을 내거나 심사 일정을 확인할 때 먼저 볼 곳입니다. 이름이 바뀐 위원회는 지금 이름으로 합쳤습니다.', ['위원회', '건수', '비율'], st.committees.slice(0, 10).map(row));
      out.passed = bills.filter(r => /가결/.test(r.result || '')).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    }
  }
  if (Array.isArray(o.gov)) {
    const w = policyWeekly(o.gov, t8, 4), sum = w.reduce((a, x) => a + x.n, 0), G = o.govNews ? '정책뉴스' : '정부 발표'; // 보도자료를 다 받지 못한 주제는 정책뉴스만 센다
    out.gov = mk('gov', G + ' 주별 추이', '정책브리핑', sum ? `‘${L}’ 관련 ${G}는 최근 4주 동안 ${polCnt(sum)}건이고, 이 가운데 최근 1주는 ${polCnt(w[w.length - 1].n)}건입니다.` : `최근 4주 동안 ‘${L}’ 관련 ${G}를 찾지 못했습니다.`,
      '정책브리핑 발표 가운데 제목·요약·부처에 주제 낱말이 든 것을 7일 단위로 셉니다. 한두 건 차이는 추세로 보지 마세요.' + (o.govCapped ? ' 최근 발표가 많아 900건까지만 받았으므로 앞쪽 주는 실제보다 적을 수 있습니다.' : ''), ['시작일', '발표(건)'], w.map(x => [x.label + '~', x.n]));
  }
  const nt = policyNotices(o.notices, o.mnotices, t8);
  if (nt) {
    const inB = (r, b) => { const d = policyDday(r.due, t8); return d >= b[1] && d <= b[2]; }, first = nt.rows[0];
    out.due = mk('due', nt.name + ' 마감 분포', nt.feeds.map(f => (f.k === 'notice' ? '열린국회정보' : '국민참여입법센터')).join('·'), first ? `의견을 받고 있는 ‘${L}’ ${nt.name}는 ${polCnt(nt.rows.length)}건${nt.split ? `(${nt.split})` : ''}이고, 7일 안에 마감되는 것은 ${polCnt(nt.soon.length)}건입니다. 가장 빠른 마감은 ${policyDateText(first.due)}입니다.` : `의견을 받고 있는 ‘${L}’ ${nt.name}가 없습니다.`,
      '의견 제출 마감까지 남은 날로 나눴습니다. 마감이 지난 예고는 [지난 자료]에서 볼 수 있습니다.', ['남은 날', ...nt.feeds.map(f => f.kind), ...(nt.feeds.length > 1 ? ['합계'] : [])], POL_DUE_BANDS.map(b => { const n = nt.feeds.map(f => f.rows.filter(r => inB(r, b)).length); return [b[0], ...n, ...(n.length > 1 ? [n.reduce((a, x) => a + x, 0)] : [])]; }));
    out.dueRows = POL_DUE_BANDS.map(b => ({label: b[0], hot: b[2] <= 3, rows: nt.rows.filter(r => inB(r, b))})).filter(g => g.rows.length);
  }
  const mx = (o.matrix || []).filter(r => r.trend && r.trend.full);
  if (mx.length > 1) {
    const by = mx.slice().sort((a, b) => b.trend.recent3 - a.trend.recent3), q = s => `‘${s.length > 12 ? s.slice(0, 11) + '…' : s}’`, nm = lv => { const l = by.filter(r => r.trend.level === lv).map(r => q(r.label)); return l.slice(0, 2).join(', ') + (l.length > 2 ? ` 등 ${l.length}개` : ''); }, up = nm('up'), down = nm('down');
    out.compare = {...mk('compare', '주제 비교 요약', '열린국회정보', `${mx.length}개 주제 가운데 최근 3개월 법률안이 가장 많은 것은 ${q(by[0].label)}(${polCnt(by[0].trend.recent3)}건)입니다. 늘어난 주제는 ${up || '없음'}, 줄어든 주제는 ${down || '없음'}.`,
      '최근 3개월은 이번 달을 뺀 석 달입니다. 늘어남은 월평균이 앞선 9개월의 1.5배 이상이고 5건 이상, 줄어듦은 앞선 9개월 월 2건 이상에서 2/3 이하일 때입니다.', ['주제', '최근 3개월(건)', '최근 월평균', '앞선 9개월 월평균', '흐름'], by.map(r => [r.label, r.trend.recent3, polF1(r.trend.avgRecent), polF1(r.trend.avgBase), {up: '늘어남', down: '줄어듦', flat: '보통'}[r.trend.level] || '-'])), title: '주제별 법률안 비교'};
  }
  return out;
}
/** 표를 한글·엑셀에 붙일 글자로(칸은 탭, 줄은 줄바꿈). 수식으로 읽힐 글자로 시작하는 칸은 앞에 '를 붙인다. */
export const policyTsv = x => [x.head, ...x.rows].map(r => r.map(v => { const s = String(v ?? '').replace(/[\t\r\n]+/g, ' '); return typeof v !== 'number' && /^[=+@-]/.test(s) && s !== '-' ? "'" + s : s; }).join('\t')).join('\n');
// 주제 비교 전용 보관: 고른 적 없는 주제는 목록 대신 달별 건수만 남긴다(18개 주제의 목록을 모두 두면 저장 공간이 모자란다). {n(전체), m: {YYYYMM: 건수}}
export function policyCmpPack(rows) {
  const m = {};
  for (const r of rows || []) { const ym = polDate8(r && r.date).slice(0, 6); if (ym) m[ym] = (m[ym] || 0) + 1; }
  return {n: (rows || []).length, m};
}
/** 달별 건수를 비교 계산(policyTopicMatrix)이 읽는 법률안 묶음 모양으로. 쓸 수 없으면 null. */
export const policyCmpBills = e => (e && e.at && e.m && typeof e.m === 'object' ? {full: true, at: e.at, total: Number(e.n) || 0, capped: !!e.capped, rows: Object.entries(e.m).flatMap(([ym, n]) => (/^\d{6}$/.test(ym) ? Array.from({length: Math.min(Number(n) || 0, 3000)}, () => ({date: ym + '01'})) : []))} : null);
/** 키 없이 받은 직접 입력 주제의 건수는, 띄어 쓴 낱말이 그 차례로 이어진 이름만 센 값인지(사이트가 글자 그대로 찾는다). */
export const policyBillNear = (topic, bills) => !!(topic && topic.custom && bills && !bills.full && topic.words.some(w => /\s/.test(w)));
// 쓰임별 찾기: 자료 종류를 보고서 초안의 자리(POLICY_BASKET_SECTIONS)로 묶는다. 그 주제에 없는 종류는 뺀다.
const POL_USES = [
  {g: 'law', q: '추진 근거가 필요할 때', how: '사업을 할 수 있는 근거 법령·조례와 해석 사례를 찾습니다.', tabs: ['law', 'ordin', 'rule', 'expc']},
  {g: 'trend', q: '정책 흐름을 설명할 때', how: '국회·부처·시의회·정부가 지금 무엇을 바꾸려는지 봅니다.', tabs: ['bill', 'notice', 'mnotice', 'council', 'gov', 'report', 'petition']},
  {g: 'stat', q: '현황 숫자가 필요할 때', how: '실태조사와 상담·활동 통계, 조사 문항, 인구를 찾습니다.', tabs: ['stat', 'kyci', 'survey'], pop: true},
  {g: 'field', q: '현장 사례를 들 때', how: '부천과 경기도의 시설과 프로그램을 찾습니다.', tabs: ['facility', 'cert', 'field']},
  {g: 'support', q: '예산·연계 사업을 찾을 때', how: '지금 신청할 수 있는 공모와 지원 서비스를 찾습니다.', tabs: ['grant', 'city', 'benefit', 'ythp']},
];
export const policyUses = topic => { const has = new Set(policyTabsFor(topic)); return POL_USES.map(u => ({...u, sec: POLICY_BASKET_SECTIONS.find(x => x[0] === u.g)[1], tabs: u.tabs.filter(t => has.has(t))})).filter(u => u.tabs.length); };
// 지난 자료: 본 자료를 [종류 k, id, 이름 n, 날짜 d(입법예고·공모는 마감일), 주소 u, 기관 s, 주제 t[]] 로 이 PC에 남긴다. 사람 이름(발의자)은 남기지 않는다.
// 종류마다 몫을 나눠 정부 발표가 지난 예고를 밀어내지 않게 한다. 정부 발표는 곧 목록에서 내려갈 것(14일 넘은 것)만 남긴다.
const POL_PAST_CAP = {notice: 130, mnotice: 100, grant: 50, gov: 120};
export const POLICY_PAST_MAX = Object.values(POL_PAST_CAP).reduce((a, x) => a + x, 0);
const POL_PAST_KIND = {notice: '국회 입법예고', mnotice: '부처 입법예고', grant: '지난 공모', gov: '정부 발표'};
export const policyPastClean = raw => (Array.isArray(raw) ? raw : []).filter(r => r && typeof r === 'object' && Object.hasOwn(POL_PAST_KIND, r.k) && r.id && r.n && polDate8(r.d) && Array.isArray(r.t)).slice(0, POLICY_PAST_MAX);
/** 받은 목록을 더한다. 달라진 것이 없으면 prev 를 그대로 돌려준다(다시 저장하지 않게). 넘치면 그 종류에서 날짜가 오래된 것부터 뺀다. */
export function policyPastMerge(prev, topic, feeds, t8) {
  const base = policyPastClean(prev), m = new Map(base.map(r => [r.k + ':' + r.id, r]));
  for (const k of Object.keys(POL_PAST_KIND)) for (const r of (feeds && feeds[k]) || []) {
    const id = String((r && r.id) || '').slice(0, 80), n = String((r && r.name) || '').replace(/\s+/g, ' ').trim().slice(0, 160), d = polDate8(r && (k === 'gov' ? r.date : r.due));
    if (!id || !n || !d || (k === 'gov' && !(policyDday(d, t8) <= -14))) continue;
    const key = k + ':' + id, old = m.get(key), t = old && old.t.includes(topic) ? old.t : [...(old ? old.t : []), topic].slice(-6);
    m.set(key, {k, id, n, d, u: polBasketUrl(r.url), s: String((k === 'grant' ? r.org : String(r.sub || '').split(' · ')[0]) || '').slice(0, 40), t});
  }
  const left = {...POL_PAST_CAP}, next = [...m.values()].sort((a, b) => b.d.localeCompare(a.d) || (a.k + a.id).localeCompare(b.k + b.id)).filter(r => left[r.k]-- > 0);
  return JSON.stringify(next) === JSON.stringify(prev) ? prev : next;
}
/** 그 주제에서 이미 끝난 것만 최신순으로. o = {topic, t8, gov(지금 받아 둔 정부 발표 전체 또는 null), bills(전체를 받은 법률안 또는 null)}. now: 국회 예고에 오른 법률안의 지금 결과(모르면 ''). */
export function policyPastRows(past, o) {
  const t8 = polDate8(o && o.t8), live = o && Array.isArray(o.gov) ? new Set(o.gov.map(r => String(r.id))) : null, res = new Map(((o && o.bills) || []).map(r => [String(r.id), r.result || '계류 중']));
  if (!t8) return [];
  return policyPastClean(past).filter(r => r.t.includes(o.topic) && (r.k === 'gov' ? policyDday(r.d, t8) <= -30 && !(live && live.has(r.id)) : r.d < t8)).map(r => ({k: r.k, kind: POL_PAST_KIND[r.k], id: r.id, name: r.n, date: r.d, url: polBasketUrl(r.u), sub: r.s || '', now: r.k === 'notice' ? res.get(r.id) || '' : ''})).sort((a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name));
}
export const policyPastTable = rows => ({head: ['종류', '이름', '마감·발표일', '기관', '지금 결과', '주소'], rows: (rows || []).map(r => [r.kind, r.name, policyDateText(r.date), r.sub, r.now, r.url])});
