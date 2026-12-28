const field = /^(?:실제\s*)?(총\s*)?(실인원|연인원|참여인원|참가인원|참석인원|인원|교육인원|이수인원|이수연인원|수료인원|운영횟수|실시횟수|운영회차|집행금액|집행액)\s*[:：]\s*(0|[1-9]\d{0,8}|[1-9]\d{0,2}(?:,\d{3}){1,2})\s*(명|회|원)$/;
const units = {
  실인원: "명", 연인원: "명", 참여인원: "명", 참가인원: "명", 참석인원: "명", 인원: "명", 교육인원: "명", 이수인원: "명", 이수연인원: "명", 수료인원: "명",
  운영횟수: "회", 실시횟수: "회", 운영회차: "회", 집행금액: "원", 집행액: "원",
};
const period = /^(?:실적\s*(?:귀속월|대상월|기준월|기간)|보고\s*대상월)\s*[:：]\s*(20\d{2})\s*(?:년|[-./])\s*(0?[1-9]|1[0-2])\s*월?$/;

const activity = /^(?:(?:사업|행사|진행|운영|추진|교육)\s*)?(?:일시|일자|기간)\s*[:：]\s*(.+)$/;
const dayPattern = /^(20\d{2})\s*(?:년|[-./])\s*(0?[1-9]|1[0-2])\s*(?:월|[-./])\s*(0?[1-9]|[12]\d|3[01])\s*(?:일|\.)?$/;
const shortDay = /^(0?[1-9]|1[0-2])\s*(?:월|[-./])\s*(0?[1-9]|[12]\d|3[01])\s*(?:일|\.)?$/;

function day(value, prior, abbreviatedEnd) {
  const input = value.trim();
  const fullMatch = input.match(dayPattern);
  const shortMatch = prior && input.match(shortDay);
  const endDay = prior && abbreviatedEnd && input.match(/^(0?[1-9]|[12]\d|3[01])\s*(?:일|\.)$/);
  if (!fullMatch && !shortMatch && !endDay) return null;
  const [year, month, date] = fullMatch ? fullMatch.slice(1).map(Number) :
    shortMatch ? [prior.year, ...shortMatch.slice(1).map(Number)] : [prior.year, prior.month, Number(endDay[1])];
  const full = new Date(Date.UTC(year, month - 1, date));
  return full.getUTCMonth() === month - 1 ? { year, month, at: full.getTime() } : null;
}

function withinActivity(value, year, month) {
  const withoutTime = value.replace(/\([월화수목금토일](?:요일)?\)/g, "")
    .replace(/\s+\d{1,2}:\d{2}(?:\s*[~～∼-]\s*\d{1,2}:\d{2})?\s*$/, "");
  const parts = withoutTime.split(/[~～∼,]/);
  if (parts.length > 12) return false;
  let previous = null;
  for (const part of parts) {
    const current = day(part, previous, parts.length === 2 && /[~～∼]/.test(withoutTime) && !withoutTime.includes(","));
    if (current?.year !== year || current.month !== month || (previous && current.at < previous.at)) return false;
    previous = current;
  }
  return !!previous;
}

