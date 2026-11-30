# MERGE CHECKPOINT — scan-flight + wormhole into wave-line (Nov 21 2026)

Crew: merge · Worktree ~/workspace/wave3-merge-wt · NO POUR (separate
coordinator step after the wormhole glass re-prove).

## Pre-merge state (verified 18:12 EST)

- wave3-merge-wt clean on wave-line, HEAD 63be621 (rally-window merge).
- scan-flight tip e1ea9e0 ✓ (6 commits on 86a5b3d; 86a5b3d is an
  ancestor of wave-line, so the merge carries only scan-flight's own
  13 files).
- wormhole tip 8db84bd ✓ (11 commits on 63be621).
- Box at start: load 2.57 / 3.85 / 5.94 (falling). Sibling drives
  RUNNING at start: ship-loadout drive run6 (from 18:08) and keyboard
  drive run11 (from 18:11) — merges (light) proceed; heavy gates wait
  for a quieter box and are re-checked before each run.
- Intent map (from both checkpoints):
  - scan-flight owns: FLY THERE on every scan read + its gate lines,
    beltApproachDrive judge, orbit belt rim contacts in the planet
    read, the belt stand's retired per-belt jump list.
  - wormhole owns: the ◎ wormhole contact class, class-only read,
    the ENTER door, the Gravimetrics gate face, SCAN_RANGE_TABLE,
    pocket machinery.
  - Expected friction: GroundView.tsx (scan read block + mirror),
    sector-scan.ts (contact model), the five i18n catalogues.
  - RULE: both survive whole; a forced choice = STOP and report.

## Step 1 — merge scan-flight (e1ea9e0) → 73388ff

CLEAN — no conflicts. Auto-merged GroundView.tsx + all five lang
files against the rally-window delta without a single hunk.
13 files, +1758/−65.

## Step 2 — merge wormhole (8db84bd) → 4f115d8

Conflicts in exactly the predicted files: GroundView.tsx (2 hunks),
sector-scan.ts (1 hunk), all five i18n catalogues (1 hunk each).
Everything else (api, store, raids, research, engine, shipyard
reads, HomeGroundPage, ResearchViews, types, new wormhole files,
art, drive) merged clean.

Resolutions, with reasons:

1. **sector-scan.ts** — both-added at one anchor: scan-flight's
   `orbitBeltContacts` and wormhole's `wormholeContact` are complete,
   independent builders. Kept BOTH verbatim (verified byte-shape
   against each branch original, incl. the shared closing brace).
2. **i18n ×5** — both-added key blocks after `scan.here`:
   scan-flight's 7 keys + wormhole's 31 keys, zero overlap.
   Kept both; verified each spot-checked new key appears exactly
   once per catalogue.
3. **GroundView hunk 1 (planet-frame mirror)** — a REAL semantic
   conflict, resolved by composition, not by choosing:
   wormhole's trained range (`scanRangeFor("planet", gravLvl)`)
   governs (at Gravimetrics V it equals the reach scan-flight
   shipped with — mastery loses nothing), and the contacts list is
   wormhole's `contacts` (berthed hulls + the ◎ mouth, already
   pushed above the hunk) PLUS scan-flight's orbit rim contacts
   appended in orbit, rim scaled off the same trained range.
4. **GroundView hunk 2 (scan read block)** — both-added siblings:
   scan-flight's FLY THERE button (every contact) followed by
   wormhole's ENTER door block (wormhole contacts only). Kept both,
   in that order — fly to the mouth, then one tap through.
5. **scanFlyThere junction fix (auto-merged code, one edit)** —
   in the composed tree, FLY THERE on a wormhole contact would
   have fallen through both point-target branches (they keyed on
   cls "anomaly" / "ship" only) and stood SILENT — a dead button
   on the exact contact the ENTER door's out-of-reach line tells
   the player to fly to. Minimal reconciliation: the belt-frame
   branch now takes `anomaly || wormhole` (veh.belt standing) and
   the planet branch takes `ship || wormhole`, each flying to the
   contact's own coordinates via the existing judges. Neither
   build's behaviour changes for its own contacts; the junction
   now works as both checkpoints describe. Flagged for Hans's
   grade in the merge report.

