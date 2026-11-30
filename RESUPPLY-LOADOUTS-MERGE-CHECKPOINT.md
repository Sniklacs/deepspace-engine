# RESUPPLY + SAVED-LOADOUTS MERGE — CHECKPOINT (Nov 28 2026, ~23:12 EST)

Hans's order (voice call Nov 28 ~23:09 EST): merge resupply + saved-loadouts
into the wave line and pour to production. TEST skipped (standing order).

- Wave line: branch `wave-line` @ 64b7f5d6 (production on all six projects).
- resupply @ d4e75582 (18 commits off 1b1119a), saved-loadouts @ 3e31b864
  (20 commits off 1b1119a). 1b1119a is an ancestor of wave-line.
- Wave-line's own 9 files since 1b1119a overlap NEITHER branch — merges vs
  the wave line itself should be clean; branch-vs-branch overlap is 5 files:
  BeachheadView.tsx, api.ts, engine.ts, types.ts, war/beachheads.ts.
- Order: resupply first, then saved-loadouts, then the backpack-presets
  (packKits) slice on top — the seam both checkpoints name:
  packKits book; save = snapshotFieldPack under a name; apply = pre-flight
  vs colony stores via the ordinary load verbs (NEED/HAVE/SHORT), never a
  blind restore; PRESET_NAME_MAX / PRESET_CAP from vehicle-loadouts.ts;
  rename/strike/sanitizer; door = fieldPackFn family.
- Then: targeted tests, pour driver (5 production legs, TEST skipped),
  per-leg /api/health serverBuild verify, gunner-seat verification.
- Box: host-balloon trough, ~500–900 MB available. Heavy steps serialized,
  one leg at a time (Nov 27 models pour precedent).

## MERGE RESULT (Nov 28 2026, ~23:20 EST)

- dd8c20c3 checkpoint → f89fe7e6 merge resupply (CLEAN) → 8f252451 merge
  saved-loadouts (2 conflicted files: api.ts, BeachheadView.tsx — all
  hunks additive; the panel hunk shared a closing tail, duplicated per
  block; both files esbuild-parse OK; all 7 panels present).
- PACK KITS BUILT on top (the seam both checkpoints name):
  d123a68d engine (site/src/game/ground/pack-kits.ts — book on
  state.packKits; save = snapshotFieldPack; apply = whole swap judged
  vs stores + give-back, loaded through the ordinary load verbs,
  modules by identity; PRESET_NAME_MAX/CAP via vehicle-loadouts.ts)
  + types; 5152b698 door (fieldPackFn kitSave/kitApply/kitDelete/
  kitRename). Tests: pack-kits 10/10.
  - BUG FOUND + FIXED pre-pour: the first apply draft read the
    medpack stacks through the resources ledger; they live on
    state.medpacks/medpacksStrong. Caught by the swap test.
  - NOT built (named follow-up, joins the resupply checkpoint's
    surface list): the GroundView kits UI strip — the book + door
    stand; the picker surface rides the rooms' pack-UI pass.
- Targeted tests over both branches + the slice: 148 pass / 0 fail
  (pack-kits, field-pack, beachheads-supply-lines, beachheads-movable,
  saved-loadouts, vehicle-loadouts, crew-stations, crew-lines,
  squad-presets, bunker-presets). The typecheck guard runs inside
  build-vercel.sh on every pour leg (baseline 78, zero new allowed).
- GUNNER SEAT in the merged tree: crew-seats.ts buggy seats
  ["driver","gunner"] reading fits.buggy.gunnerId; CrewSeatsPanel
  generic over crewSeatsFor with the Gunner station name — the Buggy
  Cockpit crew tab carries DRIVER + GUNNER on this build.
