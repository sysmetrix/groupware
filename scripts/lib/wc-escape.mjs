// 화면 조각의 HTML 템플릿에서 그룹웨어 글자를 이스케이프 없이 끼워 넣는 곳 찾기 (R1 5단계).
// 템플릿 문자열(`…`)을 직접 읽어, 글자 부분에 HTML 태그가 있는 템플릿 안의 ${…} 가운데
// 그룹웨어에서 온 값으로 보이는 것(제목·이름·본문·부서 같은 필드)을 esc() 같은 안전한 함수 없이 넣은 곳을 돌려준다.
// 정밀 파서가 아니므로 '의심 목록'이다(보안 보장이 아니라 실수를 막는 검사). 확인한 예외는 같은 줄 끝에 /* esc-ok: 이유 */ 를 적는다.
// 한계(R1 독립 검토): 다른 이름의 변수로 옮긴 값, 구조분해, 문자열 이어 붙인 innerHTML, 주소(href·src) 검증(esc 는 javascript: 주소를 막지 못함)은 보지 못한다.
// 그룹웨어 주소는 collector.browser.js 와 openUrl 이 출처를 확인한다.

// 끝 속성이 그룹웨어 글자 필드인 값(뒤에 문자열 다듬기만 붙은 것 포함). x.title.map(…)·x.name.length 처럼 다른 속성·메서드로 이어지면 세지 않는다.
import {parseFragment, walk, code as printCode} from './js-ast.mjs';

