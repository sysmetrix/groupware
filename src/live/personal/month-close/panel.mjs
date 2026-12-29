import { closeStatuses, compareReadback, departmentQueue, followupDraft, monthCloseReport } from "./report.mjs";
import { readHwpx } from "./hwpx.mjs";
import { extractResultNumbers, hwpxResultFields } from "./result-numbers.mjs";

const site = "https://bwyf-kpi.vercel.app";
const id = (name) => document.getElementById(name);
const query = new URL(location.href).searchParams;
const gw = Number(query.get("gw")) || null;
const setTheme = (theme) => { document.documentElement.dataset.theme = theme === "dark" ? "dark" : "light"; };
setTheme(query.get("theme"));
window.addEventListener("message", (event) => {
  if (event.source === window.parent && event.origin === "https://gw.bwyf.or.kr" && event.data?.type === "month-close-theme") {
    setTheme(event.data.theme);
  }
});
const errors = {
  GW_TAB: "GW 비서의 흐름·보고 › KPI 마감에서 다시 열어 주세요.",
  KPI_TAB: "같은 브라우저 창에서 KPI에 로그인한 뒤 다시 조회해 주세요.",
  KPI_MULTIPLE: "조회에 사용할 KPI 탭을 선택해 주세요.",
  GW_CHANGED: "GW 로그인 또는 탭 상태가 변경되었습니다. 그룹웨어에서 검토함을 다시 열어 주세요.",
  DISABLED: "이 계정의 개인 월마감 API를 사용할 수 없습니다.",
  DOC_YEAR: "문서 연도 선택을 확인해 주세요.",
  KPI_CHANGED: "연결했던 KPI 탭이 변경되었습니다. 검토함을 다시 열어 주세요.",
  YEAR_CHANGED: "KPI 조회 연도가 변경되었습니다. 검토함을 다시 열어 주세요.",
  FORBIDDEN: "이 조회 기능을 이용할 수 있는 KPI 계정인지 확인해 주세요.",
  MONTH: "KPI에서 조회할 수 있는 월인지 확인해 주세요.",
  DEPT: "이 부서의 현재 마감 범위를 확인하지 못했습니다.",
  PROGRAM: "이 사업이 현재 월의 제출 대상인지 확인해 주세요.",
  ROLLUP: "이 지표에서 선택한 계산 방식을 적용할 수 없습니다.",
  LAYOUT: "KPI 원본의 표 또는 조회 범위를 확인하지 못했습니다. KPI 원본에서 확인해 주세요.",
  RELOAD: "GW와 KPI 탭을 새로고침한 뒤 다시 조회해 주세요.",
};
let summary = null;
let previousSummary = null;
let kpiTab = null;
let gwMarker = null;
let revision = 0;
let monthRequest = 0;
let selected = null;
let reviewFor = null;
const draftPlan = query.get("plan");
const reportEvidence = new Map();
const departmentHistory = new Map();
const planIndexKey = (scope, year, number) => ["kpi-plan-index", scope, year, number].join(":");

function node(tag, value) {
  const element = document.createElement(tag);
  if (value != null) element.textContent = String(value);
  return element;
}

function link(path, label) {
  const url = new URL(path, site);
  if (url.origin !== site || !["/confirm", "/kpi", "/headcount", "/opinion", "/management", "/evaluation"].includes(url.pathname)) {
    throw new Error("LAYOUT");
  }
  const element = node("a", label);
  element.href = url.href;
  element.target = "_blank";
  element.rel = "noopener";
  return element;
}

function table(headers, rows, numeric = []) {
  const wrap = node("div");
  wrap.className = "table-wrap";
  const result = node("table");
  const head = result.createTHead().insertRow();
  headers.forEach((label, index) => {
    const element = node("th", label);
    element.scope = "col";
    if (numeric.includes(index)) element.className = "num";
    head.append(element);
  });
  const body = result.createTBody();
  rows.forEach((values) => {
    const row = body.insertRow();
    values.forEach((value, index) => {
      const cell = row.insertCell();
      if (value instanceof Node) cell.append(value);
      else cell.textContent = value ?? "—";
      if (numeric.includes(index)) cell.className = "num";
    });
  });
  wrap.append(result);
  return wrap;
}

async function read(args) {
  const request = ++revision;
  id("status").textContent = "KPI 조회 중입니다.";
  id("kpi-tabs").hidden = true;
  try {
    const response = await chrome.runtime.sendMessage({
      type: "month-close-read", gw, kpiTab, gwMarker, ...args,
    });
    if (request !== revision) return null;
    if (!response?.data) {
      if (response?.code === "KPI_MULTIPLE") {
        const tabs = id("kpi-tabs");
        const choices = (response.tabs ?? []).filter(tab => Number.isInteger(tab.id) && Number.isInteger(tab.index));
        const names = { "/": "KPI 홈", "/confirm": "확인·마감", "/kpi": "KPI 실적",
          "/headcount": "인원수", "/opinion": "의견반영률", "/management": "통합관리", "/evaluation": "경영평가" };
        tabs.replaceChildren(...choices.map(tab => action("탭 " + (tab.index + 1) + " · " + (names[tab.path] || "KPI"), () => {
          kpiTab = tab.id;
          void refresh(summary?.month);
        })));
        tabs.hidden = !choices.length;
      }
      throw new Error(response?.code || "UNAVAILABLE");
    }
    kpiTab = response.kpiTab;
    gwMarker = response.gwMarker;
    id("status").textContent = "";
    return { ...response.data, document: response.document, budget: response.budget, profileScope: response.profileScope };
  } catch (error) {
    if (request === revision) id("status").textContent = errors[error.message] || "KPI 조회에 실패했습니다.";
    return null;
  }
}

function displayTime(iso) {
  return new Intl.DateTimeFormat("ko-KR", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Seoul",
  }).format(new Date(iso)) + " KST";
}

