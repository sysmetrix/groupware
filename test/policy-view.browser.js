// node scripts/e2e.mjs --script test/policy-view.browser.js (둘러보기 전용)
(async () => {
  const root = document.querySelector('#bwyfgw-workcenter').shadowRoot;
  const $ = sel => root.querySelector(sel);
  const all = sel => [...root.querySelectorAll(sel)];
  const tick = (ms = 40) => new Promise(r => setTimeout(r, ms));
  const waitFor = async sel => {
    for (let i = 0; i < 100 && !$(sel); i++) await tick(50);
    if (!$(sel)) throw Error('화면에 없음: ' + sel);
    return $(sel);
  };
  const steps = [];
  const check = (name, ok, dbg) => steps.push({journey: '정책 동향', name: dbg && !ok ? name + ' [' + dbg + ']' : name, ok: !!ok});
  const mode = async id => { $(`[data-act="polMode"][data-v="${id}"]`).click(); await tick(); };
  (await waitFor('nav a[data-v="policy"]')).click();
  await waitFor('#pol-brief .pol-board');
  await waitFor('#pol-brief .pol-kpis .pol-kpi');
  await tick(150);

  // ---- 머리줄 ----
  check('왼쪽 메뉴에서 열린 정책 동향: 제목·선택 주제·메뉴 표시', $('#main h1').textContent === '정책 동향' && $('#main .pgh .sub').textContent === '청소년' && $('nav a[data-v="policy"]').getAttribute('aria-current') === 'page' && !$('#main [role="tab"][data-v="policy"]'));
  check('왼쪽 메뉴 숫자: 7일 안 마감 입법예고', /^\d+$/.test(($('nav a[data-v="policy"] .n') || {}).textContent || ''));
  check('보기 방식 여섯 모드(대시보드가 먼저, 인구는 따로)', all('.pol-modes [role="tab"]').map(b => b.textContent.replace(/\d+$/, '')).join(',') === '대시보드,추이,자료,부천시 인구,재단·지역,보고서·근거' && $('.pol-modes [aria-selected="true"]').dataset.v === 'brief');
  $('[data-act="polTopic"][data-v="young"]').click(); await tick();
  check('마지막 본 주제를 기억', JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => /policyView$/.test(k)) || 'x') || '{}').topic === 'young');
  $('[data-act="polTopic"][data-v="youth"]').click(); await tick();
  check('주제 선택: 대상·분야 묶음, 주제 18개, 고른 것 하나만 ✓ 표시', all('.pol-pick .pol-pg').length === 2 && all('.pol-pick [data-act="polTopic"]').length === 18 && all('.pol-pick .pol-chip[aria-pressed="true"]').length === 1 && !!$('.pol-pick .pol-chip.on .i') && /선택됨\s*청소년/.test($('.pol-pick .pol-now').textContent) && !!$('.pol-pick input#polCustom[placeholder]') && $('.pol-pick input#polCustom').value === '');
  $('[data-act="polTopic"][data-v="child"]').click(); await tick(200);
  check('넓힌 주제(아동·보육)를 고르면 제목 옆 주제와 선택 표시가 바뀜', $('#main .pgh .sub').textContent === '아동·보육' && $('.pol-pick .pol-chip.on').dataset.v === 'child' && /선택됨\s*아동·보육/.test($('.pol-pick .pol-now').textContent));
  $('[data-act="polTopic"][data-v="youth"]').click(); await tick(200);
  const ci = $('#polCustom'); ci.focus(); ci.value = '디지털 성범죄'; ci.dispatchEvent(new Event('input', {bubbles: true, composed: true}));
  await mode('trend'); await mode('brief');
  check('직접 입력: 쓰다 말고 화면이 다시 그려져도 쓰던 글자가 남음', $('#polCustom').value === '디지털 성범죄');
  $('#polCustom').focus();
  $('#polCustom').dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', bubbles: true, composed: true})); await tick(200);
  check('직접 입력: 빈 칸에서 시작해 쓰고 Enter로 찾으면 그 주제로 바뀌고 칩이 생김', $('#main .pgh .sub').textContent === '디지털·성범죄' && $('.pol-pick .pol-chip.on').dataset.v === 'custom' && /디지털/.test($('.pol-pick .pol-chip.on').textContent));
  $('[data-act="polTopic"][data-v="youth"]').click(); await tick(200);
  check('직접 입력칸은 다른 주제를 골라도 칩은 남고, 칸은 늘 빈 칸(이전에 쓴 글자가 채워지지 않음)', !!$('.pol-pick .pol-chip[data-v="custom"]') && !!$('#polCustom') && $('#polCustom').value === '' && $('#polCustom').placeholder !== '');
  // ---- 대시보드: 줄글 없이 숫자·그림 ----
  const kp = all('#pol-brief .pol-kpis .pol-kpi');
  check('대시보드: 지표 카드(큰 숫자·보조 한 줄)가 눌러서 갈 수 있게 보임', kp.length >= 6 && kp.every(k => k.querySelector('.pol-kpi-v') && k.querySelector('.pol-kpi-s') && k.dataset.act === 'polNarrGo') && /^‘청소년’: /.test(($('#pol-brief .pol-lead') || {}).textContent || ''), 'dbg ' + kp.length);
  check('대시보드: 카드 안의 작은 그림(막대·띠·선)', !!$('#pol-brief .pol-kpi .pol-mb') && !!$('#pol-brief .pol-kpi .pol-duebar') && !!$('#pol-brief .pol-kpi .pol-stk') && !!$('#pol-brief .pol-kpi .pol-line'));
  check('대시보드에는 줄글 해석이 없음(보고서·근거 탭으로 옮김)', !$('#pol-brief .pol-narr') && !$('#pol-brief .pol-idx') && !/이렇게 읽습니다/.test($('#pol-brief').textContent));
  check('대시보드: 달별 막대·마감 띠·처리 도넛·주제별 막대', all('#pol-brief [data-act="polMon"]').length === 12 && !$('#pol-brief table.pol-chart-t, #pol-brief details') && all('#pol-brief .pol-duebar.big i').length >= 1 && all('#pol-brief svg circle.pol-dn').length >= 2 && !!$('#pol-brief [data-act="polSt"]') && all('#pol-brief .pol-tb li').length === 8); // 기본 여섯 + 앞에서 본 아동·보육 + 직접 입력한 주제
  const gl = all('#pol-brief .pol-board tbody .pol-bg').map(x => x.textContent);
  check('현황판: 중요한 순서의 여섯 묶음', gl.join(',') === '지금 확인,국회,법령·제도,지원·정부,현장(부천시),조사·통계');
  check('현황판: 줄마다 건수·가장 최근·한눈에 요약', all('#pol-brief .pol-board .pol-br').length === 14 && all('#pol-brief .pol-board .pol-br').every(r => r.querySelector('.pol-bnum') && r.querySelector('.pol-bd') && r.querySelector('.pol-bg2')) && /7일 안 마감/.test($('#pol-brief .pol-board .pol-br.hot').textContent));
  check('현황판: 입법예고 줄이 처음부터 펼쳐져 최근(마감 임박) 3건이 바로 보임', all('#pol-brief .pol-bpre').length === 1 && all('#pol-brief .pol-bpre .pol-li').length >= 2 && !!$('#pol-brief .pol-bpre [data-act="polPin"]'));
  $('#pol-brief [data-act="polBoardOpen"][data-v="bill"]').click(); await tick();
  check('현황판: 법률안 줄을 누르면 이동 없이 그 자리에서 3건 펼침', all('#pol-brief .pol-bpre').length === 2 && $('#pol-brief [data-act="polBoardOpen"][data-v="bill"]').getAttribute('aria-expanded') === 'true' && $('.pol-modes [aria-selected="true"]').dataset.v === 'brief');
  $('#pol-brief [data-act="polBoardOpen"][data-v="bill"]').click(); await tick();
  check('현황판: 다시 누르면 접힘', all('#pol-brief .pol-bpre').length === 1);
  check('대시보드: 지난 방문 이후 새 자료 카드', /지난 방문 이후 새 자료/.test($('#pol-brief').textContent));
  $('#pol-brief .pol-kpi[data-v^="trend"]').click(); await tick();
  check('지표 카드를 누르면 추이 탭으로', $('.pol-modes [aria-selected="true"]').dataset.v === 'trend' && !!$('#pol-trend table.pol-matrix'));

  // ---- 추이 탭 ----
  const mrows = all('#pol-trend table.pol-matrix tbody tr');
  check('주제 비교표(주제별 12개월 막대·흐름·입법예고)', mrows.length === 8 && mrows.every(r => r.querySelector('svg.pol-spark')) && /늘어남|보통|줄어듦/.test(mrows[0].textContent) && /읽는 법/.test($('#pol-trend').textContent));
  check('추이: 달별 막대·처리 현황·주간 정부 발표·마감 분포', all('#pol-trend [data-act="polMon"]').length === 12 && !!$('#pol-trend [data-act="polSt"]') && !!$('#pol-trend .pol-wks') && all('#pol-trend .pol-due-c').length === 4);
  check('추이에는 인구가 없음(인구는 [부천시 인구] 한 곳)', !$('#pol-trend #pol-s-pop') && !$('#pol-trend .pol-popw'));
  await mode('pop');
  const pc = $('#pol-s-pop .pol-popw');
  check('인구 추이: 그래프와 표가 접힘 없이 함께 보임(토글 아님)', !!pc && !!$('#pol-s-pop svg.pol-popsvg polyline') && !pc.closest('details') && !pc.parentElement.querySelector('details') && all('#pol-s-pop table.pol-popt tbody tr').length >= 20 && /▲|▼/.test(pc.textContent) && /최고/.test($('#pol-s-pop .pol-popsum').textContent));
  check('월별 표 머리: 전 달·전년 같은 달 대비와 다른 나이 무리', /달,청소년 인구\(명\),전 달 대비,증감률,전년 같은 달 대비,청년,전체/.test(all('#pol-s-pop table.pol-popt thead th').map(x => x.textContent).join(',')));
  $('#pol-s-pop [data-act="polPopUnit"][data-v="y"]').click(); await tick();
  check('연도별로 바꾸면 해마다 한 줄·전년 대비 표', /^연도,청소년 인구\(명\),전년 대비,증감률,청년,전체$/.test(all('#pol-s-pop table.pol-popt thead th').map(x => x.textContent).join(',')) && all('#pol-s-pop table.pol-popt tbody tr').length >= 3 && all('#pol-s-pop table.pol-popt tbody tr').length <= 6);
  $('#pol-s-pop [data-act="polPopAge"][data-v="total"]').click(); await tick();
  check('나이 무리를 전체로 바꾸면 표 머리와 값이 바뀜', /^연도,전체 인구\(명\)/.test(all('#pol-s-pop table.pol-popt thead th').map(x => x.textContent).join(',')) && /\d{3},\d{3}/.test($('#pol-s-pop table.pol-popt tbody td b').textContent));
  $('#pol-s-pop [data-act="polPopUnit"][data-v="m"]').click(); await tick();
  $('#pol-s-pop [data-act="polPopAge"][data-v="youth"]').click(); await tick();
  check('월별로 되돌림(단위 선택 기억)', $('#pol-s-pop [data-act="polPopUnit"][data-v="m"]').getAttribute('aria-pressed') === 'true' && JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => /policyView$/.test(k)) || 'x') || '{}').popu === 'm');
  await mode('trend');
  all('#pol-trend table.pol-matrix tbody tr')[1].querySelector('[data-act="polTopic"]').click(); await tick();
  check('주제 비교표에서 다른 주제로 바꿈', $('#main .pgh .sub').textContent === '청년' && $('#pol-trend table.pol-matrix tbody tr.on').textContent.startsWith('청년'));
  $('[data-act="polTopic"][data-v="youth"]').click(); await tick();
  $('#pol-trend [data-act="polTopic"][data-v="youth"]').click(); await tick();
  await mode('report');
  check('보고서·근거: 해석 문장(판단 기준 포함)이 이 탭에 있음', all('#pol-report .pol-narr li').length >= 5 && /기준: /.test($('#pol-report .pol-narr').textContent));
  $('#pol-report .pol-narr [data-act="polNarrGo"][data-v^="library|notice"]').click(); await tick();
  check('해석 문장의 [보기]로 자료 입법예고 탭', $('.pol-modes [aria-selected="true"]').dataset.v === 'library' && $('#pol-list [role="tab"][aria-selected="true"]').dataset.v === 'notice' && all('#polListBody .pol-row').length > 0);
  await mode('brief');
  $('#pol-brief .pol-board [data-act="polNarrGo"][data-v="library|law"]').click(); await tick();
  check('현황판 [전체]로 자료 법령 탭', $('#pol-list [role="tab"][aria-selected="true"]').dataset.v === 'law' && all('#polListBody .pol-row').length > 0);
  await mode('brief');
  $('#pol-brief [data-act="polMon"]').click(); await tick();
  check('달별 막대를 누르면 자료의 그 달 법률안만 거름', $('.pol-modes [aria-selected="true"]').dataset.v === 'library' && $('#pol-list [role="tab"][aria-selected="true"]').dataset.v === 'bill' && !!$('#pol-list [data-act="polMonClear"]'));
  $('#pol-list [data-act="polMonClear"]').click(); await tick();

  // ---- 자료(평평한 탭·전체 모아보기·정렬) ----
  await mode('library');
  const count = () => all('#polListBody .pol-row').length;
  const tabBtn = id => $('#pol-list [role="tab"][data-v="' + id + '"]');
  check('자료: 모든 종류 탭이 한 줄에 보임(묶음을 따로 고르지 않음)', ['all', 'bill', 'notice', 'petition', 'report', 'law', 'ordin', 'rule', 'expc', 'gov', 'benefit', 'facility', 'cert', 'stat', 'survey'].every(id => !!tabBtn(id)) && !$('#pol-list [aria-label="자료 묶음"]') && all('#pol-list .pol-tgl').map(x => x.textContent).join(',') === '국회,법령,정부·지원,조사');
  tabBtn('all').click(); await tick();
  for (let i = 0; i < 8 && $('#polListBody [data-act="polMore"]'); i++) { $('#polListBody [data-act="polMore"]').click(); await tick(); }
  check('전체 최신: 여러 종류가 한 목록(종류 이름표)', count() >= 60 && new Set(all('#polListBody .pol-t .bdg').map(x => x.textContent)).size >= 4, 'dbg ' + count() + ' ' + [...new Set(all('#polListBody .pol-t .bdg').map(x => x.textContent))].join('/'));
  const dates = all('#polListBody .pol-d').map(x => x.textContent).filter(Boolean);
  check('기본 정렬은 최신순', dates.every((d, i) => i === 0 || dates[i - 1] >= d) && $('#pol-list [data-act="polSort"][data-v="new"]').getAttribute('aria-pressed') === 'true');
  $('#pol-list [data-act="polSort"][data-v="name"]').click(); await tick();
  const names = all('#polListBody .pol-t').map(x => x.textContent.replace(/^\S+\s/, ''));
  check('이름순으로 바꾸면 가나다 정렬', names.length > 5 && names.slice(0, 8).every((n, i, a) => i === 0 || a[i - 1].localeCompare(n, 'ko') <= 0));
  $('#pol-list [data-act="polSort"][data-v="old"]').click(); await tick();
  const od = all('#polListBody .pol-d').map(x => x.textContent).filter(Boolean);
  check('오래된순으로 바꾸면 날짜 오름차순', od.every((d, i) => i === 0 || od[i - 1] <= d));
  $('#pol-list [data-act="polSort"][data-v="new"]').click(); await tick();
  const q0 = $('#polQ');
  q0.value = '존재하지않는낱말'; q0.dispatchEvent(new Event('input', {bubbles: true, composed: true})); await tick();
  check('전체 검색: 맞는 것이 없으면 거르기 풀기 안내', !!$('#polListBody [data-act="polFilterClear"]') && $('#polQ') === q0);
  q0.value = '예시'; q0.dispatchEvent(new Event('input', {bubbles: true, composed: true})); await tick();
  check('전체 검색: 종류를 고르지 않고 바로 찾음(칸은 다시 그리지 않음)', count() >= 10 && $('#polQ') === q0);
  q0.value = ''; q0.dispatchEvent(new Event('input', {bubbles: true, composed: true})); await tick();
  tabBtn('bill').click(); await tick();
  const before = count();
  $('[data-act="polMore"]').click(); await tick();
  check('법률안 목록 더 보기', count() > before);
  const q = $('#polQ');
  q.value = '존재하지않는낱말'; q.dispatchEvent(new Event('input', {bubbles: true, composed: true})); await tick();
  check('검색칸: 맞는 것이 없으면 거르기 풀기 안내', !!$('#polListBody [data-act="polFilterClear"]') && $('#polQ') === q);
  q.value = ''; q.dispatchEvent(new Event('input', {bubbles: true, composed: true})); await tick();
  tabBtn('benefit').click(); await tick();
  check('지원 서비스 탭이 열림(한 번 클릭)', tabBtn('benefit').getAttribute('aria-selected') === 'true' && count() > 0 && !$('#pol-list [data-act="polSort"]'));
  tabBtn('facility').click(); await tick();
  check('청소년 시설 탭: 재단 운영 표시·안전 평가 줄', count() === 3 && !!$('#polListBody .bdg.check') && /안전 종합평가 우수/.test($('#polListBody').textContent));
  check('시설 이름은 홈페이지 링크(새 창)·지도 단추', !!$('#polListBody a.pol-nm[href^="https://www.w3.org"][target="_blank"][rel~="noopener"]') && all('#polListBody a[href^="https://map.kakao.com/link/"]').length === 3);
  $('#polListBody [data-act="polFacOpen"][data-v^="예시청소년센터"]').click(); await tick();
  check('[상세]를 누르면 운영·연락·시간·안전 평가 분야별·신고 활동이 펼쳐짐', !!$('#polListBody .pol-fdet') && /032-000-0000/.test($('#polListBody .pol-fdet').textContent) && /화-토 09:00~21:00/.test($('#polListBody .pol-fdet').textContent) && /건축 A/.test($('#polListBody .pol-fdet').textContent) && /예시 체험 활동 가/.test($('#polListBody .pol-fdet').textContent) && !!$('#polListBody .pol-frow [data-act="polFacOpen"][aria-expanded="true"]'));
  $('#polListBody .pol-fdet [data-act="polFacOpen"]').click(); await tick();
  check('[접기]로 닫힘', !$('#polListBody .pol-fdet'));
  $('[data-act="polRegion"][data-v="gyeonggi"]').click(); await tick();
  check('시설 지역을 경기도 전체로', count() === 4 && $('[data-act="polRegion"][data-v="gyeonggi"]').textContent.trim() === '경기도 전체');
  $('[data-act="polRegion"][data-v="bucheon"]').click(); await tick();
  tabBtn('cert').click(); await tick();
  check('인증 프로그램 탭: 재단 운영 표시·참가비·대상·정렬 단추', count() === 3 && !!$('#polListBody .bdg.check') && /무료/.test($('#polListBody').textContent) && /초\(15명\)/.test($('#polListBody').textContent) && !!$('#pol-list [data-act="polSort"]'));
  tabBtn('stat').click(); await tick();
  check('실태조사 통계 탭: 통계 목록과 추천 낱말', all('#polListBody [data-act="polStatPick"]').length === 3 && !!$('#polListBody [data-act="polStatKw"]'));
  $('#polListBody [data-act="polStatKw"][data-v="스트레스"]').click(); await tick();
  check('추천 낱말로 목록 거르기', all('#polListBody [data-act="polStatPick"]').length === 1);
  $('#polListBody [data-act="polStatPick"]').click(); await tick(120);
  check('통계를 고르면 표와 나누는 기준', !!$('#polListBody table.pol-tbl') && all('#polListBody [data-act="polStatGroup"]').length === 2 && !$('#polQ'));
  const colsBefore = all('#polListBody table.pol-tbl thead th').length;
  all('#polListBody [data-act="polStatGroup"]')[1].click(); await tick();
  check('나누는 기준을 바꾸면 열이 바뀜', all('#polListBody table.pol-tbl thead th').length === colsBefore + 1);
  $('#polListBody [data-act="polStatBack"]').click(); await tick();
  check('통계 목록으로 돌아감', all('#polListBody [data-act="polStatPick"]').length === 1 && !!$('#polQ'));
  $('#polQ').value = ''; $('#polQ').dispatchEvent(new Event('input', {bubbles: true, composed: true})); await tick();
  tabBtn('rule').click(); await tick();
  check('행정규칙 탭 자료', tabBtn('rule').getAttribute('aria-selected') === 'true' && count() > 0);
  tabBtn('expc').click(); await tick();
  check('법령해석 탭 자료', tabBtn('expc').getAttribute('aria-selected') === 'true' && count() > 0);
  tabBtn('ordin').click(); await tick();
  check('자치법규 지역 선택 보존', !!$('[data-act="polRegion"]') && count() > 0);
  check('출처와 분석 범위 안내', /열린국회정보/.test($('#pol-list details.pol-src').textContent));

  // ---- 재단·지역 ----
  await mode('local');
  check('재단·지역: 지표 카드 4칸·시설 표, 인구는 [부천시 인구]로 안내(여기에는 없음)', all('#pol-local .pol-stats .pol-stat').length === 4 && all('#pol-local table.pol-tbl:not(.pol-popt) tbody tr').length === 3 && !$('#pol-local .pol-popw') && !!$('#pol-local [data-act="polMode"][data-v="pop"]') && all('#pol-local [data-act="polNarrGo"]').length >= 4);
  check('재단·지역 시설 표: 홈페이지·지도 바로가기', !!$('#pol-local table.pol-tbl a[href^="https://www.w3.org"]') && all('#pol-local table.pol-tbl a[href^="https://map.kakao.com/link/"]').length === 3);
  $('#pol-local [data-act="polFacGo"]').click(); await tick();
  check('[상세]로 자료 청소년 시설이 열리고 그 시설이 펼쳐짐', $('.pol-modes [aria-selected="true"]').dataset.v === 'library' && $('#pol-list [role="tab"][aria-selected="true"]').dataset.v === 'facility' && !!$('#polListBody .pol-fli.open .pol-fdet'));
  await mode('local');

  // ---- 직접 입력 주제 지우기 ----
  $('.pol-pick [data-act="polCustomClear"]').click(); await tick(200);
  check('직접 입력한 주제 지우기: 칩이 사라지고 칸은 비어 있음', !$('.pol-pick .pol-chip[data-v="custom"]') && !$('.pol-pick [data-act="polCustomClear"]') && $('#polCustom').value === '');

  // ---- 보고서·근거 ----
  await mode('report');
  check('보고서·근거: 문단 초안과 빈 바구니 안내', /^\[정책 동향 · 청소년\]/.test($('#pol-report .pol-draft').textContent) && /■ 국회·입법/.test($('#pol-report .pol-draft').textContent) && /0\/40/.test($('#pol-report').textContent));
  await mode('library');
  tabBtn('bill').click(); await tick();
  const pins = all('#polListBody [data-act="polPin"]');
  pins[0].click(); await tick(); pins[1].click(); await tick();
  check('자료 줄의 + 단추로 근거 담기(눌림 표시·보고서 탭 숫자)', pins[0].getAttribute('aria-pressed') === 'true' && pins[0].classList.contains('on') && /2$/.test($('.pol-modes [data-v="report"]').textContent));
  pins[1].click(); await tick();
  check('다시 누르면 근거에서 뺌', pins[1].getAttribute('aria-pressed') === 'false' && /1$/.test($('.pol-modes [data-v="report"]').textContent));
  await mode('brief');
  $('#pol-brief .pol-bpre [data-act="polPin"]').click(); await tick();
  check('현황판 미리보기에서도 근거 담기', /2$/.test($('.pol-modes [data-v="report"]').textContent));
  await mode('report');
  const nBask = all('#pol-report .pol-list .pol-li').length;
  check('근거 바구니에 담은 자료가 보임(주소·복사·삭제 단추)', nBask === 2 && !!$('#pol-report .pol-list a.pol-row[href^="https://"]') && !!$('#pol-report [data-act="polCopyRefs"]'));
  $('#pol-report [data-act="polBasketDel"]').click(); await tick();
  check('바구니에서 삭제', all('#pol-report .pol-list .pol-li').length === nBask - 1);
  return {steps};
})();
