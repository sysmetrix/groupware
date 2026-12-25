// MCP 서버를 한 파일로 묶는다: 묶음 표(src/live/tool-share.mjs)와 서버(scripts/gw-mcp.mjs). 스킬 폴더에 복사해 저장소 없이도 돈다.
import {readFileSync} from 'node:fs';
import path from 'node:path';
export function packMcp(root) {
  const read = p => readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n'), line = "import {SHARE_BUNDLES, shareBundleOf} from '../src/live/tool-share.mjs';\n";
  const server = read('scripts/gw-mcp.mjs'), share = read('src/live/tool-share.mjs').replace(/^export /gm, ''), version = JSON.parse(read('package.json')).version;
  if (server.split(line).length !== 2 || /^import /m.test(share)) throw new Error('MCP 서버를 묶지 못했습니다: import 줄이 바뀌었습니다');
  return server.replace(line, () => `// 이 파일은 npm run skill:sync 가 만든 묶음입니다(GW 비서 v${version}). 고치지 말고 저장소의 원본을 고치세요.\n${share}\n`);
}
