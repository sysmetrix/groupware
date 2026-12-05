// 화면 조각의 HTML 템플릿에서 그룹웨어 글자를 이스케이프 없이 끼워 넣는 곳 찾기 (R1 5단계).
// 템플릿 문자열(`…`)을 직접 읽어, 글자 부분에 HTML 태그가 있는 템플릿 안의 ${…} 가운데
// 그룹웨어에서 온 값으로 보이는 것(제목·이름·본문·부서 같은 필드)을 esc() 같은 안전한 함수 없이 넣은 곳을 돌려준다.
// 정밀 파서가 아니므로 '의심 목록'이다(보안 보장이 아니라 실수를 막는 검사). 확인한 예외는 같은 줄 끝에 /* esc-ok: 이유 */ 를 적는다.
// 한계(R1 독립 검토): 다른 이름의 변수로 옮긴 값, 구조분해, 문자열 이어 붙인 innerHTML, 주소(href·src) 검증(esc 는 javascript: 주소를 막지 못함)은 보지 못한다.
// 그룹웨어 주소는 collector.browser.js 와 openUrl 이 출처를 확인한다.

// 끝 속성이 그룹웨어 글자 필드인 값(뒤에 문자열 다듬기만 붙은 것 포함). x.title.map(…)·x.name.length 처럼 다른 속성·메서드로 이어지면 세지 않는다.
export const UNTRUSTED_FIELD = /(?<![\w$])(?:[\w$]+(?:\??\.[\w$]+|\[[^\]]*\])*)\??\.(title|subject|name|body|dept|deptName|sender|senderName|drafter|drafterName|docNo|fromName|content|memo|desc|writer|summary|empName|userName|compName|place|location|fileName|reason|note|snippet|label|text|kw|keyword)\b(?!\s*\??\.(?!(?:slice|trim|trimStart|trimEnd|substring|substr|replace|replaceAll|padStart|padEnd|toUpperCase|toLowerCase)\b)[\w$]|\s*\(|\s*\[)/;
// 파일별로 그룹웨어에서 오지 않는다고 확인한 값(이유를 함께 적는다).
export const TRUSTED_VALUES = {
  'attendance/work-hours.js': ['w.label'], // R.workHoursMonth 가 만든 'N주차'
};
// 이 함수를 거친 값은 안전하다(이스케이프, 숫자·날짜 서식).
export const SAFE_FNS = ['esc', 'escAttr', 'hl', 'chatRich', 'encodeURIComponent', 'Number', 'fmtDays', 'won', 'moneyKo', 'ordKo', 'dday', 'minToHm', 'kstText', 'CSS.escape'];
// 인자를 스스로 이스케이프하는 화면 도우미(파일별). 새로 더하면 그 도우미 안에서 esc() 하는지 확인하고 이유를 적는다.
export const ESCAPING_HELPERS = {
  'budget/expense.js': ['expField', 'cp'], // expField 는 val·ph 를 esc() 한다(label 은 고정 문구만 넘긴다), cp 는 둘 다 esc()
  'home/home-view.js': ['row'], // key·text 를 esc() 한다(v·tone·act 는 화면 코드가 만든 값만 넘긴다)
};
/** expr 에서 안전한 함수 호출(괄호 짝까지)을 지운다. */
export function stripSafeCalls(expr, names) {
  let out = '', i = 0;
  const re = new RegExp('(?<![\\w$.])(?:' + names.map(n => n.replace(/[.$]/g, m => '\\' + m)).join('|') + ')\\s*\\(', 'y');
  while (i < expr.length) {
    re.lastIndex = i;
    if (re.test(expr)) { let j = re.lastIndex, d = 1; while (j < expr.length && d) { if (expr[j] === '(') d++; else if (expr[j] === ')') d--; j++; } out += ' 0 '; i = j; continue; }
    out += expr[i++];
  }
  return out;
}

/** 템플릿 문자열 목록: {start, end, text(글자 부분만), holes:[{start, end, expr}]} */
export function templates(src) {
  const out = [];
  const stack = [];
  let i = 0;
  const n = src.length;
  const skipString = q => { let j = i + 1; while (j < n && src[j] !== q) { if (src[j] === '\\') j++; if (src[j] === '\n') break; j++; } i = j + 1; };
  const readTemplate = () => {
    const t = {start: i, text: '', holes: []};
    i++;
    while (i < n) {
      const c = src[i];
      if (c === '\\') { t.text += src.slice(i, i + 2); i += 2; continue; }
      if (c === '`') { i++; break; }
      if (c === '$' && src[i + 1] === '{') {
        const hs = i + 2; i += 2; let depth = 1;
        while (i < n && depth) {
          const d = src[i];
          if (d === '`') { readTemplate(); continue; }
          if (d === "'" || d === '"') { skipString(d); continue; }
          if (d === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') i++; continue; }
          if (d === '/' && src[i + 1] === '*') { const e = src.indexOf('*/', i + 2); i = e < 0 ? n : e + 2; continue; }
          if (d === '{') depth++; else if (d === '}') depth--;
          i++;
        }
        t.holes.push({start: hs, end: i - 1, expr: src.slice(hs, i - 1)});
        t.text += '\u0000';
        continue;
      }
      t.text += c; i++;
    }
    t.end = i;
    out.push(t);
  };
  while (i < n) {
    const c = src[i];
    if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') i++; continue; }
    if (c === '/' && src[i + 1] === '*') { const e = src.indexOf('*/', i + 2); i = e < 0 ? n : e + 2; continue; }
    if (c === "'" || c === '"') { skipString(c); continue; }
    if (c === '`') { readTemplate(); continue; }
    i++;
  }
  return out;
}

const isHtml = text => /<\/?[a-z][\w-]*[\s>\/]|<\w[^>]*=/i.test(text);

/** 이스케이프 없이 HTML 에 들어가는 그룹웨어 값 후보. parts: [{file, raw}] */
export function unescapedHoles(parts) {
  const out = [];
  for (const p of parts) {
    const lines = p.raw.split('\n');
    for (const t of templates(p.raw)) {
      if (!isHtml(t.text)) continue;
      for (const h of t.holes) {
        const expr = h.expr.trim();
        if (expr.includes('`')) continue; // 안쪽 템플릿은 따로 본다
        let rest = stripSafeCalls(expr, [...SAFE_FNS, ...(ESCAPING_HELPERS[p.file] || [])]).replace(/[\w$.?]+\s*(?:===|!==|==|!=)\s*[\w$.?]+|[\w$.?]+\s*(?:===|!==|==|!=)\s*(['"`])[^'"`]*\1/g, ' 0 ');
        for (const v of TRUSTED_VALUES[p.file] || []) rest = rest.split(v).join(' 0 ');
        if (!UNTRUSTED_FIELD.test(rest)) continue;
        if (/^[^?]*\?[^:]*:/.test(rest) && !UNTRUSTED_FIELD.test(rest.replace(/^[^?]*\?/, ''))) continue; // 조건에만 쓰임
        const line = p.raw.slice(0, h.start).split('\n').length;
        if (/esc-ok:/.test(lines[line - 1])) continue;
        out.push({file: p.file, line, expr: expr.slice(0, 120)});
      }
    }
  }
  return out;
}

/** innerHTML·outerHTML·insertAdjacentHTML 에 그룹웨어 값을 이스케이프 없이 바로 넣는 곳. */
export function unescapedAssignments(parts) {
  const out = [];
  for (const p of parts) p.raw.split('\n').forEach((l, i) => {
    if (/esc-ok:/.test(l)) return;
    for (const mm of l.matchAll(/(?:innerHTML|outerHTML)\s*\+?=\s*([^;`]{1,200})|insertAdjacentHTML\([^,]+,\s*([^;`]{1,200})/g)) {
      const rhs = (mm[1] || mm[2] || '').trim();
      if (!rhs || /^['"`]/.test(rhs)) continue;
      if (UNTRUSTED_FIELD.test(stripSafeCalls(rhs, [...SAFE_FNS, ...(ESCAPING_HELPERS[p.file] || [])]))) out.push({file: p.file, line: i + 1, expr: rhs.slice(0, 120)});
    }
  });
  return out;
}
