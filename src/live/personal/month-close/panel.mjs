import { monthCloseReport } from "./report.mjs";
import { readHwpx } from "./hwpx.mjs";
import { extractResultNumbers, hwpxResultFields } from "./result-numbers.mjs";

const site = "https://bwyf-kpi.vercel.app";
const id = (name) => document.getElementById(name);
const gw = Number(new URL(location.href).searchParams.get("gw")) || null;
const errors = {
  GW_TAB: "그룹웨어 탭의 [KPI 월마감]에서 다시 열어 주세요.",
  KPI_TAB: "같은 브라우저 창에서 KPI에 로그인한 뒤 다시 조회해 주세요.",
  KPI_MULTIPLE: "같은 창에 KPI 탭이 여러 개 있습니다. 사용할 탭 하나를 남겨 주세요.",
  GW_CHANGED: "GW 로그인 또는 탭 상태가 변경되었습니다. 그룹웨어에서 검토함을 다시 열어 주세요.",
  DISABLED: "이 계정의 개인 월마감 API를 사용할 수 없습니다.",
  DOC_YEAR: "문서 연도 선택을 확인해 주세요.",
  KPI_CHANGED: "연결했던 KPI 탭이 변경되었습니다. 검토함을 다시 열어 주세요.",
  YEAR_CHANGED: "KPI 조회 연도가 변경되었습니다. 검토함을 다시 열어 주세요.",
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
  try {
    const response = await chrome.runtime.sendMessage({
      type: "month-close-read", gw, kpiTab, gwMarker, ...args,
    });
    if (request !== revision) return null;
    if (!response?.data) throw new Error(response?.code || "UNAVAILABLE");
    kpiTab = response.kpiTab;
    gwMarker = response.gwMarker;
    id("status").textContent = "";
    return { ...response.data, document: response.document, budget: response.budget };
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
  const budgetSection = node("section");
  const evaluationSection = node("section");
  let evidenceDoc = null;
  choices.className = "controls";
  choices.append(link(item.href, "KPI 실적 칸 열기"));
  const again = node("button", "KPI 저장 후 다시 확인");
  again.addEventListener("click", () => openReview(args, check));
  choices.append(again);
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
  choices.append(docYear);
  for (const [kind, number, label, box] of [
    ["evidence", item.evidenceNumber, "결과 증빙", evidence],
    ["plan", item.planNumber, "사업 계획", plan],
  ]) {
    box.textContent = label + " · " + (number || "문서번호 미등록");
    if (!number) continue;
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
      const response = await read({ ...args, type: "month-close-evidence", kind, attachment, docYear: Number(docYear.value) });
      if (reviewFor !== args || !response) return;
      if (!response.item || JSON.stringify(check) !== JSON.stringify(fingerprint(response.item))) {
        await openReview(args, check);
        id("status").textContent = "KPI 기록이 바뀌어 최신 실적을 표시했습니다. 근거를 다시 확인하세요.";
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
    await openReview(args, check);
    id("status").textContent = "KPI 기록이 변경되었습니다. 새 값을 기준으로 다시 확인해 주세요.";
    return false;
  };
  choices.append(action("예산 집행 조회", () => renderBudget(args, budgetSection, scopeStillCurrent)));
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
  choices.append(copy);
  section.replaceChildren(sectionTitle, current, choices, evidence, plan, comparison, budgetSection, evaluationSection);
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
