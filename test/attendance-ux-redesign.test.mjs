// 근태 신청 인터랙티브 시간 선택 및 모달 UX 고도화 검증
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, mkdtempSync, writeFileSync, rmSync, existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import vm from 'node:vm';
import {LS_SRC} from './lib/storage.mjs';

const wcDir = new URL('../src/live/wc/', import.meta.url);
const uiSrc = readFileSync(new URL('attendance/request-ui.js', wcDir), 'utf8');
const reqSrc = readFileSync(new URL('attendance/request.js', wcDir), 'utf8');
const dpSrc = readFileSync(new URL('core/date-picker.js', wcDir), 'utf8');
const cssSrc = readFileSync(new URL('../src/live/wc.css', import.meta.url), 'utf8');

function loadUi() {
  const store = new Map();
  const ctx = {
    esc: s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]),
    ic: n => `<svg data-ic="${n}"></svg>`,
    today: () => '2026-12-02',
    R: {kstNow: () => ({date: '2026-12-02'})},
    dateField: (id, v) => `<span class="td-date-field"><input type="hidden" id="${id}" value="${v}"><button type="button">${v}</button></span>`,
    localStorage: {getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v))},
  };
  vm.createContext(ctx);
  vm.runInContext(LS_SRC + '\n' + uiSrc + '\n;globalThis.api = {attCanMultiDay, attReadBinder, attSaveBinder, attToMin, attFromMin, attDurText, attTimePresets, attDateQuickChips, attLiveSummary, attTimePickerPopover, attScheduleSectionHtml};', ctx);
  return {api: ctx.api, store};
}

test('시간 프리셋·소요시간·다일 판정 순수 함수가 유형별로 정확히 동작한다', () => {
  const {api} = loadUi();
  assert.equal(api.attDurText('09:00', '18:00'), '9시간');
  assert.equal(api.attDurText('09:00', '10:30'), '1시간 30분');
  assert.equal(api.attDurText('14:00', '14:30'), '30분');
  assert.equal(api.attDurText('18:00', '17:00'), '');

  assert.equal(api.attCanMultiDay('trip', '관내출장'), true);
  assert.equal(api.attCanMultiDay('leave', '연차'), true);
  assert.equal(api.attCanMultiDay('leave', '보상휴가'), true);
  assert.equal(api.attCanMultiDay('leave', '오전반차'), false);
  assert.equal(api.attCanMultiDay('leave', '외출'), false);
  assert.equal(api.attCanMultiDay('overtime', '연장근무'), false);

  assert.ok(api.attTimePresets('trip', '관내출장').some(p => p.s === '09:00' && p.e === '18:00'));
  assert.ok(api.attTimePresets('leave', '외출').some(p => p.rel === 60));
  assert.ok(api.attTimePresets('overtime', '연장근무').some(p => p.e === ''));
});

test('고정 시간 휴가는 시간 선택기를 숨기고 고정 배지만 표시하며, 비고정 유형은 프리셋·타임피커·타임라인을 표시한다', () => {
  const {api} = loadUi();
  const fixedHtml = api.attScheduleSectionHtml({type: 'leave', kind: '연차', s: '2026-12-03T09:00', e: '2026-12-03T18:00'}, {tp: '', tpEarly: false}, true, '09:00', '18:00');
  assert.match(fixedHtml, /att-fixed-pill/);
  assert.match(fixedHtml, /09:00 ~ 18:00 · 자동 고정/);
  assert.doesNotMatch(fixedHtml, /att-time-box/);

  const tripHtml = api.attScheduleSectionHtml({type: 'trip', kind: '관내출장', s: '2026-12-03T09:00', e: '2026-12-03T18:00'}, {tp: 's', tpEarly: false}, false, '09:00', '18:00');
  assert.match(tripHtml, /att-time-box/);
  assert.match(tripHtml, /att-pchip/);
  assert.match(tripHtml, /att-tl-track/);
  assert.match(tripHtml, /att-tp-pop/);
  assert.equal((tripHtml.match(/data-att-act="tpHour"/g) || []).length, 18); // 기본 06~23시
  assert.equal((tripHtml.match(/data-att-act="tpMin"/g) || []).length, 6);   // 00~50분 10분 단위

  const rewardHtml = api.attScheduleSectionHtml({type: 'leave', kind: '보상휴가', s: '2026-12-03T16:45', e: '2026-12-03T18:00'}, {tp: 's'}, false, '09:00', '10:00');
  assert.match(rewardHtml, /시작 시각 16:45/);
  assert.match(rewardHtml, /data-att-act="tpMin" data-w="s" data-v="45"/);
  assert.match(rewardHtml, /data-att-act="tpMinuteStep" data-w="s" data-v="-1"/);
  assert.equal(api.attFromMin(16 * 60 + 44, 1), '16:44');

  const earlyPop = api.attTimePickerPopover('s', '04:30', true);
  assert.equal((earlyPop.match(/data-att-act="tpHour"/g) || []).length, 24);
});

