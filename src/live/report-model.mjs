// GW 비서 · 흐름·보고(실적·현황, 보고서 작성, 점검·브리핑) 순수 계산 모듈 (v1.258).
// DOM·저장소·네트워크 접근 금지. 비공개 이름은 rp / RP_ 접두.
import {kstNow, dayNumber, fmtYmd, cleanTitle, fmtDays, approvalStatus, reportKind, REPORT_DOC_KINDS, reportDocKind, reportByProject, weeklyReport, weeklyDraftPeriod, STATE_LABEL} from './briefing.mjs';
import {budgetRate, budgetRateText} from './budget-model.mjs';
import {deptGraph, deptPrivate, deptKind, DEPT_KIND} from './route-model.mjs';

const rpPad = n => String(n).padStart(2, '0');
const rpIso = ms => new Date(ms).toISOString().slice(0, 10);
const rpYmd8 = v => String(v || '').replace(/\D/g, '').slice(0, 8);
const rpDash = v => { const s = rpYmd8(v); return s.length === 8 ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : ''; };
const rpWon = n => Number(n || 0).toLocaleString('ko-KR');
const rpClean = t => cleanTitle(String(t || '').replace(/^\(\d{2}-\d{2}\)/, ''));
const RP_PERSONAL = /연차휴가신청서|연가신청서|휴가신청서|병가신청서|공가신청서|출장신청서|외출신청서|조퇴신청서|근태신청서|근무일대체신청서|연장근무신청서|시간외근무신청서/;
const RP_PERSONAL_TITLE = /^(?:\(\d{2}-\d{2}\)\s*)?(?:연가|연차|반차|휴가|병가|공가|출장|외출|조퇴|시간외|연장근무|근무일대체)\s*(?:신청|계|원)(?:서)?$/;
const rpIsPersonal = d => RP_PERSONAL.test(d.form || '') || RP_PERSONAL_TITLE.test(String(d.title || '').trim()) || (/^\(\d{2}-\d{2}\)/.test(d.title || '') && /휴가|연가|외출|반차|출장|시간외|대체|근무일대체|연장근무|조퇴/.test(d.title || ''));

export const REPORT_TEMPLATES = [
  {id: 'personal', label: '개인 업무실적', desc: '내 상신·접수·완료 할 일·예정 사항'},
  {id: 'dept', label: '부서 업무보고', desc: '부서문서함 기록물철별 추진 실적(근태·개인별 건수 제외)'},
  {id: 'project', label: '사업·예산 요약', desc: '관심 사업 예산 집행과 사업별 추진 문서'},
  {id: 'briefing', label: '오늘 브리핑', desc: '오늘 처리할 일·기한·일정·예산 한 장 요약'},
];

export const REPORT_SOURCES = [
  {id: 'submitted', label: '상신 문서'},
  {id: 'receipts', label: '접수 처리'},
  {id: 'todos', label: '완료 할 일'},
  {id: 'budget', label: '관심 사업 예산'},
  {id: 'next', label: '다음 7일 예정'},
  {id: 'policy', label: '정책 근거'},
];

export const REPORT_AI_MODES = [
  {id: 'summary', label: '핵심 3줄 요약'},
  {id: 'formal', label: '보고 문체 다듬기'},
  {id: 'merge', label: '중복 항목 묶기'},
];

/** 기간 프리셋 → {from:'YYYY-MM-DD', to:'YYYY-MM-DD'} (KST 기준). */
export function reportRangeCalc(preset = 'week', now = new Date()) {
  const k = kstNow(now), y = k.y, m = k.m, d = k.d;
  const base = Date.UTC(y, m - 1, d);
  const dow = new Date(base).getUTCDay() || 7; // 월=1..일=7
  const shift = off => rpIso(base + off * 86400000);
  if (preset === 'month') return {from: rpIso(Date.UTC(y, m - 1, 1)), to: shift(0)};
  if (preset === 'lastmonth') return {from: rpIso(Date.UTC(y, m - 2, 1)), to: rpIso(Date.UTC(y, m - 1, 0))};
  if (preset === 'quarter') { const qm = Math.floor((m - 1) / 3) * 3; return {from: rpIso(Date.UTC(y, qm, 1)), to: shift(0)}; }
  if (preset === 'year') return {from: `${y}-01-01`, to: shift(0)};
  if (preset === 'lastyear') return {from: `${y - 1}-01-01`, to: `${y - 1}-12-31`};
  return {from: shift(preset === 'last' ? -dow - 6 : preset === 'recent' ? -6 : 1 - dow), to: shift(preset === 'last' ? -dow - 2 : 0)};
}

