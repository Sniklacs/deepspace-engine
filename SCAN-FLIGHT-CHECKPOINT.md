# SCAN-FLIGHT — CHECKPOINT

Crew: scan-flight · Branch `scan-flight` from wave-line HEAD 86a5b3d ·
Worktree ~/workspace/scan-flight-wt · Bind 127.0.0.159, CDP 9789 ·
Ruling (Hans, Sat Nov 21 2026 ~10:50 EST): make scan contacts
flyable; retire the belt stand's button list as the travel surface.

## §0 SURVEY — the travel machinery as it actually is

- **Flight** is GroundView's ship vehicle mode (ship-flight.ts is
  the judge; SHIP_TOP_SPEED_MS 134.112; speed blends toward
  throttle × topSpeed with τ ≈ 0.6 s). Orbit = flying at
  altitude ≥ ORBIT_ALTITUDE_M (400).
- **The belt jump verb** is exactly one statement, in exactly one
  place: the belt stand's orbit list sets
  `transitRef = { destBelt, now, now + 300_000 }` (the standing
  5-minute crossing) + transit HUD + opens the scan. On the clock's
  end the frame loop lands it: `veh.belt = { belt, x: 0, z: 0, … }`
  at the field heart, note stands, scan auto-opens. Grep-verified:
  NO other belt-jump initiation exists anywhere in the app.
- **In a belt** the ship's belt position (veh.belt.x/z) rides her
  heading × speed each frame; the flight judge still steps the
  ship model from throttle/pitch/roll inputs. Working range to a
  rock (cut + land alike) is MINING_RANGE_M = 120 m
  (space-belts.ts workableRock / landableRock).
- **The autopilot** (ground/autopilot.ts + the frame loop's apRef
  block) flies the SCENE frame only: apRef = { on, tx, tz,
  targetName, blockedS }, refreshed per frame from the waypoint
  book's active mark when one stands; ship arrival = inside
  WAYPOINT_ARRIVAL_M (25 m) → the standing landing verb lands her.
  Any hand on the stick cancels the same frame. It has NO belt
  frame: engaging it in a belt would steer by scene coordinates
  that mean nothing there. The belt therefore gets its own pure
  judge beside it (beltApproachDrive), same input shape.
- **The scan** (sector-scan.ts + the scan window in GroundView):
  frames are belt (in-belt centre = her live belt position;
  approach centre = the destination field's heart, while a transit
  runs) and planet (centre = her scene pose; contacts = berthed
  visiting hulls at the frame origin — the planet frame's origin
  IS the home section centre, planet-frame.ts: the colony's
  stand). The berth is a record, not a scene object: flying to a
  berthed hull = flying the ship home to the colony stand (0, 0)
  and landing — the standing autopilot's own road.
- **When a belt anomaly stands while the ship is NOT in that
  belt**: exactly one state — the approach read, while the
  crossing to that belt already runs. The brief's "belt jump if
  the ship isn't in that belt" is that crossing; on arrival the
  in-belt FLY THERE takes over. (No scan state reads a belt she
  neither holds nor approaches.)

## §0.5 THE JUDGMENT CALL (named, for Hans / the parent to grade)

Retiring the stand's orbit list retires the ONLY belt-jump door
in the game (§0, grep-verified). Leaving it retired with no
scan-side door would strand the belts entirely — no ruling
intends that ("the scan is the travel surface now" must carry
the road, not just the last mile). Smallest completion that
keeps every sentence of the ruling true:

- **In orbit** (the belt gate's own conditions: ship flying,
  altitude ≥ 400, no transit, not in a belt) the scan's planet
  read ALSO carries the world's three belts as contacts —
  class ANOMALY, standing SYSTEM: a belt is the largest mass
  field in the system, and the scan's founding fiction is that
  anything giving off mass shows. They stand on the plot's RIM
  (a belt rings the whole world; it is not a point in the
  sector), at bearings by index (0° / 120° / 240°), rim radius
  0.92 × range. Their read names the field (mining + Victor
  counts — the same facts the retired list carried) and the
  crossing (5 minutes, the standing clock).
