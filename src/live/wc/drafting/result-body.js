// 결과보고: 기준 운영계획서의 가·나·다 항목이 있으면 그대로 이어받고(검토 창에서 수정한 실적은 해당 항목에 반영), 없으면 표준/과거 결과보고 순서를 사용한다.
  function resultReviewedBody(plan, facts, referenceTemplate) {
    const names = [
      ['실제 일시', '일시', '추진 일시', '운영 일시', '행사 일시', '운영 기간', '기간'],
      ['실제 장소', '장소', '추진 장소', '운영 장소', '행사 장소'],
      ['실제 참여 인원', '참여 인원', '참가 인원', '참석 인원', '참석자 수', '참여자 수', '인원'],
      ['실제 집행 금액', '집행 금액', '집행액', '지출 금액', '집행 내역', '집행 예산'],
      ['주요 성과·특이사항', '주요 성과', '추진 성과', '운영 성과', '추진 결과', '운영 결과', '주요 결과'],
    ];
    const planAliases = [
      [...names[0], '운영일정', '추진일정', '일정'],
      [...names[1], '운영장소', '추진장소'],
      [...names[2], '참가인원'], // '대상'은 누구인지를 적는 칸이라 인원으로 바꾸지 않는다
      [...names[3], '소요예산', '예산'],
      [...names[4], '주요내용'],
    ];
    const blank = v => (typeof R === 'object' && typeof R.planEstimateBlank === 'function' ? R.planEstimateBlank(v) : v); // 계획의 '내외' 숫자를 실적처럼 옮기지 않는다
    const clean = v => typeof v === 'string' || Number.isFinite(v) ? String(v).replace(/\s+/g, ' ').trim() : '';
    const docNo = clean(plan?.docNo), title = clean(plan?.title);
    const kind = /참가\s*(계획|결과)/.test(title) ? '참가' : /운영\s*(계획|결과)/.test(title) ? '운영' : '추진';
    const name = title.replace(/\s*(운영|참가)\s*(계획|결과보고)(\(안\)|\(변경\))?\s*$/, '').replace(/\s*(시행|추진|실시)?계획(\(안\))?\s*$/, '').trim();
    const ref = (typeof R === 'object' && typeof R.formatRunRef === 'function' && plan?.runday ? R.formatRunRef(plan.runday) : '') || docNo;
    const lines = [ref ? `1. ${ref}호와 관련입니다.` : '1. [근거 문서번호 확인 필요]호와 관련입니다.', `2. ${name || '위 계획'} ${kind} 결과를 다음과 같이 보고합니다.`];
    const koOrd = '가나다라마바사아자차카타파하거너더러머버서어저처커터퍼허';
    const planLines = String(plan?.body || '').split(/\r\n?|\n/);
    const planItemRe = /^(?:\s*[가-하]| {2}\d{1,2})\.\s+(.*)$/;
    const planStart = planLines.findIndex(l => /^(?:\s*[가-하]| {2}\d{1,2})\.\s+\S/.test(l));
    if (planStart >= 0) {
      const items = [], usedFacts = new Set();
      for (let i = planStart; i < planLines.length; i++) {
        const raw = planLines[i];
        if (/^\s*붙임/.test(raw)) break;
        if (!raw.trim()) continue;
        const m = raw.match(planItemRe);
        if (m) {
          let body = blank(m[1]);
          const lm = body.match(/^([^:：]{1,24})\s*([:：])\s*(.*)$/);
          if (lm) {
            const norm = lm[1].replace(/\s+/g, '');
            const known = typeof R === 'object' && typeof R.planFactIndex === 'function' ? R.planFactIndex(norm) : -1;
            const gi = known >= 0 ? known : planAliases.findIndex(group => group.some(s => s.replace(/\s+/g, '') === norm));
            const fv = gi >= 0 && !usedFacts.has(gi) ? clean(facts?.[gi]) : '';
            if (fv) { body = `${lm[1]}${lm[2]} ${fv}`; usedFacts.add(gi); }
            // 검토 창에서 비운 칸: 계획서 값을 실적처럼 되살리지 않고 ○로 남긴다. 값이 아래 줄에 있는 칸과 '없음'인 예산은 그대로 둔다.
            else if (gi >= 0 && !usedFacts.has(gi) && lm[3] && typeof facts?.[gi] === 'string' && !(gi === 3 && /^(?:비예산|(?:해당\s*)?없음)/.test(lm[3]))) { body = `${lm[1]}${lm[2]} ${gi === 2 ? '○명' : gi === 3 ? '○원' : '○'}`; usedFacts.add(gi); }
            else if (gi === 2) body = body.replace(/\s*※.*$/, '');
          }
          items.push({body, label: lm ? lm[1] : ''});
        } else items.push({raw: blank(raw)});
      }
      // 계획서에 그 항목이 없어도 확인한 실적을 버리지 않는다. 인원은 대상 바로 아래, 나머지는 끝에 붙인다.
      [0, 1, 2, 3, 4].forEach(gi => {
        const v = usedFacts.has(gi) ? '' : clean(facts?.[gi]); if (!v) return;
        const at = gi === 2 ? items.findLastIndex(x => /대\s*상$/.test(x.label || '')) : -1;
        const label = at >= 0 ? items[at].label.replace(/대(\s*)상$/, '인$1원') : ['일시', '장소', kind === '참가' ? '참가인원' : '참여인원', '집행금액', '주요 성과'][gi];
        let to = at < 0 ? items.length : at + 1; while (at >= 0 && to < items.length && items[to].raw !== undefined) to++; // 대상에 딸린 줄 다음
        items.splice(to, 0, {body: `${label}: ${v}`, label});
      });
      let n = 0; for (const x of items) lines.push(x.raw !== undefined ? x.raw : `  ${koOrd[n++] || n}. ${x.body}`);
      lines.push('', '붙임  결과보고서 1부.  끝.');
      return {lines, text: lines.join('\n'), notes: ['운영계획서의 가·나·다 항목 형식을 그대로 이어받았습니다. 실적 수치는 최종 확인 후 제출하세요.']};
    }
    const source = typeof referenceTemplate === 'string' ? referenceTemplate : /결과\s*보고/.test(referenceTemplate?.title || '') ? referenceTemplate.body : '';
    const labels = new Map();
    for (const line of String(source || '').split(/\r\n?|\n/)) {
      const label = line.match(/^\s*(?:(?:[가-하]|\d{1,2})[.)]|[-•○])?\s*([가-힣 ·]{1,20})\s*[:：]/)?.[1].replace(/\s+/g, '');
      const i = names.findIndex(group => group.some(s => s.replace(/\s+/g, '') === label));
      if (i !== -1 && !labels.has(i)) labels.set(i, names[i].find(s => s.replace(/\s+/g, '') === label));
    }
    const borrowed = labels.size;
    const bodyName = ['일시', '장소', /참가\s*(계획|결과)/.test(title) ? '참가 인원' : '참여 인원', '집행 금액', '주요 성과·특이사항'];
    names.forEach((_, i) => { if (!labels.has(i)) labels.set(i, bodyName[i]); });
    if (kind !== '운영') for (const [i, l] of labels) labels.set(i, l.replace(/^운영(?=\s)/, kind));
    const missing = [];
    const order = [...labels.keys()].slice(0, borrowed);
    for (const i of [0, 1, 2, 3, 4]) if (!order.includes(i)) { const at = order.findIndex(j => j > i); if (at < 0) order.push(i); else order.splice(at, 0, i); }
    for (const i of order) { const label = labels.get(i);
      const value = clean(facts?.[i]);
      if (!value) missing.push(label);
      lines.push(`  ${'가나다라마'[lines.length - 2]}. ${label}: ${value || '[실적 확인 필요]'}`);
    }
    lines.push('', '붙임  결과보고서 1부.  끝.');
    const notes = [borrowed ? `과거 결과보고의 항목명과 순서 ${borrowed}개를 사용했습니다. 이전 실적·붙임은 가져오지 않았습니다.` : '표준 결과보고 순서를 사용했습니다. 계획 수치·붙임은 가져오지 않았습니다.'];
    if (missing.length) notes.push('제출 전 확인: ' + missing.join(', '));
    return {lines, text: lines.join('\n'), notes};
  }
