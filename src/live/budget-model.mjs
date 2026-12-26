// GW 비서 · 예산 집행 순수 함수: 예산 과목 검색·판정, 지출 확인(결의 전 대조). briefing.mjs에서 나눔(R1 6단계, 2026-12-05). 순수 함수: 네트워크·파일·DOM 없음.
// import 줄은 Node(시험·스크립트)용이다. 빌드는 이 줄을 지우고 briefing.mjs와 한 범위로 이어 붙인다.
import {kstNow} from './briefing.mjs';
import {parseWon} from './draft-model.mjs';

// ---------------------------------------------------------------------------
// 예산 과목 검색: 모든 사업의 과목을 이름·상위 과목·코드로 찾는다. 띄어쓰기는 무시하고, 단어마다 비슷한 말을 함께 찾는다.
// 예) "출장 여비" → 국내여비, 국외여비, 관내여비 …  (과목 이름에 ‘출장’이 없어도 여비 과목을 찾는다)
// ---------------------------------------------------------------------------
const BGT_SYN = [
  ['출장', '여비', '출장비', '출장여비', '교통비', '국내여비', '국외여비', '관내여비', '관외여비'],
  ['시간외', '초과근무', '연장근무', '휴일근무', '야근'],
];
const bgtNorm = s => String(s || '').toLowerCase().replace(/[\s○●·ㆍ_\-/()（）[\],.:]+/g, '');
function bgtAlternatives(tok) {
  const alts = new Set([tok]);
  for (const g of BGT_SYN) if (g.some(m => { const n = bgtNorm(m); return n.length >= 2 && tok.includes(n); })) g.forEach(m => alts.add(bgtNorm(m)));
  return [...alts];
}
/** budgetAll() 결과 → 검색용 한 줄씩 (관·항·목·세 모두). 예산·집행이 없는 코드표 과목은 empty:true. */
export function budgetRecords(all = {}) {
  const names = {...(all.names || {})};
  for (const p of all.projects || []) for (const r of p.rows || []) names[r.code] = r.name;
  const clean = s => String(s || '').replace(/^[○●·\s]+/, '').trim();
  const mk = (r, p, empty) => {
    const codes = String(r.path || '').split('|').filter(Boolean);
    const trail = codes.slice(0, -1).map(c => clean(names[c])).filter(Boolean);
    return {project: p ? p.project : '', projectName: p ? p.name : '', level: r.level, code: r.code, name: clean(r.name), trail, hang: codes[1] || (r.level === '항' ? r.code : ''), budget: r.budget, executed: r.executed, balance: r.balance, rate: budgetRate(r.executed, r.budget), empty};
  };
  const out = [];
  for (const p of all.projects || []) for (const r of p.rows || []) out.push(mk(r, p, false));
  for (const r of all.empty || []) out.push(mk(r, null, true));
  return out;
}
/** 표시용 집행률(소수점 둘째 자리). 반올림 때문에 잔액이 있는데 100.00%로, 초과했는데 100.00%로 보이지 않게 한다. */
export function budgetRate(executed, budget) {
  const e = Number(executed), b = Number(budget);
  if (!Number.isFinite(e) || !Number.isFinite(b) || b <= 0) return 0;
  const rate = Math.round(e * 10000 / b) / 100;
  return e < b ? Math.min(99.99, rate) : e > b ? Math.max(100.01, rate) : rate;
}
// 지출 사업 안에도 이자·기타수입 같은 세입 과목(코드가 '세입'으로 시작)이 들어 있다. 그 '집행액'은 수입액이라 지출 집행에 넣지 않는다.
const bgtIncomeRow = r => /^세입/.test(String(r.code || '')) || /^세입/.test(String(r.path || ''));
/** 세목이 든 단위사업(항) 코드. 세목이 아니거나 상위 과목을 모르면 ''. */
export const budgetHangOf = r => (r && r.level === '세' ? String(r.path || '').split('|').filter(Boolean).slice(0, -1)[1] || '' : '');
/**
 * 함께 담은 예산 항목 가운데 다른 항목(사업 전체·단위사업)에 이미 들어 있는 것을 true로 준다. 합계를 낼 때 뺀다(두 번 더하지 않게).
 * items: [{project, filter, rows}] (rows는 그 항목으로 거른 예실대비 줄)
 */
