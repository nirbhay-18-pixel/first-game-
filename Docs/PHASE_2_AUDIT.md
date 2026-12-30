# BLOODWORLD — Phase 2 audit (2026-12-30)

Audit of the repository at commit `4326f70` (working tree clean at audit start).
Every statement below comes from inspecting the files and running the commands listed.
Nothing is marked working just because source code exists.

## 1. What was checked

| Check | Command / method | Result |
|---|---|---|
| Git state | `git status`, `git log --oneline -20`, `git branch -a` | Clean tree on `main`, 13 commits, extra local branches `feature/prototype-polish`, `royal-termite` |
| File inventory | `glob **/*` | 82 tracked files (prototype, BloodCore, Unreal source, Docs, Tests, scripts) |
| BloodCore generator tests | `node --test BloodCore/reference-generator/tests/worldgen.test.mjs` | **9/9 pass** |
| BloodCore generator tests (directory form) | `node --test BloodCore/reference-generator/tests/` | **Fails** on Windows Node 24 (directory argument not expanded); use the file path |
| World generation | `node BloodCore/reference-generator/src/cli.mjs --seed 1337 --out …` | Pass: 4 zones, 54 buildings, 650 vegetation, 4 roads, hash `fc4fa53b` |
| Blood checks | `blood check`, `blood test --engine vm` (Blood 0.0.28 on machine) | Pass: `ok: check`, 4/4 VM tests |
| Blood native build | not re-run in this pass | Blocked on missing Clang/VS (documented in `BloodCore/BLOOD_IMPLEMENTATION_NOTES.md`) |
| Prototype tests | `node --test Tests/prototype.test.mjs` | **15/15 pass** (most are data/shape checks, not runtime checks) |
| Prototype syntax | `node --check` on every `Prototype/js/*.js` and extracted module script | Pass |
| Unreal Engine install | checked `C:/Program Files/Epic Games`, `UnrealEditor.exe` on PATH | **Not installed.** UE 5.4 + Visual Studio are still missing → Unreal C++ remains uncompiled and unverified |
| Browser dependencies | checked CDN reachability | Prototype loads Three.js and Rapier from `cdn.jsdelivr.net` at run time. **No offline/local copy existed** |

## 2. Existing features (as implemented)

- **BloodCore** — deterministic seeded world generator (terrain grid, biomes, river, roads/bridges, buildings, vegetation, spawns, missions) with a JSON contract v1. Node reference generator works; Blood implementation passes check + VM tests.
- **Prototype (Three.js + Rapier 3D)** — playable open world (2.4 km test region): city, village, forest, river, highway; PBR splat terrain, roads and concrete bridges; procedural PBR textures; atmospheric sky with sun/moon/stars/clouds, fog, dynamic day/night; weather (Clear/Cloudy/Rain/Storm) with wetness; river water shader; instanced trees/bushes/grass/rocks; textured buildings; enterable safehouse with hinged door; articulated humanoid character; NPCs with dialogue/wander/flee; deer; traffic cars; drivable car + motorcycle (Rapier raycast vehicle, suspension, wheel visuals, lights, horn); grab/throw dynamic props; missions (3), inventory/snacks, money, shops, petrol repair, pickups; map with waypoint, minimap, compass; pause/settings/main menu; 3 save slots in `localStorage`; synthesized WebAudio.
- **Unreal project source** — 13 modules (Player, Camera, Vehicles, World, Environment, NPC, AI, Missions, Inventory, UI, Audio, SaveSystem, BloodIntegration) written for UE 5.4. **Never compiled on this machine.**

## 3. Working systems (verified by running them)

- BloodCore reference generator + tests (9/9), `world.json` generation.
- Blood `check` and VM tests (4/4).
- Prototype JS syntax; static serving via `scripts/serve.mjs`; world data loading contract.
- Prototype test suite (15/15) — but note these tests cover data and helpers, not the running game loop.

## 4. Broken / defective systems found in this audit

