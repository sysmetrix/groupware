import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";
import test from "node:test";
import assert from "node:assert/strict";

import { combineResultNumbers, extractResultNumbers } from "../src/live/personal/month-close/result-numbers.mjs";
import { evidenceNumbers } from "../src/live/personal/month-close/evidence-numbers.mjs";

const source = new URL("../src/live/personal/month-close/", import.meta.url);
const workerSource = await readFile(new URL("worker.mjs", source), "utf8");
const kpiSource = await readFile(new URL("kpi.js", source), "utf8");
const panel = "chrome-extension://test/panel.html";

function worker(kpiTabs, fixture) {
  let listener;
  const calls = [];
  runInNewContext(workerSource.replace(/^import .*\r?\n/gm, "").replace(/^export /gm, ""), {
    extractResultNumbers,
    combineResultNumbers,
    evidenceNumbers,
    URL,
    ...(fixture?.globals ?? {}),
    chrome: {
      action: { onClicked: { addListener() {} } },
      storage: { session: { get: async (key) => ({ [key]: { nonce: "test-nonce", expires: Date.now() + 60000 } }) } },
      runtime: { id: "test", getURL: () => panel, onMessage: { addListener: (fn) => { listener = fn; } } },
      scripting: { executeScript: async ({ func, args }) => [{ result: fixture ? await func(...(args ?? [])) : "current-gw" }] },
      tabs: {
        get: async () => ({ url: "https://gw.bwyf.or.kr/", windowId: 1 }),
        query: async () => kpiTabs,
        sendMessage: async (...args) => { calls.push(args); return { data: fixture?.data ?? { version: 1 } }; },
      },
    },
  });
  return { listener, calls };
}

const tab = (id, path = "/confirm") => ({ id, url: "https://bwyf-kpi.vercel.app" + path });
const request = { type: "month-close-read", gw: 1, month: 11, year: 2026 };
const send = (listener, message, sender = { url: panel + "?nonce=test-nonce", tab: { id: 1 }, frameId: 2 }) =>
  new Promise((resolve) => listener(message, sender, resolve));

test("KPI 세션이 없거나 탭을 구분할 수 없으면 읽지 않는다", async () => {
  const signedOut = worker([tab(2, "/login")]);
  assert.equal((await send(signedOut.listener, request)).code, "KPI_TAB");
  const multiple = worker([tab(2), tab(3)]);
  assert.equal((await send(multiple.listener, request)).code, "KPI_MULTIPLE");
  assert.equal((await send(multiple.listener, { ...request, kpiTab: 4 })).code, "KPI_CHANGED");
  assert.equal(multiple.calls.length, 0);
});

const queueRow = { id: "p-1", deptName: "예시부서", name: "예시 사업", status: "미입력", value: null, href: "/kpi?highlight=p-1&month=12" };
const queueData = { version: 1, year: 2026, month: 12, maxMonth: 12, deadlineDate: "2027-01-23", queue: [queueRow], indicators: [] };
const gwTab = { id: "test", url: "https://gw.bwyf.or.kr/#/", frameId: 0, tab: { id: 1, windowId: 1 } };
const queueWorker = (fetch, tabs = [], data) => {
  const session = worker(tabs, { data, globals: { fetch, URLSearchParams, AbortSignal } });
  return { ask: (month = 12, sender = gwTab) => send(session.listener, { type: "kpi-close-queue", month }, sender), ...session };
};

test("KPI 마감 목록은 KPI 탭 없이 읽고, 그룹웨어 화면이 보낸 요청에만 답한다", async () => {
  const urls = [];
  const session = queueWorker(async (url, init) => {
    urls.push([url, init]);
    return { ok: true, status: 200, url, json: async () => ({ ...queueData, secret: "보내지 않을 값", queue: [{ ...queueRow, memo: "비고 원문" }] }) };
  });
  const reply = await session.ask();
  assert.equal(urls[0][0], "https://bwyf-kpi.vercel.app/api/personal/month-close?queue=1&month=12");
  assert.equal(urls[0][1].credentials, "include");
  assert.equal(reply.data.queue[0].value, null, "빈 칸은 0이 아니다");
  assert.equal("memo" in reply.data.queue[0] || "secret" in reply.data, false);
  for (const sender of [{ ...gwTab, url: "https://example.org/" }, { ...gwTab, frameId: 3 }, { ...gwTab, id: "other" }]) {
    assert.equal(session.listener({ type: "kpi-close-queue", month: 12 }, sender, () => {}), false);
  }
  assert.equal(urls.length, 1);
});