- **FLY THERE on a belt contact runs the list's own verb**,
  unchanged: transitRef + transit HUD + the scan flips to the
  approach read (its standing behaviour on a jump's start).

## §1 DESIGN

- **Model** (sector-scan.ts): SectorContact gains optional
  `rim` (plot-rim placement; the view prints Dist as the orbit
  line and Bearing as "All around") and `beltIndex` (the jump
  payload). New `orbitBeltContacts(belts, cx, cz, rangeM)`.
- **Judge** (autopilot.ts): `beltApproachDrive({x, z, heading},
  target)` → { throttle, roll, distM, arrived } — the ship
  judge's roll gain (err × 1.1, clamp ±0.75) on the belt frame's
  plain delta (no scene wrap — the belt frame is a local field);
  throttle priced by distance (1 / 0.7 / 0.4 / 0.18 across
  600 / 250 / 120 / 50 m) so she creeps the last stretch;
  arrived at BELT_ARRIVAL_M = WAYPOINT_ARRIVAL_M (25 m — the
  autopilot's own arrival band). Pitch is the view's: an
  altitude hold at the engagement altitude (the ship judge's
  gain), since the belt position ignores altitude.
- **View** (GroundView.tsx):
  - Scan heartbeat: the planet branch adds orbitBeltContacts
    when shipInOrbit(veh.ship) and no transit stands.
  - Every selected contact's read gains FLY THERE
    (data-testid="scan-fly-there"), always rendered, always
    tappable (BUTTON LAW). The handler judges, in order:
    not the ship seat → seat line · a transit runs (approach
    read) → transit line · ship mid-landing → landing line ·
    already inside the arrival band → here line · else ENGAGE:
    belt contact → the jump verb · belt-frame anomaly →
    apRef { scan: "belt", tx/tz = the rock's belt position,
    altM = her altitude } · planet ship → apRef { scan:
    "planet", tx/tz = the berth (0, 0) }; note = veh.apOn
    ("Autopilot — making for {name}…"), throttle latch freed,
    sound — the toggle's own engagement shape.
  - apRef gains optional `scan` + `altM`. The frame loop: the
    waypoint refresh is skipped while a scan flight stands (a
    standing waypoint must not hijack her); the ship branch
    routes scan:"belt" through beltApproachDrive (arrival →
    throttle 0, stand down, veh.apArrived note); if the belt
    vanishes mid-flight (she left via the stand) the scan flight
    stands down with veh.apOff. Cancel-by-hand is the loop's
    standing law and covers scan flights unchanged.
  - Probe: g.scan() gains `flight` — { on, scan, targetName,
    distM } read live (belt distance from veh.belt, planet
    distance from the pose), so drives grade arrival off the
    game's own numbers.
  - **The stand's orbit list is REMOVED** (the {!beltHud &&
    beltsOfWorld…} block + the now-unused import). See §2 for
    the stand's full inventory.
- **i18n**: scan.flyThere + the four gate lines + the orbit
  dist/bearing lines, real translations in es / pt-BR / ru / fa.

## §2 THE BELT STAND — INVENTORY (what retires, what remains)

REMOVED (the travel button list, orbit mode only):
- One button per belt of this world (belt-jump-{index}):
  belt name + "N rocks · V Victor rocks" → started the crossing.

