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

const rcPad = n => String(n).padStart(2, '0');
const rcIso = (y, m, d) => { const x = new Date(Date.UTC(y, m - 1, d)); return x.getUTCMonth() === m - 1 && x.getUTCDate() === d ? `${y}-${rcPad(m)}-${rcPad(d)}` : ''; };
/** 'YYYY-MM-DD'를 '1. 24.(일)'로. */
export function rcDay(s) {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(String(s || ''));
  return m ? `${+m[2]}. ${+m[3]}.(${'일월화수목금토'[new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay()]})` : '';
}
// 해를 적지 않은 날짜는 교육일과 같은 해로 보되, 교육일보다 뒤가 되면 전해로 본다.
const rcBefore = (month, day, start) => { if (!start) return ''; const y = +start.slice(0, 4), v = rcIso(y, month, day); return v > start ? rcIso(y - 1, month, day) : v; };

/**
 * 모집 게시글 글(화면에서 읽거나 붙여 넣은 것)에서 모집 정보를 뽑는다. 찾은 칸만 돌려준다.
 * 첨부·댓글 아래는 읽지 않는다.
 */
export function rcNotice(text) {
  const lines = String(text || '').split('\n').map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const cut = lines.findIndex(x => /^(첨부 ?파일|댓글)/.test(x));
  if (cut >= 0) lines.length = cut;
  const out = {}, put = (k, v) => { const s = String(v || '').trim(); if (s && !out[k]) out[k] = s; };
  const head = lines.find(x => /(모집|참가자|참여자).*(안내|공고)/.test(x) && x.length < 90);
  if (head) put('title', head.replace(/^\[[^\]]*\]\s*/, '').replace(/\s*(참가|참여|수강|교육)?\s*(직원|인원|자|생)?\s*모집.*$/, '').replace(/\s*(참가자|참여자).*$/, '').replace(/[『』「」《》"']/g, ' ').replace(/\s+/g, ' '));
  // 같은 낱말로 시작하는 안내 문장은 건너뛰고, 값의 모양이 맞는 첫 줄을 쓴다.
  const value = (re, ok) => {
    for (let i = 0; i < lines.length; i++) {
      const m = re.exec(lines[i]);
      if (!m) continue;
      const v = (m[1] || '').replace(/^[:：\s]+/, '') || lines[i + 1] || '';
      if (ok(v)) return v;
    }
    return '';
  };
  const plain = v => !/(니다|세요|바람|바랍니다)\.?$/.test(v) && !/^(일 ?정|일 ?시|장 ?소|대 ?상|인 ?원|내 ?용|문 ?의)$/.test(v);
  const label = words => new RegExp(`^(?:[-·•○▶□◦]\\s*)?(?:${words})(?=$|\\s|[:：])(.*)$`);
  put('when', value(label('일 ?정|일 ?시|교육 ?일[정시]|행사 ?일[정시]'), v => /\d{1,2}\s*[.월]/.test(v)));
  put('where', value(label('장 ?소|교육 ?장소|행사 ?장소'), plain));
  const who = value(label('대 ?상|모집 ?인원|인 ?원|정 ?원'), v => /\d{1,4}\s*명/.test(v));
  put('cap', (/(\d{1,4})\s*명/.exec(who) || [])[1]);
  put('ask', value(label('문 ?의|문의처'), plain));
  const section = re => {
    const from = lines.findIndex(x => re.test(x)), got = [];
    for (let i = from + 1; from >= 0 && i < lines.length && !/^(\d{1,2}\.\s(?!\d)|문 ?의|붙임|(사전 ?준비|준비 ?사항|유의 ?사항|참고 ?사항|신청 ?방법)$)/.test(lines[i]); i++) got.push(lines[i].replace(/^[-·•○▶□◦]\s*/, ''));
    return got.slice(0, 8).join('\n');
  };
  put('prep', section(/^(\d{1,2}\.\s*)?(사전 ?준비|준비 ?사항|준비물)$/));
  put('care', section(/^(\d{1,2}\.\s*)?(유의 ?사항|참고 ?사항)$/));
  const day = /(\d{4})\.\s*(\d{1,2})\.\s*(\d{1,2})\.?\s*(?:\([^)]*\))?(?:\s*[~∼～-]\s*(?:(\d{4})\.\s*)?(?:(\d{1,2})\.\s*)?(\d{1,2})\.)?/.exec(out.when || '');
  if (day) {
    put('start', rcIso(+day[1], +day[2], +day[3]));
    let end = day[6] ? rcIso(+(day[4] || day[1]), +(day[5] || day[2]), +day[6]) : '';
    if (end && end < out.start && !day[4]) end = rcIso(+day[1] + 1, +(day[5] || day[2]), +day[6]); // 해를 넘기는 일정
    put('end', end || out.start);
  }
  const prep = out.prep || '';
  const until = /(?:(\d{4})\.\s*)?(\d{1,2})\.\s*(\d{1,2})\.\s*(?:\([^)]*\))?\s*까지/.exec(prep);
  if (until) put('preDue', until[1] ? rcIso(+until[1], +until[2], +until[3]) : rcBefore(+until[2], +until[3], out.start));
  const open = /(?:학습|수강)\s*기간\s*[:：]?\s*(?:(\d{4})\.\s*)?(\d{1,2})\.\s*(\d{1,2})\./.exec(prep);
  if (open) put('preStart', open[1] ? rcIso(+open[1], +open[2], +open[3]) : rcBefore(+open[2], +open[3], out.start));
  return out;
}

