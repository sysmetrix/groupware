// GW 비서 · 반복 작업 기록기의 순수 판정(단계 이름, 정리, 민감한 값, 바뀌는 값, 가져오기 검사, 오류 문구).
// DOM 과 저장소를 쓰지 않는다. 화면과 실행은 src/live/wc/safety/recorder.js 가 맡는다.

export const RC_MAX_STEPS = 300;
export const RC_MAX_CHARS = 200000;
export const RC_TYPES = ['click', 'dblclick', 'type', 'select', 'pick', 'check', 'key', 'canvasClick', 'confirm', 'assert', 'waitFor'];
const RC_BY = ['data', 'aria', 'placeholder', 'label', 'text', 'css', 'comp'];
const RC_FIELDS = ['type', 'select', 'pick'];

const rcTrim = s => String(s ?? '').replace(/\s+/g, ' ').trim();
const rcCut = (s, n) => { const t = rcTrim(s); return t.length > n ? t.slice(0, n - 1) + '…' : t; };

/** 사람이 읽는 대상 이름. 칸은 이름표 → 안내 글 → aria 순, 단추는 보이는 글자. 모르면 ''. */
export function rcTargetName(step) {
  if (!step) return '';
  const sel = Array.isArray(step.selectors) ? step.selectors : [];
  const by = k => { const c = sel.find(x => x && x.by === k); return c ? rcTrim(c.value) : ''; };
  if (step.cell) return rcCut(step.cell.h, 30);
  if (step.rich) return '본문';
  const field = RC_FIELDS.includes(step.type) || step.focus;
  const name = field ? rcTrim(step.name) || by('comp') || by('label') || by('placeholder') || by('aria') : rcTrim(step.label) || by('text') || by('aria') || (step.near ? `${rcTrim(step.near)} 고르기` : by('label'));
  const side = {from: ' 시작', to: ' 끝'}[step.side] || '';
  return rcCut(name.replace(/[*:：]+$/, ''), 30 - side.length) + (name ? side : '');
}

/** 표의 줄을 부르는 이름: 내용이 있으면 앞의 두 값, 없으면 순번. */
export function rcRowName(cell) {
  const r = cell && cell.row; if (!r) return '';
  const v = (r.keys || []).filter(k => k[1] !== '순번').slice(0, 2).map(k => k[2]);
  return v.length ? rcCut(v.join(' · '), 40) : r.last ? '마지막 줄' : `${r.i + 1}번째 줄`;
}
function rcCellText(s) {
  const c = s.cell, row = rcRowName(c), named = !!(c.row && c.row.keys && c.row.keys.length), h = rcTrim(c.h);
  if (c.kind === 'all') return `표의 줄 모두 ${s.checked ? '선택' : '선택 해제'}`;
  if (c.kind === 'head') return `표의 ‘${h}’ 머리글 누르기`;
  if (s.type === 'check') return `표에서 ${named ? `‘${row}’ 줄` : row} ${s.checked ? '선택' : '선택 해제'}`;
  if (s.type === 'pick') return `표 ${named ? `‘${row}’ 줄` : row}의 ‘${h}’ 고르기`;
  if (s.type === 'type') return `표 ${named ? `‘${row}’ 줄` : row}의 ‘${h}’ 칸에 입력`;
  if (s.part === 'button') return `표 ${named ? `‘${row}’ 줄` : row}의 ‘${h}’ 고르기 단추 누르기`;
  return `표에서 ${named ? `‘${row}’ 줄` : row}${named ? '' : `의 ‘${h}’ 칸`} ${s.type === 'dblclick' ? '두 번 ' : ''}누르기`;
}

