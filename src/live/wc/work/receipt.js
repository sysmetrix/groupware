  // 접수는 준비만 한다. 최종 확인과 기존 값 교체는 절대 자동 실행하지 않는다.
  function receiptGridCompletion(members) {
    let count = 0;
    return rows => {
      const same = rows.length === members.length && rows.every((x, i) => String(x.empSeq || '') === members[i][0] && String(x.empName || '').trim() === members[i][1] && String(x.klUserType || '') === members[i][2] && String(x.klUserTypeName || '').trim() === members[i][3]);
      count = same ? count + 1 : 0;
      return count >= 3 ? rows : null;
    };
  }
  function receiptBinderGuard(check, getDialog, receipt, field, binder, line) {
    check();
    const currentBinder = field(receipt, '기록물철'), currentLine = field(receipt, '결재라인');
    if (getDialog('편철접수') !== receipt || currentBinder?.inp !== binder.inp || currentLine?.inp !== line.inp || binder.inp.value !== '' || line.inp.value !== '') throw new Error('기록물철 선택 중 접수창 또는 입력값이 변경되었습니다');
  }
  let receiptRun = null;
  async function prepareMyReceipt(url, docId) {
    if (receiptRun) { toast('접수 준비가 이미 진행 중입니다.'); return; }
    const run = receiptRun = {}, owner = currentKey;
    let f, d, w, touched = false, interrupted = false;
    const inputEvents = ['pointerdown', 'mousedown', 'keydown', 'input', 'change'];
    const watched = new Set();
    const text = el => String(el?.innerText ?? el?.textContent ?? '').trim();
    const visible = el => { if (!el || !el.isConnected) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    const userInput = e => { if (e.isTrusted) interrupted = true; };
    const watch = target => { if (!target || watched.has(target)) return; watched.add(target); for (const name of inputEvents) target.addEventListener(name, userInput, true); };
    const live = () => receiptRun === run && !interrupted && f?.isConnected && $('#frame iframe') === f && f.contentDocument === d && f.contentWindow === w && S.pane.url === url && S.sel?.kind === 'myReceipt' && S.sel.docId === docId && owner === currentKey && owner === getUserKey();
    const check = () => { if (!live()) throw new Error('화면·계정이 바뀌었거나 직접 조작하여 중단했습니다'); };
    const one = (root, selector, label) => { const a = [...root.querySelectorAll(selector)].filter(e => visible(e) && (!label || text(e) === label)); return a.length === 1 ? a[0] : null; };
    const dialog = title => { const a = [...d.querySelectorAll(GW_SEL.dialogContent)].filter(e => visible(e) && one(e, 'h1', title)); return a.length === 1 ? a[0] : null; };
    const field = (dlg, label) => { const th = one(dlg, 'th', label); const td = th?.nextElementSibling; const inp = td && one(td, 'input'); const btn = td && one(td, 'button'); return inp && btn ? {inp, btn} : null; };
    const press = el => { check(); for (const type of ['mousedown', 'mouseup', 'click']) { check(); el.dispatchEvent(new w.MouseEvent(type, {bubbles: true, cancelable: true, view: w, button: 0})); } };
    const observe = async (fn, timeout = 5000) => { const x = await waitFor(() => { check(); return fn(); }, timeout); check(); return x; };
    try {
      watch(document);
      toast('접수 화면을 준비 중입니다. 직접 조작하면 자동 준비를 중단합니다.');
      for (let i = 0; i < 60; i++) {
        if (interrupted || receiptRun !== run || S.pane.url !== url || S.sel?.docId !== docId || owner !== currentKey || owner !== getUserKey()) throw new Error('화면 또는 계정이 변경되었습니다');
        f = $('#frame iframe');
        try { d = f?.contentDocument; w = f?.contentWindow; watch(d); } catch { d = null; }
        if (d?.body && w && d.readyState !== 'loading' && d.location.href !== 'about:blank' && one(d, '.topBtn', '편철접수')) break;
        await wait(200);
      }
      if (!d?.body || !w || d.location.href === 'about:blank' || !one(d, '.topBtn', '편철접수')) throw new Error('원문 화면을 열지 못했습니다');
      check();
      if (dialog('편철접수')) throw new Error('이미 열린 접수창이 있어 건드리지 않았습니다');
      const start = await observe(() => one(d, '.topBtn', '편철접수'), 12000);
      if (!start) throw new Error('편철접수 버튼을 유일하게 찾지 못했습니다');
      check(); start.click();
      const receipt = await observe(() => dialog('편철접수'));
      if (!receipt) throw new Error('편철접수 창을 확인하지 못했습니다');
      const docRows = await observe(() => { const found = [...receipt.querySelectorAll('.tableBody .tr')].filter(visible); return found.length ? found : null; });
      if (!docRows || docRows.length !== 1) throw new Error('접수 문서가 한 건이 아니어서 중단했습니다');
      const cells = [...docRows[0].querySelectorAll(':scope > .td')];
      const kind = cells.length === 6 ? text(cells[5]) : '';
      const binderName = kind === '관외접수' ? '접수문서(외부)' : kind === '관내접수' ? '접수문서(내부)' : '';
      if (!binderName) throw new Error('접수유형을 관내 또는 관외접수로 확정하지 못했습니다');
      const binder = field(receipt, '기록물철'), line = field(receipt, '결재라인');
      if (!binder || !line) throw new Error('기록물철 또는 결재라인 입력칸을 유일하게 찾지 못했습니다');
      if (binder.inp.value.trim() || line.inp.value.trim()) throw new Error('이미 입력된 기록물철 또는 결재라인이 있어 변경하지 않았습니다');
      check(); touched = true; binder.btn.click();
      if (typeof markPaneDirty === 'function') markPaneDirty(f);
      if (typeof attPickBinder !== 'function') throw new Error('기록물철 선택 기능을 사용할 수 없습니다');
      const beforeBinderApply = () => receiptBinderGuard(check, dialog, receipt, field, binder, line);
      if (!await attPickBinder(d, binder.inp, binderName, visible, check, '일반행정', beforeBinderApply)) throw new Error('기록물철 반영을 확인하지 못했습니다');
      check();
      if (!receipt.isConnected || line.inp.value.trim() || binder.inp.value.trim().replace(/\s*\(\d+년\)$/, '') !== binderName) throw new Error('접수창의 값이 바뀌어 중단했습니다');
      line.btn.click();
      const lineDlg = await observe(() => dialog('결재라인지정'));
      if (!lineDlg) throw new Error('결재라인 창을 확인하지 못했습니다');
      const tab = one(lineDlg, 'button', '내결재라인');
      if (!tab) throw new Error('내결재라인 탭을 찾지 못했습니다');
      check(); tab.click();
      const basic = await observe(() => one(lineDlg, 'button', '기본'));
      if (!basic) throw new Error('기본 결재라인을 유일하게 찾지 못했습니다');
      press(basic);
      if (!/OBTTreeView_focused__/.test(String(basic.className || ''))) throw new Error('기본 결재라인 선택을 확인하지 못했습니다');
      const basicMembers = () => {
        const key = Object.keys(basic).find(k => k.startsWith('__reactInternalInstance$') || k.startsWith('__reactFiber$'));
        let f = key && basic[key], item;
        for (let i = 0; f && i < 30; i++, f = f.return) {
          const candidate = f.memoizedProps?.item;
          if (candidate?.gbn === 'group' && candidate.giGroupName === '기본' && Array.isArray(candidate.children)) { item = candidate; break; }
        }
        if (!item || item.children.length < 2 || item._childrenCount !== item.children.length || item.collapsed || item.children.some((r, i) => r.gbn !== 'u' || !r.giUserKey || !r.giEmpName || !r.klUserType || !r.klUserTypeName || Number(r.giSeqNum) !== i + 1)) throw new Error('기본 결재선 전체 구성을 확인하지 못했습니다');
        const members = item.children.map(r => [String(r.giUserKey), String(r.giEmpName).trim(), String(r.klUserType), String(r.klUserTypeName).trim()]);
        if (new Set(members.map(r => r[0])).size !== members.length) throw new Error('기본 결재선에 중복 결재자가 있습니다');
        return members;
      };
      const members = await observe(() => { try { return basicMembers(); } catch { return null; } });
      if (!members) throw new Error('기본 결재선 전체 구성을 확인하지 못했습니다');
      const memberSignature = JSON.stringify(members);
      const gridRows = () => {
        const grids = [...lineDlg.querySelectorAll('[class*="OBTListGrid_grid__"]')].filter(visible);
        if (grids.length !== 1) throw new Error('결재자 그리드를 유일하게 찾지 못했습니다');
        const rows = grids[0].gridView?.getDataSource?.()?.getJsonRows?.();
        if (!Array.isArray(rows)) throw new Error('결재자 그리드 데이터를 읽지 못했습니다');
        return rows;
      };
      const before = await observe(() => { try { const r = gridRows(); return r.length ? r : null; } catch { return null; } });
      if (!before || before.length !== 1 || before[0].klUserTypeName !== '기안' || !before[0].empSeq || !before[0].empName) throw new Error('기본 기안자 외 결재자가 있어 변경하지 않았습니다');
      const arrows = [...lineDlg.querySelectorAll('button')].filter(b => visible(b) && b.querySelector('img[src*="ic_arrow_right_01_m_normal"]'));
      if (arrows.length !== 1) throw new Error('결재선 불러오기 버튼을 찾지 못했습니다');
      check(); arrows[0].click();
      const completed = receiptGridCompletion(members);
      const rows = await observe(() => {
        if (dialog('편철접수') !== receipt || dialog('결재라인지정') !== lineDlg || JSON.stringify(basicMembers()) !== memberSignature) throw new Error('기본 결재선 또는 접수창이 변경되었습니다');
        return completed(gridRows());
      });
      if (!rows) throw new Error('기본 결재선 전체가 로딩되지 않았습니다');
      const ids = new Set();
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i], id = String(r.empSeq || ''), name = String(r.empName || '').trim(), type = String(r.klUserTypeName || '').trim();
        if (!id || !name || !type || /[\[\],]/.test(name + type) || ids.has(id) || Number(r.klNO) !== i + 1 || Number(r.klSeqNum) !== i + 1) throw new Error('결재자 또는 순서를 확정하지 못했습니다');
        ids.add(id);
      }
      if (rows[0].empSeq !== before[0].empSeq || rows[0].klUserTypeName !== '기안') throw new Error('기안자가 변경되어 중단했습니다');
      const expected = rows.map(r => `[${String(r.klUserTypeName).trim()}]${String(r.empName).trim()}`).join(',');
      const stable = JSON.stringify(rows.map(r => [r.empSeq, r.empName, r.klUserTypeName, r.klNO, r.klSeqNum]));
      const apply = one(lineDlg, 'button', '반영');
      if (!apply || dialog('편철접수') !== receipt || dialog('결재라인지정') !== lineDlg || field(receipt, '결재라인')?.inp !== line.inp || line.inp.value.trim() || JSON.stringify(basicMembers()) !== memberSignature || JSON.stringify(gridRows().map(r => [r.empSeq, r.empName, r.klUserTypeName, r.klNO, r.klSeqNum])) !== stable) throw new Error('결재라인이 변경되어 중단했습니다');
      check(); apply.click();
      const applied = await observe(() => !visible(lineDlg) && field(receipt, '결재라인')?.inp.value.trim());
      if (!applied || applied.replace(/\s/g, '') !== expected.replace(/\s/g, '')) throw new Error('반영된 결재자 또는 순서가 그리드와 일치하지 않습니다');
      if (field(receipt, '기록물철')?.inp.value.trim().replace(/\s*\(\d+년\)$/, '') !== binderName) throw new Error('기록물철이 변경되었습니다');
      toast('기록물철과 기본 결재라인 준비를 마쳤습니다. 최종 접수는 실행하지 않았습니다.');
    } catch (e) {
      if (receiptRun === run) toast(`접수 자동 준비 중단: ${e.message || '화면 확인 필요'}. ${touched ? '열린 창의 입력값을 확인하세요. ' : ''}최종 접수는 실행하지 않았습니다.`);
    } finally {
      for (const target of watched) for (const name of inputEvents) target.removeEventListener(name, userInput, true);
      if (receiptRun === run) receiptRun = null;
    }
  }
