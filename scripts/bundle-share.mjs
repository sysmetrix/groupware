// 번들에서 영역별로 차지하는 크기 재기(R1 7단계 검토용): node scripts/bundle-share.mjs
// 실제 빌드(assemble + 압축)에서 한 영역의 조각 또는 순수 모듈을 비웠을 때 줄어드는 바이트를 잰다(빼기 측정).
// 빈 자리를 다른 코드가 부르므로 그 번들은 돌지 않는다. 크기만 잰다.
import path from 'node:path';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {minifySafely} from './terser-minify.mjs';
import {assemble, readSources, EXTRA_MODULES} from './live-build.mjs';
import {foldGuards} from './lib/guards.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const kb = n => Math.round(n / 102.4) / 10;
const size = async src => Buffer.byteLength(await minifySafely(foldGuards(assemble(src, {chunk: true}).bundle).code));
const base = await readSources(root);
const full = await size(base);
const rows = [];
for (const a of [...new Set(base.parts.map(p => p.file.split('/')[0]))]) {
  const parts = base.parts.map(p => (p.file.split('/')[0] === a && p.file !== 'core/storage.js' ? {...p, src: '  /* removed */'} : p));
  rows.push({part: `wc/${a}`, kb: kb(full - await size({...base, parts}))});
}
const live = path.join(root, 'src', 'live');
const files = ['briefing.mjs', ...EXTRA_MODULES];
const texts = await Promise.all(files.map(async f => (await readFile(path.join(live, f), 'utf8')).replace(/\r\n?/g, '\n')));
for (let i = 0; i < files.length; i++) {
  if (files[i] === 'changelog.mjs') continue;
  const briefing = texts.map((t, j) => (j === i ? '' : t)).join('\n');
  try { rows.push({part: files[i], kb: kb(full - await size({...base, briefing}))}); } catch (e) { rows.push({part: files[i], kb: null, note: e.message.slice(0, 60)}); }
}
rows.push({part: 'collector.browser.js', kb: kb(full - await size({...base, collector: 'window.BWYFGW={};'}))});
rows.sort((x, y) => (y.kb || 0) - (x.kb || 0));
// 줄끼리 겹치므로(영역을 떼면 그 영역만 쓰던 순수 함수도 사라짐) 더하지 않는다. 크기는 압축(minify) 뒤 UTF-8 바이트이고 전송 압축(gzip) 크기가 아니다.
const chat = rows.find(r => r.part === 'wc/chat');
console.log(JSON.stringify({bundleKB: kb(full), chatRemovalKB: chat && chat.kb, chatShare: chat ? Math.round(chat.kb / kb(full) * 100) + '%' : null, rows}));
