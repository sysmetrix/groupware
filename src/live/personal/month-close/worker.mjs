import { extractResultNumbers } from "./result-numbers.mjs";

const GW = "https://gw.bwyf.or.kr";
const KPI = "https://bwyf-kpi.vercel.app";
const panelGrantKey = (tabId) => "kpi-review:" + tabId;

async function accountMarker(tabId) {
  const [entry] = await chrome.scripting.executeScript({
    target: { tabId }, world: "MAIN",
    func: async () => {
      if (location.origin !== "https://gw.bwyf.or.kr") return null;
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

chrome.runtime.onMessage.addListener((message, sender, respond) => {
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
    if (!selected) return { code: "KPI_MULTIPLE" };
    const marker = await accountMarker(originTab.id).catch(() => null);
    if (!marker || (message.gwMarker && marker !== message.gwMarker)) return { code: "GW_CHANGED" };
    const data = await chrome.tabs.sendMessage(selected.id, {
      type: "month-close-read", year: message.year, month: message.month, dept: message.dept,
      program: message.program, evaluation: message.evaluation === true,
    }, { frameId: 0 });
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
      const number = kind === "plan" ? item.planNumber : item.evidenceNumber;
      const docYear = message.docYear ?? data.data.year;
      if (!Number.isInteger(docYear) || Math.abs(docYear - data.data.year) > 1) {
        return { code: "DOC_YEAR" };
      }
      if (typeof number !== "string" || !/^[\p{L}\p{N}() ._-]{2,60}$/u.test(number)) {
        return { ...data, kpiTab: selected.id, gwMarker: marker, document: { code: "MISSING" } };
      }
      let document = { code: "UNAVAILABLE" };
      try {
        const [entry] = await chrome.scripting.executeScript({
          target: { tabId: originTab.id },
          world: "MAIN",
          args: [number, docYear, marker, kind === "evidence", message.attachment === true, item.name],
          func: async (docNo, expectedYear, expectedMarker, readNumbers, readAttachment, programName) => {
            if (location.origin !== "https://gw.bwyf.or.kr" || typeof window.BWYFGW?.docPreview !== "function") {
              return { code: "UNAVAILABLE" };
            }
            const profile = window.BWYFGW.context();
            const markerText = JSON.stringify([profile.compName, profile.deptName, profile.name, performance.timeOrigin]);
            const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(markerText));
            const currentMarker = [...new Uint8Array(bytes)].map((value) => value.toString(16).padStart(2, "0")).join("");
            if (currentMarker !== expectedMarker) return { code: "GW_CHANGED" };
            const source = await window.BWYFGW.docPreview({ docNo, ...(readNumbers ? {} : { year: String(expectedYear) }) });
            if (!source?.found || source.docNo !== docNo || (readNumbers && String(source.date).slice(0, 4) !== String(expectedYear))) return { code: "UNCONFIRMED" };
            const compact = (value) => String(value ?? "").normalize("NFKC").replace(/[^\p{L}\p{N}]/gu, "");
            const name = compact(programName);
            // For evidence, the fresh and scoped KPI row supplied the exact registered number.
            // A plan lookup still checks the title before displaying an independent planning document.
            if (!readNumbers && !(name.length >= 5 && compact(source.title).includes(name))) return { code: "PROGRAM_UNCONFIRMED" };
            let approved = false;
            if (readNumbers && typeof window.BWYFGW.approvalPage === "function") {
              const range = { from: expectedYear + "-01-01", to: expectedYear + "-12-31", size: 50 };
              const checks = await Promise.allSettled([
                window.BWYFGW.approvalPage("departmentDocs", 1, { ...range, filters: { docNo } }),
                window.BWYFGW.approvalPage("submitted", 1, { ...range, filters: { docNo, status: "done" } }),
              ]);
              const matching = checks.flatMap((check) => check.status === "fulfilled"
                ? check.value.docs.filter((row) => row.docId === source.docId && row.docNo === docNo) : []);
              approved = matching.length > 0 && matching.every((row) => {
                const status = String(row.status ?? "").replace(/\s/g, "");
                const original = String(row.sourceStatus ?? "").replace(/\s/g, "");
                const evidenceCode = row.sourceStatusCode || row.statusCode;
                return evidenceCode === "008" && !/반려|취소|회수|결재중|진행중|진행대기|상신대기/.test(original) &&
                  /^(?:(?:결재완료|접수완료)(?:\([^()]+\))?|종결|시행완료|완료)$/.test(status);
              });
            }
            const reports = (source.files ?? []).filter((file) => /^[A-Za-z0-9]{16,64}$/.test(file.id) &&
              /(?:결과\s*보고|실적\s*보고|운영\s*결과|추진\s*결과).*\.(?:hwpx?|pdf|docx)$/i.test(file.name) &&
              !/(?:명단|설문|서명|참석부|사진)/.test(file.name));
            let attachment = readAttachment ? "UNAVAILABLE" : "";
            const candidates = [{ text: String(source.text || ""), page: null }];
            if (readAttachment && approved && reports.length === 1 && window.BWYFGW_REPORT?.cuSynapText) {
              try {
                const result = await window.BWYFGW.docAttachmentPages({ fileId: reports[0].id, maxPages: 12 });
                if (result.pages.length === result.total && result.pages.every(Boolean) && !result.image) {
                  candidates.push(...result.pages.map((xml, index) => ({
                    text: window.BWYFGW_REPORT.cuSynapText(xml), page: index + 1,
                  })));
                  attachment = "COMPLETE";
                } else {
                  attachment = "PARTIAL";
                }
              } catch {
                attachment = "UNAVAILABLE";
              }
            }
            const fields = approved ? candidates.flatMap(({ text, page }) => {
              let scope = page ? "report" : "";
              let remaining = 0;
              return text.split(/\r?\n/).flatMap((raw) => {
                const line = raw.normalize("NFKC").trim().replace(/^[\s○◯❍·•\-]+/, "")
                  .replace(/([가-힣])\s{2,}(?=\d)/g, "$1: ");
                const heading = compact(line.replace(/^\d{1,2}(?:[.)]\s*|\s+)/, ""));
                if (/^(?:월간실적|당월실적|해당월실적|월별실적)$/.test(heading)) {
                  scope = "month";
                  remaining = 12;
                  return [];
                }
                // A reference such as "관련: 기존 운영계획" is not a heading for the rows that follow.
                if (/^(?:연간누계|연간|누계|목표|계획|예정|합동|통합)(?:실적|성과|개요|인원|집행|예산|내용|사업|일정|현황)?$/.test(heading) ||
                    /^(?:운영|추진|집행|사업|참여|참가|성과|향후)(?:계획|목표|예정)$/.test(heading)) {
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
                let label = line.slice(0, colon).replace(/\s/g, "");
                let value = line.slice(colon + 1).trim();
                if (/^(?:실적(?:귀속월|대상월|기준월|기간)|보고대상월|(?:(?:사업|행사|진행|운영|추진))?(?:일시|일자|기간))$/.test(label) &&
                    /^[\d\s.,:/~～∼()년월일화수목금토요-]+$/.test(value)) {
                  return [{ text: label + ": " + value, page, scope }];
                }
                if (!/^(?:실제)?(?:총)?(?:실인원|연인원|참여인원|참가인원|참석인원|인원|운영횟수|실시횟수|운영회차|집행금액|집행액)$/.test(label)) return [];
                if (/잠정|추정|예상|가집계|미확정|계획|목표|누[계적]|대략|내외|약\s*\d|이상|이하|\d\s*월/.test(value)) return [];
                if (label === "인원" && /^실\s*(?=\d)/.test(value)) {
                  label = "실인원";
                  value = value.replace(/^실\s*/, "");
                }
                const amount = /^(?:총\s*)?(\d[\d,]*\s*(?:명|회|원))(?:\s*\([^()]*\))?(?:\s*※.*)?$/.exec(value)?.[1];
                if (!amount) return [];
                return [{ text: label + ": " + amount, page, scope }];
              });
            }).slice(0, 61) : [];
            const address = new URL(source.url, location.origin);
            return {
              number: source.docNo, title: source.title, approved, fields, attachment,
              attachmentAvailable: approved && reports.length === 1,
              date: String(source.date ?? "").slice(0, 10),
              href: address.origin === location.origin ? address.href : "",
            };
          },
        });
        document = entry?.result ?? document;
      } catch {
        // GW 화면이 닫히거나 원문을 조회할 수 없어도 KPI 실적 조회는 유효하다.
      }
      if (kind === "evidence" && document.number) {
        const { fields, ...metadata } = document;
        document = { ...metadata, numbers: extractResultNumbers({ ...metadata, fields }, data.data) };
      }
      return { ...data, kpiTab: selected.id, gwMarker: marker, document };
    }
    return { ...data, kpiTab: selected.id, gwMarker: marker };
  }

  run().then(respond, () => respond({ code: "RELOAD" }));
  return true;
});