export function extractResultNumbers(document, { year, month }) {
  if (!document?.approved) return { code: "APPROVAL" };
  const title = String(document.title ?? "").replace(/\s+/g, "");
  const educationStatus = /교육.*(?:이수|수료)현황보고$/.test(title);
  if (!educationStatus && !/(?:운영결과|추진결과|실적보고|결과보고|정산보고|정산결과)/.test(title)) {
    return { code: /계획(?:서|안)?$/.test(title) ? "PLAN" : "FORM" };
  }
  if (/(?:합동|통합|계획안|취소|예정|초안|\(안\)|\(초안\))/.test(title)) return { code: "FORM" };
  if (document.fields?.length > 60) return { code: "PARTIAL" };
  const lines = (document.fields ?? []).map((line) => ({
    page: typeof line === "object" && line?.page ? line.page : null,
    section: typeof line === "object" ? line.section : undefined,
    file: typeof line === "object" ? line.file : undefined,
    body: typeof line === "object" && line.body,
    scope: typeof line === "object" ? line.scope : "",
    text: String(typeof line === "object" ? line?.text : line)
      .normalize("NFKC").replace(/^[-○·•]\s*/, "").trim(),
  }));
  const periods = lines.flatMap(({ text, scope }) => {
    const match = scope !== "exclude" && text.match(period);
    return match ? [match] : [];
  });
  const activities = lines.flatMap(({ text, page, scope }) => {
    const value = scope !== "exclude" && text.match(activity)?.[1];
    return value ? [{ page, value }] : [];
  });
  const sameMonth = periods.length
    ? periods.every((match) => Number(match[1]) === year && Number(match[2]) === month)
    : activities.length && activities.every(({ value }) => withinActivity(value, year, month));
  const educationPeriodConflict = educationStatus && activities.some(({ page, value }) => !page && !withinActivity(value, year, month));
  if (!sameMonth || educationPeriodConflict) {
    const otherMonths = new Set(periods.filter(match => Number(match[1]) === year).map(match => Number(match[2])));
    if (!periods.length || educationPeriodConflict && sameMonth) {
      for (let candidate = 1; candidate <= 12; candidate++) {
        if (activities.some(({ value }) => withinActivity(value, year, candidate))) otherMonths.add(candidate);
      }
    }
    otherMonths.delete(month);
    return otherMonths.size ? { code: "PERIOD", otherMonths: [...otherMonths].sort((a, b) => a - b) } : { code: "PERIOD" };
  }
  const validActivityPages = new Set(activities.map(({ page }) => page));
  for (const { page, value } of activities) {
    if (!withinActivity(value, year, month)) validActivityPages.delete(page);
  }

  const byLabel = new Map();
  for (const { text: line, page, section, scope, file, body } of lines) {
    if (scope === "exclude" || (page && activities.some((entry) => entry.page === page) && !validActivityPages.has(page)) ||
      (scope !== "month" && !/^실제\s*/.test(line) &&
      !(scope === "report" && page && validActivityPages.has(page)) &&
      !(document.bodyState === "COMPLETE" && !page && /^(?:이수인원|이수연인원|수료인원)\s*:/.test(line) && validActivityPages.has(null)))) continue;
    const match = line.replace(/\s/g, "").match(field);
    if (!match) continue;
    const [, , kind, raw, unit] = match;
    if (units[kind] !== unit) continue;
    const value = Number(raw.replaceAll(",", ""));
    const record = { label: kind, unit, value, source: (section != null ? "선택한 HWPX 구역 " + section + " · "
      : page ? (body ? "GW 본문 " : file ? "붙임 " + file + " · " : "붙임 ") + page + "쪽 · " : "GW 본문 · ") + line };
    const group = byLabel.get(kind) ?? new Map();
    group.set(value, record);
    byLabel.set(kind, group);
  }
  const metrics = [];
  const conflicts = [];
  for (const [label, values] of byLabel) {
    if (values.size > 1) conflicts.push(label);
    else metrics.push(...values.values());
  }
  return { code: metrics.length ? "OK" : conflicts.length ? "CONFLICT" : "FIELDS", metrics, conflicts };
}

export function combineResultNumbers(results) {
  if (results.some(result => result.code === "PARTIAL")) return { code: "PARTIAL" };
  const values = new Map();
  const conflicts = new Set(results.flatMap(result => result.conflicts ?? []));
  for (const result of results) {
    for (const metric of result.metrics ?? []) {
      const prior = values.get(metric.label);
      if (prior && prior.value !== metric.value) conflicts.add(metric.label);
      else if (!prior) values.set(metric.label, metric);
    }
  }
  const metrics = [...values.values()].filter(metric => !conflicts.has(metric.label));
  if (!metrics.length && !conflicts.size) {
    const result = ["APPROVAL", "PLAN", "FORM", "FIELDS", "PERIOD"].map(code => results.find(r => r.code === code)).find(Boolean) ?? { code: "FIELDS" };
    const otherMonths = [...new Set(results.flatMap(entry => entry.otherMonths ?? []))].sort((a, b) => a - b);
    return ["PERIOD", "FIELDS"].includes(result.code) && otherMonths.length ? { ...result, otherMonths } : result;
  }
  return { code: metrics.length ? "OK" : "CONFLICT", metrics, conflicts: [...conflicts] };
}

export function hwpxResultFields(sections) {
  return sections.flatMap(({ id, lines }) => {
    let scope = "";
    return lines.flatMap((line) => {
      const normalized = line.replace(/\s/g, "");
      if (/^(?:월간실적|당월실적|해당월실적|월별실적)$/.test(normalized)) { scope = "month"; return []; }
      if (/누계|연간|목표|계획|예정|합동|통합/.test(line)) { scope = "exclude"; return []; }
      if (![field, period, activity].some((pattern) => pattern.test(line) || pattern === field && pattern.test(normalized))) return [];
      return [{ text: line, section: id, scope }];
    });
  }).slice(0, 61);
}
