import test from 'node:test';
import assert from 'node:assert/strict';
import {localFind, lfTokens, lfSnippet, tdFromGw} from '../src/live/todo-plan.mjs';

// 지어낸 자료만 쓴다.
const T = (o = {}) => ({id: String(o.id || '1'), title: '', due: '', done: false, doneDate: '', imp: '0', rate: 0, memo: '', meta: {}, checklist: [], ...o});
const LIST = [
  T({id: '1', title: '청소년 워크숍 결과보고', due: '2026-12-02', memo: '강사 확인 필요'}),
  T({id: '2', title: '예산 정리', due: '2026-12-20', memo: '워크숍 비용 정산 후 보고'}),
  T({id: '3', title: '보도자료 배포', done: true, doneDate: '2026-03-01', due: '2026-03-01'}),
  T({id: '4', title: '워크숍 장소 확인', done: true, doneDate: '2026-10-15', due: '2026-10-14'}),
  T({id: '5', title: '회의 준비', checklist: [{id: 'c1', title: '워크숍 자료 인쇄', done: false}]}),
  T({id: '6', title: '연락', creatorName: '김가나', readonly: true}),
  T({id: '7', title: '계획', meta: {b: {c: 'A001', n: '청년 연합 교류활동', a: 100}, ln: [{t: 'doc', ti: '[결과보고] 연합 캠프', no: '전략경영실-7490'}]}}),
];

test('낱말이 없으면 아무것도 돌려주지 않는다', () => {
  assert.deepEqual(localFind({todos: LIST, q: '   '}), {items: [], total: 0});
  assert.deepEqual(localFind({todos: null, q: '워크숍'}), {items: [], total: 0});
});

test('제목·메모·체크리스트에서 찾고 제목에 맞은 것이 앞선다', () => {
  const r = localFind({todos: LIST, q: '워크숍'});
  assert.equal(r.total, 4);
  const titleHits = r.items.filter(x => x.hit === '제목').map(x => x.id);
  assert.deepEqual(titleHits.sort(), ['1', '4']);
  assert.deepEqual(r.items.map(x => x.id), ['1', '4', '5', '2']);
  const byId = Object.fromEntries(r.items.map(x => [x.id, x]));
  assert.equal(byId['2'].hit, '메모');
  assert.match(byId['2'].snippet, /워크숍/);
  assert.equal(byId['5'].hit, '체크리스트');
});

test('끝낸 일은 기간과 관계없이 찾고, 안 끝낸 일이 먼저 온다', () => {
  const r = localFind({todos: LIST, q: '보도자료'});
  assert.equal(r.total, 1);
  assert.equal(r.items[0].done, true);
  const w = localFind({todos: LIST, q: '워크숍'}).items;
  assert.equal(w[0].done, false);
});

test('띄어 쓴 낱말은 모두 들어 있어야 하고 대소문자는 가리지 않는다', () => {
  assert.equal(localFind({todos: LIST, q: '워크숍 결과보고'}).total, 1);
  assert.equal(localFind({todos: LIST, q: '워크숍 없는말'}).total, 0);
  assert.equal(localFind({todos: [T({id: '9', title: 'AI 교육 신청'})], q: 'ai 교육'}).total, 1);
});

test('준 사람·사업·연결 문서·예산 계획도 찾는다', () => {
  assert.equal(localFind({todos: LIST, q: '김가나'}).items[0].hit, '사람');
  assert.equal(localFind({todos: LIST, q: '김가나'}).items[0].readonly, true);
  const biz = localFind({todos: LIST, q: '연합 교류'}).items[0];
  assert.equal(biz.id, '7'); assert.equal(biz.plan, true);
  assert.equal(localFind({todos: LIST, q: '7490'}).items[0].hit, '연결 문서');
});

test('limit 은 보여 줄 건수만 줄이고 total 은 전체를 센다', () => {
  const r = localFind({todos: LIST, q: '워크숍', limit: 2});
  assert.equal(r.items.length, 2); assert.equal(r.total, 4);
});

test('제목 없는 자료와 깨진 자료는 건너뛴다', () => {
  const r = localFind({todos: [null, {id: '', title: '워크숍'}, {id: '8', title: ''}, T({id: '10', title: '워크숍', meta: null, checklist: null})], q: '워크숍'});
  assert.equal(r.total, 1);
});

test('실제 그룹웨어 응답 모양(tdFromGw)에서도 찾는다', () => {
  const t = tdFromGw({todoSeq: 77, todoName: '[보고서] 청년 연합 캠프', contents: '현장 사진 정리', endDate: '20261210', todoStatus: '1', processRate: 30, createEmpName: '이다라'});
  const r = localFind({todos: [t], q: '현장 사진'});
  assert.equal(r.items[0].id, '77'); assert.equal(r.items[0].hit, '메모');
});

test('lfTokens·lfSnippet', () => {
  assert.deepEqual(lfTokens(' A  b '), ['a', 'b']);
  assert.equal(lfSnippet('가나다라 워크숍 마바사', ['워크숍'], 3), '…다라 워크숍 마바사');
  assert.equal(lfSnippet('없음', ['워크숍']), '');
});
