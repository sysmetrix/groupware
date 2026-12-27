(() => {
  const paths = new Set(["/kpi", "/headcount", "/opinion", "/management", "/confirm"]);

  function safePath(raw) {
    if (!raw) return null;
    const url = new URL(raw, location.origin);
    return url.origin === location.origin && paths.has(url.pathname) ? url.pathname + url.search : null;
  }

  async function read(path, headers) {
    const response = await fetch(path, {
      headers, credentials: "same-origin", cache: "no-store", signal: AbortSignal.timeout(15000),
    });
    if (new URL(response.url).pathname.startsWith("/login")) throw new Error("KPI_TAB");
    return response;
  }

  async function load(input) {
    const query = new URLSearchParams();
    for (const key of ["year", "month", "dept", "program"]) if (input[key] != null) query.set(key, input[key]);
    if (input.evaluation === true) query.set("evaluation", "1");
    const response = await read("/api/personal/month-close?" + query, { "x-bwyf-month-close": "1" });
    if (response.status === 404) throw new Error("DISABLED");
    if (response.status === 403) throw new Error("FORBIDDEN");
    if (response.status === 409) throw new Error("YEAR_CHANGED");
    if (!response.ok) throw new Error("UNAVAILABLE");
    const data = await response.json();
    if (data.version !== 1) throw new Error("LAYOUT");
    for (const item of data.items ?? (data.item ? [data.item] : [])) {
      item.href = safePath(item.href);
      if (!item.href) throw new Error("LAYOUT");
    }
    return data;
  }

  chrome.runtime.onMessage.addListener((message, sender, respond) => {
    if (sender.id !== chrome.runtime.id || message?.type !== "month-close-read") return false;
    if (message.month != null && (!Number.isInteger(message.month) || message.month < 1 || message.month > 12)) {
      respond({ code: "MONTH" });
      return false;
    }
    load(message).then((data) => respond({ data }), (error) => respond({ code: error.message }));
    return true;
  });
})();
