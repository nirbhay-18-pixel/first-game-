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

## Phase B — Environment and graphics optimization (2026-12-30)

Changes:
- **Quality presets (`Prototype/js/quality.js`)**: Low / Medium / High / Ultra replace the old five-step list. Each preset sets pixel ratio, shadow on/off and shadow map size, grass count, grass fade distance and density, tree LOD distances, bloom and ambient-occlusion strength. Old saved presets 3–4 clamp to Ultra.
- **Post effects (`Prototype/js/postfx.js`)**: scene renders into an HDR target (half-float when available), then depth-based SSAO (half res), threshold bloom with two separable gaussian iterations (quarter res), and a composite pass with ACES filmic tone mapping + sRGB. Low disables post effects; Medium enables bloom only; High and Ultra enable bloom + AO. Bloom and AO each have a user checkbox in Settings and the Pause menu (an effect only runs when the preset allows it). If WebGL2 render targets are unavailable, the game renders directly.
- **Vegetation (`Prototype/js/vegetation.js`)**:
  - Hero plaza trees are merged into 2 meshes each (bark + leaves) instead of ~11, keeping seeded shape variation and shared cached materials.
  - Forest trees are split into 140 m chunks; each chunk is an InstancedMesh with its own bounding sphere and `frustumCulled = true`. Distance LOD hides branches/leaves beyond `treeLeafLod` and the whole chunk beyond `treeFarLod`.
  - Grass is split into 160 m chunks (420 chunks), each frustum culled. Distance culling hides chunks past the fade distance, and the grass shader shrinks tufts smoothly to zero before that (no popping). Lower presets also thin chunks deterministically when the preset is changed at runtime. Tree/boulder collision lists are unchanged.
- **Static mesh merge (`Prototype/js/merge.js`)**: all static opaque `MeshStandardMaterial` meshes without custom shaders, alpha test or transparency are merged into one mesh per material + shadow flags. Dynamic objects (player, NPCs, wildlife, vehicles, traffic, doors, pickups, markers, weather, physics props) and instanced meshes are skipped. In the running game this merged 712 meshes into 27 merged meshes (685 fewer draw calls).
- **Terrain (`Prototype/js/terrain.js`)**: added high-frequency grass/dirt micro-detail sampling and large-scale macro colour variation to break up visible tiling.
- **Lighting (`Prototype/js/sky.js`)**: slightly reduced sun and hemisphere intensity to balance the added bloom/AO; shadow radius set for softer edges.
- **Debug**: `window.__BLOODWORLD_BENCH__(frames)` renders frames with a GPU readback and returns average frame time, draw calls and triangles; `window.__BLOODWORLD_STATE__()` now also reports quality, post-fx info, draw calls, triangles, grass/tree chunk counts, visible grass and merge stats.

| Check | Command / method | Result |
|---|---|---|
| Syntax check (all modules + index module) | `node --check` | ✅ pass |
| BloodCore generator tests | `node --test BloodCore/reference-generator/tests/worldgen.test.mjs` | ✅ 9/9 |
| Prototype tests | `node --test Tests/prototype.test.mjs` | ✅ 15/15 |
| Phase 2 tests | `node --test Tests/phase2.test.mjs` | ✅ 7/7 |
| Phase B tests (`Tests/phase3.test.mjs`) | `node --test Tests/phase3.test.mjs` | ✅ 8/8 (presets, gating, mesh merger, chunking/LOD wiring, postfx pipeline) |
| Live browser run (local preview, 1600×900 viewport) | All four presets switched at runtime | ✅ 0 console errors, 0 failed requests; Low/Medium/High/Ultra all render; drawing buffer 1400×787 / 1700×956 / 2000×1125 / 2500×1406 (devicePixelRatio 1.25); `Rapier 3D ON`; static merge 712 → 27 meshes; hero trees, grass, buildings, roads and plaza render correctly |
| Draw calls at High (all render passes) | `__BLOODWORLD_BENCH__` | 1644 before this pass → 1129 after merge + grass chunking |
| Frame time in preview browser (Intel UHD Graphics via ANGLE, NOT the RTX 4050) | `__BLOODWORLD_BENCH__` steady readings | Low 32.9 ms (30 fps) @1400×787 · Medium 47.1 ms @1700×956 · High 67.5 ms (15 fps) @2000×1125 · Ultra 60.3 ms @2003×1125–2500×1406 |

