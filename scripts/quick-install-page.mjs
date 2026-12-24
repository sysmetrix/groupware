import {readFile, writeFile, mkdir, readdir, copyFile} from 'node:fs/promises';
import {zipSync} from './lib/zip.mjs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {signBundle} from './sign-bundle.mjs';
const out = path.resolve(process.argv[2] || 'build/pages');
const live = path.resolve(process.argv[3] || 'build/live');
const bundle = await readFile(path.join(live, 'gw-live.js'), 'utf8');
const hash = (await readFile(path.join(live, 'gw-live.sha256'), 'utf8')).trim();
if (!/^[a-f0-9]{64}$/.test(hash) || createHash('sha256').update(bundle).digest('hex') !== hash) throw Error('Invalid bundle');
const version = (bundle.match(/live bundle v(\d+\.\d+\.\d+)/) || [])[1] || '';
if (!version) throw Error('Bundle version not found');
const root = 'https://sysmetrix.github.io/groupware/';
const loader = `(async function(){if(location.origin!=='https://gw.bwyf.or.kr'){alert('그룹웨어에 로그인한 화면에서 눌러 주세요.');return}try{var base=${JSON.stringify(root)},opt={cache:'no-store',credentials:'omit',redirect:'error'},r=await fetch(base+'current.json',opt);if(!r.ok)throw Error('버전 정보 HTTP '+r.status);var m=await r.json();if(!/^[a-f0-9]{64}$/.test(m.sha256)||m.file!=='gw-live-'+m.sha256+'.js')throw Error('버전 정보가 올바르지 않습니다.');var b=await fetch(base+m.file,opt);if(!b.ok)throw Error('실행 파일 HTTP '+b.status);var s=await b.text(),d=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)),h=Array.from(new Uint8Array(d),x=>x.toString(16).padStart(2,'0')).join('');if(h!==m.sha256)throw Error('실행 파일 무결성 확인에 실패했습니다.');(0,eval)(s);window.BWYFGW_WC.open()}catch(e){alert('GW 비서를 열지 못했습니다. 인터넷 연결과 브라우저 정책을 확인하세요.\\n'+e.message)}})();`;
const bookmark = 'javascript:' + encodeURIComponent(loader);
const safe = bookmark.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
// 확장 프로그램 묶음: 한 번 설치하면 그룹웨어를 열 때마다 버튼이 뜨고, 새 버전은 GW 비서가 스스로 받아 온다.
const extDir = path.join(live, 'extension');
const extFiles = await Promise.all((await readdir(extDir)).sort().map(async n => ({name: `gw-bisu-extension/${n}`, data: await readFile(path.join(extDir, n))})));
if (!extFiles.some(f => f.name.endsWith('/manifest.json')) || !extFiles.some(f => f.name.endsWith('/mount.js'))) throw Error('Extension files missing');
const extZip = zipSync(extFiles);
const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>GW 비서 시작하기</title><style>
:root{--bg:#F6F7F9;--card:#FFFFFF;--soft:#F2F4F7;--fg:#191F28;--muted:#6B7684;--line:#E6E9EE;--accent:#2463EB;--accent-soft:#EEF4FF;--accent-text:#1D4ED8;--pri:#191F28;--pri-fg:#FFFFFF}
@media(prefers-color-scheme:dark){:root{--bg:#14161A;--card:#1D2026;--soft:#252932;--fg:#E8ECF2;--muted:#9CA6B4;--line:#2D323D;--accent:#5B8DEF;--accent-soft:rgba(91,141,239,.16);--accent-text:#8FB3FF;--pri:#E8ECF2;--pri-fg:#14161A}}
*{box-sizing:border-box}
body{font-family:"Noto Sans KR","Malgun Gothic",system-ui,sans-serif;background:var(--bg);color:var(--fg);max-width:760px;margin:0 auto;padding:36px 20px 60px;line-height:1.65;word-break:keep-all}
.hero{margin-bottom:24px;padding-bottom:18px;border-bottom:1px solid var(--line)}
.hero-top{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:8px}
h1{font-size:26px;font-weight:750;line-height:1.25;letter-spacing:-.03em;margin:0}
h2{font-size:17px;font-weight:700;letter-spacing:-.02em;margin:0 0 6px}
.ver{display:inline-flex;align-items:center;height:26px;padding:0 11px;border-radius:999px;font-size:13px;font-weight:700;color:var(--accent-text);background:var(--accent-soft)}
.lead{color:var(--muted);font-size:15px;margin:0}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:22px 24px;margin:0 0 14px;box-shadow:0 1px 2px rgba(16,24,40,.04)}
.tag{display:inline-flex;align-items:center;height:22px;padding:0 9px;border-radius:999px;font-size:12px;font-weight:700;margin-bottom:10px;background:var(--accent-soft);color:var(--accent-text)}
.tag.alt{background:var(--soft);color:var(--muted)}
.why{color:var(--muted);font-size:14px;margin:0 0 14px}
ol{margin:0;padding-left:20px;font-size:14.5px}li{margin:8px 0}
.acts{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0 4px}
.btn{display:inline-flex;align-items:center;gap:6px;height:40px;padding:0 18px;border-radius:10px;background:var(--pri);color:var(--pri-fg)!important;text-decoration:none;font-size:14px;font-weight:700;transition:opacity .15s,transform .1s}
.btn:hover{opacity:.9}.btn:active{transform:scale(.98)}
.btn.drag{background:var(--accent);color:#fff!important;cursor:grab}
code,kbd{font-family:inherit;font-size:13px;font-weight:600;background:var(--soft);border:1px solid var(--line);border-radius:6px;padding:1px 6px}
.note{background:var(--soft);border-radius:10px;padding:12px 14px;font-size:13.5px;color:var(--muted);margin-top:14px;line-height:1.6}
.note b{color:var(--fg)}
.info-list{margin:8px 0 0;padding-left:18px;font-size:14px;color:var(--muted)}
.info-list li{margin:6px 0}
small{display:block;color:var(--muted);overflow-wrap:anywhere;margin-top:18px;padding-top:14px;border-top:1px solid var(--line);font-size:12px}
a{color:var(--accent-text);text-underline-offset:2px}
.phone-copy{width:100%;box-sizing:border-box;height:64px;margin-top:8px;border:1px solid var(--line);border-radius:10px;background:var(--soft);color:var(--muted);font:12px/1.5 monospace;padding:8px;resize:none}
#copyMsg{font-size:13.5px;font-weight:600;color:var(--accent-text)}
@media(max-width:600px){body{display:flex;flex-direction:column;padding:24px 16px 48px}.hero{order:-2}#phone{order:-1}.card{padding:18px 16px}.btn{height:46px}}
</style></head><body>
<header class="hero">
  <div class="hero-top"><h1>GW 비서 시작하기</h1><span class="ver">v${version}</span></div>
  <p class="lead">재단 그룹웨어 위에서 내 할 일·결재·메일·일정을 한 화면에 모아 봅니다. 쓰는 PC마다 아래 방법 중 하나를 한 번만 설정하면 됩니다.</p>
</header>
<section class="card"><span class="tag">권장 · PC마다 한 번</span><h2>확장 프로그램으로 설치</h2>
  <p class="why">그룹웨어를 열면 <b>“GW 비서” 버튼이 항상 떠 있고</b>, 화면 기능은 새 버전으로 자동 갱신됩니다.</p>
  <ol><li><div class="acts"><a class="btn" href="gw-bisu-extension.zip" download>확장 프로그램 내려받기 (zip)</a></div>내려받은 파일의 압축을 풀어 지워지지 않을 곳에 둡니다. 예) <code>문서\\gw-bisu-extension</code></li>
  <li>Chrome 주소창에 <code>chrome://extensions</code>를 입력해 엽니다. (Edge는 <code>edge://extensions</code>)</li>
  <li>오른쪽 위 <b>개발자 모드</b>를 켜고, <b>압축해제된 확장 프로그램을 로드합니다</b>를 눌러 방금 푼 <code>gw-bisu-extension</code> 폴더를 고릅니다.</li>
  <li><a href="https://gw.bwyf.or.kr/" target="_blank" rel="noopener">그룹웨어</a>를 열거나 새로고침(F5)하면 오른쪽 아래에 <b>GW 비서</b> 버튼이 나타납니다.</li></ol>
  <div class="note"><b>기존에 압축해제로 설치했다면</b> 확장을 삭제하거나 다시 등록하지 말고, 기존 폴더를 백업한 뒤 새 파일만 복사하세요(<code>policy.js</code>는 유지). 그다음 <code>chrome://extensions</code>에서 GW 비서를 새로고침하면 됩니다.</div></section>
<section class="card"><span class="tag alt">설치 없이</span><h2>북마크로 열기</h2>
  <p class="why">확장 프로그램을 설치할 수 없는 PC에서 씁니다. <b>그룹웨어를 새로 열 때마다 북마크를 눌러야</b> 버튼이 나타납니다.</p>
  <ol><li>북마크바가 보이지 않으면 <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>B</kbd>를 누릅니다.</li>
  <li>아래 버튼을 북마크바로 <b>끌어다 놓습니다</b>.<div class="acts"><a class="btn drag" href="${safe}" onclick="event.preventDefault();alert('이 버튼은 누르는 대신 북마크바로 끌어다 놓아 주세요.')">GW 비서 열기</a></div></li>
  <li><a href="https://gw.bwyf.or.kr/" target="_blank" rel="noopener">그룹웨어</a>에 로그인한 뒤 북마크바의 <b>GW 비서 열기</b>를 누릅니다.</li></ol></section>
<section class="card" id="phone"><span class="tag">휴대폰</span><h2>스마트폰에서 열기</h2>
  <p class="why">휴대폰 브라우저에서 그룹웨어에 로그인한 뒤 북마크로 GW 비서를 엽니다. 휴대폰을 세로로 들고 쓰면 화면이 휴대폰 크기에 맞춰지고 메뉴가 아래로 내려옵니다. <b>그룹웨어를 새로 열 때마다 북마크를 한 번</b> 실행합니다.</p>
  <ol><li>아래 단추로 실행 주소를 복사합니다.<div class="acts"><button type="button" class="btn" id="copyBtn">실행 주소 복사</button></div><span id="copyMsg" role="status"></span><textarea class="phone-copy" id="copyText" readonly aria-label="실행 주소">${safe}</textarea></li>
  <li>지금 이 페이지를 북마크(즐겨찾기)에 추가하고, 북마크를 <b>수정</b>해 이름은 <code>GW비서</code>, 주소는 원래 것을 지우고 복사한 것으로 바꿉니다.</li>
  <li><a href="https://gw.bwyf.or.kr/" target="_blank" rel="noopener">그룹웨어</a>에 로그인합니다.</li>
  <li><b>안드로이드 Chrome</b>은 그룹웨어 화면에서 주소창에 <code>GW비서</code>를 입력하고 아래에 나온 북마크를 누릅니다. 북마크 목록에서 누르면 실행되지 않습니다. <b>아이폰 Safari</b>는 책갈피 목록에서 누릅니다.</li></ol>
  <div class="note"><b>휴대폰에서 되지 않는 것</b> 확장 프로그램이 하는 일(구글 캘린더 읽기, 일부 뉴스·정책 자료)은 되지 않습니다. 결재·신청의 마지막 확인은 그룹웨어 원래 화면에서 하며, 그 화면은 휴대폰용이 아니라 옆으로 밀어 봐야 합니다. 여러 사람이 쓰는 휴대폰에서는 사용하지 마세요.</div>
  <script>document.getElementById('copyBtn').addEventListener('click',async function(){var t=document.getElementById('copyText'),m=document.getElementById('copyMsg'),ok=false;try{await navigator.clipboard.writeText(t.value);ok=true}catch(e){t.focus();t.select();try{ok=document.execCommand('copy')}catch(x){}}m.textContent=ok?'복사했습니다. 북마크 주소 칸에 붙여 넣으세요.':'복사하지 못했습니다. 아래 칸을 길게 눌러 모두 선택한 뒤 복사하세요.'});</script></section>
<section class="card"><h2>알아 둘 점</h2>
  <ul class="info-list"><li>새 버전은 배포 뒤 10분쯤 안에 각 PC가 알아채고, GW 비서를 쓰고 있지 않을 때(닫혀 있을 때나 그룹웨어를 새로 열 때) 자동으로 바뀝니다.</li>
  <li>개인 설정과 숨김 표시는 PC마다 따로 저장됩니다.</li>
  <li>비밀번호는 저장하거나 보내지 않습니다. 업무자료는 이 브라우저에 두며, 직접 AI(Google Gemini·OpenAI ChatGPT·Anthropic Claude)를 연결한 경우에만 질문과 업무 요약이 그 회사로 갑니다. 메일·문서 본문과 첨부 그림은 허용한 때만 보냅니다.</li>
  <li>해시 검사로 전송 중 변조를 확인합니다.</li></ul>
  <small>현재 코드 v${version} · SHA-256 ${hash}</small></section>
</body></html>`;
const privKey = (process.env.GW_SIGN_PRIVATE_KEY || '').trim();
const sig = privKey ? signBundle(bundle, privKey) : '';
const currentMeta = {sha256: hash, file: `gw-live-${hash}.js`, version, ...(sig ? {sig, sigAlg: 'ECDSA-P256-SHA256'} : {})};
await mkdir(out,{recursive:true});
// 기능별 안내 페이지(src/pages): HTML 과 그림(img/)을 그대로 함께 게시한다.
const pagesSrc = path.resolve('src/pages');
await copyFile(path.join(pagesSrc, 'policy-kyci.json'), path.join(out, 'policy-kyci.json'));
await mkdir(path.join(out, 'kyci'), {recursive: true});
for (const n of await readdir(path.join(pagesSrc, 'kyci'))) await copyFile(path.join(pagesSrc, 'kyci', n), path.join(out, 'kyci', n));
await mkdir(path.join(out, 'img'), {recursive: true});
for (const n of await readdir(pagesSrc)) if (n.endsWith('.html')) await copyFile(path.join(pagesSrc, n), path.join(out, n));
for (const n of await readdir(path.join(pagesSrc, 'img'))) await copyFile(path.join(pagesSrc, 'img', n), path.join(out, 'img', n));
// v1.167: 정책 동향 묶음(gw-policy-<sha>.js). 본 번들이 파일 이름의 SHA-256 으로 부르므로 번들에 적힌 것과 같은 파일이 있어야 한다.
const polFiles = (await readdir(live)).filter(n => /^gw-policy-[a-f0-9]{64}\.js$/.test(n));
const polSha = (bundle.match(/gw-policy-/) ? (bundle.match(/[a-f0-9]{64}/g) || []).find(h => polFiles.includes(`gw-policy-${h}.js`)) : '') || '';
if (bundle.includes('gw-policy-') && !polSha) throw Error('정책 동향 묶음 파일이 번들과 맞지 않습니다');
if (polSha) { const text = await readFile(path.join(live, `gw-policy-${polSha}.js`), 'utf8'); if (createHash('sha256').update(text).digest('hex') !== polSha) throw Error('정책 동향 묶음 해시 불일치'); await writeFile(path.join(out, `gw-policy-${polSha}.js`), text); }
// 지금 배포 중인 본 번들이 부르는 이전 묶음도 한 세대 더 올려 둔다(아직 업데이트하지 못한 PC가 정책 동향을 못 여는 일을 막는다). 받지 못하면 건너뛴다.
if (polSha && process.env.CI) {
  try {
    const site = 'https://sysmetrix.github.io/groupware/';
    const cur = await (await fetch(site + 'current.json', {cache: 'no-store'})).json();
    const old = await (await fetch(site + cur.file, {cache: 'no-store'})).text();
    for (const h of new Set(old.match(/[a-f0-9]{64}/g) || [])) {
      if (h === polSha) continue;
      const r = await fetch(site + `gw-policy-${h}.js`, {cache: 'no-store'});
      if (!r.ok) continue;
      const tx = await r.text();
      if (createHash('sha256').update(tx).digest('hex') === h) await writeFile(path.join(out, `gw-policy-${h}.js`), tx);
    }
  } catch {}
}
await Promise.all([writeFile(path.join(out,'index.html'),html),writeFile(path.join(out,`gw-live-${hash}.js`),bundle),writeFile(path.join(out,'gw-bisu-extension.zip'),extZip),writeFile(path.join(out,'current.json'),JSON.stringify(currentMeta))]);
console.log(JSON.stringify({page:path.join(out,'index.html'),hash,signed:!!sig,bookmarkBytes:bookmark.length}));
