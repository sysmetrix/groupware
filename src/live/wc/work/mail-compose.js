// GW 비서 · 처리 창의 메일 쓰기(회신 문구 넣기)와 원문 틀 맞춤
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs. work/detail-pane.js에서 나눔(v1.16.0).
  // 메일 쓰기 화면의 본문 편집기(프레임 안쪽의 편집 가능한 문서)를 찾는다.
  function mailEditorBody(doc) {
    if (!doc) return null;
    for (const ifr of doc.querySelectorAll('iframe')) {
      try {
        const idoc = ifr.contentDocument, ibody = idoc && idoc.body;
        if (ibody && (ibody.isContentEditable || idoc.designMode === 'on')) return ibody;
        const inner = mailEditorBody(idoc);
        if (inner) return inner;
      } catch {}
    }
    return null;
  }
  // 편집기가 뜬 뒤 그룹웨어가 원문 인용·서명을 채워 넣을 때까지 기다린다(먼저 넣으면 덮여 사라진다).
  async function waitMailEditorSettled(url, ms = 20000) {
    const t0 = Date.now();
    let last = -1, same = 0;
    while (Date.now() - t0 < ms) {
      if (S.pane.url !== url) return null;
      let body = null;
      try { body = mailEditorBody($('#frame iframe')?.contentDocument); } catch {}
      if (body) {
        const len = body.innerHTML.length;
        same = len === last ? same + 1 : 0; last = len;
        if (same >= 3 && (body.innerText.trim().length > 0 || Date.now() - t0 > 4000)) return body;
      }
      await new Promise(r => setTimeout(r, 300));
    }
    return null;
  }
  // 'ai'는 메일 본문을 읽어 맞춤 초안을 쓴다. AI를 쓸 수 없으면(한도·오류·전송 거절·미연결) 간결한 기본 문안으로 이어서 넣는다.
  async function autoFillMail(templateType, custom = null, anchor = null) {
    if (S.pane.fillBusy) return false;
    S.pane.fillBusy = true;
    try {
      let note = '';
      if (templateType === 'ai') {
        const m = paneMailRef();
        const plainNote = why => `${why} 간결한 기본 문안을 넣었습니다. 괄호 안내를 지우고 내용을 입력해 주세요.`;
        if (!m && isMailCompose(S.pane.url)) {
          // 목록에서 고른 메일이 없는 직접 열린 답장 화면: 원문을 읽을 수 없으니 답장 제목만 보고 기본 문안을 넣는다.
          const subj = (() => { try { return [...($('#frame iframe')?.contentDocument?.querySelectorAll('input[type=text],input:not([type])') || [])].map(i => i.value || '').find(v => /^\s*(re|fw|fwd)\s*:/i.test(v)) || ''; } catch { return ''; } })().replace(/^\s*((re|fw|fwd|전달|회신|답장)\s*:\s*)+/i, '').trim();
          templateType = 'custom'; custom = R.cuPlainReply({subject: subj}); note = plainNote('원본 메일을 조회하지 못해');
        } else if (!m) { toast('답장할 메일을 먼저 고르세요. 메일 목록에서 메일을 누른 뒤 초안 버튼을 누르면 됩니다.'); return false; }
        else {
          if (typeof toast === 'function') toast('메일을 읽고 답장 초안을 쓰는 중입니다…');
          const startUrl = S.pane.url;
          const x = {ref: {box: m.box, uid: m.uid}, title: m.subject || ''};
          const d = typeof cuMailDraftFor === 'function' ? await cuMailDraftFor(x, {anchor}) : {lines: R.cuPlainReply({subject: x.title}), note: plainNote('AI를 쓸 수 없어')};
          if (d && d.via === 'ai') {
            const body = (d.lines || []).join('\n');
            const preview = body.length > 1200 ? body.slice(0, 1200) + '…' : body;
            const ok = typeof confirmAct === 'function' ? await confirmAct(anchor, 'AI 초안 확인', preview, '답장 창에 넣기') : true;
            if (!ok) {
              if (typeof copyText === 'function') copyText(body);
              if (typeof toast === 'function') toast('초안을 넣지 않았습니다. 초안은 복사해 두었습니다.');
              return false;
            }
            const cur = typeof paneMailRef === 'function' ? paneMailRef() : null;
            if (!cur || cur.box !== m.box || cur.uid !== m.uid || S.pane.url !== startUrl) {
              if (typeof copyText === 'function') copyText(body);
              if (typeof toast === 'function') toast('화면이 바뀌어 초안을 넣지 않았습니다. 초안은 복사해 두었습니다.');
              return false;
            }
          }
          templateType = 'custom'; custom = d.lines; note = d.note;
        }
      }
      return await autoFillMailRun(templateType, custom, note);
    } finally { S.pane.fillBusy = false; }
  }
  async function autoFillMailRun(templateType, custom = null, note = '') {
    // 메일 읽기 화면이나 빈 처리 창에서 눌러도, 고른 메일의 답장 화면을 처리 창에 먼저 연다.
    if (!isMailCompose(S.pane.url)) {
      const m = paneMailRef();
      if (!m) { toast('답장할 메일을 먼저 고르세요. 메일 목록에서 메일을 누른 뒤 회신문 버튼을 누르면 됩니다.'); return false; }
      if (!openUrl(GW.links.compose('re', m), {title: `답장: ${m.subject || ''}`, unread: m.seen === false, what: '메일'})) return false;
      toast('답장 화면을 여는 중입니다. 준비되면 회신 문구를 넣습니다.');
    }
    const url = S.pane.url;
    const ready = await waitMailEditorSettled(url);
    if (S.pane.url !== url) return false;
    const f = $('#frame iframe');
    const d = f?.contentDocument;
    if (!ready || !d) { toast('메일 편집기가 아직 준비되지 않았습니다. 답장 화면이 다 뜬 뒤 회신문 버튼을 다시 누르세요.'); return false; }

    const myName = (S.raw && S.raw.principal && S.raw.principal.name) || '';
    const myDept = (S.raw && S.raw.principal && S.raw.principal.deptName) || '';
    // 인사말은 직위 없이 두 줄: '안녕하세요.' / '전략경영실 홍길동입니다.'
    const greetMe = [myDept, myName].filter(Boolean).join(' ') || '담당자';
    const hasAttach = (() => { try { const fd = f.contentDocument; return !!(fd && fd.querySelector('[class*=attach] li, [class*=file] li, .fileName, .file-name')); } catch { return false; } })();
    if ((() => { let hit = false; const look = doc => { if (!doc || hit) return; if (doc.querySelector('[data-bwyfgw-tpl]')) { hit = true; return; } for (const i of doc.querySelectorAll('iframe')) { try { look(i.contentDocument); } catch {} } }; look(d); return hit; })()) { if (!confirm('이미 넣은 회신 문구가 있습니다. 새 문구로 바꿀까요?')) return; }
    // 고정 문안도 받는 사람이 이미 아는 정보(메일 제목·날짜·제출자)를 되풀이하지 않는다. 필요한 내용만 바로 쓴다.
    let bodyText = '';
    if (templateType === 'confirm') {
      bodyText = `<p>안녕하세요.</p>
<p>${esc(greetMe)}입니다.</p>
<p><br></p>
<p>보내주신 메일 확인했습니다.</p>
<p>(확인한 내용을 적으세요)</p>
<p><br></p>
<p>감사합니다.</p><p><br></p>`;
    } else if (templateType === 'submit') {
      bodyText = `<p>안녕하세요.</p>
<p>${esc(greetMe)}입니다.</p>
<p><br></p>
<p>요청하신 자료를 보내드립니다.</p>
<p>${hasAttach ? '첨부파일을 확인해 주시기 바랍니다.' : '(첨부파일을 붙이거나 내용을 적으세요)'}</p>
<p><br></p>
<p>감사합니다.</p><p><br></p>`;
    } else if (templateType === 'custom' && Array.isArray(custom) && custom.length) {
      // AI 초안(v0.86.0): 인사·맺음은 여기서 붙이고, 초안 문단은 글자로만 넣는다(HTML로 해석하지 않음).
      bodyText = `<p>안녕하세요.</p>
<p>${esc(greetMe)}입니다.</p>
<p><br></p>
${custom.slice(0, 12).map(l => `<p>${esc(String(l).slice(0, 400))}</p>`).join('\n')}
<p><br></p>
<p>감사합니다.</p><p><br></p>`;
    } else if (templateType === 'extend') {
      bodyText = `<p>안녕하세요.</p>
<p>${esc(greetMe)}입니다.</p>
<p><br></p>
<p>부서 내 추가 검토와 자료 취합에 시간이 필요해 제출 기한 조정을 요청드립니다.</p>
<p>&nbsp; - 기존 기한: (공지된 기한)</p>
<p>&nbsp; - 요청 기한: (요청할 기한)</p>
<p><br></p>
<p>일정에 차질을 드려 죄송합니다. 신속히 검토하여 제출하겠습니다.</p>
<p><br></p>
<p>감사합니다.</p><p><br></p>`;
    }

    const put = () => {
      let ibody = null;
      try { ibody = mailEditorBody($('#frame iframe')?.contentDocument); } catch {}
      if (!ibody) return false;
      const old = ibody.querySelector('[data-bwyfgw-tpl]'); if (old) old.remove();
      ibody.insertAdjacentHTML('afterbegin', `<div data-bwyfgw-tpl="1">${bodyText}</div>`);
      ibody.dispatchEvent(new Event('input', {bubbles: true}));
      return true;
    };
    const has = () => { try { const b = mailEditorBody($('#frame iframe')?.contentDocument); return !!(b && b.querySelector('[data-bwyfgw-tpl]')); } catch { return false; } };
    let injected = put();
    // 그룹웨어가 본문을 뒤늦게 다시 채워 문구가 지워졌으면 한 번 더 넣는다.
    if (injected) { await new Promise(r => setTimeout(r, 900)); if (S.pane.url !== url) return false; if (!has()) injected = put() && has(); }
    if (injected && typeof markPaneDirty === 'function') { const pf = $('#frame iframe'); if (pf) markPaneDirty(pf); clearDirtyWhenGone(doc => !!mailEditorBody(doc)); }
    const sec = injected && typeof secureMailOn === 'function' && secureMailOn() ? SECURE_NOTE : '';
    if (injected && templateType === 'custom') toast((note || '초안을 본문 맨 위에 넣었습니다. 사실관계와 (확인 필요) 칸을 확인한 뒤 직접 보내세요.') + sec);
    else if (injected) toast(`회신 문구를 본문 맨 위에 넣었습니다. 괄호 칸을 채우고${templateType === 'submit' && !hasAttach ? ' 첨부파일을 붙인 뒤' : ''} 직접 보내세요.` + sec);
    else toast('메일 편집기를 찾지 못했습니다. 답장 화면이 다 뜬 뒤 회신문 버튼을 다시 누르세요.');
    return injected;
  }

  function autoFillAtt() {
    const sel = S.sel;
    const x = sel && sel.type === 'action' ? selectedAction() : null;
    let reason = '휴일대체근무에 따른 대체휴무 사용';
    if (x && x.type === 'attendance') {
      const dStr = String(x.when).slice(0, 10);
      reason = x.context || `${dStr} 휴일대체근무에 따른 대체휴무 사용`;
    }
    copyText(reason);
    toast(`✓ 대체휴무 사유가 복사되었습니다 ("${reason.slice(0, 25)}..."). 근태신청 사유란에 붙여넣기(Ctrl+V)하세요.`);
  }

  function autoFillBar() {
    const u = S.pane.url || '';
    if (!u) return '';
    const isMail = u.includes('MicroModuleCode=mail');
    const isDraft = u.includes('MicroModuleCode=ea') && !u.includes('diKeyCode');
    const isAtt = u.includes('HPD0100') || u.includes('HPD0110');
    if (/MicroModuleCode=board/.test(u) && /art_seq_no=\d/.test(u) && /모집|참가자|신청/.test($('#paneName')?.textContent || '')) return `<div class="autofill-bar"><span class="lbl">${ic('star')} 모집 글:</span><button class="btn sm" data-act="rcFromPost" title="이 게시글에서 행사명·일시·정원·마감을 읽어 모집 선정 안내를 채웁니다">${ic('mail')}모집 선정 안내에 채우기</button></div>`;
    if (u.includes('NCA0020') && S.expBar) return `<div class="autofill-bar"><span class="lbl" title="${esc(S.expBar.title || '')}">${ic('star')} 지출 값 복사 · ${esc(String(S.expBar.title || '').slice(0, 24))}${String(S.expBar.title || '').length > 24 ? '…' : ''}:</span><button class="btn sm ghost" data-act="expBarClear" title="다른 건을 입력할 때는 이 값을 지우세요">이 값 삭제</button>${S.expBar.items.map(([k, v]) => `<button class="btn sm" data-act="copy" data-v="${esc(v)}" title="${esc(v)}">${esc(k)}</button>`).join('')}<span class="muted u-fs-12px">결의서입력에서 [결재상신]은 직접 누르세요</span></div>`;
    
    if (isMail) {
      // 답장 쓰기 화면이면 바로 넣고, 읽기 화면이면 고른 메일의 답장 화면을 이 창에 연 뒤 넣는다.
      const compose = isMailCompose(u);
      if (compose ? /mailKind=(plain|link|fw|fwd)(&|$)/.test(u) : !paneMailRef()) return ''; // 새 메일·전달에는 "보내주신 … 건" 회신문이 맞지 않는다
      return `<div class="autofill-bar"><span class="lbl">${ic('star')} ${compose ? '회신 자동 기입:' : '답장 화면을 열고 회신문 넣기:'}</span><button class="btn sm primary" data-act="autoFillMail" data-v="ai" title="메일 본문을 읽어 맞춤 초안을 씁니다. AI를 쓸 수 없으면 간결한 기본 문안을 넣습니다">${ic('mail')}답장 초안 작성</button><button class="btn sm" data-act="autoFillMail" data-v="confirm">${ic('mail')}확인 회신문</button><button class="btn sm" data-act="autoFillMail" data-v="submit">${ic('mail')}자료 제출 회신문</button><button class="btn sm" data-act="autoFillMail" data-v="extend">${ic('mail')}기한 연장 요청</button></div>`;
    }
    if (isDraft) {
      return `<div class="autofill-bar"><span class="lbl">${ic('star')} 새로 쓰기 (내 결재문서 패턴):</span><button class="btn sm primary" data-act="quickDraft" data-t="result">${ic('doc')}결과보고(계획서 선택)</button><button class="btn sm" data-act="quickDraft" data-t="plan">${ic('doc')}계획서</button><button class="btn sm" data-act="quickDraft" data-t="goods">${ic('doc')}물품구입</button></div>`;
    }
    if (isAtt) {
      return `<div class="autofill-bar"><span class="lbl">${ic('star')} 신청서 채우기:</span><button class="btn sm" data-act="quickAtt" data-t="trip">출장</button><button class="btn sm" data-act="quickAtt" data-t="leave">휴가</button><button class="btn sm" data-act="quickAtt" data-t="overtime">시간외·휴일근무</button><button class="btn sm ghost" data-act="autoFillAtt">대체휴무 사유 복사</button></div>`;
    }
    return '';
  }

  // v1.11.0: 노트북(세로 900px 미만) 원문 틀에서는 전자결재 문서 본문이 150px 남짓만 보였다. 첨부 목록(약 170px)을 한 번 접어 본문을 두 배로 보이게 한다.
  function roomyDocFrame(f, u) {
    if (!/MicroModuleCode=ea/.test(u)) return;
    let tries = 0;
    const tick = () => {
      if (!f.isConnected || S.pane.url !== u || ++tries > 20) return;
      if (f.getBoundingClientRect().height >= 760) return;
      try {
        const acc = f.contentDocument && f.contentDocument.querySelector('#accordionSingle');
        if (!acc) { setTimeout(tick, 300); return; }
        if (/Accordion2_opened/.test(acc.className)) { const h = acc.querySelector('[class*="OBTAccordion2_accordion"]'); if (h) h.click(); }
      } catch {}
    };
    if (typeof setTimeout === 'function') setTimeout(tick, 300);
  }

  // 좁은 창: 결재 문서·메일 원문·게시글·첨부 미리보기는 정해진 폭보다 좁으면 오른쪽이 잘린다. 처리 창 안에서만 줄여 보이고(55%까지), 더 좁으면 가운데(종이 여백 안쪽)부터 보인다.
  // 메일 쓰기·새 기안은 자동 입력이 화면 위치를 쓰므로 그대로 둔다.
  const paneDocNeed = u => /SynapDocViewServer|ecm001A07/i.test(u) ? 940 : /MicroModuleCode=ea/.test(u) && /diKeyCode=\w/.test(u) ? 860 : (/MicroModuleCode=mail/.test(u) && /muid=/.test(u) && !isMailCompose(u)) || /art_seq_no=\d/.test(u) ? 680 : 0;
  function fitPaneDoc(f, u) {
    const need = paneDocNeed(u), box = f.parentElement;
    if (!need || !box || typeof ResizeObserver !== 'function') return;
    let last = 0;
    const ro = new ResizeObserver(() => {
      if (!f.isConnected) { ro.disconnect(); return; }
      const w = box.clientWidth; if (!w || w === last || f.hidden) return;
      last = w;
      const s = Math.min(1, Math.max(.55, w / need)), over = need !== 940 && s * need > w + 8;
      f.style.zoom = s < 1 ? String(s) : ''; f.style.width = over ? need + 'px' : '100%';
      box.scrollLeft = over ? (s * need - w) / 2 : 0;
    });
    ro.observe(box);
    if (need === 940) fitViewerPage(f);
  }
  // 첨부 뷰어는 문서를 창보다 몇 배 크게 여는 때가 있다. 크기가 멈춘 뒤에도 첫 쪽이 창보다 8% 넘게 크면 뷰어의 [축소]를 누른다(더 줄지 않으면 멈춘다).
  function fitViewerPage(f) {
    let tries = 0, before = 0, seen = '';
    const tick = () => {
      if (!f.isConnected || ++tries > 40) return;
      try {
        const d = f.contentDocument, area = d.querySelector('#contents'), page = d.querySelector('#page-area0 img'), out = d.querySelector('#controlbar-zoomout-btn'), w = page ? page.getBoundingClientRect().width : 0;
        if (w && area && out) {
          const now = w + '/' + area.clientWidth;
          if (now !== seen) { seen = now; setTimeout(tick, 500); return; }
          if (w <= area.clientWidth * 1.08 || w === before) { area.scrollLeft = (w - area.clientWidth) / 2; return; }
          before = w; out.click(); setTimeout(tick, 900); return;
        }
      } catch {}
      setTimeout(tick, 400);
    };
    setTimeout(tick, 400);
  }

  // v1.14.0: 그룹웨어 전체 화면(일정 등 팝업이 아닌 화면)은 최소 너비가 처리 창보다 조금 넓어(1232 > 1138px) 오른쪽 등록 창이 잘렸다.
  // 넘친 정도가 20% 이내면 처리 창 안에서만 화면 배율을 줄여 한눈에 들어오게 한다. 그룹웨어 자료는 바꾸지 않는다.
  function fitFrameWidth(f, u) {
    if (/#\/?popup\?/.test(u)) return;
    let tries = 0;
    const tick = () => {
      if (!f.isConnected || S.pane.url !== u || ++tries > 12) return;
      try {
        const d = f.contentDocument, cw = f.getBoundingClientRect().width;
        if (!d || !cw) { setTimeout(tick, 400); return; }
        let need = 0; d.querySelectorAll('div,main,section').forEach(e => { if (e.clientWidth > 600 && e.scrollWidth > e.clientWidth + 8 && /auto|scroll/.test(getComputedStyle(e).overflowX)) need = Math.max(need, e.scrollWidth / e.clientWidth); });
        if (!need) { setTimeout(tick, 600); return; }
        if (need <= 1.25) { d.documentElement.style.zoom = String(Math.floor(100 / need) / 100); }
      } catch {}
    };
    if (typeof setTimeout === 'function') setTimeout(tick, 800);
  }
