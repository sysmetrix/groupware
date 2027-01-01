import { evidenceNumbers } from "./evidence-numbers.mjs";
import { combineResultNumbers, extractResultNumbers } from "./result-numbers.mjs";

const GW = "https://gw.bwyf.or.kr";
const KPI = "https://bwyf-kpi.vercel.app";
const panelGrantKey = (tabId) => "kpi-review:" + tabId;

async function accountMarker(tabId, stable = false) {
  const [entry] = await chrome.scripting.executeScript({
    target: { tabId }, world: "MAIN",
    args: [stable],
    func: async (stable) => {
      if (location.origin !== "https://gw.bwyf.or.kr") return null;
      if (stable) return await window.BWYFGW?.accountScope?.() ?? null;
      const profile = window.BWYFGW?.context?.();
      if (!profile?.name || !profile.deptName || !profile.compName) return null;
      const marker = JSON.stringify([profile.compName, profile.deptName, profile.name, performance.timeOrigin]);
      const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(marker));
      return [...new Uint8Array(bytes)].map((value) => value.toString(16).padStart(2, "0")).join("");
    },
  });
  return entry?.result ?? null;
}

function isSite(raw, site) {
  try { return new URL(raw).origin === site; } catch { return false; }
}

export function prepareEvidenceResult(document, period) {
  if (document.code || !document.number) return document;
  const { fields, attachments, ...metadata } = document;
  const candidates = [fields, ...(attachments ?? [])].map(lines => extractResultNumbers({ ...metadata, fields: lines }, period));
  return { ...metadata, numbers: combineResultNumbers(candidates), attachmentResults: candidates.slice(1).map(result => result.code) };
}

