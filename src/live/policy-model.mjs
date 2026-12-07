// GW 비서 · 사회정책 동향(보고 > 정책 동향)의 순수 함수. 화면/DOM/브라우저 값에 의존하지 않는다.
// briefing.mjs 뒤에 이어 붙어 한 범위로 번들되므로 import 금지, 비공개 이름은 pol 접두, 내보내기 이름은 policyXxx.
//
// 출처(2026-12-08 실제 호출로 확인):
//  - 열린국회정보 의원 발의 법률안(open.assembly.go.kr nzmimeepazxkubdpn): JSON. 키 없이는 건수와 최근 5건만 온다.
//  - 법제처 국가법령정보 공유서비스(apis.data.go.kr/1170000/law): XML. data.go.kr 판은 sort·공포일 범위·지자체 변수를 무시하고
//    이름 검색어만 받는다. 그래서 지자체는 검색어 앞에 붙이고("부천시 청소년"), 날짜 정렬·월별 묶음은 여기서 한다. 목록은 현행본만이다.
//  - 행정안전부 성/연령별 주민등록 인구(apis.data.go.kr/1741000/admmSexdAgePpltn): JSON. 한 번에 3개월까지, 한 달에 6~8초로 느리다.
// 실제 기관·사람 자료는 저장소에 넣지 않는다. 시험의 예시는 지어낸 것이다.

export const POLICY_TOPICS = [
  {id: 'youth', label: '청소년', words: ['청소년']},
  {id: 'young', label: '청년', words: ['청년']},
  {id: 'women', label: '여성·양성평등', words: ['여성', '양성평등', '성평등']},
  {id: 'local', label: '지역', words: ['지역']},
  {id: 'care', label: '돌봄·고립', words: ['돌봄', '고립', '은둔']},
];
export const POLICY_REGIONS = [
  {id: 'bucheon', label: '부천시', prefix: '부천시'},
  {id: 'gyeonggi', label: '경기도(도 단위)', prefix: '경기도'},
];
// 늘어남 판단: 최근 3개월 월평균이 앞선 9개월 월평균의 1.5배 이상이고, 최근 3개월 합이 5건 이상.
export const POLICY_RISE = {recent: 3, base: 9, ratio: 1.5, min: 5};

// 직접 입력한 주제: 공백으로 나눈 낱말(최대 3개, 각 2~20자). 쓸 수 없으면 null.
export function policyCustomTopic(text) {
  const words = String(text || '').replace(/[<>"'`&;]/g, ' ').split(/[\s,·]+/).map(w => w.trim()).filter(w => w.length >= 2 && w.length <= 20);
  const uniq = [...new Set(words)].slice(0, 3);
  return uniq.length ? {id: 'custom', label: uniq.join('·'), words: uniq, custom: true} : null;
}
export function policyTopic(id, custom) {
  if (id === 'custom') return custom && custom.words && custom.words.length ? custom : null;
  return POLICY_TOPICS.find(t => t.id === id) || null;
}

// 공공데이터포털 인증키: 'Decoding' 키를 쓴다. 'Encoding' 키(%2B 등)를 넣으면 풀어서 쓴다. 쓸 수 없으면 ''.
export function policyKeyClean(raw) {
  let k = String(raw || '').trim();
  if (/%[0-9A-Fa-f]{2}/.test(k)) { try { k = decodeURIComponent(k); } catch { return ''; } }
  return /^[A-Za-z0-9+/=_-]{20,200}$/.test(k) ? k : '';
}
// 화면에 보일 때: 앞 4자와 끝 2자만.
export const policyKeyMask = k => (k ? String(k).slice(0, 4) + '…' + String(k).slice(-2) : '');

const polDate8 = s => { const d = String(s || '').replace(/\D/g, ''); return d.length === 8 ? d : ''; };
export const policyDateText = s => { const d = polDate8(s); return d ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}` : ''; };
const polUnxml = s => String(s || '').replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (m, n) => String.fromCharCode(+n)).replace(/&amp;/g, '&').trim();
const polTag = (xml, tag) => { const m = String(xml).match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`)); return m ? polUnxml(m[1]) : ''; };

