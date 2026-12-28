// 근무시간 도구의 '이번 주' 답: 확정(승인)된 날의 인정 시간만 더하고, 빠진 날을 밝히며, 월 집계로 대신 답하지 않는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const src = fs.readFileSync(new URL('../src/live/wc/chat/tools-more.js', import.meta.url), 'utf8');
const pick = (from, to) => src.slice(src.indexOf(from), src.indexOf(to));
const code = pick('  const chatModuleOk', '  const chatLim') + pick('  /** 이번 주(월~오늘) 답', "  chatRegisterTool({\n    name: 'list_mail'");

/** 조각에서 근무시간 도구만 떼어 돌린다. */
function run(attendance, {today = '2026-11-19', args = {week: true}, now = '', week = null} = {}) {
  let tool;
  const S = {raw: {data: {attendance}, status: {}}};
  const addDays = (iso, k) => new Date(Date.parse(iso + 'T00:00:00Z') + k * 864e5).toISOString().slice(0, 10);
  new Function('S', 'today', 'chatAddDays', 'chatMd', 'chatNotReady', 'chatRegisterTool', 'attTodayText', 'R', 'workHoursWeek', code)(
    S, () => today, addDays, iso => `${+iso.slice(5, 7)}/${+iso.slice(8, 10)}`, () => ({ok: false}), def => { tool = def; }, () => now, {}, async (...a) => (week ? week(...a) : null));
  return tool.run(args, {});
}
const day = (date, extra = {}) => ({date, result: '정상', item: '', status: '승인', come: '0900', leave: '1800', recognizedMin: 480, holiday: false, ...extra});
const month = {from: '20261101', recognizedMin: 9999, basicMin: 9999, overtimeMin: 0, nightMin: 0};

test('the week total adds only approved days and says how many were left out', async () => {
  const r = await run({month, days: [day('20261113'), day('20261116'), day('20261117', {recognizedMin: 450}), day('20261118', {status: '대기'}), day('20261119', {recognizedMin: null, leave: ''})]}, {now: '출근 09:00 · 출근 후 2시간'});
  assert.equal(r.ok, true);
  assert.match(r.text.split('\n')[0], /^이번 주\(11\/16~11\/19\) 인정 근무시간 합계는 15시간 30분입니다\(확정된 2일\)\. 합계에서 빠진 날: 미확정 1일, 인정 시간 없음 1일\.$/);
  assert.match(r.text, /머문 시간은 27시간/);
  assert.match(r.text, /오늘: 출근 09:00 · 출근 후 2시간/);
  assert.ok(!r.text.includes('166시간'), 'the month total is never used for a week question');
});

test('a weekday with no row is counted as missing, a day off is not', async () => {
  const r = await run({month, days: [day('20261116'), day('20261118', {result: '휴일', holiday: true, recognizedMin: 0, come: '', leave: ''})]});
  assert.match(r.text, /합계는 8시간입니다\(확정된 1일\)\. 합계에서 빠진 날: 인정 시간 없음 2일\./);
});

test('with nothing to add up it says so first, with the reason, and gives no month figure', async () => {
  const pending = await run({month, days: [day('20261116', {status: '대기'})]}, {today: '2026-11-16'});
  assert.equal(pending.ok, false);
  assert.match(pending.text, /^이번 주 합계는 계산할 수 없습니다\. .*미확정 1일/);
  for (const at of [{month, days: [], daysError: '조회 실패'}, undefined]) {
    const r = await run(at);
    assert.match(r.text, /^이번 주 합계는 계산할 수 없습니다\. /);
    assert.ok(!r.text.includes('166시간'));
  }
});

test('days of the week that fall in last month are reported as not read', async () => {
  const r = await run({month, days: [day('20261201')]}, {today: '2026-12-01'});
  assert.match(r.text, /합계는 8시간입니다\(확정된 1일\)\. 합계에서 빠진 날: 지난달이라 조회되지 않은 1일\./);
});

test('without the week argument the month answer is unchanged', () => {
  assert.match(src, /if \(a\.week \|\| a\.last\) return chatWeekHours\(at, nav, !!a\.last\);/);
});

