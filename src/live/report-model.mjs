// GW 비서 · 흐름·보고(실적·현황, 보고서 작성, 점검·브리핑) 순수 계산 모듈 (v1.258).
// DOM·저장소·네트워크 접근 금지. 비공개 이름은 rp / RP_ 접두.
import {kstNow, dayNumber, fmtYmd, cleanTitle, fmtDays, approvalStatus, reportKind, REPORT_DOC_KINDS, reportDocKind, reportByProject, weeklyReport, weeklyDraftPeriod, STATE_LABEL, isPersonalDoc, stripPersonalDate} from './briefing.mjs';
import {budgetRate, budgetRateText} from './budget-model.mjs';
import {deptGraph, deptPrivate, deptKind, DEPT_KIND} from './route-model.mjs';
import {tdPlanEnd, tdReportFits} from './todo-plan.mjs';

const rpPad = n => String(n).padStart(2, '0');
const rpIso = ms => new Date(ms).toISOString().slice(0, 10);
const rpYmd8 = v => String(v || '').replace(/\D/g, '').slice(0, 8);
const rpDash = v => { const s = rpYmd8(v); return s.length === 8 ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : ''; };
const rpWon = n => Number(n || 0).toLocaleString('ko-KR');
const rpClean = t => cleanTitle(stripPersonalDate(t));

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
  const subWork = subAll.filter(d => d.form !== '접수문서' && !isPersonalDoc(d));
  const personalN = subAll.filter(d => d.form !== '접수문서' && isPersonalDoc(d)).length;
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

