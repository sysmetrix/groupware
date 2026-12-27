import { monthCloseReport } from "./report.mjs";

const site = "https://bwyf-kpi.vercel.app";
const id = (name) => document.getElementById(name);
const gw = Number(new URL(location.href).searchParams.get("gw")) || null;
const errors = {
  GW_TAB: "그룹웨어 탭의 [KPI 월마감]에서 다시 열어 주세요.",
  KPI_TAB: "같은 브라우저 창에서 KPI에 로그인한 뒤 다시 조회해 주세요.",
  KPI_MULTIPLE: "같은 창에 KPI 탭이 여러 개 있습니다. 사용할 탭 하나를 남겨 주세요.",
  GW_CHANGED: "GW 로그인 또는 탭 상태가 바뀌었습니다. 그룹웨어에서 검토함을 다시 열어 주세요.",
  DISABLED: "이 계정의 개인 월마감 API를 사용할 수 없습니다.",
  DOC_YEAR: "문서 연도 선택을 확인해 주세요.",
  KPI_CHANGED: "연결했던 KPI 탭이 바뀌었습니다. 검토함을 다시 열어 주세요.",
  YEAR_CHANGED: "KPI 조회 연도가 바뀌었습니다. 검토함을 다시 열어 주세요.",
  FORBIDDEN: "이 조회 기능을 이용할 수 있는 KPI 계정인지 확인해 주세요.",
  MONTH: "KPI에서 조회할 수 있는 월인지 확인해 주세요.",
  LAYOUT: "KPI 원본의 표 또는 조회 범위를 확인하지 못했습니다. KPI 원본에서 확인해 주세요.",
  RELOAD: "GW와 KPI 탭을 새로고침한 뒤 다시 조회해 주세요.",
};
let summary = null;
let previousSummary = null;
let kpiTab = null;
let gwMarker = null;
let revision = 0;
let selected = null;
let reviewFor = null;

function node(tag, value) {
  const element = document.createElement(tag);
  if (value != null) element.textContent = String(value);
  return element;
}

