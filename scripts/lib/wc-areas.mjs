// 화면 조각 영역 경계 분석 (R1 4단계, 2026-12-05).
// 영역 = src/live/wc 아래 첫 폴더(core, todo, budget …). 조각은 모두 boot() 한 범위에 붙으므로 어느 이름이든 부를 수 있다.
// 그래서 "다른 영역의 어떤 이름을 쓰는가"를 여기서 드러내고, src/live/wc/areas.json 의 exports(공개 이름)만 쓰도록 하네스가 검사한다.
// core 는 모든 영역이 쓰는 뼈대(shared)라 목록 없이 허용한다. 정밀 파서가 아니므로 속성 접근(x.name)과 객체 키(name:)는 쓰임으로 세지 않는다.
// 한계(R1 4c 독립 검토): S 를 다른 이름으로 받아 바꾸기(const s = S; s.x = 1), S['x'] = 1, Object.assign(S, …), 구조분해한 값 바꾸기와
// window['localStorage'] 같은 접근, 조각 밖(workcenter.browser.js 의 install)의 localStorage 는 보지 못한다. 코드 검토로 막는다.
import fs from 'node:fs/promises';
import path from 'node:path';
import {topLevelDefs} from './wc-analyze.mjs';

export const AREAS_FILE = path.join('src', 'live', 'wc', 'areas.json');
export const areaOf = file => (file.includes('/') ? file.split('/')[0] : '(root)');

const usedNames = code => {
  const out = new Map();
  for (const m of code.matchAll(/(?<![.\w$])([A-Za-z_$][\w$]*)(?!\s*:(?!:))/g)) out.set(m[1], (out.get(m[1]) || 0) + 1);
  return out;
};

/** 다른 영역 이름을 쓰는 곳과 typeof 가드 분류. model 은 wc-analyze 의 loadWc 결과. */
export function areaUses(model) {
  const owner = new Map();
  for (const p of model.parts) for (const [k] of topLevelDefs(p.code)) if (!owner.has(k)) owner.set(k, p.file);
  const uses = new Map(); // `${to}|${name}` -> {to, name, from:Set(area), files:Set(file), count}
  for (const p of model.parts) {
    const from = areaOf(p.file);
    for (const [name, n] of usedNames(p.code)) {
      const o = owner.get(name);
      if (!o || areaOf(o) === from) continue;
      const key = `${areaOf(o)}|${name}`;
      if (!uses.has(key)) uses.set(key, {to: areaOf(o), name, owner: o, from: new Set(), files: new Set(), count: 0});
      const u = uses.get(key); u.from.add(from); u.files.add(p.file); u.count += n;
    }
  }
  const guards = [];
  for (const p of model.parts) for (const m of p.raw.matchAll(/typeof ([A-Za-z_$][\w$]*) === 'function'/g)) {
    const o = owner.get(m[1]);
    const kind = !o ? 'outside' : o === p.file ? 'same-file' : areaOf(o) === areaOf(p.file) ? 'same-area' : 'cross-area';
    guards.push({file: p.file, area: areaOf(p.file), name: m[1], owner: o || null, kind});
  }
  const matrix = {};
  for (const u of uses.values()) for (const f of u.from) { matrix[f] = matrix[f] || {}; matrix[f][u.to] = (matrix[f][u.to] || 0) + 1; }
  return {owner, uses: [...uses.values()].map(u => ({...u, from: [...u.from].sort(), files: [...u.files].sort()})).sort((a, b) => a.to.localeCompare(b.to) || a.name.localeCompare(b.name)), guards, matrix};
}

/** areas.json 과 실제 쓰임을 맞춘다. 공개하지 않은 이름을 다른 영역이 쓰면 위반, 아무도 안 쓰는 공개 이름은 경고. */
export function checkAreas(report, config, partFiles) {
  const fails = [], warns = [];
  const areas = config.areas || {};
  const present = [...new Set(partFiles.map(areaOf))];
  for (const a of present) if (!areas[a]) fails.push(`영역 ${a} 이(가) areas.json 에 없음`);
  for (const a of Object.keys(areas)) if (!present.includes(a)) fails.push(`areas.json 의 영역 ${a} 에 조각이 없음`);
  for (const u of report.uses) {
    const cfg = areas[u.to];
    if (!cfg || cfg.shared) continue;
    if (!(cfg.exports || []).includes(u.name)) fails.push(`${u.to} 영역의 공개하지 않은 이름 ${u.name} 을(를) ${u.files.join(', ')} 에서 씀 (공개하려면 areas.json ${u.to}.exports 에 추가)`);
  }
  for (const [a, cfg] of Object.entries(areas)) {
    if (cfg.shared) continue;
    for (const n of cfg.exports || []) {
      const o = report.owner.get(n);
      if (!o) fails.push(`areas.json ${a}.exports 의 ${n} 이(가) 어디에도 정의되지 않음`);
      else if (areaOf(o) !== a) fails.push(`areas.json ${a}.exports 의 ${n} 은(는) ${o} 에 있음`);
      else if (!report.uses.some(u => u.to === a && u.name === n)) warns.push(`${a}.exports 의 ${n} 을(를) 다른 영역이 쓰지 않음(공개 목록에서 뺄 수 있음)`);
    }
  }
  return {fails, warns};
}

