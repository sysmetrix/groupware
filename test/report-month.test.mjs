// 보고서 v1.141: 월간 프리셋(이번 달·지난달), 기간에 맞는 머리말, 오래된 자료 안내.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {weeklyReport, weeklyDraftPeriod, kstNow} from '../src/live/briefing.mjs';

const rpState = readFileSync(new URL('../src/live/wc/report/report-state.js', import.meta.url), 'utf8');
const code = rpState.slice(rpState.indexOf('  function reportRange('), rpState.indexOf('  function reportEditorSync('));
const ctx = {R: {kstNow, weeklyDraftPeriod}, Date, Number, String, Math};
runInNewContext(code + '\nthis.range = reportRange; this.note = reportPeriodNote; this.age = reportAgeNote;', ctx);
const NOW = new Date('2026-12-11T06:00:00Z'); // KST 15:00 금요일

test('이번 달은 1일~오늘, 지난달은 1일~말일(연초·말일 경계 포함)', () => {
  assert.deepEqual({...ctx.range('month', NOW)}, {from: '2026-12-01', to: '2026-12-11'});
  assert.deepEqual({...ctx.range('lastmonth', NOW)}, {from: '2026-11-01', to: '2026-11-30'});
  assert.deepEqual({...ctx.range('lastmonth', new Date('2027-01-05T03:00:00Z'))}, {from: '2026-12-01', to: '2026-12-31'});
  assert.deepEqual({...ctx.range('lastmonth', new Date('2026-03-02T03:00:00Z'))}, {from: '2026-02-01', to: '2026-02-28'});
  assert.equal(ctx.range('week', NOW).from, '2026-12-07', '기존 주간 프리셋은 그대로');
});

test('초안 머리말: 7일 이하 주간, 25일 이상 월간, 그 사이 기간 — 저장된 옛 초안도 기간을 읽는다', () => {
  const head = (from, to) => weeklyReport({submitted: [], receipts: [], me: '', from, to, now: NOW}).split('\n')[0];
  assert.match(head('20261207', '20261211'), /^□ 주간 업무 실적 \(12\.7\. ~ 12\.11\.\)/);
  assert.match(head('20261101', '20261130'), /^□ 월간 업무 실적 \(11\.1\. ~ 11\.30\.\)/);
  assert.match(head('20261201', '20261211'), /^□ 기간 업무 실적 \(12\.1\. ~ 12\.11\.\)/);
  for (const w of ['주간', '월간', '기간']) assert.equal(weeklyDraftPeriod('□ ' + w + ' 업무 실적 (12.1. ~ 12.11.)', NOW).label, '12/1~12/11');
});

test('자료 조회 기준이 한 시간 넘게 지난 초안에는 다시 만들라는 안내가 붙는다', () => {
  const real = Date.now;
  Date.now = () => Date.UTC(2026, 11, 11, 12, 40); // KST 21:40
  try {
    const mk = at => `[자료 범위: 상신 3건]\n[자료 조회 기준: ${at} KST]\n[보고 기간: 20261207 ~ 20261211]\n\n□ 주간 업무 실적`;
    const range = {from: '2026-12-07', to: '2026-12-11'};
    assert.match(ctx.note(mk('2026-12-11 16:22'), range), /자료는 16:22 기준\(5시간 전\)이라 다시 만들면 최신으로 바뀝니다/);
    assert.doesNotMatch(ctx.note(mk('2026-12-11 21:10'), range), /다시 만들면/, '30분 전 자료는 새것으로 본다');
    assert.match(ctx.note(mk('2026-12-09 09:00'), range), /2일 전/);
    assert.equal(ctx.age('시각 없는 글'), '');
  } finally { Date.now = real; }
});