test("KPI 마감 목록이 다르거나 로그인이 없으면 이유를 돌려준다", async () => {
  const answer = (body, over = {}) => async (url) => ({ ok: true, status: 200, url, json: async () => body, ...over });
  assert.equal((await queueWorker(answer({ version: 1, departments: [] })).ask()).code, "OLD");
  assert.equal((await queueWorker(answer({ ...queueData, month: 11 })).ask()).code, "UNAVAILABLE");
  assert.equal((await queueWorker(answer({ ...queueData, queue: [{ ...queueRow, href: "https://example.org/kpi" }] })).ask()).code, "UNAVAILABLE");
  assert.equal((await queueWorker(answer({ code: "FORBIDDEN" }, { ok: false, status: 403 })).ask()).code, "FORBIDDEN");
  assert.equal((await queueWorker(answer({}, { url: "https://bwyf-kpi.vercel.app/login" })).ask()).code, "FORBIDDEN");
  const viaTab = queueWorker(answer({ code: "FORBIDDEN" }, { ok: false, status: 403 }), [tab(2)], queueData);
  assert.equal((await viaTab.ask()).data.queue.length, 1, "직접 읽지 못하면 열린 KPI 탭으로 읽는다");
  assert.equal(viaTab.calls[0][1].queue, true);
});

test("복합 증빙은 동일 접두사를 이어 쓰고 명시된 날짜는 연도로 확인한다", () => {
  assert.deepEqual(evidenceNumbers("시험부서-4327, 5626 (2026.07.16.)", 2026), [
    { number: "시험부서-4327", year: 2026 }, { number: "시험부서-5626", year: 2026 },
  ]);
  assert.deepEqual(evidenceNumbers("시험부서-4327 (2026.02.30.)", 2026), []);
  assert.deepEqual(evidenceNumbers("시험부서-4327 / 다른 항목", 2026), []);
});

test("붙임은 귀속월을 각각 확인하고 서로 다른 같은 이름의 수치를 합산하지 않는다", () => {
  const run = (month, value) => extractResultNumbers({
    approved: true, title: "교육 결과보고", fields: [
      { page: 1, scope: "report", text: "기간: 2026. " + month + ". 10." },
      { page: 1, scope: "report", text: "인원: " + value + "명" },
    ],
  }, { year: 2026, month: 7 });
  assert.equal(combineResultNumbers([run(3, 7), run(7, 12)]).metrics[0].value, 12);
  assert.deepEqual(combineResultNumbers([run(7, 12), run(7, 21)]), { code: "CONFLICT", metrics: [], conflicts: ["인원"] });
});

test("읽은 교육 결과보고의 같은 달 생략 날짜와 이수인원을 확인한다", () => {
  const document = { approved: true, title: "교육 결과보고", bodyState: "COMPLETE", fields: [
    "기간: 2026. 4. 3.(금) ~ 30.(목)", "이수인원: 21명",
  ] };
  assert.equal(extractResultNumbers(document, { year: 2026, month: 4 }).metrics[0].value, 21);
  assert.equal(extractResultNumbers(document, { year: 2026, month: 5 }).code, "PERIOD");
  assert.equal(extractResultNumbers({ ...document, fields: ["기간: 2026. 4. 3. ~ 5. 2.", "이수인원: 21명"] },
    { year: 2026, month: 4 }).code, "PERIOD");
});

test("선택했던 탭에만 부서 상세를 요청하고 일반 웹 페이지의 요청은 막는다", async () => {
  const session = worker([tab(2), tab(3)]);
  assert.equal(session.listener(request, { url: "https://gw.bwyf.or.kr/" }, () => {}), false);
  const response = await send(session.listener, { ...request, dept: "demo", kpiTab: 3, program: "selected-program" });
  assert.equal(response.kpiTab, 3);
  assert.equal(session.calls[0][0], 3);
  assert.equal(session.calls[0][1].program, "selected-program");
  assert.equal(session.calls[0][2].frameId, 0);
});