Honest limits: the preview browser on this machine runs on the **Intel UHD integrated GPU**, not the RTX 4050, so these frame times are a lower bound and do not verify the 60 FPS target on the target laptop GPU. The local browser tab also pauses `requestAnimationFrame`, so frame timing was measured with the synchronous readback benchmark instead of the in-game FPS counter. On the integrated GPU the pipeline is fill-rate bound (frame time scales with pixel count), so Medium is the safer default there; High (pixel ratio 1.0) remains the default for the RTX 4050.

## Phase C — Advanced player system (2026-12-30)

Changes:
- **Player rules module (`Prototype/js/player.js`)**: pure, Node-tested constants and functions for capsule sizes, eye heights, movement speeds, acceleration, jump buffer/coyote/cut, landing dip, sprint FOV and first-person aim ray picking.
- **Smooth crouching + capsule resize**: `crouchBlend` interpolates over 0.16 s. With Rapier, the capsule half-height is resized every physics step (`setCapsuleHalfHeight`, 0.55 → 0.22) and the body centre moves down to keep feet planted. Standing up is blocked when a raycast finds no headroom (`hasHeadroom`). Swim auto-crouches.
- **Movement**: ground/air acceleration split (sprint 26, walk 18, crouch 14, air 6; ground deceleration 30, air 2.5), slower backpedal (0.78×) and strafing (0.9×), slightly tighter strafe in first person. Crouch overrides sprint. Character rig blends crouch pose and landing dip.
- **Jump and landing**: jump buffer (0.12 s) + coyote time (0.12 s), variable jump height when Space is released early, fresh-press requirement (holding Space no longer auto-jumps), landing dip (knee bend + camera dip) scaled by impact speed, landing thud sound below the hard-damage threshold. Fall damage rules are unchanged.
- **Sprint FOV**: field of view eases from 60° up to 68° while sprinting; vehicles get a small +5° speed kick. Projection matrix updates only when FOV changes.
- **Smooth camera transitions**: first/third-person toggle now blends camera position and look target over 0.22 s instead of snapping. First-person pitch range extends to ±1.15 rad so the player can look up. Camera keeps building collision in third person.
- **First-person interaction aiming**: in first person the interaction prompt uses the aim ray from the camera (`pickAimTarget`, max 6.5 m, target radii 1.15 m / 2.1 m for vehicles) before falling back to proximity. A centre crosshair shows only in first person.
- **Debug hooks**: `__BLOODWORLD_KEY__(code, down)` and `__BLOODWORLD_TICK__(frames)` advance the simulation deterministically for automated QA.

| Check | Command / method | Result |
|---|---|---|
| Syntax check (all modules + index module) | `node --check` | ✅ pass |
| Phase C tests (`Tests/phase4.test.mjs`) | `node --test Tests/phase4.test.mjs` | ✅ 8/8 (capsule blend, speeds, acceleration, jump rules, landing dip/FOV, aim ray) |
| Live simulation via `__BLOODWORLD_TICK__` (Rapier 3D ON) | Start game at city spawn | ✅ walk settles at 4.8 m/s (6.63 m in 90 frames from rest); sprint 8.2 m/s with FOV 68° and stamina drain; crouch speed 2.1 m/s with capsule half-height 0.55 → 0.22 and blend 1 → 0; jump rises 0.9 m and lands grounded at the same height; holding Space did not auto-jump again after landing |
| First/third person blend | Tick + screenshot | ✅ fpBlend 0 → 0.3 → 1 over ~0.45 s; crosshair shown in first person and hidden in third person; first-person screenshot shows eye-height view with no body clipping |
| Console / network | Preview browser logs | ✅ 0 console errors, 0 failed requests |
| All test suites | worldgen + prototype + phase2 + phase3 + phase4 | ✅ 47/47 |