// ---------- 계획서 대비 결과보고 점검 모델 (v1.273~v1.274) ----------
const RP_AUDIT_INTERIM = /중간|상반기|하반기|분기|반기/;
const RP_AUDIT_CHANGE = /변경\s*(\(\d+차\))?\s*계획|계획\s*\((?:\d+차\s*)?변경(?:안)?\)|계획(?:\(안\))?\s*변경/;
const RP_AUDIT_NON_PLAN = /추진\s*실적|시행계획\s*수립|제작비\s*지급|운영계획서\s*제작$|양식\s*표준화|자료\s*제출|계획서?\s*제출$/;
const RP_AUDIT_GENERIC = new Set(['운영', '계획', '운영계획', '결과보고', '결과', '보고', '연간', '상반기', '하반기', '분기', '중간', '추진', '현황', '사업', '참가', '참가계획', '재단', '지역', '청소년', '청년', '여성', '교육', '활동', '위원회', '역량강화', '운영비', '지급', '변경', '수정', '제출', '요청', '안내', '시행', '알림']);
const RP_AUDIT_ORDER = {'미상신(종료)': 0, '진행 중': 1, '확인 필요': 2, '결과보고 완료': 3};
const rpAuditTokens = t => String(t || '').replace(/\d{4}\s*[년.]?/g, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(/\s+/).map(s => s.toLowerCase()).filter(s => s.length >= 2 && !RP_AUDIT_GENERIC.has(s));
const rpAuditNormTitle = t => String(t || '').replace(/[\s「」『』"'‘’“”()\[\]·.,:;~\-]/g, '').toLowerCase();
const rpAuditQuoted = t => { const m = String(t || '').match(/[『「]([^』」]{2,40})[』」]/); return m ? rpAuditNormTitle(m[1]) : ''; };
const rpAuditPeriodLine = body => {
  for (const raw of String(body || '').split(/\r?\n/)) {
    const m = raw.match(/^\s*(?:[가-하]|\d{1,2})[.)]\s*(?:운영|참가|행사|교육|회의|추진|조사)?\s*(?:일\s*시|일\s*정|기\s*간|날\s*짜)\s*[:：]\s*(.+)$/);
    if (m) return m[1].replace(/\s+/g, ' ').trim().slice(0, 80);
  }
  return '';
};
const rpMonthEndIso = (y, m) => {
  const yy = Number(y), mm = Number(m);
  if (!yy || mm < 1 || mm > 12) return '';
  return new Date(Date.UTC(yy, mm, 0)).toISOString().slice(0, 10);
};
/** 계획서 본문·제목에서 종료일 추출. {end, approx} 반환(월 범위 말일 추정이면 approx=true). */
const rpAuditEndInfo = (body = '', dateIso = '', title = '') => {
  const e = tdPlanEnd(body, dateIso);
  if (e) return {end: e, approx: false};
  const line = rpAuditPeriodLine(body);
  const fb = rpDash(dateIso);
  const titleYear = (String(title || '').match(/(20\d{2})\s*[년.]/) || [])[1];
  const baseYear = Number(titleYear || (fb || '').slice(0, 4)) || 0;
  if (line) {
    let y = Number((line.match(/(20\d{2})/) || [])[1]) || baseYear, lastM = 0;
    const found = [];
    for (const t of line.matchAll(/(?:(\d{4})\s*\.\s*)?(\d{1,2})\s*\.\s*(\d{1,2})(?:\s*\.)?(?=\s*(?:$|[~(,\s]|일))/g)) {
      if (t[1]) y = Number(t[1]);
      const mo = Number(t[2]), d = Number(t[3]);
      if (!y || mo < 1 || mo > 12 || d < 1 || d > 31) continue;
      if (!t[1] && lastM && mo < lastM) y += 1;
      lastM = mo;
      const iso = `${y}-${rpPad(mo)}-${rpPad(d)}`;
      if (new Date(iso).toISOString().startsWith(iso)) found.push(iso);
    }
    if (found.length) return {end: found.sort().at(-1), approx: false};
    // 월 단위 범위 추정: "2026. 4. ~ 11.", "2026. 9.~12.", "4월 ~ 11월", "2026. 4. ~ 2027. 2." (복수 범위면 최대 월말 선택)
    const monthEnds = [];
    for (const mr of line.matchAll(/(?:(20\d{2})\s*[년.\-]\s*)?(\d{1,2})\s*[월.]\s*(?:~|-|부터)\s*(?:(20\d{2})\s*[년.\-]\s*)?(\d{1,2})\s*[월.](?!\s*\d{1,2}\b)/g)) {
      const y1 = Number(mr[1]) || baseYear, m1 = Number(mr[2]);
      let y2 = Number(mr[3]) || y1;
      const m2 = Number(mr[4]);
      if (!mr[3] && y1 && m2 < m1) y2 = y1 + 1;
      if (!y1 || !y2 || m1 < 1 || m1 > 12 || m2 < 1 || m2 > 12) continue;
      if (y2 < y1 || (y2 === y1 && m2 < m1)) continue;
      const me = rpMonthEndIso(y2, m2);
      if (me) monthEnds.push({end: me, approx: m2 !== 12});
    }
    if (monthEnds.length) {
      monthEnds.sort((a, b) => a.end.localeCompare(b.end));
      return monthEnds.at(-1);
    }
  }
  const src = `${line} ${title}`;
  const isAnnual = /(20\d{2})\s*[년.]\s*(?:1\s*\.\s*~\s*12|연간|연중)/.test(src) || /(연중|연간\s*운영)/.test(src);
  if (!isAnnual) return {end: '', approx: false};
  const ym = (line.match(/(20\d{2})/) || [])[1] || titleYear || (String(dateIso || '').match(/^(20\d{2})/) || [])[1];
  return ym ? {end: `${ym}-12-31`, approx: false} : {end: '', approx: false};
};
const rpAuditEnd = (body = '', dateIso = '', title = '') => rpAuditEndInfo(body, dateIso, title).end;
/** 본문 상단(첫 6줄)의 "1. 부서-1234(2026. 6. 10.)호, 5678호와 관련" 문구에서 관련 문서번호 보조 추출. */
export function rpBodyRefs(body = '') {
  const head = String(body || '').split(/\r?\n/).slice(0, 6).join('\n');
  if (!head.trim()) return [];
  const out = [], seen = new Set();
  const push = (dept, num, d) => {
    const key = `${dept}-${num}${d ? `(${d})` : ''}`;
    if (!seen.has(key)) { seen.add(key); out.push(key); }
  };
  for (const m of head.matchAll(/(?:^|[\s(,·])([가-힣][가-힣A-Za-z0-9]{1,13})-(\d{1,6})(?:\s*\(\s*(\d{4})\s*[.\-]\s*(\d{1,2})\s*[.\-]\s*(\d{1,2})\.?\s*\))?(?=\s*(?:호|[,·\s]|$))/g)) {
    const dept = m[1];
    const d = m[3] ? `${m[3]}. ${Number(m[4])}. ${Number(m[5])}.` : '';
    push(dept, m[2], d);
    // 직전 문서번호와 쉼표·가운뎃점으로 곧장 이어진 ", 6273(2026. 9. 1.)호" 패턴만 추출(다른 부서-번호·줄바꿈·'호와/관련'에서 중단)
    const rest = head.slice(m.index + m[0].length, m.index + m[0].length + 120);
    const stop = rest.search(/호와|관련|\n|[가-힣][가-힣A-Za-z0-9]{1,13}-\d/);
    const seg = stop >= 0 ? rest.slice(0, stop) : rest;
    for (const c of seg.matchAll(/^(?:호)?\s*(?:[,·]\s*(\d{1,6})(?:\s*\(\s*(\d{4})\s*[.\-]\s*(\d{1,2})\s*[.\-]\s*(\d{1,2})\.?\s*\))?\s*호?)+/g)) {
      for (const item of c[0].matchAll(/[,·]\s*(\d{1,6})(?:\s*\(\s*(\d{4})\s*[.\-]\s*(\d{1,2})\s*[.\-]\s*(\d{1,2})\.?\s*\))?(?=\s*(?:호|[,·]|$))/g)) {
        push(dept, item[1], item[2] ? `${item[2]}. ${Number(item[3])}. ${Number(item[4])}.` : '');
      }
    }
  }
  return out;
}
/** 기본항목 참조문서(refs) + 본문 첫 줄 관련문서번호를 결합하고, 과거 부서명 오타(숫자·날짜 일치)까지 보조 대조. */
const rpWithBodyRefs = d => {
  const br = rpBodyRefs(d && d.body);
  if (!br.length) return d;
  const refs = [...new Set([...(Array.isArray(d.refs) ? d.refs : []), ...br])];
  return {...d, refs};
};
const rpDeptSimilar = (a = '', b = '') => {
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.length < 2 || b.length < 2) return false;
  for (let i = 0; i <= a.length - 2; i++) if (b.includes(a.slice(i, i + 2))) return true;
  return false;
};
const rpRefNumMatch = (plan = {}, report = {}, allDocs = []) => {
  if (tdReportFits(plan, report, 'ref', allDocs)) return true;
  // 부서명 오타 보정(예: 예시기획부-4168 vs 예시경영부-4168): 끝 숫자가 전체 문서 중 유일하고 날짜(또는 유사 부서명)가 일치할 때만
  const pm = String(plan.docNo || '').match(/^([가-힣][가-힣A-Za-z0-9]{1,13})-(\d{2,6})$/);
  if (!pm) return false;
  const pDept = pm[1], pNum = pm[2], pd = rpDash(plan.date), rd = rpDash(report.date);
  if (pd && rd && rd < pd) return false;
  const sameNumPlans = (allDocs || []).filter(q => q && String(q.docNo || '').endsWith('-' + pNum));
  if (sameNumPlans.length !== 1) return false;
  return (report.refs || []).some(x => {
    const rm = String(x).match(/^([가-힣][가-힣A-Za-z0-9]{1,13})-(\d{2,6})(?:\(\s*(\d{4})\s*[.\-]\s*(\d{1,2})\s*[.\-]\s*(\d{1,2}))?/);
    if (!rm || rm[2] !== pNum) return false;
    if (rm[3] && rm[4] && rm[5] && pd) {
      return `${rm[3]}-${rpPad(rm[4])}-${rpPad(rm[5])}` === pd;
    }
    if (rm[3] && pd) return rm[3] === pd.slice(0, 4) && rpDeptSimilar(pDept, rm[1]);
    return rpDeptSimilar(pDept, rm[1]);
  });
};
const rpIsPrivateDoc = d => !!(d && (d.secret || d.sec === true || (d.sec != null && !/^(|일반|일반문서|미설정|해제|N|아니오|-)$/i.test(String(d.sec).trim())) || /비공개/.test(String(d.open || ''))));
const rpIsTripReport = d => !!(d && (/근무상황부/.test(d.binder || '') || /출장\s*(?:결과)?\s*보고/.test(String(d.title || ''))));
const rpIsAnnualPlan = (plan = {}) => /연간|연중/.test(String(plan.title || '')) || /연중|1\s*\.\s*~\s*12\s*\./.test(rpAuditPeriodLine(plan.body || ''));
const rpIsSubProjectReport = (plan = {}, report = {}) => {
  if (!rpIsAnnualPlan(plan)) return false;
  const pt = rpAuditTokens(plan.title), rt = rpAuditTokens(report.title);
  if (pt.length < 1 || rt.length < 2) return false;
  const rSet = new Set(rt);
  return !pt.some(k => rSet.has(k)) && pt.join('') !== rt.join('');
};
const rpAuditUrl = (origin, id) => origin && id ? `${String(origin).replace(/\/$/, '')}/#/popup?MicroModuleCode=ea&diKeyCode=${encodeURIComponent(id)}&callComp=UCAP001` : '';
const rpDocNo = d => String((d && d.docNo) || '').trim();
/** 점검 기간 프리셋('recent'|'year'|'lastyear') → {from, to, label}. */
export function reportAuditRange(preset = 'recent', today = '') {
  const t0 = rpDash(today) || kstNow(new Date()).date;
  const y = Number(t0.slice(0, 4));
  if (preset === 'year') return {preset: 'year', from: `${y}-01-01`, to: t0, label: `${y}년 올해`};
  if (preset === 'lastyear') return {preset: 'lastyear', from: `${y - 1}-01-01`, to: `${y - 1}-12-31`, label: `${y - 1}년 지난해`};
  const since = rpIso((dayNumber(t0) - 365) * 86400000);
  return {preset: 'recent', from: since, to: t0, label: '최근 1년'};
}

/**
 * 내가 상신한 일반기안문(지정 기간 또는 최근 N일)을 계획서·변경/재기안·결과보고·제외문서로 분류·대조한다.
 * - 기본항목 참조문서 + 본문 상단 관련문서번호 보조 추출
 * - 같은 제목의 단기(7일 이내) 재기안 계획서는 원 계획서에 자동 묶음
 * - overrides: { [planId]: { type:'match', reportId, reportTitle, reportDocNo, reportDate, reportUrl?, note? } | { type:'exclude', reason } }
 * - deptReports: 부서문서함 결과보고 목록(동료 상신 후보 대조용, 자동 완료 처리하지 않음)
 */
export function reportPlanAudit({docs = [], today = '', origin = '', days = 365, from = '', to = '', overrides = {}, deptReports = []} = {}) {
  const t0 = rpDash(today) || kstNow(new Date()).date;
  const since = rpDash(from) || rpIso((dayNumber(t0) - Math.max(1, Number(days) || 365)) * 86400000);
  const until = rpDash(to) || t0;
  const ov = overrides && typeof overrides === 'object' ? overrides : {};
  // 동일 id 중복 제거(본문·기록물철이 있는 항목 우선)
  const byId = new Map();
  for (const d of docs || []) {
    if (!d || !d.id || !/^일반기안문/.test(d.form || '')) continue;
    const prev = byId.get(d.id);
    if (!prev || (!prev.body && d.body) || (!prev.binder && d.binder)) byId.set(d.id, d);
  }
  const all = [...byId.values()].filter(d => !d.binder || !/(?:^|>\s*)접수문서/.test(d.binder));
  // 결과보고는 계획 기간 종료 뒤(예: 이듬해 1~2월) 상신될 수 있으므로 until 이후 결과보고도 매칭 후보로 허용한다
  const inPlanWindow = d => { const dt = rpDash(d.date); return !dt || (dt >= since && dt <= until); };
  const inReportWindow = d => { const dt = rpDash(d.date); return !dt || dt >= since; };
  const recent = all.filter(inPlanWindow);
  const learnedCount = recent.filter(d => d.body || d.binder).length;
  const rawPlans = [], changes = [], reports = [], excluded = [];

  for (const d of all) {
    const title = String(d.title || '').trim();
    const isRpt = /결과\s*보고|중간\s*보고|완료\s*보고/.test(title);
    const isChg = !isRpt && RP_AUDIT_CHANGE.test(title);
    const isNonPlan = RP_AUDIT_NON_PLAN.test(title);
    const isPlan = !isRpt && !isChg && !isNonPlan && /계획(\(안\))?$/.test(title);
    if (isRpt && inReportWindow(d)) reports.push(rpWithBodyRefs(d));
    else if (!inPlanWindow(d)) continue;
    else if (isPlan) rawPlans.push(d);
    else if (isChg) changes.push(rpWithBodyRefs(d));
    else if (/계획|보고/.test(title) && isNonPlan) {
      excluded.push({id: d.id, docNo: rpDocNo(d) || '(결재중)', date: rpDash(d.date), title, url: rpAuditUrl(origin, d.id), reason: '외부 제출·실적 또는 계획서 외 문서'});
    }
  }

  // 같은 제목으로 7일 이내 다시 기안한 중복 계획서(예: 수정 재기안)는 원 계획서의 변경·재기안으로 묶는다(기록물철이 양쪽 다 있으면 일치 시에만)
  const plans = [];
  const changeByPlan = new Map();
  const sortedRawPlans = rawPlans.slice().sort((a, b) => rpDash(a.date).localeCompare(rpDash(b.date)) || String(a.id).localeCompare(String(b.id)));
  for (const p of sortedRawPlans) {
    const norm = rpAuditNormTitle(p.title), pd = rpDash(p.date);
    const dupHost = norm ? plans.find(h => rpAuditNormTitle(h.title) === norm && (!h.binder || !p.binder || h.binder === p.binder) && pd && rpDash(h.date) && Math.abs(dayNumber(pd) - dayNumber(rpDash(h.date))) <= 7) : null;
    if (dupHost) {
      const arr = changeByPlan.get(dupHost.id) || [];
      arr.push(p);
      changeByPlan.set(dupHost.id, arr);
    } else {
      plans.push(p);
    }
  }

  // 변경·재기안 계획서를 원 계획서에 연결(기본 참조 + 본문 관련번호 + 연도·토큰 검증 fallback)
  for (const ch of changes) {
    const chTok = rpAuditTokens(ch.title);
    const host = plans.find(p => rpRefNumMatch(p, ch, all))
      || plans.find(p => {
        if (!tdReportFits(p, ch, 'name')) return false;
        const a = rpAuditTokens(p.title);
        return (a.length >= 2 && a.every(k => chTok.includes(k))) || (a.length === 1 && chTok.length === 1 && a[0] === chTok[0]);
      });
    if (host) {
      const arr = changeByPlan.get(host.id) || [];
      arr.push(ch);
      changeByPlan.set(host.id, arr);
    } else {
      excluded.push({id: ch.id, docNo: rpDocNo(ch) || '(결재중)', date: rpDash(ch.date), title: String(ch.title || '').trim(), url: rpAuditUrl(origin, ch.id), reason: '변경 계획서(원 계획서 미연결)'});
    }
  }

  // 결과보고 중 중간·분기·세부사업·출장(근무상황부) 분리
  const finalReports = [];
  const notesByPlan = new Map();
  const addNote = (pid, msg) => { const arr = notesByPlan.get(pid) || []; arr.push(msg); notesByPlan.set(pid, arr); };
  for (const r of reports) {
    const title = String(r.title || '').trim(), rNo = rpDocNo(r) || '(결재중)', rDate = rpDash(r.date);
    const matchedPlan = plans.find(p => rpRefNumMatch(p, r, all) || (changeByPlan.get(p.id) || []).some(c => rpRefNumMatch(c, r, all)));
    if (RP_AUDIT_INTERIM.test(title) || /중간\s*보고/.test(title)) {
      if (matchedPlan) addNote(matchedPlan.id, `중간·분기 보고(${rNo}, ${rDate.slice(5)})`);
      if (inPlanWindow(r)) excluded.push({id: r.id, docNo: rNo, date: rDate, title, url: rpAuditUrl(origin, r.id), reason: matchedPlan ? `중간·분기 보고(${rpDocNo(matchedPlan) || '계획서'} 참고)` : '중간·분기·반기 보고'});
      continue;
    }
    if (rpIsTripReport(r)) {
      if (inPlanWindow(r)) excluded.push({id: r.id, docNo: rNo, date: rDate, title, url: rpAuditUrl(origin, r.id), reason: '근무상황부·출장 결과보고'});
      continue;
    }
    if (matchedPlan && rpIsSubProjectReport(matchedPlan, r)) {
      addNote(matchedPlan.id, `세부 사업 결과보고(${rNo}, ${rDate.slice(5)})`);
      if (inPlanWindow(r)) excluded.push({id: r.id, docNo: rNo, date: rDate, title, url: rpAuditUrl(origin, r.id), reason: `연간 계획(${rpDocNo(matchedPlan) || '계획서'}) 세부 사업 결과보고`});
      continue;
    }
    finalReports.push({doc: r, matchedPlan});
  }

  // 복수 최종 결과보고가 있을 때는 문서번호 채번 완료 → 최신 기안일 순으로 선택
  finalReports.sort((a, b) => (!!rpDocNo(b.doc) - !!rpDocNo(a.doc)) || rpDash(b.doc.date).localeCompare(rpDash(a.doc.date)));

  // 부서문서함 결과보고 후보 정규화(비공개 문서·본인 이미 매칭된 문서 제외, 직원 이름은 담지 않음)
  const deptPool = (Array.isArray(deptReports) ? deptReports : [])
    .filter(d => d && d.id && !d.secret && /결과\s*보고/.test(String(d.title || '')) && !RP_AUDIT_INTERIM.test(String(d.title || '')))
    .map(d => ({
      id: String(d.id), title: String(d.title || '').trim(), docNo: rpDocNo(d) || '', date: rpDash(d.date),
      url: d.url || rpAuditUrl(origin, d.id), tokens: rpAuditTokens(d.title), quoted: rpAuditQuoted(d.title),
    }));

  const usedFinal = new Set();
  const rows = [];
  let manualCount = 0;

  for (const p of plans) {
    const pTitle = String(p.title || '').trim(), pDate = rpDash(p.date), pNo = rpDocNo(p);
    const manual = Object.hasOwn(ov, String(p.id)) ? ov[String(p.id)] : null;
    if (manual && manual.type === 'exclude') {
      manualCount++;
      excluded.push({id: p.id, docNo: pNo || '(결재중)', date: pDate, title: pTitle, url: rpAuditUrl(origin, p.id), reason: `[수동 제외] ${String(manual.reason || '점검 대상 제외').trim()}`, manual: true});
      continue;
    }

    const chs = (changeByPlan.get(p.id) || []).slice().sort((a, b) => rpDash(b.date).localeCompare(rpDash(a.date)));
    const hit = finalReports.find(x => x.matchedPlan && x.matchedPlan.id === p.id);
    let rpt = hit ? hit.doc : null;
    if (rpt) usedFinal.add(String(rpt.id));

    let manualMatch = null;
    if (!rpt && manual && manual.type === 'match') {
      manualCount++;
      const foundDoc = manual.reportId ? (all.find(r => String(r.id) === String(manual.reportId)) || deptPool.find(r => String(r.id) === String(manual.reportId))) : null;
      const hasDoc = !!(foundDoc || manual.reportId);
      manualMatch = {
        id: hasDoc ? String(manual.reportId || '') : '',
        title: (foundDoc && foundDoc.title) || String(manual.reportTitle || '').trim() || (hasDoc ? '' : '수동 완료 처리'),
        docNo: (foundDoc && rpDocNo(foundDoc)) || String(manual.reportDocNo || '').trim() || (hasDoc ? '(결재중)' : '(수동 완료)'),
        date: (foundDoc && rpDash(foundDoc.date)) || rpDash(manual.reportDate) || (hasDoc ? '' : t0),
        url: (foundDoc && (foundDoc.url || rpAuditUrl(origin, foundDoc.id))) || (manual.reportId ? rpAuditUrl(origin, manual.reportId) : ''),
        note: String(manual.note || '').trim(),
        direct: !hasDoc,
      };
      if (manualMatch.id) usedFinal.add(manualMatch.id);
    }

    const pTokArr = rpAuditTokens(pTitle), pTok = pTokArr.join(' '), pQuoted = rpAuditQuoted(pTitle);
    const sim = !rpt && !manualMatch && pTok ? finalReports.find(x => !x.matchedPlan && rpAuditTokens(x.doc.title).join(' ') === pTok && tdReportFits(p, x.doc, 'name')) : null;
    const chEndInfo = chs.map(c => rpAuditEndInfo(c.body, rpDash(c.date), c.title)).find(x => x.end) || null;
    const baseEndInfo = rpAuditEndInfo(p.body, pDate, pTitle);
    const endInfo = chEndInfo || baseEndInfo;
    const end = endInfo.end;
    const period = chs.map(c => rpAuditPeriodLine(c.body)).find(Boolean) || rpAuditPeriodLine(p.body);
    const kind = /참가\s*계획|교육|아카데미|연수|포럼|캠프|워크숍/.test(pTitle) && /참가/.test(pTitle) ? '교육참가' : '사업운영';

    // 부서문서함 결과보고 후보(미완료 계획서에 한해 제시, 자동 완료 처리하지 않음)
    const deptCandidates = !rpt && !manualMatch && deptPool.length ? deptPool.filter(dr => {
      if (pDate && dr.date && dr.date < pDate) return false;
      if (!tdReportFits(p, dr, 'name')) return false;
      if (pQuoted && dr.quoted && pQuoted === dr.quoted) return true;
      const overlap = pTokArr.filter(k => dr.tokens.includes(k)).length;
      return overlap >= 2 || (pTokArr.length === 1 && overlap === 1 && dr.tokens.length <= 2);
    }).slice(0, 2).map(dr => ({id: dr.id, title: dr.title, docNo: dr.docNo, date: dr.date, url: dr.url})) : [];

    const effRpt = rpt ? {
      id: rpt.id, title: String(rpt.title || '').trim(), docNo: rpDocNo(rpt) || '(결재중)',
      date: rpDash(rpt.date), url: rpAuditUrl(origin, rpt.id), unnumbered: !rpDocNo(rpt),
    } : manualMatch;

    const rDate = effRpt ? effRpt.date : '', rNo = effRpt ? effRpt.docNo : '';
    const overdueDays = !effRpt && end ? dayNumber(t0) - dayNumber(end) : null;
    const leadDays = effRpt && end && rDate ? dayNumber(rDate) - dayNumber(end) : null;
    const status = effRpt ? '결과보고 완료' : !end ? '확인 필요' : end < t0 ? '미상신(종료)' : '진행 중';
    const notes = [...(notesByPlan.get(p.id) || [])];
    if (manualMatch) notes.push(`${manualMatch.direct ? '수동 완료 처리' : '수동 갈음 연결'}${manualMatch.note ? `(${manualMatch.note})` : ''}`);
    if (effRpt && effRpt.unnumbered) notes.push('결재중(문서번호 미채번)');
    if (endInfo.approx && !effRpt) notes.push('종료일 월말 추정');
    if (sim) notes.push(`유사 결과보고 확인 필요(${rpDocNo(sim.doc) || '결재중'})`);
    if (deptCandidates.length) notes.push(`부서 결과보고 후보(${deptCandidates[0].docNo || deptCandidates[0].date})`);
    if (!p.body) notes.push('본문 미확인');

    rows.push({
      id: p.id, status, kind, title: pTitle, docNo: pNo || '(결재중)', date: pDate, url: rpAuditUrl(origin, p.id),
      changes: chs.slice().reverse().map(c => `${rpDocNo(c) || '(결재중)'} (${rpDash(c.date)}) ${String(c.title || '').trim()}`),
      end, period, overdueDays,
      reportId: effRpt ? effRpt.id : '', reportTitle: effRpt ? effRpt.title : '', reportDocNo: rNo, reportDate: rDate,
      reportUrl: effRpt ? effRpt.url : '', leadDays,
      note: notes.join(' · '), similarReport: !!sim, manual: !!manualMatch, deptCandidates, isPrivate: rpIsPrivateDoc(p),
    });
  }

  // 원 계획서가 최근 범위에 없는 전년도 결과보고 등은 제외문서로 기록
  for (const {doc: r, matchedPlan} of finalReports) {
    if (matchedPlan || usedFinal.has(String(r.id)) || !inPlanWindow(r)) continue;
    excluded.push({id: r.id, docNo: rpDocNo(r) || '(결재중)', date: rpDash(r.date), title: String(r.title || '').trim(), url: rpAuditUrl(origin, r.id), reason: '대응 계획서 미확인(이전 기간 계획 등)'});
  }

  rows.sort((a, b) => (RP_AUDIT_ORDER[a.status] ?? 9) - (RP_AUDIT_ORDER[b.status] ?? 9) || (a.end || '9999-12-31').localeCompare(b.end || '9999-12-31') || a.date.localeCompare(b.date));
  excluded.sort((a, b) => (a.date || '').localeCompare(b.date || ''));

  const cnt = st => rows.filter(x => x.status === st).length;
  // 수동 갈음·AI 추천에 쓸 결과보고 후보 목록(출장·근무상황부·비공개/보안 문서는 제외, 점검 기간 근방 문서 우선 정렬)
  const nearCutoff = rpIso((dayNumber(until) + 60) * 86400000);
  const optSort = (a, b) => {
    const aNear = (!a.date || a.date <= nearCutoff) ? 0 : 1;
    const bNear = (!b.date || b.date <= nearCutoff) ? 0 : 1;
    return (aNear - bNear) || (b.date || '').localeCompare(a.date || '');
  };
  const seenOpt = new Set();
  const pushOpt = (arr, item) => { if (!item.id || seenOpt.has(item.id)) return; seenOpt.add(item.id); arr.push(item); };
  const primaryOpts = [];
  for (const r of reports) {
    if (rpIsTripReport(r)) continue;
    pushOpt(primaryOpts, {id: String(r.id), title: String(r.title || '').trim(), docNo: rpDocNo(r) || '(결재중)', date: rpDash(r.date), scope: '내 문서', isPrivate: rpIsPrivateDoc(r)});
  }
  for (const dr of deptPool) pushOpt(primaryOpts, {id: dr.id, title: dr.title, docNo: dr.docNo || '(부서)', date: dr.date, scope: '부서문서함', isPrivate: false});
  primaryOpts.sort(optSort);
  const refOpts = [];
  for (const d of all) {
    if (!inReportWindow(d) || rpIsTripReport(d)) continue;
    const t = String(d.title || '').trim();
    if (/계획(\(안\))?$/.test(t) || !/추진\s*실적|실적\s*제출|정산|이수|완료/.test(t)) continue;
    pushOpt(refOpts, {id: String(d.id), title: t, docNo: rpDocNo(d) || '(결재중)', date: rpDash(d.date), scope: '참고 문서', isPrivate: rpIsPrivateDoc(d)});
  }
  refOpts.sort(optSort);
  const reportOptions = [...primaryOpts, ...refOpts];

  return {
    today: t0, since, until, learnedCount, totalDocs: recent.length, manualCount,
    counts: {overdue: cnt('미상신(종료)'), ongoing: cnt('진행 중'), check: cnt('확인 필요'), done: cnt('결과보고 완료'), total: rows.length},
    rows, excluded, reportOptions,
  };
}

/** 소수 건 AI 후보 확인용 입력 텍스트 조립(미상신·확인 필요 최대 8건 + 후보 최대 25건, 보안·비공개 제외, 제목·번호·날짜만 전송하며 5,800자 내 실제 포함된 ID만 화이트리스트 등록). */
export function reportAuditAiPayload(audit = {}) {
  const targets = (audit.rows || []).filter(r => !r.isPrivate && (r.status === '미상신(종료)' || r.status === '확인 필요')).slice(0, 8);
  const cands = (audit.reportOptions || []).filter(r => !r.isPrivate).slice(0, 25);
  if (!targets.length || !cands.length) return {text: '', planIds: new Set(), reportIds: new Set(), targetCount: 0, candCount: 0};
  const planLines = [], planIds = new Set();
  for (const p of targets) {
    planLines.push(`- id:${p.id} | 번호:${p.docNo} | 기안:${p.date} | 종료:${p.end || '미확인'} | 제목:${p.title}`);
    planIds.add(String(p.id));
  }
  const head = `[미확인 계획서 ${planLines.length}건]\n${planLines.join('\n')}\n\n[후보 결과보고]\n`;
  let text = head;
  const reportIds = new Set();
  for (const r of cands) {
    const line = `- id:${r.id} | 출처:${r.scope} | 번호:${r.docNo} | 기안:${r.date} | 제목:${r.title}\n`;
    if (text.length + line.length > 5800) break;
    text += line;
    reportIds.add(String(r.id));
  }
  if (!reportIds.size) return {text: '', planIds: new Set(), reportIds: new Set(), targetCount: 0, candCount: 0};
  return {text: text.trimEnd(), planIds, reportIds, targetCount: planIds.size, candCount: reportIds.size};
}

/** AI 후보 추천 JSON 파싱(입력에 실재한 planId·reportId만 통과시켜 허위 연결을 원천 차단). */
export function reportAuditParseAi(rawText = '', planIds = new Set(), reportIds = new Set()) {
  const s = String(rawText || '').trim();
  const block = s.match(/\[[\s\S]*\]/) || s.match(/\{[\s\S]*\}/);
  if (!block) return [];
  let parsed = null;
  try { parsed = JSON.parse(block[0]); } catch { return []; }
  const arr = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.matches) ? parsed.matches : []);
  const out = [], seen = new Set();
  for (const x of arr) {
    if (!x || typeof x !== 'object') continue;
    const pid = String(x.planId || '').trim(), rid = String(x.reportId || '').trim();
    if (!pid || !rid || !planIds.has(pid) || !reportIds.has(rid) || seen.has(pid)) continue;
    seen.add(pid);
    out.push({planId: pid, reportId: rid, reason: String(x.reason || '').replace(/\s+/g, ' ').trim().slice(0, 140)});
  }
  return out.slice(0, 8);
}

/** 계획서 대비 결과보고 점검 3시트(요약·점검표·제외문서) 엑셀 구조 생성(링크 포함). */
export function reportPlanAuditXlsxSheets(audit = {}, {totalSubmitted = 0} = {}) {
  const t0 = audit.today || kstNow(new Date()).date;
  const c = audit.counts || {overdue: 0, ongoing: 0, check: 0, done: 0, total: 0};
  const rows = Array.isArray(audit.rows) ? audit.rows : [];
  const excluded = Array.isArray(audit.excluded) ? audit.excluded : [];
  const overdue = rows.filter(r => r.status === '미상신(종료)');
  const capped = totalSubmitted >= 1000 ? ' (상신문서 1,000건 상한 도달 · 일부 누락 가능)' : '';
  const manualNote = audit.manualCount ? ` · 수동 판정 ${audit.manualCount}건 반영` : '';
  const scopeNote = `대상: 전자결재 > 상신문서(본인 기안), ${audit.since || ''} ~ ${audit.until || t0}${totalSubmitted ? `, 상신문서 ${totalSubmitted}건${capped}` : ''} · 읽은 문서 ${audit.learnedCount || 0}건 · 계획서 ${c.total}건${manualNote}`;

  // 1) 요약 시트
  const sumRows = [
    ['미상신(종료)', c.overdue, '사업·교육 기간이 끝났는데 결과보고 상신 기록이 없음'],
    ['진행 중', c.ongoing, '아직 기간 중이라 결과보고 시기가 아님 (종료 후 상신 필요)'],
    ['확인 필요', c.check, '일정 미확인 또는 결과보고 대상 여부 판단 필요'],
    ['결과보고 완료', c.done, '결과보고의 관련 문서번호로 계획서와 매칭됨'],
    ['합계', c.total, ''],
  ];
  const sumLinks = [];
  if (overdue.length) {
    sumRows.push(['', '', ''], ['[조치 필요] 미상신(종료) 목록', `${overdue.length}건`, '제목 클릭 시 그룹웨어 문서 열기']);
    overdue.forEach((r, i) => {
      const idx = sumRows.length;
      sumRows.push([`${i + 1}. ${r.title}`, `${r.docNo} (${r.end})`, `${r.overdueDays}일 경과${r.note ? ' · ' + r.note : ''}`]);
      if (r.url) sumLinks.push({row: idx, col: 0, url: r.url});
    });
  }
  const summarySheet = {
    name: '요약',
    title: `${t0.slice(0, 4)}년 계획서 대비 결과보고 상신 점검`,
    sub: [scopeNote, `점검 기준일: ${t0} · 동료·공동운영 기관이 상신한 결과보고는 포함되지 않습니다.`],
    head: ['구분 · 항목', '건수 · 문서', '설명 · 경과'],
    rows: sumRows,
    widths: [46, 22, 52],
    center: [1],
    bold: [4, ...(overdue.length ? [6] : [])],
    links: sumLinks,
  };

  // 2) 점검표 시트
  const planLinks = [];
  const planRows = rows.map((r, i) => {
    if (r.url) planLinks.push({row: i, col: 3, url: r.url});
    if (r.reportUrl) planLinks.push({row: i, col: 9, url: r.reportUrl});
    const elapsed = r.overdueDays == null ? '' : r.overdueDays > 0 ? `${r.overdueDays}일 경과` : r.overdueDays === 0 ? '종료 당일' : `종료 ${Math.abs(r.overdueDays)}일 전`;
    const lead = r.leadDays == null ? '' : `${r.leadDays}일`;
    return [
      i + 1, r.status, r.kind, r.title, r.docNo, r.date, r.changes.join('\n'),
      r.end || '', r.period || '', r.reportTitle, r.reportDocNo, r.reportDate,
      elapsed || lead, r.note,
    ];
  });
  const planSheet = {
    name: '점검표',
    title: `${t0.slice(0, 4)}년 계획서 대비 결과보고 점검표`,
    sub: [`점검 기준일: ${t0} · 총 ${rows.length}건 (미상신 ${c.overdue} · 진행 중 ${c.ongoing} · 확인 필요 ${c.check} · 완료 ${c.done})`],
    head: ['No', '점검결과', '구분', '계획 제목', '계획 문서번호', '계획 기안일', '변경·재기안 문서', '종료일', '일정(계획서 원문)', '결과보고 제목', '결과보고 문서번호', '결과보고 기안일', '경과·소요', '비고·확인사항'],
    rows: planRows,
    widths: [6, 14, 10, 38, 16, 12, 26, 12, 26, 38, 16, 12, 13, 32],
    center: [0, 1, 2, 5, 7, 11, 12],
    landscape: true,
    links: planLinks,
  };

  // 3) 제외문서 시트
  const exLinks = [];
  const exRows = excluded.map((e, i) => {
    if (e.url) exLinks.push({row: i, col: 2, url: e.url});
    return [e.docNo, e.date, e.title, e.reason];
  });
  const exSheet = {
    name: '제외문서',
    title: `${t0.slice(0, 4)}년 결과보고 점검 제외문서`,
    sub: [`총 ${excluded.length}건 · 중간·분기·세부 사업 보고, 출장 보고, 외부 실적 제출 등`],
    head: ['문서번호', '기안일', '제목', '제외 사유'],
    rows: exRows.length ? exRows : [['-', '', '해당 없음', '']],
    widths: [16, 12, 46, 36],
    center: [0, 1],
    links: exLinks,
  };

  return [summarySheet, planSheet, exSheet];
}