export function budgetInside(items = []) {
  const path = x => String(((x.rows || []).find(r => r.code === x.filter) || {}).path || '').split('|');
  return items.map(x => !!x.filter && items.some(y => y !== x && y.project === x.project && (!y.filter || (y.filter !== x.filter && path(x).includes(y.filter)))));
}
/** 집행률 글자. 예산이 0원이면 0.00%가 아니라 '-'(비율을 낼 수 없음). */
export const budgetRateText = (executed, budget) => (Number(budget) > 0 ? budgetRate(executed, budget).toFixed(2) + '%' : '-');

/**
 * v1.24 budgetAll() 결과 → 사업별 합계. 예산 집행 > 재단 전체 화면과 같은 계산(관 단위 합, 세입 사업은 income).
 * 조회 실패한 사업은 빼고, 사업마다 관 단위 내역(top)을 함께 돌려준다.
 */
export function budgetProjectTotals(all = {}) {
  const clean = s => String(s || '').replace(/^[○●·\s]+/, '').trim();
  return (all.projects || []).filter(p => p && !p.error).map(p => {
    const tops = (p.rows || []).filter(r => r.level === '관' && (r.budget || r.executed)), out = tops.filter(r => !bgtIncomeRow(r)), gw = /세입/.test(p.name || '') || !out.length ? tops : out;
    const budget = gw.reduce((s, r) => s + (Number(r.budget) || 0), 0), executed = gw.reduce((s, r) => s + (Number(r.executed) || 0), 0);
    const income = /세입/.test(p.name || '') || (!budget && executed > 0);
    const top = gw.map(r => {
      const budget = Number(r.budget) || 0, executed = Number(r.executed) || 0;
      return {code: r.code, name: clean(r.name), budget, executed, balance: budget - executed, rate: budgetRate(executed, budget)};
    });
    return {project: String(p.project || ''), name: clean(p.name), budget, executed, balance: budget - executed, rate: budgetRate(executed, budget), income, top};
  });
}
/** 질문 남은 말(예: "A201 야", "전략경영실운영")에서 사업 하나를 고른다. 낱말 하나가 사업 코드와 같거나 사업 이름 전체와 같을 때만. 여럿이면 null. */
export function budgetPickProject(totals = [], query = '') {
  const n = s => String(s || '').replace(/\s+/g, '').toLowerCase();
  const whole = n(query).replace(/(?:야|요)$/, '');
  const hits = (Array.isArray(totals) ? totals : []).filter(x => !x.income && whole.length >= 3 && (whole === n(x.project) || whole === n(x.name)));
  return hits.length === 1 ? hits[0] : null;
}
/**
 * v1.107.1 회계마감: 재단은 해마다 12월 15일에 회계를 마감한다(사용자 확인 2026-12-10). 마감 뒤 남은 잔액은 불용이므로,
 * 직선 시간(올해 경과율)이 아니라 이 마감일까지 남은 영업일이 예산 판단의 기준이다. 마감일이 쉬는 날이면 앞 영업일이 실제 마감이다.
 * now = {y, m, d}(한국 시간), holidays = ['YYYYMMDD', ...](법정 공휴일). 영업일은 토·일·공휴일을 뺀 날. bizAfter는 오늘을 뺀 남은 영업일, bizLeft는 오늘(영업일이면)을 더한 수.
 * phase: far(60일 넘게 남음) · risk(60일 이내) · inner(마감 3영업일 전부터) · past(마감 뒤).
 */
