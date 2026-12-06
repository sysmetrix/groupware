// 운영계획서 기안 고도화 검증: 교육/참가계획 분리, 기존 본문 계승, 담당 사업 우선 기록물철 추천, 작업 중 자동 업데이트 중단 방지
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as B from '../src/live/briefing.mjs';

const wcDir = new URL('../src/live/wc/', import.meta.url);
const planUiSrc = readFileSync(new URL('drafting/plan-draft.js', wcDir), 'utf8');
const engineSrc = readFileSync(new URL('drafting/draft-engine.js', wcDir), 'utf8');
const govSrc = readFileSync(new URL('safety/governance.js', wcDir), 'utf8');
const cssSrc = readFileSync(new URL('../src/live/wc.css', import.meta.url), 'utf8');

test('운영계획 생성 시 교육·참가계획의 참가비를 끌어오지 않고 기존 운영계획서 본문을 계승한다', () => {
  const joinBody = [
    '1. 전략경영실-10(2026. 11. 1.)호와 관련입니다.',
    '2. AI 교육에 참가하고자 합니다.',
    '  가. 교 육 명: AI 빌더 교육',
    '  나. 참 가 비: 금500,000원',
    '',
    '붙임  안내문 1부.  끝.',
  ].join('\r\n');
  const opBody = [
    '1. 전략경영실-20(2026. 10. 1.)호와 관련입니다.',
    '2. 2026년『청년 연구포럼』을 다음과 같이 운영하고자 합니다.',
    '  가. 사 업 명: 2026년『청년 연구포럼』',
    '  나. 운영일시: 2026. 11. 20.(금) 14:00~17:00',
    '  다. 주요내용: 청년 정책 발제 및 토론',
    '    - 발제 2건 및 패널 토의',
    '  라. 소요예산: 금1,200,000원',
    '',
    '붙임  운영계획서 1부.  끝.',
  ].join('\r\n');

  const model = B.buildPatternModel([
    {id: '1', docNo: 'X-1', title: 'AI 빌더 참가 계획', form: '일반기안문', binder: '직원교육', date: '2026-11-25', body: joinBody},
    {id: '2', docNo: 'X-2', title: '2026년『청년 연구포럼』 운영계획', form: '일반기안문', binder: '청년사업', date: '2026-10-15', body: opBody},
  ]);

  // 운영계획을 만들 때 더 최신인 참가계획(참가비 포함)을 고르지 않고 운영계획을 고른다
  const sk = B.buildPlanSkeleton(model, {title: '2026년『청년 연구포럼 2차』 운영계획', keepContent: true});
  assert.ok(sk);
  assert.doesNotMatch(sk.text, /참\s*가\s*비/);
  assert.match(sk.text, /청년 정책 발제 및 토론/);
  assert.match(sk.text, /- 발제 2건 및 패널 토의/);
  assert.match(sk.text, /금1,200,000원/);

  // 과거 운영계획이 없고 교육 참가계획만 있으면 교육 참가계획을 운영계획에 끌어오지 않고 기본 운영계획 서식을 쓴다
  const onlyJoin = B.buildPatternModel([{id: '1', docNo: 'X-1', title: 'AI 빌더 참가 계획', form: '일반기안문', binder: '직원교육', date: '2026-11-25', body: joinBody}]);
  const defSk = B.buildPlanSkeleton(onlyJoin, {title: '2026년『신규 사업』 운영계획', keepContent: true});
  assert.ok(defSk);
  assert.doesNotMatch(defSk.text, /참\s*가\s*비/);
  assert.match(defSk.text, /사 업 명: 2026년『신규 사업』/);
});

