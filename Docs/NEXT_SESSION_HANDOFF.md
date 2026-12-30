# BLOODWORLD — Next Session Handoff

Last updated: 2026-12-30 (end of the Phase B → H autonomous session).

## Git state
- Branch: `main`
- Remote: `origin` → https://github.com/nirbhay-18-pixel/first-game- (fast-forward pushes only, no force-push, history untouched).
- Commit history for this session (oldest → newest):
  - `d8d4c12` Phase A push (start of session)
  - `431a281` Phase B — `feat(graphics): optimize environment rendering and vegetation`
  - `906538b` Phase C — `feat(player): improve movement and camera systems`
  - `68a49a4` test fix for Phase C camera blend assertion
  - `aa2493e` Phase D — `feat(combat): implement combat and interaction foundations`
  - `8d672e6` Phase E — `feat(vehicles): improve vehicle physics and damage`
  - `9dbf968` Phase F — `feat(ai): improve NPC navigation and behaviour`
  - `5d154cd` Phase G — `feat(gameplay): expand world and gameplay systems`
  - `d317bf6` Phase H — `perf(game): final optimization and quality assurance`
  - follow-up docs commit — records `d317bf6` in this handoff (`git log -1`)
- Latest pushed milestone commit: `d317bf6` (Phase H). All milestones were pushed to `origin main` and verified with `git log origin/main`.
- Working tree: clean after the Phase H commits.

## What is in the repo now
- **Browser prototype (`Prototype/`)** — playable systems testbed, static files, no bundler, offline vendored Three.js + Rapier.
  - Phase B: `js/quality.js` (Low/Medium/High/Ultra presets, bloom/AO toggles), `js/postfx.js` (HDR target, depth SSAO, bloom, ACES composite, fallback), `js/merge.js` (static mesh merge), chunked grass and forest trees with LOD, merged hero plaza trees.
  - Phase C: `js/player.js` (smooth crouch with capsule resize + headroom ray, sprint FOV, jump buffer/coyote/variable jump, landing dip, accel split, FP aim pick), FP/TP camera blend.
  - Phase D: `js/weapons.js` (pistol/rifle stats, reload, recoil, spread, hitscan, headshot ×2, 2D ray-box), `js/targets.js` (4 respawning bots + ammo crate), `js/viewmodel.js` (FP weapons), HUD, grab/throw props, NPC startle.
  - Phase E: `js/vehiclePhysics.js` (car/motorcycle specs, torque curve, brake-before-reverse, speed-based steering, wet grip, exit speed limit, fallback step); Rapier rig + fallback aligned; under-terrain safety reset; close/chase vehicle camera (`V`); clear exit-spot search; wrecked state; prop material/damping tuning.
  - Phase F: `js/ai.js` (candidate-heading avoidance, think-interval LOD, raider FSM, hit chance/damage, spatial-hash collider grid for 54 building boxes + 479 tree circles); NPCs use grid + walkable targets + coarse far steps; 3 respawning raiders with LOS aggro, chase, ranged attacks, head/body hitboxes; gunfire alerts raiders and startles pedestrians.
  - Phase G: `js/gameplay.js` (XP/levels/ranks, level-up rewards, supply-drop event helpers, `migrateSave` v1→v2); HUD XP card; XP for missions/targets/raiders/caches/drops/zones; supply drop world event with teal beacon + compass/map markers; inventory journal; save v2 (XP, kills, pickups, ammo, drop, timer) keeping v1 compatibility.
  - Phase H: QA hooks (`__BLOODWORLD_TELEPORT__`, `__BLOODWORLD_SET_QUALITY__`, save/load slots, drop, XP, AI probe), `Tests/phase9.test.mjs` static integrity checks, docs.
- **BloodCore**: reference generator + tests unchanged (9/9 pass).
- **BloodWorld (Unreal Engine 5.4 C++)**: untouched this session; still **not compiled** (UE 5.4, VS C++ workload and Clang are not installed — see `Docs/ENVIRONMENT_REPORT.md`).
- **Blood native implementation**: unchanged; native linking needs Clang.