Not verified live: the first-person interaction *ray* path in the running game (targets were not lined up in front of the spawn), and the headroom check for standing under a low ceiling. Both are covered by unit tests and code inspection only. Walking on stairs/steep slopes was not re-tested in this pass.

## Phase D — Combat and interaction foundations (2026-12-30)

Changes:
- **Weapon rules (`Prototype/js/weapons.js`, pure & unit tested)**: two original weapons — Service Pistol (34 dmg, 3.5 shots/s, 12/36, 1.35 s reload) and Field Rifle (24 dmg, 9 shots/s, 30/90, 2.0 s reload). Ammo, fire-rate cooldown, reload start/complete/cancel-on-switch, partial reloads from reserve, dry state, ammo resupply, deterministic spread cone, hitscan ray-sphere test, headshot (×2) / body (×1) multipliers, 2D building wall occlusion and player damage clamp.
- **Combat loop (`index.html`)**: short left click fires (works in first and third person; dragging still orbits the camera), `1`/`2` switch weapons, `R` reloads, empty magazine auto-starts a reload. Recoil kicks the camera pitch (less in third person) with small random yaw. Bullets hit targets, push physics props with an impulse, and startle NPCs (they flee for a few seconds and speak a line). Wall hits stop the shot.
- **Training targets (`Prototype/js/targets.js`)**: four procedural training bots in front of the city spawn with head and body hit spheres, health, hit flash/wobble, kill count, and 6 s respawn. An ammo resupply crate (interact with `E`, 20 s restock timer) refills spare ammo for free.
- **Viewmodel (`Prototype/js/viewmodel.js`)**: original procedural pistol and rifle meshes attached to the first-person camera, with recoil kick, sway/bob, reload dip and a muzzle flash. Hidden in third person and in vehicles. The first-person player mesh and shadow are hidden while aiming down the viewmodel.
- **Feedback & HUD**: hit marker (gold for headshots), ammo panel with magazine/reserve/reload progress/kill count, red damage vignette helper `hurtPlayer(amount, msg)` for future threats, gunshot/reload/hit sounds via the existing WebAudio synth.
- **Inventory foundation**: weapon loadout state (slots, ammo, kills) is kept in one `loadout` object used by the HUD, reload/resupply and combat.

| Check | Command / method | Result |
|---|---|---|
| Syntax check (all modules + index module) | `node --check` | ✅ pass |
| Phase D tests (`Tests/phase5.test.mjs`) | `node --test Tests/phase5.test.mjs` | ✅ 9/9 (definitions, loadout/switch, fire/cooldown/empty/reload, resupply, spread cone, hitscan, damage, wall occlusion, wiring) |
| Live simulation via `__BLOODWORLD_FIRE__` / `__BLOODWORLD_LOOK__` / `__BLOODWORLD_TICK__` (Rapier 3D ON) | Aim at training bot 2 (11.99 m away) | ✅ first pistol headshot took HP 100 → 32 (68 dmg); recoil moved the view so follow-up shots missed until re-aimed; a re-aimed headshot killed the bot (HP 0, kills 1); cooldown blocked a too-fast second shot; the bot respawned after 6 s with HP 100 |
| Weapon switch + reload | Key events `Digit2`, `KeyR` | ✅ switched to rifle (30/90); fire → 29; reload started (`reloading: true`, mag 29); after 2.0 s → mag 30, reserve 89 |
| First-person HUD + viewmodel | Screenshot at 1600×900 | ✅ four training bots visible in front of spawn; pistol viewmodel bottom-right; weapon panel shows "Service Pistol · 1 down", "8 / 36" and hints; crosshair centred; 0 console errors |
| All test suites | worldgen + prototype + phase2 + phase3 + phase4 + phase5 | ✅ 56/56 |

Not verified live: the click-to-fire pointer handler (shots were fired through the debug hook), the muzzle flash frame, ammo crate interaction and NPC startle reaction; these are covered by unit tests and code inspection only. There are still no hostile enemies — they are planned for Phase F.

