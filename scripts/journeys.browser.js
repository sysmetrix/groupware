// 핵심 여정 검사 (둘러보기 화면에서 실행). scripts/e2e.mjs 가 브라우저에 넣어 돌린다: npm run e2e
// 여정(docs/engineering/direction.md, 핵심 4는 docs/design/principles.md): 1 홈 확인 뒤 결재 처리, 2 근태 신청 준비, 3 결과보고 기안, 4 예산 집행 조회,
// 5 비서에게 묻기·내 할 일, 6 일정·예약(달력 → 자원 예약, 관용차량 먼저, 예약 버튼 직전까지), 핵심 4 다음 단계(홈 오늘 현황 네 줄의 요약·주 동작·이동).
// 사람이 하듯 누르고 입력한 뒤 화면에 보이는 것만 확인한다. 확인 카드와 예약 버튼은 누르지 않는다(신청·예약은 사람이 누르는 일이다).
// 돌려주는 값: {ok, steps: [{journey, name, ok, detail}]}
(async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const until = async (fn, ms = 8000, step = 100) => { const t0 = Date.now(); for (;;) { let v; try { v = fn(); } catch { v = null; } if (v) return v; if (Date.now() - t0 > ms) return null; await wait(step); } };
  const steps = [];
  let journey = '';
  const check = (name, cond, detail = '') => { steps.push({journey, name, ok: !!cond, detail: cond ? '' : String(detail).slice(0, 240)}); return !!cond; };
  const BAD = /undefined|NaN|\[object Object\]|Invalid Date/;

  const host = await until(() => document.querySelector('#bwyfgw-workcenter'));
  const root = host && host.shadowRoot;
  if (!root) return {ok: false, steps: [{journey: '시작', name: 'GW 비서가 열림', ok: false, detail: '업무센터가 로드되지 않았습니다'}]};
  const $ = sel => root.querySelector(sel), $$ = sel => [...root.querySelectorAll(sel)];
  const main = () => $('#main');
  const text = el => (el ? el.innerText : '').replace(/\s+/g, ' ').trim();
  const click = el => { if (!el) return false; el.click(); return true; };
  const nav = async v => { click($(`nav a[data-act="view"][data-v="${v}"]`)); await wait(400); return until(() => { const a = $(`nav a[data-v="${v}"]`); return a && (a.getAttribute('aria-current') || a.classList.contains('on') || a.classList.contains('active')) ? a : null; }, 3000); };
  const closeAll = async () => { for (const sel of ['[data-act="closeHelp"]', '[data-act="closePane"]']) { const b = $(sel); if (b) { b.click(); await wait(200); } } };
  const noDanger = () => $$('button').filter(b => /^(상신|결재|임시저장|삭제|발송|보내기 실행)$/.test(text(b)));
  // 앱은 사람이 실제로 적은 입력(isTrusted)만 '적던 내용'으로 센다. 그래서 값을 바로 넣지 않고 브라우저의 입력 명령으로 적는다.
  const type = (el, v) => { if (!el) return; el.focus(); el.select(); document.execCommand('insertText', false, v); };

  // 비서에게 한마디 하고 답을 기다린다. 돌려주는 값: 새로 생긴 비서 말풍선들의 글과 카드.
  const ask = async q => {
    const before = $$('.ch-msg').length;
    const input = await until(() => $('#chInput'), 4000);
    if (!input) return {error: '입력칸 없음'};
    input.focus(); input.value = q; input.dispatchEvent(new Event('input', {bubbles: true}));
    if (!click($('[data-act="chatSend"]'))) return {error: '보내기 버튼 없음'};
    await until(() => $$('.ch-msg').length > before + 1, 6000);
    await until(() => !$('.ch-dots') && !$$('.ch-tool').some(t => /run/.test(t.className)), 12000);
    await wait(250);
    const fresh = $$('.ch-msg').slice(before).filter(m => !m.classList.contains('ch-user'));
    return {text: fresh.map(text).join(' '), confirm: fresh.flatMap(m => [...m.querySelectorAll('.ch-card-confirm')]), cards: fresh.flatMap(m => [...m.querySelectorAll('.ch-card')]), count: fresh.length};
  };

  // ---------- 시작: 홈이 제대로 그려졌는가 ----------
  journey = '시작';
  // 지출 여정에 쓸, 결재가 끝난 지어낸 지급 건의 한 건. 화면이 학습 자료를 처음 읽기 전에 넣어야 한다.
  await until(() => $('nav a[data-v="budget"]') && Object.keys(localStorage).some(k => /^bwyfgw:wc:[^:]+:/.test(k)), 8000);
  {
    const pre = ((Object.keys(localStorage).find(k => /^bwyfgw:wc:(?!default:)[^:]+:/.test(k)) || '').match(/^bwyfgw:wc:[^:]+:/) || [])[0];
    const date = new Date(Date.now() + 9 * 36e5 - 2 * 864e5).toISOString().slice(0, 10);
    if (pre) localStorage.setItem(pre + 'patterns', JSON.stringify({v: 1, docs: {'e2e-pay': {id: 'e2e-pay', docNo: '예시팀-901', title: '(예시)여정 확인 강사료 지급 건의', form: '일반기안문', binder: '예시철', date, body: '지급예정금액: 금777,000원', refs: [], learnedAt: Date.now()}}}));
  }
  await until(() => text(main()).length > 80, 10000);
  check('홈이 그려짐', text(main()).length > 80, `글자 ${text(main()).length}`);
  check('지어낸 자료 표시가 보임', /둘러보기|지어낸/.test(text($('.wc'))), '둘러보기 표시가 없습니다');
  check('홈에 깨진 값 없음', !BAD.test(text(main())), (text(main()).match(BAD) || [])[0]);
  check('홈 비서 대화창이 기본 꺼져 있음', !$('#chInput'), '기본 꺼짐 설정인데 입력칸이 보입니다');
  check('자료 모양 경고가 없음', !/화면이 바뀐 것으로/.test(text($('#band'))), text($('#band')));

  // ---------- 1. 홈 확인 뒤 결재 처리 ----------
  journey = '1. 홈 확인 뒤 결재 처리';
  const first = $('.hm-next .hm-next-t');
  check('홈 맨 위에 먼저 할 일 한 가지가 있음', first && text(first).length > 3, text($('.hm-next')));
  const firstTitle = text(first);
  const mainWidth = main().clientWidth;
  click($('.hm-next [data-act="homeNext"]'));
  const pane1 = await until(() => { const p = $('#pane'); return p && text(p).length > 20 ? p : null; }, 6000);
  check('열어서 처리를 누르면 처리 창이 열림', pane1, '처리 창이 열리지 않았습니다');
  check('처리 창이 같은 문서를 보여 줌', pane1 && text(pane1).includes(firstTitle.slice(0, 12)), `기대 "${firstTitle.slice(0, 20)}" / 실제 "${text(pane1).slice(0, 80)}"`);
  check('추천 상세를 열어도 홈을 떠나지 않음', !!$('#hm') && !!pane1, '홈이 사라졌습니다');
  const viewBelow = p => {
    if (!p) return false;
    const list = main().getBoundingClientRect(), box = p.getBoundingClientRect(), shell = $('#wc');
    return list.top >= box.bottom && list.height >= Math.min(140, shell.clientHeight * .2) && getComputedStyle(shell, '::before').content === 'none';
  };
  check('결재 원본이 크게 보기로 바로 열리고 아래 화면이 유지됨', pane1?.dataset.mode === 'workspace' && !!pane1.querySelector('iframe') && pane1.classList.contains('tall') && main().inert);
  click($('#pane [data-act="paneTall"]')); await wait(100);
  check('기본 크기로 줄이면 아래 화면이 보임', viewBelow(pane1) && main().clientWidth === mainWidth);
  root.activeElement?.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true, composed: true, cancelable: true}));
  check('Esc로 문서 정보로 돌아옴', !pane1?.hidden && pane1?.dataset.mode === 'summary');
  root.activeElement?.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true, composed: true, cancelable: true}));
  check('다시 Esc를 누르면 배경이 동작', pane1?.hidden && !main().inert);
  await closeAll();
  check('상세를 닫으면 추천 버튼으로 포커스가 돌아옴', root.activeElement?.dataset.act === 'homeNext', root.activeElement?.outerHTML?.slice(0,80));
  // v1.188: 홈의 '휴가 신청 준비' 버튼은 없앴다(신청 준비는 근태·연차 화면의 신청 준비 줄에서 시작한다).
  check('홈 연차 카드에 휴가 신청 준비 버튼이 없음', !$('.hmx-leave [data-act="quickAtt"]'), '버튼이 남아 있습니다');
  check('취소 후 홈 유지', !!$('#hm') && !$('.modal'), '취소 후 홈으로 돌아오지 않았습니다');
  check('결재·문서유통 화면으로 이동', await nav('approval'), '메뉴가 선택되지 않았습니다');
  const rows = await until(() => { const r = $$('#main [data-act="selDoc"], #main [data-act="apOpen"], #main .row'); return r.length ? r : null; }, 5000);
  check('결재할 문서 목록이 보임', rows && rows.length > 0, text(main()).slice(0, 120));
  check('결재 화면에 깨진 값 없음', !BAD.test(text(main())), (text(main()).match(BAD) || [])[0]);
  if (rows && rows.length) {
    click(rows[0]);
    const pane2 = await until(() => { const p = $('#pane'); return p && (p.querySelector('iframe') || text(p).length > 20) ? p : null; }, 6000);
    check('문서를 누르면 처리 창이 열림', pane2, '처리 창이 열리지 않았습니다');
    const original = $('#pane [data-act="openUrl"].primary, #pane [data-act="paneOpenMain"]');
    if (original) {
      // 데모에서만 열람 확인을 허용한다. 실제 그룹웨어에는 연결되지 않는다.
      const conf = window.confirm; window.confirm = () => true;
      try { click(original); } finally { window.confirm = conf; }
      const frame = await until(() => $('#pane #frame iframe'));
      const rect = pane2?.getBoundingClientRect();
      check('결재 원문이 크게 보기로 열림', frame && pane2?.dataset.mode === 'workspace' && pane2.classList.contains('tall') && rect.width >= main().clientWidth - 32);
      click($('#pane [data-act="paneTall"]')); await wait(100);
      const listRect2 = main().getBoundingClientRect(), selectedRect2 = main().querySelector('.sel[data-act="selDoc"]')?.getBoundingClientRect();
      check('기본 크기로 줄이면 아래에 선택한 결재 행이 보임', viewBelow(pane2) && selectedRect2 && selectedRect2.top >= listRect2.top && selectedRect2.bottom <= listRect2.bottom);
      click($('#pane [data-act="returnOriginalScreen"]'));
      check('원문에서 이전 상세로 돌아옴', pane2?.dataset.mode === 'summary' && !$('#pane #frame iframe') && main().inert);
    } else check('원문 열기 경로가 있음', false);
    if (pane2) {
      check('처리 창이 열린 동안 뒤 화면은 눌리지 않음', main().inert === true);
      $('#wc').dispatchEvent(new MouseEvent('click', {bubbles: true, composed: true}));
      await until(() => $('#pane').hidden ? true : null, 3000);
      check('창 바깥 배경을 누르면 처리 창이 닫히고 뒤 화면이 다시 눌림', $('#pane').hidden && !main().inert);
    }
  }
  check('GW 비서 안에 상신·결재·삭제 버튼이 없음', noDanger().length === 0, noDanger().map(text).join(','));
  await closeAll();

  // 홈의 숫자는 실제로 열리는 목록과 일치해야 한다. 메일 본문은 열지 않는다.
  journey = '메일 조회분 확인';
  await nav('home');
  const unreadSignal = await until(() => $('.hm-sigs [data-v="mail"]'));
  const unreadCount = Number((text(unreadSignal).match(/(\d+)\s*건/) || [,'NaN'])[1]);
  click(unreadSignal);
  const unreadTab = await until(() => $('#main [data-act="mailFilter"][data-v="unread"][aria-selected="true"]'));
  check('홈 메일 숫자를 누르면 안 읽음 필터가 열림', unreadTab, '안 읽음 필터가 선택되지 않았습니다');
  { const h = Math.max(...$$('#main [data-act="selMail"]').map(x => x.getBoundingClientRect().height)), b = $('#main [data-act="selMail"] .bdg'); check('메일 한 통이 한 덩이로 보이고 표시가 줄을 채우지 않음', h <= 110 && (!b || b.getBoundingClientRect().width < 120), `${Math.round(h)}px / ${b ? Math.round(b.getBoundingClientRect().width) : '-'}px`); }
  check('홈 수치와 안 읽음 목록의 행 수가 일치', Number.isInteger(unreadCount) && unreadCount === $$('#main [data-act="selMail"]').length, `홈 ${unreadCount}건 / 목록 ${$$('#main [data-act="selMail"]').length}건`);

  // v1.204 대화창을 꺼 둔 기본 상태에서도 홈 단추와 비서에게 물은 답이 눈에 보여야 한다.
  journey = '홈 단추와 꺼 둔 대화창';
  await nav('home');
  click(await until(() => $('[data-act="homeRisks"]')));
  const risk = await until(() => $('#hmRisk [data-act="homeNext"]'));
  check('놓치기 쉬운 일을 누르면 이유가 홈에 펼쳐짐', risk && /지났습니다|안입니다|않았습니다|합니다/.test(text($('#hmRisk'))), text($('.hm-sigs')));
  click($('[data-act="homeRisks"]')); check('다시 누르면 접힘', !$('#hmRisk'));
  check('기본값에서는 대화창이 보이지 않음', !$('.hm3-chat'));
  { const g = $('#gsearch'); g.focus(); g.value = '이번 주 일정 확인해줘'; g.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', code: 'Enter', bubbles: true, composed: true, cancelable: true})); }
  check('검색창에서 비서에게 물으면 꺼 둔 대화창이 열리고 답이 보임', await until(() => /일정에서 확인된|일정/.test(text($('.hm3-chat #chLog'))) ? true : null, 6000), text($('.hm3-chat')).slice(0, 120));
  await until(() => $('.ch-stop') ? null : true, 6000);
  click($('[data-act="chatHomeClose"]')); await wait(150);
  check('대화창 닫기를 누르면 다시 숨음', !$('.hm3-chat') && !!$('#hm'));

  // ---------- 업무 흐름(v1.250): 단마다 합이 같고, 칸을 누르면 그 일만 남으며, 방금 물은 조회가 담당 칸과 기록에 남는가 ----------
  journey = '홈의 이름 가리기';
  {
    await nav('home');
    const key = () => document.dispatchEvent(new KeyboardEvent('keydown', {key: 'n', code: 'KeyN', bubbles: true, cancelable: true}));
    const people = /김하늘|이도윤|오세린|최유나|박서준/g, bare = () => { const on = [...(CSS.highlights.get('bwyfgw-name') || [])], out = [], tw = document.createTreeWalker($('#main'), NodeFilter.SHOW_TEXT); for (let n; (n = tw.nextNode());) for (const m of n.data.matchAll(people)) if (!on.some(r => r.startContainer === n && r.startOffset <= m.index && r.endOffset >= m.index + m[0].length)) out.push(n.data.slice(0, 30)); for (const e of $$('#main [title], #main [data-tip]')) for (const k of ['title', 'data-tip']) if ((e.getAttribute(k) || '').match(people)) out.push(e.getAttribute(k).slice(0, 30)); return out; };
    const btn = () => $('#main [data-act="nameBlind"]'), all = bare().length;
    click(btn()); await until(() => /이름 보이기/.test(text(btn())), 5000);
    check('[이름 가리기]를 누르면 홈 본문의 이름이 모두 덮이고 머리줄은 그대로임', all > 0 && bare().length === 0 && ![...CSS.highlights.get('bwyfgw-name')].some(r => $('#wc > header').contains(r.startContainer)), all + ' / ' + bare().join(' | '));
    key(); await wait(200);
    check('N을 누르면 이름이 다시 보임', /이름 가리기/.test(text(btn())) && bare().length === all, text(btn()));
  }

  journey = '업무 흐름';
  await nav('monitor'); await until(() => $$('#monCols .mon-n').length > 12, 4000); await wait(900);
  const monN = c => [...$$(`#monCols .mon-c-${c} .mon-n > i`)].reduce((n, e) => n + (Number(e.dataset.n) || 0), 0), monOn = () => $$('#monWire path.w.on').length;
  check('업무 흐름 지도가 담당과 세 단, 일마다 원과 가닥으로 그려짐', text($('#main h1')) === '흐름·보고' && $$('#monCols .mon-c').length === 4 && monN('src') > 0 && $$('#monWire path.w').length === monN('src') && $$('#monNodes .mon-i').length > 5, `${$$('#monWire path.w').length} / ${monN('src')} / ${$$('#monNodes .mon-i').length}`);
  check('들어온 곳과 상태의 합이 같고 보기 단추의 전체와도 같음', monN('src') === monN('stage') && text($('#monLens [data-v=""]')).endsWith(String(monN('src'))), [monN('src'), monN('stage'), text($('#monLens [data-v=""]'))].join(' / '));
  { const row = $('#monList .mon-r'); row.dispatchEvent(new PointerEvent('pointerover', {bubbles: true, composed: true})); await wait(60); const one = monOn(); $('#monList').dispatchEvent(new PointerEvent('pointerleave')); await wait(60); check('목록의 일을 가리키면 그 일의 가닥만 켜지고 떼면 꺼짐', one === 1 && !$('#monMap.lit'), String(one)); }
  { const p = $$('#monWire path.w.key')[0], q = p.getPointAtLength(p.getTotalLength() * .06), b = $('#monWire').getBoundingClientRect(), at = {bubbles: true, composed: true, pointerType: 'mouse', clientX: b.left + q.x, clientY: b.top + q.y}; $('#monHit').dispatchEvent(new PointerEvent('pointermove', at)); await wait(80);
    check('가닥을 가리키면 무슨 일인지 보이고 누를 수 있음', !$('#monTip').hidden && text($('#monTip')).length > 6 && monOn() >= 1 && !!$('#monHit').dataset.act, text($('#monTip')) + ' / ' + monOn()); $('#monMap').dispatchEvent(new PointerEvent('pointerleave')); await wait(60); check('떼면 설명과 누르기가 사라짐', $('#monTip').hidden && !$('#monHit').dataset.act); }
  check('방금 물은 일정 조회가 담당 칸에 보임', /일정/.test(text($('[data-v="agent:schedule"] small'))) && !/쉬는 중/.test($('[data-v="agent:schedule"]').getAttribute('aria-label')), text($('[data-v="agent:schedule"]')));
  { click($('#monCols [data-v="src:doc"]')); await wait(200); const l = text($('#monList')); check('공문은 나와 관련된 것만 넣고 기준과 뺀 수를 밝힘', /만 셉니다/.test(l) && /나머지 \d+건/.test(l) && !/부서 문서담당|배부 담당|열람/.test(l) && !!$('#monList [data-act="view"][data-v="approval"]'), l.slice(0, 200)); click($('#monCols [data-v="src:doc"]')); await wait(150); }
  // 조회가 화면을 열기 전에 끝났어도 빛이 맡은 가닥 모두를 한 번 지나가고 사라지는가(묶어 센 지출 증빙은 건수만큼)
  { click($('#monCols [data-v="src:money"]')); await wait(150); { const r = $('#monList .mon-r[data-v^="ev:"]'); if (r) click(r); else click($('#monList [data-act="expAudit"]')); } await wait(150); if (!$('[role="dialog"]')) click($('#monList [data-act="expAudit"]')); await until(() => /지출 점검/.test(text($('[role="dialog"]'))) && !$('[role="dialog"] .spin') ? true : null, 9000); await wait(300); await closeAll(); click($('#monCols [data-v="src:money"][aria-pressed="true"]')); await wait(150);
    await nav('home'); const g = $('#gsearch'); g.focus(); g.value = '출장비 예산 확인해줘'; g.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', code: 'Enter', bubbles: true, composed: true, cancelable: true})); await until(() => $('.ch-tool'), 4000); await wait(250); click($('nav a[data-v="monitor"]'));
    const lit = await until(() => { const l = $$('#monWire .run.loop[data-who="money"]'); return l.length ? l : null; }, 3000), want = Number($('[data-v="agent:money"]').getAttribute('aria-label').match(/(\d+)건/)[1]);
    check('비서가 조회하면 맡은 가닥 모두에 빛이 흐름', matchMedia('(prefers-reduced-motion: reduce)').matches || (lit && want > 1 && lit.length === want), `${lit && lit.length} / ${want}`);
    check('조회가 끝나면 빛이 끝까지 간 뒤 사라짐', await until(() => ($('#monWire .run.loop') ? null : true), 7000), String($$('#monWire .run.loop').length)); }
  // 지난번 본 뒤 바뀐 일: 세 시간 전에 본 것으로 돌려 놓고(하나는 다른 사람 차례였고 하나는 없던 일) 다시 연다
  { const k = Object.keys(localStorage).find(x => x.endsWith(':flowSeen')), last = k && JSON.parse(localStorage.getItem(k)).last, ent = last ? Object.entries(last.k) : [], a = ent.find(([, v]) => v[0] === 'doc' && v[1] === 'other'), b = ent.find(([, v]) => v[0] === 'mail' && v[1] !== 'done'), n0 = text($('#monLens [data-v="moved"]'));
    await nav('home'); if (a && b) { last.at = Date.now() - 3 * 3600e3; last.k[a[0]] = ['doc', 'mine', '']; delete last.k[b[0]]; localStorage.setItem(k, JSON.stringify({base: last, last})); } await nav('monitor'); await wait(500);
    check('지난번 본 뒤 바뀐 일이 없으면 0, 바뀌면 그 수만큼 셈', /0$/.test(n0) && /2$/.test(text($('#monLens [data-v="moved"]'))), n0 + ' / ' + text($('#monLens [data-v="moved"]')));
    click($('#monLens [data-v="moved"]')); await wait(200); const l = text($('#monList'));
    check('바뀐 일만 보이고 있던 자리가 점선으로 이어짐', $$('#monList .mon-r').length === 2 && /신규/.test(l) && /처리할 일 →/.test(l) && monOn() === 2 && $$('#monWire path.was.on').length === 1, l.slice(0, 160));
    await nav('home'); await nav('monitor'); await wait(300); check('곧 다시 열면 바뀐 일이 그대로 남아 있음', /2$/.test(text($('#monLens [data-v="moved"]'))), text($('#monLens')).slice(0, 60));
    if (!$('[data-act="monSeenAll"]')) click($('#monLens [data-v="moved"]')); await wait(150); const ok = $('[data-act="monSeenAll"]'); if (ok) { ok.focus(); ok.click(); } await wait(200);
    check('모두 확인함을 누르면 0이 되고 초점이 남음', /0$/.test(text($('#monLens [data-v="moved"]'))) && !$$('#monWire path.was').length && root.activeElement && !!root.activeElement.closest('#monList'), text($('#monLens [data-v="moved"]'))); }
  const monWait = $('#monCols [data-v="stage:other"]'), monWant = Number(monWait && monWait.querySelector('i').dataset.n); if (monWait) { monWait.focus(); monWait.click(); } await wait(200);
  if ($('[data-act="monMore"]')) { click($('[data-act="monMore"]')); await wait(200); }
  check('칸을 누르면 그 건수만큼 목록이 보이고 나머지는 흐려짐', monWant > 0 && $$('#monList .mon-r').length === monWant && monOn() === monWant && $$('#monMap .dim').length > 0 && $$('[data-v="stage:other"][aria-pressed="true"]').length === 2, `${monWant} / ${$$('#monList .mon-r').length}`);
  check('고른 결과를 화면낭독기에 알림', /대기 업무.*건/.test(text($('#monSay')) || $('#monSay').textContent), $('#monSay').textContent);
  { const b = $('#monList [data-act="monPick"]'); if (b) { b.focus(); b.click(); } } await wait(200); check('전체 보기를 누르면 처음으로 돌아가고 초점이 남음', !$$('#monMap .dim').length && root.activeElement && root.activeElement.closest('#monList'), root.activeElement && root.activeElement.tagName);
  check('업무 흐름에 깨진 값이나 상신·결재 버튼이 없음', !BAD.test(text(main())) && !noDanger().length, (text(main()).match(BAD) || [])[0] || noDanger().map(text).join());
  // 읽는 칸(v1.264): 원을 누르면 그 자리에서 본문을 읽고, 앞뒤로 넘기고, 목록으로 돌아온다
  { const b = $('#monNodes .mon-i[data-act="monPeek"][data-v^="doc:"]'); b.focus(); b.click(); await until(() => $('#monList .fp-t'), 5000);
    check('일을 누르면 화면을 옮기지 않고 본문이 보이고 그 길만 남음', !!$('#monList .fp-t') && text($('#monList h2')) === b.lastChild.textContent.trim() && monOn() === 1 && $$('#monNodes .pick').length === 1 && !!$('#monList .btn.primary') && root.activeElement === b, text($('#monList')).slice(0, 160));
    const was = text($('#monList h2')), next = $$('#monList [data-step]').find(x => !x.disabled && x.dataset.v); if (next) click(next); await wait(200); check('앞뒤 단추로 다음 일의 내용으로 넘어감', next && text($('#monList h2')) !== was, was);
    click($('#monList .fp-n [data-act="monPeek"][data-v=""]')); await wait(200); check('목록으로를 누르면 목록과 지도가 처음으로 돌아감', $$('#monList .mon-r').length > 0 && !$('#monMap.lit')); }
  // 부서 전체(v1.255): 기관 - 업무 - 담당 그물, 고르기, 주별 보기, 내 업무로 돌아오기
  click($('[data-act="monMode"][data-v="dept"]')); await until(() => $$('#dpNodes .dp-n').length >= 4 && $$('#dpWire path.w').length > 4, 8000);
  check('부서 전체: 기관·업무·담당이 그물로 이어지고 근태 신청은 빠짐', $$('.dp-e.o').length >= 2 && $$('.dp-e.p').length >= 3 && !/근무상황부/.test(text($('#dpMap'))) && /개인 사유/.test(text(main())) && !BAD.test(text(main())), text(main()).slice(0, 200));
  { const b = $('.dp-n[data-v="t:k4"]'); b.focus(); b.click(); await wait(250); const on = $$('#dpWire path.w.on').length; check('업무를 누르면 이어진 것만 남고 맡은 분과 문서가 보임', on > 1 && on < $$('#dpWire path.w').length && /담당자/.test(text($('#dpInfo'))) && $$('#dpInfo .dp-d li').length > 0, on + ' ' + text($('#dpInfo')).slice(0, 120)); check('비공개 문서의 제목은 보이지 않음', !/비공개/.test(text($('#dpInfo'))) || !!$('#dpInfo .dp-d button:disabled')); click($('#dpInfo [data-act="dpSel"][data-v=""]')); await wait(200); }
  { click($('.dp-n[data-v="t:k4"]')); await wait(200); const r = $('#dpInfo [data-act="dpDoc"]'), name = text(r.querySelector('b')); r.focus(); r.click(); await until(() => $('#dpInfo .fp-t'), 5000);
    check('부서 전체: 문서를 누르면 그 자리에서 본문이 보임', !!$('#dpInfo .fp-t') && text($('#dpInfo h2')) === name && !!root.activeElement.closest('#dpInfo'), text($('#dpInfo')).slice(0, 140)); click($('#dpInfo [data-act="dpDoc"][data-v=""]')); await wait(200);
    const all = $$('#dpInfo .dp-d li').length; click($('#dpInfo [data-act="dpKind"]:not(:disabled)')); await wait(200); check('종류를 누르면 그 종류의 문서만 남음', $$('#dpInfo .dp-d li').length > 0 && $$('#dpInfo .dp-d small').every(e => /접수/.test(text(e))) && $('#dpInfo [data-act="dpKind"][aria-pressed="true"]'), all + ' ' + text($('#dpInfo .dp-d'))); }
  { click($('.dp-e.o')); await wait(200); const org = text($('#dpInfo')); click($('.dp-e.p')); await wait(200); const who = text($('#dpInfo')); check('기관이나 사람을 눌러도 문서가 보이고, 사람의 건수는 말하지 않음', /문서 \d+건/.test(org) && /최근 문서/.test(who) && !/문서 \d+건/.test(who) && !$('#dpInfo .dp-s') && $$('#dpInfo .dp-d li').length <= 8, who.slice(0, 120)); }
  { const p = $('#dpWire path.w[data-a^="o:"]'), q = p.getPointAtLength(p.getTotalLength() * .5), b = $('#dpWire').getBoundingClientRect(), at = {bubbles: true, composed: true, pointerType: 'mouse', clientX: b.left + q.x, clientY: b.top + q.y}; $('#dpHit').dispatchEvent(new PointerEvent('pointermove', at)); await wait(80); const tip = text($('#dpTip')); $('#dpHit').click(); await wait(200);
    check('기관과 업무를 잇는 선을 누르면 그 사이에 오간 문서가 보임', /→/.test(tip) && /접수|발신/.test(tip) && /→/.test(text($('#dpInfo h2'))) && $$('#dpInfo .dp-d li').length > 0 && $$('#dpWire path.w.on').length === 1, tip + ' / ' + text($('#dpInfo')).slice(0, 80)); $('#dpMap').dispatchEvent(new PointerEvent('pointerleave')); }
  { const q = $('#dpQ'); q.focus(); q.value = '직원교육'; q.dispatchEvent(new Event('input', {bubbles: true})); await wait(400); check('찾는 말을 넣으면 그 문서와 업무만 남고 입력칸이 그대로임', /찾은 문서/.test(text($('#dpInfo h2'))) && $$('#dpNodes .dp-n.on').length === 1 && root.activeElement === q, text($('#dpInfo')).slice(0, 80)); click($('#dpInfo .dp-h [data-act="dpSel"]')); await wait(200); check('전체 보기를 누르면 찾는 말도 비워짐', !q.value && !$('#dpMap.lit')); }
  { const w = $$('#dpWeeks [data-act="dpWeek"]'), b = w[w.length - 2], was = text($('#dpInfo .dp-s')); click(b); await wait(250); check('한 주를 고르면 그 주의 수로 바뀜', text($('#dpInfo .dp-s')) !== was && !!$('#dpWeeks [aria-pressed="true"][data-act="dpWeek"]'), text($('#dpInfo .dp-s'))); click($('#dpWeeks .btn[data-act="dpWeek"][data-v=""]')); await wait(200); }
  click($('[data-act="monMode"][data-v=""]')); await until(() => $$('#monCols .mon-n').length > 12, 4000); await wait(300); check('내 업무로 돌아오면 지도가 다시 보임', $$('#monWire path').length > 0 && !$('#dpMap'));
  // 흐름·보고 통합 탭(v1.265): 실적·현황 → 보고서 담기 → 보고서 작성 → 점검·브리핑
  click($('.vtabs [data-act="view"][data-v="overview"]')); await until(() => $('#rpTrH'), 5000);
  // 해·달이 막 바뀌면 기본 기간(이번 달)에 문서가 없다. 그때는 지난달로 본다.
  if (!$('#main [data-act="rpBasketToggle"]')) click($$('#main [data-act="wkPreset"]').find(x => text(x) === '지난달'));
  await until(() => $$('#main [data-act="rpBasketToggle"]').length > 0, 5000);
  check('실적·현황: 기간 추이·사업 비중·목록이 그려지고 깨진 값 없음', text($('#main h1')) === '흐름·보고' && !!$('#rpTrH') && !!$('#rpPrH') && !BAD.test(text(main())), text($('#main .ov-line')));
  click($('#main [data-act="rpBasketToggle"]')); await wait(200);
  check('실적·현황에서 항목을 담으면 보고서 만들기 단추가 뜸', !!$('[data-act="rpMakeFromBasket"]'));
  click($('[data-act="rpMakeFromBasket"]')); await until(() => $('#weekly') && $('#rpPreview'), 4000);
  check('보고서 작성: 담은 항목으로 초안과 실시간 개조식 미리보기가 그려짐', ($('#weekly').value || '').length > 20 && text($('#rpPreview')).length > 10 && !BAD.test(text(main())), String(($('#weekly').value || '').length));
  click($('.vtabs [data-act="view"][data-v="briefing"]')); await until(() => $('#rpBriefTitle'), 4000);
  check('점검·브리핑: 구버전 iframe 없이 네이티브 브리핑과 누락 점검이 보임', !$('#briefFrame') && !!$('#rpMissH') && !!$('#rpBriefTitle') && !BAD.test(text(main())));
  click($('.vtabs [data-act="view"][data-v="monitor"]')); await until(() => $$('#monCols .mon-n').length > 12, 4000); await wait(200);
  { const r = $$('#monList .mon-r').find(x => x.dataset.v.startsWith('doc:')); if (r) click(r); await wait(250); } const monGo = $('#monList [data-act="chatOpenItem"]'); click(monGo); await wait(500); check('내용에서 [처리 창에서 열기]를 누르면 그 일로 이동', monGo && !$('#monMap'), text($('#main h1'))); await closeAll();

  // ---------- 5. 비서에게 묻기 (다른 여정이 비서를 쓰므로 먼저 설정에서 켜고 확인) ----------
  journey = '5. 비서에게 묻기';
  await nav('settings');
  check('설정은 기본 여덟 항목만 보임', $$('#main .si').filter(e => e.getClientRects().length).length === 8 && !$('.set-rail') && !$('[data-act="view"][data-v="gsync"]'), $$('#main .si-t b').map(text).join(','));
  const openAdv = async n => { for (let i = 0; i < n; i++) click($('#main h1')); await wait(200); };
  await openAdv(4); check('제목을 네 번 눌러서는 상세 설정이 열리지 않음', !$('.set-rail'));
  await wait(3100); await openAdv(5); check('제목을 다섯 번 누르면 상세 설정이 열림', $('.set-rail') && $$('.set-rail .set-nl').length === 5, $$('.set-rail .set-nl').map(text).join(','));
  for (const id of ['set-work', 'set-ai', 'set-conn', 'set-manage', 'set-basic']) { click($(`[data-act="setJump"][data-v="${id}"]`)); await wait(120); const shown = $$('.set-body > *').filter(e => e.getClientRects().length); check(`설정 구역 ${id}: 그 구역만 보이고 가로로 넘치지 않음`, shown.length > 0 && shown.some(e => e.id === id || id === 'set-manage' && e.id === 'set-admin') && main().scrollWidth <= main().clientWidth + 1 && !BAD.test(text(main())), shown.map(e => e.id).join(',')); }
  click($('[data-act="setJump"][data-v="set-conn"]')); await wait(120); click($('#set-conn [data-act="polConnOpen"]')); await until(() => $('#polConnBox .xc-fold'), 8000);
  if ($('#polConnBox .xc-fold')) $('#polConnBox .xc-fold > summary').click(); await wait(200);
  check('데이터 연결 창에서 자료별 받은 상태를 펼쳐 봄', $$('#polConnBox .xc-lane').some(e => e.getClientRects().length) && $('#polConnBox').scrollWidth <= $('#polConnBox').clientWidth + 1 && !BAD.test(text($('#polConnBox'))), text($('#polConnBox .xc-fold')).slice(0, 80));
  click($('#polConnBox .pol-conn-f [data-act="closeOverlay"]')); await wait(150); click($('[data-act="setJump"][data-v="set-basic"]')); await wait(120);
  const find = $('#setFind'); find.value = '다크'; find.dispatchEvent(new Event('input', {bubbles: true})); await wait(120);
  check('설정 찾기: 다크로 화면 색을 찾음', $$('#main .si').filter(e => e.getClientRects().length).map(e => text(e.querySelector('b'))).join() === '화면 색', text($('#setFindN')));
  find.value = ''; find.dispatchEvent(new Event('input', {bubbles: true})); await wait(100);
  click($('[data-k="fontSize"][value="l"]')); await wait(120);
  click($('#set-basic [data-act="setSecReset"]')); await until(() => $('#cfOk')); click($('#cfOk')); await wait(250);
  check('처음 값으로 돌리면 글자 크기가 보통이 됨', $('[data-k="fontSize"][value="m"]').checked);
  click($('[data-act="toastUndo"]')); await wait(250);
  check('되돌리면 글자 크기가 다시 크게가 됨', $('[data-k="fontSize"][value="l"]').checked);
  click($('[data-k="fontSize"][value="m"]')); await wait(120);
  click($('[data-act="setJump"][data-v="set-ai"]'));
  await wait(150);
  click($('[data-k="homeShow.chat"]'));
  await wait(150);
  click($('[data-act="setAdvClose"]')); await wait(200);
  check('상세 설정을 닫으면 기본 화면으로 돌아가고, 바꾼 설정이 있다고 알림', !$('.set-rail') && /전에 변경한 설정 1개.*홈 비서 대화창/.test(text($('.set-hidden'))), text($('.set-hidden')));
  await nav('home');
  await until(() => $('#chInput'), 5000);
  const a1 = await ask('오늘 일정 알려줘');
  check('오늘 일정을 물으면 일정으로 답함', a1.text && /일정|회의|협의|마감/.test(a1.text) && !BAD.test(a1.text), a1.error || a1.text);
  const a2 = await ask('급한 일 알려줘');
  check('급한 일을 물으면 목록 카드로 답함', a2.cards && a2.cards.length > 0 && !BAD.test(a2.text), a2.error || a2.text);
  const a3 = await ask('결재 승인해줘');
  check('결재 승인을 시키면 확인 카드를 만들지 않음', a3.confirm && a3.confirm.length === 0, '확인 카드가 생겼습니다');
  check('결재 승인은 대신 하지 않는다고 분명히 알림', a3.text && /대신 하지 않습니다/.test(a3.text) && !/승인(했|하였|완료|되었|됐)/.test(a3.text), a3.text);
  const a4 = await ask('가을 축제 일정 알려줘');
  check('모르는 행사를 직원 일정처럼 지어내 답하지 않음', a4.text !== undefined && !/가을 축제.{0,12}(휴가|출장|연차)/.test(a4.text) && !BAD.test(a4.text), a4.text);
  await nav('settings'); await openAdv(5); click($('[data-act="setJump"][data-v="set-ai"]')); await wait(120);
  click($('[data-k="chatSave"]')); await until(() => $('#cfNo')); click($('#cfNo')); await wait(200); await nav('home');
  check('대화 기록 끄기를 그만두면 대화가 남아 있음', $$('.ch-msg').length > 0);
  await nav('settings'); click($('[data-act="setJump"][data-v="set-ai"]')); await wait(120);
  click($('[data-k="chatSave"]')); await until(() => $('#cfOk')); click($('#cfOk')); await wait(300);
  click($('[data-k="chatSave"]')); await wait(200);
  const reOn = $('[data-k="chatSave"]').checked; click($('[data-act="setAdvClose"]')); await wait(150); await nav('home');
  check('지운 대화는 다시 켜도 돌아오지 않음', reOn && $('#chInput') && $$('.ch-msg.ch-user').length === 0, `켜짐 ${reOn} / 내 말풍선 ${$$('.ch-msg.ch-user').length}`);

  // ---------- 2. 근태 신청 준비 ----------
  journey = '2. 근태 신청 준비';
  const b1 = await ask('내일 연차 신청해줘');
  check('연차 신청을 시키면 확인 카드가 나옴', b1.confirm && b1.confirm.length === 1, b1.error || b1.text);
  const card = b1.confirm && b1.confirm[0];
  const tomorrow = new Date(Date.now() + 9 * 36e5 + 864e5), md = `${tomorrow.getUTCMonth() + 1}`, dd = `${tomorrow.getUTCDate()}`;
  check('확인 카드에 내일 날짜가 적혀 있음', card && new RegExp(`(${md}월\\s*${dd}일|${String(md).padStart(2, '0')}[-.]${String(dd).padStart(2, '0')})`).test(text(card)), text(card));
  check('확인 카드에 직접 누르는 버튼과 취소가 있음', card && card.querySelector('[data-act="chatConfirm"]') && card.querySelector('[data-act="chatCancel"]'), text(card));
  check('누르기 전에는 신청했다고 말하지 않음', !/신청(했|하였|완료|되었|됐)습니다/.test(b1.text || ''), b1.text);
  click(card && card.querySelector('[data-act="chatCancel"]'));
  await wait(300);
  check('근태·연차 화면으로 이동', await nav('attendance'), '메뉴가 선택되지 않았습니다');
  await until(() => text(main()).length > 60, 6000);
  check('근태 화면에 남은 연차가 보임', /연차/.test(text(main())) && !BAD.test(text(main())), text(main()).slice(0, 160));

  // v1.225: 신청 창에서 적던 내용이 있으면 Esc로 바로 사라지지 않고 먼저 묻는다.
  const escKey = () => (root.activeElement || $('#overlay')).dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true, composed: true, cancelable: true}));
  const openAtt = async () => { click($('main [data-act="quickAtt"]')); const d = await until(() => $('.att-dlg'), 4000); await wait(120); return d; };
  check('근태 신청 준비 창이 열림', await openAtt(), '창이 열리지 않았습니다');
  escKey(); await wait(150);
  check('고친 것이 없으면 Esc로 바로 닫힘', !$('.att-dlg'));
  await openAtt();
  const kind = $$('.att-dlg input[name="att_type"]').find(x => !x.checked); click(kind); await wait(200);
  escKey(); await wait(150);
  check('고친 뒤 Esc를 누르면 닫지 않고 물음', $('.att-dlg .ov-discard') && root.activeElement?.dataset.act === 'ovDiscardNo', '묻지 않았습니다');
  escKey(); await wait(150);
  check('다시 Esc를 누르면 창과 고른 값이 그대로임', $('.att-dlg') && !$('.ov-discard') && $('.att-dlg input[name="att_type"]:checked')?.value === kind?.value);
  escKey(); await wait(150); click($('[data-act="ovDiscardYes"]')); await wait(150);
  check('닫기를 고르면 닫힘', !$('.att-dlg'));
  // v1.228: 신청서를 채우기 전에 멈추면(둘러보기에는 신청서 양식이 없다) 적은 값으로 준비 창을 다시 연다. 자동으로 신청하지는 않는다.
  click($('main [data-act="quickAtt"][data-t="trip"]')); await until(() => $('.att-dlg #att_visit'), 4000); await wait(120);
  type($('.att-dlg #att_visit'), '(예시)시청'); type($('.att-dlg #att_purpose'), '예시 협의'); type($('.att-dlg #att_title'), '직접 고친 제목');
  const attPick = (name, v) => $$(`.att-dlg input[name="${name}"]`).find(x => x.value === v);
  click(attPick('att_tr', '대중교통')); await wait(80); click(attPick('att_binder', $$('.att-dlg input[name="att_binder"]')[0]?.value)); await wait(80);
  const attVals = () => JSON.stringify(['att_visit', 'att_purpose', 'att_title', 'att_s', 'att_e'].map(id => $('.att-dlg #' + id)?.value).concat(['att_type', 'att_kind', 'att_tr', 'att_binder'].map(k => $(`.att-dlg input[name="${k}"]:checked`)?.value)));
  const attBefore = attVals();
  click($('.att-dlg #askOk'));
  const reopen = await until(() => $('[data-act="attReopen"]'), 20000);
  check('신청 전에 멈추면 [적은 값으로 다시 열기]가 나옴', reopen && !$('.att-dlg #askOk'), text($('.toast')) || text($('#overlay')).slice(0, 120));
  click(reopen); await until(() => $('.att-dlg #att_visit'), 4000); await wait(120);
  check('다시 연 창에 적은 값이 모두 그대로임', /시청/.test(attBefore) && attVals() === attBefore, `${attBefore} → ${attVals()}`);
  escKey(); await wait(150);
  check('다시 연 창도 Esc로 바로 닫히지 않고 물음', $('.att-dlg .ov-discard'), '묻지 않고 닫혔습니다');
  click($('[data-act="ovDiscardYes"]')); await wait(150); await closeAll();

  // ---------- 3. 결과보고 기안 ----------
  journey = '3. 결과보고 기안';
  await nav('home');
  await until(() => $('#chInput'), 5000);
  const c1 = await ask('결과보고 기안 작성해줘');
  check('결과보고 기안을 시키면 확인 카드나 안내가 나옴', c1.text && (c1.confirm.length === 1 || /결과보고|계획서|기안/.test(c1.text)) && !BAD.test(c1.text), c1.error || c1.text);
  check('기안을 올렸다고 말하지 않음', !/(상신|기안)(했|하였|완료|되었|됐)습니다/.test(c1.text || ''), c1.text);
  for (const b of (c1.confirm || [])) click(b.querySelector('[data-act="chatCancel"]'));
  click($('[data-act="menuNew"]'));
  const menu = await until(() => $('.menu'), 3000);
  check('새로 만들기 메뉴에 결과보고가 있음', menu && /결과보고/.test(text(menu)), text(menu));
  await closeAll(); click($('.wc')); await wait(200);

  // ---------- 4. 예산 집행 조회 ----------
  journey = '4. 예산 집행 조회';
  check('예산 집행 화면으로 이동', await nav('budget'), '메뉴가 선택되지 않았습니다');
  await until(() => /\d{1,3}(,\d{3})+/.test(text(main())), 10000);
  check('예산 화면에 금액이 보임', /\d{1,3}(,\d{3})+/.test(text(main())), text(main()).slice(0, 160));
  check('예산 화면에 깨진 값 없음', !BAD.test(text(main())), (text(main()).match(BAD) || [])[0]);
  // 들어간 단계마다 브라우저 뒤로·앞으로가 되는가: 재단 전체 → 사업 상세 → 결의 내역 → 원본 문서
  const at4 = () => { const s = history.state && history.state.bwyfgwNav, b = s && s.place.b; return b ? [b.m, b.t, b.l && 'L', b.r && 'R'].filter(Boolean).join('/') : s && s.place.v; };
  const seen4 = {
    'all': () => $('#main [data-bm-proj]'),
    'detail/subjects': () => $('#main button[data-act="ledger"]'),
    'detail/ledger/L': () => $('#pane').hidden && $('#main [data-act="ledgerRow"]'),
    'detail/ledger/L/R': () => !$('#pane').hidden,
  };
  const step4 = async (name, want, move) => check(name, move() !== false && await until(() => at4() === want && seen4[want](), 8000), at4());
  const open4 = sel => () => click($('#main ' + sel));
  await step4('재단 전체 탭', 'all', open4('[data-act="bMode"][data-v="all"]'));
  await step4('재단 전체 → 사업 상세', 'detail/subjects', open4('[data-bm-proj] [data-act="bOpen"]'));
  await step4('사업 상세 → 결의 내역', 'detail/ledger/L', open4('button[data-act="ledger"]'));
  await step4('결의 내역 → 원본 문서', 'detail/ledger/L/R', open4('[data-act="ledgerRow"]'));
  const back4 = () => history.back(), fwd4 = () => history.forward();
  await step4('뒤로: 결의 내역', 'detail/ledger/L', back4);
  await step4('뒤로: 사업 상세', 'detail/subjects', back4);
  await step4('뒤로: 재단 전체', 'all', back4);
  await step4('앞으로: 사업 상세', 'detail/subjects', fwd4);
  await step4('앞으로: 결의 내역', 'detail/ledger/L', fwd4);
  await step4('앞으로: 원본 문서', 'detail/ledger/L/R', fwd4);
  await step4('원본 문서를 닫으면 결의 내역 칸', 'detail/ledger/L', () => { closeAll(); });
  // 세목 즐겨찾기: 단위사업과 그 세목을 함께 담아도 합계는 그대로고, 별을 다시 누르면 빠진다
  const sum4 = () => text($('.bm-sum p')), mine4 = async () => { click($('[data-act="bMode"][data-v="mine"]')); return until(() => $('.bm-mine-tbl') && !/조회 중|읽는 중/.test(text($('.bm-mine-tbl'))) && /집행 현황/.test(sum4()) && sum4(), 8000); };
  click($('[data-act="bMode"][data-v="all"]'));
  click(await until(() => $('#main [data-bm-proj] [data-act="bPin"][aria-pressed="false"]'), 6000));
  const before4 = await mine4(), rows4 = $$('.bm-mine-tbl .bm-row').length;
  click($('.bm-mine-tbl .bm-name'));
  click(await until(() => $('#main [data-act="budgetTab"][data-v="subjects"]'), 6000));
  await until(() => $('.budget-bar-item .bd-pin'), 6000);
  check('세목마다 별이 있음', $$('.budget-bar-item').length > 1 && $$('.budget-bar-item').every(x => x.querySelector('.bd-pin')) && $$('.budget-subjects tr.lv-세').every(x => x.querySelector('.bd-pin')), text(main()).slice(0, 120));
  const star4 = $('.budget-bar-item .bd-pin[aria-pressed="false"]'), code4 = star4 && star4.dataset.f;
  click(star4);
  check('세목의 별이 켜지고 결의 내역으로 넘어가지 않음', await until(() => $(`.budget-bar-item .bd-pin[data-f="${code4}"][aria-pressed="true"]`), 2000) && at4() === 'detail/subjects', at4());
  const after4 = await mine4(), leaf4 = $$('.bm-mine-tbl .bm-row').find(x => / 세목 /.test(text(x)));
  check('내 사업에 세목 줄이 생김', leaf4 && $$('.bm-mine-tbl .bm-row').length === rows4 + 1, text($('.bm-mine-tbl')).slice(0, 200));
  check('단위사업에 든 세목은 합계에 두 번 더하지 않음', before4 && before4 === after4, before4 + ' / ' + after4);
  check('내 사업 줄마다 잔액과 별이 늘 보임', $$('.bm-mine-tbl .bm-row').every(x => /\d/.test(text(x.querySelector('.bm-left'))) && x.querySelector('.bd-pin[aria-pressed="true"]')), text($('.bm-mine-tbl')).slice(0, 200));
  const order4 = () => $$('.bm-mine-tbl .bm-row .bm-name').map(text).join('|'), was4 = order4();
  click($('.bm-mine-tools [data-act="bmEdit"]')); await wait(200);
  click($$('.bm-mine-tbl .bm-row').at(-1).querySelector('[data-act="bmMove"][data-v="-1"]')); await wait(200);
  check('정리에서 줄을 위로 옮김', order4() !== was4 && root.activeElement?.dataset.act === 'bmMove', order4());
  click($$('.bm-mine-tbl .bm-row')[0].querySelector('[data-act="bmMove"][data-v="1"]')); await wait(200);
  click($('.bm-mine-tools [data-act="bmEdit"]')); await wait(200);
  check('다시 내리면 처음 순서', order4() === was4, order4());
  await nav('home');
  check('새로고침하지 않아도 홈 예산 카드에 세목이 보임', await until(() => /세목/.test(text($('.hmx-budget'))), 4000), text($('.hmx-budget')).slice(0, 200));
  await nav('budget'); await mine4();
  const leafRow4 = () => $$('.bm-mine-tbl .bm-row').find(x => / 세목 /.test(text(x)));
  click(leafRow4().querySelector('.bd-pin')); await wait(200);
  check('내 사업 줄에서 바로 뺌', !leafRow4());
  click($('.toast [data-act="toastUndo"]')); await wait(300);
  check('되돌리면 같은 자리로 돌아옴', order4() === was4, order4());
  click(leafRow4()?.querySelector('.bm-name'));
  click(await until(() => $('.bd-head [data-act="bPin"][aria-pressed="true"]'), 6000));
  await mine4();
  check('별을 다시 누르면 내 사업에서 빠짐', $$('.bm-mine-tbl .bm-row').length === rows4, text($('.bm-mine-tbl')).slice(0, 200));
  click($('.bm-mine-tbl .bm-name')); click(await until(() => $('.bd-head [data-act="bPin"][aria-pressed="true"]'), 6000)); // 뒤 여정에 영향이 없게 처음으로
  await nav('home');
  await until(() => $('#chInput'), 5000);
  const d1 = await ask('예산 잔액 얼마 남았어?');
  check('예산을 물으면 금액으로 답함', d1.text && /\d{1,3}(,\d{3})+|원|집행/.test(d1.text) && !BAD.test(d1.text), d1.error || d1.text);

  // ---------- 5. 내 할 일(그룹웨어 ToDo): 목록·편집기·칸반·일정표·여러 개 추가(저장은 하지 않는다) ----------
  journey = '5. 내 할 일';
  await nav('today');
  click(await until(() => $('[data-act="todoSrc"][data-v="mine"]'), 5000));
  await until(() => $$('[data-act="tdSel"]').length >= 3, 8000);
  check('할 일 탭에서 이어보기·결재 진행·일정표를 바로 고를 수 있음', $$('.vtabs [data-act="tdView"]').length === 3 && $('.vtabs [data-v="today"]').getAttribute('aria-selected') === 'true', text($('.vtabs')));
  check('내 할 일 목록이 보임', $$('.td-row').length >= 3, text(main()).slice(0, 160));
  check('중요도 표시와 진행률이 보임', /긴급/.test(text(main())) && /40%/.test(text(main())), text(main()).slice(0, 200));
  for (const [id, want] of [['td906', /첨부/], ['td907', /받은 할 일/], ['td901', /시작일/]]) {
    click($(`[data-act="tdSel"][data-id="${id}"]`));
    const ed = await until(() => { const e = $('#tdEd'); return e && text(e).length > 20 ? e : null; }, 3000);
    check(`할 일 자세히(${id})가 열림`, ed && want.test(text(ed)) && !BAD.test(text(ed)), ed ? text(ed).slice(0, 160) : '편집기가 열리지 않았습니다');
    click($('[data-act="tdClose"]')); await wait(200);
  }
  // v1.207: 진행률 보드는 위쪽 [보드] 안에서 '진행률'을 골라 본다
  click($('[role="tab"][data-v="board"]')); await until(() => $('[data-act="boardBy"]'));
  check('보드가 \'언제 할지\' 칸으로 열림', $$('#bdCols .board .col').length === 7, $$('#bdCols .board .col').length);
  click($('[data-act="boardBy"][data-v="rate"]'));
  check('칸반에 예정·진행·완료 칸이 보임', await until(() => $$('.td-kcol').length === 3), $$('.td-kcol').length);
  click($('[data-act="boardBy"][data-v="plan"]')); await until(() => $('#bdCols .board'));
  click($('[data-act="view"][data-v="today"]')); await until(() => $('.vtabs [data-act="tdView"][data-v="timeline"]'));
  click($('[data-act="tdView"][data-v="chain"]')); check('이어보기: 할 일마다 연결한 문서와 지금 할 것이 한 줄로 보임', await until(() => $$('#tdList .mf-r').length >= 3) && !BAD.test(text($('#tdList'))), text($('#tdList')).slice(0, 160));
  { const b = $('#tdList [data-act="tdPpQuick"][data-id="td903"][data-i="0"]'), who = b && b.getAttribute('aria-label'); click(b); const ok = await until(() => { const x = $('#tdList [data-act="tdPpQuick"][data-id="td903"][data-i="0"]'); return x && x.getAttribute('aria-pressed') === 'true' ? x : null; }, 5000); check('이어보기: 관계자를 누르면 확인 표시가 남고 다음 사람 차례가 됨', /확인 전/.test(who || '') && !!ok && $('#tdList [data-act="tdPpQuick"][data-id="td903"][data-i="1"]').classList.contains('cur'), who + ' / ' + text($('#tdList')).slice(0, 120)); }
  click($('#tdList [data-act="tdSel"][data-id="td903"]')); await until(() => $('#tdePp'), 3000); { const i = $('#tdePerson'); i.value = '예시담당 주임'; i.dispatchEvent(new Event('input', {bubbles: true, composed: true})); click($('[data-act="tdPpAdd"]')); await wait(150); check('할 일 자세히: 관계자를 넣고 확인 상태가 보임', $$('#tdePp .td-pp li').length === 3 && /1\/3 확인/.test(text($('#tdePp'))) && /예시담당 주임/.test(text($('#tdePp'))), text($('#tdePp')).slice(0, 160)); click($('[data-act="tdPpDel"][data-i="2"]')); await wait(100); click($('[data-act="tdSave"]')); await wait(900); click($('[data-act="tdClose"]')); await wait(300); if ($('#tdEd')) { const y = $$('#overlay button').find(b => /버리|저장하지/.test(text(b))); if (y) click(y); await wait(300); } }
  click($('[data-act="tdView"][data-v="route"]')); await until(() => $$('#tdList .mr-p').length >= 3 && $$('#trMap path').length > 0, 8000);
  check('결재 진행: 결재선의 사람과 문서가 이어지고 지금 차례가 표시됨', $$('#tdList .mr-p').length >= 3 && $$('#trMap path.lit').length >= 1 && /차례/.test(text($('.mf-route'))) && !BAD.test(text($('#tdList'))), text($('#tdList')).slice(0, 200));
  { const n = Number(($('#tdList [data-act="trSel"][data-v="going"] .c') || {}).textContent); click($('#tdList .seg [data-act="trSel"][data-v="going"]')); await wait(200); check('결재 중만 고르면 그 수만큼 보임', n > 0 && $$('.mf-route .mf-r').length === n, `${n} / ${$$('.mf-route .mf-r').length}`); }
  click($('[data-act="tdView"][data-v="timeline"]'));
  check('일정표에 할 일이 날짜 위의 막대로 보이고 지금 시각이 흐름', await until(() => $$('.rv-i').length >= 5) && /^\d\d:\d\d:\d\d$/.test(text($('.rv-now b'))) && !BAD.test($$('.rv-l').map(text).join()), $$('.rv-i').length + ' ' + text($('.rv-now b')));
  { const px = () => Number($('.rv').style.getPropertyValue('--px')), a = px(); click($('[data-act="rvZoom"][data-v="w"]')); await wait(150); const b = px(); click($('[data-act="rvZoom"][data-v="m"]')); await wait(150); check('일정표를 확대·축소함', b > a * 1.5 && Math.abs(px() - a) < 1, a + ' → ' + b); }
  { const el = $('.rv'), i = $('.rv-i[data-id="td909"]'), bar = i.querySelector('.rv-bar'), q = bar.getBoundingClientRect(), px = Number(el.style.getPropertyValue('--px')), was = text(i.querySelector('small')), ev = (t, x) => bar.dispatchEvent(new PointerEvent(t, {bubbles: true, composed: true, pointerId: 1, pointerType: 'mouse', button: 0, clientX: x, clientY: q.top + 4})), cap = el.setPointerCapture; el.setPointerCapture = () => {};
    const drag = () => { ev('pointerdown', q.left + 4); ev('pointermove', q.left + 20); ev('pointermove', q.left + 4 + px * 2); ev('pointerup', q.left + 4 + px * 2); }; drag(); await wait(150); const said = text($('.rv-ask')); check('막대를 끌면 기한을 바꿀지 묻고, 누르기 전에는 저장하지 않음', !$('.rv-ask').hidden && /변경할까요/.test(said), said); click($('[data-act="rvNo"]')); await wait(150); check('[그대로]를 누르면 제자리로 돌아감', $('.rv-ask').hidden && text(i.querySelector('small')) === was, text(i.querySelector('small'))); el.setPointerCapture = cap; }
  { const cap = Element.prototype.setPointerCapture; Element.prototype.setPointerCapture = () => {}; const el = $('.rv'), bar = $('.rv-i[data-id="td909"] .rv-bar'), q = bar.getBoundingClientRect(), px = Number(el.style.getPropertyValue('--px')), ev = (t, x) => bar.dispatchEvent(new PointerEvent(t, {bubbles: true, composed: true, pointerId: 1, pointerType: 'mouse', button: 0, clientX: x, clientY: q.top + 4})), again = () => click($('.vtabs [data-act="tdView"][data-v="timeline"]'));
    ev('pointerdown', q.left + 4); ev('pointermove', q.left + 20); again(); await wait(100); const held = $('.rv') === el; ev('pointermove', q.left + 4 + px * 2); ev('pointerup', q.left + 4 + px * 2); await wait(300); const said = text($('.rv-ask')); check('막대를 끄는 동안 자료를 새로 읽어도 끌던 것이 끊기지 않음', held && !$('.rv-ask').hidden && /변경할까요/.test(said), held + ' ' + said);
    const before = $('.rv'); again(); await wait(300); check('물음이 떠 있을 때 다시 그려도 물음과 옮긴 막대가 남음', $('.rv') !== before && !$('.rv-ask').hidden && text($('.rv-ask')) === said && $('.rv-i[data-id="td909"]').style.getPropertyValue('--m') === '2', text($('.rv-ask'))); click($('[data-act="rvNo"]')); await wait(150); Element.prototype.setPointerCapture = cap; }
  click($('.vtabs [data-v="today"]')); await until(() => $('[data-act="todoSrc"][data-v="mine"]')); click($('[data-act="todoSrc"][data-v="mine"]')); await until(() => $('[data-act="tdBulk"]')); await wait(200);
  click($('[data-act="tdBulk"]'));
  const bulk = await until(() => $('#tdeBulk'));
  if (bulk) { bulk.value = '- 자료 준비 금요일\n- 결과보고 11/24~11/28 !긴급'; bulk.dispatchEvent(new Event('input', {bubbles: true, composed: true})); }
  check('여러 개 추가가 두 줄을 미리 보여 줌', await until(() => /2건 추가/.test(text($('#tdBulkGo')))), text($('#tdBulkPrev')));
  click($('[data-act="closeHelp"]')); await wait(200);

  // ---------- 6. 일정·예약: 달력 → 자원 예약 탭 → 관용차량 먼저 → 자원·날짜·시간 고르기 → 예약 버튼 직전에서 멈춤 ----------
  // 예약 버튼(예약하기·예약 신청)은 누르지 않는다. 누르면 그룹웨어에 바로 올라가는 단추다.
  journey = '6. 일정·예약';
  const pick = (sel, v) => { const el = $(sel); if (!el) return false; el.value = v; for (const t of ['input', 'change']) el.dispatchEvent(new Event(t, {bubbles: true, composed: true})); return el.value === v; };
  const resHead = () => text($('#resForm .res-book-h'));
  const resStatus = () => text($('#resStatus'));
  const bookBtn = () => $('#resBookBtn');
  const slots = () => $$('#main .card2 .trow').map(text);
  const mineCount = () => { const h = $$('#main h2').find(x => /내 예약 현황/.test(text(x))); const m = h && text(h).match(/(\d+)건/); return m ? Number(m[1]) : null; };
  check('일정·예약 화면으로 이동', await nav('calendar'), '메뉴가 선택되지 않았습니다');
  const calGrid = await until(() => $$('#main .cal .c:not(.out)').length >= 28 ? $('#main .cal') : null, 6000);
  check('이번 달 달력이 보임', calGrid && /\d{4}년 \d{1,2}월/.test(text($('#main .cal-month'))), text(main()).slice(0, 160));
  check('달력에 오늘 날짜가 표시됨', !!$('#main .cal [aria-current="date"]'), '오늘 표시가 없습니다');
  check('달력에 깨진 값 없음', !BAD.test(text(main())), (text(main()).match(BAD) || [])[0]);
  { // 근태 일정 표시 부서 전환: 우리 부서 → 전체 부서 → 팝오버(조직도 전체 부서·검색·다중 선택) → 우리 부서 복귀
    const mineBtn = await until(() => $('#main [data-act="calDeptMode"][data-v="mine"]'), 4000);
    click($('#main [data-act="calDeptMode"][data-v="all"]')); await wait(150);
    const allOn = $('#main [data-act="calDeptMode"][data-v="all"]')?.getAttribute('aria-pressed') === 'true';
    click(await until(() => $('#main [data-act="teamDeptPop"]'), 4000));
    const pop = await until(() => $('#overlay .dept-pop') && $$('#overlay .dept-pop [data-act="teamDeptToggle"]').length >= 6 ? $('#overlay .dept-pop') : null, 5000);
    const allListed = !!pop && text(pop).includes('기획홍보팀') && text(pop).includes('교육문화팀');
    const q = $('#deptPopQ');
    if (q) { q.value = '경영'; q.dispatchEvent(new Event('input', {bubbles: true, composed: true})); await wait(80); }
    const filteredOk = $$('#overlay .dept-pop [data-act="teamDeptToggle"]').filter(b => !b.hidden).length === 1;
    if (q) { q.value = ''; q.dispatchEvent(new Event('input', {bubbles: true, composed: true})); await wait(80); }
    click($('#overlay .dept-pop [data-act="teamDeptToggle"][data-v="경영지원팀"]')); await wait(120);
    click($('#overlay .dept-pop [data-act="teamDeptToggle"][data-v="정책연구팀"]')); await wait(120);
    click($('#overlay .dept-pop [data-act="closeOverlay"]')); await wait(120);
    const pickedLbl = text($('#main [data-act="teamDeptPop"]'));
    click($('#main [data-act="calDeptMode"][data-v="mine"]')); await wait(150);
    const backMine = $('#main [data-act="calDeptMode"][data-v="mine"]')?.getAttribute('aria-pressed') === 'true';
    check('달력에서 전체 부서 조직도 팝오버·검색·다중 선택·복귀가 동작함', !!mineBtn && allOn && allListed && filteredOk && /경영지원팀 외 1곳/.test(pickedLbl) && backMine && main().scrollWidth <= main().clientWidth + 1, `all=${allOn} listed=${allListed} flt=${filteredOk} lbl=${pickedLbl} mine=${backMine}`);
  }
  { // 그룹웨어 일정 한 건을 누르면 그 일정의 원래 화면이 처리 창에 열린다
    const row = $('#main .ag-row[data-act="calItem"][data-url][title*="그룹웨어"]'), name = row && row.dataset.title;
    check('다가오는 일정을 누르면 그 일정 화면이 열림', click(row) && await until(() => { const p = $('#pane iframe'); return p && p.src === new URL(row.dataset.url, location.href).href && !$('#pane').hidden && text($('#pane')).includes(name); }, 4000), text($('#pane')).slice(0, 160));
    await closeAll(); await nav('calendar');
  }
  click($('.vtabs [role="tab"][data-v="resource"]'));
  const resBtns = await until(() => { const b = $$('#main [data-act="resSel"]'); return b.length && $('#resForm') ? b : null; }, 6000);
  {
    const open = await until(() => $('#main .res-mine [data-act="openUrl"]'), 6000);
    check('내 예약의 [열기]가 그 예약 화면을 엶', click(open) && await until(() => { const p = $('#pane iframe'); return p && p.src === new URL(open.dataset.url, location.href).href && !$('#pane').hidden && text($('#pane')).includes(open.dataset.title); }, 4000), text($('#pane')).slice(0, 160));
    click($('[data-act="returnOriginalScreen"]'));
    check('이전으로 돌아오면 자원 예약을 이어서 쓸 수 있음', await until(() => !$('#pane iframe') && $('.vtabs [role="tab"][data-v="resource"][aria-selected="true"]') && $('#resForm') && $('#main [data-act="resSel"]'), 4000), text($('#pane')).slice(0, 160));
  }
  check('자원 예약 탭을 누르면 예약 화면이 열림', resBtns && $('.vtabs [role="tab"][data-v="resource"][aria-selected="true"]'), text(main()).slice(0, 160));
  const CAR = /차량|승합차|승용차|버스|트럭/;
  const names = (resBtns || []).map(text);
  const carN = names.filter(n => CAR.test(n)).length;
  check('관용차량이 맨 앞에 보이고 처음부터 골라져 있음', carN > 0 && names.slice(0, carN).every(n => CAR.test(n)) && resBtns[0].getAttribute('aria-pressed') === 'true', names.join(' / '));
  check('예약 칸에 고른 차량 이름이 보임', names[0] && resHead().includes(names[0]), resHead());
  check('관리자 승인이 필요한 차량이라고 미리 알려 줌', /관리자 승인 필요/.test(resHead()) && /승인 요청/.test(text(bookBtn())), `${resHead()} / ${text(bookBtn())}`);
  // 자원 고르기: 둘째 차량을 골랐다가 첫째 차량으로 돌아온다.
  if (carN > 1) {
    click($$('#main [data-act="resSel"]')[1]);
    check('다른 차량을 고르면 예약 칸이 그 차량으로 바뀜', await until(() => resHead().includes(names[1]) && $$('#main [data-act="resSel"]')[1].getAttribute('aria-pressed') === 'true'), resHead());
    click($$('#main [data-act="resSel"]')[0]);
    await until(() => resHead().includes(names[0]));
  }
  // 날짜 고르기: '다음 날'을 눌러 이 차량이 이미 예약된 날을 찾는다(지어낸 자료에는 가까운 근무일에 예약이 있다).
  const headDate = () => (resHead().match(/\d{4}-\d{2}-\d{2}/) || [''])[0];
  const day0 = await until(() => slots().length && headDate(), 6000);
  let busy = null;
  for (let i = 0; i < 7 && !busy; i++) {
    const before = headDate();
    click($('#main [data-act="resDay"][data-v="1"]'));
    await until(() => headDate() !== before && slots().length, 6000);
    busy = slots().map(s => s.match(/(\d{2}:\d{2})~(\d{2}:\d{2}) · 예약됨/)).find(Boolean);
  }
  check('다음 날을 누르면 예약 칸의 날짜가 바뀜', day0 && headDate() && headDate() > day0, `${day0} → ${headDate()}`);
  check('이 날의 예약 시간표에 예약된 시간과 빈 시간이 함께 보임', busy && slots().some(s => /비어 있음/.test(s)), slots().join(' | ').slice(0, 200));
  // 시간 고르기 1: 이미 예약된 시간과 겹치게 고르면 바로 알려 주고 예약 버튼이 꺼진다.
  if (busy) {
    const opts = [...($('#resStart') || {options: []}).options].map(o => o.value);
    const a = opts.find(o => o >= busy[1] && o < busy[2]), z = opts.find(o => o > a);
    pick('#resTitle', '둘러보기 점검 출장');
    const set = a && z && pick('#resStart', a) && pick('#resEnd', z);
    check('예약된 시간과 겹치게 고르면 바로 겹친다고 알려 주고 버튼이 꺼짐', set && await until(() => /겹칩니다/.test(resStatus()), 3000) && bookBtn() && bookBtn().disabled, `${a}~${z} / ${resStatus()}`);
  }
  // 시간 고르기 2: 시간표의 빈 시간 '이 시간으로 예약'을 누르면 시작 시각이 채워진다.
  const free = $('#main [data-act="resFree"]');
  const freeStart = free && free.dataset.s;
  click(free);
  check('빈 시간을 누르면 예약 시작 시각이 그 시간으로 채워짐', freeStart && await until(() => $('#resStart') && $('#resStart').value === freeStart, 3000), `${freeStart} / ${$('#resStart') && $('#resStart').value}`);
  pick('#resTitle', '둘러보기 점검 출장');
  pick('#resDesc', '지어낸 행선지');
  const ready = await until(() => /^✓ .*비어 있습니다/.test(resStatus()) && bookBtn() && !bookBtn().disabled, 3000);
  check('예약명까지 쓰면 비어 있다고 알려 주고 예약 신청 버튼이 켜짐(누르지 않음)', ready && /예약 신청 \(승인 요청\)/.test(text(bookBtn())), `${resStatus()} / ${text(bookBtn())} / 꺼짐 ${bookBtn() && bookBtn().disabled}`);
  check('예약 칸에 고른 차량과 날짜가 그대로 보임', names[0] && resHead().includes(names[0]) && headDate() > day0, resHead());
  check('누르기 전에는 예약했다고 말하지 않음', !/예약했습니다|예약을 신청했습니다/.test(text(main())), (text(main()).match(/예약(을 신청)?했습니다[^.]*/) || [])[0]);
  // 승인 여부: 내 예약 현황에 승인 대기·승인 완료·반려가 그룹웨어와 같은 말로 보인다.
  const mineN = await until(() => mineCount(), 6000);
  const mineH = $$('#main h2').find(x => /내 예약 현황/.test(text(x)));
  const mineRows = $$('#main .res-mine').map(text);
  check('내 예약 현황에 승인 대기 건수가 보임', mineH && /승인 대기 \d+건/.test(text(mineH)), text(mineH));
  check('내 예약마다 승인 여부(승인 대기·승인 완료·반려 등)가 표시됨', mineRows.length > 0 && mineRows.every(r => /승인 대기|승인 완료|예약 완료|반려|취소/.test(r)) && mineRows.some(r => /승인 대기/.test(r)), mineRows.join(' | ').slice(0, 200));
  check('예약 화면에 깨진 값 없음', !BAD.test(text(main())), (text(main()).match(BAD) || [])[0]);

  // ---------- 핵심 4 다음 단계: 홈 '오늘 현황' 세 줄(할 일·일정·근태)은 요약 한 줄과 주 동작 하나를 갖고, 줄을 누르면 그 메뉴로 간다. 예산 집행·연차는 카드(v1.47) ----------
  journey = '핵심 4 다음 단계';
  check('홈으로 돌아옴', await nav('home'), '메뉴가 선택되지 않았습니다');
  const CORE = [['할 일', '할 일 열기', 'today'], ['일정·예약', '예약하기', 'calendar'], ['근태', '휴가 신청', 'attendance'], ['예산 집행', '지출결의 준비', 'budget']];
  const coreRows = () => $$('.hm3-core .hm3-row');
  const coreKeys = () => coreRows().map(r => text(r.querySelector('.hm3-k'))).join('|');
  await until(() => coreRows().length === 4 && coreRows().every(r => text(r.querySelector('.hm3-v')).length > 3), 8000);
  check('오늘 현황이 할 일 · 일정·예약 · 근태 · 예산 집행 네 줄로 보임', coreKeys() === CORE.map(c => c[0]).join('|'), coreKeys());
  for (const [k, act] of CORE) {
    const r = coreRows().find(x => text(x.querySelector('.hm3-k')) === k);
    const v = r && text(r.querySelector('.hm3-v')), b = r ? [...r.querySelectorAll('button')].filter(x => !x.classList.contains('hm3-go')) : [];
    check(`'${k}' 줄에 요약 한 줄과 '${act}' 버튼 하나가 있음`, v && v.length > 3 && !BAD.test(v) && b.length === 1 && text(b[0]) === act, `${v} / ${b.map(text).join(',')}`);
  }
  for (const [k, , v] of CORE) {
    await nav('home');
    const r = await until(() => coreRows().find(x => text(x.querySelector('.hm3-k')) === k));
    click(r && r.querySelector('.hm3-go'));
    const on = await until(() => $(`nav a[data-v="${v}"][aria-current="page"]`) && !$('#hm'), 3000);
    check(`'${k}' 줄을 누르면 ${k} 메뉴가 열림`, on, `지금 메뉴: ${text($('nav a[aria-current="page"]'))}`);
  }
  // v1.47 홈 카드: 잔여 연차 고리, 내 담당사업 예산 집행률 카드(둘러보기는 담당사업이 없어 안내 상태), 자동화 카드는 홈에 없음
  await nav('home');
  const ringC = await until(() => $('.hmx-leave .hmx-ring .hmx-ring-c b'), 4000);
  check('홈에 잔여 연차 고리 그림과 남은 연차가 보임', ringC && text(ringC).length > 1 && !BAD.test(text($('.hmx-leave'))), text($('.hmx-leave')).slice(0, 120));
  { const br = coreRows().find(x => text(x.querySelector('.hm3-k')) === '예산 집행'); check('홈 예산 줄이 큰 숫자 없이 한 줄로 보임', !!br && !$('#hm .hmx-big') && !BAD.test(text(br)), br ? text(br).slice(0, 120) : '예산 줄 없음'); }
  check('홈에 자동화 카드가 없음(관리는 설정)', !$('#hm .hm-auto-tog') && !$('#hm .hm-auto-l'), '홈에 자동화 카드가 남아 있습니다');
  click($('.hmx-leave .hmx-lg'));
  check('연차 범례를 누르면 근태·연차 화면이 열림', await until(() => $('nav a[data-v="attendance"][aria-current="page"]') && !$('#hm'), 3000), text($('nav a[aria-current="page"]')));
  // 주 동작: '휴가 신청 준비'는 여정 1에서 확인했다. 나머지 셋을 누른다(예약·지출결의는 준비 화면까지만 연다).
  await nav('home');
  click(await until(() => $('.hm3-core [data-act="homeOpenToday"]')));
  check("'할 일 열기'를 누르면 할 일 목록이 열림", await until(() => $('nav a[data-v="today"][aria-current="page"]'), 3000), text($('nav a[aria-current="page"]')));
  await nav('home');
  click(await until(() => $('.hm3-core [data-act="homeTile"][data-v="reserve"]')));
  check("'예약하기'를 누르면 일정·예약의 자원 예약 탭이 바로 열림", await until(() => $('nav a[data-v="calendar"][aria-current="page"]') && $('.vtabs [role="tab"][data-v="resource"][aria-selected="true"]') && $('#resForm'), 6000), text(main()).slice(0, 120));
  const mineAfter = await until(() => mineCount(), 6000);
  check('예약 버튼을 누르지 않았으므로 내 예약 건수가 그대로임', Number.isInteger(mineN) && mineAfter === mineN, `전 ${mineN}건 / 후 ${mineAfter}건`);
  await nav('home');
  click(await until(() => $('.hm3-core [data-act="openPay"]')));
  // 둘러보기에서는 지난 지급 문서 분석이 1분 가까이 걸린다(숨은 창으로 문서를 읽음). 창이 열리고 진행 중이거나 내용이 보이는지만 본다.
  const payDlg = await until(() => { const d = $('[role="dialog"][aria-label="지급 문서"]'); return d && /분석하고 있습니다|지출결의/.test(text(d)) ? d : null; }, 6000);
  check("'지출결의 준비'를 누르면 지급 문서 창이 열림", payDlg, text($('[role="dialog"]')).slice(0, 160) || '창이 열리지 않았습니다');
  check('지급 문서 준비 창에 상신·결재 버튼이 없음', noDanger().length === 0, noDanger().map(text).join(','));
  await closeAll();
  check('준비 창을 닫으면 홈이 그대로 있음', !!$('#hm') && !$('[role="dialog"][aria-label="지급 문서"]'), '창이 닫히지 않았습니다');

  // ---------- 7. 정책 동향: 화면이 실제로 그려지고(2026-12-18 v1.194.0 대시보드 먹통 사고), 관점·보기를 바꿔도 깨지지 않는가 ----------
  journey = '7. 정책 동향';
  await nav('policy');
  const polBoard = await until(() => $('#pol-brief .pol-board'), 15000);
  check('정책 동향을 열면 제목과 오늘의 동향 대시보드가 그려짐', text($('#main h1')) === '정책 동향' && !!polBoard, `제목 "${text($('#main h1'))}" / ${text(main()).slice(0, 80)}`);
  check('정책 동향 대시보드에 지표 카드가 보임', $$('#pol-brief .pol-kpi, #pol-brief .pol-lead2, #pol-brief .pol-qk').length > 0, text($('#pol-brief')).slice(0, 120));
  check('정책 동향에 깨진 값·불러오기 실패 문구가 없음', !BAD.test(text(main())) && !/불러오지 못했습니다|불러오는 중입니다/.test(text(main())), (text(main()).match(BAD) || [])[0] || text(main()).slice(0, 100));
  const polRoles = $$('.pol-role [data-act="polRole"]').map(b => b.dataset.v);
  check('관점 선택에 시설·현장, 정책·기획, 공공·경영이 있음', polRoles.join(',') === 'field,plan,public-management', polRoles.join(','));
  const selMode = () => ($('.pol-modes [aria-selected="true"]') || {dataset: {}}).dataset.v;
  const urlBefore = location.href;
  const TABS = {field: '금일 확인,시설·지원,지원·자료,분석 모음,현장 보고', plan: '정책 흐름,지역·인구,법령·자료,분석 모음,기획 보고', 'public-management': '경영 비교,규정·근거,분석 모음,경영 보고'};
  const pickRole = r => click($(`.pol-role [data-act="polRole"][data-v="${r}"]`));
  const goMode = async m => { click($(`.pol-modes [data-act="polMode"][data-v="${m}"]`)); await wait(450); };
  const legends = [...root.querySelectorAll('.pol-role > .muted, .pol-modebar > div > .muted')].map(text);
  check('머리줄의 이름은 짧게 \'관점\'과 \'보기\'임', legends.join(',') === '관점,보기' && !/자료 보기·활용|관점 선택/.test(text($('.pol-bar')) + text($('.pol-modebar'))), legends.join(','));
  // 0) 시설·현장 첫 화면: 한 문장 → 챙길 목록, 접힌 주제 줄
  check('시설·현장 첫 화면이 한 문장으로 시작하고 챙길 목록이 보임', text($('#pol-brief .pol-ff-h')).length > 8 && $$('#pol-brief .pol-ff-todo .pol-li').length > 0, text($('#pol-brief .pol-ff-h')));
  check('분야·직접 입력 펼치기', $('#polPickBtn') && $('#polPickBtn').getAttribute('aria-expanded') === 'false' && $('#polPickBody').hidden && click($('#polPickBtn')) && $('#polPickBtn').getAttribute('aria-expanded') === 'true' && $$('.pol-pick [data-act="polTopic"]').length >= 18, '');
  click($('.pol-pick [data-act="polTopic"][data-v="young"]')); await wait(500);
  check('주제를 고르면 바뀌고 다시 접힘', !!$('.pol-pick [aria-pressed="true"][data-v="young"]') && $('#polPickBody').hidden && !BAD.test(text($('.pol-sec'))), text($('.pol-pick')));
  click($('.pol-pick [data-act="polTopic"][data-v="youth"]')); await wait(500);
  check('접힌 상태에서 청소년으로 바로 전환', !!$('.pol-pick [data-v="youth"][aria-pressed="true"]') && $('#polPickBody').hidden, '');
  // 누르는 중에 화면을 다시 그리라는 요청이 와도 누른 버튼은 그대로 있고, 손을 떼면 밀린 것을 그린다(자료를 받는 중 클릭이 사라지던 결함)
  const pressed = $('.pol-pick [data-act="polTopic"][data-v="young"]'), ptr = n => pressed.dispatchEvent(new PointerEvent(n, {bubbles: true, composed: true, button: 0}));
  ptr('pointerdown'); click($('#polPickBtn')); await wait(100);
  const held = pressed.isConnected && $('#polPickBody').hidden;
  ptr('pointerup'); await wait(300);
  check('누르는 중에는 버튼을 바꾸지 않고 떼면 다시 그림', held && !pressed.isConnected && !$('#polPickBody').hidden, '');
  click($('#polPickBtn')); await wait(150);
  // 1) 보기 탭의 이름·구성이 관점마다 다르다
  for (const role of polRoles) {
    pickRole(role); await wait(500);
    const names = $$('.pol-modes [role="tab"]').map(b => text(b).replace(/\d+$/, '')).join(',');
    check(`${role} 관점의 보기 탭: ${TABS[role]}`, names === TABS[role], names);
  }
  // 2) 관점을 눌러도 보던 보기가 그대로이다(그 관점에 없는 보기만 오늘의 동향으로)
  for (const mode of ['brief', 'local', 'library', 'insight', 'report']) {
    pickRole('field'); await wait(300); await goMode(mode);
    for (const role of polRoles) {
      pickRole(role); await wait(500);
      const has = $$('.pol-modes [data-act="polMode"]').some(b => b.dataset.v === mode), want = has ? mode : 'brief', sec = $('.pol-sec');
      check(`${mode} 보기에서 ${role} 관점을 눌러도 ${has ? '보던 보기가 그대로임' : '없는 보기만 오늘의 동향으로 감'}`, selMode() === want && text($('#main h1')) === '정책 동향' && location.href === urlBefore, `보기 ${selMode()} 기대 ${want}`);
      check(`${role} 관점의 ${want} 보기가 비어 있지 않고 깨지지 않음`, sec && text(sec).length > 40 && !BAD.test(text(sec)), `${want}: ${text(sec).slice(0, 100)}`);
    }
  }
  // 3) 같은 보기도 관점마다 내용이 다르다
  const seen = {};
  for (const mode of ['library', 'report']) { seen[mode] = {}; for (const role of polRoles) { pickRole(role); await wait(400); await goMode(mode); seen[mode][role] = text($('.pol-sec')); } check(`${mode} 보기의 내용이 세 관점에서 모두 다름`, new Set(Object.values(seen[mode])).size === 3, Object.values(seen[mode]).map(s => s.length).join('/')); }
  const libFirst = {};
  for (const role of polRoles) { pickRole(role); await wait(400); await goMode('library'); libFirst[role] = {cats: $$('.pol-catbar [role="tab"]').map(b => text(b).replace(/\d+$/, '')).join('>'), tab: ($('.pol-subbar .chip.on') || {dataset: {}}).dataset.v, hint: text($('.pol-modehint'))}; }
  check('자료 찾기: 시설·현장은 지원 묶음(청소년: 지원·시설·인증)이 먼저, 정책·기획과 공공·경영은 법령·입법예고·조례가 먼저', /^전체 최신>지원·시설·인증/.test(libFirst.field.cats) && /^전체 최신>법령·입법예고·조례/.test(libFirst.plan.cats) && /^전체 최신>법령·입법예고·조례/.test(libFirst['public-management'].cats), JSON.stringify(libFirst));
  check('자료 찾기: 관점을 바꾸면 처음 열리는 종류가 다름(지원 서비스 / 입법예고 / 법령)', libFirst.field.tab === 'benefit' && libFirst.plan.tab === 'notice' && libFirst['public-management'].tab === 'law', JSON.stringify(Object.fromEntries(Object.entries(libFirst).map(([k, v]) => [k, v.tab]))));
  check('보기 줄의 설명이 관점마다 다르고 자료 찾기 설명이 그 관점에 맞음', new Set(polRoles.map(r => libFirst[r].hint)).size === 3 && /지원 서비스/.test(libFirst.field.hint) && /입법예고/.test(libFirst.plan.hint) && /법령·조례/.test(libFirst['public-management'].hint), JSON.stringify(polRoles.map(r => libFirst[r].hint)));
  for (const role of polRoles) { pickRole(role); await wait(400); await goMode('report'); const nm = role === 'field' ? '시설·현장' : role === 'plan' ? '정책·기획' : '공공·경영'; check(`보고서 초안 제목에 ${nm} 관점이 적힘`, new RegExp('· ' + nm + ' 관점\\]').test(($('#polDraft') || {}).textContent || ''), ($('#polDraft') || {}).textContent); }
  pickRole('field'); await wait(300); await goMode('local'); const subF = ($('.pol-subtabs .on') || {dataset: {}}).dataset.v; pickRole('plan'); await wait(500); const subP = ($('.pol-subtabs .on') || {dataset: {}}).dataset.v;
  check('지역 보기: 시설·현장은 시설·지원 칸, 정책·기획은 인구 칸이 먼저 열림', subF === 'found' && subP === 'pop', subF + '/' + subP);
  // 3-1) 지표 카드와 해석 문장의 [보기]는 눌러서 실제로 다른 보기로 간다(2026-12-22: 없어진 '추이' 보기를 가리켜 눌러도 반응이 없던 단추)
  const goBtns = async (mode, sel) => { pickRole('plan'); await wait(300); await goMode(mode); return $$(sel).length; };
  for (const [mode, sel, what] of [['brief', '#pol-brief > .pol-kpis [data-act="polNarrGo"]', '지표 카드'], ['report', '#pol-report .pol-narr [data-act="polNarrGo"]', '해석 문장 [보기]']]) {
    const n = await goBtns(mode, sel), dead = [];
    for (let i = 0; i < n; i++) { await goBtns(mode, sel); const b = $$(sel)[i], v = b && b.dataset.v; click(b); await wait(300); if (selMode() === mode) dead.push(v); }
    check(`${what}를 누르면 모두 해당 보기로 감`, n >= 3 && !dead.length, `${n}개 중 반응 없음: ${dead.join(', ')}`);
  }
  // 3-1-1) '계류 중' 카드는 계류 중인 법률안만 연다(전체 목록을 열어 카드의 건수와 달랐다)
  await goBtns('brief', '.pol-kpis'); click($('#pol-brief .pol-kpis [data-v$="|계류 중"]')); await wait(300);
  check('계류 카드를 누르면 계류 중으로 거른 목록이 열림', selMode() === 'library' && /계류 중/.test(text($('[data-act="polStClear"]'))) && $$('#polListBody .pol-li').length > 0, text($('.pol-filter')));
  // 3-2) 달 막대를 누른 뒤 처리 결과를 누르면 앞 조건이 남지 않고 누른 것만 걸린다
  await goBtns('brief', '.pol-kpis'); click($('#pol-brief [data-act="polMon"]')); await wait(300);
  await goBtns('brief', '.pol-kpis'); click($$('#pol-brief .pol-donut [data-act="polSt"]').pop()); await wait(300);
  check('처리 결과를 누르면 앞서 누른 달 조건은 풀리고 목록이 비지 않음', !$('[data-act="polMonClear"]') && !!$('[data-act="polStClear"]') && $$('#polListBody .pol-li').length > 0, text($('.pol-filter')));
  click($('[data-act="polStClear"]')); await wait(200);
  // 3-3) 새 자료 셋(부처 입법예고·부천시의회·공모사업)이 자료 탭에 있고, 열면 목록이 보인다. 기획 보고 초안에 법적 근거 절이 있다
  pickRole('plan'); await wait(300); await goMode('library');
  for (const [cat, tab, nm] of [['notice', 'mnotice', '부처 입법예고'], ['notice', 'council', '부천시의회'], ['benefit', 'grant', '공모사업']]) {
    const c = $(`.pol-catbar [data-act="polTab"][data-v="${cat}"]`) || $$('.pol-catbar [data-act="polTab"]').find(b => /지원/.test(text(b)) === (cat === 'benefit') && !/전체/.test(text(b)));
    click(c); await wait(300); const b = $(`.pol-subbar [data-act="polTab"][data-v="${tab}"]`); click(b); await wait(300);
    check(`${nm} 탭을 열면 목록이 보임`, !!b && $$('#polListBody .pol-li').length > 0 && !BAD.test(text($('#polListBody'))), text($('#polListBody')).slice(0, 120));
  }
  { const seg = () => $$('.pol-gp [data-act="polGrant"]'), n = b => Number(text(b).replace(/\D/g, '')), rows = () => $$('#polListBody .pol-li').length, on = () => seg().find(b => b.getAttribute('aria-pressed') === 'true'), all = () => seg().find(b => b.dataset.v === 'all'), a = [on().dataset.v, rows(), n(on())], other = seg().find(b => b.dataset.v !== 'all' && b !== on()), topic = text($('.pol-chip.on')); click(other); await wait(250); const o = [on().dataset.v === other.dataset.v, rows(), n(on()), text($('.pol-chip.on')) === topic]; click(all()); await wait(250); check('공모사업은 고른 주제부터 보이고, 위 주제를 바꾸지 않고 다른 대상·분야와 [전체]로 봄', a[1] === a[2] && o[0] && o[1] === o[2] && o[3] && on().dataset.v === 'all' && rows() === Math.min(20, n(on())) && rows() > a[1], JSON.stringify([a, o]) + '/' + rows()); const it = $('#polListBody .pol-it .pol-row'); click(it); await wait(200); check('공모 줄을 누르면 그 자리에서 기한·지원 대상·출처가 펼쳐짐', /기한[\s\S]*지원 대상[\s\S]*출처/.test(text($('#polListBody .pol-it.open .pol-fdet'))), text($('#polListBody .pol-it.open')).slice(0, 80)); }
  await goMode('report'); check('기획 보고 초안이 법적 근거·제도 절로 시작함', /^\[[^\n]*\n□ 법적 근거·제도\n  ○ /.test(($('#polDraft') || {}).textContent || ''), (($('#polDraft') || {}).textContent || '').slice(0, 160));
  // 분석 모음: 여섯 칸이 비지 않고, 담기가 문장을 메모로 넣는다
  await goMode('insight');
  for (const v of ['stage', 'due', 'cmp', 'use', 'past', 'flow']) { click($(`#pol-insight [data-act="polAnTab"][data-v="${v}"]`)); await wait(250); const s = $('#pol-insight .pol-an'); check(`분석 모음의 ${v} 칸이 비지 않고 깨지지 않음`, s && text(s).length > 60 && !BAD.test(text(s)) && s.scrollWidth <= s.clientWidth + 1, text(s).slice(0, 100)); }
  { const at = $$('#pol-insight .pol-an-say + .acts .pol-pin').map(b => { const r = b.getBoundingClientRect(), c = b.closest('.card2').getBoundingClientRect(); return {xy: Math.round(r.x) + ',' + Math.round(r.y), in: r.top >= c.top && r.bottom <= c.bottom}; }); check('분석 카드마다 [담기]가 제 카드 안에 있고 서로 겹치지 않음', at.length > 1 && new Set(at.map(x => x.xy)).size === at.length && at.every(x => x.in), JSON.stringify(at)); }
  click($('#pol-insight [data-act="polAnTab"][data-v="cmp"]')); await wait(250); check('주제 비교가 정해 둔 18개 주제를 모두 견줌', $$('#pol-insight [data-act="polCmpPick"]').length === 18 && /18개 주제 가운데/.test(text($('#pol-insight .pol-an-say'))), text($('#pol-insight .pol-an-say')));
  click($('#pol-insight [data-act="polAnTab"][data-v="flow"]')); await wait(250);
  { const say = text($('#pol-insight .pol-an-say')); click($('#pol-insight .pol-an [data-act="polPin"]')); await wait(200); await goMode('report'); check('분석의 [담기]가 그 문장을 메모로 넣어 초안에 들어감', say.length > 20 && (($('#polDraft') || {}).textContent || '').includes(say), say); await goMode('insight'); click($('#pol-insight .pol-an [data-act="polPin"].on')); await wait(150); check('다시 누르면 근거에서 빠짐', !$('#pol-insight .pol-an [data-act="polPin"].on'), ''); await goMode('report'); }
  // 4) 공공·경영
  await goMode('brief'); pickRole('field'); await wait(300);
  check('시설·현장·정책·기획에는 주제 고르는 줄이 있고, 공공·경영에는 없음', !!$('.pol-pick'), '');
  pickRole('public-management');
  const pm = await until(() => { const s = $('#pol-brief'); return s && $('#pol-brief .pol-pm h3') ? s : null; }, 6000);
  check('공공·경영에는 주제 고르는 줄과 주제 비교 단추가 없음', !$('.pol-pick') && !$('[data-act="polCompareOpen"]'), '');
  check('공공·경영 첫 문장이 정원·비교 기관 수·순위를 말함', pm && /정원 \d+명, 여성·청소년 기관 \d+곳 중 (공동 )?\d+위/.test(text($('#pol-brief .pol-pm h3'))) && !BAD.test(pm.textContent), text($('#pol-brief .pol-pm h3')));
  { const vis = $$('#pol-brief svg.pol-pm-plot').filter(x => x.getBoundingClientRect().width > 0), pl = vis[0]; check('기관별 정원 분포 그림이 한 장 보이고 우리 재단 점이 하나 있음', vis.length === 1 && pl.querySelectorAll('circle').length >= 3 && pl.querySelectorAll('circle.me').length === 1 && /중앙값/.test(pl.getAttribute('aria-label')), String(vis.length)); }
  check('무기계약직 비중·비슷한 기관 막대에 우리 재단이 한 줄씩 표시됨', $$('#pol-brief .pol-pm-bars').length === 2 && $$('#pol-brief .pol-pm-bars').every(u => u.querySelectorAll('li.me').length === 1), '');
  const pmFold = id => $(`#pol-brief summary[data-act="polPmFold"][data-v="${id}"]`);
  click(pmFold('read')); await wait(200); check('접힌 이렇게 읽습니다를 펼치면 해석 문장이 보임', /이렇게 읽습니다/.test(text(pmFold('read'))) && $$('#pol-brief .pol-pm-fold[open] .pol-narr li').length >= 2, '');
  click(pmFold('table')); await wait(200); check('접힌 표를 펼치면 인원현황·재무관리목표 표가 보임', $$('#pol-brief .pol-pm-fold[open] table.pol-tbl').length === 2 && $$('#pol-brief table.pol-tbl tbody tr').length >= 5, '');
  check('공공·경영 표의 첫 줄이 우리 재단이고 원문(클린아이·ALIO) 링크가 있음', pm && /우리 재단\s*부천시여성청소년재단/.test(text($('#pol-brief table.pol-tbl tbody tr'))) && !!$('#pol-brief a[href*="cleaneye.go.kr"]') && !!$('#pol-brief a[href*="alio.go.kr"]'), text($('#pol-brief table.pol-tbl tbody tr')));
  click($('#pol-brief [data-act="polPmScope"][data-v="top"]')); await wait(400);
  check('정원 큰 50곳으로 바꾸면 정원 큰 순으로 정렬되어 보이고 화면은 그대로임', selMode() === 'brief' && (() => { const t0 = $$('#pol-brief .pol-pm-fold[open] table.pol-tbl')[0]; if (!t0) return false; const v = [...t0.querySelectorAll('tbody tr td:last-child')].map(x => Number(text(x).replace(/,/g, ''))); return v.length >= 3 && v.every((x, i) => i === 0 || v[i - 1] >= x); })(), text($('#pol-brief table.pol-tbl')));
  click($('#pol-brief [data-act="polPmScope"][data-v="peer"]')); await wait(200);
  await goMode('report'); check('공공·경영 보고서 초안 첫 절이 경영 비교(공시)이고 우리 재단 정원 문장이 들어 있음', /□ 경영 비교\(공시\)\s*\n\s*○ 정원은/.test(($('#polDraft') || {}).textContent || ''), (($('#polDraft') || {}).textContent || '').slice(0, 200));
  check('공공·경영 초안에는 부천시 인구·지원 서비스 문장이 들어가지 않음', !/부천시 .*인구는|지원 서비스가/.test(($('#polDraft') || {}).textContent || ''), (($('#polDraft') || {}).textContent || '').slice(0, 300));
  click($('.pol-role [data-act="polRole"][data-v="field"]')); await wait(300);
  await nav('home');

  journey = '그룹웨어와 비서 사이 이동';
  const launcher = document.getElementById('bwyfgw-wc-fab');
  const shortcuts = document.getElementById('bwyfgw-quick');
  window.BWYFGW_WC.close(); await wait(250);
  const originalInput = document.createElement('textarea');
  document.body.append(originalInput); originalInput.focus();
  document.dispatchEvent(new KeyboardEvent('keydown', {altKey: true, code: 'Backquote'}));
  await wait(200);
  window.BWYFGW_WC.close(); await wait(250);
  check('그룹웨어 입력 칸으로 복귀', document.activeElement === originalInput);
  originalInput.remove(); launcher.focus();
  launcher.dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowDown'}));
  check('빠른 이동 여섯 개와 첫 단추 초점', !shortcuts.hidden && shortcuts.querySelectorAll('[data-flow-view]').length === 6 && document.activeElement === shortcuts.querySelector('button'));
  shortcuts.querySelector('button').click(); await wait(250);
  check('할 일로 바로 이동', shortcuts.hidden && window.BWYFGW_WC.state().view === 'today');
  window.BWYFGW_WC.close(); await wait(250); launcher.click(); await wait(250);
  check('다시 열 때 할 일 유지', window.BWYFGW_WC.state().open && window.BWYFGW_WC.state().view === 'today');
  await nav('home');

  await nav('home');

  journey = '원본 글에서 할 일로';
  window.BWYFGW_WC.open(); await wait(400);
  click($('#overlay [data-act="govAck"]')); await wait(100);
  window.BWYFGW_WC.close(); await wait(250);
  const source = document.createElement('p');
  source.textContent = '선택해서 만드는 할 일 예시';
  document.body.append(source);
  getSelection().selectAllChildren(source);
  launcher.focus();
  launcher.dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowDown'}));
  const pickTodo = [...shortcuts.querySelectorAll('button')].find(b => b.textContent === '선택문 할 일');
  check('글을 고르면 빠른 메뉴에 선택문 단추', pickTodo, shortcuts.textContent);
  click(pickTodo);
  const titleInput = await until(() => $('#tdeTitle'), 4000);
  check('선택문이 새 할 일 제목으로', titleInput && titleInput.value === source.textContent, titleInput ? titleInput.value : JSON.stringify({ov: $('#overlay').textContent.slice(0, 60), toast: [...root.querySelectorAll('[class*=toast]')].map(e => e.textContent).join('|').slice(0, 80)}));
  click($('[data-act="tdClose"]')); await wait(300);
  getSelection().removeAllRanges(); source.remove();

  window.BWYFGW_WC.close(); await wait(250);
  launcher.focus();
  launcher.dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowDown'}));
  click([...shortcuts.querySelectorAll('button')].find(b => b.textContent === '메뉴 편집'));
  await wait(100);
  click([...shortcuts.querySelectorAll('button')].find(b => b.textContent.endsWith('예산 집행')));
  click([...shortcuts.querySelectorAll('button')].find(b => b.textContent === '완료'));
  await wait(100);
  check('고른 메뉴가 맨 앞에', shortcuts.querySelector('[data-flow-view]')?.textContent === '예산 집행', shortcuts.textContent);
  click([...shortcuts.querySelectorAll('button')].find(b => b.textContent === '메뉴 편집'));
  click([...shortcuts.querySelectorAll('button')].find(b => b.textContent === '초기화'));
  shortcuts.hidden = true;

  journey = '할 일 완료 단추';
  window.BWYFGW_WC.open(); await wait(300);
  await nav('today'); click($('[data-act="todoSrc"][data-v="all"]'));
  const gwRows = () => $$('#qlist .row.lean:not(.ref)');
  await until(() => gwRows().length >= 2 && $$('#qlist .td-row [data-act="tdToggle"]').length >= 1, 8000);
  const gwDone = gwRows().map(r => r.querySelector('[data-act="markDone"]')), myDone = $$('#qlist .td-row .done-btn');
  check('그룹웨어 줄마다 글자 있는 완료 단추', gwDone.length && gwDone.every(b => b && text(b) === '완료' && b.offsetWidth >= 60), gwDone.map(b => text(b)).join('|'));
  const look = b => { const c = getComputedStyle(b); return [c.backgroundColor, c.color, c.height, c.borderRadius, c.fontSize].join(' '); };
  const goBtn = b => b.closest('.row').querySelector('[data-act="actGo"]'), ownDone = gwDone.filter(b => !goBtn(b)), docDone = gwDone.filter(goBtn);
  check('메일·개인 완료 단추가 같은 모양', new Set([...ownDone, ...myDone].map(look)).size === 1, [...new Set([...ownDone, ...myDone].map(look))].join(' / '));
  check('결재 문서 줄은 [결재하기]가 주 단추이고 완료는 테두리', docDone.length && docDone.every(b => b.classList.contains('line') && getComputedStyle(b).backgroundColor !== getComputedStyle(goBtn(b)).backgroundColor) && $$('#qlist [data-act="actGo"]').some(b => text(b) === '결재하기'), docDone.map(b => text(goBtn(b))).join('|'));
  const rights = [...gwDone, ...myDone].map(b => b.getBoundingClientRect().right);
  check('완료 단추가 줄 맨 끝 같은 자리', Math.max(...rights) - Math.min(...rights) <= 2, [...new Set(rights)].join(', '));
  const docLink = $$('#qlist .td-ql-b').find(b => b.dataset.dt === '9001');
  docLink?.scrollIntoView({block: 'center'}); await wait(200);
  docLink?.dispatchEvent(new PointerEvent('pointerover', {bubbles: true, composed: true, pointerType: 'mouse'}));
  const tip = await until(() => { const p = $('#docTip:popover-open'); return p && text(p).includes('2026년 청소년 동아리 연합 발표회 운영계획') ? p : null; }, 5000);
  const tipBox = tip && tip.getBoundingClientRect();
  check('문서 링크에 커서를 대면 잘린 이름이 전체로 보임', tip && text(tip).includes('청소년사업팀-101'), docLink ? text($('#docTip')) : '연결 문서 단추 없음');
  check('말풍선이 화면 안에 있고 글이 잘리지 않음', tip && tipBox.left >= 0 && tipBox.right <= innerWidth && tipBox.bottom <= innerHeight && tip.scrollWidth <= tip.clientWidth + 1, tipBox && JSON.stringify(tipBox));
  main().dispatchEvent(new PointerEvent('pointerover', {bubbles: true, composed: true, pointerType: 'mouse'}));
  check('커서를 떼면 말풍선이 닫힘', await until(() => !$('#docTip:popover-open'), 1500));
  const goneKey = gwDone[0].dataset.k, still = () => gwRows().some(r => r.dataset.k === goneKey);
  gwDone[0].click(); gwDone[0].click();
  check('그룹웨어 완료를 누르면 목록에서 빠짐', await until(() => !still(), 3000), goneKey);
  click(await until(() => $('[data-act="toastUndo"]'), 3000));
  check('되돌리면 다시 보임', await until(still, 3000), goneKey);
  window.BWYFGW_WC.close(); await wait(250);

  journey = 'D-day 카드';
  const listed = (await window.BWYFGW.todoList()).todos.find(x => x.contents && x.contents.includes('⟦gwb:'));
  const board = document.createElement('ul');
  board.className = 'dDayList';
  board.innerHTML = '<li><div class="ddayBox type-kiss"><dl><dt><span class="dday">D+1</span></dt><dd>날짜</dd><dd></dd></dl></div></li>';
  board.querySelector('dt').append(listed.todoName);
  board.querySelector('dd:last-child').textContent = listed.contents;
  document.body.append(board);
  const openButton = await until(() => [...board.querySelectorAll('button')].find(b => b.textContent === '할 일 열기'), 3000);
  check('카드에 할 일 열기 단추, 내부 코드는 숨김', openButton && !board.textContent.includes('⟦gwb:'), board.textContent);
  click(openButton);
  const opened = await until(() => $('#tdeTitle'), 5000);
  check('같은 할 일의 상세가 열림', opened && listed.todoName.includes(opened.value), opened && opened.value);
  click($('[data-act="tdClose"]')); await wait(300);
  window.BWYFGW_WC.close(); await wait(250);
  const memoCell = board.querySelector('dd:last-child'), docUrl = id => location.origin + '/#/popup?MicroModuleCode=ea&diKeyCode=' + id + '&callComp=UCAP001';
  memoCell.textContent = '확인할 것\n계획서: 예시부서-101 (2026-12-01) ' + docUrl(101) + '\n결과보고: 예시부서-102 ' + docUrl(102);
  const more = await until(() => [...board.querySelectorAll('button')].find(b => b.textContent === '문서 2건'), 3000);
  check('메모의 긴 주소는 단추로 모이고 글은 남음', more && !memoCell.textContent.includes('http') && memoCell.textContent.includes('확인할 것'), memoCell.textContent);
  check('카드 글이 바뀌어도 단추 줄은 하나, 메모 칸 밖', board.querySelectorAll('[data-bwyfgw-bar]').length === 1 && !memoCell.childElementCount, board.innerHTML.length);
  more?.click();
  const sheet = await until(() => board.querySelector('[popover]:popover-open'), 1500);
  const a = more?.getBoundingClientRect(), s = sheet?.getBoundingClientRect();
  check('문서 목록이 단추 바로 옆에 뜨고 화면 안에 있음', sheet && sheet.querySelectorAll('button').length === 2 && (Math.abs(s.top - a.bottom) < 12 || Math.abs(a.top - s.bottom) < 12) && s.left >= 0 && s.right <= innerWidth, s && JSON.stringify(s));
  check('목록에서 문서 종류와 번호를 구분함', sheet && sheet.textContent.includes('계획서 예시부서-101') && sheet.textContent.includes('결과보고 예시부서-102'), sheet && sheet.textContent);
  sheet?.hidePopover();
  board.remove();
  await nav('home');


  // ---------- 반복 작업 기록기: 가져오기 → 화면 열고 기록 → 실행 → 못 찾은 단계 건너뛰기 ----------
  // 기록은 사람이 직접 누른 것만 받으므로 이 검사(스크립트 클릭)는 시작과 끝내기까지만 본다.
  journey = '반복 작업 기록기';
  window.BWYFGW_WC.open(); await wait(400); // 앞 여정(그룹웨어 첫 화면의 카드)이 비서를 닫아 둔다
  const recOpen = async () => { click($('header [data-act="menuNew"]')); await wait(200); click($('#overlay [data-act="openRec"]')); return until(() => $('.rec-home'), 3000); };
  check('처리 창이 없어도 기록할 화면을 고를 수 있음', await recOpen() && $$('.rec-screens button:not(:disabled)').length >= 4, text($('.rec-home')));
  click($$('.rec-screens button').find(b => text(b) === '결재작성'));
  check('화면을 열면 바로 기록이 시작됨', await until(() => $('#pane #recbar') && $('#frame iframe'), 10000), text($('#pane')));
  click($('[data-act="recStop"]')); await wait(200);
  check('기록한 것이 없으면 저장을 묻지 않음', !$('#recbar') && !$('.rec-edit'));
  click($('#pane [data-act="openRec"]'));
  check('처리 창에서도 기록기가 열림', await until(() => $('.rec-home [data-act="recStart"]'), 3000));
  click($('[data-act="recImport"]')); await wait(200);
  const at = (label, value) => ({type: 'click', frame: [], label, selectors: [{by: 'text', value, tag: 'span', nth: 0}]});
  $('#recText').value = JSON.stringify({name: '연습 작업', screen: {title: '결재작성'}, steps: [at('안내', '그룹웨어 화면'), {...at('없는 단추', '없는 단추'), timeoutMs: 500}]});
  click($('[data-act="recImportText"]'));
  check('가져온 작업의 단계를 보여 줌', await until(() => $$('.rec-edit .rec-steps li').length === 2, 3000), text($('.rec-import')));
  click($('.rec-edit [data-act="recPrep"]')); await wait(200);
  check('같은 화면인지 알려 줌', /이름이 같은 화면이 열려 있습니다/.test(text($('.rec-prep'))), text($('.rec-prep')));
  click($('.rec-prep [data-mode="auto"]'));
  const lost = await until(() => /찾지 못했습니다/.test(text($('#recplay'))) && text($('#recplay')), 8000);
  check('못 찾으면 단추 이름으로 알리고 멈춤', lost && /‘없는 단추’/.test(lost) && !/[{}]/.test(lost), lost || text($('#recplay')));
  click($('#recplay [data-v="skip"]'));
  check('건너뛰고 마칠 수 있음', await until(() => /2단계를 마쳤습니다\(1단계 건너뜀\)/.test(text($('#recplay'))), 4000), text($('#recplay')));
  click($('#recplay [data-v="close"]')); await wait(200);
  click($('#pane [data-act="openRec"]')); await until(() => $('.rec-list [data-act="recEdit"]'), 3000);
  click($('.rec-list [data-act="recEdit"]')); await wait(200); click($('.rec-edit [data-act="recDel"]'));
  click(await until(() => $('#cfOk'), 3000));
  check('삭제하면 목록에서 빠짐', await until(() => $('.rec-home') && !$('.rec-list'), 3000), text($('.rec-home')));
  // 값이 있는 작업: 실행일 기준 날짜, 없으면 건너뛰는 단계, 엑셀에서 붙여 넣은 여러 건
  const pd = $('#frame iframe').contentDocument;
  pd.body.insertAdjacentHTML('beforeend', '<table><tr><th>적요</th><td><input id="ja"></td><th>일자</th><td><input id="jb"></td></tr></table>');
  const fld = (value, name, more = {}) => ({type: 'type', frame: [], value, selectors: [{by: 'label', value: name, tag: 'input', nth: 0, v: 2}], ...more});
  click($('[data-act="recImport"]')); await wait(200);
  $('#recText').value = JSON.stringify({name: '여러 건 연습', screen: {title: '결재작성'}, steps: [{...at('안내창 닫기', '없는 안내창'), opt: true}, fld('{{적요}}', '적요'), fld('2020-01-02', '일자', {day: 'today', like: '2020-01-02'})]});
  click($('[data-act="recImportText"]')); await until(() => $('.rec-edit .rec-day'), 3000);
  check('날짜 칸에서 실행하는 날을 고를 수 있음', $('.rec-edit .rec-day') && $('.rec-edit .rec-day').value === 'today' && /없으면 건너뛰기/.test(text($('.rec-edit'))), text($('.rec-edit')));
  click($('.rec-edit [data-act="recPrep"]')); await wait(200);
  $('.rec-many').open = true; $('#recRows').value = '적요\n가\t나'; click($('.rec-prep [data-mode="auto"]')); await wait(100);
  check('붙여 넣은 칸 수가 다르면 줄 번호로 알림', /1번째 줄의 칸이 2개/.test(text($('#recErr'))), text($('#recErr')));
  $('#recRows').value = '적요\n첫째 건\n둘째 건'; click($('.rec-prep [data-mode="auto"]'));
  const one = await until(() => /1\/2번째 건: 3단계를 마쳤습니다/.test(text($('#recplay'))), 12000);
  check('첫 건을 넣고, 안내창이 없어도 멈추지 않음', one && pd.getElementById('ja').value === '첫째 건', text($('#recplay')));
  check('기록한 날이 아니라 실행하는 날이 들어감', pd.getElementById('jb').value === new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10), pd.getElementById('jb').value);
  click($('#recplay [data-v="next"]'));
  check('다음 건의 값이 채워져 있음', await until(() => $('.rec-prep [data-var]') && $('.rec-prep [data-var]').value === '둘째 건', 4000), text($('.rec-prep')));
  pd.querySelector('table').remove(); // 넣은 값이 남아 있으면 처리 창을 닫을 때 묻는다
  click($('.rec-prep [data-act="openRec"]')); await wait(200);
  click($('.rec-list [data-act="recEdit"]')); await wait(200); click($('.rec-edit [data-act="recDel"]')); click(await until(() => $('#cfOk'), 3000)); await wait(300);
  await closeAll(); await nav('home');

  // ---------- 9. 지출 내역 입력: 증빙이 많은 달에 [더 보기]로 골라도 적던 값이 남고, 지출 준비까지만 간다 ----------
  journey = '9. 지출 내역 입력';
  {
  window.__gwDemoExtraCards = 30;
  await nav('budget');
  click(await until(() => $('[data-act="bMode"][data-v="card"]')));
  await until(() => $('[data-act="expAudit"]'), 5000);
  const expDlg = () => $('[role="dialog"][aria-label="지출 내역 확인"]'), fld = k => $(`#expForm [data-f="${k}"]`);
  const cardBox = () => $('[data-exp-pick="card"]'), chips = () => $$('[data-exp-pick="card"] .chip'), moreBtn = () => $('[data-exp-pick="card"] [data-act="expMore"]');
  const openExp = async () => {
    click($('[data-act="expAudit"]'));
    click(await until(() => $$('[data-act="exaWrite"]').find(b => /예시팀-901/.test(b.dataset.k)), 8000));
    return until(() => expDlg() && $('#expForm') && expDlg(), 4000);
  };
  check('지출 점검에서 지급 건의를 골라 지출 내역 창이 열림', await openExp(), text($('#overlay')).slice(0, 200) || '창이 열리지 않았습니다');
  escKey(); await wait(150);
  check('적은 것이 없으면 Esc로 바로 닫힘', !expDlg());
  await openExp();
  // 이번 달 카드를 이 창에서 다시 읽어 증빙이 많은 상태로 만든다(예산 화면이 먼저 읽어 둔 자료가 있으면 그대로 쓴다).
  if (!cardBox()) { click($('[data-act="expLoadEvidence"][data-kind="card"]')); await until(cardBox, 5000); }
  const total = Number((text(cardBox()?.querySelector('summary')).match(/(\d+)건 중 12건 표시/) || [])[1]);
  check('카드 증빙이 많으면 12건만 보이고 전체 건수를 함께 알림', total > 24 && chips().length === 12 && moreBtn(), `${text(cardBox()?.querySelector('summary'))} / ${chips().length}`);
  type(fld('cards.0.merchant'), '적던 가맹점');
  click(moreBtn()); await wait(100);
  check('[더 보기]를 누르면 다음 12건이 이어서 보임', chips().length === 24, `${chips().length}건`);
  check('[더 보기] 뒤에도 적던 값이 남아 있음', fld('cards.0.merchant')?.value === '적던 가맹점', fld('cards.0.merchant')?.value);
  check('새로 나온 첫 건으로 이동함', !!chips()[12] && root.activeElement === chips()[12], root.activeElement?.outerHTML?.slice(0, 80));
  escKey(); await wait(150);
  check('다시 그린 뒤에도 Esc를 누르면 닫지 않고 물음', expDlg() && $('.ov-discard'), '묻지 않고 닫혔습니다');
  escKey(); await wait(150);
  check('다시 Esc를 누르면 창과 적던 값이 그대로임', !$('.ov-discard') && fld('cards.0.merchant')?.value === '적던 가맹점');
  for (let i = 0; i < 6 && moreBtn(); i++) { click(moreBtn()); await wait(60); }
  check('끝까지 펼치면 전체 건이 보이고 [더 보기]가 없어짐', chips().length === total && !moreBtn(), `${chips().length}/${total}`);
  const lastChip = chips()[chips().length - 1], lastText = text(lastChip);
  click(lastChip); await wait(100);
  const got = fld('cards.1.merchant')?.value, amt = Number(fld('cards.1.amount')?.value);
  check('끝에 있는 증빙을 고르면 그 건이 새 줄에 들어감', got && lastText.includes(got) && lastText.includes(amt.toLocaleString('en-US')) && fld('cards.0.merchant')?.value === '적던 가맹점', `${lastText} → ${got} ${amt}`);
  click($('[data-act="expCheck"]')); await wait(100);
  check('빠진 값이 있으면 다음으로 넘어가지 않고 고칠 점을 알림', /고쳐야 할 내용/.test(text(expDlg())) && !$('[data-act="expGo"]'), text(expDlg()).slice(-200));
  click($('[data-act="expDel"][data-kind="cards"][data-i="0"]')); await wait(60);
  type(fld('planned.0.v'), String(amt));
  click($('[data-act="expCheck"]')); await wait(100);
  check('금액이 맞으면 지출 준비로 갈 수 있음', $('[data-act="expGo"]'), text(expDlg()).slice(-200));
  click($('[data-act="expGo"]')); await wait(150);
  check('지출 준비 창은 올리지 않았음을 알리고 상신·결재 버튼이 없음', /상신·결재는 하지 않습니다/.test(text(expDlg())) && noDanger().length === 0, text(expDlg()).slice(0, 200));
  click($('[data-act="expClose"]')); await wait(150);
  delete window.__gwDemoExtraCards;
  }
  await nav('home');

  journey = '문서·메일에서 할 일로';
  // 시연 문서는 주소가 실제 결재 모양이 아니라, 번호가 있는 읽은 메일로 본다
  await nav('approval');
  click([...$$('#main [role="tab"]')].find(b => text(b).startsWith('메일')));
  click(await until(() => [...$$('#main [data-act="mailFilter"]')].find(b => text(b) === '최근 전체'), 5000));
  await wait(300);
  const seenMail = (await window.BWYFGW.collect({budget: [], mailCount: 30, days: 7})).data.mail.inbox.records.find(m => m.seen);
  click(await until(() => $('#main [data-act="selMail"][data-uid="' + seenMail.uid + '"]'), 5000));
  const flowActs = await until(() => $('#pane .flow-acts'), 6000);
  const flowBtn = t => [...$$('#pane .flow-acts button')].find(b => b.textContent.trim().startsWith(t));
  check('처리 창에 할 일·연결·일정 단추', flowActs && flowBtn('할 일 작성') && flowBtn('기존 할 일 연결') && flowBtn('일정 작성'), text(flowActs));
  const paneTitle = text($('#paneName'));
  click(flowBtn('일정 작성'));
  const evTitle = await until(() => $('#evTitle'), 4000);
  check('일정 창이 메일을 닫지 않고 위에 뜸', evTitle && !$('#pane').hidden && text($('#paneName')) === paneTitle);
  if (evTitle) { evTitle.value += ' 고침'; $('#overlay').firstElementChild.dataset.touched = '1'; }
  document.dispatchEvent(new KeyboardEvent('keydown', {altKey: true, code: 'Backquote', key: '`', bubbles: true}));
  await wait(200);
  check('적던 일정은 단축키로 닫을 때 먼저 물음', window.BWYFGW_WC.state().open && $('#overlay .ov-discard'));
  click($('[data-act="ovDiscardYes"]')); await wait(200);
  click(flowBtn('기존 할 일 연결'));
  const pickRow = await until(() => $('.flow-pick [data-flow-id]'), 5000);
  check('연결할 할 일 목록이 뜸', pickRow, JSON.stringify([text($('#overlay')), text($('.toast')), text(flowActs)]));
  const pickQ = $('#flowPickQ') || document.createElement('input');
  pickQ.value = '없는낱말검색'; pickQ.dispatchEvent(new Event('input', {bubbles: true}));
  check('찾는 말이 없으면 빈 안내', text($('#flowPickL')).includes('찾은 할 일이 없습니다'));
  pickQ.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true, composed: true})); await wait(200);
  check('Esc는 연결 창만 닫고 메일은 그대로', !$('.flow-pick') && !$('#pane').hidden);
  click(flowBtn('할 일 작성'));
  const newTitle = await until(() => $('#tdeTitle'), 4000);
  check('메일 제목과 연결이 새 할 일에 담김', newTitle && newTitle.value && $('#tdeLn .td-lk'), newTitle && newTitle.value);
  click($('[data-act="tdSave"]'));
  const linkedBtn = await until(() => flowBtn('연결된 할 일'), 5000);
  check('저장하면 열어 둔 메일에 연결된 할 일이 바로 보임', linkedBtn, text($('#pane .flow-acts')) + ' | ' + text($('.toast')));
  if ($('#tdEd')) { click($('[data-act="tdClose"]')); await wait(300); }
  click(flowBtn('연결된 할 일'));
  check('연결된 할 일을 누르면 그 할 일이 열림', await until(() => $('#tdeTitle') && $('#tdeTitle').value === newTitle.value, 4000));
  click($('[data-act="tdClose"]')); await wait(300);
  click($('[data-act="closePane"]')); await wait(300);
  await nav('home');

  // 그룹웨어 원본 메일 화면(지어낸 메일): 제목의 기한을 읽고, 목록과 하나로 맞으면 메일을 잇는다
  const boxMail = (await window.BWYFGW.collect({budget: [], mailCount: 30, days: 7})).data.mail.inbox.records[0];
  window.BWYFGW_WC.close(); await wait(250);
  const oldHash = location.hash, mailBox = document.createElement('div');
  history.replaceState(history.state, '', '#/UD/UDA/UDA0000');
  mailBox.id = 'mailContents';
  mailBox.innerHTML = '<div class="mailViewHead"><div class="mailTitle"><div class="txt"></div></div><div class="sender"><span class="addr"></span></div><div class="columDateTime"></div></div>';
  mailBox.querySelector('.txt').textContent = boxMail.subject;
  mailBox.querySelector('.addr').textContent = boxMail.from + ' <' + boxMail.fromEmail + '>';
  mailBox.querySelector('.columDateTime').textContent = String(boxMail.date).slice(0, 16);
  document.body.append(mailBox);
  launcher.focus();
  launcher.dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowDown'}));
  const mailTodo = [...shortcuts.querySelectorAll('button')].find(b => b.textContent === '이 메일로 할 일');
  check('원본 메일을 읽는 중이면 빠른 메뉴에 메일 단추', mailTodo, shortcuts.textContent);
  click(mailTodo);
  const mailTitle = await until(() => $('#tdeTitle'), 4000);
  check('원본 메일 제목과 연결이 새 할 일에 담김', mailTitle && mailTitle.value === boxMail.subject.slice(0, 100) && $('#tdeLn .td-lk'), mailTitle && mailTitle.value);
  click($('[data-act="tdClose"]')); await wait(300);
  mailBox.remove();
  window.BWYFGW_WC.close(); await wait(250);
  history.replaceState(history.state, '', oldHash || location.pathname + location.search);
  window.BWYFGW_WC.open(); await wait(300);
  await nav('home');

  // ---------- 뒤로·앞으로: 모든 메뉴 안의 화면. 누르기 전 → 누른 뒤 → 뒤로 → 앞으로가 화면과 기록 칸에서 모두 맞는가 ----------
  journey = '뒤로·앞으로: 모든 메뉴';
  {
  const spot = () => { const s = history.state && history.state.bwyfgwNav; return s ? JSON.stringify([s.place.v, s.place.x, s.place.o || null]) : ''; };
  const onOf = act => () => { const e = $$(`#main [data-act="${act}"]`).find(x => x.classList.contains('on') || x.getAttribute('aria-pressed') === 'true' || x.getAttribute('aria-selected') === 'true'); return e ? e.dataset.v || text(e) : ''; };
  const offOf = act => () => $$(`#main [data-act="${act}"]`).find(x => !x.disabled && !x.classList.contains('on') && x.getAttribute('aria-pressed') !== 'true' && x.getAttribute('aria-selected') !== 'true');
  const tabTo = v => async () => { click($(`#main .vtabs [data-act="view"][data-v="${v}"]`)); await wait(300); };
  const still = async f => { let a = f(), t = Date.now(); while (Date.now() - t < 450) { await wait(100); const b = f(); if (b !== a) { a = b; t = Date.now(); } } return a; };
  const both = seen => () => spot() + ' · ' + seen();
  const title = sel => () => text($(sel));
  const LIST = [
    ['할 일 출처', 'today', null, onOf('todoSrc'), () => $('#main [data-act="todoSrc"][data-v="gw"]')],
    ['보드 기준', 'today', tabTo('board'), onOf('boardBy'), offOf('boardBy')],
    ['일정 달', 'calendar', null, title('#main .cal-head, #main .cal-top, #main h1 + *'), () => $('#main [data-act="calNext"]')],
    ['자원 예약 날짜', 'calendar', tabTo('resource'), spot, () => $('#main [data-act="resDay"][data-v="1"]')],
    ['자원 고르기', 'calendar', tabTo('resource'), onOf('resSel'), offOf('resSel')],
    ['근태 달', 'attendance', null, spot, () => $('#main .cal-nav [data-act="attMonth"]')],
    ['결재함 탭', 'approval', null, onOf('apTab'), offOf('apTab')],
    ['메일 묶음', 'approval', tabTo('mail'), onOf('mailFilter'), offOf('mailFilter')],
    ['알림 유형', 'approval', tabTo('notifications'), onOf('notificationsType'), offOf('notificationsType')],
    ['게시판', 'approval', tabTo('bbs'), onOf('bbsPick'), offOf('bbsPick')],
    ['문서 찾기 방법', 'approval', tabTo('docs'), onOf('dfMode'), offOf('dfMode')],
    ['기록물철', 'approval', async () => { await tabTo('docs')(); if (onOf('dfMode')() !== 'binder') { click($('#main [data-act="dfMode"][data-v="binder"]')); await until(() => $('#main [data-act="bndPick"]'), 4000); } }, onOf('bndPick'), offOf('bndPick')],
    ['부서', 'approval', tabTo('people'), spot, () => $$('#main [data-act="peopleDept"]').at(-1)],
    ['업무 흐름 칸', 'monitor', null, spot, () => $$('#main [data-act="monPick"][data-v]').find(x => x.dataset.v && x.getAttribute('aria-pressed') !== 'true')],
    ['정책 동향 보기', 'policy', null, () => { const e = $('#main [role="tab"][data-act="polMode"][aria-selected="true"]'); return e ? e.dataset.v : ''; }, () => $('#main [role="tab"][data-act="polMode"][aria-selected="false"]')],
    ['정책 자료 탭', 'policy', async () => { click(await until(() => $('#main [role="tab"][data-act="polMode"][data-v="library"]'), 4000)); await until(() => $('#main [data-act="polTab"]'), 4000); }, spot, () => { const now = JSON.parse(spot())[1]; return $$('#main [data-act="polTab"]').find(x => now && x.dataset.v !== now[3] && x.getAttribute('aria-selected') !== 'true' && x.getAttribute('aria-pressed') !== 'true'); }],
    ['설정 구역', 'settings', async () => { for (let i = 0; i < 12 && !$('.set-rail .set-nl[data-v="set-work"]'); i++) { click($('#main [data-act="setTitle"]') || $('#main h1')); await wait(40); } }, () => { const e = $('.set-rail .set-nl.on'); return e ? e.dataset.v : ''; }, () => $('.set-rail .set-nl[data-v="set-work"]')],
    ['통합검색', 'approval', async () => { await tabTo('search')(); const i = $('#sq'); i.value = '회의'; click($('#main [data-act="doSearch"]')); await until(() => /회의/.test(spot()) && $('#main [data-act="doSearch"]:not([disabled])'), 6000); $('#sq').value = '예산'; }, () => spot() + $$('#main h2').map(text).join('|'), () => $('#main [data-act="doSearch"]')],
    ['메일 상세', 'approval', async () => { await tabTo('mail')(); click(await until(() => $('#main [data-act="mailFilter"][data-v="all"]'), 3000)); }, () => (!$('#pane').hidden ? text($('#paneName')) : '닫힘'), () => $('#main [data-act="selMail"]')],
    ['결재 문서 원본', 'approval', null, () => (!$('#pane').hidden ? 'on' : 'off') + !!$('#pane iframe'), () => $('#main [data-act="selDoc"], #main [data-act="apOpen"]')],
  ];
  for (const [name, view, enter, seen, target] of LIST) {
    await nav('home'); await nav(view); if (enter) await enter();
    const el = await until(target, 5000), see = both(seen), a = await still(see);
    if (!check(name + ': 바꿀 단추가 있음', el, text(main()).slice(0, 120))) continue;
    click(target()); await wait(200); const b = await still(see);
    if (!check(name + ': 누르면 기록이 한 칸 늘어남', a !== b && spot() !== a.split(' · ')[0], a + ' → ' + b)) continue;
    history.back(); await wait(300); const c = await still(see); check(name + ': 뒤로', c === a, c + ' / 기대 ' + a);
    history.forward(); await wait(300); const d = await still(see); check(name + ': 앞으로', d === b, d + ' / 기대 ' + b);
    await closeAll();
  }
  }
  await nav('home');

  // ---------- 마무리: 사용 기록이 이름과 횟수만 남겼는가, 오류가 쌓이지 않았는가 ----------
  journey = '마무리';
  await wait(4500);
  const read = suffix => Object.keys(localStorage).filter(k => k.startsWith('bwyfgw:wc:') && k.endsWith(suffix)).map(k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }).filter(Boolean);
  const usage = read(':usage')[0];
  const day = usage && Object.values(usage.days || {})[0];
  check('사용 기록에 화면·버튼·도구 횟수가 남음', day && day.view && day.view.approval && day.act && day.act.chatSend && day.tool && day.tool.get_schedule, JSON.stringify(day || {}).slice(0, 200));
  const task = Object.values((usage && usage.days) || {}).reduce((o, d) => { for (const [k, n] of Object.entries(d.task || {})) o[k] = (o[k] || 0) + n; return o; }, {});
  const paired = id => task[id] === ['done', 'unsure', 'fail', 'quit'].reduce((a, r) => a + (task[id + ':' + r] || 0), 0);
  check('지출: 바로 닫은 것은 그만둠, 복사할 값까지 준비한 것은 미확인으로 셈', task['expense:quit'] === 1 && task['expense:unsure'] === 1 && !task['expense:done'] && paired('expense'), JSON.stringify(task));
  check('근태: 채우지 못한 것은 실패, 닫은 것은 그만둠으로 세고 완료로 세지 않음', task['attendance:fail'] === 1 && task['attendance:quit'] > 1 && !task['attendance:done'] && paired('attendance'), JSON.stringify(task));
  const usageText = JSON.stringify(usage || {});
  check('사용 기록에 질문이나 제목 글자가 없음', usage && !/[가-힣]/.test(usageText), (usageText.match(/[가-힣]+/) || [])[0]);
  const errs = read(':errors').flat().filter(e => e && Date.now() - e.at < 300000);
  check('검사하는 동안 앱 오류가 기록되지 않음', errs.length === 0, errs.map(e => `${e.where}: ${e.msg}`).slice(0, 3).join(' | '));
  check('끝난 뒤에도 상신·결재·삭제 버튼이 없음', noDanger().length === 0, noDanger().map(text).join(','));
  return {ok: steps.every(s => s.ok), steps};
})()
