# 에이전트 팀과 여러 AI 회사 연결 (v1.79.0, 2026-12-07)

비서 대화는 한 AI가 61개 도구를 모두 들고 3단계까지 함수 호출로 답하는 구조였다. v1.79.0부터 여러 분야에 걸치거나 계획·점검이 필요한 질문은 역할을 나눈 **에이전트 팀**이 처리하고, AI는 Gemini 하나뿐 아니라 **ChatGPT(OpenAI)·Claude(Anthropic)를 함께 연결**해 역할별로 나눠 쓴다.

설계는 [microsoft/ai-agents-for-beginners](https://github.com/microsoft/ai-agents-for-beginners) 강의의 패턴을 그대로 옮겼다.

| 강의 | 옮긴 것 | 코드 |
| --- | --- | --- |
| 4강 도구 사용 | 담당마다 자기 분야 도구만 준다(61개 → 4~16개). 화면 이동 도구는 팀에 주지 않는다. | `R.TEAM_AGENTS`, `R.teamToolsFor` |
| 7강 계획 설계 | 조정 담당이 목표를 1~3개 하위 작업으로 나누고 담당을 정한다. 구조화된 출력(JSON)으로 받고, 읽지 못하면 낱말 라우터로 기본 계획을 만든다. 모호하면 되묻는다. | `R.teamPlannerSystem`, `R.teamParsePlan`, `R.teamFallbackPlan` |
| 8강 여러 에이전트 | 전문 담당(업무·일정·근태·메일·예산)이 동시에 일하고, 정리 담당이 하나의 답으로 엮는다. 진행 단계를 답 위에 보이고(가시성), 쓰기는 확인 카드에서 사람이 누른다(사람 확인). 한 회사가 막히면 다른 회사가 잇는다(장애 견딤). | `chat/team.js` `chatRunTeam`, `teamTraceHtml`, `R.teamAssign` |
| 9강 메타인지 | 검토 담당이 답을 근거와 비교해 고치고, 빠진 분야가 있으면 한 번 더 계획·조회한다(반복 계획). AI 없이 숫자 근거도 따로 확인한다. | `R.TEAM_REVIEW_SYSTEM`, `R.teamParseReview`, `R.teamGroundCheck` |
| 10강 운영 | 질문당 AI 호출 한도, 단계별 소요 시간·회사·모델 기록. | 설정 `aiTeamMax`, `R.teamTraceSummary` |
| 12강 맥락 설계 | 담당마다 좁은 시스템 지시와 자기 과제만 준다(맥락 혼란·산만 방지). | `R.teamWorkerSystem` |
| 6·18강 신뢰·보안 | 그룹웨어 글은 자료로만, 외부 AI에는 검토된 요약만, 감사 기록(해시 체인)에 단계 남김. | `chatExec`, `CHAT_LLM_SUMMARY`, `logActionRecord` |

## 흐름

```
사용자 질문
  └ engine.js chatSend: 로컬 규칙이 확실한 한 가지 조회·신청이면 기존 길(빠름)
       └ teamWanted(): 설정 '에이전트 팀'(auto|always|off)과 R.teamShouldUse(여러 분야 또는 계획·점검 말)
            └ chat/team.js chatRunTeam
                 ① 조정 담당(plan)   → {goal, steps:[{agent, task}], ask}
                 ② 전문 담당(work)   → 담당별 함수 호출 최대 2단계, 동시에 (도구 실행은 chatExec 한 곳)
                 ③ 정리 담당(write)  → 담당별 보고(가린 요약)만 근거로 하나의 답
                 ④ 검토 담당(check)  → {verdict, issues, answer, missing}; missing이 있으면 한 번만 더 ②→③
                 ⑤ R.teamGroundCheck → 근거에 없는 숫자는 경고 카드
```

## 지키는 약속(바뀌지 않음)

- 도구 실행은 `chatExec` 한 곳이다. AI가 고른 실행(act) 도구는 현재 사용자 문장의 의도와 같을 때만 확인 카드를 만들고, 상신·결재·삭제·발송은 하지 않는다.
- 외부 AI에 가는 도구 결과는 `CHAT_LLM_SUMMARY`의 `res.llm`(검토된 요약)뿐이다. 나머지 결과는 화면에만 보이고, 정리·검토 담당에게는 "화면 카드로 보여 줌"이라는 표시만 간다. 답 아래 `[담당별 조회 결과]`는 화면 전용이며 다음 대화의 맥락(`historyText`)에 넣지 않는다.
- 질문당 AI 호출 수는 설정 한도(기본 8)를 넘지 않는다. 정리·검토 몫을 남기도록 전문 담당의 2단계 호출은 한도가 가까우면 건너뛴다.
- 진행 단계(담당·회사·모델·결과·소요 시간)는 답 위 '에이전트 팀' 접이식 칸에 보이고, 감사 기록에는 이름·본문 없이 단계만 남긴다.

## 여러 AI 회사

- 키 하나는 **기본 AI**(일반 대화·한 단계 함수 호출), 나머지는 추가 연결이다. 확장 서비스 워커는 기본 키를 예전 칸 `aiKeyCfg:<owner>`에, 다른 회사 키를 `aiKeyCfg:<owner>#openai`처럼 회사별 칸에 둔다. 옛 화면은 기본 칸만 보므로 그대로 동작한다.
- 요청 경로가 회사를 정한다: `models/...`(Gemini), `claude/messages`, `openai/chat/completions`. 서비스 워커는 그 회사의 키로만 보내고 다른 회사 키는 거절한다(`wrong-provider`).
- ChatGPT는 Chat Completions로 부르고, gpt-5.1 이후·gpt-6 계열은 도구 호출을 위해 `reasoning_effort: 'none'`을 보낸다. `temperature`는 보내지 않는다. 기본 모델 `gpt-6-luna`(빠름), 정리·검토 `gpt-6.2-sol`, 없으면 `gpt-6.1-terra`→`gpt-5.4-mini`.
- Claude 기본 `claude-haiku-5-5`, 정리·검토 `claude-sonnet-5-5`. Gemini는 모델 목록에서 lite 계열부터(정리·검토는 lite가 아닌 flash부터).
- 역할 배정(`R.teamAssign`, 설정 '역할별 AI'): 자동이면 전문 담당은 기본 AI부터, 조정·정리·검토는 Claude→ChatGPT→기본 AI 순. 429·404·5xx·시간 초과는 다음 모델, 키·형식 오류는 다음 회사로.
- 관리자 AI 주소(`POLICY.aiEndpoint`)를 쓰면 Gemini만 쓴다.
- ChatGPT를 확장 보안 저장소에서 쓰려면 v1.79.0 이상 확장이 필요하다(`host_permissions`에 `api.openai.com`). 옛 확장은 `bad-path`/`bad-key`로 답하고 화면은 "예전 판" 안내를 보인다.

## 설정(비서·AI)

| 키 | 값 | 기본 |
| --- | --- | --- |
| `aiTeam` | `auto` 여러 분야·계획 질문만, `always` AI로 가는 모든 질문, `off` | `auto` |
| `aiTeamReview` | 검토 담당 사용 | `true` |
| `aiTeamMax` | 질문당 AI 호출 한도 4·6·8·12 | `8` |
| `aiLead` / `aiWorker` | `auto`·`gemini`·`openai`·`claude` | `auto` |
| `aiLeadTier` | 정리·검토 모델 `smart`·`fast` | `smart` |

기본값은 사용자 결정(2026-12-07): 정리·검토는 Claude·ChatGPT 먼저, 팀은 여러 분야·계획 질문에만, 한도 8회, 번들 상한 1,520KB, 새 확장 배포.

## 시험

- `test/agent-team.test.mjs`: 회사 구분, ChatGPT 변환, 팀 필요 판정, 계획·검토 읽기, 역할 배정, 근거 확인.
- `test/chat-team.test.mjs`: ui.js+engine.js+team.js를 떼어 가짜 AI로 전체 흐름(순서·담당별 도구·화면 전용 결과 차단·실행 차단·한도·회사 넘김·재계획·되묻기·끄기).
- `test/ext-ai-openai.test.mjs`: 서비스 워커의 ChatGPT 주소·헤더·경로 제한, 여러 회사 칸, 기본 바꾸기·지우기, 오류 문구 키 가림.
- `test/ai-providers-page.test.mjs`: 확장 없이 화면 저장소에 여러 키를 둘 때.
