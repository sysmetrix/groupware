// v1.71 작업 속도: CSS 사전 압축을 같은 결과의 빠른 방식으로 바꾸고, 멈춘 시험이 검사 전체를 붙잡지 않게 시간 제한을 둔다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {packCssDictionary} from '../scripts/live-build.mjs';

// 예전 방식(매번 모든 후보를 다시 세는 탐욕)을 그대로 옮긴 기준 구현. 2차 사전만 비교한다.
function referenceExtra(firstPacked, wcCssSlim) {
  const found = new Set([...(firstPacked.match(/\.[\w-]{4,}|[\w-]+:[^;{}\n~^]+(?=[;{}])/g) || []), ...(firstPacked.match(/[^;{}\n]{8,}(?=[;{}])/g) || [])]);
  const candidates = new Set([...found].filter(value => firstPacked.indexOf(value, firstPacked.indexOf(value) + value.length) >= 0));
  let packedCss = firstPacked; const extra = {};
  for (const ch of Array.from({length: 0x700}, (_, i) => String.fromCharCode(0x100 + i))) {
    let best = '', bestGain = 0;
    for (const value of candidates) {
      const gain = (packedCss.split(value).length - 1) * (Buffer.byteLength(value) - 2) - Buffer.byteLength(JSON.stringify(value)) - 7;
      if (gain > bestGain) { best = value; bestGain = gain; }
    }
    if (!best) break;
    if (wcCssSlim.includes(ch) || packedCss.includes(ch)) continue;
    extra[ch] = best; packedCss = packedCss.split(best).join(ch); candidates.delete(best);
  }
  return {packedCss, extra};
}

// 실제 화면 CSS를 닮은 합성 CSS(토큰 기호 '~' 없음). 같은 선언이 여러 규칙에 반복되어 2차 사전이 수십 개 생긴다.
function sampleCss(n = 220) {
  const decl = ['display:flex', 'align-items:center', 'padding:4px 8px', 'color:var(--muted)', 'border-radius:8px', 'gap:6px', 'font-size:13px', 'background:var(--card)', 'border:1px solid var(--line2)', 'margin:0 0 8px', 'grid-template-columns:1fr auto', 'white-space:nowrap', 'min-width:0', 'line-height:1.5', 'font-weight:600'];
  const out = [];
  for (let i = 0; i < n; i++) {
    const pick = decl.filter((_, j) => (i * 7 + j * 3) % 5 < 3);
    out.push(`.wc .blk-${i % 37}-item${i % 11 ? ' .row-body' : ''}{${pick.join(';')}}`);
  }
  return out.join('\n');
}

test('CSS 2차 사전: 빠른 방식이 예전 방식과 같은 토큰·같은 순서·같은 결과를 낸다', () => {
  const css = sampleCss();
  const expr = packCssDictionary(css);
  // 식에서 압축 문자열과 2차 사전을 꺼내 기준 구현과 비교한다
  const m = expr.match(/^("(?:[^"\\]|\\.)*")\.replace\(\/\[\\u0100-\\u07ff\]\/g,m=>\((\{.*?\})\)\[m\]\?\?m\)/);
  assert.ok(m, '식 모양');
  const packed = JSON.parse(m[1]), extra = JSON.parse(m[2]);
  // 1차 치환은 식 안의 사전으로 다시 만든다
  const unpack = JSON.parse(expr.match(/m=>\((\{"~.*\})\)\[m\]\)$/)[1]);
  const first = Object.entries(unpack).reduce((acc, [k, v]) => acc.split(v).join(k), css);
  const ref = referenceExtra(first, css);
  assert.ok(Object.keys(ref.extra).length >= 10, '2차 사전이 충분히 만들어지는 입력');
  assert.deepEqual(extra, ref.extra);
  assert.equal(packed, ref.packedCss);
});

test('멈춘 시험이 검사 전체를 붙잡지 않게 시험마다 10분 제한', () => {
  const harness = readFileSync(new URL('../scripts/harness.mjs', import.meta.url), 'utf8');
  assert.match(harness, /'--test', '--test-timeout=600000'/);
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.match(pkg.scripts.test, /--test-timeout=600000/);
});
