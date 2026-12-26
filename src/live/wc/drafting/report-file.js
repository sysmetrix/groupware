// GW 비서 · 완성한 결과보고서(HWPX) 읽기 (v1.236). 파일은 이 화면에서만 읽고, 저장하거나 밖으로 보내지 않는다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  // HWPX는 ZIP이다. 사진이 많은 보고서(수십 MB)도 끝의 목차와 본문 구역만 잘라 읽는다.
  async function reportFileLines(file) {
    const fail = m => { throw new Error(m); };
    if (!/\.hwpx$/i.test(file.name || '')) fail(/\.hwp$/i.test(file.name || '') ? 'HWP 파일은 읽을 수 없습니다. 한글에서 HWPX로 저장해 넣어 주세요.' : '한글(HWPX) 파일만 읽을 수 있습니다.');
    const part = async (a, b) => new DataView(await file.slice(a, b).arrayBuffer()), size = file.size, tail = await part(Math.max(0, size - 65557), size);
    let e = tail.byteLength - 22; while (e >= 0 && tail.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) fail('파일이 손상됐거나 HWPX 형식이 아닙니다.');
    const cd = await part(tail.getUint32(e + 16, true), tail.getUint32(e + 16, true) + tail.getUint32(e + 12, true)), secs = [];
    for (let p = 0; p + 46 <= cd.byteLength && cd.getUint32(p, true) === 0x02014b50;) {
      const nl = cd.getUint16(p + 28, true), name = new TextDecoder().decode(new Uint8Array(cd.buffer, p + 46, nl)), s = name.match(/^Contents\/section(\d+)\.xml$/i);
      if (s) secs.push({n: +s[1], method: cd.getUint16(p + 10, true), packed: cd.getUint32(p + 20, true), size: cd.getUint32(p + 24, true), at: cd.getUint32(p + 42, true)});
      p += 46 + nl + cd.getUint16(p + 30, true) + cd.getUint16(p + 32, true);
    }
    if (!secs.length) fail('파일에서 본문을 찾지 못했습니다.');
    if (secs.reduce((a, s) => a + s.size, 0) > 60 * 1048576) fail('본문이 너무 커서 읽지 않았습니다.');
    const lines = [];
    for (const s of secs.sort((a, b) => a.n - b.n)) {
      const h = await part(s.at, s.at + 30), from = s.at + 30 + h.getUint16(26, true) + h.getUint16(28, true); let body = file.slice(from, from + s.packed);
      if (s.method === 8) body = new Response(body.stream().pipeThrough(new DecompressionStream('deflate-raw'))); else if (s.method) fail('압축 방식을 읽을 수 없는 파일입니다.');
      const xml = await body.text(); if (!/^\uFEFF?\s*</.test(xml)) fail('암호가 걸린 문서는 읽을 수 없습니다.');
      lines.push(...R.hwpxLines(xml));
    }
    return lines;
  }
