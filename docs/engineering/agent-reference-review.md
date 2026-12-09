# AI 에이전트 참고자료 검토 (2026-12-10)

## 확인 범위
GW 비서의 역할별 에이전트, 도구 실행·결과 전달, AI 제공자 연결 및 회귀 검사를 살폈다. 외부 MCP 서버나 범용 스킬 실행기가 구현되었다고 가정하지 않는다. 실 모델·실 그룹웨어 부하 시험은 이 문서의 검토 범위에 포함되지 않는다.

## 참고 자료와 적용
- [OpenAI Safety in building agents](https://developers.openai.com/api/docs/guides/agent-builder-safety): 신뢰할 수 없는 입력과 상위 지시를 분리하고 구조화된 데이터 및 평가를 이용한다. 기존 JSON 경계와 도구 실행 코드의 별도 권한 검사를 유지한다.
- [OWASP AI Agent Security](https://cheatsheetseries.owasp.org/cheatsheets/AI_Agent_Security_Cheat_Sheet.html): 최소 권한·도구별 권한·민감 작업의 별도 승인. 기존 담당별 도구 허용 목록과 확인 카드, 자동 상신·결재·삭제·발송 금지 원칙을 유지한다.
- [MCP 보안 지침](https://modelcontextprotocol.io/specification/2026-07-28/basic/security_best_practices): 토큰 대상 검증, 최소 범위, SSRF와 로컬 명령 실행 위험을 고려해야 한다. MCP 연결은 이번 변경에서 추가하지 않았다. 신규 연결 시 서버별 신뢰 검토, 데이터 전송 범위, 사용자 동의, 도구 스키마와 실행 권한 검증, 목적지 검증, 취소·감사 및 공격 시험이 선행되어야 한다.
- [Microsoft 도구 응답 프롬프트 인젝션 시험](https://learn.microsoft.com/en-us/microsoft-cloud/dev/dev-proxy/concepts/test-ai-agent-prompt-injection-tool-responses): 외부 데이터를 명령으로 취급하지 않도록 분리하고 악의적 응답을 시험한다. 프롬프트 구분만으로 실행 안전이 보장되는 것은 아니다.

## 이번에 반영한 범위
에이전트 팀의 같은 도구·인자 동시 실행을 한 건으로 합치고, 일부 도구 또는 추가 확인이 실패하면 정리·검토 근거와 사용자 경고에 누락 사실을 남긴다. 실패 세부 오류와 인자는 새 경고로 외부 AI에 보내지 않는다. 실패한 호출은 같은 팀 실행에서 재시도하지 않는 기존 동작을 유지한다. 경고는 실패가 한 차례라도 있었음을 뜻하며, 다른 인자로 나중에 성공했더라도 최초 실패 항목이 해결됐다고 단정하지 않는다.

## 남은 범위
범용 MCP 연동, 외부 스킬 설치·실행, 새 API 연동, 실제 모델 및 실제 그룹웨어 데이터에 대한 평가를 구현·완료한 것은 아니다. 구체적인 업무별 사용 사례와 데이터·권한 경계를 정한 후 별도 설계 및 검증이 필요하다.
