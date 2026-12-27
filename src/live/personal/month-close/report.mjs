const metrics = [
  ["dutyCount", "대상"], ["unenteredCount", "미입력"], ["enteredOnlyCount", "입력만"],
  ["pendingCount", "확인대기"], ["rejectedCount", "반려"], ["approvedCount", "확인완료"],
];

function validCount(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

export function monthCloseReport(snapshot, previous = null) {
  if (!snapshot?.departments?.length || !snapshot.departments.every(row => metrics.every(([key]) => validCount(row[key])))) {
    return "";
  }
  const date = new Intl.DateTimeFormat("ko-KR", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Seoul",
  }).format(new Date(snapshot.asOf));
  const departments = snapshot.departments;
  const prior = snapshot.year === previous?.year && snapshot.month === previous?.month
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
