// GW 비서 · 모집 선정 안내의 계산(v1.288). 신청 명단 읽기, 중복 정리, 선정·대기, 직원 메일 대조, 안내 메일 문안.
// 순수 함수만 둔다(DOM·저장소 없음). 화면은 wc/work/recruit.js.

/** 쉼표(CSV) 또는 탭(엑셀·시트에서 복사) 표를 줄×칸 배열로. 따옴표 안의 구분자·줄바꿈을 지킨다. */
export function rcTable(text) {
  const s = String(text || '').replace(/^\uFEFF/, ''), sep = (s.split('\n')[0] || '').includes('\t') ? '\t' : ',', rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) { if (c !== '"') cell += c; else if (s[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"' && !cell) quoted = true;
    else if (c === sep) { row.push(cell.trim()); cell = ''; }
    else if (c === '\n') { row.push(cell.trim()); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  row.push(cell.trim()); rows.push(row);
  return rows.filter(r => r.some(Boolean));
}

const RC_MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** 신청 시각을 견줄 수 있는 수로. 연도 없는 표기(Dec 18, 02:33 PM)는 연도 0으로 둔다. 모르면 null. */
export function rcTime(v) {
  const s = String(v || '').trim();
  let m = /(\d{4})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})[일.]?(?:[\sT]*(오전|오후)?\s*(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([AP]M)?)?/i.exec(s);
  let y, mo, d, h = 0, mi = 0, sec = 0, half = '';
  if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; half = m[4] || m[8] || ''; h = +(m[5] || 0); mi = +(m[6] || 0); sec = +(m[7] || 0); }
  else {
    m = /^([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s*(?:(\d{4}),?\s*)?(?:(\d{1,2}):(\d{2})\s*([AP]M)?)?/i.exec(s);
    if (!m || (mo = RC_MONTHS.indexOf(m[1].toLowerCase()) + 1) < 1) return null;
    y = +(m[3] || 0); d = +m[2]; h = +(m[4] || 0); mi = +(m[5] || 0); half = m[6] || '';
  }
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  if (/^(pm|오후)$/i.test(half) && h < 12) h += 12;
  if (/^(am|오전)$/i.test(half) && h === 12) h = 0;
  return ((((y * 13 + mo) * 32 + d) * 24 + h) * 60 + mi) * 60 + sec;
}

const rcFlat = v => String(v || '').replace(/\s+/g, '');
const RC_MAIL_RE = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;
export const rcMailOk = v => RC_MAIL_RE.test(String(v || ''));

/**
 * 신청 명단 글을 사람 목록으로. {list:[{key,name,dept,email}], merged:[이름], notes:[안내], error}
 * 같은 부서·이름에 메일이나 연락처까지 같으면 다시 신청한 것으로 본다(순번은 처음, 내용은 나중 신청). 그 밖에는 동명이인일 수 있어 따로 둔다.
 * 모두 시각을 읽으면 신청 순, 아니면 적힌 순서.
 */
export function rcApplicants(text) {
  const rows = rcTable(text), head = (rows.shift() || []).map(rcFlat);
  const col = re => head.findIndex(h => re.test(h));
  const iName = col(/^(이름|성명|성함|name)/i), iMail = col(/메일|e-?mail/i), iDept = col(/부서|소속|기관/), iAt = col(/^(submittedat|제출(일|시|시각)|신청(일|시|시각)|타임스탬프|timestamp)/i);
  const iTel = col(/연락처|전화|휴대/);
  if (iName < 0 || iMail < 0) return {list: [], merged: [], notes: [], error: "첫 줄에 '이름'과 '이메일' 제목이 있는 표를 넣어 주세요."};
  const by = new Map(), merged = [], twins = new Set(), notes = [];
  let noTime = 0, noName = 0;
  rows.forEach((r, order) => {
    const name = String(r[iName] || '').trim().slice(0, 40);
    if (!name) { noName++; return; }
    const dept = String(iDept < 0 ? '' : r[iDept] || '').trim().slice(0, 60), email = String(r[iMail] || '').trim().slice(0, 120);
    const at = iAt < 0 ? null : rcTime(r[iAt]), base = rcFlat(dept) + '|' + rcFlat(name), tel = String(iTel < 0 ? '' : r[iTel] || '').replace(/\D/g, '');
    const had = [...by.values()].find(p => p.base === base && ((email && p.email.toLowerCase() === email.toLowerCase()) || (tel && p.tel === tel)));
    if (at === null) noTime++;
    if (!had) {
      let key = base;
      if (by.has(key)) { twins.add(name); key = base + '|' + (email.toLowerCase() || order); while (by.has(key)) key += '+'; }
      by.set(key, {key, base, tel, name, dept, email, at, last: at, order}); return;
    }
    merged.push(name);
    const newer = at !== null && had.last !== null ? at >= had.last : true;
    if (newer) { had.email = email || had.email; had.last = at; }
    if (at !== null && (had.at === null || at < had.at)) had.at = at;
  });
  const list = [...by.values()];
  if (list.length && !noTime) list.sort((a, b) => a.at - b.at || a.order - b.order);
  else if (list.length) notes.push('신청 시각을 읽지 못한 줄이 있어 표에 적힌 순서대로 순번을 매겼습니다.');
  if (twins.size) notes.push(`같은 부서·이름이 따로 있습니다(${[...twins].join(', ')}). 같은 사람인지 확인하세요.`);
  if (noName) notes.push(`이름이 없는 ${noName}줄은 뺐습니다.`);
  const bad = list.filter(p => !rcMailOk(p.email)).length;
  if (bad) notes.push(`메일 주소를 확인할 사람이 ${bad}명 있습니다.`);
  return {list: list.map(({key, name, dept, email}) => ({key, name, dept, email})), merged, notes, error: list.length ? '' : '신청자가 없습니다.'};
}

/** 정원과 손으로 고른 값(picks[key]: 'in'|'out')으로 선정·대기를 정한다. 손으로 선정한 사람이 먼저 자리를 차지한다. */
export function rcSelect(list, capacity, picks = {}) {
  const cap = parseInt(String(capacity ?? '').replace(/[,\s]/g, ''), 10) || 0, forced = list.filter(p => picks[p.key] === 'in').length;
  let left = cap ? Math.max(0, cap - forced) : Infinity;
  const rows = list.map((p, i) => {
    let sel = picks[p.key] === 'in';
    if (!sel && picks[p.key] !== 'out' && left > 0) { sel = true; left--; }
    return {...p, no: i + 1, sel};
  });
  const selected = rows.filter(r => r.sel).length;
  return {rows, selected, waiting: rows.length - selected, over: cap ? Math.max(0, selected - cap) : 0};
}

export const RC_HITS = 50;
/** 직원 검색 결과와 대조. {state: 'same'|'differs'|'many'|'dept'|'none', email: 그룹웨어 주소} */
export function rcMatch(person, hits) {
  const named = (hits || []).filter(h => rcFlat(h.name) === rcFlat(person.name) && rcMailOk(h.email));
  if (!named.length) return {state: 'none', email: ''};
  const mine = String(person.email || '').toLowerCase(), exact = named.find(h => h.email.toLowerCase() === mine);
  if (exact) return {state: 'same', email: exact.email};
  const dept = rcFlat(person.dept), inDept = named.filter(h => dept && rcFlat(h.dept) === dept);
  const pool = [...new Set((inDept.length ? inDept : named).map(h => h.email))];
  if (pool.length > 1 || (hits || []).length >= RC_HITS) return {state: 'many', email: ''}; // 검색 결과가 잘렸으면 다른 동명이인이 있을 수 있다
  return {state: inDept.length ? 'differs' : 'dept', email: pool[0]};
}

/** 안내 메일의 제목과 본문 줄. 제목에 있는 행사명은 본문에서 되풀이하지 않는다. */
export function rcLetter(form, kind, me = '') {
  const f = form || {}, one = v => String(v || '').trim(), lines = v => String(v || '').split('\n').map(x => x.trim().replace(/^[-·•]\s*/, '')).filter(Boolean);
  const wait = kind === 'wait', title = one(f.title);
  const subject = `[안내] ${title ? title + ' ' : ''}참가자 ${wait ? '대기' : '선정'} 안내`;
  const body = ['안녕하세요.', `${one(me) || '담당자'}입니다.`, ''];
  if (wait) body.push('신청 인원이 정원을 넘어 대기자로 안내드립니다.', '자리가 나면 신청 순서대로 다시 연락드리겠습니다.', '');
  else {
    body.push('참가자로 선정되어 안내드립니다.', '');
    let n = 0;
    if (one(f.when)) body.push(`${++n}. 일시: ${one(f.when)}`);
    if (one(f.where)) body.push(`${++n}. 장소: ${one(f.where)}`);
    for (const [label, v] of [['사전 준비', f.prep], ['유의사항', f.care]]) if (lines(v).length) body.push(`${++n}. ${label}`, ...lines(v).map(x => ` - ${x}`));
    if (n) body.push('');
    body.push('참석이 어려운 분은 미리 알려 주세요.');
  }
  if (one(f.ask)) body.push(`문의: ${one(f.ask)}`);
  body.push('감사합니다.');
  return {subject, body: body.join('\n')};
}
