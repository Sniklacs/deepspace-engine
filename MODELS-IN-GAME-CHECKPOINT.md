# MODELS-IN-GAME — CHECKPOINT (Nov 26 2026, ~18:15 EST)

Hans's order: "Pour the models in and get them in so that we can start
using them in video clips." Branch `models-in-game` off production
1b1119ae, worktree ~/workspace/models-in-game-wt. **POUR-READY —
code + commits done; the heavy steps (guard, build) wait for the main
session's slot on a ≥3.2 GB sustained window.**

## Commits
- 492f1fa6 — Cave: Grays Warden 3D hologram (BarracksRoom model map +
  CaveHologram3D environment at 0.5 + grays-warden-holo.glb, 6.3 MB)
- a4d18b07 — Buggy Cockpit: Draconian buggy 3D (new ModelStage3D +
  room wiring + draconian-buggy-3d.glb, 11.1 MB)
- 6af82c31 — Shipyard: Watcher command ship 3D on the cradle
  (watchers + frigate gate + watcher-command-ship-3d.glb, 9.5 MB)

All three GLBs md5-verified byte-identical to the Hans-passed
originals in the *-3d-real/out dirs. All five touched TSX files pass
an esbuild syntax pass. node_modules hub symlink + routeTree.gen.ts
already in place for the guard.

## Where each model stands
- Grays Warden → Barracks Cave hologram (BarracksRoom WARDEN_HOLO_3D;
  flat portrait = loading/failure face; drag-spin = the Cave's own).
- Draconian buggy → Buggy Cockpit room, room's edge, Draconian race
  only (per-race vehicle designs are law); slow auto-turn 5°/s +
  drag; flat doom-buggy cut = fallback and other races' face.
- Watcher ship → Shipyard cradle when race=watchers && class=frigate
  (the command ship's design); cradle drag feeds the facing; flat
  watchers-frigate art = fallback; all other hulls untouched.

## REMAINING STEPS TO POUR (main session, heavy-step slot)
1. Typecheck guard in site/ — baseline 78, zero new. (Watch item:
   three r187 `scene.environmentIntensity` typing — supported since
   r163; if the guard flags it, set envMapIntensity per material
   instead.)
2. Merge models-in-game into the build worktree tree (wave3-merge-wt
   lineage) — build worktree FREEZES once the pour sequence starts.
3. Per world: `set -o pipefail; bash build-vercel.sh <world>` then
   vercel-deploy.py (missing-files check every leg — the three GLBs
   add ~27 MB of new blobs), then verify /api/health serverBuild.
   Train position: Hans ordered production direct; this branch pours
   when he calls it in the train.
4. PROOF (Proof-It-With-A-Video law): short clips of each stand —
   Cave Grays Warden turning, buggy turning in her room, ship turning
   on the cradle — into the trailer pool + Drive, for Hans's grade.
   First visual check of the Cave environment change rides here:
   confirm the Nephilim Warden still reads as graded Nov 25.

## Named gaps (field-logged Nov 26)
- GroundView canvas still draws buggy + ship as 2D angle sprites —
  the driving/standing-on-ground trailer beats can't film the 3D
  models until the ground engine carries them. GLBs already ship in
  public/, so that road reuses these exact assets.
- Ship gate is frigate-only: other Watcher classes keep flat art
  (their 3D designs are separate models, per-race-design law).
