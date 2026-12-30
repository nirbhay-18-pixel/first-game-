# BloodCore

Offline world-data generation for BLOODWORLD. Responsibilities: seeded procedural world
generation, terrain/biome/vegetation calculation, coordinate/math utilities, structured
world-data export. Boundary with Unreal: `contract/world.schema.json` (JSON v1, meters).

| Path | What |
|---|---|
| `contract/world.schema.json` | The data contract (source of truth for field names/units). |
| `contract/world.json` | Generated world, seed 1337 (checked in; regenerate anytime). |
| `blood/` | Genuine Blood implementation (package `bloodcore`). `blood check` ✅, `blood test --engine vm` ✅ 4/4 on Blood 0.0.28. Native binary pending Clang/VS install — see `BLOOD_IMPLEMENTATION_NOTES.md`. |
| `reference-generator/` | Node.js (stdlib-only) reference implementation, 9/9 tests. Produces the checked-in `world.json` today. |

Generate / test:

```powershell
node reference-generator/src/cli.mjs --seed 1337 --out contract/world.json
node --test reference-generator/tests/worldgen.test.mjs
# Blood (compiler expected in %LOCALAPPDATA%\Programs\BloodDL\blood-0.0.28\bin or on PATH):
& "$env:LOCALAPPDATA\Programs\BloodDL\blood-0.0.28\bin\blood.exe" check   # run inside blood/
& "$env:LOCALAPPDATA\Programs\BloodDL\blood-0.0.28\bin\blood.exe" test --engine vm
```

The game is fully playable if BloodCore is unavailable at runtime (Unreal loads the checked-in JSON).
