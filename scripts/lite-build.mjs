// AI를 끈 배포판(설치 zip)을 만든다: npm run live:lite [-- 출력.zip]
// 정책(policy.js)으로 AI 도우미·구글 일정·외부 연결을 끄고, manifest에서 그 접속 권한과 연결 설정 화면을 뺀다.
// 자동 갱신은 화면 묶음만 바꾸고 policy.js와 manifest는 그대로 두므로 이 설정은 유지된다.
// 설치 폴더를 전체판 zip으로 덮어쓰면 manifest가 되돌아가고, 기존 전체판 폴더의 policy.js를 남기면 AI가 켜진 채다. 새 폴더에 설치한다.
import {mkdir, readdir, readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {build, DEFAULT_POLICY} from './live-build.mjs';
import {zipSync} from './lib/zip.mjs';

export const LITE_OFF = ['aiAssistant', 'googleCalendar', 'externalConn'];
const BLOCKED_HOSTS = /generativelanguage\.googleapis\.com|api\.openai\.com|api\.anthropic\.com|calendar\.google\.com/;

export const LITE_GUIDE = `GW 비서 (AI 끔) 설치 방법

꺼 둔 것: AI 도우미, 구글 일정, 외부 연결(API·MCP). 해당 접속 권한도 뺐습니다.

1. zip을 지워지지 않을 새 폴더에 풉니다(예: 문서\\gw-bisu-lite).
2. 전체판 GW 비서가 설치돼 있으면 chrome://extensions 에서 먼저 끕니다.
3. chrome://extensions (Edge는 edge://extensions)에서 개발자 모드를 켭니다.
4. [압축해제된 확장 프로그램을 로드합니다]를 눌러 1번 폴더를 고릅니다.
5. 그룹웨어에 로그인한 뒤 새로고침합니다.

주의
- 화면의 새 버전은 저절로 바뀌고, 꺼 둔 설정은 유지됩니다.
- 전체판 설치 파일로 이 폴더를 덮어쓰지 마세요. 꺼 둔 기능과 권한이 되살아납니다.
`;

export function litePolicy(text = DEFAULT_POLICY) {
  let out = text;
  for (const f of LITE_OFF) {
    if (new RegExp(`\\b${f}: false\\b`).test(out)) continue;
    const next = out.replace(new RegExp(`\\b${f}: true\\b`), `${f}: false`);
    // 기본 정책에 없는 기능은 features 첫머리에 적어 넣는다.
    out = next !== out ? next : out.replace('features: {', `features: {\n    ${f}: false,`);
  }
  return out.replace("message: '',", "message: 'AI·구글 일정·외부 연결을 끈 배포판입니다.',");
}

export function liteManifest(manifest) {
  const {optional_host_permissions: _optional, options_page: _options, ...rest} = manifest;
  return {...rest, name: 'GW 비서 (AI 끔)',
    description: '부천여성청소년재단 그룹웨어 위에서 내 처리할 일을 한 화면에 모아 보여 줍니다(AI·구글 일정·외부 연결 없음).',
    host_permissions: rest.host_permissions.filter(h => !BLOCKED_HOSTS.test(h))};
}

async function main([out]) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), outDir = path.join(root, 'build', 'live-lite');
  await build({outDir});
  const ext = path.join(outDir, 'extension'), manifest = liteManifest(JSON.parse(await readFile(path.join(ext, 'manifest.json'), 'utf8')));
  await writeFile(path.join(ext, 'manifest.json'), JSON.stringify(manifest, null, 2));
  await writeFile(path.join(ext, 'policy.js'), litePolicy());
  const files = [];
  for (const name of (await readdir(ext)).filter(n => !['agent-hub.html', 'agent-hub.js', 'skill-review.mjs'].includes(n)).sort()) files.push({name, data: await readFile(path.join(ext, name))});
  files.push({name: '설치방법.txt', data: '\uFEFF' + LITE_GUIDE.replace(/\n/g, '\r\n')});
  const zip = path.resolve(out || path.join(outDir, 'gw-bisu-extension-lite.zip'));
  await mkdir(path.dirname(zip), {recursive: true});
  await writeFile(zip, zipSync(files));
  console.log(`AI 끈 배포판 v${manifest.version}: ${zip}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