export const BUDGET_CLOSE = {m: 12, d: 15}, BUDGET_RISK_DAYS = 60, BUDGET_INNER_BIZ = 3, BUDGET_RISK_MIN = 100000;
export function budgetDeadline(now = {}, holidays = []) {
  const y = Number(now.y), m = Number(now.m), d = Number(now.d);
  if (![y, m, d].every(Number.isFinite)) return null;
  const hol = new Set((holidays || []).map(h => String(h && h.date ? h.date : h).replace(/\D/g, '').slice(0, 8)));
  const key = t => { const x = new Date(t); return `${x.getUTCFullYear()}${String(x.getUTCMonth() + 1).padStart(2, '0')}${String(x.getUTCDate()).padStart(2, '0')}`; };
  const off = t => { const w = new Date(t).getUTCDay(); return w === 0 || w === 6 || hol.has(key(t)); };
  const DAY = 86400000, today = Date.UTC(y, m - 1, d);
  let close = Date.UTC(y, BUDGET_CLOSE.m - 1, BUDGET_CLOSE.d);
  while (off(close)) close -= DAY;
  const daysLeft = Math.round((close - today) / DAY);
  let bizAfter = 0;
  for (let t = today + DAY; t <= close; t += DAY) if (!off(t)) bizAfter++;
  const todayBiz = !off(today) && today <= close, bizLeft = bizAfter + (todayBiz ? 1 : 0);
  const phase = daysLeft < 0 ? 'past' : bizAfter <= BUDGET_INNER_BIZ ? 'inner' : daysLeft <= BUDGET_RISK_DAYS ? 'risk' : 'far';
  const md = `${new Date(close).getUTCMonth() + 1}/${new Date(close).getUTCDate()}(${'일월화수목금토'[new Date(close).getUTCDay()]})`;
  const label = phase === 'past' ? `올해 회계마감(${md.replace('(', ' ').replace(')', '')})이 지났습니다` : `회계마감 ${md}까지 ${daysLeft === 0 ? '오늘이 마감일입니다' : `영업일 ${bizLeft}일${todayBiz ? '(오늘 포함)' : ''}`}`;
  return {close: key(close), daysLeft, bizAfter, bizLeft, todayBiz, phase, label};
}
/**
 * v1.108.2 작년 같은 시기 비교. cur·prev는 1~12월 집행액 배열(읽지 못한 달은 null), upTo는 마지막으로 끝난 달(1~12).
 * 올해와 작년의 1월~upTo월 누계를 견주어 {cur, prev, ratio(올해/작년)}를 돌려준다. 어느 한쪽이라도 그 달 안에 읽지 못한 달이 있거나 작년 누계가 0 이하면 null.
 * 직선 시간이 아니라 이 재단의 지난해 곡선을 기준으로 삼아, 연말에 몰아 집행하는 사업이 평소대로면 '늦음'으로 보이지 않게 한다.
 */
export function budgetYoY(cur = [], prev = [], upTo = 12) {
  const n = Math.max(1, Math.min(12, Math.floor(Number(upTo) || 0)));
  if (!Array.isArray(cur) || !Array.isArray(prev) || cur.length < n || prev.length < n) return null;
  let c = 0, p = 0;
  for (let i = 0; i < n; i++) { if (!Number.isFinite(cur[i]) || !Number.isFinite(prev[i])) return null; c += cur[i]; p += prev[i]; }
  return p > 0 ? {upTo: n, cur: c, prev: p, ratio: c / p} : null;
}
/** 계획 없는 잔액(예산 − 계획 반영 예상)이 마감 60일 안에 기준 이상 남았으면 '불용 위험'. 마감 3영업일 전부터는 급함(urgent), 그 전은 주의(check). */
export function budgetUnusedRisk(unplanned, deadline) {
  const u = Number(unplanned);
  if (!deadline || !Number.isFinite(u) || u < BUDGET_RISK_MIN) return null;
  if (deadline.phase === 'inner') return {label: '불용 위험', tone: 'urgent'};
  return deadline.phase === 'risk' ? {label: '불용 위험', tone: 'check'} : null;
}
/**
 * v1.25.1 예산 과목 표시(예산 집행 표의 도장). 이름은 행정 용어로 쓴다. '전액 집행'은 주의 색이 아닌 보통 도장이다(정상일 수 있다).
 * 예산 초과(잔액 < 0) → 전액 집행(잔액 0) → 95% 이상 집행(잔액 있음) 순서. 95%는 반올림한 집행률이 아니라 금액으로 판정한다. v1.107.1: '덜 씀'(올해 경과율보다 35%p 낮음)은 폐지했다 —
 * 연말에 몰아 집행하는 재단에서는 직선 시간이 기준이 될 수 없다. 대신 계획 없는 잔액과 회계마감을 보는 budgetUnusedRisk를 쓴다.
 */