export const UNTRUSTED_FIELD = /(?<![\w$])(?:[\w$]+(?:\??\.[\w$]+|\[[^\]]*\])*)\??\.(title|subject|name|body|dept|deptName|sender|senderName|drafter|drafterName|docNo|fromName|content|memo|desc|writer|summary|empName|userName|compName|place|location|fileName|reason|note|snippet|label|text|kw|keyword)\b(?!\s*\??\.(?!(?:slice|trim|trimStart|trimEnd|substring|substr|replace|replaceAll|padStart|padEnd|toUpperCase|toLowerCase)\b)[\w$]|\s*\(|\s*\[)/;
// 파일별로 그룹웨어에서 오지 않는다고 확인한 값(이유를 함께 적는다).
export const TRUSTED_VALUES = {
  'attendance/work-hours.js': ['w.label'], // R.workHoursMonth 가 만든 'N주차'
  'work/detail-pane.js': ['info.body'], // paneInfo() 가 esc() 로 만든 HTML 조각
};
// 이 함수를 거친 값은 안전하다(이스케이프, 숫자·날짜 서식).
export const SAFE_FNS = ['esc', 'escAttr', 'hl', 'chatRich', 'encodeURIComponent', 'Number', 'fmtDays', 'won', 'moneyKo', 'ordKo', 'dday', 'minToHm', 'kstText', 'CSS.escape'];
// 인자를 스스로 이스케이프하는 화면 도우미(파일별). 새로 더하면 그 도우미 안에서 esc() 하는지 확인하고 이유를 적는다.
export const ESCAPING_HELPERS = {
  'core/fav.js': ['favField', 'segBar', 'favHowName'], // favField 는 이름표·id·값·안내 글을, segBar(core/shell.js)는 이름·값·제목을 모두 esc() 한다. favHowName 은 R.FAV_HOWS 의 고정 글자
  'work/approval-mail.js': ['natPickHtml'], // native-tools.js 의 고르기 칸: 번호와 제목을 모두 esc() 한다(natBox)
  'monitor/monitor.js': ['peekText', 'chip'], // peekText 는 본문·메모를, chip(동작, 값, 글자)은 값과 글자를 esc() 한다(이 파일에 선언)
  'budget/expense.js': ['expField', 'cp'], // expField 는 val·ph 를 esc() 한다(label 은 고정 문구만 넘긴다), cp 는 둘 다 esc()
  'budget/budget-home.js': ['budgetPinBtn'], // budget.js 의 별 단추: 사업·과목 코드와 이름을 모두 esc() 한다
  'schedule/resource.js': ['segBar'], // segBar 는 값·이름·건수·제목을 모두 esc() 한다(그대로 넣는 pre 는 이 파일에서 쓰지 않는다)
  'report/report-editor.js': ['segBar'], // segBar 는 값·이름을 모두 esc() 한다(프리셋·편집 방식 고정 항목만 전달)
  'report/report-dash.js': ['segBar'], // segBar 는 값·이름을 모두 esc() 한다(내 업무·우리 부서 고정 항목만 전달)
  'todo/editor.js': ['todoMemoLinksHtml'], // 주소·라벨·설명을 모두 esc() 한다(그룹웨어 주소와 바깥 http(s) 주소만 통과)
  'home/home-view.js': ['row'], // key·text 를 esc() 한다(v·tone·act 는 화면 코드가 만든 값만 넘긴다)
  'policy/modes.js': ['polPin', 'polFacLinks', 'go'], // polPin 은 kind·src·name·date·url 을 모두 esc() 한다(근거 담기 단추의 data-* 값). go(tab, label)는 둘 다 esc() 한다(현장 탭 이름은 주제 표의 고정 글자)
  'policy/kyci.js': ['polPin'], // polPin 은 값을 모두 esc() 한다(자료 이름·기관·주소)
  'policy/facility.js': ['polPin', 'go'], // polPin 은 값을 모두 esc(), go(주소, 글자, 이름)는 셋 다 esc() 한다
  'policy/youth.js': ['polPin', 'polFacLinks', 'polFacDetail', 'polCertDetail', 'kv'], // kv(항목, 값)는 둘 다 esc() 한다
  'policy/dash.js': ['polPin'], // polPin 은 값을 모두 esc() 한다(v1.122 대시보드의 새 자료 줄)
  'policy/insight.js': ['polPin'], // polPin 은 값을 모두 esc() 한다(분석 모음의 목록 줄)
  'policy/board.js': ['polPin', 'polPre'], // polPin 은 값을 모두 esc(), polPre 는 이름·날짜·주소·설명을 모두 esc() 한다(주소는 파서가 https 호스트만 남긴 값) // modes.js 의 같은 도우미
  'policy/policy.js': ['polPin', 'chip', 'segBar'], // segBar(core/shell.js)는 이름·값·건수를 모두 esc() 한다. chip(id, 이름, 건수)은 셋 다 esc() 한다(공모 대상·분야 단추). polPin 은 modes.js 의 같은 도우미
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
      if (!rhs) continue;
      // 따옴표 글자는 지우고 나머지(이어 붙인 값)를 본다: el.innerHTML = '<b>' + x.title + '</b>' 도 잡는다(R2).
      const code = rhs.replace(/(['"])(?:\\.|(?!\1)[^\\])*\1/g, "''");
      if (UNTRUSTED_FIELD.test(stripSafeCalls(code, [...SAFE_FNS, ...(ESCAPING_HELPERS[p.file] || [])]))) out.push({file: p.file, line: i + 1, expr: rhs.slice(0, 120)});
    }
  });
  return out;
}

// ---------- R2: 구문 트리로 보는 검사(범위 인식) ----------
// 글자로 보는 검사(위)의 한계였던 '다른 이름의 변수로 옮긴 값'을 범위까지 따라간다: const t = x.title; … `<b>${t}</b>`
// 같은 이름의 매개변수나 다른 함수의 변수와 헷갈리지 않는다(Terser 의 범위 분석).
const HTML_TEXT = /<\/?[a-z][\w-]*[\s>\/]|<\w[^>]*=/i;
const templateText = n => n.segments.filter(x => x.TYPE === 'TemplateSegment').map(x => x.raw || x.value || '').join('\u0000');
function untrustedCode(src, safe) {
  let c = src.replace(/(['"])(?:\\.|(?!\1)[^\\])*\1/g, "''");
  c = stripSafeCalls(c, safe).replace(/[\w$.?]+\s*(?:===|!==|==|!=)\s*[\w$.?'"]+/g, ' 0 ');
  return UNTRUSTED_FIELD.test(c);
}
export function unescapedAst(parts) {
  const out = [];
  for (const p of parts) {
    let ast;
    try { ast = parseFragment(p.raw); } catch (e) { out.push({file: p.file, line: 0, expr: '구문을 읽지 못함: ' + e.message}); continue; }
    const safe = [...SAFE_FNS, ...(ESCAPING_HELPERS[p.file] || [])];
    const trusted = TRUSTED_VALUES[p.file] || [];
    const lines = p.raw.split('\n');
    const inits = new Map(); // 선언 기호 → 초깃값
    walk(ast, n => { if (n.TYPE === 'VarDef' && n.name && n.value && /^Symbol/.test(n.name.TYPE)) inits.set(n.name, n.value); });
    // 나중 대입(let t = ''; t = x.title)도 값의 출처로 본다(R2 독립 검토).
    const later = new Map(); // 정의 → [값]
    walk(ast, n => { if (n.TYPE === 'Assign' && n.left.TYPE === 'SymbolRef' && n.left.definition && n.left.definition()) { const d = n.left.definition(); if (!later.has(d)) later.set(d, []); later.get(d).push(n.right); } });
    const FIELD = new Set(UNTRUSTED_FIELD.source.match(/\(title\|[^)]*\)/)[0].slice(1, -1).split('|'));
    const STR_METHODS = new Set(['slice', 'trim', 'trimStart', 'trimEnd', 'substring', 'substr', 'replace', 'replaceAll', 'padStart', 'padEnd', 'toUpperCase', 'toLowerCase', 'concat', 'at', 'repeat']);
    const calleeName = c => (c.TYPE === 'SymbolRef' ? c.name : c.TYPE === 'Dot' && c.expression && c.expression.TYPE === 'SymbolRef' ? c.expression.name + '.' + c.property : c.TYPE === 'Dot' ? c.property : '');
    // 값이 그룹웨어 글자를 이스케이프 없이 담을 수 있으면 그 까닭(짧은 코드), 아니면 ''.
    const tainted = (node, depth = 0) => {
      if (!node || depth > 4) return '';
      const T = node.TYPE;
      // 태그 없는 템플릿은 값을 그대로 옮기므로 안을 본다(태그 있는 템플릿은 그 자리에서 따로 검사한다).
      if (T === 'TemplateString') { if (HTML_TEXT.test(templateText(node))) return ''; for (const e of node.segments) if (e.TYPE !== 'TemplateSegment') { const t = tainted(e, depth + 1); if (t) return t; } return ''; }
      if (/^(String|Number|True|False|Null|Undefined|Arrow|Function|Object|RegExp|NaN|Infinity|Boolean)$/.test(T)) return '';
      if (T === 'UnaryPrefix' || T === 'UnaryPostfix') return '';
      if (T === 'Conditional') return tainted(node.consequent, depth + 1) || tainted(node.alternative, depth + 1);
      if (T === 'Binary') {
        if (node.operator === '+') return tainted(node.left, depth + 1) || tainted(node.right, depth + 1);
        if (/^(\|\||\?\?)$/.test(node.operator)) return tainted(node.left, depth + 1) || tainted(node.right, depth + 1);
        if (node.operator === '&&') return tainted(node.right, depth + 1);
        return '';
      }
      if (T === 'Sequence') return tainted(node.expressions[node.expressions.length - 1], depth + 1);
      if (T === 'Array') { for (const e of node.elements) { const t = tainted(e, depth + 1); if (t) return t; } return ''; }
      if (T === 'Dot' || T === 'Sub' || T === 'DotHash') {
        const prop = T === 'Dot' ? node.property : T === 'Sub' && node.property && node.property.TYPE === 'String' ? node.property.value : '';
        if (FIELD.has(prop)) { let c = ''; try { c = printCode(node); } catch {} return trusted.some(v => c === v) ? '' : c.slice(0, 100); }
        return '';
      }
      if (T === 'SymbolRef') {
        const d = node.definition && node.definition();
        const o = d && d.orig && d.orig[0];
        const init = o && o.TYPE !== 'SymbolFunarg' && inits.get(o);
        for (const v of [init, ...((d && later.get(d)) || [])]) { if (!v) continue; const t = tainted(v, depth + 1); if (t) return `${node.name} ← ${t}`; }
        return '';
      }
      if (T === 'Call') {
        const name = calleeName(node.expression);
        const isSafe = safe.includes(name) || (safe.includes(name.split('.').pop()) && name.split('.')[0] === 'CSS');
        // 안전한 이름이라도 매개변수·let·var 로 가려졌거나, 공용 도우미(SAFE_FNS)를 조각 안쪽 범위에서 다시 선언했으면 믿지 않는다.
        // 파일별 도우미(ESCAPING_HELPERS)는 그 파일 안에 선언돼 있는 것이 정상이다.
        const shadowed = isSafe && node.expression.TYPE === 'SymbolRef' && (() => {
          const d = node.expression.definition && node.expression.definition(); const o = d && d.orig && d.orig[0];
          if (!o || d.undeclared) return false;
          if (/^(SymbolFunarg|SymbolLet|SymbolVar|SymbolCatch)$/.test(o.TYPE)) return true;
          if ((ESCAPING_HELPERS[p.file] || []).includes(name)) return false;
          const sc = d.scope; return !(sc && sc.name && sc.name.name === 'boot');
        })();
        if (isSafe && !shadowed) return '';
        if (shadowed) { for (const a of node.args) { const t = tainted(a, depth + 1); if (t) return t; } return ''; }
        if (node.expression.TYPE === 'Dot' && STR_METHODS.has(node.expression.property)) return tainted(node.expression.expression, depth + 1);
        if (node.expression.TYPE === 'Dot' && node.expression.property === 'join') return tainted(node.expression.expression, depth + 1);
        if (/^(String)$/.test(name)) return tainted(node.args[0], depth + 1);
        return ''; // 다른 함수가 만든 값은 그 함수 안의 템플릿에서 따로 검사한다
      }
      return '';
    };
    const add = (node, why) => {
      const line = node.start ? node.start.line : 0;
      if (lines[line - 1] && /esc-ok:/.test(lines[line - 1])) return;
      out.push({file: p.file, line, expr: why});
    };
    // HTML 로 넣는 자리: 템플릿이면 태그가 없어도 모든 ${…} 를 본다(태그 있는 템플릿은 아래에서 이미 봄), 아니면 값 전체를 본다.
    const sink = (n, v) => {
      if (v.TYPE === 'TemplateString') { if (HTML_TEXT.test(v.segments.filter(x => x.TYPE === 'TemplateSegment').map(x => x.raw || x.value || '').join('\u0000'))) return; for (const e of v.segments) if (e.TYPE !== 'TemplateSegment') { const t = tainted(e); if (t) add(e, t); } return; }
      const t = tainted(v); if (t) add(n, t);
    };
    walk(ast, n => {
      if (n.TYPE === 'TemplateString') {
        const text = n.segments.filter(x => x.TYPE === 'TemplateSegment').map(x => x.raw || x.value || '').join('\u0000');
        if (!HTML_TEXT.test(text)) return;
        for (const e of n.segments) if (e.TYPE !== 'TemplateSegment') { const t = tainted(e); if (t) add(e, t); }
      } else if (n.TYPE === 'Assign' && n.left && /^(innerHTML|outerHTML)$/.test(n.left.TYPE === 'Dot' ? n.left.property : n.left.TYPE === 'Sub' && n.left.property && n.left.property.TYPE === 'String' ? n.left.property.value : '')) {
        sink(n, n.right);
      } else if (n.TYPE === 'Call' && n.expression && n.expression.TYPE === 'Dot' && n.expression.property === 'insertAdjacentHTML' && n.args[1]) {
        sink(n, n.args[1]);
      }
    });
  }
  return out;
}

// ---------- R2: 주소 속성(href·src·action) ----------
// esc() 는 javascript: 같은 주소를 막지 못한다. 그래서 주소 속성에 값을 넣는 곳은 출처를 확인한 식만 허용하고, 새로 생기면 하네스가 멈춘다.
// 늘릴 때는 그 값이 어디서 확인되는지(같은 출처·https 그룹웨어 하위 도메인 등) 이유를 함께 적는다.
export const URL_ATTR_OK = {
  'core/fav-icon.js': [/^esc\(src\)$/], // src 는 favIcoSrc() 값만: 넣어 둔 data:image/svg+xml, 재단 로고, R.favIconOk 를 통과한 PNG 자료, R.favIconSite 가 만든 https://…/favicon.ico
  'core/fav.js': [/^esc\(f\.url\)$/], // 사용자가 넣은 즐겨찾기 주소: favList() 의 R.favClean 이 http·https 만 남긴다(새 탭으로 여는 링크)
  'core/views.js': [/^esc\(viewUrl\(/], // 업무센터 화면 주소(같은 출처 ?gw-view=)
  'work/detail-pane.js': [/^esc\(paneHref\)$/, /^esc\(paneUrlSafe\(/], // paneUrlSafe: 같은 출처·https 그룹웨어 하위 도메인·내부 Synap 만 통과(띄우는 자리에서 확인)
  'work/mail-pane.js': [/^esc\(paneUrlSafe\(/], // 메일 처리 창(detail-pane.js 에서 옮김, v1.173): 같은 paneUrlSafe 를 거친다
  'schedule/gcal.js': [/^esc\(gcalUrl\(/], // https://calendar.google.com 고정
  'chat/ui.js': [/^esc\(f\.href\)$/], // 대용량 첨부: 수집기가 https 그룹웨어 하위 도메인만 남긴다
  'schedule/gsync.js': [/^esc\(["']https:\/\/calendar\.google\.com\//], // 고정 주소 + encodeURIComponent
  'policy/connect.js': [/^esc\(href\)$/], // href 는 POL_SOURCES 표의 고정 https 주소(data.go.kr·open.assembly.go.kr 발급 안내)만
  'policy/policy-home.js': [/^esc\(href\)$/],
  'policy/modes.js': [/^esc\(x\.url\)$/, /^esc\(x\.u\)$/],
  'policy/local-stat.js': [/^esc\(x\.url\)$/, /^esc\(b\.url\)$/], // v1.279 R.POLICY_BC_STATS·R.POLICY_BC_BUDGET 에 적어 둔 상수 주소(부천시 통계·예산 누리집, KOSIS)
  'policy/dash.js': [/^esc\(r\.url\)$/, /^esc\(x\.url\)$/, /^esc\(yf\.url\)$/], // yf.url 은 R.POLICY_BC_YOUTH_FAC 의 상수 주소. // r.url 은 입법예고 줄(파서가 허용 호스트만 남긴 주소), x.url 은 R.policyNewItems 가 만든 값(법률안·청원·보고서·정부 발표의 같은 파서 주소)
  'policy/insight.js': [/^esc\(x\.url\)$/], // x.url 은 법률안 고정 주소, 입법예고 파서가 허용 호스트만 남긴 주소, R.policyPastRows 가 https 만 남긴 주소
  'policy/board.js': [/^esc\(x\.url\)$/], // x.url 은 R.policyBoard·R.policyAllFeed 가 만든 값(법률안·법령은 고정 https 주소, 나머지는 파서가 허용 호스트만 남긴 주소)
  'policy/field.js': [/^esc\(l\.u\)$/, /^esc\(src\.page\)$/, /^esc\(map\)$/], // l.u 는 R.POLICY_LINKS·R.policyStatUrl 의 고정 https 주소(2026-12-11 응답 확인한 공식 누리집·KOSIS 검색), src.page 는 R.POLICY_LIVE 의 data.go.kr 활용신청 주소, map 은 R.policyMapUrl(카카오맵 고정 주소 + encodeURIComponent)
  'policy/kyci.js': [/^esc\(kyDoc\)$/, /^esc\(kyUrl\)$/],
  'policy/facility.js': [/^esc\(u\)$/, /^esc\(kyUrl\)$/, /^esc\(kyMap\)$/], // u 는 go() 인자(R.policyMapUrl 카카오맵 고정 주소 또는 R.policySafeUrl http·https), kyUrl·kyMap 도 같은 값 // kyDoc 은 숫자 id 로 만든 공공데이터포털 고정 주소, kyUrl 은 R.policySafeUrl(http·https 만), kyMap 은 R.policyMapUrl(카카오맵 고정 주소), u 는 위 두 값(go 도우미 인자)
  'policy/youth.js': [/^esc\(home\)$/, /^esc\(map\)$/, /^esc\(r\.url\)$/, /^esc\(srch2?\)$/], // srch 는 R.policySearchUrl(네이버 검색 고정 주소 + encodeURIComponent) // home 은 R.policySafeUrl(http·https 만), map 은 R.policyMapUrl(카카오맵 고정 주소 + encodeURIComponent) // x.url 은 R.policyNewItems(법률안은 R.policyBillUrl, 나머지는 파서가 https 호스트만 남긴 주소), x.u 는 R.policyBasketClean 이 https 만 남긴 주소 // href 는 R.policyBillUrl 만 만든다(https://likms.assembly.go.kr 고정 주소 + encodeURIComponent)
  'outlook/outlook.js': [/^esc\(r\.link\)$/], // r.link 는 R.outlookNewsParse 가 https:// 로 시작하는 것만 남긴다(뉴스 기사 주소)
  'policy/policy.js': [/^esc\(href\)$/, /^esc\(r\.url\)$/], // r.url 은 R.policySurveyParse 의 고정 https://www.nypi.re.kr 주소만. href 는 R.policyBillUrl·R.policyLawUrl 만 만든다(https://likms.assembly.go.kr·https://www.law.go.kr 고정 주소 + encodeURIComponent)
};
// R2(독립 검토 반영): 템플릿을 구문 트리로 읽는다(정규식 안의 // 등에 헷갈리지 않음). 속성 이름 앞은 공백·따옴표여야 한다(data-href 는 제외).
// 값이 고정 글자로 시작하고 그 글자가 주소 방식(https: 등)이나 /·#·? 로 시작하면 뒤에 끼운 값으로 javascript: 를 만들 수 없으므로 통과.
const URL_ATTR = /(?:^|[\s"'])(href|src|action|formaction|srcdoc|xlink:href)\s*=\s*(["']?)([^"'\s>]*)$/i;
export function urlAttributeHoles(parts) {
  const out = [];
  for (const p of parts) {
    let ast;
    try { ast = parseFragment(p.raw); } catch (e) { out.push({file: p.file, line: 0, expr: '구문을 읽지 못함: ' + e.message}); continue; }
    walk(ast, n => {
      if (n.TYPE !== 'TemplateString') return;
      let text = '';
      for (const e of n.segments) {
        if (e.TYPE === 'TemplateSegment') { text += e.raw != null ? e.raw : e.value || ''; continue; }
        const m = text.match(URL_ATTR);
        text += '\u0000';
        if (!m) continue;
        const prefix = m[3];
        // 따옴표로 감싼 값이 https://고정호스트/ 나 같은 출처 경로(/x, #, ?)로 시작하면 끼운 값이 주소 방식·호스트를 바꿀 수 없다.
        const fixed = prefix.split('\u0000')[0] === prefix ? prefix : '';
        // 고정 앞부분은 목적지만 묶는다. 따옴표를 닫지 못하게 값 자체도 esc()·encodeURIComponent() 를 거쳐야 한다(R2 2차 검토).
        let printed = ''; try { printed = printCode(e); } catch {}
        const escaped = /^(esc|escAttr|encodeURIComponent)\(/.test(printed) || e.TYPE === 'Number';
        if (escaped && m[1].toLowerCase() !== 'srcdoc' && m[2] && fixed && (/^https:\/\/[a-z0-9.-]+(?::\d+)?\//i.test(fixed) || /^\/[^/\\]/.test(fixed) || /^[#?]/.test(fixed))) continue;
        let expr = '';
        try { expr = printCode(e); } catch {}
        if ((URL_ATTR_OK[p.file] || []).some(re => re.test(expr))) continue;
        out.push({file: p.file, line: e.start ? e.start.line : 0, expr: expr.slice(0, 100)});
      }
    });
  }
  return out;
}
