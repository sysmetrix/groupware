// node scripts/e2e.mjs --script test/home-info.browser.js (둘러보기 전용: 홈의 정책 동향·관련 뉴스·날씨 카드)
(async () => {
  const root = document.querySelector('#bwyfgw-workcenter').shadowRoot;
  const $ = sel => root.querySelector(sel);
  const waitFor = async (sel, ms = 8000) => {
    for (let i = 0; i < ms / 50 && !$(sel); i++) await new Promise(r => setTimeout(r, 50));
    if (!$(sel)) throw Error('화면에 없음: ' + sel);
    return $(sel);
  };
  const steps = [];
  const check = (name, ok) => steps.push({journey: '홈 정책·뉴스·날씨', name, ok: !!ok});
  (await waitFor('nav [data-v="home"]')).click();
  await waitFor('#hmInfo .hmp-b');
  await waitFor('#hmWx .wx-temp');
  await waitFor('#hmInfo .nw-row');
  check('달별 막대 12개', root.querySelectorAll('#hmInfo [data-act="hmPolBar"]').length === 12);
  check('날씨 기온·시간별 12칸·미세먼지 표시', $('#hmWx .wx-temp').textContent.trim().endsWith('°') && root.querySelectorAll('#hmWx .wx-hours li').length === 12 && !!$('#hmWx .wx-air .wx-chip'));
  check('뉴스 5건과 더 보기', root.querySelectorAll('#hmInfo .nw-row').length === 5 && !!$('#hmInfo [data-act="newsMore"]'));
  const link = $('#hmInfo .nw-row');
  check('뉴스 링크는 새 탭·noopener', link.target === '_blank' && /noopener/.test(link.rel) && /^https:/.test(link.href));
  const bar = root.querySelectorAll('#hmInfo [data-act="hmPolBar"]')[3];
  bar.click();
  check('막대를 누르면 그 달 법률안 목록', $('#hmInfo .hmp-lh b').textContent.includes('발의 법률안') && $('#hmInfo [data-act="hmPolBar"][aria-pressed="true"]'));
  $('#hmInfo [data-act="hmPolBar"][aria-pressed="true"]').click();
  check('같은 막대를 다시 누르면 해제', !$('#hmInfo [data-act="hmPolBar"][aria-pressed="true"]'));
  $('#hmInfo [data-act="hmPolTopic"][data-v="young"]').click();
  check('주제 칩을 바꾸면 뉴스 제목도 바뀜', $('#hmInfo .hm-news .hm-card-k').textContent.includes('청년') && $('#hmInfo .hm-pol .chip.on').textContent === '청년');
  $('#hmInfo [data-act="newsMore"]').click();
  check('뉴스 더 보기', root.querySelectorAll('#hmInfo .nw-row').length === 6);
  $('#hmWx [data-act="wxTab"][data-v="days"]').click();
  check('3일 예보 보기', root.querySelectorAll('#hmWx .wx-days li').length === 3);
  $('#hmInfo [data-act="newsScope"][data-v="local"]').click();
  check('부천 소식으로 바꿔도 목록 유지', root.querySelectorAll('#hmInfo .nw-row').length > 0 && $('#hmInfo [data-act="newsScope"][data-v="local"]').getAttribute('aria-pressed') === 'true');
  return {steps};
})();
