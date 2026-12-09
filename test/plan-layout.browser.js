// node scripts/e2e.mjs --script test/plan-layout.browser.js
(async () => {
  const root = document.querySelector('#bwyfgw-workcenter').shadowRoot;
  const wc = root.querySelector('.wc');
  const fixture = document.createElement('div');
  fixture.innerHTML = `<div class="modal"><section class="dlg pl-dlg"><div class="pl-grid"><div class="pl-side"><div class="pl-seg"><button class="pl-seg-btn">운영계획</button><button class="pl-seg-btn">참가계획 (교육·행사)</button></div><div class="pl-sec"><label class="pl-field"><span class="pl-lbl">기안 제목</span><input class="inp pl-inp"></label></div><div class="pl-sec"><div class="pl-sec-head"><span>참고할 기존 운영계획서</span><label class="pl-chk">기존 본문 유지</label></div><select class="inp pl-inp"><option>${'아주 긴 예시 계획서 제목 '.repeat(15)}</option></select></div><div class="pl-sec"><div class="pl-chips"><button class="pl-chip">선택 안 함</button><button class="pl-chip">아주 긴 예시 기록물철</button></div></div></div><div class="pl-preview"><div class="pl-prev-bar">기안 본문 미리보기</div><div class="pl-paper"><textarea class="pl-textarea">예시 본문</textarea></div></div></div></section></div>`;
  wc.append(fixture);
  const steps = [];
  const dlg = fixture.querySelector('.pl-dlg');
  const side = fixture.querySelector('.pl-side');
  const preview = fixture.querySelector('.pl-preview');
  for (const width of [1140, 900, 600]) {
    dlg.style.width = width + 'px';
    const s = side.getBoundingClientRect(), p = preview.getBoundingClientRect();
    const inside = [...side.children].every(el => { const b = el.getBoundingClientRect(); return b.right <= s.right + 1 && b.left >= s.left - 1; });
    steps.push({journey: '운영계획 배치', name: width + 'px 긴 제목의 입력 영역이 열 안에 표시됨', ok: inside && side.scrollWidth <= side.clientWidth + 1});
    steps.push({journey: '운영계획 배치', name: width + 'px 입력과 미리보기가 겹치지 않음', ok: s.right <= p.left + 1 || s.bottom <= p.top + 1});
  }
  fixture.remove();
  return {steps};
})();
