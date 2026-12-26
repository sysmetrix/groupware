// 조각을 따로 떼어 돌리는 시험에 넣어 주는 화면 부품. 흉내가 아니라 core/shell.js 의 실제 코드를 그대로 쓴다.
import fs from 'node:fs';
import vm from 'node:vm';

const shell = fs.readFileSync(new URL('../../src/live/wc/core/shell.js', import.meta.url), 'utf8');
const src = (shell.match(/ {2}const segBar = .*\n/) || [''])[0];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
export const segBar = vm.runInNewContext(src + '\nsegBar', {esc});
