// GW 비서 · 설정 옮기기(내보내기/가져오기) 순수 함수. 다른 PC·브라우저로 "내 설정"만 파일로 옮긴다.
// 원칙: 허용 목록(화이트리스트)에 있는 키만 담고 읽는다 / 키·비밀번호·로그인 정보·그룹웨어 자료는 담지 않는다 /
//       가져올 때는 형식을 검증하고 어떤 항목이 바뀌는지 먼저 알려 준다(이 모듈은 계산만 하고 저장하지 않는다).
// 이 파일은 briefing.mjs 뒤에 이어 붙어 한 범위로 번들되므로 import 없이, 이름은 setx* 접두를 쓴다.

import {favClean, favMerge} from './fav-model.mjs';

export const SETX_VERSION = 1;
export const SETX_KIND = 'bwyf-gw-bisu-settings';

// 사람이 알아볼 이름. 여기 없는 설정(seenVersion, tourDone, noticeAck, fabTip*, palRecent, paneWidth 등)은 PC마다 다른 값이라 옮기지 않는다.
export const SETX_LABELS = {
  roles: '내 담당 문서 업무', urgentWords: '내 긴급 키워드', rel: '내 일로/목록에서 뺀 지정', refreshMin: '자동 새로고침', notify: '긴급 업무 알림',
  fontSize: '글자 크기', font: '글꼴', theme: '화면 색', budget: '예산 관심 사업', budgetGroups: '예산 사업 그룹', mailCount: '받은메일 읽는 수', days: '조회 기간',
  gcal: '구글 일정(계정·캘린더·색)', navMore: '왼쪽 메뉴 더보기', favLinks: '즐겨찾기', chatSave: '대화 기록 저장', chatChips: '추천 질문 표시', notifyHours: '알림 받는 시간', notifyOff: '끈 알림 종류',
  aiTeam: '에이전트 팀', aiTeamReview: '에이전트 팀 답 검토', aiTeamMax: '질문당 AI 호출 한도', aiLead: '조정·정리·검토 담당 AI', aiWorker: '전문 담당 AI', aiLeadTier: '정리·검토 모델 등급',
  startView: '처음 열 화면', density: '화면 밀도', homeHide: '홈에서 숨긴 구역', workStart: '근무 시작 시각', workEnd: '근무 종료 시각', teamDeptScope: '근태 일정 표시 부서', attBinders: '근태 신청 기록물철',
  autoUpdate: '자동 업데이트', readMarkConfirm: '읽음 처리 전에 묻기', draftBudgetBreak: '예산과목 줄 나눔', draftSqueeze: '넘치는 줄 자간 맞춤', goodsTidy: '품의서 칸 너비·밑줄', resultPlanValues: '결과보고 금액·인원 처음 값', toolShare: '다른 AI 도구에서 쓰기', singleKeyShortcuts: '키보드 단축키', navOrder: '왼쪽 메뉴 순서', navHidden: '숨긴 메뉴',
};
/** 구역 표시에 쓰는 키(homeHide:chat 포함)의 이름. */
export const setxLabel = k => k === 'homeHide:chat' ? '홈 비서 대화창' : k === 'homeHide:rest' ? '홈에 보일 구역' : SETX_LABELS[k] || k;
const SETX_LIMITS = {str: 300, list: 200};

const setxPlain = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const setxStr = (v, n = SETX_LIMITS.str) => typeof v === 'string' ? v.slice(0, n) : '';
const setxBool = v => typeof v === 'boolean';
const setxNum = v => typeof v === 'number' || (typeof v === 'string' && !!v.trim());
const setxCalId = v => typeof v === 'string' && v.length <= 200 && /^[A-Za-z0-9._#+\-]+@[A-Za-z0-9._\-]+$/.test(v);
const setxColor = v => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);