test('기록물철 저장·복원과 CSS 12px 이상 및 토큰 규칙을 지킨다', () => {
  const {api} = loadUi();
  assert.equal(api.attReadBinder(), '');
  api.attSaveBinder('근무상황부(전략기획부)');
  assert.equal(api.attReadBinder(), '근무상황부(전략기획부)');

  // attendance/request.js와 attendance/request-ui.js 모두 600줄 이하
  assert.ok(reqSrc.split('\n').length <= 600);
  assert.ok(uiSrc.split('\n').length <= 600);
  // 신규 CSS 블록에 12px 미만 폰트나 고정 hex 색상이 없다
  const attCss = cssSrc.slice(cssSrc.indexOf('/* 근태 신청 준비 모달:'));
  assert.ok(attCss.length > 500);
  assert.doesNotMatch(attCss, /font-size:\s*(?:[0-9]|1[01])(?:\.\d+)?px/);
  assert.doesNotMatch(attCss, /#[0-9a-fA-F]{3,8}\b/);
});

const chrome = [process.env.CHROME_PATH, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => p && existsSync(p));

test('실제 Chrome DOM에서 근태 신청 프리셋·시/분 피커·스테퍼·고정시간 전환·제출을 검증한다', {skip: !chrome, timeout: 60000}, () => {
  const dir = mkdtempSync(join(tmpdir(), 'att-ux-'));
  try {
    const askStart = reqSrc.indexOf('  const ATT_FORM =');
    const askEnd = reqSrc.indexOf('  let attAskSeq = 0;');
    const html = `<!doctype html><meta charset="utf-8"><style>${cssSrc}</style><body><div class="wc"><div id="overlay"></div><div id="dpLayer"></div></div><pre id="result">pending</pre><script>
const root = document.querySelector('.wc');
const $ = s => root.querySelector(s);
const S = {paletteOpen: false, menuOpen: '', helpOpen: false};
const HOME_ACTS = {};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const ic = n => '<svg class="i"></svg>';
const today = () => '2026-12-02';
const closeOverlay = () => { $('#overlay').innerHTML = ''; };
const parseKoreanDate = s => ({iso: s});
const R = {
  kstNow: () => ({date: '2026-12-02'}),
  predictAttendanceTitle: (m, o) => ({title: o.kind + ' (' + o.from + ')', basis: '테스트 형식'})
};
${dpSrc}
${LS_SRC}
${uiSrc}
${reqSrc.slice(askStart, askEnd)}
(async () => {
  const out = {};
  const p = askAttendance({type: 'trip', kind: '관내출장', pay: '수당', s: '2026-12-03T09:00', e: '2026-12-03T18:00', visit: '', purpose: '', content: '', reason: '', transport: '', binder: '', title: '', basis: '', titleTouched: false, timeTouched: false}, null);
  await new Promise(r => setTimeout(r, 30));
  out.initialSummary = $('#att_summary').textContent;

  // 1) 프리셋 클릭: 오후 13~18
  const presetBtn = [...root.querySelectorAll('[data-att-act="timePreset"]')].find(b => b.textContent.includes('13~18'));
  presetBtn.click();
  out.afterPreset = {s: $('#att_s').value, e: $('#att_e').value, summary: $('#att_summary').textContent};

  // 2) 시작 시간 버튼 클릭 -> 2단 시/분 퀵 피커 -> 14시 -> :30
  root.querySelector('[data-att-act="tpToggle"][data-w="s"]').click();
  out.popOpen = !!root.querySelector('.att-tp-pop');
  root.querySelector('[data-att-act="tpHour"][data-v="14"]').click();
  root.querySelector('[data-att-act="tpMin"][data-v="30"]').click();
  out.afterPicker = {popOpen: !!root.querySelector('.att-tp-pop'), s: $('#att_s').value, e: $('#att_e').value};

  // 3) +30분 스테퍼 클릭
  root.querySelector('[data-att-act="timeStep"][data-v="30"]').click();
  out.afterStep = {e: $('#att_e').value};

  // 4) 휴가(연차) 전환 시 고정 배지 표시 & 시간 박스 숨김
  const leaveRadio = root.querySelector('input[name="att_type"][value="leave"]');
  leaveRadio.checked = true;
  leaveRadio.dispatchEvent(new Event('change', {bubbles: true}));
  out.leaveFixed = {hasFixedPill: !!root.querySelector('.att-fixed-pill'), hasTimeBox: !!root.querySelector('.att-time-box')};

  // 5) 다시 출장 복귀 후 기록물철·방문처·목적 입력 후 제출
  const tripRadio = root.querySelector('input[name="att_type"][value="trip"]');
  tripRadio.checked = true;
  tripRadio.dispatchEvent(new Event('change', {bubbles: true}));
  const binderRadio = root.querySelector('input[name="att_binder"][value="근무상황부(전략기획부)"]');
  binderRadio.checked = true;
  binderRadio.dispatchEvent(new Event('change', {bubbles: true}));
  $('#att_visit').value = '부천시청';
  $('#att_purpose').value = '업무 협의';
  $('#askOk').click();
  out.spec = await p;
  out.savedBinder = localStorage.getItem('gw_att_last_binder');
  document.querySelector('#result').textContent = JSON.stringify(out);
})().catch(e => { document.querySelector('#result').textContent = 'ERROR:' + e.stack; });
</script></body>`;
    const file = join(dir, 'test.html');
    writeFileSync(file, html);
    const res = spawnSync(chrome, ['--headless', '--disable-gpu', '--no-sandbox', '--disable-extensions', `--user-data-dir=${join(dir, 'profile')}`, '--virtual-time-budget=15000', '--dump-dom', pathToFileURL(file).href], {encoding: 'utf8', timeout: 30000});
    assert.equal(res.status, 0, res.stderr);
    const m = res.stdout.match(/<pre id="result">([\s\S]*?)<\/pre>/);
    assert.ok(m, res.stdout);
    const out = JSON.parse(m[1]);
    assert.match(out.initialSummary, /관내출장/);
    assert.equal(out.afterPreset.s, '2026-12-03T13:00');
    assert.equal(out.afterPreset.e, '2026-12-03T18:00');
    assert.match(out.afterPreset.summary, /5시간/);
    assert.equal(out.popOpen, true);
    assert.equal(out.afterPicker.popOpen, false);
    assert.equal(out.afterPicker.s, '2026-12-03T14:30');
    assert.equal(out.afterStep.e, '2026-12-03T18:30');
    assert.equal(out.leaveFixed.hasFixedPill, true);
    assert.equal(out.leaveFixed.hasTimeBox, false);
    assert.equal(out.spec.type, 'trip');
    assert.equal(out.spec.visit, '부천시청');
    assert.equal(out.spec.binder, '근무상황부(전략기획부)');
    assert.equal(out.savedBinder, '근무상황부(전략기획부)');
  } finally {
    rmSync(dir, {recursive: true, force: true, maxRetries: 5, retryDelay: 200});
  }
});
