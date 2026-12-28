const maximumBody = 8 * 1024 * 1024;

async function inflate(bytes, length) {
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  const chunks = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > length) throw new Error("HWPX 본문 길이가 맞지 않습니다.");
      chunks.push(value);
    }
    if (size !== length) throw new Error("HWPX 본문 길이가 맞지 않습니다.");
    return new Blob(chunks).text();
  } finally {
    await reader.cancel().catch(() => {});
  }
}

export async function readHwpx(file) {
  if (!/\.hwpx$/i.test(file.name) || file.size > 80 * 1024 * 1024) {
    throw new Error("80MB 이하 한글 HWPX 결과보고 파일을 선택해 주세요.");
  }
  const read = async (offset, length) => {
    if (offset < 0 || offset + length > file.size) throw new Error("HWPX 파일 경계를 확인할 수 없습니다.");
    return new DataView(await file.slice(offset, offset + length).arrayBuffer());
  };
  const start = Math.max(0, file.size - 65557);
  const tail = await read(start, file.size - start);
  let at = tail.byteLength - 22;
  while (at >= 0 && (tail.getUint32(at, true) !== 0x06054b50 ||
    at + 22 + tail.getUint16(at + 20, true) !== tail.byteLength)) at--;
  if (at < 0) throw new Error("HWPX 파일 정보를 확인하지 못했습니다.");
  const directorySize = tail.getUint32(at + 12, true);
  if (directorySize > maximumBody || tail.getUint16(at + 4, true) || tail.getUint16(at + 6, true)) {
    throw new Error("지원하는 HWPX 압축 형식인지 확인해 주세요.");
  }
  const directory = await read(tail.getUint32(at + 16, true), directorySize);
  const entries = new Map();
  let bodySize = 0;
  for (let i = 0; i < directory.byteLength;) {
    if (i + 46 > directory.byteLength || directory.getUint32(i, true) !== 0x02014b50) {
      throw new Error("HWPX 목차를 확인하지 못했습니다.");
    }
    const size = directory.getUint16(i + 28, true);
    const next = i + 46 + size + directory.getUint16(i + 30, true) + directory.getUint16(i + 32, true);
    if (next > directory.byteLength) throw new Error("HWPX 목차 범위가 맞지 않습니다.");
    const name = new TextDecoder().decode(new Uint8Array(directory.buffer, i + 46, size));
    const section = /^Contents\/section(\d+)\.xml$/.exec(name);
    if (section) {
      const id = Number(section[1]);
      const length = directory.getUint32(i + 24, true);
      const packed = directory.getUint32(i + 20, true);
      const method = directory.getUint16(i + 10, true);
      bodySize += length;
      if (bodySize > maximumBody || packed > maximumBody || entries.has(id) || ![0, 8].includes(method) ||
        (directory.getUint16(i + 8, true) & 1)) throw new Error("HWPX 본문 형식을 확인할 수 없습니다.");
      entries.set(id, { length, packed, method, offset: directory.getUint32(i + 42, true) });
    }
    i = next;
  }
  if (!entries.size || entries.size > 40) throw new Error("HWPX 본문 구역을 확인할 수 없습니다.");
  const sections = [];
  for (const [id, part] of [...entries].sort(([a], [b]) => a - b)) {
    const header = await read(part.offset, 30);
    if (header.getUint32(0, true) !== 0x04034b50 || header.getUint16(8, true) !== part.method) {
      throw new Error("HWPX 본문 데이터를 확인하지 못했습니다.");
    }
    const offset = part.offset + 30 + header.getUint16(26, true) + header.getUint16(28, true);
    const view = await read(offset, part.packed);
    const xml = part.method === 8 ? await inflate(view.buffer, part.length) : new TextDecoder().decode(view);
    if (part.method === 0 && part.packed !== part.length || /<!DOCTYPE|<!ENTITY/i.test(xml)) {
      throw new Error("HWPX 본문 정보를 확인할 수 없습니다.");
    }
    const doc = new DOMParser().parseFromString(xml, "application/xml");
    if (doc.getElementsByTagName("parsererror").length) throw new Error("한글 본문을 확인하지 못했습니다.");
    const lines = [];
    function paragraphText(p) {
      return [...p.getElementsByTagNameNS("*", "t")].filter((t) => {
        let ancestor = t.parentElement;
        while (ancestor && ancestor !== p && ancestor.localName !== "parameters" && ancestor.localName !== "p") {
          ancestor = ancestor.parentElement;
        }
        return ancestor === p;
      }).map((t) => t.textContent).join("").trim();
    }
    for (const element of doc.getElementsByTagName("*")) {
      let parent = element.parentElement;
      while (parent && parent.localName !== "tc") parent = parent.parentElement;
      if (element.localName === "p" && !parent) {
        const text = paragraphText(element);
        if (text) lines.push(text);
      }
      if (element.localName === "tr") {
        const cells = [...element.children].filter((c) => c.localName === "tc").map((cell) =>
          [...cell.getElementsByTagNameNS("*", "p")].map(paragraphText).filter(Boolean).join(" "));
        if (cells.length === 2 && cells.every(Boolean)) lines.push(cells.join(": "));
      }
    }
    sections.push({ id, lines });
  }
  return sections;
}