// 각 키의 검증·정리 규칙. 정리된 값을 돌려주고, 형식이 맞지 않으면 undefined(= 건너뜀).
const SETX_RULES = {
  roles: v => setxPlain(v) && ['deptReceiver', 'distributor', 'sender'].every(k => v[k] === undefined || setxBool(v[k])) ? Object.fromEntries(['deptReceiver', 'distributor', 'sender'].filter(k => setxBool(v[k])).map(k => [k, v[k]])) : undefined,
  urgentWords: v => Array.isArray(v) && v.every(x => typeof x === 'string') ? v.filter(x => x.trim()).map(x => x.trim().slice(0, 40)).slice(0, 50) : undefined,
  rel: v => {
    if (!setxPlain(v)) return undefined;
    const lst = a => {
      if (a === undefined) return [];
      if (!Array.isArray(a) || a.some(q => !setxPlain(q) || !['key', 'kind', 'sender'].includes(q.t) || typeof q.v !== 'string' || (q.label !== undefined && typeof q.label !== 'string') || (q.at !== undefined && (typeof q.at !== 'number' || !Number.isFinite(q.at))))) return undefined;
      return a.slice(0, SETX_LIMITS.list).map(q => ({t: q.t, v: q.v, ...(q.label !== undefined ? {label: q.label} : {}), ...(q.at !== undefined ? {at: q.at} : {})}));
    };
    const mute = lst(v.mute), mine = lst(v.mine);
    return mute && mine ? {mute, mine} : undefined;
  },
  refreshMin: v => setxNum(v) && [0, 3, 5, 10, 30].includes(Number(v)) ? Number(v) : undefined,
  notify: v => setxBool(v) ? v : undefined,
  fontSize: v => ['s', 'm', 'l', 'xl'].includes(v) ? v : undefined,
  font: v => ['noto', 'pretendard', 'kopub'].includes(v) ? v : undefined,
  theme: v => ['light', 'dark'].includes(v) ? v : undefined,
  budget: v => Array.isArray(v) && v.every(b => setxPlain(b) && typeof b.project === 'string' && /^[A-Za-z0-9가-힣]+$/.test(b.project)) ? v.map(b => ({project: b.project, filter: setxStr(b.filter, 60), label: setxStr(b.label, 60), ...(typeof b.h === 'string' && b.h ? {h: setxStr(b.h, 60), hn: setxStr(b.hn, 60)} : {}), ...(typeof b.group === 'string' && b.group.trim() ? {group: b.group.trim().slice(0, 24)} : {})})) : undefined,
  budgetGroups: v => Array.isArray(v) && v.every(x => typeof x === 'string') ? [...new Set(v.map(x => x.trim().slice(0, 24)).filter(Boolean))].slice(0, 30) : undefined,
  mailCount: v => setxNum(v) && [50, 100, 200].includes(Number(v)) ? Number(v) : undefined,
  days: v => setxNum(v) && Number.isInteger(Number(v)) && Number(v) >= 1 && Number(v) <= 120 ? Number(v) : undefined,
  navMore: v => setxBool(v) ? v : undefined,
  favLinks: v => Array.isArray(v) ? favClean(v) : undefined,
  startView: v => ['home', 'today', 'calendar', 'attendance', 'budget', 'approval', 'last'].includes(v) ? v : undefined,
  density: v => ['normal', 'compact'].includes(v) ? v : undefined,
  homeHide: v => Array.isArray(v) && v.every(x => typeof x === 'string') ? [...new Set(v.filter(x => ['live', 'signals', 'budget', 'today', 'resources', 'leave', 'weather', 'policy', 'news', 'chat'].includes(x)))] : undefined,
  workStart: v => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : undefined,
  attBinders: v => Array.isArray(v) && v.every(x => typeof x === 'string') ? [...new Set(v.map(x => x.trim()).filter(x => /^[^()\s][^()]{0,28}$/.test(x)))].slice(0, 6) : undefined,
  workEnd: v => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : undefined,
  teamDeptScope: v => {
    if (!setxPlain(v) || !['mine', 'all', 'pick'].includes(v.mode)) return undefined;
    if (v.mode !== 'pick') return {mode: v.mode, depts: []};
    if (!Array.isArray(v.depts) || v.depts.some(x => typeof x !== 'string')) return undefined;
    return {mode: 'pick', depts: [...new Set(v.depts.map(x => x.trim()).filter(x => x && x.length <= 30))].sort((a, b) => a.localeCompare(b, 'ko')).slice(0, 30)};
  },
  chatSave: v => setxBool(v) ? v : undefined,
  autoUpdate: v => setxBool(v) ? v : undefined,
  readMarkConfirm: v => setxBool(v) ? v : undefined,
  draftBudgetBreak: v => ['item', 'auto'].includes(v) ? v : undefined,
  draftSqueeze: v => setxBool(v) ? v : undefined,
  goodsTidy: v => setxBool(v) ? v : undefined,
  resultPlanValues: v => ['blank', 'plan'].includes(v) ? v : undefined,
  toolShare: v => ['off', 'summary', 'full'].includes(v) ? v : undefined,
  singleKeyShortcuts: v => setxBool(v) ? v : undefined,
  navOrder: v => Array.isArray(v) ? v.filter((x, i) => typeof x === 'string' && /^[a-z]{2,20}$/.test(x) && v.indexOf(x) === i).slice(0, 20) : undefined,
  navHidden: v => Array.isArray(v) ? v.filter((x, i) => typeof x === 'string' && /^[a-z]{2,20}$/.test(x) && v.indexOf(x) === i).slice(0, 20) : undefined,
  chatChips: v => setxBool(v) ? v : undefined,
  notifyHours: v => ['always', 'work'].includes(v) ? v : undefined,
  aiTeam: v => ['auto', 'always', 'off'].includes(v) ? v : undefined,
  aiTeamReview: v => setxBool(v) ? v : undefined,
  aiTeamMax: v => setxNum(v) && [4, 6, 8, 12].includes(Number(v)) ? Number(v) : undefined,
  aiLead: v => ['auto', 'gemini', 'openai', 'claude'].includes(v) ? v : undefined,
  aiWorker: v => ['auto', 'gemini', 'openai', 'claude'].includes(v) ? v : undefined,
  aiLeadTier: v => ['smart', 'fast'].includes(v) ? v : undefined,
  notifyOff: v => Array.isArray(v) && v.every(x => typeof x === 'string') ? [...new Set(v.filter(x => ['urgent', 'todo', 'auto'].includes(x)))] : undefined,
  gcal: v => {
    if (!setxPlain(v)) return undefined;
    const out = {};
    if (v.email !== undefined) { if (!setxCalId(v.email)) return undefined; out.email = v.email; }
    const cals = v.cals !== undefined ? v.cals : (Array.isArray(v.extra) ? v.extra.map(id => ({id})) : v.extra === undefined ? [] : undefined);
    if (!Array.isArray(cals)) return undefined;
    const seen = new Set(); out.cals = [];
    for (const x of cals) {
      if (!setxPlain(x) || !setxCalId(x.id)) return undefined;
      if (seen.has(x.id)) continue; seen.add(x.id);
      out.cals.push({id: x.id, color: setxColor(x.color) ? x.color.toLowerCase() : '', name: setxStr(x.name, 30)});
    }
    out.cals = out.cals.slice(0, 12);
    if (['WEEK', 'MONTH', 'AGENDA'].includes(v.mode)) out.mode = v.mode;
    if (Number.isFinite(v.h) && v.h >= 520 && v.h <= 3600) out.h = Math.round(v.h);
    for (const k of ['wrap', 'together', 'embed']) if (v[k] === true) out[k] = true;
    if (Array.isArray(v.off)) { const off = [...new Set(v.off.filter(id => out.cals.some(c => c.id === id)))]; if (off.length) out.off = off; }
    if (typeof v.newCal === 'string' && out.cals.some(c => c.id === v.newCal)) out.newCal = v.newCal;
    if (setxPlain(v.layers)) { const ids = new Set([out.email, ...out.cals.map(c => c.id)]); const ly = {}; for (const k of ['attend', 'personal']) if (typeof v.layers[k] === 'string' && ids.has(v.layers[k])) ly[k] = v.layers[k]; if (Object.keys(ly).length) out.layers = ly; }
    return out;
  },
};
export const SETX_KEYS = Object.keys(SETX_RULES);

