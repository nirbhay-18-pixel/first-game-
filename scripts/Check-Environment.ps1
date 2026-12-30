# BLOODWORLD environment checker.
# Verifies Unreal Engine 5, Visual Studio/MSBuild, Windows SDK, Blood compiler, Blender, Git/Node/Python.
# Exit code: 0 = UE + MSVC + Windows SDK all present (UE build possible), 2 = prerequisites missing.
param(
    [switch]$Json
)
$ErrorActionPreference = 'SilentlyContinue'

function Find-ExeInPath([string]$Name) {
    $cmd = Get-Command $Name -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    return $null
}

$results = [ordered]@{}

# --- Unreal Engine ---
$ueRoot = $null
$buildBat = $null
if ($env:UE_ROOT -and (Test-Path "$env:UE_ROOT\Engine\Build\BatchFiles\Build.bat")) { $ueRoot = $env:UE_ROOT }
if (-not $ueRoot) {
    $regRoots = @("HKLM:\SOFTWARE\EpicGames\Unreal Engine", "HKLM:\SOFTWARE\WOW6432Node\EpicGames\Unreal Engine")
    foreach ($r in $regRoots) {
        Get-ItemProperty "$r\*" -ErrorAction SilentlyContinue | ForEach-Object {
            if ($_.InstalledDirectory -and (Test-Path "$($_.InstalledDirectory)\Engine\Build\BatchFiles\Build.bat")) { $ueRoot = $_.InstalledDirectory }
        }
    }
}
if (-not $ueRoot) {
    foreach ($base in @("C:\Program Files\Epic Games", "D:\Program Files\Epic Games")) {
        if (Test-Path $base) {
            Get-ChildItem $base -Directory -Filter "UE_5*" -ErrorAction SilentlyContinue | ForEach-Object {
                if (Test-Path "$($_.FullName)\Engine\Build\BatchFiles\Build.bat") { $ueRoot = $_.FullName }
            }
        }
    }
}
if ($ueRoot) { $buildBat = "$ueRoot\Engine\Build\BatchFiles\Build.bat" }
$results['UnrealEngine'] = if ($ueRoot) { $ueRoot } else { $null }
$results['UnrealBuildBat'] = $buildBat

# --- Visual Studio / MSBuild / Windows SDK ---
$vswhere = "${env:ProgramFiles(x86)}\Microsoft Visual Studio\Installer\vswhere.exe"
$msbuild = $null; $vsInstall = $null
if (Test-Path $vswhere) {
    $vsInstall = (& $vswhere -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath | Select-Object -First 1)
    if ($vsInstall) { $msbuildPath = Join-Path $vsInstall "MSBuild\Current\Bin\MSBuild.exe"; if (Test-Path $msbuildPath) { $msbuild = $msbuildPath } }
}
if (-not $msbuild) { $msbuild = Find-ExeInPath "MSBuild" }
$sdkLib = Get-ChildItem "C:\Program Files (x86)\Windows Kits\10\Lib" -Directory -ErrorAction SilentlyContinue | Select-Object -First 1
$results['VisualStudio'] = $vsInstall
$results['MSBuild'] = $msbuild
$results['WindowsSDK'] = if ($sdkLib) { $sdkLib.FullName } else { $null }

# --- Blood compiler ---
$bloodExe = Find-ExeInPath "blood"
$bloodCandidates = @(
    "$env:LOCALAPPDATA\Programs\Blood\bin\blood.exe",
    "$env:LOCALAPPDATA\Programs\BloodDL\blood-0.0.28\bin\blood.exe",
    "$env:USERPROFILE\.blood\bin\blood.exe",
    "$env:USERPROFILE\.local\blood\blood.exe"
)
if (-not $bloodExe) { foreach ($c in $bloodCandidates) { if (Test-Path $c) { $bloodExe = $c; break } } }
$bloodVersion = $null
if ($bloodExe) { $bloodVersion = (& $bloodExe --version 2>&1 | Select-Object -First 1) }
$results['Blood'] = $bloodExe
$results['BloodVersion'] = $bloodVersion
$clangExe = Find-ExeInPath "clang"
$results['Clang'] = $clangExe

# --- Blender / Git / Node / Python ---
$blender = Find-ExeInPath "blender"
if (-not $blender) {
    $found = Get-ChildItem "C:\Program Files\Blender Foundation\*\blender.exe" -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($found) { $blender = $found.FullName }
}
$results['Blender'] = $blender
$results['Git'] = Find-ExeInPath "git"
$results['Node'] = Find-ExeInPath "node"
$py = $null
try { $v = (& py --version 2>&1); if ($LASTEXITCODE -eq 0) { $py = $v } } catch {}
$results['PythonPyLauncher'] = $py

$ueOk = [bool]$ueRoot
$vsOk = [bool]$msbuild -and [bool]$sdkLib

if ($Json) {
    $results | ConvertTo-Json
} else {
    Write-Output "=== BLOODWORLD environment ==="
    foreach ($k in $results.Keys) {
        $v = $results[$k]
        if ($v) { Write-Output ("{0,-22} FOUND  {1}" -f $k, $v) } else { Write-Output ("{0,-22} MISSING" -f $k) }
    }
    Write-Output ""
    if (-not $ueOk) {
        Write-Output "Unreal Engine 5 not found. Install Epic Games Launcher, sign in, install UE 5.4:"
        Write-Output "  winget install EpicGames.EpicGamesLauncher"
    }
    if (-not $vsOk) {
        Write-Output "Visual Studio C++ toolset / Windows SDK not found. Install:"
        Write-Output "  winget install Microsoft.VisualStudio.2022.Community --override ""--wait --add Microsoft.VisualStudio.Workload.NativeGame --includeRecommended"""
    }
    if (-not $bloodExe) {
        Write-Output "Blood compiler not found. Download blood-<ver>-windows-x86_64.zip from https://github.com/anomalyco/blood/releases and run tools/install/install.ps1 (see Docs/BUILD_INSTRUCTIONS.md)."
    } elseif (-not $clangExe) {
        Write-Output "Blood found, but Clang missing: native Blood builds need it (blood check / blood test --engine vm work without):"
        Write-Output "  winget install LLVM.LLVM"
    }
    if ($ueOk -and $vsOk) { Write-Output "UE build prerequisites OK. Run scripts/Build-BloodWorld.ps1" }
}

if ($ueOk -and $vsOk) { exit 0 } else { exit 2 }
