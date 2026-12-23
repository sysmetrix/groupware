import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import * as T from '../src/live/todo-plan.mjs';
import {handlerOf} from './lib/handlers.mjs';

const GW = 'https://gw.bwyf.or.kr';
const MEMO = `▶ 결과보고 미상신 · 종료 후 18일 · 성장판(FAN)Ⅱ(8330호)

■ 사업명: 2026. 『부천 청소년활동가‘성장판(FAN)Ⅱ’』 운영계획
■ 계획서: 전략경영실-8330 (2026-11-16)
${GW}/#/popup?MicroModuleCode=ea&diKeyCode=77485&callComp=UCAP001
■ 결과보고: 전략경영실-1 (2026-12-01) 결과보고 제목
${GW}/#/popup?MicroModuleCode=ea&diKeyCode=99999&callComp=UCAP001
  · 변경: 전략경영실-2 (2026-08-06) 변경 계획`;

test('메모 속 기안문 주소를 찾아 이름과 설명을 붙인다', () => {
  const l = T.tdMemoLinks(MEMO, GW);
  assert.equal(l.length, 2);
  assert.equal(l[0].kind, 'doc');
  assert.equal(l[0].label, '기안문 바로가기');
  assert.equal(l[0].hint, '계획서: 전략경영실-8330 (2026-11-16)');
  assert.match(l[0].url, /diKeyCode=77485/);
  assert.match(l[1].hint, /^결과보고: 전략경영실-1/);
});

test('같은 주소는 한 번만, 12개까지', () => {
  const dup = `${GW}/#/popup?MicroModuleCode=ea&diKeyCode=1&callComp=UCAP001\n${GW}/#/popup?MicroModuleCode=ea&diKeyCode=1&callComp=UCAP001`;
  assert.equal(T.tdMemoLinks(dup, GW).length, 1);
  const many = Array.from({length: 20}, (_, i) => `${GW}/#/popup?MicroModuleCode=ea&diKeyCode=${i}&callComp=UCAP001`).join('\n');
  assert.equal(T.tdMemoLinks(many, GW).length, 12);
});

test('다른 사이트·javascript·계정 주소는 버리고, 끝의 문장부호는 뗀다', () => {
  const m = `https://evil.example/#/popup?diKeyCode=1\njavascript:alert(1)\nhttps://user:pw@gw.bwyf.or.kr/#/popup?a=1\n(${GW}/#/popup?MicroModuleCode=ea&diKeyCode=7&callComp=UCAP001).`;
  const l = T.tdMemoLinks(m, GW);
  assert.equal(l.length, 1);
  assert.match(l[0].url, /diKeyCode=7&callComp=UCAP001$/);
  assert.deepEqual(T.tdMemoLinks(MEMO, ''), []);
  assert.deepEqual(T.tdMemoLinks('', GW), []);
});

test('할 일·그 밖의 그룹웨어 화면은 이름이 다르다', () => {
  const l = T.tdMemoLinks(`${GW}/#/popup?callComp=UGAP012&MicroModuleCode=kiss&todoSeq=td1\n${GW}/#/UD/UDA/UDA0000?moduleCode=UD`, GW);
  assert.deepEqual(l.map(x => x.kind), ['todo', 'gw']);
});

test('바깥 웹 주소: web 을 준 때만, 사이트 주소를 이름으로, 계정이 든 주소·다른 프로토콜은 버린다', () => {
  const m = `신청서 양식\nhttps://www.example.com/form?a=1.\nhttps://user:pw@example.com/x\njavascript:alert(1)\n${GW}/#/popup?MicroModuleCode=ea&diKeyCode=7&callComp=UCAP001`;
  assert.deepEqual(T.tdMemoLinks(m, GW).map(x => x.kind), ['doc']);
  const l = T.tdMemoLinks(m, GW, {web: true});
  assert.deepEqual(l.map(x => [x.kind, x.label]), [['web', 'example.com'], ['doc', '기안문 바로가기']]);
  assert.equal(l[0].url, 'https://www.example.com/form?a=1');
  assert.equal(l[0].hint, '신청서 양식');
  assert.deepEqual(T.tdMemoLinks('시안\nhttps://example.com/a\nhttps://example.com/b', GW, {web: true}).map(x => x.hint), ['시안', ''], '윗줄 설명은 바로 다음 주소에만 붙는다');
});

