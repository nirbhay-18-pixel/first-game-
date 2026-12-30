# BloodCore — Blood implementation notes (verified against Blood 0.0.28)

## What was actually checked on this machine

The Blood compiler was **not** pre-installed. It was obtained from the official release
(`anomalyco/blood` v0.0.28, `blood-0.0.28-windows-x86_64.zip`, SHA-256
`096ab95093b94792736121437f43f5eed7a240d14030196c126db79dd1f6aa0b` — verified after download)
and unpacked to `%LOCALAPPDATA%\Programs\BloodDL\blood-0.0.28\`. `blood --version` →
`blood 0.0.28 (#905363dd, store vintage #b6a0044a)`.

| Command | Result |
|---|---|
| `blood check` (in `BloodCore/blood/`) | ✅ `ok: check` (exit 0) |
| `blood test --engine vm` | ✅ 4 passed (determinism, RNG advancement, bounds property test ×8 cases, export shape) |
| `blood lint` | ✅ exit 0 (one advice: `Rng` is intentionally affine/move-only, not `Copy` — adding `Copy` would break mutable-state semantics) |
| `blood build bloodcore.main` | ❌ blocked: `could not start clang.exe … Blood requires Clang 16+ and Windows SDK / MSVC libraries` (exact compiler message). Install LLVM + VS Build Tools per below, then the same command produces `bloodcore.exe`. |

No Blood API was invented: every std signature used (`std.f64.sin/floor/hypot/clamp`,
`std.text.push_f64/push_u64/push_bool`, `std.num.parse_u64`, `std.sys.Host/Fs/Stdio`,
`Vec.get_view`, `std.os.args`) was confirmed with `blood map --sig` / `blood guide language`
from the installed 0.0.28 compiler, and ownership rules (`let` is mutable, `let mut` removed;
`mut`/`move` at call sites; view-escape rules) were applied per compiler diagnostics.

## Layout

- `blood/package.blood` — package `bloodcore`, entry `bloodcore.main`.
- `blood/worldgen.blood` — types, mulberry32 RNG (u32-masked arithmetic replicating the
  reference generator's bit behaviour), value-noise fBm, and `generate_world(seed)`:
  zones → river → elevation/biomes → roads/bridges → buildings → vegetation → spawns → missions.
- `blood/export.blood` — manual JSON writer emitting exactly `contract/world.schema.json`
  field names/units (meters, 2 decimals via `std.text.push_f64`), tested in-VM.
- `blood/main.blood` — CLI (`--seed`, `--out`), `provide { std.sys.Host }`, writes the file.
- `../reference-generator/` — Node.js reference implementation of the same contract
  (executable today, 9/9 tests). The Blood and Node generators are **contract-equivalent and
  each deterministic per seed**; they are not byte-identical (minor RNG call-order differences
  in scatter passes). Either output is valid input for Unreal/prototype.

## Native binary (one-time unblock, same chain as Unreal)

```powershell
winget install LLVM.LLVM   # Clang 16+ + lld-link.exe
winget install Microsoft.VisualStudio.2022.BuildTools --override "--quiet --wait --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
cd BloodCore\blood
blood build bloodcore.main -o bloodcore.exe
.\bloodcore.exe --seed 1337 --out ..\contract\world.json
```

## Contract & ownership boundary

BloodCore owns offline world-data production only. Unreal never calls Blood at runtime:
it loads `contract/world.json` (schema v1) through `FBloodWorldData` (`BloodWorld/Source/BloodWorld/BloodIntegration/`).
If BloodCore is unavailable, the checked-in `world.json` keeps the game fully playable.
Blood does not render the game and does not control Unreal gameplay.

Pre-alpha caveat (upstream): Blood 0.0.28 states no compatibility before 1.0 and unaudited
crypto/TLS — BloodCore uses none of that (pure generation + file IO).
