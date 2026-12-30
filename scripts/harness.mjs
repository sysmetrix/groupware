// 품질 하네스: 한 번의 명령으로 구문, 코드 그래프, 단위 테스트, 빌드, 예산, 안전 규칙, 비밀 점검을 돌리고 보고서를 남긴다.
//   node scripts/harness.mjs            전체
//   node scripts/harness.mjs --fast     구문 + 그래프 + 핵심 테스트 (저장할 때마다 돌려도 되는 속도)
//   node scripts/harness.mjs --json     기계가 읽는 결과만 출력(에이전트 루프용)
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {graphReport} from './graph.mjs';
import {loadWc, actHandlers} from './lib/wc-analyze.mjs';
import {unescapedAst, urlAttributeHoles} from './lib/wc-escape.mjs';
import {analyzeGuards} from './lib/guards.mjs';
import {assemble as assembleBundle, readSources as readBundleSources} from './live-build.mjs';
import {areasReport} from './areas.mjs';
import {checkLiveSyntax, MAX_SHIPPED_BUNDLE_BYTES, EXTRA_MODULES} from './live-build.mjs';
import {testEnv, verdict} from './lib/test-results.mjs';
import {wcPartFiles} from './lib/wc-parts.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = new Set(process.argv.slice(2));
const FAST = args.has('--fast'), AS_JSON = args.has('--json');
// v0.65.0: 대화 조회 도구와 자동화, 비서 중심 홈을 더해 약 1030KB. 여유를 조금 둔 상한이며 설치 북마클릿 1900KB 상한은 별도 유지한다.
const BUDGET = {bundleBytes: MAX_SHIPPED_BUNDLE_BYTES, wcFileLines: 600, minFontPx: 12};
const node = process.execPath;
const sh = (cmd, a, opt = {}) => spawnSync(cmd, a, {cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...opt});

const results = [];
async function stage(name, fn) {
  const t0 = Date.now();
  let r;
  try { r = await fn(); } catch (e) { r = {ok: false, fails: [`예외: ${e.message}`]}; }
  results.push({name, ms: Date.now() - t0, ok: r.ok !== false && !(r.fails && r.fails.length), fails: r.fails || [], warns: r.warns || [], info: r.info || ''});
}

// Standalone files. The src/live/wc fragments are bodies of boot(), so checkLiveSyntax parses them in that shape
// and also parses the assembled bundle.
const liveFiles = async () => {
  return [path.join(root, 'src', 'live', 'collector.browser.js'), path.join(root, 'src', 'live', 'workcenter.browser.js'), path.join(root, 'src', 'live', 'briefing.mjs'), ...EXTRA_MODULES.map(f => path.join(root, 'src', 'live', f)),
    path.join(root, 'scripts', 'live-build.mjs'), path.join(root, 'scripts', 'harness.mjs'), path.join(root, 'scripts', 'graph.mjs'),
    path.join(root, 'scripts', 'check.mjs'), path.join(root, 'scripts', 'lib', 'test-results.mjs')];
};

await stage('구문 검사', async () => {
  const fails = [];
  const files = await liveFiles();
  for (const f of files) { const r = sh(node, ['--check', f]); if (r.status) fails.push(`${path.relative(root, f)}: ${(r.stderr || '').split('\n').find(l => /Error/.test(l)) || '구문 오류'}`); }
  const live = await checkLiveSyntax(root);
  for (const e of live.errors) fails.push(`${e.file}${e.line ? ':' + e.line : ''}: ${e.message}`);
  return {fails, info: `${files.length}개 파일, 조각 ${live.fragments}개, 조립 번들 (${live.bundleKB}KB)`};
});

await stage('코드 그래프', async () => {
  const g = await graphReport();
  const fails = [
    ...g.badR.map(x => `R.${x.name} 는 briefing.mjs에 없음 (${x.file}:${x.line})`),
    ...g.badGW.map(x => `GW.${x.name} 는 수집기가 내보내지 않음 (${x.file}:${x.line})`),
    ...g.undef.map(x => `미정의 호출 ${x.name}() (${x.file}:${x.line})`),
    ...g.actsNoHandler.map(a => `data-act="${a}" 처리기 없음`),
  ];
  const warns = [...g.handlersNoTrigger.map(a => `화면에서 쓰이지 않는 처리기: ${a}`), ...g.dead.map(d => `죽은 코드 의심: ${d.name}() (${d.file})`)];
  return {fails, warns, info: `모듈 ${g.files.length}, 이벤트 ${g.acts.length}, 처리기 ${g.cases.length}`};
});