test("KPI 계약이 실패하거나 다른 출처를 실적 링크로 보내면 중지한다", async () => {
  let listener;
  let response;
  const window = {};
  window.top = window;
  runInNewContext(kpiSource, {
    URL, URLSearchParams, AbortSignal,
    window,
    location: new URL("https://bwyf-kpi.vercel.app/"),
    fetch: async () => response,
    chrome: { runtime: { id: "test", onMessage: { addListener: (fn) => { listener = fn; } } } },
  });
  const invoke = (payload) => send(listener, payload, { id: "test" });
  assert.equal((await invoke({ ...request, month: 13 })).code, "MONTH");
  response = { status: 409, url: "https://bwyf-kpi.vercel.app/api/personal/month-close" };
  assert.equal((await invoke(request)).code, "YEAR_CHANGED");
  response = { status: 200, ok: true, url: "https://bwyf-kpi.vercel.app/api/personal/month-close",
    json: async () => ({ version: 1, items: [{ href: "https://example.org/kpi" }] }) };
  assert.equal((await invoke(request)).code, "LAYOUT");
  response.json = async () => ({
    version: 1, year: 2026, month: 5, item: { id: "다른-사업", href: "/kpi", value: 0 },
  });
  assert.equal((await invoke({ ...request, year: 2026, month: 5, program: "요청-사업" })).code, "LAYOUT");
  assert.equal((await invoke({ ...request, year: 2026, month: 5, program: "다른-사업" })).data.item.value, 0);
});

test("GW 탭의 계정이나 문서 세션이 바뀌면 KPI와 문서를 조회하지 않는다", async () => {
  const session = worker([tab(2)]);
  const result = await send(session.listener, { ...request, gwMarker: "different-gw", kpiTab: 2 });
  assert.equal(result.code, "GW_CHANGED");
  assert.equal(session.calls.length, 0);
});

test("내장 검토함은 자신이 열린 GW 탭만 조회한다", async () => {
  const session = worker([tab(2)]);
  const mismatched = { url: panel, tab: { id: 4 }, frameId: 2 };
  const detached = { url: panel, tab: { id: 1 }, frameId: 0 };
  const ungranted = { url: panel + "?nonce=another-opening", tab: { id: 1 }, frameId: 2 };
  assert.equal((await send(session.listener, request, mismatched)).code, "GW_TAB");
  assert.equal((await send(session.listener, request, detached)).code, "GW_TAB");
  assert.equal((await send(session.listener, request, ungranted)).code, "GW_TAB");
  assert.equal(session.calls.length, 0);
});

test("KPI 등록 번호가 일치하는 완료 보고서는 별칭인 제목에서도 붙임 실인원을 읽는다", async () => {
  const data = { year: 2026, month: 7, item: { name: "가상 통합 사업", evidenceNumber: "예시부서-1234" } };
  let statusCode = "008";
  let documentNumber = data.item.evidenceNumber;
  let reads = 0;
  const session = worker([tab(2)], { data, globals: {
    location: new URL("https://gw.bwyf.or.kr/"), performance: { timeOrigin: 1 },
    TextEncoder, crypto: { subtle: { digest: async () => new Uint8Array(32).buffer } },
    window: {
      BWYFGW: {
        context: () => ({ name: "예시", deptName: "예시부서", compName: "기관" }),
        docPreview: async () => ({ found: true, docNo: documentNumber, docId: "fixture", title: "지역 행사 운영 결과보고",
          date: "2026-07-10", url: "https://gw.bwyf.or.kr/#fixture", files: [{ id: "TESTRESULTFILEID99", name: "결과보고서.hwpx" }] }),
        approvalPage: async () => ({ reliableTotal: 1, docs: [{ docId: "fixture", docNo: documentNumber, statusCode, status: "결재완료(예시)" }] }),
        docAttachmentPages: async () => { reads++; return { pages: ["fixture"], total: 1 }; },
      },
      BWYFGW_REPORT: { cuSynapText: () => "2 사업 개요\n◯ 기 간 : 2026. 7. 6.(월) ~ 31.(금) / 3시간 이수(회당 1시간)\n◯ 인 원 : 실 21명 (참여 17명, 운영 4명)\n실제 연인원: 300명 (1~7월 누적)\n3. 연간 누계\n실제 연인원: 400명" },
    },
  } });
  const ask = () => send(session.listener, { ...request, month: 7, type: "month-close-evidence", attachment: true });
  const { document } = await ask();
  assert.equal(document.numbers.metrics[0].value, 21);
  assert.equal(document.numbers.metrics[0].label, "실인원");
  assert.match(document.numbers.metrics[0].source, /붙임 1쪽/);
  assert.equal(document.numbers.metrics.length, 1);
  statusCode = "002";
  assert.equal((await ask()).document.numbers.code, "APPROVAL");
  documentNumber = "예시부서-9999";
  assert.equal((await ask()).document.code, "UNCONFIRMED");
  assert.equal(reads, 1);
});

