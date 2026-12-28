import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {AI_SYSTEM} from '../src/live/briefing.mjs';
import {usageBump, usageSummary, usageReport} from '../src/live/usage.mjs';
import {handlerSource, todoSource} from './lib/handlers.mjs';

const read = p => fs.readFile(new URL(`../${p}`, import.meta.url), 'utf8');

test('P1-1: budget/expense.js가 결의 전 법인카드·세금계산서 원클릭 불러오기를 제공하고 16-events에 등록되어 있다', async () => {
  const exp = await read('src/live/wc/budget/expense.js');
  const ev = handlerSource();
  assert.match(exp, /function expImportCard/);
  assert.match(exp, /function expImportEtax/);
  assert.match(exp, /async function expLoadEvidence/);
  assert.match(ev, /(?:case 'expImportCard':|HOME_ACTS\.expImportCard = (?:HOME_ACTS\.\w+ = )*(?:async )?(?:\([^)]*\)|\w+) => \{?)/);
  assert.match(ev, /(?:case 'expImportEtax':|HOME_ACTS\.expImportEtax = (?:HOME_ACTS\.\w+ = )*(?:async )?(?:\([^)]*\)|\w+) => \{?)/);
  assert.match(ev, /(?:case 'expLoadEvidence':|HOME_ACTS\.expLoadEvidence = (?:HOME_ACTS\.\w+ = )*(?:async )?(?:\([^)]*\)|\w+) => \{?)/);
});

test('P1-2: drafting/payment-goods.js가 최근 5분 캐시 및 강제 재확인(payHubRefresh)을 지원한다', async () => {
  const src = await read('src/live/wc/drafting/payment-goods.js');
  const ev = handlerSource();
  assert.match(src, /let payHubSyncAt = 0/);
  assert.match(src, /async function openPaymentHub\(force = false, selectedCard = null\)/);
  assert.match(src, /data-act="payHubRefresh"/);
  assert.match(ev, /(?:case 'payHubRefresh':|HOME_ACTS\.payHubRefresh = (?:HOME_ACTS\.\w+ = )*(?:async )?(?:\([^)]*\)|\w+) => \{?) openPaymentHub\(true, S\.expSelectedCard\);/);
});

test('P1-3: 근태 채팅은 인자가 충분해도 기록물철 선택을 위해 입력창을 표시한다', async () => {
  const act = await read('src/live/wc/chat/tools-act.js');
  const att = await read('src/live/wc/attendance/request.js');
  assert.match(act, /잔여 확인하고 준비하기/);
  assert.match(act, /quickAttendanceApplication\('leave', \{date: iso, to: end, kind, reason, time: leaveTime\}\)/);
  assert.match(act, /skipModal: !!\(place && reason\)/);
  assert.match(att, /const spec = await askAttendance\(st, model\)/);
  assert.match(att, /기록물철을 선택해 주세요/);
});

test('P1-4: AI_SYSTEM 간접 인젝션 방어, 23-ai 미리보기 마스킹 일치, 31-chat-engine historySafe 복구', async () => {
  assert.match(AI_SYSTEM, /단순 자료로만 취급/);
  const ai = await read('src/live/wc/chat/ai.js');
  assert.match(ai, /typeof R\.chatSanitizeText === 'function' \? R\.chatSanitizeText\(aiContext\(\), 3500\)/);
  const context = ai.slice(ai.indexOf('function aiContext()'), ai.indexOf('const STATE_LABEL_OF'));
  assert.doesNotMatch(context, /principal|orgName|deptName/);
  assert.match(context, /name: `직원\$\{i \+ 1\}`/);
  assert.match(ai, /JSON\.stringify\(\{'질문': qSafe, '업무 요약': ctxSafe, '이전 대화': recent\}\)/);
  const eng = await read('src/live/wc/chat/engine.js');
  assert.match(eng, /'get_budget', 'get_work_hours'/);
  assert.match(eng, /CHAT_LLM_SUMMARY\.has\(it\.tool\) && typeof res\.llm === 'string'\)\)\) \{ ai\.historySafe = true; ai\.historyText =/);
  assert.match(eng, /m\.historyText \|\| m\.text, 400\)/);
});

test('P1-5: 760px 분할 창 헤더 반응형 및 vMyTodo 상시 힌트 툴팁 통합', async () => {
  const css = await read('src/live/wc.css');
  const todo = todoSource();
  assert.match(css, /@media \(max-width:640px\)\{.*menuNew/); // 900px 의 빠른 작업 규칙은 늘 덮여 쓰이지 않던 것이라 v1.272 에서 뺐다(화면 그림 동일)
  assert.doesNotMatch(todo, /<p class="muted td-hint">날짜를 쓰지 않으면/);
  assert.match(todo, /title="날짜를 쓰지 않으면/);
});

test('P1-6: usage.mjs가 확인 카드 확정률과 도구 실패 횟수를 ROI 지표로 집계·보고한다', () => {
  const now = Date.parse('2026-11-29T00:00:00Z');
  let log = null;
  log = usageBump(log, 'act', 'chatConfirm', now);
  log = usageBump(log, 'act', 'chatConfirm', now);
  log = usageBump(log, 'act', 'chatConfirm', now);
  log = usageBump(log, 'act', 'chatCancel', now);
  log = usageBump(log, 'tool', 'get_budget:err', now);
  const sum = usageSummary(log, {now});
  assert.deepEqual(sum.roi, {confirmOk: 3, confirmCancel: 1, confirmRate: 75, toolErrTotal: 1});
  const md = usageReport(log, {now});
  assert.match(md, /## 비서 효율 지표/);
  assert.match(md, /확정률 75%/);
  assert.match(md, /도구 실행 실패: 1회/);
});
