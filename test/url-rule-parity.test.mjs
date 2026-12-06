import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

// 열어도 되는 주소 기준은 한 곳(work/detail-pane.js 의 paneUrlSafe)에 두고, 따로 도는 수집기만 같은 기준을 한 번 더 적는다.
const read = p => readFileSync(new URL('../src/live/' + p, import.meta.url), 'utf8');
const pane = read('wc/work/detail-pane.js'), collector = read('collector.browser.js'), chat = read('wc/chat/tools-more.js');
const fnSrc = pane.slice(pane.indexOf('  function paneUrlSafe('), pane.indexOf('  function openUrl('));

function load() {
  const ctx = {URL, location: {origin: 'https://gw.example.or.kr', href: 'https://gw.example.or.kr/?gw-view=home#/'}};
  vm.createContext(ctx); vm.runInContext(fnSrc + '\nthis.paneUrlSafe = paneUrlSafe;', ctx);
  return ctx.paneUrlSafe;
}

test('paneUrlSafe: 그룹웨어·Amaranth·내부 Synap 주소만 통과하고 나머지는 빈 값', () => {
  const safe = load();
  assert.equal(safe('/mail/api/mail002A31?k=1'), 'https://gw.example.or.kr/mail/api/mail002A31?k=1');
  assert.equal(safe('https://big.amaranth10.co.kr/f/1'), 'https://big.amaranth10.co.kr/f/1');
  assert.equal(safe('http://10.1.2.3:8080/SynapDocViewServer/view'), 'http://10.1.2.3:8080/SynapDocViewServer/view');
  for (const bad of ['javascript:alert(1)', 'data:text/html,x', 'https://evil.example.com/', 'http://10.1.2.3/other', 'https://u:p@gw.example.or.kr/', 'http://big.amaranth10.co.kr/f/1']) assert.equal(safe(bad), '', bad);
});

test('수집기의 첨부 미리보기 주소 검사와 같은 기준이다', () => {
  const rules = src => ({amaranth: src.includes(String.raw`/^https:\/\/(?:[a-z0-9-]+\.)*amaranth10\.co\.kr$/i`), synap: src.includes(String.raw`/^http:\/\/10\.\d+\.\d+\.\d+(?::\d+)?$/i`) && /SynapDocViewServer\/i\.test/.test(src), creds: /username \|\| [\w.]*password|!p\.username && !p\.password/.test(src)});
  assert.deepEqual(rules(fnSrc), {amaranth: true, synap: true, creds: true});
  assert.deepEqual(rules(collector), {amaranth: true, synap: true, creds: true});
});

test('비서 대화의 대용량 첨부 링크도 같은 기준(paneUrlSafe)을 쓴다', () => {
  assert.match(chat, /paneUrlSafe\(f\.href\)/);
  assert.doesNotMatch(chat, /amaranth10\\\.co\\\.kr/);
});