## Phase E — Vehicles and world physics (2026-12-30)

Changes:
- **Shared vehicle tuning (`Prototype/js/vehiclePhysics.js`, pure & unit tested)**: specs for car and motorcycle (engine force, reverse factor, brake/idle/coast forces, steering limit with high-speed reduction, top speed, reverse limit, grip and wet grip, suspension stiffness/compression/relaxation/travel, wheel radius, rest length, fallback acceleration). Functions: `engineForce` (torque curve fading near top speed, brake-before-reverse), `brakeForceFor` (handbrake, opposite-pedal braking, parked brake, coasting, engine braking), `steerLimit`, `wheelFriction`, `canExitVehicle` (max 6 m/s ≈ 22 km/h), `kmh`, `gearLabel`, and `fallbackSpeedStep`.
- **Rapier rig (`physics.js`)**: suspension stiffness/compression/relaxation/travel, grip and wheel radius now come from the shared specs; side friction stiffness raised to 1.5. Both vehicles are still created with Rapier raycast controllers (`DynamicRayCastVehicleController`).
- **Driving (`index.html`)**: engine/brake/steer/friction are computed from the specs; acceleration fades near top speed; pressing the opposite direction brakes first; steering tightens at speed; wet roads reduce grip; wrecked vehicles (0 HP) lose all engine power and show a one-time message; petrol repair clears the wrecked flag. Vehicle gear display uses `gearLabel`.
- **No-Rapier fallback kept and aligned**: terrain-following fallback now uses `fallbackSpeedStep`, the same steering limit, spec top speed/reverse limits, crash damage, and front-wheel steering visuals in addition to wheel spin.
- **Collision reliability**: a safety check in the physics sync puts a vehicle back on the terrain surface if it ever falls more than 3 m below it (velocity reset). Entering/exiting: exit is blocked above 22 km/h; the exit position tries right side, left side, then behind, picks the first spot clear of buildings/trees, and resets the player capsule to standing.
- **Vehicle camera**: `V` while driving toggles between the chase camera and a close bonnet/rider camera. Chase camera alignment speed rises with vehicle speed and FOV gets a small speed kick.
- **Object physics**: prop materials retuned — crate friction 0.82/restitution 0.08, barrels 0.46/0.20, ball 0.42/0.72, with linear/angular damping so props settle instead of sliding forever.
- **Test hook**: `__BLOODWORLD_ENTER_VEHICLE__(index)` enters a vehicle for automated QA; state probe now lists vehicles and the camera mode.

| Check | Command / method | Result |
|---|---|---|
| Syntax check (all modules + index module) | `node --check` | ✅ pass |
| Phase E tests (`Tests/phase6.test.mjs`) | `node --test Tests/phase6.test.mjs` | ✅ 7/7 (specs, engine torque curve, brake logic, steering/grip, exit safety/gears, fallback integration, wiring) |
| Live simulation with Rapier 3D ON (car) | `__BLOODWORLD_ENTER_VEHICLE__(0)` + ticked input | ✅ both spawned vehicles have Rapier rigs; holding W for 2.5 s reached 6.82 m/s (25 km/h) and moved 9.5 m; braking for 2 s stopped the car (7.34 → −0.06 m/s); exit was blocked at 7.34 m/s and allowed after stopping (player grounded, capsule back to 0.55); close camera toggled with `V` |
| Close vehicle camera | Screenshot | ✅ bonnet view along the car heading on the city road, 0 console errors |
| All test suites | worldgen + prototype + phase2..phase6 | ✅ 63/63 |

Not verified live: the no-Rapier vehicle fallback (unit tested only), the under-terrain safety reset (not triggered), the clear-exit-spot search next to a wall, and the wrecked-state message (damage taken by driving into a building was not triggered in the browser this pass; crash damage rules are unit tested). Top speed on an open road was not reached in the ticked test.

## Phase F — NPC and AI systems (2026-12-30)