// 법제처(data.go.kr) 목록 XML → {ok, total, rows, msg}. kind: 'law'(법령) | 'ordin'(자치법규)
export function policyLawParse(xml, kind) {
  const s = String(xml || '');
  if (!s.trim()) return {ok: false, total: 0, rows: [], msg: '응답이 비어 있습니다.'};
  if (/<OpenAPI_ServiceResponse>/.test(s)) {
    const why = polTag(s, 'returnAuthMsg') || polTag(s, 'errMsg') || '알 수 없는 오류';
    return {ok: false, total: 0, rows: [], msg: /SERVICE_KEY|등록되지 않은|NOT_REGISTERED/i.test(why) ? '인증키가 아직 등록되지 않았거나 맞지 않습니다.' : /LIMITED|초과/i.test(why) ? '오늘 조회 한도를 넘었습니다.' : why};
  }
  const code = polTag(s, 'resultCode');
  if (code && code !== '00') return {ok: false, total: 0, rows: [], msg: polTag(s, 'resultMsg') || `결과 코드 ${code}`};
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
    return {ok: false, total: 0, rows: [], msg: r.CODE === 'ERROR-290' || r.CODE === 'ERROR-300' ? '열린국회 인증키가 맞지 않습니다.' : r.MESSAGE || '국회 자료를 읽지 못했습니다.'};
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

// 인구 응답(시군구 행, 여러 달) → 달별 {ym, total, a10, a20, a30}. sgg: '부천시' 같은 시 이름(구 행은 빼고 시 합계 행만).
// sgg 가 '경기도' 면 구 행(이름에 띄어쓰기)이 아닌 시·군 행을 더한다.
export function policyPopRows(items, sgg) {
  const by = new Map();
  for (const i of items || []) {
    const name = String(i.sggNm || '').trim(), ym = String(i.statsYm || '');
    if (!/^\d{6}$/.test(ym) || !name) continue;
    if (sgg === '경기도' ? (String(i.ctpvNm || '') !== '경기도' || /\s/.test(name)) : name !== sgg) continue;
    const n = k => (Number(i['male' + k + 'AgeNmprCnt']) || 0) + (Number(i['feml' + k + 'AgeNmprCnt']) || 0);
    const o = by.get(ym) || {ym, total: 0, a10: 0, a20: 0, a30: 0};
    o.total += Number(i.totNmprCnt) || 0; o.a10 += n(10); o.a20 += n(20); o.a30 += n(30);
    by.set(ym, o);
  }
  return [...by.values()].sort((a, b) => a.ym.localeCompare(b.ym));
}
// 처음 달 대비 끝 달 변화.
export function policyPopChange(rows, key) {
  if (!rows || rows.length < 2) return null;
  const a = rows[0][key], b = rows[rows.length - 1][key];
  return {from: rows[0].ym, to: rows[rows.length - 1].ym, a, b, diff: b - a, pct: a ? (b - a) / a * 100 : null};
}

// 원문 바로가기(고정 주소 + encodeURIComponent).
export const policyLawUrl = (kind, name) => 'https://www.law.go.kr/' + encodeURIComponent(kind === 'ordin' ? '자치법규' : '법령') + '/' + encodeURIComponent(String(name || ''));
export const policyBillUrl = id => 'https://likms.assembly.go.kr/bill/billDetail.do?billId=' + encodeURIComponent(String(id || ''));

// 캐시가 쓸 만한지: 같은 조건으로 ttl 안에 받은 것.
export const policyFresh = (entry, sig, now, ttlMs) => !!(entry && entry.sig === sig && entry.at && now - entry.at < ttlMs);

// 보고서 문단(추진 배경용). 숫자는 계산한 값만 쓴다.
export function policyBriefText(o) {
  const lines = [];
  const ym = s => `${String(s).slice(0, 4)}년 ${+String(s).slice(4, 6)}월`;
  if (o.bills && o.bills.ok) lines.push(`제22대 국회에 이름에 '${o.label}'이(가) 들어간 법률안이 ${o.bills.total}건 발의되었습니다${o.bills.recent3 !== null && o.bills.recent3 !== undefined ? `(최근 3개월 ${o.bills.recent3}건)` : ''}.`);
  if (o.rise && o.rise.rising) lines.push(`최근 3개월 월평균 ${o.rise.recentAvg.toFixed(1)}건으로 앞선 9개월 월평균 ${o.rise.baseAvg.toFixed(1)}건보다 늘었습니다.`);
  if (o.laws && o.laws.ok) lines.push(`이름에 '${o.label}'이(가) 들어간 현행 법령은 ${o.laws.total}개이며, 최근 1년 안에 제·개정된 것은 ${o.laws.recent1y}개입니다.`);
  if (o.ordins && o.ordins.ok) lines.push(`${o.ordins.region}의 관련 현행 자치법규는 ${o.ordins.count}건이며, 최근 1년 안에 제·개정된 것은 ${o.ordins.recent1y}건입니다.`);
  if (o.pop && o.pop.change) { const c = o.pop.change; lines.push(`${o.pop.region} ${o.pop.ageLabel} 인구는 ${ym(c.to)} ${c.b.toLocaleString('ko-KR')}명으로 ${ym(c.from)}보다 ${Math.abs(c.diff).toLocaleString('ko-KR')}명 ${c.diff < 0 ? '줄었' : '늘었'}습니다.`); }
  if (lines.length) lines.push(`(출처: 열린국회정보·법제처 국가법령정보·행정안전부 주민등록 인구, ${o.at || ''} 조회)`);
  return lines.join('\n');
}
