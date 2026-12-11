import test from 'node:test';
import assert from 'node:assert/strict';
import {POLICY_TOPICS, POLICY_TOPICS_MORE, POLICY_TOPIC_GROUPS, policyTopicAll, policyTopic, policyCompareTopics, policyCustomTopic} from '../src/live/policy-model.mjs';

test('주제 넓히기: 기본 여섯 + 넓힌 열두 주제가 겹치지 않고, 고르는 묶음이 모두 가리킨다', () => {
  assert.equal(POLICY_TOPICS.length, 6);
  assert.equal(POLICY_TOPICS_MORE.length, 12);
  const all = policyTopicAll(), ids = all.map(t => t.id);
  assert.equal(new Set(ids).size, ids.length); // id 겹침 없음
  assert.equal(new Set(all.map(t => t.label)).size, all.length); // 이름 겹침 없음
  // 묶음에 든 id는 모두 실제 주제이고, 모든 주제가 묶음 한 곳에 있다
  const grouped = POLICY_TOPIC_GROUPS.flatMap(g => g[1]);
  assert.deepEqual([...grouped].sort(), [...ids].sort());
  for (const t of all) { assert.ok(t.words.length >= 1 && t.words.length <= 3, t.id); assert.ok(t.words.every(w => w.length >= 2), t.id); }
  assert.equal(policyTopic('child', null).label, '아동·보육');
  // 한 주제 안에서 한 낱말이 다른 낱말을 포함하면 중복 조회이므로 허용하지 않는다
  for (const t of all) for (const a of t.words) for (const b of t.words) if (a !== b) assert.ok(!a.includes(b), `${t.id}: '${a}'이 '${b}'를 포함`);
  assert.equal(policyTopic('nope', null), null);
});

test('비교 대상: 기본 여섯 + 지금 고른 넓힌 주제 + 받아 둔 주제 + 직접 입력', () => {
  const only = policyCompareTopics('youth', null, () => false).map(t => t.id);
  assert.deepEqual(only, POLICY_TOPICS.map(t => t.id));
  const cur = policyCompareTopics('child', null, () => false).map(t => t.id);
  assert.deepEqual(cur, [...POLICY_TOPICS.map(t => t.id), 'child']);
  const has = policyCompareTopics('youth', null, t => t.id === 'edu' || t.id === 'job').map(t => t.id);
  assert.deepEqual(has.slice(6), ['edu', 'job']); // 주제 목록 차례를 따른다
  const cust = policyCustomTopic('디지털 성범죄');
  const withCustom = policyCompareTopics('custom', cust, () => false);
  assert.equal(withCustom.at(-1).id, 'custom');
  assert.equal(withCustom.at(-1).label, '디지털·성범죄');
});
