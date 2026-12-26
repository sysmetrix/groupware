#!/usr/bin/env node
// GW 비서 명령줄 (v1.248). 로그인된 그룹웨어 탭의 GW 비서 기능을 터미널·배치 파일·예약 작업에서 쓴다.
// 기능 목록과 막은 이유, 이벤트 종류는 src/live/tool-share.mjs 한 곳에서 온다. 연결은 MCP 서버(gw-mcp.mjs)와 같은 통로(aside repl)를 쓴다.
// 자료를 어디까지 줄지는 비서 설정 ‘다른 AI 도구에서 쓰기’가 정하고 여기서는 바꾸지 못한다. 준비 기능은 확인 카드만 띄운다.
// 끝난 값: 0 됨, 1 처리하지 못함, 2 쓰는 법이 틀림, 3 그룹웨어에 연결하지 못함, 4 설정이 꺼져 있음
import {readFileSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {SHARE_BUNDLES, SHARE_BLOCKED, HOOK_EVENTS, shareBundleOf} from '../src/live/tool-share.mjs';
import {asideCaller, eventLine, failText, kst, runMcp} from './gw-mcp.mjs';

const CLI_HELP = `GW 비서 명령줄

  gw status                       연결과 설정 확인
  gw list [낱말]                  쓸 수 있는 기능
  gw help <기능>                  기능 하나의 값
  gw <기능> [--값 내용 ...]       실행. 예) gw list_mail --filter unread --limit 5
  gw refresh                      그룹웨어 자료를 지금 다시 읽기
  gw events                       받을 수 있는 이벤트
  gw watch [--on 이벤트,이벤트]   이벤트가 생길 때마다 알림(멈추려면 Ctrl+C)
  gw mcp                          AI 도구용 MCP 서버로 실행

함께 쓰는 값
  --json          프로그램이 읽을 JSON으로 출력
  --wait          준비 기능에서 확인 카드를 누를 때까지 기다리기(최대 10분)
  --account u0    Aside 계정 고르기
  --demo          둘러보기(npm run live:demo)에서 시험
watch에서만 쓰는 값
  --run "명령"    이벤트마다 실행할 명령. 내용은 표준 입력(JSON)으로, 종류는 환경 변수 GW_EVENT로 넘긴다
  --hooks 파일    이벤트마다 다른 명령. {"mail.new": "명령", "*": "명령"}
  --every 30      확인 간격(초, 10 이상)
  --once          한 번 받으면 끝내기`;
export const CLI_FLAGS = ['json', 'wait', 'demo', 'once'], CLI_OPTS = ['account', 'on', 'run', 'hooks', 'every'];

/** 글자 목록을 {cmd, args, opt, rest, bad} 로. 도구 값은 --이름 내용 / --이름=내용, 내용이 없으면 true. */
export function cliParse(argv) {
  const out = {cmd: '', args: {}, opt: {}, rest: [], bad: []}, list = [...argv];
  while (list.length) {
    const t = list.shift();
    if (!t.startsWith('--')) { if (out.cmd) out.rest.push(t); else out.cmd = t; continue; }
    const eq = t.indexOf('='), name = (eq < 0 ? t : t.slice(0, eq)).slice(2).replace(/-/g, '_');
    let v = eq < 0 ? undefined : t.slice(eq + 1);
    if (!/^[a-z][a-z_]*$/.test(name)) { out.bad.push(t); continue; }
    if (CLI_FLAGS.includes(name)) { out.opt[name] = true; continue; }
    if (v === undefined && list.length && !list[0].startsWith('--')) v = list.shift();
    if (CLI_OPTS.includes(name)) { if (v === undefined) out.bad.push(t); else out.opt[name] = v; } else out.args[name] = v === undefined ? true : v;
  }
  return out;
}
export function cliList(word = '') {
  const w = word.toLowerCase(), out = [];
  for (const b of SHARE_BUNDLES) {
    const l = Object.entries(b.tools).filter(([n, h]) => !w || [b.id, b.label, n, h].join(' ').toLowerCase().includes(w));
    if (l.length) out.push(`\n[${b.label}]${b.kind === 'act' ? ' 확인 카드만 띄웁니다' : ''}`, ...l.map(([n, h]) => `  ${n.padEnd(26)}${h}`));
  }
  return out.join('\n').trim();
}
/** 훅 설정 파일을 읽어 검사한다. {map} 또는 {error}. */
export function cliHooks(text) {
  let j; try { j = JSON.parse(text.replace(/^\uFEFF/, '')); } catch { return {error: '훅 파일이 JSON 형식이 아닙니다.'}; }
  if (!j || typeof j !== 'object' || Array.isArray(j)) return {error: '훅 파일은 {"이벤트": "명령"} 모양이어야 합니다.'};
  const wrong = Object.keys(j).filter(k => k !== '*' && !Object.hasOwn(HOOK_EVENTS, k)), empty = Object.entries(j).filter(([, v]) => typeof v !== 'string' || !v.trim()).map(([k]) => k);
  return wrong.length ? {error: '없는 이벤트입니다: ' + wrong.join(', ')} : empty.length ? {error: '명령이 비어 있습니다: ' + empty.join(', ')} : {map: j};
}
/** 사용자가 정한 명령을 돌린다. 그룹웨어에서 온 글자는 명령줄에 넣지 않고 표준 입력으로만 준다. 끝난 값을 돌려준다(시작 못 함·시간 넘김은 -1). */
export const cliRunHook = (command, ev, {run = spawn, timeoutMs = 60000} = {}) => new Promise(resolve => {
  let done = false, timer; const end = c => { if (done) return; done = true; clearTimeout(timer); resolve(c); };
  const p = run(command, [], {shell: true, windowsHide: true, stdio: ['pipe', 'inherit', 'inherit'], env: {...process.env, GW_EVENT: ev.type}});
  timer = setTimeout(() => { try { p.kill(); } catch {} end(-1); }, timeoutMs);
  p.on('error', () => end(-1)); p.on('close', c => end(c ?? -1)); p.stdin.on('error', () => {}); p.stdin.end(JSON.stringify(ev), 'utf8');
});

const CARD_SAY = {done: '사용자가 카드를 눌러 진행했습니다. 실제 결과는 비서 화면에서 확인하세요.', cancel: '사용자가 취소했습니다.', expired: '시간이 지나 취소되었습니다.', timeout: '10분 안에 카드 결과를 받지 못했습니다. 누르지 않았거나 연결이 끊긴 것이니 비서 화면에서 확인하세요.', err: '카드는 눌렀지만 처리하지 못했습니다.'};
const exitOf = d => (d.ok ? 0 : d.code === 'OFF' ? 4 : ['BAD_ARGS', 'BLOCKED'].includes(d.code) ? 2 : 1);

export async function cliMain(argv, io = {}) {
  const {call, print = s => console.log(s), warn = s => console.error(s), sleep = ms => new Promise(r => setTimeout(r, ms)), read = f => readFileSync(f, 'utf8'), hook = cliRunHook, now = Date.now} = io;
  const {cmd, args, opt, rest, bad} = cliParse(argv), json = o => print(JSON.stringify(o, null, 2)), usage = t => { warn(t); return 2; };
  if (bad.length) return usage(`값을 읽지 못했습니다: ${bad.join(', ')}`);
  if (!cmd || (cmd === 'help' && !rest.length)) { print(CLI_HELP); return 0; }
  if (cmd === 'list') { if (opt.json) json(SHARE_BUNDLES); else print(cliList(rest.join(' ')) || '맞는 기능이 없습니다.'); return 0; }
  if (cmd === 'events') { if (opt.json) json(HOOK_EVENTS); else print(Object.entries(HOOK_EVENTS).map(([k, e]) => `${k.padEnd(18)}${e.label}`).join('\n')); return 0; }
  const unknown = n => {
    if (Object.hasOwn(SHARE_BLOCKED, n)) return usage(`${n}: 밖에서 쓸 수 없습니다. ${SHARE_BLOCKED[n]}`);
    const near = SHARE_BUNDLES.flatMap(b => Object.keys(b.tools)).filter(x => x.includes(n)).slice(0, 5);
    return usage(`없는 기능입니다: ${n}. ${near.length ? '비슷한 기능: ' + near.join(', ') : '목록은 gw list'}`);
  };
  if (cmd === 'help') {
    const n = rest[0], b = shareBundleOf(n); if (!b) return unknown(n);
    print(`${n} (${b.label})\n${b.tools[n]}${b.kind === 'act' ? '\n확인 카드만 띄웁니다. 비서 화면에서 직접 눌러야 진행됩니다.' : ''}`); return 0;
  }

  const ask = call || asideCaller({account: opt.account || '', demo: !!opt.demo}), events = a => ask({op: 'events', args: a});
  const lost = r => { if (opt.json) json({ok: false, code: r.fail, text: failText(r)}); else warn(failText(r)); return 3; };
  const refused = d => { if (opt.json) json(d); else warn(d.text); return exitOf(d); };
  if (cmd === 'status') {
    const r = await ask({op: 'list'}); if (!r.data) return lost(r); const d = r.data;
    if (opt.json) json({ok: !d.off, code: d.code || (d.off ? 'OFF' : 'OK'), version: d.version, level: d.level, dataAt: d.dataAt, text: d.off});
    else print(`GW 비서 v${d.version} 연결됨 · 자료 기준 ${kst(d.dataAt)}\n받는 범위: ${{summary: '가린 요약만', full: '제목·이름까지'}[d.level] || '꺼짐'}${d.off ? '\n' + d.off : ''}`);
    return !d.off ? 0 : d.code === 'NOT_READY' ? 1 : 4;
  }

  if (cmd === 'watch') {
    const extra = [...Object.keys(args), ...rest]; if (extra.length) return usage('watch에서 쓸 수 없는 값입니다: ' + extra.join(', '));
    const types = String(opt.on || '').split(',').map(s => s.trim()).filter(Boolean), wrong = types.filter(t => !Object.hasOwn(HOOK_EVENTS, t)), every = opt.every === undefined ? 30 : Number(opt.every);
    if (wrong.length) return usage(`없는 이벤트입니다: ${wrong.join(', ')}. 종류는 gw events`);
    if (!(every >= 10)) return usage('--every는 10초 이상으로 적어 주세요.');
    let map = {};
    if (opt.hooks) { let text; try { text = read(opt.hooks); } catch { return usage('훅 파일을 읽지 못했습니다: ' + opt.hooks); } const h = cliHooks(text); if (h.error) return usage(h.error); map = h.map; }
    let r = await events({limit: 0}); if (!r.data) return lost(r); if (!r.data.ok) return refused(r.data);
    let since = r.data.last, down = false, more = false;
    warn(`기다리는 중입니다(${types.join(', ') || '모든 이벤트'}, ${every}초마다). 멈추려면 Ctrl+C`);
    for (;;) {
      if (!more) await sleep(every * 1000);
      r = await events({since, types, fresh: true});
      if (r.data && r.data.code === 'OFF') return refused(r.data);
      if (!r.data || !r.data.ok) { if (!down) warn((r.data ? r.data.text : failText(r)) + ' 연결될 때까지 다시 확인합니다.'); down = true; more = false; continue; } // 탭 새로고침·로그인 대기는 잠깐이다
      if (down) warn('다시 연결되었습니다.');
      down = false; since = r.data.last; more = r.data.more > 0;
      for (const ev of r.data.events) {
        if (!Object.hasOwn(HOOK_EVENTS, ev.type)) continue;
        print(opt.json ? JSON.stringify(ev) : eventLine(ev));
        for (const c of [opt.run, Object.hasOwn(map, ev.type) ? map[ev.type] : map['*']].filter(Boolean)) { const code = await hook(c, ev); if (code) warn(`훅 명령이 실패했습니다(${ev.type}, ${code}).`); }
      }
      if (opt.once && r.data.events.length) return 0;
    }
  }

  const name = cmd === 'refresh' ? 'refresh_data' : cmd, b = shareBundleOf(name); if (!b) return unknown(name);
  if (rest.length) return usage(`값은 --이름 내용으로 적어 주세요: ${rest.join(' ')}\n${name}: ${b.tools[name]}`);
  if (opt.wait && b.kind !== 'act') return usage('--wait는 준비 기능에서만 씁니다.');
  let since = 0;
  if (opt.wait) { const e = await events({limit: 0}); if (!e.data) return lost(e); if (!e.data.ok) return refused(e.data); since = e.data.last || 0; }
  const r = await ask({op: 'call', name, args, app: '명령줄'}); if (!r.data) return lost(r); const d = r.data;
  if (!opt.wait || !d.waiting) {
    if (opt.json) json(d);
    else { (d.ok ? print : warn)(d.text); if (d.code === 'BAD_ARGS') warn(`${name}: ${b.tools[name]}`); if (d.ok && b.kind === 'read') warn(`(자료 기준 ${kst(d.dataAt)})`); }
    return exitOf(d);
  }
  warn(d.text);
  const until = now() + 600000, ids = new Set(d.cards || []); let got = null;
  while (ids.size && !got && now() < until) {
    await sleep(3000); const e = await events({since, types: ['card.closed'], limit: 100});
    if (e.data && e.data.code === 'OFF') return refused(e.data);
    if (!e.data || !e.data.ok) continue;
    since = e.data.last; got = e.data.events.find(x => ids.has(x.card)) || null;
  }
  const status = got ? got.status : 'timeout', say = CARD_SAY[status] || CARD_SAY.err, more = got && got.items && got.items[0].sub;
  if (opt.json) json({...d, ok: status === 'done', status, text: say, ...(got && got.items ? {items: got.items} : {})}); else print(say + (more ? '\n' + more : ''));
  return status === 'done' ? 0 : 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] === 'mcp') runMcp(process.argv.slice(3)); else cliMain(process.argv.slice(2)).then(c => { process.exitCode = c; });
}
