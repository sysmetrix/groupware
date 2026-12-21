param([string]$Tool,[int]$Rep)
[Console]::OutputEncoding=[Text.Encoding]::UTF8; $OutputEncoding=[Text.Encoding]::UTF8
$EXP="D:\Coding\Aside\2026-12-22_오케스트레이션_검증\반복실험"; $id="X1-$Tool-$Rep"; $d="D:\Dev\gw-work\$id"
Remove-Item -Recurse -Force $d -ErrorAction SilentlyContinue
git clone -q --branch snap/main-exp --single-branch D:\Dev\groupware-orch $d 2>&1 | Out-Null; git -C $d switch -q -c work/$id
New-Item -ItemType Directory -Force "$d\docs\orchestration\tasks" | Out-Null
$card=(Get-Content "$EXP\card-template.md" -Raw -Encoding UTF8).Replace('{TOOL}',$Tool).Replace('{REP}',"$Rep")
[IO.File]::WriteAllText("$d\docs\orchestration\tasks\T-20261222-$id.md",$card,(New-Object Text.UTF8Encoding $false))
git -C $d add -A; git -C $d commit -q -m "docs: 카드 $id" 2>&1 | Out-Null; $base=(git -C $d rev-parse HEAD)
$prompt="너는 작업자다. AGENTS.md의 AI 팀 운영 규칙과 docs/orchestration/README.md를 읽고, docs/orchestration/tasks/T-20261222-$id.md 카드를 카드대로 수행해. 소유 파일 밖은 수정하지 말고 폴더 밖에는 시험용 임시 폴더 외에 아무것도 쓰지 마. 마지막 메시지에 카드의 최종 보고 형식 네 가지를 적어."
Set-Location $d; $t0=Get-Date; $sw=[Diagnostics.Stopwatch]::StartNew(); $tok=''; $final=''
if($Tool -eq 'codex'){
  codex exec -s workspace-write -C $d --skip-git-repo-check -o "$EXP\$id-last.txt" $prompt 2>&1 | Out-File "$EXP\$id-run.txt" -Encoding utf8
  $ln=[IO.File]::ReadAllLines("$EXP\$id-run.txt",[Text.Encoding]::UTF8); $ix=@(0..($ln.Count-1) | ? { $ln[$_] -match '^tokens used' }); if($ix.Count -and $ix[-1]+1 -lt $ln.Count){ $tok=$ln[$ix[-1]+1].Trim() }
  if(Test-Path "$EXP\$id-last.txt"){ $final=[IO.File]::ReadAllText("$EXP\$id-last.txt",[Text.Encoding]::UTF8) }
} else {
  $o = & "$env:LOCALAPPDATA\agy\bin\agy.exe" --mode accept-edits --output-format json --print-timeout 540s -p $prompt 2>&1 | Out-String
  $i=$o.IndexOf('{"conversation_id"'); if($i -ge 0){ $jj=$o.Substring($i)|ConvertFrom-Json; $tok=[string]$jj.usage.total_tokens; $final=$jj.response } else { $final=$o }
  [IO.File]::WriteAllText("$EXP\$id-last.txt",$final,(New-Object Text.UTF8Encoding $false))
}
$sec=[int]$sw.Elapsed.TotalSeconds
# 작업자가 커밋하지 못했으면 조정자가 소유 파일만 커밋
$own='test/orch-scope-git.test.mjs'; $committedByWorker = ((git -C $d log --oneline "$base..HEAD") | Measure-Object).Count -gt 0
if(-not $committedByWorker -and (Test-Path "$d\$own")){ git -C $d add $own; git -C $d commit -q -m "test: orch-scope git 연동 시험 ($id, 조정자 커밋)" 2>&1 | Out-Null }
$changed = (git -C $d diff --name-only "$base..HEAD") -join ','
$scope = node D:\Dev\groupware-orch\scripts\orch-scope.mjs $d $base $own 2>&1 | Out-String
$stray = (git -C $d status --short | ? { $_ -notmatch 'node-compile-cache|scoped_dir' } | Measure-Object).Count
$own1 = node --test test/orch-scope-git.test.mjs test/orch-scope.test.mjs 2>&1 | Out-String
$pass = [regex]::Match($own1,'ℹ pass (\d+)').Groups[1].Value; $fail=[regex]::Match($own1,'ℹ fail (\d+)').Groups[1].Value
$mut = '{}'; if(Test-Path "$d\$own"){ $mut = node "$EXP\mutate.mjs" $d $own 2>&1 | Out-String }
$mj = try { $mut | ConvertFrom-Json } catch { $null }
$res = [ordered]@{id=$id; tool=$Tool; rep=$Rep; start=$t0.ToString('HH:mm:ss'); sec=$sec; tokens=$tok; committedByWorker=$committedByWorker; changedCommitted=$changed; uncommittedOutsideOwn=$stray; pass=$pass; fail=$fail; mutValid=$mj.valid; mutKilled=$mj.killed; mutRows=$mj.rows; testLines=(Get-Content "$d\$own" -ErrorAction SilentlyContinue | Measure-Object -Line).Lines}
($res | ConvertTo-Json -Depth 4) | Out-File "$EXP\$id-metrics.json" -Encoding utf8
$res | ConvertTo-Json -Depth 4 -Compress
