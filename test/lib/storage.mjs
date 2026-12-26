// 시험 도우미: core/storage.js 의 LS(브라우저 저장소 창구) 원문. 조각을 따로 떼어 vm 에서 돌리는 시험은
// 이 원문을 코드 앞에 붙인다. 같은 vm 문맥에 여러 번 붙여도 되도록 const 를 var 로 바꾼다. LS 는 실행 때 문맥의 localStorage 를 쓴다.
import {readFileSync} from 'node:fs';

const src = readFileSync(new URL('../../src/live/wc/core/storage.js', import.meta.url), 'utf8');
const m = src.match(/  const LS = \{[\s\S]*?\n  \};/);
if (!m) throw new Error('core/storage.js 에서 LS 를 찾지 못했습니다');
export const LS_SRC = m[0].replace('const LS', 'var LS');

// core/gw-dom.js 의 GW_SEL(그룹웨어 화면 셀렉터) 원문. 조각을 따로 돌리는 시험은 코드 앞에 붙인다(var 라 여러 번 붙여도 된다).
const gwDom = readFileSync(new URL('../../src/live/wc/core/gw-dom.js', import.meta.url), 'utf8');
const g = gwDom.match(/  const GW_SEL = Object\.freeze\(\{[\s\S]*?\n  \}\);/);
if (!g) throw new Error('core/gw-dom.js 에서 GW_SEL 을 찾지 못했습니다');
export const GW_SEL_SRC = g[0].replace('const GW_SEL', 'var GW_SEL');

// R2: 다른 영역이 화면 상태를 바꿀 때 부르는 주인 영역 함수들(한 줄짜리). 조각을 따로 돌리는 시험은 코드 앞에 붙인다.
const OWNER_FNS = {
  'budget/budget-home.js': ['budgetSetMode', 'budgetForgetTable'], 'todo/hide-snooze-undo.js': ['resetQueueMarks'], 'work/search-board.js': ['searchSetKeyword'],
  'work/approval-mail.js': ['approvalSetTab'], 'work/detail-pane.js': ['mailDetRemember'], 'schedule/calendar.js': ['calendarResetOffset', 'calendarSetDay'],
  'schedule/resource.js': ['resForgetBookings'], 'home/today.js': ['todaySetSource', 'todayShowReference'], 'drafting/plan-draft.js': ['planHintSet'],
};
export const OWNERS_SRC = Object.entries(OWNER_FNS).flatMap(([file, names]) => {
  const src = readFileSync(new URL('../../src/live/wc/' + file, import.meta.url), 'utf8');
  return names.map(n => { const line = src.split('\n').find(l => l.startsWith('  function ' + n + '(')); if (!line) throw new Error(file + ' 에서 ' + n + ' 을 찾지 못했습니다'); return line; });
}).join('\n');
