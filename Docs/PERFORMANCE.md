# Performance — targets & strategy (RTX 4050 Laptop 6 GB, 24 GB RAM, 1080p)

Target: **45–60 FPS at 1920×1080, Medium preset**, with headroom. Nothing enables
"max-everything" by default; scalability presets are the contract and the loader's
instance counts are sized for this GPU.

## Budgets (initial, to be validated by profiling in Alpha 0.5)

| Resource | Budget | Mechanism |
|---|---|---|
| VRAM | texture pool 2500 MB (Medium) / 3500 MB (High) in `DefaultScalability.ini` | `r.Streaming.PoolSize`; texture streaming never exceeds pool |
| Draw calls (test region) | low 3 digits | Buildings ≤ ~60 actors; ground/roads/river/vegetation = 11 ISM components total; NPCs/vehicles/pickups individual (needed for AI/interaction) |
| Tris | BasicShapes placeholders only; authored meshes use Nanite + LODs (0.2+) | Nanite is per-mesh in editor; Lumen uses mesh distance fields (enabled) |
| CPU | NPC tick scaled by distance (1 Hz decisions + interval tiers; >120 m = frozen) | `ABloodNPCCharacter` LOD tiers; steering is allocation-free |
| Shadow | VSM on, 2048 cap @Medium | `DefaultScalability.ini` ShadowQuality |
| GI/reflections | Lumen on @Medium (screen traces limited) | probe resolution 6 @Medium |

## World streaming

Final map: World Partition with per-cell streaming (city/village/forest/highway cells).
Alpha runtime builder builds one 2.4 km region (deliberately small); it is a test level,
not the streaming showcase. Coordinates are meters in the contract → cm in UE, so the
authored map reuses identical numbers.

## Profiling checklist (first UE boot, then Alpha 0.5)

- `stat fps`, `stat unit`, `stat gpu`, `r.Streaming.PoolSize` watch in PIE at city spawn.
- Capture with Unreal Insights / `ProfileGPU` at noon and night (Lumen cost differs).
- Verify texture pool headroom on 6 GB: if pool thrashes, drop Medium pool to 2000 MB
  before touching quality presets.
- CPU: ensure far-NPC LOD holds (spawn 22 NPC + 22 wildlife in forest, watch thread time).

Status: **no FPS numbers exist yet** — they require the first UE compile/run on this
machine. This document is the budget + measurement plan, not measured results.

## Prototype (Three.js) measurements — Phase B, 2026-12-30

Queue: local preview Chromium, 1600×900 viewport, devicePixelRatio 1.25, city spawn, High preset unless stated.
Measured with `window.__BLOODWORLD_BENCH__(frames)` (includes a 1 px `readPixels` to force GPU completion).

| Preset | Drawing buffer | Draw calls (all passes) | Avg frame time | Est. FPS | Visible grass |
|---|---|---|---|---|---|
| Low | 1400×787 | 1038 | 32.9 ms | 30 | 815 |
| Medium | 1700×956 | ~1117 | 47.1 ms | 21 | 2106 |
| High | 2000×1125 | 1129 | 67.5 ms | 15 | 4988 |
| Ultra | 2500×1406 | 1137 | 60–80 ms | 12–17 | 5368 |

- GPU reported by WebGL: **ANGLE (Intel UHD Graphics, D3D11)** — the preview browser does not use the RTX 4050, so these are not target-GPU numbers. On the integrated GPU the frame time scales with pixel count (fill-rate bound), so Medium is the safer default there; High is the default for the RTX 4050.
- Draw calls at High fell from 1644 to 1129 after merging 712 static meshes into 27 and chunking grass (420 chunks, distance-culled).
- Remaining draw calls are mostly animated characters (NPCs, wildlife, player), vehicles, instanced vegetation chunks and shadow-pass repeats.

## Prototype (Three.js) measurements — Phase H (after Phases B–G), 2026-12-30

Queue: local preview Chromium, 1600×900 viewport, devicePixelRatio 1.25, city spawn, 40 frames per preset,
`window.__BLOODWORLD_BENCH__(40)` (includes a 1 px `readPixels` GPU sync). GPU: ANGLE Intel UHD (integrated);
the preview browser does not use the RTX 4050, so these are lower-bound numbers.

| Preset | Drawing buffer | Draw calls | Triangles | Avg frame time | Est. FPS | Visible grass |
|---|---|---|---|---|---|---|
| Low | 1400×787 | 932 | 250,542 | 32.96 ms | 30.3 | 815 |
| Medium | 1700×956 | 1097 | 327,644 | 35.03 ms | 28.5 | 1703 |
| High | 2000×1125 | 296 | 207,544 | 42.90 ms | 23.3 | 4768 |
| Ultra | 2500×1406 | 299 | 208,388 | 66.02 ms | 15.1 | 5567 |

- Simulation only (no render): 0.56 ms per physics tick at High with all NPCs, raiders, vehicles, targets and props active.
- JS heap over ~3,000 simulated ticks (High): 39.6 MB start, 39.9–41.2 MB after each 600-tick block — no upward trend.
- The High/Ultra draw-call counts (296/299) were much lower than Low/Medium (932/1097) in this pass; not isolated. Frame time remains fill-rate bound on the integrated GPU.
- RTX 4050 laptop numbers are still not measured. Use High (default) on the RTX 4050; on the integrated GPU Medium/Low gives smoother frames.