test('연결 이름: 종류·문서번호·제목을 나누고, 잘린 제목은 원래 제목으로 되살리거나 … 을 붙인다', () => {
  const ti = '[계획서] 2026년「청년 참여 사회혁신 소셜리빙랩」 운영계획', cut = ti.slice(0, 24);
  assert.deepEqual(T.tdLinkInfo({t: 'doc', no: '전략경영실-1', ti: cut}, ti.slice(6)), {kind: '계획서', no: '전략경영실-1', title: ti.slice(6)});
  assert.match(T.tdLinkInfo({t: 'doc', no: '전략경영실-1', ti: cut}).title, /…$/);
  assert.deepEqual(T.tdLinkInfo({t: 'doc', ti: '[안내] 회의'}), {kind: '문서', no: '', title: '[안내] 회의'});
  assert.equal(T.tdLinkInfo({t: 'mail', ti: '회의 안내'}).kind, '메일');
  assert.equal(T.tdLinkInfo({t: 'doc', no: 'A-1', ti: 'A-1'}).title, '');
});

test('메모 주소를 연결 문서로: 종류·번호를 읽고, 저장 뒤에도 같은 문서를 가리키며, 메모에서는 그 주소만 빠진다', () => {
  const l = T.tdMemoLinks(MEMO, GW), x = T.tdMemoToLn(l[0]);
  assert.deepEqual([x.k, x.no, x.ti], ['u:77485', '전략경영실-8330', '[계획서] 2026-11-16']);
  const saved = T.tdMetaParse(T.tdMetaCompose('', {ln: [x]}).text).meta.ln[0];
  assert.equal(saved.u, l[0].url);
  const memo = T.tdMemoDropUrl(MEMO, l[0].url);
  assert.equal(memo.split('\n').length, MEMO.split('\n').length - 1);
  assert.match(memo, /■ 계획서: 전략경영실-8330/);
  assert.match(memo, /diKeyCode=99999/);
  assert.equal(T.tdMemoDropUrl(`양식(${l[0].url}) 확인`, l[0].url), '양식 확인');
  assert.equal(T.tdMemoDropUrl(MEMO, GW + '/none'), MEMO);
  assert.equal(T.tdMemoToLn(T.tdMemoLinks(`${GW}/#/UD/UDA/UDA0000?moduleCode=UD`, GW)[0]), null);
  assert.equal(T.tdMemoToLn(undefined), null);
});

test('목록 줄 메모: 주소만 있는 줄은 건너뛰고 첫 글줄을 보인다', () => {
  assert.equal(T.tdMemoLine(`${GW}/#/popup?diKeyCode=1\n■ 시안 비교 (${GW}/x)`), '■ 시안 비교');
  assert.equal(T.tdMemoLine(GW + '/x'), '');
});

