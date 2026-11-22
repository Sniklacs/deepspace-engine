# SCAN RE-PROVE — CHECKPOINT (crew: scan-reprove, off wave-line c292658)

## The two questions (field-logged Nov 22 2026, ships-program crew)
- A (~09:05): wormhole mouth NEVER stood in belt 0's live scan read on the
  wave-1 glass drive (probe dump: frame=belt, range=1900, classes=["anomaly"],
  n=5), though every module layer verified clean (world file open/Heavy/belt-0
  at (120,0); gravimetricLevel=3; mechLevelOf(engineer)=3; prop wiring read
  correct). Suspected stitch-era (01de61a) regression in scan composition.
- B (~07:26): scanFlyThere has NO arm for cls "wreck" — a wreck contact's
  FLY THERE falls off the end of the function (click, then silence). The
  salvage drive's "carried to the wreck by FLY THERE" claim conflicts: its
  final run's wreck stood 40 m off, already at the nose.

## Code survey verdicts (proven in source before driving, c292658)
- A: the belt-frame wormhole push EXISTS and is gated as designed
  (GroundView mirror ~L8528: wCls = grav>=3 && eng>=3 && wRead.open; belt push
  when wOut.frame==="belt" && wOut.beltIndex===b.belt.index). BUT:
  1. The probe (canvas.__ground.scan()) AND the plot both clip contacts via
     contactsInRange(rangeM) — belt range at Grav 3 = 1900 m.
  2. scanHud.approach is ALWAYS false post-stitch (only two writes, both
     `approach: false`) — the old transit's approach read (destination field
     read from its heart) died with the transit. W3's original shape is gone;
     the stitch's replacement is the planet-frame space contact from orbit.
  3. The space approach ENDS at rim crossing (GroundView ~L7991: veh.belt
     stands → ap.on=false, "crossing IS the arrival"). A belt rim crossing
     stands ~2,600 m (belt-local radius) from the heart; a heart-seeded mouth
     at (120,0) is then ~2,480–2,720 m away — OUTSIDE the Grav-3 belt range
     (1900) from ANY rim point, and outside Grav-5 (2600) from the far side.
  → Hypothesis: composition innocent; the wave-1 drive graded the read at the
    rim arrival stand without ever closing to the mouth (its W4 expectation —
    arrival at the heart, 120 m from the mouth — rested on the RETIRED belt
    transit, which delivered you to the heart). TO PROVE ON GLASS: fly inside
    the belt to the mouth; the contact must stand; ENTER must pass (W4 shape,
    exact mass debit). Plus the stitch's orbit read: on the space approach,
    still in the planet frame, the mouth's space contact must stand once
    within planet range (1600 @ Grav 3) of the mouth's planet point (120, 7200).
- B: code-evident TRUE. scanFlyThere arms: presenceOnly → beltIndex →
  (anomaly|wormhole|chorus)&&veh.belt → (ship|wormhole). cls "wreck" matches
  none; the function returns having only played the click. FIX SHAPE (field
  log's suggestion): one shared point-target arm for world-object contacts —
  keyed on "has an exact point, not presence-only" — belt frame flies the
  belt autopilot, planet frame flies the ground road. TO PROVE ON GLASS
  FIRST (pre-fix): seed a planet wreck 900 m from the park (the salvage
  drive's 40 m wreck could never convict — arrival gate would have read
  "at her nose" even with an arm), tap FLY THERE, watch the flight book:
  no flight = convicted. Then fix, rebuild, re-drive: flight engages,
  arrival at the wreck, WORK IT door judges in range. Belt-frame arm proven
  the same way with a wreck planted mid-drive off the live belt centre.

## Rig
- Bind 127.0.0.174 / CDP 9804 · port 4884 · profile .flow-profile-scan-reprove
- Glass: 720x1640 (360x820 CSS @ DPR 2), dials 0.3, Classic — the house pattern.
- Seed (module layer, stated): account "scanvet" (draconians veteran,
  Grav 1-3, engineer L3 XP 450, starter scout mass 40, parked at the
  salvage-proven park (-15, DOOR_Z+6)); wormhole cycle Heavy/800, mouth
  belt 0 (120,0), inside (150,0) — the ships-seed shape verbatim; planet
  wreck "Kestrel Dawn" at park + 900 m east via buildWreck/transactWorldWrecks.

## Status — PARKED Nov 22 ~10:05 EST (coordinator park order; a
## finisher crew picks up from here)
- [x] seed + drive written (77314aa)
- [x] B: pre-fix conviction drive — **CONVICTED on glass** (below)
- [x] A: diagnostic — **PROBE DEFECT (mine)**: drive 1's dist was
  baked with a bare `bun x vite build` (no WORLD_ID env), so the
  client's belt contact ids carried the watchers-beta fallback;
  the drive's exact-id pick missed and its prefix fallback tapped
  BELT 2 ("Ash Crown", 8,856 m) instead of belt 0. The diagnostic
  log shows the approach flying honestly toward the wrong belt
  at the rig's ~10 m/s effective speed. Drive corrected: belt 0
  is picked off the probe's own contact ids; timeboxes sized to
  the rig's measured speed. (The wave-1 crew's in-belt miss is a
  different geometry — the arrival stand below.)
