// GW 비서 · 내 할 일(그룹웨어 ToDo)과 예산 집행 계획의 순수 계산 (v1.17).
// briefing.mjs 뒤에 이어 붙어 R.* 로 쓰인다. import, DOM, localStorage를 쓰지 않는다. 이름은 td*/bp* 접두로 겹치지 않게 한다.
// 설계: docs/design/todo-budget-plan.md

const TD_MARK_RE = /⟦gwb:(\{[\s\S]*?\})⟧/g;
const TD_HEAD = '— GW 비서 정보(이 아래는 고치지 마세요) —';
const TD_MAX_CONTENTS = 1500;
export const TD_MAX_LN = 10; // 연결 문서·메일 최대 개수(저장은 짧은 묶음이라 1,500자 안에서 10개까지 들어간다)
const TD_LN_ORIGIN = 'https://gw.bwyf.or.kr';
import {kstNow} from './briefing.mjs';
import {budgetRate} from './budget-model.mjs';
const tdPad = n => String(n).padStart(2, '0');
const tdIso = s => { const t = String(s || '').replace(/[^0-9]/g, ''); return t.length >= 8 ? `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6, 8)}` : ''; };
const tdDayNum = iso => Math.floor(Date.parse(iso + 'T00:00:00Z') / 86400000);
const tdFromNum = n => new Date(n * 86400000).toISOString().slice(0, 10);
const tdToday = now => kstNow(now).date;
const tdValidIso = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && tdFromNum(tdDayNum(s)) === s;
const tdWon = n => Math.round(Number(n) || 0).toLocaleString('ko-KR');
const tdMd = iso => iso ? `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}` : '';
const TD_WD = ['일', '월', '화', '수', '목', '금', '토'];

// ---------- 메모 + 정보 묶음 ----------
// 묶음이 끝에 있지 않아도(그룹웨어·모바일에서 뒤에 글을 덧붙인 경우) 마지막 묶음을 읽고, 묶음 뒤의 글은 메모로 살린다.
// 표시줄은 있는데 JSON을 읽지 못하면 broken: 이때는 내용 칸을 다시 쓰지 않는다(정보를 지우지 않기 위해).
export function tdMetaParse(contents = '') {
  const text = String(contents || '').replace(/\r\n/g, '\n');
  const all = [...text.matchAll(TD_MARK_RE)];
  const m = all.length ? all[all.length - 1] : null;
  const cut = text.indexOf(TD_HEAD);
  let meta = {}, broken = false;
  if (m) { try { const j = JSON.parse(m[1]); if (j && typeof j === 'object' && !Array.isArray(j)) { meta = j; if (Array.isArray(j.ln)) j.ln = j.ln.map(a => tdLnUnpack(a)).filter(Boolean); } else broken = true; } catch { broken = true; } }
  else if (cut >= 0) broken = true;
  const before = cut >= 0 && (!m || cut < m.index) ? text.slice(0, cut) : m ? text.slice(0, m.index) : text;
  const after = m ? text.slice(m.index + m[0].length).trim() : '';
  const memo = [before.replace(/\s+$/, ''), after].filter(Boolean).join('\n');
  return {memo, meta, broken, hasBlock: !!m || cut >= 0};
}
// 연결 문서·메일은 저장할 때 짧은 묶음으로 줄인다: [종류(d 문서·m 메일), 키, 문서번호, 제목 앞 24자, (키에서 만들 수 없는 주소·메일 상자·번호)]
// 그룹웨어 원본 화면(D-day 카드)은 이 글자를 그대로 보여 주므로 가능한 한 짧게 둔다. 옛 객체 모양도 그대로 읽는다.
const tdLnPath = id => `/#/popup?MicroModuleCode=ea&diKeyCode=${encodeURIComponent(id)}&callComp=UCAP001`;
export function tdLnPack(l) {
  if (!l || typeof l !== 'object') return null;
  const mail = l.t === 'mail', ti = String(l.ti || '').slice(0, 24), no = String(l.no || '');
  if (mail) return ['m', String(l.k || ''), no, ti, String(l.mb || 'INBOX'), String(l.uid || '')];
  const id = /^u:(\d+)$/.exec(String(l.k || ''));
  const derived = !!(id && l.u && String(l.u).replace(/^https?:\/\/[^/]+/, '') === tdLnPath(id[1]));
  const out = ['d', String(l.k || ''), no, ti];
  if (!derived && l.u) out.push(String(l.u).replace(/^https?:\/\/gw\.bwyf\.or\.kr/, ''));
  return out;
}
export function tdLnUnpack(a, origin) {
  if (a && typeof a === 'object' && !Array.isArray(a)) return a; // 옛 모양(객체)
  if (!Array.isArray(a) || !a[1]) return null;
  const k = String(a[1]), o = origin || (typeof location === 'object' && location && location.origin) || TD_LN_ORIGIN;
  if (a[0] === 'm') return {t: 'mail', k, ti: a[3] || '(메일)', no: a[2] || undefined, mb: a[4] || 'INBOX', uid: a[5] || undefined};
  const id = /^u:(\d+)$/.exec(k);
  const rest = a[4] ? String(a[4]) : '';
  const u = rest ? (/^https?:/.test(rest) ? rest : o + rest) : id ? o + tdLnPath(id[1]) : undefined;
  return {t: 'doc', k, ti: a[3] || a[2] || '(제목 없음)', no: a[2] || undefined, u};
}
export function tdRepeatLabel(rp) {
  if (!rp || typeof rp !== 'object') return '';
  if (rp.f === 'wd') return '평일 매일';
  if (rp.f === 'w') { const days = (Array.isArray(rp.wd) ? rp.wd : []).filter(n => n >= 0 && n <= 6); return days.length ? `매주 ${days.map(n => TD_WD[n]).join('·')}요일` : ''; }
  if (rp.f === 'm') return rp.md === -1 ? '매월 말일' : Number.isInteger(rp.md) && rp.md >= 1 && rp.md <= 31 ? `매월 ${rp.md}일` : '';
  return '';
}
export function tdMetaLines(meta = {}) {
  const out = [];
  const rl = tdRepeatLabel(meta.rp); if (rl) out.push('반복: ' + rl);
  const b = meta.b;
  if (b && b.c) out.push(`예산: ${b.h || ''} ${b.n || b.c} ${tdWon(b.a)}원${b.d ? ` (${tdMd(b.d)} 예정)` : ''}${b.st === 'done' ? ' · 집행 완료' : ''}`.replace(/\s+/g, ' '));
  if (b && b.pd) out.push('근거 계획서: ' + b.pd);
  const names = (Array.isArray(meta.ln) ? meta.ln : []).slice(0, TD_MAX_LN).map(l => String((l && (l.no || l.ti || l.t)) || '').slice(0, 24)).filter(Boolean);
  if (names.length) out.push('연결: ' + names.join(' · '));
  const who = tdPeople(meta).map(p => `${p.name}${p.duty ? ' ' + p.duty : ''}${p.at ? `(확인 ${tdMd(p.at.slice(0, 10))})` : ''}`);
  if (who.length) out.push('관계자: ' + who.join(' · '));
  return out;
}
// ---------- 관계자(v1.255): 이 일을 함께 보거나 확인할 사람. 결재선처럼 순서가 있고, 확인한 때를 적는다 ----------
// 저장: meta.pp = [[이름, 직위, 확인한 때 YYMMDDHHmm 또는 '']]. 확인 표시는 할 일 주인이 하는 것이고 그 사람에게 알림이 가지 않는다.
export const TD_MAX_PP = 8;
export const tdPeople = (meta = {}) => (Array.isArray(meta && meta.pp) ? meta.pp : []).filter(p => Array.isArray(p) && p[0]).slice(0, TD_MAX_PP).map(([name, duty = '', at = '']) => { const m = String(at || '').match(/^(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)$/); return {name: String(name), duty: String(duty || ''), at: m ? `20${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}` : ''}; });
/** '홍길동 차장, 김철수' → 목록 뒤에 더한다. 이미 있는 사람과 여덟 명 넘는 것은 넣지 않는다. */
export function tdPeopleAdd(pp = [], text = '') {
  const out = [...(Array.isArray(pp) ? pp : [])]; let skipped = 0;
  for (const part of String(text || '').split(/[,\n·]/)) { const w = part.replace(/[⟦⟧]/g, '').trim().split(/\s+/).filter(Boolean); if (!w.length) continue; const duty = w.length > 1 ? w.pop().slice(0, 10) : '', name = w.join(' ').slice(0, 16); if (out.length >= TD_MAX_PP || out.some(p => p[0] === name && (p[1] || '') === duty)) skipped++; else out.push([name, duty, '']); }
  return {pp: out, added: out.length - (Array.isArray(pp) ? pp.length : 0), skipped};
}
export const tdPeopleCheck = (pp = [], i, on, now = new Date()) => { const k = kstNow(now), hm = new Date(now.getTime() + 9 * 36e5).toISOString().slice(11, 16).replace(':', ''); return pp.map((p, n) => (n === i ? [p[0], p[1] || '', on ? k.date.slice(2).replace(/-/g, '') + hm : ''] : p)); };

// 저장할 내용 칸 문자열. 정보가 없으면 메모만 둔다. 너무 길면 {ok:false}.
export function tdMetaCompose(memo = '', meta = {}) {
  const clean = {};
  for (const [k, v] of Object.entries(meta || {})) if (v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && !v.length)) clean[k] = v;
  const m = String(memo || '').replace(/\r\n/g, '\n').replace(/\s+$/, '');
  const keys = Object.keys(clean).filter(k => k !== 'v');
  if (!keys.length) return {ok: m.length <= TD_MAX_CONTENTS, text: m, length: m.length};
  const lines = tdMetaLines(clean); // 사람이 읽는 줄은 줄이기 전 모양으로 만든다
  if (Array.isArray(clean.ln)) clean.ln = clean.ln.slice(0, TD_MAX_LN).map(l => Array.isArray(l) ? l : tdLnPack(l)).filter(Boolean);
  clean.v = 1;
  const text = `${m ? m + '\n\n' : ''}${TD_HEAD}\n${lines.join('\n')}${lines.length ? '\n' : ''}⟦gwb:${JSON.stringify(clean)}⟧`;
  return {ok: text.length <= TD_MAX_CONTENTS, text, length: text.length};
}

