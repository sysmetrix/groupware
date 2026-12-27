import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {handlerSource, caseText} from './lib/handlers.mjs';

const source = readFileSync(new URL('../src/live/wc/report/report-editor.js', import.meta.url), 'utf8');
const render = runInNewContext(`(S, recovery = null) => { const pgh = () => '', ic = () => '', briefCoverage = () => '', weeklyHtml = () => '', reportState = () => ({note:'', range: {from:'2026-11-23',to:'2026-11-25'}, template: 'personal', editorMode: 'text', sources: {}, basket: new Set(), excluded: new Set(), manual: [], manualDraft: '', built: null}), R = {weeklyDraftPeriod: () => null, REPORT_TEMPLATES: [{id:'personal', label:'개인 업무실적'}], REPORT_SOURCES: []}, esc = s => String(s ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;'); const reportPeriodNote = () => ''; const store = {get: () => recovery}; ${source} return vReport(); }`);

test('weekly editor stays available for empty and populated drafts', () => {
  for (const weekly of ['', '첫 줄\n<둘째 줄>']) {
    const html = render({weekly, a: {summary: {}}});
    assert.match(html, /<textarea id="weekly"/);
    assert.ok(html.includes(weekly ? '첫 줄\n&lt;둘째 줄&gt;' : '></textarea>'));
    assert.ok(html.includes('data-act="richWeekly"'));
    assert.ok(html.includes('data-act="dlWeekly"'));
  }
  assert.match(render({weekly: '', a: {summary: {}}}, {text: '보관 초안'}), /data-act="recoverWeekly"/);
});

test('recovery does not replace a draft that could not be backed up', async () => {
  const handlers = handlerSource();
  const branch = caseText('recoverWeekly', handlers);
  for (const [backup, saved] of [[false,false],[true,false],[true,true]]) {
    const S = {weekly: 'current'}; let record = {text: 'previous'}, writes = 0;
    // 확인은 앱 확인창(cAct)을 기다리므로 async 안에서 돌린다(v1.51)
    await runInNewContext(`(async () => { switch ('recoverWeekly') {${branch}} })()`, {S, el: {}, store: {get: () => record, set: (_,v) => {if (backup) record = v; return backup;}}, cAct: async () => true, confirm: () => true, saveLocal: () => {writes++; return saved;}, renderMain() {}, toast() {}});
    assert.equal(writes, Number(backup));
    assert.equal(S.weekly, saved ? 'previous' : 'current');
    assert.equal(record.text, saved ? 'current' : 'previous');
  }
});

const reportCore = readFileSync(new URL('../src/live/wc/report/report-state.js', import.meta.url), 'utf8');
const periodNote = runInNewContext(reportCore.slice(reportCore.indexOf('  function reportAgeNote'), reportCore.indexOf('  function reportEditorSync')) + '\nreportPeriodNote', {R: {weeklyDraftPeriod: text => text === '지난 글' ? {label:'11/2~11/6',stale:true} : null}});
test('편집 중인 초안의 기간은 선택한 조회 기간과 구분한다', () => {
  const range = {from:'2026-12-07', to:'2026-12-09'};
  assert.equal(periodNote('',range), '');
  assert.match(periodNote('직접 작성',range), /표시되어 있지/);
  assert.match(periodNote('지난 글',range), /지난 초안 · 조회 기간과 다름/);
  assert.doesNotMatch(periodNote('[보고 기간: 20261207 ~ 20261209]',range), /다름/);
  assert.match(periodNote('[보고 기간: 20251207 ~ 20251209]',range), /다름/);
});
