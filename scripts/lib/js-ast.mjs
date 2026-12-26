// 검사용 JavaScript 구문 트리(R2). 들여온(vendored) Terser 5.44.1 의 파서를 쓴다. 네트워크 없음.
// 화면 조각은 boot() 의 본문이므로 '(function boot(){' 를 같은 줄에 붙여 읽는다(줄 번호가 원문과 같다).
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';

const VENDOR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'vendor', 'terser-5.44.1.js');
let T = null;
function terser() {
  if (T) return T;
  const sb = Object.create(null); sb.globalThis = sb; sb.self = sb;
  vm.runInNewContext(fs.readFileSync(VENDOR, 'utf8'), sb, {filename: VENDOR});
  T = sb.Terser;
  return T;
}

/** 조각(boot 본문) 또는 일반 스크립트를 읽어 범위가 채워진 트리를 돌려준다. */
export function parseFragment(src, {fragment = true} = {}) {
  const code = fragment ? `(function boot(){${src}\n})` : src;
  const r = terser().minify_sync(code, {compress: false, mangle: false, format: {ast: true, code: false}, parse: {}});
  if (r.error) throw r.error;
  r.ast.figure_out_scope();
  return r.ast;
}

/** 모든 노드를 깊이 우선으로 돈다. cb(node, parent) */
export function walk(ast, cb) {
  const stack = [];
  ast.walk({
    _visit(n, descend) { const parent = stack[stack.length - 1]; stack.push(n); const stop = cb(n, parent); if (descend && !stop) descend.call(n); stack.pop(); },
    parent(i = 0) { return stack[stack.length - 2 - i]; },
    find_parent() { return undefined; },
    push() {}, pop() {},
  });
}

export const code = node => node.print_to_string();