Changes:
- **New pure AI module (`Prototype/js/ai.js`)**:
  - `aiThinkInterval(dist)` — AI LOD: re-plan interval 0.2 s (<30 m), 0.6 s (<80 m), 1.5 s (<140 m), 4 s beyond.
  - `chooseHeading(x, z, dx, dz, { lookahead, isBlocked })` — obstacle avoidance by trying the desired heading, then a fan of ±0.45/0.9/1.4/2.0 rad turns, checking two look-ahead points; turns back if fully blocked.
  - `enemyStateFor(...)` — raider state machine (`idle`/`chase`/`attack`) with aggro, lose and attack ranges and line-of-sight gating.
  - `raiderHitChance(dist, playerSpeed, crouched)` and `raiderShotDamage(rng)` — accuracy falls with distance and against moving/crouching targets; 5–9 damage.
  - `RAIDER` tuning constants (80 HP, 24 m aggro, 36 m lose, 26 m attack, 1.4 s shot interval, 3.4 m/s chase, 8 m stop, 25 s respawn).
  - `createColliderGrid(boxes, circles, cellSize)` — spatial hash of building boxes and tree trunks (54 boxes, 479 trunks, 64 m cells) with `collide(pos, radius)` (push-out) and `blocked(x, z, margin)` queries. Replaces looping every building + tree for NPCs and the fallback player collider.
- **Wandering NPCs (`index.html`)**: `collideStatic2D` now uses the spatial grid (plus world clamp). NPCs pick wander targets only on walkable ground (`aiBlocked` = world edge, river water, building/tree grid), steer around obstacles with `chooseHeading`, and move in coarse time steps when far (0.1 s >45 m, 0.25 s >100 m, 0.4 s >170 m) and every frame when near. NPCs are simulated up to 260 m (was frozen at 170 m). NPC spawn points that land inside a building/tree are pushed out at spawn. Stuck NPCs drop the target and choose a new one.
- **Raiders (Phase F enemies)**: three hostile raiders spawn in a camp 44 m behind the city spawn (outside aggro range; player must approach). They detect the player with building line-of-sight checks at throttled intervals, chase with avoidance, fire hitscan-like shots using `raiderHitChance` and `hurtPlayer` (5–9 dmg), ignore players in vehicles, can be shot (head ×1.6, body ×1.0 hitboxes in `collectHitSpheres`), show hit markers, drop when HP reaches 0, count kills, and respawn at their camp after 25 s. Gunfire within 32 m alerts raiders and startles nearby pedestrians. `raider` role name added.
- **QA hooks**: state probe now returns `enemies[]` (x, y, z, health, alive, state, respawn), `npcs[]` (role, x, z, blocked, hasTarget, wait), `ai.colliders`, and `camera`. Added `__BLOODWORLD_AI_PROBE__(x, z, margin)`.

| Check | Command / method | Result |
|---|---|---|
| Syntax check (all modules + index module) | `node --check` | ✅ pass |
| Phase F tests (`Tests/phase7.test.mjs`) | `node --test Tests/phase7.test.mjs` | ✅ 7/7 (think intervals, rotateDir, chooseHeading straight/wall/blocked, enemy state machine, hit chance/damage bounds, collider grid push-out/blocked/multi-cell, wiring) |
| NPC wandering (live, 20 s ticked) | 1200 frames, player at city spawn | ✅ 7/7 NPCs within 260 m moved (1.2–17.3 m each, never standing still); tick cost ~1.96 ms/frame including all sim; console clean |
| Raider aggro/attack | Player walked ~20 m back toward camp | ✅ 2 raiders switched to `attack` at ~24 m; player HP 100 → 68 → 52 over the fight; raiders stopped at ~8 m |
| Raider shooting (player → raider) | First-person aim + `__BLOODWORLD_FIRE__()` | ✅ body hit 80 → 46, kill counted, headshots killed (×1.6 mult), all 3 raiders down and counted; respawned at 80 HP after 25 s; player HP 47 after the fight |
| All test suites | worldgen + prototype + phase2..phase7 | ✅ 70/70 |

