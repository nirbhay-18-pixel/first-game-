# Environment report — dev machine inspection (2026-12-30, updated after Blood install)

Inspected before implementation, per project rules. Host: Windows 11 Home Single Language
(build 10.0.26300), Intel Core i5-14450HX (10C/16T), **24 GB RAM**, **NVIDIA GeForce RTX 4050
Laptop GPU** (6 GB; WDDM reports ~4 GB adapter RAM) + Intel UHD iGPU, C: **157 GB free**.

## Toolchain inventory

| Tool | Found? | Detail |
|---|---|---|
| Git | ✅ | 2.56.1.windows.1 |
| VS Code | ✅ | on PATH |
| Node.js | ✅ | v24.22.1 (`npm` = `npm.cmd` on this machine; PowerShell scripts restricted) |
| Python | ✅ | 3.15.0rc3 via `py` launcher (`python` on PATH is the Store stub — do not use) |
| winget | ✅ | v1.30.320 |
| **Unreal Engine 5** | ❌ | No `UnrealEditor.exe`, no Epic Games folder, no registry keys, no `UE_ROOT` |
| **Epic Games Launcher** | ❌ | Not installed (`winget install EpicGames.EpicGamesLauncher`; UE download then needs an interactive Epic sign-in) |
| **Visual Studio / MSBuild / cl** | ❌ | No VS, no `vswhere`, no MSVC, **no Windows 10/11 SDK**, no .NET SDK |
| CMake / Ninja / Clang | ❌ | Not on PATH (blocks Blood native linking; `blood check`/VM tests unaffected) |
| **Blender** | ❌ | Not installed (`winget install BlenderFoundation.Blender` v5.3.1 available) |
| **Blood compiler** | ✅ installed during bring-up | Fetched official `blood-0.0.28-windows-x86_64.zip` (129 MB), SHA-256 verified `096ab950…aa0b`, at `%LOCALAPPDATA%\Programs\BloodDL\blood-0.0.28\bin\blood.exe` → `blood 0.0.28`. `blood check` ✅, `blood test --engine vm` ✅ 4/4, `blood lint` ✅. Native `blood build` ❌ needs Clang 16+/`lld-link`/MSVC+SDK (compiler's own message) |
| Internet | ✅ (partial) | jsDelivr + GitHub releases reachable; `epicgames.com` 403 to HEAD |

Re-run anytime: `scripts/Check-Environment.ps1` (exit 0 only when UE+MSVC+SDK present).

## Consequences

1. **Unreal C++ cannot be compiled/packaged yet** — source is complete for UE 5.4 but
   explicitly *unverified by compilation*. `scripts/Build-BloodWorld.ps1` refuses to fake it.
2. **No `.umap` can be authored headlessly.** Mitigation: `ABloodWorldLoader` builds the Alpha
   region at runtime from `world.json`; `ABloodEnvironmentController` spawns sky/lights/fog
   if absent. An empty level + PlayerStart suffices once UE exists (see `Content/Maps/README.md`).
3. **No final art/audio assets exist.** Engine basic shapes + optional unassigned audio hooks.
   Licensed replacements are tracked in `ASSET_LICENSES.md`. Nothing unlicensed was downloaded.
4. **Blood native binaries** await the same one-time install chain as UE (LLVM + VS Build Tools):
   one prerequisite chain unblocks both. Until then BloodCore is verified via `blood check` +
   VM tests, and the Node reference generator (9/9 tests) produces the shipped `world.json`.

## Exact unblock steps (user actions)

```powershell
winget install Microsoft.VisualStudio.2022.Community --override "--wait --add Microsoft.VisualStudio.Workload.NativeGame --includeRecommended"
winget install LLVM.LLVM
winget install BlenderFoundation.Blender        # optional
winget install EpicGames.EpicGamesLauncher       # then SIGN IN and install Unreal Engine 5.4 from Library
```

Then: `scripts/Check-Environment.ps1` must exit 0 → `scripts/Build-BloodWorld.ps1`.
Full steps: `BUILD_INSTRUCTIONS.md`.
