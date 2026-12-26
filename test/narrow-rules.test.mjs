// 좁은 창 규칙(max-width)을 그 뒤에 나온 일반 규칙이 덮으면 좁은 창에서만 조용히 깨진다(v1.254.0 알림 목록: 제목이 두 자만 보였다).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {layoutProbe} from '../scripts/lib/layout-probe.mjs';
import {FIT_WIDTHS, groupLayout} from '../scripts/visual-snap.mjs';

const css = fs.readFileSync(new URL('../src/live/wc.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** {sel, cond, props} 목록. 조건(@media·@container) 안의 규칙은 cond 에 조건을 적는다. */
function rules(text, cond = '', out = []) {
  let i = 0;
  while (i < text.length) {
    const open = text.indexOf('{', i); if (open < 0) break;
    const head = text.slice(i, open).split(';').at(-1).trim(); let depth = 1, j = open + 1;
    while (depth && j < text.length) { if (text[j] === '{') depth++; else if (text[j] === '}') depth--; j++; }
    const body = text.slice(open + 1, j - 1); i = j;
    if (/^@(media|container)/.test(head)) rules(body, cond + head, out);
    else if (!head.startsWith('@')) for (const sel of head.split(/,(?![^(]*\))/)) out.push({sel: sel.trim(), cond, props: Object.fromEntries(body.split(';').map(d => { const k = d.indexOf(':'); return [d.slice(0, k).trim(), d.slice(k + 1).trim()]; }).filter(([k]) => k))});
  }
  return out;
}

/** 뒤의 일반 규칙에 덮였고, 그 뒤로 좁은 창 규칙이 다시 나오지도 않는 것 */
function lost(text) {
  const all = rules(text), found = new Set();
  all.forEach((r, i) => {
    if (!/max-width/.test(r.cond)) return;
    for (const [k, v] of Object.entries(r.props)) {
      if (/!important/.test(v)) continue;
      const over = all.findLastIndex((q, n) => n > i && !q.cond && q.sel === r.sel && k in q.props && q.props[k] !== v);
      if (over >= 0 && !all.slice(over + 1).some(q => /max-width/.test(q.cond) && q.sel === r.sel && k in q.props)) found.add(r.sel + ' · ' + k);
    }
  });
  return [...found];
}

// 확인하고 둔 것: 뒤의 일반 규칙이 지금 모양이다.
const KNOWN = new Set([]);

test('좁은 창 규칙을 뒤의 일반 규칙이 덮지 않는다', () => {
  assert.deepEqual(lost('@container (max-width:680px){.a{width:1px}} .a{width:2px}'), ['.a · width'], '검사 자체가 잡아내는지');
  assert.deepEqual(lost(css).filter(x => !KNOWN.has(x)), [], '좁은 창 규칙을 일반 규칙 뒤로 옮기거나, 둬도 되면 KNOWN 에 적는다');
});

test('배치 측정(--fit)은 휴대폰부터 노트북 폭까지 재고, 같은 자리는 한 줄로 묶는다', () => {
  assert.deepEqual([FIT_WIDTHS[0], FIT_WIDTHS.at(-1)], [390, 1280]);
  assert.equal(typeof layoutProbe, 'function');
  const g = groupLayout([{kind: '잘림', at: 'a', text: '', px: 4, width: 390, screen: 'home'}, {kind: '잘림', at: 'a', text: '', px: 9, width: 560, screen: 'mail'}]);
  assert.equal(g.length, 1);
  assert.equal(g[0].px, 9);
  assert.deepEqual(g[0].where, {390: ['home'], 560: ['mail']});
});
