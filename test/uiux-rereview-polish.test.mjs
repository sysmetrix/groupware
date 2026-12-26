// v1.102 이후 UI·UX 재검토 개선 묶음(A·B·C) 검증 테스트
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {OWNERS_SRC} from './lib/storage.mjs';

const read = p => readFileSync(new URL('../src/live/' + p, import.meta.url), 'utf8');

test('묶음 A: 사용법·코치마크·설치 문구가 현재 공간 구조(위쪽 작업창·홈·오른쪽 아래 런처)를 안내하고 구형 AI 도우미 입구를 통합한다', () => {
  const overlays = read('wc/core/overlays.js');
  const settings = read('wc/settings/report-settings.js');

  assert.doesNotMatch(overlays, /오른쪽에 내용이 나옵니다|오른쪽에 자세한 내용이 나옵니다/);
  assert.match(overlays, /문서·메일을 열고 그룹웨어 원문과 첨부 확인/);
  assert.doesNotMatch(overlays, /startCoach|COACH|data-act="coach"/);
  assert.doesNotMatch(overlays, /add\('AI 도우미'/);
  assert.doesNotMatch(overlays, /action\('openAi','AI 도우미'/);
  assert.match(overlays, /add\('AI 연결 설정'/);
  assert.match(overlays, /action\('openCmd','AI에게 말로 맡기기'/); // v1.156.0: 머리줄 AI 지시를 없애고 새로 만들기 메뉴 첫 항목으로 합쳤다

  assert.doesNotMatch(settings, /화면 위 가운데 "GW 비서" 버튼/);
  assert.match(settings, /화면 오른쪽 아래 "GW 비서" 버튼/);
});

test('묶음 A(복귀 동선): 홈 밖 화면에서 AI 지시나 대화 이동 시 이전 화면으로 한 번에 돌아가는 버튼을 제공한다', () => {
  const ui = read('wc/chat/ui.js');
  const cmd = read('wc/chat/command-console.js');
  const acts = read('wc/chat/actions.js');

  assert.match(cmd, /if \(from && typeof chatNoteFromView === 'function'\) chatNoteFromView\(from\);/);
  assert.match(acts, /chatNoteFromView\(from\)/);
  assert.match(ui, /data-act="chatReturnView"/);

  const state = {msgs: [], fromView: ''};
  const went = [];
  const ctx = {
    S: {view: 'home'},
    VIEWS: [{id: 'budget', label: '예산 집행'}],
    HOME_ACTS: {},
    chatState: () => state,
    chatMode: () => ({ready: false}),
    ic: k => `[${k}]`,
    esc: s => String(s),
    go: v => went.push(v),
  };
  const fnBlock = ui.slice(ui.indexOf('  function chatNoteFromView('), ui.indexOf('  function chatView()'));
  const retLine = ui.match(/  HOME_ACTS\.chatReturnView = [^\n]+/)[0];
  vm.runInNewContext(`${fnBlock}\n${retLine}\nthis.note = chatNoteFromView; this.acts = chatHeadActsHtml;`, ctx);

  assert.doesNotMatch(ctx.acts(), /chatReturnView/);
  ctx.note('budget');
  assert.match(ctx.acts(), /data-act="chatReturnView"[^>]*>\[back\]<span>예산 집행 화면으로<\/span>/);
  ctx.HOME_ACTS.chatReturnView();
  assert.deepEqual(went, ['budget']);
  assert.equal(state.fromView, '');
});

test('묶음 B-1: 상단 작업창(#pane) 크게 보기 토글(paneTall)과 닫기·화면 이동 시 초기화', () => {
  const paneSrc = read('wc/work/detail-pane.js');
  const actSrc = read('wc/work/actions.js');
  const viewsSrc = read('wc/core/views.js');

  assert.match(paneSrc, /data-act="paneTall"/);
  assert.match(paneSrc, /pane\.classList\.toggle\('tall', !!\(S\.pane\.tall && mode !== 'summary'\)\)/);
  assert.match(paneSrc, /S\.pane\.url = ''; S\.pane\.expanded = false; S\.pane\.tall = false; S\.pane\.extract = null;/);
  assert.match(actSrc, /HOME_ACTS\.paneTall = \(\) => \{ S\.pane\.tall = !S\.pane\.tall; renderPane\(\); if \(!S\.pane\.tall\) keepPaneContext\(\);/);
  assert.match(actSrc, /HOME_ACTS\.closePane = [^\n]*S\.pane\.tall = false;/);
  assert.match(viewsSrc, /S\.pane\.expanded = false; S\.pane\.tall = false;/);
});

test('묶음 B-2: 개인 할 일(vMyTodo)은 상단 층위를 압축하고 다중 선택 체크박스·일괄 작업 바·진행률 보드 명칭을 제공한다', () => {
  const todoSrc = read('wc/todo/todo.js');
  const viewsSrc = read('wc/todo/todo-views.js');
  const homeActs = read('wc/home/actions.js');

  assert.doesNotMatch(todoSrc, /class="td-states"/, '중복 상태 버튼 줄 제거');
  assert.match(todoSrc, /class="bar td-top"/, '출처·보기·검색·상태 한 줄 통합');
  assert.match(todoSrc, /data-act="tdFilterOpen" aria-expanded/, '거르기 접기 제공');
  assert.match(todoSrc, /todoRow\(t, \{pick: true\}\)/, '개인 보기 다중 선택 체크박스 연결');
  assert.match(todoSrc, /id="tdBatch"/, '개인 보기 일괄 처리 바 연결');
  assert.doesNotMatch(viewsSrc, /\['kanban',/, '진행률 보드는 위쪽 [보드] 탭 하나로 모았다(v1.207)');
  assert.match(read('wc/todo/board.js'), /\['plan', '언제 할지'\], \['rate', '진행률'\]/, '보드 안에서 나누는 기준을 고른다');
  assert.match(homeActs, /S\.view === 'mytodo' \? '#tdList' : '#qlist'/, '개인 보기에서도 Shift·다중 선택 동작');
});

test('묶음 C: 설정 고급 에이전트 팀 접기·검색 자동 펼침 및 시각 원칙(그라데이션·고정색 제거) 준수', () => {
  const settings = read('wc/settings/report-settings.js');
  const cmd = read('wc/chat/command-console.js');
  const css = read('wc.css');

  assert.match(settings, /<details class="si-adv"/);
  assert.match(settings, /root\.querySelectorAll\('\.si-adv'\)[\s\S]*?adv\.open = w \? any : adv\.dataset\.init === '1'/, '설정 검색 시 일치하는 고급 항목 자동 펼침 및 검색 해제 시 초기 상태 복원');
  assert.match(settings, /aria-current="true"/, '설정 바로가기 현재 위치 표시');
  assert.doesNotMatch(cmd, /style="background:#10b981"/);

  assert.doesNotMatch(css, /\.wc :is\(\.btn,\.ch-btn\)\{[^}]*linear-gradient/);
  assert.doesNotMatch(css, /\.wc :is\(\.btn,\.ch-btn\)\.primary[^{]*\{[^}]*linear-gradient/);
  assert.doesNotMatch(css, /\.wc \.wh-total\{[^}]*linear-gradient/);
  assert.doesNotMatch(css, /#1e293b|#e2e8f0/);
  assert.match(css, /\.wc:has\(>#pane\.tall:not\(\[hidden\]\)\)/);
  assert.match(css, /\.wc>#pane\[data-mode="reader"\]\{width:min\(1080px,calc\(100% - 24px\)\);height:59dvh;max-height:59dvh;display:flex;flex-direction:column;overflow:hidden/);
});
