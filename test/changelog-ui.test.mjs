// 업데이트 내역 창 문구 정리·다운로드 버튼(배포판/전체판)·확장 버전 안내·가독성 개선 검증(v1.275~v1.276).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const clSrc = fs.readFileSync(new URL('../src/live/wc/core/changelog.js', import.meta.url), 'utf8');
const cssSrc = fs.readFileSync(new URL('../src/live/wc.css', import.meta.url), 'utf8');

function renderChangelog(changelog, {version = '1.276.0', all = 200, up = null, aiAllowed = true, extVer = ''} = {}) {
  const overlay = {innerHTML: ''};
  const ctx = {
    S: {paletteOpen: false, settings: {autoUpdate: true}},
    VERSION: version,
    GW: {version},
    R: {
      CHANGELOG: changelog,
      CHANGELOG_ALL: all,
      compareVersions: (a, b) => a.localeCompare(b, undefined, {numeric: true}),
    },
    store: {get: () => up},
    versionInfo: () => ({applied: '12/29 11:00', from: '1.275.0'}),
    allowed: k => (k === 'aiAssistant' ? aiAllowed : true),
    ic: () => '',
    esc: s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c])),
    $: () => overlay,
    document: {documentElement: {getAttribute: k => (k === 'data-bwyfgw-ext' ? extVer : null)}},
  };
  vm.runInNewContext(`${clSrc}\nopenChangelog();`, ctx);
  return overlay.innerHTML;
}

test('업데이트 내역에서 옛 버전 재매김 안내 문구를 완전히 제거하고 가독성 구조를 적용한다', () => {
  assert.doesNotMatch(clSrc, /0\.1\.0부터 다시 매겼습니다/);
  assert.doesNotMatch(clSrc, /옛 표기/);
  assert.match(clSrc, /aria-label="업데이트 내역" data-changelog="1"/);
  assert.match(clSrc, /R\.CHANGELOG_ALL/);
  assert.equal((clSrc.match(/style="[^"$]*"/g) || []).length, 0, '정적 인라인 style 대신 CSS 클래스 사용');

  const html = renderChangelog([
    {v: '1.276.0', date: '2026-12-29', old: '', title: '업데이트 내역 확장 버전 안내', items: ['첫 번째 항목|두 번째 항목']},
    {v: '1.275.0', date: '2026-12-29', old: '', title: '이전 상세 버전', items: ['세부 내용']},
    {v: '1.270.0', date: '2026-12-28', old: '', title: '제목만 있는 이전 버전', items: []},
  ], {extVer: '1.275.0'});

  assert.doesNotMatch(html, /0\.1\.0부터 다시 매겼습니다/);
  assert.doesNotMatch(html, /옛 표기/);
  assert.match(html, /class="cl-item cur" open/);
  assert.match(html, /<li>첫 번째 항목<\/li><li>두 번째 항목<\/li>/, '| 구분 항목을 별도 목록 줄로 분리');
  assert.match(html, /class="cl-older-sec"/, '상세 항목이 없는 과거 버전은 이전 버전 요약 목록으로 분리');
  assert.match(html, /class="cl-old-row"/);
  assert.doesNotMatch(html, /자세한 내용은 <a[^>]+>릴리스 기록<\/a>에 있습니다/, '빈 details 펼침 대신 요약 행 사용');
  assert.match(cssSrc, /\.wc \.cl-dlg\{/);
  assert.match(cssSrc, /\.wc \.cl-sum::after\{/);

  // 다운로드 버튼: 전체판 허용 시 배포판·전체판 모두 제공, 직원용 배포판(aiAllowed=false)에서는 배포판만 제공
  assert.match(html, /gw-bisu-extension-lite\.zip[^>]*>배포판 내려받기<\/a>/);
  assert.match(html, /gw-bisu-extension\.zip[^>]*>전체판 내려받기<\/a>/);
  assert.match(html, /확장 v1\.275\.0/, '설치된 확장 버전을 헤더 메타에 함께 표시한다');
  assert.doesNotMatch(html, /확장 교체 권장/, '기준 버전(1.270.3) 이상이면 교체 권장을 띄우지 않는다');

  const liteHtml = renderChangelog([{v: '1.276.0', date: '2026-12-29', old: '', title: 't', items: ['a']}], {aiAllowed: false, extVer: '1.221.0'});
  assert.match(liteHtml, /gw-bisu-extension-lite\.zip[^>]*>배포판 내려받기<\/a>/);
  assert.doesNotMatch(liteHtml, /gw-bisu-extension\.zip/, '직원용 배포판 정책에서는 전체판 내려받기를 노출하지 않는다');
  assert.match(liteHtml, /확장 교체 권장/, '기준 버전 미만 구형 확장이면 교체 권장 배지와 안내를 표시한다');
  assert.match(liteHtml, /policy\.js/);
  assert.match(liteHtml, /배포판 내려받기<\/b>로 기존 확장 폴더에 덮어쓴/);
});
