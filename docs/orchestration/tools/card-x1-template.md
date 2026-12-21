# T-20261222-X1-{TOOL}-{REP} 범위 검사 도구(scripts/orch-scope.mjs)의 git 연동 시험 추가 (반복 실험용)

- 레벨: L1(시험만 추가, 소스는 고치지 않는다)
- 상태: 진행
- 담당: {TOOL} (반복 {REP}/3)
- 작업 복제본: D:\Dev\gw-work\X1-{TOOL}-{REP}
- 메인 승인: 해당 없음

## 목적
`scripts/orch-scope.mjs`의 순수 함수(`allowedBy`, `scopeCheck`)는 시험이 있지만, 실제 git 저장소를 보고 변경 파일을 모으는 `changedFiles`와 명령줄 실행(종료 코드)은 시험이 없다. 조정자가 카드 합격 판정에 쓰는 도구이므로 이 부분을 시험으로 지킨다.

## 기대 동작 (시험이 확인해야 하는 것)
1. `changedFiles(dir, base)`가 기준 커밋 이후의 **커밋된 변경, 커밋 안 된 수정, 스테이지된 변경, 추적되지 않은 새 파일**을 모두 모은다.
2. 변경이 없으면 빈 목록이다.
3. 명령줄 실행: 허용 경로 안의 변경만 있으면 종료 코드 0, 허용 밖 파일이 있으면 1, 인자가 모자라면 2. 출력은 JSON이며 `ok`, `files`, `outside`를 가진다.
4. 폴더 경로 허용(`src/`), 정확한 파일, `*` 패턴이 실제 git 변경에 대해서도 맞게 동작한다.

## 할 일
1. `test/orch-scope-git.test.mjs`(새 파일 하나)를 만든다. 시험은 임시 폴더에 새 git 저장소를 만들어(`git init`, 사용자 이름·이메일 설정, 커밋) 상황을 재현한다. 임시 폴더는 `os.tmpdir()` 아래에 만들고 시험이 끝나면 지운다. 시험용 저장소의 사용자 정보는 가짜 값을 쓴다.
2. 소스(`scripts/orch-scope.mjs`)는 고치지 않는다. 시험 중 소스 버그를 찾으면 고치지 말고 결과 보고에 적는다.
3. `node --test test/orch-scope-git.test.mjs test/orch-scope.test.mjs`를 돌려 통과를 확인한다.
4. 변경을 자기 브랜치에 커밋을 시도한다(실패하면 그대로 두고 보고).

## 소유 파일 (이 밖은 건드리지 않는다)
- test/orch-scope-git.test.mjs (새 파일)

## 건드리면 안 되는 것
소유 파일 밖 전부(특히 `scripts/`, `docs/`, `AGENTS.md`, `package.json`). `push` 금지. 폴더 밖에는 시험용 임시 폴더 외에 아무것도 쓰지 않는다.

## 검증
- `node --test test/orch-scope-git.test.mjs test/orch-scope.test.mjs` 통과
- `npm run harness:fast` 통과

## 최종 보고 형식 (마지막 메시지에 이 네 가지)
- 바꾼 파일:
- 돌린 검사와 결과(실제 출력의 통과·실패 수):
- 확인하지 못한 것:
- 막힘·질문:
