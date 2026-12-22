import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const settings = readFileSync(new URL('../src/live/wc/settings/report-settings.js', import.meta.url), 'utf8');
const governance = readFileSync(new URL('../src/live/wc/safety/governance.js', import.meta.url), 'utf8');

test('설정 화면은 계정 키 분리·저장 실패·오류 기록 경고와 진단 연결을 표시한다', () => {
  assert.match(settings, /aiSwState\.synced && !aiSwState\.perOwner/);
  assert.match(settings, /S\.storageError/);
  // v1.68: 설정 상단 안내는 최근 24시간 오류만 센다(전체 기록은 진단의 '과거 오류 기록').
  assert.match(settings, /최근 24시간 오류 기록/);
  assert.match(settings, /Date\.now\(\) - \+e\.at < 86400000/);
  assert.match(settings, /data-act="openDiag"/);
});

test('저장 용량의 localStorage와 IndexedDB 범위, 과거 오류임을 구분한다', () => {
  assert.match(settings, /대화 기록처럼 큰 자료는 따로 저장되어 위 숫자에 들어가지 않으며/);
  assert.match(governance, /localStorage와 읽어 온 IndexedDB 자료 포함/);
  assert.match(governance, /과거 오류 기록/);
  assert.match(governance, /현재 장애 여부는 별도 확인/);
});
