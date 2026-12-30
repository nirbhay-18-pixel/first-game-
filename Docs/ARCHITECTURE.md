# Architecture

## Principles

1. **Playable foundation first.** The game boots from a bare project: no editor-authored
   assets are required. Input actions/contexts are built in C++ at runtime; HUD/menus are
   code-built UMG; the test world is built from data at runtime. Editor authoring (maps,
   materials, skeletal meshes, PCG graphs) upgrades visuals without changing gameplay code.
2. **Blood is offline.** BloodCore generates `world.json` (contract v1). Unreal loads and
   builds from it. No runtime Blood process; the game is fully playable without BloodCore.
3. **Modular by folder** under `Source/BloodWorld/`: Player, Camera, Vehicles, World,
   Environment, NPC, AI, Missions, Inventory, UI, Audio, SaveSystem, BloodIntegration, Core.
4. **Honest placeholders.** Engine basic shapes stand behind replaceable interfaces
   (documented at each site). No fake buttons, no stubbed "success" paths — unassigned
   audio/material assets no-op safely and the limitation is written down.

## Module map

| Module | Key types | Responsibility |
|---|---|---|
| Core | `BloodTypes` (enums, `IBloodInteractable`, `UBloodGameSettings`) | Shared vocabulary + interaction contract |
| Player | `ABloodPlayerCharacter`, `ABloodPlayerController` | Locomotion states, health/stamina, swim, footsteps, interaction focus; menus/pause flow |
| Camera | `UBloodCameraRig` | Spring-arm rig: collision test, lag, smooth zoom (character + vehicles) |
| Vehicles | `ABloodVehiclePawn` | Kinematic driving model (throttle/brake/reverse, speed-sensitive steering, ground/slope alignment, sweep-collision damage, traffic waypoints), possess-based enter/exit |
| World | `ABloodWorldLoader`, water/pickup/shop/petrol actors | Runtime builder from contract data (ISM ground/roads/river/vegetation; spawned buildings/vehicles/NPCs/pickups/checkpoints) |
| Environment | `ABloodEnvironmentController`, `UBloodRainComponent` | Day/night (sun/moon/sky/fog find-or-spawn), weather FSM, rain ISM, thunder, wetness, ambient audio |
| NPC | `ABloodNPCCharacter` | Daily routines, steering, reactions (flee sprint/vehicle), dialogue, distance LOD; wildlife role |
| AI | `UBloodSteeringComponent` | Seek/Arrive/Flee/Combine math shared by NPCs |
| Missions | `ABloodMissionManager`, `ABloodCheckpoint` | Linear chain from contract data, vehicle requirements, rewards, save hooks |
| Inventory | `UBloodInventoryComponent` | Money + item stacks (owned by player) |
| UI | `ABloodHUD`/`UBloodHUDWidget`/`UBloodMinimapWidget`, menus | Code-built UMG: bars, tracker, clock, prompt, dialogue, minimap (Slate-painted from contract data), main/pause menus wired to saves/settings |
| Audio | `BloodAudioStatics` + per-system users | Safe helpers; footsteps (surface lookup), engine pitch, rain/wind loops, thunder — assets assigned in editor |
| SaveSystem | `UBloodSaveGame`, `UBloodSaveSubsystem` | Versioned (v1) + FNV-checksummed slots 1–3 + settings slot; validate-then-apply; quality/volume/invert settings |
| BloodIntegration | `FBloodWorldData` | Typed contract structs + JSON parsing/validation + meter→UE conversion |

## Key design decisions (and why)

- **Loader vs. editor level:** a `.umap` cannot be authored without the editor binary, so the
  Alpha world is data-built at runtime. The shipping path (Alpha 0.2+) authors a
  World Partition level + Landscape from the same elevation/zone data and scatters with PCG
  (plugin enabled in `.uproject`); gameplay code is unchanged since everything spawns from
  the same contract. The loader remains the fallback/test-world builder.
- **Custom kinematic vehicle** instead of ChaosVehicle for Alpha: deterministic, no extra
  plugin/physics assets needed, ground-following on the generated terrain. Upgrade path:
  replace the movement core with `ChaosVehiclePawn` behind the same enter/exit/damage API.
- **Code-built input & UI:** guarantees first-boot playability from a bare checkout.
- **Swimming:** water-volume overlap → Flying locomotion with vertical input + shallow-water
  exit trace. Proper buoyancy/physics volumes come with the authored water milestone.
- **Collisions on ISM:** ground/roads are solid ISM instances; buildings are individual
  actors (interactables/collectibles need actors anyway). Counts are sized for the RTX 4050
  target (see PERFORMANCE.md).
- **Save integrity:** version + checksum verified before anything is applied; incompatible
  or corrupt slots are rejected with a reason shown in the menu.

## Data flow

```
seed ─► BloodCore (Blood / Node reference) ─► world.json (contract v1)
                                                  │
                    Unreal FBloodWorldData ◄──────┘
                              │
                    ABloodWorldLoader builds region (ISM + spawns)
                              │
        Player ──► vehicles / missions / inventory ──► SaveSubsystem ─► slots
        Environment (hour/weather) ◄──► NPC routines, HUD clock, wetness materials
```