await stage('영역 경계', async () => {
  // 다른 영역은 src/live/wc/areas.json 의 exports 만 쓴다(R1 4단계). 표: docs/engineering/wc-areas.md
  // R1 4c: S 키의 주인(src/live/wc/state.json), localStorage 는 core/storage.js 의 LS 로만.
  const {report, check, stateConfig} = await areasReport();
  const cross = report.guards.filter(g => g.kind === 'cross-area').length;
  return {fails: check.fails, warns: check.warns, info: `영역 ${new Set(report.uses.map(u => u.to)).size}, 다른 영역 이름 ${report.uses.length}종, 영역 넘는 가드 ${cross}, S 키 ${Object.keys(stateConfig.keys || {}).length}개`};
});

await stage('이벤트 데이터 계약', async () => {
  // 처리기가 el.dataset.X 를 읽으면, 그 data-act 를 만드는 모든 템플릿 태그에 data-X 가 있어야 한다(없으면 클릭 시 undefined).
  // core/events.js 의 case 본문과 HOME_ACTS 등록 처리기를 모두 본다(R1 4b).
  const {parts} = await loadWc(root);
  const all = parts.map(p => p.raw).join('\n');
  const fails = [], warns = [];
  let checked = 0;
  for (const h of actHandlers(parts)) {
    if (h.kind === 'dispatch' || !h.el) continue;
    const need = [...new Set([...h.body.matchAll(new RegExp(`\\b${h.el}\\.dataset\\.(\\w+)`, 'g'))].map(x => x[1]))];
    const optional = k => new RegExp('!\\s*' + h.el + '\\.dataset\\.' + k + '\\b|' + h.el + '\\.dataset\\.' + k + '\\s*(?:\\|\\||\\?\\?|[!=]==)|' + h.el + '\\s*&&|' + h.el + '\\?\\.').test(h.body);
    if (!need.length) continue;
    checked++;
    for (const act of h.acts) {
      const tags = [...all.matchAll(new RegExp('<[^<>]*data-act="' + act + '"[^<>]*>', 'g'))].map(x => x[0]);
      if (!tags.length) continue;
      for (const k of need.filter(k => !optional(k))) {
        const missing = tags.filter(tg => !new RegExp('data-' + k.replace(/[A-Z]/g, c => '-' + c.toLowerCase()) + '=').test(tg));
        if (missing.length === tags.length) fails.push('data-act="' + act + '" 처리기(' + h.file + ')는 dataset.' + k + ' 를 읽는데 템플릿에 data-' + k + ' 가 없음');
        else if (missing.length) warns.push('data-act="' + act + '" 일부 템플릿(' + missing.length + '곳)에 data-' + k + ' 없음');
      }
    }
  }
  return {fails, warns, info: `처리기 데이터 요구 검사 (dataset 을 읽는 처리기 ${checked}개)`};
});
await stage('단위 테스트', async () => {
  const files = FAST ? ['test/live.test.mjs', 'test/harness.test.mjs', 'test/chat-eval.test.mjs', 'test/contract.test.mjs', 'test/usage.test.mjs'] : (await fs.readdir(path.join(root, 'test'))).filter(n => n.endsWith('.test.mjs')).map(n => 'test/' + n);
  // Structured results (one JSON line per test), and a child environment without host interpreter overrides
  // (PYTHONHOME from the launching app breaks the project's own Python); only the test processes get it.
  // v1.71: 테스트 하나가 10분을 넘기면 실패로 끝낸다(응답 없는 약속을 기다리는 시험이 하네스 전체를 멈추지 않게).
  const r = sh(node, ['--test', '--test-timeout=600000', `--test-concurrency=${Math.max(2, Math.min(os.cpus().length - 1, Math.floor(os.freemem() / 2 ** 30)))}`, /* 여유 메모리 1GB에 하나: 모자라면 시험 파일이 통째로 죽는다 */ '--test-reporter=./scripts/lib/test-results.mjs', '--test-reporter-destination=stdout', ...files], {env: Object.fromEntries(Object.entries(testEnv()).filter(([k]) => k !== 'NODE_TEST_CONTEXT'))});
  let known = [];
  try { known = JSON.parse(await fs.readFile(path.join(root, 'scripts', 'harness-known.json'), 'utf8')).tests || []; } catch (e) { if (e.code !== 'ENOENT') return {fails: [`harness-known.json 을 읽지 못함: ${e.message}`]}; }
  const v = verdict(r, known);
  return {fails: v.fails, warns: v.warns, info: `통과 ${v.passed} / 실패 ${v.failed}` + (v.quarantined ? ` (격리 ${v.quarantined})` : '')};
});