// Serialized by chrome.scripting; keep all page-side dependencies inside the function.
export async function readEvidenceDocument(docNo, expectedYear, expectedMarker, readNumbers, readAttachment, programName) {
  if (location.origin !== "https://gw.bwyf.or.kr" || typeof window.BWYFGW?.docPreview !== "function") {
    return { code: "UNAVAILABLE" };
  }
  const profile = window.BWYFGW.context();
  const markerText = JSON.stringify([profile.compName, profile.deptName, profile.name, performance.timeOrigin]);
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(markerText));
  const currentMarker = [...new Uint8Array(bytes)].map((value) => value.toString(16).padStart(2, "0")).join("");
  if (currentMarker !== expectedMarker) return { code: "GW_CHANGED" };
  let source = await window.BWYFGW.docPreview({ docNo, ...(readNumbers ? { exactFallback: true } : { year: String(expectedYear) }) })
    .catch(() => ({ found: false, reason: "incomplete" }));
  if (readNumbers && !source?.found && source?.reason !== "ambiguous" && window.BWYFGW.approvalDocument) {
    const incomplete = source?.reason === "incomplete";
    source = await window.BWYFGW.approvalDocument({ docNo, year: expectedYear, readBody: readAttachment });
    if (incomplete && source?.code === "UNCONFIRMED") return { number: docNo, code: "INDEX_UNCONFIRMED" };
  }
  if (!source?.found || source.docNo !== docNo || String(source.date).slice(0, 4) !== String(expectedYear)) {
    return { number: docNo, title: source?.title, code: source?.code || (source?.reason === "ambiguous" ? "AMBIGUOUS" : "UNCONFIRMED") };
  }
  const compact = (value) => String(value ?? "").normalize("NFKC").replace(/[^\p{L}\p{N}]/gu, "");
  const name = compact(programName);
  // For evidence, the fresh and scoped KPI row supplied the exact registered number.
  // A plan lookup still checks the title before displaying an independent planning document.
  if (!readNumbers && !(name.length >= 5 && compact(source.title).includes(name))) return { code: "PROGRAM_UNCONFIRMED" };
  if (!readNumbers && (!source.docId || !/계획/.test(source.title) ||
      /결과\s*보고|실적\s*보고|이수\s*현황/.test(source.title))) {
    return { number: docNo, code: "PLAN_FORM" };
  }
  let approved = source.source === "approval";
  if (readNumbers && !approved && typeof window.BWYFGW.approvalPage === "function") {
    const range = { from: expectedYear + "-01-01", to: expectedYear + "-12-31", size: 50 };
    const checks = await Promise.allSettled([
      window.BWYFGW.approvalPage("departmentDocs", 1, { ...range, filters: { docNo } }),
      window.BWYFGW.approvalPage("submitted", 1, { ...range, filters: { docNo } }),
    ]);
    if (checks.some(check => check.status !== "fulfilled" || check.value.reliableTotal !== check.value.docs.length)) {
      return { number: docNo, code: "LIST_UNCONFIRMED" };
    }
    const matching = checks.flatMap(check => check.value.docs.filter(row => row.docNo === docNo));
    approved = matching.length > 0 && matching.every((row) => {
      const status = String(row.status ?? "").replace(/\s/g, "");
      const original = String(row.sourceStatus ?? "").replace(/\s/g, "");
      const evidenceCode = row.sourceStatusCode ?? row.statusCode;
      const done = evidenceCode === "008" || (!evidenceCode && row.kind === "departmentDocs" && row.sourceEnded);
      return row.docId === source.docId && done && !/반려|취소|회수|결재중|진행중|진행대기|상신대기/.test(original) &&
        /^(?:(?:결재완료|접수완료)(?:\([^()]+\))?|종결|시행완료|완료)$/.test(status);
    });
  }
  const reports = (source.files ?? []).filter((file) => /^[A-Za-z0-9]{16,64}$/.test(file.id) &&
    /(?:결과\s*보고|실적\s*보고|운영\s*결과|추진\s*결과).*\.(?:hwpx?|pdf|docx)$/i.test(file.name) &&
    !/(?:명단|설문|서명|참석부|사진)/.test(file.name));
  const files = [];
  if (readAttachment && reports.length <= 4) files.push(...reports.map((file, index) => ({ id: file.id, index: index + 1 })));
  const loaded = approved && window.BWYFGW_REPORT?.cuSynapText ? await Promise.all(files.map(async file => {
    try {
      const read = await window.BWYFGW.docAttachmentPages({ fileId: file.id, maxPages: 64, waitMs: 10000, extended: true });
      const coverage = { read: read.pages.filter(Boolean).length, total: read.total };
      if (!read.pages.length || read.pages.length !== read.total || read.pages.some(xml => !xml) || read.image) return { ...file, state: "PARTIAL", coverage };
      return { ...file, state: "COMPLETE", coverage, pages: read.pages.map(xml => window.BWYFGW_REPORT.cuSynapText(xml)) };
    } catch (error) { return { ...file, state: error?.code === "TIMEOUT" ? "TIMEOUT" : "UNAVAILABLE" }; }
  })) : [];
  const attachmentStates = loaded.map(({ state }) => state);
  const attachmentCoverage = loaded.map(({ index, state, coverage }) => ({ index, state, ...coverage }));
  const attachment = reports.length > 4 ? "LIMIT" : !attachmentStates.length ? ""
    : attachmentStates.every(state => state === "COMPLETE") ? "COMPLETE" : "PARTIAL";
  const readFields = (pages) => approved ? pages.flatMap(({ text, page, file }) => {
    // The official training status report opens with the reporting month and the fact of completion.
    // A plan, a footer date or a reference to another report cannot supply this period.
    const educationStatus = !page && /교육.*(?:이수|수료)현황보고$/.test(compact(source.title));
    let scope = page ? "report" : "";
    let remaining = 0;
    return text.split(/\r?\n/).flatMap((raw) => {
      const line = raw.normalize("NFKC").trim().replace(/^[\s○◯❍·•\-]+/, "")
        .replace(/([가-힣])\s{2,}(?=\d)/g, "$1: ");
      const heading = compact(line.replace(/^\d{1,2}(?:[.)]\s*|\s+)/, ""));
      const reported = educationStatus && /^(?:[가-힣\s]{1,25}의\s+)?(20\d{2})년\s*(0?[1-9]|1[0-2])월\s+법정교육\s+(?:이수|수료)\s*결과를\s*아래와\s*같이\s*보고합니다\.?$/.exec(line);
      if (reported) {
        scope = "month";
        remaining = 12;
        return [{ text: "보고 대상월: " + reported[1] + "년 " + reported[2] + "월", page, scope, file }];
      }
      if (/^(?:월간실적|당월실적|해당월실적|월별실적)$/.test(heading)) {
        scope = "month";
        remaining = 12;
        return [];
      }
      // A reference such as "관련: 기존 운영계획" is not a heading for the rows that follow.
      if (/^(?:연간누계|연간|누계|목표|계획|예정|합동|통합)(?:실적|성과|개요|인원|집행|예산|내용|사업|일정|현황)?$/.test(heading) ||
          /^(?:운영|추진|집행|사업|참여|참가|성과|향후|교육)(?:계획|목표|예정)$/.test(heading)) {
        scope = "exclude";
        remaining = 0;
        return [];
      }
      if (/^(?:사업|운영|행사|추진|진행|결과)개요$/.test(heading)) {
        scope = page ? "report" : "";
        remaining = 0;
        return [];
      }
      if (remaining > 0 && --remaining === 0) scope = "";
      if (line.length > 160) return [];
      const colon = line.indexOf(":");
      if (colon < 0) return [];
      let label = line.slice(0, colon).replace(/^\d{1,2}(?:[.)]\s*|\s+)/, "").replace(/\s/g, "");
      let value = line.slice(colon + 1).trim();
      if (/^(?:실적(?:귀속월|대상월|기준월|기간)|보고대상월|(?:사업|행사|진행|운영|추진|교육)?(?:일시|일자|기간))$/.test(label)) {
        const period = value.replace(/(?:\s*\/\s*|\s+)\d+(?:\.\d+)?\s*시간(?:\s*(?:인정|이수|교육))?(?:\s*\([가-힣\s]{1,12}\s*\d+(?:\.\d+)?\s*시간\))?\s*$/, "");
        return /^[\d\s.,:/~～∼()년월일화수목금토요-]+$/.test(period) ? [{ text: label + ": " + period, page, scope, file }] : [];
      }
      if (!(educationStatus && label === "교육인원") &&
          !/^(?:실제)?(?:총)?(?:실인원|연인원|참여인원|참가인원|참석인원|인원|이수인원|수료인원|운영횟수|실시횟수|운영회차|집행금액|집행액)$/.test(label)) return [];
      if (/잠정|추정|예상|가집계|미확정|계획|목표|누[계적]|대략|내외|약\s*\d|이상|이하|\d\s*월/.test(value)) return [];
      if (label === "인원" && /^실\s*(?=\d)/.test(value)) {
        label = "실인원";
        value = value.replace(/^실\s*/, "");
      }
      if (label === "이수인원" && /^연\s*(?=\d)/.test(value)) {
        label = "이수연인원";
        value = value.replace(/^연\s*/, "");
      }
      const amount = /^(?:총\s*)?(\d[\d,]*\s*(?:명|회|원))(?:\s*\([^()]*\))?(?:\s*※.*)?$/.exec(value)?.[1];
      if (!amount) return [];
      return [{ text: label + ": " + amount, page, scope, file }];
    });
  }).slice(0, 61) : [];
  const fields = readFields([{ text: String(source.text || ""), page: null }]);
  const attachments = loaded.filter(file => file.pages).map(file =>
    readFields(file.pages.map((text, index) => ({ text, page: index + 1, file: reports.length > 1 ? file.index : null }))));
  const address = new URL(source.url, location.origin);
  return {
    number: source.docNo, ...(!readNumbers ? { docId: source.docId } : {}),
    title: source.title, approved, fields, attachments, attachment,
    attachmentStates, attachmentCoverage, source: source.source || "index", bodyState: source.bodyState || (source.text ? "TEXT" : ""),
    attachmentAvailable: approved && reports.length > 0 && reports.length <= 4,
    date: String(source.date ?? "").slice(0, 10),
    href: address.origin === location.origin ? address.href : "",
  };
}

