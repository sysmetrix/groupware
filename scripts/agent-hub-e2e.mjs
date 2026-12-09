// 독립 임시 프로필의 확장 옵션 화면 스모크 검사. 실제 서버 연결·권한 승인은 하지 않는다.
// 사용: node scripts/agent-hub-e2e.mjs [--headed] [--json]
// BROWSER_PATH로 브라우저를 지정할 수 있다. Chrome의 일부 배포판은 --load-extension을 차단한다.
import fs from 'node:fs/promises';
import {existsSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {findBrowser} from './e2e.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const extension = path.join(root, 'build', 'live', 'extension');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const timeout = (promise, ms, message) => {
  let timer;
  return Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(message)), ms); })]).finally(() => clearTimeout(timer));
};

function connect(url) {
  const socket = new WebSocket(url), pending = new Map(), listeners = [];
  let id = 0;
  socket.addEventListener('message', event => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const p = pending.get(msg.id); pending.delete(msg.id);
      msg.error ? p.reject(new Error(msg.error.message)) : p.resolve(msg.result);
    } else if (msg.method) for (const listener of listeners) listener(msg);
  });
  socket.addEventListener('close', () => { for (const p of pending.values()) p.reject(new Error('DevTools 연결이 닫혔습니다')); pending.clear(); });
  return {
    ready: new Promise((resolve, reject) => { socket.addEventListener('open', resolve, {once:true}); socket.addEventListener('error', () => reject(new Error('DevTools 연결 실패')), {once:true}); }),
    send(method, params = {}, sessionId) { return new Promise((resolve, reject) => { const n = ++id; pending.set(n, {resolve, reject}); try { socket.send(JSON.stringify({id:n, method, params, ...(sessionId ? {sessionId} : {})})); } catch (e) { pending.delete(n); reject(e); } }); },
    on(listener) { listeners.push(listener); },
    close() { socket.close(); },
  };
}