if (!FAST) {
  for (const [name, args] of [['핵심 여정', []], ['KPI 마감 여정', ['--script', 'scripts/journey-kpi.browser.js', '--query', '?at=10:00&kpi=1']]]) await stage(name, async () => {
    // 둘러보기를 실제 브라우저(설치된 Chrome·Edge)에 띄워 다섯 여정을 사람처럼 눌러 본다. 브라우저가 없는 PC에서는 주의로만 남긴다(CI 에서는 실패).
    const r = sh(node, ['scripts/e2e.mjs', '--json', ...args], {timeout: 480000} /* e2e.mjs 의 자체 제한(420초)보다 길게: 짧으면 까닭 없이 '종료 코드 null'로 끝난다 */);
    if (r.status === 2) return process.env.CI ? {fails: ['브라우저를 찾지 못해 핵심 여정을 검사하지 못함']} : {warns: ['브라우저를 찾지 못해 핵심 여정을 검사하지 못함(BROWSER_PATH 로 지정 가능)'], info: '건너뜀'};
    let out = null; try { out = JSON.parse(r.stdout); } catch {}
    if (!out) return {fails: ['핵심 여정 검사가 결과를 내지 못함: ' + ((r.stderr || r.stdout || '').split('\n').find(l => l.trim()) || `종료 코드 ${r.status}`).slice(0, 200)]};
    const steps = (out.result && out.result.steps) || [];
    const fails = [...steps.filter(s => !s.ok).map(s => `${s.journey} · ${s.name}${s.detail ? ': ' + s.detail : ''}`), ...(out.pageErrors || []).map(e => `페이지 오류: ${e}`)];
    if (!steps.length) fails.push('검사 단계가 하나도 실행되지 않음');
    return {fails, info: `${steps.filter(s => s.ok).length}/${steps.length} 단계 (${out.browser})`};
  });
  await stage('빌드와 예산', async () => {
    // 격리된 임시 폴더에 두 번 빌드한다: build/live(배포본과 관리자 policy.js)는 건드리지 않고, 같은 소스에서 같은 해시가 나오는지도 확인한다.
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'gw-harness-build-'));
    try {
      const outA = path.join(tmp, 'a'), outB = path.join(tmp, 'b');
      for (const out of [outA, outB]) {
        const b = sh(node, ['scripts/live-build.mjs', '--out-dir', out]);
        if (b.status) return {fails: ['빌드 실패: ' + ((b.stderr || '').split('\n').find(l => l.trim()) || `종료 코드 ${b.status}`)]};
      }
      const fails = [], warns = [];
      const bundle = await fs.readFile(path.join(outA, 'gw-live.js'));
      const { createHash } = await import('node:crypto');
      const digest = createHash('sha256').update(bundle).digest('hex');
      if (digest !== createHash('sha256').update(await fs.readFile(path.join(outB, 'gw-live.js'))).digest('hex')) fails.push('같은 소스로 두 번 빌드한 번들의 해시가 다름(빌드 결과가 재현되지 않음)');
      const bytes = bundle.length;
      if (bytes > BUDGET.bundleBytes) fails.push(`배포 번들 ${bytes} bytes > 예산 ${BUDGET.bundleBytes} bytes (${BUDGET.bundleBytes / 1024}KB)`);
      const bm = await fs.readFile(path.join(outA, 'bookmarklet.txt'));
      const bmKB = Math.round(bm.length / 1024);
      if (bmKB > 1900) fails.push(`설치 북마클릿 ${bmKB}KB > 한도 1900KB`);
      for (const {file: f, path: fp} of await wcPartFiles(root)) {
        const lines = (await fs.readFile(fp, 'utf8')).split('\n').length;
        if (lines > BUDGET.wcFileLines) warns.push(`${f} ${lines}줄 (분리 권장, 기준 ${BUDGET.wcFileLines})`);
      }
      const ver = f => fs.readFile(path.join(root, f), 'utf8').then(t => (t.match(/const VERSION = '([\d.]+)'/) || [])[1]);
      const [vw, vc] = [await ver('src/live/workcenter.browser.js'), await ver('src/live/collector.browser.js')];
      const manifest = JSON.parse(await fs.readFile(path.join(outA, 'extension', 'manifest.json'), 'utf8')).version;
      // 맨 위 항목은 {v: '…'} 또는 JSON 형태 {"v": "…"} 둘 다 허용
      const clTop = ((await fs.readFile(path.join(root, 'src/live/changelog.mjs'), 'utf8')).match(/export const CHANGELOG = \[\s*\{\s*(?:v|"v"|'v')\s*:\s*['"]([\d.]+)['"]/) || [])[1];
      if (clTop !== vw) fails.push(`업데이트 내역 맨 위 버전(${clTop})이 현재 버전(${vw})과 다름: npm run bump 로 changelog.mjs 에 새 항목을 추가하세요`);
      if (new Set([vw, vc, manifest]).size !== 1) fails.push(`버전 불일치: 업무센터 ${vw}, 수집기 ${vc}, 확장 ${manifest}`);
      const sha = (await fs.readFile(path.join(outA, 'gw-live.sha256'), 'utf8')).trim().split(/\s+/)[0];
      if (sha !== digest) fails.push('gw-live.sha256 이 번들과 다름');
      return {fails, warns, info: `배포 번들 ${bytes} bytes, 버전 ${vw}, sha256 ${digest.slice(0, 12)} (격리 빌드 2회 동일)`};
    } finally { await fs.rm(tmp, {recursive: true, force: true}); }
  });
}

await stage('안전 규칙', async () => {
  const fails = [], warns = [];
  const read = f => fs.readFile(path.join(root, f), 'utf8');
  const col = await read('src/live/collector.browser.js');
  const m = col.match(/const READ_ONLY\s*=\s*new Set\(\[([^\]]*)\]/) || col.match(/const READ_ONLY\s*=\s*\[([^\]]*)\]/);
  const eps = m ? [...m[1].matchAll(/'([^']+)'/g)].map(x => x[1]) : [];
  if (!eps.length) warns.push('READ_ONLY 허용 목록을 찾지 못함');
  for (const e of eps) if (/save|insert|update|delete|remove|submit|approve|send|regist|create|modify|apply/i.test(e)) fails.push(`읽기 전용 목록에 쓰기로 보이는 주소: ${e}`);
  // call('/주소', '/다른주소' ...) 처럼 인자가 오염된 호출 검출 (문자열 치환 사고 방지)
  for (const m of col.matchAll(/call\('(\/[\w/]+)',\s*'\//g)) fails.push('수집기 call 인자 오염: ' + m[1]);
  // ECM 파일 업로드는 개인 ToDo 첨부 전용이다. 일반 읽기 경로로는 호출할 수 없다.
  const WRITE_EXPECT = ['/ecm/ecm001A01', '/schres/rs121A06', '/kiss/APIHandler/prj001A01', '/kiss/APIHandler/prj001A02', '/kiss/APIHandler/prj001A03', '/kiss/APIHandler/prj001A07', '/kiss/APIHandler/prj001A09', '/event/event02A03'];
  const wm = col.match(/const WRITE_ALLOWED = new Set\(\[([^\]]*)\]/);
  const wl = wm ? [...wm[1].matchAll(/'([^']+)'/g)].map(x => x[1]) : [];
  if (wl.length !== WRITE_EXPECT.length || WRITE_EXPECT.some(e => !wl.includes(e))) fails.push('쓰기 허용 목록이 승인된 자원·ToDo·첨부·알림 경로와 다름: ' + wl.join(','));
  for (const e of eps) if (WRITE_EXPECT.includes(e)) fails.push('쓰기 주소가 읽기 전용 목록에 있음: ' + e);
  // 메일 쓰기는 되돌릴 수 있는 셋(읽음·안읽음, 중요, 이동)뿐이고 mailMark 안에서, 사용자가 누른 때에만 보낸다. 삭제·스팸·수신차단·발송 주소는 넣지 않는다.
  const mw = [...((col.match(/const MAIL_WRITE = new Set\(\[([^\]]*)\]/) || [])[1] || '').matchAll(/'([^']+)'/g)].map(x => x[1]).sort().join(',');
  if (mw !== '/mail/mail002A08,/mail/mail002A15,/mail/mail002A20') fails.push('메일 쓰기 허용 목록이 승인된 경로와 다름: ' + mw);
  if (!/async function mailMark\([^)]*\) \{\r?\n\s*if \(!\(navigator\.userActivation/.test(col)) fails.push('mailMark가 사용자 동작 확인 없이 실행될 수 있음');
  if (/\/mail\/mail002A(?:08|15|20)'|'mailMark'/.test(col.replace(/const MAIL_WRITE = [^\n]*/, '').replace(/if \(MAIL_WRITE\.has\(path\) && inner !== 'mailMark'\)/, '').replace(/ {2}async function mailMark\([\s\S]*?\r?\n {2}\}\r?\n/, ''))) fails.push('메일 쓰기 주소나 권한 표시를 mailMark 밖에서 씀');
  if (!/if \(MAIL_WRITE\.has\(path\) && inner !== 'mailMark'\) throw/.test(col)) fails.push('transport가 mailMark 밖의 메일 쓰기를 막지 않음');
  for (const p of mw.split(',')) if (eps.includes(p)) fails.push('메일 쓰기 주소가 읽기 전용 목록에 있음: ' + p);
  if (/mail002A0[569]|mail002A23|mail002A40/.test(col)) fails.push('메일 삭제·스팸·수신차단 주소가 수집기에 있음');
  if (!/todoWrite\('\/ecm\/ecm001A01', form\)/.test(col) || /call\('\/ecm\/ecm001A01'/.test(col)) fails.push('첨부 업로드 전용 쓰기 경계 오류');
  // ToDo 고치기·중요도·지우기는 반드시 내 ToDo 확인(todoOwned)을 거친다. 지우기는 사용자 동작이 있어야 한다.
  // 진행률·완료는 그룹웨어처럼 내가 담당자인 ToDo(받은 ToDo 포함)에서만: todoAssigned 확인(v1.20).
  const fnBody = fn => (col.match(new RegExp(`async function ${fn}\\([\\s\\S]*?\\n  }\\n`)) || [''])[0];
  for (const fn of ['todoUpdate', 'todoSetImportance', 'todoDelete']) if (!/await todoOwned\(/.test(fnBody(fn))) fails.push(`${fn}가 내 ToDo 확인(todoOwned)을 거치지 않음`);
  if (!/await todoAssigned\(/.test(fnBody('todoSetProgress'))) fails.push('todoSetProgress가 담당자 확인(todoAssigned)을 거치지 않음');
  if (!/await todoSetProgress\(/.test(fnBody('todoSetDone'))) fails.push('todoSetDone가 담당자 확인을 거치는 todoSetProgress를 쓰지 않음');
  if (!/loginUserTodoOwnerYn !== 'Y' \|\| String\(d\.ownerEmpSeq\) !== String\(ctx\.empSeq\)/.test(fnBody('todoAssigned'))) fails.push('todoAssigned가 담당자를 확인하지 않음');
  if (!/async function todoDelete\([^)]*\) \{\n\s*if \(!\(navigator\.userActivation/.test(col)) fails.push('todoDelete가 사용자 동작 확인 없이 실행될 수 있음');
  for (const m of col.matchAll(/transport\(\s*(TODO_P \+ '[^']+'|'[^']+')/g)) { const p = m[1].replace(/TODO_P \+ '([^']+)'/, '/kiss/APIHandler/$1').replace(/'/g, ''); if (/prj001A0[12379]/.test(p)) fails.push('ToDo 쓰기 주소를 todoWrite 밖에서 부름: ' + p); }
  const eng = await read('src/live/wc/drafting/draft-engine.js');
  const deny = (eng.match(/const DENY_BTN = .*/) || [''])[0];
  for (const w of ['상신', '결재', '임시저장', '삭제', '발송']) if (!deny.includes(w)) fails.push(`비가역 버튼 차단 목록에 '${w}' 없음`);
  const rec = await read('src/live/wc/safety/recorder-guard.js');
  const rd = (rec.match(/const REC_DANGER = .*/) || [''])[0];
  for (const w of ['상신', '결재', '삭제', '발송']) if (!rd.includes(w)) fails.push(`기록기 위험 버튼 목록에 '${w}' 없음`);
  if (!/recorderPlayConfirm/.test(await read('src/live/briefing.mjs') + await read('src/live/governance-model.mjs'))) fails.push('기록기 재생 확인 정책 누락');
  // 라이브 코드의 모든 외부 호스트: 허용 목록만
  const hosts = new Set();
  for (const f of ['src/live/collector.browser.js', 'src/live/workcenter.browser.js', ...(await wcPartFiles(root)).map(p => 'src/live/wc/' + p.file)]) {
    for (const x of (await read(f)).matchAll(/https?:\/\/([\w.-]+)/g)) hosts.add(x[1]);
  }
  // 공공·경영 정책 화면의 원자료 바로가기(읽기 전용, 링크 이동만).
  // bwyf-kpi.vercel.app: 재단 KPI 실적 관리. KPI 마감 탭이 새 창으로 여는 링크만 쓴다(v1.284, 자료 조회는 확장이 한다).
  const okHosts = /^(gw\.bwyf\.or\.kr|api\.github\.com|github\.com|bwyf-kpi\.vercel\.app|www\.w3\.org|localhost|127\.0\.0\.1|generativelanguage\.googleapis\.com|aistudio\.google\.com|api\.anthropic\.com|console\.anthropic\.com|api\.openai\.com|platform\.openai\.com|calendar\.google\.com|sysmetrix\.github\.io|cdn\.jsdelivr\.net|open\.assembly\.go\.kr|apis\.data\.go\.kr|www\.law\.go\.kr|likms\.assembly\.go\.kr|api\.odcloud\.kr|infuser\.odcloud\.kr|www\.data\.go\.kr|api\.open-meteo\.com|air-quality-api\.open-meteo\.com|api\.bigdatacloud\.net|api\.rss2json\.com|news\.google\.com|pal\.assembly\.go\.kr|www\.nars\.go\.kr|www\.korea\.kr|www\.nypi\.re\.kr|www\.youthcenter\.go\.kr|www\.gov\.kr|plus\.gov\.kr|www\.bokjiro\.go\.kr|www\.cleaneye\.go\.kr|search\.naver\.com|api\.allorigins\.win|www\.cleaneye\.go\.kr|www\.alio\.go\.kr|opinion\.lawmaking\.go\.kr|council\.bucheon\.go\.kr|www\.bucheon\.go\.kr|www\.bojo\.go\.kr|www\.kopus\.org)$/; // v1.279 www.bucheon.go.kr: 부천시 누리집 고시·공고 목록과 공고 본문(확장이 조회만, 보내는 것은 공고 번호뿐)과 원문 링크. v1.220 www.kopus.org: 설정의 KoPub 글꼴 공식 내려받기 링크(자료 전송 없음). v1.202 정책 동향: opinion.lawmaking.go.kr 부처 입법예고·council.bucheon.go.kr 부천시의회 의안·www.bojo.go.kr 접수 중 공모(확장이 조회만, 보내는 것은 주제 낱말·대수·연도뿐)와 원문 링크. v1.91 정책 동향(policy/policy.js): open.assembly.go.kr 국회 법률안 목록, apis.data.go.kr 법제처 법령·자치법규·행안부 인구(보내는 것은 검색어와 사용자가 넣은 공공데이터 키뿐, 그룹웨어 자료 없음), www.law.go.kr·likms.assembly.go.kr 원문 바로가기 링크. v1.93 api.odcloud.kr·infuser.odcloud.kr: 행안부 1세 단위 인구(같은 공공데이터 키)와 달별 주소 목록. v1.96 www.data.go.kr: 정책 동향 연결 창의 인증키 발급·활용신청 안내 링크(자료 전송 없음). v1.109 정부24 공공서비스(api.odcloud.kr gov24 목록, 같은 공공데이터 키) 상세는 plus.gov.kr(정부24)·www.gov.kr 링크(자료 전송 없음). v1.108 정책 피드(policy/policy.js): open.assembly.go.kr 입법예고·청원·입법조사처 보고서(같은 열린국회 키), apis.data.go.kr 정책브리핑 정책뉴스·청소년정책연구원 조사 문항(같은 공공데이터 키, 보내는 것은 날짜·검색어뿐), pal.assembly.go.kr·www.nars.go.kr·www.korea.kr·www.nypi.re.kr·www.youthcenter.go.kr(온통청년) 원문 바로가기 링크(자료 전송 없음). v1.107 홈 날씨·뉴스(outlook/outlook.js): api.open-meteo.com·air-quality-api.open-meteo.com 예보·공기질(좌표만 보냄, 키 없음), api.bigdatacloud.net 지역 이름 찾기(좌표만), api.rss2json.com+news.google.com Google 뉴스 검색 RSS(검색어만, 그룹웨어 자료 없음). cdn.jsdelivr.net: 고른 글꼴(Noto Sans KR 또는 Pretendard) 파일만 받는다(core/shell.js, 자료 전송 없음). api.anthropic.com: Claude 키를 넣은 사용자의 AI 질문(가림 처리한 요약만), console.anthropic.com: 키 발급 안내 링크. api.openai.com: ChatGPT 키를 넣은 사용자의 AI 질문(가림 처리한 요약만), platform.openai.com: 키 발급 안내 링크 v1.114 정책 동향: apis.data.go.kr 복지로 복지서비스·법제처 행정규칙·법령해석례(같은 공공데이터 키, 보내는 것은 낱말·지역명뿐), www.bokjiro.go.kr 복지로 원문 바로가기 링크(자료 전송 없음).
  for (const h of hosts) if (!okHosts.test(h)) warns.push(`허용 목록에 없는 외부 주소: ${h}`);
  // 글자 크기 12px 미만 금지 (접근성)
  const css = await read('src/live/wc.css');
  for (const x of css.matchAll(/font-size:\s*(\d+(?:\.\d+)?)px/g)) if (+x[1] < BUDGET.minFontPx) { fails.push(`글자 크기 ${x[1]}px < ${BUDGET.minFontPx}px`); break; }
  // R1 5단계: 그룹웨어에서 온 글자(제목·이름·본문 등)는 esc() 를 거쳐 HTML 에 넣는다(scripts/lib/wc-escape.mjs).
  const {parts: escParts} = await loadWc(root);
  for (const x of urlAttributeHoles(escParts)) fails.push(`주소 속성에 확인되지 않은 값을 넣음: ${x.file}:${x.line} ${x.expr} (scripts/lib/wc-escape.mjs URL_ATTR_OK 에 출처 확인 이유와 함께 등록)`);
  for (const x of unescapedAst(escParts)) fails.push(`그룹웨어 글자를 이스케이프 없이 HTML 에 넣음: ${x.file}:${x.line} ${x.expr}`);
  // R2: typeof 가드가 가리키는 함수는 어딘가에 선언돼 있어야 한다(이름이 바뀌거나 지워지면 가드가 조용히 건너뛰므로).
  const {missing: guardMissing} = analyzeGuards(assembleBundle(await readBundleSources(root)).bundle);
  for (const g of guardMissing) fails.push(`typeof 가드가 가리키는 함수가 어디에도 없음: ${g.name} (${g.count}곳). 이름이 바뀌었거나 지워졌습니다`);
  // R1 6단계: core/gw-dom.js 의 GW_SEL 에 모은 그룹웨어 셀렉터는 다른 조각에 문자열로 다시 적지 않는다.
  const gwDom = escParts.find(p => p.file === 'core/gw-dom.js');
  const gwSel = gwDom ? [...gwDom.raw.matchAll(/^\s*(\w+): '([^']+)'/gm)].map(m => [m[1], m[2]]) : [];
  if (!gwSel.length) fails.push('core/gw-dom.js 의 GW_SEL 을 읽지 못함');
  for (const p of escParts) if (p !== gwDom) for (const [k, v] of gwSel) if (p.raw.includes("'" + v + "'") || p.raw.includes('"' + v + '"')) fails.push(`그룹웨어 셀렉터를 다시 적음: ${p.file} → GW_SEL.${k} 를 쓰세요`);
  return {fails, warns, info: `읽기 전용 주소 ${eps.length}개, 외부 호스트 ${hosts.size}개, HTML 이스케이프 검사`};
});

await stage('비밀·개인정보', async () => {
  const fails = [];
  const files = sh('git', ['ls-files']).stdout.split('\n').filter(Boolean);
  const bad = files.filter(f => /기안패턴_수집원본|\.env$|credentials|secret/i.test(f) && !/\.example$/.test(f));
  for (const f of bad) fails.push(`커밋 대상에 민감 파일: ${f}`);
  const pats = [[/ghp_[A-Za-z0-9]{30,}/, 'GitHub 토큰'], [/sk-[A-Za-z0-9]{32,}/, 'API 키'], [/AKIA[0-9A-Z]{16}/, 'AWS 키'], [/\b\d{6}-[1-4]\d{6}\b/, '주민등록번호 형태'], [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, '개인 키']];
  for (const f of files.filter(f => /^(src|scripts|docs|test)\//.test(f) && /\.(m?js|md|json|css|html|ps1)$/.test(f))) {
    let t; try { t = await fs.readFile(path.join(root, f), 'utf8'); } catch { continue; }
    for (const [re, n] of pats) if (re.test(t)) fails.push(`${n} 의심: ${f}`);
  }
  return {fails, info: `${files.length}개 추적 파일`};
});

const failed = results.filter(r => !r.ok);
const report = {at: new Date().toISOString(), mode: FAST ? 'fast' : 'full', ok: !failed.length, stages: results};
await fs.mkdir(path.join(root, 'build', 'harness'), {recursive: true});
await fs.writeFile(path.join(root, 'build', 'harness', 'report.json'), JSON.stringify(report, null, 2));
const md = [`# 하네스 보고서 (${report.mode}) ${report.ok ? '통과' : '실패'}`, '', '| 단계 | 결과 | 시간 | 요약 |', '|---|---|---|---|', ...results.map(r => `| ${r.name} | ${r.ok ? '통과' : '실패'} | ${r.ms}ms | ${r.info} |`), '',
  ...results.flatMap(r => [...r.fails.map(f => `- 실패 [${r.name}] ${f}`), ...r.warns.slice(0, 15).map(w => `- 주의 [${r.name}] ${w}`), ...(r.warns.length > 15 ? [`- 주의 [${r.name}] 외 ${r.warns.length - 15}건 생략 (총 ${r.warns.length}건)`] : [])])].join('\n');
await fs.writeFile(path.join(root, 'build', 'harness', 'report.md'), md);

if (AS_JSON) console.log(JSON.stringify({ok: report.ok, failures: results.flatMap(r => r.fails.map(f => ({stage: r.name, message: f})))}));
else {
  for (const r of results) {
    console.log(`${r.ok ? '[통과]' : '[실패]'} ${r.name} (${r.ms}ms) ${r.info}`);
    r.fails.forEach(f => console.log('   x ' + f));
    r.warns.slice(0, 5).forEach(w => console.log('   ! ' + w));
    if (r.warns.length > 5) console.log(`   ! 외 주의 ${r.warns.length - 5}건 (build/harness/report.md)`);
  }
  console.log(report.ok ? '\n하네스 통과' : `\n하네스 실패 ${failed.length}단계`);
}
process.exit(report.ok ? 0 : 1);