/** 단계 한 줄: what(무엇을 하는지), value(넣는 값, 없으면 ''), ask(실행 전에 꼭 묻는 단계인지). */
export function rcStepText(step) {
  if (!step) return {what: '', value: '', ask: false};
  if (step.type === 'confirm') { const n = step.nextAction ? rcStepText(step.nextAction) : {what: '계속할지 확인', value: ''}; return {...n, ask: true}; }
  const n = rcTargetName(step), q = n ? `‘${n}’` : '';
  const text = step.cell ? rcCellText(step) : {
    click: step.focus ? `${q || '입력'} 칸 누르기` : q ? `${q} 누르기` : '이름 없는 단추 누르기',
    dblclick: q ? `${q} 두 번 누르기` : '이름 없는 자리 두 번 누르기',
    type: step.rich ? '본문에 입력' : q ? `${q} 칸에 입력` : '입력 칸에 입력',
    select: q ? `${q} 고르기` : '목록에서 고르기',
    pick: q ? `${q} 고르기` : '목록에서 고르기',
    check: `${q || '선택 칸'} ${step.checked ? '켜기' : '끄기'}`,
    key: `${step.ctrlKey ? 'Ctrl+' : ''}${step.key === 'Escape' ? 'Esc' : rcTrim(step.key) || '알 수 없는'} 키 누르기`,
    canvasClick: `표에서 기록한 자리 ${step.dbl ? '두 번 ' : ''}누르기`,
    assert: `‘${rcCut(step.expectText, 30)}’ 글자가 있는지 확인`,
    waitFor: q ? `${q} 나올 때까지 기다리기` : '화면이 나올 때까지 기다리기',
  }[step.type] || '알 수 없는 단계';
  const value = step.type === 'type' || step.type === 'pick' ? String(step.value ?? '') : step.type === 'select' ? rcTrim(step.label || step.value) : '';
  return {what: step.win ? `새 창에서 ${text}` : text, value: step.day && !rcVarOf(step.value) ? rcDayName(step.day) : value, ask: false};
}

const rcSame = (a, b) => !!(a && b) && (a.win || 0) === (b.win || 0) && JSON.stringify(a.cell ? [a.cell, a.part] : 0) === JSON.stringify(b.cell ? [b.cell, b.part] : 0) && JSON.stringify(a.frame || []) === JSON.stringify(b.frame || []) && JSON.stringify((a.selectors || [])[0] || null) === JSON.stringify((b.selectors || [])[0] || null);

/** 기록하며 생긴 군더더기를 줄인다: 같은 칸에 이어 친 글자는 한 단계로, 두 번 누르기 앞의 한 번 누르기는 뺀다. */
export function rcTidy(steps) {
  const out = [], src = steps || [];
  for (let i = 0; i < src.length; i++) {
    let s = src[i];
    const p = out[out.length - 1], next = src[i + 1];
    if (s.focus) { // 입력 칸을 누른 것: 글을 넣으려던 것이면 빼고, 눌러야 목록·달력이 열리는 칸이면 남긴다
      const opens = next && ['click', 'dblclick'].includes(next.type) && !next.focus && ['li', 'a', 'div', 'span', 'td'].includes(((next.selectors || [])[0] || {}).tag);
      if (!s.ro && !opens) continue;
      s = {...s, opt: true};
    }
    if (s.cell && s.type === 'click') { let j = i + 1; const id = x => JSON.stringify([x.win || 0, x.frame || [], x.cell.id, x.cell.sig, x.cell.nth, x.cell.f, (x.cell.row || {}).i]), near = x => x && x.cell && id(x) === id(s); while (near(src[j]) && ['click', 'dblclick'].includes(src[j].type)) j++; if (near(src[j]) && ['type', 'pick'].includes(src[j].type)) continue; if (j > i + 1 && src[i + 1].type === 'click' && src[i + 1].part === s.part) continue; } // 같은 칸을 거듭 누른 것은 한 번만 // 값을 넣으려고 그 칸을 누른 것
    if (p && rcSame(p, s)) {
      if (s.type === 'type' && p.type === 'type') { out[out.length - 1] = {...s, ...(p.selectors ? {selectors: p.selectors} : {})}; continue; }
      if (s.type === 'pick' && p.type === 'pick') { out[out.length - 1] = s; continue; }
      if (s.type === 'select' && p.type === 'select') { out[out.length - 1] = s; continue; }
      if (s.type === 'dblclick' && p.type === 'click') { out[out.length - 1] = s; continue; }
      if (s.type === 'canvasClick' && s.dbl && p.type === 'canvasClick' && !p.dbl && Math.abs(p.rx - s.rx) < .02 && Math.abs(p.ry - s.ry) < .02) { out[out.length - 1] = s; continue; }
    }
    out.push(s);
  }
  return out.map((s, i) => ({...s, id: `s${i + 1}`}));
}

