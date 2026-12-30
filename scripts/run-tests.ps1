# BLOODWORLD test runner: Node generator tests + Blood check/VM tests (if compiler found)
# + prototype syntax check. Exits non-zero if any *runnable* suite fails.
$ErrorActionPreference = 'Continue'
$repoRoot = Split-Path $PSScriptRoot -Parent
$failures = 0

function Run-Step([string]$Name, [scriptblock]$Body) {
    Write-Output "`n=== $Name ==="
    & $Body
    if ($LASTEXITCODE -ne 0) { Write-Output "FAILED: $Name (exit $LASTEXITCODE)"; $script:failures++ }
    else { Write-Output "PASSED: $Name" }
}

Run-Step "BloodCore reference generator (Node)" {
    & node (Join-Path $repoRoot "BloodCore\reference-generator\src\cli.mjs") --seed 1337 --out (Join-Path $repoRoot "BloodCore\contract\world.json")
    & node --test (Join-Path $repoRoot "BloodCore\reference-generator\tests\worldgen.test.mjs")
}

# Blood (optional: skipped with a note when the compiler is absent)
$blood = $null
$candidate = Get-Command blood -ErrorAction SilentlyContinue
if ($candidate) { $blood = $candidate.Source }
elseif (Test-Path "$env:LOCALAPPDATA\Programs\BloodDL\blood-0.0.28\bin\blood.exe") { $blood = "$env:LOCALAPPDATA\Programs\BloodDL\blood-0.0.28\bin\blood.exe" }
if ($blood) {
    Push-Location (Join-Path $repoRoot "BloodCore\blood")
    Run-Step "Blood check" { & $blood check }
    Run-Step "Blood tests (VM)" { & $blood test --engine vm }
    Pop-Location
} else {
    Write-Output "`n=== Blood === SKIPPED (compiler not found; see Docs/BUILD_INSTRUCTIONS.md)"
}

Run-Step "Prototype syntax (node --check)" {
    $html = Get-Content (Join-Path $repoRoot "Prototype\index.html") -Raw
    $m = [regex]::Match($html, '<script type="module">(.*?)</script>', 'Singleline')
    if (-not $m.Success) { throw "module script not found" }
    $tmp = Join-Path $env:TEMP "bloodworld-proto-check.mjs"
    Set-Content -Path $tmp -Value $m.Groups[1].Value -Encoding UTF8
    & node --check $tmp
}

Write-Output "`n=== SUMMARY: $(if ($failures -eq 0) { 'ALL RUNNABLE SUITES PASSED' } else { "$failures suite(s) FAILED" }) ==="
exit $failures
