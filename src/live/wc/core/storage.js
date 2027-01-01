// GW 비서 · storage
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  // ---------- storage (per-user isolation) ----------
  function getUserKey() {
    if (window.BWYFGW_DEMO) return 'D1001';
    try {
      const u = JSON.parse(sessionStorage.getItem('userInfo') || '{}');
      const uc = u && u.ucUserInfo ? (typeof u.ucUserInfo === 'string' ? JSON.parse(u.ucUserInfo) : u.ucUserInfo) : null;
      if (uc && (uc.empSeq || uc.loginId)) return String(uc.empSeq || uc.loginId).replace(/[^0-9A-Za-z_-]/g, '');
    } catch {}
    return 'default';
  }
  let currentKey = getUserKey();
  // 브라우저 저장소(localStorage)의 유일한 창구(R1 4c). core/storage.js 밖의 조각은 localStorage 를 직접 쓰지 않고 LS 를 쓴다(하네스 검사).
  // 얇은 포장이라 예외를 삼키지 않는다. 부르는 쪽의 try 와 동작은 그대로다.
  const LS = {
    get: k => localStorage.getItem(k),
    set: (k, v) => localStorage.setItem(k, v),
    del: k => localStorage.removeItem(k),
    keys: () => Object.keys(localStorage),
    // 저장 크기 합계처럼 length·key(i) 로 하나씩 읽던 곳은 이 순회를 쓴다(Object.keys 와 달리 'length' 같은 이름의 키도 보고, 도는 동안의 변화도 그대로 본다).
    *indexKeys() { for (let i = 0; i < localStorage.length; i++) yield localStorage.key(i); },
  };
  const getPrefix = () => 'bwyfgw:wc:' + currentKey + ':';

  // 큰 자료는 IndexedDB에 둔다. 정책 동향 목록·시군 인구(약 2MB)는 localStorage 한도(약 5MB)의 절반 가까이를 차지해 옮겼다(v1.283).
  const IDB_KEYS = new Set(['patterns', 'routing', 'policyCache', 'policyPopG']);
  const idbMem = new Map(), idbGone = new Set();
  let idbDb = null, idbStarted = false, idbReady = Promise.resolve();
  function idbOpen() {
    if (typeof indexedDB === 'undefined') return Promise.resolve(null);
    if (idbDb) return Promise.resolve(idbDb);
    return new Promise(res => {
      try {
        const req = indexedDB.open('bwyfgw_db', 1);
        req.onupgradeneeded = () => { try { if (!req.result.objectStoreNames.contains('kv')) req.result.createObjectStore('kv'); } catch {} };
        req.onsuccess = () => { idbDb = req.result; idbDb.onclose = () => { idbDb = null; }; res(idbDb); };
        req.onerror = () => res(null);
      } catch { res(null); }
    });
  }
  // localStorage 에 있던 것은 IndexedDB에 실제로 적힌 뒤에만 지운다. 적지 못하면 localStorage 에 남긴다(자리가 모자라면 이 화면에서만 쓴다).
  function idbPut(fk, val) {
    idbMem.set(fk, val); idbGone.delete(fk);
    const keep = () => { try { if (idbMem.get(fk) === val) localStorage.setItem(fk, JSON.stringify(val)); } catch {} };
    idbOpen().then(db => {
      if (!db) return keep();
      try {
        const tx = db.transaction('kv', 'readwrite');
        tx.oncomplete = () => { try { localStorage.removeItem(fk); } catch {} };
        tx.onabort = keep;
        tx.objectStore('kv').put(val, fk);
      } catch { keep(); }
    });
  }
  function idbDel(fk) {
    idbMem.delete(fk); idbGone.add(fk);
    idbOpen().then(db => {
      if (!db) return;
      try { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').delete(fk); } catch {}
    });
  }
  // 읽기 전에 적은 값은 보관하던 자료를 모른 채 만든 것이라, 덮어쓰지 않고 합친다(같은 항목은 새로 적은 것).
  const idbMerge = (k, old, now) => (!now || !old ? now || old : k === 'patterns' ? {...old, ...now, docs: {...old.docs, ...now.docs}} : k === 'policyCache' ? {...old, ...now} : now);
  function idbLoaded(k, fk, val) {
    if (idbGone.has(fk)) return; // 읽는 사이 지운 자료는 되살리지 않는다
    // IndexedDB에 적히면 localStorage 것은 지우므로, 남아 있으면 그 뒤에(쓰기 실패·옛 판) 적은 더 새것이다.
    let ls; try { const raw = localStorage.getItem(fk); if (raw !== null) ls = JSON.parse(raw); } catch {}
    const early = idbMem.has(fk), v = early ? idbMerge(k, ls === undefined ? val : ls, idbMem.get(fk)) : ls === undefined ? val : ls;
    if (v === undefined) return;
    if (early || ls !== undefined) idbPut(fk, v); else idbMem.set(fk, v);
    if (k === 'patterns' && typeof govPurge === 'function') govPurge();
    if (k === 'routing' && !S.routing) S.routing = v;
    if (k.startsWith('policy') && S.policy) S.policy = null; // 자료 없이 만든 화면 상태는 버리고 다음에 읽을 때 다시 만든다
  }
  function idbInit() {
    if (idbStarted || typeof indexedDB === 'undefined') return;
    idbStarted = true;
    const p = getPrefix();
    for (const k of IDB_KEYS) { idbMem.delete(p + k); idbGone.delete(p + k); } // 다른 계정에 갔다 온 사이 다른 탭에서 지우거나 바꿨을 수 있어 다시 읽는다
    idbReady = idbOpen().then(db => db && Promise.all([...IDB_KEYS].map(k => new Promise(done => {
      try {
        const fk = p + k, rq = db.transaction('kv', 'readonly').objectStore('kv').get(fk);
        rq.onerror = done;
        rq.onsuccess = () => {
          try {
            if (p !== getPrefix()) return; // 계정이 바뀐 뒤 돌아온 응답은 적용하지 않는다.
            idbLoaded(k, fk, rq.result);
          } catch {} finally { done(); }
        };
      } catch { done(); }
    }))));
  }
  /** 보관함을 다 읽을 때까지 기다린다(2초까지만: 보관함이 막혀도 화면은 연다). */
  const idbWait = () => Promise.race([idbReady, new Promise(r => setTimeout(r, 2000))]);
  idbInit();

  const store = {
    get(k, d) {
      try {
        const p = getPrefix();
        if (IDB_KEYS.has(k) && idbMem.has(p + k)) return idbMem.get(p + k);
        let v = localStorage.getItem(p + k);
        // Legacy migration: if per-user storage is empty, check legacy global key for 'default' or initial run
        if (v === null && currentKey !== 'default') {
          const old = localStorage.getItem('bwyfgw:wc:' + k);
          const owner = localStorage.getItem('bwyfgw:wc:migrated:' + k); // 이미 다른 사용자가 가져간 자료는 넘겨받지 않는다
          if (old !== null && owner === currentKey) {
            v = old;
            localStorage.setItem(p + k, old);
            localStorage.setItem('bwyfgw:wc:migrated:' + k, currentKey);
            try { localStorage.removeItem('bwyfgw:wc:' + k); } catch {}
          }
        }
        if (v === null) return d;
        const parsed = JSON.parse(v);
        if (IDB_KEYS.has(k) && typeof indexedDB !== 'undefined') idbPut(p + k, parsed);
        return parsed;
      } catch { return d; }
    },
    set(k, v) {
      if (currentKey === 'default') return false;
      if (IDB_KEYS.has(k) && typeof indexedDB !== 'undefined') {
        idbPut(getPrefix() + k, v);
        return true;
      }
      const raw = JSON.stringify(v);
      // 모자라면 한 단계씩(문서 뷰어 캐시 → 정책 캐시 → 나머지) 비우며 다시 써 본다.
      for (let i = 0; i < 4; i++) {
        if (i && !pruneStorageForQuota(k)) break;
        try { localStorage.setItem(getPrefix() + k, raw); return true; } catch {}
      }
      return false;
    },
    del(k) {
      if (IDB_KEYS.has(k)) idbDel(getPrefix() + k);
      try { localStorage.removeItem(getPrefix() + k); } catch {}
    },
  };
  function pruneStorageForQuota(excludeKey) {
    if (['hookLog', 'hookSeen', 'hookFlow', 'flowSeen'].includes(excludeKey)) return false; // 이벤트 기록과 지난번 본 모습을 남기려고 다른 자료를 지우지 않는다
    if (excludeKey === 'favIco') return false; // 다시 받을 수 있는 즐겨찾기 아이콘도 마찬가지다
    // v0.92.0: 다시 만들어지는 그룹웨어 문서 뷰어 캐시(synap_*)부터 지운다. 그래도 모자랄 때만 비서 자료를 줄인다.
    try {
      const syn = Object.keys(localStorage).filter(k => k.startsWith('synap_'));
      for (const k of syn) localStorage.removeItem(k);
      if (syn.length) return true;
    } catch {}
    let freed = false;
    const p = getPrefix();
    // 다음은 다시 받을 수 있는 정책 동향 자료다(작은 인구만 남긴다). 정책 자료를 저장하려고 대화 기록 등을 지우지는 않는다.
    if (excludeKey !== 'policyCache') try {
      const raw = localStorage.getItem(p + 'policyCache') || '', {pop} = JSON.parse(raw), small = JSON.stringify({pop});
      if (small.length < raw.length) { localStorage.setItem(p + 'policyCache', small); return true; }
    } catch {}
    if (excludeKey === 'policyCache' || excludeKey === 'policyPopG') return false;
    for (const k of ['favIco', 'hookLog', 'hookSeen', 'hookFlow', 'flowSeen', 'docLines', 'routing', 'forms', 'gsyncExisting', 'chatModels', 'chatCool', 'chatHist']) {
      if (k === excludeKey) continue;
      if (localStorage.getItem(p + k) !== null) { try { localStorage.removeItem(p + k); freed = true; } catch {} }
    }
    if (excludeKey !== 'patterns') {
      try {
        const pr = localStorage.getItem(p + 'patterns');
        if (pr && pr.length > 40000) {
          const pat = JSON.parse(pr);
          if (pat && pat.docs) {
            const entries = Object.entries(pat.docs).sort((a, b) => (b[1].learnedAt || b[1].at || 0) - (a[1].learnedAt || a[1].at || 0)).slice(0, 60);
            for (const [, doc] of entries) if (doc.body && doc.body.length > 2000) doc.body = doc.body.slice(0, 2000);
            localStorage.setItem(p + 'patterns', JSON.stringify({...pat, docs: Object.fromEntries(entries)}));
            freed = true;
          }
        }
      } catch {}
    }
    return freed;
  }
  // 이 PC(브라우저)에 남아 있는 다른 계정의 자료 목록. 이름은 계정이 처음 쓰일 때 남긴 'meta'에서만 읽는다.
  function otherAccounts() {
    const by = {};
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i) || '';
        const m = /^bwyfgw:wc:([0-9A-Za-z_-]+):(.+)$/.exec(k);
        if (!m || m[1] === currentKey || m[1] === 'migrated' || m[1] === 'default') continue;
        const e = by[m[1]] || (by[m[1]] = {key: m[1], bytes: 0, name: '', at: 0});
        e.bytes += ((localStorage.getItem(k) || '').length + k.length) * 2;
        if (m[2] === 'meta') { try { const v = JSON.parse(localStorage.getItem(k)); e.name = String(v && v.name || '').slice(0, 20); e.at = Number(v && v.at) || 0; } catch {} }
      }
    } catch {}
    return Object.values(by).sort((a, b) => b.at - a.at);
  }
  // 다른 계정의 이 PC 자료만 지운다(지금 계정과 그룹웨어 원본은 건드리지 않는다). 지운 칸 수를 돌려준다.
  function clearAccountData(key) {
    if (!/^[0-9A-Za-z_-]+$/.test(String(key || '')) || key === currentKey || key === 'migrated' || key === 'default') return 0;
    const p = 'bwyfgw:wc:' + key + ':'; let n = 0;
    try { for (const k of Object.keys(localStorage)) if (k.startsWith(p)) { localStorage.removeItem(k); n++; } } catch {}
    for (const k of IDB_KEYS) idbDel(p + k);
    return n;
  }
  // 계정이 처음 쓰였거나 1시간 넘게 지났을 때만 '누가 언제 썼는지'를 남긴다(다른 계정 목록에서 알아볼 수 있게).
  function touchAccountMeta(name) {
    if (currentKey === 'default') return;
    const m = store.get('meta', null);
    if (m && Date.now() - (m.at || 0) < 3600000 && m.name === String(name || '').slice(0, 20)) return;
    store.set('meta', {name: String(name || '').slice(0, 20), at: Date.now()});
  }
  function cleanupLegacyStorage() {
    if (currentKey === 'default') return;
    const p = getPrefix();
    for (const k of ['settings', 'state', 'done', 'snooze', 'hidden', 'todos', 'weekly', 'plan', 'newKeys', 'activity', 'seenActivity', 'history', 'routing']) {
      try {
        const legacyKey = 'bwyfgw:wc:' + k;
        const old = localStorage.getItem(legacyKey);
        if (old === null) continue;
        const owner = localStorage.getItem('bwyfgw:wc:migrated:' + k);
        if (localStorage.getItem(p + k) === null && owner === currentKey) {
          localStorage.setItem(p + k, old);
          localStorage.setItem('bwyfgw:wc:migrated:' + k, currentKey);
        }
        // 소유자가 확인되지 않은 이전 자료는 어떤 사용자에게도 넘기거나 삭제하지 않는다.
        if (owner && owner === currentKey && localStorage.getItem(p + k) !== null) localStorage.removeItem(legacyKey);
      } catch {}
    }
    try { if (localStorage.getItem('bwyfgw:state') !== null) localStorage.removeItem('bwyfgw:state'); } catch {}
  }
  cleanupLegacyStorage();
  function switchUserStorage(newEmpKey) {
    if (!newEmpKey || newEmpKey === currentKey) return false;
    if (S.chat) { S.chat.stopped = true; S.chat.seq++; if (S.chat.abort) S.chat.abort.abort(); }
    currentKey = newEmpKey;
    idbStarted = false; idbInit();
    reloadUserState();
    clearUserViews();
    if (typeof aiOnUserSwitch === 'function') aiOnUserSwitch(); // 앞 계정의 AI 키 상태를 비운다
    localBaseline = localValues();
    return true;
  }
  const DEFAULT_SETTINGS = {refreshMin: 5, notify: false, budget: [], urgentWords: [], mailCount: 100, days: 14, fontSize: 'm', font: 'noto', theme: 'light', paneWidth: 560, beginner: true, singleKeyShortcuts: true, navMini: true, navMode: 'mini', startView: 'home', density: 'normal', homeHide: ['chat'], workStart: '09:00', workEnd: '18:00', attBinders: [], favLinks: []};
  const loadSettings = () => {
    const raw = store.get('settings', {});
    const st = {...DEFAULT_SETTINGS, budget: [], ...raw};
    if (!raw.homeChatOffV1) {
      const cur = Array.isArray(st.homeHide) ? st.homeHide : [];
      if (!cur.includes('chat')) st.homeHide = [...cur, 'chat'];
      st.homeChatOffV1 = true;
    }
    // 메뉴를 고른 기록은 그대로 두고, 기록이 없는 경우에만 좁은 메뉴를 기본으로 쓴다.
    if (!['open', 'mini', 'hide'].includes(raw.navMode)) {
      st.navMode = typeof raw.navMini === 'boolean' ? (raw.navMini ? 'mini' : 'open') : DEFAULT_SETTINGS.navMode;
    }
    st.navMini = st.navMode !== 'open';
    st.navOpenDefV1 = true;
    return st;
  };
  // v1.61: 알림 받는 시간(설정). 'work'이면 근무일 근무시간에만 바탕화면 알림을 보낸다.
  const notifyOk = kind => { if (kind && S.settings && Array.isArray(S.settings.notifyOff) && S.settings.notifyOff.includes(kind)) return false; if (!S.settings || S.settings.notifyHours !== 'work') return true; const k = R.kstNow(new Date()), dow = new Date(k.date + 'T00:00:00Z').getUTCDay(), m = k.hh * 60 + k.mm, w = R.homeWorkHours(S.settings); return dow !== 0 && dow !== 6 && m >= w.startMin && m < w.endMin; };
  const workHours = () => R.homeWorkHours(S.settings), homeOff = id => R.homeHiddenCards(S.settings).includes(id);
  const migrateTodos = list => (Array.isArray(list) ? list : []).map((t, i) => ({id: t.id || `t${t.at || 0}_${i}`, title: t.title, due: t.due || '', status: t.status || (t.done ? 'done' : 'todo'), source: t.source || '', key: t.key || '', url: t.url || '', at: t.at || Date.now()}));
  const S = {
    userKey: currentKey,
    settings: loadSettings(),
    hidden: store.get('hidden', store.get('done', {})), snooze: store.get('snooze', {}), plan: store.get('plan', {}),
    todos: migrateTodos(store.get('todos', [])), newKeys: new Set(store.get('newKeys', [])), activity: store.get('activity', []), seenActivity: store.get('seenActivity', 0),
    history: store.get('history', []), routing: store.get('routing', null), forms: store.get('forms', null),
    raw: null, a: null, view: 'home', loading: false, error: '', lastRefresh: null, pendingRefresh: false,
    filter: {area: 'all', level: 'all', q: '', onlyNew: false, showHidden: false}, multi: new Set(), lastClickKey: '',
    apTab: 'pending', apStatus: {}, apMore: {}, apPages: {}, apBusy: {}, apFail: {}, apQ: {}, apSrch: {}, apF: {}, apFD: {}, apFOpen: false, apEpoch: 0, mailFilter: 'all', mailGroup: false,
    sel: null, pane: {url: '', mounted: '', expanded: false, extract: null, preview: null},
    focus: null,
    search: {kw: '', types: ['doc', 'mail', 'board', 'file', 'person'], period: '', res: null, busy: false, more: {}}, mailSearch: {kw: '', res: null},
    budget: {project: '', filter: '', table: null, ledger: null, monthly: null, month: '', busy: false, q: '', seq: 0},
    att: {month: '', rows: null, busy: false, seq: 0, day: ''}, cal: {offset: 0},
    weekly: store.get('weekly', ''), errors: store.get('errors', []), undo: [], open: false, paletteOpen: false, helpOpen: false, menuOpen: '',
  };
  function reloadUserState() {
    S.userKey = currentKey;
    S.settings = loadSettings();
    S.aiHist = [];
    S.hidden = store.get('hidden', store.get('done', {}));
    S.snooze = store.get('snooze', {});
    S.plan = store.get('plan', {});
    S.todos = migrateTodos(store.get('todos', []));
    S.newKeys = new Set(store.get('newKeys', []));
    S.activity = store.get('activity', []);
    S.seenActivity = store.get('seenActivity', 0);
    S.history = store.get('history', []);
    S.routing = store.get('routing', null);
    S.forms = store.get('forms', null);
    S.weekly = store.get('weekly', '');
    S.errors = store.get('errors', []);
  }
  function clearUserViews() {
    S.apMore = {}; S.apPages = {}; S.apBusy = {}; S.apFail = {}; S.apQ = {}; S.apSrch = {}; S.apF = {}; S.apFD = {}; S.apFOpen = false; S.ovSub = null; S.apEpoch++; S.gsync = null; S.gcalPick = null; S.policy = null; // 앞 계정의 구글 대조·캘린더 고르기 화면 상태(계정·오류·목록)를 남기지 않는다
    S.sel = null; S.pane = {url: '', mounted: '', expanded: false, extract: null, preview: null};
    S.focus = null; S.multi.clear(); S.undo = []; S.raw = null; S.a = null;
    previewCache.clear(); routingFailAt = 0; S.mailDet = {}; S.mailDetBusy = {}; S.bodyOpen = false;
    S.search = {kw: '', types: ['doc', 'mail', 'board', 'file', 'person'], period: '', res: null, busy: false, more: {}};
    S.docs = null; // Discard the state object as well as its pending request generation.
    S.mailSearch = {kw: '', res: null, busy: false, seq: 0}; S.team = {}; S.appsC = null; S.chat = null; S.res = null; S.expBar = null; S.exp = null; S.expSelectedCard = null; S.aiHist = [];
    S.att = {month: '', rows: null, busy: false, seq: (S.att?.seq || 0) + 1, day: ''};
    S.budget = {project: '', filter: '', table: null, ledger: null, monthly: null, month: '', busy: false, q: '', seq: (S.budget?.seq || 0) + 1};
    if (typeof $ === 'function') { const frame = $('#frame'); if (frame) frame.replaceChildren(); const overlay = $('#overlay'); if (overlay) overlay.replaceChildren(); }
    S.paletteOpen = false; S.helpOpen = false; S.menuOpen = '';
  }
  const localValues = () => JSON.parse(JSON.stringify({hidden: S.hidden, snooze: S.snooze, plan: S.plan, todos: S.todos, settings: S.settings, newKeys: [...S.newKeys], activity: S.activity.slice(-150), seenActivity: S.seenActivity, history: S.history.slice(-40), weekly: S.weekly}));
  const localEmpty = {hidden: {}, snooze: {}, plan: {}, todos: [], settings: {...DEFAULT_SETTINGS, budget: []}, newKeys: [], activity: [], seenActivity: 0, history: [], weekly: ''};
  let localBaseline = localValues();
  const sameLocal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  function mergeLocal(base, local, remote) {
    if (sameLocal(local, base)) return remote;
    if (sameLocal(remote, base) || sameLocal(local, remote)) return local;
    if (Array.isArray(local) && Array.isArray(remote) && Array.isArray(base)) {
      const id = x => x && typeof x === 'object' ? x.id || x.key || x.date || (x.at && String(x.at)) : String(x);
      if ([...base, ...local, ...remote].every(x => id(x))) {
        const bm = new Map(base.map(x => [id(x), x])), lm = new Map(local.map(x => [id(x), x])), rm = new Map(remote.map(x => [id(x), x]));
        return [...new Set([...lm.keys(), ...rm.keys()])].flatMap(k => {
          if (bm.has(k) && (!lm.has(k) || !rm.has(k))) return [];
          return [mergeLocal(bm.get(k), lm.get(k), rm.get(k))];
        }).filter(x => x !== undefined);
      }
    }
    if (base && local && remote && !Array.isArray(local) && typeof local === 'object' && typeof remote === 'object') {
      const out = {};
      for (const k of new Set([...Object.keys(base), ...Object.keys(local), ...Object.keys(remote)])) {
        if (k in base && (!(k in local) || !(k in remote))) continue;
        const v = mergeLocal(base[k], local[k], remote[k]); if (v !== undefined) out[k] = v;
      }
      return out;
    }
    return local;
  }
  // Stored values read with the same clean-up as startup (defaults merged into settings, legacy 'done' marks, stable to-do ids).
  function loadLocal(k) {
    if (k === 'settings') return loadSettings();
    if (k === 'hidden') return store.get('hidden', store.get('done', {}));
    if (k === 'todos') return migrateTodos(store.get('todos', []));
    return store.get(k, localEmpty[k]);
  }
  // Merges this tab's changes with what other tabs stored. A key that cannot be saved stays pending (its baseline is kept),
  // and the other keys are still written. Returns true only when everything was saved.
  function syncLocal(write = false) {
    const local = localValues(), next = {}, remote = {}, failed = new Set();
    for (const k of Object.keys(local)) {
      remote[k] = loadLocal(k);
      next[k] = mergeLocal(localBaseline[k], local[k], remote[k]);
      if (k === 'weekly' && local[k] !== localBaseline[k] && remote[k] !== localBaseline[k] && local[k] !== remote[k] && remote[k]) {
        if (!store.set('weeklyRecovery', {at: Date.now(), text: remote[k]}) && write) { failed.add(k); next[k] = local[k]; continue; } // never replace the other draft unless a copy is kept
      }
      if (write && !sameLocal(next[k], remote[k]) && !store.set(k, next[k])) failed.add(k);
    }
    Object.assign(S, next, {newKeys: new Set(next.newKeys)});
    const fresh = localValues();
    localBaseline = write ? Object.fromEntries(Object.keys(fresh).map(k => [k, failed.has(k) ? localBaseline[k] : fresh[k]])) : JSON.parse(JSON.stringify(remote));
    if (write && currentKey !== 'default') { // 새 탭에서 아직 누구인지 모르는 때는 저장 공간 문제가 아니다
      S.storageError = failed.size > 0;
      if (failed.size && typeof toast === 'function') toast('브라우저에 저장하지 못한 항목이 있습니다. 자료를 복사한 뒤 저장 공간·브라우저 설정을 확인하세요.');
    }
    return failed.size === 0;
  }
  const bc = typeof BroadcastChannel === 'function' ? new BroadcastChannel('bwyfgw-wc-sync') : null;
  if (bc) bc.onmessage = ev => {
    const msg = ev && ev.data;
    if (!msg || msg.user !== currentKey) return;
    if (msg.type === 'sync') onStorage({key: getPrefix() + 'state'}, true);
  };
  const saveLocal = () => { const ok = syncLocal(true); if (ok && bc) try { bc.postMessage({type: 'sync', user: currentKey}); } catch {} return ok; };
  let storageTimer = null;
  const onStorage = (e, sync = false) => {
    const prefix = getPrefix();
    if (e.key !== null && !e.key.startsWith(prefix)) return;
    if (getUserKey() !== currentKey) return;
    // 사용·속도·오류는 진단 창을 열 때, hook 기록은 알림 처리 때만 읽는다. 업무 흐름은 flowSeen을 다시 읽는다.
    if (e.key && ['usage', 'usageTest', 'perf', 'errors', 'hookLog', 'hookSeen', 'hookFlow'].includes(e.key.slice(prefix.length))) return;
    const before = JSON.stringify(localValues());
    syncLocal();
    if (JSON.stringify(localValues()) !== before) S.undo = []; // 되돌리기 기록은 다른 탭의 변경을 지울 수 있다
    else if (sync) return;
    if (S.open && !isUserBusy()) {
      if (typeof setTimeout === 'function') {
        clearTimeout(storageTimer);
        storageTimer = setTimeout(() => { if (S.raw) reanalyze(); render(); }, 200);
      } else { if (S.raw) reanalyze(); render(); }
    } else { S.pendingRefresh = true; S.pendingReanalyze = true; }
  };
  window.addEventListener('storage', onStorage);

  // ---------- helpers ----------
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const won = n => Math.round(Number(n || 0)).toLocaleString('ko-KR');
  const pct = n => `${(Math.round(Number(n || 0) * 100) / 100).toFixed(2)}%`; // 예산 집행률 전용(소수점 둘째 자리)
  const ymd8 = s => (s && /^\d{8}/.test(s)) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : (s || '');
  const hm4 = s => (s && /^\d{4}$/.test(s)) ? `${s.slice(0, 2)}:${s.slice(2)}` : (s || '');
  const dtm12 = s => (s && /^\d{12}/.test(s)) ? `${ymd8(s)} ${s.slice(8, 10)}:${s.slice(10, 12)}` : ymd8(s);
  const mins = m => m === null || m === undefined ? '-' : `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ''}`;
  // 6.59375일 -> "6일 4시간 45분" (1일 = 8시간)
  const fmtDays = v => {
    if (!(typeof v === 'number' || typeof v === 'string' && v.trim()) || !Number.isFinite(+v)) return '-';
    const m = Math.round(Math.abs(v) * 480), d = Math.floor(m / 480), h = Math.floor(m % 480 / 60);
    return (v < 0 && m ? '-' : '') + ([d && d + '일', h && h + '시간', m % 60 && m % 60 + '분'].filter(Boolean).join(' ') || '0일');
  };
  const WD = ['일', '월', '화', '수', '목', '금', '토'];
  const today = () => R.kstNow(new Date()).date;
  const hhmm = d => { const k = R.kstNow(d); return `${String(k.hh).padStart(2, '0')}:${String(k.mm).padStart(2, '0')}`; };
  const ddayText = n => n === 0 ? 'D-day' : n > 0 ? `D-${n}` : `D+${-n}`;
  const PRI = {high: '긴급', medium: '보통', low: '참고'};
  const download = (name, text, type = 'text/plain;charset=utf-8') => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], {type})); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
  const copyText = async text => { try { await navigator.clipboard.writeText(text); toast('복사했습니다.'); } catch { toast('복사하지 못했습니다.'); } };
  // Rich copy: 한글/워드에 붙여넣으면 표·굵게가 유지된다.
  const copyRich = async (html, text) => {
    try { await navigator.clipboard.write([new ClipboardItem({'text/html': new Blob([html], {type: 'text/html'}), 'text/plain': new Blob([text], {type: 'text/plain'})})]); toast('한글에 붙여넣을 수 있게 복사했습니다.'); }
    catch { copyText(text); }
  };
  const hl = (text, kw) => { const t = String(text ?? ''); if (!kw) return esc(t); const i0 = []; const low = t.toLowerCase(), k = String(kw).toLowerCase(); let i = low.indexOf(k); while (i >= 0 && i0.length < 50) { i0.push(i); i = low.indexOf(k, i + k.length); } if (!i0.length) return esc(t); let out = '', p = 0; for (const s of i0) { out += esc(t.slice(p, s)) + `<mark>${esc(t.slice(s, s + k.length))}</mark>`; p = s + k.length; } return out + esc(t.slice(p)); };
  // v1.74: 확인(완료) 표시는 할 일 영역의 확인 기록(doneHas, 그룹웨어 ToDo로 PC 사이에 맞춤)에도 있다.
  const isHidden = k => !!S.hidden[k] || (typeof doneHas === 'function' && doneHas(k));
  // 숨김·미룸이 아니라 완료로 가려진 항목인가(숨겨진 것 중에서만 센다: 되돌리기로 숨김이 풀리면 완료도 아니다)
  const isCompleted = k => !!k && isHidden(k) && ((typeof doneHas === 'function' && doneHas(k)) || (typeof doneLocalMap === 'function' && Object.prototype.hasOwnProperty.call(doneLocalMap(), k)));
  const isSnoozed = k => S.snooze[k] && S.snooze[k] > Date.now();
  const tomorrow8 = () => { const t = new Date(); t.setDate(t.getDate() + 1); t.setHours(8, 0, 0, 0); return t.getTime(); };
  const uid = () => `t${Date.now()}${Math.random().toString(36).slice(2, 6)}`;

