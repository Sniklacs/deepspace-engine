# FLOW-PROBE-FIX — checkpoint

Crew: flow-harness fix crew, Sat Nov 21 2026.
Branch: `flow-probe-fix` from wave-line HEAD 6b5c118, worktree ~/workspace/flow-fix-wt.
Scope: HARNESS FILES ONLY (site/flow-check/run.mjs, site/flow-check/lib.mjs).
No game-code changes, no deploys, daily cron untouched.
Rig identity for proof runs: bind 127.0.0.157, CDP 9787, profile
/home/hatch/workspace/.flowfix-profile, FLOW_PORT=4617. Cleanup by PID only.

## The verdict being implemented
~/workspace/flow-red-verdict-2026-11-21.md — Nov 21 daily reds 2.8 / 2.10 / 3.1
all PROBE defects, hand-proven against live TEST (build 6b5c118). Fix list:

1. AIM — `canvas.__markers` values are CSS px (WorldGlobe draws with
   ctx.setTransform(dpr,…) and its hitTest compares CSS-px tap points
   directly, WorldGlobe.tsx L2305/L2455/L3357). The harness divides them by
   canvas.width/rect.width — a ratio set by the graphics pixel budget
   (measured 1.064 @390×844, 0.532 @720×1640), not a coordinate conversion.
   Aim at rect-origin + raw values.
   SAME DEFECT, found in three more readers of the same hooks while fixing:
   - spread (2.5) and centroid (2.6) divide __markers by the same ratio
     while claiming CSS px.
   - planetPoints divides __planets by the same ratio. EXTENSION TRIED
     AND REVERTED (ca89598): removing the division flipped 1.2 red in
     proof run 1 while the daily was green with it — __planets rides in
     the StarMap's backing space, a genuinely different convention from
     __markers. The division there is a true conversion and stays.
2. STALE POSITIONS — probeForSheet read the field once, then tapped up to
   14 points while its own selections flew the camera. Re-read before
   EVERY tap; skip ids already attempted.
3. VERIFY THE TAP — elementFromPoint must be the globe canvas before a
   tap counts; if covered, clear overlays (the harness's own
   clearGlobeOverlays) and re-verify; never tap blind. Also: verify the
   Legend panel is ACTUALLY closed after the close attempt in
   clearGlobeOverlays (poll the row count to zero, one retry, [diag] if
   it persists).
4. 2.8→2.10 COUPLING — 2.8's arena side-probe sets arenaSheetSeen then
   closes the sheet it found; 2.10 trusted the flag and searched a bare
   globe. 2.10 now establishes state itself: use a standing sheet if it
   carries ENTER ARENA, else close what stands and re-probe the arena.
5. ZOMBIE-CHROME GUARDS — lib.launchChrome: refuse to steer a squatter
   (CDP port already answering before spawn → loud abort), assert the
   launched Chrome is still alive after attach (exit during startup →
   loud abort), close the egress forwarder on any launch failure.
   run.mjs: one killRig() (kills the run's own Chrome/server/TLS by PID)
   registered on EVERY exit path — exit, SIGINT, SIGTERM,
   uncaughtException, unhandledRejection — replacing the duplicated
   kill blocks.

## Commits
- e685828 aim conversions (raw CSS px: markerTaps, planetPoints, spread, centroid)
- ca89598 CORRECTION: planetPoints division RESTORED — proof run 1 flipped 1.2 red
  without it (daily was green with it). __planets rides in StarMap backing space;
  __markers are CSS px. The verdict's letter covered __markers only; my extension
  to __planets was wrong and is reverted. markerTaps/spread/centroid stand.
- bd3d77a probeForSheet re-read + elementFromPoint verify; Legend close verified
- 35743ba 2.10 self-sufficient arena state (flag coupling broken)
- 8fbe76b zombie-Chrome guards (lib squat/liveness + run.mjs killRig on all exit paths)

## Proof (the gate)
Method per design/flow-checklist.md: `cd site && bun flow-check/run.mjs`
(builds the current tree, serves the bundle, drives headless Chrome at
390×844 dpr 2 touch). Daily-cron baseline (Nov 21, build 0026ab5):
PASS 24 · FAIL 3 (2.8, 2.10, 3.1) · MANUAL 9.
Target: 2.8 PASS · 2.10 PASS · 3.1 PASS · FAIL 0 in journeys 2–3 ·
no new reds anywhere · 0 JS exceptions.
- Run 1 (e685828 tree): 1.2 RED from the planetPoints extension; killed,
  reverted (ca89598); rig cleanup verified (own ports free, no Chrome
  left on own profile).
- Run 2 (ca89598 tree, FULL pass, rig env above): **PASS 30 · FAIL 0 ·
  KNOWN 0 · MANUAL 6 · 0 JS exceptions**, exit 0.
  - 2.8 PASS — sheet: "Outer Ruins" · 2.10 PASS — arena panel open ·
    3.1 PASS — room shows "Outer Ruins".
  - No new reds vs the daily table (24/3/9 → 30/0/6); three daily
    MANUALs also converted to PASS downstream.
  - proof-run2.log [diag] evidence: probeForSheet skipped 4 covered
    points, naming the cover each time (sheet H3, tier card, coords
    line, list element) instead of tapping blind.
  - Post-run cleanup verified: ports 9787/4617 free, no Chrome on the
    run's profile. Logs: proof-run1.log / proof-run2.log (untracked,
    this worktree); graded report committed as site/flow-check/last-run.md.
