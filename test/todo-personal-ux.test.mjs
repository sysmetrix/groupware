import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import {todoSource} from './lib/handlers.mjs';

const chrome = [process.env.CHROME_PATH, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => p && existsSync(p));
const read = name => readFileSync(new URL('../src/live/wc/' + name, import.meta.url), 'utf8');

// 빈 프로필·로컬 HTML만 사용한다. 네트워크와 실제 저장소 없이 제품 화면 조각을 Shadow DOM에 그린다.
test('개인 목록·편집: 빈 상태, 오류 복구, 미추가 입력 보존과 키보드 포커스 (Chrome DOM)', {skip: !chrome}, () => {
  const dir = mkdtempSync(join(tmpdir(), 'todo-ux-'));
  try {
    const html = `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'"><div id="host"></div><pre id="result">pending</pre><script>
    const root = document.querySelector('#host').attachShadow({mode:'open'}), $ = s => root.querySelector(s);
    const R = {TD_IMPS:[['0','보통']], tdSortBy: a=>a, tdTimeline:()=>[], tdDoneWithin:()=>false};
    const GW = {}, HOME_ACTS = {}, S = {view:'mytodo',settings:{}}, today = ()=>'2026-12-08', ic = ()=>'', messages=[];
    const toast = s => messages.push(s), esc = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
    const closeOverlay = () => $('#overlay').replaceChildren();
    ${read('core/date-picker.js').split('  // 코드에서 값을 바꾼 뒤')[0]}
    ${todoSource()}
    ${read('todo/todo-views.js')}
    const segBar=(l,act,items)=>items.map(i=>'<button data-act="'+act+'" data-v="'+i[0]+'">'+i[1]+'</button>').join('');
    ${read('todo/river.js').split('  // ---------- 홈의 업무 현황')[0]}
    async function scenario() {
      const check = (ok, msg) => { if (!ok) throw Error(msg); };
      root.innerHTML='<div id="tdList"></div><div id="tdEd"></div><div id="overlay"></div>';
      const list = $('#tdList'), draw = () => { todoRefreshList(); return list.textContent; };
      TD.err='<가상 오류>'; check(draw().includes(TD.err) && list.querySelector('[role=alert] [data-act=tdReload]'), '첫 조회 실패/재시도');
      TD.err=''; check(draw().includes('연결하지 못했습니다') && list.querySelector('[data-act=tdReload]'), '연결 준비 전');
      GW.todoList=()=>{ throw Error('fixture must not request data'); }; R.tdFromGw=x=>x;
      draw(); check(list.querySelector('[aria-busy=true]') && !list.querySelector('[role=alert]'), '정상 로딩');
      TD.list=[]; check(draw().includes('개인 할 일이 없습니다') && list.querySelector('[role=status]'), '빈 목록');
      for (const [key,v] of [['complete',false],['cached',true],['err','가상 오류']]) {
        const prev=TD[key]; TD[key]=v; check(draw().includes('전체 목록을 확인할 수 없습니다') && !list.textContent.includes('Enter'),key); TD[key]=prev;
      }
      TD.list=[{id:'td1',title:'가상 완료',done:true}]; check(draw().includes('미완료 개인 할 일이 없습니다'), '완료 항목만 있음');
      TD.filter='all'; TD.q='없는 제목'; check(draw().includes('조건에 맞는 개인 할 일이 없습니다'), '검색 결과 없음');
      TD.q=''; TD.view='timeline'; draw();
      check(list.textContent.includes('날짜가 있는 할 일이 없습니다'),'일정표 빈 상태');
      R.tdState=()=>'done'; R.tdDoneWithin=()=>true; R.dayNumber=s=>Math.floor(Date.parse(s+'T00:00:00Z')/864e5); R.riverText=s=>String(s||'').length*13; R.riverLay=()=>({items:[],lanes:0}); TD.list=[{id:'td1',title:'가상 완료',done:true,due:'2026-12-07'}]; draw();
      const fold=list.querySelector('[data-act=rvDone]'); check(fold && !list.querySelector('.rv-i'),'완료 업무은 접어 둔다'); fold.focus(); HOME_ACTS.rvDone();
      check(list.querySelectorAll('.rv-i').length===1 && root.activeElement?.dataset.act==='rvDone' && root.activeElement.getAttribute('aria-pressed')==='true','완료 업무 펼치기와 포커스');
      TD.sel='new'; $('#tdEd').innerHTML=todoEditorHtml();
      await todoSaveEditor(); check(root.activeElement===$('#tdeTitle') && $('#tdeTitle').required && messages.at(-1).includes('제목'), '제목 검증');
      $('#tdeTitle').value='가상 할 일'; $('#tdeRep').value='m'; todoChange($('#tdeRep'));
      await todoSaveEditor(); check(root.activeElement===$('#tdeMd') && $('#tdeMd').closest('details').open,'반복 접힘 해제');
      $('#tdeMd').value='5'; await todoSaveEditor(); check(root.activeElement?.dataset.id==='tdeDue','숨은 날짜 값 대신 버튼에 포커스');
      $('#tdeRep').value=''; $('#tdeMemo').value='보존할 메모';
      for (const id of ['new','td1']) {
        TD.sel=id; TD.dirty=false; $('#tdeSub').value='추가 전 항목';
        HOME_ACTS.tdClose(); check($('#overlay [role=alertdialog]'),'저장 여부 확인');
        await HOME_ACTS.tdAskSave();
        check(TD.sel===id && root.activeElement===$('#tdeSub') && $('#tdeSub').value==='추가 전 항목' && $('#tdeMemo').value==='보존할 메모' && messages.at(-1).includes('체크리스트'), '입력 보존: '+id);
      }
    }
    scenario().then(()=>document.querySelector('#result').textContent='PASS',e=>document.querySelector('#result').textContent=e.stack);
    </script>`;
    const file = join(dir, 'fixture.html'); writeFileSync(file, html);
    const run = spawnSync(chrome, ['--headless', '--disable-gpu', '--disable-extensions', '--disable-background-networking', `--user-data-dir=${join(dir,'profile')}`, '--virtual-time-budget=1000', '--dump-dom', pathToFileURL(file).href], {encoding:'utf8', timeout:30000});
    assert.equal(run.status, 0, run.error?.message || run.stderr);
    assert.equal(run.stdout.match(/<pre id="result">([^<]*)<\/pre>/)?.[1], 'PASS');
  } finally { rmSync(dir, {recursive:true, force:true, maxRetries:5, retryDelay:200}); }
});
