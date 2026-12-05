// 시험 도우미: 화면 이벤트 처리기 원문. core/events.js(뼈대 분기)와 영역마다의 <영역>/actions.js(HOME_ACTS 처리기)를
// manifest 순서로 이어 붙여 돌려준다(R1 4b). 처리기 본문을 글자로 확인하는 시험은 이 원문을 읽는다.
import {readFileSync} from 'node:fs';

const WC = new URL('../../src/live/wc/', import.meta.url);

export function handlerFiles() {
  const parts = JSON.parse(readFileSync(new URL('manifest.json', WC), 'utf8')).parts;
  return ['core/events.js', ...parts.filter(p => /(^|\/)actions\.js$/.test(p))];
}

export function handlerSource() {
  return handlerFiles().map(f => readFileSync(new URL(f, WC), 'utf8')).join('\n');
}

/** 한 처리기의 본문(case 줄 또는 HOME_ACTS 등록문 한 덩어리). 없으면 ''. */
export function handlerOf(name, src = handlerSource()) {
  const lines = src.split('\n');
  const i = lines.findIndex(l => new RegExp(`case '${name}':|HOME_ACTS\\.${name} = `).test(l));
  if (i < 0) return '';
  if (/^\s*case '/.test(lines[i])) return lines[i];
  let j = i + 1;
  while (j < lines.length && !(lines[j].trim() && lines[j].search(/\S/) <= 2)) j++;
  return lines.slice(i, lines[j] && lines[j].trim() === '};' ? j + 1 : j).join('\n');
}

/** 화면 조각 전체(manifest 순서) 원문. */
export function wcSource() {
  const parts = JSON.parse(readFileSync(new URL('manifest.json', WC), 'utf8')).parts;
  return parts.map(f => readFileSync(new URL(f, WC), 'utf8')).join('\n');
}

/** 화면 조각 어디서든 HOME_ACTS.name 으로 등록된 처리기가 있는지. */
export function isRegistered(name, src = wcSource()) {
  return new RegExp(`HOME_ACTS\\.${name}\\s*=(?!=)`).test(src);
}

/** core/events.js 의 default 분기: data-act 이름으로 HOME_ACTS 를 부르는 한 줄. */
export function defaultDispatch(src = readFileSync(new URL('core/events.js', WC), 'utf8')) {
  const m = src.match(/default: \{ const h = Object\.hasOwn\(HOME_ACTS, act\) \? HOME_ACTS\[act\] : null; if \(typeof h === 'function'\) return h\(actEl, v, e\); break; \}/);
  return m ? m[0] : '';
}

/**
 * 예전 시험이 switch 안에 넣어 돌리던 "case 줄"을 만든다. 뼈대 case 는 원문 그대로, 등록 처리기는
 * 등록문을 돌려 얻은 처리기를 (el, v, e) 로 부르는 case 로 감싼다(처리기 본문은 원문 그대로 실행된다).
 * 처리기가 돌려주는 값(비동기 처리기의 약속)은 감싼 함수의 반환값이 된다.
 */
export function caseText(name, src = handlerSource()) {
  const h = handlerOf(name, src);
  if (!h) return '';
  if (/^\s*case '/.test(h)) return h;
  return `case '${name}': { const __reg = HOME_ACTS => { ${h}\n return HOME_ACTS; }; const __h = __reg(Object.assign({}, typeof globalThis.HOME_ACTS === 'object' ? globalThis.HOME_ACTS : {})); return __h['${name}'](typeof el === 'undefined' ? undefined : el, typeof v === 'undefined' ? undefined : v, typeof e === 'undefined' ? undefined : e); }`;
}

/** 할 일 화면 원문: todo/todo.js 를 세 파일로 나눈 것(todo.js·editor.js·todo-handlers.js)을 manifest 순서로 이어 붙인다(R1). */
export function todoSource() {
  return ['todo/todo.js', 'todo/editor.js', 'todo/todo-handlers.js'].map(f => readFileSync(new URL(f, WC), 'utf8')).join('\n');
}
