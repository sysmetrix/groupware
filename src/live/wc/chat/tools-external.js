// GW 비서 · 대화 도구: 외부 연결로 자료 읽기 (v1.178). 설정 > 외부 연결에 등록한 API 에서 읽기(GET)만 한다.
// 요청은 늘 확인 카드를 거치고, 사용자가 [조회]를 직접 눌러야 나간다. 결과는 사용자 화면에만 보이며 AI 에 되돌려 보내지 않는다(외부 자료는 신뢰할 수 없는 입력이다).
// 자동화(자동 실행)에서는 실행(act) 도구라 막힌다. 키는 확장에만 있고 이 도구는 이름·주소(호스트)·허용된 매개변수 값만 다룬다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const xcE = e => (typeof xcErrText === 'function' ? xcErrText(e) : '처리하지 못했습니다');
  function xcResultText(r) {
    const raw = String(r.text || '');
    let body = raw;
    if (r.kind === 'json') { try { body = JSON.stringify(JSON.parse(raw), null, 1); } catch { body = raw; } }
    body = body.replace(/\n{3,}/g, '\n\n');
    const cut = body.length > 2500;
    return `응답 ${r.status} · ${r.kind === 'json' ? 'JSON' : r.kind === 'xml' ? 'XML' : '텍스트'}\n${cut ? body.slice(0, 2500) : body}${cut || r.truncated ? '\n… (앞부분만 보여 드립니다)' : ''}`;
  }
  chatRegisterTool({
    name: 'query_external_data', label: '외부 연결 조회', kind: 'act',
    description: '설정의 외부 연결에 등록된 API 에서 자료를 읽는다(읽기 전용). connection 은 연결 이름(비우면 등록된 이름 목록), query 는 그 연결이 허용한 매개변수를 이름=값&이름=값 로 적은 것. 확인 카드만 만들며 사용자가 [조회]를 눌러야 실제로 요청한다. 결과는 사용자 화면에만 보이고 AI 에는 전달되지 않는다.',
    params: {type: 'object', properties: {connection: {type: 'string', description: '연결 이름'}, query: {type: 'string', description: '예: q=청소년&pageNo=1'}}},
    run: async a => {
      if (typeof allowed === 'function' && !allowed('externalConn')) return {ok: false, text: '기관 정책으로 외부 연결 기능이 꺼져 있습니다.'};
      if (typeof extConnList !== 'function') return {ok: false, text: '외부 연결 기능을 쓸 수 없습니다.'};
      const r = await extConnList();
      if (!r.ok) return {ok: false, text: `외부 연결을 불러오지 못했습니다: ${xcE(r.error)}`};
      const apis = r.list.filter(c => c.kind === 'api'), toConn = {type: 'nav', label: '외부 연결 설정 열기', view: 'settings', v: 'set-conn'};
      if (!apis.length) return {ok: false, text: '등록된 외부 API 연결이 없습니다. 아래에서 연결을 추가해 주세요.', cards: [toConn]};
      const name = String(a.connection || '').trim().toLowerCase();
      const c = name ? apis.find(x => x.name.toLowerCase() === name) : null;
      if (!c) return {ok: false, text: `조회할 연결 이름을 알려 주세요. 등록된 연결: ${apis.map(x => x.name).join(', ')}`};
      if (!c.perm) return {ok: false, text: `“${c.name}”은 서버 접속 허용이 필요합니다. 아래에서 연결 화면을 열고 [허용]을 눌러 주세요.`, cards: [toConn]};
      const want = {}, ignored = [];
      try { for (const [k, v] of new URLSearchParams(String(a.query || '').replace(/^\?/, ''))) { if (c.askParams.includes(k) && v.trim()) want[k] = v.trim().slice(0, 200); else ignored.push(k); } } catch { /* 형식이 맞지 않으면 값 없이 */ }
      const rows = [['연결', c.name], ['서버', c.host], ['보내는 값', Object.keys(want).length ? Object.entries(want).map(([k, v]) => `${k}=${v}`).join(', ') : '없음'], ['고정 값', c.params.length ? c.params.map(p => p.k).join(', ') + ' (설정에 저장됨)' : '없음'], ['키', c.authIn === 'none' ? '쓰지 않음' : '저장된 키를 요청에만 사용(화면에 표시하지 않음)'], ['동작', '읽기(GET)만. 쓰기·삭제 없음'], ['결과', '이 화면에만 표시하고 AI 에 보내지 않음']];
      if (ignored.length) rows.push(['무시한 값', `${ignored.slice(0, 5).join(', ')} (이 연결이 허용하지 않은 이름)`]);
      return {ok: true, text: `“${c.name}” 조회를 준비했습니다. 아직 요청하지 않았습니다. 확인 카드의 [조회]를 눌러 진행하세요.`, cards: [{type: 'confirm', title: `${c.name} 조회`, risk: 'low', rows, confirmLabel: '조회', cancelLabel: '취소', onConfirm: async () => {
        const res = await extConnCall(c.id, want);
        if (!res.ok) return {ok: false, text: `조회하지 못했습니다: ${xcE(res.error)}`};
        return {ok: true, text: xcResultText(res)};
      }}]};
    }
  });