## Tests
Run all:
```
node --test BloodCore/reference-generator/tests/worldgen.test.mjs Tests/prototype.test.mjs Tests/phase2.test.mjs Tests/phase3.test.mjs Tests/phase4.test.mjs Tests/phase5.test.mjs Tests/phase6.test.mjs Tests/phase7.test.mjs Tests/phase8.test.mjs Tests/phase9.test.mjs
```
(On Windows Node 24, pass files explicitly — the directory form fails.)
Expected: 83/83 passing (see `Docs/QA_REPORT.md` Phase H for the per-file breakdown).

## Performance (measured, Intel UHD via ANGLE — lower bound; RTX 4050 NOT measured)
| Preset | Frame time | Est. FPS | Draw calls | Triangles |
|---|---|---|---|---|
| Low | 32.96 ms | 30.3 | 932 | 250,542 |
| Medium | 35.03 ms | 28.5 | 1097 | 327,644 |
| High | 42.90 ms | 23.3 | 296 | 207,544 |
| Ultra | 66.02 ms | 15.1 | 299 | 208,388 |

Sim tick 0.56 ms; JS heap stable ~40–41 MB over ~3,000 ticks. Details in `Docs/PERFORMANCE.md`.

## QA hooks (browser console)
`__BLOODWORLD_STATE__()`, `__BLOODWORLD_TICK__(frames, dt)`, `__BLOODWORLD_BENCH__(frames)`, `__BLOODWORLD_KEY__(code, down)`, `__BLOODWORLD_LOOK__(yaw, pitch)`, `__BLOODWORLD_FIRE__()`, `__BLOODWORLD_ENTER_VEHICLE__(i)`, `__BLOODWORLD_AI_PROBE__(x, z, margin)`, `__BLOODWORLD_SPAWN_DROP__(x?, z?)`, `__BLOODWORLD_ADD_XP__(n)`, `__BLOODWORLD_SAVE_SLOT__(i)`, `__BLOODWORLD_LOAD_SLOT__(i)`, `__BLOODWORLD_SET_QUALITY__(q)`, `__BLOODWORLD_TELEPORT__(x, z, yaw?, pitch?)`.
The preview tab pauses `requestAnimationFrame`, so drive time with `__BLOODWORLD_TICK__` and call `__BLOODWORLD_BENCH__(n)` before taking a frame.

## Known issues / not verified
- Unreal C++ and Blood native builds are uncompiled on this machine; every gameplay claim is for the browser prototype only.
- No RTX 4050 FPS/TGP measurement (preview browser uses Intel UHD).
- Two far worldgen villagers spawn in shallow river water (pre-existing worldgen placement).
- Raiders have no weapon mesh/tracers, use the shared walk cycle.
- Supply-drop beacon visuals, real cache pickup in-browser, drop-expiry toast, and loading a genuine old v1 save were not exercised in the browser (unit-tested or logic-verified only; see QA_REPORT Phase G/H notes).
- Preview screenshots were cropped for some Phase H captures (preview tab width); the full set of environment screenshots (forest, village, river, raiders) was not obtained.
- High/Ultra draw-call counts (296/299) were lower than Low/Medium (932/1097) in the last measurement; cause not isolated.
- Existing missions are worldgen travel objectives only; no combat/escort missions. No new audio assets (procedural WebAudio only). No new wildlife species.

## Exact next steps for the next session
1. Run the full test command above and confirm 83/83.
2. Unreal path (blocked on tooling): install Unreal Engine 5.4 + Visual Studio 2022 "Game development with C++"; run `scripts/Build-BloodWorld.ps1` / `BloodWorld/BloodWorld.uproject`; port the Phase B–G logic (quality presets, player/vehicles tuning constants, AI grid + raider FSM, XP/drop/save v2) into the Unreal modules listed in `Docs/ARCHITECTURE.md`. Do not claim UE builds until they actually compile.
3. Prototype polish candidates: give raiders a simple weapon mesh + shot tracer/flash; add a second world-event type; real mission variety (defend/kill targets); collect a clean screenshot set (city, forest, terrain/river, village, FP, TP, vehicle, raiders) after resizing the preview tab; profile on the RTX 4050 in a real browser at 1600×900 and record High/Ultra results.
4. Optional bug fix: move the two river-start villagers out of water at spawn (`spawnNPCs` already pushes out of buildings/trees; water check is not applied there).
5. Keep commit footers with `🤖 Generated with Freebuff` and push to `origin main` without force-push.