async function launch(exe, profile, headed) {
  const args = [`--user-data-dir=${profile}`, '--remote-debugging-port=0', `--disable-extensions-except=${extension}`, `--load-extension=${extension}`, '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--disable-sync', '--disable-gpu', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost', '--window-size=1200,900'];
  if (!headed) args.push('--headless=new');
  if (process.platform === 'linux') args.push('--no-sandbox');
  args.push('about:blank');
  const child = spawn(exe, args, {stdio:['ignore','ignore','pipe']});
  let stderr = '';
  try {
    const ws = await timeout(new Promise((resolve, reject) => {
      child.stderr.on('data', data => { stderr += data; const m = stderr.match(/DevTools listening on (ws:\/\/\S+)/); if (m) resolve(m[1]); });
      child.once('error', reject);
      child.once('exit', code => reject(new Error(`브라우저가 시작 중 종료됨 (${code}): ${stderr.slice(-800)}`)));
    }), 20000, '브라우저 DevTools가 20초 안에 준비되지 않았습니다');
    return {child, ws};
  } catch (e) { child.kill(); throw e; }
}

async function run() {
  // 일반 Chrome의 최신 배포판은 명령줄 확장 로드를 막을 수 있어 Windows에서는 Edge를 우선한다.
  const edge = process.platform === 'win32' && !process.env.BROWSER_PATH
    ? [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean).map(base => path.join(base, 'Microsoft', 'Edge', 'Application', 'msedge.exe')).find(existsSync)
    : '';
  const browser = edge || findBrowser();
  if (!browser) throw new Error('Chrome·Edge·Chromium 실행 파일을 찾지 못했습니다. BROWSER_PATH를 지정하세요.');
  const manifest = JSON.parse(await fs.readFile(path.join(extension, 'manifest.json'), 'utf8'));
  if (!manifest.options_page || !manifest.background?.service_worker) throw new Error('빌드 manifest에 options_page 또는 service_worker가 없습니다.');
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'gw-agent-hub-e2e-'));
  let child, c, cleanupError;
  try {
    const launched = await launch(browser, path.join(tmp, 'profile'), process.argv.includes('--headed'));
    child = launched.child; c = connect(launched.ws);
    await timeout(c.ready, 10000, 'DevTools 연결 시간 초과');
    let worker;
    const deadline = Date.now() + 15000;
    do {
      const targets = await c.send('Target.getTargets');
      for (const candidate of targets.targetInfos.filter(t => t.type === 'service_worker' && /^chrome-extension:\/\/[a-p]{32}\//.test(t.url) && t.url.endsWith('/' + manifest.background.service_worker))) {
        try {
          const attached = await c.send('Target.attachToTarget', {targetId:candidate.targetId, flatten:true});
          const info = await c.send('Runtime.evaluate', {expression:'JSON.stringify(chrome.runtime.getManifest())', returnByValue:true}, attached.sessionId);
          await c.send('Target.detachFromTarget', {sessionId:attached.sessionId});
          const actual = JSON.parse(info.result.value);
          if (actual.name === manifest.name && actual.version === manifest.version && actual.options_page === manifest.options_page) { worker = candidate; break; }
        } catch { /* 서비스 워커가 종료되었거나 다른 확장이다. */ }
      }
      if (!worker) await pause(250);
    } while (!worker && Date.now() < deadline);
    if (!worker) throw new Error('확장 service_worker 타깃을 찾지 못했습니다. 브라우저가 --load-extension을 지원하지 않거나 확장 로드에 실패했을 수 있습니다. Chromium 또는 Edge를 BROWSER_PATH로 지정해 보세요.');
    const id = new URL(worker.url).host;
    const url = `chrome-extension://${id}/${manifest.options_page}`;
    const {targetId} = await c.send('Target.createTarget', {url:'about:blank'});
    const {sessionId} = await c.send('Target.attachToTarget', {targetId, flatten:true});
    const errors = [];
    c.on(m => {
      if (m.sessionId !== sessionId) return;
      if (m.method === 'Runtime.exceptionThrown') errors.push(String(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
      if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push('console.error: ' + m.params.args.map(a => a.value ?? a.description ?? '').join(' '));
    });
    await c.send('Runtime.enable', {}, sessionId);
    await c.send('Page.enable', {}, sessionId);
    await c.send('Network.enable', {}, sessionId);
    await c.send('Network.setBlockedURLs', {urls:['http://*', 'https://*']}, sessionId);
    const loaded = new Promise(resolve => c.on(m => { if (m.sessionId === sessionId && m.method === 'Page.loadEventFired') resolve(); }));
    const nav = await c.send('Page.navigate', {url}, sessionId);
    if (nav.errorText) throw new Error('옵션 화면 탐색 실패: ' + nav.errorText);
    await timeout(loaded, 15000, '옵션 화면 로드 시간 초과');
    const expr = `(async () => {
      const checks = [];
      const add = (name, ok, detail = '') => checks.push({name, ok:!!ok, detail});
      const visible = e => !!e && !!(e.offsetWidth || e.offsetHeight || e.getClientRects().length);
      add('확장 options_page 실행', location.protocol === 'chrome-extension:' && typeof chrome?.runtime?.id === 'string', location.href);
      add('제목', /MCP|에이전트|연결/.test(document.title) && visible(document.querySelector('h1')), document.title);
      const input = document.querySelector('#endpoint');
      add('주소 입력', visible(input) && input.tagName === 'INPUT' && input.type === 'url', input?.outerHTML || '없음');
      const buttons = [...document.querySelectorAll('button, input[type=button], input[type=submit], [role=button]')];
      const revoke = buttons.find(e => /권한.{0,8}(해제|철회|삭제|제거)|(?:해제|철회|삭제|제거).{0,8}권한/.test((e.innerText || e.value || e.getAttribute('aria-label') || '').replace(/\\s+/g,' ')));
      add('권한 해제 컨트롤', visible(revoke), revoke?.outerHTML || '권한 해제 버튼을 찾지 못했습니다');
      const file = document.querySelector('#skill-file'), review = document.querySelector('#review-skill');
      add('스킬 파일 컨트롤', visible(file) && file.type === 'file' && visible(review), [file?.outerHTML, review?.outerHTML].filter(Boolean).join(' ') || '없음');
      const connect = document.querySelector('#connect'), status = document.querySelector('#status');
      if (input && connect && status) {
        input.value = 'http://localhost'; connect.click();
        add('잘못된 주소 차단 및 JS 초기화', /주소|HTTPS/.test(status.textContent) && !connect.disabled, status.textContent);
      } else add('잘못된 주소 차단 및 JS 초기화', false, '입력·연결 버튼 또는 상태가 없음');
      const skillStatus = document.querySelector('#skill-status');
      if (review && skillStatus) { review.click(); await Promise.resolve(); add('파일 미선택 안내', /선택/.test(skillStatus.textContent), skillStatus.textContent); }
      else add('파일 미선택 안내', false, '검토 버튼 또는 상태가 없음');
      return checks;
    })()`;
    const result = await timeout(c.send('Runtime.evaluate', {expression:expr, awaitPromise:true, returnByValue:true}, sessionId), 15000, '화면 검사 시간 초과');
    if (result.exceptionDetails) throw new Error('검사 실행 오류: ' + (result.exceptionDetails.exception?.description || result.exceptionDetails.text));
    await pause(300);
    const checks = result.result.value;
    checks.push({name:'페이지 JS 오류', ok:errors.length === 0, detail:errors.join('\n') || '없음'});
    return {ok:checks.every(x => x.ok), browser:path.basename(browser), extensionId:id, optionsPage:manifest.options_page, checks};
  } finally {
    if (c) { try { await timeout(c.send('Browser.close'), 2000, '종료 시간 초과'); } catch {} c.close(); }
    if (child && child.exitCode === null && child.signalCode === null) {
      await Promise.race([new Promise(resolve => child.once('exit', resolve)), pause(3000)]);
      if (child.exitCode === null && child.signalCode === null) { child.kill(); await Promise.race([new Promise(resolve => child.once('exit', resolve)), pause(3000)]); }
    }
    for (let i = 0; i < 8; i++) { try { await fs.rm(tmp, {recursive:true, force:true}); cleanupError = null; break; } catch (e) { cleanupError = e; await pause(400); } }
    if (cleanupError) throw new Error(`임시 폴더 정리 실패: ${tmp}: ${cleanupError.message}`);
  }
}

try {
  const report = await run();
  if (process.argv.includes('--json')) console.log(JSON.stringify(report, null, 2));
  else {
    console.log(`브라우저: ${report.browser} · 확장 ID: ${report.extensionId} · 옵션: ${report.optionsPage}`);
    for (const check of report.checks) console.log(`${check.ok ? '통과' : '실패'} ${check.name}: ${check.detail}`);
    console.log(report.ok ? '옵션 화면 검사 통과' : '옵션 화면 검사 실패');
  }
  process.exitCode = report.ok ? 0 : 1;
} catch (e) { console.error('검사 실패: ' + (e?.stack || e)); process.exitCode = 1; }
