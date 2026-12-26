// GW 비서 · 기안 준비 순수 함수: 기안 패턴 학습, 결과보고·운영계획 본문, 지급 문서, 기록물철 이름 맞추기. briefing.mjs에서 나눔(R1 6단계, 2026-12-05). 순수 함수: 네트워크·파일·DOM 없음.
// import 줄은 Node(시험·스크립트)용이다. 빌드는 이 줄을 지우고 briefing.mjs와 한 범위로 이어 붙인다.

// ---------------------------------------------------------------------------
// 기안 패턴: 사용자 본인의 결재문서에서 학습한 조직 서식 규칙 (순수 함수, 테스트 가능)
// ---------------------------------------------------------------------------
const PAT_GENERIC = new Set(['운영', '계획', '운영계획', '결과보고', '참가', '지급', '건의', '구입', '제출', '요청', '협조', '안내', '추진', '현황', '보고', '관련', '실시', '개최', '변경', '시행', '알림', '신청', '수립', '의견', '자료', '검토', '결과', '수행', '제작', '대관', '물품', '운영물품', '구입비', '연간', '상반기', '하반기', '중간보고', '참가비', '참가계획']);
export function patternTokens(title) {
  return String(title || '').replace(/[『』「」()（）\[\]“”"'·,.:~\-–/]/g, ' ').split(/\s+/)
    .filter(w => w.length >= 2 && !PAT_GENERIC.has(w) && !/^\d+(년|기|분기|차|회)?$/.test(w));
}
const PAT_DEFAULT = {open: '공개', urgent: '일반문서', sec: '일반문서', docKind: '내부결재', sender: ''};
export function buildPatternModel(docs = []) {
  const own = docs.filter(d => d && d.binder && !/^접수문서/.test(d.binder));
  const entries = own.map(d => ({...d, tokens: patternTokens(d.title)}));
  const freq = {};
  for (const e of entries) freq[e.binder] = (freq[e.binder] || 0) + 1;
  const top = Object.entries(freq).sort((a, b) => b[1] - a[1])[0];
  return {entries, defaultBinder: top ? top[0] : '', freq};
}
function metaOf(e) { return {binder: e.binder, open: e.open || PAT_DEFAULT.open, urgent: e.urgent || PAT_DEFAULT.urgent, sec: e.sec || PAT_DEFAULT.sec, docKind: e.docKind || PAT_DEFAULT.docKind, sender: e.sender || ''}; }
// 새 문서의 기본항목(기록물철·공개·긴급·보안·문서구분)을 과거 결재문서 패턴으로 예측한다.
// 1순위: 근거(계획서) 문서의 값을 그대로, 2순위: 같은 사업(제목 핵심어)의 과거 문서, 3순위: 유형별 기본값.
export function predictDraftMeta(model, {title = '', sourceDocNo = '', sourceTitle = ''} = {}) {
  const es = (model && model.entries) || [];
  if (sourceDocNo || sourceTitle) {
    const src = sourceDocNo ? es.find(e => e.docNo === sourceDocNo) : es.find(e => sourceTitle && e.title === sourceTitle);
    if (src) return {...metaOf(src), basis: `근거 문서(${src.docNo || src.title})의 기록물철·기본항목을 그대로 사용`, confidence: 'source'};
  }
  const tk = patternTokens(sourceTitle || title);
  let best = null;
  for (const e of es) {
    let s = 0;
    for (const t of tk) if (e.tokens.includes(t)) s += t.length >= 3 ? 2 : 1;
    if (s >= 2 && (!best || s > best.s)) best = {s, e};
  }
  if (best) return {...metaOf(best.e), basis: `제목이 비슷한 과거 문서 “${best.e.title}”와 같게 고름(맞는지 확인)`, confidence: 'similar'};
  const joined = `${title} ${sourceTitle}`;
  if (/참가\s*(계획|결과보고|비)|교육 참가|아카데미|연수/.test(joined)) {
    const ed = es.find(e => e.binder === '직원교육');
    if (ed) return {...PAT_DEFAULT, binder: '직원교육', basis: '교육 참가 문서는 직원교육 기록물철 사용', confidence: 'rule'};
  }
  return {...PAT_DEFAULT, binder: (model && model.defaultBinder) || '', basis: '가장 많이 쓴 기록물철(확인 필요)', confidence: 'default'};
}
// "예시부서-2010 (2026.10.23)" -> "예시부서-2010(2026. 10. 23.)"
export function formatRunRef(runday = '') {
  const m = String(runday).match(/^\s*(\S+?)\s*\((\d{4})\.(\d{1,2})\.(\d{1,2})\)/);
  return m ? `${m[1]}(${m[2]}. ${Number(m[3])}. ${Number(m[4])}.)` : String(runday || '').trim();
}
// 참조문서 칸에 표시되는 형식: 예시부서-2010(2026. 10. 23., "제목")
export function formatRefDoc(runday = '', title = '') {
  const r = formatRunRef(runday).replace(/\.\)$/, '.');
  return r ? `${r.replace(/\.$/, '')}., "${title}")`.replace(/\.\.,/, '.,') : '';
}
/** 지난 계획서 제목을 그해 것으로: 끝의 (변경)·(안)을 떼고 사업 연도만 바꾼다. '2026.'은 맨 앞에서 날짜가 아닐 때만 연도로 본다. */
export function planTitleForYear(title = '', year = 0) {
  const t = String(title || '').replace(/(?:\s*\((?:[^()]*변경[^()]*|안|수정안?)\))+\s*$/, '').trim();
  if (!/^20\d{2}$/.test(String(year))) return t;
  return /(?<!\d)20\d{2}\s*(?=년|학년도)/.test(t) ? t.replace(/(?<!\d)20\d{2}(?=\s*(?:년|학년도))/, String(year)) : t.replace(/^20\d{2}(?=\.(?!\s*\d))/, String(year));
}
export function planToResultTitle(planTitle = '') {
  const t = String(planTitle).trim();
  if (/참가\s*계획(\(변경\))?$/.test(t)) return t.replace(/\s*참가\s*계획(\(변경\))?$/, ' 참가 결과보고');
  if (/운영\s*계획(\(안\))?$/.test(t)) return t.replace(/\s*운영\s*계획(\(안\))?$/, ' 운영 결과보고');
  if (/계획(\(안\))?$/.test(t)) return t.replace(/\s*계획(\(안\))?$/, ' 결과보고');
  return `${t} 결과보고`;
}
// 굴림체 12pt 기준 줄 너비(pt): 한글·전각 12, 영문·숫자·공백·ASCII 기호 6
export function textWidthPt(s = '') {
  let w = 0;
  for (const ch of String(s)) w += /[\u1100-\u11FF\u3130-\u318F\uAC00-\uD7AF\u4E00-\u9FFF\u3000-\u303F\uFF00-\uFFEF\u2460-\u27BF\u00B7\u203B]/.test(ch) ? 12 : 6;
  return w;
}
/** 계획의 어림수("연 300명 내외", "총 22회 내외")를 실제 값을 적을 ○로 비운다. 결재된 결과보고의 실적에는 '내외'를 쓰지 않는다. */
export const planEstimateBlank = s => String(s ?? '').replace(/(?:약\s*)?\d[\d,]*(?:\s*[~∼-]\s*\d[\d,]*)?\s*(명|회|팀|개|시간)\s*내외/g, '○$1').replace(/약\s*(?=\d+\s*(?:개월|주|일|시간))/g, '');
/** 실제 값을 적어야 할 ○의 수: '○명'처럼 단위 앞이거나, 항목 값이 ○뿐인 칸. 소제목 앞의 ○는 세지 않는다. */
export const draftBlankCount = s => (String(s ?? '').match(/○(?=명|회|팀|개|시간|원)|(?<=[:：][ \t]*)○(?=[ \t]*(?:\r?\n|$))/g) || []).length;
// 항목 이름(가. 사 업 명: / 1. 주요내용:). 숫자가 든 앞부분은 이름이 아니다('2026. 10. 23. 14:00'의 쌍점에서 자르지 않는다).
export const PLAN_LABEL = /^((?:[가-힣A-Za-z][가-힣A-Za-z ·()\/,&-]{0,19})[:：])(.*)$/;
/**
 * 둘째 줄이 시작할 자리(pt). 실제 결재문서처럼 "  가. 기    간: "의 값 앞, "2. "의 글 앞에 맞춘다. 0이면 내어쓰기 없음.
 * 결재문서에서 잰 값: 2번 줄 18pt, 가·나·다 항목 96pt, 숫자 항목(  1. ) 90pt. 모두 앞부분 글자 폭과 같다(2026-12-25).
 */
export function draftIndentPt(line = '') {
  const s = String(line), m = s.match(/^\s*(?:[가-하]|\d{1,2})\.\s+(?:[가-힣A-Za-z][가-힣A-Za-z ·()]{0,15}[:：]\s*)?/) || s.match(/^\s*(?:\d{1,2}\)|[가-하]\)|[-○●◯□※•])\s*/) || s.match(/^붙임\s+(?:\d{1,2}\.\s+)?/);
  return m && m[0].length < s.length ? textWidthPt(m[0]) : 0;
}
// ---------- 줄바꿈과 자간 (v1.240) ----------
// 올린 기안문 86건(문단 686개)을 잰 값: 한 줄은 약 494pt. 문단 안 줄바꿈(Shift+Enter)은 예산과목의 세부)·편성목)·통계목)·부기) 앞과 ※ 앞에 두고,
// 조금 넘치는 줄은 자간을 -1~-7로 좁혀 한 줄에 맞춘다(494~520pt인 12줄 모두). 글자로만 읽으면 둘 다 사라져 "운영편성목)"처럼 붙는다.
// 본문 안에서는 줄바꿈을 \v로 들고, 화면 칸에는 "값이 시작하는 자리만큼 띄운 다음 줄"로 보인다.
export const DRAFT_LINE_PT = 494;
export const DRAFT_SQUEEZE = 7;
const brkKey = (s, end) => { const t = String(s).replace(/\s+/g, ''); return end ? t.slice(-8) : t.slice(0, 8); };
/** 화면 칸의 글 -> 문단들. 앞을 10칸 이상 띄운 줄은 윗줄에 이어진 줄(문단 안 줄바꿈)이다. */
export function draftParas(text) {
  const out = [];
  for (const l of String(text ?? '').split(/\r\n?|\n/)) {
    if (/^ {10,}\S/.test(l) && out.length && out[out.length - 1].trim()) out[out.length - 1] = out[out.length - 1].trimEnd() + ' \v' + l.trim(); else out.push(l);
  }
  return out;
}
/** 문단들 -> 화면 칸의 글. 붙임은 결재문서처럼 6칸 띄운 다음 줄로 나눈다. */
export const draftView = paras => paras.map(p => { const pad = ' '.repeat(/^붙임/.test(p) ? 6 : Math.max(10, Math.round(draftIndentPt(p) / 6))); return p.split('\v').map((s, i, a) => (i ? pad + s.trim() : i < a.length - 1 ? s.trimEnd() : s)).join('\n'); }).join('\n');
/** 줄을 나눌 자리를 정한다. brk: 지난 문서에서 직접 나눈 자리의 앞뒤 글자([앞 8자, 뒤 8자]). 이미 나눈 문단은 건드리지 않는다. */
export function draftBreaks(paras, brk = [], {budget: byItem = true, squeeze = true} = {}) {
  const rx = s => [...s].map(c => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s*');
  return paras.map(p => {
    if (!p.trim() || p.includes('\v')) return p;
    if (/^붙임\s+1\.\s/.test(p)) return p.replace(/(부\.)\s*(?=\d{1,2}\.\s)/g, '$1\v');
    let s = p;
    const budget = /예산\s*과목\s*[:：]/.test(p) && (p.match(/(?:정책|단위|세부|편성목?|통계목?|부기)\)/g) || []).length >= 3; // 예산과목은 규칙으로만 나눈다(여러 문서의 자리가 겹치면 잘게 쪼개진다)
    if (!budget) for (const [a, b] of brk) if (a && b && a.length > 3 && b.length > 2) s = s.replace(new RegExp(`(${rx(a)})\\s*(?=${rx(b)})`), '$1 \v');
    if (!/^\s*(?:[가-하]|\d{1,2})\.\s/.test(p)) return s;
    const ind = draftIndentPt(p), room = DRAFT_LINE_PT - ind;
    if (budget && !byItem) return p.replace(/([^\s(])(?=(?:단위|세부|편성목?|통계목?|부기)\))/g, '$1 '); // 자동 줄바꿈: 붙어 읽힌 과목만 띄운다
    if (budget) {
      if (textWidthPt(p) <= DRAFT_LINE_PT) return p;
      const tight = squeeze ? DRAFT_LINE_PT / (1 - DRAFT_SQUEEZE / 100) - ind : room; // 과목마다 한 줄일 때는 문단 전체의 자간을 좁혀 들어갈 만큼까지 한 줄로 본다(올린 문서와 같게)
      const tok = p.split(/(?=(?:정책|단위|세부|편성목?|통계목?|부기)\))/), head = tok.shift(), many = re => tok.filter(t => re.test(t)).length > 1;
      const each = many(/^편성/) ? /^편성/ : many(/^통계/) ? /^통계/ : null, rows = [head + tok.shift()]; // 과목이 여럿이면 하나에 한 줄. 줄을 맞추려고 띄운 빈칸은 그대로 둔다
      for (const t of tok) { const last = rows[rows.length - 1], next = last + (/\s$/.test(last) ? '' : ' ') + t; if ((each && each.test(t)) || textWidthPt(next.trimEnd()) > (rows.length > 1 ? (each ? tight : room) : DRAFT_LINE_PT)) rows.push(t); else rows[rows.length - 1] = next; }
      return rows.map((r, i, a) => (i < a.length - 1 ? r.trimEnd() : r)).join(' \v');
    }
    if (/[^\s([]※/.test(s) || s.includes('\v※') || (s === p && textWidthPt(p) > DRAFT_LINE_PT * (1 + DRAFT_SQUEEZE / 100))) s = s.replace(/([^\s([])\s*(?=※)/g, '$1 \v').replace(/\v\s*\v/g, '\v'); // 하나라도 새 줄이면 ※는 모두 새 줄
    return s;
  });
}
export const draftLayout = (text, brk = [], opt = {}) => draftView(draftBreaks(draftParas(text), brk, opt));
/** 한 줄에 맞추려면 자간을 몇 퍼센트 좁혀야 하는지. 좁혀도 안 들어가면 0(자연스럽게 다음 줄로). */
export function draftSqueeze(width, room) { if (width <= room) return 0; const n = Math.ceil((1 - room / width) * 100); return n <= DRAFT_SQUEEZE ? -n : 0; }
/** 문단 하나를 기안 창에 넣을 모양: 줄 조각과 자간, 둘째 줄 자리(첫 조각을 좁히면 그만큼 당긴다). */
export function draftFit(para) {
  const ind = draftIndentPt(para), segs = String(para).split('\v').map((s, i, a) => (i < a.length - 1 ? s.trimEnd() + ' ' : s));
  const list = segs.map((text, i) => { const w = textWidthPt(text.trimEnd()), room = DRAFT_LINE_PT - (i ? ind : 0); return {text, sp: draftSqueeze(w, room), near: w > room - 14 && w < room * 1.1}; });
  // 둘째 줄 이하가 그 줄만 좁혀서는 안 들어가고 문단 전체를 좁히면(앞자리도 당겨진다) 들어갈 때는 전체를 같은 자간으로 좁힌다.
  const long = Math.max(0, ...list.slice(1).filter(g => g.near && !g.sp).map(g => textWidthPt(g.text.trimEnd()))), all = long > DRAFT_LINE_PT - ind ? draftSqueeze(long + ind, DRAFT_LINE_PT) : 0;
  return {plain: segs.join(''), indent: ind, segs: list, all};
}
/** 한글 편집기의 HWPML에서 직접 나눈 줄을 찾는다. 글자로 읽은 본문(body)에 빈칸을 되돌리고, 나눈 자리의 앞뒤 글자를 함께 돌려준다. */
export function hwpmlBreaks(xml, body = '') {
  const un = s => s.replace(/&(lt|gt|quot|apos|amp);/g, (_, e) => ({lt: '<', gt: '>', quot: '"', apos: "'", amp: '&'})[e]), brk = [], bare = s => s.replace(/\s+/g, ''), split = new Map();
  for (const m of String(xml || '').matchAll(/<P\b[^>]*>([\s\S]*?)<\/P>/g)) {
    if (!/<LINEBREAK\s*\/>/.test(m[1])) continue;
    const t = [...m[1].matchAll(/<CHAR>([\s\S]*?)<\/CHAR>|<LINEBREAK\s*\/>/g)].map(c => (c[1] === undefined || /<LINEBREAK/.test(c[1]) ? un(String(c[1] || '').split(/\s*<LINEBREAK\s*\/>\s*/).join('\v').replace(/<[^>]*>/g, '')) || '\v' : un(c[1].replace(/<[^>]*>/g, ' ')))).join('');
    split.set(bare(t), t);
  }
  const lines = String(body).split(/\r?\n/).map(l => {
    const t = split.get(bare(l)); if (!t) return l;
    const seg = t.split('\v').filter(x => x.trim()); for (let i = 1; i < seg.length; i++) brk.push([brkKey(seg[i - 1], true), brkKey(seg[i], false)]);
    return seg.map((x, i) => (i ? x.trim() : x.trimEnd())).join(' ');
  });
  return {body: lines.join('\r\n'), brk};
}
// 계획서 본문 -> 결과보고 본문. 실제 결재 문서쌍(계획서/결과보고)에서 추출한 변환 규칙:
//  1) "1. <계획서 시행번호(시행일)>호와 관련입니다."  2) "2. <사업명> <운영|참가> 결과를 다음과 같이 보고합니다."
//  3) 계획서의 항목(사 업 명, 운영일정, ...)을 라벨 그대로 가나다 순으로 복사(참가인원의 ※ 비고는 삭제)
//  4) 빈 줄 + "붙임  결과보고서 1부.  끝."  5) 내어쓰기·왼쪽 정렬·낱말 단위 줄 나눔은 기안 창에 넣을 때 줄마다 계산한다(draftIndentPt, putBody)
// 새 운영/참가 계획서의 뼈대: 같은 유형(운영 vs 참가)의 과거 계획서를 우선 참고하고, keepContent=true면 기존 본문 내용을 살린다.
// 직접 고른 계획서(sourceDoc)가 있을 때만 값을 이어받는다. 고르지 않았으면 같은 종류의 최근 계획서에서 항목 이름만 쓴다(다른 사업의 일시·예산이 들어가지 않게).
// 사업명 칸은 늘 새 제목의 이름으로 적는다. stale: 이어받아 고쳐야 할 지난 값 [{label, text}], namesOnly: 항목 이름만 썼는지. named: 제목을 실제로 적었는지.
export function buildPlanSkeleton(model, {title = '', sourceDoc = null, keepContent = false, named = true, dept = ''} = {}) {
  const refBlank = `1. ${dept || '[부서명]'}-    (    .  .  .)호와 관련입니다.`; // 로그인한 사람의 부서
  const kind = /참가\s*계획/.test(title) ? '참가' : '운영';
  const isJoinPlan = t => /참가\s*계획|교육\s*참가/.test(String(t || ''));
  const tk = patternTokens(title);
  let best = null;
  const own = !!(sourceDoc && sourceDoc.body), inherit = own && keepContent;
  if (own) {
    best = {s: 999, e: {...sourceDoc, tokens: sourceDoc.tokens || patternTokens(sourceDoc.title || '')}};
  } else {
    const allPlans = ((model && model.entries) || []).filter(e => e.body && /계획(\(안\)|\(변경\))?$/.test(String(e.title).trim()) && /^일반기안문/.test(e.form || '일반기안문'));
    const sameKind = allPlans.filter(e => (kind === '참가' ? isJoinPlan(e.title) : !isJoinPlan(e.title)));
    const es = sameKind.length ? sameKind : (kind === '참가' ? allPlans : []);
    for (const e of es) { let s = 0; for (const t of tk) if (e.tokens.includes(t)) s += t.length >= 3 ? 2 : 1; if (!best || s > best.s || (s === best.s && String(e.date || '') > String(best.e.date || ''))) best = {s, e}; }
  }
  // 끝의 '운영계획'·'참가계획'과 그 뒤 괄호((안)·(변경)·(2차) 등)를 떼어 사업명으로 쓴다.
  const name = String(title).replace(/\s*(운영|참가)\s*계획\s*(\([^)]*\))?\s*$/, '').trim();
  const objJosa = (() => { const k = [...name].reverse().find(ch => /[가-힣]/.test(ch)); return k && (k.charCodeAt(0) - 0xAC00) % 28 === 0 ? '를' : '을'; })();
  const intro = kind === '참가' ? `2. ${name}에 참가하고자 합니다.` : `2. ${name}${objJosa} 다음과 같이 운영하고자 합니다.`;
  if (!best) {
    if (!keepContent) return null;
    const defItems = kind === '참가'
      ? ['  가. 교 육 명: ', '  나. 교육일시: ', '  다. 교육장소: ', '  라. 참 가 자: ', '  마. 소요예산: ']
      : ['  가. 사 업 명: ' + (named ? name : ''), '  나. 운영일시: ', '  다. 운영장소: ', '  라. 참여대상: ', '  마. 주요내용: ', '  바. 소요예산: '];
    const out = [refBlank, intro, ...defItems, '', `붙임  ${kind === '참가' ? '안내문' : '운영계획서'} 1부.  끝.`];
    return {lines: out, text: out.join('\r\n'), basis: '기본 운영계획 서식', refCopied: false, stale: [], namesOnly: false};
  }
  const lines = String(best.e.body).split(/\r?\n/);
  const start = lines.findIndex(l => /^ {2}(?:[가-하]|\d{1,2})\.\s+\S/.test(l));
  if (start < 0) return null;
  // 관련 문서번호 없이 목적 문장으로 시작하고 1·2·3으로 적은 계획서(참가계획 대부분)는 그 모양을 따른다.
  const lead = lines.slice(0, start).map(l => l.trim()).filter(Boolean), bare = (kind === '참가' || !!sourceDoc) && lead.length === 1 && !/^\d{1,2}\.\s/.test(lead[0]);
  const mark = i => (bare ? String(i + 1) : ordKo(i));
  // 관련 문서번호는 직접 고른 참고 계획서에서만 이어받는다(제목이 비슷하다고 남의 사업 번호를 적지 않는다)
  const refLine = own ? (lines.find(l => /^1\.\s/.test(l)) || '').trim() : '';
  const items = [];
  let n = 0;
  const attachLines = [], stale = [], squash = s => String(s).replace(/[\s『』「」"“”‘’'()]/g, '');
  for (let i = start; i < lines.length; i++) {
    const line = lines[i].replace(/\s+$/, '');
    if (/^\s*붙임/.test(line)) {
      if (!own) break; // 다른 문서의 붙임 이름은 가져오지 않는다
      attachLines.push(line.trim().replace(/^붙임\s+/, '붙임  '));
      for (let j = i + 1; j < lines.length; j++) {
        const sub = lines[j].replace(/\s+$/, '');
        if (!sub.trim()) continue;
        attachLines.push('      ' + sub.trim());
      }
      break;
    }
    const it = line.match(/^ {2}(?:[가-하]|\d{1,2})\.\s+(.*)$/), m = it && it[1].match(PLAN_LABEL);
    if (m) {
      const lbl = m[1].trim(), key = lbl.replace(/[\s:：]/g, '');
      if (kind === '운영' && /^참\s*가\s*비\s*[:：]$/.test(lbl)) continue;
      const isName = /^(?:사업|행사|교육|과정|프로그램)명$/.test(key), old = inherit ? m[2].trim() : '';
      const val = !isName || !keepContent || !named || !name ? old : squash(old).includes(squash(name)) ? old : name;
      if (old && val === old && !isName) stale.push({label: key, text: lbl + ' ' + old});
      items.push(`  ${mark(n++)}. ${lbl} ${val}`);
    } else if (it) {
      if (inherit) { items.push(`  ${mark(n++)}. ${it[1].trim()}`); stale.push({label: it[1].trim().slice(0, 12), text: it[1].trim()}); }
    } else if (inherit && line.trim()) {
      const tr = line.trim();
      items.push(/^([-·○●※•]|\d+\))/.test(tr) ? `    ${tr}` : `    ${tr}`);
    }
  }
  const tail = attachLines.length ? attachLines : [`붙임  ${kind === '참가' ? '안내문' : '운영계획서'} 1부.  끝.`];
  const bareIntro = inherit ? lead[0] : kind === '참가' ? '[참가 목적]을 위해 다음과 같이 교육에 참가하고자 합니다.' : intro.slice(3);
  const out = [...(bare ? [bareIntro] : [refLine || refBlank, intro]), ...items, '', ...tail];
  if (bare && inherit) stale.unshift({label: '첫 문장', text: lead[0]});
  if (!bare && refLine) stale.unshift({label: '관련 문서번호', text: refLine});
  return {lines: out, text: out.join('\r\n'), basis: best.e.title, refCopied: !bare && !!refLine, stale, namesOnly: !own};
}

// 지시문에서 계획서 칸에 넣을 값(일시·장소·대상·인원·참가비·예산)을 읽는다. 확실한 표현만 읽고, 모르면 비워 둔다.
// 예) "12월 10일 오후 2시~4시 청소년센터 강당에서 『OO캠프』 운영계획 기안해 줘. 대상 중학생 30명, 참가비 무료"
export function planValuesFromText(text) {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  const out = {};
  if (!t) return out;
  // 값 뒤에 붙은 지시 동사만 떼어 낸다. 낱말 첫머리(해운대, 해양)는 건드리지 않도록 앞에 띄어쓰기가 있는 동사꼴만 본다.
  const cut = v => String(v || '').replace(/\s+(?:(?:운영|진행|개최|실시)(?:하|해|합|할|예정|함)|기안|작성|만들|써\s*줘|써\s*주세요|해\s*줘|해\s*주세요|부탁).*$/, '').replace(/으로$/, '').replace(/[\s,，.。]+$/, '').trim();
  const nm = t.match(/[『「“"]([^』」”"]{2,40})[』」”"]/);
  if (nm) out.name = nm[1].trim();
  // 날짜: 앞뒤가 숫자가 아니어야 한다(전화번호·3-5학년 제외). '-'는 연도가 있을 때만 날짜 구분으로 본다.
  const DATE = String.raw`(?<![\d.\-/])(?:\d{4}\s*(?:년|[.\-/])\s*\d{1,2}\s*(?:월|[.\-/])|\d{1,2}\s*(?:월|[./]))\s*\d{1,2}(?!\d|\s*(?:차|시간|배|%))\s*일?(?:\s*\([월화수목금토일]\))?`;
  const TIME = String.raw`(?:(?:오전|오후)\s*)?\d{1,2}(?::\d{2}|\s*시(?:\s*(?:\d{1,2}\s*분|반))?)`;
  const RANGE = String.raw`(?:\s*(?:~|-|부터)\s*(?:${DATE}\s*)?(?:${TIME})?(?:\s*까지)?)?`;
  const labeled = t.match(/(?:운영|교육|행사)?일시\s*(?:는|은|:|：)\s*([^,，\n]+)/);
  const dm = labeled ? null : t.match(new RegExp(`${DATE}(?:\\s*${TIME})?${RANGE}`));
  if (labeled) out.when = cut(labeled[1]);
  else if (dm && (() => { const n = dm[0].replace(/^\d{4}\s*(?:년|[.\-/])\s*/, '').match(/(\d{1,2})\s*(?:월|[.\-/])\s*(\d{1,2})(?!\d)/); return n && +n[1] >= 1 && +n[1] <= 12 && +n[2] >= 1 && +n[2] <= 31; })()) out.when = dm[0].replace(/\s*(?:부터)\s*/, '~').replace(/\s*까지$/, '').replace(/\s*~\s*/g, '~').trim();
  const pl = t.match(/(?:운영|교육|행사)?장소\s*(?:(?:는|은|:|：)\s*|\s+(?![을를이가도는은]))([^,，.。\n]+)/);
  if (pl) { const v = cut(pl[1]); if (v && !/(?:해|하|해서|줘|주세요|할|함)(?:\s|$)/.test(v)) out.place = v; } // '장소 섭외해 줘'는 장소 값이 아니다
  else {
    for (const seg of t.split(/[,，.。]/)) {
      const m = seg.match(/^(.*?)에서(?:\s|$)/);
      if (!m) continue;
      let v = m[1].replace(new RegExp(`^.*(?:${DATE}|${TIME})${RANGE}\\s*`), '').replace(/^.*[』」”"]\s*/, '').trim();
      v = v.split(' ').slice(-3).join(' ');
      if (v && v.length <= 30 && !/계획|기안/.test(v)) { out.place = v; break; }
    }
  }
  const tg = t.match(/(?:참여대상|참가대상|대상|참가자)\s*(?:는|은|:|：)?\s*([^,，.。\n]+)/);
  if (tg) { const v = cut(tg[1]).replace(/\s*\d+\s*명.*$/, '').trim(); if (v) out.target = v; }
  // 인원: 대상·인원 말 뒤의 'N명'을 먼저 보고, 없으면 'N명의'(예: 2명의 강사)가 아닌 첫 'N명'
  const pp = t.match(/(?:인원|정원|대상|참가자|참여자)[^,，.。]*?(\d{1,4})\s*명(?!\s*의)/) || t.match(/(?<![\d,])(\d{1,4})\s*명(?!\s*의)/);
  if (pp) out.people = `${pp[1]}명`;
  const fee = t.match(/참가비\s*(?:는|은|:|：)?\s*(무료|없음|없이|[\d,]+\s*(?:만\s*)?원)/);
  if (fee) out.fee = /없/.test(fee[1]) ? '없음' : fee[1].replace(/\s+/g, '');
  const bg = t.match(/(?:소요\s*예산|예산)\s*(?:는|은|:|：)?\s*([\d,]+\s*(?:만\s*)?원)/);
  if (bg) out.budget = bg[1].replace(/\s+/g, '');
  return out;
}
const PLAN_VALUE_LABEL = {when: '일시', place: '장소', target: '대상', people: '인원', fee: '참가비', budget: '소요예산'};
// 계획서 뼈대(buildPlanSkeleton 결과)의 '  가. 운영일시: ' 같은 칸에 값을 넣는다. 지난 문서에서 이어받은 값이 있으면 지시 값으로 바꾸고 알린다.
// 넣을 칸이 없는 참가비는 대상·인원 칸 뒤에 새 칸으로 넣고 항목 부호(가나다)를 다시 매긴다. 나머지 넣지 못한 값은 notes로 돌려준다.
export function applyPlanValues(sk, values = {}) {
  if (!sk || !Array.isArray(sk.lines)) return sk;
  const ITEM = /^ {2}([가-힣]|\d{1,2})\.\s+([^:：]+[:：])(.*)$/;
  const RX = {when: /일\s*시|기\s*간|일\s*정/, place: /장\s*소/, target: /대\s*상|참\s*가\s*자|참\s*여\s*자/, people: /인\s*원/, fee: /참\s*가\s*비/, budget: /예\s*산|소\s*요/};
  const kindOf = l => { const m = l.match(ITEM); if (!m) return ''; const lb = m[2]; return RX.fee.test(lb) ? 'fee' : RX.people.test(lb) ? 'people' : Object.keys(RX).find(k => RX[k].test(lb)) || ''; };
  const lines = [...sk.lines], filled = [], replaced = [], notes = [];
  const put = (i, v) => { const m = lines[i].match(ITEM); lines[i] = `  ${m[1]}. ${m[2].trim()} ${v}`; return m[3].trim(); };
  for (const k of Object.keys(PLAN_VALUE_LABEL)) {
    let v = values[k]; if (!v) continue;
    let i = lines.findIndex(l => kindOf(l) === k);
    if (k === 'people' && i < 0) { i = lines.findIndex(l => kindOf(l) === 'target'); if (i >= 0) { const old = lines[i].match(ITEM)[3].trim(); v = old ? `${old} ${v}` : v; } }
    if (k === 'fee' && i < 0) {
      const at = lines.map((l, n) => (/target|people/.test(kindOf(l)) ? n + 1 : 0)).reduce((a, b) => Math.max(a, b), 0) || lines.findIndex(l => kindOf(l) === 'budget');
      if (at > 0) { lines.splice(at, 0, `  가. 참 가 비: ${v}`); const num = lines.some(l => /^ {2}\d{1,2}\./.test(l)); let n = 0; for (let j = 0; j < lines.length; j++) { const m = lines[j].match(ITEM); if (m) lines[j] = `  ${num ? ++n : ordKo(n++)}. ${m[2].trim()}${m[3]}`; } filled.push('참가비'); continue; }
    }
    if (i < 0) { notes.push(`${PLAN_VALUE_LABEL[k]} ${v}은(는) 넣을 칸이 없어 넣지 않았습니다.`); continue; }
    (put(i, v) && k !== 'people' ? replaced : filled).push(PLAN_VALUE_LABEL[k]);
  }
  if (replaced.length) notes.push(`지난 계획서의 ${replaced.join('·')} 값을 지시한 값으로 바꿨습니다.`);
  return {...sk, lines, text: lines.join('\r\n'), filled, replaced, notes: [...(sk.notes || []), ...notes]};
}

// 기안 창에 이미 글이 있을 때 자동 기입 전에 물어야 하는지 정한다.
// base: 비서가 기안 창을 새로 열었을 때 양식이 처음 가진 제목·본문. 그대로이면(양식의 예시 글) 묻지 않는다.
// filled: 이 창에 비서가 이미 채운 적이 있으면 그 시각. 저장하지 않은 초안일 수 있으므로 늘 묻는다.
export function draftOverwriteCheck({curTitle = '', curBody = '', newTitle = '', newBody = '', filled = false, base = null} = {}) {
  const norm = v => String(v || '').replace(/\r\n?/g, '\n').trim();
  const ct = norm(curTitle), cb = norm(curBody), nb = norm(newBody);
  const differs = (ct && ct !== norm(newTitle)) || (cb && cb !== nb);
  const any = !!(ct || cb);
  if (filled) return {ask: any, reason: any ? 'filled' : ''};
  if (!differs) return {ask: false, reason: ''};
  if (base && norm(base.title) === ct && norm(base.body) === cb) return {ask: false, reason: 'template'};
  return {ask: true, reason: 'typed'};
}
// 덮어쓰기 확인창의 제목과 설명. 지금 창에 무엇이 있고, 바꾸면 무엇이 사라지는지 적는다(그룹웨어 글자는 화면에서 이스케이프).
export function draftOverwriteMessage({curTitle = '', curBody = '', newTitle = '', reason = 'typed'} = {}) {
  const lines = String(curBody || '').replace(/\r\n?/g, '\n').split('\n').map(l => l.trim()).filter(Boolean);
  const clip = (v, n) => { const a = [...String(v || '')]; return a.length > n ? a.slice(0, n).join('') + '…' : a.join(''); };
  const who = reason === 'filled' ? '비서가 앞서 채운 초안이 저장되지 않은 채 기안 창에 남아 있습니다.' : '기안 창에 이미 입력된 내용이 있습니다.';
  const msg = [
    who,
    `지금 제목: ${clip(String(curTitle || '').trim(), 60) || '(비어 있음)'}`,
    `지금 본문: ${lines.length ? `${lines.length}줄 · 첫 줄 "${clip(lines[0], 40)}"` : '(비어 있음)'}`,
    `넣을 제목: ${clip(String(newTitle || '').trim(), 60) || '(바꾸지 않음)'}`,
    '',
    '바꾸면 지금 내용은 사라집니다. 남겨야 하면 [취소]를 누르고 그룹웨어에서 먼저 임시저장하세요. 비서는 저장하지 않습니다.',
  ].join('\n');
  return {title: '기안 창의 내용을 바꿀까요?', message: msg, okLabel: '바꿔 넣기'};
}
export const DRAFT_OVERWRITE_CANCELLED = '덮어쓰지 않았습니다. 기안 창의 지금 내용은 그대로 두었습니다. 저장하거나 닫은 뒤 다시 실행하세요.';
export const DRAFT_OVERWRITE_CHANGED = '확인하는 동안 기안 창의 내용이 바뀌어 덮어쓰지 않았습니다. 지금 내용은 그대로 두었습니다. 다시 실행하세요.';

// ---------------------------------------------------------------------------
// 지급 문서 패턴: 계획서 -> 지급 건의(일반기안문) -> 지출결의서(기안포함)  /  계획서 -> 물품매입품의서 -> 지출결의서(기안미포함)
// ---------------------------------------------------------------------------
// 금액 -> "금200,000원(금이십만원)". 실제 문서처럼 십·백·천 앞의 '일'을 생략하지 않는다(일십오만, 일백삼십만).
// 항목 부호: 가나다...하, 거너더...허, 고노도...호 (14개를 넘겨도 undefined가 나오지 않게)
const ORD_KO = '가나다라마바사아자차카타파하거너더러머버서어저처커터퍼허고노도로모보소오조초코토포호';
export const ordKo = n => ORD_KO[n] || String(n + 1);
export function moneyKo(n) {
  const v = Math.round(Number(n));
  if (!Number.isFinite(v) || v <= 0) return '';
  const dig = '영일이삼사오육칠팔구', small = ['', '십', '백', '천'], big = ['', '만', '억', '조'];
  const groups = [];
  for (let x = v; x > 0; x = Math.floor(x / 10000)) groups.push(x % 10000);
  let out = '';
  groups.forEach((g, gi) => {
    if (!g) return;
    let s = '';
    String(g).padStart(4, '0').split('').forEach((c, i) => { const d = Number(c); if (d) s += dig[d] + small[3 - i]; });
    out = s + big[gi] + out;
  });
  return `금${v.toLocaleString('en-US')}원(금${out}원)`;
}
// ---------- 완성한 결과보고서(HWPX)에서 기안 값 읽기 (v1.236) ----------
/** HWPX 구역 XML을 줄로 편다: 문단은 {text, cell}, 표의 줄은 {row: [칸 글자]}. 계산식·필드의 숨은 값은 뺀다. */
export function hwpxLines(xml) {
  const out = [], bufs = [], rows = []; let inT = 0, hide = 0, cells = 0;
  const say = s => { if (bufs.length) bufs[bufs.length - 1] += s; };
  for (const m of String(xml || '').matchAll(/<(\/?)(?:\w+:)?(p|t|tr|tc|lineBreak|tab|nbSpace|fwSpace|parameters)(?=[\s/>])[^>]*?(\/?)>|<[^>]*>|([^<]+)/g)) {
    const [, end, tag, self, text] = m;
    if (text !== undefined) { if (inT && !hide) say(text.replace(/&(lt|gt|quot|apos|amp|#\d+|#x[\da-f]+);/gi, (_, e) => ({lt: '<', gt: '>', quot: '"', apos: "'", amp: '&'})[e.toLowerCase()] ?? String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1)))); continue; }
    if (!tag) continue;
    if (tag === 'parameters') hide = Math.max(0, hide + (self ? 0 : end ? -1 : 1));
    else if (tag === 't') inT = Math.max(0, inT + (self ? 0 : end ? -1 : 1));
    else if (/^(?:lineBreak|tab|nbSpace|fwSpace)$/.test(tag)) say(' ');
    else if (self) continue;
    else if (tag === 'p') {
      if (!end) { bufs.push(''); continue; }
      const s = (bufs.pop() || '').replace(/\s+/g, ' ').trim(); if (!s) continue;
      out.push({text: s, cell: cells > 0}); const r = rows[rows.length - 1]; if (r && r.length) r[r.length - 1] += (r[r.length - 1] ? ' ' : '') + s;
    } else if (tag === 'tr') { if (!end) rows.push([]); else { const r = rows.pop(); if (r && r.some(Boolean)) out.push({row: r}); } }
    else if (tag === 'tc') { if (!end) { cells++; rows[rows.length - 1]?.push(''); } else cells = Math.max(0, cells - 1); }
  }
  return out;
}
/** 항목 이름을 견줄 이름으로: '운 영 일 정'·'기    간' → 일시, '참가인원' → 인원. */
export const reportKey = l => { const s = String(l || '').replace(/[\s·]/g, ''), b = s.replace(/^(?:운영|참가|행사|교육|회의|추진|활동)(?=(?:일정|일시|기간|장소|대상|인원|예산)$)/, ''); return /^(?:일정|기간|일시)$/.test(b) ? '일시' : /^(?:소요예산|예산|사업비)$/.test(b) ? '예산' : b === '내용' ? '주요내용' : b; };
/** 결과보고서의 '사업 개요' 항목과 예산표 합계. 개요를 찾지 못하면 items가 비어 있다. */
export function reportOverview(lines) {
  const list = Array.isArray(lines) ? lines : [], totals = [], names = /^(?:사업명|행사명|교육명|조사명|도구명|일시|장소|대상|인원|주요내용|예산|예산과목|공동운영|참가자|참가비|주최|주관|조사기간|조사대상|조사방법)$/; let best = [];
  for (const l of list) if (l.row && /^(?:합|총)?\s*계$/.test((l.row.find(Boolean) || '').trim())) for (const c of l.row) for (const n of c.match(/\d[\d,]{3,}/g) || []) totals.push(Number(n.replace(/,/g, '')));
  list.forEach((l, i) => {
    if (best.length >= 3 || !l.text || !/^(?:\d+\s*\.?\s*)?(?:사\s*업|운\s*영|행\s*사|교\s*육|조\s*사)?\s*개\s*요$/.test(l.text)) return;
    const items = [];
    for (const x of list.slice(i + 1, i + 60)) {
      if (x.row) { if (!items.length || items.table) for (let k = 0; k + 1 < x.row.length; k++) if (names.test(reportKey(x.row[k])) && x.row[k + 1]) { items.push({label: x.row[k], value: x.row[k + 1]}); items.table = true; k++; } continue; }
      if (x.cell) { if (items.length && !items.table) break; continue; }
      const s = x.text.replace(/^[◯○●◦□ㅇ▪■·•\-\s]+/, ''), m = s.match(/^([가-힣A-Za-z/ ·]{1,14}?)\s*[:：]\s*(.+)$/);
      if (items.table) break;
      if (m) items.push({label: m[1].trim(), value: m[2].trim()}); else if (items.length && !/^※/.test(s)) items[items.length - 1].value = (items[items.length - 1].value + ' ' + s).slice(0, 400);
    }
    if (items.length > best.length) best = items.map(o => ({label: o.label, value: o.value}));
  });
  return {items: best, totals: [...new Set(totals)]};
}
/** 보고서가 이 계획의 것인지: 계획 제목의 낱말(흔한 말 제외) 절반 이상이 개요 앞 제목·목적에 있어야 한다. */
export function reportMatchesPlan(planTitle, lines) {
  const list = lines || [], to = list.findIndex(l => l.text && /개\s*요$/.test(l.text)), head = list.slice(0, to > 0 ? to : 80).map(l => l.text || '').join(' ').replace(/\s/g, ''), tk = patternTokens(planTitle).filter(w => !/^(?:사업|행사|교육|활동|프로젝트|워크숍)$/.test(w));
  return !tk.length || tk.filter(t => head.includes(t)).length * 2 >= tk.length;
}
/**
 * 계획서 항목에 보고서 값을 옮긴 본문. 결재된 기안문의 습관대로 인원·예산은 보고서 값, 일시·장소·대상·주요내용은 계획서 문구를 두되 어림수가 있으면 보고서 값을 쓴다.
 * 계획서에 없던 예산과목·공동운영은 보고서에 있으면 끝에 더한다.
 */
export function applyReport(planBody, items) {
  const by = new Map(); for (const x of items || []) if (!by.has(reportKey(x.label))) by.set(reportKey(x.label), x.value);
  const used = new Set(), src = String(planBody || '').split(/\r\n?|\n/), out = []; let last = -1;
  for (const line of src) {
    const m = line.match(/^(\s*(?:[가-하]|\d{1,2})\.\s+)([^:：]{1,16})([:：]\s*)(.*)$/); if (!m || /^\d/.test(line)) { out.push(line); continue; }
    const k = reportKey(m[2]), v = by.get(k); used.add(k); last = out.length;
    const take = v && (/^(?:인원|예산|참가자|조사기간|조사대상)$/.test(k) || planEstimateBlank(m[4]) !== m[4]);
    out.push(take ? m[1] + m[2] + m[3] + (k === '인원' ? v.replace(/\s*\(?※.*$/, '') : v) : line);
  }
  if (last >= 0) out.splice(last + 1, 0, ...['예산과목', '공동운영'].filter(k => by.has(k) && !used.has(k)).map(k => `  하. ${k}: ${by.get(k)}`));
  return out.join('\n');
}
// ---------- 붙임 줄 (v1.237 결과보고, v1.239 운영·참가계획과 지급 건의) ----------
const attachStem = n => String(n || '').normalize('NFC').replace(/\.[A-Za-z0-9]{1,5}$/, '').trim(), attachKey = n => attachStem(n).replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();
/** 파일 이름에서 붙임 이름: 확장자, '붙임2.'·'1.' 같은 머리 번호, '(26.12.21.)' 날짜, 끝의 _v02·최종을 뗀다. */
const attachName = n => attachStem(n).replace(/^\s*(?:붙임|별첨)\s*\d*\s*[.)_:\-]*\s*/, '').replace(/^\d{1,2}\s*[.)_]\s*(?!\d)/, '').replace(/^\(\d{2}\.\s*\d{1,2}\.\s*\d{1,2}\.?\)\s*/, '').replace(/(?:[\s_(]+(?:v\d{1,2}|최종본?|수정본?)\)?)+$/i, '').replace(/[_\s]+/g, ' ').trim() || attachStem(n);
const attachLinesOf = names => (names.length === 1 ? [`붙임  ${names[0]} 1부.  끝.`] : names.map((n, i) => `${i ? '      ' : '붙임  '}${i + 1}. ${n} 1부.${i === names.length - 1 ? '  끝.' : ''}`));
/**
 * 결과보고 본문의 붙임 줄. files: [{name, report}]. 결재문서처럼 보고서의 HWPX와 PDF(같은 이름)는 '결과보고서 1부' 하나로 세고, 다른 자료가 있으면 번호를 매긴다.
 * 읽은 보고서가 없으면 이름에 '결과보고'가 든 파일을 보고서로 본다.
 */
export function reportAttachLines(files = []) {
  const main = files.find(f => f.report), seen = new Set(main ? [attachKey(main.name)] : []), names = [];
  for (const f of files) { const k = attachKey(f.name); if (f.report || seen.has(k) || (!main && /결과\s*보고/.test(f.name))) continue; seen.add(k); names.push(attachName(f.name)); }
  return attachLinesOf(['결과보고서', ...names]);
}
/** 운영·참가계획과 지급 건의의 붙임 줄. 계획서·안내문은 결재문서처럼 짧게 적고(운영계획서·참가계획서·안내문), 짧은 이름이 겹치면 파일 이름으로 가린다. */
export function draftAttachLines(names = []) {
  const seen = new Set(), full = [];
  for (const n of names) { const k = attachKey(n); if (!seen.has(k)) { seen.add(k); full.push(attachName(n)); } }
  const short = full.map(n => { const m = n.match(/(연간\s*)?(운영|참가)\s*계획(?:서|\s*\(안\)|안)?$/); return m ? (m[1] ? '연간 ' : '') + m[2] + '계획서' : /안내문$/.test(n) ? '안내문' : n; });
  return full.length ? attachLinesOf(short.map((s, i) => (short.indexOf(s) === short.lastIndexOf(s) ? s : full[i]))) : [];
}
const attachAt = lines => lines.findIndex(l => /^\s*붙\s?임(?=[\s.])/.test(l));
/** 본문의 붙임 부분(없으면 ''). 띄어쓰기 차이는 무시할 수 있게 한 칸으로 줄여 돌려준다. */
export function attachBlockOf(text) { const l = String(text || '').split(/\r\n?|\n/), i = attachAt(l); return i < 0 ? '' : l.slice(i).map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n'); }
/** 본문의 붙임 부분을 바꾼다. 붙임이 없던 문서(지급 건의)는 마지막 항목의 '끝.'을 떼고 아래에 붙이고, block이 비면 붙임을 빼고 '끝.'을 돌려놓는다. */
export function withAttachBlock(text, block) {
  const l = String(text || '').split(/\r\n?|\n/), i = attachAt(l), head = i < 0 ? l : l.slice(0, i), add = (Array.isArray(block) ? block : String(block || '').split(/\r\n?|\n/)).filter(x => x.trim());
  while (head.length && !head[head.length - 1].trim()) head.pop();
  const k = head.length - 1; if (k < 0) return add.join('\r\n');
  if (add.length) head[k] = head[k].replace(/\.?\s+끝\.\s*$/, ''); else if (!/끝\.\s*$/.test(head[k])) head[k] = head[k].trimEnd().replace(/\.$/, '') + '.  끝.';
  return (add.length ? [...head, '', ...add] : head).join('\r\n');
}
export const wonIn = s => { const m = String(s || '').match(/([\d,]+)\s*원/); return m ? Number(m[1].replace(/,/g, '')) : null; };
/**
 * 계획서 사업의 지출결의서 합계. rows: 수집기 expenseList. 제목에 사업명이 들어간 것만 세고, 계획 제목에 괄호 밖 이름(성과공유회 등)이 더 있으면 그것까지 맞아야 한다.
 * 결재가 끝난 것만 더하고 진행 중인 건수는 따로 알린다(반려·삭제는 뺀다). 사업명이 짧아 가릴 수 없거나 금액을 읽지 못한 것이 있으면 null.
 */
export function planSpent(planTitle, rows) {
  if (!Array.isArray(rows)) return null;
  const compact = v => String(v || '').normalize('NFKC').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();
  const base = String(planTitle || '').replace(/^\s*\d{4}\s*(?:년|\.)?\s*/, '').replace(/\s*(?:연간\s*)?(?:운영|참가|추진|개최|시행)?\s*계획(?:서)?(?:\s*\([^)]*\))?\s*$/, '');
  const named = (base.match(/[『「“]([^』」”]{3,80})[』」”]/) || [])[1] || '', main = compact(named || base), rest = named ? compact(base.replace(/[『「“][^』」”]*[』」”]/, ' ')) : '';
  if (main.length < 5) return null;
  const mine = rows.filter(r => { const t = compact(r && r.title); return t.includes(main) && t.includes(rest); }), done = mine.filter(r => r.state === 'done');
  if (done.some(r => !Number.isFinite(r.amount))) return null;
  return {n: done.length, sum: done.reduce((a, r) => a + r.amount, 0), wait: mine.filter(r => ['waiting', 'progress', 'temp'].includes(r.state)).length, items: done.map(r => ({title: r.title, docNo: r.docNo, date: r.date, amount: r.amount}))};
}
export function parseWon(s) { const m = String(s || '').replace(/[,\s원]/g, '').match(/\d+/); return m ? Number(m[0]) : 0; }
const isProposal = d => /지급\s*건의$/.test(String(d.title || '').trim()) && /^일반기안문/.test(d.form || '일반기안문');
// 지출결의가 필요한 건의: '… 지급 건의'와, 본문에 지급·지출 금액이 적힌 '… 지출 건의', '… 가입 건의', '… 지급 건의(변경)'. 틀 목록(listProposals)은 '… 지급 건의'만 쓴다.
const askChanged = d => /건의\s*\([^)]*변경[^)]*\)$/.test(String(d.title || '').trim()), askCore = t => String(t || '').replace(/\s*\([^)]*변경[^)]*\)$/, '').replace(/\s+/g, '');
const ASK_AMOUNT = /^ {2}(?:[가-하]|\d{1,2})\.\s+(?:(?:지\s*급|지\s*출)\s*(?:예\s*정\s*)?(?:금\s*액|액)|소\s*요\s*(?:예\s*산|금\s*액))\s*[:：]\s*금?\s*([\d,]+)\s*원/;
const askAmount = d => proposalAmount(d) || parseWon((String(d.body || '').split(/\r?\n/).map(l => l.match(ASK_AMOUNT)).find(Boolean) || [])[1] || '');
const isPayAsk = d => isProposal(d) || (/건의(?:\s*\([^)]*변경[^)]*\))?$/.test(String(d.title || '').trim()) && /^일반기안문/.test(d.form || '일반기안문') && askAmount(d) > 0);
const isExpense = d => /지출결의/.test(d.form || '');
const isPurchase = d => /물품매입|구입과지출/.test(d.form || '');
export function listProposals(docs = []) { return docs.filter(d => d && d.binder && !/^접수문서/.test(d.binder) && isProposal(d)).sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))); }
export function proposalAmount(d) { const m = String(d.body || '').match(/(?:지급|지출)예정금액:\s*금([\d,]+)원/); return m ? parseWon(m[1]) : 0; }
/** 지급 건의가 가리키는 문서번호들: 참조문서 칸, 그다음 본문 1번 줄("1. 예시부서-12(2026. 2. 19.)호와 관련입니다."). */
export function proposalPlanNos(d) {
  const line = String((d && d.body) || '').split(/\r?\n/).find(l => /^\s*1\.\s.*관련/.test(l)) || '';
  const refs = ((d && d.refs) || []).map(s => (String(s).match(/^\s*([^\s(),]+-\d+)\s*호?\s*\(/) || [])[1]).filter(Boolean); // 참조문서 칸은 맨 앞이 번호, 뒤는 제목
  return [...new Set([...refs, ...[...line.matchAll(/([^\s(),]+-\d+)\s*호?\s*\(/g)].map(m => m[1])])];
}
// 지급 건의 본문: 같은 사업·비목의 과거 건의를 틀로 삼아 근거 문서·사업명·금액만 바꾼다(결제방법·예산과목·붙임은 그대로 이어받음).
export function buildPaymentProposalBody(baseBody = '', {ref = '', title = '', amount = 0, planBody = '', table = false, samePlan = false, budgetLine = ''} = {}) {
  const src = String(baseBody).split(/\r?\n/);
  const tail = src.findIndex(l => /^ {2}가\.\s/.test(l));
  if (tail < 0) return null;
  const subject = String(title).replace(/\s*지급\s*건의$/, '').trim();
  let lines = [`1. ${ref}호와 관련입니다.`, `2. ${subject} 지급을 다음과 같이 건의합니다.`, ...src.slice(tail)];
  // v1.75: 지출내역(지급계획) 줄 아래에 틀 문서의 옛 표 글자가 남아 있으면 지운다. 표는 편집기에 따로 넣는다(paymentTableHtml).
  const ai = lines.findIndex(l => PAY_TABLE_ANCHOR.test(l));
  if (ai >= 0) { let j = ai + 1; while (j < lines.length && !/^ {2}[가-하]\.\s/.test(lines[j])) j++; lines = [...lines.slice(0, ai + 1), '', ...lines.slice(j)]; }
  // 금액 항목이 정확히 하나가 아니거나 금액이 올바르지 않으면 옛 금액이 남지 않도록 만들지 않는다.
  if (!Number.isSafeInteger(amount) || amount <= 0) return null;
  const ks = lines.flatMap((l, i) => (/^ {2}[가-하]\.\s+(?:지급|지출)예정금액\s*[:：]/.test(l) ? [i] : []));
  if (ks.length !== 1) return null;
  lines[ks[0]] = lines[ks[0]].replace(/[:：]\s*.*$/, `: ${moneyKo(amount)}`);
  // 예산과목: 근거 계획서에 '예산과목' 줄이 있으면 그 값으로 바꾼다(틀 문서는 다른 사업일 수 있음)
  const notes = table ? [] : ['지급계획(표)에는 지급처·내역을 직접 입력하세요.'];
  const planSub = (String(planBody).split(/\r?\n/).map(l => l.match(/예산\s*과목\s*[:：]\s*(.+?)\s*(?:\.\s*끝\.)?\s*$/)).find(Boolean) || [])[1] || '';
  const bi = lines.findIndex(l => /^ {2}[가-하]\.\s+예산\s*과목\s*[:：]/.test(l));
  const looksCode = /(정책|단위|세부|편성목|통계목)\)/.test(planSub); // '부서별 사업비 개별 집행' 같은 설명은 과목 값이 아님
  if (bi >= 0 && budgetLine) { const end = /\.\s*끝\.\s*$/.test(lines[bi]) ? '.  끝.' : ''; lines[bi] = lines[bi].replace(/[:：]\s*.*$/, `: ${budgetLine.replace(/\.$/, '')}${end}`); notes.push('예산과목은 작성 창에서 고른 과목입니다.'); }
  else if (bi >= 0 && samePlan && /(정책|단위|세부|편성목|통계목)\)/.test(lines[bi])) notes.push('예산과목은 같은 계획서로 올린 틀 문서의 값입니다. 이번 비목이 다르면 고치세요.'); // 연간 계획서에는 통계목이 여럿 적혀 있어 그대로 넣으면 이번에 쓰지 않는 과목까지 들어간다
  else if (bi >= 0 && planSub && looksCode) {
    const end = /\.\s*끝\.\s*$/.test(lines[bi]) ? '.  끝.' : '';
    lines[bi] = lines[bi].replace(/[:：]\s*.*$/, `: ${planSub.replace(/\.$/, '')}${end}`);
    notes.push('예산과목은 근거 계획서의 값으로 넣었습니다.');
  } else if (bi >= 0) notes.push('예산과목은 틀 문서의 값입니다(근거 계획서에 과목 코드가 적혀 있지 않음). 이번 사업에 맞는지 확인하세요.');
  return {lines, text: lines.join('\r\n'), notes};
}
export function expenseTitleOf(d) {
  const t = String(d.title || '').trim();
  const ask = t.replace(/\s*\([^)]*변경[^)]*\)$/, '');
  if (/(?:지급|지출)\s*건의$/.test(ask)) return ask.replace(/\s*(?:지급|지출)\s*건의$/, ' 지급');
  if (/보험\s*가입\s*건의$/.test(ask)) return ask.replace(/\s*가입\s*건의$/, '료 지급');
  if (/건의$/.test(ask)) return ask.replace(/\s*건의$/, '비 지급');
  if (/구입$/.test(t)) return `${t}비 지급`;
  if (/제작$/.test(t)) return `${t}비 지급`;
  if (/임차$/.test(t)) return `${t}료 지급`;
  return `${t} 지급`;
}
// 아직 지출결의서가 없는 지급 건의/물품매입품의서를 찾는다 (지출결의서의 참조문서에 문서번호가 있으면 '완료').
export function pendingPayments(docs = []) {
  const own = docs.filter(d => d && d.binder && !/^접수문서/.test(d.binder));
  const used = new Set();
  for (const e of own.filter(isExpense)) for (const r of e.refs || []) { const m = String(r).match(/^\s*([^()]+?)\s*\(/); if (m) used.add(m[1].trim()); }
  // 변경 건의가 따로 있으면 둘 다 보이되 어느 쪽인지 알린다
  const asks = own.filter(isPayAsk), kindOf = d => { if (askChanged(d)) return '지급 건의(변경)'; const c = asks.find(x => askChanged(x) && askCore(x.title) === askCore(d.title)); return c ? `지급 건의 · ${used.has(c.docNo) ? '변경본으로 지급됨' : '변경본 있음'}` : '지급 건의'; };
  const todo = own.filter(d => (isPayAsk(d) || (isPurchase(d) && !isExpense(d))) && !used.has(d.docNo));
  return todo.sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))).map(d => ({id: d.id, docNo: d.docNo, title: d.title, kind: isPayAsk(d) ? kindOf(d) : '물품매입 품의', expenseForm: isPayAsk(d) ? '지출결의서(기안포함)(A10)' : '지출결의서(기안미포함)(A10)', expenseTitle: expenseTitleOf(d), binder: d.binder, amount: askAmount(d), date: d.date, ref: formatRefDoc(d.runday || '', d.title)}));
}

