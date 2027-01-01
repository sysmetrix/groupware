// KPI 마감 계산(v1.284): KPI 실적 관리 시스템의 한 달 목록과 부서문서함의 결과보고를 견줘 '손볼 것'만 추린다.
// 순수 함수만 둔다. 제목이 비슷하다는 이유로 문서와 사업을 잇지 않는다. 비슷한 정도는 고를 때의 순서에만 쓴다.

/** 이번 달 실적의 근거가 될 만한 문서인가(제목). 받은 문서와 비밀 문서는 내 실적의 증빙이 아니다. */
export function kpiIsReport(doc) {
  const title = String((doc && doc.title) || '');
  return !!(doc && doc.id && doc.no && !doc.in && !doc.secret && /(결과|실적|이수\s*현황)\s*보고/.test(title) && !/계획(?:\s*\(?안\)?)?\s*(보고|수립|알림)/.test(title));
}

/** 등록된 증빙 번호 줄을 문서 번호 목록으로 읽는다. '가부서-12, 15'처럼 앞말을 줄여 쓴 것도 받는다. */
export function kpiEvidenceNos(text) {
  let prefix = '';
  const out = [];
  for (const part of String(text || '').normalize('NFKC').split(/[,;\n]/)) {
    const m = /^\s*([\p{L}\p{N}(). _-]+-)?(\d{1,10})(?:\s*\([\d.\s/-]+\))?\s*$/u.exec(part);
    if (!m) continue;
    if (m[1]) prefix = m[1].trim();
    if (prefix && !out.includes(prefix + m[2])) out.push(prefix + m[2]);
  }
  return out;
}

/** 증빙 칸에 문서 번호로 읽지 못한 표기가 있는가('외 2건', '12~14'). 있으면 넘겨서 바꾸면 사라지므로 채우지 않는다. */
export function kpiEvidenceOdd(text) {
  const parts = String(text || '').normalize('NFKC').split(/[,;\n]/).map(p => p.trim()).filter(Boolean);
  return parts.some((p, i) => !kpiEvidenceNos([...parts.slice(0, i).filter(q => kpiEvidenceNos(q).length), p].join(',')).some(no => no.endsWith((/(\d{1,10})(?:\s*\([\d.\s/-]+\))?$/.exec(p) || [])[1] || '없음')));
}

/**
 * 본문에서 실적이 어느 달 것인지 읽는다. '일시·기간·대상월' 줄만 본다(시행일, 회신 기한, 관련 문서 날짜는 근거가 아니다).
 * docMonth: 문서가 결재된 달. 결과보고는 지난 일을 적으므로, 해를 쓰지 않은 날짜가 그보다 뒤의 달이면 전년으로 본다.
 * @returns {{months: string[], line: string}} months 는 'YYYY-MM' 목록. 읽지 못하면 빈 목록이다.
 */
export function kpiDocMonths(text, year, docMonth = 0) {
  for (const raw of String(text || '').normalize('NFKC').split(/\r?\n/)) {
    const line = raw.trim().replace(/^[\s○◯❍·•\-*]+/, '').replace(/^(?:\d{1,2}|[가-하])[.)]\s*/, '');
    const m = /^(?:실적\s*(?:귀속월|대상월|기준월|기간)|보고\s*대상월|(?:사업|행사|진행|운영|추진|교육)?\s*(?:일\s*시|일\s*자|기\s*간))\s*[::]\s*(.{4,120})$/.exec(line);
    if (!m) continue;
    const months = [];
    let y = +year, last = 0;
    // 해·달·날을 한 덩어리로 읽는다. 해도 날도 없는 '3.'은 기간 끝의 날짜이고, '4.5시간'은 날짜가 아니다.
    for (const d of m[1].matchAll(/(?:(20\d{2})\s*[.년\/-]\s*|(?<![\d.:]))(1[0-2]|0?[1-9])\s*(월|[.\/-])\s*(?:(3[01]|[12]\d|0?[1-9])(?!\d|\s*(?:시|명|회|건|점|%|:)))?/g)) {
      if (!d[1] && d[3] !== '월' && !d[4]) continue;
      if (d[1]) y = +d[1];
      else if (!last && docMonth && +d[2] > docMonth) y--;
      else if (last && +d[2] < last) y++; // '12. 28. ~ 1. 5.'처럼 해를 넘긴 기간
      last = +d[2];
      const key = `${y}-${String(last).padStart(2, '0')}`;
      if (!months.includes(key)) months.push(key);
    }
    if (months.length) return {months, line: line.slice(0, 120)};
  }
  return {months: [], line: ''};
}

