import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {wcPartNames, wcPartFiles} from '../scripts/lib/wc-parts.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function fake(files, manifest) {
  const live = await fs.mkdtemp(path.join(os.tmpdir(), 'wc-parts-'));
  for (const f of files) { await fs.mkdir(path.dirname(path.join(live, 'wc', f)), {recursive: true}); await fs.writeFile(path.join(live, 'wc', f), '  // x\n'); }
  if (manifest) await fs.writeFile(path.join(live, 'wc', 'manifest.json'), JSON.stringify(manifest));
  return live;
}

test('real manifest lists every fragment once, in area folders, and the build order starts with core/storage', async () => {
  const names = await wcPartNames(path.join(root, 'src', 'live'));
  assert.equal(names[0], 'core/storage.js');
  assert.ok(names.every(n => n.includes('/')), 'no fragment left at the top of src/live/wc');
  assert.equal(new Set(names).size, names.length);
  for (const p of await wcPartFiles(root)) await fs.access(p.path);
});

test('manifest mismatches stop the build with the fragment name', async () => {
  let live = await fake(['a/one.js', 'a/two.js'], {parts: ['a/one.js']});
  try { await assert.rejects(wcPartNames(live), /manifest\.json 에 없는 조각 a\/two\.js/); } finally { await fs.rm(live, {recursive: true, force: true}); }
  live = await fake(['a/one.js'], {parts: ['a/one.js', 'a/gone.js']});
  try { await assert.rejects(wcPartNames(live), /파일이 없는 조각 a\/gone\.js/); } finally { await fs.rm(live, {recursive: true, force: true}); }
  live = await fake(['a/one.js'], {parts: ['a/one.js', 'a/one.js']});
  try { await assert.rejects(wcPartNames(live), /두 번 적힌 조각/); } finally { await fs.rm(live, {recursive: true, force: true}); }
});

test('manifest order wins over file names; without a manifest top-level files are used by name', async () => {
  let live = await fake(['b/z.js', 'a/a.js'], {parts: ['b/z.js', 'a/a.js']});
  try { assert.deepEqual(await wcPartNames(live), ['b/z.js', 'a/a.js']); } finally { await fs.rm(live, {recursive: true, force: true}); }
  live = await fake(['02-b.js', '01-a.js']);
  try { assert.deepEqual(await wcPartNames(live), ['01-a.js', '02-b.js']); } finally { await fs.rm(live, {recursive: true, force: true}); }
});