const rcLuhn = d => { let n = 0; for (let i = 0; i < d.length; i++) { let x = +d[d.length - 1 - i]; if (i % 2) { x *= 2; if (x > 9) x -= 9; } n += x; } return n % 10 === 0; };
/** 저장하면 안 되는 값인가. 종류 이름을 돌려주고, 아니면 ''. */
export function rcSecretKind(step) {
  if (!step || !RC_FIELDS.includes(step.type)) return '';
  const v = String(step.value ?? ''), name = rcTargetName(step);
  if (!v || rcVarOf(v)) return '';
  if (/주민(?:등록)?\s*번호|외국인\s*등록/.test(name) || /(?:^|\D)\d{6}\s?-\s?[1-8]\d{6}(?!\d)/.test(v) || /^\d{6}[1-8]\d{6}$/.test(v.trim())) return '주민등록번호';
  if (/비밀\s*번호|패스워드|password/i.test(name)) return '비밀번호';
  if (/계좌/.test(name) && /\d{6,}/.test(v.replace(/[\s-]/g, ''))) return '계좌번호';
  const card = v.replace(/[\s-]/g, '');
  if (/^\d{15,16}$/.test(card) && (/카드/.test(name) || (/^\d{4}[\s-]\d{4}[\s-]\d{4}[\s-]\d{3,4}$/.test(v.trim()) && rcLuhn(card)))) return '카드번호';
  return '';
}

/** 값 전체가 바뀌는 값({{이름}})이면 그 이름, 아니면 ''. */
export function rcVarOf(value) { const m = /^\{\{\s*([^{}]+?)\s*\}\}$/.exec(String(value ?? '')); return m ? m[1] : ''; }
export const rcVarClean = s => rcCut(String(s ?? '').replace(/[{}]/g, ' '), 30);

const rcEach = (steps, fn) => { for (const s of steps || []) { fn(s); if (s && s.nextAction) fn(s.nextAction); } };
/** 실행할 때 물어볼 값들. [{name, secret, options}] 처음 나온 순서. */
export function rcVars(steps) {
  const map = new Map();
  rcEach(steps, s => {
    for (const src of [s.value, s.expectText]) for (const m of String(src ?? '').matchAll(/\{\{\s*([^{}]+?)\s*\}\}/g)) {
      const cur = map.get(m[1]) || {name: m[1], secret: false, options: null};
      if (s.secret) cur.secret = true;
      if (s.day) { cur.day = s.day; cur.like = s.like; }
      if (['select', 'pick'].includes(s.type) && Array.isArray(s.options) && s.options.length && !cur.options) cur.options = s.options;
      map.set(m[1], cur);
    }
  });
  return [...map.values()];
}
/** 이 단계에 붙일 이름. 칸 이름을 쓰고, 이미 있으면 뒤에 번호를 붙인다. */
export function rcVarName(steps, step, base = '') {
  const used = new Set(rcVars(steps).map(v => v.name)), b = rcVarClean(base || rcTargetName(step)) || '값';
  if (!used.has(b)) return b;
  for (let i = 2; ; i++) if (!used.has(`${b} ${i}`)) return `${b} ${i}`;
}

