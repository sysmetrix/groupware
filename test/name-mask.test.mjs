import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createNameMask} from '../src/live/chat-llm.mjs';
import {litePolicy, liteManifest, liteGuideHtml} from '../scripts/lite-build.mjs';
import {fileURLToPath} from 'node:url';
import {evaluatePolicy} from '../scripts/live-build.mjs';
import {featureAllowed} from '../src/live/governance-model.mjs';

// 이름은 모두 지어낸 것이다.
const STAFF = ['홍가람', '남도윤', '표민', '여성청소년센터(업무용)'];
const back = (m, s) => m.restore(s);

test('이름 가리기: 직원 이름을 표시로 바꾸고 그대로 되돌린다', () => {
  const m = createNameMask(STAFF), text = '홍가람 대리와 남도윤이 결재중(홍가람). 표민 확인';
  const sent = m.mask(text);
  assert.doesNotMatch(sent, /홍가람|남도윤|표민/);
  assert.equal(sent, 'NAME_01 대리와 NAME_02이 결재중(NAME_01). NAME_03 확인');
  assert.equal(back(m, sent), text);
  assert.equal(m.mask('남도윤 내일 뭐 해?'), 'NAME_02 내일 뭐 해?', '같은 사람은 같은 표시');
});

test('이름 가리기: 호칭이 붙은 외부인 이름도 가리고, 흔한 업무 낱말은 둔다', () => {
  const m = createNameMask([]);
  assert.equal(m.mask('강서준 님과 문하윤 강사 참석'), 'NAME_01 님과 NAME_02 강사 참석');
  assert.doesNotMatch(m.mask('남궁 씨, 표진우씨가, 여도현 님께 전달'), /표진우|여도현/);
  assert.equal(m.mask('담당자 팀장, 전략 실장, 기획팀장, 선생님 안내'), '담당자 팀장, 전략 실장, 기획팀장, 선생님 안내');
});

test('이름 가리기: 답의 조사는 이름 받침에 맞추고, 나눠 받는 중의 조각은 감춘다', () => {
  const m = createNameMask(['홍가람', '남도우']);
  m.mask('홍가람 남도우');
  assert.equal(back(m, 'NAME_01는 NAME_02이 NAME_01를 NAME_02과 NAME_01로'), '홍가람은 남도우가 홍가람을 남도우와 홍가람으로');
  assert.equal(back(m, 'NAME_2이랑 NAME_09'), '남도우이랑 NAME_09', '조사가 아니면 두고, 모르는 표시는 그대로');
  assert.equal(m.restore('확인: NAME_0', true), '확인: ');
  assert.equal(m.restore('확인: NAM', true), '확인: ');
  assert.equal(m.restore('확인: NAME_01', true), '확인: ');
  assert.equal(m.restore('확인: NAME_01 ', true), '확인: 홍가람 ');
});

test('이름 가리기: 요청·응답 전체를 바꾸되 그림과 서명 값은 건드리지 않는다', () => {
  const m = createNameMask(['홍가람']);
  const body = {contents: [{parts: [{text: '홍가람 일정'}, {inlineData: {mimeType: 'image/png', data: 'abc'}}, {functionResponse: {name: 'get_staff_status', response: {rows: [['홍가람', '연차']]}}}]}]};
  const sent = m.maskDeep(body);
  assert.doesNotMatch(JSON.stringify(sent), /홍가람/);
  assert.deepEqual(sent.contents[0].parts[1], body.contents[0].parts[1]);
  assert.equal(body.contents[0].parts[0].text, '홍가람 일정', '원본은 바꾸지 않는다');
  const answer = m.restoreDeep({candidates: [{content: {parts: [{functionCall: {name: 'get_staff_status', args: {name: 'NAME_01'}}, thoughtSignature: 'NAME_01'}]}}]});
  assert.equal(answer.candidates[0].content.parts[0].functionCall.args.name, '홍가람');
  assert.equal(answer.candidates[0].content.parts[0].thoughtSignature, 'NAME_01');
});

test('이름 가리기: 뒤 문장에서 알게 된 이름은 앞 문장에서도 가리고, 명단의 덧붙은 표시는 떼고 쓴다', () => {
  const m = createNameMask(['홍가람A', '남도윤(휴직)']);
  assert.deepEqual(m.maskDeep(['문하윤 일정 알려줘', '문하윤 님 참석, 홍가람, 남도윤']), ['NAME_01 일정 알려줘', 'NAME_01 님 참석, NAME_02, NAME_03']);
});

test('AI로 나가는 본문은 모두 가림을 거친다', async () => {
  const ai = await readFile(new URL('../src/live/wc/chat/ai.js', import.meta.url), 'utf8');
  const engine = await readFile(new URL('../src/live/wc/chat/engine.js', import.meta.url), 'utf8');
  const sends = [ai, engine].join('\n').split('\n').filter(l => /op: 'request'|fetch\(`\$\{AI_HOST\}\/models\/|fetch\(url, \{method: body/.test(l));
  assert.equal(sends.length, 6, '보내는 곳이 늘면 가림을 붙이고 이 수를 고친다');
  for (const line of sends.filter(l => /body/.test(l))) assert.match(line, /out\.body/, line.trim().slice(0, 80));
});

test('AI 끈 배포판: AI·구글 일정·외부 연결을 끄고 접속 권한을 뺀다', () => {
  const {ok, value: policy} = evaluatePolicy(litePolicy());
  assert.equal(ok, true);
  for (const f of ['aiAssistant', 'googleCalendar', 'externalConn']) assert.equal(featureAllowed(policy, f), false, f);
  assert.equal(featureAllowed(policy, 'briefing'), true);
  const m = liteManifest({name: 'GW 비서', options_page: 'agent-hub.html', optional_host_permissions: ['https://*/*'], host_permissions: ['https://calendar.google.com/*', 'https://api.openai.com/*', 'https://api.anthropic.com/*', 'https://generativelanguage.googleapis.com/*', 'https://gw.bwyf.or.kr/*']});
  assert.deepEqual(m.host_permissions, ['https://gw.bwyf.or.kr/*']);
  assert.equal('optional_host_permissions' in m || 'options_page' in m, false);
});

test('안내서: 그림까지 담은 파일 하나가 되고, 앱이 여는 주소와 같은 곳에 게시된다', async () => {
  const html = await liteGuideHtml(fileURLToPath(new URL('../src/pages', import.meta.url)));
  assert.doesNotMatch(html, /src="img\//);
  assert.equal(html.match(/data:image\/jpeg;base64,/g).length, 8);
  assert.match(await readFile(new URL('../src/live/wc/core/overlays.js', import.meta.url), 'utf8'), /const guideLink = [^\n]*sysmetrix\.github\.io\/groupware\/guide\.html/);
  for (const f of ['../src/live/wc/safety/governance.js', '../src/live/wc/core/overlays.js']) assert.match(await readFile(new URL(f, import.meta.url), 'utf8'), /\$\{guideLink\(/);
});
