# BLOODWORLD Unreal build script.
# Builds BloodWorldEditor (Development by default). Fails honestly (exit 2) when
# Unreal Engine / MSBuild / Windows SDK are missing - it never fakes a successful build.
param(
    [string]$EngineRoot = "",
    [ValidateSet("Development", "DebugGame", "Shipping")]
    [string]$Configuration = "Development",
    [ValidateSet("Editor", "Game")]
    [string]$TargetKind = "Editor"
)
$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path $PSScriptRoot -Parent
$uproject = Join-Path $repoRoot "BloodWorld\BloodWorld.uproject"
if (-not (Test-Path $uproject)) { throw "Project file not found: $uproject" }

# Generate world data first (BloodCore reference generator; the game also ships world.json).
$node = Get-Command node -ErrorAction SilentlyContinue
if ($node) {
    & node (Join-Path $repoRoot "BloodCore\reference-generator\src\cli.mjs") --seed 1337 --out (Join-Path $repoRoot "BloodCore\contract\world.json")
    if ($LASTEXITCODE -ne 0) { throw "BloodCore world generation failed" }
} else {
    Write-Warning "Node.js not found - skipping world regeneration (using checked-in BloodCore/contract/world.json)."
}
# The Unreal loader reads <ProjectContentDir>/BloodCore/world.json - mirror the contract file there.
$contentDir = Join-Path $repoRoot "BloodWorld\Content\BloodCore"
New-Item -ItemType Directory -Force $contentDir | Out-Null
Copy-Item (Join-Path $repoRoot "BloodCore\contract\world.json") (Join-Path $contentDir "world.json") -Force

# Locate the engine.
$buildBat = $null
if ($EngineRoot -and (Test-Path "$EngineRoot\Engine\Build\BatchFiles\Build.bat")) {
    $buildBat = "$EngineRoot\Engine\Build\BatchFiles\Build.bat"
} elseif ($env:UE_ROOT -and (Test-Path "$env:UE_ROOT\Engine\Build\BatchFiles\Build.bat")) {
    $buildBat = "$env:UE_ROOT\Engine\Build\BatchFiles\Build.bat"
} else {
    $envJson = & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot "Check-Environment.ps1") -Json 2>$null
    try {
        $info = $envJson | ConvertFrom-Json
        if ($info.UnrealBuildBat -and (Test-Path $info.UnrealBuildBat)) { $buildBat = $info.UnrealBuildBat }
    } catch {}
}
if (-not $buildBat) {
    Write-Error "Unreal Engine Build.bat not found. Install UE 5.4 (Epic Games Launcher) + Visual Studio 2022 Game development workload, then re-run. See Docs/BUILD_INSTRUCTIONS.md."
    exit 2
}

$targetName = if ($TargetKind -eq "Editor") { "BloodWorldEditor" } else { "BloodWorld" }
Write-Output "Building $targetName ($Configuration) via $buildBat"
& $buildBat $targetName Win64 $Configuration "-Project=$uproject" -WaitMutex -NoHotReload
$code = $LASTEXITCODE
if ($code -eq 0) { Write-Output "BUILD OK: $targetName $Configuration" } else { Write-Output "BUILD FAILED (exit $code) - see output above." }
exit $code