/** 단위에 따라 문서에서 정할 수 있는 값. '건'만 인정한 문서 수로 제안하고, 나머지는 사람이 적는다. */
export function kpiSuggest(item, count) {
  if (!item || item.inputType === 'boolean_applied') return {value: null, why: '반영 여부는 KPI 화면에서 직접 고릅니다.'};
  if (item.unit === '건') return count > 0 ? {value: count, why: `연결한 문서 ${count}건을 센 값입니다. 산식과 맞는지 확인해 주세요.`} : {value: null, why: '연결한 문서가 없습니다.'};
  if (item.unit === '%') return {value: null, why: '분자와 분모를 문서에서 확인해 직접 적어 주세요.'};
  if (item.unit === '점') return {value: null, why: '조사 결과 점수를 직접 적어 주세요.'};
  return {value: null, why: `본문에서 ${item.unit || '값'}을 확인해 직접 적어 주세요.`};
}

/**
 * 본문 첫머리의 '관련' 문서 번호. '1. 예시부서-12(2026. 2. 19.)호와 관련입니다.', '1. 관련: 예시부서-12', '1. 관련' 아래에 딸린 줄을 읽는다.
 * 다른 줄에 나온 번호는 이 보고의 계획서라고 볼 근거가 없어 읽지 않는다.
 */
export function kpiRelatedNos(text, year = 0) {
  const lines = String(text || '').normalize('NFKC').split(/\r?\n/), out = [];
  // 첫 번째 번호 단락 또는 그보다 앞의 '관련' 제목만 근거로 삼는다.
  const first = lines.findIndex(l => /^\s*\d{1,2}\s*[.)]/.test(l));
  const plain = lines.findIndex(l => /^\s*관련(?:\s*[:(]|\s*$)/.test(l));
  const at = first >= 0 && /^\s*1\s*[.)].*관련/.test(lines[first]) ? first : plain >= 0 && (first < 0 || plain < first) ? plain : -1;
  if (at < 0) return out;
  const read = l => {
    const head = l.trim().replace(/^(?:1|[가-하])[.)]\s*/, '').replace(/^관련\s*[::(]?\s*/, '');
    for (const token of head.split(/[,;]/)) {
      // 토큰 처음부터 부서명 전체를 읽는다. 공백이 있는 이름에서 뒷부분만 떼지 않는다.
      const part = token.trim(), hit = /^([\p{L}\p{N}·._() -]*?\p{L}[\p{L}\p{N}·._() -]*?-\d{1,10})(?![\d-])(?=\s*(?:[().]|호|와|과|$))/u.exec(part);
      if (!hit) continue;
      const dated = /^\s*(?:호\s*)?\((20\d{2})[.\s년/-]/.exec(part.slice(hit[0].length));
      if (year && dated && +dated[1] !== year) continue;
      const no = hit[1].trim();
      if (!out.includes(no)) out.push(no);
    }
  };
  read(lines[at]);
  if (!out.length && /관련\s*[::]?\s*$/.test(lines[at])) for (const l of lines.slice(at + 1, at + 8)) { if (/^\s*\d{1,2}\s*[.)]/.test(l)) break; read(l); }
  return out;
}

/** 직접 이은 문서별 관련 번호를 보관한다. 같은 계획서에 여러 보고를 이은 경우도 각각 보존한다. */
export function kpiPlanRecord(records, record, on) {
  const same = r => r && r.ym === record.ym && r.itemId === record.itemId && r.docNo === record.docNo;
  const next = (Array.isArray(records) ? records : []).filter(r => r && !same(r));
  if (on && Array.isArray(record.refs) && record.refs.length) next.push(record);
  return next.slice(-300);
}