const read = f => readFileSync(new URL('../src/live/wc/todo/' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const cutOf = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return s.slice(i, j); };
const escH = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
function screen(todo, over = {}) {
  const els = {}, toasts = [], opened = [];
  const ctx = vm.createContext({R: T, TD: {sel: todo.id, ...over}, S: {raw: {data: {approval: {lists: {submitted: {docs: [{docId: 10, title: '연합 발표회 운영계획 전체 제목'}]}}}}}}, HOME_ACTS: {}, URL, URLSearchParams,
    esc: escH, ic: n => `<svg data-ic="${n}"></svg>`, location: {origin: GW}, $: s => els[s] || null, todoFind: id => id === todo.id ? todo : null, toast: s => toasts.push(s), todoDraftFromEditor: () => ({}),
    window: {open: (...a) => { opened.push(a); return {}; }}, GW: {links: {doc: () => ''}}, currentKey: 'u1', store: {get: () => null, set: () => true}, document: {hidden: false}, clearTimeout, setTimeout});
  const ed = read('editor.js'), views = read('todo-views.js'), acts = read('actions.js');
  vm.runInContext(cutOf(ed, '  function todoLinkCandidates(q) {', '  // v1.86 첨부') + cutOf(ed, '  function todoLinkFull(l) {', '  function todoChecklistHtml(') + cutOf(ed, '  function todoLinksHtml(t', '  // 체크리스트·연결 칸만')
    + "function todoRefreshSections() { const b = $('#tdeLn'); if (b) b.innerHTML = todoLinksHtml(todoFind(TD.sel), {memo: ($('#tdeMemo') || {}).value}); }\n" + cutOf(views, '  HOME_ACTS.tdLinkClose =', '  HOME_ACTS.tdLinkOpen =') + cutOf(acts, '  HOME_ACTS.tdMemoLinkTab =', '  HOME_ACTS.markDone ='), ctx);
  return {ctx, els, toasts, opened, html: (o) => ctx.todoLinksHtml(todo, o)};
}
const DOC = id => `${GW}/#/popup?MicroModuleCode=ea&diKeyCode=${id}&callComp=UCAP001`;
const lnOf = (id, extra = {}) => ({t: 'doc', k: 'u:' + id, no: '기획-' + id, ti: '[계획서] 연합 발표회', u: DOC(id), ...extra});

test('문서·링크 칸: 연결 문서와 메모 주소가 한 목록에 나오고, 이미 연결한 주소는 되풀이하지 않으며, 원래 제목을 되살린다', () => {
  const s = screen({id: 't1', memo: `${DOC(10)}\n결과보고: 기획-20\n${DOC(20)}\nhttps://example.com/a`, meta: {ln: [lnOf(10)]}});
  const h = s.html();
  assert.equal((h.match(/class="td-lk"/g) || []).length, 3);
  assert.match(h, /연합 발표회 운영계획 전체 제목/);
  assert.match(h, /data-act="tdLinkTab" data-i="0"/);
  assert.match(h, /data-act="tdMemoToLink"/);
  assert.match(h, /data-act="tdMemoWebTab" data-url="https:\/\/example\.com\/a"/);
  assert.match(h, /aria-label="계획서 기획-10 연결 끊기"/);
  const ro = s.html({ro: true});
  assert.doesNotMatch(ro, /tdLinkDel|tdMemoToLink|tdLinkFind/);
  assert.equal(screen({id: 't2', memo: '', meta: {}}).html({ro: true}), '');
});

test('문서·링크 칸: 제목·메모의 HTML 은 글자로만 보인다', () => {
  const h = screen({id: 't1', memo: `<img src=x onerror=alert(1)>\n${DOC(20)}`, meta: {ln: [lnOf(30, {ti: '<b>x</b>"', no: '<i>'})]}}).html();
  assert.doesNotMatch(h, /<img|<b>x|<i>/);
});

test('연결 끊기는 되돌릴 수 있고, 다른 할 일로 옮기면 되돌리기가 보이지 않는다', () => {
  const s = screen({id: 't1', memo: '', meta: {ln: [lnOf(1), lnOf(2), lnOf(3)]}}), box = s.els['#tdeLn'] = {innerHTML: ''};
  s.ctx.HOME_ACTS.tdLinkDel({dataset: {i: '1'}});
  assert.deepEqual(Array.from(s.ctx.TD.edMeta.ln, l => l.k), ['u:1', 'u:3']);
  assert.equal(s.ctx.TD.dirty, true); assert.match(box.innerHTML, /기획-2 연결을 끊었습니다.*tdLinkUndo/);
  s.ctx.HOME_ACTS.tdLinkUndo();
  assert.deepEqual(Array.from(s.ctx.TD.edMeta.ln, l => l.k), ['u:1', 'u:2', 'u:3']);
  s.ctx.HOME_ACTS.tdLinkDel({dataset: {i: '0'}}); s.ctx.TD.sel = 'other';
  assert.doesNotMatch(s.html(), /tdLinkUndo/);
});

test('연결로 옮기기: 메모에서 주소를 빼고 연결을 더하며, 자리가 없으면 메모를 그대로 둔다', () => {
  const memo = `계획서: 기획-20\n${DOC(20)}\n남길 글`;
  const s = screen({id: 't1', memo, meta: {ln: [lnOf(1)]}}); s.els['#tdeMemo'] = {value: memo}; s.els['#tdeLn'] = {innerHTML: ''};
  s.ctx.HOME_ACTS.tdMemoToLink({dataset: {url: DOC(20)}});
  assert.equal(s.els['#tdeMemo'].value, '계획서: 기획-20\n남길 글');
  assert.deepEqual(Array.from(s.ctx.TD.edMeta.ln, l => l.no), ['기획-1', '기획-20']);
  const full = screen({id: 't1', memo, meta: {ln: Array.from({length: T.TD_MAX_LN}, (_, i) => lnOf(100 + i))}}); full.els['#tdeMemo'] = {value: memo}; full.els['#tdeLn'] = {innerHTML: ''};
  full.ctx.HOME_ACTS.tdMemoToLink({dataset: {url: DOC(20)}});
  assert.equal(full.els['#tdeMemo'].value, memo); assert.match(full.toasts[0], /10개까지/); assert.ok(!full.ctx.TD.edMeta);
});

test('찾기 칸에 기안문 주소를 붙여 넣으면 그 문서 하나만 후보로 나온다', () => {
  const s = screen({id: 't1', memo: '', meta: {}});
  const c = s.ctx.todoLinkCandidates(DOC(55));
  assert.equal(c.length, 1); assert.equal(c[0].k, 'u:55');
});

test('목록 줄 바로 열기: 최대 3개와 나머지 수, 연결은 새 탭·바깥 주소는 opener 없이 연다', () => {
  const todo = {id: 't1', memo: 'https://example.com/a', meta: {ln: [1, 2, 3].map(i => lnOf(i))}}, s = screen(todo), h = s.ctx.todoQuickLinksHtml(todo);
  assert.equal((h.match(/data-act="tdLinkQuick"/g) || []).length, 3); assert.match(h, /외 1개/);
  assert.equal(s.ctx.todoQuickLinksHtml({id: 't2', memo: '글만', meta: {}}), '');
  s.ctx.HOME_ACTS.tdLinkQuick({dataset: {id: 't1', i: '1'}});
  assert.equal(s.opened[0][0], DOC(2));
  s.ctx.HOME_ACTS.tdMemoWebTab({dataset: {url: 'https://example.com/a'}});
  assert.deepEqual(s.opened[1], ['https://example.com/a', '_blank', 'noopener,noreferrer']);
  s.ctx.HOME_ACTS.tdMemoWebTab({dataset: {url: 'javascript:alert(1)'}});
  assert.equal(s.opened.length, 2);
});

test('화면 연결: 문서·링크 칸은 기한보다 위에 있고, 처리기는 같은 출처만 새 탭으로 열며, 찾기는 입력하는 대로 바뀐다', () => {
  const ed = read('editor.js'), body = cutOf(ed, '  function todoEditorHtml()', '  // ----- 문서·링크');
  assert.ok(body.indexOf('id="tdeLn"') > 0 && body.indexOf('id="tdeLn"') < body.indexOf("todoDateField('tdeStart'"));
  assert.match(read('todo-views.js'), /todoLinksHtml\(t, \{ro: true\}\)/);
  const h = handlerOf('tdMemoLinkTab', read('actions.js'));
  assert.match(h, /R\.tdMemoLinks\(el\.dataset\.url \|\| '', location\.origin\)/);
  assert.match(h, /window\.open\(link\.url, '_blank'\)/);
  const inp = read('todo-handlers.js');
  assert.match(inp, /t\.id === 'tdeMemo' && !composing/); assert.match(inp, /t\.id === 'tdeLinkQ'\) \{ TD\.linkQ = t\.value/);
});

test('문서 전체 이름: 문서번호로 찾되 문서 키가 같은 것만 쓰고, 찾은 것은 보관해 다시 찾지 않는다', async () => {
  const cut = '[계획서] 2026년「청년 참여 사회혁신 소', full = '2026년「청년 참여 사회혁신 소셜리빙랩」운영계획';
  const s = screen({id: 't1', memo: '', meta: {}}), asked = [], saved = [];
  s.ctx.store.set = (k, v) => { saved.push([k, {...v}]); return true; };
  s.ctx.GW.search = async w => { asked.push(w); return {groups: {doc: {items: [{docId: '999', title: '번호만 같은 다른 문서'}, {docId: '77', title: full}]}}}; };
  const l = lnOf(77, {ti: cut});
  assert.match(s.ctx.todoQuickLinksHtml({id: 't1', memo: '', meta: {ln: [l]}}), /data-dt="77"[^>]*data-dt-name="[^"]*…"/);
  assert.deepEqual(await Promise.all([s.ctx.docTitleLoad(l), s.ctx.docTitleLoad(l)]), [full, full]);
  assert.deepEqual(asked, ['기획-77'], '동시에 불러도 한 번만 찾는다');
  assert.equal(await s.ctx.docTitleLoad(l), full); assert.equal(asked.length, 1);
  assert.deepEqual(saved, [['docTitles', {77: full}]]);
  assert.match(s.ctx.todoQuickLinksHtml({id: 't1', memo: '', meta: {ln: [l]}}), /data-dt-name="2026년「청년 참여 사회혁신 소셜리빙랩」운영계획"/);
});

test('문서 전체 이름: 못 찾거나 조회가 실패하면 지어내지 않고, 미리 찾기는 끝낸 일·메일을 빼고 못 찾은 것을 되풀이하지 않는다', async () => {
  const s = screen({id: 't1', memo: '', meta: {}}), asked = [];
  s.ctx.GW.search = async w => { asked.push(w); return {groups: {doc: {items: [{docId: '5', title: '다른 문서'}]}}}; };
  const list = [{done: false, memo: '', meta: {ln: [lnOf(88), {t: 'mail', k: 'mail:INBOX:1', ti: '메일'}]}}, {done: true, memo: '', meta: {ln: [lnOf(89)]}}];
  await s.ctx.docTitlePrefetch(list);
  assert.deepEqual(asked, ['기획-88', '88']);
  await s.ctx.docTitlePrefetch(list); assert.equal(asked.length, 2);
  s.ctx.GW.search = async () => { throw new Error('끊김'); };
  assert.equal(await s.ctx.docTitleLoad(lnOf(90)), '');
});