async function refresh(month) {
  const request = ++monthRequest;
  selected = null;
  reviewFor = null;
  id("review").replaceChildren();
  id("detail").replaceChildren();
  id("summary").replaceChildren();
  id("month").disabled = true;
  id("month-report").disabled = true;
  id("report").hidden = true;
  id("report").replaceChildren();
  id("basis").textContent = "조회 기준 확인 중";
  const data = await read({ month, year: summary?.year });
  if (request !== monthRequest) return;
  if (!data) {
    id("month").disabled = !summary;
    if (summary) id("month").value = String(summary.month);
    return;
  }
  previousSummary = summary;
  summary = data;
  id("month-report").disabled = !monthCloseReport(data);
  id("basis").textContent = data.year + "년 " + data.month + "월 · " + displayTime(data.asOf)
    + (data.deadline ? " · 제출 마감 " + data.deadline : "");
  const choices = Array.from({ length: data.maxMonth }, (_, index) => {
    const option = node("option", (index + 1) + "월");
    option.value = String(index + 1);
    option.selected = index + 1 === data.month;
    return option;
  });
  id("month").replaceChildren(...choices);
  id("month").disabled = false;
  const heading = node("h2", "부서별 마감 현황");
  const statusColumns = ["", "미입력", "입력", "확인요청", "반려", "확인완료"];
  const rows = data.departments.map((dept) => {
    const button = node("button", dept.name);
    button.type = "button";
    button.setAttribute("aria-pressed", "false");
    button.addEventListener("click", () => showDepartment(dept, button));
    const counts = [dept.dutyCount, dept.unenteredCount, dept.enteredOnlyCount, dept.pendingCount, dept.rejectedCount, dept.approvedCount];
    return [button, ...counts.map((count, index) => {
      if (!statusColumns[index] || !count) return count;
      const filter = action(String(count), () => showDepartment(dept, button, statusColumns[index]));
      filter.className = "count-action";
      filter.setAttribute("aria-label", dept.name + " " + statusColumns[index] + " " + count + "칸");
      return filter;
    })];
  });
  const headings = ["부서", "대상", "미입력", "입력만", "확인대기", "반려", "확인완료"];
  id("summary").replaceChildren(heading);
  if (draftPlan) {
    const guidance = node("section");
    guidance.className = "draft-context";
    const caption = node("h3", "결과보고 측정 기준");
    const output = node("div");
    guidance.append(caption, node("p", "GW 계획서 " + draftPlan), output);
    id("summary").append(guidance);
    void readDraftContext(data, output);
  }
  id("summary").append(table(headings, rows, [1, 2, 3, 4, 5, 6]));
}

async function readDraftContext(data, output) {
  const result = await read({ plan: draftPlan, year: data.year, month: data.month, profileScope: true });
  if (data !== summary) return;
  const localKey = result?.profileScope ? planIndexKey(result.profileScope, data.year, draftPlan) : null;
  const local = localKey ? (await chrome.storage.local.get(localKey).catch(() => ({})))[localKey] : null;
  if (data !== summary) return;
  if (!result?.plans?.length && !local?.length) {
    output.replaceChildren(node("p", result?.plans ? "계획서와 같은 번호로 등록된 KPI 사업이 없습니다."
      : "계획서 연결을 조회하지 못했습니다. 아래에서 부서를 열어 확인해 주세요."));
    return;
  }
  const candidates = result.plans ?? [];
  const existing = new Set(candidates.map(plan => plan.id));
  const rows = candidates.map(plan => {
    const program = action(plan.name, () => openReview({ dept: plan.dept, program: plan.id, year: data.year, month: data.month }));
    program.disabled = !plan.dept;
    return [program, plan.indicator, plan.definition, plan.formula, plan.unit];
  });
  for (const match of local ?? []) {
    if (existing.has(match.id)) continue;
    const open = action("연결한 KPI 사업 열기", () => openReview({ dept: match.dept, program: match.id, year: data.year, month: data.month }));
    rows.push([open, match.indicator, "개인 연결 · 사업을 열면 현재 정의를 확인합니다.", "", ""]);
  }
  output.replaceChildren(table(["KPI 사업", "지표", "정의", "산식", "단위"], rows));
}