Notes / known issues:
- Two far villagers (worldgen spawn points near the river, ~1.7 km from the city) start in shallow water (`groundYAt` −0.68 / −1.23). They are outside simulation range at spawn; when approached they choose walkable targets and avoid water. This is a pre-existing worldgen spawn placement, not fixed in this phase.
- Raiders have no dedicated mesh animation beyond the shared walk cycle; no gun model on raiders and no tracers (shot sound + hit feedback only).
- Chasing/avoidance was verified around the city; open-field and dense-forest chase paths were not separately tested.

## Phase G — World and gameplay systems (2026-12-30)

Existing systems kept (not rewritten): day/night clock (`G.hour`, pause-menu hour slider), weather state machine + wetness + rain/thunder/fireflies, deer/wildlife + birds, procedural WebAudio (footsteps, guns, rain/wind, thunder, UI blips), main missions from worldgen, hidden pickups, shops/petrol/ammo crate, inventory & map modals, pause menu with quality/bloom/AO sliders, 3 local save slots.

Added / extended:
- **New pure module (`Prototype/js/gameplay.js`)**:
  - XP & progression: `xpThreshold(level)` (100, 250, 450, 700…), `levelForXp`, `rankForLevel` (Rookie, Runner, Enforcer, Veteran, Legend), `xpProgress` (`{level, rank, into, need, pct}`), `applyXp(xp, amount)` (returns levels gained and reward: +$50×(L−1) and +1 snack per new level). `XP_REWARDS`: target 25, raider 60, mission 100, pickup 30, supply drop 40, zone discovery 20.
  - Supply-drop world event: `DROP` tuning (first drop 30 s, then 70–120 s, lifetime 150 s, collect radius 4 m, 45–130 m away), `dropDelay`, `dropReward` ($60–100, 1–2 snacks, ammo resupply, 40 XP), `pickDropSpot(px, pz, size, isBlocked, rng)` (random walkable spot, world-clamped), `dropCollected`, `dropRemaining`.
  - Save migration: `SAVE_VERSION = 2`, `migrateSave(s)` upgrades v1 saves (no XP, kills, pickups, ammo, drop) to complete v2 snapshots with clamps and validation (`legacy` flag when pickup state is missing). Rejects unknown versions or missing positions.
- **Progression wiring (`index.html`)**: `prog = { xp }`; `addXp(amount, reason)` adds XP, shows a level-up toast with cash/snack rewards plus a three-note WebAudio jingle and refreshes the mission/money HUD. XP is granted for mission completion, target kills, raider kills, cache pickups, supply drops and first-time zone discovery. New HUD card under the mission card with `Lv N · Rank · into/need XP` and a gold XP bar.
- **Supply drop event (`index.html`)**: timer-driven event spawns a drop (`pickDropSpot` with `aiBlocked` so it never lands in water/buildings/trees), shows a teal beacon + pulsing ring in the world, a teal dot on compass and world map, a toast on spawn, blinks in its last 20 s and expires with a toast. Walking into the 4 m radius collects it: cash, snacks, ammo resupply and 40 XP. Only runs after the game starts.
- **Inventory & journal**: shows Level/Rank/XP bar, cash, snacks (eat button), weapon ammo + enemies down (total kills), caches found, and the supply-drop status (time left + distance, or countdown to the next one).
- **Save/load v2**: saves/restores XP, kills, pickup taken flags, per-weapon magazine/reserve ammo, active supply drop and drop timer in addition to the previous fields. v1 saves still load (pickups untouched). Loading resets weapon reload/cooldown state. New Game resets XP, loadout and drop state.
- **QA hooks**: `__BLOODWORLD_SPAWN_DROP__(x?, z?)`, `__BLOODWORLD_ADD_XP__(n)`, `__BLOODWORLD_SAVE_SLOT__(i)`, `__BLOODWORLD_LOAD_SLOT__(i)`; state probe adds `progression`, `kills`, `pickupsTaken/Total`, `drop`, `dropTimer`.

