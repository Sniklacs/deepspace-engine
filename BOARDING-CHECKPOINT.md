# BOARDING — checkpoint (branch `boarding-fix`, off wave-line 7021e01)

## INSPECTION (before any fix) — what each door actually did

Hans's floor report (Nov 23 2026, 21:35 EST, Nephilim, production c225dac):
buggy entry → beachhead; ship entry → beachhead; back toward camp →
back to the cockpit; the seats dead. The code says he is exactly right:

1. **The camp's machine doors open PAINTINGS, not seats.**
   `CampStage` doors are honest tabs (buggy → `room-buggy`, ship →
   `room-ship`), but `BuggyCockpitRoom` / `ShipCockpitRoom` are static
   Lab paintings. Their wheel / stick / throttle are furniture
   (`pointer-events-none` cuts); the rooms' ONLY machine verb is the
   GET IN button.
2. **GET IN hardcodes the beachhead.** Both rooms:
   `onClick={() => onNavigate("beachhead")}` — the wide-war
   BeachheadPage tab, regardless of where the machine actually
   stands. The carved line under the wheel even says so: "GET IN
   takes you to the beachhead." A player whose buggy stands at the
   home door park is dumped on a different ground and left to find
   "Take the ground" himself. That is the whole of Hans's loop:
   camp → cockpit painting → GET IN → beachhead → back (origin
   stack) → cockpit painting again → nothing in it works.
3. **The real seats were never reached, so they read as dead.**
   The real seat is GroundView's vehicle mode + `CockpitDash` (the
   Lab skins on the real seats, commits cc7cfbb/fae6646): wheel
   drag-steers, FIRE on the stick, ship stick/throttle/snapback all
   wired to the real judges. The only road in was walk-up boarding
   on a ground (BOARD door, buggy ≤ 4 m / ship ≤ 6 m,
   `vehMountBuggy` / `vehTakeShip` in GroundView). No door from the
   camp reached it.
4. **"Back to camp lands in the cockpit"** is the same wound: the
   origin-stack Back walk retraces camp → cockpit → beachhead, so
   every return drags him through the painting again.

Root cause, one line: the rooms integration built the cockpits'
camp stages and wired their single verb to the wrong destination —
a tab id typed from habit (`"beachhead"`) — instead of to the
machine's own ground and seat.

## BEACHHEAD EJECT — lead for the Beachhead pass (not fixed here)

Hans also reported (~21:38 EST) the Beachhead room ejected him from
the game entirely. Suspects found while inspecting this family —
TO BE CONFIRMED by the Beachhead crew, not acquitted here:
- **There is NO error boundary anywhere in `src`** (grep:
  ErrorBoundary / componentDidCatch / getDerivedStateFromError —
  zero hits). Any render throw in any room unmounts the entire
  app: the player is, in Hans's words, backed completely out of
  the game. That is the eject mechanism, whatever the throw was.
- **BeachheadRoom renders unguarded derivations over the player's
  long-lived records**: `beachheadSummary`, `bunkerViewState`,
  `forceCounts`, `bunkerCapacity/Depot/Defenses`,
  `columnPositionAt(col, dest, now)` and `lastColumn.parts.reduce`
  run over every bunker/column in `state.beachheads`, and
  `(state.forwardBaseSites ?? []).filter(s => s.beachheadId …)`
  dereferences every site entry. `src/game/war/beachheads.ts`
  carries NO scar guards (grep "SCAR GUARD": zero hits there) —
  the same scarred-record family the timer re-hunt convicted in
  other containers (a null/scarred column, bunker or site entry
  throws at render). On Hans's old save this room is the most
  likely thrower in the camp. The Beachhead pass should: scar-guard
  the war/beachheads derivations the room calls, and stand an
  error boundary around the room stages so one room's throw can
  never again eject the player from the game.

## THE FIX (as built)

- NEW `src/game/board-request.ts` — the house store pattern
  (presence-return / battle-entry): a cockpit's GET IN raises
  `requestBoarding(machine, groundId)` naming the machine and the
  ground she stands on (her `vehicleMachines` record; no record →
  the home ground, her door park).
- `routes/play.tsx` routes the tab by ground (the presence router's
  own table: home/subsec → colony, a beachhead id → beachhead,
  site ground → circuit) and wires `onGetIn` into both cockpit
  rooms. Hosts consume; the router never consumes (xw: arrival
  grounds are not wired — named gap below).
- Hosts consume and open the ground WITH the intent:
  CradleScreen (home), BeachheadView (its beachheads), CircuitPage
  → SiteGroundPage (site grounds). The intent rides into GroundView
  as the `boardIntent` prop (mirrored in vehPropsRef).
- GroundView: on the first frames after the machines stand on that
  ground, the loop walks the hero to the machine's side (pose +
  body set beside her, inside her own boarding radius) and fires
  THE SAME verbs the walk-up BOARD door fires (`vehMountBuggy` /
  `vehTakeShip`) — wrecked / down / dry all answer with the seat's
  own standing lines, boarding never fuel-gated, exactly as at her
  side in person. One-shot; the host is told when it settles.
  Arrival is placement, not remote boarding: the mounting itself
  is the ground's own verb, gates read live off the pose at her
  side.