// ---------- 기록물철 이름 맞추기(v1.45) ----------
// 지난 문서에서 읽은 기록물철은 "인사관리 > 직원교육"처럼 상위 경로가 붙거나 "직원교육(5년)"처럼 보존기간이 붙어 있다.
// 선택창의 항목 이름과 비교할 때는 마지막 이름만, 보존기간을 떼고 비교한다. 같은 이름이 여럿이면 고르지 않는다.
export function binderKey(name) {
  const last = String(name ?? '').split(/\s*[>›»]\s*/).filter(Boolean).pop() || '';
  return last.replace(/\s*[(（]\s*(\d+\s*년|영구|준영구)\s*[)）]\s*$/, '').replace(/\s+/g, ' ').trim();
}
/** labels 중 name에 맞는 항목의 번호. 정확히 같은 이름 > 정리한 이름이 같은 것 하나. 없거나 여럿이면 -1과 이유. */
export function binderMatch(name, labels = []) {
  const want = String(name ?? '').trim(), key = binderKey(want);
  if (!key) return {index: -1, why: 'empty'};
  const list = labels.map(l => String(l ?? '').trim());
  const exact = list.flatMap((l, i) => (l === want ? [i] : []));
  if (exact.length === 1) return {index: exact[0], why: 'exact'};
  const same = list.flatMap((l, i) => (l && binderKey(l) === key ? [i] : []));
  if (same.length === 1) return {index: same[0], why: 'normalized'};
  return {index: -1, why: same.length > 1 ? 'ambiguous' : 'missing'};
}