function link(path, label) {
  const url = new URL(path, site);
  if (url.origin !== site || !["/confirm", "/kpi", "/headcount", "/opinion", "/management"].includes(url.pathname)) {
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
  id("status").textContent = "KPI에서 읽는 중입니다.";
  try {
    const response = await chrome.runtime.sendMessage({
      type: "month-close-read", gw, kpiTab, gwMarker, ...args,
    });
    if (request !== revision) return null;
    if (!response?.data) throw new Error(response?.code || "UNAVAILABLE");
    kpiTab = response.kpiTab;
    gwMarker = response.gwMarker;
    id("status").textContent = "";
    return { ...response.data, document: response.document };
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
  selected = null;
  reviewFor = null;
  id("review").replaceChildren();
  id("detail").replaceChildren();
  id("summary").replaceChildren();
  id("month").disabled = true;
  id("month-report").disabled = true;
  id("report").hidden = true;
  id("report").replaceChildren();
  id("basis").textContent = "GW 비서 개인판";
  const data = await read({ month, year: summary?.year });
  if (!data) return;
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
  const note = node("p", "KPI 전용 조회 기준입니다. 부서를 눌러 입력·확인이 필요한 사업을 확인하세요.");
  const rows = data.departments.map((dept) => {
    const button = node("button", dept.name);
    button.type = "button";
    button.setAttribute("aria-pressed", "false");
    button.addEventListener("click", () => showDepartment(dept, button));
    return [button, dept.dutyCount, dept.unenteredCount, dept.enteredOnlyCount, dept.pendingCount, dept.rejectedCount, dept.approvedCount];
  });
  const headings = ["부서", "대상", "미입력", "입력만", "확인대기", "반려", "확인완료"];
  id("summary").replaceChildren(note, table(headings, rows, [1, 2, 3, 4, 5, 6]));
}

async function showDepartment(dept, button) {
  selected?.setAttribute("aria-pressed", "false");
  selected = button;
  reviewFor = null;
  id("review").replaceChildren();
  button.setAttribute("aria-pressed", "true");
  const section = id("detail");
  section.replaceChildren(node("h2", dept.name), node("p", "사업별 현황을 읽는 중입니다."));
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
  const note = node("p", data.locked ? "입력 잠금 기간입니다. 저장 권한은 KPI에서 확인하세요." : "기준월의 제출 대상 사업입니다.");
  const order = ["반려", "확인요청", "미입력", "입력", "확인완료"];
  const sorted = [...data.items].sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));
  const rows = sorted.map((item) => [
    item.name, item.indicator, item.status + (item.notApplicable ? " · 해당월 아님" : ""),
    reviewButton(item, dept, data),
  ]);
  section.replaceChildren(header, note, rows.length
    ? table(["사업", "지표", "상태", "KPI"], rows) : node("p", "이 달 대상 사업이 없습니다."));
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
  const result = await read(args);
  if (reviewFor !== args) return;
  if (!result?.item) {
    section.replaceChildren(node("p", "사업의 현재 실적을 확인하지 못했습니다."));
    return;
  }
  const { item } = result;
  const fingerprint = (entry) => [
    entry.value, entry.unit, entry.status, entry.notApplicable, entry.evidenceNumber,
    entry.planNumber, entry.numerator, entry.denominator,
  ];
  const check = fingerprint(item);
  const sectionTitle = node("h2", item.name + " · " + result.month + "월");
  const condition = result.locked ? " · 입력 잠금" : "";
  const state = previous ? (JSON.stringify(check) === JSON.stringify(previous) ? " · 이전 조회와 동일" : " · 이전 조회에서 변경됨") : "";
  const current = node("p", "KPI " + valueText(item) + " · " + item.status + condition + state + " · " + displayTime(result.asOf));
  const choices = node("div");
  const comparison = node("div");
  choices.className = "controls";
  choices.append(link(item.href, "KPI 실적 칸 열기"));
  const again = node("button", "KPI 저장 후 다시 확인");
  again.addEventListener("click", () => openReview(args, check));
  choices.append(again);
  const evidence = node("p");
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
  choices.append(docYear);
  for (const [kind, number, label, box] of [
    ["evidence", item.evidenceNumber, "결과 증빙", evidence],
    ["plan", item.planNumber, "사업 계획", plan],
  ]) {
    box.textContent = label + " · " + (number || "문서번호 미등록");
    if (!number) continue;
    const find = node("button", "GW에서 " + label + " 찾기");
    find.addEventListener("click", async () => {
      const response = await read({ ...args, type: "month-close-evidence", kind, docYear: Number(docYear.value) });
      if (reviewFor !== args || !response) return;
      if (!response.item || JSON.stringify(check) !== JSON.stringify(fingerprint(response.item))) {
        await openReview(args, check);
        id("status").textContent = "KPI 기록이 바뀌어 최신 실적을 표시했습니다. 근거를 다시 확인하세요.";
        return;
      }
      const doc = response.document;
      box.replaceChildren(node("span", label + " · " + (doc?.number || number) + " · "));
      if (!doc?.number) {
        box.append(node("span", "현재 GW 계정에서 원문을 확인하지 못했습니다."));
        return;
      }
      const title = (doc.title || "문서") + (doc.date ? " · " + doc.date : "");
      if (!doc.href) { box.append(node("span", title)); return; }
      const gwUrl = new URL(doc.href);
      if (gwUrl.origin !== "https://gw.bwyf.or.kr") { box.append(node("span", title)); return; }
      const original = node("a", title);
      original.href = gwUrl.href;
      original.target = "_blank";
      original.rel = "noopener";
      box.append(original);
      if (kind === "evidence" && item.unit && item.numerator == null && item.denominator == null && !item.notApplicable) {
        comparison.replaceChildren(compareField(item));
      }
    });
    choices.append(find);
  }
  const copy = node("button", "보고용 근거 초안 복사");
  copy.addEventListener("click", async () => {
    const draft = [
      sectionTitle.textContent,
      current.textContent,
      evidence.textContent,
      plan.textContent,
      comparison.querySelector("[role=status]")?.textContent,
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
  choices.append(copy);
  section.replaceChildren(sectionTitle, current, choices, evidence, plan, comparison);
  section.focus();
}

function compareField(item) {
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
  field.append(label, output);
  return field;
}

id("month-report").addEventListener("click", () => {
  if (!summary) return;
  const block = id("report");
  const value = monthCloseReport(summary, previousSummary);
  if (!value) return;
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