async function showDepartment(dept, button, initialStatus = "") {
  selected?.setAttribute("aria-pressed", "false");
  selected = button;
  reviewFor = null;
  id("review").replaceChildren();
  button.setAttribute("aria-pressed", "true");
  const section = id("detail");
  section.replaceChildren(node("h2", dept.name), node("p", "사업별 현황을 조회 중입니다."));
  const data = await read({
    dept: dept.code, month: summary.month, year: summary.year,
  });
  if (selected !== button) return;
  if (!data) {
    section.replaceChildren(node("h2", dept.name), link(dept.href || "/confirm", "KPI에서 실무 현황 열기"));
    return;
  }
  const header = node("div");
  header.className = "detail-head";
  header.append(node("h2", dept.name + " · " + data.month + "월"), link(data.href || "/confirm", "KPI 원본 열기"));
  const tools = node("div");
  tools.className = "section-tools";
  const status = node("select");
  status.setAttribute("aria-label", "처리 상태");
  status.append(new Option("모든 처리 상태", ""), ...closeStatuses.map(value => new Option(value === "확인요청" ? "확인대기" : value, value)));
  status.value = initialStatus;
  const search = node("input");
  search.type = "search";
  search.placeholder = "사업명 또는 지표";
  search.setAttribute("aria-label", search.placeholder);
  const list = node("div");
  const draftView = node("div");
  const changes = node("div");
  const snapshotKey = [data.year, data.month, dept.code].join(":");
  const before = departmentHistory.get(snapshotKey);
  const current = new Map(data.items.map(item => [item.id, item]));
  departmentHistory.set(snapshotKey, current);
  if (before) {
    const added = data.items.filter(item => !before.has(item.id));
    const removed = [...before.values()].filter(item => !current.has(item.id));
    const moved = data.items.filter(item => before.has(item.id) && before.get(item.id).status !== item.status);
    if (added.length || removed.length || moved.length) {
      const details = node("details");
      details.append(node("summary", "직전 조회에서 바뀐 사업 " + (added.length + removed.length + moved.length) + "개"));
      for (const item of added) details.append(node("p", "제출 대상에 포함 · " + item.name + " · " + item.indicator));
      for (const item of removed) details.append(node("p", "제출 대상에서 제외 · " + item.name + " · " + item.indicator));
      for (const item of moved) details.append(node("p", item.name + " · " + item.indicator + " · " + before.get(item.id).status + " → " + item.status));
      changes.append(details);
    }
  }
  const draft = action("처리 요청 초안", () => {
    const items = departmentQueue(data.items, status.value, search.value).filter(item => item.status !== "확인완료");
    const area = node("textarea");
    area.setAttribute("aria-label", "처리 요청 초안");
    area.value = followupDraft(data, dept.name, items, site);
    draftView.replaceChildren(area);
    area.focus();
  });
  tools.append(status, search, draft);
  function renderQueue() {
    const items = departmentQueue(data.items, status.value, search.value);
    draft.disabled = !items.some(item => item.status !== "확인완료");
    draftView.replaceChildren();
    const rows = items.map((item) => {
      const state = node("span", (item.status === "확인요청" ? "확인대기" : item.status) + (item.notApplicable ? " · 해당월 아님" : ""));
      state.className = "pill";
      state.dataset.tone = { "반려": "attention", "확인요청": "waiting", "확인완료": "done" }[item.status] || "";
      return [item.name, item.indicator, state, reviewButton(item, dept, data)];
    });
    list.replaceChildren(rows.length ? table(["사업", "지표", "상태", "검토"], rows) : node("p", "해당하는 사업이 없습니다."));
  }
  status.addEventListener("change", renderQueue);
  search.addEventListener("input", renderQueue);
  section.replaceChildren(header);
  if (data.locked) section.append(node("p", "입력 잠금 기간입니다. 저장 권한은 KPI에서 확인하세요."));
  section.append(tools, changes, list, draftView);
  renderQueue();
  section.focus();
}

function reviewButton(item, dept, data) {
  const button = node("button", "실적·증빙 보기");
  button.type = "button";
  button.setAttribute("aria-label", item.name + " 실적·증빙 보기");
  button.addEventListener("click", () => openReview({ dept: dept.code, program: item.id, year: data.year, month: data.month }));
  return button;
}

function valueText(item) {
  if (item.notApplicable) return "해당월 아님";
  if (item.value == null) return "미입력";
  const value = String(item.value) + (item.unit ? " " + item.unit : "");
  if (item.numerator == null || item.denominator == null) return value;
  return value + " · " + item.numerator + " / " + item.denominator;
}