// 줄표가 없으면 앞 여섯 자리가 날짜일 때만 본다(문서 id 같은 열세 자리 숫자와 가르기 위해).
const RC_RRN = /(?<!\d)(?:\d{6}\s?-\s?|\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01]))[1-8]\d{6}(?!\d)/;
// 글자 안에 계좌·카드번호처럼 긴 번호가 있는가(구분 기호를 빼고 10자리 이상).
const rcLongNumber = t => (String(t ?? '').replace(/(?<!\d)(?:19|20)\d{2}[-./]\d{2}[-./]\d{2}(?!\d)/g, '~').match(/\d[\d\s-]{8,}\d/g) || []).some(x => x.replace(/\D/g, '').length >= 10);
/** 저장·내보내기 전에 늘 거친다(m 을 고친다): 고정값과 최근에 넣은 값에서 민감한 것을 지우고, 실행할 때 입력받게 바꾼다. 지운 종류를 돌려준다. */
export function rcScrub(m) {
  const hidden = [], vars = m.vars || (m.vars = {});
  rcEach(m.steps, s => {
    if (!s) return;
    const v = rcVarOf(s.value), kind = rcSecretKind(v ? {...s, value: vars[v]} : s);
    if (kind && v) { s.secret = true; delete s.options; hidden.push(kind); }
    else if (kind) { s.value = ''; s.value = `{{${rcVarName(m.steps, s, kind)}}}`; s.secret = true; delete s.options; if (s.type === 'select') s.label = ''; hidden.push(kind); }
    if (s.options && (/계좌|주민|카드\s*번호/.test(rcTargetName(s)) || s.options.some(o => rcLongNumber(o[0]) || rcLongNumber(o[1])))) delete s.options; // 지금 고른 값이 아니어도 목록에 계좌번호가 들어 있을 수 있다
    if (RC_RRN.test(JSON.stringify([s.label, s.options, ['select', 'pick'].includes(s.type) ? s.value : '', s.expectText, s.near, s.like]))) { s.label = ''; delete s.options; delete s.near; delete s.like; if (['select', 'pick'].includes(s.type)) s.value = ''; if (s.expectText) s.expectText = ''; hidden.push('주민등록번호'); }
    if (Array.isArray(s.selectors) && s.selectors.some(c => c && RC_RRN.test(c.value))) { const keep = s.selectors.filter(c => c && !RC_RRN.test(c.value)); s.selectors = keep.length ? keep : [{by: 'text', value: '(지운 값)', tag: '*', nth: 0}]; hidden.push('주민등록번호'); }
  });
  rcEach(m.steps, s => { const r = s && s.cell && s.cell.row; if (r && Array.isArray(r.keys) && r.keys.some(k => RC_RRN.test(k[2]))) { r.keys = r.keys.filter(k => !RC_RRN.test(k[2])); hidden.push('주민등록번호'); } });
  for (const v of rcVars(m.steps)) if (v.secret) delete vars[v.name];
  if (RC_RRN.test(m.name || '')) m.name = '이름 없는 작업';
  if (m.screen && RC_RRN.test(m.screen.title || '')) m.screen.title = '그룹웨어 화면';
  return [...new Set(hidden)];
}
/**
 * 새 창의 번호를 남은 단계 기준으로 다시 매긴다. 기록 중 잘못 열었다 닫은 창이 번호를 차지하면 실행할 때 다른 창을 찾는다.
 * base: 이어서 기록할 때 이미 열려 있던 창의 수(그 번호는 그대로 둔다).
 */
export function rcWins(steps, base = 0) {
  const map = new Map(), to = w => { if (w <= base) return w; if (!map.has(w)) map.set(w, base + map.size + 1); return map.get(w); };
  const one = s => { if (!s) return; if (s.win) s.win = to(s.win); if (s.opens) { to(+s.opens); s.opens = true; } };
  for (const s of steps) { one(s); one(s.nextAction); }
  return steps;
}
/** 기록을 마칠 때: 정리하고 민감한 값을 지운다. {steps, hidden: [종류]} */
export function rcFinish(raw, base = 0) { const m = {steps: rcWins(rcTidy(raw), base), vars: {}}, hidden = rcScrub(m); return {steps: m.steps, hidden}; }

