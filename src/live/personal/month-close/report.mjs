const metrics = [
  ["dutyCount", "대상"], ["unenteredCount", "미입력"], ["enteredOnlyCount", "입력만"],
  ["pendingCount", "확인대기"], ["rejectedCount", "반려"], ["approvedCount", "확인완료"],
];
export const closeStatuses = ["반려", "확인요청", "미입력", "입력", "확인완료"];

export function departmentQueue(items, status = "", search = "") {
  const query = search.normalize("NFKC").trim().toLowerCase();
  const rank = (item) => {
    const at = closeStatuses.indexOf(item.status);
    return at < 0 ? closeStatuses.length : at;
  };
  return items.filter((item) => (!status || item.status === status) &&
    (!query || (item.name + " " + item.indicator).normalize("NFKC").toLowerCase().includes(query)))
    .sort((a, b) => rank(a) - rank(b));
}

export function followupDraft(data, department, items, kpiOrigin) {
  if (!items.length) return "";
  return [
    data.year + "년 " + data.month + "월 KPI 처리 확인 요청 · " + department,
    data.deadline ? "제출 마감 " + data.deadline : "",
    ...items.flatMap((item) => {
      const href = new URL(item.href, kpiOrigin);
      if (href.origin !== kpiOrigin) return [];
      const next = { "반려": "KPI에서 반려 내용을 확인해 주세요.", "확인요청": "부서 확인을 진행해 주세요.",
        "미입력": "실적과 증빙을 확인해 입력해 주세요.", "입력": "실적과 증빙을 확인한 뒤 확인을 요청해 주세요." }[item.status];
      return next ? ["- " + item.name + " · " + item.indicator + " · " + next, "  " + href.href] : [];
    }),
  ].filter(Boolean).join("\n");
}

export function compareReadback(before, current) {
  const fields = [
    ["value", "실적값"], ["unit", "단위"], ["status", "처리 상태"], ["notApplicable", "해당월 여부"],
    ["evidenceNumber", "결과 증빙"], ["planNumber", "사업 계획"], ["numerator", "분자"], ["denominator", "분모"],
    ["updatedAt", "KPI 수정 시각"], ["rejectReason", "반려 사유"],
  ];
  return fields.flatMap(([key, label]) => before?.[key] !== current?.[key]
    ? [{ label, before: before?.[key], after: current?.[key] }] : []);
}

function validCount(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

export function monthCloseReport(snapshot, previous = null) {
  if (snapshot?.complete === false || !snapshot?.departments?.length || !snapshot.departments.every(row => metrics.every(([key]) => validCount(row[key])))) {
    return "";
  }
  const date = new Intl.DateTimeFormat("ko-KR", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Seoul",
  }).format(new Date(snapshot.asOf));
  const departments = snapshot.departments;
  const comparable = typeof snapshot.membershipKey === "string" && snapshot.membershipKey === previous?.membershipKey
    && previous?.complete !== false
    && previous?.departments?.length === departments.length
    && departments.every(row => previous.departments.some(other => other.code === row.code && other.dutyCount === row.dutyCount));
  const prior = comparable && snapshot.year === previous?.year && snapshot.month === previous?.month
    ? new Map(previous.departments.map(row => [row.code, row])) : new Map();
  const summarize = (row) => metrics.map(([key, title]) => title + " " + row[key] + "칸").join(" · ");
  const total = Object.fromEntries(metrics.map(([key]) => [key, departments.reduce((sum, row) => sum + row[key], 0)]));
  const section = departments.map((row) => {
    const before = prior.get(row.code);
    const changes = before ? metrics.flatMap(([key, title]) => {
      if (!validCount(before[key]) || row[key] === before[key]) return [];
      const change = row[key] - before[key];
      return [title + " " + (change > 0 ? "+" : "") + change + "칸"];
    }) : [];
    return row.name + " · " + summarize(row) + (changes.length ? " · 이전 조회 대비 " + changes.join(", ") : "");
  });
  return [
    snapshot.year + "년 " + snapshot.month + "월 KPI 월마감 초안",
    "KPI 조회 " + date + " KST · " + departments.length + "개 부서",
    snapshot.deadline ? "제출 마감 " + snapshot.deadline : "",
    "전체 · " + summarize(total),
    ...section,
  ].filter(Boolean).join("\n");
}
