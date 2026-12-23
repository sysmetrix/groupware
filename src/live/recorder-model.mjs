// GW 비서 · 반복 작업 기록기의 순수 판정(단계 이름, 정리, 민감한 값, 바뀌는 값, 가져오기 검사, 오류 문구).
// DOM 과 저장소를 쓰지 않는다. 화면과 실행은 src/live/wc/safety/recorder.js 가 맡는다.

export const RC_MAX_STEPS = 300;
export const RC_MAX_CHARS = 200000;
export const RC_TYPES = ['click', 'dblclick', 'type', 'select', 'check', 'key', 'canvasClick', 'confirm', 'assert', 'waitFor'];
const RC_BY = ['data', 'aria', 'placeholder', 'label', 'text', 'css'];

const rcTrim = s => String(s ?? '').replace(/\s+/g, ' ').trim();
const rcCut = (s, n) => { const t = rcTrim(s); return t.length > n ? t.slice(0, n - 1) + '…' : t; };

/** 사람이 읽는 대상 이름. 칸은 이름표 → 안내 글 → aria 순, 단추는 보이는 글자. 모르면 ''. */
export function rcTargetName(step) {
  if (!step) return '';
  const sel = Array.isArray(step.selectors) ? step.selectors : [];
  const by = k => { const c = sel.find(x => x && x.by === k); return c ? rcTrim(c.value) : ''; };
  const field = ['type', 'select'].includes(step.type);
  const name = field ? by('label') || by('placeholder') || by('aria') : rcTrim(step.label) || by('text') || by('aria') || by('label');
  return rcCut(name.replace(/[*:：]+$/, ''), 30);
}

/** 단계 한 줄: what(무엇을 하는지), value(넣는 값, 없으면 ''), ask(실행 전에 꼭 묻는 단계인지). */
export function rcStepText(step) {
  if (!step) return {what: '', value: '', ask: false};
  if (step.type === 'confirm') { const n = step.nextAction ? rcStepText(step.nextAction) : {what: '계속할지 확인', value: ''}; return {...n, ask: true}; }
  const n = rcTargetName(step), q = n ? `‘${n}’` : '';
  const text = {
    click: q ? `${q} 누르기` : '이름 없는 단추 누르기',
    dblclick: q ? `${q} 두 번 누르기` : '이름 없는 자리 두 번 누르기',
    type: q ? `${q} 칸에 입력` : '입력 칸에 입력',
    select: q ? `${q} 고르기` : '목록에서 고르기',
    check: `${q || '선택 칸'} ${step.checked ? '켜기' : '끄기'}`,
    key: `${step.ctrlKey ? 'Ctrl+' : ''}${step.key === 'Escape' ? 'Esc' : rcTrim(step.key) || '알 수 없는'} 키 누르기`,
    canvasClick: `표에서 기록한 자리 ${step.dbl ? '두 번 ' : ''}누르기`,
    assert: `‘${rcCut(step.expectText, 30)}’ 글자가 있는지 확인`,
    waitFor: q ? `${q} 나올 때까지 기다리기` : '화면이 나올 때까지 기다리기',
  }[step.type] || '알 수 없는 단계';
  const value = step.type === 'type' ? String(step.value ?? '') : step.type === 'select' ? rcTrim(step.label || step.value) : '';
  return {what: text, value, ask: false};
}

const rcSame = (a, b) => !!(a && b) && JSON.stringify(a.frame || []) === JSON.stringify(b.frame || []) && JSON.stringify((a.selectors || [])[0] || null) === JSON.stringify((b.selectors || [])[0] || null);

