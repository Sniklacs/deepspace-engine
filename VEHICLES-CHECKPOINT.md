# VEHICLES — FREE-TRAVEL LAW build checkpoint (vehicles-grounds, off 1ca81ed)

RULING (Hans, Nov 20 2026, supersedes the door brief):
- Machines are physical + persistent; NO mount doors. Mount = walk up + tap at the machine.
- Machines door as mount-gate RETIRED (window keeps fit/info functions).
- Beachhead + site grounds: machines stand physically there too (arrive with player / where left).
- Phase 2: waypoint autopilot (set waypoint → machine drives/flies; any stick input cancels instantly).
- Report must name the continuous-travel seam honestly (proof drive).

Bind 127.0.0.149 · CDP 9779 · dist port 4819 · profile /home/hatch/workspace/.flow-profile-vehicles
DO NOT POUR.

## Recon facts (at 1ca81ed)
- GroundView mounts: Home (vehicles ON), ArrivalPage (ON), BeachheadView (OFF), SiteGroundPage (OFF),
  RockGroundPage (OFF), SubColonySectionPage (OFF).
- Machines record: ONE buggy + ONE ship per colony, each stamped groundId (vehicle-persistence.ts).
  Restores only on its ground; otherwise door park at scene.spawn +(5,-4) buggy / +(-3,-6) ship,
  clear-test spiral fallback. Spawn block is INSIDE GroundView — hosts only pass props.
- Mount today: ONLY Machines-window buttons veh-mount-buggy (gate 9m) / veh-take-ship (gate 12m,
  takeOff+seat). Walk-up prompt (buggy ≤4m, ship ≤6m) opens the FIT radial wheel only.
- Waypoints: game/waypoints.ts book per ground, activeId, arrival judge 25m (fires in loop via
  wpArrivalKeyRef), nav window exists. Probe: canvas.__ground.seat() → pose + machines.
- Ship: takeOff flips parked→flying; stepShip input {throttle(setting ref), pitch, roll}.
  Buggy: stepBuggy {throttle, steer}; heading += steer*rate*bite*sign(speed); fwd=atan2(dx,dz) conv.

## Plan
- [ ] game/ground/autopilot.ts — pure judges (buggy steer/throttle; ship climb/cruise/approach)
      + unit test.
- [ ] GroundView: prompt gains BOARD button beside WORK (board = vehMountBuggy/vehTakeShip);
      window mount buttons REMOVED → standing read line (where machines stand + "board where she stands");
      mount gates tightened 9→4 / 12→6 (at-the-machine radii).
- [ ] GroundView: autopilot — apRef + toggle in seat stack (veh-autopilot), loop injection
      (buggy: buggyThrottle/steerIn; ship: throttle/pitch/roll + takeOff on engage),
      cancel on fwd/strafe/R/F/climb/slider/toggle (instant + note), arrival finish
      (buggy stop ≤6m; ship land via vehShipLand door), blocked 3s judge, dry judge.
- [ ] Hosts: BeachheadView + SiteGroundPage get the vehicle prop set (mirror HomeGroundPage).
- [ ] Rock/SubColony: enumerate + decide (name in report if not wired).
- [ ] Typecheck GUARD OK · suite ZERO NEW vs fails-9c2866a.txt.
- [ ] Drive (vehicles-drive.mjs, retvet seed): home/beachhead/site × 390×844, 720×1640, dials 0.3:
      machines stand, walk-up board, drive, fly, land, step out; window has NO mount buttons;
      autopilot buggy + ship proofs; travel proof (ship flight past home field edge, pose samples).
- [ ] Screenshots: Machines window open (no mount buttons) on beachhead + site; machines standing there.
- [ ] Field-log oddities.

## BUILD STATE (Nov 20, mid-build)
- autopilot.ts + test: COMMITTED 77fc05b (10/10 pass).
- GroundView: AP loop block + toggle/cancel handlers + vehLandKeyRef door;
  mount gates now AT-MACHINE radii read live (buggy 4 m / ship 6 m);
  walk-up prompt = BOARD button (ground-vehicle-board) + WORK button;
  Machines window foot block: mount buttons REMOVED → veh-standing-read;
  fit-open gates tightened 9→4 / 12→6; throttle levers cancel AP;
  prompt carries veh-prompt-note (on-foot refusal line).
- Hosts wired: BeachheadView + SiteGroundPage (full vehicle prop set;
  site also got onPilotXp — was missing, beachhead pattern).
- i18n: 13 veh.* keys × 5 languages (en/es/pt-BR/ru/fa lockstep kept).
- Typecheck run 1: FAILED — 3 new diagnostics, ALL in autopilot.test.ts
  (toBeLessThanOrEqual ×2, PilotMultipliers shape ×1). FIXED. Re-run owed.
- NEXT: vehicles seed (retvet + bh-1) → vehicles-drive.mjs → drives →
  suite diff → field log → final report.

## DOOR RULINGS ADDED (Nov 20 ~11:53 EST, mid-build)
- DOOR_RANGE_M 3 → 7 (ground-model.ts; ground-model.test.ts geometry
  updated to the new ruling). Tap verdict = range + 1.5 margin = 8.5.
