// 일회용 정리 도구(v1.172): 화면 조각의 정적 인라인 style="…" 가운데 자주 나오는 선언을 공용 클래스(.u-…)로 바꾼다.
// 사용: node scripts/inline-to-utility.mjs [--write]   (없으면 계획만 출력)
// 규칙: ${} 가 없는 style 만 본다. 선언이 모두 공용 목록(같은 선언이 MIN 번 이상)에 있고 서로 겹치는 속성이 없을 때만 바꾼다.
//       클래스는 !important 로 인라인과 같은 우선순위를 낸다(화면이 그대로인지는 visual-snap --compare 로 바이트 단위 확인).
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const MIN = 3;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const wcDir = path.join(root, 'src', 'live', 'wc');
const files = [];
(function walk(d) { for (const e of fs.readdirSync(d, {withFileTypes: true})) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (p.endsWith('.js')) files.push(p); } })(wcDir);

// 태그 경계: '<' 바로 뒤에 글자(또는 '/')가 오는 것만 태그로 본다(`i < 3` 같은 식의 '<' 는 건너뛴다).
const lastTagStart = (src, idx) => { const re = /<[a-zA-Z]/g; let at = -1, m; const win = src.slice(Math.max(0, idx - 700), idx), base = Math.max(0, idx - 700); while ((m = re.exec(win))) at = base + m.index; return at; };
const nextTagStart = (src, from) => { const re = /<\/?[a-zA-Z]/g; re.lastIndex = from; const m = re.exec(src); return m ? m.index : -1; };
const splitDecls = s => s.split(';').map(x => x.trim()).filter(Boolean).map(x => { const i = x.indexOf(':'); return i < 0 ? null : [x.slice(0, i).trim().toLowerCase(), x.slice(i + 1).trim()]; });
const family = prop => prop.replace(/-(top|right|bottom|left)$/, '').replace(/^(margin|padding)$/, '$1'); // margin-top 과 margin 은 같은 가족

// 1) 선언 빈도
const count = new Map();
const texts = new Map(files.map(f => [f, fs.readFileSync(f, 'utf8')]));
for (const s of texts.values()) for (const m of s.matchAll(/style="([^"$]*)"/g)) { const ds = splitDecls(m[1]); if (ds.some(d => !d)) continue; for (const [p, v] of ds) { const k = p + ':' + v; count.set(k, (count.get(k) || 0) + 1); } }
const ok = new Set([...count].filter(([, c]) => c >= MIN).map(([k]) => k));

// 2) 클래스 이름
const slug = v => v.replace(/%/g, 'p').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase();
const abbr = {'margin-top': 'mt', 'margin-bottom': 'mb', 'margin-left': 'ml', 'margin-right': 'mr', margin: 'm', padding: 'p', 'padding-top': 'pt', 'padding-bottom': 'pb', 'font-size': 'fs', 'justify-content': 'jc', 'align-items': 'ai', 'flex': 'flex', width: 'w', 'text-align': 'ta', 'font-weight': 'fw', color: 'c', gap: 'gap', display: 'd', opacity: 'op', 'white-space': 'ws', 'min-width': 'minw', 'max-width': 'maxw', height: 'h'};
const cls = k => { const i = k.indexOf(':'); const p = k.slice(0, i), v = k.slice(i + 1); return 'u-' + (abbr[p] || slug(p)) + '-' + slug(v); };
const names = new Map([...ok].map(k => [k, cls(k)]));
const seen = new Map();
for (const [k, n] of names) { if (seen.has(n) && seen.get(n) !== k) throw new Error('클래스 이름 충돌 ' + n); seen.set(n, k); }

// 3) 바꾸기
let replaced = 0, kept = 0;
const used = new Set();
// 위치 기반으로 태그 단위로 처리한다(replace 콜백으로는 같은 태그의 class 를 합칠 수 없다).
function transform(src) {
  const out = []; let last = 0;
  for (const m of src.matchAll(/style="([^"$]*)"/g)) {
    const all = m[0], body = m[1], idx = m.index;
    const ds = splitDecls(body);
    if (!ds.length || ds.some(d => !d)) { kept++; continue; }
    const keys = ds.map(([p, v]) => p + ':' + v);
    if (!keys.every(k => ok.has(k))) { kept++; continue; }
    const fams = ds.map(([p]) => family(p));
    if (new Set(fams).size !== fams.length) { kept++; continue; }
    const add = keys.map(k => names.get(k));
    const lt = lastTagStart(src, idx);
    if (lt < 0 || idx - lt > 600 || /\bstyle=/.test(src.slice(lt, idx))) { kept++; continue; }
    const nextLt = nextTagStart(src, idx + all.length);
    const afterEnd = nextLt < 0 ? src.length : nextLt;
    const beforeTxt = src.slice(lt, idx), afterTxt = src.slice(idx + all.length, afterEnd);
    const cb = [...beforeTxt.matchAll(/\bclass="([^"]*)"/g)].pop(), ca = afterTxt.match(/\bclass="([^"]*)"/);
    if (cb && ca) { kept++; continue; }
    out.push(src.slice(last, lt)); // 태그 앞까지
    let tag;
    if (cb) {
      const at = lt + cb.index, end = at + cb[0].length;
      tag = src.slice(lt, at) + `class="${cb[1]}${cb[1] && !cb[1].endsWith(' ') ? ' ' : ''}${add.join(' ')}"` + src.slice(end, idx).replace(/\s+$/, '') + afterTxt.replace(/^\s?/, (w) => w);
    } else if (ca) {
      const at = idx + all.length + ca.index, end = at + ca[0].length;
      tag = src.slice(lt, idx).replace(/\s+$/, '') + src.slice(idx + all.length, at) + `class="${add.join(' ')} ${ca[1]}"` + src.slice(end, afterEnd);
    } else {
      tag = src.slice(lt, idx) + `class="${add.join(' ')}"` + src.slice(idx + all.length, afterEnd);
    }
    out.push(tag); last = afterEnd; replaced++; add.forEach(a => used.add(a));
  }
  out.push(src.slice(last));
  return out.join('');
}

const write = process.argv.includes('--write');
let totalBefore = 0;
for (const [f, s] of texts) {
  totalBefore += (s.match(/style="/g) || []).length;
  // 한 파일을 여러 번 훑지 않고 한 번에: 태그가 겹치지 않게 앞에서부터 처리한다(위 transform 은 마지막 처리 위치 이후만 다시 본다)
  const t = transform(s);
  if (write && t !== s) fs.writeFileSync(f, t);
}
const css = [...used].sort().map(n => { const k = seen.get(n), i = k.indexOf(':'); return `.wc .${n}{${k.slice(0, i)}:${k.slice(i + 1)}!important}`; });
console.log(JSON.stringify({files: files.length, styleAttrsBefore: totalBefore, replaced, kept, classes: used.size}));
if (write) {
  const p = path.join(root, 'src', 'live', 'wc.css');
  const cur = fs.readFileSync(p, 'utf8').replace(/\s+$/, '');
  fs.writeFileSync(p, cur + '\n/* v1.172 공용 간격·글자 클래스(인라인 style 정리, scripts/inline-to-utility.mjs). 인라인과 같은 우선순위를 내려고 !important. */\n' + css.join('\n') + '\n');
}
