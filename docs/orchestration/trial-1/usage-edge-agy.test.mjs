// usage.mjs 가장자리 경우 시험 (usageNormalize, usageBump, usageSummary)
import test from 'node:test';
import assert from 'node:assert/strict';
import {usageNormalize, usageBump, usageSummary, usageDay, USAGE_KEEP_DAYS, USAGE_KINDS} from '../src/live/usage.mjs';

const DAY_MS = 86400000;
const T0 = Date.parse('2026-11-16T01:00:00Z'); // KST 2026-11-16 10:00

test('usageNormalize: 빈 값·비객체·깨진 days는 모두 빈 v1 구조로 정리한다', () => {
  for (const bad of [undefined, null, 0, false, '', 'str', [], {}, {v: 99, days: null}, {days: 'bad'}, {days: []}]) {
    assert.deepEqual(usageNormalize(bad), {v: 1, days: {}}, `input: ${String(bad)}`);
  }
});

test('usageNormalize: 날짜 형식·버킷 타입·빈 날짜를 거른다', () => {
  const input = {
    v: 2,
    days: {
      '2026-1-1': {view: {home: 1}},
      '2026/11/16': {view: {home: 1}},
      '2026-11-16T00:00:00Z': {view: {home: 1}},
      '2026-11-14': {view: null, act: 'bad', tool: {}, toolAi: []},
      '2026-11-15': {unknownKind: {home: 5}},
      '2026-11-16': {view: {home: 2}, extraKind: {foo: 1}},
    },
  };
  assert.deepEqual(usageNormalize(input), {
    v: 1,
    days: {'2026-11-16': {view: {home: 2}}},
  });
});

test('usageNormalize: 횟수 경계값(0, 음수, 비유한수, 문자열, 소수 내림, 1e6 상한)을 처리한다', () => {
  const input = {
    days: {
      '2026-11-16': {
        act: {
          zero: 0,
          negZero: -0,
          neg: -5,
          nanVal: Number.NaN,
          infVal: Number.POSITIVE_INFINITY,
          negInf: Number.NEGATIVE_INFINITY,
          strNum: '5',
          boolVal: true,
          nullVal: null,
          floorA: 1.1,
          floorB: 3.9,
          belowCap: 999999,
          atCap: 1e6,
          overCap: 1e6 + 1,
        },
      },
    },
  };
  assert.deepEqual(usageNormalize(input), {
    v: 1,
    days: {
      '2026-11-16': {
        act: {
          floorA: 1,
          floorB: 3,
          belowCap: 999999,
          atCap: 1e6,
          overCap: 1e6,
        },
      },
    },
  });
});

test('usageNormalize: 키 이름 길이(1~40자)와 :err 접미사 경계를 검증한다', () => {
  const max40 = 'a' + 'b'.repeat(39);
  const over41 = 'a' + 'b'.repeat(40);
  const input = {
    days: {
      '2026-11-16': {
        tool: {
          a: 1,
          Z: 2,
          [max40]: 3,
          [`${max40}:err`]: 4,
          [over41]: 5,
          [`${over41}:err`]: 6,
          '1abc': 7,
          _abc: 8,
          'a-b': 9,
          'foo:ERR': 10,
          'foo:err:err': 11,
        },
      },
    },
  };
  assert.deepEqual(usageNormalize(input), {
    v: 1,
    days: {
      '2026-11-16': {
        tool: {
          a: 1,
          Z: 2,
          [max40]: 3,
          [`${max40}:err`]: 4,
        },
      },
    },
  });
});

test('usageNormalize: 반환값을 수정해도 원본 객체는 변하지 않는다', () => {
  const orig = {v: 1, days: {'2026-11-16': {view: {home: 2}}}};
  const norm = usageNormalize(orig);
  norm.days['2026-11-16'].view.home = 99;
  norm.days['2026-11-17'] = {act: {tdAdd: 1}};
  assert.equal(orig.days['2026-11-16'].view.home, 2);
  assert.equal(orig.days['2026-11-17'], undefined);
});

test('usageBump: 잘못된 kind·key면 기존 유효 기록을 유지하고 오래된 날짜도 지우지 않는다', () => {
  const oldDay = usageDay(T0 - (USAGE_KEEP_DAYS + 10) * DAY_MS);
  const base = {v: 1, days: {[oldDay]: {view: {home: 1}}}};
  for (const badKind of [null, undefined, '', 'VIEW', 'other', 123]) {
    assert.deepEqual(usageBump(base, badKind, 'home', T0), base);
  }
  for (const badKey of [null, undefined, '', '1bad', '_bad', 'a-b', 'a'.repeat(41)]) {
    assert.deepEqual(usageBump(base, 'view', badKey, T0), base);
  }
});