export function budgetFlag(r = {}, elapsedPct = null) {
  const budget = Number(r.budget) || 0, executed = Number(r.executed) || 0;
  const balance = Number.isFinite(Number(r.balance)) && r.balance !== null && r.balance !== '' ? Number(r.balance) : budget - executed;
  if (balance < 0) return {label: '예산 초과', tone: 'urgent'};
  if (budget > 0 && balance === 0) return {label: '전액 집행', tone: 'tag'};
  if (budget > 0 && balance > 0 && executed * 100 >= budget * 95) return {label: '95% 이상 집행', tone: 'check'};
  return null;
}
// ---------------------------------------------------------------------------
// v1.242 재단 전체 집계: 사업별 · 통계목별 · 집행잔액, 전년도 비교, 합계 검산, 보고용 표. 자료는 budgetAll() 결과(all, 전년도는 prev) 하나로 계산한다.
// ---------------------------------------------------------------------------
const bgtClean = s => String(s || '').replace(/^[○●·\s]+/, '').trim();
const bgtSum = (rows, k) => rows.reduce((s, r) => s + (Number(r[k]) || 0), 0);
// 비교용 이름: 띄어쓰기와 이월 표시 '(25년)'을 뗀다.
const bgtSame = s => bgtNorm(String(s || '').replace(/\(\d{2}년\)/g, ''));
/** 목 이름에서 통계목을 뽑는다. '200 경비_201-03 행사운영비(25년)' → {code:'201-03', name:'행사운영비'}. 코드가 없으면 '통계목 미분류'. */
export function budgetStat(name = '') {
  const m = /^(\d{3}(?:-\d{2})?)\s+(.+)$/.exec(String(name).split('_').pop().replace(/\(\d{2}년\)\s*$/, '').trim());
  return m ? {code: m[1], name: m[2].trim()} : {code: '', name: '통계목 미분류'};
}
const bgtIncome = (p, budget, executed) => /세입/.test(p.name || '') || (!budget && executed > 0);
/** 재단 전체 '사업별' 자료. 사업마다 관 합계와 관·항 줄. income=세입(수입), incomeIn=지출 사업 안의 세입 과목 수입액(집행에서 뺌), empty=예산 자료 없음, error=읽지 못함. */
export function budgetProjects(all = {}) {
  return (all.projects || []).map((p, i) => {
    const all = (p.rows || []).filter(r => ['관', '항'].includes(r.level) && (r.budget || r.executed)), out = all.filter(r => !bgtIncomeRow(r)), rows = /세입/.test(p.name || '') || !out.length ? all : out, gw = rows.filter(r => r.level === '관');
    const budget = bgtSum(gw, 'budget'), executed = bgtSum(gw, 'executed'), income = !p.error && bgtIncome(p, budget, executed); // 읽지 못한 세입은 '수입 0원'이 아니라 미확인으로
    return {key: p.project, code: p.project, name: p.name || p.project, p, i, rows, budget, executed, left: budget - executed, incomeIn: rows === all ? 0 : bgtSum(all.filter(r => r.level === '관' && bgtIncomeRow(r)), 'executed'), income, error: !!p.error, empty: !rows.length && !p.error};
  });
}
const bgtSpend = all => budgetProjects(all).filter(x => !x.income && !x.empty && !x.error);
/** 재단 전체 '통계목별' 자료. 세입·읽지 못한 사업은 뺀다. rows는 그 통계목을 쓰는 사업별 합계. */
export function budgetByStat(all = {}) {
  const map = new Map();
  for (const x of bgtSpend(all)) for (const r of (x.p.rows || []).filter(r => r.level === '목' && !bgtIncomeRow(r) && (r.budget || r.executed))) {
    const s = budgetStat(r.name), key = s.code || '미분류';
    let g = map.get(key); if (!g) map.set(key, g = {key: 'stat:' + key, code: s.code, names: new Map(), by: new Map(), budget: 0, executed: 0});
    g.names.set(s.name, (g.names.get(s.name) || 0) + 1);
    let q = g.by.get(x.code); if (!q) g.by.set(x.code, q = {code: x.code, name: x.name, level: '사업', budget: 0, executed: 0});
    for (const t of [g, q]) { t.budget += Number(r.budget) || 0; t.executed += Number(r.executed) || 0; }
  }
  return [...map.values()].map(g => ({key: g.key, code: g.code, name: [...g.names].sort((a, b) => b[1] - a[1])[0][0], budget: g.budget, executed: g.executed, left: g.budget - g.executed, rows: [...g.by.values()].map(q => ({...q, balance: q.budget - q.executed}))}))
    .sort((a, b) => (a.code || '9').localeCompare(b.code || '9')).map((g, i) => ({...g, i}));
}
/** 재단 전체 '집행잔액' 자료: 잔액이 0이 아닌 세목. 예산 초과가 맨 앞, 그다음 잔액 큰 순. */
export function budgetLeftRows(all = {}) {
  const out = [];
  for (const x of bgtSpend(all)) {
    const by = new Map((x.p.rows || []).map(r => [r.code, r]));
    for (const r of x.p.rows || []) if (r.level === '세' && !bgtIncomeRow(r) && (r.budget || r.executed)) {
      const balance = (Number(r.budget) || 0) - (Number(r.executed) || 0); if (!balance) continue;
      const up = String(r.path || '').split('|').map(c => by.get(c)).filter(Boolean), hang = up.find(u => u.level === '항'), mok = up.find(u => u.level === '목');
      out.push({project: x.code, projectName: x.name, hang: hang ? hang.code : '', hangName: hang ? bgtClean(hang.name) : '', stat: mok ? budgetStat(mok.name).name : '', code: r.code, name: bgtClean(r.name), level: '세', budget: Number(r.budget) || 0, executed: Number(r.executed) || 0, balance});
    }
  }
  return out.sort((a, b) => (b.balance < 0) - (a.balance < 0) || (a.balance < 0 ? a.balance - b.balance : b.balance - a.balance));
}
/** 전년도에서 같은 과목 찾기. 과목 코드는 해마다 다른 사업에 다시 쓰이므로 코드와 이름이 모두 맞거나, 이름이 같은 과목이 두 해 모두 하나뿐일 때만 짝짓는다. */
export function budgetPrevFinder(prev, cur = null) {
  const index = x => new Map(((x && x.projects) || []).filter(p => !p.error).map(p => [p.project, p.rows || []])), by = index(prev), now = index(cur);
  const same = (map, project, r) => (map.get(project) || []).filter(x => x.level === r.level && bgtSame(x.name) === bgtSame(r.name));
  return (project, r) => {
    const list = same(by, project, r);
    return list.find(x => x.code === r.code) || (list.length === 1 && same(now, project, r).length < 2 ? list[0] : null);
  };
}
/** 상위 과목 합계와 아래 단계(항·목·세) 합계, 예산−집행=잔액이 맞는지 본다. 다른 것만 돌려준다. 그 단계 줄이 아예 없는 사업은 견주지 않는다. */
export function budgetIntegrity(all = {}) {
  const out = [];
  for (const p of all.projects || []) {
    if (p.error) continue;
    const at = l => (p.rows || []).filter(r => r.level === l), top = at('관'); if (!top.length) continue;
    for (const l of ['항', '목', '세']) {
      const rows = at(l); if (!rows.length) continue;
      const budget = bgtSum(rows, 'budget') - bgtSum(top, 'budget'), executed = bgtSum(rows, 'executed') - bgtSum(top, 'executed');
      if (budget || executed) out.push({project: p.project, name: p.name || p.project, level: l, budget, executed});
    }
    const off = (p.rows || []).filter(r => Number(r.budget) - Number(r.executed) !== Number(r.balance)).length;
    if (off) out.push({project: p.project, name: p.name || p.project, level: '잔액', rows: off});
  }
  return out;
}
/**
 * 보고용 표(엑셀 저장·한글용 복사). lines = [{cells:[글자 칸...], budget, executed, prev:{budget, executed}|null, total}], compare면 전년도 칸을 붙인다.
 * 집행률은 소수점 둘째 자리 숫자이고, 예산이 0원이면 '-'. 합계 줄(total)은 굵게.
 */