// 설정 화면 구역별 '기본값과 다른 설정' 세기와 구역 기본값 복원(v1.63). 'homeHide:chat'은 홈 비서 대화창, 'homeHide:rest'는 나머지 구역.
export const SETX_SECTIONS = {
  basic: ['fontSize', 'font', 'theme', 'startView', 'workStart', 'workEnd', 'teamDeptScope', 'notify', 'roles'],
  work: ['urgentWords', 'homeHide:rest', 'navOrder', 'navHidden', 'density', 'refreshMin', 'mailCount', 'attBinders', 'notifyOff', 'notifyHours', 'draftBudgetBreak', 'draftSqueeze', 'goodsTidy', 'resultPlanValues', 'readMarkConfirm', 'singleKeyShortcuts', 'autoUpdate'],
  ai: ['homeHide:chat', 'chatChips', 'chatSave', 'toolShare', 'aiTeam', 'aiTeamReview', 'aiTeamMax', 'aiLead', 'aiWorker', 'aiLeadTier'],
};
const SETX_DEFAULT = {navOrder: [], navHidden: [], roles: [], urgentWords: [], refreshMin: 5, mailCount: 100, startView: 'home', density: 'normal', 'homeHide:rest': [], 'homeHide:chat': true, workStart: '09:00', workEnd: '18:00', teamDeptScope: {mode: 'mine', depts: []}, attBinders: [], chatChips: true, chatSave: true, fontSize: 'm', font: 'noto', theme: 'light', notify: false, notifyOff: [], notifyHours: 'always', autoUpdate: true, readMarkConfirm: true, draftBudgetBreak: 'item', draftSqueeze: true, goodsTidy: true, resultPlanValues: 'blank', toolShare: 'off', singleKeyShortcuts: true, aiTeam: 'auto', aiTeamReview: true, aiTeamMax: 8, aiLead: 'auto', aiWorker: 'auto', aiLeadTier: 'smart'};
const setxNorm = (st, k) => {
  const s = setxPlain(st) ? st : {};
  if (k === 'roles') return Object.keys(setxPlain(s.roles) ? s.roles : {}).filter(x => s.roles[x] === true).sort();
  if (k === 'homeHide:rest') return (Array.isArray(s.homeHide) ? s.homeHide : []).filter(x => x !== 'chat').sort();
  if (k === 'homeHide:chat') return Array.isArray(s.homeHide) ? s.homeHide.includes('chat') : SETX_DEFAULT[k];
  if (k === 'teamDeptScope') return SETX_RULES.teamDeptScope(s.teamDeptScope) || SETX_DEFAULT[k];
  if (k === 'urgentWords' || k === 'attBinders' || k === 'notifyOff' || k === 'navOrder' || k === 'navHidden') return Array.isArray(s[k]) ? s[k].filter(Boolean) : [];
  if (k === 'refreshMin' || k === 'mailCount' || k === 'aiTeamMax') return s[k] === undefined ? SETX_DEFAULT[k] : Number(s[k]);
  if (typeof SETX_DEFAULT[k] === 'boolean') return s[k] === undefined ? SETX_DEFAULT[k] : s[k] === true || (SETX_DEFAULT[k] && s[k] !== false);
  return s[k] === undefined ? SETX_DEFAULT[k] : s[k];
};
/** 구역에서 기본값과 다른 설정 키 목록. */
export function setxSectionChanged(settings, sec) {
  return (SETX_SECTIONS[sec] || []).filter(k => JSON.stringify(setxNorm(settings, k)) !== JSON.stringify(SETX_DEFAULT[k]));
}
/** 구역을 기본값으로 되돌린 뒤의 설정 조각(patch). undefined 값은 '그 키를 지운다'는 뜻. 다른 구역·다른 키는 건드리지 않는다. */
export function setxSectionReset(settings, sec) {
  const s = setxPlain(settings) ? settings : {}, patch = {};
  for (const k of setxSectionChanged(s, sec)) {
    if (k === 'homeHide:rest') patch.homeHide = (Array.isArray(patch.homeHide) ? patch.homeHide : (Array.isArray(s.homeHide) ? s.homeHide : [])).filter(x => x === 'chat');
    else if (k === 'homeHide:chat') { const cur = Array.isArray(patch.homeHide) ? patch.homeHide : (Array.isArray(s.homeHide) ? s.homeHide : []); patch.homeHide = cur.includes('chat') ? cur : [...cur, 'chat']; }
    else if (['roles', 'urgentWords', 'attBinders', 'notifyOff', 'navOrder', 'navHidden'].includes(k)) patch[k] = k === 'roles' ? {} : [];
    else patch[k] = ['teamDeptScope', 'chatChips', 'chatSave', 'autoUpdate', 'readMarkConfirm', 'draftBudgetBreak', 'draftSqueeze', 'goodsTidy', 'resultPlanValues', 'toolShare', 'singleKeyShortcuts', 'notifyHours', 'aiTeam', 'aiTeamReview', 'aiTeamMax', 'aiLead', 'aiWorker', 'aiLeadTier'].includes(k) ? undefined : SETX_DEFAULT[k];
  }
  return patch;
}

