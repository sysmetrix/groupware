(() => {
  const confirmPath = "/confirm?tab=overview";
  const paths = new Set(["/kpi", "/headcount", "/opinion", "/management", "/confirm"]);
  const statusNames = new Map([
    ["미입력", "미입력"], ["입력만 (제출 전)", "입력"], ["입력", "입력"],
    ["확인 요청 (내가 처리)", "확인요청"], ["확인요청", "확인요청"],
    ["확인 완료", "확인완료"], ["확인완료", "확인완료"], ["반려 (담당자 재작업)", "반려"],
  ]);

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

  async function readPage(path) {
    const response = await read(path);
    if (!response.ok) throw new Error("UNAVAILABLE");
    const doc = new DOMParser().parseFromString(await response.text(), "text/html");
    const title = [...doc.querySelectorAll("h1")].find((heading) => heading.textContent.includes("실적 확인"));
    const year = Number(title?.parentElement?.textContent.match(/(20\d{2})년/)?.[1]);
    if (!year) throw new Error("LAYOUT");
    return { doc, year };
  }

  async function readVisible(input) {
    const parts = new Intl.DateTimeFormat("en", {
      timeZone: "Asia/Seoul", year: "numeric", month: "numeric",
    }).formatToParts();
    const nowMonth = Number(parts.find((part) => part.type === "month")?.value);
    const nowYear = Number(parts.find((part) => part.type === "year")?.value);
    const cumulativePath = confirmPath + "&scope=cumulative";
    if (input.dept) {
      const href = confirmPath + "&scope=work&dept=" + encodeURIComponent(input.dept);
      const { doc, year } = await readPage(href);
      if (input.year !== year) throw new Error("YEAR_CHANGED");
      const table = [...doc.querySelectorAll("table")].find((node) =>
        node.tHead?.textContent.includes("사업") && node.tHead.textContent.includes("확인 대기"));
      if (!table) throw new Error("LAYOUT");
      const index = [...table.tHead.rows[0].cells].findIndex((cell) => cell.textContent.trim() === String(input.month));
      if (index < 1) throw new Error("MONTH");
      const items = [...table.tBodies[0].rows].flatMap((row) => {
        const cell = row.cells[index];
        const link = cell?.querySelector("a[aria-label]");
        if (!link && cell?.querySelector("[title$='계획서상 운영기간 밖']")) return [];
        const description = link?.getAttribute("aria-label")?.split(" · ")[1];
        const label = description?.replace(/ \(해당월 아님\)| (?:처리하기|입력칸 열기)$/g, "");
        const status = statusNames.get(label);
        const target = safePath(link?.getAttribute("href"));
        const name = row.cells[0]?.querySelector("a")?.textContent.trim();
        if (!target || !status || !name) throw new Error("LAYOUT");
        return [{
          name, status, href: target, notApplicable: description.includes("해당월 아님"),
          indicator: row.cells[0].querySelector("p")?.textContent.split(" · ")[0]?.trim(),
        }];
      });
      return { year, month: input.month, asOf: new Date().toISOString(), items, href, partial: true };
    }

    const initial = await readPage(cumulativePath + (input.month ? "&period=m" + input.month : ""));
    if (input.year && input.year !== initial.year) throw new Error("YEAR_CHANGED");
    const maxMonth = initial.year < nowYear ? 12 : initial.year === nowYear ? nowMonth : 1;
    const month = input.month || (initial.year < nowYear ? 12 : Math.max(1, maxMonth - 1));
    if (month > maxMonth) throw new Error("MONTH");
    const href = cumulativePath + "&period=m" + month;
    const { doc, year } = input.month ? initial : await readPage(href);
    if (year !== initial.year) throw new Error("YEAR_CHANGED");
    const basis = doc.querySelector("[data-testid='submission-matrix-basis']");
    const table = [...doc.querySelectorAll("table")].find((node) => node.tHead?.textContent.includes("월별 흐름"));
    if (!table || !new RegExp("(?:^|\\D)" + month + "월").test(basis?.textContent ?? "")) throw new Error("LAYOUT");

    function metric(cell) {
      const text = cell.textContent.trim();
      if (/^[–-]$/.test(text)) return 0;
      if (/^\d[\d,]*$/.test(text)) return Number(text.replaceAll(",", ""));
      throw new Error("LAYOUT");
    }

    const departments = [...table.tBodies[0].rows].flatMap((row) => {
      const link = row.cells[0].querySelector("a");
      if (!link) return [];
      const target = safePath(link.getAttribute("href"));
      if (!target) throw new Error("LAYOUT");
      const code = new URL(target, location.origin).searchParams.get("dept");
      if (!code) throw new Error("LAYOUT");
      return [{
        code, name: link.textContent.trim(), href: target,
        overdueDuty: metric(row.cells[1]), late: metric(row.cells[2]), grace: metric(row.cells[3]),
        rate: row.cells[4].textContent.trim(),
      }];
    });
    if (!departments.length) throw new Error("LAYOUT");
    return { year, month, maxMonth, asOf: new Date().toISOString(), departments, href, visibleOnly: true };
  }

  async function load(input) {
    const query = new URLSearchParams();
    for (const key of ["year", "month", "dept", "program"]) if (input[key] != null) query.set(key, input[key]);
    const response = await read("/api/personal/month-close?" + query, { "x-bwyf-month-close": "1" });
    if (response.status === 404 && !input.dept) return readVisible(input);
    if (response.status === 404 && input.visibleOnly === true) return readVisible(input);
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
