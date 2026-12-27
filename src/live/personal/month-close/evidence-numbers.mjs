export function evidenceNumbers(value, defaultYear, kpiYear = defaultYear) {
  const input = typeof value === "string" ? value.normalize("NFKC").trim() : "";
  const chunks = input ? input.split(/\s*[,;，；\n]\s*/) : [];
  if (!chunks.length || chunks.length > 4) return [];
  let prefix = "";
  const result = new Map();
  for (const chunk of chunks) {
    const match = /^([\p{L}\p{N}(). _-]+-)?(\d{1,10})(?:\s*\((20\d{2})[.\/-]\s*(\d{1,2})[.\/-]\s*(\d{1,2})\.?\s*\))?$/u.exec(chunk);
    if (!match) return [];
    const [, explicit, serial, y, m, d] = match;
    if (explicit) prefix = explicit;
    if (!prefix) return [];
    const year = y ? Number(y) : defaultYear;
    const date = y ? new Date(Date.UTC(year, Number(m) - 1, Number(d))) : null;
    if (date && (date.getUTCMonth() !== Number(m) - 1 || date.getUTCDate() !== Number(d) || Math.abs(year - kpiYear) > 1)) return [];
    const number = prefix + serial;
    if (result.has(number) && result.get(number).year !== year) return [];
    result.set(number, { number, year });
  }
  return [...result.values()];
}
