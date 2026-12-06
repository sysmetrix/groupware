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
// "전략경영실-7679 (2026.10.23)" -> "전략경영실-7679(2026. 10. 23.)"
export function formatRunRef(runday = '') {
  const m = String(runday).match(/^\s*(\S+?)\s*\((\d{4})\.(\d{1,2})\.(\d{1,2})\)/);
  return m ? `${m[1]}(${m[2]}. ${Number(m[3])}. ${Number(m[4])}.)` : String(runday || '').trim();
}
// 참조문서 칸에 표시되는 형식: 전략경영실-7679(2026. 10. 23., "제목")
export function formatRefDoc(runday = '', title = '') {
  const r = formatRunRef(runday).replace(/\.\)$/, '.');
  return r ? `${r.replace(/\.$/, '')}., "${title}")`.replace(/\.\.,/, '.,') : '';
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
const HANG_LIMIT_PT = 440; // 본문 폭(약 482pt)보다 여유를 두어, 줄이 넘어갈 수 있는 항목에는 내어쓰기를 적용
// 계획서 본문 -> 결과보고 본문. 실제 결재 문서쌍(계획서/결과보고)에서 추출한 변환 규칙:
//  1) "1. <계획서 시행번호(시행일)>호와 관련입니다."  2) "2. <사업명> <운영|참가> 결과를 다음과 같이 보고합니다."
//  3) 계획서의 항목(사 업 명, 운영일정, ...)을 라벨 그대로 가나다 순으로 복사(참가인원의 ※ 비고는 삭제)
//  4) 빈 줄 + "붙임  결과보고서 1부.  끝."  5) 줄이 넘어갈 항목은 96pt 내어쓰기(HStyle0 + margin-left 96pt, text-indent -96pt, 왼쪽 정렬)
export function buildResultBody(planBody = '', {runday = '', docNo = '', planTitle = ''} = {}) {
  const src = String(planBody).split(/\r?\n/);
  const start = src.findIndex(l => /^ {2}(?:[가-하]|\d{1,2})\.\s+\S/.test(l));
  const items = [];
  const notes = [];
  if (start >= 0) {
    let n = 0;
    for (let i = start; i < src.length; i++) {
      const l = src[i];
      if (/^\s*붙임/.test(l)) break;
      if (!l.trim()) continue;
      const m = l.match(/^ {2}(?:[가-하]|\d{1,2})\.\s+(.*)$/);
      if (m) {
        let body = m[1];
        if (/^(참가인원|인\s*원|참\s*가\s*인\s*원)\s*:/.test(body)) { body = body.replace(/\s*※.*$/, ''); notes.push('참가인원 실적 확인'); }
        items.push(`  ${ordKo(n++)}. ${body}`);
      } else items.push(l);
    }
  }
  const t = String(planTitle).replace(/\s*\d+기(?=\s*(운영|참가))/, '');
  const kind = /참가\s*(계획|결과)/.test(t) ? '참가' : /운영\s*(계획|결과)/.test(t) ? '운영' : '추진';
  const name = t.replace(/\s*(운영|참가)\s*(계획|결과보고)(\(안\)|\(변경\))?\s*$/, '').replace(/\s*(시행|추진|실시)?계획(\(안\))?\s*$/, '').trim();
  const ref = formatRunRef(runday) || docNo;
  const lines = [`1. ${ref}호와 관련입니다.`, `2. ${name} ${kind} 결과를 다음과 같이 보고합니다.`, ...items, '', '붙임  결과보고서 1부.  끝.'];
  const hang = lines.map(l => /^ {2}(?:[가-하])\.\s/.test(l) && textWidthPt(l) > HANG_LIMIT_PT);
  return {lines, text: lines.join('\r\n'), hang, notes: [...new Set(notes)]};
}
// 새 운영/참가 계획서의 뼈대: 같은 유형(운영 vs 참가)의 과거 계획서를 우선 참고하고, keepContent=true면 기존 본문 내용을 살린다.
export function buildPlanSkeleton(model, {title = '', sourceDoc = null, keepContent = false} = {}) {
  const kind = /참가\s*계획/.test(title) ? '참가' : '운영';
  const isJoinPlan = t => /참가\s*계획|교육\s*참가/.test(String(t || ''));
  const tk = patternTokens(title);
  let best = null;
  if (sourceDoc && sourceDoc.body) {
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
      : ['  가. 사 업 명: ' + name, '  나. 운영일시: ', '  다. 운영장소: ', '  라. 참여대상: ', '  마. 주요내용: ', '  바. 소요예산: '];
    const out = ['1. 전략경영실-    (    .  .  .)호와 관련입니다.', intro, ...defItems, '', `붙임  ${kind === '참가' ? '안내문' : '운영계획서'} 1부.  끝.`];
    const hang = out.map(l => /^ {2}(?:[가-하]|\d{1,2})\.\s/.test(l) && textWidthPt(l) > HANG_LIMIT_PT);
    return {lines: out, text: out.join('\r\n'), hang, basis: '기본 운영계획 서식', refCopied: false};
  }
  const lines = String(best.e.body).split(/\r?\n/);
  const start = lines.findIndex(l => /^ {2}(?:[가-하]|\d{1,2})\.\s+\S/.test(l));
  if (start < 0) return null;
  // 관련 문서번호는 직접 고른 참고 계획서이거나 같은 사업으로 볼 만큼 제목이 겹칠 때만 이어받는다(아니면 빈칸)
  const hit = tk.filter(t => (best.e.tokens || []).includes(t)).length;
  const refLine = (sourceDoc || (tk.length && hit >= Math.max(2, Math.ceil(tk.length * 0.6)))) ? (lines.find(l => /^1\.\s/.test(l)) || '').trim() : '';
  const items = [];
  let n = 0;
  const attachLines = [];
  for (let i = start; i < lines.length; i++) {
    const line = lines[i].replace(/\s+$/, '');
    if (/^\s*붙임/.test(line)) {
      attachLines.push(line.trim().replace(/^붙임\s+/, '붙임  '));
      for (let j = i + 1; j < lines.length; j++) {
        const sub = lines[j].replace(/\s+$/, '');
        if (!sub.trim()) continue;
        attachLines.push('      ' + sub.trim());
      }
      break;
    }
    const m = line.match(/^ {2}(?:[가-하]|\d{1,2})\.\s+([^:：]+[:：])(.*)$/);
    if (m) {
      const lbl = m[1].trim();
      if (kind === '운영' && /^참\s*가\s*비\s*[:：]$/.test(lbl)) continue;
      const val = m[2].trim();
      items.push(keepContent ? `  ${ordKo(n++)}. ${lbl}${val ? ' ' + val : ' '}` : `  ${ordKo(n++)}. ${lbl} `);
    } else if (keepContent && line.trim()) {
      const tr = line.trim();
      items.push(/^([-·○●※•]|\d+\))/.test(tr) ? `    ${tr}` : `    ${tr}`);
    }
  }
  const tail = attachLines.length ? attachLines : [`붙임  ${kind === '참가' ? '안내문' : '운영계획서'} 1부.  끝.`];
  const out = [refLine || '1. 전략경영실-    (    .  .  .)호와 관련입니다.', intro, ...items, '', ...tail];
  const hang = out.map(l => /^ {2}(?:[가-하]|\d{1,2})\.\s/.test(l) && textWidthPt(l) > HANG_LIMIT_PT);
  return {lines: out, text: out.join('\r\n'), hang, basis: best.e.title, refCopied: !!refLine};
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
      if (at > 0) { lines.splice(at, 0, `  가. 참 가 비: ${v}`); let n = 0; for (let j = 0; j < lines.length; j++) { const m = lines[j].match(ITEM); if (m && /^[가-힣]$/.test(m[1])) lines[j] = `  ${ordKo(n++)}. ${m[2].trim()}${m[3]}`; } filled.push('참가비'); continue; }
    }
    if (i < 0) { notes.push(`${PLAN_VALUE_LABEL[k]} ${v}은(는) 넣을 칸이 없어 넣지 않았습니다.`); continue; }
    (put(i, v) && k !== 'people' ? replaced : filled).push(PLAN_VALUE_LABEL[k]);
  }
  if (replaced.length) notes.push(`지난 계획서의 ${replaced.join('·')} 값을 지시한 값으로 바꿨습니다.`);
  const hang = lines.map(l => /^ {2}(?:[가-하]|\d{1,2})\.\s/.test(l) && textWidthPt(l) > HANG_LIMIT_PT);
  return {...sk, lines, text: lines.join('\r\n'), hang, filled, replaced, notes: [...(sk.notes || []), ...notes]};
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
export function parseWon(s) { const m = String(s || '').replace(/[,\s원]/g, '').match(/\d+/); return m ? Number(m[0]) : 0; }
const isProposal = d => /지급\s*건의$/.test(String(d.title || '').trim()) && /^일반기안문/.test(d.form || '일반기안문');
const isExpense = d => /지출결의/.test(d.form || '');
const isPurchase = d => /물품매입|구입과지출/.test(d.form || '');
export function listProposals(docs = []) { return docs.filter(d => d && d.binder && !/^접수문서/.test(d.binder) && isProposal(d)).sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))); }
export function proposalAmount(d) { const m = String(d.body || '').match(/(?:지급|지출)예정금액:\s*금([\d,]+)원/); return m ? parseWon(m[1]) : 0; }
// 지급 건의 본문: 같은 사업·비목의 과거 건의를 틀로 삼아 근거 문서·사업명·금액만 바꾼다(결제방법·예산과목·붙임은 그대로 이어받음).
export function buildPaymentProposalBody(baseBody = '', {ref = '', title = '', amount = 0, planBody = '', table = false} = {}) {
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
  if (bi >= 0 && planSub && looksCode) {
    const end = /\.\s*끝\.\s*$/.test(lines[bi]) ? '.  끝.' : '';
    lines[bi] = lines[bi].replace(/[:：]\s*.*$/, `: ${planSub.replace(/\.$/, '')}${end}`);
    notes.push('예산과목은 근거 계획서의 값으로 넣었습니다.');
  } else if (bi >= 0) notes.push('예산과목은 틀 문서의 값입니다(근거 계획서에 과목 코드가 적혀 있지 않음). 이번 사업에 맞는지 확인하세요.');
  const hang = lines.map(l => /^ {2}[가-하]\.\s/.test(l) && textWidthPt(l) > HANG_LIMIT_PT);
  return {lines, text: lines.join('\r\n'), hang, notes};
}
export function expenseTitleOf(d) {
  const t = String(d.title || '').trim();
  if (isProposal(d)) return t.replace(/\s*건의$/, '');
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
  const todo = own.filter(d => (isProposal(d) || (isPurchase(d) && !isExpense(d))) && !used.has(d.docNo));
  return todo.sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))).map(d => ({id: d.id, docNo: d.docNo, title: d.title, kind: isProposal(d) ? '지급 건의' : '물품매입 품의', expenseForm: isProposal(d) ? '지출결의서(기안포함)(A10)' : '지출결의서(기안미포함)(A10)', expenseTitle: expenseTitleOf(d), binder: d.binder, amount: proposalAmount(d), date: d.date, ref: formatRefDoc(d.runday || '', d.title)}));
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
// 2026-12-06 실제 지급 건의(전략경영실-8657)의 표 서식(굴림체 11pt, 실선 0.43pt, 칸 너비)을 따랐다. 그룹웨어 한글 편집기에 HTML로 넣는다.
const PT_W = [112, 134, 96, 124, 79, 67];
const ptEsc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const ptWon = n => Math.round(Number(n) || 0).toLocaleString('ko-KR');
/** 지급 내역 한 줄의 금액(단가×수량). 숫자가 아니면 0. */
export const paymentRowAmount = r => { const u = Math.round(Number(String(r?.unit ?? '').replace(/[^\d.]/g, '')) || 0), c = Number(String(r?.count ?? '').replace(/[^\d.]/g, '')) || 0; return u > 0 && c > 0 ? Math.round(u * c) : 0; };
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
  const cell = (w, txt, {head = false, align = 'center', span = 1, bg = false, size = 11, border = b} = {}) => `<td${span > 1 ? ` colspan="${span}"` : ''} valign="middle"${bg || head ? ' bgcolor="#d9d9d9"' : ''} style="overflow:hidden;width:${w}px;height:25px;${border}padding:2px 7px 2px 7px"><p style="text-align:${align};line-height:130%"><span style="font-size:${size}.0pt;font-family:'굴림체';${head ? 'font-weight:bold;' : ''}line-height:130%">${txt === '' ? '&nbsp;' : ptEsc(txt)}</span></p></td>`;
  const list = (Array.isArray(rows) ? rows : []).filter(r => r && (r.when || r.place || r.who || paymentRowAmount(r)));
  const total = list.reduce((s, r) => s + paymentRowAmount(r), 0);
  const tr = cells => `<tr>${cells.join('')}</tr>`;
  const out = [
    tr([cell(PT_W.reduce((a, c) => a + c, 0), '(단위: 원)', {span: 6, align: 'right', border: nb})]),
    tr([cell(PT_W[0], '일시', {head: true}), cell(PT_W[1], '장소', {head: true}), cell(PT_W[2], '대상 및 인원', {head: true}), cell(PT_W[3] + PT_W[4], '산출내역', {head: true, span: 2}), cell(PT_W[5], '비고', {head: true})]),
    ...list.map(r => tr([cell(PT_W[0], r.when || ''), cell(PT_W[1], r.place || ''), cell(PT_W[2], r.who || ''), cell(PT_W[3], `${ptWon(String(r.unit ?? '').replace(/[^\d.]/g, ''))}×${Number(String(r.count).replace(/[^\d.]/g, '')) || 0}회 =`, {align: 'right'}), cell(PT_W[4], ptWon(paymentRowAmount(r)), {align: 'right'}), cell(PT_W[5], r.note || '', {size: 10})])),
    tr([cell(PT_W[0], '합계', {head: true}), cell(PT_W[1] + PT_W[2] + PT_W[3], '', {span: 3, bg: true}), cell(PT_W[4], ptWon(total), {head: true, align: 'right'}), cell(PT_W[5], '-', {head: true})]),
  ];
  return {html: `<table cellspacing="0" cellpadding="0" style="border-collapse:collapse;border:none;table-layout:fixed">${out.join('')}</table>`, total, rows: list.length};
}
/** 넣은 뒤 다시 읽은 본문 글자에 표의 값(일시·장소·인원·금액·합계)이 모두 있는지. */
export function paymentTableCheck(text = '', rows = []) {
  const t = String(text || '').replace(/\s+/g, ' ');
  const list = (Array.isArray(rows) ? rows : []).filter(r => r && (r.when || r.place || r.who || paymentRowAmount(r)));
  const want = [...list.flatMap(r => [r.when, r.place, r.who, ptWon(paymentRowAmount(r))]), ptWon(list.reduce((s, r) => s + paymentRowAmount(r), 0)), '산출내역', '합계'].map(v => String(v || '').replace(/\s+/g, ' ').trim()).filter(Boolean);
  const missing = want.filter(v => !t.includes(v));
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
    if (!cur || (k === 'policy' && cur.policy) || (k === 'kind' && cur.kind)) { cur = {policy: cur?.policy || '', unit: cur?.unit || '', detail: cur?.detail || '', kind: '', stat: '', note: ''}; groups.push(cur); }
    cur[k] = v;
  }
  // 물품 구입에는 운영비·행사운영비 묶음이 맞다(참석수당·인건비 묶음이 먼저 적혀 있어도).
  const best = groups.find(g => /행사운영비|운영비|물품|재료|소모/.test(g.stat + ' ' + g.note) && !/수당|인건비|보상/.test(g.note)) || groups[0] || {policy: '', unit: '', detail: '', kind: '', stat: '', note: ''};
  return {...best, groups};
}
const GOODS_COLS = ['name', 'spec', 'unit', 'price', 'qty', 'amount', 'note'];
export const goodsRowAmount = r => { const p = Math.round(Number(String(r?.price ?? '').replace(/[^\d.]/g, '')) || 0), q = Number(String(r?.qty ?? '').replace(/[^\d.]/g, '')) || 0; return p > 0 && q > 0 ? Math.round(p * q) : 0; };
/** 채울 칸 목록 [{anchor, moves, text}]과 다시 읽어 확인할 글자들. items: [{name, spec, unit, price, qty, note}] 최대 10줄. */
export function goodsCells({items = [], purpose = '', budget = {}, due = {}, totalNote = 'VAT 포함'} = {}) {
  const list = (Array.isArray(items) ? items : []).filter(r => r && String(r.name || '').trim()).slice(0, 10);
  const cells = [];
  const add = (anchor, moves, text) => { const v = String(text ?? '').trim(); if (v) cells.push({anchor, moves, text: v}); };
  [['^정책사업$', budget.policy], ['^단위사업$', budget.unit], ['^세부사업$', budget.detail], ['^편성목$', budget.kind], ['^통계목$', budget.stat]].forEach(([a, v]) => add(a, ['TableLowerCell'], v));
  add('^집 행 목 적\\s*$', ['TableLowerCell'], purpose);
  const down = n => Array(n).fill('TableLowerCell'), right = n => Array(n).fill('TableRightCell');
  const won = n => Math.round(Number(n) || 0).toLocaleString('ko-KR');
  list.forEach((r, i) => {
    const vals = {name: r.name, spec: r.spec, unit: r.unit, price: goodsRowAmount(r) ? won(String(r.price).replace(/[^\d.]/g, '')) : '', qty: String(r.qty || '').replace(/[^\d.]/g, ''), amount: goodsRowAmount(r) ? won(goodsRowAmount(r)) : '', note: r.note};
    GOODS_COLS.forEach((k, c) => add('^품\\s+명$', [...down(i + 1), ...right(c)], vals[k]));
  });
  const total = list.reduce((s, r) => s + goodsRowAmount(r), 0);
  if (list.length) {
    add('^품\\s+명$', down(list.length + 1), '합계');
    add('^품\\s+명$', [...down(list.length + 1), ...right(5)], won(total));
    add('^품\\s+명$', [...down(list.length + 1), ...right(6)], totalNote);
    add('^품\\s+명$', down(list.length + 2), '-이하 빈칸-');
  }
  const m = String(due.month ?? '').replace(/\D/g, ''), d = String(due.day ?? '').replace(/\D/g, '');
  add('^위 물품을$', ['TableRightCell'], m);
  add('^위 물품을$', right(3), d);
  return {cells, total, rows: list.length, check: cells.map(c => c.text)};
}

// ---------- 지출결의서(기안포함) 기안 본문 (v1.76) ----------
// 지급 건의 → 지출결의서(기안포함)의 기안 칸. 2026-12-06 실제 결의서(전략경영실-8553·7318)와 그 건의(8401·7097)를 대조한 규칙:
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
    if (/^ {2}[가-하]\.\s+(?:지급|지출)예정금액\s*[:：]/.test(l)) { out.push(l.replace(/(?:지급|지출)예정금액\s*[:：].*$/, '지급금액: ' + moneyKo(total))); amt++; continue; }
    if (PAY_TABLE_ANCHOR.test(l)) { out.push(l.replace(/(?:지급|지출|집행)\s*(?:계획|내역|명세)\s*$/, '지급내역')); table = out.length - 1; skip = true; continue; }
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
