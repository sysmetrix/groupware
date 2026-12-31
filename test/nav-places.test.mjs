import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';

const base = new URL('../src/live/wc/', import.meta.url), files = readdirSync(base, {recursive: true}).map(String).filter(f => f.endsWith('.js'));
const src = files.map(f => readFileSync(new URL(f.replaceAll('\\', '/'), base), 'utf8')).join('\n');

// 화면 안의 눌림 버튼(segBar)을 새로 만들면 여기에 적는다: 뒤로 가기로 돌아올 화면이면 등록한 메뉴 이름, 아니면 이유.
const SEG = {
  favHowAll: '즐겨찾기 관리 창의 설정(화면을 옮기지 않는다)',
  bMode: 'budget', bmView: 'budget', budgetTab: 'budget', todoSrc: 'today', monPick: 'monitor', monMode: 'monitor', gcalMode: 'gcal', resSel: 'resource', boardBy: 'board', tdView: 'mytodo', mailFilter: 'mail', dfMode: 'docs', kpiMonth: 'kpi', rpScope: 'overview', rpTemplate: 'report', rpEdMode: 'report',
  bmMineSort: '정렬', area: '거르기', calLayer: '거르기', tdFilter: '거르기', apStatus: '거르기', bbsUnread: '거르기', mailReceiptAll: '거르기', polGrant: '거르기', polGrantArea: '거르기', trSel: '거르기', dpSpan: '거르기', rvZoom: '배율', wkPreset: '거르기', rpAuditRange: '거르기',
  rcKind: '모집 선정 안내 창 안의 선정·대기·미이수 문안 고르기(화면을 옮기지 않는다)',
};
const registered = new Set([...src.matchAll(/NAV_AT\.(\w+) = \{/g)].map(m => m[1]));
for (const m of src.matchAll(/(?:^|[\s{,])(\w+): \{\s*at: \(\) =>/g)) registered.add(m[1]);

test('메뉴 안에서 화면이 바뀌는 메뉴는 모두 뒤로 가기 자리를 등록한다', () => {
  for (const v of ['today', 'mytodo', 'board', 'calendar', 'gcal', 'resource', 'attendance', 'approval', 'mail', 'notifications', 'bbs', 'search', 'docs', 'people', 'settings', 'monitor', 'policy', 'kpi']) assert.ok(registered.has(v), v);
});

test('새 보기 단추를 만들면 뒤로 가기 자리인지 거르기인지 정한다', () => {
  for (const [, act] of src.matchAll(/segBar\('[^']*', *'(\w+)'/g)) {
    const to = SEG[act]; assert.ok(to, act + ': 뒤로 가기로 돌아올 화면이면 NAV_AT에 등록하고, 아니면 이유를 이 표에 적으세요');
    if (/^[a-z]+$/.test(to) && to !== 'budget') assert.ok(registered.has(to), act + ' → ' + to);
  }
});