- sound.doorDing(): doorbell E5→C5 triangle, own doorStats counters
  (sound.ts) + unit test in sound-announce.test.ts. NOT the reward
  ding (E6→A6 sine), not the chime.
- GroundView loop: dinger edge (arm seeded on first frame — spawn
  stands at the door, arriving is not crossing; ring ONCE on
  outside→inside, re-arm on leaving) + door FLARE (pillar flash +
  expanding ring, 1.6 s) drawn on the render pass with the ring.
- Guide: pillar + ground-door-gate + ground-door-arrow already live
  in GroundView on every ground; Return asks wired on Home /
  Beachhead / Site / Rock / Arrival pages (requestDoorGuide).
- DRIVE RUN A (build 1c298f3): PASS — machines stand home+bh
  (6.4/6.7 m), no mount door + standing read, walk-up board home
  (buggy+ship), jump out, 0 JS exceptions. FAIL + diagnoses:
  · A-home.5 buggy drove 3.3 m (park facing/obstruction?) → drive
    leg now two-phase fwd/rev with speed sampling.
  · A-home.8 landing never completed in 45 s → ship leg now flies
    a hop first (R/W keys), captures veh-note on refusal, 1 retry.
  · AP.1-5 disc offer never stood — CASCADED from .8 (player still
    seated in the flying ship); AP.1 now asserts foot + nav-full.
  · A-bh.4/.7 board taps eaten by a FIRST VISIT adjutant card over
    the prompt (frame-proven) → dismissOverlays learned the card
    ("Done" door) + board taps are cover-aware.
  · A.20 site entry: door tapped, site-ground-page never stood →
    multi-node attempts + refused-card capture.
- Drive now carries doorLeg (guide/dinger+flare/step-from-5.5 m)
  on home (A), beachhead (A/B), site (A/C) + the tone spy.
- Pre-existing failure confirmed in baseline: ground-model texture
  set length (20 vs 25) IS in fails-9c2866a.txt — not mine.

## DRIVE STATE (Nov 20, evening)
- A5 (390): 42 unique steps — PASS all machine passes (home/bh/
  site), AP.1 disc mark, AP.4 far mark 267 m, AP.5 ship AP flew
  268 m landed 15.9 m off the mark, D1 all grounds (home 230 m,
  site 112 m), D2 bh + site (one ring at the 7 m line, flare
  framed), D3 home (step from 5.5 m).
- A6: bh D3 PASS (step from 5.4 m); killed by a VM restart during
  site D2 (box restarted twice under the long drives — uptime 0).
- Still owed: AP.2 buggy-AP arrival + AP.3 cancel (walk/disc
  flakes, now restructured), home D2 (lane route, now running
  BEFORE the AP stranding), site D3 (steered creep proven on bh),
  legs B (720) + C (dials 0.3), full suite diff.

## FINAL STATE (Nov 20, late) — build complete, NOT poured
Branch vehicles-grounds; product commits 77fc05b (autopilot
judges), 7a98328 (free-travel law), 1c298f3 (hosts+seed),
49b28dc (exit door 7 m + dinger + flare); the rest are drive
commits. Typecheck GUARD OK (78 = baseline). Suite: 5686 pass,
21 fail — ZERO NEW vs fails-9c2866a.txt.

DRIVE PROOF (all 0 JS exceptions, retvet, real CDP touch):
- Machines stand / no mount door / standing read / walk-up board
  / buggy drive 21-28 m / ship hop / land / step out: home,
  beachhead, site @390 (A-runs); home+bh @720 (B3: home .8 flew
  alt 2.0 m/29.9 m but missed the hop's 2.5 m gate — landing
  completed on bh instead); home+site @dials 0.3 (C1 full pass).
- Autopilot: AP.1 coords mark (-35,100); AP.2 buggy drove 44 m,
  stopped 4.1 m from the mark ("she's here. Autopilot off.");
  AP.3 stick cancel ("Autopilot off — she's yours."); AP.4 far
  marks to 283 m; AP.5 ship AP 253-268 m one seat, landed
  15.9-16.8 m from the mark, 6 separate runs; AP.6 step out.
- Exit door: guide lit from 439 m (bh) / 247 m (home) / 157 m
  (site, dials 0.3); dinger exactly one ring at segment distance
  6.4-6.9 m + flare framed on home, bh, site; re-arm proven;
  step-through from 5.3-5.5 m (old radius 3 + margin 4.5 would
  have refused) on home, bh, site (S1 exit=0, fully green).
- Travel seam: grounds are stitched scenes; continuous travel
  is real inside one ground scene (268 m unbroken AP flight is
  the longest proven); the 20-section colony-to-colony single
  trip does NOT exist today — named for the report.
- Not covered: RockGroundPage (belt rock — ship is the door by
  its own header), SubColonySectionPage (follow-on, same wiring
  pattern). Field log: 3 entries (FIRST VISIT card over the
  board prompt; ship wins the prompt overlap; south-lane
  on-foot stall band z 83-96).