async function openReview(args, previous = null) {
  reviewFor = args;
  const section = id("review");
  const result = await read({ ...args, profileScope: true });
  if (reviewFor !== args) return;
  if (!result?.item) {
    section.replaceChildren(node("p", "사업의 현재 실적을 확인하지 못했습니다."));
    return;
  }
  const { item } = result;
  const mappingKey = result.profileScope ? ["kpi-plan", result.profileScope, args.year, args.dept, args.program].join(":") : null;
  const savedMapping = mappingKey ? (await chrome.storage.local.get(mappingKey).catch(() => ({})))[mappingKey] : null;
  if (reviewFor !== args) return;
  const fingerprint = (entry) => [
    entry.value, entry.unit, entry.status, entry.notApplicable, entry.evidenceNumber,
    entry.planNumber, entry.numerator, entry.denominator, entry.updatedAt, entry.rejectReason,
  ];
  const check = fingerprint(item);
  const sectionTitle = node("h2", item.name + " · " + result.month + "월");
  const condition = result.locked ? " · 입력 잠금" : "";
  const changes = previous ? compareReadback(previous, item) : [];
  const state = previous ? (changes.length ? " · 이전 조회에서 변경됨" : " · 이전 조회와 동일") : "";
  const current = node("p", "KPI " + valueText(item) + " · " + item.status + condition + state + " · " + displayTime(result.asOf));
  const choices = node("div");
  const comparison = node("div");
  const budgetSection = node("section");
  const evaluationSection = node("section");
  const diagnosis = node("section");
  const impact = node("section");
  let evidenceDoc = null;
  choices.className = "controls";
  choices.append(link(item.href, "KPI 실적 칸 열기"));
  const again = node("button", "KPI 저장 후 다시 확인");
  again.addEventListener("click", () => openReview(args, item));
  choices.append(again);
  if (item.status === "확인완료") {
    choices.append(link(item.href, "KPI 재수정 요청 화면 열기"));
  }
  const evidence = node("div");
  const plan = node("p");
  const docYear = node("select");
  docYear.setAttribute("aria-label", "그룹웨어 문서 연도");
  docYear.replaceChildren(...[-1, 0, 1].map((offset) => {
    const year = result.year + offset;
    const option = node("option", year + "년 GW 문서");
    option.value = String(year);
    option.selected = offset === 0;
    return option;
  }));
  const planYear = docYear.cloneNode(true);
  planYear.setAttribute("aria-label", "GW 계획서 연도");
  planYear.value = String(savedMapping?.current?.year ?? result.year);
  choices.append(docYear);
  for (const [kind, number, label, box] of [
    ["evidence", item.evidenceNumber, "결과 증빙", evidence],
    ["plan", item.planNumber, "사업 계획", plan],
  ]) {
    box.textContent = label + " · " + (number || "문서번호 미등록");
    if (!number && kind === "evidence") continue;
    const planCandidate = kind === "plan" ? node("input") : null;
    if (planCandidate) {
      planCandidate.value = savedMapping?.current?.number || number || "";
      planCandidate.maxLength = 60;
      planCandidate.placeholder = "GW 계획서 문서번호";
      planCandidate.setAttribute("aria-label", planCandidate.placeholder);
      choices.append(planYear, planCandidate);
    }
    const selectedYear = kind === "plan" ? planYear : docYear;
    const find = node("button", "GW에서 " + label + " 찾기");
    if (kind === "evidence") {
      find.title = "검색에 없는 한글 본문은 결재함의 원문 뷰어에서 조회합니다. GW에 열람 기록이 남을 수 있습니다.";
    }
    async function findDocument(attachment = kind === "evidence") {
      if (kind === "evidence") {
        evidenceDoc = null;
        comparison.replaceChildren();
        evaluationSection.replaceChildren();
      }
      const requestedPlan = planCandidate?.value.trim();
      const requestedYear = Number(selectedYear.value);
      if (planCandidate && !requestedPlan) {
        id("status").textContent = "연결할 GW 계획서 문서번호를 입력해 주세요.";
        planCandidate.focus();
        return;
      }
      const response = await read({ ...args, type: "month-close-evidence", kind, attachment,
        docYear: requestedYear, planCandidate: requestedPlan });
      if (reviewFor !== args || !response || Number(selectedYear.value) !== requestedYear
          || planCandidate && planCandidate.value.trim() !== requestedPlan) return;
      if (!response.item || JSON.stringify(check) !== JSON.stringify(fingerprint(response.item))) {
        await openReview(args, item);
        id("status").textContent = "KPI 기록이 변경되어 최신 실적을 표시했습니다. 근거를 다시 확인하세요.";
        return;
      }
      const documents = response.document?.documents ?? [response.document];
      box.replaceChildren();
      if (kind === "evidence") comparison.replaceChildren();
      for (const doc of documents) {
        const row = node("p", label + " · " + (doc?.number || number) + " · ");
        box.append(row);
        if (!doc?.number || doc.code) {
          const notes = {
            ACCESS: "결재함에서 확인했으나 현재 계정에 원문 열람 권한이 없습니다.",
            ORIGINAL: "결재함에서 확인했으나 원문을 확인하지 못했습니다.",
            LIST_UNCONFIRMED: "결재함 검색 범위를 확인하지 못했습니다.",
            AMBIGUOUS: "같은 번호의 문서가 여러 건입니다.",
            NUMBER_FORMAT: "등록된 증빙번호 형식을 확인해 주세요.",
            APPROVAL: "결재 완료를 확인하지 못했습니다.",
            PROGRAM_UNCONFIRMED: "문서와 KPI 사업의 연결 근거를 확인하지 못했습니다.",
            PLAN_FORM: "연결하려는 원문이 사업 계획서인지 확인해 주세요.",
            UNCONFIRMED: "현재 계정의 통합검색과 결재함에서 등록번호가 정확히 일치하는 원문을 확인하지 못했습니다.",
            INDEX_UNCONFIRMED: "통합검색의 전체 결과를 확인하지 못했고 결재함에서도 등록번호가 일치하는 원문을 찾지 못했습니다.",
          };
          row.append(node("span", notes[doc?.code] || "현재 GW 계정에서 원문을 확인하지 못했습니다."));
          continue;
        }
        const title = (doc.title || "문서") + (doc.date ? " · " + doc.date : "");
        if (!doc.href) { row.append(node("span", title)); continue; }
        const gwUrl = new URL(doc.href);
        if (gwUrl.origin !== "https://gw.bwyf.or.kr") { row.append(node("span", title)); continue; }
        const original = node("a", title);
        original.href = gwUrl.href;
        original.target = "_blank";
        original.rel = "noopener";
        row.append(original);
        if (kind === "plan" && mappingKey && doc.number === requestedPlan) {
          const saved = (await chrome.storage.local.get(mappingKey).catch(() => ({})))[mappingKey];
          if (reviewFor !== args) return;
          const preview = node("div");
          const proposal = { number: doc.number, date: doc.date, docId: doc.docId, year: requestedYear };
          preview.append(node("p", "개인 연결 변경 · " + (saved?.current?.number || "미승인") + " → " + proposal.number
            + " · " + item.name + " / " + item.indicator + " / " + result.year + "년"));
          const commit = action("이 사업의 연결 승인", async () => {
            commit.disabled = true;
            try {
              const latest = await read({ ...args, profileScope: true });
              if (!await scopeStillCurrent(latest)) return;
              if (latest.profileScope !== result.profileScope || Number(selectedYear.value) !== requestedYear ||
                  planCandidate.value.trim() !== requestedPlan) {
                preview.replaceChildren(node("p", "계정 또는 문서 선택이 변경되었습니다. 다시 확인해 주세요."));
                return;
              }
              await navigator.locks.request("kpi-plan-mappings:" + result.profileScope, async () => {
                const prior = (await chrome.storage.local.get(mappingKey))[mappingKey];
                if (JSON.stringify(prior) !== JSON.stringify(saved)) {
                  preview.replaceChildren(node("p", "다른 창에서 연결이 변경되었습니다. 문서를 다시 확인해 주세요."));
                  return;
                }
                const newIndex = planIndexKey(result.profileScope, args.year, proposal.number);
                const oldIndex = prior?.current?.number && planIndexKey(result.profileScope, args.year, prior.current.number);
                const indexKeys = oldIndex && oldIndex !== newIndex ? [newIndex, oldIndex] : [newIndex];
                const indexes = await chrome.storage.local.get(indexKeys);
                const remaining = key => (indexes[key] ?? []).filter(entry => entry.id !== args.program || entry.dept !== args.dept);
                const update = { [mappingKey]: {
                  current: { ...proposal, approvedAt: new Date().toISOString() }, previous: prior?.current ?? null,
                }, [newIndex]: [...remaining(newIndex), { id: args.program, dept: args.dept, indicator: item.indicator }] };
                if (oldIndex && oldIndex !== newIndex) update[oldIndex] = remaining(oldIndex);
                await chrome.storage.local.set(update);
                preview.replaceChildren(node("p", "개인 연결을 기록했습니다 · " + proposal.number));
              });
            } catch {
              preview.replaceChildren(node("p", "개인 연결을 기록하지 못했습니다."));
            } finally { commit.disabled = false; }
          });
          commit.disabled = saved?.current?.docId === proposal.docId && saved.current.year === proposal.year;
          if (commit.disabled) preview.replaceChildren(node("p", "승인한 개인 연결 · " + proposal.number
            + (saved.previous ? " · 이전 " + saved.previous.number : "")));
          else preview.append(commit);
          box.append(preview);
        }
        if (kind === "evidence") {
          if (documents.length === 1) evidenceDoc = doc;
          const evidenceGroup = node("section");
          if (documents.length > 1) evidenceGroup.append(node("h3", doc.number));
          evidenceGroup.append(detectedNumbers(doc.numbers));
          comparison.append(evidenceGroup);
          if (["TIMEOUT", "UNAVAILABLE", "PARTIAL", "UNREAD"].includes(doc.bodyState)) {
            evidenceGroup.append(node("p", "결재함에서 원문 정보를 찾았지만 본문 전체를 확인하지 못했습니다."));
          }
          if (attachment && ["PARTIAL", "LIMIT"].includes(doc.attachment)) {
            evidenceGroup.append(node("p", "확인 범위 내에서 조회한 본문과 붙임의 수치만 표시합니다."));
            for (const file of doc.attachmentCoverage ?? []) {
              if (file.state === "PARTIAL" && Number.isInteger(file.total) && file.total > file.read) {
                evidenceGroup.append(node("p", "붙임 " + file.index + " · 전체 " + file.total + "쪽 중 " + file.read + "쪽 확인. 이 붙임의 수치는 후보에서 제외했습니다."));
              }
            }
            if (doc.attachmentAvailable) evidenceGroup.append(action("GW 결과보고 붙임 다시 조회", () => findDocument(true)));
          }
          if (doc.approved) {
            const localSource = node("label", "결재 원문에서 받은 HWPX 붙임을 선택해 수치 찾기 ");
            const pickFile = node("input");
            pickFile.type = "file";
            pickFile.accept = ".hwpx";
            pickFile.addEventListener("change", async () => {
              const file = pickFile.files?.[0];
              if (!file) return;
              const local = node("div");
              evidenceGroup.querySelector("[data-local-report]")?.remove();
              local.setAttribute("data-local-report", "");
              local.append(node("p", "선택한 파일을 확인 중입니다."));
              evidenceGroup.append(local);
              try {
                const sections = await readHwpx(file);
                const normalized = (value) => String(value).normalize("NFKC").replace(/[^\p{L}\p{N}]/gu, "");
                const program = normalized(item.name);
                if (program.length < 5 || !sections.some(({ lines }) => lines.some((line) => normalized(line).includes(program)))) {
                  throw new Error("선택한 붙임 본문에서 KPI 사업 이름을 확인하지 못했습니다.");
                }
                const localNumbers = extractResultNumbers({ ...doc, fields: hwpxResultFields(sections) }, result);
                local.replaceChildren(node("p", "선택한 파일이 원문에 첨부된 보고서와 같은지 확인해 주세요."),
                  detectedNumbers(localNumbers));
                if (item.unit && item.numerator == null && item.denominator == null && !item.notApplicable) {
                  local.append(compareField(item, localNumbers.metrics ?? []));
                }
              } catch (error) {
                local.replaceChildren(node("p", error.message));
              }
            });
            localSource.append(pickFile);
            evidenceGroup.append(localSource);
          }
          if (item.unit && item.numerator == null && item.denominator == null && !item.notApplicable) {
            evidenceGroup.append(compareField(item, doc.numbers?.metrics ?? []));
          }
        }
      }
    }
    find.addEventListener("click", () => findDocument());
    choices.append(find);
  }
  const scopeStillCurrent = async (response) => {
    if (reviewFor !== args || !response) return false;
    if (response.item && JSON.stringify(fingerprint(response.item)) === JSON.stringify(check)) return true;
    await openReview(args, item);
    id("status").textContent = "KPI 기록이 변경되었습니다. 새 값을 기준으로 다시 확인해 주세요.";
    return false;
  };
  choices.append(action("예산 집행 조회", () => renderBudget(args, budgetSection, scopeStillCurrent)));
  choices.append(action("지표 비교·처리 이력", async () => {
    diagnosis.replaceChildren(node("h3", "같은 지표의 확인완료 실적"));
    const response = await read({ ...args, cohort: true });
    if (!await scopeStillCurrent(response)) return;
    const history = response.item.rejectionHistory;
    if (history?.state === "available" && Number.isSafeInteger(history.count)) {
      diagnosis.append(node("p", "현재 월 실적의 반려 기록 " + history.count + "회"
        + (history.latestAt ? " · 최근 " + displayTime(history.latestAt) : "")));
    } else if (history?.state === "unavailable") {
      diagnosis.append(node("p", "현재 월 실적의 반려 이력을 확인하지 못했습니다."));
    }
    if (response.item.submittedAt && response.item.status === "확인요청") {
      diagnosis.append(node("p", "확인 요청 " + displayTime(response.item.submittedAt)));
    }
    const cohort = response.item.organizationCohort;
    if (!cohort) {
      diagnosis.append(node("p", "같은 지표의 비교값을 확인하지 못했습니다."));
      return;
    }
    if (!cohort.confirmedValueCount) {
      diagnosis.append(node("p", "이 달에 확인완료된 비교 실적이 없습니다."));
      return;
    }
    const fmt = value => Number.isFinite(value) ? value.toLocaleString("ko-KR", { maximumFractionDigits: 2 }) + (item.unit ? " " + item.unit : "") : "—";
    diagnosis.append(node("p", cohort.departmentCount + "개 부서 · 확인완료 실적 " + cohort.confirmedValueCount + "건"),
      table(["현재 사업", "최솟값", "중앙값", "최댓값"], [[valueText(item), fmt(cohort.min), fmt(cohort.median), fmt(cohort.max)]], [1, 2, 3]));
  }));
  choices.append(action("집계 기준 비교", () => {
    const rules = { inherit: "지표 기본", sum: "사업 실적 합계", coverage: "적용 사업률" };
    const select = node("select");
    select.setAttribute("aria-label", "비교할 사업 집계 기준");
    select.append(...Object.entries(rules).map(([value, text]) => new Option(text, value)));
    const output = node("div");
    const run = action("적용 전후 보기", async () => {
      const rule = select.value;
      const response = await read({ ...args, rollup: rule });
      if (reviewFor !== args || select.value !== rule) return;
      const preview = response?.item?.rollupPreview;
      if (!preview || preview.rule !== rule) {
        output.replaceChildren(node("p", "이 계산 기준으로 비교한 값을 확인하지 못했습니다."));
        return;
      }
      const format = (value, unit) => Number.isFinite(value)
        ? value.toLocaleString("ko-KR", { maximumFractionDigits: 2 }) + (unit ? " " + unit : "") : "미확인";
      const rows = preview.rows.map(row => [row.name, rules[row.beforeRule] || row.beforeRule,
        format(row.before, row.beforeRule === "coverage" ? "%" : row.unit),
        format(row.after, rule === "coverage" ? "%" : row.unit)]);
      output.replaceChildren(rows.length ? table(["부서", "현재 기준", "현재 집계", "비교 집계"], rows, [2, 3])
        : node("p", "이 지표에 해당하는 사업이 없습니다."));
    });
    select.addEventListener("change", () => output.replaceChildren());
    const controls = node("div");
    controls.className = "section-tools";
    controls.append(select, run);
    impact.replaceChildren(node("h3", "기준월 확인완료 실적의 계산 기준 비교"), controls, output);
  }));
  choices.append(action("경영평가 연결", async () => {
    evaluationSection.replaceChildren(node("p", "경영평가 연결을 다시 조회 중입니다."));
    const latest = await read({ ...args, evaluation: true });
    if (!await scopeStillCurrent(latest)) {
      if (!latest && reviewFor === args) evaluationSection.replaceChildren(node("p", "경영평가 연결을 확인하지 못했습니다."));
      return;
    }
    renderEvaluation(evaluationSection, latest.item.evaluation, item, result, evidenceDoc, async () => {
      const response = await read({ ...args, evaluation: true });
      const current = await scopeStillCurrent(response);
      return current ? response.item.evaluation : null;
    });
  }));
  docYear.addEventListener("change", () => {
    evidenceDoc = null;
    comparison.replaceChildren();
    evaluationSection.replaceChildren();
    evidence.textContent = "결과 증빙 · " + (item.evidenceNumber || "문서번호 미등록");
    plan.textContent = "사업 계획 · " + (item.planNumber || "문서번호 미등록");
  });
  const copy = node("button", "보고용 근거 초안 복사");
  copy.addEventListener("click", async () => {
    const draft = [
      sectionTitle.textContent,
      current.textContent,
      evidence.textContent,
      plan.textContent,
      comparison.querySelector("[role=status]")?.textContent,
      budgetSection.querySelector("[data-budget-summary]")?.textContent,
      "KPI 원본 " + new URL(item.href, site).href,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(draft);
      id("status").textContent = "근거 초안을 복사했습니다.";
    } catch {
      const text = node("textarea");
      text.value = draft;
      text.readOnly = true;
      text.setAttribute("aria-label", "보고용 근거 초안");
      section.append(text);
      text.select();
    }
  });
  const attachToReport = action("월간 보고에 근거 담기", async () => {
    if (item.status !== "확인완료" || item.notApplicable || item.value == null) {
      id("status").textContent = "확인완료된 실적값만 월간 보고에 담을 수 있습니다.";
      return;
    }
    const latest = await read(args);
    if (!await scopeStillCurrent(latest)) return;
    const docs = evidenceDoc?.approved && evidenceDoc.numbers?.code === "OK"
      ? [evidenceDoc.number, ...evidenceDoc.numbers.metrics.map(metric => metric.source)].join(" · ") : "확인한 결과보고 수치 없음";
    const ledger = budgetSection.querySelector("[data-ledger-matched]")?.textContent || "대조한 원장 집행값 없음";
    const recordKey = [args.year, args.month, args.dept, args.program].join(":");
    reportEvidence.set(recordKey, { args, item, title: sectionTitle.textContent, docs, ledger });
    id("status").textContent = "이 사업의 근거를 기준월 초안에 담았습니다.";
  });
  choices.append(copy, attachToReport);
  const fieldText = value => typeof value === "boolean" ? (value ? "예" : "아니요") : value ?? "미등록";
  section.replaceChildren(sectionTitle, current);
  if (draftPlan) section.append(node("p", (item.planNumber === draftPlan || savedMapping?.current?.number === draftPlan)
    ? "기안의 계획서 번호와 KPI 사업이 일치합니다." : "기안의 계획서 번호와 이 KPI 사업의 번호가 다릅니다."));
  const measurement = [item.indicator, item.indicatorName, item.definition, item.measurementFormula, item.unit].filter(Boolean);
  if (measurement.length) section.append(node("p", "KPI 측정 기준 · " + measurement.join(" · ")));
  if (item.rejectReason && item.status === "반려") section.append(node("p", "KPI 반려 사유 · " + item.rejectReason));
  if (changes.length) section.append(table(["항목", "직전 조회", "현재 조회"], changes.map(change =>
    [change.label, fieldText(change.before), fieldText(change.after)])));
  section.append(choices, evidence, plan, comparison, diagnosis, impact, budgetSection, evaluationSection);
  section.focus();
}