// The GW Assistant only receives the fields it draws, with paths limited to the KPI input screens.
export function queueReply(data, month) {
  if (data?.version !== 1 || !Array.isArray(data.queue)) return { code: data?.version === 1 ? "OLD" : "UNAVAILABLE" };
  if (!Number.isInteger(data.year) || !Number.isInteger(data.month) || (month && data.month !== month) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(data.deadlineDate)) return { code: "UNAVAILABLE" };
  const text = (value, size = 300) => (value == null ? "" : String(value).slice(0, size));
  const queue = [];
  for (const row of data.queue) {
    let url;
    try { url = new URL(row.href, KPI); } catch { return { code: "UNAVAILABLE" }; }
    if (url.origin !== KPI || !["/kpi", "/headcount", "/opinion", "/management"].includes(url.pathname) ||
        !/^[\w-]{1,64}$/.test(row.id)) return { code: "UNAVAILABLE" };
    queue.push({
      id: row.id, dept: text(row.dept, 40), deptName: text(row.deptName, 60), name: text(row.name),
      indicator: text(row.indicator, 40), indicatorName: text(row.indicatorName), unit: text(row.unit, 10),
      inputType: text(row.inputType, 40), status: text(row.status, 10), notApplicable: row.notApplicable === true,
      value: Number.isFinite(row.value) ? row.value : null, evidenceNumber: text(row.evidenceNumber), planNumber: text(row.planNumber, 50),
      submittedAt: text(row.submittedAt, 40), rejectReason: text(row.rejectReason, 500), href: url.pathname + url.search,
    });
  }
  return { data: {
    year: data.year, month: data.month, maxMonth: Number.isInteger(data.maxMonth) ? data.maxMonth : data.month,
    deadlineDate: data.deadlineDate, locked: data.locked === true, queue,
    indicators: (Array.isArray(data.indicators) ? data.indicators : []).map((row) => ({
      code: text(row.code, 40), formula: text(row.formula, 600),
    })),
  } };
}

