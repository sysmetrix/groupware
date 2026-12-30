// KPI 마감 여정(개인 전체판 화면). 둘러보기 주소에 ?kpi=1 을 붙여 돌린다: node scripts/e2e.mjs --script scripts/journey-kpi.browser.js --query "?at=10:00&kpi=1"
// 결과보고 고르기 → 사업 연결 → KPI 주소 만들기 → 돌아와서 저장 확인. KPI 창은 실제로 열지 않고 주소만 받아 본다.
(async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const until = async (fn, ms = 8000) => { const t0 = Date.now(); for (;;) { let v; try { v = fn(); } catch { v = null; } if (v) return v; if (Date.now() - t0 > ms) return null; await wait(100); } };
  const steps = [], check = (name, cond, detail = '') => { steps.push({journey: 'KPI 마감', name, ok: !!cond, detail: cond ? '' : String(detail).slice(0, 240)}); return !!cond; };
  const host = await until(() => document.querySelector('#bwyfgw-workcenter')), root = host && host.shadowRoot;
  if (!check('GW 비서가 열림', root)) return {ok: false, steps};
  const $ = s => root.querySelector(s), $$ = s => [...root.querySelectorAll(s)], text = el => (el ? el.innerText : '').replace(/\s+/g, ' ').trim();
  const row = t => $$('#main .kc-row').find(b => text(b).includes(t)), pane = () => text($('#kcPane'));
  let opened = '';
  window.open = u => { opened = String(u); return null; };

  (await until(() => $('nav a[data-act="view"][data-v="monitor"]')))?.click();
  (await until(() => $('#main [data-act="view"][data-v="kpi"]')))?.click();
  await until(() => $('#main .kc-row'));
  check('두 번 눌러 첫 건의 근거가 보임', /워크숍/.test(pane()) && await until(() => /실적입니다\. 본문: 일시/.test(pane())), pane());
  const list = $('.kc-list')?.getBoundingClientRect(), side = $('#kcPane')?.getBoundingClientRect();
  check('넓은 창에서 목록과 근거가 나란히 보임', innerWidth < 1100 || (list && side && side.left >= list.right && side.top < innerHeight), `${innerWidth}px`);
  check('계획서는 연결할 결과보고에 넣지 않음', !row('자원봉사 교육 운영 계획'));
  row('마을 진로탐험대')?.click();
  check('다른 달 결과보고는 그렇게 알림', await until(() => /월 실적으로 보입니다/.test(pane())), pane());
  const why = () => $$('#kcPane .kc-pick li').map(text);
  check('계획서 번호가 같은 사업만 근거와 함께 먼저 보임', why().length === 1 && /마을 진로탐험대.*KPI 사업에 적힌 계획서와 같습니다 · .*-8701/.test(why()[0]), why().join(' | '));
  row('정책 제안 발표회')?.click();
  check('근거가 없으면 근거가 있는 것처럼 말하지 않음', await until(() => /실적입니다/.test(pane())) && !/계획서/.test(why().join()), why().join(' | '));
  row('만족도 조사 결과')?.click();
  check('실적월을 읽지 못하면 못 읽었다고 알림', await until(() => /찾지 못했습니다/.test(pane())), pane());

  row('워크숍 결과보고')?.click();
  await until(() => $('#kcPane [data-act="kpiLink"]'));
  $('#kcPane [data-act="kpiLink"]')?.click();
  check('연결하면 넣을 실적과 증빙을 보임', await until(() => /넣을 실적 1 건/.test(pane()) && /넣을 증빙 .*-8801/.test(pane())), pane());
  check('저장된 것처럼 말하지 않음', !/저장된 것을 확인/.test(text($('#main'))));
  $('#kcPane [data-act="kpiFill"]')?.click();
  const u = await until(() => opened && new URL(opened));
  check('KPI 주소에 값과 증빙 번호만 넘김', u && u.origin === 'https://bwyf-kpi.vercel.app' && u.searchParams.get('gwvalue') === '1' && /-8801$/.test(u.searchParams.get('gwdoc') || ''), opened);
  await wait(1700); window.dispatchEvent(new Event('focus'));
  check('저장하지 않고 돌아오면 아직이라고 말함', await until(() => /아직 저장되지 않았습니다/.test(text($('#main')))), text($('#main')).slice(0, 200));
  window.BWYFGW_DEMO_KPI_SAVED = {p0: {value: 1, status: '입력', evidenceNumber: (u && u.searchParams.get('gwdoc')) || ''}};
  await until(() => !$('#main [data-act="kpiReload"]')?.disabled); $('#main [data-act="kpiReload"]')?.click();
  check('KPI에서 다시 읽어 저장을 확인함', await until(() => /증빙과 실적이 KPI에 저장된 것을 확인했습니다\. 지금 실적은 1건/.test(text($('#main')))), text($('#main')).slice(0, 300));
  check('끝낸 것은 목록에서 사라짐', !row('워크숍'), text($('.kc-list')).slice(0, 200));
  row('정책 제안 발표회')?.click();
  check('같은 계획서의 결과보고는 전에 연결한 사업을 먼저 보임', await until(() => why().length === 1 && /청소년 정책 워크숍 운영.*전에 같은 계획서의 결과보고를 연결한 사업입니다 · .*-8700/.test(why()[0])), why().join(' | '));
  check('깨진 값이 없음', !/undefined|NaN|\[object Object\]|Invalid Date/.test(text($('#main'))));
  return {ok: steps.every(s => s.ok), steps};
})()
