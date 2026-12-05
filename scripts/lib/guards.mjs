// typeof 가드 분석과 번들에서 접기 (R2, 2026-12-06).
// 화면 조각은 따로 떼어 시험하기 때문에 다른 조각의 함수를 `typeof f === 'function' && f()` 로 감싸 부른다.
// 1) 가드가 가리키는 이름은 어딘가에 선언돼 있어야 한다(브라우저 기본 객체 제외). 이름이 바뀌거나 지워지면 가드가 조용히 건너뛰므로 하네스가 막는다.
// 2) 배포 번들에서는 늘 참인 가드를 지운다. 접는 것은 함수 안(최상위 아님)에 한 번만 선언되고, 블록 안이 아니며, 어디서도 다시 쓰이지 않는 function 선언뿐이다.
//    함수 선언은 범위 맨 앞으로 끌어올려지므로 어디서 읽어도 'function' 이다. const 함수는 TDZ(초기화 전 읽기)에서 typeof 가 오류를 내므로 접지 않는다(R2 독립 검토).
//    eval·with 가 있으면 아무것도 접지 않는다. 시험이 보는 소스는 그대로 둔다.
import {parseFragment, walk} from './js-ast.mjs';

export const BROWSER_GLOBALS = new Set(['setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'requestAnimationFrame', 'requestIdleCallback', 'queueMicrotask', 'structuredClone',
  'URL', 'URLSearchParams', 'BroadcastChannel', 'FontFace', 'MutationObserver', 'ResizeObserver', 'IntersectionObserver', 'Notification', 'fetch', 'AbortController', 'TextEncoder', 'TextDecoder',
  'Blob', 'File', 'FileReader', 'Image', 'Event', 'CustomEvent', 'DOMParser', 'XMLSerializer', 'crypto', 'caches', 'indexedDB', 'navigator', 'chrome', 'CSS', 'getComputedStyle', 'matchMedia', 'Promise']);

function typeofFunction(n) {
  if (n.TYPE !== 'Binary' || !/^(===|==|!==|!=)$/.test(n.operator)) return null;
  const pick = (a, b) => (a.TYPE === 'UnaryPrefix' && a.operator === 'typeof' && a.expression.TYPE === 'SymbolRef' && b.TYPE === 'String' && b.value === 'function' ? a.expression : null);
  const ref = pick(n.left, n.right) || pick(n.right, n.left);
  if (!ref) return null;
  // 위치: 한 토큰짜리 노드(typeof 의 이름, 'function' 문자열)의 시작 토큰으로 정확한 범위를 잡는다(이항식의 end 토큰은 믿지 않는다).
  const str = n.left.TYPE === 'String' ? n.left : n.right;
  // Terser 토큰에는 끝 위치가 없다: 'function' 문자열은 따옴표 포함 10글자, 이름은 그 길이만큼.
  return {ref, negated: n.operator.startsWith('!'), start: Math.min(n.left.start.pos, n.right.start.pos), end: Math.max(str.start.pos + 10, ref.start.pos + ref.name.length)};
}

/** 가드 목록과, 선언이 없는(이름이 바뀌었거나 지워진) 가드 이름. code 는 일반 스크립트(조립된 업무센터 또는 번들). */
export function analyzeGuards(code) {
  const ast = parseFragment(code, {fragment: false});
  const reassigned = new Set();
  let dynamic = false;
  const markTargets = node => { if (!node) return; if (node.TYPE === 'SymbolRef') { if (node.definition()) reassigned.add(node.definition()); return; } walk(node, x => { if (x.TYPE === 'SymbolRef' && x.definition()) reassigned.add(x.definition()); }); };
  walk(ast, n => {
    if (n.TYPE === 'With' || (n.TYPE === 'Call' && n.expression && n.expression.TYPE === 'SymbolRef' && n.expression.name === 'eval')) dynamic = true;
    if (n.TYPE === 'Assign') markTargets(n.left); // 구조분해 대입([f] = …, ({f} = …))도 모두 쓰기로 본다
    else if ((n.TYPE === 'UnaryPrefix' || n.TYPE === 'UnaryPostfix') && /^(\+\+|--)$/.test(n.operator)) markTargets(n.expression);
    else if ((n.TYPE === 'ForIn' || n.TYPE === 'ForOf') && n.init && n.init.TYPE !== 'Var' && n.init.TYPE !== 'Let' && n.init.TYPE !== 'Const') markTargets(n.init);
    else if (n.TYPE === 'Destructuring' && !n.is_array_destructuring_declaration) { /* 대입 대상은 Assign/ForIn 에서 표시 */ }
  });
  const defunParent = new Map();
  walk(ast, (n, parent) => { if (n.TYPE === 'Defun') defunParent.set(n.name, parent ? parent.TYPE : ''); });
  const inits = new Map();
  walk(ast, n => { if (n.TYPE === 'VarDef' && n.name && /^Symbol/.test(n.name.TYPE)) inits.set(n.name, n.value); });
  const guards = [], missing = new Map();
  walk(ast, n => {
    const g = typeofFunction(n);
    if (!g) return;
    const d = g.ref.definition();
    const o = d && d.orig && d.orig[0];
    let kind = 'other', foldable = false;
    if (!o || d.undeclared) {
      kind = BROWSER_GLOBALS.has(g.ref.name) ? 'browser' : 'missing';
      if (kind === 'missing') missing.set(g.ref.name, (missing.get(g.ref.name) || 0) + 1);
    } else if (o.TYPE === 'SymbolDefun') {
      kind = 'function';
      // 블록 안 함수 선언은 블록이 실행되기 전 바깥에서 'undefined' 일 수 있으므로(느슨한 모드) 함수·최상위 범위의 선언만 접는다.
      // 최상위 함수는 전역(window) 속성이라 다른 스크립트가 바꿀 수 있고, 블록 안 선언은 블록 실행 전 'undefined' 일 수 있다.
      foldable = !dynamic && d.orig.length === 1 && !reassigned.has(d) && /^(Defun|Function|Arrow)$/.test(defunParent.get(o) || '');
    }
    else if (o.TYPE === 'SymbolConst') { const v = inits.get(o); kind = v && /^(Arrow|Function|Defun)$/.test(v.TYPE) ? 'const' : 'other'; }
    guards.push({name: g.ref.name, kind, foldable, negated: g.negated, start: g.start, end: g.end, line: n.start.line});
  });
  return {guards, missing: [...missing].map(([name, count]) => ({name, count}))};
}

/** 늘 참(또는 !== 면 늘 거짓)인 가드를 true/false 로 바꾼 코드. 압축기가 `true && f()` 를 `f()` 로 줄인다. */
export function foldGuards(code) {
  const {guards} = analyzeGuards(code);
  const fold = guards.filter(g => g.foldable).sort((a, b) => b.start - a.start);
  let out = code, folded = 0;
  for (const g of fold) {
    // 바꿀 자리가 정확히 typeof 이름 === 'function' (또는 뒤집은 꼴)인지 다시 확인한다. 괄호 등으로 범위가 어긋나면 접지 않는다.
    const text = code.slice(g.start, g.end);
    const m = text.match(/^typeof\s+(?<name>[\w$]+)\s*[!=]==?\s*(['"])function\2$/) || text.match(/^(['"])function\1\s*[!=]==?\s*typeof\s+(?<name>[\w$]+)$/);
    const name = m && m.groups.name;
    if (name !== g.name) continue;
    out = out.slice(0, g.start) + (g.negated ? '!1' : '!0') + out.slice(g.end);
    folded++;
  }
  return {code: out, folded, total: guards.length};
}
