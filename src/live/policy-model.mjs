// GW 비서 · 사회정책 동향(보고 > 정책 동향)의 순수 함수. 화면/DOM/브라우저 값에 의존하지 않는다.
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
// 화면에 보일 때: 끝 2자만(어느 키를 넣었는지 구별할 만큼만).
export const policyKeyMask = k => (k ? '…' + String(k).slice(-2) : '');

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

// 법정 연령: 청소년기본법 제3조(9세 이상 24세 이하), 청년기본법 제3조(19세 이상 34세 이하).
export const POLICY_AGES = {youth: [9, 24], young: [19, 34]};
// 한 행(행정동)의 from~to세 남녀 합.
export function policyAgeSum(row, from, to) {
  let n = 0;
  for (let a = from; a <= to; a++) n += (Number(row && row[a + '세남자']) || 0) + (Number(row && row[a + '세여자']) || 0);
  return n;
}
// 행정동 행 → 한 지역(행정기관코드 앞자리) 합계 {ym, total, youth, young, dongs}. 해당 행이 없으면 null.
export function policyPopLegal(rows, codePrefix) {
  const mine = (rows || []).filter(r => String(r && r['행정기관코드'] || '').startsWith(codePrefix));
  if (!mine.length) return null;
  const ym = String(mine[0]['기준연월'] || '').replace(/\D/g, '').slice(0, 6);
  const o = {ym, total: 0, youth: 0, young: 0, dongs: mine.length};
  for (const r of mine) { o.total += Number(r['계']) || 0; o.youth += policyAgeSum(r, ...POLICY_AGES.youth); o.young += policyAgeSum(r, ...POLICY_AGES.young); }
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
  const custom = policyCustomTopic(Array.isArray(x.custom) ? x.custom.join(' ') : '');
  return {dataGo: policyKeyClean(x.dataGo), assembly: policyKeyClean(x.assembly), custom: custom ? custom.words : [], region: POLICY_REGIONS.some(r => r.id === x.region) ? x.region : '', at: Number.isFinite(Number(x.at)) && Number(x.at) > 0 ? Number(x.at) : 0};
}
// 기록(여러 개면 가장 나중 것) → 고른 모양, 없으면 null. 기록에는 짧은 이름(d·a·c·r·t)으로 둔다.
export function policySyncRead(records = []) {
  let best = null;
  for (const r of Array.isArray(records) ? records : []) {
    if (!policySyncIsRecord(r)) continue;
    const p = r.meta.pol, n = policySyncNorm({dataGo: p.d, assembly: p.a, custom: p.c, region: p.r, at: parseInt(String(p.t || ''), 36) * 1000});
    if (!best || n.at > best.at) best = n;
  }
  return best;
}
// 저장할 내용 칸. {ok, text}
export function policySyncCompose(state) {
  const n = policySyncNorm(state);
  return tdMetaCompose(POLICY_SYNC_MEMO, {pol: {d: n.dataGo, a: n.assembly, c: n.custom, r: n.region, t: Math.floor((n.at || 0) / 1000).toString(36)}});
}
// 이 PC에서 아직 올리지 않은 변경(dirty: 바꾼 칸만 + at)을 기록 값 위에 얹는다. 안 바꾼 칸은 기록(없으면 이 PC) 값을 둔다.
// 키가 없는 새 PC가 지역만 바꿔도 다른 PC의 키를 지우지 않게 하려는 것. at 은 기록보다 늦게(PC 시계가 느려도 이기게) 잡는다.
export const POLICY_SYNC_FIELDS = ['dataGo', 'assembly', 'custom', 'region'];
export function policySyncOverlay(base, dirty) {
  const b = policySyncNorm(base), d = dirty && typeof dirty === 'object' ? dirty : {};
  const patch = {};
  for (const f of POLICY_SYNC_FIELDS) if (Object.prototype.hasOwnProperty.call(d, f)) patch[f] = d[f];
  const n = policySyncNorm({...b, ...patch});
  n.at = Math.max(Number(d.at) || 0, b.at + 1);
  return n;
}
export const policySyncDirty = d => !!(d && typeof d === 'object' && POLICY_SYNC_FIELDS.some(f => Object.prototype.hasOwnProperty.call(d, f)));
// 이 PC 값과 기록 값 가운데 쓸 것(올리지 않은 변경이 없을 때): {use, from: 'local'|'remote'|'same', push}. push 면 이 PC 값을 기록에 써야 한다.
export function policySyncPick(local, remote) {
  const l = policySyncNorm(local), r = remote ? policySyncNorm(remote) : null;
  const same = r && l.dataGo === r.dataGo && l.assembly === r.assembly && l.region === r.region && l.custom.join(' ') === r.custom.join(' ');
  if (same) return {use: l.at >= r.at ? l : r, from: 'same', push: false};
  if (!r) return {use: l, from: 'local', push: !!(l.at && (l.dataGo || l.assembly || l.custom.length || l.region))};
  if (l.at > r.at) return {use: l, from: 'local', push: true};
  return {use: r, from: 'remote', push: false};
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
    recent3: full ? policyRecentCount(cache.rows, t8, 91) : null,
    series, ym, max: Math.max(1, ...series.map(x => x.n)), rise, latest,
    pop: popChange && Number.isFinite(popChange.b) ? popChange : null,
  };
}