function action(label, callback) {
  const button = node("button", label);
  button.type = "button";
  button.addEventListener("click", callback);
  return button;
}

function detectedNumbers(result) {
  const wrap = node("div");
  const notices = {
    APPROVAL: "결재완료를 확인하지 못해 수치 후보를 만들지 않았습니다.",
    FORM: "결과보고 양식을 확인하지 못했습니다.",
    PLAN: "등록된 원문은 계획 문서입니다. 실적 수치 후보에서 제외했습니다.",
    PERIOD: "문서에서 같은 연도의 실적 귀속월을 확인하지 못했습니다.",
    PARTIAL: "확인 범위를 넘어 수치 후보를 중지했습니다.",
    FIELDS: "정해진 항목 이름과 단위로 적힌 수치를 찾지 못했습니다.",
  };
  wrap.append(node("h3", "결과보고 수치 후보"));
  if (notices[result?.code]) wrap.append(node("p", notices[result.code]));
  if (result?.otherMonths?.length) {
    wrap.append(node("p", "원문의 실적 기간에서 확인한 다른 월 · " + result.otherMonths.map(month => month + "월").join(", ")));
  }
  if (result?.metrics?.length) {
    wrap.append(table(["원문 항목", "확인 값"], result.metrics.map((entry) => [entry.source, entry.value + " " + entry.unit])));
  }
  if (result?.conflicts?.length) wrap.append(node("p", "값이 여러 개여서 확인이 필요합니다 · " + result.conflicts.join(", ")));
  return wrap;
}