/** 현재 설정에서 옮길 항목만 골라 파일 내용(JSON 문자열)을 만든다. */
export function setxBuild(settings, {version = '', now = new Date()} = {}) {
  const src = setxPlain(settings) ? settings : {};
  const data = {};
  for (const k of SETX_KEYS) {
    if (src[k] === undefined) continue;
    const v = SETX_RULES[k](src[k]);
    if (v !== undefined) data[k] = v;
  }
  return JSON.stringify({kind: SETX_KIND, format: SETX_VERSION, app: version, exportedAt: new Date(now).toISOString(), settings: data}, null, 2);
}

/** 파일 이름: GW비서_설정_YYYY-MM-DD.json (한국 시간 기준). */
export function setxFileName(now = new Date()) {
  const kst = new Date(new Date(now).getTime() + 9 * 3600 * 1000);
  return `GW비서_설정_${kst.toISOString().slice(0, 10)}.json`;
}

const setxSame = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * 파일 내용을 검사해 가져올 값과 바뀌는 항목을 계산한다.
 * 반환: {ok:false, error} 또는 {ok:true, patch, changed:[{key,label}], same:[label], skipped:[label], exportedAt}
 * patch는 현재 설정에 덮어쓸 값(허용 키만, 검증을 통과한 것만)이다.
 */
