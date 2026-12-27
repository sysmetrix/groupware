import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as R from '../src/live/briefing.mjs';

const pct = n => `${(Math.round(Number(n || 0) * 100) / 100).toFixed(2)}%`;
const won = n => Number(n || 0).toLocaleString('ko-KR');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

const CASES = [
  {name: '잔액 1,523원', budget: 10_000_000, executed: 9_998_477, rawRate: 100, expected: 99.98, expectedText: '99.98%', expectedCsv: '99.98'},
  {name: '전액 집행', budget: 10_000_000, executed: 10_000_000, rawRate: 100, expected: 100, expectedText: '100.00%', expectedCsv: '100.00'},
  {name: '초과 집행', budget: 10_000_000, executed: 10_016_000, rawRate: 100.2, expected: 100.16, expectedText: '100.16%', expectedCsv: '100.16'},
];

const readWc = rel => readFileSync(new URL(`../src/live/wc/${rel}`, import.meta.url), 'utf8');

test('budgetRate는 숫자가 아닌 집행액·예산을 NaN 대신 0으로 처리한다', () => {
  assert.equal(R.budgetRate(NaN, 100), 0);
  assert.equal(R.budgetRate(undefined, 100), 0);
  assert.equal(R.budgetRate('abc', 100), 0);
  assert.equal(R.budgetRate(Infinity, 100), 0);
  assert.equal(R.budgetRate(50, NaN), 0);
  assert.equal(R.budgetRate(50, Infinity), 0);
});

