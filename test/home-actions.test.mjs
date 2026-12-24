// v1.204 홈 개선: 이어서 볼 일 순서, 기한 문구, 다음 근무일, 일정·근태 건수 구분, 놓치기 쉬운 일 펼치기, 꺼 둔 대화창의 답 보이기, 비슷한 뉴스 묶기.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as model from '../src/live/home-model.mjs';
import {cuRisks} from '../src/live/chat-understand.mjs';
import {outlookNewsParse, outlookNewsFromGov} from '../src/live/outlook-model.mjs';

const read = p => readFileSync(new URL('../src/live/' + p, import.meta.url), 'utf8');
const strip = o => JSON.parse(JSON.stringify(o));

test('이어서 볼 일: 그룹웨어 급함 → 개인 기한 지남 → 개인 오늘 → 그룹웨어 나머지, 먼저 할 일은 뺀다', () => {
  const gw = [{key: 'c', title: '확인', state: 'check'}, {key: 'u2', title: '급함 늦은 기한', state: 'urgent', deadline: '12-24'}, {key: 'u1', title: '급함', state: 'urgent', deadline: '12-23'}, {key: 'w', title: '대기', state: 'wait'}];
  const late = [{id: 'l1', title: '지남', due: '2026-12-17'}], today = [{id: 't1', title: '오늘', due: '2026-12-22'}];
  const f = model.homeFollowUps({gw, late, today, skip: 'gw:u1', max: 10});
  assert.deepEqual(f.rows.map(x => x.id), ['u2', 'l1', 't1', 'c']); // 기다리는 일(wait)은 할 일이 아니다
  assert.equal(f.more, 0);
  const cut = model.homeFollowUps({gw, late, today, skip: 'my:l1', max: 2});
  assert.deepEqual(cut.rows.map(x => x.id), ['u1', 'u2']); assert.equal(cut.more, 2);
  assert.equal(model.homeNextAction(gw).key, 'u1', '먼저 할 일과 같은 순서');
  assert.deepEqual(strip(model.homeFollowUps({})), {rows: [], more: 0});
});

test('기한 문구는 며칠 지났는지·남았는지를 한 번만 적는다', () => {
  assert.equal(model.homeDueText('2026-12-17', '2026-12-22'), '기한 12/17(목) · 5일 지남');
  assert.equal(model.homeDueText('2026-12-22', '2026-12-22'), '기한 12/22(화) · 오늘까지');
  assert.equal(model.homeDueText('2027-01-02', '2026-12-31'), '기한 1/2(토) · 2일 남음');
  assert.equal(model.homeDueText('', '2026-12-22'), '');
});

test('다음 근무일은 주말과 공휴일을 건너뛴다', () => {
  assert.deepEqual(strip(model.homeNextWorkday('2026-12-22', ['20261225'])), {d8: '20261223', off: 1, label: '12/23(수)'});
  assert.deepEqual(strip(model.homeNextWorkday('2026-12-24', ['20261225'])), {d8: '20261228', off: 4, label: '12/28(월)'});
  assert.equal(model.homeNextWorkday('2026-12-31', [{date: '2027-01-01'}]).d8, '20270104');
  assert.equal(model.homeNextWorkday('x'), null);
});

function setup(over = {}) {
  const S = {view: 'home', mailSearch: {seq: 0}, settings: {}, a: {failed: [], approval: {lists: {submitted: {docs: []}}}}, raw: {data: {schedule: {start: '20261222', end: '20270105', events: [{title: '주간 회의', start: '202612221000', end: '202612221100'}], holidays: []}}, status: {}}, team: {202612: {busy: false, cal: {byDate: {20261222: [{mine: true, kind: 'leave', label: '외출', time: '09:00~09:30'}]}, depts: []}}}, homeRes: {day: '20261222', items: [], busy: false}, ...over};
  const c = {S, Date, console, fmtDays: x => x + '일', ensureTeam() {}, homeResEnsure() {}, logError() {}, mineVisible: () => c.mine || [], visibleActions: () => c.mine || [], isMine: () => true, stateOf: x => x.state, esc: x => String(x), STATE_NAME: {check: '확인'}, today: () => '2026-12-22', $: () => null, go: v => { S.view = v; }, R: {...model, cuRisks, kstNow: () => ({date: '2026-12-22', y: 2026, m: 12, d: 22, hh: c.hh ?? 10, mm: 0}), teamHomeSummary: () => ({leave: [], trip: []})}};
  vm.runInNewContext(read('wc/work/approval-mail.js') + '\n' + read('wc/home/home-view.js') + '\n' + read('wc/home/home-rail-view.js') + '\nthis.acts = HOME_ACTS;', c);
  return c;
}