export function setxParse(text, current = {}) {
  let doc;
  try { doc = JSON.parse(String(text)); } catch { return {ok: false, error: 'JSON 파일이 아닙니다. GW 비서에서 내보낸 설정 파일을 선택하세요.'}; }
  if (!setxPlain(doc) || doc.kind !== SETX_KIND) return {ok: false, error: 'GW 비서 설정 파일이 아닙니다.'};
  if (!Number.isInteger(doc.format) || doc.format < 1) return {ok: false, error: '파일 형식 정보가 없습니다.'};
  if (doc.format > SETX_VERSION) return {ok: false, error: '더 새로운 버전에서 내보낸 파일입니다. 이 PC의 GW 비서를 먼저 최신으로 업데이트하세요.'};
  if (!setxPlain(doc.settings)) return {ok: false, error: '설정 내용이 비어 있습니다.'};
  const cur = setxPlain(current) ? current : {};
  const patch = {}, changed = [], same = [], skipped = [];
  for (const k of SETX_KEYS) {
    if (!(k in doc.settings)) continue;
    let v = SETX_RULES[k](doc.settings[k]);
    if (k === 'favLinks' && v) v = favMerge(cur.favLinks, v); // 즐겨찾기는 지금 목록에 더한다(옛 파일이 새로 담은 것을 지우지 않게)
    if (v === undefined) { skipped.push(SETX_LABELS[k]); continue; }
    patch[k] = v;
    // 현재 값도 같은 규칙으로 정리해 비교한다(없으면 기본값과 다름으로 본다).
    const before = cur[k] === undefined ? undefined : SETX_RULES[k](cur[k]);
    (setxSame(before, v) ? same : changed).push(setxSame(before, v) ? SETX_LABELS[k] : {key: k, label: SETX_LABELS[k] + (k === 'favLinks' ? '(지금 목록에 더함)' : '')});
  }
  // 화면에서 고를 때와 같은 규칙: 종료는 시작보다 1시간 이상 늦어야 한다. 맞지 않으면 둘 다 그대로 둔다.
  if ('workStart' in patch || 'workEnd' in patch) {
    const min = (k, d) => { const t = patch[k] ?? SETX_RULES[k](cur[k]) ?? d; return +t.slice(0, 2) * 60 + +t.slice(3); };
    if (min('workEnd', '18:00') - min('workStart', '09:00') < 60) for (const k of ['workStart', 'workEnd']) if (k in patch) {
      delete patch[k]; skipped.push(SETX_LABELS[k]);
      const c = changed.findIndex(x => x.key === k), s = same.indexOf(SETX_LABELS[k]); if (c >= 0) changed.splice(c, 1); if (s >= 0) same.splice(s, 1);
    }
  }
  if (!Object.keys(patch).length) return {ok: false, error: '가져올 수 있는 설정이 없습니다.'};
  return {ok: true, patch, changed, same, skipped, exportedAt: typeof doc.exportedAt === 'string' ? doc.exportedAt : ''};
}
