// 배치 측정: 지금 보이는 화면에서 잘림·겹침·가로 넘침·한 글자씩 꺾인 글자를 찾는다. visual-snap.mjs --fit 이 화면마다 부른다.
// 페이지 안에서 도는 함수라 바깥 이름을 쓰지 않는다. 돌려주는 값: [{kind, at, text, px}]
export function layoutProbe(inner) {
  const root = inner || document.querySelector('#bwyfgw-workcenter').shadowRoot, W = inner ? inner.defaultView.innerWidth : innerWidth, out = [], seen = new Set();
  const name = e => { const a = []; for (let n = e; n && n.nodeType === 1 && a.length < 4; n = n.parentElement) { a.unshift(n.id ? '#' + n.id : n.tagName.toLowerCase() + [...n.classList].slice(0, 2).map(c => '.' + c).join('') + (n.dataset.act ? '[' + n.dataset.act + ']' : '')); if (n.id) break; } return a.join('>'); };
  const add = (kind, e, px) => { const at = name(e), k = kind + at; if (seen.has(k)) return; seen.add(k); out.push({kind, at, text: (e.innerText || e.getAttribute('aria-label') || e.placeholder || '').trim().replace(/\s+/g, ' ').slice(0, 40), px: Math.round(px)}); };
  const cs = new Map(), css = e => cs.get(e) || (cs.set(e, (inner ? inner.defaultView : window).getComputedStyle(e)), cs.get(e));
  const shown = e => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && e.checkVisibility() && css(e).visibility !== 'hidden' && !(css(e).clipPath || '').startsWith('inset(50%') && Number(css(e).opacity) > 0.05; };
  const modal = [...root.querySelectorAll('[role="dialog"], .modal, .menu')].filter(shown).at(-1), scope = modal || root.querySelector('#wc') || root.body || root;
  const all = [...scope.querySelectorAll('*')].filter(e => !e.closest('svg') && shown(e));
  // 스크롤 상자·잘라 내는 상자 밖을 뺀, 실제로 보이는 영역
  const vis = e => { let {left, top, right, bottom} = e.getBoundingClientRect(); for (let p = e.parentElement; p && css(e).position !== 'fixed'; p = p.parentElement) { const o = css(p); if (o.overflowX !== 'visible' || o.overflowY !== 'visible') { const b = p.getBoundingClientRect(); left = Math.max(left, b.left); right = Math.min(right, b.right); top = Math.max(top, b.top); bottom = Math.min(bottom, b.bottom); } if (o.position === 'fixed') break; } return {left, top, right, bottom}; };
  const own = e => [...e.childNodes].some(n => n.nodeType === 3 && n.nodeValue.trim());
  const lines = e => { const g = e.ownerDocument.createRange(); g.selectNodeContents(e); const ys = []; for (const r of g.getClientRects()) if (r.width > 1 && !ys.some(y => Math.abs(y - r.top) < 6)) ys.push(r.top); return ys.length; };
  for (const e of all) {
    const s = css(e), r = e.getBoundingClientRect();
    if (/auto|scroll/.test(s.overflowX) && e.scrollWidth > e.clientWidth + 2) add('가로 스크롤', e, e.scrollWidth - e.clientWidth);
    const act = e.matches('button, a, input, select, textarea, summary, [data-act]');
    if (!act && !own(e)) continue;
    if (e.closest('.rv-d')) continue; // 할 일 시간 띠의 날짜 눈금: 끌거나 화살표로 넘겨 보는 띠라 창 밖 날짜는 잘린 것이 아니다
    // 잘림: 감싼 상자(가로로 밀어 볼 수 있는 상자 제외)나 창 밖으로 나간 만큼
    if (s.position !== 'fixed') for (let p = e.parentElement; p; p = p.parentElement) {
      const o = css(p); if (/auto|scroll/.test(o.overflowX) && p.id !== 'main') break;
      if (o.overflowX !== 'visible') { const b = p.getBoundingClientRect(), bare = parseFloat(s.borderRightWidth) === 0, d = Math.max(r.right - (bare ? parseFloat(s.paddingRight) : 0) - b.right, b.left - r.left - (bare ? parseFloat(s.paddingLeft) : 0)); if (d > 3 && o.textOverflow !== 'ellipsis') add('잘림', e, d); if (o.textOverflow === 'ellipsis' || d > 3) break; }
      if (css(p).position === 'fixed') break;
    }
    if (r.right > W + 2 || r.left < -2) { let p = e, ok = false; while ((p = p.parentElement)) if (/auto|scroll/.test(css(p).overflowX)) { ok = true; break; } if (!ok) add('창 밖', e, Math.max(r.right - W, -r.left)); }
    if (own(e)) {
      const t = e.innerText ? e.innerText.trim() : '', fs = parseFloat(s.fontSize) || 14, n = t.length;
      if (n >= 3 && r.width < fs * 2.6 && lines(e) >= 3) add('글자 꺾임', e, r.width);
      if (act && n && n <= 8 && !/\n/.test(t) && lines(e) > 1 && e.children.length < 2) add('단추 글자 두 줄', e, r.width);
      if (s.textOverflow === 'ellipsis' && s.overflowX !== 'visible' && e.scrollWidth > e.clientWidth + 1 && e.clientWidth < fs * 5) add('너무 줄임', e, e.clientWidth);
      if (s.whiteSpace.includes('nowrap') && s.overflowX === 'visible' && e.scrollWidth > e.clientWidth + 3 && s.display !== 'inline' && e.clientWidth) add('글자 넘침', e, e.scrollWidth - e.clientWidth);
    }
  }
  // 겹침: 서로 품지 않는 단추·입력칸·글자끼리
  const box = all.filter(e => (e.matches('button, input:not([type="checkbox"]):not([type="radio"]), select, textarea') || own(e)) && !e.closest('[aria-hidden="true"]')).map(e => [e, vis(e)]).filter(([, r]) => r.bottom - r.top > 5 && r.right - r.left > 3 && r.bottom > 0 && (inner || r.top < innerHeight)).slice(0, 1500);
  box.sort((a, b) => a[1].top - b[1].top);
  const layer = e => { for (let n = e; n && n !== scope; n = n.parentElement) if (/absolute|fixed|sticky/.test(css(n).position)) return n; return null; };
  for (let i = 0; i < box.length; i++) for (let j = i + 1; j < box.length && box[j][1].top < box[i][1].bottom - 3; j++) {
    const [a, p] = box[i], [b, q] = box[j]; if (a.contains(b) || b.contains(a)) continue;
    const w = Math.min(p.right, q.right) - Math.max(p.left, q.left), h = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
    if (w > 4 && h > 5 && layer(a) === layer(b) && css(a).display !== 'inline' && css(b).display !== 'inline') add('겹침', b, w);
  }
  // 비서가 만든 문서 틀(오늘 브리핑)은 그 안에서도 잰다
  const f = !inner && root.querySelector('#briefFrame');
  if (f && f.contentDocument && f.contentDocument.body) out.push(...layoutProbe(f.contentDocument).map(x => ({...x, at: '브리핑 ' + x.at})));
  return out;
}
