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
    if (message?.type !== "month-close-read") return { code: "UNAVAILABLE" };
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
      type: "month-close-read", year: message.year, month: message.month, dept: message.dept, visibleOnly: message.visibleOnly,
    }, { frameId: 0 });
    return { ...data, kpiTab: selected.id };
  }

  run().then(respond, () => respond({ code: "RELOAD" }));
  return true;
});