for (const c of CASES) {
  const row = (level, code, name, path) => ({
    level, code, name, path,
    budget: c.budget, executed: c.executed, balance: c.budget - c.executed, rate: c.rawRate,
  });

  test(`${c.name}: budgetRecords가 원본 rate 대신 budgetRate를 계산한다`, () => {
    const all = {
      names: {G1: '관1', H1: '항1', S1: '세목1'},
      projects: [{project: 'P1', name: '시험 사업', rows: [
        row('관', 'G1', '관1', 'G1'),
        row('항', 'H1', '항1', 'G1|H1'),
        row('세', 'S1', '세목1', 'G1|H1|S1'),
      ]}],
      empty: [{level: '세', code: 'E1', name: '빈과목', path: 'G1|E1', budget: 0, executed: 0, balance: 0, rate: 0}],
    };
    const recs = R.budgetRecords(all);
    for (const r of recs.filter(x => !x.empty)) {
      assert.equal(r.rate, c.expected);
    }
    assert.equal(recs.find(x => x.empty).rate, 0);
  });

  test(`${c.name}: 사업 상세의 엑셀·한글용 표가 budgetRate를 쓴다`, () => {
    const actionsSrc = readWc('budget/actions.js');
    const homeSrc = readWc('budget/budget-home.js').replaceAll('\r\n', '\n'), i = homeSrc.indexOf('  function budgetExportNow() {');
    const calls = {}, HOME_ACTS = {}, table = {};
    const ctx = vm.createContext({
      R: {...R, docExportXlsx: t => { Object.assign(table, t); return new Uint8Array(1); }}, HOME_ACTS, Blob, today: () => '2026-12-22', budgetMode: () => 'detail', BM: {q: ''}, budgetBasis: y => `회계연도 ${y}`,
      S: {budget: {busy: false, project: 'P1', table: {project: 'P1', year: 2026, rows: [row('세', 'S1', '여비', 'G1|S1')]}}},
      GW: {saveBlob: (blob, name) => { calls.name = name; }}, toast: () => {}, copyRich: (html, tsv) => { calls.rich = {html, tsv}; },
    });
    vm.runInContext(actionsSrc + '\n' + homeSrc.slice(i, homeSrc.indexOf('\n  }\n', i) + 5), ctx);
    HOME_ACTS.bExport({}, 'xlsx'); HOME_ACTS.bExport({}, 'rich');
    assert.match(calls.name, /^예산집행_P1_2026_2026-12-22\.xlsx$/);
    assert.equal(table.rows[0][table.head.indexOf('집행률(%)')], c.expected);
    assert.ok(calls.rich.html.includes(`<td align="right">${c.expectedCsv}</td>`), calls.rich.html);
    assert.ok(calls.rich.tsv.split('\n').at(-1).split('\t').includes(c.expectedCsv));
  });

  test(`${c.name}: 실적·현황 예산 요약(단일·복수 사업)이 budgetRate를 쓴다`, async () => {
    const RM = await import('../src/live/report-model.mjs');
    const stateSrc = readWc('report/report-state.js'), dashSrc = readWc('report/report-dash.js');
    const makeProj = (id, label) => ({
      project: id, label, error: false,
      rows: [row('관', 'G1', label, 'G1'), row('세', 'S1', '운영비', 'G1|S1')],
    });
    const runOverview = projects => {
      const ctx = vm.createContext({
        R: {...R, ...RM}, esc, won, pct, pgh: () => '', segBar: () => '', ddayText: () => '', ymd8: s => s, today: () => '2026-12-22',
        currentKey: 'u', getUserKey: () => 'u', root: {}, $: () => null, GW: {}, store: {get: () => []},
        S: {
          view: 'overview',
          a: {budget: {elapsedPct: 90, projects}, deadlines: [], anomalies: [], approval: {lists: {}, counts: []}},
          settings: {budget: projects.map(p => ({project: p.project, label: p.label}))},
          raw: {data: {}}, history: [],
        },
      });
      vm.runInContext(`${stateSrc}\n${dashSrc}`, ctx);
      const w = ctx.reportState();
      w.cache = {key: '20261201:20261222', docs: [], receipts: [], dept: null, at: Date.now(), err: ''};
      return ctx.vOverview();
    };

    const single = runOverview([makeProj('P1', '시험사업')]);
    assert.ok(single.includes('시험사업'), single);
    assert.ok(single.includes(`<b>${c.expectedText}</b>`), single);
    if (c.expected < 100) assert.ok(!single.includes('100.00%'), single);

    const multi = runOverview([makeProj('P1', '사업A'), makeProj('P2', '사업B')]);
    assert.ok(multi.includes('사업A') && multi.includes('사업B'), multi);
    assert.ok(multi.includes(`<b>${c.expectedText}</b>`), multi);
    if (c.expected < 100) assert.ok(!multi.includes('100.00%'), multi);
  });

  test(`${c.name}: 비서 예산 답변(tools-read·quality·tools-more)이 budgetRate를 쓴다`, async () => {
    const tools = new Map();
    const projRows = [row('관', 'G1', '운영비관', 'G1'), row('항', 'H1', '운영비항', 'G1|H1'), row('세', 'S1', '국내여비', 'G1|H1|S1')];
    const proj = {
      project: 'P1', label: '전략경영실운영', name: '전략경영실운영', filter: '', error: false,
      rows: projRows,
      total: {budget: c.budget, executed: c.executed, balance: c.budget - c.executed, rate: c.rawRate},
    };
    const ctx = vm.createContext({
      R, esc, won, pct, fmtDays: R.fmtDays, ymd8: R.fmtYmd, today: () => '2026-12-22',
      CHAT_TOOLS: tools,
      chatRegisterTool: def => tools.set(def.name, def),
      S: {
        a: {budget: {projects: [proj], elapsedPct: 90}, unknown: {}},
        raw: {principal: {deptName: '전략경영실'}, data: {}, status: {}},
        settings: {budget: [{project: 'P1', label: '전략경영실운영'}]},
      },
      GW: {
        budgetAll: async () => ({
          names: {G1: '운영비관', H1: '운영비항', S1: '국내여비'},
          projects: [{project: 'P1', name: '전략경영실운영', rows: projRows}],
          empty: [],
        }),
      },
      VIEWS: [],
    });
    vm.runInContext(readWc('chat/tools-read.js'), ctx);
    vm.runInContext(readWc('chat/tools-more.js'), ctx);
    vm.runInContext(readWc('chat/quality.js'), ctx);

    // 1) tools-read get_budget (사업 지정)
    const named = await tools.get('get_budget').run({project: '전략경영실운영'}, {});
    assert.equal(named.ok, true);
    assert.ok(named.text.includes(`(${c.expectedText})`), named.text);
    assert.ok(named.llm.includes(`(${c.expectedText})`), named.llm);
    assert.equal(named.data.rate, c.expected);
    assert.equal(named.data.details[0].rate, c.expected);

    // 2) quality.js get_budget (사업 미지정 관심 사업 목록)
    const overview = await tools.get('get_budget').run({project: '예산 어때?'}, {});
    assert.equal(overview.ok, true);
    assert.ok(overview.cards[0].items[0].sub.includes(`집행 ${c.expectedText}`), overview.cards[0].items[0].sub);

    // 3) tools-more search_budget (과목 검색 -> budgetRecords 경로)
    const searched = await tools.get('search_budget').run({query: '국내여비'}, {});
    assert.equal(searched.ok, true);
    assert.ok(searched.text.includes(`(${c.expectedText})`), searched.text);
    assert.equal(searched.data.items[0].rate, c.expected);
    assert.equal(searched.cards[0].items[0].badge, c.expectedText);
  });

  test(`${c.name}: 브리핑 Markdown·HTML 표가 budgetRate를 쓴다`, () => {
    const a = R.analyze({
      collectedAt: '2026-12-22T01:00:00Z',
      principal: {name: '홍길동', deptName: '전략경영실'},
      status: {budget: {ok: true}},
      data: {
        budget: {
          projects: [{
            project: 'P1', label: '시험사업', period: '2026', error: false,
            rows: [row('세', 'S1', '국내여비', 'G1|S1')],
            total: {budget: c.budget, executed: c.executed, balance: c.budget - c.executed, rate: c.rawRate},
          }],
        },
      },
    }, null, new Date('2026-12-22T01:00:00Z'));

    const md = R.renderMarkdown(a);
    assert.ok(md.includes(`| 세 국내여비 | ${won(c.budget)} | ${won(c.executed)} | ${won(c.budget - c.executed)} | ${c.expectedText} |`), md);
    assert.ok(md.includes(`| **P1 사업 전체** | ${won(c.budget)} | ${won(c.executed)} | ${won(c.budget - c.executed)} | ${c.expectedText} |`), md);

    const html = R.renderHtml(a);
    assert.ok(html.includes(`>${c.expectedText}</td>`), html);
    assert.ok(html.includes(`width:${Math.min(100, c.expected)}%`), html);
    if (c.expected < 100) assert.ok(!html.includes('>100%</td>') && !html.includes('>100.00%</td>'), html);
  });
}

test('wc.css에 홈 카드 전액 집행(.hmx-s-spent) 보통 색 규칙이 있다', () => {
  const css = readFileSync(new URL('../src/live/wc.css', import.meta.url), 'utf8');
  assert.match(css, /\.wc\s+\.hmx-s-spent\s+\.hmx-tag\{[^}]*background:var\(--soft\)[^}]*color:var\(--muted\)/);
});
