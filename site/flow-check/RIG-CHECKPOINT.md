# FLOW-RIG REPAIR — checkpoint

Branch `flow-rig` off wave-line c2ea904 · worktree ~/workspace/flow-rig-wt
Scope (HARD): only `site/flow-check/**` + `design/flow-checklist.md` change.
No product code. No pour/deploy. Bind 127.0.0.143 · CDP 9773.
(Checkpoint lives here, not at the worktree root: the root CHECKPOINT.md is
a tracked file from another crew's line — touching it would break the
hard-scope gate this task is graded on.)

## Why (Nov 19 re-run of the pristine harness on c2ea904, three passes)
1. No adjutant-card dismissal in run.mjs (the Nov 18 fix lived only in the
   daily job's text) → Pass 1 graded the adjutant's portrait for every
   journey past founding.
2. Globe checks are canvas-era + the World-door aim never stood on the map:
   2.1/2.5/2.6 demanded a `<canvas>` the probe never reached; markerTaps
   ignored the backing-pixel scale of `__markers` (taps up to 2× off).
3. Settings checks tile-hunted into the Forge and reported "No Settings
   control found" while the labelled header Settings door
   (`settings-door`, Ribbon fixed zone) stood in the rig's own shots.
   7.2/7.4 graded absent — never reached.
Battle pair 5.1/5.2 NOT REACHED: goBattles' start-door patterns predate
the guided-first-battle design (Arena → `arena-guided-battle`).

## Product anatomy the rig now aims at (read from c2ea904 source)
- Adjutant Meet: `[data-testid=adjutant-meet]`, own exits Skip
  (`adjutant-meet-skip-text`) / ✕ (`adjutant-meet-skip`); mounts a few
  seconds AFTER founding → the dismissal must poll.
- Watch offer: `adjutant-watch-good` ("I'm good"). Appointment card:
  `adjutant-appoint-later` ("Later" — the player's own deferral).
  Prologue film: `door-prologue-skip`.
- World map: WorldMapView `[data-testid=world-stage]` mounts WorldGlobe
  full-stage. The disc IS canvas-painted, chrome is DOM: ALT band button
  (`ALT · ORBIT ▾`, menu of bands), Legend panel (aria-pressed layer
  rows; the "Your colony" home row is a DOOR, not a toggle), coordinate
  grid toggle, search input, zoom buttons (aria-label Zoom in/out), ⌖,
  ⤢, 🏰 Enter Cradle. `__markers` on the canvas are BACKING pixels —
  divide by canvas.width/rect.width (StarMap __planets conversion).
  Marker ids: site:<zone> · chorus:<zone> · sat:<zone> · arena · home.
- Exploration exit: the trip brief `[data-testid=expedition-trip-brief]`
  carries `[data-testid=expedition-brief-back]` ("‹ Back to the globe").
  On c2ea904 pressing it does NOT return to the globe — the one clean
  PRODUCT red of the re-run; 3.2 keeps judging it and stays red.
- Settings: Ribbon's SettingsDoorButton `[data-testid=settings-door]`
  opens SettingsSheet: avatar upload `[data-testid=settings-avatar-upload]`
  + hidden file input (upload renders as an <img> with a data: URL via
  PlayerAvatar); sound `[data-testid=settings-sound]` SegmentedControl
  (role=tab, aria-selected On/Off).
- Guided battle: Arena tab → `[data-testid=arena-guided-battle]`
  ("🎓 Guided first battle") → startTutorialAct("battle") → GuidedBattle
  (BattleSceneFullscreen + `guided-battle-card`); scene exit
  `[data-testid=battle-scene-close]`.

## Plan — all done (Nov 19 2026)
- [x] dismissAdjutantCards() coded into run.mjs (poll, own controls),
      called post-founding + inside goGlobe/goArena/openSettings;
      walkthrough aim upgraded to walk-exit. The Settings beat card
      ("Not now") joined the family after proof run 5 caught it
      covering the Settings sheet's own controls.
- [x] Globe family rewritten: goGlobe waits for the stage; 2.1 stage+ALT;
      2.3 legend rows (home row excluded; flips restored); 2.4 ALT band
      menu; 2.5 zoom buttons + marker-spread witness; 2.6 drag +
      centroid witness; markerTaps DPR conversion.
- [x] 3.2 aims at expedition-brief-back; verdict on brief-closed +
      world-stage; rig recovers AFTER the verdict via Back to World.
- [x] Journey 5: goArena + 5.1 via the guided door (reach + open);
      5.2 badge in the drill; 5.6 aims at battle-scene-close first
      (the /Leave/ hunt matched "Leave lessons").
- [x] Journey 7: openSettings via settings-door; 7.2/7.3 judge the
      data:-URL face, not page text; openSettings leaves a pressable
      sheet (its first-visit card answered on the way out).
- [x] design/flow-checklist.md — FOUND PRESENT on this branch
      (recovered in the Nov 12 snapshot d314953); amended, not
      rewritten. The missing copy is in another checkout.
- [x] Bonus rig fix found by the first proof run: the TLS readiness
      probe hardcoded 127.0.0.1 while tls-front binds FLOW_BIND_IP —
      exit 2 on any non-default crew bind. Probe now uses FLOW_BIND_IP.
      Field-logged, with the 2.3 "World sites / T1" unresponsive-rows
      pattern (identical across three runs — globe crew to settle
      probe-vs-product).

## Proof (final run, Nov 19 2026, local c2ea904 tree, bind
## 127.0.0.143, CDP 9773 — log: ~/workspace/tools/logs/flow-rig-proof6-2026-11-19.log)
**PASS 30 · FAIL 1 · KNOWN 0 · MANUAL 5 · JS exceptions 0**
The one FAIL is 3.2 — the expected PRODUCT red (the trip brief's
"‹ Back to the globe" still does not return to the globe; a separate
crew owns that fix — an explore-exit crew was on the box the same
morning). All five dismissal paths fired in code during the run
(prologue Skip · Meet Skip · Watch "I'm good" · Appointment "Later" ·
Settings beat "Not now").
Side-by-side vs the Nov 19 re-run's graded pass 3 (PASS 17 · FAIL 11):
2.1 FAIL→PASS · 2.4 FAIL→PASS · 2.5 FAIL→PASS · 2.6 FAIL→PASS ·
7.1 FAIL→PASS · 7.3 FAIL→PASS · 7.4 FAIL→PASS · 5.1 FAIL (not
reached)→PASS · 5.2 FAIL (not reached)→PASS · 2.8 FAIL→PASS ·
3.2 FAIL→FAIL (the product red, now with a precise verdict).
MANUAL 5: 2.7 (search tail, by design) · 2.10 (arena marker not
among the live markers at ORBIT band — honest manual; the Arena
itself is proven reached by 5.1) · 5.3 (gauntlet-owned) · 6.2
(designed ambiguity) · 8.2 (no lesson card opened this run).
Run history: proof1 died at boot (TLS probe, fixed) · proof2 voided
mid-run when the run's TLS front died under box contention (another
crew's boot reap is the standing suspect; standalone front+server
proved stable 6/6) · proofs 3–5 converged 23→29 PASS as 3.1/5.6/7.4's
aim defects were fixed from screenshot + elementFromPoint evidence ·
proof6 is the graded table above.