test('usageBump: 60일 보관 경계에서 60일 전·미래는 남기고 61일 전만 지운다', () => {
  const d61 = usageDay(T0 - (USAGE_KEEP_DAYS + 1) * DAY_MS);
  const d60 = usageDay(T0 - USAGE_KEEP_DAYS * DAY_MS);
  const dFuture = usageDay(T0 + 2 * DAY_MS);
  const base = {
    v: 1,
    days: {
      [d61]: {view: {home: 1}},
      [d60]: {view: {budget: 1}},
      [dFuture]: {view: {today: 1}},
    },
  };
  const next = usageBump(base, 'act', 'chatSend', T0);
  assert.deepEqual(Object.keys(next.days).sort(), [d60, '2026-11-16', dFuture]);
});

test('usageBump: KST 자정 경계에서 60일 보관 컷오프가 하루 이동한다', () => {
  const beforeMidnight = Date.parse('2026-11-16T14:59:59Z'); // KST 2026-11-16 23:59:59
  const atMidnight = Date.parse('2026-11-16T15:00:00Z'); // KST 2026-11-17 00:00:00
  const boundaryDay = usageDay(beforeMidnight - USAGE_KEEP_DAYS * DAY_MS); // 2026-09-17
  const base = {v: 1, days: {[boundaryDay]: {view: {home: 1}}}};

  const kept = usageBump(base, 'view', 'today', beforeMidnight);
  assert.ok(boundaryDay in kept.days, '자정 직전에는 60일 전 날짜가 남는다');

  const pruned = usageBump(base, 'view', 'today', atMidnight);
  assert.ok(!(boundaryDay in pruned.days), '자정이 지나면 61일 전이 되어 지워진다');
  assert.ok('2026-11-17' in pruned.days);
});

test('usageBump: 연말·연초 및 윤년 KST 날짜 경계를 정확히 기록한다', () => {
  let log = usageBump(null, 'view', 'home', Date.parse('2026-12-31T14:59:59Z'));
  log = usageBump(log, 'view', 'today', Date.parse('2026-12-31T15:00:00Z'));
  assert.deepEqual(Object.keys(log.days).sort(), ['2026-12-31', '2027-01-01']);

  const leap = usageBump(null, 'act', 'tdAdd', new Date('2028-02-28T15:00:00Z'));
  assert.deepEqual(Object.keys(leap.days), ['2028-02-29']);
});

test('usageBump: 하루 400키 상한은 4개 종류 합산이며 다음 날에는 별도로 기록된다', () => {
  let log = null;
  for (const kind of USAGE_KINDS) {
    for (let i = 0; i < 100; i++) log = usageBump(log, kind, `${kind}_${i}`, T0);
  }
  const dayObj = log.days['2026-11-16'];
  const totalKeys = Object.values(dayObj).reduce((a, b) => a + Object.keys(b).length, 0);
  assert.equal(totalKeys, 400);

  // 같은 날 새 키는 거부되고, 기존 키는 계속 증가한다
  log = usageBump(log, 'view', 'overflowKey', T0);
  assert.equal(log.days['2026-11-16'].view.overflowKey, undefined);
  log = usageBump(log, 'toolAi', 'toolAi_0', T0);
  assert.equal(log.days['2026-11-16'].toolAi.toolAi_0, 2);

  // 다음 날에는 새 키를 기록할 수 있다
  log = usageBump(log, 'view', 'nextDayKey', T0 + DAY_MS);
  assert.equal(log.days['2026-11-17'].view.nextDayKey, 1);
});

test('usageSummary: 빈 입력에서도 안전한 기본 요약을 반환한다', () => {
  for (const empty of [null, undefined, {}, {v: 1, days: {}}]) {
    const s = usageSummary(empty, {now: T0, days: 28, views: ['home', 'budget']});
    assert.equal(s.from, '2026-10-20');
    assert.equal(s.to, '2026-11-16');
    assert.equal(s.activeDays, 0);
    assert.deepEqual(s.views, []);
    assert.deepEqual(s.acts, []);
    assert.deepEqual(s.tools, []);
    assert.deepEqual(s.toolErrors, []);
    assert.deepEqual(s.chat, {local: 0, ai: 0});
    assert.deepEqual(s.roi, {confirmOk: 0, confirmCancel: 0, confirmRate: null, toolErrTotal: 0});
    assert.ok(s.journeys.every(j => j.total === 0));
    assert.deepEqual(s.unusedViews, ['home', 'budget']);
  }
});

