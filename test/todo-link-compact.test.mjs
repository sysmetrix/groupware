import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../src/live/todo-plan.mjs';

const O = 'https://gw.bwyf.or.kr';
const doc = (id, no, ti) => ({t: 'doc', k: 'u:' + id, ti, no, u: `${O}/#/popup?MicroModuleCode=ea&diKeyCode=${id}&callComp=UCAP001`});
const LONG = '[상반기 결과보고] 2026년 재단 전략경영 체계에 따른 핵심성과지표(KPI) 상반기 추진 현황 결과보고';

test('연결 저장: 주소를 키에서 다시 만들고 제목은 24자로 줄여 짧게 저장한다', () => {
  const ln = [doc(44385, '전략경영실-5205', LONG), doc(57243, '전략경영실-6382', LONG), doc(57875, '전략경영실-6474', LONG)];
  const c = T.tdMetaCompose('메모', {ln});
  assert.ok(c.ok);
  assert.ok(!c.text.includes('popup'), '주소 글자가 저장 글에 남지 않는다');
  assert.ok(!c.text.includes('callComp'));
  assert.match(c.text, /연결: 전략경영실-5205 · 전략경영실-6382 · 전략경영실-6474\n/);
  assert.ok(c.length < 420, `3개 연결이 420자 안이어야 한다: ${c.length}`);
  const p = T.tdMetaParse(c.text);
  assert.equal(p.memo, '메모');
  assert.equal(p.meta.ln.length, 3);
  assert.equal(p.meta.ln[0].k, 'u:44385');
  assert.equal(p.meta.ln[0].no, '전략경영실-5205');
  assert.equal(p.meta.ln[0].u, `${O}/#/popup?MicroModuleCode=ea&diKeyCode=44385&callComp=UCAP001`);
  assert.equal(p.meta.ln[0].ti, LONG.slice(0, 24));
  // 둘째·셋째 연결도 첫째와 같은 방식으로 주소가 복원된다
  for (const l of p.meta.ln) assert.equal(l.u, `${O}/#/popup?MicroModuleCode=ea&diKeyCode=${l.k.slice(2)}&callComp=UCAP001`);
});

test('연결 저장: 키에서 만들 수 없는 주소·메일 정보는 따로 담는다', () => {
  const other = {t: 'doc', k: 'sub:99', ti: '내 상신', no: 'A-1', u: `${O}/#/popup?MicroModuleCode=ea&diKeyCode=77&callComp=UCAP002`};
  const mail = {t: 'mail', k: 'mail:INBOX:812', ti: '회의 안내', mb: 'INBOX', uid: '812'};
  const p = T.tdMetaParse(T.tdMetaCompose('', {ln: [other, mail]}).text);
  assert.equal(p.meta.ln[0].u, other.u);
  assert.equal(p.meta.ln[0].k, 'sub:99');
  assert.deepEqual([p.meta.ln[1].t, p.meta.ln[1].mb, p.meta.ln[1].uid, p.meta.ln[1].ti], ['mail', 'INBOX', '812', '회의 안내']);
});

test('연결 저장: 옛 객체 모양으로 저장된 할 일도 그대로 읽고, 다시 저장하면 짧아진다', () => {
  const oldText = `메모\n\n— GW 비서 정보(이 아래는 고치지 마세요) —\n연결: 전략경영실-5205\n⟦gwb:${JSON.stringify({ln: [doc(44385, '전략경영실-5205', LONG)], v: 1})}⟧`;
  const p = T.tdMetaParse(oldText);
  assert.equal(p.broken, false);
  assert.equal(p.meta.ln[0].ti, LONG);
  const again = T.tdMetaCompose(p.memo, p.meta);
  assert.ok(again.length < oldText.length - 100);
  assert.equal(T.tdMetaParse(again.text).meta.ln[0].k, 'u:44385');
});

test('연결 저장: 10개까지 1,500자 안에 들어가고 11번째부터는 저장 글에서 빠진다', () => {
  const ln = Array.from({length: 12}, (_, i) => doc(50000 + i, '전략경영실-' + (6000 + i), LONG));
  const c = T.tdMetaCompose('가'.repeat(300), {ln});
  assert.ok(c.ok, `길이 ${c.length}`);
  assert.equal(T.tdMetaParse(c.text).meta.ln.length, T.TD_MAX_LN);
  assert.equal(T.TD_MAX_LN, 10);
});

test('결과보고 연결: 10개까지 두고 같은 문서는 한 번만', () => {
  let meta = {ln: Array.from({length: 10}, (_, i) => doc(100 + i, 'N-' + i, 't' + i))};
  meta = T.tdReportLink(meta, {id: 555, docNo: 'R-1', title: '결과', url: `${O}/#/x`});
  assert.equal(meta.ln.length, 10);
  assert.equal(meta.ln.at(-1).k, 'u:555');
  meta = T.tdReportLink(meta, {id: 555, docNo: 'R-1', title: '결과', url: `${O}/#/x`});
  assert.equal(meta.ln.filter(l => l.k === 'u:555').length, 1);
});
