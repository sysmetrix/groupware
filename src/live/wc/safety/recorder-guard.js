// GW 비서 · 반복 작업 기록기 가운데 본 번들에 늘 있는 것: 위험 단추 판정, 저장해 둔 작업 목록, 찾기 목록의 '작업 실행'.
// 기록·실행·화면(recorder-target/recorder/recorder-view/recorder-run/recorder-actions)은 처음 쓸 때 받는 묶음에 있다(docs/engineering/policy-chunk.md).
// 묶음을 아직 받지 못했어도 위험 단추 판정과 저장한 작업 목록은 빠지지 않는다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  // ---------- 위험 단추 ----------
  const REC_DANGER = /^(?:(?:결재\s*상신|결재상신|상신하기|상신|결재|결재요청|승인요청|일괄결재|임시저장|저장|보관|보내기|발송|회수|삭제|삭제하기|승인|반려|전결|대결|전송|폐기|기안|접수|배부|제출|확정|신청완료|추가신청|신청취소|신청|등록)(?:\(\w+\))?|(?:.*(?:결재\s*상신|결재상신|상신하기|임시저장|일괄결재|승인요청|결재요청|신청완료|신청취소|삭제하기|문서발송|전체삭제|최종승인|최종결재|폐기하기|회수하기|반려하기|발송하기|전송하기|제출하기|저장하기).*)|(?:상신|발송|삭제|폐기|회수|반려|제출|승인)\(\d+건?\))$/;
  // '선택 삭제', '저장 후 닫기'처럼 앞뒤에 말이 붙은 단추도 묻는다. 아닌 것까지 묻는 쪽이 안전하다.
  const REC_RISKY = /(?:상신|결재|삭제|발송|전송|보내기|제출|승인|반려|회수|저장|확정|신청|등록|접수|폐기)(?:하기)?(?:\(\d+건?\))?$|^(?:상신|결재|삭제|발송|전송|제출|승인|반려|회수|저장|확정|등록|폐기)(?:후|및|하고)/;
  // '삭제하시겠습니까?' 같은 물음의 [확인]도 되돌릴 수 없는 단추다. '저장되었습니다'의 [확인]은 아니다.
  const REC_ASKING = /(?:상신|결재|삭제|발송|전송|제출|승인|반려|회수|저장|확정|신청|등록|접수|폐기|취소|초기화|변경|적용|종료)[^.?!]{0,14}(?:하시겠|시겠습니까|할까요|하겠습니까|됩니다|합니다)/;
  const rNorm = s => (s || '').replace(/\s+/g, ' ').trim();
  const rVisible = el => !!(el && el.isConnected && el.getClientRects().length > 0);
  const recRisk = label => { const t = String(label || '').replace(/\s+/g, ''); return !!t && (REC_DANGER.test(t) || (t.length <= 20 && REC_RISKY.test(t))); };
  const recInner = b => (b.querySelectorAll ? [...b.querySelectorAll('img[alt],[title],[aria-label]')].slice(0, 5).map(x => x.alt || x.title || x.getAttribute('aria-label')) : []);
  const REC_NOTICE = /매뉴얼|재안내|다시\s*(?:보지|안내|표시)|오늘\s*하루|공지/;
  const REC_DIALOG = '[class*="OBTConfirm"],[class*="OBTAlert"],.obtdialog,._isDialog,[role="dialog"],[role="alertdialog"]';
  const recDialogText = el => { const d = el.closest && el.closest(REC_DIALOG); return d ? rNorm(d.innerText) : ''; };
  // names: 단추의 글자·aria-label·title. 긴 창은 물음이 대개 앞이나 끝에 있어 두 곳을 본다.
  const recYes = names => [].concat(names).some(x => /^(?:확인|예|네|계속|진행|적용|ok|yes)$/i.test(rNorm(x)));
  const recAsking = (names, text) => { if (!recYes(names)) return ''; const t = text.length > 800 ? `${text.slice(0, 400)} ${text.slice(-400)}` : text; return (REC_ASKING.exec(t) || [])[0] || ''; };
  // 클릭 대상(버튼) 이름을 글자, 값, aria-label, title 어디서든 찾아 위험 여부를 판단한다.
  const recDanger = el => {
    const b = (el.closest && el.closest(GW_SEL.clickable)) || el;
    const hit = [b.innerText, b.value, b.getAttribute && b.getAttribute('aria-label'), b.title, ...recInner(b)].map(x => rNorm(x).replace(/\s+/g, '')).find(recRisk);
    if (hit) return hit;
    const names = [b.innerText, b.value, b.getAttribute && b.getAttribute('aria-label'), b.title], text = recDialogText(b), name = names.map(rNorm).find(Boolean) || '확인', ask = recAsking(names, text);
    if (ask) return `${name}(${ask}…)`;
    // 무엇을 묻는지 알 수 없는 확인창([취소]가 함께 있는 창)의 [확인]도 사람에게 묻는다. 매뉴얼·공지 안내창은 빼고.
    const box = b.closest && b.closest('[class*="OBTConfirm"], [role="alertdialog"]');
    return box && recYes(names) && !REC_NOTICE.test(text) ? `${name}(${text.slice(0, 30)}…)` : '';
  };

  // ---------- 저장한 작업 ----------
  const macroLoad = () => { const m = store.get('macros', []); return (Array.isArray(m) ? m : []).filter(x => x && Array.isArray(x.steps)).map((x, i) => (x.id ? x : {...x, id: 'old' + i})); };
  const macroSave = m => store.set('macros', m);
  function recCommands() { return allowed('recorder') ? [{label: '반복 작업 기록기', run: () => openRecorder(), words: '매크로 기록 녹화 재생 자동 입력'}, ...macroLoad().slice(0, 30).map(m => ({label: `작업 실행: ${m.name}`, run: () => recPrep(m.id), words: '반복 작업 기록 재생'}))] : []; }
