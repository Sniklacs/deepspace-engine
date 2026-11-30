# SECTOR SCAN — CHECKPOINT

Crew: sector-scan · Branch `sector-scan` from wave-line HEAD 8264dbc ·
Worktree ~/workspace/sector-scan-wt · Bind 127.0.0.154, CDP 9784 ·
NOT poured, NOT merged (per brief).

## PHASE 1 — SURVEY (what stands today)

- **Flight lives in GroundView.** There is no separate flight page:
  the command ship is a vehicle mode of the ground view
  (`vehMode === "ship"`, ship-flight.ts is the flight judge —
  jet stick, SHIP_TOP_SPEED_MS 134.112 = the 300 mph law base).
  Orbit = altitude ≥ 400 m (`shipInOrbit`, ORBIT_ALTITUDE_M 400).
- **The belt road**: in orbit the BELT STAND window stands
  (window kind "belt-stand", gate `beltOrbitGate`: ship mode +
  flying + altitude ≥ 400 + not in transit). Its destination list
  is buttons (Hans's Nov 20 ruling kills button lists FOR THE SCAN;
  the stand's jump list is the older surface and stays as it is).
  Tapping a belt sets `transitRef` (5-minute crossing); on arrival
  `veh.belt = { belt, x: 0, z: 0, hold, lives, cutting }` — the
  ship then FLIES the belt frame (her belt x/z ride heading/speed
  in the frame loop), works rocks via stepMining, lands on Victors
  (RockGroundPage is the landed rock's ground — reached from the
  stand's Land door / onLandVictorRock).
- **Belt geography is REAL system data**: game/space-belts.ts —
  deterministic off (worldId, beltIndex): 3 belts/world, 24 mining
  rocks + 3 Victor rocks per belt, positions in the belt frame
  (radius 2,600 m), yield totals/kinds per rock. Rock lives (wear)
  are shared world truth via the belt ledger (beltLivesSyncFn).
  Victor claims ride the same ledger (holderId + yours flag).
- **The planet frame** (ground/planet-frame.ts): sections of
  SECTION_M = 1609.34 m on a torus; a body's section resolves per
  frame; the stitch (planet-stitch.ts) streams neighbour colonies
  from the census into the ground.
- **Other ships — the honest read**: NO record anywhere carries
  another player's ship position. Presence (game/presence.ts) is
  avatars on grounds; the census carries colonies, not hulls.
  What DOES exist as a real ship record: **berthed visiting hulls**
  — worldMap.visitingShips, delivered by piloted ship-jumps
  (game/ship-jump.ts), read into GroundView as `beltLedger.visiting`
  (VisitingShipRead: shipId, name, shipClass, originWorldId,
  originWorldName, arrivedAt). They are the player's OWN hulls
  flown in from his colonies on other worlds, standing at this
  colony's berth. The scan reads them as ship contacts standing
  MINE. When another player's hull record exists someday, the
  contact model takes it with a stance — the model is built for it;
  v1 invents nothing.
- **Windows**: game/windows/window-store.ts owns kinds + chrome
  (drag/fold/close/remembered place/size/opacity); bodies render
  in GroundView inside WindowFrame (the belt stand is the pattern).
  The rail (right edge) carries reopen tabs (Belts tab is the
  pattern). The ground probe (`canvas.__ground`) carries pose /
  seat / stitch / sfx / door books for drives.

## V1 DESIGN (as built)

- **A contact** (game/ground/sector-scan.ts, pure + unit-tested):
  `{ id, cls: "anomaly" | "ship", name, classLine, x, z, standing,
  lines: {label, value}[] }` in the scan's active frame, plus the
  read math: distance + bearing (compass point + degrees, x east /
  z north — the planet frame's own compass).
- **Frames** (the scan covers the sector the ship is in):
  - BELT frame — while a belt transit runs (destination belt, read
    centred on the field heart, header says APPROACH) and while
    in a belt (centred on the ship's live belt position). Contacts
    = the belt's rocks as MASS ANOMALIES. Range = the belt field
    (BELT_RADIUS_M 2,600 m). Mass class is a pencil off the rock's
    yield body: < 1,800 "Light mass", < 3,600 "Heavy mass", else
    "Great mass" (Victors read Great). Read lines: CLASS (mass +
    mining/Victor), MASS (yield body), YIELD KIND (embers/alloys),
    LEFT (remaining from the lives read), Victor CLAIM line
    (open / yours / held by another colony).
  - PLANET frame — airborne, no belt: centre = the ship's
    planet-frame position, range = the sector read (current
    section + ring 1 → plot radius 1.5 × SECTION_M). Contacts =
    berthed visiting hulls at the home colony stand (planet-frame
    origin — the home section's centre), class = the record's
    ship class, standing MINE (own account), lines: CLASS, NAME,
    FROM (origin world), BERTHED (arrival). No hulls berthed →
    the read honestly stands empty ("No contacts in this sector").
- **Classification at a glance**: anomalies are amber DIAMONDS
  (◆ — never a faction colour; they are not factions); ships are
  hull TRIANGLES in the RADAR COLOR LAW (own = emerald; the model
  carries neutral blue / aligned purple / enemy red for the day a
  record knows a stance; unknown reads neutral).
- **The surface**: new window kind "sector-scan" — a floating
  Window-Law window over the flight view: SVG plot (self at
  centre, range rings, N up), every contact a ≥ 44 px tap target
  (the radar hit law), tap → the contact's read stands under the
  plot as spelled-out ledger lines (NAME / CLASS / DIST / BEARING
  + its own lines). NO button lists anywhere: the plot IS the
  interface; travel stays flying (the stitch's job).
- **Standing plumbing**: a "Scan" rail tab while seated in the
  ship (the Belts tab pattern); the window auto-opens on belt
  transit start and on belt arrival (the belt stand's stay
  pattern); it can be folded to the tray and closed like every
  window. The scan mirror rides the existing 4 Hz belt heartbeat
  (scanHud state beside beltHud).
- **Probe**: `g.scan()` joins the ground probe (the door-book
  justification): frame, centre, contact counts by class, the
  contacts' ids/classes, the selected read — drives grade off the
  scan's own record.
- **i18n**: `scan.*` keys in en + mirrored keys in es/pt-BR/ru/fa
  (translation pass owns wording), fallbacks in code throughout.

## PROOF PLAN

Unit: sector-scan.test.ts — belt contacts build (27 rocks, mass
classes split, Victor claim lines), visiting-hull contacts build
(class/standing/lines), bearing/distance math on the compass.
Drive (flow-check/sector-scan-drive.mjs, 720×1640, dials ~0.3):
journey 0/0.5 → home ground → board ship → orbit → Scan tab →
transit to belt 0 → scan stands with anomaly contacts →
screenshot (diamonds on the glass) → tap a contact → read shows
DIST + BEARING → 0 JS exceptions. Ship-contact LIVE leg grades
NOT REACHED unless a visiting hull stands berthed (a fresh crew
account has none and no honest seed exists — the model leg is
unit-proven instead).

## STATE

- [x] Survey + design (this file)
- [x] sector-scan.ts model + tests (8/8)
- [x] window kind + GroundView surface (tab, auto-open, body, probe)
- [x] i18n keys (en + real translations es/pt-BR/ru/fa)
- [x] Gates: typecheck GUARD OK (78, 0 undefined) · suite ZERO NEW (5,767 tests) · routeTree 13
- [x] Drive proof — run 2: **10/11 PASS · 1 NOT REACHED · 0 exceptions**
  (re-gated at final HEAD after the run-2 fixes: typecheck GUARD OK
  78/0 undefined · suite ZERO NEW, 5,767 tests · routeTree 13)

## DRIVE RUN 2 (build e64519c, same glass)

F4 PASS — planet frame from the tab (sector 54 × 64; honest empty:
no berthed hulls). F5 PASS — approach read, 27 anomalies classified.
F6 PASS — isolated tap on Ash Shoal 11: read names it, Dist 2.53 km,
Bearing W · 272°, Mass 2,434 · Yield Alloy metal · Left 2,434
(scan-read.png: the ringed diamond at the plot's west edge, the
ledger below, the Scan tab standing in the open rail). F8 PASS —
arrival, live in-belt centre. F7 NOT REACHED (see run 1).

## DRIVE RUN 1 (build cf52e3f, 720×1640, dials 0.3, fresh account)

8/11 PASS · 1 NOT REACHED · 0 page exceptions.
PASS: journeys 0/0.5/0.6, ground entry, board at the ship's side,
orbit climb (400 m, belt gate stood), **F5 transit approach read —
27 anomalies, Light/Heavy/Great all classified, centre = field
heart**, **F8 arrival — in-belt frame live, 27 contacts in range**.
NOT REACHED: F7 ship contacts live (no berthed visiting hull on a
fresh account; no honest seed — the berth book is written only by
a real piloted jump; model leg unit-proven).
TWO FAILS, both graded PROBE defects on the evidence, not product:
- F4 audited for the Scan tab with the rail SHUT — the rail's tabs
  live behind the Controls gateway (the Retreat, Nov 8 2026; the
  Belts tab's same door). Frame fail-F4.png shows the belt stand
  standing in orbit with the gateway on the glass. Drive fixed:
  open the gateway first.
- F6 tapped the NEAREST contact; its 44 px target is overlapped by
  neighbours near the plot centre and the tap landed on the
  neighbour — whose read stood COMPLETE (fail-F6.png: "Ash Shoal
  10 — Heavy mass — mining rock · Dist 611 m · Bearing NE · 59° ·
  Mass 2,984 · Yield Alloy metal · Left 2,984", selected ring on
  the tapped diamond, 27 contacts). Drive fixed: tap an isolated
  contact computed from the probe's x/z (probe enriched with x/z).
  Product improvement taken from the same frame: the plot now
  paints farthest-first so the NEAREST contact wins overlaps.