- [x] B: fix in-branch (af05d52) — scanFlyThere's two class-named
  arms replaced by ONE point arm keyed on the exact point:
  belt/pocket frame flies the belt autopilot to the point,
  planet frame flies the ground road / space approach. Wreck,
  mouth, rock, Chorus, berth all ride it; presence-only foreign
  hulls still gate before it. Gates: typecheck GUARD OK 78
  exact · suite 5926 pass / 21 fail, **zero NEW names** vs
  fails-9c2866a.txt.
- [x] B: post-fix PLANET arm PROVEN on glass (drive 2c, below).
- [ ] B: post-fix BELT/POCKET arm — NOT YET RUN (rides the A
  legs into the pocket; drive 3b was mid-approach when parked).
- [ ] A: orbit-read leg — geometry says NOT REACHED on the
  heart road (rim crossing 2,600 m from the heart vs Grav-3
  planet reach 1,600, mouth 120 m off the heart); drive 3b's
  approach poll was watching for her when parked — no sighting
  in the first 216 s (consistent with the geometry).
- [ ] A: belt arrival stand recorded (rim position + mouth distance)
- [ ] A: belt read AT the mouth + ENTER pass + exact debit (W4 shape)
- [ ] final report per question (to the parent agent)

## NEXT STEP for the finisher crew (exact)
1. Rebuild nothing — the fixed dist from build-vercel.sh
   draconians-world (Nov 22 ~14:18 UTC) still stands in
   site/dist, and branch HEAD carries the fix (af05d52).
2. Run: `cd ~/workspace/scan-reprove-wt/site && SCAN_MODE=drive3
   bun flow-check/scan-reprove-drive.mjs` — drive 3 = home-fit
   the salvage module via the GO-door road (PROVEN in 3b), climb,
   belt 0 approach, in-belt flight to the mouth (120,0), ENTER
   pass (expect world file 800 → 760, exact scout-mass debit),
   then the pocket arm: a wreck planted at live centre+(400,0),
   FLY THERE (belt arm), arrival, WORK IT "Took N". Budget
   ~35–50 min wall on this box (rig flies ~8–10 m/s effective;
   approach poll caps at 25 min, in-belt flight at 15 min).
3. Drive 3b's partial log (~/workspace/scan-reprove-wt/
   drive3b.log) proves the road up to mid-approach: rim
   contacts correctly named (belt-belt-draconians-world-0
   "Ash Shoal"), belt target right, flight closing 6,016 →
   4,272 m in 216 s when parked. Rim crossing is at distM
   ≈ 2,600 from the heart.