/** 실행 중 오류를 사람이 읽는 말로. 다음에 할 일을 함께 적는다. */
export function rcErrorText(raw, step) {
  const t = String(raw ?? '');
  const c = step && (step.type === 'confirm' ? step.nextAction : step);
  if (/표에서 줄을 찾지/.test(t)) return `표에서 ‘${rcRowName(c && c.cell)}’ 줄을 찾지 못했습니다. 목록의 조회 기간이나 조건이 기록할 때와 같은지 확인해 주세요.`;
  if (/표를 찾지/.test(t)) return '화면에서 표를 찾지 못했습니다. 기록할 때와 같은 화면인지 확인해 주세요.';
  if (/새 창이 막혔/.test(t)) return '브라우저가 새 창을 막았습니다. 주소창 오른쪽의 팝업 차단 표시를 눌러 허용한 뒤 다시 실행해 주세요.';
  if (/같은 새 창이 여러/.test(t)) return '같은 화면의 새 창이 여러 개 열려 있습니다. 쓸 창 하나만 남기고 다시 시도해 주세요.';
  if (/다른 새 창/.test(t)) return '기록할 때와 다른 창이 열렸습니다. 필요한 창을 연 뒤 다시 시도해 주세요.';
  if (/새 창이 열리지/.test(t)) return '새 창이 열리지 않았습니다. 앞 단계에서 창이 열렸는지 확인해 주세요.';
  if (/고를 항목이 없/.test(t)) return `‘${rcTargetName(c)}’ 목록에 ‘${rcCut(c && c.value, 30)}’ 항목이 없습니다. 직접 고른 뒤 이어 가세요.`;
  if (/요소를 찾지 못/.test(t)) { const s = step && step.type === 'confirm' ? step.nextAction : step, n = rcTargetName(s); return `${n ? `화면에서 ‘${n}’ ${s && (RC_FIELDS.includes(s.type) || s.focus) ? '칸을' : '자리를'}` : '이 단계의 자리를 화면에서'} 찾지 못했습니다. 기록할 때와 같은 화면인지 확인해 주세요.`; }
  if (/입력 확인 실패/.test(t)) return '값을 넣었지만 화면에 남지 않았습니다. 그 칸이 잠겨 있거나 받는 형식이 다를 수 있습니다.';
  if (/검증 실패/.test(t)) return '기대한 글자가 화면에 없습니다.';
  if (/화면이 새로 열렸/.test(t)) return '그룹웨어 화면이 새로 열렸습니다. 화면을 확인한 뒤 다시 시도하세요.';
  if (/화면이 바뀌어/.test(t)) return '확인하는 사이 화면이 바뀌어 누르지 않았습니다.';
  return rcCut(t, 160) || '알 수 없는 이유로 멈췄습니다.';
}

/** 날짜처럼 생긴 값인가. {y, m, d(없으면 0), sep} 또는 null */
export function rcDayLike(v) {
  const t = /^(\d{4})([-./]?)(\d{2})(?:\2(\d{2}))?$/.exec(String(v ?? '').trim());
  if (!t || +t[1] < 2000 || +t[1] > 2099 || +t[3] < 1 || +t[3] > 12 || (t[4] && (+t[4] < 1 || +t[4] > 31))) return null;
  return {y: +t[1], m: +t[3], d: t[4] ? +t[4] : 0, sep: t[2]};
}
export const RC_DAYS = [['today', '실행하는 날'], ['tomorrow', '실행한 다음 날'], ['first', '실행하는 달 1일'], ['last', '실행하는 달 말일'], ['month', '실행하는 달'], ['prev', '실행하는 달의 지난달']];
export const rcDayName = k => (RC_DAYS.find(x => x[0] === k) || [])[1] || '';
export const rcDayKinds = v => { const t = rcDayLike(v); return t ? RC_DAYS.filter(x => ['month', 'prev'].includes(x[0]) === !t.d) : []; };
/** 실행하는 날(한국 시간)을 기준으로 한 날짜. 모양은 기록한 값(like)을 따른다. */
export function rcDayValue(kind, like, now) {
  const t = rcDayLike(like); if (!t || !rcDayName(kind)) return String(like ?? '');
  const k = new Date(now + 9 * 36e5), y = k.getUTCFullYear(), m = k.getUTCMonth(), d = k.getUTCDate();
  const r = new Date({today: Date.UTC(y, m, d), tomorrow: Date.UTC(y, m, d + 1), first: Date.UTC(y, m, 1), last: Date.UTC(y, m + 1, 0), month: Date.UTC(y, m, 1), prev: Date.UTC(y, m - 1, 1)}[kind]);
  const p = n => String(n).padStart(2, '0');
  return [r.getUTCFullYear(), p(r.getUTCMonth() + 1), ...(t.d ? [p(r.getUTCDate())] : [])].join(t.sep);
}
/** 실행 직전: 실행일 기준 날짜를 실제 값으로 바꾼 단계들. */
export function rcResolve(steps, now) { return steps.map(s => (s.day && !rcVarOf(s.value) ? {...s, value: rcDayValue(s.day, s.like || s.value, now), day: ''} : s)); }
/** 엑셀에서 붙여 넣은 글을 줄 단위 값으로. vars: [{name, options}]. 첫 줄이 칸 이름과 같으면 뺀다. 빈 칸은 지킨다. {rows: [[값…]], error} */
export function rcRows(text, vars) {
  const list = vars.map(v => (typeof v === 'string' ? {name: v} : v)), names = list.map(v => v.name);
  let rows = String(text ?? '').replace(/\r\n?/g, '\n').split('\n').filter(l => l.trim()).map(l => l.split('\t').map(x => x.trim()));
  if (rows.length && names.every((n, i) => rows[0][i] === n)) rows = rows.slice(1);
  if (!rows.length) return {rows: [], error: ''};
  if (rows.length > 100) return {rows: [], error: '한 번에 100줄까지 넣을 수 있습니다.'};
  for (let r = 0; r < rows.length; r++) {
    if (rows[r].length !== names.length) return {rows: [], error: `${r + 1}번째 줄의 칸이 ${rows[r].length}개입니다. ${names.length}개(${names.join(', ')})로 맞춰 주세요.`};
    for (let c = 0; c < names.length; c++) {
      const o = list[c].options; if (!o || !o.length) continue;
      const hit = o.find(x => x[0] === rows[r][c]) || o.find(x => x[1] === rows[r][c]);
      if (!hit) return {rows: [], error: `${r + 1}번째 줄의 ‘${names[c]}’ 값 ‘${rcCut(rows[r][c], 20)}’은 고를 수 있는 항목이 아닙니다.`};
      rows[r][c] = hit[0];
    }
  }
  return {rows, error: ''};
}

