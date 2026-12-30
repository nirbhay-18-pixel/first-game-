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

## PBR Graphics & Rapier 3D Physics Overhaul (2026-12-30)

Modularized into `Prototype/js/`:
- `textures.js` — procedural PBR albedo + Sobel normal + roughness + alpha-cutout broadleaf/pine/grass cards (no external URLs).
- `sky.js` — atmospheric sky dome shader with procedural clouds, sun/moon/stars, cool sky-bounce fill light, and `PMREMGenerator` environment reflections.
- `terrain.js` — `MeshStandardMaterial` `onBeforeCompile` multi-material splat terrain shader (dual-scale anti-tiling blending of grass, dry grass, dirt/soil, rock, and slope rock; urban meadow/dirt breakup; dynamic wetness) + normal-mapped asphalt roads & concrete bridges.
- `vegetation.js` — branched broadleaf oak/maple trees and drooping pine conifers using alpha-cutout leaf/bough cards (no sphere trees), instanced boulders, fallen logs, and 6k–24k quality-scaled wind-swaying grass tufts with distance shrink/cull.
- `buildings.js` — normal/roughness-mapped glass curtain-wall, brick, apartment, house, and barn facades with balconies, cornices, rooftop penthouses, tiled city avenues with crosswalks, central fountain plaza, and an **enterable City Supply Safehouse** with hollow 4-wall physics and interactive hinged swinging door (`E`).
- `character.js` — sculpted articulated humanoid rig (procedural interim placeholder awaiting licensed Mixamo/glTF asset) with cap, utility jacket/vest, backpack/bedroll, rounded capsule limbs, boots, and idle/walk/run/crouch/jump/swim animation.
- `vehicles.js` — detailed car and motorcycle meshes with wheel suspension pivots, headlights (`L` + auto-night), and brake lights.
- `water.js` — horizontal GLSL flowing river shader with Fresnel sky reflection, depth tint, sun glint, and shoreline foam.
- `physics.js` — real **Rapier 3D 0.14.0** WASM (`@dimforge/rapier3d-compat`): exact `heightfield` terrain collider, static building/bridge/tree/rock/safehouse colliders, `KinematicCharacterController` (wall slide, autostep, slope climb, impulse pushing), `DynamicRayCastVehicleController` (spring-damper suspension, wheel raycasts, engine/brake/steer/friction), interactive hinged door collider, and grabbable/throwable dynamic rigid-body crates/barrels/ball (`G`).

| Check | Result |
|---|---|
| Syntax check (`Prototype/js/*.js` + `Prototype/index.html`) | ✅ all 9 modules + entry script pass `node --check` |
| Node worldgen + prototype tests | ✅ `24/24` pass |
| Live browser QA (`http://localhost:8123/Prototype/`, `1280x720`) | ✅ `0` console/WebGL errors, `0` failed requests (`11/11` local + Rapier WASM), **`Rapier 3D ON`**, `33–48 FPS` in sandboxed browser view (42–46 FPS active play); verified rich green/dry-grass PBR terrain, crisp dashed asphalt avenues, branched alpha-cutout trees, grass tufts, textured buildings, `"G — Grab barrel_red"` prompt, wall/ground collision, jumping, World Map (`M`), and unclipped controls bar |

### Honest remaining limitations
- Not photorealistic PUBG/UE5 Nanite+Lumen quality yet: procedural textures and the sculpted humanoid rig are interim assets until UE 5.4, VS 2022, Blender, and licensed character/environment assets are installed.
- Vehicles, NPCs, and buildings use the Three.js runtime; Unreal C++ compilation remains blocked on missing UE 5.4 + VS 2022.
- The enterable safehouse door faces the plaza (`+X` east), so spawning on the west side shows its back wall first — player can walk around to the east entrance and press `E` to enter.

## Phase 2 — Phase A fixes and verification (2026-12-30)

See `Docs/PHASE_2_AUDIT.md` for the full audit.

Changes made in this pass:
- Vendored Three.js 0.160.0 (`Prototype/vendor/three.module.js`) and Rapier 3D 0.14.0 (`Prototype/vendor/rapier.es.js`). Import map and `physics.js` now load local files; no CDN at run time.
- Added terrain-kinematic player fallback and simple vehicle fallback when Rapier WASM is unavailable, so the game stays playable.
- Added fall-impact damage with collapse/respawn at the city clinic (-$50), and vehicle collision-impact damage with reduced power below 30 HP and a wrecked state at 0 HP (rules in `Prototype/js/stats.js`).
- Added first-person camera toggle (`V`); player mesh is hidden on foot while in first person.
- Player movement now accelerates and decelerates smoothly instead of snapping to target speed.
- Fixed held/thrown prop forward vector (was flipping Z); NPCs now also collide with tree trunks.

| Check | Command / method | Result |
|---|---|---|
| Prototype syntax (`Prototype/js/*.js`, index module) | `node --check` | ✅ pass |
| BloodCore generator tests | `node --test BloodCore/reference-generator/tests/worldgen.test.mjs` | ✅ 9/9 |
| Prototype tests | `node --test Tests/prototype.test.mjs` | ✅ 15/15 |
| Phase 2 tests (damage rules, offline deps, wiring) | `node --test Tests/phase2.test.mjs` | ✅ 7/7 |
| Local serving | `node scripts/serve.mjs 8123` + HTTP GET | ✅ `/Prototype/`, both vendor files, `stats.js`, `world.json` all 200 |
| Live browser run (`http://localhost:8123/Prototype/`, 552×792 viewport) | Local preview browser | ✅ 0 console errors, 0 failed requests, all 13 requests local; `Rapier 3D ON`; 54–56 FPS; New Game loaded; `W` moved player 5.19 m in 1.2 s while grounded; `V` switched to first-person (camera at eye height, no body clipping) |

Not verified in the browser this pass: fall-damage event, vehicle crash damage, and the no-WASM fallback path were checked by unit tests and code inspection only; they were not triggered live in the running game. Unreal C++ still cannot be compiled on this machine.

## Not yet verifiable (requires UE 5.4 + VS 2022 install)

- Unreal C++ compilation (expected minor first-boot fixes: includes, API adjustments).
- PIE gameplay: movement feel, vehicle handling, mission completion, save/load round-trip,
  menu flows, minimap paint, day/night look, Lumen/Nanite appearance, FPS on RTX 4050.
- Packaged Windows build.

Exit criteria for claiming each of those: successful `scripts/Build-BloodWorld.ps1` run,
PIE playthrough of missions 1–3, save→reload round-trip, and a profile capture — recorded
in an updated revision of this file. Nothing above is claimed done before that evidence exists.
