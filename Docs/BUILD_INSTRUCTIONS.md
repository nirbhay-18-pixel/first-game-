# Build & installation instructions

## Prerequisites (this machine: Windows 11, RTX 4050 Laptop, 24 GB RAM, 157 GB free on C:)

| Prerequisite | Install | Why |
|---|---|---|
| Visual Studio 2022 Community (or Build Tools) + **Game development with C++** workload + Windows 10/11 SDK | `winget install Microsoft.VisualStudio.2022.Community --override "--wait --add Microsoft.VisualStudio.Workload.NativeGame --includeRecommended"` | Compiles UE C++; also provides MSVC libs Blood linking needs |
| Unreal Engine **5.4** | `winget install EpicGames.EpicGamesLauncher`, sign in, Library → install UE 5.4 (~35 GB) | Engine. **Interactive Epic login required — cannot be scripted.** |
| LLVM (Clang 16+, `lld-link`) | `winget install LLVM.LLVM` | Native Blood binaries only (check/VM tests work without) |
| Blender (optional) | `winget install BlenderFoundation.Blender` | Authored assets later; not needed for Alpha placeholder world |
| Blood 0.0.28 compiler | Already fetched & SHA-verified to `%LOCALAPPDATA%\Programs\BloodDL\blood-0.0.28\` (see `BloodCore/BLOOD_IMPLEMENTATION_NOTES.md`); or run upstream `tools/install/install.ps1` | BloodCore verification/generation |
| Node.js 24 | present | Reference generator + prototype serving |

Verify anytime: `powershell -ExecutionPolicy Bypass -File scripts/Check-Environment.ps1`
(exit 0 only when UE + MSBuild + Windows SDK are all found).

## 1. Generate world data (BloodCore)

```powershell
node BloodCore/reference-generator/src/cli.mjs --seed 1337 --out BloodCore/contract/world.json
node --test BloodCore/reference-generator/tests/worldgen.test.mjs   # 9/9 expected
# Blood verification (from BloodCore/blood):
& "$env:LOCALAPPDATA\Programs\BloodDL\blood-0.0.28\bin\blood.exe" check
& "$env:LOCALAPPDATA\Programs\BloodDL\blood-0.0.28\bin\blood.exe" test --engine vm
```

## 2. Create the test map (once, in the editor — no .umap can be authored headlessly)

1. Open `BloodWorld/BloodWorld.uproject` (choose UE 5.4 when prompted).
2. File → New Level → Empty Level. Save As `Content/Maps/TestWorld.uasset`.
3. Place a `PlayerStart` actor near the city spawn (anywhere is fine — the loader spawns one if absent).
4. (Optional, recommended first boot) Add nothing else: `ABloodWorldLoader` (spawned by
   `ABloodGameMode`) builds terrain/roads/buildings/NPCs/vehicles from `world.json`, and
   `ABloodEnvironmentController` spawns sun/moon/sky/fog if the level lacks them.
5. Set `BloodWorld` (our GameMode is already `GlobalDefaultGameMode` in `DefaultGame.ini`).

## 3. Build (editor or game)

```powershell
powershell -ExecutionPolicy Bypass -File scripts/Build-BloodWorld.ps1                      # BloodWorldEditor, Development
powershell -ExecutionPolicy Bypass -File scripts/Build-BloodWorld.ps1 -TargetKind Game -Configuration Shipping
```

The script regenerates `world.json`, locates UE via registry/`UE_ROOT`, invokes
`Build.bat`, and exits non-zero with instructions if prerequisites are missing.

## 4. Play / package

- Editor: open `TestWorld`, Play (PIE). Main menu → New Game.
- Command line: `UnrealEditor.exe "...\BloodWorld.uproject"`.
- Package: File → Package Project → Windows (x64), or RunUAT from the engine's BatchFiles.
  A packaged `.exe` requires the Shipping build above to succeed first — on the authoring
  machine it currently cannot, because UE/VS are not installed there yet (see
  `ENVIRONMENT_REPORT.md`). No executable is claimed to exist until that build passes.

## 5. Browser testbed (playable today, no UE)

```powershell
node scripts/serve.mjs 8000   # then open http://localhost:8000/Prototype/
```