async function renderBudget(args, section, stillCurrent) {
  section.replaceChildren(node("h3", "예산 집행 근거"));
  const found = await read({ ...args, type: "month-close-budget" });
  if (!await stillCurrent(found)) return;
  const projects = found.budget?.projects;
  if (!projects?.length) {
    section.append(node("p", "현재 GW 계정에서 회계 사업을 확인하지 못했습니다."));
    return;
  }
  const controls = node("div");
  controls.className = "controls";
  const project = node("select");
  project.setAttribute("aria-label", "연결할 GW 회계 사업");
  project.append(new Option("회계 사업 선택", ""));
  for (const next of projects) project.append(new Option(next.name + " · " + next.project, next.project));
  const only = node("select");
  only.setAttribute("aria-label", "월 집행을 확인할 예산 과목");
  only.hidden = true;
  const view = node("div");
  const money = (value) => Number.isFinite(value) ? value.toLocaleString("ko-KR") + "원" : "확인하지 못함";
  let selection = 0;
  const ledgerButton = action("월 집행·원장 조회", () => query(true));
  ledgerButton.disabled = true;

  async function query(withCode) {
    const request = ++selection;
    const p = project.value;
    const c = withCode ? only.value : "";
    view.replaceChildren();
    if (!p || (withCode && !c)) return;
    const response = await read({ ...args, type: "month-close-budget", project: p, budgetCode: c });
    if (request !== selection || !await stillCurrent(response)) return;
    const data = response.budget;
    if (!data?.project) {
      view.append(node("p", "선택한 회계 범위의 자료를 확인하지 못했습니다."));
      return;
    }
    if (!withCode) {
      only.replaceChildren(new Option("월 집행 과목 선택", ""));
      for (const row of data.rows) only.append(new Option(row.level + " " + row.name + " · " + row.code, row.code));
      only.hidden = !data.rows.length;
    }
    const ledger = data.ledger;
    const ledgerNote = {
      LEAF_REQUIRED: "원장은 세목을 선택해 조회하세요.",
      MATCHED: "원장 합계가 예실대비표 월 집행액과 일치합니다.",
      DIFFERENT: "원장 합계와 예실대비표 월 집행액이 다릅니다.",
      MONTH_UNCONFIRMED: "원장은 조회했으나 예실대비표 월 집행액은 확인하지 못했습니다.",
    }[data.ledgerStatus];
    const row = data.requested ?? data.total;
    const detail = node("p", data.year + "년 " + data.project.name + (data.requested ? " · " + data.requested.name : " · 사업 전체")
      + (row ? " · 예산 " + money(row.budget) + " · 집행 누계 " + money(row.executed) + " · 잔액 " + money(row.balance) : "")
      + (c ? " · " + data.month + "월 예실대비표 집행 " + money(data.monthly) : "")
      + (c && data.ledgerStatus !== "LEAF_REQUIRED" ? " · " + data.month + "월 원장 " + (ledger ? money(ledger.amount) + " (" + ledger.count + "건)" : "확인하지 못함") : "")
      + " · " + displayTime(data.asOf));
    const summary = node("div");
    summary.setAttribute("data-budget-summary", "");
    if (data.ledgerStatus === "MATCHED") summary.setAttribute("data-ledger-matched", "");
    summary.append(detail);
    if (ledgerNote) summary.append(node("p", " " + ledgerNote));
    view.append(summary);
    view.append(node("p", "선택한 회계 범위의 금액입니다. 공동 사업은 별도 배분 근거를 확인하세요."));
    if (data.href && new URL(data.href, site).origin === "https://gw.bwyf.or.kr") {
      const source = node("a", "GW 예산 화면 열기");
      source.href = data.href;
      source.target = "_blank";
      source.rel = "noopener";
      view.append(source);
    }
  }
  project.addEventListener("change", () => {
    ++selection;
    only.replaceChildren(new Option("월 집행 과목 선택", ""));
    only.hidden = true;
    ledgerButton.disabled = true;
    view.replaceChildren();
  });
  only.addEventListener("change", () => { ledgerButton.disabled = !only.value; });
  controls.append(project, action("회계 사업 조회", () => query(false)), only, ledgerButton);
  section.append(controls, view);
}