// ---------- 지급 건의 지출내역 표 (v1.75) ----------
/** 표를 넣을 줄: '  나. 지출내역', '  나. 지급계획' 등(뒤에 다른 글이 없는 줄). */
export const PAY_TABLE_ANCHOR = /^\s*[가-하]\.\s*(?:지급|지출|집행)\s*(?:계획|내역|명세)\s*$/;
// 재단 지급 건의의 '나. 지출내역(지급계획)' 표: (단위: 원) · 회색 머리글[일시|장소|대상 및 인원|산출내역(식·금액)|비고] · 내역 줄 · 합계 줄.
// 2026-12-06 실제 지급 건의의 표 서식(굴림체 11pt, 실선 0.43pt, 칸 너비)을 따랐다. 그룹웨어 한글 편집기에 HTML로 넣는다.
const PT_W = [124, 122, 106, 124, 79, 57]; // 틀로 쓸 실제 표를 읽지 못했을 때만 쓴다(draft-table.mjs). '대상 및 인원'과 '26. 12. 21.(월)'이 한 줄에 들어가는 너비
const ptWhen = s => ptEsc(s).replace(/(\([월화수목금토일]\))\s+(?=\d{1,2}:\d{2})/g, '$1<br>');
const ptEsc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const ptWon = n => Math.round(Number(n) || 0).toLocaleString('ko-KR');
/** 횟수 칸: '1' -> 1회, '20명×3회' -> 60(적은 그대로 보인다). 곱할 수의 묶음과 표에 적을 글자를 돌려준다. */
export function payCount(v) { const s = String(v ?? '').trim().replace(/\s*[xX*×]\s*/g, '×'), k = (s.match(/\d[\d,]*(?:\.\d+)?/g) || []).map(x => Number(x.replace(/,/g, ''))), n = k.length ? k.reduce((a, b) => a * b, 1) : 0; return {n, label: /[가-힣]/.test(s) ? s : `${n}회`}; }
/** 지급 내역 한 줄의 금액(단가×수량). 숫자가 아니면 0. */
export const paymentRowAmount = r => { const u = Math.round(Number(String(r?.unit ?? '').replace(/[^\d.]/g, '')) || 0), c = payCount(r?.count).n; return u > 0 && c > 0 ? Math.round(u * c) : 0; };
/** 근거 계획서 본문과 금액으로 첫 줄을 미리 채운다: 일시·장소·인원은 계획서 값, 단가=금액·수량 1. */
export function paymentRowsFromPlan(planBody = '', amount = 0) {
  const lines = String(planBody || '').split(/\r?\n/);
  const pick = re => { for (const l of lines) { const m = l.match(/^\s*(?:[가-하]|\d{1,2})[.)]\s*([가-힣 ·]{1,14}?)\s*[:：]\s*(.+)$/); if (m && re.test(m[1].replace(/[\s·]/g, ''))) return m[2].replace(/\s+/g, ' ').trim().slice(0, 80); } return ''; };
  const when = pick(/^(?:운영|참가|행사|교육|회의|추진|사업)?(?:일시|일정|기간|날짜)$/).replace(/^20(\d{2})\.\s*/, '$1. ');
  const place = pick(/^(?:운영|참가|행사|교육|회의|추진)?(?:장소|위치)$/);
  const who = pick(/^(?:참가|참여|참석|운영|교육)?(?:인원|대상인원)$/) || pick(/^(?:참가|참여|교육)?대상$/);
  return [{when, place, who, unit: Math.round(Number(amount) || 0) || '', count: 1, note: ''}];
}
/** 표 HTML. rows: [{when, place, who, unit, count, note}] — 산출내역은 '단가×수량회 =' 와 금액, 합계는 줄 금액의 합. */
export function paymentTableHtml(rows = []) {
  const b = 'border-left:#000000 0.43pt solid;border-right:#000000 0.43pt solid;border-top:#000000 0.43pt solid;border-bottom:#000000 0.43pt solid;';
  const nb = 'border-left:none;border-right:none;border-top:none;border-bottom:none;';
  const cell = (w, txt, {head = false, align = 'center', span = 1, bg = false, size = 11, border = b, html = ptEsc} = {}) => `<td${span > 1 ? ` colspan="${span}"` : ''} valign="middle"${bg || head ? ' bgcolor="#d9d9d9"' : ''} style="overflow:hidden;word-break:keep-all;width:${w}px;height:25px;${border}padding:2px 7px 2px 7px"><p style="text-align:${align};line-height:130%"><span style="font-size:${size}.0pt;font-family:'굴림체';${head ? 'font-weight:bold;' : ''}line-height:130%">${txt === '' ? '&nbsp;' : html(txt)}</span></p></td>`;
  const list = (Array.isArray(rows) ? rows : []).filter(r => r && (r.when || r.place || r.who || paymentRowAmount(r)));
  const total = list.reduce((s, r) => s + paymentRowAmount(r), 0);
  const tr = cells => `<tr>${cells.join('')}</tr>`;
  const out = [
    tr([cell(PT_W.reduce((a, c) => a + c, 0), '(단위: 원)', {span: 6, align: 'right', border: nb})]),
    tr([cell(PT_W[0], '일시', {head: true}), cell(PT_W[1], '장소', {head: true}), cell(PT_W[2], '대상 및 인원', {head: true}), cell(PT_W[3] + PT_W[4], '산출내역', {head: true, span: 2}), cell(PT_W[5], '비고', {head: true})]),
    ...list.map(r => tr([cell(PT_W[0], r.when || '', {html: ptWhen}), cell(PT_W[1], r.place || ''), cell(PT_W[2], r.who || ''), cell(PT_W[3], `${ptWon(String(r.unit ?? '').replace(/[^\d.]/g, ''))}×${payCount(r.count).label} =`, {align: 'right'}), cell(PT_W[4], ptWon(paymentRowAmount(r)), {align: 'right'}), cell(PT_W[5], r.note || '', {size: 10})])),
    tr([cell(PT_W[0], '합계', {head: true}), cell(PT_W[1] + PT_W[2] + PT_W[3], '', {span: 3, bg: true}), cell(PT_W[4], ptWon(total), {head: true, align: 'right'}), cell(PT_W[5], '-', {head: true})]),
  ];
  return {html: `<table cellspacing="0" cellpadding="0" style="border-collapse:collapse;border:none;table-layout:fixed">${out.join('')}</table>`, total, rows: list.length};
}
/** 넣은 뒤 다시 읽은 본문 글자에 표의 값(일시·장소·인원·금액·합계)이 모두 있는지. */
export function paymentTableCheck(text = '', rows = []) {
  const t = String(text || '').replace(/\s+/g, ''); // 칸 안에서 줄을 나눴을 수 있어 빈칸은 보지 않는다
  const list = (Array.isArray(rows) ? rows : []).filter(r => r && (r.when || r.place || r.who || paymentRowAmount(r)));
  const want = [...list.flatMap(r => [r.when, r.place, r.who, ptWon(paymentRowAmount(r))]), ptWon(list.reduce((s, r) => s + paymentRowAmount(r), 0)), '산출내역', '합계'].map(v => String(v || '').replace(/\s+/g, ' ').trim()).filter(Boolean);
  const missing = want.filter(v => !t.includes(v.replace(/\s+/g, '')));
  return {ok: !!list.length && !missing.length, missing};
}