| Check | Command / method | Result |
|---|---|---|
| Syntax check (all modules + index module) | `node --check` | ✅ pass |
| Phase G tests (`Tests/phase8.test.mjs`) | `node --test Tests/phase8.test.mjs` | ✅ 7/7 (XP thresholds/levels/ranks, xpProgress, applyXp single/multi level-up rewards, drop delay/reward/radius, pickDropSpot bounds+blocked+null, migrateSave v1→v2 + clamps + rejects, wiring) |
| New Game state | Live | ✅ Lv 1 Rookie 0/100 XP, $250, drop timer 30 s, 0/26 caches |
| Natural supply drop | Ticked 34 s | ✅ drop spawned at (505.6, 651.5), 93.9 m from player, walkable spot (blocked probe false), next timer 84.5 s |
| Drop collection | Forced drop 1.5 m from player, ticked | ✅ money 250 → 349, XP 0 → 40, drop cleared, next timer ~80 s |
| Level up | `__BLOODWORLD_ADD_XP__(80)` | ✅ 120 XP → Lv 2 Runner, +$50, +1 snack; HUD `Lv 2 · Runner · 20/150 XP` and 13% bar |
| Save/load round-trip | Slot 1 save → add 200 XP → load | ✅ XP 120, Lv 2 Runner, money, drop timer and position restored |
| Ammo save/load | Fire → save (mag 10) → fire (9) → load | ✅ magazine restored to 10, reserve 36 |
| Inventory modal | KeyI | ✅ Shows Level 2 Runner 20/150 XP, cash, Trail Snacks ×4, weapons & ammo, caches 0/26 and supply-drop status |
| Screenshot | 1920×1080 | ✅ HUD with XP card and level-up toast, city skyline, trees, road, training bots, third-person player; console clean |
| All test suites | worldgen + prototype + phase2..phase8 | ✅ 77/77 |

Not verified live: cache pickup (its +30 XP path is wired and the pickup code path is unchanged apart from the XP call; no cache was collected in the browser this pass), v1 save loaded inside the browser (migration is unit tested; New Game uses the v1 shape through `applySave` and worked), supply-drop expiry toast, and supply drop beacon visuals on screen (marker drawn on compass/map code paths, not screenshotted).
Not added this phase: new mission types (existing travel missions only), new weather types, new wildlife species, new ambient/music tracks, extra settings beyond the existing ones.

## Phase H — Final QA, performance and handoff (2026-12-30)

QA performed:
- `node --check` on all 19 prototype modules and the extracted inline module — pass.
- Static integrity (`Tests/phase9.test.mjs`): every import in `Prototype/index.html` and its modules resolves to a local file (21 files, import map `three -> ./vendor/three.module.js`, Rapier vendored); no external `src`/`href` URLs; every `$('id')` lookup has a matching element id; all 14 QA hooks and the state-probe keys are present; docs exist.
- Test suites: `BloodCore/reference-generator/tests/worldgen.test.mjs` (9), `Tests/prototype.test.mjs` (15), `Tests/phase2` (7), `phase3` (8), `phase4` (8), `phase5` (9), `phase6` (7), `phase7` (7), `phase8` (7), `phase9` (6) → **83/83 pass** (0 failures).
- Dev server: `node scripts/serve.mjs 8123`, `GET /Prototype/` → 200; every module loaded by the browser came from local files.
- Browser console: clean (no errors, no failed requests) across reloads and all Phase E/F/G/H interaction scripts. No broken assets (all HUD/sky/terrain/city/vehicle assets are procedural or vendored).
- Production build: the prototype has no bundler step; "build" = static files + vendored modules, verified by the import/DOM static test and the live server. Unreal C++ and the Blood native build remain **uncompiled** (Unreal 5.4 / Visual Studio C++ / Clang are not installed on this machine) — not verified here, see `Docs/ENVIRONMENT_REPORT.md`.

Prototype measurements — Phase H (after Phases B–G), 1600×900 viewport, devicePixelRatio 1.25, city spawn, 40 frames per preset via `__BLOODWORLD_BENCH__` (includes 1 px `readPixels` GPU sync). GPU: ANGLE Intel UHD (integrated) — the preview browser does **not** use the RTX 4050, so these are a lower bound, not target-hardware results.

