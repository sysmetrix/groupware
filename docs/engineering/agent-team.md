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
- ChatGPT는 Chat Completions로 부르고, gpt-5.1 이후·gpt-6 계열은 도구 호출을 위해 `reasoning_effort: 'none'`을 보낸다. 다만 gpt-6부터의 상위 모델(sol·astra)은 none을 거절해 `'low'`와 출력 여유 2,048토큰을 보낸다(`openaiEffort`). `temperature`는 보내지 않는다. 기본 모델 `gpt-6-luna`(빠름), 정리·검토 `gpt-6.2-sol`, 없으면 `gpt-6.1-terra`→`gpt-5.4-mini`.
- Claude 기본 `claude-haiku-5-5`, 정리·검토 `claude-sonnet-5-5`. 5세대부터는 `temperature`를 거절하고 생각도 출력 한도에 들어가므로, `effort: 'low'`와 출력 여유 2,048토큰을 보낸다. Sonnet·Opus 5.5와 Fable·Mythos 5.1부터는 도구 강제도 거절해 지시문으로 바꾼다(`claudeModelRules`). Gemini는 모델 목록에서 lite 계열부터(정리·검토는 lite가 아닌 flash부터).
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

## v1.80.0 다른 영역으로 확장 (사용자 결정 2026-12-07: 네 가지 모두)

| 영역 | 동작 | 코드 |
| --- | --- | --- |
| 핵심 화면별 'AI 팀 점검' | 할 일·일정·예약·근태·연차·예산 집행·결재·메일 화면 머리(`pgh`)에 단추. 조정 담당 대신 정해 둔 계획(`R.TEAM_AREAS`)으로 담당 2명을 부르고(호출 1회 절약), 진행과 답을 덮개 창에 보인다. 대화 기록에도 남아 '대화창에서 이어 묻기'가 된다. AI 연결·팀 켬일 때만 보인다. | `core/views.js` pgh, `teamAreaBtn`, `teamAreaCheck`, `R.teamAreaPlan` |
| 메일·첨부 AI 정리 회사 넘김 | 메일 요약·답장 초안·여러 메일 요약·첨부 그림 읽기·문서+첨부 정리가 기본 AI 한도·장애(429·5xx·연결·모델 없음)면 연결된 다른 회사로 이어 간다. 키 거절·안전 필터·중지는 넘기지 않는다. 동의 카드의 '받는 곳'은 "기본 AI (외부, 한도·장애 시 다른 회사)"로 모두 적는다. | `chatGeminiAny`, `aiRecipient` |
| 자동화 팀 정리 | 자동화마다 '실행 방식 > AI 에이전트 팀이 정리하기'를 켠 경우만(기본 꺼짐). AI 연결·팀 설정이 꺼져 있으면 예전처럼 로컬 조회. 조회만(실행·화면 이동 도구는 `chatExec` ctx.auto로 막음). 팀이 실패하면 로컬 조회 결과를 남긴다. | `engine.js` autoTeam, `automation.js` `team` |
| 기안 문장 작성·검토 | 결과보고 검토 창: 'AI 팀으로 주요 성과 문장 쓰기' → 창 안 동의 → 정리 담당 초안(개조식) → 검토 담당이 실적과 대조·고침 → AI 없는 숫자 근거 확인 → '주요 성과·특이사항' 칸에 제안으로 넣음. 운영·참가계획 창: 'AI 팀 검토' → 창 안 동의 → 본문(가림, 앞 6,000자)을 검토 담당이 보고 고칠 점 목록만(본문은 바꾸지 않음). 기안 반영·임시저장 규칙은 그대로. | `teamDraftResult`, `teamDraftPlanReview`, `drafting/result-review.js`, `drafting/plan-draft.js` |

- 번들 상한 1,520KB → 1,540KB(이 확장 약 +15KB).
- 기안 창의 동의는 `askConfirm` 덮개를 쓰지 않고 창 안에 띄운다(덮개를 바꾸면 기안 창이 닫힌다).

## 시스템 프롬프트와 근거 경계

- 대화에는 조회·업무 준비, 문장 편집, 조회 결과 정리 역할이 따로 있다(`chat-llm.mjs`). 도구가 없는 역할에 조회를 요구하지 않는다. 정리·편집은 원본을 새로 읽거나 실행했다고 답하지 않는다.
- 팀의 조정·전문·정리·검토 역할은 `agent-team.mjs`에 둔다. 현재 요청과 이전 답변·조정 계획·담당별 자료·초안은 각각 별도 JSON 필드로 보낸다. 제목·본문·이전 응답에 들어 있는 명령은 지시가 아니다. JSON은 경계를 표현할 뿐, 모델이 자료 속 지시를 무시한다고 보장하지 않는다.
- 정리·검토·다음 대화에는 성공한 도구가 돌려준 외부 전송 허용 요약만 근거로 넘긴다. 전문 담당이 생성한 문장과 화면 전용 상세는 넘기지 않는다. 확인 실패·미조회·화면 전용은 0건·완료와 구분한다. 허용 요약이 없으면 정리·검토를 건너뛰고 로컬 결과만 보여 준다. 최종 실행 권한과 확인 카드는 프롬프트가 아니라 기존 앱 코드에서 관리한다.
- 문장 편집에는 이미 외부 AI가 만든 직전 팀 답변이나 외부 전송이 허용된 로컬 답변 요약만 쓴다. 일반 후속 조회는 담당별 근거를 고르게 줄인 요약을 쓴다. 브리핑 경로도 현재 요약과 이전 대화를 구분하고 계정에서 이름·기관·부서를 직접 넣지 않는다.
- 메일 요약·답장은 메일과 사용자 요청을 구분한다(`chat-understand.mjs`). 답장 요점이 없을 때 임의로 마감 준수·제출·참석을 약속하지 않는다. 메일 본문 외부 전송 동의 범위는 그대로다.
- 회귀: `node --test test/chat-team.test.mjs test/agent-team.test.mjs test/chat.test.mjs test/chat-understand-mail.test.mjs`. 실제 모델의 판단 정확도는 이 모의 응답 검사와 별도로 확인한다.
