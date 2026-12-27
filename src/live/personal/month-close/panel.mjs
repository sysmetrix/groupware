const site = "https://bwyf-kpi.vercel.app";
const id = (name) => document.getElementById(name);
const gw = Number(new URL(location.href).searchParams.get("gw")) || null;
const errors = {
  GW_TAB: "그룹웨어 탭의 [KPI 월마감]에서 다시 열어 주세요.",
  KPI_TAB: "같은 브라우저 창에서 KPI에 로그인한 뒤 다시 조회해 주세요.",
  KPI_MULTIPLE: "같은 창에 KPI 탭이 여러 개 있습니다. 사용할 탭 하나를 남겨 주세요.",
  KPI_CHANGED: "연결했던 KPI 탭이 바뀌었습니다. 검토함을 다시 열어 주세요.",
  YEAR_CHANGED: "KPI 조회 연도가 바뀌었습니다. 검토함을 다시 열어 주세요.",
  FORBIDDEN: "이 조회 기능을 이용할 수 있는 KPI 계정인지 확인해 주세요.",
  MONTH: "KPI에서 조회할 수 있는 월인지 확인해 주세요.",
  LAYOUT: "KPI 원본의 표 또는 조회 범위를 확인하지 못했습니다. KPI 원본에서 확인해 주세요.",
  RELOAD: "GW와 KPI 탭을 새로고침한 뒤 다시 조회해 주세요.",
};
let summary = null;
let kpiTab = null;
let revision = 0;
let selected = null;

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
      type: "month-close-read", gw, kpiTab, ...args,
    });
    if (request !== revision) return null;
    if (!response?.data) throw new Error(response?.code || "UNAVAILABLE");
    kpiTab = response.kpiTab;
    id("status").textContent = "";
    return response.data;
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
  id("detail").replaceChildren();
  id("summary").replaceChildren();
  id("month").disabled = true;
  id("basis").textContent = "GW 비서 개인판";
  const data = await read({ month, year: summary?.year });
  if (!data) return;
  summary = data;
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
  const note = node("p", data.visibleOnly
    ? "KPI 제출 현황 표 기준입니다. 제출 대상은 마감이 지난 칸 기준이며, 부서를 누르면 원본에서 확인할 사업이 열립니다."
    : "KPI 전용 조회 기준입니다. 부서를 눌러 입력·확인이 필요한 사업을 확인하세요.");
  const rows = data.departments.map((dept) => {
    const button = node("button", dept.name);
    button.type = "button";
    button.setAttribute("aria-pressed", "false");
    button.addEventListener("click", () => showDepartment(dept, button));
    return data.visibleOnly
      ? [button, dept.overdueDuty, dept.late, dept.grace, dept.rate]
      : [button, dept.dutyCount, dept.unenteredCount, dept.enteredOnlyCount, dept.pendingCount, dept.rejectedCount, dept.approvedCount];
  });
  const headings = data.visibleOnly ? ["부서", "마감 경과 대상", "지연", "마감 전 작성 중", "제출률"]
    : ["부서", "대상", "미입력", "입력만", "확인대기", "반려", "확인완료"];
  id("summary").replaceChildren(note, table(headings, rows, [1, 2, 3, 4, 5, 6]));
}

async function showDepartment(dept, button) {
  selected?.setAttribute("aria-pressed", "false");
  selected = button;
  button.setAttribute("aria-pressed", "true");
  const section = id("detail");
  section.replaceChildren(node("h2", dept.name), node("p", "사업별 현황을 읽는 중입니다."));
  const data = await read({
    dept: dept.code, month: summary.month, year: summary.year, visibleOnly: summary.visibleOnly === true,
  });
  if (selected !== button) return;
  if (!data) {
    section.replaceChildren(node("h2", dept.name), link(dept.href || "/confirm", "KPI에서 실무 현황 열기"));
    return;
  }
  const header = node("div");
  header.className = "detail-head";
  header.append(node("h2", dept.name + " · " + data.month + "월"), link(data.href || "/confirm", "KPI 원본 열기"));
  const note = node("p", data.partial ? "KPI 부서 화면에 처음 표시되는 사업만 가져왔습니다. 전체 목록은 원본에서 확인하세요."
    : (data.locked ? "입력 잠금 기간입니다. 저장 권한은 KPI에서 확인하세요." : "기준월의 제출 대상 사업입니다."));
  const order = ["반려", "확인요청", "미입력", "입력", "확인완료"];
  const sorted = [...data.items].sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));
  const rows = sorted.map((item) => [
    item.name, item.indicator, item.status + (item.notApplicable ? " · 해당월 아님" : ""),
    link(item.href, item.status === "확인요청" && item.href.startsWith("/confirm") ? "확인 요청 열기" : "실적 칸 열기"),
  ]);
  section.replaceChildren(header, note, rows.length
    ? table(["사업", "지표", "상태", "KPI"], rows) : node("p", data.partial ? "현재 확인한 사업이 없습니다." : "이 달 대상 사업이 없습니다."));
  section.focus();
}

id("refresh").addEventListener("click", () => refresh(summary?.month));
id("month").addEventListener("change", (event) => refresh(Number(event.target.value)));
refresh();