export async function readAreas(root) { return JSON.parse(await fs.readFile(path.join(root, AREAS_FILE), 'utf8')); }

// ---------- 화면 상태(S) 키의 주인 (R1 4c) ----------
export const STATE_FILE = path.join('src', 'live', 'wc', 'state.json');
export async function readState(root) { return JSON.parse(await fs.readFile(path.join(root, STATE_FILE), 'utf8')); }

/** S.키 를 바꾸는 곳(대입, 증감, 배열·Map·Set 바꾸기, delete)과 읽는 곳을 영역별로 센다. */
export function stateUses(model) {
  const keys = new Map();
  const at = k => { if (!keys.has(k)) keys.set(k, {writes: new Map(), files: new Map(), readers: new Set()}); return keys.get(k); };
  for (const p of model.parts) {
    const a = areaOf(p.file);
    const w = (k) => { const e = at(k); e.writes.set(a, (e.writes.get(a) || 0) + 1); if (!e.files.has(a)) e.files.set(a, new Set()); e.files.get(a).add(p.file); };
    for (const x of p.code.matchAll(/\bS\.(\w+)((?:\.\w+|\[[^\]]*\])*)\s*(=(?!=)|\+=|-=|\+\+|--|\|\|=|\?\?=|&&=)/g)) w(x[1]);
    for (const x of p.code.matchAll(/(?:\+\+|--)\s*S\.(\w+)/g)) w(x[1]);
    for (const x of p.code.matchAll(/\bS\.(\w+)(?:\.\w+|\[[^\]]*\])*\.(?:push|splice|unshift|pop|shift|set|delete|add|clear|sort|reverse|fill)\(/g)) w(x[1]);
    for (const x of p.code.matchAll(/\bdelete\s+S\.(\w+)/g)) w(x[1]);
    for (const x of p.code.matchAll(/\bObject\.assign\(\s*S\.(\w+)/g)) w(x[1]);
    for (const x of p.code.matchAll(/\bS\.(\w+)/g)) at(x[1]).readers.add(a);
  }
  return keys;
}

/** state.json 과 실제로 S 를 바꾸는 곳을 맞춘다. core 는 언제나 바꿀 수 있다(초기화·계정 전환·되돌리기). */
export function checkState(uses, config) {
  const fails = [], warns = [];
  const cfg = config.keys || {};
  for (const [k, e] of uses) {
    const writers = [...e.writes.keys()].filter(a => a !== 'core');
    if (!e.writes.size) continue;
    const c = cfg[k];
    if (!c) { fails.push(`S.${k} 의 주인이 state.json 에 없음 (바꾸는 영역: ${[...e.writes.keys()].join(', ')})`); continue; }
    for (const a of writers) if (a !== c.owner && !(c.writers || []).includes(a)) fails.push(`S.${k} (주인 ${c.owner}) 을(를) ${a} 영역(${[...e.files.get(a)].join(', ')})에서 바꿈. 맞다면 state.json ${k}.writers 에 이유와 함께 추가`);
  }
  for (const [k, c] of Object.entries(cfg)) {
    const e = uses.get(k);
    if (!e || !e.writes.size) warns.push(`state.json 의 S.${k} 을(를) 바꾸는 곳이 없음`);
    else for (const a of c.writers || []) if (!e.writes.has(a)) warns.push(`state.json S.${k}.writers 의 ${a} 은(는) 더 이상 바꾸지 않음`);
  }
  return {fails, warns};
}

/** 지금 쓰임으로 state.json 을 만든다. 주인 = core 밖에서 가장 많이 바꾸는 영역(없거나 다섯 영역 이상이 바꾸면 core). */
export function initState(uses, prev = {}) {
  const keys = {};
  for (const [k, e] of [...uses].sort(([a], [b]) => a.localeCompare(b))) {
    if (!e.writes.size) continue;
    const non = [...e.writes].filter(([a]) => a !== 'core').sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]));
    // 다섯 영역 이상이 바꾸는 키(덮개 열림, 처리 창, 설정 등)와, core 도 바꾸는데 기능 영역은 두 번 이하로만 바꾸는 키는 뼈대 상태로 본다.
    const owner = prev[k]?.owner && (prev[k].owner === 'core' || e.writes.has(prev[k].owner)) ? prev[k].owner : (non.length >= 5 || !non[0] || (e.writes.has('core') && non[0][1] < 3) ? 'core' : non[0][0]);
    const writers = non.map(([a]) => a).filter(a => a !== owner).sort();
    keys[k] = writers.length ? {owner, writers} : {owner};
  }
  return keys;
}

