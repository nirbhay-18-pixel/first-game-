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