| # | Defect | Where | Severity | Action in Phase A |
|---|---|---|---|---|
| 1 | Prototype depends on two CDN downloads at boot (Three.js, Rapier). No local copy; offline or blocked CDN = black screen | `Prototype/index.html` importmap, `Prototype/js/physics.js` | High | Vendored locally under `Prototype/vendor/` |
| 2 | If Rapier WASM fails, the player can never move and vehicles never move (`if (phys)` gates all movement) | `Prototype/index.html` `physicsStep`, `enterVehicle` | High | Terrain-kinematic player + vehicle fallback |
| 3 | Vehicle health is never reduced anywhere; "vehicle damage" only existed as a displayed bar and repair cost | `Prototype/index.html` | Medium | Collision-impact damage from sudden speed loss; wrecked vehicles lose engine power |
| 4 | Player health never drops (no damage source at all) | `Prototype/index.html` | Medium | Fall-impact damage + collapse/respawn |
| 5 | No first-person camera (requested in Phase 2 section 5) | `Prototype/index.html` `updateCamera` | Medium | Toggle with `V` |
| 6 | Held/ thrown props used `fz = -cos(yaw)` while world forward is `(sin yaw, cos yaw)` → props thrown backwards/off-axis on Z | `toggleGrabProp`, held-prop step | Low | Corrected forward vector |
| 7 | NPCs collide only with 2D building boxes, not trees/rocks | `collideBuildings2D` callers | Low | NPCs also resolve against tree colliders |
| 8 | `node --test <directory>` fails on Windows Node 24 for BloodCore tests | test invocation | Low | Use the file path (scripts already do) |
| 9 | Unreal C++ never compiled | `BloodWorld/` | High (blocked) | Cannot fix here — UE 5.4 + VS 2022 not installed |

## 5. Missing systems (compared with the Phase 2 request)

- **Weapons / combat / enemies** — no weapons, no hostile AI, no combat loop. Only wandering NPCs, deer and ambient traffic.
- **Missions** — 3 linear fetch/drive objectives; no NPC-triggered mission briefings, no fail states.
- **Inventory** — only snacks + cash; no item use beyond eating; no loot containers.
- **NPC navigation** — no navmesh/pathfinding; NPCs steer directly to random targets and stop at obstacles.
- **Vehicle systems** — no seat animation, no fuel, no per-part damage, no vehicle persistence in saves, no AI traffic collision with the player.
- **Player** — no real first-person hands/weapon view, no ledge/slope detail tuning, no crouch capsule height change (camera height only), no swimming stamina UI beyond the bar.
- **Blueprint/editor content** — no authored materials, skeletal mesh, AnimBP, maps, audio assets.
- **Packaged build** — none (blocked on UE + VS).
- **Debug/telemetry** — no built-in perf overlay beyond an FPS number; no automated browser smoke test in the repo.

## 6. Visual shortcomings

- Character is a procedural capsule/box humanoid, not a rigged animated mesh. Animation is procedural limb rotation.
- No skeletal animation blending, no facial/eye detail, no cloth.
- Trees are instanced card-based crowns plus individual "hero" trees in the plaza (many separate meshes per tree → many draw calls in the city centre).
- Grass is alpha-card instanced; no true blades, no ground-cover LODs.
- Buildings are box-based with facade textures; no interiors except the safehouse; no baked occlusion.
- No screen-space ambient occlusion, no real-time GI, no bloom/DOF; post-processing is tone mapping only.
- Weather is visual (rain points, wetness, fog); no snow, no wind-blown debris, no puddles with reflection.

## 7. Physics shortcomings

- Player is a kinematic capsule controller, not a full ragdoll/rigidbody character.
- Buildings are axis-aligned box colliders (rotated boxes use yaw only); roofs are not individually collided.
- Vehicle is a 4-wheel raycast vehicle (car) / 2-wheel (motorcycle) — good foundation, but no deformation, no per-wheel damage, no rollover recovery.
- NPCs and deer are purely visual/kinematic and do not use the physics world at all.
- Dynamic props are spawned only near the city centre; no general debris system.
- Physics runs in a fixed 60 Hz accumulator with max 4 substeps (good); no interpolation between physics steps (visual jitter possible at low FPS).

## 8. Performance observations (not profiled this pass)