const rcStr = (v, n) => String(v ?? '').slice(0, n);
function rcStepIn(s, nested) {
  if (!s || typeof s !== 'object' || !RC_TYPES.includes(s.type)) throw new Error('허용되지 않은 단계 종류가 있습니다');
  const o = {type: s.type};
  const frame = Array.isArray(s.frame) ? s.frame : [];
  if (frame.length > 8 || !frame.every(x => Number.isInteger(x) && x >= 0 && x < 100)) throw new Error('단계의 화면 위치가 올바르지 않습니다');
  o.frame = [...frame];
  if (s.type === 'confirm') {
    if (nested) throw new Error('확인 단계가 겹쳐 있습니다');
    if (s.nextAction) o.nextAction = rcStepIn(s.nextAction, true);
    return o;
  }
  if (s.win !== undefined) { if (!Number.isInteger(s.win) || s.win < 0 || s.win > 9) throw new Error('단계의 창 번호가 올바르지 않습니다'); if (s.win) { o.win = s.win; if (s.wk) o.wk = rcStr(s.wk, 200); } }
  if (s.cell) {
    const c = s.cell, r = c.row;
    if (!['click', 'dblclick', 'type', 'pick', 'check'].includes(s.type) || !['data', 'check', 'all', 'head'].includes(c.kind) || !/^[\w.$-]{0,80}$/.test(String(c.f ?? '')) || (['data', 'check'].includes(c.kind) && !(r && Number.isInteger(r.i) && r.i >= 0 && r.i < 100000))) throw new Error('표의 칸 정보가 올바르지 않습니다');
    o.cell = {id: rcStr(c.id, 120), sig: rcStr(c.sig, 400), nth: Number.isInteger(c.nth) && c.nth >= 0 ? c.nth : 0, f: rcStr(c.f, 80), h: rcStr(c.h, 60), kind: c.kind};
    if (r) o.cell.row = {i: r.i, last: !!r.last, keys: (Array.isArray(r.keys) ? r.keys : []).slice(0, 6).filter(k => Array.isArray(k) && /^[\w.$-]{1,80}$/.test(String(k[0]))).map(k => [String(k[0]), rcStr(k[1], 60), rcStr(k[2], 80)])};
    if (s.part === 'button') o.part = 'button';
  }
  const sel = Array.isArray(s.selectors) ? s.selectors : [];
  if ((!sel.length && !o.cell) || sel.length > 12) throw new Error('누르거나 입력할 자리가 없는 단계가 있습니다');
  if (sel.length) o.selectors = sel.map(c => {
    if (!c || !RC_BY.includes(c.by) || typeof c.value !== 'string' || !c.value || c.value.length > 600) throw new Error('단계의 자리 정보가 올바르지 않습니다');
    const tag = c.tag === undefined ? '*' : String(c.tag);
    if (!/^(?:\*|[a-z][a-z0-9-]{0,40})$/.test(tag)) throw new Error('단계의 자리 정보가 올바르지 않습니다');
    return {by: c.by, value: c.value, tag, nth: Number.isInteger(c.nth) && c.nth >= 0 ? c.nth : 0, ...(c.v === 2 ? {v: 2} : {})};
  });
  if (s.label !== undefined) o.label = rcStr(s.label, 60);
  if (s.value !== undefined) o.value = rcStr(s.value, 20000);
  if (s.expectText !== undefined) o.expectText = rcStr(s.expectText, 500);
  for (const k of ['secret', 'opt', 'opens', 'focus', 'ro', 'rich']) if (s[k]) o[k] = true;
  if (s.near) o.near = rcStr(s.near, 40);
  if (s.name) o.name = rcStr(s.name, 40);
  if (['from', 'to'].includes(s.side)) o.side = s.side;
  if (rcDayName(s.day) && rcDayLike(s.like)) { o.day = s.day; o.like = rcStr(s.like, 10); }
  if (s.type === 'check') o.checked = !!s.checked;
  if (s.type === 'key') { o.key = rcStr(s.key, 20); o.ctrlKey = !!s.ctrlKey; }
  if (s.type === 'canvasClick') { for (const k of ['rx', 'ry']) { const n = Number(s[k]); if (!(n >= 0 && n <= 1)) throw new Error('표에서 누를 자리가 올바르지 않습니다'); o[k] = n; } o.dbl = !!s.dbl; }
  if (Array.isArray(s.options)) o.options = s.options.slice(0, 80).filter(x => Array.isArray(x)).map(x => [rcStr(x[0], 200), rcStr(x[1], 80)]);
  if (Number.isFinite(s.timeoutMs)) o.timeoutMs = Math.min(30000, Math.max(500, s.timeoutMs));
  return o;
}
/** 내보낸 기록 글자를 검사해 알려진 칸만 옮긴다. 올바르지 않으면 이유를 담은 오류를 던진다. */
export function rcImport(text) {
  const t = String(text ?? '').replace(/^\uFEFF/, '').trim();
  if (!t) throw new Error('내용이 비어 있습니다');
  if (t.length > RC_MAX_CHARS) throw new Error('기록 파일이 너무 큽니다(최대 200KB)');
  let m; try { m = JSON.parse(t); } catch { throw new Error('기록기에서 내보낸 파일이 아닙니다'); }
  if (!m || typeof m !== 'object' || !Array.isArray(m.steps) || !m.steps.length) throw new Error('단계가 없는 파일입니다');
  if (m.steps.length > RC_MAX_STEPS) throw new Error(`${RC_MAX_STEPS}단계를 넘는 기록은 가져올 수 없습니다`);
  const steps = m.steps.map((s, i) => ({...rcStepIn(s, false), id: `s${i + 1}`}));
  const vars = {};
  for (const v of rcVars(steps)) if (!v.secret && m.vars && typeof m.vars === 'object' && Object.hasOwn(m.vars, v.name)) vars[v.name] = rcStr(m.vars[v.name], 20000);
  const out = {version: '1.1', name: rcCut(m.name, 60) || '가져온 기록', screen: m.screen && typeof m.screen === 'object' && rcTrim(m.screen.title) ? {title: rcCut(m.screen.title, 80)} : null, vars, steps, imported: true};
  rcScrub(out);
  return out;
}
/** 내보낼 글자. 화면 주소, 최근에 넣은 값, 실행 기록은 뺀다. */
export function rcExport(src) {
  const m = JSON.parse(JSON.stringify(src)); rcScrub(m);
  return JSON.stringify({version: '1.1', name: m.name, screen: m.screen && m.screen.title ? {title: m.screen.title} : undefined, steps: m.steps}, null, 2);
}

/** 지금 화면이 기록한 화면과 같은가: 'none'(열린 화면 없음) · 'same'(주소가 같음) · 'title'(이름만 같음) · 'other' · 'unknown'(기록에 화면 정보가 없음). */
export function rcScreenState(saved, now) {
  if (!now) return 'none';
  if (!saved || !(saved.url || saved.title)) return 'unknown';
  if (saved.url && saved.url === now.url) return saved.at && now.at && saved.at !== now.at ? 'title' : 'same'; // 주소는 같아도 화면 안에서 다른 메뉴로 옮겨 갔을 수 있다
  return rcTrim(saved.title) && rcTrim(saved.title) === rcTrim(now.title) ? 'title' : 'other';
}