/** 기록하며 생긴 군더더기를 줄인다: 같은 칸에 이어 친 글자는 한 단계로, 두 번 누르기 앞의 한 번 누르기는 뺀다. */
export function rcTidy(steps) {
  const out = [];
  for (const s of steps || []) {
    const p = out[out.length - 1];
    if (p && rcSame(p, s)) {
      if (s.type === 'type' && p.type === 'type') { out[out.length - 1] = {...s, selectors: p.selectors}; continue; }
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
  if (!step || step.type !== 'type') return '';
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
      if (s.type === 'select' && Array.isArray(s.options) && s.options.length && !cur.options) cur.options = s.options;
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
/** 저장·내보내기 전에 늘 거친다(m 을 고친다): 고정값과 최근에 넣은 값에서 민감한 것을 지우고, 실행할 때 입력받게 바꾼다. 지운 종류를 돌려준다. */
export function rcScrub(m) {
  const hidden = [], vars = m.vars || (m.vars = {});
  rcEach(m.steps, s => {
    if (!s) return;
    const v = rcVarOf(s.value), kind = rcSecretKind(v ? {...s, value: vars[v]} : s);
    if (kind && v) { s.secret = true; hidden.push(kind); }
    else if (kind) { s.value = ''; s.value = `{{${rcVarName(m.steps, s, kind)}}}`; s.secret = true; hidden.push(kind); }
    if (RC_RRN.test(JSON.stringify([s.label, s.options, s.type === 'select' ? s.value : '', s.expectText]))) { s.label = ''; delete s.options; if (s.type === 'select') s.value = ''; if (s.expectText) s.expectText = ''; hidden.push('주민등록번호'); }
    if (Array.isArray(s.selectors) && s.selectors.some(c => c && RC_RRN.test(c.value))) { const keep = s.selectors.filter(c => c && !RC_RRN.test(c.value)); s.selectors = keep.length ? keep : [{by: 'text', value: '(지운 값)', tag: '*', nth: 0}]; hidden.push('주민등록번호'); }
  });
  for (const v of rcVars(m.steps)) if (v.secret) delete vars[v.name];
  if (RC_RRN.test(m.name || '')) m.name = '이름 없는 작업';
  if (m.screen && RC_RRN.test(m.screen.title || '')) m.screen.title = '그룹웨어 화면';
  return [...new Set(hidden)];
}
/** 기록을 마칠 때: 정리하고 민감한 값을 지운다. {steps, hidden: [종류]} */
export function rcFinish(raw) { const m = {steps: rcTidy(raw), vars: {}}, hidden = rcScrub(m); return {steps: m.steps, hidden}; }

/** 실행 중 오류를 사람이 읽는 말로. 다음에 할 일을 함께 적는다. */
export function rcErrorText(raw, step) {
  const t = String(raw ?? '');
  if (/요소를 찾지 못/.test(t)) { const s = step && step.type === 'confirm' ? step.nextAction : step, n = rcTargetName(s); return `${n ? `화면에서 ‘${n}’ ${s && ['type', 'select'].includes(s.type) ? '칸을' : '자리를'}` : '이 단계의 자리를 화면에서'} 찾지 못했습니다. 기록할 때와 같은 화면인지 확인해 주세요.`; }
  if (/입력 확인 실패/.test(t)) return '값을 넣었지만 화면에 남지 않았습니다. 그 칸이 잠겨 있거나 받는 형식이 다를 수 있습니다.';
  if (/검증 실패/.test(t)) return '기대한 글자가 화면에 없습니다.';
  if (/화면이 새로 열렸/.test(t)) return '그룹웨어 화면이 새로 열렸습니다. 화면을 확인한 뒤 다시 시도하세요.';
  if (/화면이 바뀌어/.test(t)) return '확인하는 사이 화면이 바뀌어 누르지 않았습니다.';
  return rcCut(t, 160) || '알 수 없는 이유로 멈췄습니다.';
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
  const sel = Array.isArray(s.selectors) ? s.selectors : [];
  if (!sel.length || sel.length > 12) throw new Error('누르거나 입력할 자리가 없는 단계가 있습니다');
  o.selectors = sel.map(c => {
    if (!c || !RC_BY.includes(c.by) || typeof c.value !== 'string' || !c.value || c.value.length > 600) throw new Error('단계의 자리 정보가 올바르지 않습니다');
    const tag = c.tag === undefined ? '*' : String(c.tag);
    if (!/^(?:\*|[a-z][a-z0-9-]{0,40})$/.test(tag)) throw new Error('단계의 자리 정보가 올바르지 않습니다');
    return {by: c.by, value: c.value, tag, nth: Number.isInteger(c.nth) && c.nth >= 0 ? c.nth : 0, ...(c.v === 2 ? {v: 2} : {})};
  });
  if (s.label !== undefined) o.label = rcStr(s.label, 60);
  if (s.value !== undefined) o.value = rcStr(s.value, 20000);
  if (s.expectText !== undefined) o.expectText = rcStr(s.expectText, 500);
  if (s.secret) o.secret = true;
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
