// node scripts/e2e.mjs --script test/attendance-time.browser.js
(async () => {
  const root = document.querySelector('#bwyfgw-workcenter').shadowRoot;
  const wait = async sel => { for (let i = 0; i < 120 && !root.querySelector(sel); i++) await new Promise(r => setTimeout(r, 50)); return root.querySelector(sel); };
  (await wait('nav [data-v="attendance"]')).click();
  const pane = await wait('.att-calendar-pane');
  const fixture = document.createElement('div'); fixture.className = 'att';
  fixture.innerHTML = '<div class="c"><div class="att-cell-item"><span class="att-cell-name">연장근무</span><span class="att-cell-time">18:00~21:00</span></div></div>'; 
  pane.append(fixture);
  const t = fixture.querySelector('.att-cell-time'), steps = [];
  for (const width of [700, 640, 500, 300]) {
    pane.style.width = width + 'px';
    const style = getComputedStyle(t), hidden = style.display === 'none';
    steps.push({journey:'근태 시간 표시',name:width+'px: 시간은 한 줄로 온전히 표시되거나 상세에서 확인',ok:hidden || (style.whiteSpace === 'nowrap' && t.scrollWidth <= t.clientWidth + 1)});
  }
  fixture.remove(); pane.style.width = '';
  return {steps};
})();