// ---------- 물품매입(수리제조)품의 칸 채우기 (v1.75) ----------
// 양식은 본문 필드 없이 표만 있다. 머리글 칸(정책사업·집행목적·품명·'위 물품을')을 찾아 아래/오른쪽 칸으로 옮겨 가며 채운다(2026-12-06 실제 양식으로 확인).
// 예산과목 줄 "정책)… 단위)… 세부)… 편성목)… 통계목)… 부기)…"의 첫 묶음을 칸 값으로 나눈다(줄바꿈이 빠져 '운영편성목)'처럼 붙은 것도 나눈다).
export function goodsBudget(planBody = '') {
  const line = (String(planBody || '').split(/\r?\n/).map(l => l.match(/예산\s*과목\s*[:：]\s*(.+)$/)).find(Boolean) || [])[1] || '';
  // 정책) 이 다시 나오지 않아도 편성목) 이 다시 나오면 새 묶음이다(같은 세부사업의 여러 통계목). 앞 묶음의 정책·단위·세부를 이어받는다.
  const groups = []; let cur = null;
  const re = /(정책|단위|세부|편성목|통계목|부기)\)\s*(.*?)\s*(?=(?:정책|단위|세부|편성목|통계목|부기)\)|$)/g;
  const KEY = {정책: 'policy', 단위: 'unit', 세부: 'detail', 편성목: 'kind', 통계목: 'stat', 부기: 'note'};
  for (const m of line.matchAll(re)) {
    const k = KEY[m[1]], v = m[2].replace(/\.\s*끝\.?$/, '').replace(/[.\s]+$/, '').trim();
    if (!cur || (k === 'policy' && cur.policy) || (k === 'kind' && cur.kind) || (k === 'stat' && cur.stat)) { cur = {policy: cur?.policy || '', unit: cur?.unit || '', detail: cur?.detail || '', kind: k === 'stat' ? cur?.kind || '' : '', stat: '', note: ''}; // 편성목 하나에 통계목이 여럿이면 통계목마다 한 묶음
      groups.push(cur); }
    cur[k] = v;
  }
  // 물품 구입에는 운영비·행사운영비 묶음이 맞다(참석수당·인건비 묶음이 먼저 적혀 있어도).
  const best = groups.find(g => /행사운영비|운영비|물품|재료|소모/.test(g.stat + ' ' + g.note) && !/수당|인건비|보상/.test(g.note)) || groups[0] || {policy: '', unit: '', detail: '', kind: '', stat: '', note: ''};
  return {...best, groups};
}
// 올린 품의서 15건의 칸 모양(v1.240): 예산과목 9pt·칸 너비 같게, 집행목적 11pt 왼쪽 정렬 두 줄, 합계 비고 8pt 가운데, 건명 줄간격 120, '-이하 빈칸-'은 규격 칸.
// 칸 너비(pt)는 양식 값. 넘치는 글은 글자를 한 단계씩 줄여 정한 줄 수에 맞춘다.
const GOODS_W = {name: 148, spec: 132, unit: 31, price: 55, qty: 32, amount: 63, note: 41}, GOODS_ROWS = 6;
const goodsLines = (text, room, pt) => { let n = 1, w = 0; for (const x of String(text).split(/\s+/)) { const k = textWidthPt(x) * pt / 12; if (w && w + pt / 2 + k > room) { n++; w = 0; } w += (w ? pt / 2 : 0) + k; if (w > room) { n += Math.ceil(w / room) - 1; w = room; } } return n; };
export const cellPt = (text, width, lines = 1, sizes = [12, 11, 10, 9, 8]) => sizes.find(p => goodsLines(text, width - 3, p) <= lines) || sizes[sizes.length - 1];
/** 건명에서 밑줄 그을 말: 구입은 매입, 제작·인쇄는 제조, 임차·대관은 임차, 수리는 수리. */
export const goodsVerb = title => { const t = String(title || ''); return /(?:임차|임대|대관|대여)\s*$/.test(t) ? '임차' : /(?:제작|제조|인쇄)\s*$/.test(t) ? '제조' : /수리\s*$/.test(t) ? '수리' : '매입'; };
const GOODS_COLS = ['name', 'spec', 'unit', 'price', 'qty', 'amount', 'note'];
export const goodsRowAmount = r => { const p = Math.round(Number(String(r?.price ?? '').replace(/[^\d.]/g, '')) || 0), q = Number(String(r?.qty ?? '').replace(/[^\d.]/g, '')) || 0; return p > 0 && q > 0 ? Math.round(p * q) : 0; };
/** 품의서 HWPML에서 예산과목 다섯 칸의 너비(pt)와 결재란에 적힌 직위 수를 읽는다. 양식이 다르면 null. */
export function goodsFormWidths(xml) {
  const s = String(xml || ''), i = s.search(/>\s*건명\s*:/), j = s.search(/>\s*정책사업\s*</); if (i < 0 || j < i) return null;
  const at = (t, k) => Number((t.match(new RegExp(`\\b${k}="(\\d+)"`)) || [])[1]), cells = t => [...t.matchAll(/<CELL\b([^>]*)>([\s\S]*?)<\/CELL>/g)];
  const head = s.lastIndexOf('<ROW', j), row = s.slice(head, s.indexOf('</ROW>', j)), top = s.slice(i, j), k = top.lastIndexOf('<TABLE');
  const duty = k < 0 ? [] : cells(top.slice(k)).filter(m => at(m[1], 'RowAddr') === 0 && m[2].replace(/<[^>]*>/g, '').trim());
  return {budget: cells(row).slice(0, 5).map(m => at(m[1], 'Width') / 100), approvers: duty.length};
}
/** goodsBudget의 묶음 하나를 본문의 예산과목 줄로. */
export const budgetLineOf = g => [['정책', g.policy], ['단위', g.unit], ['세부', g.detail], ['편성목', g.kind], ['통계목', g.stat], ['부기', g.note]].filter(x => x[1]).map(x => x[0] + ')' + x[1]).join(' ');
/** 계획서 제목에서 사업 이름(끝의 '운영계획'·'예산 변경(2차) 계획' 등과 남는 가운뎃점을 뗀다). */
export const planProject = title => String(title || '').replace(/\s*(운영|참가|구축)?\s*[·,]?\s*(운영|참가)?\s*(예산\s*)?(변경)?\s*(\(\d차\))?\s*계획(\s*변경)?(\(안\)|\(변경\))?\s*$/, '').replace(/[\s·,]+$/, '').trim();
/** 품의 제목에서 집행목적 문장. '2026년『예시』 모바일 쿠폰 구입' -> '2026년『예시』에 필요한 모바일 쿠폰을 구입하고자 함.' 제목 꼴이 다르면 ''. */
export function goodsPurpose(title, note = '') {
  const m = String(title || '').trim().match(/^(.+?[^\s])\s*((?:모바일\s+)?[^\s『』「」]+)\s+(구입|제작|임차|대관|수리)$/); if (!m) return '';
  const item = m[2].replace(/\d+$/, ''), c = item.charCodeAt(item.length - 1) - 0xac00, josa = c >= 0 && c <= 11171 && c % 28 === 0 ? '를' : '을';
  return `${m[1].trim()}에 필요한 ${item}${josa} ${m[3]}하고자 함.${note ? ` [◎${note}]` : ''}`;
}
/** 품의서 입력 검사. today: 'YYYY-MM-DD'. 막아야 할 것은 stop, 비어 있어 알릴 것은 blank. */
export function goodsCheck({rows = [], due = {}, purpose = '', budget = {}, today = ''} = {}) {
  const stop = [], blank = [], num = s => /^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/.test(String(s).trim());
  rows.forEach((r, i) => {
    const n = `${i + 1}번째 줄`, some = ['spec', 'price', 'qty', 'note'].some(k => String(r[k] || '').trim());
    if (!String(r.name || '').trim()) { if (some) stop.push(`${n}의 품명을 적어 주세요`); return; }
    if (!num(r.price) || /\./.test(r.price) || !Number(String(r.price).replace(/,/g, ''))) stop.push(`${n}(${r.name})의 단가는 1 이상의 원 단위 숫자로 적어 주세요`);
    if (!num(r.qty) || !Number(String(r.qty).replace(/,/g, ''))) stop.push(`${n}(${r.name})의 수량을 숫자로 적어 주세요`);
  });
  const m = String(due.month ?? '').trim(), d = String(due.day ?? '').trim();
  if (!m && !d) blank.push('납품기한');
  else {
    const [ty, tm, td] = today.split('-').map(Number), ok = y => { const x = new Date(Date.UTC(y, m - 1, d)); return /^\d{1,2}$/.test(m) && /^\d{1,2}$/.test(d) && x.getUTCMonth() === m - 1 && x.getUTCDate() === Number(d) ? x : null; };
    let x = ok(ty); const now = Date.UTC(ty, tm - 1, td); if (!x || now - x > 180 * 864e5) x = ok(ty + 1) || x; // 연말에 적은 1월은 다음 해
    if (!x) stop.push('납품기한이 없는 날짜입니다'); else if (x < now) stop.push('납품기한이 지난 날짜입니다');
  }
  if (!String(purpose).trim()) blank.push('집행목적');
  const miss = [['policy', '정책사업'], ['unit', '단위사업'], ['detail', '세부사업'], ['kind', '편성목'], ['stat', '통계목']].filter(([k]) => !String(budget[k] || '').trim()).map(x => x[1]);
  if (miss.length) blank.push(...miss);
  return {stop, blank};
}
/** 채울 칸 목록 [{anchor, moves, text}]과 다시 읽어 확인할 글자들. items: [{name, spec, unit, price, qty, note}] 최대 10줄. */
export function goodsCells({items = [], purpose = '', budget = {}, due = {}, totalNote = 'VAT 포함', title = ''} = {}) {
  const list = (Array.isArray(items) ? items : []).filter(r => r && String(r.name || '').trim()).slice(0, 10);
  const cells = [];
  const add = (anchor, moves, text, fmt) => { const v = String(text ?? '').trim(); const f = fmt && fmt(v); if (v) cells.push({anchor, moves, text: v, ...(f ? {fmt: f} : {})}); };
  [['^정책사업$', budget.policy], ['^단위사업$', budget.unit], ['^세부사업$', budget.detail], ['^편성목$', budget.kind], ['^통계목$', budget.stat]].forEach(([a, v]) => add(a, ['TableLowerCell'], v, t => ({pt: goodsLines(t, 61, 9) > 3 ? 8 : 9, align: 3, line: goodsLines(t, 61, 9) > 2 ? 110 : 160})));
  add('^집 행 목 적\\s*$', ['TableLowerCell'], purpose, t => ({pt: cellPt(t, 336, 2, [11, 10]), align: 1}));
  const down = n => Array(n).fill('TableLowerCell'), right = n => Array(n).fill('TableRightCell');
  const won = n => Math.round(Number(n) || 0).toLocaleString('ko-KR');
  list.forEach((r, i) => {
    const vals = {name: r.name, spec: r.spec, unit: r.unit, price: goodsRowAmount(r) ? won(String(r.price).replace(/[^\d.]/g, '')) : '', qty: String(r.qty || '').replace(/[^\d.]/g, ''), amount: goodsRowAmount(r) ? won(goodsRowAmount(r)) : '', note: r.note};
    GOODS_COLS.forEach((k, c) => add('^품\\s+명$', [...down(i + 1), ...right(c)], vals[k], t => { const pt = cellPt(t, GOODS_W[k], k === 'name' || k === 'spec' || k === 'note' ? 2 : 1); return k === 'note' ? {pt: Math.min(pt, 9), align: 3} : pt < 12 ? {pt} : null; }));
  });
  const total = list.reduce((s, r) => s + goodsRowAmount(r), 0);
  if (list.length) {
    add('^품\\s+명$', down(list.length + 1), '합계');
    add('^품\\s+명$', [...down(list.length + 1), ...right(5)], won(total));
    add('^품\\s+명$', [...down(list.length + 1), ...right(6)], totalNote, t => ({pt: cellPt(t, GOODS_W.note, 1, [8, 7]), align: 3}));
    if (list.length + 2 <= GOODS_ROWS) add('^품\\s+명$', [...down(list.length + 2), 'TableRightCell'], '-이하 빈칸-'); // 줄이 꽉 차면 적지 않는다
  }
  const m = String(due.month ?? '').replace(/\D/g, ''), d = String(due.day ?? '').replace(/\D/g, '');
  add('^위 물품을$', ['TableRightCell'], m);
  add('^위 물품을$', right(3), d);
  const verb = goodsVerb(title), tidy = {addRows: Math.max(0, list.length + 1 - GOODS_ROWS), subject: {anchor: '^건명\\s*:', moves: ['TableRightCell'], fmt: {pt: cellPt(title, 276, 2, [12, 11, 10]), align: 1, line: 120}},
    under: [['^물품매입\\(수리', verb], ...(verb === '임차' ? [] : [['^물품\\(매입', verb]]), [verb === '수리' ? '^수리\\s*$' : '^납품\\s*$', verb === '수리' ? '수리' : '납품']]};
  return {cells, total, rows: list.length, check: cells.map(c => c.text), tidy};
}