test('확정된 날이 없으면 주차별 근무시간과 같은 계산으로 답하고 확정 전 값임을 밝힌다', async () => {
  const calls = [], week = (mon, last) => { calls.push([mon, last]); return {total: 18, ot: 2, unsure: 1, end: '2026-11-17'}; };
  const r = await run({month, days: [day('20261116', {status: '대기'}), day('20261117', {status: '대기'}), day('20261118', {status: '대기', leave: ''})]}, {today: '2026-11-18', week});
  assert.equal(r.ok, true);
  assert.match(r.text.split('\n')[0], /^이번 주 11\/16~11\/17 근무시간은 18시간\(초과근무 2시간 포함\)입니다\. .*확정 전 값입니다\. 지문을 확인하지 못한 1일은 신청대로 넣었습니다\. 인정 시간이 확정된 날은 아직 없습니다\(미확정 3일\)\.$/);
  assert.equal(r.data.week_recognized, '');
  assert.equal(r.data.week_estimated, '18시간(확정 전)');
  assert.deepEqual(calls, [['2026-11-16', false]]);
});

test('날짜별 확정 기록을 읽지 못해도 주차별 계산이 있으면 그 사실을 밝히고 답한다', async () => {
  const r = await run({month, days: [], daysError: '조회 실패'}, {today: '2026-11-18', week: () => ({total: 16, ot: 0, unsure: 0, end: '2026-11-17'})});
  assert.equal(r.ok, true);
  assert.match(r.text, /근무시간은 16시간입니다\. .*확정 전 값입니다\. 날짜별 확정 기록은 조회하지 못했습니다\.$/);
  assert.ok(!/인정 시간 없음|미확정/.test(r.text));
});

test('일부만 확정됐으면 확정 합계를 먼저 말하고, 모두 확정됐으면 확정 전 값을 붙이지 않는다', async () => {
  const week = () => ({total: 16, ot: 0, unsure: 0, end: '2026-11-17'});
  const part = await run({month, days: [day('20261116'), day('20261117', {status: '대기'})]}, {today: '2026-11-17', week});
  assert.match(part.text.split('\n')[0], /인정 근무시간 합계는 8시간입니다\(확정된 1일\)/);
  assert.match(part.text.split('\n')[1], /^확정 전까지 넣으면 11\/16~11\/17 근무시간은 16시간입니다\./);
  const all = await run({month, days: [day('20261116'), day('20261117')]}, {today: '2026-11-17', week});
  assert.ok(!all.text.includes('확정 전'));
});

test('월요일 근무 중에는 마친 날이 없다고 답하고, 지난주(last만 줘도)는 지난 월요일부터 센다', async () => {
  const r = await run({month, days: [day('20261116', {status: '대기', leave: '', recognizedMin: null})]}, {today: '2026-11-16', week: () => ({none: true})});
  assert.equal(r.ok, true);
  assert.match(r.text, /아직 마친 근무일이 없어 합계가 없습니다/);
  const calls = [];
  await run({month, days: []}, {today: '2026-11-18', args: {last: true}, week: (mon, last) => { calls.push([mon, last]); return null; }});
  assert.deepEqual(calls, [['2026-11-09', true]]);
});

test('지난달이라 조회되지 않은 날이 있으면 확정 전 계산을 함께 말하고, 재단 휴일을 못 읽었으면 밝힌다', async () => {
  const r = await run({month, days: [day('20261201')]}, {today: '2026-12-01', week: () => ({total: 16, ot: 0, unsure: 0, end: '2026-12-01', noHol: true})});
  assert.match(r.text.split('\n')[0], /합계는 8시간입니다\(확정된 1일\)/);
  assert.match(r.text.split('\n')[1], /근무시간은 16시간입니다\. .*재단 휴일 목록을 조회하지 못해/);
});

test('평일이 모두 확정돼도 기록이 아직 없는 주말 신청이 있으면 확정 전 계산을 함께 말한다', async () => {
  const days = ['09', '10', '11', '12', '13'].map(d => day('202611' + d));
  const r = await run({month, days}, {today: '2026-11-16', args: {week: true, last: true}, week: () => ({total: 48, ot: 0, unsure: 1, miss: 1, end: '2026-11-15'})});
  assert.match(r.text.split('\n')[0], /합계는 40시간입니다\(확정된 5일\)/);
  assert.match(r.text.split('\n')[1], /근무시간은 48시간입니다\. .*지문을 확인하지 못한 1일은 신청대로/);
});
