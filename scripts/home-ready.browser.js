// Local synthetic benchmark: node scripts/e2e.mjs --script scripts/home-ready.browser.js --query '?closed' --json
// Uses disposable demo storage only. Measures the first sampled frame with each DOM marker, not server latency.
(async () => {
  if (location.hostname !== '127.0.0.1' || !document.querySelector('.gw-note')) throw Error('둘러보기에서만 실행합니다');
  const samples = [], errors = [];
  runs: for (let i = 0; i < 20; i++) for (const mode of ['empty', 'reopen']) {
    const frame = document.createElement('iframe');
    frame.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;background:white;z-index:99999';
    if (mode === 'empty') {
      for (const k of Object.keys(localStorage)) if (k.startsWith('bwyfgw:wc:')) localStorage.removeItem(k);
      localStorage.setItem('bwyfgw:wc:D1001:settings', JSON.stringify({budget:[{project:'Y101',label:'청소년 자치활동 지원',filter:'사111'}]}));
    }
    frame.src = '/?gw-view=home'; const start = performance.now();
    document.body.append(frame);
    let home = null, budget = null;
    try {
      while (performance.now() - start < 5000) {
        await new Promise(r => requestAnimationFrame(r));
        const root = frame.contentDocument?.querySelector('#bwyfgw-workcenter')?.shadowRoot;
        if (!root) continue;
        const now = performance.now() - start;
        if (home === null && root.querySelector('#hmHead h1')?.getBoundingClientRect().width) home = Math.round(now);
        if (home !== null && root.querySelector('.hmx-big b')?.getBoundingClientRect().width) {
          budget = Math.round(now);
          if (i === 0) {
            root.querySelector('[data-act="homeBudView"][data-v="left"]').click();
            if (!root.querySelector('.hmx-budget .hmx-note')?.textContent.includes('올해 남은 기간')) errors.push('잔액 기준선');
            root.querySelector('[data-act="homeBudView"][data-v="rate"]').click();
            if (!root.querySelector('.hmx-budget .hmx-note')?.textContent.includes('올해 경과')) errors.push('집행률 복귀');
          }
          break;
        }
      }
    } finally { frame.remove(); }
    samples.push({mode, home, budget});
    if (budget === null) { errors.push(mode + ': 예산 준비 시간 초과'); break runs; }
  }
  const summary = {};
  for (const mode of ['empty','reopen']) for (const key of ['home','budget']) {
    const v = samples.filter(x => x.mode === mode && x[key] !== null).map(x => x[key]).sort((a,b) => a-b);
    summary[mode + '-' + key] = {n:v.length, medianMs:v.length ? (v[Math.floor((v.length-1)/2)]+v[Math.floor(v.length/2)])/2 : null, p95Ms:v[Math.ceil(v.length*.95)-1] ?? null};
  }
  return {ok: samples.length === 40 && !errors.length, errors, summary, samples};
})()