| Preset | Drawing buffer | Draw calls | Triangles | Avg frame time | Est. FPS | Visible grass |
|---|---|---|---|---|---|---|
| Low | 1400×787 | 932 | 250,542 | 32.96 ms | 30.3 | 815 |
| Medium | 1700×956 | 1097 | 327,644 | 35.03 ms | 28.5 | 1703 |
| High | 2000×1125 | 296 | 207,544 | 42.90 ms | 23.3 | 4768 |
| Ultra | 2500×1406 | 299 | 208,388 | 66.02 ms | 15.1 | 5567 |

- Frame time is dominated by fill rate at these resolutions on the integrated GPU. The draw-call count at High/Ultra was much lower than at Low/Medium in this pass (296/299 vs 932/1097); the exact cause was not isolated (camera-visible grass chunks and per-preset grass/detail batching differ). Treat draw calls per preset as measured, not explained.
- Simulation (no rendering): **0.56 ms per tick** at High with 22 NPCs, 3 raiders, 2 vehicles, targets and props running.
- Memory: JS heap 39.6 → 40.7 → 41.2 MB over the first 600 ticks, then oscillating 39.9–41.2 MB across 2,400 more ticks (no upward trend; renderer info not tracked over time, so a GPU leak was not ruled out beyond the visible frame stability).
- Previous Phase B measurements (before Phases C–G) were Low 32.9 ms / Medium 47.1 ms / High 67.5 ms / Ultra 60–80 ms; High improved in this pass (67.5 → 42.9 ms at the same 2000×1125 buffer), though the run-to-run variance of the shared integrated GPU is not controlled.

Live verification summary for Phase H:
- New Game → third-person city spawn, HUD (HP/ST, mission, XP card, clock/weather/zone/FPS/physics, minimap, cash/snacks, weapon panel), training bots visible, 0 console errors.
- First-person toggle (`V`): `firstPerson=true`, `fpBlend` 1, FOV 60; rendered view shows grass, road, trees, buildings.
- Vehicles (Phase E): entered car with Rapier rig, drove 9.5 m, braked to rest, exit blocked at 7.34 m/s and allowed after stopping; close camera toggled.
- AI (Phase F): raiders aggro at ~24 m, chase to ~8 m, damage the player; player killed them with body/head shots and they respawned after 25 s; 7/7 NPCs moved in 20 s.
- Gameplay (Phase G): XP/level-up, supply drop lifecycle (spawn 94 m away on walkable ground, collect for cash/XP, timer reset), save/load round-trip (XP, money, ammo, drop timer, position), inventory journal rendering.
- Screenshots captured during Phases E–H: first-person view with pistol viewmodel and training bots; third-person city spawn/plaza with merged trees and skyline (1920×1080, Phase G HUD + level-up toast); close vehicle camera (bonnet view on the city road); partially cropped views after preview reload showing HUD/road/trees in third- and first-person. The preview tab's screenshot area was narrow for some captures, so a full-set of screenshots (forest, village, raiders, river) was not obtained.

Known issues and limitations (honest):
- Unreal Engine project and Blood native build are uncompiled on this machine; all gameplay claims above are for the browser prototype only.
- No RTX 4050 FPS measurement was possible from the preview browser.
- Two far worldgen villagers start in shallow river water (pre-existing spawn placement).
- Raiders have no weapon model/tracers and only use the shared walk cycle.
- Supply-drop beacon, cache pickup and drop-expiry toast were not visually screenshotted/collected in-browser (logic and unit tests only, except the drop collection path which was verified via a forced drop).
- The v1→v2 save migration is unit tested; a real pre-Phase-G save was not loaded in the browser.
- Mission types remain the worldgen travel objectives ("reach the beacon"); no combat or escort missions were added.
- No audio/music assets were added; all sound is procedural WebAudio (footsteps, gunshots, thunder, rain/wind ambience, UI blips).
- No wildlife species were added beyond existing deer, birds and fireflies.
