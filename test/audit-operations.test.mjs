import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {setxBuild, setxFileName, setxParse} from '../src/live/settings-transfer.mjs';
import {handlerOf} from './lib/handlers.mjs';
import {LS_SRC} from './lib/storage.mjs';
import * as attModel from '../src/live/attendance-model.mjs';

const source = name => readFileSync(new URL(`../src/live/wc/${name}.js`, import.meta.url), 'utf8');
const use = (name, names, globals) => vm.runInNewContext(`${LS_SRC}\n${source(name)}\n;({${names}})`, {
  pgh: (title, subtitle, tools) => `<h1>${title}</h1>${subtitle || ''}${tools || ''}`,
  esc: v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`),
  ic: () => '', currentKey: 'me', getUserKey: () => 'me', ...globals,
});

test('attendance separates checks, original record and monthly export', () => {
  const S = {raw:{data:{attendance:{requestUrl:'/apply'}}}, a:{actions:[{type:'attendance', ref:{date:'20261102'}}]},
    att:{month:'202611', rows:[{date:'20261102', result:'정상'}], day:'20261102', lvOpen:true}};
  const {vAttendance} = use('attendance/attendance', 'vAttendance', {S, today:()=> '2026-11-24',
    natLine: k => `<div data-bar="${k}"></div>`, R:{...attModel, kstNow:()=> ({y:2026,m:11,d:24}), appInfoLine:()=> ''}, hm4:String, fmtDays:String, mins:String,
    ymd8:String, workHoursView:()=>'', workHoursToDate:()=>null, tip:t=>t, myAppInfos:()=> [], WD:[], actionRow:()=> '<button data-act="markDone">완료 처리</button>'});
  const html = vAttendance();
  for (const label of ['오늘 근태', '연차 잔여', '시간외·휴일근무 지문 확인', '내 근태 달력', '올해 연차·휴가 사용 내역']) assert.ok(html.includes(`aria-label="${label}"`), label);
  assert.match(html, /완료 처리.*근무함[\s\S]*그룹웨어 근태 기록은 바뀌지 않습니다/); // v1.65: 완료 처리 = 근무함, 그룹웨어는 그대로
  assert.match(html, /그룹웨어 근태 상태 정상/);
  assert.match(html, /data-bar="attendance"/); // 근태신청·근무시간 현황은 그룹웨어 기능 줄로 옮겼다(v1.265)
  assert.match(html, /data-act="csvAtt"[^>]*>이 달 근태 CSV 저장/);
  S.att.busy = true;
  assert.doesNotMatch(vAttendance(), /data-act="csvAtt"|그룹웨어 근태 상태 정상/);
});

test('근태 달력은 여러 근태를 표시하고 같은 날은 시작 시각 순으로 둔다', () => {
  const S = {raw:{data:{attendance:{requestUrl:'/apply'}}}, a:{actions:[]}, att:{month:'202612', rows:[{date:'20261201', result:'미인정', item:'관내출장', leave:'2113'}], day:'20261201'}};
  const entries = [{item:'관내출장', time:'09:30~17:00'}, {item:'연장근무', time:'18:00~21:00'}];
  const {vAttendance} = use('attendance/attendance', 'vAttendance', {S, today:()=> '2026-12-09',
    R:{...attModel, kstNow:()=> ({y:2026,m:12,d:9}), appInfoLine:i=>i?.time || ''}, hm4:String, fmtDays:String, mins:String,
    ymd8:String, workHoursView:()=>'', workHoursToDate:()=>null, tip:t=>t, myAppInfos:d=>d === '20261201' ? entries : [],
    appInfoHtml:a=>a.map(i=>`${i.item} ${i.time}`).join(' / '), WD:[], appsReady:()=>true});
  const html = vAttendance();
  const cell = html.match(/<div class="c [^\"]*" role="button"[^>]*data-v="20261201"[\s\S]*?<\/div><\/div>/)?.[0] || '';
  assert.match(cell, /class="att-cell-name">연장근무<\/span><span class="att-cell-time">18:00~21:00/);
  assert.match(cell, /관내출장[\s\S]*09:30~17:00[\s\S]*연장근무[\s\S]*18:00~21:00/);
  assert.match(html, /class="att-day-preview"[\s\S]*att-preview-item[\s\S]*관내출장[\s\S]*09:30~17:00[\s\S]*연장근무[\s\S]*18:00~21:00[\s\S]*att-preview-foot[\s\S]*그룹웨어에서 직접 신청/);
  assert.equal((html.match(/data-act="quickAtt" data-t="leave"/g) || []).length, 2); // 상단 신청 준비 + 날짜 상세 한 곳(예전처럼 둘로 나뉘지 않는다)
  assert.match(html, /class="att-workspace"[\s\S]*class="att-calendar-pane"[\s\S]*class="att-day-preview"/);
  assert.match(html, /class="att-day-preview"[^>]*data-date="20261201"[\s\S]*연장근무/);
  assert.doesNotMatch(source('attendance/attendance'), /addEventListener\('pointerover'/);
  entries.push({item:'외출',time:'10:00~11:00'}, {item:'조퇴',time:'16:00~17:00'}, {item:'연차',time:'09:00~18:00'});
  const multiple = vAttendance();
  const multiCell = multiple.match(/<div class="c [^\"]*" role="button"[^>]*data-v="20261201"[\s\S]*?(?=<div class="c |<\/div>\s*<div class="box)/)?.[0] || '';
  assert.match(multiCell, /연차[\s\S]*관내출장[\s\S]*외출[\s\S]*조퇴[\s\S]*연장근무/); // 시작 시각 순(09:00 연차 → 09:30 관내출장 → 10:00 외출 → 16:00 조퇴 → 18:00 연장근무)
  entries.splice(1);
  const withoutOt = vAttendance();
  assert.match(withoutOt, />관내출장<\/span><span class="att-cell-time">09:30~17:00/);
});

test('recent alert copy is contextual and a cancelled open leaves read state alone', () => {
  let accept = false;
  const writes = [];
  const {NTF, vNotifications, notificationsSearch, openNotification} = use('work/notifications-people', 'NTF,vNotifications,notificationsSearch,openNotification', {
    S:{view:'notifications'}, URL, location:{href:'https://gw.example/'}, openUrl:()=> accept,
    GW:{readAlert:async id => writes.push(id)}, $:()=> ({value:'계약'}), renderMain:()=> {},
  });
  NTF.items = [{id:'a', title:'계약 <검토>', url:'/alert'}];
  notificationsSearch();
  const html = vNotifications();
  assert.match(html, /최근 알림 최대 100건/);
  assert.match(html, /최근 조회 범위에서 검색/);
  assert.match(html, /전체 알림 수가 아닌 조회 범위/);
  assert.match(html, /data-act="copy" data-v="계약 &#60;검토&#62;" aria-label="계약 &#60;검토&#62; 알림 제목 복사">제목 복사/);
  openNotification(0);
  assert.ok(!NTF.items[0].read);
  assert.deepEqual(writes, []);
  accept = true;
  openNotification(0);
  openNotification(0);
  assert.equal(NTF.items[0].read, true);
  assert.deepEqual(writes, ['a']);
});

test('people distinguish global name search from filtering fetched rows', () => {
  const {PEOPLE, vPeople} = use('work/notifications-people', 'PEOPLE,vPeople', {});
  PEOPLE.items = [{name:'김하나', tel:'0123'}];
  let html = vPeople();
  assert.match(html, /for="peopleQuery">그룹웨어 전체에서 직원 이름 검색/);
  assert.match(html, /for="peopleFilter"[^>]*>조회된 이름 검색 결과 표에서만 찾기/);
  assert.match(html, /data-v="0123" aria-label="김하나 전화번호 복사">전화번호 복사/);
  PEOPLE.org = '전략경영실';
  html = vPeople();
  assert.match(html, /전략경영실 구성원/);
  assert.match(html, /for="peopleFilter"[^>]*>선택한 부서 구성원 표에서만 찾기/);
  assert.doesNotMatch(html, /조회된 이름 검색 결과 표에서만 찾기/);
});

test('settings label the allowlisted file and keep destructive actions behind confirmation', async () => {
  const S = {settings:{setAdv:true, theme:'dark', budget:[], ai:{key:'not-exported'}, todos:['not-exported']}};
  const downloads = [], prompts = [];
  const {vSettings, settingsExport, settingsImport} = use('settings/report-settings', 'vSettings,settingsExport,settingsImport', {
    S, window:{}, document:{documentElement:{dataset:{}}}, localStorage:{getItem:()=> null,length:0},
    getPrefix:()=> 'me:', rel:()=> ({mute:[],mine:[]}), VERSION:'1.0', GW:{readOnlyEndpoints:()=> []},
    R:{setxBuild,setxFileName,setxParse}, download:(...v)=> downloads.push(v), toast:()=> {},
    confirm: msg => { prompts.push(msg); return false; },
  });
  const html = vSettings();
  for (const label of ['기본', '업무·홈', '예산', '이 PC에 저장된 자료']) assert.ok(html.includes(`<h2>${label}</h2>`), label);
  assert.match(html, /자료 백업이 아닙니다/);
  assert.match(html, /data-act="setExport">설정만 내보내기 \(JSON\)/);
  assert.match(html, /<section aria-label="위험 구역">(?:(?!<\/section>).)*data-act="resetAll"/s);
  assert.match(handlerOf('resetAll'), /HOME_ACTS\.resetAll = [\s\S]*?cAct\(/);
  settingsExport();
  assert.deepEqual(JSON.parse(downloads[0][1]).settings, {theme:'dark', budget:[]});
  await settingsImport({files:[{size:500, text:async ()=> setxBuild({theme:'light'})}]});
  assert.match(prompts[0], /화면 색.*덮어쓰입니다/s);
  assert.equal(S.settings.theme, 'dark');
});
