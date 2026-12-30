# Milestones & honest status matrix

Legend: ✅ verified working · 🟡 implemented, needs UE compile/editor verification ·
🧪 playable in browser testbed · ⬜ not started · 🚫 blocked on missing install

| System | Alpha 0.1 target | UE C++ | Testbed | Notes / blocker |
|---|---|---|---|---|
| Project boots, GameMode/PC/HUD wiring | ✅ scaffold | 🟡 | ✅ | Uncompiled until UE 5.4 + VS installed |
| Third-person movement (walk/run/sprint/jump/crouch) | ✅ | 🟡 | ✅ | CharacterMovement states + stamina gates |
| Swimming | ✅ | 🟡 | ✅ | Water-volume overlap → fly-swim; wading exit |
| Camera (collision, zoom, lag) | ✅ | 🟡 | ✅ | SpringArm probe channel; wheel zoom |
| Footsteps (surface-based) | ✅ | 🟡 (assets unassigned → silent) | ✅ synth | Assign SoundBases in editor |
| Health/stamina | ✅ | 🟡 | ✅ | Regen rules implemented |
| Interaction system | ✅ | 🟡 | ✅ | Trace + proximity, IBloodInteractable |
| Character mesh/animations | placeholder | 🟡 capsule visual; AnimBP-ready getters | ✅ procedural limbs | Licensed mesh + AnimBP in editor (0.2) |
| Car driving (enter/exit, accel/brake/reverse, camera, damage, engine sound) | ✅ | 🟡 kinematic model | ✅ | Chaos upgrade later |
| Motorcycle | ✅ | 🟡 same pawn, tuned | ✅ | |
| Traffic AI | hook | 🟡 waypoint follower (disabled by default) | ✅ 2 cars loop rural road | Enable + tune 0.3 |
| NPCs (spawn, wander, routines, dialogue, reactions) | basic | 🟡 navmesh w/ ground fallback | ✅ wander/flee/dialogue | Needs navmesh build in editor level for final |
| Wildlife | — (0.4) | 🟡 role variant | ✅ deer graze/flee | |
| City / village / forest / highway region | small | 🟡 runtime builder from contract | ✅ same data (Three.js) | Final: WP map + Landscape + PCG (0.2) |
| Roads/bridges, river | ✅ | 🟡 ISM slabs/decks | ✅ terrain-painted roads + bridge decks | |
| Day/night sun+moon, fog | ✅ | 🟡 find-or-spawn | ✅ | SkyAtmosphere/Lumen look needs editor QA |
| Weather rain/storm/thunder, wet roads | basic | 🟡 rain ISM + wetness value | ✅ rain points + fog | Wet *material* response on authored roads (0.4) |
| Missions + checkpoints + rewards | 1 sequence | 🟡 3-mission chain from data | ✅ same chain | |
| Inventory/money, shops/petrol/pickups | ✅ | 🟡 | ✅ | |
| Minimap | ✅ | 🟡 Slate-painted from data | ✅ canvas | |
| Main/pause/settings UI, save slots | ✅ | 🟡 all buttons wired | ✅ (localStorage slots) | |
| Save/load versioned+checksum | ✅ | 🟡 | ✅ localStorage | Corrupt-slot rejection implemented UE-side |
| Audio (env/engine/UI) | hooks | 🟡 components, no assets | ✅ WebAudio synth | Record/acquire licensed sounds |
| BloodCore generation (contract) | ✅ | ✅ Node 9/9 tests; Blood check + VM tests 4/4 | ✅ consumes same JSON | Native Blood binary 🚫 needs Clang/VS |
| Lumen/Nanite config, scalability presets | config | 🟡 DefaultEngine/Scalability tuned for 4050@1080p Medium | n/a | Real perf numbers after first UE run |
| Packaged Windows build | Beta | 🚫 blocked on UE+VS install | n/a | Exact steps in BUILD_INSTRUCTIONS.md |

## Milestone plan (what happens once UE 5.4 + VS 2022 are installed)

1. **Compile & fix** (`scripts/Build-BloodWorld.ps1`) — first-boot errors are expected to be
   small (includes/APIs); fix before adding features. Create `TestWorld` map + PlayerStart.
2. **Alpha 0.1 exit:** PIE walk/drive through city→highway, day cycle visible, mission 1 completable.
3. **Alpha 0.2:** authored WP level (Landscape from elevation data), PCG forest scatter,
   navmesh build, licensed/basic PBR materials, character mesh + AnimBP, Chaos vehicle evaluation.
4. **Alpha 0.3:** traffic routes on roads, dialogue trees from NPCs, shop/petrol polish.
5. **Alpha 0.4:** interiors for marked buildings, wildlife behaviours, storm wet-materials,
   recorded audio, save/load UI polish.
6. **Alpha 0.5:** profile on RTX 4050 (`stat fps`, GPU telemetry), tune ISM counts/shadow/Lumen
   probe settings per PERFORMANCE.md, fix seams/clipping.
7. **Beta 1.0:** packaged Shipping build, QA pass (Docs/QA_REPORT.md), settings persistence
   verified on a clean machine profile.
