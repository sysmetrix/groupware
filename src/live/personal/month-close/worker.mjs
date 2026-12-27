const GW = "https://gw.bwyf.or.kr";
const KPI = "https://bwyf-kpi.vercel.app";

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
    const data = await chrome.tabs.sendMessage(selected.id, {
      type: "month-close-read", year: message.year, month: message.month, dept: message.dept,
      visibleOnly: message.visibleOnly, program: message.program,
    }, { frameId: 0 });
    if (message.type === "month-close-evidence" && data.data?.item) {
      const item = data.data.item;
      const kind = message.kind === "plan" ? "plan" : "evidence";
      const number = kind === "plan" ? item.planNumber : item.evidenceNumber;
      if (typeof number !== "string" || !/^[\p{L}\p{N}() ._-]{2,60}$/u.test(number)) {
        return { ...data, kpiTab: selected.id, document: { code: "MISSING" } };
      }
      let document = { code: "UNAVAILABLE" };
      try {
        const [entry] = await chrome.scripting.executeScript({
          target: { tabId: originTab.id },
          world: "MAIN",
          args: [number],
          func: async (docNo) => {
            if (location.origin !== "https://gw.bwyf.or.kr" || typeof window.BWYFGW?.docPreview !== "function") {
              return { code: "UNAVAILABLE" };
            }
            const source = await window.BWYFGW.docPreview({ docNo });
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
      return { ...data, kpiTab: selected.id, document };
    }
    return { ...data, kpiTab: selected.id };
  }

  run().then(respond, () => respond({ code: "RELOAD" }));
  return true;
});
