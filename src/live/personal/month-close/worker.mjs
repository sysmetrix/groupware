const GW = "https://gw.bwyf.or.kr";
const KPI = "https://bwyf-kpi.vercel.app";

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

function openPanel(tabId) {
  return chrome.tabs.create({ url: chrome.runtime.getURL("panel.html") + (tabId ? "?gw=" + tabId : "") });
}

function isSite(raw, site) {
  try { return new URL(raw).origin === site; } catch { return false; }
}

chrome.action.onClicked.addListener((tab) => openPanel(isSite(tab.url, GW) ? tab.id : null));

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message?.type === "month-close-open" && isSite(sender.url, GW) && sender.frameId === 0) {
    openPanel(sender.tab?.id).then(() => respond({ ok: true }), () => respond({ code: "UNAVAILABLE" }));
    return true;
  }
  if (sender.url?.split("?")[0] !== chrome.runtime.getURL("panel.html")) return false;

  async function run() {
    if (!["month-close-read", "month-close-evidence"].includes(message?.type)) return { code: "UNAVAILABLE" };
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
      program: message.program,
    }, { frameId: 0 });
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
          args: [number, docYear, marker],
          func: async (docNo, expectedYear, expectedMarker) => {
            if (location.origin !== "https://gw.bwyf.or.kr" || typeof window.BWYFGW?.docPreview !== "function") {
              return { code: "UNAVAILABLE" };
            }
            const profile = window.BWYFGW.context();
            const markerText = JSON.stringify([profile.compName, profile.deptName, profile.name, performance.timeOrigin]);
            const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(markerText));
            const currentMarker = [...new Uint8Array(bytes)].map((value) => value.toString(16).padStart(2, "0")).join("");
            if (currentMarker !== expectedMarker) return { code: "GW_CHANGED" };
            const source = await window.BWYFGW.docPreview({ docNo, year: String(expectedYear) });
            if (!source?.found || source.docNo !== docNo) return { code: "UNCONFIRMED" };
            const address = new URL(source.url, location.origin);
            return {
              number: source.docNo, title: source.title,
              date: String(source.date ?? "").slice(0, 10),
              href: address.origin === location.origin ? address.href : "",
            };
          },
        });
        document = entry?.result ?? document;
      } catch {
        // GW 화면이 닫히거나 원문을 조회할 수 없어도 KPI 실적 조회는 유효하다.
      }
      return { ...data, kpiTab: selected.id, gwMarker: marker, document };
    }
    return { ...data, kpiTab: selected.id, gwMarker: marker };
  }

  run().then(respond, () => respond({ code: "RELOAD" }));
  return true;
});