export function budgetSheet({title = '', sub = [], labels = [], widths = [], lines = [], compare = false, sheet = '예산집행'} = {}) {
  const rate = x => (x && Number(x.budget) > 0 ? budgetRate(x.executed, x.budget) : '-'), k = labels.length;
  const head = [...labels, '예산액', '집행액', '집행률(%)', '집행잔액', ...(compare ? ['전년도 예산액', '전년도 집행액', '전년도 집행률(%)', '집행률 증감(%p)'] : []), '비고'];
  const rows = lines.map(x => {
    const f = budgetFlag({budget: x.budget, executed: x.executed, balance: x.budget - x.executed}), a = rate(x), b = rate(x.prev);
    return [...x.cells, x.budget, x.executed, a, x.budget - x.executed, ...(compare ? [x.prev ? x.prev.budget : '-', x.prev ? x.prev.executed : '-', b, a === '-' || b === '-' ? '-' : Math.round((a - b) * 100) / 100] : []), f && f.tone === 'urgent' ? f.label : ''];
  });
  return {title, sub, sheet, head, rows, widths: [...widths, 17, 17, 11, 16, ...(compare ? [17, 17, 13, 13] : []), 12], num: [k, k + 1, k + 3, ...(compare ? [k + 4, k + 5] : [])], dec: [k + 2, ...(compare ? [k + 6, k + 7] : [])], bold: lines.map((x, i) => (x.total ? i : -1)).filter(i => i >= 0), landscape: head.length > 8};
}
/** budgetSheet()를 한글·워드에 붙여 넣을 HTML 표와 탭 구분 글로. */
export function budgetSheetRich(t) {
  const e = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  const txt = (v, c) => (typeof v !== 'number' ? String(v ?? '') : t.dec.includes(c) ? v.toFixed(2) : v.toLocaleString('ko-KR')), right = c => t.num.includes(c) || t.dec.includes(c);
  const html = `<p><b>${e(t.title)}</b></p>${t.sub.map(s => `<p>${e(s)}</p>`).join('')}<table border="1" cellspacing="0" cellpadding="4" style="border-collapse:collapse;font-size:10pt"><tr>${t.head.map(h => `<th>${e(h)}</th>`).join('')}</tr>${t.rows.map((r, i) => `<tr>${r.map((v, c) => { const x = e(txt(v, c)); return `<td${right(c) ? ' align="right"' : ''}>${t.bold.includes(i) ? `<b>${x}</b>` : x}</td>`; }).join('')}</tr>`).join('')}</table>`;
  return {html, text: [t.title, ...t.sub, t.head.join('\t'), ...t.rows.map(r => r.map(txt).join('\t'))].join('\n')};
}
const BGT_LV = {세: 3, 목: 2, 항: 1, 관: 0};
export function searchBudget(records = [], query = '', {max = 300} = {}) {
  const toks = String(query || '').trim().split(/\s+/).map(bgtNorm).filter(Boolean);
  if (!toks.length) return {rows: [], mode: '', literal: 0, total: 0};
  const alts = toks.map(bgtAlternatives);
  const scored = [];
  for (const r of records) {
    const own = bgtNorm(r.name + r.code), ctx = bgtNorm(r.trail.join('') + r.projectName);
    const hay = own + ctx;
    const lit = toks.every(t => hay.includes(t));
    const syn = alts.every(a => a.some(t => hay.includes(t)));
    const any = alts.some(a => a.some(t => hay.includes(t)));
    scored.push({r, lit, syn, any, ownHits: alts.filter(a => a.some(t => own.includes(t))).length});
  }
  // 과목 이름 자체에 단어가 있는 것을 우선한다(상위 과목 이름만 맞는 하위 과목은 제외). 하나도 없으면 사업·상위 과목 이름으로 찾는 것으로 보고 포함한다.
  let pick = scored.filter(s => s.syn && s.ownHits > 0), mode = 'all';
  if (!pick.length) pick = scored.filter(s => s.syn);
  if (!pick.length) { pick = scored.filter(s => s.any); mode = pick.length ? 'any' : ''; }
  pick.sort((a, b) => (b.lit - a.lit) || (b.ownHits - a.ownHits) || (a.r.empty - b.r.empty) || ((BGT_LV[b.r.level] || 0) - (BGT_LV[a.r.level] || 0)) || (b.r.executed - a.r.executed));
  return {rows: pick.slice(0, max).map(s => s.r), mode, literal: pick.filter(s => s.lit).length, total: pick.length};
}

