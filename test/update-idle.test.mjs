import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {updateIdleOk} from '../src/live/governance-model.mjs';

// v1.74.2: 업무센터를 열어 둔 채 쉬고 있어도 자동 업데이트가 적용된다.
const base = {view: 'today', sinceBoot: 3 * 3600e3, sinceAct: 0};

test('열어 둔 채 2분 넘게 손대지 않으면 어느 화면이든 바꾼다(예전: 처음 90초·홈 화면에서만)', () => {
  assert.equal(updateIdleOk({...base, sinceAct: 60e3}), false, '1분 전까지 쓰던 중');
  assert.equal(updateIdleOk({...base, sinceAct: 121e3}), true);
  assert.equal(updateIdleOk({...base, view: 'budget', sinceAct: 30 * 60e3}), true);
  assert.equal(updateIdleOk({view: 'home', sinceBoot: 10e3, sinceAct: 5e3}), true, '연 직후 홈은 예전처럼 바로');
});

test('작업 중이면 오래 쉬어도 바꾸지 않는다', () => {
  for (const k of ['auto', 'palette', 'learning', 'paneDirty', 'focus', 'typing', 'overlay', 'chatBusy']) assert.equal(updateIdleOk({...base, sinceAct: 3600e3, [k]: true}), false, k);
});

test('처리 창에 그룹웨어 화면을 띄워 둔 때는 다른 탭을 보는 중이고 10분 넘게 쉬었을 때만', () => {
  const p = {...base, paneUrl: 'https://gw.example.or.kr/#popup'};
  assert.equal(updateIdleOk({...p, sinceAct: 3600e3}), false, '보이는 채로는 안의 조작을 알 수 없다');
  assert.equal(updateIdleOk({...p, hidden: true, sinceAct: 5 * 60e3}), false);
  assert.equal(updateIdleOk({...p, hidden: true, sinceAct: 11 * 60e3}), true);
});

test('연결: 손댄 시각을 기록하고, 보이지 않는 탭에서도 5분마다 확인한다', () => {
  const gov = readFileSync(new URL('../src/live/wc/safety/governance.js', import.meta.url), 'utf8');
  assert.match(gov, /for \(const ev of UPD_ACTS\) document\.addEventListener\(ev, updMark/);
  assert.match(gov, /const onUpdateTick = \(\) => \{ autoUpdate\(\)/);
  assert.match(gov, /removeEventListener\(ev, updMark/);
});

test('받아 둔 새 버전은 30초마다 쉬는 중인지 다시 보고 바꾼다(내려받기 없이)', () => {
  const gov = readFileSync(new URL('../src/live/wc/safety/governance.js', import.meta.url), 'utf8');
  assert.match(gov, /const updApplyTimer = setInterval\(\(\) => \{ if \(S\.updReady && !S\.updBusy\) autoUpdateApply\(\); \}, 30e3\);/);
  assert.match(gov, /clearInterval\(updApplyTimer\)/);
});

test('자동으로 뜬 업데이트 내역 창은 다음 자동 업데이트를 막지 않는다', () => {
  const gov = readFileSync(new URL('../src/live/wc/safety/governance.js', import.meta.url), 'utf8');
  const cl = readFileSync(new URL('../src/live/wc/core/changelog.js', import.meta.url), 'utf8');
  assert.match(cl, /aria-label="업데이트 내역" data-changelog="1"/);
  assert.match(gov, /const changelogOnly = !!\(ov && ov\.childElementCount === 1 && ov\.querySelector\('\[data-changelog\]'\)\)/);
  assert.match(gov, /palette: S\.paletteOpen && !changelogOnly/);
  assert.match(gov, /overlay: !!\(ov && ov\.childElementCount\) && !changelogOnly/);
});
