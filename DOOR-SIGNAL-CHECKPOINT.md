# DOOR SIGNAL — checkpoint

Task: rework the ground exit-door signal from a one-shot dinger to Hans's
corrected spec (Nov 20 2026): sounds CONTINUOUSLY while the player is inside
the door's reach, STOPS the moment they step out. No pour, no merge.

## Setup
- Worktree: ~/workspace/door-signal-wt, branch `door-signal`, base wave-line
  HEAD 1b8fba1.
- Bind 127.0.0.153, CDP 9783.
- site/node_modules symlinked → ~/workspace/portal-wt/site/node_modules.
- routeTree.gen.ts was MISSING in the fresh worktree (untracked) — copied
  from wave3-merge-wt; 13 "engine-compare" hits intact. Field-logged.

## Code survey (before changes)
- One-shot dinger: GroundView.tsx frame loop (~line 10813) edge-fires
  `sound.doorDing()` on outside→inside crossing of `atDoor(...)`; flare
  (1.6 s pillar + ring) fires on the same edge. Refs: doorInRangeRef,
  doorArmInitRef, doorFlareUntilRef (~line 4771).
- sound.ts `doorDing()` (~line 374): E5→C5 triangle pair, own counters
  `doorStats { rung, mutedDrops, lastAt }`, mute = counted drop.
- Mute: `toggleMute()` zeroes master gain live and explicitly kills the
  siren ("muting kills the klaxon immediately") — precedent for killing
  the beacon on mute. Frame loop re-asserting start each frame gives
  unmute-resume for free.
- Continuous-sound precedent in the layer: sirenStart/sirenStop (own gain
  node, start/stop pair, idempotent start).
- Hosts rendering GroundView (all share the code path): HomeGroundPage
  (home), SiteGroundPage (site), BeachheadView (beachhead),
  SubColonySectionPage (sub-colony section).
- RockGroundPage: SEPARATE component, does NOT use GroundView; its exit
  is the door shore / ship. Grep: no doorDing there — the rock ground
  has NO door-proximity signal today. Named gap, not covered by this
  build (check-and-name per brief).

## Plan
1. sound.ts: `doorBeaconStart()/doorBeaconStop()` + `doorBeaconOn` —
   the doorbell pair (shared recipe with doorDing) re-fired on a steady
   1.4 s cycle through its own gain bus, so stop cuts a mid-ring pair
   instantly (no tail). Start idempotent (never stacks). Mute kills it
   in toggleMute beside sirenStop. Counters stay doorStats.
2. GroundView: positional drive — every frame, in range (and not
   fallen) → doorBeaconStart(), else doorBeaconStop(). Entry flare
   unchanged. Unmount cleanup (frame effect) stops the beacon.
3. Tests: beacon pins in sound-announce.test.ts.
4. Gates: typecheck GUARD OK @ 78 baseline · suite ZERO NEW vs
   fails-9c2866a.txt · routeTree 13 hits.
5. Drive proof on 127.0.0.153/CDP 9783: dwell ≥3 rings · exit → 0 more ·
   mute → 0 · unmute → resumes · 0 JS exceptions.

## Status
- [x] Worktree + setup
- [x] sound.ts beacon — commit 3ddd62a
- [x] GroundView positional drive + cleanup — commit 1b3f4d8
- [x] Tests — commit 3f71f4f (sound-announce: 4 pass, 2 new beacon pins)
- [x] Probe hook (g.door()) + drive — commit eca053d
- [x] Gates (on the code commits, before the probe/drive commit):
  - Typecheck: **GUARD OK, 78 diagnostics = baseline exactly, 0 undefined**
  - Suite: **ZERO NEW fails** by name-diff vs fails-9c2866a.txt
    (21 unique fail names, all inside the 31-name baseline; 5,759 tests)
  - routeTree.gen.ts: **13 "engine-compare" hits**
  - NOTE: gates must re-run after eca053d (probe addition) before the
    final report — typecheck + suite name-diff.
- [x] Drive proof — **5/5 legs PASS, 0 page exceptions** (run 3,
  flow-check/door-signal-drive.mjs, FLOW_PORT 4793 · CDP 9783 ·
  bind 127.0.0.153, build stamp eca053d):
  - S1 dwell: rung 13 → 16 (+3) over 4.6 s standing in range at
    spawn; beaconOn throughout. (13 rings had accrued over the
    ~18 s from ground entry to the first sample — the 1.4 s cycle
    made visible.)
  - S2 exit: walked to 16.0 m; rung FROZEN at 23 across 3.4 s
    (>2 cycles); beaconOn false. No tail.
  - S3 mute: re-entry resumed the beacon (+1 ring/2.9 s, cycle
    pace, never stacked); muted via Settings → Sound → Off while
    standing in range → rung frozen at 33, beaconOn false across
    3.4 s; unmuted (Settings → On) → beaconOn true, rings resume.
  - Run 2 graded S1/S2 identically and S3's mute half (frozen in
    range) before failing on its own pill expectation — see the
    field log: GroundView's SOUND IS OFF pill mirrors the mute
    from mount state only and goes stale after a Settings mute.
  - Run 1 failed at founding: the inherited journey predates the
    survey founding step (probe defect, fixed in the drive,
    field-logged).
  - Shots: site/flow-check/shots-door-signal/s1|s2|s3-*.png.
- [x] FINAL gates re-run at HEAD 61ffdab: typecheck GUARD OK
  (78 = baseline, 0 undefined) · suite ZERO NEW by name-diff ·
  routeTree 13 hits.

## Surfaces
- COVERED by the one GroundView change (shared code path):
  home ground (HomeGroundPage), exploration-site ground
  (SiteGroundPage), beachhead (BeachheadView), sub-colony section
  ground (SubColonySectionPage). Proven by drive on home ground.
- NOT covered: RockGroundPage — separate component, no GroundView,
  no door-proximity signal exists there today (its exit is the
  door shore / the ship). Named gap; adding a beacon there is a
  separate build if Hans wants it.
- Voice-line option ("step through the door"): not built; the sfx
  layer has no spoken-line primitive for this (voice lines ride
  the voice engine, a different bus) — flagged for the report as
  an option needing its own small build, per brief.

## Design decisions
- Beacon period 1.4 s: the pair itself runs ≈0.5 s (E5 0.22 s, C5 at
  +0.13 s for 0.36 s) — ring, a breath, ring. A place announcing
  itself, not an alarm.
- The pair routes through the beacon's own gain bus so stop cuts a
  mid-ring pair instantly (the "no tail" clause); tone() gained an
  optional `dest`, doorDing shares the recipe via doorPair().
- Positional drive in the frame loop: start asserted every frame in
  range (not fallen), stop every frame out — unmute-resume and
  exit-silence each land within a frame. The entry FLARE keeps its
  own edge (spawn seeds it; crossings fire it).
- toggleMute kills the beacon beside the klaxon; GroundView's frame
  effect cleanup stops it on unmount (step-through included).
- Voice-line alternative ("step through the door"): NOT built — the
  continuous signal is the shipped spec; noted as an option in the
  final report per brief.
