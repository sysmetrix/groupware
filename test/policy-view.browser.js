// node scripts/e2e.mjs --script test/policy-view.browser.js (둘러보기 전용)
(async () => {
  const root = document.querySelector('#bwyfgw-workcenter').shadowRoot;
  const $ = sel => root.querySelector(sel);
  const waitFor = async sel => {
    for (let i = 0; i < 100 && !$(sel); i++) await new Promise(r => setTimeout(r, 50));
    if (!$(sel)) throw Error('화면에 없음: ' + sel);
    return $(sel);
  };
  (await waitFor('nav [data-v="report"]')).click();
  (await waitFor('[role="tab"][data-v="policy"]')).click();
  await waitFor('#pol-list .pol-row');
  const steps = [];
  const check = (name, ok) => steps.push({journey: '정책 동향', name, ok: !!ok});
  check('탭 제목과 선택 주제', $('#main h1').textContent === '보고' && $('#main .pgh .sub').textContent === '청소년');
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
  $('[data-act="polTab"][data-v="ordin"]').click();
  check('자치법규 지역 선택 보존', !!$('[data-act="polRegion"]') && count() > 0);
  return {steps};
})();