// 그룹웨어 ToDo 행 → GW 비서 할 일
export function tdFromGw(r = {}) {
  const {memo, meta, broken} = tdMetaParse(r.contents);
  const kids = Array.isArray(r.children) ? r.children : [];
  const due = tdIso(r.endDate) || tdIso(r.startDate);
  return {
    id: String(r.todoSeq || ''), title: String(r.todoName || '').trim(), ...(({kind, name, detail}) => ({kind, biz: kind ? name : '', detail}))(tdTitleParse(r.todoName)), due, start: tdIso(r.startDate), contents: String(r.contents || ''),
    done: String(r.todoStatus) === '2' || Number(r.processRate) >= 100, doneDate: tdIso(r.completeDate),
    imp: tdImpOf(r.importDegree), important: tdImpOf(r.importDegree) !== '0', rate: tdRateOf(r), memo, meta, broken,
    created: tdIso(r.createDate), modified: tdIso(r.modifyDate), level: Number(r.todoLevel) || 1, parent: String(r.prtSeq || ''),
    project: String(r.prjSeq || ''), projectName: String(r.prjName || '').trim(), owner: String(r.ownerEmpSeq || ''), creator: String(r.createEmpSeq || ''),
    ownerName: String(r.ownerEmpName || '').trim(), creatorName: String(r.createEmpName || '').trim(),
    files: Number(r.fileCount) || 0, replies: Number(r.replyCount) || 0, dday: r.dDayYn === 'Y', manHour: r.manHour == null ? null : String(r.manHour), order: Number(r.todoOrd) || 0,
    mine: r.loginUserTodoOwnerYn === 'Y' && r.loginUserTodoCreateYn === 'Y',
    // 내가 담당자인 ToDo(다른 사람이 준 것·프로젝트 ToDo 포함)는 그룹웨어 화면처럼 진행률·완료를 바꿀 수 있다
    canProgress: r.loginUserTodoOwnerYn === 'Y' && r.proccessYn !== 'N',
    checklist: kids.map(c => ({id: String(c.todoSeq || ''), title: String(c.todoName || '').trim(), writable: c.loginUserTodoOwnerYn === 'Y' && c.loginUserTodoCreateYn === 'Y' && c.proccessYn !== 'N' && !c.prjSeq, done: String(c.todoStatus) === '2' || Number(c.processRate) >= 100, rate: tdRateOf(c), start: tdIso(c.startDate), due: tdIso(c.endDate) || tdIso(c.startDate)})),
  };
}

// ---------- 그룹웨어 ToDo와 같은 중요도·진행률·상태 ----------
// 중요도 값은 그룹웨어 그대로: 1 즉시, 3 긴급, 2 중요, 0 일반(2026-11-22 그룹웨어 화면 코드에서 확인)
export const TD_IMPS = [['1', '즉시'], ['3', '긴급'], ['2', '중요'], ['0', '일반']];
const TD_IMP_RANK = {1: 3, 3: 2, 2: 1, 0: 0};
export const tdImpOf = v => { const s = String(v ?? '0'); return TD_IMP_RANK[s] !== undefined ? s : '0'; };
export const tdImpLabel = v => (TD_IMPS.find(x => x[0] === tdImpOf(v)) || TD_IMPS[3])[1];
export const tdImpRank = v => TD_IMP_RANK[tdImpOf(v)];
export function tdRateOf(r = {}) {
  if (String(r.todoStatus) === '2') return 100;
  const n = Math.round(Number(r.processRate));
  return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : 0;
}
// 그룹웨어 상태: 예정(진행률 0) · 진행(1~99) · 지연(끝나지 않았는데 기한이 지남) · 완료
export const TD_STATES = [['todo', '예정'], ['doing', '진행'], ['late', '지연'], ['done', '완료']];
export function tdState(t = {}, now = new Date()) {
  if (t.done || Number(t.rate) >= 100) return 'done';
  if (t.due && tdDayNum(t.due) < tdDayNum(tdToday(now))) return 'late';
  return Number(t.rate) > 0 ? 'doing' : 'todo';
}
export function tdStateCounts(todos = [], now = new Date()) {
  const c = {todo: 0, doing: 0, late: 0, done: 0};
  for (const t of todos) c[tdState(t, now)]++;
  return c;
}
// 정렬: smart(기본, 끝냄·중요도·기한), created(등록순, 새것 먼저), modified(수정순), due(종료일순), imp(중요도순)
export const TD_SORTS = [['smart', '기한·중요도'], ['due', '종료일순'], ['imp', '중요도순'], ['created', '등록순'], ['modified', '수정순']];
const tdIdNum = t => Number(String(t.id || '').replace(/\D/g, '')) || 0;
export function tdSortBy(list = [], key = 'smart') {
  const by = {
    created: (a, b) => String(b.created || '').localeCompare(String(a.created || '')) || tdIdNum(b) - tdIdNum(a),
    modified: (a, b) => String(b.modified || '').localeCompare(String(a.modified || '')) || tdIdNum(b) - tdIdNum(a),
    due: (a, b) => String(a.due || '9999').localeCompare(String(b.due || '9999')) || tdImpRank(b.imp) - tdImpRank(a.imp),
    imp: (a, b) => tdImpRank(b.imp) - tdImpRank(a.imp) || String(a.due || '9999').localeCompare(String(b.due || '9999')),
  }[key];
  if (!by) return tdSort(list);
  return [...list].sort((a, b) => (!!a.done - !!b.done) || by(a, b) || String(a.title).localeCompare(String(b.title), 'ko'));
}
// 끝낸 일 기간: week(최근 7일), month(최근 30일), all
export function tdDoneWithin(t, span = 'all', now = new Date()) {
  if (!t.done) return false;
  if (span === 'all') return true;
  if (!t.doneDate) return false;
  return tdDayNum(tdToday(now)) - tdDayNum(t.doneDate) <= (span === 'week' ? 7 : 30);
}

// ---------- 빠른 추가 ----------
// "보고서 초안 !긴급 11/24~11/28", "자문회의 준비 금요일까지", "!회의록 정리 내일" → {title, start, due, imp}
// 중요도: '!즉시' '!긴급' '!중요' 또는 맨 앞·맨 뒤의 '!' 하나(중요). 기간: 'A~B', 'A부터 B까지'. 기한: 끝에 붙은 날짜 말.
const TD_DATE_WORD = '(?:(?:다음\\s*주|이번\\s*주)\\s*[일월화수목금토]요일?|[일월화수목금토]요일|오늘|내일|모레|\\d{4}-\\d{1,2}-\\d{1,2}|\\d{1,2}\\s*[/.]\\s*\\d{1,2}|\\d{1,2}월\\s*\\d{1,2}일)';
const tdWordDue = (w, now) => tdParseDue(/^\d{1,2}월/.test(w) ? w.replace(/월\s*/, '/').replace(/일$/, '') : w, now);
export function tdParseQuick(text, now = new Date()) {
  let s = String(text || '').replace(/\s+/g, ' ').trim();
  let imp = '0';
  const im = s.match(/(?:^|\s)!(즉시|긴급|중요)(?=\s|$)/);
  if (im) { imp = {즉시: '1', 긴급: '3', 중요: '2'}[im[1]]; s = s.replace(im[0], ' ').replace(/\s+/g, ' ').trim(); }
  else if (/^!\s*\S/.test(s) || /\S\s*!$/.test(s)) { imp = '2'; s = s.replace(/^!\s*/, '').replace(/\s*!$/, '').trim(); }
  let start = '', due = '';
  const rg = s.match(new RegExp(`^(.*?)\\s+(${TD_DATE_WORD})\\s*(?:~|-|부터)\\s*(${TD_DATE_WORD})(?:까지)?$`));
  if (rg && rg[1].trim().length >= 2) {
    const a = tdWordDue(rg[2], now), b = tdWordDue(rg[3], now);
    if (a && b && a <= b) return {title: rg[1].trim(), start: a, due: b, imp};
  }
  // 문장 가운데의 'A까지'도 기한으로 읽는다("보고서 12/30까지 제출"). '까지'가 없으면 제목의 일부로 둔다.
  const mid = s.match(new RegExp(`^(.*?)(?:^|\\s+)(${TD_DATE_WORD})까지\\s+(\\S.*)$`));
  if (mid && !/(?:부터|~|-)\s*$/.test(mid[1])) { const d = tdWordDue(mid[2], now), t = `${mid[1].trim()} ${mid[3].trim()}`.trim(); if (d && t.length >= 2) return {title: t, start, due: d, imp}; }
  const m = s.match(new RegExp(`^(.*?)\\s+(${TD_DATE_WORD})(?:까지)?$`));
  if (m && m[1].trim().length >= 2) { const d = tdWordDue(m[2], now); if (d) { due = d; s = m[1].trim(); } }
  return {title: s, start, due, imp};
}
// 여러 줄을 한 번에: 글머리(-, •, ·, *, 1., 1), □, ☐, [ ])를 떼고 빈 줄은 건너뛴다. 30줄까지. 행마다 원래 줄 번호(line, 0부터)를 남겨 미리보기에서 그 줄을 뺄 수 있게 한다.
export function tdParseBulk(text, now = new Date()) {
  const rows = [];
  const src = String(text || '').replace(/\r\n/g, '\n').split('\n');
  for (let n = 0; n < src.length; n++) {
    const raw = src[n];
    const line = raw.replace(/^\s*(?:[-•·*▪◦]|\d{1,3}[.)]|[□☐■]|\[\s?[xX ]?\s?\])\s*/, '').trim();
    if (!line) continue;
    const p = tdParseQuick(line, now);
    if (p.title) rows.push({...p, title: p.title.slice(0, 100), line: n});
  }
  return {rows: rows.slice(0, 30), more: Math.max(0, rows.length - 30)};
}

