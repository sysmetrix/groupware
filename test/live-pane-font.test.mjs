import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const read = p => readFile(new URL('../src/live/wc/' + p, import.meta.url), 'utf8');
test('고른 글꼴 하나만 받고, KoPub은 이 PC에 설치된 것만 쓴다', async () => {
 const s = (await read('core/shell.js')).replace(/\r\n/g, '\n'), src = s.slice(s.indexOf('  const FONTS = {'), s.indexOf('  // 런처는 그룹웨어 문서에 있으므로'));
 const run = async (font, {fail = false} = {}) => {
  const made = [], fonts = new Set(), css = {}, note = {html: ''};
  class FontFace { constructor(family, from, o) { this.family = family; this.src = from; this.weight = o.weight; made.push(this); } load() { return fail ? Promise.reject(new Error('x')) : Promise.resolve(); } }
  const ctx = {FontFace, S: {settings: {font}}, $: () => note, htmlSet: (n, h) => { n.html = h; }, document: {fonts, documentElement: {style: {setProperty: (k, v) => { css[k] = v; }, getPropertyValue: k => css[k] || ''}}}};
  vm.createContext(ctx); vm.runInContext(src + '\nthis.fontUse = fontUse; fontUse(S.settings.font); fontUse(S.settings.font);', ctx);
  await new Promise(r => setTimeout(r, 5));
  return {made, fonts, stack: css['--bwyfgw-font'], note: note.html, use: ctx.fontUse};
 };
 const noto = await run('noto'); assert.deepEqual(noto.made.map(f => f.weight), ['400', '500', '700']); assert.match(noto.stack, /^"Noto Sans KR","NotoSans"/);
 assert.match((await run(undefined)).stack, /^"Noto Sans KR"/); assert.match((await run('constructor')).stack, /^"Noto Sans KR"/);
 const pre = await run('pretendard'); assert.equal(pre.made.length, 1); assert.match(pre.stack, /^"Pretendard Variable"/); assert.equal(pre.note, '');
 const ko = await run('kopub'); assert.equal(ko.made.length, 2); for (const f of ko.made) { assert.match(f.src, /^local\(/); assert.doesNotMatch(f.src, /url\(|https?:/); }
 const miss = await run('kopub', {fail: true}); assert.equal(miss.fonts.size, 0, '쓸 수 없는 글꼴은 목록에서 뺀다'); assert.match(miss.note, /KoPub 돋움체가 없어/); assert.match(miss.note, /https:\/\/www\.kopus\.org\//);
 assert.match((await run('noto', {fail: true})).note, /받지 못해/);
});
test('detail retains a fallback opener only when original opener is absent', async () => {
 const s = await read('work/detail-pane.js');
 assert.match(s, /const hasInlineOpen = !!ph\.querySelector/);
 assert.match(s, /hasInlineOpen \? '[^']+' : '<button class="btn primary" data-act="paneOpenMain">/);
 assert.match(s, /data-act="mailOpenItem"/);
});
