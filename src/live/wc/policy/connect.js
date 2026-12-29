// GW 비서 · 정책 동향 데이터 연결 창 (v1.96, 2026-12-08 사용자 지적 '연결 설정을 하단 토글로 허접하게 만들지 말고 제대로 만들어')
// 정책 동향 머리줄의 [데이터 연결] 단추와 상세 설정 > 연결의 [데이터 연결 열기]가 같은 창을 연다(AI 설정과 같은 틀의 대화창).
// 자료마다 한 줄: 무엇을 주는지, 필수·선택, 연결 상태(끝 2자만), 키 넣기·바꾸기·빼기. 키 넣기는 그 줄 안에서 펼치고, 시험 호출이 성공해야 저장한다.
// 아래에는 다른 PC와 맞춤 상태와 저장 위치 안내. 키 시험·저장·맞추기는 policy.js(polBillsWord·polLawWord·policyLoad)와 sync.js(policyLocalChange)를 쓴다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const POL_SOURCES = [
    {id: 'dataGo', name: '공공데이터포털', need: '필수', gives: '청소년수련시설·수련활동 신고·시설 안전 평가(부천시·경기도), 법제처 현행 법령·자치법규·행정규칙·법령해석례, 행안부 1세 단위 주민등록 인구(청소년 9~24세·청년 19~34세, 행정동별), 정책브리핑 정책뉴스(정부 발표), 청소년정책연구원 조사 문항, 정부24 공공서비스와 복지로 복지서비스(지원 서비스), 지방출자·출연기관 재무관리목표·인원현황(공공·경영 관점)', icon: 'doc',
      steps: [
        {t: '공공데이터포털에 로그인합니다(네이버 간편 로그인 가능).', links: [['https://www.data.go.kr/', '공공데이터포털 열기']]},
        {t: '아홉 자료에서 각각 [활용신청]을 누릅니다. 모두 바로 승인됩니다(앞의 둘은 필수, 나머지는 정부 발표·조사 문항·지원 서비스 탭에 쓰입니다. 행정규칙·법령해석은 법제처 신청 하나로 함께 됩니다).', links: [['https://www.data.go.kr/data/15000115/openapi.do', '법제처 국가법령정보 공유서비스'], ['https://www.data.go.kr/data/15097972/fileData.do', '행안부 행정동 성별 연령별 인구수(오픈 API 탭)'], ['https://www.data.go.kr/data/15095335/openapi.do', '정책브리핑 정책뉴스'], ['https://www.data.go.kr/data/15154907/openapi.do', '청소년정책연구원 아동·청소년·청년 데이터 통합조회'], ['https://www.data.go.kr/data/15113968/openapi.do', '정부24 공공서비스(혜택)'], ['https://www.data.go.kr/data/15108347/openapi.do', '복지로 지자체복지서비스'], ['https://www.data.go.kr/data/15090532/openapi.do', '복지로 중앙부처복지서비스'], ['https://www.data.go.kr/data/15109777/openapi.do', '성평등가족부 청소년수련시설'], ['https://www.data.go.kr/data/15156313/openapi.do', '청소년활동진흥원 신고프로그램·수련시설']]},
        {t: '공공·경영 관점도 쓰려면 지방출자·출연기관 재무관리목표와 인원현황 API를 각각 활용신청합니다. 기관 단위 공개자료이며 개인별 인사정보는 조회하지 않습니다.', links: [['https://www.data.go.kr/data/15162416/openapi.do', '지방출자·출연 재무관리목표 API 신청'], ['https://www.data.go.kr/data/15156857/openapi.do', '지방출자·출연기관 인원현황 API 신청'], ['https://www.cleaneye.go.kr/user/iptItemGongsi.do', '클린아이 지방출자·출연기관 공시'], ['https://www.alio.go.kr/guide/managementDisclosure.do', 'ALIO 공시항목 안내']]},
        {t: "마이페이지 > 활용신청 현황에서 '일반 인증키(Decoding)'를 복사해 아래 칸에 붙여 넣습니다.", links: [['https://www.data.go.kr/iim/api/selectAcountList.do', '활용신청 현황 열기']]},
      ]},
    {id: 'assembly', name: '열린국회정보', need: '선택', gives: '제22대 국회 의원 발의 법률안 전체와 달별 추이·늘어난 주제, 진행 중 입법예고(의견 제출 마감), 청원, 국회입법조사처 이슈와 논점. 키가 없으면 주제별 건수와 최근 5건만 보입니다.', icon: 'board',
      steps: [
        {t: '열린국회정보에 로그인합니다(국회 통합회원).', links: [['https://open.assembly.go.kr/portal/mainPage.do', '열린국회정보 열기']]},
        {t: '마이페이지 > 인증키 발급에서 활용용도를 적고 [인증키 발급요청]을 누릅니다. 바로 나옵니다.', links: [['https://open.assembly.go.kr/portal/openapi/openApiActKeyIssPage.do', '인증키 발급 페이지']]},
        {t: '발급내역의 32자 키를 복사해 아래 칸에 붙여 넣습니다.', links: []},
      ]},
    {id: 'youth', name: '온통청년', need: '선택', gives: '온통청년 청년정책 가운데 부천시 거주자가 신청할 수 있는 것(부천시·경기도·중앙부처)과 신청 기간. 주제가 청년·청소년이거나 직접 입력한 낱말에 청년이 있을 때 정책 동향의 \'온통청년\' 탭과 홈 카드에 나옵니다. 확장 프로그램이 최신 판이어야 합니다.', icon: 'spark',
      steps: [
        {t: '온통청년에 회원가입·로그인합니다(회원만 신청할 수 있습니다).', links: [['https://www.youthcenter.go.kr/', '온통청년 열기']]},
        {t: "마이페이지 > OPEN API에서 '청년정책API'를 신청합니다. 사용목적에 기관명(예: 부천여성청소년재단)을 꼭 적어야 합니다. 담당자 심사 뒤 승인되면 신청목록의 [조회하기]에서 인증키를 볼 수 있습니다.", links: [['https://www.youthcenter.go.kr/myPage/openapi', 'OPEN API 신청·조회']]},
        {t: '인증키(36자)를 복사해 아래 칸에 붙여 넣습니다.', links: []},
      ]},
  ];
  const polKeyInput = which => (which === 'assembly' ? '#polKeyAssembly' : which === 'youth' ? '#polKeyYouth' : '#polKeyDataGo');
  const polKeyName = which => (which === 'assembly' ? '열린국회정보' : which === 'youth' ? '온통청년' : '공공데이터포털');
  const polConn = () => { const p = policyState(); if (!p.conn) p.conn = {edit: '', busy: '', msg: {}}; return p.conn; };
  // 머리줄 단추·설정 화면에 쓰는 한 줄 요약
  function policyConnSummary() {
    const k = polKeys(), n = (k.dataGo ? 1 : 0) + (k.assembly ? 1 : 0), y = k.youth ? ' · 온통청년' : '';
    return (n === 2 ? '공공데이터·열린국회 연결됨' : k.dataGo ? '공공데이터 연결됨 · 열린국회 없음' : k.assembly ? '열린국회 연결됨 · 공공데이터 필요' : '연결 안 됨 · 국회 건수만') + y;
  }
  function polConnButton() {
    const k = polKeys(), st = k.dataGo && k.assembly ? 'ok' : k.dataGo ? 'part' : 'off';
    return `<button class="btn sm pol-connbtn" data-act="polConnOpen" data-st="${st}" aria-haspopup="dialog" title="${esc(policyConnSummary())}"><span class="pol-dot" aria-hidden="true"></span>데이터 연결<span class="muted">인증키 ${(k.dataGo ? 1 : 0) + (k.assembly ? 1 : 0) + (k.youth ? 1 : 0)}/3</span></button>`;
  }
  function polSourceHtml(src) {
    const k = polKeys(), c = polConn(), key = k[src.id], editing = c.edit === src.id, busy = c.busy === src.id, msg = c.msg[src.id] || '';
    const status = key ? `<span class="pol-st on">연결됨 · 키 ${esc(R.policyKeyMask(key))}</span>` : `<span class="pol-st off">연결 안 됨</span>`;
    const acts = editing ? '' : key ? `<button class="btn sm" data-act="polConnEdit" data-v="${src.id}">키 변경</button><button class="btn sm ghost danger" data-act="polKeyClear" data-v="${src.id}" aria-label="${esc(src.name)} 키 빼기">제외</button>` : `<button class="btn sm primary" data-act="polConnEdit" data-v="${src.id}">${ic('plus')}키 넣기</button>`;
    const steps = editing ? `<ol class="pol-steps" aria-label="${esc(src.name)} 키 받는 방법">${src.steps.map(st => `<li><div class="pol-step-b"><span>${esc(st.t)}</span>${st.links.length ? `<div class="pol-step-links">${st.links.map(([href, label]) => `<a class="pol-link" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(label)}${ic('ext')}</a>`).join('')}</div>` : ''}</div></li>`).join('')}</ol>` : '';
    const input = editing ? `<div class="pol-src-in">${steps}<div class="pol-src-row"><input id="${polKeyInput(src.id).slice(1)}" class="inp grow" type="password" autocomplete="off" spellcheck="false" placeholder="${src.id === 'assembly' ? '32자 인증키 붙여넣기' : src.id === 'youth' ? '온통청년 인증키(36자) 붙여넣기' : '일반 인증키(Decoding) 붙여넣기'}" aria-label="${esc(src.name)} 인증키" ${busy ? 'disabled' : ''}><button class="btn sm primary" data-act="polKeySave" data-v="${src.id}" ${busy ? 'disabled' : ''}>${busy ? '<span class="spin"></span> 시험 중' : '연결 시험'}</button><button class="btn sm ghost" data-act="polConnCancel" ${busy ? 'disabled' : ''}>취소</button></div></div>` : '';
    return `<li class="pol-src${key ? ' on' : ''}${editing ? ' editing' : ''}"><div class="pol-src-ic" aria-hidden="true">${ic(src.icon)}</div><div class="pol-src-b"><div class="pol-src-t"><b>${esc(src.name)}</b><span class="bdg ${src.need === '필수' ? 'check' : 'info'}">${esc(src.need)}</span>${status}</div><p class="pol-src-d">${esc(src.gives)}</p>${input}${msg ? `<p class="pol-src-msg" role="alert">${esc(msg)}</p>` : ''}</div><div class="pol-src-a">${acts}</div></li>`;
  }
  function polConnHtml() {
    const s = typeof polSyncState === 'function' ? polSyncState() : {}, line = typeof policySyncLine === 'function' ? policySyncLine() : '';
    const demo = !!window.BWYFGW_DEMO, syncOk = !demo && !s.err && (s.at || s.last);
    return `<div class="modal" data-act="closeOverlay"><div class="dlg pol-conn" data-stop="1" role="dialog" aria-modal="true" aria-labelledby="polConnTitle" id="polConnBox">
      <button class="btn icon ghost x" data-act="closeOverlay" aria-label="닫기">${ic('x')}</button>
      <header class="pol-conn-h"><h2 id="polConnTitle">정책 동향 데이터 연결</h2><p class="muted">국가 공공데이터를 그룹웨어 화면에서 바로 읽습니다. 키는 한 번 넣으면 집·사무실·노트북의 GW 비서가 함께 씁니다. <a class="pol-link" href="https://sysmetrix.github.io/groupware/policy-data-guide.html" target="_blank" rel="noopener noreferrer">그림으로 보는 연결 안내${ic('ext')}</a></p></header>
      <ul class="pol-srcs" aria-label="데이터 출처">${POL_SOURCES.map(polSourceHtml).join('')}</ul>${typeof extPubFold === 'function' ? extPubFold() : ''}
      <section class="pol-sync" aria-label="다른 PC와 맞춤"><div class="pol-sync-t"><span class="pol-st ${s.err ? 'warn' : syncOk ? 'on' : 'off'}">${esc(line)}</span><button class="btn sm ghost" data-act="polSyncNow" ${s.busy || demo ? 'disabled' : ''}>${ic('refresh')}지금 맞추기</button></div>
        <p class="muted">키·직접 입력 주제·자치법규 지역은 그룹웨어 개인 ToDo의 '[GW 비서] 정책 동향 설정' 기록(완료 상태)에 저장됩니다. 암호화하지 않은 글자라 그 ToDo를 여는 사람은 키를 볼 수 있습니다. 기록을 지우면 다른 PC에서 키를 다시 넣어야 합니다.</p>
        <p class="muted">바깥으로 보내는 것은 검색어와 이 키뿐이며 그룹웨어 자료는 보내지 않습니다. 설정 옮기기 파일에는 담지 않습니다.</p></section>
      <div class="acts pol-conn-f"><button class="btn" data-act="closeOverlay">닫기</button></div>
    </div></div>`;
  }
  function openPolicyConnect(edit = '') {
    const c = polConn();
    c.edit = edit && POL_SOURCES.some(x => x.id === edit) ? edit : ''; c.busy = ''; c.msg = {};
    S.paletteOpen = true;
    $('#overlay').innerHTML = polConnHtml(); if (typeof extPubLoad === 'function') extPubLoad();
    if (c.edit) setTimeout(() => { const i = $(polKeyInput(c.edit)); if (i) i.focus(); }, 0);
  }
  // 창이 열려 있을 때만 다시 그린다(입력 중인 키는 지키지 않는다: 저장 성공·취소 뒤에만 부름).
  function polConnRender(focus = '') {
    if (!$('#polConnBox')) return;
    $('#overlay').innerHTML = polConnHtml(); if (typeof extPubLoad === 'function') extPubLoad();
    if (focus) setTimeout(() => { const i = $(focus); if (i) i.focus(); }, 0);
  }
  // 인증키 넣고 시험: 시험이 실패하면 저장하지 않고 그 줄에 이유를 보인다.
  async function policyKeySave(which) {
    const c = polConn(), el = $(polKeyInput(which)), key = R.policyKeyClean(el && el.value);
    if (!key) { c.msg[which] = '인증키 모양이 아닙니다. 앞뒤 공백 없이 다시 붙여 넣어 주세요.'; polConnRender(polKeyInput(which)); return; }
    c.busy = which; c.msg[which] = '';
    // 시험하는 동안 입력칸만 잠근다(창을 다시 그리면 붙여 넣은 키가 지워지므로 그리지 않는다)
    for (const b of [el, ...root.querySelectorAll(`#polConnBox [data-v="${which}"], #polConnBox [data-act="polConnCancel"]`)]) if (b) b.disabled = true;
    const sb = root.querySelector(`#polConnBox [data-act="polKeySave"][data-v="${which}"]`); if (sb) sb.innerHTML = '<span class="spin"></span> 시험 중';
    // 열린국회는 키가 없거나 틀려도 시험용 5건을 줄 수 있어, 5건보다 많이 오는지로 확인한다.
    // 온통청년은 인증키를 검사하지 않고 아무 값에도 답한다(2026-12-14 실측). 그래서 시험은 확장이 온통청년에서 자료를 받아 오는지만 본다.
    const r = which === 'assembly' ? await polBillsWord('청소년', key).then(x => (x.ok && (x.rows.length > 5 || x.total <= 5)) ? x : {ok: false, msg: x.msg || '인증키가 맞지 않습니다.'}) : which === 'youth' ? await polYouthAll(key, true) : await polLawWord('law', '청소년', key, 1);
    c.busy = '';
    if (!r.ok) { c.msg[which] = '저장하지 않았습니다: ' + (r.msg || '시험 호출이 실패했습니다.') + (which === 'dataGo' ? ' 활용신청 직후라면 몇 분 뒤 다시 해 보세요.' : ''); polConnRender(polKeyInput(which)); return; }
    if (!(typeof policyLocalChange === 'function' && policyLocalChange({[which]: key}))) { c.msg[which] = '이 브라우저의 저장 공간이 모자라 저장하지 못했습니다.'; polConnRender(); return; }
    c.edit = ''; c.msg = {};
    toast(`${polKeyName(which)} 키를 연결했습니다. 다른 PC의 GW 비서에도 맞춥니다.`);
    polConnRender();
    policyLoad(true);
  }
  function policyKeyClear(which) {
    if (!confirm(`${polKeyName(which)} 키를 뺄까요? 다른 PC의 GW 비서에서도 빠집니다.`)) return;
    if (typeof policyLocalChange === 'function') policyLocalChange({[which]: ''});
    toast('키를 뺐습니다. 다른 PC에서도 빠집니다.');
    polConnRender();
    if (S.view === 'policy') renderMain();
  }
