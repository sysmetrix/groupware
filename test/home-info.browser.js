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
  $('#hmWx [data-act="wxFc"]').click();
  check('날씨는 3일 예보가 기본이고 시간별 탭은 오른쪽', root.querySelectorAll('#hmWx .wx-days li').length === 3 && [...root.querySelectorAll('#hmWx [data-act="wxTab"]')].map(b => b.dataset.v).join() === 'days,hours');
  if (!$('#hmWx [data-act="wxTab"]')) $('#hmWx [data-act="wxFc"]').click(); // v1.111 예보는 접혀 있다
  $('#hmWx [data-act="wxTab"][data-v="hours"]').click();
  check('날씨 기온·시간별 12칸(가로 스크롤 없음)·미세먼지 표시', $('#hmWx .wx-temp').textContent.trim().endsWith('°') && root.querySelectorAll('#hmWx .wx-hours li').length === 12 && $('#hmWx .wx-hours').scrollWidth <= $('#hmWx .wx-hours').clientWidth + 1 && !!$('#hmWx .wx-air .wx-chip'));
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
  check('3일 예보 다시 보기', root.querySelectorAll('#hmWx .wx-days li').length === 3);
  $('#hmInfo [data-act="newsScope"][data-v="local"]').click();
  check('부천 소식으로 바꿔도 목록 유지', root.querySelectorAll('#hmInfo .nw-row').length > 0 && $('#hmInfo [data-act="newsScope"][data-v="local"]').getAttribute('aria-pressed') === 'true');
  // v1.171 온통청년: 키가 있으면 홈 카드의 '온통청년' 자료 종류(청년·청소년 주제에만 있다)에 범위 순서 목록이 나온다(둘러보기는 지어낸 자료)
  $('#hmInfo [data-act="hmPolSrc"][data-v="ythp"]').click();
  check('온통청년: 홈 카드에 청년정책이 부천 → 경기도 → 중앙 순으로', root.querySelectorAll('#hmInfo .hmp-feed .hmp-row').length >= 3 && /부천시/.test($('#hmInfo .hmp-feed .hmp-row').textContent) && $('#hmInfo [data-act="hmPolSrc"][data-v="ythp"]').getAttribute('aria-pressed') === 'true');
  // v1.108 정책 피드: 홈 카드의 자료 종류와 정책 동향 화면의 새 탭
  $('#hmInfo [data-act="hmPolSrc"][data-v="notice"]').click();
  check('입법예고: D-일수가 마감 임박 순', root.querySelectorAll('#hmInfo .hmp-feed .hmp-row').length >= 3 && /^D-\d+$|오늘 마감/.test($('#hmInfo .hmp-feed .hmp-d').textContent.trim()));
  const dd = [...root.querySelectorAll('#hmInfo .hmp-feed .hmp-d')].map(e => (/오늘/.test(e.textContent) ? 0 : +e.textContent.replace(/\D/g, '')));
  check('입법예고 마감 순서 정렬', dd.every((v, i) => i === 0 || dd[i - 1] <= v));
  $('#hmInfo [data-act="hmPolSrc"][data-v="gov"]').click();
  check('정부 발표 목록', root.querySelectorAll('#hmInfo .hmp-feed .hmp-row, #hmInfo .hm-empty').length > 0 && $('#hmInfo [data-act="hmPolSrc"][data-v="gov"]').getAttribute('aria-pressed') === 'true');
  $('#hmInfo [data-act="hmPolTopic"][data-v="ai"]').click();
  check('AI·AX 주제 선택', $('#hmInfo .hm-pol .chip.on').textContent === 'AI·AX');
  $('#hmInfo [data-act="hmPolOpen"][data-v="gov"]').click();
  await waitFor('#pol-list');
  check('전체 보기로 정책 동향 정부 발표 탭', $('[role="tab"][data-act="polTab"][aria-selected="true"]').textContent.startsWith('정부 발표'));
  check('AI·AX 주제에는 온통청년 탭과 청년 묶음 이름이 없음', !$('[data-act="polTab"][data-v="ythp"]') && !/청년/.test($('.pol-catbar').textContent + $('.pol-modehint').textContent));
  $('.pol-pick [data-act="polTopic"][data-v="young"]').click();
  await waitFor('#pol-list');
  $('.pol-catbar [data-act="polTab"][data-v="benefit"]').click();
  $('[data-act="polTab"][data-v="ythp"]').click();
  check('온통청년 탭: 부천이 맨 위, 신청 기간이 있는 줄은 기간 표시', root.querySelectorAll('#pol-list .pol-row').length >= 3 && /부천시/.test($('#pol-list .pol-row').textContent) && /신청 ~/.test($('#pol-list').textContent));
  if (!$('[data-act="polTab"][data-v="survey"]')) return {steps}; // 조사 문항 탭은 청소년·청년·아동 주제에만 있다
  $('[data-act="polTab"][data-v="survey"]').click();
  check('조사 문항 탭 검색칸', !!$('#polSv'));
  if (!$('[data-act="polSurveyGo"][data-v="우울"]')) return {steps};
  $('[data-act="polSurveyGo"][data-v="우울"]').click();
  await waitFor('#pol-list .pol-row');
  check('조사 문항 결과', root.querySelectorAll('#pol-list .pol-row').length === 3 && /우울/.test($('#pol-list .pol-t').textContent));  return {steps};
})();