REMAINS, untouched:
- The window itself (Window-Law frame, orbit auto-open stay,
  the rail's Belts tab) — in orbit it now shows its header
  ("Asteroid belts") alone: **empty of function in orbit**,
  named here per the brief; it stands, not demolished.
- In-belt body, entire: the rock-in-range read (belt-rock-read),
  the hold read (belt-hold-read), the Victor claim line,
  Start/Stop cutting (belt-cut), Land on a Victor rock
  (belt-land) + the rock-stand card and its Lift off
  (belt-rock-leave), the WORLDS section — the piloted
  cross-world jump list (belt-jump-{worldId}) and Jump-home
  (belt-jump-home): NOTE — those are buttons too, but they are
  not THIS stand's belt-travel list and not the scan's road
  (a cross-world jump has no scan contact; the berth book is
  the scan's ship record, and jumping OUT is not flying to a
  contact). They stay, per "whatever else the stand does stays
  untouched" — flagged here so the call is visible.
- Leave the belt (belt-leave) with its unload + lives sync.

## §3 PROOF PLAN

Drive (flow-check/scan-flight-drive.mjs, cloned from the
sector-scan drive; 720×1640, dials 0.3, fresh account):
journeys 0/0.5/0.6 → F1 ground → F2 board → F3 orbit →
G0 in orbit the belt stand stands LIST-FREE (no belt-jump-*
buttons) → F4 scan planet read → G1 tap a belt contact →
FLY THERE → the crossing starts (transit HUD + approach read)
→ G2 during approach, tap an anomaly → FLY THERE → the transit
gate line stands → F5/F6 approach read + contact read →
F8 ride the transit out → G3 in-belt: tap an anomaly →
FLY THERE → she flies → arrival: probe flight distance closes
into the band, autopilot stands down with the arrival note,
the stand's rock read NAMES the rock (inside the 120 m work
range) → G4 the stand in-belt: cut/land/leave/worlds all stand.
Planet frame ship flight: NOT REACHED expected (no berthed
hull on a fresh account — the scan crew's same wall; the verb
is the standing autopilot the belt leg proves live, the model
leg is unit-proven).
The sector-scan drive's F5 leg is patched to the new door
(belt contact, not the retired list) so both drives stand true.

## §3.1 PROOF RESULTS (Nov 21 2026, final run 18:10 EST)

FINAL RUN — drive-run9.log (this worktree), build 24f3b95
(= branch tip at drive time), 720×1640, dials 0.3, fresh
account ScanFlightCrew656376:
**13/15 legs PASS · 1 NOT REACHED · 1 FAIL (probe) ·
0 page exceptions.**

- Journeys 0.1/0.5/0.6, F1 ground, F2 board ("🚀 Take Ashen
  Eye up"), F3 orbit at 400 m — all PASS.
- G0 PASS: the belt stand in orbit stands with its header
  ("Asteroid belts") alone — zero belt-jump-{0,1,2} buttons.
  Frame: stand-orbit-listfree.png.
- F4 PASS: planet frame, sector 102 × 42 — the 3 belt fields
  stand on the rim (Ash Shoal · Thorn Scatter · Iron Reach),
  0 berthed hulls. Frame: scan-orbit.png.
- G1 PASS: tapped Iron Reach's rim contact → its read carried
  Field + Crossing lines and FLY THERE (frame:
  scan-belt-read.png) → FLY THERE started the crossing;
  approach read stands with 27 anomalies, centre (0,0).
  Frame: scan-belt-approach.png.
- G2 PASS: on approach, FLY THERE on an anomaly spoke the
  gate ON THE GLASS, verbatim: "She's in transit — the
  crossing ends in Iron Reach. FLY THERE flies her to it
  once she's in the field." No flight engaged; the crossing
  ran on. Frame: scan-gate-transit.png.
- F6 FAIL — PROBE, named: the leg refuses to grade a tap
  whose target's nearest neighbour stands closer than 50 px;
  this run's best isolation (after G2's contact is excluded)
  was 38 px. The mechanic it grades PASSED in run 4 on this
  build (full read printed: "Ash Shoal 13 · Dist 2.29 km ·
  Bearing SE 156° · …") and inside run 9's own G1/G2/G3
  selects. Not a product red.
- F7 NOT REACHED (expected): no berthed hull on a fresh
  account and no honest seed exists.
- F8 PASS: rode the 5-minute crossing out; in-belt frame
  live, 27 contacts in range of the heart.
- **G3 PASS — the arrival evidence**: FLY THERE on Iron
  Reach 13, engaged at 995 m; the probe's flight series
  closed 995 → 1024 → 1046 (the turn swinging wide) → 1042
  → 1000 → 936 → … → stood down; **settled 20 m from the
  rock** — inside the 25 m arrival band, far inside the
  120 m work range; arrival note on the glass: "⚑ Iron
  Reach 13 — she's here. Autopilot off." Frames:
  scan-fly-target.png, scan-arrived.png.
- G4 PASS: the stand's in-belt body complete (rock read ·
  hold read · cut · land · worlds · leave) and its rock
  read names the very rock she flew to: "⛏ Iron Reach 13 —
  1,043 left". Frame: stand-inbelt.png.