test("법정교육 현황보고의 월과 교육인원을 확인하고 계획서의 같은 값은 제외한다", async () => {
  const number = "예시부서-1234";
  let title = "부서 5월 법정교육 이수 현황보고";
  const introduction = "부서의 2026년 5월 법정교육 이수 결과를 아래와 같이 보고합니다.";
  let text = introduction + "\n1. 교육명: 예시 교육\n3. 교육인원: 총 17명(부서 17명)";
  const data = { year: 2026, month: 5, item: { name: "교육 운영", evidenceNumber: number } };
  const session = worker([tab(2)], { data, globals: {
    location: new URL("https://gw.bwyf.or.kr/"), performance: { timeOrigin: 1 },
    TextEncoder, crypto: { subtle: { digest: async () => new Uint8Array(32).buffer } },
    window: { BWYFGW: {
      context: () => ({ name: "예시", deptName: "부서", compName: "기관" }),
      docPreview: async () => ({ found: false }),
      approvalDocument: async () => ({
        found: true, docNo: number, date: "20260527", source: "approval", title,
        url: "https://gw.bwyf.or.kr/#fixture",
        text,
      }),
    } },
  } });
  const ask = () => send(session.listener, { ...request, month: 5, type: "month-close-evidence", attachment: true });
  const { document } = await ask();
  assert.equal(document.numbers.metrics[0].label, "교육인원");
  assert.equal(document.numbers.metrics[0].value, 17);
  const wrongMonth = extractResultNumbers({
    approved: true, title, fields: ["보고 대상월: 2026년 5월", "교육기간: 2026. 4. 3. ~ 30."],
  }, { year: 2026, month: 6 });
  assert.deepEqual(wrongMonth, { code: "PERIOD", otherMonths: [5] });
  text = introduction + "\n2. 교육 계획\n3. 교육인원: 35명";
  assert.equal((await ask()).document.numbers.code, "FIELDS");
  text = introduction + "\n2. 교육기간: 2026. 4. 3. ~ 30.\n3. 교육인원: 17명";
  const { numbers } = (await ask()).document;
  assert.equal(numbers.code, "PERIOD");
  assert.deepEqual([...numbers.otherMonths], [4]);
  title = "부서 법정교육 운영 계획";
  assert.equal((await ask()).document.numbers.code, "PLAN");
});

test("월마감 보고는 확인된 부서만 합산하고 같은 연월의 조회만 비교한다", async () => {
  const { monthCloseReport } = await import(new URL("report.mjs", source));
  const counts = { code: "example", name: "예시 부서", dutyCount: 5, unenteredCount: 1,
    enteredOnlyCount: 1, pendingCount: 1, rejectedCount: 0, approvedCount: 2 };
  const snapshot = { year: 2026, month: 11, membershipKey: "sample", asOf: "2026-12-28T00:00:00.000Z", departments: [counts] };
  assert.match(monthCloseReport(snapshot), /전체 · 대상 5칸/);
  assert.match(monthCloseReport(snapshot, { ...snapshot, departments: [{ ...counts, pendingCount: 2 }] }),
    /이전 조회 대비 확인대기 -1칸/);
  assert.doesNotMatch(monthCloseReport(snapshot, { ...snapshot, year: 2025 }), /이전 조회 대비/);
  assert.doesNotMatch(monthCloseReport(snapshot, { ...snapshot, membershipKey: "changed",
    departments: [{ ...counts, pendingCount: 2 }] }), /이전 조회 대비/);
  assert.equal(monthCloseReport({ ...snapshot, departments: [{ ...counts, pendingCount: null }] }), "");
});

