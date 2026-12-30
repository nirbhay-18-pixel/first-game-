# QA report

## Verified on this machine (2026-12-30)

| Check | Command | Result |
|---|---|---|
| BloodCore reference generator tests | `node --test BloodCore/reference-generator/tests/worldgen.test.mjs` | ✅ 9/9 pass (determinism, seed sensitivity, bounds, river flow, road connectivity, no buildings/vegetation in river, content counts, biome enum) |
| World generation (seed 1337) | `node BloodCore/reference-generator/src/cli.mjs --seed 1337 --out BloodCore/contract/world.json` | ✅ 4 zones, 54 buildings, 650 vegetation, 4 roads, hash `fc4fa53b` |
| Blood type/ownership check | `blood check` (BloodCore/blood) | ✅ `ok: check` |
| Blood unit/property tests (VM) | `blood test --engine vm` | ✅ 4/4 pass (incl. bounds property test, 8 cases) |
| Blood lint | `blood lint` | ✅ exit 0 (1 advice: Rng affine by design) |
| Blood native build | `blood build bloodcore.main` | ❌ blocked on missing Clang (compiler message captured in BLOOD_IMPLEMENTATION_NOTES.md) |
| Prototype gameplay tests (15) | `node --test Tests/prototype.test.mjs` | ✅ 15/15 pass (coordinates, elevation, biomes, missions, save/load, vehicles, NPCs, water, performance budgets, minimap) |
| Prototype JS syntax | extract module script → `node --check` | ✅ exit 0 |
| Prototype serving | `node scripts/serve.mjs 8123` + HTTP GET | ✅ `/Prototype/` 200 (60,426 B), `/BloodCore/contract/world.json` 200 (124,563 B, seed 1337, 4 zones/54 buildings/3 missions) |
| Environment checker | `scripts/Check-Environment.ps1` | ❌ exit 2 as expected (UE/VS missing) — script itself runs correctly |

## Not yet verifiable (requires UE 5.4 + VS 2022 install)

- Unreal C++ compilation (expected minor first-boot fixes: includes, API adjustments).
- PIE gameplay: movement feel, vehicle handling, mission completion, save/load round-trip,
  menu flows, minimap paint, day/night look, Lumen/Nanite appearance, FPS on RTX 4050.
- Packaged Windows build.

Exit criteria for claiming each of those: successful `scripts/Build-BloodWorld.ps1` run,
PIE playthrough of missions 1–3, save→reload round-trip, and a profile capture — recorded
in an updated revision of this file. Nothing above is claimed done before that evidence exists.
