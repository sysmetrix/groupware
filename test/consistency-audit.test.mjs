// v1.151 오늘 한 개선을 같은 성격의 다른 화면에도 맞춘 정비: 홈 정책 카드(다른 주제·현장·인구), 주제별 뉴스 검색어, 범용 이어 불러오기, 설정의 확장 기능 상태.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {policyTopicAll, POLICY_TOPIC_GROUPS} from '../src/live/policy-model.mjs';
import {outlookNewsQuery} from '../src/live/outlook-model.mjs';

const src = p => fs.readFileSync(new URL('../src/live/wc/' + p, import.meta.url), 'utf8');

test('주제 18개 모두 뉴스 검색어가 있고, 법률안 낱말 때문에 엉뚱한 기사가 섞이지 않는다', () => {
  const all = policyTopicAll();
  assert.equal(all.length, 18);
  for (const t of all) {
    const q = outlookNewsQuery(t.nq || t.news || t.words, '');
    assert.ok(q && q.length > 4, t.id);
  }
  const housing = policyTopicAll().find(t => t.id === 'housing'), culture = policyTopicAll().find(t => t.id === 'culture');
  assert.ok(!outlookNewsQuery(culture.nq, '').includes('체육'), '문화·여가 뉴스에 스포츠 낱말이 없다');
  assert.ok(housing.nq.includes('청년 주거'));
  // 정부 발표·지원 서비스 검색이 쓰는 words/news 는 바뀌지 않는다
  assert.ok(culture.words.includes('체육'));
  // 모든 주제가 고르는 묶음에 있다
  const ids = new Set(POLICY_TOPIC_GROUPS.flatMap(([, v]) => v));
  for (const t of all) assert.ok(ids.has(t.id), t.id + ' 가 주제 묶음에 없다');
});

test('홈 정책 카드: 다른 주제 고르기·현장 바로가기·경기도 인구 받기가 연결돼 있다', () => {
  const h = src('policy/policy-home.js');
  assert.match(h, /data-act="hmPolMore"/);
  assert.match(h, /HOME_ACTS\.hmPolMore =/);
  assert.match(h, /POLICY_TOPIC_GROUPS/);
  assert.match(h, /policyFieldFor\(topic\.id/);
  assert.match(h, /data-v="\$\{fieldTab\}"/);
  assert.match(h, /v === 'field' \|\| v === 'facility'/);
  assert.match(h, /polPopgEnsure\(\)/);
  assert.match(h, /data-act="hmPolRefresh"[^>]*>새로고침/);
  assert.doesNotMatch(h, /data-v="bill">전체/);
  assert.match(src('outlook/outlook.js'), /topic\.nq \|\| topic\.news \|\| topic\.words/);
});

test('범용 이어 불러오기: 찾기·문서 찾기·메일 검색·할 일이 같은 방식을 쓰고 결재 목록은 그대로다', () => {
  const am = src('work/approval-mail.js');
  assert.match(am, /function autoMoreWatch\(\)/);
  assert.match(am, /\[data-auto-more\]/);
  assert.match(src('core/views.js'), /autoMoreWatch\(\)/);
  assert.match(src('areas.json'), /"autoMoreWatch"/);
  assert.match(src('work/search-board.js'), /data-act="searchMore"[^`]*data-auto-more/);
  assert.match(src('work/search-board.js'), /data-act="mineMore" data-auto-more/);
  assert.match(src('work/docs.js'), /data-act="dfMore"/);
  assert.match(src('work/docs.js'), /data-auto-more/);
  assert.match(am, /mailSearchMoreHtml/);
  assert.match(src('work/actions.js'), /HOME_ACTS\.mailSearchMore/);
  assert.match(src('todo/todo.js'), /data-act="tdMoreList" data-auto-more/);
  assert.match(src('todo/kinds.js'), /HOME_ACTS\.tdMoreList/);
  assert.match(am, /apMoreWatch\(\)/, '결재 목록 이어 불러오기는 그대로');
});

test('설정에 확장 기능 상태가 보이고, 도움말·명령 팔레트가 새 정책 동향 낱말을 안다', () => {
  assert.match(src('settings/report-settings.js'), /extCapsHtml\(\)/);
  assert.match(src('settings/report-settings.js'), /data-bwyfgw-news/);
  const ov = src('core/overlays.js');
  assert.match(ov, /노인 세대 교육 진로 일자리 창업/);
  assert.match(ov, /<b>정책 동향<\/b>/);
  assert.match(ov, /주제·자료를 고르고 ‘담기’로 근거 모으기/);
});

test('결재 목록: 보낸 곳·문서번호가 비어도 빈칸이 아니다', () => {
  const am = src('work/approval-mail.js');
  assert.match(am, /esc\(senderDisp\) \|\| '–'/);
  assert.match(am, /문서번호 없음/);
  assert.match(am, /이어서 불러오며 찾습니다/);
});