/** 현재 운영연도에서 아직 이은 문서만 근거로 삼는다. 보관 실패나 새로고침 뒤에도 해제된 연결은 쓰지 않는다. */
export function kpiLearnedPlans(records, linksByMonth, year) {
  const out = Object.create(null);
  for (const r of Array.isArray(records) ? records : []) {
    if (!r || typeof r.ym !== 'string' || !r.ym.startsWith(String(year) + '-') || !Array.isArray(r.refs)) continue;
    const links = linksByMonth?.[r.ym]?.[r.itemId];
    if (!Array.isArray(links) || !links.includes(r.docNo)) continue;
    for (const no of r.refs) if (typeof no === 'string' && no && !((out[no] || []).includes(r.itemId))) (out[no] ||= []).push(r.itemId);
  }
  return out;
}

/**
 * 결과보고의 '관련' 번호로 찾은 사업. 근거가 확인되는 것만 돌려주고 연결은 사람이 누른다.
 * 근거: KPI 사업에 적힌 계획서 번호(plan) → 이 달 증빙 칸에 적힌 같은 번호(evidence) → 같은 계획서의 결과보고를 전에 내가 연결한 사업(mine).
 * learned: {계획서 번호: [사업 id]}
 * @returns {Map<string, {no: string, by: string}>} 사업 id → 근거
 */
export function kpiPlanMatches(nos, items, learned = {}) {
  const plan = x => kpiEvidenceNos(String(x.planNumber || '').replace(/(\d)\s*호/g, '$1')), hit = new Map();
  for (const [by, has] of [['plan', (x, no) => plan(x).includes(no)], ['evidence', (x, no) => kpiEvidenceNos(x.evidenceNumber).includes(no)], ['mine', (x, no) => Array.isArray(learned[no]) && learned[no].includes(x.id)]])
    for (const x of items) for (const no of nos) if (!hit.has(x.id) && has(x, no)) hit.set(x.id, {no, by});
  return hit;
}

const kpiWords = s => new Set((String(s || '').normalize('NFKC').replace(/20\d{2}년?|\d+월|결과|실적|보고|운영|사업|추진|계획|개최|알림/g, ' ').match(/[\p{L}]{2,}|\d+/gu) || []).flatMap(w => (w.length > 3 ? [w, w.slice(0, 2), w.slice(-2)] : [w])));
/** 문서에 이을 사업 후보의 순서. 겹치는 말이 많은 순일 뿐 판정이 아니다(near 가 0이면 제목으로는 짐작할 수 없다). */
export function kpiCandidates(doc, items) {
  const a = kpiWords(doc && doc.title);
  return items.map((item, i) => {
    let near = 0;
    for (const w of kpiWords(item.name)) if (a.has(w)) near += w.length;
    return {item, near, i};
  }).sort((x, y) => y.near - x.near || x.i - y.i).map(({item, near}) => ({item, near}));
}

const kpiDays = (iso, today) => { const a = Date.parse(String(iso || '').slice(0, 10)), b = Date.parse(today); return Number.isFinite(a) && Number.isFinite(b) ? Math.round((b - a) / 864e5) : null; };

/**
 * 한 달의 손볼 것. links: {사업 id: [문서 번호]}, skips: [문서 id]. docs 가 null 이면 결과보고를 읽지 못한 것이다(0건이 아니다).
 * 다른 부서는 반려와 확인 대기만 추린다(빈 칸 수는 부서별 진행에서 본다).
 */