// ---------- 지출결의서(기안포함) 기안 본문 (v1.76) ----------
// 지급 건의 → 지출결의서(기안포함)의 기안 칸. 2026-12-06 실제 결의서와 그 건의를 대조한 규칙:
// 1. 건의 문서번호(시행일)호와 관련입니다. / 2. 사업명을 다음과 같이 지급합니다. / 가. 지급금액 / 나. 지급내역(표) / 다·라는 건의 그대로 / 붙임 지급관련서류 1부.  끝.
const kianJosa = w => { const c = String(w || '').trim().slice(-1), k = c.charCodeAt(0) - 0xac00; return k >= 0 && k <= 11171 ? (k % 28 ? '을' : '를') : '을(를)'; };
export function expenseKianLines(proposalBody = '', {runRef = '', subject = '', total = 0} = {}) {
  const src = String(proposalBody || '').split(/\r?\n/);
  const start = src.findIndex(l => /^ {2}가\.\s/.test(l));
  if (start < 0 || !runRef || !subject || !Number.isSafeInteger(total) || total <= 0) return null;
  const out = [`1. ${runRef}호와 관련입니다.`, `2. ${subject}${kianJosa(subject)} 다음과 같이 지급합니다.`];
  let amt = 0, table = -1, skip = false;
  for (const raw of src.slice(start)) {
    const l = raw.replace(/\s+$/, '');
    if (/^\s*붙임/.test(l)) break; // 건의의 붙임은 결의서에서 '지급관련서류'로 바꾼다
    if (/^ {2}[가-하]\.\s/.test(l)) skip = false; else if (skip) continue;
    if (ASK_AMOUNT.test(l)) { out.push(l.replace(/^( {2}[가-하]\.\s+).*$/, (_, h) => h + '지급금액: ' + moneyKo(total))); amt++; continue; }
    if (PAY_TABLE_ANCHOR.test(l)) { out.push(l.replace(/(?:지급|지출|집행)\s*(?:계획|내역|명세)\s*$/, '지급내역')); table = out.length - 1; skip = true; continue; }
    if (table < 0 && /^ {2}[가-하]\.\s*(?:세부|산출)\s*(?:내역|명세)\s*[:：]?\s*$/.test(l)) { out.push(l); table = out.length - 1; skip = true; continue; }
    if (!l.trim()) continue;
    out.push(l.replace(/\.?\s*끝\.\s*$/, '.'));
  }
  if (amt !== 1) return null;
  out.push('붙임 지급관련서류 1부.  끝.');
  return {lines: out, tableAfter: table};
}
/** 기안 칸(편집기 표의 본문 칸)에 넣을 HTML: 굴림체 12pt·줄간격 160%(지난 결의서와 같은 서식). 표는 '지급내역' 줄 다음에 넣는다. */
export function expenseKianHtml(lines = [], tableAfter = -1, tableHtml = '') {
  const e = x => String(x ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const p = t => `<p style="line-height:160%;margin:0px;text-align:justify;font-size:12pt;font-family:굴림체;"><span style="font-family:굴림체;font-size:12pt;">${t ? e(t).replace(/^ +/, m => '&nbsp;'.repeat(m.length)).replace(/ {2,}/g, m => ' ' + '&nbsp;'.repeat(m.length - 1)) : '<br>'}</span></p>`;
  return [p(''), ...lines.flatMap((l, i) => (i === tableAfter && tableHtml ? [p(l), tableHtml] : [p(l)]))].join('');
}
/** 다시 읽은 기안 칸 글자가 넣은 줄과 같은지(공백 차이는 무시). */
export function expenseKianCheck(text = '', lines = []) {
  const t = String(text || '').replace(/\s+/g, '');
  const missing = (Array.isArray(lines) ? lines : []).filter(l => !t.includes(String(l).replace(/\s+/g, '')));
  return {ok: !!lines.length && !missing.length, missing};
}