test('오늘 현황: 내 외출은 그룹웨어 일정으로 세지 않고 내 근태로 따로 센다', () => {
  const c = setup(), d = c.homeData();
  assert.equal(d.gwN, 1); assert.equal(d.events.length, 2);
  assert.match(c.homeCoreHtml(d), /오늘 그룹웨어 일정 1건 · 내 근태 1건/);
});

test('먼저 할 일(개인): 홈에서 바로 완료·내일로, 이어서 볼 일은 여러 건', () => {
  const c = setup(); c.TD = {};
  const my = (id, due, x = {}) => ({id, title: '할 일 ' + id, due, canProgress: true, ...x});
  c.personalHomeDue = () => ({known: true, text: '', late: [my('a', '2026-12-17'), my('b', '2026-12-18')], today: [my('c', '2026-12-22')]});
  c.mine = [{key: 'g', title: '자료 요청', state: 'check', headline: '메일'}];
  const h = c.homeFirstHtml(c.homeData());
  assert.match(h, /data-act="homeTd" data-v="done" data-id="a"/); assert.match(h, /data-act="homeTd" data-v="later" data-id="a"/);
  assert.match(h, /기한 12\/17\(목\) · 5일 지남/);
  assert.deepEqual([...h.matchAll(/hm-next-r" data-act="(\w+)" data-(?:id|v)="(\w+)"/g)].map(m => m[1] + ':' + m[2]), ['tdSel:b', 'tdSel:c', 'homeNext:g']);
  c.personalHomeDue = () => ({known: true, text: '', late: [my('r', '2026-12-17', {readonly: true, canProgress: false})], today: []});
  assert.doesNotMatch(c.homeFirstHtml(c.homeData()), /data-act="homeTd"/, '바꿀 수 없는 할 일에는 단추를 두지 않는다');
});

test('완료·내일로를 연달아 눌러도 다음 할 일까지 처리하지 않는다', async () => {
  const c = setup(), ran = []; c.setTimeout = fn => { setTimeout(fn, 0); return 0; }; c.TD = {laterBusy: false};
  let list = ['a', 'b']; c.personalHomeDue = () => ({known: true, text: '', late: list.map(id => ({id, title: id, due: '2026-12-17', canProgress: true})), today: []});
  let done; c.acts.tdToggle = el => { ran.push('done:' + el.dataset.id); list = list.filter(x => x !== el.dataset.id); return new Promise(r => { done = r; }); };
  c.acts.tdLater = el => { ran.push('later:' + el.dataset.id); };
  const p = c.acts.homeTd({dataset: {id: 'a'}}, 'done', {});
  assert.match(c.homeFirstHtml(c.homeData()), /data-id="b" disabled/, '저장 중에는 다음 할 일의 단추를 잠근다');
  await c.acts.homeTd({dataset: {id: 'b'}}, 'done', {}); assert.deepEqual(ran, ['done:a']);
  done(); await p;
  assert.doesNotMatch(c.homeFirstHtml(c.homeData()), / disabled/); await c.acts.homeTd({dataset: {id: 'b'}}, 'later', {}); assert.deepEqual(ran, ['done:a', 'later:b']);
});

test('놓치기 쉬운 일을 누르면 이유가 홈 안에 펼쳐지고, 누르면 그 업무로 간다', () => {
  const c = setup(); c.mine = [{key: 'm1', title: '자료 제출 요청', state: 'todo', type: 'mail', base: 'mailUnreadAsk', when: '2026-12-18'}];
  let h = c.homeSignalsHtml(c.homeData());
  assert.match(h, /aria-expanded="false"/); assert.doesNotMatch(h, /id="hmRisk"/);
  c.acts.homeRisks(); h = c.homeSignalsHtml(c.homeData());
  assert.match(h, /aria-expanded="true"/); assert.match(h, /data-act="homeNext" data-v="m1"/); assert.match(h, /요청 메일을 4일째 읽지 않았습니다/);
  c.mine = []; assert.doesNotMatch(c.homeSignalsHtml(c.homeData()), /id="hmRisk"/, '모두 처리하면 펼침도 사라진다');
});

test('근무가 끝나면 다음 근무일을 미리 알리고, 근무 중에는 알리지 않는다', () => {
  const c = setup(); c.hh = 18; let d = c.homeData();
  assert.match(c.homeRailHtml(d, null), /다음 근무일 <b>12\/23\(수\)<\/b> 그룹웨어 일정 0건[^<]*<button[^>]*data-act="homeRailTo" data-v="1"/);
  c.hh = 10; assert.doesNotMatch(c.homeRailHtml(c.homeData(), null), /다음 근무일/);
});

test('꺼 둔 홈 대화창: 직접 물으면 보이고, 닫거나 자동화 문장뿐이면 보이지 않는다', () => {
  const ui = read('wc/chat/ui.js'), a = ui.indexOf('  function chatOnHome()'), b = ui.indexOf('  // 대화 영역만 다시 그린다.');
  let off = true, painted = 0; const st = {msgs: []}, acts = {};
  const c = {homeOff: () => off, chatState: () => st, renderMain: () => painted++, HOME_ACTS: acts};
  vm.runInNewContext(ui.slice(a, b) + '\nthis.f = chatOnHome;', c);
  assert.equal(c.f(), false);
  st.msgs.push({id: '1', role: 'user', restored: true}, {id: '2', role: 'user', auto: '아침'}, {id: '3', role: 'ai'});
  assert.equal(c.f(), false, '지난 대화와 자동화 문장으로는 열지 않는다');
  st.msgs.push({id: '4', role: 'user'}, {id: '5', role: 'ai'}); assert.equal(c.f(), true);
  acts.chatHomeClose(); assert.equal(painted, 1); assert.equal(c.f(), false);
  st.msgs.push({id: '6', role: 'user'}); assert.equal(c.f(), true, '다시 물으면 다시 보인다');
  acts.chatHomeClose(); st.homeAsk = true; assert.equal(c.f(), true, '대화 열기를 누르면 물은 말이 없어도 보인다'); acts.chatHomeClose(); assert.equal(c.f(), false);
  off = false; st.msgs = []; assert.equal(c.f(), true, '켜 둔 사람은 늘 보인다');
});

test('비슷한 기사는 한 줄로 묶고, 같은 기관의 다른 소식은 묶지 않는다', () => {
  const now = Date.UTC(2026, 11, 22, 9), it = (t, m) => ({title: t + ' - 매체', link: 'https://n.example/' + m, pubDate: `2026-12-22 08:${String(m).padStart(2, '0')}:00`});
  const rows = outlookNewsParse({status: 'ok', items: [
    it('가나다·라마바 한들구의원, 청소년 정책 참여 확대 방안 모색', 50), it('한들구의회, 청소년 정책 참여 확대…제도적 기반 마련 모색', 40),
    it('가나다·라마바 한들구의원, 청소년 정책 참여 활성화 방안 모색', 30), it('한들구의회, 청소년 참여 확대 정책간담회 열어', 20),
    it('부천여성청소년재단 푸른숲청소년센터, 난타발표회 개최', 10), it('부천여성청소년재단 푸른숲청소년센터, 특수학급과 함께 숲학교 마무리', 5)]}, now);
  assert.deepEqual(rows.map(r => r.more || 0), [3, 0, 0]);
  assert.equal(rows[0].also.length, 3); assert.ok(rows[0].also.every(x => x.title && /^https:/.test(x.link)), '묶인 기사도 제목과 주소가 남아 열 수 있다');
  const gov = outlookNewsFromGov([{url: 'https://k.example/1', name: '가나다라마바 지원 사업 공고', date: '20261221'}, {url: 'https://k.example/2', name: '가나다라마바 지원 사업 결과', date: '20261220'}]);
  assert.equal(gov.length, 2, '정부 발표는 묶지 않는다');
});

test('집행액이 반올림으로 예산과 같아 보이면 원 단위로 적는다', () => {
  const c = {HOME_ACTS: {}, esc: String, pct: x => x + '%', R: model, fmtDays: String};
  vm.runInNewContext(read('wc/home/home-cards.js') + '\nthis.f = homeBudgetHtml;', c);
  const html = c.f({loaded: true, budgetProjects: [{project: 'A', rows: [{budget: 10000000, executed: 9998477}]}], elapsedPct: null});
  assert.match(html, /집행 9,998,477원 \/ 예산 1,000만 · 남은 1,523원/);
});
