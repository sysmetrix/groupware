import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const overlays = readFileSync(new URL('../src/live/wc/core/overlays.js', import.meta.url), 'utf8');
const settingsSrc = readFileSync(new URL('../src/live/wc/settings/report-settings.js', import.meta.url), 'utf8');

const fnBlock = overlays.slice(
  overlays.indexOf('  function reportPeriodNote('),
  overlays.indexOf('  function reportState('),
);

function makeHarness(draftPeriodFn) {
  const classes = new Set();
  const wkPeriod = {
    textContent: '',
    classList: {
      toggle(name, force) {
        if (force) classes.add(name);
        else classes.delete(name);
      },
      contains(name) {
        return classes.has(name);
      },
    },
  };
  const S = {weekly: ''};
  const ctx = {
    S,
    R: {weeklyDraftPeriod: draftPeriodFn},
    $: sel => (sel === '#wkPeriod' ? wkPeriod : null),
    root: {querySelectorAll: () => []},
    Date,
    Number,
    String,
    Math,
  };
  runInNewContext(
    fnBlock + '\nthis.reportPeriodNote = reportPeriodNote; this.reportEditorSync = reportEditorSync;',
    ctx,
  );
  return {
    note: (text, range) => ctx.reportPeriodNote(text, range),
    sync(text, range) {
      S.weekly = text;
      ctx.reportEditorSync(range);
      return {text: wkPeriod.textContent, stale: wkPeriod.classList.contains('stale')};
    },
  };
}

// report-settings.js의 초기 렌더 stale 판정 정규식 추출
const settingsStaleMatch = settingsSrc.match(/id="wkPeriod"[^>]*?(\/[^/]+\/)\.test\(reportPeriodNote/);
const settingsStaleRe = settingsStaleMatch ? new RegExp(settingsStaleMatch[1].slice(1, -1)) : null;

test('빈 초안과 기간 없는 초안은 기존 문구를 유지하고 stale이 켜지지 않는다', () => {
  const h = makeHarness(() => null);
  const range = {from: '2026-12-16', to: '2026-12-22'};
  assert.equal(h.note('', range), '');
  assert.equal(h.note('   ', range), '');
  assert.deepEqual(h.sync('', range), {text: '', stale: false});

  const noPeriod = h.sync('직접 작성한 메모', range);
  assert.equal(noPeriod.text, '초안에 보고 기간이 표시되어 있지 않습니다.');
  assert.equal(noPeriod.stale, false);
});

test('레거시 초안: 기간이 같으면 지금 문구 그대로, 지난 초안만 stale이 켜진다', () => {
  const range = {from: '2026-12-16', to: '2026-12-22'};
  const fresh = makeHarness(() => ({label: '12/16~12/22', stale: false}));
  assert.deepEqual(fresh.sync('최근 초안', range), {
    text: '초안 기간: 12/16~12/22',
    stale: false,
  });

  const oldSame = makeHarness(() => ({label: '11/16~11/21', stale: true}));
  assert.deepEqual(oldSame.sync('지난 초안', {from: '2026-11-16', to: '2026-11-21'}), {
    text: '초안 기간: 11/16~11/21 · 지난 초안',
    stale: true,
  });
});

test('레거시 초안: 기간이 다르면 저장된 기간과 지금 조회 기간, 해결 방법을 함께 보이고 stale이 켜진다', () => {
  const range = {from: '2026-12-16', to: '2026-12-22'};

  const oldDiff = makeHarness(() => ({label: '11/16~11/21', stale: true}));
  const r1 = oldDiff.sync('지난 초안', range);
  assert.match(r1.text, /초안 기간: 11\/16~11\/21/);
  assert.match(r1.text, /지난 초안/);
  assert.match(r1.text, /12\/16~12\/22/);
  assert.match(r1.text, /\[이 기간으로 초안 만들기\]를 누르면 새로 만듭니다/);
  assert.equal(r1.stale, true);
  if (settingsStaleRe) assert.equal(settingsStaleRe.test(r1.text), true, 'report-settings.js 초기 렌더 stale 호환');

  const freshDiff = makeHarness(() => ({label: '12/9~12/15', stale: false}));
  const r2 = freshDiff.sync('최근 다른 기간 초안', range);
  assert.match(r2.text, /초안 기간: 12\/9~12\/15/);
  assert.doesNotMatch(r2.text, /지난 초안/);
  assert.match(r2.text, /12\/16~12\/22/);
  assert.match(r2.text, /\[이 기간으로 초안 만들기\]를 누르면 새로 만듭니다/);
  assert.equal(r2.stale, true);
  if (settingsStaleRe) assert.equal(settingsStaleRe.test(r2.text), true, 'report-settings.js 초기 렌더 stale 호환');
});

test('ISO [보고 기간] 초안: 같으면 기존 문구, 다르면 두 기간과 해결 방법을 보이고 stale이 켜진다', () => {
  const h = makeHarness(() => null);
  const range = {from: '2026-12-16', to: '2026-12-22'};

  const same = h.sync('[보고 기간: 20261216 ~ 20261222]\n\n□ 주간 업무 실적', range);
  assert.equal(same.text, '초안 기간: 2026-12-16 ~ 2026-12-22');
  assert.equal(same.stale, false);

  const diff = h.sync('[보고 기간: 20261116 ~ 20261121]\n\n□ 주간 업무 실적', range);
  assert.match(diff.text, /초안 기간: 2026-11-16 ~ 2026-11-21/);
  assert.match(diff.text, /2026-12-16 ~ 2026-12-22/);
  assert.match(diff.text, /\[이 기간으로 초안 만들기\]를 누르면 새로 만듭니다/);
  assert.equal(diff.stale, true);
  if (settingsStaleRe) assert.equal(settingsStaleRe.test(diff.text), true, 'report-settings.js 초기 렌더 stale 호환');
});
