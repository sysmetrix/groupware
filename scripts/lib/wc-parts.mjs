// 화면 조각(src/live/wc)의 목록과 이어 붙이는 순서. 조각 경로는 이 도우미로만 푼다.
// src/live/wc/manifest.json 의 parts 가 순서의 원천이다(R1 3단계, 2026-12-05). 폴더를 읽어 순서를 정하지 않는다.
// manifest 가 없으면(시험용 가짜 저장소) wc 바로 아래 .js 파일을 이름순으로 쓴다.
import fs from 'node:fs/promises';
import path from 'node:path';

export const WC_MANIFEST = 'manifest.json';

async function walk(dir, base = '') {
  const out = [];
  for (const e of await fs.readdir(dir, {withFileTypes: true})) {
    const rel = base ? `${base}/${e.name}` : e.name;
    if (e.isDirectory()) out.push(...await walk(path.join(dir, e.name), rel));
    else if (e.name.endsWith('.js')) out.push(rel);
  }
  return out;
}

/** 이어 붙이는 순서대로 조각의 상대 경로(예: 'core/storage.js')를 돌려준다. manifest와 실제 파일이 어긋나면 멈춘다. */
export async function wcPartNames(liveDir) {
  const dir = path.join(liveDir, 'wc');
  let manifest = null;
  try { manifest = JSON.parse(await fs.readFile(path.join(dir, WC_MANIFEST), 'utf8')); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  const found = await walk(dir);
  if (!manifest) return found.filter(n => !n.includes('/')).sort();
  const list = manifest.parts;
  if (!Array.isArray(list) || !list.every(n => typeof n === 'string' && /^[a-z0-9-]+(\/[a-z0-9-]+)*\.js$/.test(n))) throw new Error('src/live/wc/manifest.json: parts 는 조각 경로(소문자·숫자·하이픈) 목록이어야 합니다');
  const dup = list.filter((n, i) => list.indexOf(n) !== i);
  if (dup.length) throw new Error(`src/live/wc/manifest.json: 두 번 적힌 조각 ${dup.join(', ')}`);
  const missing = list.filter(n => !found.includes(n));
  if (missing.length) throw new Error(`src/live/wc/manifest.json: 파일이 없는 조각 ${missing.join(', ')}`);
  const extra = found.filter(n => !list.includes(n));
  if (extra.length) throw new Error(`src/live/wc/manifest.json 에 없는 조각 ${extra.join(', ')} (순서를 정해 manifest 에 적어 주세요)`);
  return list;
}

/** 조각마다 {file: 상대 경로, path: 절대 경로}. root 는 저장소 맨 위. */
export async function wcPartFiles(root) {
  const live = path.join(root, 'src', 'live');
  return (await wcPartNames(live)).map(file => ({file, path: path.join(live, 'wc', ...file.split('/'))}));
}