test('예산 집행 담당 사업 기준으로 기록물철을 우선 추천하고, 작업 중 자동 업데이트 중단을 막는다', () => {
  const ctx = {
    S: {settings: {budget: [{project: '청년사업단', label: '청년 참여 소셜리빙랩'}]}},
    R: B,
    patLoad: () => ({docs: {
      d1: {id: 'd1', title: '유스거버넌스 회의 운영계획', form: '일반기안문', binder: '유스거버넌스', date: '2026-11-01'},
      d2: {id: 'd2', title: '유스거버넌스 2차 회의 운영계획', form: '일반기안문', binder: '유스거버넌스', date: '2026-11-02'},
      d3: {id: 'd3', title: '2026년 청년 참여 소셜리빙랩 운영계획', form: '일반기안문', binder: '청년사업단', date: '2026-11-10'},
    }}),
  };
  const api = vm.runInNewContext(planUiSrc + '\n;({planBudgetProjects, planRecommendBinders})', ctx);
  const projs = api.planBudgetProjects();
  assert.equal(projs[0].name, '청년 참여 소셜리빙랩');
  const binders = api.planRecommendBinders(projs, '청년 참여 소셜리빙랩 운영계획', null);
  assert.equal(binders[0], '청년사업단');

  // 자동 업데이트 updIdle이 AUTO.running, S.paletteOpen, learning, 비홈 화면, 입력칸 포커스를 차단한다
  assert.match(govSrc, /AUTO\.running/);
  assert.match(govSrc, /S\.paletteOpen/);
  assert.match(govSrc, /R\.updateIdleOk\(/); // v1.74.2: 홈 화면만이 아니라 2분 넘게 쉬면 어느 화면이든
  assert.match(govSrc, /INPUT\|TEXTAREA\)\$\/\.test\(ae\.tagName/); // 글자가 든 입력칸·선택 상자는 쓰는 중

  // 600줄 제한 및 CSS 규칙
  assert.ok(engineSrc.split('\n').length <= 600);
  assert.ok(planUiSrc.split('\n').length <= 600);
  const plCss = cssSrc.slice(cssSrc.indexOf('/* 운영·참가계획 기안 준비 모달'));
  assert.doesNotMatch(plCss, /font-size:\s*(?:[0-9]|1[01])(?:\.\d+)?px/);
  assert.doesNotMatch(plCss, /#[0-9a-fA-F]{3,8}\b/);
});

test('Amaranth 10 업데이트 안내 화면 차단, 운영계획 시 직원교육 철 제외, 본문 실패 시 거짓 입력 문구를 제거한다', () => {
  assert.match(engineSrc, /const isGwUpdateScreen = d =>/);
  assert.match(engineSrc, /Amaranth\\s\*10\\s\*업데이트\|새로고침\\\(F5\\\)/);
  assert.match(engineSrc, /const bodyFailed = !!\(bodyStep && !bodyStep\.ok\)/);
  assert.match(engineSrc, /본문을 입력하지 못했습니다/);
  assert.match(engineSrc, /서식으로\\s\*입력/);

  const ctx = {
    S: {settings: {budget: [{project: '청년사업단', label: '청년 포럼'}]}},
    R: B,
    patLoad: () => ({docs: {
      e1: {id: 'e1', title: 'AI 교육 참가계획', form: '일반기안문', binder: '직원교육', date: '2026-11-25'},
    }}),
  };
  const api = vm.runInNewContext(planUiSrc + '\n;({planRecommendBinders})', ctx);
  // 운영계획(joinMode=false)에서 교육 제목이 아니면 직원교육 기록물철을 추천하지 않는다
  assert.deepEqual([...api.planRecommendBinders([{name: '청년 포럼'}], '청년 포럼 운영계획', null, false)], []);
  // 참가계획(joinMode=true)에서는 직원교육 기록물철이 추천된다
  assert.deepEqual([...api.planRecommendBinders([{name: '청년 포럼'}], 'AI 교육 참가계획', null, true)], ['직원교육']);
});

test('본문 자동 정렬(내어쓰기 계산·서식 정리), 참조 문서 기록물철 자동 반영, 2열 대형 미리보기 UI를 제공한다', () => {
  const ctx = {
    S: {settings: {budget: []}},
    R: B,
    patLoad: () => ({docs: {
      a: {id: 'a', title: '다른 사업 계획', form: '일반기안문', binder: '일반행정', date: '2026-11-01'},
    }}),
  };
  const api = vm.runInNewContext(planUiSrc + '\n;({planFormatBody, planComputeHang, planRecommendBinders})', ctx);

  // 1) 본문 서식 정리: 들여쓰기·콜론 간격·하위 불릿·다중 붙임 정렬
  const messy = [
    '1.   전략경영실-10(2026. 11. 1.)호와 관련입니다.   ',
    '2. 2026년『청년 포럼』을 다음과 같이 운영하고자 합니다.',
    '가. 사 업 명:   2026년『청년 포럼』   ',
    '나. 주요내용: 지역 청년 정책 의제 발굴 및 민관 협력 거버넌스 포럼 운영과 후속 실행과제 도출을 위한 워크숍 개최',
    '- 발제 및 토론',
    '※ 세부 일정 붙임 참조',
    '',
    '',
    '붙임 1. 운영계획서 1부.',
    '2. 포스터 1부.  끝.',
  ].join('\n');
  const formatted = api.planFormatBody(messy);
  const lines = formatted.split('\r\n');
  assert.equal(lines[0], '1. 전략경영실-10(2026. 11. 1.)호와 관련입니다.');
  assert.equal(lines[2], '  가. 사 업 명: 2026년『청년 포럼』');
  assert.equal(lines[4], '    - 발제 및 토론');
  assert.equal(lines[5], '    ※ 세부 일정 붙임 참조');
  assert.equal(lines[7], '붙임  1. 운영계획서 1부.');
  assert.equal(lines[8], '      2. 포스터 1부.  끝.');

  // 2) 긴 항목(나.)에 WebHWP 96pt 내어쓰기(hang)가 자동 계산된다
  const hang = api.planComputeHang(lines);
  assert.equal(hang[2], false);
  assert.equal(hang[3], true);

  // 3) 참조 문서 기록물철이 항상 최우선으로 핀 고정되며, 선택 시 기록물철 자동 반영 코드가 존재한다
  const rec = api.planRecommendBinders([], '청년 포럼 운영계획', {binder: '청년거버넌스'}, false, '청년거버넌스');
  assert.equal(rec[0], '청년거버넌스');
  assert.match(planUiSrc, /if \(lb && \(syncBinder \|\| !st\.binder\)\) \{ st\.binder = lb; st\.binderSrc = 'ref'; \}/);
  assert.match(planUiSrc, /hang: planComputeHang\(outLines\)/);

  // 4) 2열 대형 미리보기 워크벤치 레이아웃 확인
  assert.match(planUiSrc, /class="pl-grid"/);
  assert.match(planUiSrc, /class="pl-paper"/);
  assert.match(cssSrc, /\.wc \.pl-dlg\{width:min\(1140px,96vw\);height:min\(840px,92vh\)\}/);
  assert.match(cssSrc, /\.wc \.pl-textarea\{[^}]*min-height:420px/);
});
