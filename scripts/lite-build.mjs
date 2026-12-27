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

export const LITE_GUIDE = `GW 비서 설치 방법

그림이 있는 안내는 함께 든 안내서.html 을 두 번 눌러 여세요.

1. zip을 지워지지 않을 새 폴더에 풉니다(예: 문서\\gw-bisu).
2. 이미 GW 비서가 설치돼 있으면 chrome://extensions 에서 먼저 끕니다.
3. chrome://extensions (Edge는 edge://extensions)에서 개발자 모드를 켭니다.
4. [압축해제된 확장 프로그램을 로드합니다]를 눌러 1번 폴더를 고릅니다.
5. 그룹웨어에 로그인한 뒤 새로고침합니다.

주의
- 화면의 새 버전은 저절로 바뀝니다.
- 다른 설치 파일로 이 폴더를 덮어쓰지 마세요.
`;

/** 안내서(src/pages/guide.html)를 그림까지 담은 파일 하나로 만든다. 설치 zip에 넣어 인터넷 없이도 읽게 한다. */
export async function liteGuideHtml(pages) {
  let html = await readFile(path.join(pages, 'guide.html'), 'utf8');
  for (const name of new Set([...html.matchAll(/src="img\/([\w-]+\.jpg)"/g)].map(m => m[1]))) {
    html = html.split(`src="img/${name}"`).join(`src="data:image/jpeg;base64,${(await readFile(path.join(pages, 'img', name))).toString('base64')}"`);
  }
  return html;
}

export function litePolicy(text = DEFAULT_POLICY) {
  let out = text;
  for (const f of LITE_OFF) {
    if (new RegExp(`\\b${f}: false\\b`).test(out)) continue;
    const next = out.replace(new RegExp(`\\b${f}: true\\b`), `${f}: false`);
    // 기본 정책에 없는 기능은 features 첫머리에 적어 넣는다.
    out = next !== out ? next : out.replace('features: {', `features: {\n    ${f}: false,`);
  }
  return out.replace("message: '',", "message: '이 설치본에서는 제공하지 않는 기능입니다.',");
}

export function liteManifest(manifest) {
  const {optional_host_permissions: _optional, options_page: _options, ...rest} = manifest;
  return {...rest, name: 'GW 비서',
    description: '부천여성청소년재단 그룹웨어 위에서 내 처리할 일을 한 화면에 모아 보여 줍니다.',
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
  files.push({name: '안내서.html', data: await liteGuideHtml(path.join(root, 'src', 'pages'))});
  const zip = path.resolve(out || path.join(outDir, 'gw-bisu-extension-lite.zip'));
  await mkdir(path.dirname(zip), {recursive: true});
  await writeFile(zip, zipSync(files));
  console.log(`직원용 설치 파일 v${manifest.version}: ${zip}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
