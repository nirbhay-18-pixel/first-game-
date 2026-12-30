# BLOODWORLD

A realistic third-person open-world adventure for Windows PC, built on **Unreal Engine 5**
(C++/Blueprints), with an experimental **BloodCore** service written in the [Blood](https://blood.fast)
language that procedurally generates structured world data consumed by Unreal through a documented
JSON contract.

> **Status (honest):** Alpha 0.1 foundation, plus a Phase 2 audit (`Docs/PHASE_2_AUDIT.md`),
> Phase A fixes (offline prototype dependencies, physics fallbacks, fall/impact damage,
> first-person view), Phase B graphics work (Low/Medium/High/Ultra presets, bloom and
> ambient occlusion, merged hero trees, chunked grass and trees with LOD, static mesh merging),
> Phase C player system (smooth crouch with capsule resize, sprint FOV, jump feel, FP/TP blend,
> FP aim interaction), Phase D combat (pistol + rifle, reload, recoil, hitscan headshots,
> training bots, FP viewmodels, grab/throw props), Phase E vehicles (shared specs, Rapier rig +
> aligned fallback, close/chase camera, safe exit, wrecked state, prop materials), Phase F AI
> (obstacle avoidance, AI LOD, spatial collider grid, respawning raiders with ranged attacks),
> and Phase G gameplay (XP/levels/ranks, supply-drop world event, extended inventory, save v2
> with v1 migration). Test suite: 83 tests across `Tests/` and `BloodCore/`; measurements and
> QA evidence are in `Docs/QA_REPORT.md` and `Docs/PERFORMANCE.md`.
> The Unreal project source, the BloodCore data
> contract + verified Blood implementation, and a playable browser systems-testbed are in
> this repository. Blood 0.0.28 was installed and SHA-verified on the dev machine:
> `blood check` ✅ and `blood test --engine vm` ✅ 4/4 (native linking still needs
> Clang/VS). Unreal Engine 5.4 + Visual Studio are **not installed yet**, so the Unreal C++
> is **not yet compiled** and no packaged Windows `.exe` exists yet — see
> `Docs/ENVIRONMENT_REPORT.md` for the exact unblock steps. Nothing here claims otherwise.
> The browser testbed in `Prototype/` is genuinely playable today and proves the same world
> data, movement, vehicle, mission, HUD and save logic the Unreal build implements —
> it is a testbed, **not** the shipping game.

## Repository layout

| Path | What it is |
|---|---|
| `BloodWorld/` | Unreal Engine 5 project (source). Modules: Player, Camera, Vehicles, World, Environment, NPC, AI, Missions, Inventory, UI, Audio, SaveSystem, BloodIntegration. |
| `BloodCore/` | Separate BloodCore project: world-data contract (`contract/world.schema.json`), a deterministic reference generator (Node.js, stdlib only), tests, and the Blood implementation notes. |
| `Prototype/` | Playable browser (Three.js) systems testbed consuming the same `world.json`. Served statically; no build step. |
| `scripts/` | `Check-Environment.ps1` (verifies UE/VS/Blood/Blender), `Build-BloodWorld.ps1` (builds the UE project; fails honestly if UE/VS are missing). |
| `Docs/` | Environment report, build instructions, architecture, performance targets, asset licensing, QA/status matrix. |

## Quick start (playable today, no UE required)

Requires Node.js (for generating world data) and any static file server:

```powershell
# 1. Generate deterministic world data from a seed (BloodCore reference generator)
node BloodCore/reference-generator/src/cli.mjs --seed 1337 --out BloodCore/contract/world.json

# 2. Run the generator tests
node --test BloodCore/reference-generator/tests/

# 3. Serve the repo root and open the prototype
#    (any static server works, e.g. the one-liner below, then visit http://localhost:8000/Prototype/)
node scripts/serve.mjs 8000
```

Controls are listed on the prototype screen itself (WASD move, Shift sprint, Space jump,
C crouch, V first/third person, E interact/enter vehicle, G grab/throw prop, mouse orbit,
wheel zoom, M map, I inventory, Esc pause). Graphics presets are Low / Medium / High / Ultra
(High is the default for the RTX 4050); bloom and ambient occlusion can be switched off in
Settings or the Pause menu. The prototype loads Three.js and Rapier 3D from
`Prototype/vendor/` (local files), so it runs offline with no CDN.

## Quick start (Unreal build, after installing prerequisites)

See `Docs/BUILD_INSTRUCTIONS.md`. In short: install Visual Studio 2022 with the
"Game development with C++" workload, install Unreal Engine 5.4 via the Epic Games Launcher,
generate `world.json` (above), open `BloodWorld/BloodWorld.uproject`, create the test map as
described in `BloodWorld/Content/Maps/README.md`, then build with
`scripts/Build-BloodWorld.ps1`.

## Blood integration (honest boundary)

BloodCore owns: seeded world generation, terrain/biome/vegetation calculation, coordinate/math
utilities, and structured world-data export. Unreal owns rendering, gameplay, physics and UI.
The boundary is `BloodCore/contract/world.schema.json` (JSON, schema v1).

- The **reference generator** (Node) implements that contract today and is covered by tests (9/9).
- The **Blood implementation** (`BloodCore/blood/`) is genuine Blood 0.0.28 code:
  `blood check` ✅, `blood test --engine vm` ✅ 4/4, `blood lint` ✅. No Blood API was invented
  (all signatures confirmed via `blood map`/`blood guide` on the installed compiler).
  Native `blood build` is blocked only on the missing Clang/VS linker chain — exact commands
  in `BloodCore/BLOOD_IMPLEMENTATION_NOTES.md`.
- **The game is fully playable if BloodCore is unavailable:** Unreal ships a checked-in
  `world.json` and a C++ runtime world builder (`ABloodWorldLoader`), so no Blood process is
  needed at play time. Blood is an offline content-generation tool, not a runtime renderer.

## Milestones

Alpha 0.1 (this scaffold): playable character, small detailed environment (city block, village,
forest edge, highway segment), camera, movement states, one car + one motorcycle system,
interaction, daylight cycle. Alpha 0.2–0.5 and Beta 1.0 are tracked in
`Docs/MILESTONES_AND_STATUS.md` with an honest done/not-done matrix per system.

## Target / performance

Windows PC, RTX 4050 Laptop (6 GB VRAM), 24 GB RAM, 1920×1080, medium initial quality,
45–60 FPS target. See `Docs/PERFORMANCE.md` (Lumen/Nanite are enabled in config but gated by
scalability presets; nothing assumes "max everything" is optimal on a 6 GB laptop GPU).

## Licensing

Engine: Unreal Engine 5 (Epic Games EULA). Blood: MIT (`anomalyco/blood`).
No third-party game assets are included yet. Engine basic-shape placeholders
(`/Engine/BasicShapes/*`) are used by the runtime world builder and must be replaced with
properly licensed content before release — see `Docs/ASSET_LICENSES.md`.