function renderEvaluation(section, evaluation, item, basis, document, reload) {
  section.replaceChildren(node("h3", "경영평가 증빙 연결"));
  if (!evaluation?.enabled) {
    section.append(node("p", "이 연도의 경영평가 연결을 사용할 수 없습니다."));
    return;
  }
  if (evaluation.frozen) section.append(node("p", "평가 주기가 동결되어 있습니다."));
  if (!evaluation.links.length) {
    section.append(node("p", "이 KPI 지표·사업이 연결된 평가 항목이 없습니다."));
    return;
  }
  const ready = (state, entry) => state?.enabled && !state.frozen && !entry?.registered &&
    entry && [null, "draft", "returned"].includes(entry.status);
  const rows = evaluation.links.map((entry) => {
    const controls = node("div");
    controls.append(link(entry.href, "평가 항목 열기"));
    if (ready(evaluation, entry) && document?.number && document.href && document.approved &&
        document.numbers?.code === "OK" && item.status === "확인완료") {
      controls.append(action("증빙 초안", async () => {
        const response = await reload();
        if (!section.isConnected) return;
        const selected = response?.links.find((link) => link.href === entry.href);
        if (!ready(response, selected)) {
          renderEvaluation(section, response, item, basis, null, reload);
          return;
        }
        const prior = section.querySelector("textarea");
        prior?.remove();
        const output = node("textarea");
        output.readOnly = true;
        output.setAttribute("aria-label", "경영평가 증빙 초안");
        output.value = [
          entry.code + " " + entry.name + " · " + entry.scope + (entry.suggested ? " · 편람 후보" : ""),
          "증빙 제목 " + document.title, "문서번호 " + document.number, "GW 원문 " + document.href,
          "실적 " + basis.year + "년 " + basis.month + "월 · " + item.name + " · " + valueText(item),
        ].join("\n");
        section.append(output);
        output.focus();
        output.select();
      }));
    }
    return [entry.code + " " + entry.name, entry.scope, entry.registered ? "같은 번호 등록 이력" :
      entry.suggested ? "편람 후보" : "연결된 매핑", controls];
  });
  section.append(table(["평가 항목", "범위", "증빙", "열기"], rows));
}

