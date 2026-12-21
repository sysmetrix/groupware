// AI 업무 지시창(command-console.js)의 근태 카드 설명·주석이 실제 자동 동작(request.js)과 일치하는지 검증한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const cmdSrc = readFileSync(new URL('../src/live/wc/chat/command-console.js', import.meta.url), 'utf8');

function loadPresets() {
  const start = cmdSrc.indexOf('  const COMMAND_PRESETS = [');
  const end = cmdSrc.indexOf('  // Open Command Console Dialog');
  assert.ok(start >= 0 && end > start, 'COMMAND_PRESETS 블록을 찾지 못했습니다');
  const block = cmdSrc.slice(start, end);
  return Array.from(vm.runInNewContext(`${block}\nCOMMAND_PRESETS;`));
}

test('근태 지시 카드 설명은 신청완료·결재상신·기록물철까지 자동 진행되고 최종 [결재]는 직접임을 정확히 알린다', () => {
  const presets = loadPresets();
  const attPresets = presets.filter(p => p.tag === '근태');
  assert.ok(attPresets.length >= 2, '근태 지시 카드가 2개 이상 있어야 합니다');
  assert.deepEqual(attPresets.map(p => p.id), ['att_sat', 'att_trip']);

  for (const p of attPresets) {
    assert.doesNotMatch(p.desc, /직전에서\s*멈춤|\[신청완료\]\s*직전|\[신청완료\]는\s*직접/, `${p.id}: 실제 동작과 다른 문구가 남아 있습니다`);
    assert.match(p.desc, /\[신청완료\]/, `${p.id}: [신청완료] 자동 진행 안내가 필요합니다`);
    assert.match(p.desc, /\[결재상신\]/, `${p.id}: [결재상신] 자동 진행 안내가 필요합니다`);
    assert.match(p.desc, /전자결재\s*팝업/, `${p.id}: 전자결재 팝업 열기 안내가 필요합니다`);
    assert.match(p.desc, /기록물철/, `${p.id}: 기록물철 자동 선택 안내가 필요합니다`);
    assert.match(p.desc, /\[결재\]는\s*직접/, `${p.id}: 최종 [결재]는 직접 누른다는 안내가 필요합니다`);
  }
});

test('command-console.js 주석과 안내 문구에 [신청완료] 직전 멈춤 같은 거짓 표현이 없다', () => {
  assert.doesNotMatch(cmdSrc, /\[신청완료\]\s*직전에서\s*멈/, '주석·문구에 [신청완료] 직전 멈춤 표현이 남아 있습니다');
  assert.doesNotMatch(cmdSrc, /\[신청완료\]는\s*직접/, '문구에 [신청완료]는 직접 표현이 남아 있습니다');
});
