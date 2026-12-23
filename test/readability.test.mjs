// 연한 색 면 위의 글자가 잘 읽히는지: 같은 규칙에서 글자색과 면 색을 함께 정한 곳의 대비를 밝은·어두운 테마로 계산한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = p => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
const css = read('../src/live/wc.css').replace(/\/\*[\s\S]*?\*\//g, '');
const shell = read('../src/live/wc/core/shell.js');
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(m => ({s: m[1].trim(), b: m[2]}));
const tokens = sel => Object.fromEntries(rules.filter(r => r.s === sel).flatMap(r => [...r.b.matchAll(/(--[\w-]+):(#[0-9a-f]{3,6})\b/gi)].map(m => [m[1], m[2]])));
const light = tokens('.wc'), dark = {...light, ...tokens('.wc.dark')};
const rgb = h => { h = h.slice(1); if (h.length === 3) h = [...h].map(c => c + c).join(''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255); };
const lum = h => rgb(h).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((a, v, i) => a + v * [.2126, .7152, .0722][i], 0);
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
const value = (b, prop) => new RegExp(`(?:^|;)\\s*${prop}:\\s*var\\((--[\\w-]+)`).exec(b)?.[1];

test('연한 색 면 위의 글자는 대비 5.5:1 이상이다(밝게·어둡게)', () => {
  const low = [];
  for (const {s, b} of rules) {
    const fg = value(b, 'color'), bg = value(b, 'background(?:-color)?');
    if (s === '.wc .td-chk') continue; // 체크 전에는 표시가 보이지 않는 것이 맞다
    if (!fg || !/^--(?:.*-soft|soft|sel|card|bg)$/.test(bg || '')) continue;
    for (const [name, t] of [['밝게', light], ['어둡게', dark]]) if (t[fg] && t[bg] && ratio(t[fg], t[bg]) < 5.5) low.push(`${name} ${s.slice(0, 70)} ${fg}/${bg} ${ratio(t[fg], t[bg]).toFixed(2)}`);
  }
  assert.deepEqual(low, []);
});

test('보조 글자는 흰 면·회색 면·고른 줄에서 5.5:1 이상이다', () => {
  for (const t of [light, dark]) for (const bg of ['--card', '--bg', '--soft', '--sel', '--accent-soft']) assert.ok(ratio(t['--muted'], t[bg]) >= 5.5, `${bg} ${ratio(t['--muted'], t[bg]).toFixed(2)}`);
});

test('계획서·문서 링크는 파란 면에서도 검은 글자다', () => {
  assert.match(css, /\.wc \.td-ql-b\{[^}]*color:var\(--fg\)/);
  const [, bg, fg] = /\[data-bwyfgw-bar\]>button\{[^}]*background:(#\w{6});color:(#\w{6})/.exec(shell);
  assert.ok(ratio(fg, bg) >= 12);
  const hover = /\[data-bwyfgw-bar\]>button:is\(:hover[^{]*\{background:(#\w{6})/.exec(shell)[1];
  assert.ok(ratio(fg, hover) >= 12);
});