function compareField(item, candidates) {
  const field = node("div");
  field.className = "controls";
  const label = node("label", "GW 원문에서 확인한 같은 월·단위의 값 (" + item.unit + ") ");
  const input = node("input");
  input.type = "number";
  input.step = "any";
  label.append(input);
  const output = node("p");
  output.setAttribute("role", "status");
  input.addEventListener("input", () => {
    const candidate = input.valueAsNumber;
    if (!Number.isFinite(candidate)) {
      output.textContent = "";
    } else if (item.value == null) {
      output.textContent = "KPI 미입력 · 원문 확인값 " + candidate + " " + item.unit;
    } else {
      const difference = candidate - Number(item.value);
      const shown = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 8, signDisplay: "exceptZero" });
      output.textContent = difference === 0 ? "KPI와 원문 확인값이 같습니다."
        : "원문 확인값 " + candidate + " " + item.unit + " · KPI 대비 " + shown.format(difference) + " " + item.unit;
    }
  });
  const matching = candidates.filter((entry) => entry.unit === item.unit);
  if (matching.length) {
    const choices = node("select");
    choices.setAttribute("aria-label", "지표 정의와 일치하는 보고서 항목");
    choices.append(new Option("지표 정의와 맞는 항목 선택", ""));
    matching.forEach((entry, index) => choices.append(new Option(entry.source, String(index))));
    choices.addEventListener("change", () => {
      const entry = choices.value === "" ? null : matching[Number(choices.value)];
      input.value = entry ? String(entry.value) : "";
      input.dispatchEvent(new Event("input"));
    });
    field.append(choices);
  }
  field.append(label, output);
  return field;
}

id("month-report").addEventListener("click", async () => {
  if (!summary) return;
  const snapshot = summary;
  const block = id("report");
  const overview = monthCloseReport(snapshot, previousSummary);
  if (!overview) return;
  const lines = [];
  const button = id("month-report");
  const requestMonth = monthRequest;
  button.disabled = true;
  try {
    for (const { args, item, title, docs, ledger } of reportEvidence.values()) {
      if (args.year !== snapshot.year || args.month !== snapshot.month) continue;
      const latest = await read(args);
      if (requestMonth !== monthRequest) return;
      if (!latest?.item || compareReadback(item, latest.item).length) {
        lines.push(title + " · 현재 실적을 다시 확인해 주세요.");
        continue;
      }
      lines.push([title, "확인완료 KPI " + valueText(latest.item), docs, ledger].join("\n"));
    }
  } finally {
    if (requestMonth === monthRequest) button.disabled = false;
  }
  if (requestMonth !== monthRequest) return;
  const value = [overview, ...lines].join("\n\n");
  const area = node("textarea");
  area.readOnly = true;
  area.value = value;
  area.setAttribute("aria-label", "현재 조회 기준 월마감 요약 초안");
  const copy = node("button", "월마감 초안 복사");
  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(value);
      id("status").textContent = "월마감 초안을 복사했습니다.";
    } catch {
      area.focus();
      area.select();
    }
  });
  block.replaceChildren(area, copy);
  block.hidden = false;
  area.focus();
});
id("refresh").addEventListener("click", () => refresh(summary?.month));
id("month").addEventListener("change", (event) => refresh(Number(event.target.value)));
refresh();
