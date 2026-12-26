// GW 비서 · 홈 영역의 화면 처리기 (R1 4b, 2026-12-05). core/events.js 의 case 에서 옮겼다.
// core/events.js 의 default 가 data-act 이름으로 HOME_ACTS 를 부른다. 처리기는 (el, v, e) 를 받으며, 예전 case 의 break 는 return 이다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  HOME_ACTS.setTodayTab = (el, v, e) => { S.todayTab = v; S.filter.area = 'all'; S.filter.level = 'all'; renderMain(); };
  HOME_ACTS.stateFilter = (el, v, e) => { S.filter.level = S.filter.level === v || v === 'all' ? 'all' : v; renderMain(); };
  HOME_ACTS.todayReset = () => { S.filter = {...S.filter, q: '', level: 'all', area: 'all', onlyNew: false, showHidden: false}; renderMain(); $('#qfilter')?.focus(); };
  HOME_ACTS.multi = (el, v, e) => { {
        e.stopPropagation();
        const k = el.dataset.k;
        const box = S.view === 'mytodo' ? '#tdList' : '#qlist';
        if (e.shiftKey && S.lastClickKey) { const q = [...root.querySelectorAll(`${box} input.ck[data-k]`)].map(x => x.dataset.k); const a = q.indexOf(S.lastClickKey), b = q.indexOf(k); if (a >= 0 && b >= 0) for (const kk of q.slice(Math.min(a, b), Math.max(a, b) + 1)) S.multi.add(kk); }
        else if (S.multi.has(k)) S.multi.delete(k); else S.multi.add(k);
        S.lastClickKey = k;
        if (S.view === 'mytodo' && typeof todoRefreshList === 'function') todoRefreshList(); else refreshQueue();
        root.querySelector(`${box} input.ck[data-k="${CSS.escape(k)}"]`)?.focus(); return;
      }
  };
  HOME_ACTS.batchCsv = (el, v, e) => { const rows = S.a.actions.filter(x => S.multi.has(x.key)); download(`선택항목_${today()}.csv`, R.toCsv(rows, csvCols), 'text/csv;charset=utf-8'); };
  HOME_ACTS.batchClear = (el, v, e) => { S.multi.clear(); if (S.view === 'mytodo' && typeof todoRefreshList === 'function') todoRefreshList(); else refreshQueue(); };
  HOME_ACTS.csvQueue = (el, v, e) => { download(`할일목록_${today()}.csv`, R.toCsv(queue(), csvCols), 'text/csv;charset=utf-8'); };
  // 뒤로·앞으로(NAV_AT, core/views.js): 할 일의 출처와 '내 일·참고'
  if (typeof NAV_AT === 'object') NAV_AT.today = {at: () => [todoSrcNow(), S.todoSrc === 'gw' ? S.todayTab || 'mine' : 'mine'], put: ([src, tab]) => { S.todoSrc = src; S.todayTab = tab; if (src === 'all') S.filter = {...S.filter, area: 'all'}; }}; // 전체 보기에는 영역 단추가 없으므로 거르기도 푼다
