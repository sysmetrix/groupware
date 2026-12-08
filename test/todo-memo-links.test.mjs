import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../src/live/todo-plan.mjs';
import {handlerOf} from './lib/handlers.mjs';

const GW = 'https://gw.bwyf.or.kr';
const MEMO = `▶ 결과보고 미상신 · 종료 후 18일 · 성장판(FAN)Ⅱ(8330호)

■ 사업명: 2026. 『부천 청소년활동가‘성장판(FAN)Ⅱ’』 운영계획
■ 계획서: 전략경영실-8330 (2026-11-16)
${GW}/#/popup?MicroModuleCode=ea&diKeyCode=77485&callComp=UCAP001
■ 결과보고: 전략경영실-1 (2026-12-01) 결과보고 제목
${GW}/#/popup?MicroModuleCode=ea&diKeyCode=99999&callComp=UCAP001
  · 변경: 전략경영실-2 (2026-08-06) 변경 계획`;

test('메모 속 기안문 주소를 찾아 이름과 설명을 붙인다', () => {
  const l = T.tdMemoLinks(MEMO, GW);
  assert.equal(l.length, 2);
  assert.equal(l[0].kind, 'doc');
  assert.equal(l[0].label, '기안문 바로가기');
  assert.equal(l[0].hint, '계획서: 전략경영실-8330 (2026-11-16)');
  assert.match(l[0].url, /diKeyCode=77485/);
  assert.match(l[1].hint, /^결과보고: 전략경영실-1/);
});

test('같은 주소는 한 번만, 12개까지', () => {
  const dup = `${GW}/#/popup?MicroModuleCode=ea&diKeyCode=1&callComp=UCAP001\n${GW}/#/popup?MicroModuleCode=ea&diKeyCode=1&callComp=UCAP001`;
  assert.equal(T.tdMemoLinks(dup, GW).length, 1);
  const many = Array.from({length: 20}, (_, i) => `${GW}/#/popup?MicroModuleCode=ea&diKeyCode=${i}&callComp=UCAP001`).join('\n');
  assert.equal(T.tdMemoLinks(many, GW).length, 12);
});

test('다른 사이트·javascript·계정 주소는 버리고, 끝의 문장부호는 뗀다', () => {
  const m = `https://evil.example/#/popup?diKeyCode=1\njavascript:alert(1)\nhttps://user:pw@gw.bwyf.or.kr/#/popup?a=1\n(${GW}/#/popup?MicroModuleCode=ea&diKeyCode=7&callComp=UCAP001).`;
  const l = T.tdMemoLinks(m, GW);
  assert.equal(l.length, 1);
  assert.match(l[0].url, /diKeyCode=7&callComp=UCAP001$/);
  assert.deepEqual(T.tdMemoLinks(MEMO, ''), []);
  assert.deepEqual(T.tdMemoLinks('', GW), []);
});

test('할 일·그 밖의 그룹웨어 화면은 이름이 다르다', () => {
  const l = T.tdMemoLinks(`${GW}/#/popup?callComp=UGAP012&MicroModuleCode=kiss&todoSeq=td1\n${GW}/#/UD/UDA/UDA0000?moduleCode=UD`, GW);
  assert.deepEqual(l.map(x => x.kind), ['todo', 'gw']);
});

test('화면: 편집기와 읽기 전용에 바로 가기 칸이 있고, 처리기는 같은 출처만 새 탭으로 연다', () => {
  const ed = readFileSync(new URL('../src/live/wc/todo/editor.js', import.meta.url), 'utf8');
  assert.match(ed, /id="tdeMemoLinks"/);
  assert.match(ed, /data-act="tdMemoLinkTab"/);
  assert.match(ed, /data-act="openUrl"/);
  const views = readFileSync(new URL('../src/live/wc/todo/todo-views.js', import.meta.url), 'utf8');
  assert.match(views, /typeof todoMemoLinksHtml === 'function'/);
  const h = handlerOf('tdMemoLinkTab', readFileSync(new URL('../src/live/wc/todo/actions.js', import.meta.url), 'utf8'));
  assert.match(h, /R\.tdMemoLinks\(/);
  assert.match(h, /window\.open\(link\.url, '_blank'\)/);
  const inp = readFileSync(new URL('../src/live/wc/todo/todo-handlers.js', import.meta.url), 'utf8');
  assert.match(inp, /t\.id === 'tdeMemo' && !composing/);
});
test('연결한 문서 칸: 새 탭 버튼이 있고 처리기는 연결 주소를 같은 출처 검사로 연다', () => {
  const ed = readFileSync(new URL('../src/live/wc/todo/editor.js', import.meta.url), 'utf8');
  assert.match(ed, /data-act="tdLinkTab" data-i="\$\{i\}"/);
  const views = readFileSync(new URL('../src/live/wc/todo/todo-views.js', import.meta.url), 'utf8');
  const h = handlerOf('tdLinkTab', views);
  assert.match(h, /HOME_ACTS\.tdMemoLinkTab\(\{dataset: \{url: l\.u\}\}\)/);
});