// ---------- 업무 종류(탭)와 사업·과업명 (v1.108) ----------
// 제목은 '종류(사업·과업명) 세부' 한 가지 모양이다. 그룹웨어 ToDo에는 분류 칸이 없어 제목이 PC·모바일에서 함께 보이는 유일한 자리이고,
// 결과보고 찾기와 점검 엑셀이 이미 '보고서(…)'를 읽는다. 화면에서는 종류를 탭으로 고르고 사업·과업명과 세부를 따로 쓴다.
// 종류는 상신 문서 197건(2026-09~12)의 제목·서식에서 반복되는 업무 순서를 따랐다:
// 운영·참가계획(일반기안문) → 물품 구입·제작(물품매입품의) → 지급 건의·지출결의 → 협조·참석 요청 → 결과보고.
export const TD_KINDS = ['보고서', '계획서', '구매', '지급', '제작', '요청', '제출', '회의'];
export const TD_KIND_HINT = {보고서: '결과·실적·분석 보고', 계획서: '운영·참가·시행 계획', 구매: '물품 구입·임차·대관 품의', 지급: '지급 건의·지출결의(강사비·수당)', 제작: '홍보물·현수막·배너 제작', 요청: '협조·참석·홍보 요청 공문', 제출: '실적·자료 제출(받은 공문 회신)', 회의: '회의·워크숍·행사 준비'};
const tdBalanced = s => { let d = 0; for (const c of String(s)) { if (c === '(') d++; else if (c === ')' && --d < 0) return false; } return d === 0; };
// '보고서(사업명) 세부' → {kind, name, detail}. 종류 낱말로 시작하지 않으면 kind '' 이고 제목 전체가 name.
export function tdTitleParse(title = '') {
  const s = String(title || '').replace(/\s+/g, ' ').trim();
  const m = s.match(new RegExp(`^(${TD_KINDS.join('|')})\\(`));
  if (m) {
    let d = 0;
    for (let i = m[1].length; i < s.length; i++) {
      if (s[i] === '(') d++;
      else if (s[i] === ')' && --d === 0) { const name = s.slice(m[1].length + 1, i).trim(); if (name) return {kind: m[1], name, detail: s.slice(i + 1).trim()}; break; }
    }
  }
  return {kind: '', name: s, detail: ''};
}
// {kind, name, detail} → 저장할 제목(100자까지). 종류가 없으면 이름과 세부를 이어 붙인다.
export function tdTitleCompose({kind = '', name = '', detail = ''} = {}) {
  const one = s => String(s || '').replace(/\s+/g, ' ').trim();
  let n = one(name); const d = one(detail);
  if (!TD_KINDS.includes(kind)) return [n, d].filter(Boolean).join(' ').slice(0, 100);
  if (!tdBalanced(n)) n = n.replace(/[()]/g, '');
  const out = n ? `${kind}(${n})${d ? ' ' + d : ''}` : d ? `${kind}(${d.replace(/[()]/g, '')})` : '';
  return out.slice(0, 100);
}
const TD_KIND_RULES = [['보고서', /보고(서)?(?!\s*요청)/], ['계획서', /계획(서|안)?(\s*\(안\))?(\s|$|\()/], ['지급', /지급|지출|결의|정산|수당|강사비|사례비|입금/], ['구매', /구입|구매|품의|임차|대관|견적|발주/], ['제작', /제작|인쇄|디자인|현수막|배너|상장|리플릿|포스터/], ['요청', /(협조|참석|홍보)\s*요청|요청\s*$/], ['제출', /제출|회신|취합/], ['회의', /회의|워크숍|간담회|포럼|설명회|발대식|성과공유회/]];
const TD_KIND_TAIL = {제작: /\s*(제작|인쇄)$/, 지급: /\s*(지급(\s*건의)?|결의)$/, 구매: /\s*(구입|구매|임차|품의)$/, 제출: /\s*제출$/, 요청: /\s*(협조\s*)?요청$/};
// 낱말로 종류를 짐작한다. 못 정하면 ''. (정리 창의 첫 제안용이고, 사람이 바꿀 수 있다.)
export function tdKindGuess(title = '') {
  const s = String(title || '');
  const hit = TD_KIND_RULES.find(([, re]) => re.test(s));
  return hit ? hit[0] : '';
}
// 연도: 올해 것은 떼고(같은 사업이 연도 없이도 적힌다), 다른 해는 이름 앞에 남긴다. 2026년 사업과 2027년 사업이 한 묶음·같은 이름으로 보이지 않게.
const tdYearOf = s => { const m = String(s || '').match(/(20\d\d)\s*(?:년|\.|(?=[\s「『"“]))/); return m ? m[1] : ''; };
const tdThisYear = now => tdToday(now || new Date()).slice(0, 4);
export const tdBizKey = (s, now) => { const y = tdYearOf(s); return (y && y !== tdThisYear(now) ? y + ':' : '') + tdBizCore(s); };
export const tdBizCore = s => String(s || '').replace(/20\d\d\s*년?/g, '').replace(/[\s「」『』"'‘’“”()\[\]·・.,:;~\-_]/g, '').toLowerCase();
export const tdBizShort = (s, n = 18, now) => { const y = (String(s || '').match(/^(20\d\d)/) || [])[1], keep = y && y !== tdThisYear(now) ? `${y}년 ` : ''; const t = keep + String(s || '').replace(/^20\d\d\s*년?\.?\s*/, '').replace(/[「」『』“”"]/g, '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
// 종류가 없는 제목 → 이 형식으로 고친 제안. bizNames: 이미 쓰는 사업·과업명(첫 낱말이 그 안에 들어 있으면 같은 이름으로 맞춘다).
export function tdTitleFix(title = '', bizNames = []) {
  const p = tdTitleParse(title);
  if (p.kind) return {...p, title: tdTitleCompose(p), guessed: false, same: true};
  const s = p.name, kind = tdKindGuess(s);
  if (!kind) return {kind: '', name: s, detail: '', title: s, guessed: false, same: true};
  const tail = TD_KIND_TAIL[kind], pm = s.match(/^(.*?)\s*\((.+)\)\s*$/);
  let name = pm ? pm[1].trim() : s, detail = pm ? pm[2].trim() : '';
  const first = name.split(' ')[0], fk = tdBizCore(first);
  const known = fk.length >= 3 ? bizNames.find(n => tdBizKey(n).includes(fk)) : '';
  if (known) { detail = [name.slice(first.length).replace(tail || /$^/, '').trim(), detail].filter(Boolean).join(' '); name = known; }
  else if (tail) { const cut = name.replace(tail, '').trim(); if (cut.length >= 2) name = cut; }
  const out = {kind, name, detail};
  return {...out, title: tdTitleCompose(out), guessed: true, same: false};
}
// 말로 쓴 할 일 → 저장할 제목. '구매 발표회 다과'처럼 맨 앞이 종류 낱말이면 '구매(발표회) 다과'로 만든다.
// 뒤따르는 첫 낱말이 이미 쓰는 사업명에 들어 있으면(bizNames) 그 사업명으로 맞춘다. 종류 낱말이 없으면 그대로 둔다.
export function tdQuickCompose(text = '', bizNames = []) {
  const s = String(text || '').replace(/\s+/g, ' ').trim();
  if (tdTitleParse(s).kind) return s;
  const m = s.match(new RegExp('^(' + TD_KINDS.join('|') + ')\\s+(.+)$'));
  if (!m) return s;
  const rest = m[2], first = rest.split(' ')[0], fk = tdBizCore(first);
  const known = fk.length >= 3 ? bizNames.find(n => tdBizKey(n).includes(fk)) : '';
  if (known) return tdTitleCompose({kind: m[1], name: known, detail: rest.slice(first.length).trim()});
  return tdTitleCompose({kind: m[1], name: rest});
}
// 사업·과업명(이름)별 개수. 같은 사업이 '2026년「…」'처럼 조금 다르게 적혀도 하나로 센다(대표 이름은 가장 많이 쓴 것).
export function tdBizList(list = []) {
  const m = new Map();
  for (const t of list) {
    if (!t || !t.biz) continue;
    const k = tdBizKey(t.biz); if (!k) continue;
    const e = m.get(k) || {key: k, n: 0, names: new Map()};
    e.n++; e.names.set(t.biz, (e.names.get(t.biz) || 0) + 1); m.set(k, e);
  }
  return [...m.values()].map(e => ({key: e.key, n: e.n, name: [...e.names.entries()].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)[0][0]})).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, 'ko'));
}
export function tdKindCounts(list = []) {
  const out = {'': 0}; for (const k of TD_KINDS) out[k] = 0;
  for (const t of list) out[t && TD_KINDS.includes(t.kind) ? t.kind : '']++;
  return out;
}
// 한 사업의 흐름: 종류별 {n 전체, done 끝낸 것}. 있는 종류만 TD_KINDS 순서로.
export function tdFlow(list = [], bizKey = '') {
  const mine = list.filter(t => t && t.biz && tdBizKey(t.biz) === bizKey);
  return TD_KINDS.map(k => { const g = mine.filter(t => t.kind === k); return {kind: k, n: g.length, done: g.filter(t => t.done).length}; }).filter(x => x.n);
}
// 흐름에서 빠진 단계: 계획서·보고서는 사업마다 있어야 하고, 구매·제작이 있으면 지급도 따라온다(상신 문서의 반복 순서).
export function tdFlowMissing(flow = []) {
  const has = k => flow.some(x => x.kind === k), out = [];
  if (!has('계획서')) out.push('계획서');
  if ((has('구매') || has('제작')) && !has('지급')) out.push('지급');
  if (!has('보고서')) out.push('보고서');
  return out;
}

// ---------- 일정표(그룹웨어 간트 보기에 해당) ----------
// from(ISO)부터 days일 동안 보이는 막대. 시작·기한이 모두 없는 할 일은 뺀다. 칸 번호는 0부터.
export function tdTimeline(todos = [], from = '', days = 28) {
  if (!tdValidIso(from)) return [];
  const f = tdDayNum(from), l = f + days - 1, out = [];
  for (const t of todos) {
    const e = t.due ? tdDayNum(t.due) : null, s = t.start ? tdDayNum(t.start) : e;
    if (e === null || s === null) continue;
    const a = Math.min(s, e), b = Math.max(s, e);
    if (b < f || a > l) continue;
    out.push({t, col: Math.max(a, f) - f, span: Math.min(b, l) - Math.max(a, f) + 1, cutL: a < f, cutR: b > l});
  }
  return out.sort((x, y) => x.col - y.col || y.span - x.span || String(x.t.title).localeCompare(String(y.t.title), 'ko'));
}

// ---------- 반복 ----------
const tdHolSet = hol => new Set((Array.isArray(hol) ? hol : []).map(h => tdIso(typeof h === 'string' ? h : h && h.date)).filter(Boolean));
const tdIsOff = (iso, hs) => { const w = new Date(iso + 'T00:00:00Z').getUTCDay(); return w === 0 || w === 6 || hs.has(iso); };
const tdPrevWork = (iso, hs) => { let n = tdDayNum(iso); for (let i = 0; i < 14 && tdIsOff(tdFromNum(n), hs); i++) n--; return tdFromNum(n); };
// 다음 회차 기한. after(지난 회차 기한, 없으면 오늘)보다 뒤의 첫 날짜. 주말·휴일이면 앞 평일(평일 매일은 다음 평일).
export function tdNextDue(rp, after, holidays = []) {
  if (!rp || !tdValidIso(after)) return '';
  const hs = tdHolSet(holidays), base = tdDayNum(after);
  if (rp.f === 'wd') { for (let n = base + 1; n < base + 30; n++) if (!tdIsOff(tdFromNum(n), hs)) return tdFromNum(n); return ''; }
  if (rp.f === 'w') {
    const days = new Set((Array.isArray(rp.wd) ? rp.wd : []).filter(n => Number.isInteger(n) && n >= 0 && n <= 6));
    if (!days.size) return '';
    for (let n = base + 1; n < base + 60; n++) { const iso = tdFromNum(n); if (days.has(new Date(iso + 'T00:00:00Z').getUTCDay())) { const adj = tdPrevWork(iso, hs); if (adj > after) return adj; } }
    return '';
  }
  if (rp.f === 'm') {
    const md = rp.md === -1 ? -1 : Number(rp.md);
    if (md !== -1 && !(Number.isInteger(md) && md >= 1 && md <= 31)) return '';
    let y = Number(after.slice(0, 4)), mo = Number(after.slice(5, 7));
    for (let i = 0; i < 24; i++) {
      const last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
      const iso = `${y}-${tdPad(mo)}-${tdPad(md === -1 ? last : Math.min(md, last))}`;
      const adj = tdPrevWork(iso, hs);
      if (adj > after) return adj;
      mo++; if (mo > 12) { mo = 1; y++; }
    }
  }
  return '';
}
/** 기간이 있는 반복 할 일의 다음 회차 시작일: 기한과 같은 날수만큼 앞. 하루짜리면 ''. */
export function tdNextStart(t = {}, due = '') {
  if (!tdValidIso(t.start || '') || !tdValidIso(t.due || '') || !tdValidIso(due) || t.start >= t.due) return '';
  return tdFromNum(tdDayNum(due) - (tdDayNum(t.due) - tdDayNum(t.start)));
}
/** 미룰 날: 다음 근무일. 내일이 근무일이면 '익일로', 아니면 '12/28로'처럼 날짜로 부른다. */
export function tdLaterDay(today, holidays = []) {
  if (!tdValidIso(today || '')) return {due: '', label: '익일로'};
  const tm = tdFromNum(tdDayNum(today) + 1), due = tdNextDue({f: 'wd'}, today, holidays) || tm;
  return {due, label: due === tm ? '익일로' : tdMd(due) + '로'};
}
// 반복 묶음(sid)마다 가장 늦은 회차만 본다. 그 회차가 끝났고 반복 규칙이 있으며 다음 회차 표시(nx)·멈춤(stop)이 없을 때만 다음 회차를 만든다.
// 같은 묶음에 열린 회차가 하나라도 있으면 만들지 않는다(사용자가 지운 경우·예전 회차의 표시 실패로 중복 생성하지 않게).
// nx가 'p<시각>'이면 다른 PC가 만드는 중이라는 표시다. 10분이 넘도록 바뀌지 않았으면 실패로 보고 다시 만든다.
export function tdRepeatDue(todos = [], now = new Date()) {
  const nxSet = nx => !!nx && !(/^p\d{13}/.test(nx) && now.getTime() - Number(String(nx).slice(1, 14)) > 600000);
  const open = new Set(todos.filter(t => !t.done && t.meta && t.meta.sid).map(t => t.meta.sid));
  const latest = new Map();
  for (const t of todos) {
    if (!t.meta || !t.meta.sid) continue;
    const cur = latest.get(t.meta.sid);
    const key = x => String(x.due || '') + '|' + String(x.created || '') + '|' + String(x.id || '').replace(/\D/g, '').padStart(12, '0');
    if (!cur || key(t) > key(cur)) latest.set(t.meta.sid, t);
  }
  return [...latest.values()].filter(t => t.done && t.meta.rp && !nxSet(t.meta.nx) && !t.meta.stop && !open.has(t.meta.sid));
}

export function tdWeekRange(now = new Date()) {
  const t0 = tdToday(now);
  const wd = new Date(t0 + 'T00:00:00Z').getUTCDay();
  const mon = tdDayNum(t0) - ((wd + 6) % 7);
  return {start: tdFromNum(mon), end: tdFromNum(mon + 6)};
}
export function tdIsInThisWeek(iso = '', now = new Date()) {
  const d = tdIso(iso);
  if (!d || !tdValidIso(d)) return false;
  const {start, end} = tdWeekRange(now);
  return d >= start && d <= end;
}
export function tdDdayAutoDue(todos = [], now = new Date(), seen = {}) {
  const {end} = tdWeekRange(now), s = seen && typeof seen === 'object' ? seen : {};
  return (Array.isArray(todos) ? todos : []).filter(t => {
    if (!t || !t.id || t.done || t.readonly || t.dday || !t.due || tdIsSystemRecord(t)) return false;
    const due = tdIso(t.due);
    return !!due && tdValidIso(due) && due <= end && !s[`${t.id}:${due}`];
  });
}

// ---------- 점검 ----------
export function tdBucketOf(t, now = new Date()) {
  if (t.done) return 'done';
  if (!t.due) return 'nodate';
  const n = tdDayNum(t.due) - tdDayNum(tdToday(now));
  if (n < 0) return 'late';
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  return n <= 7 ? 'week' : 'later';
}
export const TD_BUCKETS = [['late', '기한 경과'], ['today', '오늘'], ['tomorrow', '내일'], ['week', '7일 안'], ['later', '나중'], ['nodate', '기한 없음'], ['done', '완료 업무']];
export function tdSort(list = []) {
  return [...list].sort((a, b) => (!!a.done - !!b.done) || (tdImpRank(b.imp ?? (b.important ? '2' : '0')) - tdImpRank(a.imp ?? (a.important ? '2' : '0'))) || String(a.due || '9999').localeCompare(String(b.due || '9999')) || String(a.title).localeCompare(String(b.title), 'ko'));
}
export function tdSummary(todos = [], now = new Date()) {
  const s = {total: 0, late: 0, today: 0, tomorrow: 0, week: 0, important: 0, done: 0, plans: 0};
  for (const t of todos) {
    const b = tdBucketOf(t, now);
    if (b === 'done') { s.done++; continue; }
    s.total++; if (s[b] !== undefined) s[b]++;
    if (t.important) s.important++;
    if (t.meta && t.meta.b && t.meta.b.c) s.plans++;
  }
  return s;
}
// 기한 알림: D-3, D-1, 당일, 지남. key로 하루 한 번만 띄운다.
export function tdAlerts(todos = [], now = new Date()) {
  const t0 = tdToday(now), out = [];
  for (const t of todos) {
    if (t.done || !t.due) continue;
    const n = tdDayNum(t.due) - tdDayNum(t0);
    const stage = n < 0 ? 'late' : n === 0 ? 'd0' : n === 1 ? 'd1' : n === 3 ? 'd3' : '';
    if (!stage) continue;
    const label = stage === 'late' ? `기한 ${-n}일 경과` : stage === 'd0' ? '오늘 마감' : stage === 'd1' ? '내일 마감' : '3일 뒤 마감';
    out.push({id: t.id, stage, label, title: t.title, due: t.due, important: !!t.important, key: `${t.id}:${stage}:${t0}`});
  }
  const rank = {late: 0, d0: 1, d1: 2, d3: 3};
  return out.sort((a, b) => rank[a.stage] - rank[b.stage] || (!!b.important - !!a.important));
}
// 퇴근 전 마무리 대상: 오늘까지인데 끝내지 않은 일
export function tdWrapUp(todos = [], now = new Date()) {
  const t0 = tdToday(now);
  return tdSort(todos.filter(t => !t.done && t.due && t.due <= t0));
}
// 주간 실적 초안에 넣을 줄
export function tdWeeklyLines(todos = [], from = '', to = '') {
  const f = tdIso(from), e = tdIso(to);
  const done = todos.filter(t => t.done && t.doneDate && (!f || t.doneDate >= f) && (!e || t.doneDate <= e));
  if (!done.length) return [];
  const lines = [`○ 처리한 할 일 ${done.length}건`];
  for (const t of tdSort(done).slice(0, 15)) {
    const b = t.meta && t.meta.b;
    lines.push(`  - ${t.title}${b && b.c ? ` (${b.n || b.c} ${tdWon(b.a)}원)` : ''}`);
  }
  if (done.length > 15) lines.push(`  - 외 ${done.length - 15}건`);
  return lines;
}
// "11/25", "2026-11-25", "내일", "모레", "다음주 월요일", "금요일" → ISO. 비우면 ''. 못 읽으면 null.
export function tdParseDue(s, now = new Date()) {
  const v = String(s || '').trim();
  if (!v) return '';
  const t0 = tdToday(now), n0 = tdDayNum(t0), y0 = Number(t0.slice(0, 4));
  if (/^오늘$/.test(v)) return t0;
  if (/^내일$/.test(v)) return tdFromNum(n0 + 1);
  if (/^모레$/.test(v)) return tdFromNum(n0 + 2);
  let m = v.match(/^(다음\s*주|이번\s*주)?\s*([일월화수목금토])요일?$/);
  if (m) {
    const want = TD_WD.indexOf(m[2]), w0 = new Date(t0 + 'T00:00:00Z').getUTCDay();
    if (m[1] && /다음/.test(m[1])) { const mon = n0 - ((w0 + 6) % 7) + 7; return tdFromNum(mon + ((want + 6) % 7)); }
    if (m[1]) { const mon = n0 - ((w0 + 6) % 7); return tdFromNum(mon + ((want + 6) % 7)); }
    let d = (want - w0 + 7) % 7; if (d === 0) d = 7; return tdFromNum(n0 + d);
  }
  m = v.match(/^(\d{4})[-./]\s*(\d{1,2})[-./]\s*(\d{1,2})\.?$/) || v.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (m) { const iso = `${m[1]}-${tdPad(m[2])}-${tdPad(m[3])}`; return tdValidIso(iso) ? iso : null; }
  m = v.match(/^(\d{1,2})\s*[/.월-]\s*(\d{1,2})\s*일?\.?$/);
  if (m) {
    let iso = `${y0}-${tdPad(m[1])}-${tdPad(m[2])}`;
    if (!tdValidIso(iso)) return null;
    if (tdDayNum(iso) < n0 - 60) iso = `${y0 + 1}-${tdPad(m[1])}-${tdPad(m[2])}`; // 두 달 넘게 지난 날짜면 내년으로 본다
    return tdValidIso(iso) ? iso : null;
  }
  return null;
}

// ---------- 예산 집행 계획 ----------
export const bpNormName = s => String(s || '').replace(/[\s·・‧ㆍ○●\-_]/g, '').replace(/^20\d\d년?/, '').toLowerCase();
export const bpLedgerKey = r => `${String(r.date || '').replace(/[^0-9]/g, '')}|${Math.round(Number(r.amount) || 0)}|${bpNormName(r.desc).slice(0, 16)}`;
const BP_STOP = new Set(['지급', '집행', '결의', '운영', '계획', '사업', '참석', '관련', '경비', '비용', '청소년', '청년', '부천', '재단', '지원', '위한', '프로그램', '참가', '운영비', '회의']);
const bpTokens = s => [...new Set(String(s || '').replace(/[『』「」()（）\[\]“”"'‘’·,.:~\-–/<>]/g, ' ').split(/\s+/).map(w => w.replace(/(을|를|의|및|에|와|과)$/, '')).filter(w => w.length >= 2 && !BP_STOP.has(w) && !/^\d+(년|월|일|차|회|기|명)?$/.test(w)))];
const bpOverlap = (a, b) => { const B = new Set(bpTokens(b)); return bpTokens(a).filter(w => B.has(w) || [...B].some(x => x.length >= 3 && w.length >= 3 && (x.includes(w) || w.includes(x)))).length; };

// 계획서 본문에서 금액·세목 이름·행사일
export function bpParsePlanDoc(doc = {}) {
  const body = String(doc.body || '').replace(/\r\n/g, '\n');
  let amount = 0;
  const am = body.match(/(?:소요\s*예산|예\s*산\s*액|사업비|소요\s*금액)\s*[:：]\s*(?:총\s*)?금?\s*([\d,]+)\s*원/);
  if (am) amount = Number(am[1].replace(/,/g, '')) || 0;
  const subjects = [];
  const sm = body.match(/예산\s*과목\s*[:：]\s*([^\n]+)/);
  if (sm) for (const part of sm[1].split(/부기\)/).slice(1)) { const name = part.replace(/(편성목|통계목|정책|단위|세부)\).*$/, '').trim(); if (name) subjects.push(name); }
  let eventDate = '';
  const dm = body.match(/(?:운영|참가|행사|교육|회의|추진)?\s*(?:일시|일정|기간)\s*[:：]\s*(\d{4})\s*[.\-]\s*(\d{1,2})\s*[.\-]\s*(\d{1,2})/);
  if (dm) { const iso = `${dm[1]}-${tdPad(dm[2])}-${tdPad(dm[3])}`; if (tdValidIso(iso)) eventDate = iso; }
  return {docNo: String(doc.docNo || ''), title: String(doc.title || '').trim(), date: tdIso(doc.date), amount, subjects, eventDate};
}
// 부기 이름 → 세목 코드 (rows: 세 단계 행 {code, name})
export function bpMapSubjects(names = [], rows = []) {
  const out = [];
  for (const n of names) {
    const k = bpNormName(n);
    if (!k) continue;
    const hit = rows.find(r => bpNormName(r.name) === k) || rows.find(r => { const rn = bpNormName(r.name); return rn.length >= 4 && (rn.includes(k) || k.includes(rn)); });
    if (hit && !out.includes(hit.code)) out.push(hit.code);
  }
  return out;
}
// 계획 한 건(정규화된 할 일)에 대한 결의 짝 후보. claimed: 이미 다른 계획이 가진 결의 키 Set.
export function bpSuggest(plan, ledger = [], claimed = new Set()) {
  const b = plan && plan.meta && plan.meta.b;
  if (!b || !b.c || b.st === 'done') return null;
  const mine = new Set([...(Array.isArray(b.m) ? b.m : []).map(x => x.k), ...(Array.isArray(b.x) ? b.x : [])]); // x: 사용자가 '아니에요'로 뺀 결의
  const remain = Math.max(0, Math.round(Number(b.a) || 0) - (Array.isArray(b.m) ? b.m : []).reduce((s, x) => s + (Number(x.a) || 0), 0));
  if (remain <= 0) return null;
  const since = b.pdDate || plan.created || '';
  const sinceN = since ? tdDayNum(since) - 3 : -Infinity;
  const text = `${plan.title} ${b.pt || ''}`;
  const cands = [];
  for (const r of ledger) {
    if (String(r.code) !== String(b.c)) continue;
    const k = bpLedgerKey(r), d = tdIso(r.date), a = Math.round(Number(r.amount) || 0);
    if (!d || a <= 0 || claimed.has(k) || mine.has(k) || tdDayNum(d) < sinceN) continue;
    const ov = Math.min(3, bpOverlap(text, r.desc));
    let score = ov;
    if (a === remain) score += 3; else if (a <= remain) score += 1; else if (a > remain * 1.05) continue;
    if (b.d && Math.abs(tdDayNum(d) - tdDayNum(b.d)) <= 14) score += 1;
    cands.push({k, d, a, desc: String(r.desc || ''), docNo: String(r.docNo || ''), score, ov});
  }
  cands.sort((x, y) => y.score - x.score || x.d.localeCompare(y.d));
  const best = cands[0];
  if (!best || best.score < 3) return null;
  if (best.a === remain) return {rows: [best], sum: best.a, remain, full: true, score: best.score};
  // 같은 낱말을 가진 여러 결의를 합쳐 남은 금액 이하로 묶는다
  const rows = [], pool = cands.filter(c => c.ov >= 1 || c === best).sort((x, y) => x.d.localeCompare(y.d));
  let sum = 0;
  for (const c of pool) if (sum + c.a <= remain * 1.05) { rows.push(c); sum += c.a; }
  if (!rows.length) return null;
  return {rows, sum, remain, full: sum >= remain * 0.95, score: best.score};
}
// 계획서 후보: 올해 내 계획서 중 담당 항의 세목을 쓰고 아직 결의되지 않은 금액이 남은 것
// stale: 행사(없으면 결재일)가 30일 넘게 지났고 일부라도 결의된 계획서 — 남은 금액은 집행 잔액일 가능성이 커서 후보에서 내린다.
// code: 기본으로 고를 세목(아직 결의가 없는 세목 우선).
export function bpPlanCandidates({docs = [], rows = [], ledger = [], taken = [], year = 0, claimed = new Set(), now = new Date()} = {}) {
  const t0n = tdDayNum(tdToday(now));
  const se = rows.filter(r => r.level === '세');
  const takenSet = new Set(taken);
  const out = [];
  for (const d of docs) {
    const title = String(d.title || '').trim();
    if (!/계획(\s*\((안|변경)\))?$/.test(title) || /결과/.test(title)) continue;
    const p = bpParsePlanDoc(d);
    if (year && p.date && Number(p.date.slice(0, 4)) !== year) continue;
    if (!p.amount || !p.subjects.length) continue;
    const codes = bpMapSubjects(p.subjects, se);
    if (!codes.length) continue;
    const pdN = p.date ? tdDayNum(p.date) - 3 : -Infinity;
    const used = ledger.filter(r => codes.includes(String(r.code)) && !claimed.has(bpLedgerKey(r)) && tdIso(r.date) && tdDayNum(tdIso(r.date)) >= pdN && bpOverlap(title, r.desc) >= 1);
    const spent = used.reduce((s, r) => s + (Number(r.amount) || 0), 0);
    const remain = Math.max(0, p.amount - spent);
    const ref = p.eventDate || p.date;
    const stale = !!(spent > 0 && ref && t0n - tdDayNum(ref) > 30);
    const code = codes.find(cd => !used.some(r => String(r.code) === cd)) || codes[0];
    out.push({...p, codes, code, names: codes.map(c => (se.find(r => r.code === c) || {}).name || c), spent, remain, stale, used: used.map(r => ({d: tdIso(r.date), a: Number(r.amount) || 0, desc: String(r.desc || ''), code: String(r.code)})), taken: takenSet.has(p.docNo)});
  }
  return out.sort((a, b) => String(b.date).localeCompare(String(a.date)));
}
// 예상 집행률. rows: 예실대비(세 단계 포함), plans: 예산 정보가 붙은 할 일, pending: {planId: 짝 후보 합계}
export function bpForecast({rows = [], plans = [], pending = {}, target = 100, closeDate = '', now = new Date()} = {}) {
  const t0 = tdToday(now), y = t0.slice(0, 4), close = tdValidIso(closeDate) ? closeDate : `${y}-12-31`;
  const se = rows.filter(r => r.level === '세');
  const by = new Map(se.map(r => [String(r.code), {code: String(r.code), name: String(r.name || '').replace(/^[○●·\s]+/, ''), budget: Number(r.budget) || 0, executed: Number(r.executed) || 0, planned: 0, pending: 0, open: 0}]));
  const warn = [], items = [];
  for (const p of plans) {
    const b = p.meta && p.meta.b;
    if (!b || !b.c) continue;
    const matched = (Array.isArray(b.m) ? b.m : []).reduce((s, x) => s + (Number(x.a) || 0), 0);
    // 할 일만 완료로 표시하고 결의를 아직 확인하지 않은 계획은 '결의 대기'로 예상에 남긴다(결의 반영 전 공백 방지).
    const live = b.st !== 'done' && b.st !== 'drop';
    const remain = live ? Math.max(0, Math.round(Number(b.a) || 0) - matched) : 0;
    const pend = live ? Math.min(remain, Math.max(0, Number(pending[p.id]) || 0)) : 0;
    const eff = remain - pend;
    const row = by.get(String(b.c));
    const item = {id: p.id, title: p.title, code: String(b.c), name: b.n || (row && row.name) || b.c, amount: Math.round(Number(b.a) || 0), matched, remain, pending: pend, eff, date: b.d || p.due || '', state: !live ? (b.st === 'drop' ? 'drop' : 'done') : pend ? 'check' : p.done ? 'wait' : 'plan', pd: b.pd || '', known: !!row};
    items.push(item);
    if (!row) { if (live) warn.push({kind: 'nosubject', id: p.id, text: `“${p.title}”의 세목(${b.c})이 이 사업에 없습니다`}); continue; }
    row.planned += eff; row.pending += pend; if (live) row.open++;
    if (live && !p.done && item.date && item.date < t0 && !pend) warn.push({kind: 'late', id: p.id, text: `“${p.title}” 예정일(${tdMd(item.date)})이 지났는데 결의가 없습니다`});
    if (live && !p.done && item.date && item.date > close) warn.push({kind: 'afterclose', id: p.id, text: `“${p.title}” 예정일이 마감(${tdMd(close)}) 뒤입니다`});
  }
  const subjects = [...by.values()].map(r => {
    const forecast = r.executed + r.planned;
    const over = forecast - r.budget;
    if (over > 0 && r.planned > 0) warn.push({kind: 'over', code: r.code, text: `${r.name}: 예상 집행액이 예산을 ${tdWon(over)}원 초과합니다`});
    return {...r, forecast, rate: budgetRate(r.executed, r.budget), forecastRate: r.budget ? forecast / r.budget * 100 : 0, unplanned: Math.max(0, r.budget - forecast)};
  });
  const sum = k => subjects.reduce((s, r) => s + r[k], 0);
  const budget = sum('budget'), executed = sum('executed'), planned = sum('planned'), forecast = executed + planned;
  const goal = budget * (Number(target) || 100) / 100;
  return {
    budget, executed, planned, pending: sum('pending'), forecast, rate: budgetRate(executed, budget), forecastRate: budget ? forecast / budget * 100 : 0,
    target: Number(target) || 100, goal, gap: goal - forecast, close, subjects, items: items.sort((a, b) => String(a.date || '9999').localeCompare(String(b.date || '9999'))), warnings: warn,
  };
}
// 월별 누계: monthly[i] = i+1월 집행액. 예상선은 이번 달 결의 누계에서 출발해, 남은 계획을 예정월에 더한다.
// 이번 달까지(지난 예정 포함)의 계획은 다음 달 점에 반영한다(12월이면 12월 점).
export function bpProjection({monthly = [], items = [], budget = 0, target = 100, now = new Date()} = {}) {
  const t0 = tdToday(now), mNow = Number(t0.slice(5, 7)), y = t0.slice(0, 4);
  const plan = Array(12).fill(0);
  for (const it of items) {
    if (it.state === 'done' || it.state === 'drop' || !(it.eff > 0)) continue;
    let mo = it.date && it.date.slice(0, 4) === y ? Number(it.date.slice(5, 7)) : mNow;
    if (it.date && it.date.slice(0, 4) > y) continue;
    if (mo <= mNow) mo = Math.min(12, mNow + 1);
    plan[mo - 1] += it.eff;
  }
  const actual = [], projected = [];
  let a = 0, p = 0;
  for (let i = 0; i < 12; i++) {
    a += Number(monthly[i]) || 0;
    actual.push(i < mNow ? a : null);
    if (i === mNow - 1) p = a + (mNow === 12 ? plan[i] : 0); else if (i >= mNow) p += plan[i];
    projected.push(i >= mNow - 1 ? p : null);
  }
  const goalLine = budget * (Number(target) || 100) / 100;
  return {actual, projected, plan, goal: goalLine, budget, month: mNow};
}

// ---------- 확인(완료) 표시를 PC·모바일 사이에 맞추는 기록 (v1.74) ----------
// 그룹웨어 업무(메일·공지·근태 확인 등)의 '확인함' 표시는 예전에 그 PC 브라우저에만 남아 다른 PC에서 다시 떴다.
// 그룹웨어 개인 ToDo 하나(완료 상태, D-day 없음)의 정보 묶음 {dm: {업무 키: 표시 시각(초, 36진수)}}에 모아 둔다.
export const DM_TITLE = '[GW 비서] 확인 기록 - 지우지 마세요';
const DM_MEMO = 'GW 비서가 집·사무실·노트북에서 할 일의 확인(완료) 표시를 맞추는 데 씁니다. 지우면 확인 표시가 각 PC에만 남습니다.';
export const dmIsRecord = t => !!(t && !t.readonly && t.meta && t.meta.dm && typeof t.meta.dm === 'object' && !Array.isArray(t.meta.dm));
// v1.269 왼쪽 메뉴 즐겨찾기 기록(정보 묶음 fav). 내용이 망가져도 제목으로 알아보고 고쳐 쓴다(할 일 목록에 나타나거나 기록이 하나 더 생기지 않게).
export const FAV_SYNC_TITLE = '[GW 비서] 즐겨찾기 - 지우지 마세요';
export const favSyncIsRecord = t => !!(t && !t.readonly && ((t.meta && t.meta.fav && typeof t.meta.fav === 'object' && !Array.isArray(t.meta.fav)) || t.title === FAV_SYNC_TITLE));
// GW 비서가 다른 PC와 맞추려고 둔 기록 ToDo(확인 기록 dm, v1.95 정책 동향 설정 pol, v1.269 즐겨찾기 fav). 할 일 목록·알림·주간 실적에 넣지 않는다.
export const tdIsSystemRecord = t => dmIsRecord(t) || favSyncIsRecord(t) || !!(t && !t.readonly && t.meta && t.meta.pol && typeof t.meta.pol === 'object' && !Array.isArray(t.meta.pol));
/** 기록(여러 개면 합쳐서)에서 {업무 키: 표시 시각(ms)}. 같은 키는 더 늦은 시각. 모양이 틀린 칸은 버린다. */
export function dmRead(records = []) {
  const out = {};
  for (const r of Array.isArray(records) ? records : []) {
    if (!dmIsRecord(r)) continue;
    for (const [k, v] of Object.entries(r.meta.dm)) {
      const ms = parseInt(String(v), 36) * 1000;
      if (!k || k.length > 120 || !Number.isFinite(ms) || ms <= 0) continue;
      if (!(out[k] >= ms)) out[k] = ms;
    }
  }
  return out;
}
/** 저장할 내용 칸. 1,500자를 넘으면 오래된 표시부터 덜어 낸다. {text, kept, dropped} */
export function dmCompose(map = {}) {
  const ents = Object.entries(map || {}).filter(([k, ms]) => k && k.length <= 120 && Number.isFinite(ms) && ms > 0).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  const make = n => tdMetaCompose(DM_MEMO, {dm: Object.fromEntries(ents.slice(0, n).map(([k, ms]) => [k, Math.floor(ms / 1000).toString(36)]))});
  let lo = 0, hi = ents.length;
  if (make(hi).ok) return {text: make(hi).text, kept: hi, dropped: 0};
  while (lo < hi) { const mid = Math.ceil((lo + hi) / 2); if (make(mid).ok) lo = mid; else hi = mid - 1; }
  return {text: make(lo).text, kept: lo, dropped: ents.length - lo};
}

// ---------- 메모 속 그룹웨어 주소 → 바로 가기 ----------
// 메모에 붙여 둔 그룹웨어 주소(기안문 팝업 등)를 찾아 눌러 열 수 있는 목록으로 만든다.
// origin 과 같은 출처의 http(s) 주소만 돌려준다(다른 사이트 주소·javascript: 는 버린다). 같은 주소는 한 번만, 12개까지.
// label 은 버튼 이름, hint 는 주소 바로 앞 줄(예: '계획서: 예시부서-2012 (2026-11-16)')에서 뽑은 설명이다.
// web:true 를 주면 바깥 웹사이트 주소도 kind 'web' 으로 함께 돌려준다(이름은 어디로 가는지 보이게 사이트 주소 그대로). 여는 쪽은 그룹웨어 주소와 다른 처리기를 쓴다.
const TD_URL_RE = /https?:\/\/[^\s<>"'`「」『』]+/g;
const tdUrlTrim = s => s.replace(/[)\].,;:!?、。]+$/, '');
export function tdMemoLinks(memo = '', origin = '', {web = false} = {}) {
  let host = '';
  try { host = new URL(String(origin || '')).host; } catch { return []; }
  if (!host) return [];
  const lines = String(memo || '').replace(/\r\n/g, '\n').split('\n');
  const out = [], seen = new Set();
  let prev = '';
  for (const line of lines) {
    const found = [...line.matchAll(TD_URL_RE)];
    for (const m of found) {
      const raw = tdUrlTrim(m[0]);
      let u; try { u = new URL(raw); } catch { continue; }
      const other = u.host !== host; // 다른 사이트
      if (!/^https?:$/.test(u.protocol) || (other && !web) || u.username || u.password || seen.has(u.href)) continue;
      seen.add(u.href);
      const q = u.hash.includes('?') ? new URLSearchParams(u.hash.slice(u.hash.indexOf('?') + 1)) : new URLSearchParams();
      const doc = q.get('callComp') === 'UCAP001' || q.get('MicroModuleCode') === 'ea';
      const todo = q.get('MicroModuleCode') === 'kiss' || q.get('callComp') === 'UGAP012';
      const before = line.slice(0, m.index).replace(/^[\s■·▶•\-]+/, '').trim();
      const own = before || prev; if (!before) prev = ''; // 윗줄 설명은 바로 다음 주소 하나에만 붙인다
      const hint = own.replace(/^[\s■·▶•\-]+/, '').replace(/\s+/g, ' ').slice(0, 60);
      if (other) out.push({url: u.href, kind: 'web', label: u.host.replace(/^www\./, ''), hint});
      else out.push({url: u.href, kind: doc ? 'doc' : todo ? 'todo' : 'gw', label: doc ? '기안문 바로가기' : todo ? '할 일 바로가기' : '그룹웨어 화면 바로가기', hint});
      if (out.length >= 12) return out;
    }
    if (line.trim() && !found.length) prev = line.trim();
  }
  return out;
}
// 연결 제목 앞의 [계획서]·[결과보고] 같은 문서 종류. 그 밖의 대괄호([안내] 등)는 제목의 일부로 둔다.
const TD_LN_KINDS = '계획서|결과보고|변경 ?계획|품의서?|지출결의서?|기안문|공문|참고';
const TD_LN_KIND_RE = new RegExp('^\\[(' + TD_LN_KINDS + ')\\]\\s*');
/** 연결 항목을 화면에 나눠 쓸 이름: {kind, no, title}. 저장할 때 잘린 제목(24자)은 full(원래 제목)을 주면 되살리고, 없으면 끝에 … 을 붙인다. */
export function tdLinkInfo(l = {}, full = '') {
  const raw = String((l && l.ti) || '').trim(), m = raw.match(TD_LN_KIND_RE), no = String((l && l.no) || '').trim();
  let title = m ? raw.slice(m[0].length) : raw;
  const f = String(full || '').trim();
  if (f && f.startsWith(title)) title = f;
  else if (raw.length === 24) title += '…';
  return {kind: l && l.t === 'mail' ? '메일' : m ? m[1] : '문서', no, title: title === no ? '' : title};
}
/** 메모 속 기안문 주소 → 연결 항목. 앞 설명('계획서: 예시부서-2012 (2026-11-16)')에서 종류와 문서번호를 읽는다. 기안문이 아니면 null. */
export function tdMemoToLn(link) {
  if (!link || link.kind !== 'doc') return null;
  let id = ''; try { id = new URLSearchParams(link.url.slice(link.url.indexOf('?', link.url.indexOf('#')) + 1)).get('diKeyCode') || ''; } catch {}
  if (!/^\d+$/.test(id)) return null;
  const h = String(link.hint || ''), k = h.match(new RegExp('^(' + TD_LN_KINDS + ')\\s*[:：]\\s*'));
  const rest = k ? h.slice(k[0].length) : h, no = (rest.match(/[가-힣A-Za-z][가-힣A-Za-z0-9·]*-\d{1,6}(?!\d)/) || [''])[0];
  const title = (no ? rest.replace(no, '') : rest).replace(/\s+/g, ' ').trim().replace(/^\((.*)\)$/, '$1');
  return {t: 'doc', k: 'u:' + id, ti: ((k ? `[${k[1]}] ` : '') + title).trim() || no || '기안문', no: no || undefined, u: link.url};
}
/** 메모에서 그 주소만 뺀다. 주소만 있던 줄은 줄째 없애고, 다른 글이 있는 줄은 글을 남긴다. */
export function tdMemoDropUrl(memo = '', url = '') {
  return String(memo || '').replace(/\r\n/g, '\n').split('\n').map(line => {
    let hit = false;
    const next = line.replace(TD_URL_RE, m => { const raw = tdUrlTrim(m); let href = ''; try { href = new URL(raw).href; } catch {} if (href !== url) return m; hit = true; return m.slice(raw.length); });
    return !hit ? line : /[\p{L}\p{N}]/u.test(next) ? next.replace(/\(\s*\)/g, '').trimEnd() : null;
  }).filter(l => l !== null).join('\n');
}
/** 목록 줄에 보일 메모 한 줄: 주소를 뺀 첫 글줄. */
export function tdMemoLine(memo = '') {
  for (const line of String(memo || '').split(/\r?\n/)) { const s = line.replace(TD_URL_RE, m => m.slice(tdUrlTrim(m).length)).replace(/\(\s*\)/g, '').replace(/\s+/g, ' ').trim(); if (/[\p{L}\p{N}]/u.test(s)) return s.slice(0, 48); }
  return '';
}

// ---------- 결과보고 할 일 만들기: 계획서를 찾아 `보고서(사업명)` 할 일로 (v1.100) ----------
// 입력은 결재 화면에서 읽은 문서뿐이다. DOM·저장소를 쓰지 않는다.
const TD_RPT_PREFIX = '보고서(';
/** 계획서 제목 → 사업명: 끝의 '운영 계획'·'계획(안)'을 떼고, 참가 계획은 '참가'로 둔다. */
export function tdReportName(title = '') {
  return String(title || '').trim().replace(/\s+/g, ' ').replace(/(연간)\s*운영\s*계획(\(안\))?$/, '$1 운영')
    .replace(/\s+운영\s*계획(\(안\))?$/, '').replace(/\s*참가\s*계획(\(안\))?$/, ' 참가').replace(/\s*계획(\(안\))?$/, '').trim();
}
const tdRptNorm = s => String(s || '').replace(/[\s「」『』"'‘’“”()\[\]·.,:;~\-]/g, '').toLowerCase();
/** 계획서 본문의 일시·일정·기간 줄에서 가장 늦은 날짜(YYYY-MM-DD). 못 찾으면 ''. */
export function tdPlanEnd(body = '', fallbackIso = '') {
  const fb = tdIso(fallbackIso);
  for (const raw of String(body || '').split(/\r?\n/)) {
    const m = raw.match(/^\s*(?:[가-하]|\d{1,2})[.)]\s*(?:운영|참가|행사|교육|회의|추진)?\s*(?:일시|일정|기간|날짜)\s*[:：]\s*(.+)$/);
    if (!m) continue;
    const v = m[1], found = [];
    let y = Number((fb || '').slice(0, 4)) || 0, lastM = 0;
    for (const t of v.matchAll(/(?:(\d{4})\s*\.\s*)?(\d{1,2})\s*\.\s*(\d{1,2})\s*\./g)) {
      if (t[1]) y = Number(t[1]);
      const mo = Number(t[2]), d = Number(t[3]);
      if (!y || mo < 1 || mo > 12 || d < 1 || d > 31) continue;
      if (!t[1] && lastM && mo < lastM) y += 1;
      lastM = mo; found.push(`${y}-${tdPad(mo)}-${tdPad(d)}`);
    }
    const ok = found.filter(tdValidIso).sort();
    if (ok.length) return ok[ok.length - 1];
  }
  return '';
}
/** 결과보고 기한: 일정이 끝난 뒤 7일, 이미 지났으면 오늘. 일정을 모르면 오늘부터 7일 뒤. */
export function tdReportDue(end = '', today = '') {
  const t = tdIso(today), e = tdIso(end);
  if (!t) return '';
  const plus = iso => tdFromNum(tdDayNum(iso) + 7);
  if (!e) return plus(t);
  const due = plus(e);
  return due < t ? t : due;
}
// 문서번호는 해마다 1번부터 다시 시작한다. 연결에 문서 키가 있으면 키로만 견주고, 키가 없는 옛 연결만 번호로 본다.
const tdRptLn = todo => (todo && todo.meta && Array.isArray(todo.meta.ln)) ? todo.meta.ln.filter(Boolean) : [];
const tdLnDocId = l => (String(l.k || '').match(/^u:(\d+)$/) || String(l.u || '').match(/diKeyCode=(\d+)/) || [])[1] || '';
const tdRptHasLink = (todo, plan) => tdRptLn(todo).some(l => { const id = tdLnDocId(l); return id && plan.id ? id === String(plan.id) : !!plan.docNo && l.no === plan.docNo && !tdRptOlder(todo, plan); });
// 계획서를 쓰기 전에 이미 끝낸 할 일은 지난해 같은 이름·같은 번호의 일이다.
const tdRptOlder = (todo, plan) => !!(todo.done && todo.doneDate && tdIso(plan.date) && todo.doneDate < tdIso(plan.date));
// 다른 계획서에 분명히 연결된 할 일인지. 그 계획서가 1년이 지나 목록에서 빠졌어도 연결에 남은 이름표와 제목으로 안다(품의서·공문 같은 다른 문서 연결은 아니다).
const tdRptOtherPlan = (todo, plan, plans) => tdRptLn(todo).some(l => {
  const id = tdLnDocId(l); if (!id || id === String(plan.id)) return false;
  if (plans.some(q => String(q.id) === id)) return true;
  const ti = String(l.ti || '').trim(), kind = (ti.match(new RegExp('^\\[(' + TD_LN_KINDS + ')\\]')) || [])[1];
  if (kind) return /계획/.test(kind);
  if (!ti || ti === l.no || (/계획/.test(ti) && !/결과/.test(ti))) return true;
  const n = tdRptNorm(ti); return n.length >= 4 && tdRptNorm(plan.title).startsWith(n); // 연결 제목은 24자에서 잘려 '계획'이 안 보일 수 있다
});
// 이름만 같은 할 일: 계획서보다 먼저 끝냈거나 다른 계획서에 연결된 것은 이 계획서의 할 일이 아니다.
const tdRptSameName = (todo, plan, plans) => {
  const name = tdRptNorm(tdReportName(plan.title));
  return !!name && tdRptNorm(todo.title.slice(TD_RPT_PREFIX.length, -1)) === name && !tdRptOlder(todo, plan) && !tdRptOtherPlan(todo, plan, plans);
};
/**
 * 결과보고가 이 계획서의 것인지. 결과보고 찾기와 계획서 고르기가 함께 쓰는 한 가지 기준이다.
 *  by 'ref': 참조 문서번호가 같고, 참조에 날짜가 있으면 계획서와 같은 해(연말에 써서 새해에 시행한 60일 안은 인정)
 *  by 'name': 사업 이름이 같다고 이미 확인한 뒤, 제목에 적힌 연도가 서로 다르지 않은지
 * 참조에 날짜가 없으면 적힌 사업 연도로 견주고, 연도도 없으면 같은 번호의 다른 계획서(plans)가 없을 때만 맞다고 본다.
 * 어느 쪽이든 계획서보다 먼저 쓴 결과보고는 아니다.
 */
export function tdReportFits(plan = {}, report = {}, by = 'ref', plans = []) {
  const pd = tdIso(plan.date), rd = tdIso(report.date);
  if (pd && rd && rd < pd) return false;
  if (by === 'name') { const a = tdYearOf(plan.title), b = tdYearOf(report.title); return !a || !b || a === b; }
  return !!plan.docNo && (report.refs || []).some(x => {
    const m = String(x).match(/^(\S+?)\((?:\s*(\d{4})\s*[.\-]\s*(\d{1,2})\s*[.\-]\s*(\d{1,2}))?/);
    if (!m || m[1] !== plan.docNo) return false;
    const d = m[2] ? `${m[2]}-${tdPad(m[3])}-${tdPad(m[4])}` : '';
    if (!tdValidIso(d)) {
      const y = tdYearOf(String(x).slice(plan.docNo.length)), mine = [tdYearOf(plan.title), pd.slice(0, 4)].filter(Boolean);
      if (y && mine.length) return mine.includes(y);
      return !(plans || []).some(q => q && q.docNo === plan.docNo && String(q.id) !== String(plan.id) && !(rd && tdIso(q.date) > rd));
    }
    if (!pd || d.slice(0, 4) === pd.slice(0, 4)) return true;
    const gap = tdDayNum(d) - tdDayNum(pd);
    return gap >= 0 && gap <= 60;
  });
}
/** 계획서의 최종 결과보고(중간·상반기·하반기·분기 보고는 빼고). 없으면 undefined. */
export const tdFinalReport = (plan, reports = [], plans = []) => (reports || []).find(r => !TD_RPT_INTERIM.test(r.title || '') && tdReportFits(plan, r, 'ref', plans));
/** 보고서 할 일에서 바로 결과보고를 쓸 계획서 id. 끝내지 않았고, 이 PC에 있는 계획서 하나만 연결됐고, 아직 결과보고가 없을 때만. 아니면 ''. */
export function tdReportPlanId(todo, plans = []) {
  if (!todo || todo.done || todo.readonly || !String(todo.title || '').startsWith(TD_RPT_PREFIX)) return '';
  if (tdRptLn(todo).filter(l => /^\[계획서\]/.test(l.ti || '')).length > 1) return '';
  const mine = (plans || []).filter(p => p && p.id && tdRptHasLink(todo, p));
  return mine.length === 1 && !mine[0].reported ? String(mine[0].id) : '';
}
/**
 * 계획서 → 보고서 할 일 제안.
 *  plans: [{id, docNo, title, date, body?, similarReport}] (최근 1년 동안 기안한 일반기안문 계획서)
 *  reports: [{id, docNo, title, date, refs: ['전략경영실-1(2026. 1. 2., "제목")']}] 결과보고 문서(참조 번호 포함)
 *  known: 이 PC가 아는 모든 계획서(1년이 지난 것 포함). 번호나 연결이 다른 계획서의 것인지 가릴 때만 쓴다
 *  todos: 내 할 일(tdFromGw 결과). 반환 {create:[…], finish:[…], skipped:{existing, similar}}
 * 결과보고로 치는 것은 참조 번호가 계획서와 맞고 제목에 중간·상반기·하반기·분기가 없는 문서뿐이다(연중 계획의 중간보고로 끝낸 것으로 보지 않는다).
 * 한 할 일에 계획서가 여럿 연결돼 있으면 모두 결과보고가 올라갔을 때만 끝내자고 제안한다.
 * create 항목은 만들 할 일(title, start, due, memo, meta), finish 항목은 이미 있는 할 일을 끝내고 결과보고를 연결할 제안이다.
 */
const TD_RPT_INTERIM = /중간|상반기|하반기|분기|반기/;
// 만든 할 일 메모의 첫 줄(일정이 끝났는지 따라 바뀐다)
const tdRptHead = (end, today, docNo) => `▶ 결과보고 미작성 · ${end && end < tdIso(today) ? '일정 종료' : end ? `일정 ~${end.slice(5).replace('-', '/')}` : '일정 미확인'} · ${docNo || '문서번호 없음'}`;
export function tdReportSync({plans = [], known = plans, reports = [], todos = [], today = '', origin = ''} = {}) {
  const mine = (todos || []).filter(t => !t.parent && !t.readonly && String(t.title || '').startsWith(TD_RPT_PREFIX));
  const url = id => `${origin}/#/popup?MicroModuleCode=ea&diKeyCode=${encodeURIComponent(id)}&callComp=UCAP001`;
  const create = [], finish = [], refresh = [], skipped = {existing: 0, similar: 0}, byTodo = new Map();
  for (const p of plans || []) {
    const name = tdReportName(p.title), existing = mine.find(t => tdRptHasLink(t, p)) || mine.find(t => tdRptSameName(t, p, known));
    const rep = tdFinalReport(p, reports, known);
    if (existing) { skipped.existing++; const e = byTodo.get(existing.id) || {todo: existing, items: []}; e.items.push({p, rep}); byTodo.set(existing.id, e); continue; }
    if (rep) continue;
    if (p.similarReport) { skipped.similar++; continue; }
    const end = tdPlanEnd(p.body, p.date), due = tdReportDue(end, today), planDate = tdIso(p.date);
    const facts = String(p.body || '').split(/\r?\n/).map(l => l.match(/^\s*(?:[가-하]|\d{1,2})[.)]\s*(?:운영|참가|행사|교육|회의|추진)?\s*(?:일시|일정|기간|날짜)\s*[:：]\s*(.+)$/)).find(Boolean);
    const late = !!end && end < tdIso(today);
    const memo = [tdRptHead(end, today, p.docNo), '', `■ 사업명: ${String(p.title || '').trim()}`, `■ 계획서: ${p.docNo || '-'}${planDate ? ` (${planDate})` : ''}`, facts ? `■ 일정: ${facts[1].replace(/\s+/g, ' ').trim().slice(0, 80)}` : '', '', '※ GW 비서가 계획서를 찾아 만든 할 일입니다.'].filter((x, i, a) => x !== '' || (a[i - 1] !== '' && i)).join('\n');
    create.push({planId: p.id, planNo: p.docNo, planTitle: String(p.title || '').trim(), title: `${TD_RPT_PREFIX}${name || String(p.title || '').trim()})`.slice(0, 100), start: due, due, end, late, memo,
      meta: {ln: [{t: 'doc', k: 'u:' + p.id, ti: ('[계획서] ' + String(p.title || '').trim()).slice(0, 70), no: p.docNo || undefined, u: url(p.id)}]}});
  }
  for (const {todo, items} of byTodo.values()) {
    // 메모 갱신: GW 비서가 만든 메모(표식이 있는 것)만, 일정을 알 때 첫 줄이 달라졌으면 그 줄만 바꾼다
    const mm = String(todo.memo || '').split('\n'), p0 = items[0] && items[0].p, e0 = p0 && tdPlanEnd(p0.body, p0.date);
    if (!todo.done && items.length === 1 && !items[0].rep && e0 && /^▶ 결과보고 미작성 · /.test(mm[0]) && mm.some(l => l.startsWith('※ GW 비서가 계획서를')) && mm[0] !== tdRptHead(e0, today, p0.docNo))
      refresh.push({todoId: todo.id, title: todo.title, from: mm[0], to: tdRptHead(e0, today, p0.docNo), memo: [tdRptHead(e0, today, p0.docNo), ...mm.slice(1)].join('\n')});
    if (todo.done || !items.length || !items.every(x => x.rep)) continue;
    const rep = items.map(x => x.rep).sort((a, b) => (tdIso(b.date) < tdIso(a.date) ? -1 : 1))[0];
    finish.push({todoId: todo.id, title: todo.title, planId: items[0].p.id, planNo: items[0].p.docNo, report: {id: rep.id, docNo: rep.docNo, title: rep.title, date: tdIso(rep.date), url: url(rep.id)}});
  }
  create.sort((a, b) => (a.end || '9999') < (b.end || '9999') ? -1 : 1);
  return {create, finish, refresh, skipped};
}/** 끝낼 할 일에 결과보고 연결을 더한 새 meta(연결은 10개까지, 같은 문서는 한 번만). */
export function tdReportLink(meta = {}, report = {}) {
  const ln = (Array.isArray(meta.ln) ? meta.ln : []).filter(l => l && l.k !== 'u:' + report.id);
  ln.push({t: 'doc', k: 'u:' + report.id, ti: ('[결과보고] ' + String(report.title || '').trim()).slice(0, 70), no: report.docNo || undefined, u: report.url});
  return {...meta, ln: ln.slice(-TD_MAX_LN)};
}

// ---------- 통합검색: GW 비서 안의 자료(할 일)를 함께 찾기 ----------
// 그룹웨어 색인(결재문서·메일 등)에 없는 할 일(끝낸 일 포함)을 같은 검색어로 함께 보여 주기 위한 순수 판정. 띄어 쓴 낱말은 모두 들어 있어야 한다(AND).
export const lfTokens = q => String(q || '').toLowerCase().split(/\s+/).filter(Boolean);
const lfOne = v => String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
/** 본문에서 첫 낱말 주변 조각(앞뒤 span 글자)을 잘라 보인다. 없으면 빈 글자. */
export function lfSnippet(text, tokens, span = 28) {
  const s = lfOne(text), low = s.toLowerCase();
  let at = -1;
  for (const t of tokens) { const i = low.indexOf(t); if (i >= 0 && (at < 0 || i < at)) at = i; }
  if (at < 0) return '';
  const from = Math.max(0, at - span), to = Math.min(s.length, at + span + 12);
  return (from > 0 ? '…' : '') + s.slice(from, to) + (to < s.length ? '…' : '');
}
/**
 * 할 일(끝낸 일 전부 포함)에서 q 를 찾는다. todos 는 tdFromGw 모양. 일정은 그룹웨어 색인(검색 종류 '일정')이 더 넓게 찾으므로 여기서 다루지 않는다.
 * 돌려주는 값: {items, total}. items 는 limit 건까지, total 은 맞은 전체 건수.
 * 순서: 제목에 맞은 것 → 그 밖의 칸에 맞은 것, 같으면 안 끝낸 일 먼저(기한 가까운 순), 끝낸 일은 최근 순.
 */
export function localFind({todos = [], q = '', limit = 30} = {}) {
  const tk = lfTokens(q);
  if (!tk.length) return {items: [], total: 0};
  const cap = Math.max(1, Number(limit) || 30);
  const td = [];
  for (const t of Array.isArray(todos) ? todos : []) {
    if (!t || !t.id || !t.title) continue;
    const meta = t.meta && typeof t.meta === 'object' ? t.meta : {};
    const links = (Array.isArray(meta.ln) ? meta.ln : []).map(l => lfOne(l && (l.ti || l.t) || '') + ' ' + lfOne(l && l.no || ''));
    const fields = [
      ['제목', lfOne(t.title), 10], ['사업', lfOne(t.biz) + ' ' + lfOne(t.detail) + ' ' + lfOne(meta.b && (meta.b.n || meta.b.c) || ''), 4],
      ['사람', lfOne(t.creatorName) + ' ' + lfOne(t.ownerName) + ' ' + lfOne(t.projectName), 3],
      ['체크리스트', (t.checklist || []).map(c => lfOne(c && c.title)).join(' / '), 3], ['연결 문서', links.join(' / '), 3], ['메모', lfOne(t.memo), 1],
    ];
    let score = 0, ok = true;
    const where = new Set();
    for (const k of tk) {
      let best = 0, bestName = '';
      for (const [name, text, w] of fields) if (text && text.toLowerCase().includes(k) && w > best) { best = w; bestName = name; }
      if (!best) { ok = false; break; }
      score += best; where.add(bestName);
    }
    if (!ok) continue;
    const hitTitle = tk.every(k => lfOne(t.title).toLowerCase().includes(k));
    const nonTitle = fields.find(([n, text]) => n !== '제목' && text && tk.some(k => text.toLowerCase().includes(k)));
    td.push({
      kind: 'todo', id: String(t.id), title: lfOne(t.title), due: t.due || '', done: !!t.done, doneDate: t.doneDate || '', imp: t.imp || '0', rate: Number(t.rate) || 0,
      readonly: !!t.readonly, by: lfOne(t.creatorName), plan: !!(meta.b && meta.b.c), hit: hitTitle ? '제목' : [...where].filter(n => n !== '제목')[0] || '제목',
      snippet: hitTitle || !nonTitle ? '' : lfSnippet(nonTitle[1], tk), score: score + (hitTitle ? 20 : 0),
    });
  }
  td.sort((a, b) => b.score - a.score || Number(a.done) - Number(b.done)
    || (a.done ? String(b.doneDate || b.due).localeCompare(String(a.doneDate || a.due)) : String(a.due || '9999').localeCompare(String(b.due || '9999'))));
  return {items: td.slice(0, cap), total: td.length};
}
