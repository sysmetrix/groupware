// 시험 도우미: core/storage.js 의 LS(브라우저 저장소 창구) 원문. 조각을 따로 떼어 vm 에서 돌리는 시험은
// 이 원문을 코드 앞에 붙인다. 같은 vm 문맥에 여러 번 붙여도 되도록 const 를 var 로 바꾼다. LS 는 실행 때 문맥의 localStorage 를 쓴다.
import {readFileSync} from 'node:fs';

const src = readFileSync(new URL('../../src/live/wc/core/storage.js', import.meta.url), 'utf8');
const m = src.match(/  const LS = \{[\s\S]*?\n  \};/);
if (!m) throw new Error('core/storage.js 에서 LS 를 찾지 못했습니다');
export const LS_SRC = m[0].replace('const LS', 'var LS');