// Host permission lets this request carry the KPI sign-in without an open KPI tab.
export async function readQueue(month, windowId) {
  const query = new URLSearchParams({ queue: "1", ...(month ? { month } : {}) });
  let code = "UNAVAILABLE";
  try {
    const response = await fetch(KPI + "/api/personal/month-close?" + query, {
      headers: { "x-bwyf-month-close": "1" }, credentials: "include", cache: "no-store", signal: AbortSignal.timeout(20000),
    });
    const landed = new URL(response.url);
    if (response.ok && landed.origin === KPI && !landed.pathname.startsWith("/login")) return queueReply(await response.json(), month);
    if (response.ok || response.status === 401 || response.status === 403) code = "FORBIDDEN";
    else code = { MONTH: "MONTH", DISABLED: "DISABLED" }[(await response.json().catch(() => null))?.code] ?? code;
  } catch { /* An offline or blocked request can still succeed through an open KPI tab. */ }
  if (code === "MONTH" || code === "DISABLED") return { code };
  const tabs = await chrome.tabs.query({ url: KPI + "/*", windowId });
  const tab = tabs.find((item) => !new URL(item.url).pathname.startsWith("/login"));
  const reply = tab && await chrome.tabs.sendMessage(tab.id, { type: "month-close-read", queue: true, month: month || undefined }, { frameId: 0 }).catch(() => null);
  return reply?.data ? queueReply(reply.data, month) : { code: reply?.code === "FORBIDDEN" ? "FORBIDDEN" : code };
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message?.type === "kpi-close-queue") {
    const month = message.month ?? 0;
    if (sender.id !== chrome.runtime.id || !isSite(sender.url, GW) || sender.frameId !== 0 || !Number.isInteger(sender.tab?.id) ||
        !Number.isInteger(month) || month < 0 || month > 12) return false;
    readQueue(month, sender.tab.windowId).then(respond, () => respond({ code: "UNAVAILABLE" }));
    return true;
  }
  if (message?.type === "month-close-open" && sender.id === chrome.runtime.id && isSite(sender.url, GW) && sender.frameId === 0 && Number.isInteger(sender.tab?.id)) {
    const tabId = sender.tab.id;
    const nonce = crypto.randomUUID();
    chrome.storage.session.set({ [panelGrantKey(tabId)]: { nonce, expires: Date.now() + 4 * 60 * 60 * 1000 } })
      .then(() => respond({ href: chrome.runtime.getURL("panel.html") + "?" + new URLSearchParams({ gw: tabId, nonce }) }),
        () => respond({ code: "UNAVAILABLE" }));
    return true;
  }
  if (sender.url?.split("?")[0] !== chrome.runtime.getURL("panel.html")) return false;

  async function run() {
    if (!["month-close-read", "month-close-evidence", "month-close-budget"].includes(message?.type)) return { code: "UNAVAILABLE" };
    if (sender.tab?.id !== message.gw || sender.frameId === 0) return { code: "GW_TAB" };
    const key = panelGrantKey(message.gw);
    const grant = (await chrome.storage.session.get(key))[key];
    if (!grant || grant.expires < Date.now() || new URL(sender.url).searchParams.get("nonce") !== grant.nonce) return { code: "GW_TAB" };
    const originTab = Number.isInteger(message.gw) ? await chrome.tabs.get(message.gw).catch(() => null) : null;
    if (!originTab || !isSite(originTab.url, GW)) return { code: "GW_TAB" };
    const tabs = await chrome.tabs.query({ url: KPI + "/*", windowId: originTab.windowId });
    const signedInTabs = tabs.filter((tab) => !new URL(tab.url).pathname.startsWith("/login"));
    if (!signedInTabs.length) return { code: "KPI_TAB" };
    const tab = signedInTabs.find((item) => item.id === message.kpiTab);
    if (message.kpiTab && !tab) return { code: "KPI_CHANGED" };
    const selected = tab ?? (signedInTabs.length === 1 ? signedInTabs[0] : null);
    if (!selected) return { code: "KPI_MULTIPLE", tabs: signedInTabs.map(tab => ({
      id: tab.id, index: tab.index, path: new URL(tab.url).pathname,
    })) };
    const marker = await accountMarker(originTab.id).catch(() => null);
    if (!marker || (message.gwMarker && marker !== message.gwMarker)) return { code: "GW_CHANGED" };
    const request = {
      type: "month-close-read", year: message.year, month: message.month, dept: message.dept,
      program: message.program, evaluation: message.evaluation === true,
      cohort: message.cohort === true,
      rollup: ["inherit", "sum", "coverage"].includes(message.rollup) ? message.rollup : undefined,
      plan: typeof message.plan === "string" && /^[\p{L}\p{N} ._()-]{2,50}$/u.test(message.plan) ? message.plan : undefined,
    };
    let data;
    try {
      data = await chrome.tabs.sendMessage(selected.id, request, { frameId: 0 });
    } catch (error) {
      if (!/Receiving end does not exist/i.test(error?.message || "")) return { code: "RELOAD" };
      const live = await chrome.tabs.get(selected.id).catch(() => null);
      if (!live || !isSite(live.url, KPI) || new URL(live.url).pathname.startsWith("/login")) return { code: "KPI_CHANGED" };
      // Unpacked reloads can leave an already-open tab without the new listener.
      await chrome.scripting.executeScript({ target: { tabId: selected.id }, files: ["kpi.js"] });
      data = await chrome.tabs.sendMessage(selected.id, request, { frameId: 0 });
    }
    if (message.type === "month-close-budget" && data.data?.item) {
      const project = message.project || "";
      const code = message.budgetCode || "";
      if ((project && !/^[\w.-]{1,20}$/.test(project)) || (code && !/^[\w.-]{1,30}$/.test(code))) {
        return { code: "BUDGET_CODE" };
      }
      const [entry] = await chrome.scripting.executeScript({
        target: { tabId: originTab.id }, world: "MAIN",
        args: [project, code, data.data.year, data.data.month, marker],
        func: async (project, code, year, month, expectedMarker) => {
          const gw = window.BWYFGW;
          if (location.origin !== "https://gw.bwyf.or.kr" || !gw?.budgetCatalog) return { code: "UNAVAILABLE" };
          const profile = gw.context();
          const text = JSON.stringify([profile.compName, profile.deptName, profile.name, performance.timeOrigin]);
          const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
          const current = [...new Uint8Array(bytes)].map((v) => v.toString(16).padStart(2, "0")).join("");
          if (current !== expectedMarker) return { code: "GW_CHANGED" };
          const projects = await gw.budgetCatalog();
          if (!project) return { projects };
          const picked = projects.find((entry) => entry.project === project);
          if (!picked) return { code: "BUDGET_CODE" };
          const table = await gw.budgetProject({ project }, { year });
          const simple = (row) => ({
            code: row.code, name: row.name, level: row.level,
            budget: row.budget, executed: row.executed, balance: row.balance,
          });
          const rows = table.rows.map(simple);
          const requested = code ? rows.find((row) => row.code === code) : null;
          if (code && !requested) return { code: "BUDGET_CODE" };
          let ledger = null;
          let ledgerStatus = "";
          let monthly = null;
          if (requested) {
            const isLeafAccount = /^(?:세|세목)$/.test(String(requested.level).trim());
            ledgerStatus = isLeafAccount ? "UNCONFIRMED" : "LEAF_REQUIRED";
            const from = String(year) + String(month).padStart(2, "0") + "01";
            const end = new Date(Date.UTC(year, month, 0)).getUTCDate();
            const to = from.slice(0, 6) + end;
            const [ledgerReply, monthReply] = await Promise.allSettled([
              isLeafAccount ? gw.budgetLedger({ project, bgtCd: code, year, from, to }) : null,
              gw.budgetMonthly?.({ project, code, year, month }),
            ]);
            if (monthReply.status === "fulfilled") {
              const report = monthReply.value;
              const periods = report?.months.filter((entry) => Number(entry.month) === month) ?? [];
              const matching = periods.length === 1 ? periods[0].rows?.filter(({ code: actual }) => actual === code) : [];
              if (report?.project === project && report.year === year && matching?.length === 1) {
                const amount = matching[0].executed;
                if (matching[0].executedReported && Number.isFinite(amount)) monthly = amount;
              }
            }
            const listing = ledgerReply.status === "fulfilled" ? ledgerReply.value : null;
            const sameScope = listing?.project === project && listing?.bgtCd === code && listing?.year === year && listing.rows.every((row) =>
              row.amountReported && row.project === project && row.code === code && /^\d{8}$/.test(row.date) && row.date >= from && row.date <= to);
            // The live ledger can omit per-row authorization. Only corroborate the already visible
            // monthly total in that case. A restricted row, an unknown flag or a mismatch stays hidden.
            const canSummarize = sameScope && (listing.rows.every((row) => row.authorization === "confirmed") ||
              (monthly === listing.sum && listing.rows.every((row) => row.authorization === "confirmed" || row.authorization === "unspecified")));
            if (canSummarize && listing.rows.length && listing.sumReported && listing.checkSum === listing.sum && Number.isFinite(listing.sum)) {
              ledger = { amount: listing.sum, count: listing.rows.length };
              ledgerStatus = monthly === null ? "MONTH_UNCONFIRMED" : monthly === listing.sum ? "MATCHED" : "DIFFERENT";
            }
          }
          const url = gw.links.route(gw.routes.budget);
          return { project: picked, year, month, asOf: new Date().toISOString(), rows, requested,
            total: table.total ? simple(table.total) : null, ledger, ledgerStatus, monthly, href: url };
        },
      });
      return { ...data, kpiTab: selected.id, gwMarker: marker, budget: entry?.result };
    }
    if (message.type === "month-close-evidence" && data.data?.item) {
      const item = data.data.item;
      const kind = message.kind === "plan" ? "plan" : "evidence";
      const number = kind === "plan" ? message.planCandidate ?? item.planNumber : item.evidenceNumber;
      const docYear = message.docYear ?? data.data.year;
      if (!Number.isInteger(docYear) || Math.abs(docYear - data.data.year) > 1) {
        return { code: "DOC_YEAR" };
      }
      const requested = kind === "evidence" ? evidenceNumbers(number, docYear, data.data.year)
        : typeof number === "string" && /^[\p{L}\p{N}() ._-]{2,60}$/u.test(number) ? [{ number, year: docYear }] : [];
      if (!requested.length) {
        return { ...data, kpiTab: selected.id, gwMarker: marker, document: { code: number ? "NUMBER_FORMAT" : "MISSING" } };
      }
      const documents = await Promise.all(requested.map(async ({ number: docNo, year }) => {
        try {
          const [entry] = await chrome.scripting.executeScript({
            target: { tabId: originTab.id }, world: "MAIN",
            args: [docNo, year, marker, kind === "evidence", message.attachment === true, item.name],
            func: readEvidenceDocument,
          });
          return prepareEvidenceResult(entry?.result ?? { number: docNo, code: "UNAVAILABLE" }, data.data);
        } catch {
          return { number: docNo, code: "UNAVAILABLE" };
        }
      }));
      const document = documents.length === 1 ? documents[0] : { documents };
      return { ...data, kpiTab: selected.id, gwMarker: marker, document };
    }
    const profileScope = (data.data?.item || Array.isArray(data.data?.plans)) && message.profileScope === true
      ? await accountMarker(originTab.id, true).catch(() => null) : null;
    return { ...data, kpiTab: selected.id, gwMarker: marker, profileScope };
  }

  run().then(respond, () => respond({ code: "RELOAD" }));
  return true;
});
