// GW 비서 · 메일 처리 창: 본문 그림 읽기, 메일 상세 읽기, 첨부 내려받기, 메일 처리 창 그리기, 읽어 온 본문 기억.
// work/detail-pane.js 에서 옮겼다(v1.172, 파일 길이 기준 600줄). 함수 선언만 있어 순서와 무관하게 쓸 수 있다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  // Pictures inside the body (signatures, pasted images) need the login, which the script-less body frame cannot send.
  // Read them once here and hand them over as data. A failure only leaves that picture out.
  async function loadMailInline(html) {
    const urls = R.mailInlineImageUrls(html, location.origin);
    const got = {};
    if (!urls.length) return got;
    let budget = 12 * 1048576, next = 0;
    const until = Date.now() + 6000;
    // 한 번에 네 개씩만 읽고, 정한 시간이나 용량을 넘기면 더 시작하지 않는다.
    const worker = async () => {
      while (next < urls.length && Date.now() < until && budget > 0) {
        const u = urls[next++];
        try { const d = await GW.mailInlineImage(u); if (d.length <= budget) { budget -= d.length; got[u] = d; } } catch {}
      }
    };
    await Promise.race([Promise.all([worker(), worker(), worker(), worker()]), new Promise(done => setTimeout(done, 6500))]);
    return {...got};
  }
  // Attachments: read once for mails already read (no state change); unread mails need consent.
  async function loadMailDetail(m, allowMarkRead = false) {
    S.mailDet = S.mailDet || {}; S.mailDetBusy = S.mailDetBusy || {};
    if (S.mailDet[m.uid] && !S.mailDet[m.uid].error) return S.mailDet[m.uid];
    if (S.mailDetBusy[m.uid]) return S.mailDetBusy[m.uid];
    const owner = currentKey, epoch = S.apEpoch, busy = S.mailDetBusy;
    const request = Promise.resolve().then(async () => {
      try {
        const r = await GW.mailDetail({uid: m.uid, seen: m.seen === true, allowMarkRead});
        if (r && r.html && typeof loadMailInline === 'function') r.inline = await loadMailInline(r.html);
        if (owner !== currentKey || epoch !== S.apEpoch) return r;
        S.mailDet[m.uid] = r;
        // 본문과 그림을 들고 있으므로 오래된 것부터 비운다(다시 고르면 다시 읽는다. 이미 읽은 메일이라 상태는 바뀌지 않는다).
        for (const old of Object.keys(S.mailDet).slice(0, -30)) if (old !== String(m.uid)) delete S.mailDet[old];
        if (allowMarkRead) { m.seen = true; if (typeof renderMain === 'function') renderMain(); } // 목록의 안 읽음 표시와 개수도 바로 맞춘다
        return r;
      } catch (e) {
        if (owner !== currentKey || epoch !== S.apEpoch) return {error: e.message};
        S.mailDet[m.uid] = {error: e.message};
        return S.mailDet[m.uid];
      } finally {
        if (busy[m.uid] === request) delete busy[m.uid];
        if (owner === currentKey && epoch === S.apEpoch && S.sel && (S.sel.uid === m.uid || (S.sel.key || '').endsWith(':' + m.uid))) renderPane();
      }
    });
    busy[m.uid] = request;
    return request;
  }
  // The groupware's own document viewer (HWP·PDF·엑셀 등), same request the mail read view makes.
  async function downloadMailFile(uid, i, btn) {
    const c = S.mailDet && S.mailDet[uid];
    const f = c && c.files[i];
    if (!f) return false;
    if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spin"></span> 받는 중'; }
    try {
      const blob = await GW.mailAttachment({uid, sn: f.sn, account: c.account});
      GW.saveBlob(blob, f.name);
      if (btn) { btn.innerHTML = `${ic('check')}받음`; }
      return true;
    } catch (e) {
      if (btn) { btn.disabled = false; btn.innerHTML = `${ic('down')}다시 받기`; }
      toast(`"${f.name}"${typeof R === 'object' && R && typeof R.cuJosa === 'function' ? R.cuJosa(String(f.name), '을를').slice(-1) : '을(를)'} 받지 못했습니다: ${e.message}. "메일 원문 열기"에서 받을 수 있습니다.`);
      return false;
    }
  }
  function mailFilesBox(m) {
    S.mailDet = S.mailDet || {};
    const c = S.mailDet[m.uid];
    if (!c) {
      // v1.98.4: 안 읽은 메일도 창을 열면 같은 방식으로 본문을 바로 보인다(그룹웨어 원래 화면처럼 이때 읽음으로 바뀐다). 예전에는 버튼을 눌러야 해서 메일마다 모양이 달랐다.
      setTimeout(() => loadMailDetail(m, !m.seen), 0);
      return `<div class="sec"><div class="sh">${ic('mail')}본문·첨부파일</div><div class="sk"></div><div class="sk" style="width:70%"></div></div>`;
    }
    if (c.error) return `<div class="sec"><div class="sh">${ic('clip')}첨부파일</div><div class="box errb u-mt-0">본문과 첨부를 불러오지 못했습니다(${esc(c.error)}). <button class="btn sm" data-act="mailDetailRetry" data-uid="${esc(m.uid)}" data-box="${esc(m.box)}">다시 시도</button></div></div>`;
    const n = c.files.length + c.bigFiles.length;
    const fileRow = (name, size, btn) => `<div class="file"><span class="ext ${esc(extOf(name))}">${esc((extOf(name) || 'file').toUpperCase().slice(0, 4))}</span><div class="nm"><b title="${esc(name)}">${esc(name)}</b><span>${esc(size)}</span></div>${btn}</div>`;
    const rows = [
      ...c.files.map((f, i) => fileRow(f.name, kb(f.size), `${c.account ? `<button class="btn sm ghost" data-act="pvFile" data-uid="${esc(m.uid)}" data-i="${i}" title="내려받지 않고 바로 보기">${ic('eye')}미리보기</button>` : ''}<button class="btn sm" data-act="dlFile" data-uid="${esc(m.uid)}" data-i="${i}">${ic('down')}받기</button>`)),
      ...c.bigFiles.map(f => fileRow(f.name, `${f.size} · 대용량${c.bigUntil ? ` · ${c.bigUntil}까지 받을 수 있음` : ''}`, (paneUrlSafe(f.href) ? `<a class="btn sm" href="${esc(paneUrlSafe(f.href))}" target="_blank" rel="noopener">${ic('down')}받기</a>` : ''))),
    ];
    if (!n) return '';
    return `<div class="sec"><div class="sh">${ic('clip')}첨부파일 ${n}개${c.files.length > 1 ? `<button class="btn sm u-ml-auto" data-act="dlAll" data-uid="${esc(m.uid)}">${ic('down')}모두 받기</button>` : ''}</div><div class="files">${rows.join('')}</div></div>`;
  }
  function mailPane(m, action, why) {
    if (!m) return {title: action ? action.title : '메일', url: S.a.mail.url, body: actsFor(S.a.mail.url, {key: action && action.key, title: '받은메일함', primaryLabel: '받은메일함 열기'})};
    // [안읽음]으로 되돌린 메일을 다시 열면 들고 있던 본문을 버리고 새로 읽는다(그때 그룹웨어에도 다시 읽음으로 남는다).
    const kept = S.mailDet && S.mailDet[m.uid];
    if (kept && kept.unreadSel && kept.unreadSel !== S.sel) { delete S.mailDet[m.uid]; m.seen = false; }
    const ur = m.seen ? '' : 'data-unread="1" data-what="메일"';
    const c = S.mailDet && S.mailDet[m.uid];
    const ready = !!(c && !c.error);
    if (m.stub && ready) { m.subject = m.subject || c.subject; m.from = m.from || c.from; m.date = m.date || c.date || ''; m.seen = !c.unreadSel; }
    const people = s => String(s || '').replace(/<[^>]+>/g, '').replace(/\s*,\s*/g, ', ').trim();
    const clip = s => s.length > 90 ? s.slice(0, 90) + '…' : s;
    const to = ready ? people(c.to) : '', cc = ready ? people(c.cc) : '';
    const mailUrl = (c && c.readUrl) || (action && action.url) || S.a.mail.url;
    // 본문은 처리 창 아래쪽의 스크립트가 막힌 틀에 원래 모양대로 싣는다. 문서는 한 번만 만들어 둔다.
    if (ready && !c.view) c.view = R.mailBodyDoc({html: c.html, plain: c.plain || c.text, inline: c.inline, origin: location.origin});
    const view = ready ? c.view : null;
    const notes = view ? [c.wasUnread && !m.stub ? '안 읽은 메일이라 열면서 그룹웨어에서 읽음으로 바뀌었습니다.' : '', view.tooLong || c.htmlTooLong ? '본문이 너무 길어 글자만 보여 드립니다. 원래 모양은 원문 화면에서 확인하세요.' : '', view.missing ? `본문 그림 ${view.missing}개를 불러오지 못했습니다. 원문 화면에서 확인하세요.` : ''].filter(Boolean) : [];
    const state = [m.stub && !ready ? '' : m.seen ? '읽음' : '안 읽음', m.answered ? '답장함' : '', m.forwarded ? '전달함' : ''].filter(Boolean).join(' · ');
    const kv = `<div class="kv"><b>보낸 사람</b><span>${esc(m.from)} <span class="muted">${esc(m.fromEmail)}</span></span>${to ? `<b>받는 사람</b><span title="${esc(to)}">${esc(clip(to))}</span>` : ''}${cc ? `<b>참조</b><span title="${esc(cc)}">${esc(clip(cc))}</span>` : ''}<b>받은 시각</b><span>${esc(String(m.date || '').slice(0, 16))}${state ? ' · ' + state : ''}</span></div>`;
    const sm = ready ? ' sm' : '';
    const replyBtn = `<button class="btn${sm} ${ready ? 'primary' : ''}" data-act="openUrl" data-url="${esc(GW.links.compose('re', m))}" data-title="답장: ${esc(m.subject)}" ${ur} title="받는 사람·제목이 채워진 답장 창이 열립니다. 실제 발송은 그 창에서 보내기를 눌러야 처리됩니다.">${ic('mail')}답장 쓰기</button>`;
    const reply = `<button class="btn${sm}" data-act="openUrl" data-url="${esc(GW.links.compose('reall', m))}" data-title="전체 답장: ${esc(m.subject)}" ${ur}>전체 답장</button><button class="btn${sm}" data-act="openUrl" data-url="${esc(GW.links.compose('fw', m))}" data-title="전달: ${esc(m.subject)}" ${ur}>전달</button>`;
    const draftBtn = `<button class="btn${sm}" data-act="mailToDraft" data-uid="${esc(m.uid)}" title="메일 내용을 바탕으로 기안문 서식을 결재 직전 상태로 자동 완성합니다">${ic('doc')}${ready ? '메일로 기안' : '이 메일로 기안문 작성'}</button>`;
    const flowBtn = relatedQ(m.subject) ? `<button class="btn${sm}" data-act="paneCaseFlow" data-q="${esc(relatedQ(m.subject))}" title="같은 사안의 문서·메일을 시간순으로 모아 봅니다">${ready ? '' : ic('doc')}사안 흐름</button>` : '';
    const moreBtn = action ? `${typeof doneBtnHtml === 'function' ? doneBtnHtml(action, 'btn' + sm) : ''}<button class="btn${sm} icon" data-act="rowMenu" data-k="${esc(action.key)}" aria-label="더 보기">${ic('more')}</button>` : '';
    const openOrigBtn = c && c.readUrl
      ? `<button class="btn${sm} ${ready || S.pane.url === c.readUrl ? '' : 'primary'}" data-act="openUrl" data-url="${esc(c.readUrl)}" data-title="메일 원문: ${esc(m.subject)}" title="그룹웨어의 메일 화면을 이 창에 엽니다">${ic('ext')}${ready ? '원문 화면' : '원문 화면 열기'}</button>`
      : `<button class="btn${sm} ${ready ? '' : 'primary'}" data-act="mailOpenItem" data-box="${esc(m.box || '')}" data-uid="${esc(m.uid)}">${ic('ext')}${ready ? '원문 화면' : '원문 화면 열기'}</button>`;
    if (ready) return {title: m.subject || '(제목 없음)', url: mailUrl, mailBody: {key: `${m.uid}:${view.kind}:${view.doc.length}`, doc: view.doc}, body: `${why || ''}${kv}
${notes.map(t => `<div class="muted u-mt-6px u-fs-13px">${ic('alert')} ${esc(t)}</div>`).join('')}
<div class="acts">${replyBtn}${reply}${draftBtn}${flowBtn}${openOrigBtn}${moreBtn}</div>
${typeof mailToolsHtml === 'function' ? mailToolsHtml(m, c) : ''}
${mailFilesBox(m)}
<div id="caseFlow"></div>`};
    return {title: m.subject || '(제목 없음)', url: mailUrl, body: `${why || ''}${kv}
<div class="body-text open" style="max-height:120px">${esc((m.preview || '').replace(/대용량 파일첨부[\s\S]*?보관\)/, '').trim()) || '미리보기 없음'}</div>
${mailFilesBox(m)}
<div class="acts">${openOrigBtn}${replyBtn}${draftBtn}${reply}${flowBtn}${moreBtn}</div>
<div id="caseFlow"></div>
<p class="muted u-mt-10px">답장 버튼을 누르면 받는 사람·제목이 채워진 채 열리고, 실제 발송은 그룹웨어 화면에서 "보내기"를 눌러야 처리됩니다.${m.seen ? '' : ' 안 읽은 메일은 답장 창을 열 때 읽음으로 바뀔 수 있어 먼저 묻습니다.'}</p>`};
  }