- Previous QA reported 33–48 FPS in the sandboxed browser view at 1280×720; not re-measured during this audit.
- Likely costs: individual hero-tree meshes in the plaza (each tree ≈ 11 draw calls), 2048 shadow map covering 280 m, 6k–24k instanced grass with alpha test, procedural PMREM rebake only at boot (good).
- Instancing, frustum culling, fixed-step physics and quality presets exist. Grass has `frustumCulled = false` (one large instanced mesh) — acceptable but should be chunked for larger maps.
- No real GPU profiling on the RTX 4050 has been done; `Docs/PERFORMANCE.md` is still a plan.

## 9. Tooling and dependencies

- Present: Node 24.22.1, npm 11.19.1, Git 2.56, Blood 0.0.28 (`check` + VM tests), Python via `py`.
- Missing: Unreal Engine 5.4, Epic Games Launcher, Visual Studio / MSVC / Windows SDK, Clang/LLVM, Blender.
- Consequence: only the browser prototype and BloodCore can be built and verified here.

## 10. Prioritized roadmap

**Phase A — fix existing problems (this pass)**
1. Vendor Three.js and Rapier locally; prototype must boot offline. ✅
2. Physics fallback for player and vehicles when WASM is unavailable. ✅
3. Vehicle impact damage + wrecked state; player fall damage + respawn. ✅
4. First-person camera toggle (`V`). ✅
5. Fix prop throw direction; NPC vs tree collision. ✅
6. Add unit tests for damage rules and a prototype dependency check. ✅

**Phase B — environment and graphics (started in this pass, continues next)**
1. Merge/reduce hero-tree draw calls; chunk grass into culling regions. (next)
2. Add screen-space ambient occlusion and light bloom with quality gating. (next)
3. Improve character (rigged glTF with skeletal animation and blend tree). (needs licensed asset)
4. Building interiors beyond the safehouse; more building variety. (next)
5. Weather polish: puddles, spray, wind gusts on vegetation. (next)

**Phase C — player systems**
1. Crouch capsule resize, sprint FOV, landing camera response. (partly done: fall damage, view toggle)
2. Interaction ray/aim focus in first person.

**Phase D — physics**
1. Physics interpolation for dynamic props/vehicles.
2. NPC/deer collision against static world.
3. Ragdoll on collapse.

**Phase E — vehicles**
1. Per-wheel suspension tuning per vehicle type; rollover recovery; fuel; vehicle save state.

**Phase F — AI and world**
1. Hostile enemies + combat loop (weapons, hit detection, health), navmesh-style pathfinding for NPCs, wildlife behaviour.

**Phase G — gameplay**
1. Deeper inventory, mission briefing/fail states, loot containers.

**Phase H — optimization and release**
1. Real FPS profiling on RTX 4050, chunked streaming; UE 5.4 compile once installed.

## 11. Phase A outcome (completed in this pass)

Items 1–6 of the Phase A list above are implemented and verified: syntax check passes,
BloodCore 9/9, prototype 15/15, new Phase 2 tests 7/7, and the prototype ran in the local
browser with 0 console errors, 0 failed requests, all 13 requests local, Rapier 3D active,
54–56 FPS, player movement and first-person toggle confirmed. Details and limits are in
`Docs/QA_REPORT.md` (Phase 2 section). Fall damage, vehicle crash damage and the no-WASM
fallback were not triggered live in the browser; they are covered by unit tests and code
inspection only. Unreal C++ remains uncompiled because UE 5.4 and Visual Studio are not
installed on this machine.

## Phase B outcome (2026-12-30)

Implemented and verified (see `Docs/QA_REPORT.md` → Phase B):
- Quality presets reduced to Low / Medium / High / Ultra with configurable bloom and ambient occlusion; added user toggles.
- HDR post pipeline (`Prototype/js/postfx.js`): subtle depth SSAO, two-pass bloom, ACES + sRGB composite; direct render fallback.
- Hero plaza trees merged to 2 draw calls each; forest trees chunked (140 m) with frustum culling and distance LOD; grass chunked (160 m) with frustum culling, smooth shader fade and distance culling.
- Static opaque scene geometry merged by material (712 meshes → 27), saving 685 draw calls.
- Terrain de-tiling (micro-detail + macro colour variation); lighting rebalanced.

Still open for later phases: character rig animation polish, building interiors beyond the safehouse, weather particles, and actual RTX 4050 performance measurement (the preview browser runs on the Intel iGPU).