/** 기간 안의 날짜인지 확인. 기간이 주어졌으면 날짜 없는 항목은 포함하지 않는다. */
const rpInRange = (ymd, from8, to8) => { const d = rpYmd8(ymd); if (!d) return !from8 && !to8; return (!from8 || d >= from8) && (!to8 || d <= to8); };
const rpWeekStart = iso => { const n = dayNumber(iso); const dow = (new Date(n * 864e5).getUTCDay() + 6) % 7; return rpIso((n - dow) * 864e5); };
const rpMd = iso => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`;

/**
 * 실적·현황 탭용 기간 요약과 인터랙티브 드릴다운 데이터.
 * scope: 'mine' | 'dept'. 부서 모드는 근태 신청을 제외하고 직원별 처리 건수를 만들지 않는다.
 */
export function reportPeriodSummary({docs = [], receipts = [], todos = [], deptDocs = [], scope = 'mine', from = '', to = '', compName = ''} = {}) {
  const from8 = rpYmd8(from), to8 = rpYmd8(to);
  const days = from8.length === 8 && to8.length === 8 ? Math.max(1, dayNumber(rpDash(to8)) - dayNumber(rpDash(from8)) + 1) : 7;
  const gran = days <= 14 ? 'day' : days <= 95 ? 'week' : 'month';

  const makeBuckets = list => {
    const map = new Map();
    if (gran === 'day' && from8.length === 8 && to8.length === 8) {
      for (let n = dayNumber(rpDash(from8)); n <= dayNumber(rpDash(to8)); n++) {
        const k = rpIso(n * 864e5); map.set(k, {id: k, label: rpMd(k), count: 0, itemIds: []});
      }
    } else if (gran === 'week' && from8.length === 8 && to8.length === 8) {
      for (let n = dayNumber(rpWeekStart(rpDash(from8))); n <= dayNumber(rpDash(to8)); n += 7) {
        const k = rpIso(n * 864e5); map.set(k, {id: k, label: rpMd(k), count: 0, itemIds: []});
      }
    } else if (from8.length === 8 && to8.length === 8) {
      const a = +from8.slice(0, 4) * 12 + +from8.slice(4, 6) - 1, b = +to8.slice(0, 4) * 12 + +to8.slice(4, 6) - 1;
      for (let i = a; i <= b; i++) {
        const y = Math.floor(i / 12), mo = i % 12 + 1, k = `${y}-${rpPad(mo)}`;
        map.set(k, {id: k, label: `${mo}월`, count: 0, itemIds: []});
      }
    }
    for (const it of list) {
      if (!it.date) continue;
      const k = gran === 'day' ? it.date : gran === 'week' ? rpWeekStart(it.date) : it.date.slice(0, 7);
      const b = map.get(k) || {id: k, label: gran === 'month' ? `${Number(k.slice(5, 7))}월` : rpMd(k), count: 0, itemIds: []};
      b.count++; b.itemIds.push(it.id); map.set(k, b);
    }
    return [...map.values()].sort((a, b) => a.id.localeCompare(b.id));
  };

  if (scope === 'dept') {
    const inPeriod = (deptDocs || []).filter(d => rpInRange(d.date, from8, to8));
    const skippedPrivate = inPeriod.filter(deptPrivate).length;
    const usable = inPeriod.filter(d => !deptPrivate(d));
    const maskedForGraph = inPeriod.map(d => ({...d, key: d.key || d.task || d.group || 'etc', ...(d.secret ? {from: '', to: ''} : {})}));
    const g = deptGraph(maskedForGraph, {today: rpDash(to8) || kstNow(new Date()).date, comp: compName, small: 1, orgMax: 8});
    const items = usable.map((d, i) => ({
      id: `dept:${d.id || i}`,
      title: d.secret ? '비공개 문서' : rpClean(d.title || '(제목 없음)'),
      date: rpDash(d.date),
      kind: (DEPT_KIND.find(x => x.id === deptKind(d)) || {label: '기안'}).label,
      project: d.task || d.group || '기타',
      group: d.group || '기타',
      status: d.in ? '접수' : d.sent ? '발송' : '완료',
      docNo: d.secret ? '' : (d.no || ''),
      url: d.secret ? '' : (d.url || ''),
      from: d.secret ? '' : (d.in ? String(d.from || '').replace('/', ' ') : ''),
      secret: !!d.secret,
      source: 'dept',
    })).sort((a, b) => b.date.localeCompare(a.date));
    const byKind = {};
    for (const it of items) byKind[it.kind] = (byKind[it.kind] || 0) + 1;
    const kinds = DEPT_KIND.map(x => ({id: x.label, label: x.label, count: byKind[x.label] || 0})).filter(x => x.count > 0);
    const byProj = new Map();
    for (const it of items) {
      const p = byProj.get(it.project) || {key: it.project, name: it.project, group: it.group, count: 0, kinds: {}, itemIds: []};
      p.count++; p.kinds[it.kind] = (p.kinds[it.kind] || 0) + 1; p.itemIds.push(it.id); byProj.set(it.project, p);
    }
    const projects = [...byProj.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
    const orgs = (g.orgs || []).filter(o => o.id !== '기타 기관').map(o => ({
      name: o.id,
      count: g.links.filter(l => l.a === 'o:' + o.id).reduce((s, l) => s + l.n, 0),
    })).sort((a, b) => b.count - a.count);
    return {
      scope: 'dept', gran, days, total: items.length, done: items.length, going: 0,
      receiptN: items.filter(x => x.kind === '접수').length, todoDoneN: 0, personalN: 0, skippedPrivate,
      buckets: makeBuckets(items), projects, kinds, orgs, items,
    };
  }

  // 내 업무 범위
  const subAll = (docs || []).filter(d => rpInRange(d.date, from8, to8));
  const recvFromSub = subAll.filter(d => d.form === '접수문서');
  const subWork = subAll.filter(d => d.form !== '접수문서' && !rpIsPersonal(d));
  const personalN = subAll.filter(d => d.form !== '접수문서' && rpIsPersonal(d)).length;
  const doneN = subWork.filter(d => approvalStatus(d).kind === 'done').length;
  const goingN = subWork.length - doneN;

  // 접수 중복 제거(docId 또는 제목 기준)
  const seenRecv = new Set();
  const recvMerged = [];
  for (const r of [...(receipts || []).filter(r => rpInRange(r.date, from8, to8)), ...recvFromSub]) {
    const k = r.docId ? 'id:' + r.docId : 't:' + rpClean(r.title).slice(0, 60) + '|' + rpYmd8(r.date);
    if (seenRecv.has(k)) continue;
    seenRecv.add(k); recvMerged.push(r);
  }

  const todoDone = (todos || []).filter(t => t && t.done && rpInRange(t.doneDate || t.due || t.start, from8, to8));
  const projGroup = reportByProject(subWork);
  const docToProj = new Map();
  for (const p of projGroup.projects) {
    // reportByProject returns summary; map by matching project name or fallback
    docToProj.set(p.name, p);
  }
  const projOfDoc = d => {
    const m = String(d.title || '').match(/[『「]([^』」]{2,40})[』」]/);
    if (m) return m[1].replace(/[‘’'"]/g, '').replace(/\s+/g, ' ').trim();
    const hit = projGroup.projects.find(p => String(d.title || '').replace(/\s+/g, '').includes(p.name.replace(/\s+/g, '')));
    return hit ? hit.name : '일반 업무';
  };

  const items = [];
  subWork.forEach((d, i) => {
    const st = approvalStatus(d);
    items.push({
      id: `sub:${d.docId || i}`,
      title: rpClean(d.title || '(제목 없음)'),
      date: rpDash(d.date),
      kind: reportDocKind(d),
      project: projOfDoc(d),
      group: '',
      status: st.kind === 'done' ? '결재완료' : st.kind === 'rejected' ? '반려·회수' : '진행중',
      docNo: d.docNo || '',
      url: d.url || '',
      from: '',
      secret: false,
      source: 'submitted',
    });
  });
  recvMerged.forEach((r, i) => {
    items.push({
      id: `recv:${r.docId || i}`,
      title: rpClean(r.title || '(제목 없음)'),
      date: rpDash(r.date),
      kind: '접수 처리',
      project: '접수 공문',
      group: '',
      status: '접수',
      docNo: r.docNo || '',
      url: r.url || '',
      from: [r.sendOrg, r.sendDept].filter(Boolean).join(' '),
      secret: false,
      source: 'receipts',
    });
  });
  todoDone.forEach((t, i) => {
    items.push({
      id: `todo:${t.id || i}`,
      title: rpClean(t.title || '(제목 없음)'),
      date: rpDash(t.doneDate || t.due || t.start),
      kind: '완료 할 일',
      project: t.biz || '할 일',
      group: '',
      status: '완료',
      docNo: '',
      url: '',
      from: t.kind || '',
      secret: false,
      source: 'todos',
    });
  });
  items.sort((a, b) => b.date.localeCompare(a.date));

  const kindMap = new Map();
  for (const k of [...REPORT_DOC_KINDS, '접수 처리', '완료 할 일']) kindMap.set(k, 0);
  for (const it of items) kindMap.set(it.kind, (kindMap.get(it.kind) || 0) + 1);
  const kinds = [...kindMap.entries()].filter(([, n]) => n > 0).map(([label, count]) => ({id: label, label, count}));

  const byProj = new Map();
  for (const it of items.filter(x => x.source === 'submitted')) {
    const p = byProj.get(it.project) || {key: it.project, name: it.project, group: '', count: 0, kinds: {}, itemIds: []};
    p.count++; p.kinds[it.kind] = (p.kinds[it.kind] || 0) + 1; p.itemIds.push(it.id); byProj.set(it.project, p);
  }
  const projects = [...byProj.values()].sort((a, b) => (a.name === '일반 업무') - (b.name === '일반 업무') || b.count - a.count || a.name.localeCompare(b.name));

  return {
    scope: 'mine', gran, days, total: subWork.length, done: doneN, going: goingN,
    receiptN: recvMerged.length, todoDoneN: todoDone.length, personalN, skippedPrivate: 0,
    buckets: makeBuckets(items.filter(x => x.source === 'submitted')), projects, kinds, orgs: [], items,
  };
}

/** 실적·현황 목록을 버킷·사업·유형·검색어로 거른다(순수 함수). */
export function reportFilterItems(items = [], {bucketSet = null, project = '', kind = '', q = ''} = {}) {
  const kw = String(q || '').trim().toLowerCase();
  return (items || []).filter(it => {
    if (bucketSet && !bucketSet.has(it.id)) return false;
    if (project && it.project !== project) return false;
    if (kind && it.kind !== kind) return false;
    if (kw) {
      const hay = `${it.title || ''} ${it.project || ''} ${it.kind || ''} ${it.docNo || ''} ${it.from || ''} ${it.date || ''}`.toLowerCase();
      if (!hay.includes(kw)) return false;
    }
    return true;
  });
}

/** 관심 사업 예산 한 줄 목록 (행정 용어: 예산·집행·잔액·집행률·전액 집행·예산 초과). */
export function reportBudgetRows(projects = [], settingsBudget = []) {
  const out = [];
  for (const p of (projects || []).filter(x => x && !x.error && Array.isArray(x.rows) && x.rows.length)) {
    const cfg = (settingsBudget || []).find(b => b && b.project === p.project && (b.filter || '') === (p.filter || ''));
    const name = (cfg && cfg.label) || p.label || p.project;
    const head = !p.filter && p.total && Number.isFinite(Number(p.total.budget)) ? p.total : p.rows[0];
    const budget = Number(head.budget) || 0, executed = Number(head.executed) || 0, balance = Number(head.balance ?? (budget - executed)) || 0;
    const rate = budgetRate(executed, budget);
    const status = budget > 0 && executed > budget ? '예산 초과' : budget > 0 && balance === 0 ? '전액 집행' : '집행 중';
    out.push({project: p.project, filter: p.filter || '', code: head.code || '', name, budget, executed, balance, rate, rateText: budgetRateText(executed, budget), status});
  }
  return out;
}

/** 향후 N일 예정(기한·일정·미완료 할 일) 줄 목록. */
export function reportNextItems({deadlines = [], events = [], todos = [], today = '', days = 7} = {}) {
  const t0 = dayNumber(today || kstNow(new Date()).date), end = t0 + days;
  const out = [], seen = new Set();
  const push = (date, kind, title) => {
    const d = rpDash(date); if (!d) return;
    const n = dayNumber(d); if (n < t0 || n > end) return;
    const k = d + '|' + rpClean(title).slice(0, 40); if (seen.has(k)) return;
    seen.add(k); out.push({id: 'next:' + out.length, date: d, kind, title: rpClean(title), text: `${rpMd(d)} [${kind}] ${rpClean(title)}`});
  };
  for (const x of deadlines || []) push(x.date, '기한', x.title);
  for (const e of events || []) push(e.start, '일정', e.title);
  for (const t of (todos || []).filter(x => x && !x.done && x.due)) push(t.due, '할 일', t.title);
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** 정책 동향 근거 바구니 → 참고 근거 항목. */
export function reportPolicyItems(basket = []) {
  return (Array.isArray(basket) ? basket : []).slice(0, 15).map((x, i) => ({
    id: 'pol:' + i,
    title: rpClean(x.t || ''),
    memo: String(x.m || '').trim(),
    source: [x.k, x.s, x.d ? rpDash(x.d) || x.d : ''].filter(Boolean).join(' · '),
    url: x.u || '',
    text: `${rpClean(x.t || '')}${x.m ? ` — ${String(x.m).trim()}` : ''}${x.s ? ` (${x.s})` : ''}`,
  })).filter(x => x.title);
}

/**
 * 블록형 보고서 조립 + 개조식 텍스트 + 내보내기 구조체(HWPX/XLSX).
 * template: 'personal' | 'dept' | 'project' | 'briefing'
 */
export function reportBuildStructured({
  template = 'personal', from = '', to = '', me = '', deptName = '', compName = '',
  submitted = [], receipts = [], deptDocs = [], todos = [], budgetRows = [],
  deadlines = [], events = [], policyBasket = [], manualItems = [], basketIds = [],
  excludedIds = [], sources = {submitted: true, receipts: true, todos: true, budget: false, next: true, policy: false},
  briefSummary = null, briefMineList = [], now = new Date(),
} = {}) {
  const from8 = rpYmd8(from), to8 = rpYmd8(to), ex = new Set(excludedIds || []), bset = new Set(basketIds || []);
  const onlyBasket = bset.size > 0;
  const kNow = kstNow(now), todayStr = kNow.date;
  const md = s => s && s.length === 8 ? `${Number(s.slice(4, 6))}.${Number(s.slice(6, 8))}.` : '';
  const kindWord = reportKind(from8, to8);
  const periodFull = from8.length === 8 && to8.length === 8 ? `${rpDash(from8)} ~ ${rpDash(to8)}` : '확인 불가';

  const sections = [];
  const detailRows = [];
  const addDetail = (id, row) => { if (!ex.has(id)) detailRows.push(row); };
  const addSec = (id, title, rawItems, unit = '건') => {
    const items = rawItems.map(it => ({...it, included: !ex.has(it.id)}));
    if (items.length) sections.push({id, title, unit, items});
  };

  let headTitle = `□ ${kindWord} 업무 실적 (${md(from8)} ~ ${md(to8)})${me ? ` — ${me}` : ''}`;

  if (template === 'dept') {
    headTitle = `□ ${deptName ? deptName + ' ' : ''}${kindWord} 부서 업무보고 (${md(from8)} ~ ${md(to8)})`;
    const sum = reportPeriodSummary({deptDocs, scope: 'dept', from: from8, to: to8, compName});
    const pickItems = onlyBasket ? sum.items.filter(x => bset.has(x.id)) : sum.items;
    const byGroup = new Map();
    for (const it of pickItems) {
      const k = it.project || '기타';
      const arr = byGroup.get(k) || [];
      arr.push(it); byGroup.set(k, arr);
    }
    for (const [proj, list] of [...byGroup.entries()].sort((a, b) => b[1].length - a[1].length)) {
      addSec('dept:' + proj, proj, list.slice(0, 20).map(x => ({
        id: x.id,
        text: `${x.title}${x.docNo ? ` (${x.docNo})` : ''}${x.from ? ` [${x.from}]` : ''} — ${x.kind}`,
        date: x.date, kind: x.kind, project: proj, docNo: x.docNo, status: x.status,
      })));
      for (const x of list) addDetail(x.id, [x.date, proj, x.kind, x.title, x.docNo, x.status]);
    }
    if (sum.orgs.length) {
      addSec('dept-orgs', '주요 대외·관계 기관', sum.orgs.slice(0, 8).map((o, i) => ({
        id: 'org:' + i, text: `${o.name} ${o.count}건`, date: '', kind: '기관', project: '', docNo: '', status: '',
      })));
    }
  } else if (template === 'project') {
    headTitle = `□ 사업별 추진 및 예산 집행 요약 (${md(from8)} ~ ${md(to8)})${me ? ` — ${me}` : ''}`;
    if (budgetRows.length) {
      addSec('budget', '관심 사업 예산 집행', budgetRows.map((b, i) => ({
        id: 'bgt:' + (b.project + ':' + b.filter || i),
        text: `${b.name}: 예산 ${rpWon(b.budget)}원 · 집행 ${rpWon(b.executed)}원 · 잔액 ${rpWon(b.balance)}원 (집행률 ${b.rateText}, ${b.status})`,
        date: todayStr, kind: '예산', project: b.name, docNo: b.project, status: b.status,
      })), '개');
    }
    const sum = reportPeriodSummary({docs: submitted, receipts, todos, scope: 'mine', from: from8, to: to8});
    const workItems = (onlyBasket ? sum.items.filter(x => bset.has(x.id)) : sum.items).filter(x => x.source === 'submitted');
    const byProj = new Map();
    for (const it of workItems) {
      const arr = byProj.get(it.project) || [];
      arr.push(it); byProj.set(it.project, arr);
    }
    for (const [proj, list] of [...byProj.entries()].sort((a, b) => b[1].length - a[1].length)) {
      addSec('proj:' + proj, `『${proj}』 추진 문서`, list.map(x => ({
        id: x.id, text: `[${x.kind}] ${x.title}${x.docNo ? ` (${x.docNo})` : ''} — ${x.status}`,
        date: x.date, kind: x.kind, project: proj, docNo: x.docNo, status: x.status,
      })));
      for (const x of list) addDetail(x.id, [x.date, proj, x.kind, x.title, x.docNo, x.status]);
    }
  } else if (template === 'briefing') {
    headTitle = `□ 오늘 업무 브리핑 (${todayStr})${me ? ` — ${me}` : ''}`;
    const m = (briefSummary && briefSummary.mine) || {};
    addSec('brief-sum', '오늘 업무 현황', [
      {id: 'bs:1', text: `내 처리·확인할 일 ${m.total ?? briefMineList.length}건 (급함 ${m.urgent ?? 0} · 할 일 ${m.todo ?? 0} · 확인 ${(m.check ?? 0) + (m.confirm ?? 0)}) · 참고 ${briefSummary?.ref ?? 0}건`},
      ...(briefSummary && briefSummary.leaveRemaining !== undefined && briefSummary.leaveRemaining !== null ? [{id: 'bs:2', text: `잔여 연차 ${fmtDays(briefSummary.leaveRemaining)}`}] : []),
    ]);
    if (briefMineList.length) {
      addSec('brief-mine', '우선 처리할 일', briefMineList.slice(0, 20).map((x, i) => ({
        id: 'bm:' + (x.key || i),
        text: `[${STATE_LABEL[x.state] || '확인'}] ${rpClean(x.title)}${x.headline ? ` — ${x.headline}` : ''}${x.deadline ? ` (기한 ${x.deadline.date.slice(5)})` : ''}`,
        date: x.when || '', kind: STATE_LABEL[x.state] || '확인', project: x.area || '', docNo: '', status: x.headline || '',
      })));
      for (const x of briefMineList.slice(0, 30)) addDetail('bm:' + (x.key || ''), [x.when || '', x.area || '', STATE_LABEL[x.state] || '확인', rpClean(x.title), '', x.deadline ? x.deadline.date : '']);
    }
    if (budgetRows.length) {
      addSec('budget', '관심 사업 예산', budgetRows.map((b, i) => ({
        id: 'bgt:' + i, text: `${b.name}: 집행률 ${b.rateText} (잔액 ${rpWon(b.balance)}원)`,
      })), '개');
    }
  } else {
    // personal (기본 개인 업무실적)
    const sum = reportPeriodSummary({docs: submitted, receipts, todos, scope: 'mine', from: from8, to: to8});
    const pick = list => (onlyBasket ? list.filter(x => bset.has(x.id)) : list);
    if (sources.submitted !== false) {
      const subItems = pick(sum.items.filter(x => x.source === 'submitted'));
      addSec('submitted', '기안·보고',
        subItems.map(x => ({
          id: x.id, text: `${x.title}${x.docNo ? ` (${x.docNo})` : ''}${x.status !== '결재완료' ? ` — ${x.status}` : ''}`,
          date: x.date, kind: x.kind, project: x.project, docNo: x.docNo, status: x.status,
        })));
      for (const x of subItems) addDetail(x.id, [x.date, x.project, x.kind, x.title, x.docNo, x.status]);
    }
    if (sources.receipts !== false) {
      const recItems = pick(sum.items.filter(x => x.source === 'receipts'));
      addSec('receipts', '접수 처리', recItems.map(x => ({
        id: x.id, text: `${x.title}${x.from ? ` (${x.from})` : ''}`,
        date: x.date, kind: '접수 처리', project: '접수 공문', docNo: x.docNo, status: '접수',
      })));
      for (const x of recItems) addDetail(x.id, [x.date, '접수 공문', '접수 처리', x.title, x.docNo, x.from || '접수']);
    }
    if (sources.todos !== false) {
      const tdItems = pick(sum.items.filter(x => x.source === 'todos'));
      addSec('todos', '완료한 할 일', tdItems.map(x => ({
        id: x.id, text: `${x.project && x.project !== '할 일' ? `[${x.project}] ` : ''}${x.title}${x.date ? ` (${rpMd(x.date)})` : ''}`,
        date: x.date, kind: '완료 할 일', project: x.project, docNo: '', status: '완료',
      })));
      for (const x of tdItems) addDetail(x.id, [x.date, x.project, '완료 할 일', x.title, '', '완료']);
    }
    if (sources.budget && budgetRows.length) {
      addSec('budget', '관심 사업 예산 집행', budgetRows.map((b, i) => ({
        id: 'bgt:' + i, text: `${b.name}: 예산 ${rpWon(b.budget)}원 · 집행 ${rpWon(b.executed)}원 · 잔액 ${rpWon(b.balance)}원 (집행률 ${b.rateText})`,
      })), '개');
    }
  }

  // 공통 추가 구역: 다음 7일 예정, 정책 근거 바구니, 수기 실적
  if (sources.next && template !== 'briefing') {
    const nexts = reportNextItems({deadlines, events, todos, today: todayStr, days: 7});
    if (nexts.length) addSec('next', '향후 7일 추진 예정', nexts.slice(0, 12));
  }
  if (sources.policy) {
    const pols = reportPolicyItems(policyBasket);
    if (pols.length) addSec('policy', '정책·제도 참고 근거', pols);
  }
  const manuals = (Array.isArray(manualItems) ? manualItems : []).filter(x => x && String(x.text || '').trim());
  if (manuals.length) {
    addSec('manual', '기타 실적·회의·활동', manuals.map((m, i) => ({
      id: m.id || 'man:' + i, text: String(m.text).trim(), date: m.date || todayStr, kind: '직접 입력', project: '기타 실적', docNo: '', status: '',
    })));
    for (const m of manuals) addDetail(m.id || 'man:' + manuals.indexOf(m), [m.date || todayStr, '기타 실적', '직접 입력', String(m.text).trim(), '', '']);
  }

  // 개조식 텍스트 직렬화 (체크된 항목만 포함, 구역 건수도 포함 건수 기준)
  const lines = [headTitle];
  let includedCount = 0;
  for (const s of sections) {
    const active = s.items.filter(x => x.included);
    if (!active.length) continue;
    const subStat = s.id === 'submitted' ? ` (결재완료 ${active.filter(x => x.status === '결재완료').length}, 진행·기타 ${active.filter(x => x.status !== '결재완료').length})` : '';
    const hdr = s.id === 'brief-sum' || s.id === 'dept-orgs' ? s.title : `${s.title} ${active.length}${s.unit || '건'}${subStat}`;
    lines.push('', `○ ${hdr}`);
    for (const it of active) { lines.push(`  - ${it.text}`); includedCount++; }
  }
  if (!includedCount) lines.push('', '○ 선택된 기간·조건에 해당하는 실적 항목이 없습니다.');
  lines.push('', `※ 그룹웨어 목록 기준 자동 초안(${todayStr}). 제출 전 내용을 확인·보완하세요.`);

  // 요약 지표 표 (HWPX/XLSX 상단 요약용 — 포함된 항목이 있는 구역만)
  const summaryRows = sections.filter(s => s.items.some(x => x.included)).map(s => [s.title, `${s.items.filter(x => x.included).length}${s.unit || '건'}`]);
  const text = lines.join('\n');
  return {
    title: headTitle.replace(/^□\s*/, ''),
    periodFull,
    sections,
    includedCount,
    text,
    summaryRows,
    detailHead: ['일자', '사업·구분', '유형', '제목 · 내용', '문서번호', '상태 · 비고'],
    detailRows: detailRows.filter((_, i) => i < 500),
    budgetRows,
  };
}

/** 원문 개조식 텍스트를 HWPX 구조화 보고서 입력으로 파싱한다(직접 편집한 내용도 그대로 반영). */
export function reportParseForHwpx(text = '', {summary = [], detailHead = [], detailRows = []} = {}) {
  const meta = [], paragraphs = [];
  let title = '';
  for (const raw of String(text || '').split(/\r?\n/)) {
    const l = raw.trim();
    if (!l) continue;
    if (/^\[.+\]$/.test(l)) { meta.push(l.slice(1, -1)); continue; }
    if (l.startsWith('□')) {
      if (!title) title = l.replace(/^□\s*/, '');
      paragraphs.push({level: 'h1', text: l});
    } else if (l.startsWith('○')) {
      paragraphs.push({level: 'h2', text: l});
    } else if (l.startsWith('-') || l.startsWith('·')) {
      paragraphs.push({level: 'item', text: l});
    } else if (l.startsWith('※')) {
      paragraphs.push({level: 'note', text: l});
    } else {
      paragraphs.push({level: 'body', text: l});
    }
  }
  const period = weeklyDraftPeriod(text);
  const finalTitle = title || `업무 실적 보고서${period?.label ? ' (' + (period.full || period.label) + ')' : ''}`;
  return {
    title: finalTitle,
    sub: meta.length ? meta : ['GW 비서에서 내려받음'],
    summary: summary.length ? {head: ['구분', '건수'], rows: summary, widths: [54, 20], center: [1]} : null,
    paragraphs: paragraphs.length ? paragraphs : [{level: 'body', text: String(text || '').trim() || '(내용 없음)'}],
    table: detailRows.length ? {title: '붙임. 세부 실적 목록', head: detailHead, rows: detailRows, widths: [12, 18, 12, 34, 16, 12], center: [0, 2, 5]} : null,
  };
}

/** 다중 시트 엑셀 내보내기용 시트 묶음 생성. */
export function reportBuildXlsxSheets({title = '업무 실적 보고서', meta = [], text = '', detailHead = [], detailRows = [], budgetRows = []} = {}) {
  const sheets = [];
  const rows = [];
  for (const raw of String(text || '').split(/\r?\n/)) {
    const l = raw.trim();
    if (!l || /^\[.+\]$/.test(l)) continue;
    const kind = l.startsWith('□') ? '주요 영역' : l.startsWith('○') ? '세부 과업' : l.startsWith('-') ? '실적 내용' : l.startsWith('※') ? '참고' : '내용';
    rows.push([kind, l]);
  }
  sheets.push({
    name: '보고서 요약', title, sub: meta.length ? meta : ['GW 비서에서 내려받음'],
    head: ['구분', '보고 내용'], rows: rows.length ? rows : [['내용', '(내용 없음)']], widths: [16, 78], center: [0],
  });
  if (detailRows.length) {
    sheets.push({
      name: '세부 실적 목록', title: `${title} — 세부 목록`, sub: [`총 ${detailRows.length}건`],
      head: detailHead.length ? detailHead : ['일자', '사업·구분', '유형', '제목 · 내용', '문서번호', '상태 · 비고'],
      rows: detailRows, widths: [12, 20, 12, 44, 18, 14], center: [0, 2, 5], landscape: true,
    });
  }
  if (budgetRows.length) {
    sheets.push({
      name: '예산 집행', title: `${title} — 관심 사업 예산 집행`, sub: ['집행률은 소수점 둘째 자리까지 표시합니다.'],
      head: ['사업명', '예산액', '집행액', '잔액', '집행률', '상태'],
      rows: budgetRows.map(b => [b.name, b.budget, b.executed, b.balance, b.rateText, b.status]),
      widths: [30, 16, 16, 16, 12, 12], num: [1, 2, 3], center: [4, 5],
    });
  }
  return sheets;
}

/** 적용 전 줄 단위 비교(Diff). {same, added, removed, rows:[{type:'same'|'add'|'del', text}]} */
export function reportDiffLines(before = '', after = '') {
  const a = String(before || '').split(/\r?\n/), b = String(after || '').split(/\r?\n/);
  const bSet = new Set(b), aSet = new Set(a), rows = [];
  let added = 0, removed = 0;
  let i = 0, j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) { rows.push({type: 'same', text: a[i]}); i++; j++; }
    else if (i < a.length && !bSet.has(a[i])) { rows.push({type: 'del', text: a[i]}); removed++; i++; }
    else if (j < b.length && !aSet.has(b[j])) { rows.push({type: 'add', text: b[j]}); added++; j++; }
    else if (j < b.length) { rows.push({type: 'add', text: b[j]}); added++; j++; }
    else { rows.push({type: 'del', text: a[i]}); removed++; i++; }
  }
  return {same: added === 0 && removed === 0, added, removed, rows};
}

/** 네이티브 오늘 브리핑 화면용 요약 모델 (iframe 없이 GW 비서 디자인 원칙으로 그린다). */
export function reportNativeBriefing(a = {}, {mine = [], budgetRows = [], today = ''} = {}) {
  const s = a.summary || {}, m = s.mine || {};
  const urgent = mine.filter(x => x.state === 'overdue' || x.state === 'urgent');
  const deadlines = (a.deadlines || []).filter(x => x.dday >= -1 && x.dday <= 14).slice(0, 10);
  const events = (a.schedule && Array.isArray(a.schedule.events) ? a.schedule.events : []).slice(0, 8);
  const leave = a.leave || null;
  const att = a.attendance || null;
  const headline = `처리·확인 ${m.total ?? mine.length}건 (급함 ${m.urgent ?? urgent.length} · 할 일 ${m.todo ?? 0} · 확인 ${(m.check ?? 0) + (m.confirm ?? 0)}) · 참고 ${s.ref ?? 0}건${leave && Number.isFinite(leave.remaining) ? ` · 잔여 연차 ${fmtDays(leave.remaining)}` : ''}`;
  return {
    today: today || kstNow(new Date()).date,
    headline,
    mine: mine.slice(0, 30),
    moreMine: Math.max(0, mine.length - 30),
    deadlines,
    budgetRows,
    events,
    leave,
    att,
    inProgressSubmitted: s.inProgressSubmitted ?? 0,
    rejectedSubmitted: s.rejectedSubmitted ?? 0,
  };
}