test("마감 상태를 우선순위로 조회하고 저장 전후 값과 증빙 변경을 따로 표시한다", async () => {
  const { compareReadback, departmentQueue, followupDraft } = await import(new URL("report.mjs", source));
  const href = "/kpi?example=1";
  const items = [
    { name: "예시 월간 운영", indicator: "관리-1", status: "확인완료", href },
    { name: "예시 교육", indicator: "관리-2", status: "확인요청", href },
    { name: "다른 사업", indicator: "관리-3", status: "반려", href },
  ];
  assert.deepEqual(departmentQueue(items).map(item => item.status), ["반려", "확인요청", "확인완료"]);
  assert.deepEqual(departmentQueue(items, "확인요청", "관리-2"), [items[1]]);
  const draft = followupDraft({ year: 2026, month: 5 }, "예시 부서", items, "https://example.com");
  assert.match(draft, /부서 확인을 진행/);
  assert.doesNotMatch(draft, /예시 월간 운영/);
  assert.deepEqual(compareReadback({ value: 0, evidenceNumber: null }, { value: 0, evidenceNumber: "예시-1" }),
    [{ label: "결과 증빙", before: null, after: "예시-1" }]);
});

test("결재 완료 결과보고의 대상월과 표시된 항목을 확인해 서로 다른 인원 단위를 유지한다", () => {
  const document = { approved: true, title: "11월 프로그램 운영 결과보고", fields: [
    "실적 귀속월: 2026년 11월", "실제 실인원: 76명", "실제 연인원: 128명", "실제 총 집행 금액: 1,210,000원",
    "예정 인원: 200명", {text:"운영횟수: 0회",scope:"month"}, {text:"실제 연인원: 300명",scope:"exclude"},
  ] };
  const period = { year: 2026, month: 11 };
  const result = extractResultNumbers(document, period);
  assert.equal(result.code, "OK");
  assert.deepEqual(result.metrics.map(({value}) => value), [76,128,1210000,0]);
  assert.equal(extractResultNumbers({...document, approved:false}, period).code, "APPROVAL");
  assert.equal(extractResultNumbers({...document, title:"합동 결과보고"}, period).code, "FORM");
  assert.equal(extractResultNumbers(document, {...period, month:12}).code, "PERIOD");
  const conflict = extractResultNumbers({...document, fields:[...document.fields, "실제 연인원: 130명"]}, period);
  assert.deepEqual(conflict.conflicts, ["연인원"]);
  assert.equal(conflict.metrics.some(({label})=>label==="연인원"), false);
  assert.equal(extractResultNumbers({...document, fields:[...document.fields, "실적 귀속월: 2026년 10월"]}, period).code, "PERIOD");
});

test("결재 붙임의 기간에 시간대가 있어도 같은 쪽의 인원을 월별로 확인한다", () => {
  const fields = [
    { page: 1, scope: "report", text: "기간: 2026. 10. 12.(월) 14:00~16:30" },
    { page: 1, scope: "report", text: "인원: 24명" },
    { page: 2, scope: "report", text: "집행금액: 300,000원" },
  ];
  const document = { approved: true, title: "지역 교육 결과보고", fields };
  const date = { year: 2026, month: 10 };
  assert.deepEqual(extractResultNumbers(document, date).metrics.map(({ label, value }) => [label, value]), [["인원", 24]]);
  assert.equal(extractResultNumbers(document, { ...date, month: 11 }).code, "PERIOD");
  const conflicting = { ...document, fields: [...fields, "실적 대상월: 2026년 10월",
    { page: 1, scope: "report", text: "운영기간: 2026. 1. 1.~2026. 12. 31." },
  ] };
  assert.equal(extractResultNumbers(conflicting, date).code, "FIELDS");
});