/** 게시글에서 읽은 값 중 넣을 것. keep(같은 모집의 명단이 있음)이면 이미 적은 칸은 지키고 다른 칸 이름을 held 로 돌려준다(늘린 정원이 되돌아가지 않게). */
export function rcMerge(form, info, keep) {
  const apply = {}, held = [];
  for (const [k, v] of Object.entries(info || {})) {
    if (keep && String(form?.[k] || '') && form[k] !== v) held.push(k); else apply[k] = v;
  }
  return {apply, held};
}

/** 모집 일정에서 만들 할 일. 지난 날은 빼고, 주말이면 미리 할 일은 앞 금요일, 뒤에 할 일은 다음 월요일로 옮긴다. */
export function rcTodos(form, today = '') {
  const f = form || {}, title = String(f.title || '').trim();
  const at = (base, add, dir) => {
    const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(String(base || ''));
    if (!m) return '';
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3] + add));
    while (d.getUTCDay() % 6 === 0) d.setUTCDate(d.getUTCDate() + dir);
    return d.toISOString().slice(0, 10);
  };
  if (!title) return [];
  return [['start', f.preStart, 0, 1, '선수과목 수강 안내'], ['remind', f.preDue, -2, -1, '선수과목 미이수자 안내'], ['check', f.preDue, 0, 1, '선수과목 이수 확인'],
    ['ready', f.start, -1, -1, '교육 전 안내·준비 확인'], ['report', f.end || f.start, 7, 1, '교육 결과보고']]
    .map(([id, base, add, dir, label]) => ({id, due: at(base, add, dir), title: `${title} ${label}`.slice(0, 100), key: `rc:${id}:${rcFlat(title).slice(0, 30)}`}))
    .filter(x => x.due && x.due >= today);
}

/**
 * 받은 메일에서 선정자의 회신을 찾는다. rows: [{key,name,addrs:[]}], mails: [{uid,box,from,fromEmail,subject,date,attach}]
 * 제목에 행사명이 있어야 한다. 보낸 주소가 있으면 주소로만, 없으면(검색 결과) 이름이 명단(대기 포함)에서 하나뿐이고 보낸 안내 제목의 회신일 때만 맞춘다.
 */
export function rcReplies(rows, mails, title, sent) {
  const t = rcFlat(title), subjects = [].concat(sent).map(rcFlat).filter(Boolean), out = {};
  if (t.length < 2) return out;
  const names = rows.map(r => rcFlat(r.name));
  for (const r of rows) {
    const addrs = (r.addrs || []).map(a => String(a || '').toLowerCase()).filter(Boolean), name = rcFlat(r.name);
    const hits = (mails || []).filter(m => {
      if (/^(sent|drafts|trash|spam)$|보낸|임시|휴지|스팸/i.test(m.box || '')) return false;
      const s = rcFlat(m.subject);
      if (m.fromEmail) return addrs.includes(String(m.fromEmail).toLowerCase()) && s.includes(t);
      return subjects.some(x => s.includes(x)) && rcFlat(m.from) === name && names.filter(n => n === name).length === 1;
    }).sort((a, b) => Number(!!b.attach) - Number(!!a.attach) || String(b.date || '').localeCompare(String(a.date || '')));
    if (hits[0]) out[r.key] = {uid: String(hits[0].uid || ''), box: String(hits[0].box || ''), date: String(hits[0].date || '').slice(0, 10), attach: hits[0].attach === undefined ? null : !!hits[0].attach};
  }
  return out;
}

/** 안내 메일의 제목과 본문 줄. 제목에 있는 행사명은 본문에서 되풀이하지 않는다. */
export function rcLetter(form, kind, me = '') {
  const f = form || {}, one = v => String(v || '').trim(), lines = v => String(v || '').split('\n').map(x => x.trim().replace(/^[-·•]\s*/, '')).filter(Boolean);
  const wait = kind === 'wait', remind = kind === 'remind', title = one(f.title);
  const subject = `[안내] ${title ? title + ' ' : ''}${remind ? '선수과목 이수 확인 요청' : `참가자 ${wait ? '대기' : '선정'} 안내`}`;
  const body = ['안녕하세요.', `${one(me) || '담당자'}입니다.`, ''];
  if (remind) {
    const todo = lines(f.prep).filter(x => /이수|과목|수강|수료/.test(x));
    body.push('선수과목 이수가 확인되지 않아 다시 안내드립니다.', rcDay(f.preDue) ? `${rcDay(f.preDue)}까지 이수하고 수료 화면을 회신해 주세요.` : '이수하신 뒤 수료 화면을 회신해 주세요.', '');
    if (todo.length) body.push(...todo.map(x => ` - ${x}`), '');
    body.push('이미 회신하셨다면 알려 주세요.');
  } else if (wait) body.push('신청 인원이 정원을 넘어 대기자로 안내드립니다.', '자리가 나면 신청 순서대로 다시 연락드리겠습니다.', '');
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