Auto-merge audit (beyond the hunks): the mirror's three frame
branches all inject the ◎ contact under the double gate
(gravLvl ≥ 3 AND engineer ≥ 3 AND read open, line ~7838), the
pocket branch discriminates inside vs outside mouth correctly,
the gate face stands at ~12836, and no flat PLANET/BELT range
constant survives in the mirror — the trained table governs
every frame.

## Step 3 — merged-tree gates — BOTH GREEN (HEAD 4f115d8)

Typecheck (run 18:19 EST, on the post-restart empty box;
`bun run typecheck` from site/, exit 0), verbatim tail:

    === TYPECHECK GUARD — the shipped app (src/), which `vite build` does not check ===
    typescript 5.9.3 · 110.5s · 78 diagnostics
      undefined identifiers (fatal, never baselined) : 0
      pre-existing type debt (baselined)             : 78 [TS18048×2 TS2307×1 TS2322×9 TS2339×30 TS2345×9 TS2353×1 TS2367×2 TS2739×3 TS2741×5 TS2769×3 TS2820×1 TS6133×9 TS7006×1 TS7053×2]
    TYPECHECK-GUARD: OK

78 = the baseline, 0 undefined. routeTree.gen.ts stands in the
tree (tracked) — no phantom TS2307, nothing copied.

Suite (run 18:26 EST, `bun test` from site/; full log:
merge-suite.log in this worktree):

    5774 pass / 3 skip / 29 fail · 5806 tests across 399 files

Name-diff vs ~/workspace/tools/logs/fails-9c2866a.txt (prefix
stripped both sides, timing suffixes stripped):
**ZERO new fail names.** All 29 firing names are inside the
31-name baseline. Two baseline names did NOT fire this run
(War Room tab bar; slot loads > suggestedFormationName) — the
baseline set floats run to run; the gate is the new-name side
and it is empty.

Staggering note: the box RESTARTED at ~18:17 mid-task (third
restart today) — the committed merges were verified intact on
disk afterwards (HEAD 4f115d8, clean tree). Typecheck ran on the
empty post-restart box; the suite ran beside ONE sibling drive
(ship-loadout run9) after a 10-minute wait for a fully clear box
that never came (sibling crews iterate drives back-to-back);
the name-diff is load-insensitive and came back exact.

## Step 4 — wormhole glass re-prove (W2–W8): STILL OWED

NOT run. At the decision point (18:31 EST) two sibling drives
were mid-flight (ship-loadout run9, keyboard drive) with more
queued behind them — the exact concurrent-load conditions that
starved all three of the wormhole crew's attempts (every death
was flight physics / probe starvation, never a wormhole
surface). Running it now would burn a fourth attempt the same
way. The re-prove remains owed BEFORE the pour, on a genuinely
quiet box:

    cd ~/workspace/wave3-merge-wt/site && FLOW_BIND_IP=127.0.0.160 \
      FLOW_CDP_PORT=9790 node flow-check/wormhole-drive.mjs

(merged tree carries the drive; save its log into this worktree,
not /tmp). Mechanics stand judge-proven 21/21; W1 + the road in
stand PASS on glass from the branch runs.

## Final state

- wave-line HEAD: **4f115d8** (73388ff scan-flight merge →
  4f115d8 wormhole merge). NOT poured — the pour is the
  coordinator's separate step after the re-prove.
- Both builds survive whole in the composed tree; one junction
  fix (Step 2, resolution 5) + one field-log entry filed.
- For Hans's grade: the scanFlyThere junction behaviour (FLY
  THERE flies to the wormhole's mouth in both frames), the
  orbit stand's empty-in-orbit face (scan-flight §2, named by
  that crew), and both branches' standing pencils (wormhole
  budgets/masses, scan-flight's stand inventory call).