4. If the mouth does NOT stand in the belt read AT the mouth
   (dist ≤ 150), Question A convicts the product after all —
   the suspects, in order: refreshWormhole's bare
   `.catch(() => {})` swallowing a read error (log it in dev),
   vehPropsRef gravLvl/engLvl staleness, the mirror's belt push
   frame/index match. If she DOES stand and the pass debits
   exactly 40, Question A's verdict is PROBE DEFECT (the wave-1
   drive graded the read at the rim stand, ~2,600 m out, beyond
   the 1,900 Grav-3 belt reach — it never closed to the mouth).
5. Field-log still owed (not yet written): the orbit-read
   geometry seam — post-stitch, a heart-deep mouth's planet-
   frame space contact can never stand before rim crossing
   (band unreachable on the heart road); the belt scan is the
   only road in. Suggested change: none if intended (higher
   Grav levels read her sooner from inside); flag for Hans's
   grade either way.
6. Rig notes: veh-takeoff's button wait timed out in EVERY run
   of this crew (the throttle fallback in takeOffAndClimb is
   what lifts her — keep it). Two early drive-2 runs died on
   box starvation (Bun.serve request timeouts during a fleet
   pour) — retry on a quiet box before convicting anything.
   Rim belt contacts are cls "anomaly" — pick belt 0 by id
   suffix "-0", never by class.

## DRIVE 1 results (Nov 22, shipping build c292658 dist, scanvet)
- B-wreck-stands-far PASS — "Wreck — Kestrel Dawn" at 900 m in the
  planet read (seeded 900 m east of the park).
- **B-fly-there-verdict: DEAD.** 25 s after tapping FLY THERE on
  the wreck: no flight book, the wreck's distance never moved
  (900 m), no autopilot note. **QUESTION B IS A PRODUCT DEFECT,
  proven on glass** — scanFlyThere's missing wreck arm, live
  fleet-wide at c292658.
- A-climb PASS (alt 400; the veh-takeoff button wait timed out
  but throttle input lifted her — the climb road works either way).
- A-rim-contacts PASS — 3 belt fields on the orbit read.
- A-orbit-read-mouth FAIL (measurement): the mouth's space contact
  never stood in the planet read during the whole approach poll.
- A-belt-arrival FAIL (measurement): the ship never crossed into
  the belt frame within 420 s of tapping the belt's FLY THERE.
  → RESOLVED by the diagnostic (scan-reprove-diag.mjs, diag.log):
  the approach was flying to BELT 2 — see the probe-defect entry
  in Status. Zero JS exceptions all run.

## DRIVE 2 results (fixed build, scanvet2) — runs 2a/2b died on
## box starvation at enter-ground / board-ship (retried); 2c:
- B-gate-no-module PASS — "No salvage module fitted — she can't
  work a wreck. Fit one in her loadout (the tool seat)."
- B-module-fitted PASS (GO-door road to the tool seat).
- **B-fly-there-engages PASS — "Wreck — Kestrel Dawn · planet
  approach · 900 m out."** The flight book stands on the wreck.
- **B-fly-there-arrives PASS** — the wreck stands 36 m off after
  the flight (autopilot took off, flew 900 m, landed her there).
- **B-work-it-after-flight PASS — "Took 6 — she's worked out."**
  → The planet arm of the fix is proven end to end on glass.
- A legs in 2c then failed at takeoff from the wreck stand
  (veh-takeoff never stood; the early-return bug was in MY
  harness — fixed with the throttle fallback, proven in 3b).

## DRIVE 3b partial (parked mid-approach, ~10:04 EST)
- B-module-fitted-home PASS (GO-door road at home).
- A-climb PASS (alt 400, throttle fallback again).
- Rim contacts on the correctly-baked build: belt 0 = "Ash
  Shoal" (belt-belt-draconians-world-0) — target pick right.
- Approach engaged on belt 0: distM 6,016 → 4,272 over 216 s,
  centre walking north (−15,1180) → (−11,2908). No wormhole
  sighting in the planet read during that stretch (expected —
  the band is geometrically unreachable before rim crossing).
- Parked before: belt arrival, the at-mouth belt read, the
  ENTER pass, and the pocket wreck arm. All still open.