/** 브라우저 저장소 직접 사용: core/storage.js 밖의 조각은 LS 를 쓴다. */
export function storageViolations(model) {
  const out = [];
  for (const p of model.parts) {
    if (p.file === 'core/storage.js') continue;
    p.code.split('\n').forEach((l, i) => { if (/\blocalStorage\b/.test(l)) out.push(`${p.file}:${i + 1}`); });
  }
  return out;
}

export function stateMarkdown(uses, config) {
  const rows = Object.entries(config.keys || {}).map(([k, c]) => {
    const e = uses.get(k);
    return `| \`S.${k}\` | ${c.owner} | ${(c.writers || []).join(', ')} | ${e ? [...e.readers].length : 0} |`;
  });
  const shared = Object.values(config.keys || {}).filter(c => (c.writers || []).length).length;
  return `\n## 화면 상태(S) 키의 주인\n\n\`src/live/wc/state.json\`. core 는 언제나 바꿀 수 있고(초기화·계정 전환), 그 밖에는 주인과 \`writers\`에 적힌 영역만 바꾼다. 키 ${rows.length}개 가운데 여러 영역이 바꾸는 키 ${shared}개.\n\n| 키 | 주인 | 함께 바꾸는 영역 | 읽는 영역 수 |\n|---|---|---|---|\n${rows.join('\n')}\n`;
}

export function areasMarkdown(report, config) {
  const names = Object.keys(config.areas);
  const head = `| 부르는 쪽 \\ 불리는 쪽 | ${names.join(' | ')} |\n|---|${names.map(() => '---').join('|')}|`;
  const rows = names.map(f => `| **${f}** | ${names.map(t => (f === t ? '·' : report.matrix[f]?.[t] || '')).join(' | ')} |`).join('\n');
  const g = report.guards;
  const gk = k => g.filter(x => x.kind === k).length;
  const guardRows = names.map(a => { const x = g.filter(y => y.area === a); return `| ${a} | ${x.length} | ${x.filter(y => y.kind === 'cross-area').length} | ${x.filter(y => y.kind === 'same-area').length} | ${x.filter(y => y.kind === 'same-file').length} | ${x.filter(y => y.kind === 'outside').length} |`; }).join('\n');
  const inverse = report.uses.filter(u => u.from.includes('core') && u.to !== 'core');
  const apis = names.filter(a => !config.areas[a].shared).map(a => {
    const list = report.uses.filter(u => u.to === a);
    return `### ${a}: ${config.areas[a].role || ''}\n\n공개 이름 ${(config.areas[a].exports || []).length}개.\n\n| 이름 | 정의 | 쓰는 영역 |\n|---|---|---|\n${list.map(u => `| \`${u.name}\` | ${u.owner} | ${u.from.join(', ')} |`).join('\n')}\n`;
  }).join('\n');
  return `# 화면 조각 영역 경계\n\n자동 생성: \`npm run areas:write\`. 직접 수정하지 마세요. 공개 이름은 \`src/live/wc/areas.json\`에서 고치고, 하네스 '영역 경계' 단계가 검사합니다.\n\n## 영역 사이 의존 (다른 영역 이름을 쓰는 종류 수)\n\n${head}\n${rows}\n\n## typeof 가드 분류\n\n조각을 따로 떼어 시험하기 때문에 다른 조각의 함수는 \`typeof X === 'function'\`으로 감싸 부른다. 같은 파일 안의 이름을 감싼 것은 필요 없는 가드이고, 어디에도 정의되지 않은 이름은 브라우저 기본 함수이거나 없어진 함수다.\n\n전체 ${g.length}: 다른 영역 ${gk('cross-area')}, 같은 영역 다른 파일 ${gk('same-area')}, 같은 파일 ${gk('same-file')}, 조각 밖 ${gk('outside')}.\n\n| 영역 | 가드 | 다른 영역 | 같은 영역 | 같은 파일 | 조각 밖 |\n|---|---|---|---|---|---|\n${guardRows}\n\n## 뼈대(core)가 기능 영역을 부르는 곳 (${inverse.length})\n\n뼈대가 기능을 직접 부르면 기능을 떼거나 바꿀 때 뼈대도 고쳐야 한다. 다음 단계에서 등록 방식으로 바꿀 후보다.\n\n| 이름 | 정의 | 부르는 core 파일 |\n|---|---|---|\n${inverse.map(u => `| \`${u.name}\` | ${u.owner} | ${u.files.filter(f => areaOf(f) === 'core').join(', ')} |`).join('\n')}\n\n## 영역별 공개 이름\n\n${apis}`;
}