- The cockpit rooms: GET IN now calls `onGetIn`; the carved lines
  say what it does ("into her seat, on the ground where she
  stands"); the redundant "home ground" side-doors are removed —
  one door, one truth.

## PROOF — the loop, driven at phone size

(flow-check/boarding-drive.mjs + boarding-ship-drive.mjs against a
local build of this tree, 390×844, fresh rig accounts, Draconians
world. Screenshots in site/flow-check/shots-boarding/ and
shots-boarding-ship/. The box was heavily throttled throughout —
several runs died to renderer wedges and one runtime restart; the
legs below each carry at least one clean PASS on the final tree,
and the two full-loop runs (drives 7 and 10 in the working logs)
between them pass every leg.)

THE BUGGY LOOP (door tapped → where it landed):
- Camp post "Buggy Cockpit" (camp-place-buggy) → the Buggy Cockpit
  ROOM, GET IN carved in its skin. Shot b-1-buggy-room.png.
- GET IN (buggy-get-in) → the HOME GROUND opens with him SEATED:
  seat probe mode="buggy", the CockpitDash stands, the Beachhead
  room is ABSENT. Shot b-2-seated-buggy.png. (Before the fix this
  tap landed on the BeachheadPage; on the first fixed build it
  seated him in the chase view — the dash stands only in first
  person — so the board door now raises the cockpit camera as it
  seats him; commit c5ad4b7.)
- The seat works by hand: the wheel drag turns its angle
  (0.0→23–41° across runs), W drives her (peak 16–23 m/s, metres
  covered on the probe), FIRE on the stick takes a 1.4 s hold at
  hand size with no page exception. The gun itself is target-gated
  (the mount fires only when buggyGunTarget finds a body; the
  ship's guns carry the same law in words) — on an empty home
  ground a held trigger is silent BY DESIGN; the sfx log read
  0→0 and that is recorded here, not hidden. Shot
  b-3-buggy-driven.png, b-3b-fire-held.png.
- JUMP OUT (veh-jump-out) → on foot beside her; the walk-up BOARD
  door (ground-vehicle-board) re-seats him in ONE tap. Shot
  b-4-walkup-reseated.png. THIS LEG CONVICTED A SECOND DEFECT,
  fixed in c5ad4b7: the load prompt (bottom-72 layer) covered the
  BOARD door's whole face in exactly the walk-up conditions (on
  foot, buggy ≤4 m, ship landed — hit-check centreHits=
  ground-load-prompt, no clean point on the door), so the tap
  loaded the buggy aboard the ship instead of seating him — the
  vanishing-buggy mystery of the first drives. The load row now
  rides inside the vehicle prompt's flow column; hit-check after:
  centreHits=ground-vehicle-board.
- Out → the ground's exit door: walked to the door on the player's
  own controls (third-person flip, arrow-key turns, W pulses,
  closed-loop on the probe) → ground-door-step → CAMP. Drive 10,
  leg 5 PASS.

THE SHIP LOOP:
- Camp post (camp-place-ship-cockpit) → the Ship Cockpit room →
  GET IN (ship-get-in) → SEATED in the ship, the green Halo dash
  stands. Shots b-6-ship-room.png, b-7-seated-ship.png (full-loop
  runs) and s-1/s-2 (ship drive).
- The seat works by hand (boarding-ship-drive leg 2 PASS):
  snapback switch flips its device record (aria-checked
  true→false); the thrust LEVER dragged up spools her — peak
  speed 126.9 m/s on the probe. (The lever is vertical:
  v = startV − ΔY/(box·0.22); two earlier attempts dragged the
  wrong axis/distance and are recorded as probe defects, not
  product defects.) Shot s-3-ship-controls.png.
- Out → exit door → CAMP after the ship: PASS in both full-loop
  final runs (leg 8). The ship drive's own exit leg failed once
  because the throttle excursion had flown her hundreds of metres
  out and the 75 s walk home could not cover it — drive conduct,
  recorded.

GATES:
- Typecheck: guard OK, exactly 78, after every product edit;
  direct tsc count 78 (final recount on the committed tree in the
  crew log).
- Suites: full `bun test` — the unique-fail SET on this tree is a
  strict subset of the pristine branch point's (diff: two
  time-sensitive flakes fail on pristine, pass here). Zero new
  failures. The 5 diffs vs the older fails-9c2866a.txt baseline
  reproduce identically on the pristine tree (pre-existing).
- New unit tests: src/game/board-request.test.ts (3, bun:test).

COMMITS: aca58cb (inspection) · 5350c11 (the machine door) ·
c5ad4b7 (cockpit camera + load-row nest + both drives).

POUR: HELD for the coordinator's release (order: timer,
formation-load, barracks, forge, then boarding — as last
amended). Nothing in wave3-merge-wt was touched.

## GAPS NAMED

- xw: arrival grounds do not consume board requests yet (a machine
  left on a foreign arrival world still takes the walk-up door
  after a presence return). The three grounds a camp machine
  ordinarily stands on — home, beachhead, site — are wired.
- FIRE's proof is the live control + the target-gate law read in
  code: no drive in this pass put an enemy in front of the buggy's
  gun on the home ground, so no live round was fired in the seat
  here. The same verb (buggyGunFire through the standing seat
  stack) is what the battle drives exercise.
- The exit-door crossing can take seconds to close the ground
  page on a throttled renderer (the STEP prompt hides at once;
  the page follows). Observed in drives, logged to the field log
  with a suggested crossing receipt.
- The buggy gun gives a seated driver NO word when a held trigger
  has no target — silence reads as a dead gun (the exact complaint
  family that started this pass). Logged to the field log.