export function kpiCloseQueue({items = [], docs = null, links = {}, skips = [], myDept = '', today = '', deadline = ''} = {}) {
  const mine = items.filter(x => x.deptName === myDept);
  const used = new Set(Object.values(links).flat());
  for (const x of mine) for (const no of kpiEvidenceNos(x.evidenceNumber)) used.add(no);
  const byNo = new Map((docs || []).map(d => [d.no, d]));
  const open = x => x.status !== '확인완료' && x.status !== '확인요청' && !x.notApplicable;
  const isPlan = no => byNo.has(no) && /계획/.test(byNo.get(no).title) && !kpiIsReport(byNo.get(no));
  const rows = [];
  for (const x of mine) {
    const had = kpiEvidenceNos(x.evidenceNumber), linked = links[x.id] || [], fresh = linked.filter(no => !had.includes(no));
    if (open(x) && (fresh.length || (linked.length && x.value === null))) rows.push({kind: 'fill', key: 'i:' + x.id, item: x, nos: [...new Set([...had.filter(no => !isPlan(no)), ...linked])], drop: had.filter(isPlan), odd: kpiEvidenceOdd(x.evidenceNumber)});
    else if (x.status === '반려') rows.push({kind: 'reject', key: 'i:' + x.id, item: x, nos: had});
    else if (had.some(isPlan)) rows.push({kind: 'plan', key: 'i:' + x.id, item: x, nos: had});
    else if (open(x) && x.value !== null && !had.length) rows.push({kind: 'noev', key: 'i:' + x.id, item: x, nos: []});
  }
  for (const x of items) if (x.deptName !== myDept && x.status === '반려') rows.push({kind: 'reject', key: 'i:' + x.id, item: x, nos: kpiEvidenceNos(x.evidenceNumber)});
  if (docs) for (const d of docs) if (kpiIsReport(d) && !used.has(d.no) && !skips.includes(d.id)) rows.push({kind: 'link', key: 'd:' + d.id, doc: d});
  const wait = new Map();
  for (const x of items) if (x.status === '확인요청') {
    const w = wait.get(x.dept) || {kind: 'wait', key: 'w:' + x.dept, dept: x.dept, deptName: x.deptName, n: 0, days: null};
    const days = kpiDays(x.submittedAt, today);
    w.n++; if (days !== null) w.days = Math.max(w.days ?? 0, days);
    wait.set(x.dept, w);
  }
  rows.push(...[...wait.values()].sort((a, b) => (b.days ?? -1) - (a.days ?? -1) || b.n - a.n));
  const order = ['fill', 'link', 'reject', 'plan', 'noev', 'wait'];
  const groups = order.map(kind => ({kind, rows: rows.filter(r => r.kind === kind)})).filter(g => g.rows.length);
  const depts = new Map();
  for (const x of items) {
    const d = depts.get(x.dept) || {dept: x.dept, name: x.deptName, total: 0, empty: 0, entered: 0, wait: 0, done: 0, reject: 0};
    d.total++;
    d[x.notApplicable && x.status !== '확인요청' && x.status !== '반려' ? 'done' : {입력: 'entered', 확인요청: 'wait', 확인완료: 'done', 반려: 'reject'}[x.status] || 'empty']++;
    depts.set(x.dept, d);
  }
  return {groups, rows: groups.flatMap(g => g.rows), depts: [...depts.values()], known: mine.length > 0, docsRead: !!docs, left: deadline ? -(kpiDays(deadline, today) ?? 0) : null};
}

/**
 * KPI 창에 다녀온 뒤 무엇이 저장됐는가. 가기 전과 달라진 것만 저장됐다고 본다(원래 있던 번호는 근거가 아니다).
 * sent: {nos, hadNos, value} (가기 전의 증빙과 값), item: 다시 읽은 칸.
 */
export function kpiSavedCheck(sent, item) {
  const now = kpiEvidenceNos(item.evidenceNumber), all = sent.nos.every(no => now.includes(no));
  return {evidence: all && (sent.nos.some(no => !sent.hadNos.includes(no)) || sent.hadNos.some(no => !now.includes(no))), value: item.value !== null && item.value !== sent.value, all};
}

/** KPI 입력 화면 주소에 제안값을 붙인다. 값은 KPI 쪽 확인 창에서 다시 보이고, 저장은 사람이 누른다. */
export function kpiFillUrl(base, href, {value = null, nos = []} = {}) {
  const url = new URL(href, base);
  if (url.origin !== base || !['/kpi', '/headcount', '/management'].includes(url.pathname) || !nos.length || nos.length > 4) return '';
  url.searchParams.set('gwfill', '1');
  if (value !== null) url.searchParams.set('gwvalue', String(value));
  url.searchParams.set('gwdoc', nos.join(', '));
  return url.href;
}