PER-FRAME VERDICTS: belt frame — PROVEN live end to end
(jump from the scan, gate on approach, flight, 20 m arrival,
work door standing). Planet frame — the belt fields are
proven live (F4/G1); the berthed-hull flight is NOT REACHED
on the live glass (no hull, no honest seed) and stands on
the unit-proven model + the standing autopilot verb the
belt leg proves.

THE ROAD HERE (honest run history, all logs in this
worktree): run 1 wedged at the climb on the post-restart
box (load 10.9) and was killed by the 11:17 runtime
restart's aftermath; run 2 completed 11/15 with the three
red legs ALL probe defects (note read by testid while the
note renders as a pill — photographed standing; F6
re-tapping G2's contact toggled its read shut; G3's flight
numerics all passed, only its note read failed); run 3 was
killed by the second runtime restart; run 4 completed
12/15 — G2/F6 fixed and passing, G3 timed out at 150 s on a
~1,900 m flight because the frame loop's dt is the real
delta clamped at 50 ms, so the sim clock dilates under this
rig's fps (her glass speed read the full 483 km/h while she
closed at the frame rate); runs 5–6 died at F1 (run 6
proven: my own orphaned tls-front from the run-5 kill held
:443 — EADDRINUSE in its log; field-logged); run 7 died at
F2's covered board door under a 3-crew pile-up; run 8 died
at F2's 12 s prompt wait in the same pile-up. Probe fixes
across runs (drive only, product untouched): glass-text
note reads, G2-contact exclusion in F6, the gate-sentence
matcher, G3's target band 400–1,000 m + 420 s budget, F1's
ground wait 90 s, F2's prompt wait 60 s + the house DOM
fallback. Runs 2 and 4 logs (drive-run2.log, drive-run4.log)
stand as the supporting record.

NAMED GAPS: (1) planet-frame ship flight NOT REACHED live
(above). (2) The seat gate (scan open on foot) was not
driven — the scan's planet read stands only in the ship's
seat in this build, so the not-seated gate is code-true
(scanFlyThere's first branch) but unproven on glass.
(3) The belt stand in orbit stands EMPTY of function by
design of the ruling (header alone) — named in §2 for
Hans's grade. (4) belt.rocks / belt.victors i18n keys are
orphaned by the list's retirement (catalogue parity holds;
removal is a separate tidy).

## STATE

- [x] §0 survey + §0.5 judgment call + design (this file)
- [x] model: orbit belt contacts + tests (11/11)
- [x] judge: beltApproachDrive + tests (14/14; driven sim settles
      ~16 m from the rock — inside the 25 m band, far inside the
      120 m work range; field crossings 9–23 s)
- [x] i18n keys ×5 catalogues (parity suite 18/18)
- [x] view: scan orbit contacts, FLY THERE + gates, ap belt
      branch, probe flight book, stand list retired
- [x] gates: typecheck GUARD OK (78 = baseline, 0 undefined) ·
      suite ZERO NEW fail names (27 firing, all within the
      31-name baseline; 5,750 pass)
- [x] drive proof — run 9 final: 13/15 PASS · 1 NOT REACHED ·
      1 FAIL (F6, probe isolation floor; mechanic proven in
      run 4) · 0 exceptions; arrival settled 20 m (§3.1)
