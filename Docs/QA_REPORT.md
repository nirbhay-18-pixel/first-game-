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
| Prototype syntax | extract module script → `node --check` | ✅ exit 0 |
| Prototype serving | `node scripts/serve.mjs 8123` + HTTP GET | ✅ `/Prototype/` 200, `/BloodCore/contract/world.json` 200 (seed 1337, 4 zones/54 buildings/3 missions) |
| Prototype live browser QA | Built-in browser at `http://localhost:8123/Prototype/` | ✅ 0 console errors, 0 failed network requests, 58–76 FPS; verified main menu, New Game spawn facing city central plaza, movement/sprint stamina drain, World Map (`M`), Inventory (`I`), Pause (`Esc`), Rain weather + wet-road state, golden hour (`18.3`), and responsive non-overlapping HUD |
| Environment checker | `scripts/Check-Environment.ps1` | ❌ exit 2 as expected (UE/VS/Clang/Blender missing) — script itself runs correctly |

## Issues found and fixed in this pass

- **Prototype runtime & visual bugs:**
  - Fixed `ReferenceError: waterTime is not defined` crash in `updateWorld()`.
  - Fixed vertical river/bridge geometry (`BoxGeometry` height/depth swapped) and replaced per-frame `computeVertexNormals()` with a horizontal GLSL ripple/Fresnel/shoreline-foam river shader and proper concrete bridges with guardrails and piers.
  - Fixed floating and upside-down tree trunks; rebuilt conifers (5 irregular tiers) and broadleaf trees (diverging branches + asymmetric multi-cluster crowns), plus instanced grass tufts, boulders, circling birds, and night fireflies.
  - Unified `sunDir` across directional sunlight, sky dome shader (with twinkling night stars + moon), and river reflections; added cool sky-bounce fill light so shadowed facades/player stay readable at dusk/sunset.
  - Added terrain-following asphalt road ribbons with dynamic rain wetness darkening/roughness, detailed buildings with procedural facade/night-window textures (pitched village roofs, shop awnings, petrol station canopy & pumps), and a central city plaza (cross-avenues, sidewalks, fountain, park trees, benches, streetlamps).
  - Added real interactive World Map (`M`) with click-to-pin 3D blue waypoint beacon, Inventory & Journal (`I`/`Tab`) with usable snacks and region tracker, compass bar, vehicle headlights (`L` + auto-night), brake lights, horn (`H`), pointer-capture drag orbiting, and safe camera building-collision raycasting.
  - Adjusted responsive HUD layout and moved notifications to bottom-center to eliminate top-panel overlap at compact viewports.
- **Unreal C++ static defects (still uncompiled until UE 5.4 + VS 2022 are installed):**
  - Fixed `FString::Hash()` → `GetTypeHash(Building.Id)` in `BloodWorldLoader.cpp`.
  - Fixed `RootComponent->MoveComponent` passing absolute position instead of delta (and missing `MOVECOMP_NoFlags` argument) in `BloodVehiclePawn.cpp`.
  - Fixed `UWorld::SpawnActor(ActorClass, ...)` pointer parameters in `BloodEnvironmentController.cpp`.
  - Fixed `FLinearColor::MakeRandomSeededColour` → `FLinearColor::FromSRGBColor(FColor::MakeRandomSeededColor(...))` in `BloodNPCCharacter.cpp`.
  - Removed erroneous `const` qualifiers on `UStaticMesh*` / `UMaterialInterface*` passed to mutating Unreal setters across `BloodWorldLoader.cpp`, `BloodPlayerCharacter.cpp`, `BloodVehiclePawn.cpp`, `BloodEnvironmentController.cpp`, `BloodCheckpoint.cpp`, and `BloodNPCCharacter.cpp`.

## Not yet verifiable (requires UE 5.4 + VS 2022 install)

- Unreal C++ compilation (expected minor first-boot fixes: includes, API adjustments).
- PIE gameplay: movement feel, vehicle handling, mission completion, save/load round-trip,
  menu flows, minimap paint, day/night look, Lumen/Nanite appearance, FPS on RTX 4050.
- Packaged Windows build.

Exit criteria for claiming each of those: successful `scripts/Build-BloodWorld.ps1` run,
PIE playthrough of missions 1–3, save→reload round-trip, and a profile capture — recorded
in an updated revision of this file. Nothing above is claimed done before that evidence exists.
