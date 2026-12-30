# Maps

Create the Alpha test map once in the editor (a `.umap` cannot be authored headlessly):

1. Open `BloodWorld/BloodWorld.uproject` in Unreal Engine 5.4.
2. **File → New Level → Empty Level**, save as `Content/Maps/TestWorld` (matches
   `GameDefaultMap` in `Config/DefaultGame.ini`).
3. Add a **PlayerStart** actor anywhere (the loader also spawns one at the BloodCore player
   spawn if the level has none).
4. That's it for Alpha: `ABloodGameMode` spawns `ABloodWorldLoader`, which builds the
   city/village/forest/highway test region from `Content/BloodCore/world.json` at runtime,
   and `ABloodEnvironmentController` provides sun/moon/sky/fog if the level lacks them.
5. Press Play. Main menu appears first (New Game to start; disable via Project Settings →
   BLOODWORLD → "Show main menu on start" to drop straight in).

Alpha 0.2+ replaces this runtime-built test region with an editor-authored
World Partition map (Landscape from the same elevation data + PCG scatter) per
`Docs/ARCHITECTURE.md`. Gameplay code does not change.