// ---------------------------------------------------------------------------
// 지출 확인: 건의/품의 금액 대비 실제로 쓴 내역(법인카드 승인, 계좌이체)을 사용자에게 먼저 묻고 대조한다.
// ---------------------------------------------------------------------------
// 입력 금액은 숫자(쉼표·원 허용)만 인정한다. '-100', '1e6', '1.5'는 거부.
const strictWon = s => { const t = String(s ?? '').replace(/[,\s]|원$/g, ''); return /^\d+$/.test(t) && Number.isSafeInteger(Number(t)) && Number(t) > 0 ? Number(t) : 0; };
export const validYmd = s => { const t = String(s || '').replace(/\D/g, ''); if (t.length !== 8) return false; const d = new Date(Date.UTC(+t.slice(0, 4), +t.slice(4, 6) - 1, +t.slice(6))); return d.toISOString().slice(0, 10).replace(/-/g, '') === t; };
export function checkPaymentEntry(entry = {}, planned = 0, now = new Date()) {
  const today = kstNow(now).date.replace(/-/g, '');
  const errors = [], warns = [];
  const plannedInput = String(planned ?? '').trim();
  const plannedValue = strictWon(plannedInput);
  if (!plannedValue) errors.push(plannedInput ? '건의·품의 금액은 양의 정수로 입력하세요' : '건의·품의 금액을 확인해 입력하세요');
  planned = plannedValue;
  const d8 = s => String(s || '').replace(/\D/g, '').slice(0, 8);
  const cards = (entry.cards || []).filter(r => r.merchant || r.amount || r.date || r.approval);
  const trans = (entry.transfers || []).filter(r => r.payee || r.amount || r.account || r.bank || r.date);
  if (!cards.length && !trans.length) errors.push('법인카드 사용 내역이나 계좌이체 내역을 한 건 이상 입력하세요');
  cards.forEach((r, i) => {
    const n = `카드 ${i + 1}번`;
    if (!strictWon(r.amount)) errors.push(`${n}: 금액은 숫자만 입력하세요(예: 120000)`);
    if (!String(r.merchant || '').trim()) errors.push(`${n}: 가맹점(사용처)을 입력하세요`);
    if (!validYmd(r.date)) errors.push(`${n}: 사용일을 실제 날짜 8자리(예: 20261105)로 입력하세요`);
    else if (d8(r.date) > today) errors.push(`${n}: 사용일이 오늘 이후입니다`);
    if (!String(r.approval || '').trim()) warns.push(`${n}: 승인번호가 비어 있습니다(영수증과 대조하려면 입력 권장)`);
  });
  trans.forEach((r, i) => {
    const n = `이체 ${i + 1}번`;
    if (!strictWon(r.amount)) errors.push(`${n}: 금액은 숫자만 입력하세요(예: 120000)`);
    if (!String(r.payee || '').trim()) errors.push(`${n}: 받는 사람(예금주·업체)을 입력하세요`);
    if (!String(r.bank || '').trim()) errors.push(`${n}: 은행을 입력하세요`);
    if (String(r.account || '').replace(/\D/g, '').length < 8) errors.push(`${n}: 계좌번호를 확인하세요(숫자 8자리 이상)`);
    if (d8(r.date).length !== 8) warns.push(`${n}: 이체(예정)일이 비어 있거나 형식이 다릅니다`);
  });
  const cardTotal = cards.reduce((a, r) => a + strictWon(r.amount), 0), transTotal = trans.reduce((a, r) => a + strictWon(r.amount), 0);
  const total = cardTotal + transTotal, diff = planned ? total - planned : 0;
  if (planned && diff > 0) errors.push(`입력 합계 ${total.toLocaleString('en-US')}원이 건의·품의 금액 ${planned.toLocaleString('en-US')}원보다 ${diff.toLocaleString('en-US')}원 많습니다(초과 집행)`);
  else if (planned && diff < 0) warns.push(`입력 합계가 건의·품의 금액보다 ${(-diff).toLocaleString('en-US')}원 적습니다(잔액)`);
  if (!planned) warns.push('건의·품의 금액을 찾지 못해 대조하지 못했습니다');
  const seen = new Set(), dup = [];
  for (const r of cards) { const k = `${d8(r.date)}|${String(r.approval || '').trim()}|${parseWon(r.amount)}`; if (r.approval && seen.has(k)) dup.push(r.merchant); seen.add(k); }
  if (dup.length) errors.push(`같은 카드 승인이 중복 입력됨: ${dup.join(', ')}`);
  return {ok: errors.length === 0, errors, warns, cardTotal, transTotal, total, planned, diff, cards, trans};
}
export const maskAccount = a => { const s = String(a || '').replace(/\D/g, ''); return s.length > 4 ? '*'.repeat(s.length - 4) + s.slice(-4) : s; };
