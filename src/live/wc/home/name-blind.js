// GW 비서 · 홈의 이름 가리기 (v1.260). 직원 명단의 이름과 호칭이 붙은 이름을 덮어 보이지 않게 한다. 화면을 함께 보거나 옆에 사람이 있을 때 쓴다.
// 글자를 바꾸지 않고 CSS Highlight 로 그 자리만 칠하므로 홈을 다시 그리는 코드와 부딪치지 않는다. 이름은 AI로 보내기 전에 쓰는 것과 같은 명단·규칙(aiNameMask)으로 찾는다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  const NB = {on: false, busy: false, fail: false, run: 0, key: '', mask: null, find: null, tips: new Map()};
  const NB_HL = 'bwyfgw-name', NB_TIPS = ['title', 'data-tip'];
  // 가리는 곳은 홈 본문과 홈에서 연 오른쪽 창뿐이다. 머리줄·왼쪽 메뉴·떠 있는 메뉴와 대화상자는 그대로 둔다.
  const nbBoxes = () => [$('#main'), $('#pane')].filter(Boolean), nbAll = sel => nbBoxes().flatMap(b => [...b.querySelectorAll(sel)]);
  function nameBlindBtn() {
    const label = NB.busy ? '이름 가리는 중…' : NB.on ? '이름 보이기' : '이름 가리기';
    const key = !S.settings || S.settings.singleKeyShortcuts !== false;
    return `<button type="button" class="btn sm ghost nb-btn${NB.on ? ' on' : ''}" data-act="nameBlind"${key ? ' aria-keyshortcuts="N"' : ''} title="홈에 보이는 직원 이름을 가리거나 다시 보입니다${key ? ' (N)' : ''}">${ic('eye')}${label}</button>`;
  }
  function nameBlindClear() {
    if (typeof CSS === 'object' && CSS.highlights) CSS.highlights.delete(NB_HL);
    for (const [el, was] of NB.tips) for (const [k, [raw, hid]] of Object.entries(was)) if (el.getAttribute(k) === hid) el.setAttribute(k, raw);
    NB.tips.clear(); wcEl.classList.remove('nb-on');
  }
  function nameBlindScan(first) {
    if (!NB.on || !NB.mask) return;
    if (S.view !== 'home') { nameBlindClear(); nameBlindObs.takeRecords(); return; }
    wcEl.classList.add('nb-on');
    const nodes = []; let all = '';
    for (const box of nbBoxes()) for (let n, tw = document.createTreeWalker(box, NodeFilter.SHOW_TEXT); (n = tw.nextNode());) if (/[가-힣]{2}/.test(n.data)) { nodes.push([n, all.length]); all += n.data + '\n|'; }
    const find = NB.find = R.nameFinder([...NB.mask.names(), ...R.namesInData(S.raw, S.team, S.homeRes)], all); // 명단에 없는 사람(파견·퇴직 등)은 홈이 가진 자료의 사람 칸에서 찾는다
    const hl = new window.Highlight(); let i = 0;
    for (const [at, len] of find(all)) {
      while (i + 1 < nodes.length && nodes[i + 1][1] <= at) i++;
      const [n, from] = nodes[i];
      hl.add(new window.StaticRange({startContainer: n, startOffset: at - from, endContainer: n, endOffset: at - from + len}));
    }
    CSS.highlights.set(NB_HL, hl);
    // 마우스를 올리면 뜨는 설명에 든 이름
    for (const el of NB.tips.keys()) if (!el.isConnected) NB.tips.delete(el);
    for (const el of nbAll('[title],[data-tip]')) for (const k of NB_TIPS) {
      const now = el.getAttribute(k), was = NB.tips.get(el)?.[k], raw = was && was[1] === now ? was[0] : now, hit = raw ? find(raw) : [];
      if (!hit.length) continue;
      let hid = raw; for (const [at, len] of hit) hid = hid.slice(0, at) + '○'.repeat(len) + hid.slice(at + len);
      NB.tips.set(el, {...NB.tips.get(el), [k]: [raw, hid]}); if (hid !== now) el.setAttribute(k, hid);
    }
    for (const el of nbAll('input,textarea,select')) if (first === true || el !== root.activeElement) nameBlindField(el);
    nameBlindObs.takeRecords(); // 방금 우리가 바꾼 설명 때문에 다시 찾지 않는다
  }
  // 입력칸의 글자는 일부만 덮을 수 없어, 이름이 든 칸은 통째로 흐리게 둔다. 칸을 누르거나 글자를 치면 고칠 수 있게 보이고, 벗어나면 다시 흐려진다
  function nameBlindField(el) { if (NB.find) el.toggleAttribute('data-nb', NB.find(el.tagName === 'SELECT' ? el.selectedOptions[0]?.text : el.value).length > 0); }
  for (const k of ['input', 'focusin', 'focusout']) wcEl.addEventListener(k, e => { const el = e.target; if (!NB.on || S.view !== 'home' || !el.matches?.('input,textarea,select') || !el.closest('#main,#pane')) return; if (k === 'focusout') nameBlindField(el); else el.removeAttribute('data-nb'); });
  // 1초마다 도는 시계처럼 한글이 없는 변화에는 다시 찾지 않는다. 화면에 그려지기 전에 불리므로 새로 그린 이름이 잠깐 보이지 않는다.
  const nameBlindObs = typeof MutationObserver === 'function' ? new MutationObserver(list => { if (list.some(m => m.type !== 'childList' || [...m.addedNodes].some(n => /[가-힣]/.test(n.outerHTML || n.data)))) nameBlindScan(); }) : null;
  function nameBlindPaint() { const head = $('#hmHead'); if (S.view === 'home' && head) homeReplaceHtml(head, homeHeadHtml(homeData())); }
  function nameBlindOff() { NB.run++; NB.on = NB.busy = false; NB.mask = NB.find = null; nameBlindObs?.disconnect(); wcEl.classList.remove('nb-wait'); nameBlindClear(); }
  async function nameBlindOn() {
    nameBlindOff(); NB.key = currentKey;
    if (typeof CSS !== 'object' || !CSS.highlights || !window.Highlight || !nameBlindObs) { NB.fail = true; toast('이 브라우저에서는 이름을 가릴 수 없습니다. Chrome이나 Edge를 최신판으로 올려 주세요.'); return; }
    const run = NB.run; NB.on = NB.busy = true;
    wcEl.classList.add('nb-wait'); // 명단을 읽는 동안에는 이름을 가려낼 수 없으므로 홈 본문을 흐리게 둔다(머리줄·왼쪽 메뉴는 그대로)
    try {
      const mask = await aiNameMask();
      if (run !== NB.run) return;
      if (NB.key !== currentKey) { nameBlindKick(); return; } // 읽는 사이 계정이 바뀌었다
      NB.mask = mask; NB.busy = false;
      for (const box of nbBoxes()) nameBlindObs.observe(box, {childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: NB_TIPS});
      nameBlindScan(true); wcEl.classList.remove('nb-wait');
    } catch (e) {
      if (run !== NB.run) return;
      nameBlindOff(); NB.fail = true; logError('home.nameBlind', e.message);
      toast('직원 명단을 조회하지 못해 이름을 가리지 못했습니다. 지금은 이름이 그대로 보입니다.');
    }
    nameBlindPaint();
  }
  function nameBlindToggle() {
    const on = !NB.on; NB.fail = false; store.set('nameBlind', on);
    if (on) nameBlindOn(); else nameBlindOff();
    nameBlindPaint();
  }
  // 켜 둔 채 다시 열거나 계정이 바뀌면 홈을 그릴 때 맞춘다. 읽지 못한 뒤에는 사람이 다시 누를 때까지 되풀이하지 않는다.
  function nameBlindKick() {
    if (NB.key && NB.key !== currentKey) { nameBlindOff(); NB.fail = false; NB.key = ''; }
    if (!NB.on && !NB.fail && store.get('nameBlind', false) === true) nameBlindOn();
  }
  HOME_ACTS.nameBlind = () => nameBlindToggle();