test('usageSummary: 기간 경계(from, from-1, to, to+1)와 days<=1 처리를 검증한다', () => {
  const log = {
    v: 1,
    days: {
      '2026-11-13': {view: {home: 10}}, // days=3 기준 밖 (11-14 ~ 11-16)
      '2026-11-14': {view: {home: 1}}, // 정확히 from
      '2026-11-16': {view: {home: 2}}, // 정확히 to
      '2026-11-17': {view: {home: 50}}, // 미래 (밖)
    },
  };
  const s3 = usageSummary(log, {now: T0, days: 3});
  assert.equal(s3.from, '2026-11-14');
  assert.equal(s3.to, '2026-11-16');
  assert.equal(s3.activeDays, 2);
  assert.deepEqual(s3.views, [['home', 3]]);

  for (const d of [1, 0, -5]) {
    const s1 = usageSummary(log, {now: T0, days: d});
    assert.equal(s1.from, '2026-11-16');
    assert.equal(s1.to, '2026-11-16');
    assert.equal(s1.activeDays, 1);
    assert.deepEqual(s1.views, [['home', 2]]);
  }
});

test('usageSummary: 동점 항목은 이름 오름차순으로 정렬한다', () => {
  const log = {
    v: 1,
    days: {
      '2026-11-16': {
        view: {zeta: 2, alpha: 2, beta: 5},
        act: {bAct: 1, aAct: 1},
        tool: {'zTool:err': 1, 'aTool:err': 1},
      },
    },
  };
  const s = usageSummary(log, {now: T0, days: 7});
  assert.deepEqual(s.views, [['beta', 5], ['alpha', 2], ['zeta', 2]]);
  assert.deepEqual(s.acts, [['aAct', 1], ['bAct', 1]]);
  assert.deepEqual(s.toolErrors, [['aTool:err', 1], ['zTool:err', 1]]);
});

test('usageSummary: tool과 toolAi의 정상·오류 합산과 여정 집계 분리를 검증한다', () => {
  const log = {
    v: 1,
    days: {
      '2026-11-15': {
        tool: {get_budget: 2, 'get_budget:err': 1},
        toolAi: {get_budget: 3, 'get_budget:err': 2},
      },
      '2026-11-16': {
        tool: {'unknown_tool:err': 1},
      },
    },
  };
  const s = usageSummary(log, {now: T0, days: 7});
  assert.deepEqual(s.tools, [['get_budget', 5], ['get_budget:err', 3], ['unknown_tool:err', 1]]);
  assert.deepEqual(s.toolErrors, [['get_budget:err', 3], ['unknown_tool:err', 1]]);
  assert.deepEqual(s.chat, {local: 4, ai: 5});
  assert.equal(s.roi.toolErrTotal, 4);

  const byId = Object.fromEntries(s.journeys.map(j => [j.id, j]));
  assert.equal(byId.budget.tools, 5, '오류(:err)는 예산 여정 도구 횟수에서 제외된다');
  assert.equal(byId.chat.tools, 5, '오류(:err)는 비서 여정(*) 도구 횟수에서도 제외된다');
});

test('usageSummary: 확인 카드 확정률(roi.confirmRate) 경계값을 검증한다', () => {
  const rateOf = (ok, cancel) => {
    const act = {};
    if (ok) act.chatConfirm = ok;
    if (cancel) act.chatCancel = cancel;
    return usageSummary({v: 1, days: {'2026-11-16': {act}}}, {now: T0, days: 7}).roi;
  };
  assert.deepEqual(rateOf(0, 0), {confirmOk: 0, confirmCancel: 0, confirmRate: null, toolErrTotal: 0});
  assert.deepEqual(rateOf(0, 3), {confirmOk: 0, confirmCancel: 3, confirmRate: 0, toolErrTotal: 0});
  assert.deepEqual(rateOf(3, 0), {confirmOk: 3, confirmCancel: 0, confirmRate: 100, toolErrTotal: 0});
  assert.deepEqual(rateOf(2, 1), {confirmOk: 2, confirmCancel: 1, confirmRate: 67, toolErrTotal: 0});
});

test('usageSummary: 깨진 키만 있던 날은 activeDays에서 빠지고, 기간 밖 화면은 unusedViews에 남는다', () => {
  const log = {
    v: 1,
    days: {
      '2026-10-01': {view: {mail: 4}}, // 기간 밖
      '2026-11-15': {view: {'잘못된 키': 3, home: -1}}, // 정규화 후 빈 날
      '2026-11-16': {view: {home: 1}, act: {tdAdd: 2}, tool: {list_todos: 1}},
    },
  };
  const s = usageSummary(log, {now: T0, days: 7, views: ['home', 'mail', 'budget']});
  assert.equal(s.activeDays, 1);
  assert.deepEqual(s.unusedViews, ['mail', 'budget']);
});
