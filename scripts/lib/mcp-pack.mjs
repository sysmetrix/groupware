// 밖에서 쓰는 프로그램을 한 파일로 묶는다: 중앙 표(src/live/tool-share.mjs) + MCP 서버(scripts/gw-mcp.mjs) + 명령줄(scripts/gw.mjs). 스킬 폴더에 복사해 저장소 없이도 돈다.
import {readFileSync} from 'node:fs';
import path from 'node:path';
function packTool(root, files) {
  const node = new Map(), read = p => readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n'), version = JSON.parse(read('package.json')).version, inside = new Set(['../src/live/tool-share.mjs', ...files.map(f => './' + path.basename(f))]);
  const strip = (p, last) => {
    const s = read(p).replace(/^#!.*\n/, '').replace(/^import \{([^}]+)\} from '([^']+)';\n/gm, (m, names, from) => {
      if (from.startsWith('node:')) node.set(from, new Set([...(node.get(from) || []), ...names.split(',').map(n => n.trim())]));
      else if (!inside.has(from)) throw new Error(`묶지 못했습니다: ${p} 가 묶음 밖의 파일을 부릅니다(${from})`);
      return '';
    }).replace(/^export /gm, '');
    if (/^import /m.test(s)) throw new Error(`묶지 못했습니다: ${p} 의 import 줄 모양이 바뀌었습니다`);
    return last ? s : s.replace(/^if \(process\.argv\[1\] && import\.meta\.url[\s\S]*$/m, ''); // 바로 실행하는 줄은 마지막 파일 것만 남긴다
  };
  const all = ['src/live/tool-share.mjs', ...files], body = all.map((p, i) => strip(p, i === all.length - 1));
  return ['#!/usr/bin/env node', `// 이 파일은 npm run skill:sync 가 만든 묶음입니다(GW 비서 v${version}). 고치지 말고 저장소의 원본을 고치세요.`, ...[...node].map(([from, names]) => `import {${[...names].join(', ')}} from '${from}';`), ...body].join('\n');
}
export const packMcp = root => packTool(root, ['scripts/gw-mcp.mjs']);
export const packCli = root => packTool(root, ['scripts/gw-mcp.mjs', 'scripts/gw.mjs']);
/** 스킬 폴더에 두는 파일. gw.cmd 는 Windows 명령 창에서 `gw 기능`으로 부르게 한다(CRLF). */
export const packFiles = root => ({'gw-mcp.mjs': packMcp(root), 'gw.mjs': packCli(root), 'gw.cmd': '@echo off\r\nnode "%~dp0gw.mjs" %*\r\n'});
