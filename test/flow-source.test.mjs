import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
const code = readFileSync('src/live/wc/core/views.js','utf8');
const source = new Function(code.slice(code.indexOf('function flowSource('),code.indexOf('async function flowPrepare(')) + ';return flowSource')();
const origin = 'https://example.org';
test('원본 결재 문서만 정규화하고 다른 호스트·잘못된 키는 거른다', () => {
  const url = '/#popup?callComp=UCAP001&diKeyCode=123&tiKeyCode=987';
  assert.equal(source(url,'제목',origin).k,'u:123');
  assert.equal(source('https://other.example'+url,'',origin),null);
  assert.equal(source(url.replace('123','bad'),'',origin),null);
  assert.equal(source(url.replace('UCAP001','draft'),'',origin),null);
});
test('메일 식별자와 편지함은 보존하고 작성창은 제외한다', () => {
  const url = '/#/popup?muid=12&boxName=INBOX';
  assert.equal(source(url,'제목',origin).k,'mail:INBOX:12');
  assert.equal(source(url+'&mailKind=re','',origin),null);
});
