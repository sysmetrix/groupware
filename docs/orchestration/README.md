# 여러 AI 도구로 일하는 법 (Claude 조정 · Codex · agy)

절차의 정본은 `docs/engineering/direction.md` 5절이다. 이 문서는 그 절차에 **누가, 어떤 도구로, 어떤 권한으로** 하는지만 덧붙인다. 절차를 여기서 다시 쓰지 않는다.

## 역할

| 역할 | 도구 | 하는 일 | 하지 않는 일 |
| --- | --- | --- | --- |
| 조정자(메인) | Claude | 인터뷰, 평가, 카드 분해, 소유 파일 표, 작업자 호출, 범위 검사, 통합, 독립 검토 지정, `push`·`bump`·`docs/`·PR | 작업자 대신 카드 범위를 넘겨 고치기 |
| 작업자 | Codex, agy | 카드 하나를 자기 복제본(clone)에서 구현하고 자기 브랜치에 커밋 | `push`, `bump`, `docs/` 변경, 카드 밖 파일, 다른 작업자 폴더 |
| 독립 검토자 | 작성자와 다른 도구(읽기 전용) | 변경분을 읽고 문제를 목록으로 보고 | 파일 수정 |

누가 어느 일에 맞는지는 시험 기록(`TRIAL.md`)이 3건 이상 쌓이기 전까지 확정하지 않는다. 카드의 `담당`이 정한다.

## 실제 실행 환경에서 확인한 것 (2026-12-22, 이 PC)

| 항목 | Codex (`codex exec -s workspace-write -C <폴더>`) | agy (`agy --mode accept-edits -p`) |
| --- | --- | --- |
| 작업 폴더 안 파일 쓰기 | 됨 | 됨 |
| 연결된 워크트리(`git worktree`)에서 `git commit` | **안 됨**(`.git/worktrees/...` 쓰기 거부) | 됨 |
| 독립 clone(자기 `.git`이 폴더 안)에서 `git commit` | **일관되지 않음**(진단 시험에서는 성공, 파일럿에서는 `index.lock` 거부) | 됨(파일럿에서 직접 커밋) |
| 작업 폴더 밖 파일 쓰기 | **막힘**(`Access ... is denied`) | **막히지 않음**(성공) |
| `--sandbox` 옵션의 효과 | (해당 없음) | 폴더 밖 파일 쓰기를 **막지 못함**(성공) |
| 토큰 기록 | 종료 시 `tokens used` 한 줄(합계만) | `--output-format json`의 `usage`(입력·출력·합계) |

그래서 이렇게 정한다.

1. **작업자는 워크트리가 아니라 독립 clone에서 일한다.** 두 도구의 조건이 같아진다. Codex의 커밋은 일관되지 않아서 **작업자 커밋을 전제로 하지 않는다. 범위 검사를 통과한 변경을 조정자가 커밋한다**(agy가 이미 커밋했으면 그대로 쓴다). 위치: `D:\Dev\gw-work\<카드번호>-<도구>\`(원본 `D:\Dev\groupware*` 밖).
2. **agy의 폴더 밖 쓰기는 도구가 막아 주지 않는다.** 보호 장치를 약화하지 않고, 대신 조정자가 실행 전후에 기록을 비교한다(아래 '범위 검사'). 프롬프트에 폴더 제한을 적는 것은 보조일 뿐 보호가 아니다.
3. 작업자가 만든 clone은 조정자가 `git fetch <clone> <브랜치>`로 가져와 검토한다. 작업자는 `origin`에 push할 수 없게 clone의 원격을 로컬 경로(조정자 폴더)로 둔다.

## 호출 방법

```powershell
# Codex (작업 폴더 밖 쓰기 차단, 커밋은 clone 안에서)
codex exec -s workspace-write -C D:\Dev\gw-work\T1-codex --skip-git-repo-check "<카드 본문과 지시>"

# agy (JSON으로 토큰 기록)
Set-Location D:\Dev\gw-work\T1-agy
& "$env:LOCALAPPDATA\agy\bin\agy.exe" --mode accept-edits --output-format json --print-timeout 900s -p "<카드 본문과 지시>"

# 읽기 전용 검토
codex exec -s read-only -C <clone> --skip-git-repo-check "<검토 지시>"
& "$env:LOCALAPPDATA\agy\bin\agy.exe" --mode plan -p "<검토 지시>"
```

- 작업당 시간 제한 15분, 재시도 1회(원인이 바뀐 경우만). 시간이 넘으면 프로세스 트리를 종료하고 clone은 보존한다.
- 실행 로그는 `D:\Coding\Aside\<날짜>_오케스트레이션_검증\logs\`에 남긴다.

## 범위 검사 (카드 합격의 전제)

`node scripts/orch-scope.mjs <clone> <기준커밋> <허용 경로...>`

- 기준 커밋 이후 clone의 변경 파일(커밋·미커밋·미추적)을 허용 경로와 대조한다. 허용 밖 파일이 하나라도 있으면 종료 코드 1이다.
- 실행 전후로 **원본 폴더와 다른 작업 폴더의 `git status` 기록**을 비교한다. agy가 폴더 밖에 쓴 흔적을 찾는 보조 수단이며, 모든 경로를 보장하지는 않는다(보장하지 못하는 것은 보고서에 그대로 적는다).

## 중단과 되돌림

- 시작 때 기준 커밋을 카드에 적는다. 되돌림 기준점이다.
- 작업 clone은 통합 전까지 원본에 영향이 없다. 되돌림 = clone 폴더 삭제(사용자 자료가 없는 폴더에 한함).
- 통합 뒤 되돌림은 통합 브랜치에서 `git revert`. 원본·다른 브랜치·stash는 건드리지 않는다.

## 기록

카드의 `결과` 칸은 조정자가 작업자의 최종 보고를 옮겨 적는다(작업자는 `docs/`를 고치지 않는다). 시간, 토큰, 범위 검사, 교차 검토, 통합 검증은 `TRIAL.md` 표에 쓴다. 비용(금액)과 한도는 모르는 값이며 추정하지 않는다.
