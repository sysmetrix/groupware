// GW 비서 · 문서 찾기 순수 함수. 통합검색이 돌려준 결재문서 한 묶음을 기안/접수/발송으로 나누고, 부서·양식·낱말로 거른다.
// 원칙: 그룹웨어에 새 요청을 만들지 않는다(검색 결과만 다룬다) / 구분은 문서 양식과 본문 머리의 "수신자" 줄로 추정하며 화면에 추정임을 밝힌다.
// 이 파일은 briefing.mjs 뒤에 이어 붙어 한 범위로 번들되므로 import 없이, 이름은 df* 접두를 쓴다.

export const DF_KINDS = [['draft', '기안'], ['recv', '접수'], ['send', '발송'], ['unknown', '확인 불가']];
export const DF_KIND_NAME = {draft: '기안', recv: '접수', send: '발송', unknown: '확인 불가'};

const dfStr = v => String(v ?? '');
const dfNorm = v => dfStr(v).replace(/\s+/g, '').toLowerCase();

/** 본문 머리의 "수신자 ○○ (경유) 제목" 줄에서 수신자를 읽는다. 없으면 ''. */
export function dfRecipient(text) {
  const m = dfStr(text).slice(0, 300).match(/수신자?\s*[:：]?\s*([\s\S]{0,80}?)\s*(?:\(\s*경유\s*\)|제목)/);
  return m ? m[1].replace(/\s+/g, ' ').trim() : '';
}

/** 접수는 양식, 기안·발송은 수신자로 추정한다. 수신자 근거가 없거나 불명확하면 unknown. 발송 완료 여부를 증명하지는 않는다. */
export function dfKind(doc) {
  if (!doc) return 'unknown';
  const form = dfStr(doc.form), title = dfStr(doc.title).trim();
  if (/접수/.test(form)) return 'recv';
  // 신청서·지출결의서·품의서와 지급 건의는 재단 안에서만 결재하는 문서라 수신자 줄이 검색 발췌에 없어도 기안이다.
  const to = dfRecipient(doc.text);
  if (/신청서|지출결의서|품의/.test(form) || (!to && /^일반기안문/.test(form) && /(지급\s*건의|품의)\s*$/.test(title))) return 'draft';
  if (/^내부\s*결재$/.test(to)) return 'draft';
  if (to && !/내부\s*결재|확인\s*불가|알\s*수\s*없|미정|^(?:[-?…]+)$/.test(to)) return 'send';
  return 'unknown';
}

/** 같은 부서인지: 이름이 같거나 한쪽이 다른 쪽을 포함(예: "재단 전략경영실" ↔ "전략경영실"). */
export function dfSameDept(a, b) {
  const x = dfNorm(a), y = dfNorm(b);
  return !!x && !!y && (x === y || x.includes(y) || y.includes(x));
}

const dfYmd = v => { const d = dfStr(v).replace(/\D/g, ''); return d.length >= 8 ? d.slice(0, 8) : ''; };

/** 검색 결과에 구분·날짜·내 부서 여부를 붙이고, 같은 문서가 두 번 오면 하나만 남긴다. */
export function dfPrepare(items, myDept = '') {
  const seen = new Set(), out = [];
  for (const it of Array.isArray(items) ? items : []) {
    if (!it || !it.docId || seen.has(it.docId)) continue;
    seen.add(it.docId);
    const kind = dfKind(it);
    out.push({...it, kind, ymd: dfYmd(it.date), mine: dfSameDept(it.dept, myDept), to: kind === 'send' ? dfRecipient(it.text) : ''});
  }
  return out;
}

const dfMatch = (d, f, skip) => {
  if (skip !== 'kind' && f.kind && f.kind !== 'all' && d.kind !== f.kind) return false;
  if (skip !== 'dept' && f.dept && f.dept !== 'all' && !(f.dept === 'mine' ? d.mine : d.dept === f.dept)) return false;
  if (skip !== 'form' && f.form && d.form !== f.form) return false;
  if (f.q) { const q = dfNorm(f.q); if (q && !dfNorm([d.title, d.docNo, d.drafter, d.dept, d.form].join(' ')).includes(q)) return false; }
  return true;
};

/** 거르고 정렬한다. sort: 'new'(최신순, 기본) | 'old' | 'rel'(그룹웨어가 준 순서 = 관련도). */
export function dfApply(list, filter = {}) {
  const f = filter || {};
  const out = (Array.isArray(list) ? list : []).filter(d => dfMatch(d, f, ''));
  if (f.sort === 'rel') return out;
  const dir = f.sort === 'old' ? 1 : -1;
  return out.map((d, i) => [d, i]).sort((a, b) => (a[0].ymd === b[0].ymd ? a[1] - b[1] : (a[0].ymd < b[0].ymd ? -1 : 1) * dir)).map(x => x[0]);
}

/** 필터 옆에 보일 건수. 각 필터의 건수는 "다른 필터는 그대로 두고 이것만 바꾸면 몇 건인지"로 센다. */
export function dfCounts(list, filter = {}) {
  const f = filter || {}, all = Array.isArray(list) ? list : [];
  const kinds = {all: 0, draft: 0, recv: 0, send: 0};
  for (const d of all) if (dfMatch(d, f, 'kind')) { kinds.all++; kinds[d.kind] = (kinds[d.kind] || 0) + 1; }
  const depts = new Map(); let deptAll = 0, mine = 0;
  for (const d of all) if (dfMatch(d, f, 'dept')) { deptAll++; if (d.mine) mine++; const k = d.dept || '(부서 없음)'; depts.set(k, (depts.get(k) || 0) + 1); }
  const forms = new Map();
  for (const d of all) if (dfMatch(d, f, 'form')) { const k = d.form || '(양식 없음)'; forms.set(k, (forms.get(k) || 0) + 1); }
  const rank = m => [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko'));
  return {kinds, deptAll, mine, depts: rank(depts), forms: rank(forms)};
}

/** 최신순·오래된순일 때 달이 바뀌는 자리에 구분 줄을 넣기 위한 묶음. 날짜 없는 문서는 '날짜 없음'. */
export function dfMonths(list) {
  const out = [];
  for (const d of Array.isArray(list) ? list : []) {
    const key = d.ymd ? d.ymd.slice(0, 6) : '';
    const last = out[out.length - 1];
    if (last && last.key === key) last.items.push(d);
    else out.push({key, label: key ? `${key.slice(0, 4)}년 ${Number(key.slice(4))}월` : '날짜 없음', items: [d]});
  }
  return out;
}

/** 저장한 검색·최근 검색 목록 정리: 앞뒤 공백 제거, 두 글자 미만 제외, 중복 제거, 최대 n개. */
export function dfKeywords(list, n = 8) {
  const out = [];
  for (const v of Array.isArray(list) ? list : []) { const k = dfStr(v).trim().slice(0, 40); if (k.length >= 2 && !out.includes(k)) out.push(k); }
  return out.slice(0, n);
}

/** 자료 통합의 출처. 역할 이름 대신 서버가 현재 계정에 돌려준 목록만 사용한다. */
export const DF_SOURCES = [['indexDoc', '결재 색인'], ['departmentDocs', '부서문서함'], ['submitted', '내 상신문서'], ['viewing', '열람문서'], ['indexBoard', '게시판·자료실 색인'], ['indexFile', '첨부파일 색인'], ['indexMail', '메일 색인'], ['binder', '선택한 기록물철'], ['board', '선택한 게시판']];
export const dfSourceName = id => DF_SOURCES.find(([k]) => k === id)?.[1] || '자료';
export const dfResourceKey = x => x?.type === 'doc' && x.docId ? `doc:${x.docId}` : x?.type === 'board' && x.id && x.cat ? `board:${x.cat}:${x.id}` : x?.type === 'file' && x.fileId ? `file:${x.fileId}` : x?.type === 'mail' && x.uid && x.box ? `mail:${x.box}:${x.uid}` : '';
/** 번호나 제목이 같다는 이유로 합치지 않는다. 원본 ID가 같을 때 출처만 모은다. */
export function dfMergeResources(groups) {
  const out = new Map();
  for (const g of groups || []) for (const it of g.items || []) {
    const key = dfResourceKey(it); if (!key) continue;
    const old = out.get(key), sources = [...new Set([...(old?.sources || []), g.label])];
    out.set(key, old ? {...it, ...old, url: it.tiKeyCode ? it.url : old.url || it.url, tiKeyCode: old.tiKeyCode || it.tiKeyCode, unread: !!(old.unread || it.unread), read: old.read === true && it.read === true ? true : old.read === false || it.read === false ? false : undefined, sources} : {...it, resourceKey: key, sources});
  }
  return [...out.values()];
}
export function dfResourceMatch(it, {kw = '', from = '', to = ''} = {}) {
  const date = dfYmd(it.date), a = dfYmd(from), b = dfYmd(to);
  const hay = dfNorm([it.title, it.name, it.docNo, it.drafter, it.dept, it.writer, it.owner, it.parent].join(' '));
  return (!(a || b) || (!!date && (!a || date >= a) && (!b || date <= b))) && dfStr(kw).trim().split(/\s+/).every(word => hay.includes(dfNorm(word)));
}
/** 목록 한 쪽만 조회한다. 본문·첨부·열람 상태를 읽거나 바꾸지 않는다. */
export async function dfFetchSource(api, source, query) {
  const {id, key = '', no = '', scope: binderScope = 'dept'} = source, {kw, page = 1, from = '', to = ''} = query, size = 50;
  const label = source.label || dfSourceName(id);
  let items, raw, total = null, local = false, scope = '';
  if (['indexDoc', 'indexBoard', 'indexFile', 'indexMail'].includes(id)) {
    const type = {indexDoc: 'doc', indexBoard: 'board', indexFile: 'file', indexMail: 'mail'}[id];
    const g = query.indexGroups?.[type] || (await api.search(kw, {types: [type], pageSize: size, page, from, to}))?.groups?.[type];
    if (!g || g.error || !Array.isArray(g.items)) throw new Error(g?.message || '검색 응답을 확인하지 못했습니다.');
    raw = g.items; items = raw.map(x => ({...x, ...(type === 'doc' || type === 'board' ? {files: Array.isArray(x.files) ? x.files : []} : {})})); total = g.reliableTotal === undefined ? g.total : g.reliableTotal;
    scope = '그룹웨어 검색 색인 · 본문 색인 포함 여부는 자료별로 다릅니다';
  } else if (['departmentDocs', 'submitted', 'viewing'].includes(id)) {
    // 문서함 검색은 최근 3년으로 제한한다. 서버가 지원하는 상세 기간도 최대 3년이다.
    const dash = v => dfStr(v).replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3');
    const r = await api.approvalPage(id, page, {size, days: 1095, ...(from ? {from: dash(from), to: dash(to)} : {}), ...(id === 'viewing' ? {} : {query: kw})});
    if (!Array.isArray(r?.docs)) throw new Error('문서함 응답을 확인하지 못했습니다.');
    raw = r.docs; total = r.reliableTotal === undefined ? null : r.reliableTotal;
    items = raw.map(x => ({...x, type: 'doc', dept: x.drafterDept || '', files: [], text: '', snippet: ''}));
    local = id === 'viewing'; if (local) items = items.filter(x => dfResourceMatch(x, {kw}));
    scope = `${r.from || from || '시작일 미확인'} ~ ${r.to || to || '종료일 미확인'} · ${id === 'viewing' ? '열람 지정일 범위의 목록에서 제목·문서번호·기안자 찾기' : id === 'departmentDocs' ? '등록일 기준 · 서버 상세검색' : '기안일 기준 · 서버 상세검색'}`;
  } else if (id === 'binder') {
    if (!key) throw new Error('기록물철을 고르세요.');
    const r = await api.binderDocs({key, page, size, scope: binderScope});
    if (!Array.isArray(r?.docs)) throw new Error('기록물철 응답을 확인하지 못했습니다.');
    raw = r.docs; total = r.total;
    items = raw.map(x => ({...x, type: 'doc', dept: x.drafterDept || '', date: x.reg || x.date, files: [], text: '', snippet: ''})).filter(x => dfResourceMatch(x, {kw}));
    local = true; scope = '전체 기간 · 불러온 목록의 제목·문서번호·기안자만 검색 (기간 조건 미적용)';
  } else if (id === 'board') {
    if (!no) throw new Error('게시판을 고르세요.');
    const r = await api.boardPosts({no, page, size});
    if (!Array.isArray(r?.posts)) throw new Error('게시판 응답을 확인하지 못했습니다.');
    raw = r.posts; total = r.total;
    items = raw.map(x => ({...x, type: 'board', cat: x.cat || no, files: [], text: '', snippet: ''})).filter(x => dfResourceMatch(x, {kw}));
    local = true; scope = '전체 기간 · 불러온 목록의 제목·작성자만 검색 (기간 조건 미적용)';
  } else throw new Error('지원하지 않는 자료 출처입니다.');
  const n = total !== null && total !== undefined && String(total).trim() !== '' ? Number(total) : NaN;
  total = Number.isSafeInteger(n) && n >= raw.length ? n : null;
  const unidentified = raw.filter(x => !dfResourceKey({...x, type: id === 'indexMail' ? 'mail' : id === 'indexFile' ? 'file' : id === 'board' || id === 'indexBoard' ? 'board' : 'doc', cat: x.cat || no})).length;
  return {id, label, items, total, local, scope, page, scanned: raw.length, unidentified, more: raw.length > 0 && (total == null || (page - 1) * size + raw.length < total), partial: unidentified > 0 || raw.length === 0 && (total == null || total > (page - 1) * size), fingerprint: raw.map(x => dfResourceKey({...x, type: id === 'indexMail' ? 'mail' : id === 'indexFile' ? 'file' : id === 'board' || id === 'indexBoard' ? 'board' : 'doc', cat: x.cat || no}) || '?').join('|')};
}
