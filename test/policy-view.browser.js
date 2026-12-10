// node scripts/e2e.mjs --script test/policy-view.browser.js (둘러보기 전용)
(async () => {
  const root = document.querySelector('#bwyfgw-workcenter').shadowRoot;
  const $ = sel => root.querySelector(sel);
  const waitFor = async sel => {
    for (let i = 0; i < 100 && !$(sel); i++) await new Promise(r => setTimeout(r, 50));
    if (!$(sel)) throw Error('화면에 없음: ' + sel);
    return $(sel);
  };
  (await waitFor('nav a[data-v="policy"]')).click();
  await waitFor('#pol-list .pol-row');
  const steps = [];
  const check = (name, ok) => steps.push({journey: '정책 동향', name, ok: !!ok});
  check('왼쪽 메뉴에서 열린 정책 동향: 제목·선택 주제·메뉴 표시', $('#main h1').textContent === '정책 동향' && $('#main .pgh .sub').textContent === '청소년' && $('nav a[data-v="policy"]').getAttribute('aria-current') === 'page' && !$('#main [role="tab"][data-v="policy"]'));
  check('왼쪽 메뉴 숫자: 7일 안 마감 입법예고', /^\d+$/.test(($('nav a[data-v="policy"] .n') || {}).textContent || ''));
  $('[data-act="polTopic"][data-v="young"]').click();
  check('마지막 본 주제를 기억', JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => /policyView$/.test(k)) || 'x') || '{}').topic === 'young');
  $('[data-act="polTopic"][data-v="youth"]').click();
  const sections = [...root.querySelectorAll('#main section.pol-sec')];
  check('출처를 비교와 자료 목록보다 먼저 표시', sections.map(s => s.id).join(',') === 'pol-summary,pol-scope,pol-compare,pol-list');
  check('출처와 비교 기준 표시', ['열린국회정보', '법제처', '행정안전부', '지난달까지'].every(t => $('#pol-scope').textContent.includes(t)));
  for (const s of sections) {
    const jump = $(`[role="navigation"] button[data-v="${s.id}"]`);
    jump?.click();
    check(s.querySelector('h2').textContent + ' 바로가기와 키보드 초점', jump && root.activeElement === s.querySelector('h2'));
  }
  const count = () => root.querySelectorAll('#pol-list .pol-row').length;
  const before = count();
  $('[data-act="polMore"]').click();
  check('목록 더 보기', count() > before);
  const tick = () => new Promise(r => setTimeout(r, 30));
  const group = name => [...root.querySelectorAll('#pol-list [aria-label="자료 묶음"] button')].find(x => x.textContent.trim() === name);
  const tabBtn = id => root.querySelector('#pol-list [role="tab"][data-v="' + id + '"]');
  // v1.114 핵심 한눈에·달별 막대 거르기·처리 현황·거르기 칸·묶음 탭(지원 서비스 탭 복구)
  check('핵심 한눈에 카드', root.querySelectorAll('#pol-summary .pol-hi-c').length >= 3);
  const bars = [...root.querySelectorAll('#pol-compare [data-act="polMon"]')], big = bars.reduce((m, x) => (Number(x.querySelector('em').textContent) > Number(m.querySelector('em').textContent) ? x : m), bars[0]);
  check('달별 막대가 단추', bars.length === 12 && big.getAttribute('aria-pressed') === 'false');
  big.click(); await tick();
  check('막대를 누르면 그 달만 거름', !!$('#pol-list [data-act="polMonClear"]') && count() > 0 && count() <= Number(big.querySelector('em').textContent) && $('#pol-list [role="tab"][aria-selected="true"]').dataset.v === 'bill');
  $('#pol-list [data-act="polMonClear"]').click(); await tick();
  check('달 거르기 풀기', !$('#pol-list [data-act="polMonClear"]') && count() > before - 1);
  const leg = $('#pol-compare [data-act="polSt"]'); leg.click(); await tick();
  check('처리 현황을 누르면 목록을 그 결과로 거름', !!$('#pol-list [data-act="polStClear"]') && count() > 0);
  $('#pol-list [data-act="polStClear"]').click(); await tick();
  const q = $('#polQ');
  q.value = '존재하지않는낱말'; q.dispatchEvent(new Event('input', {bubbles: true, composed: true})); await tick();
  check('검색칸: 맞는 것이 없으면 거르기 풀기 안내', !!$('#polListBody [data-act="polFilterClear"]') && $('#polQ') === q);
  q.value = '예시'; q.dispatchEvent(new Event('input', {bubbles: true, composed: true})); await tick();
  check('검색칸: 글자를 쳐도 칸을 다시 그리지 않고 목록만 바뀜', count() > 0 && $('#polQ') === q);
  q.value = ''; q.dispatchEvent(new Event('input', {bubbles: true, composed: true})); await tick();
  group('정부·지원').click(); await tick();
  check('정부·지원 묶음에 정부 발표와 지원 서비스', !!tabBtn('gov') && !!tabBtn('benefit') && !tabBtn('bill'));
  tabBtn('benefit').click(); await tick();
  check('지원 서비스 탭이 열림', tabBtn('benefit').getAttribute('aria-selected') === 'true' && count() > 0);
  group('법령').click(); await tick();
  tabBtn('rule').click(); await tick();
  check('행정규칙 탭 자료', tabBtn('rule').getAttribute('aria-selected') === 'true' && count() > 0);
  tabBtn('expc').click(); await tick();
  check('법령해석 탭 자료', tabBtn('expc').getAttribute('aria-selected') === 'true' && count() > 0);
  check('인구 추이 카드와 행정동 목록', !!$('#pol-compare svg polyline') && root.querySelectorAll('#pol-compare .pol-cm li').length >= 5);
  tabBtn('ordin').click(); await tick();
  check('자치법규 지역 선택 보존', !!$('[data-act="polRegion"]') && count() > 0);
  return {steps};
})();
