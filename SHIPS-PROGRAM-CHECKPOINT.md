# SHIPS PROGRAM — WAVE 1 CHECKPOINT (crew: ships-program, off wave-line 710983d)

## The ruled shape (Hans, Nov 21 2026 — spec: ~/workspace/design-paper-ships-weapons-production.md §1 + addenda)
1. THE TENDER — 7th hull on the shared spine: logistics (field refuel/repair, answers
   call-carrier/tow, supply runs, staging-post deployer, salvage anchor). Light guns only.
   Mass PENCIL 150, jump charge PENCIL 9 s.
2. RACE-DESIGNED HULLS — shared spine (roles + mass/balance common); per race per role:
   own name, own silhouette, ONE racial bend (~10–15% PENCIL): Watchers range/sensors ·
   Draconians kinetic/plate · Grays light/fast/signal · Ashtar defense · Annunaki
   capacity/balance · Nephilim mass/hull. Race material in hull costs KEPT. Silhouette =
   identity at visual range (scan intel law: presence-grade scans never leak it).
3. THE CHORUS LINE — enemy-only, NEVER player-flyable: Verse (light) / Chant (mid) /
   Requiem (heavy) / the Cantor (one per pocket, strongest Chorus in the game). No crew,
   no retreat, grown-not-built. The pocket's defense stands as these BODIES (retires the
   POCKET_CHORUS_GRADE named gap in wormhole.ts). Their wrecks feed salvage at the Chorus
   fate table (25/35/40, landed in the salvage build — buildChorusWreck is the seam).

## Survey verdicts (proven in code before building)
- The spine is TABLES keyed by ShipClass across modules: worldmap.ts (union, SHIP_CLASSES,
  SHIP_RACE_NAMES — per-race names for all 6 classes × 7 race keys ALREADY STAND, incl.
  "unbound" Step-Three names; SHIP_BUILD_MS, SHIP_COST, shipArtUrl), ship-mass.ts
  (SHIP_MASS — the one mass source), jump-drive.ts (JUMP_CHARGE_S), raids.ts
  (SHIP_TROOP_CAP / SHIP_LOOT_CAP / SHIP_FIREPOWER / SHIP_HULL), turrets.ts (one signature
  mount per class). Adding "tender" to the union makes the compiler enumerate every
  exhaustive table — the compiler is the checklist.
- api.ts SHIP_CLASS_VALUES is a LITERAL zod list (line ~4768) — tender must be added by hand.
- Ship art on disk: annunaki/ashtar/watchers ×6 classes + draconians ×6 (v3) EXIST.
  Grays ×6, Nephilim ×6, Tender ×6 playable races DO NOT — art debt, named below.
  shipArtUrl must return null for tender (its pattern would invent a 404 path).
- Recovery: the carrier IS the command ship (recovery.ts callCarrier/callTow move
  machines.ship; "The command ship answers the call"). The Tender answers the verbs in
  the game's own shape when she is the command hull; the recovery read names the
  answering hull (race name + class) so the surface can say who came.
- The command ship's fitted-gun judge is the standing SCOUT rule (vehicle-loadouts
  scoutGunAllowed: chaingun kind or her hull gun, any command hull) — a Tender command
  ship is LIGHT-only under standing law today. The full per-hull gun-class table
  (spec §1 fit shape) is recorded as data in hull-line reads; per-class enforcement
  beyond the scout rule belongs to the weapons wave (spec §2). Named, not faked.
- Pocket scan composition lives in GroundView's belt mirror (wreckScanContacts pattern):
  chorus contacts push in only when isPocketBelt. SectorContact gains cls "chorus".
- No live space ship-to-ship combat exists (standing gap, shared with the salvage
  build's kill leg): Chorus bodies STAND in the pocket (scan contacts, named, exact —
  world objects like wrecks, not player ships; the intel law governs player hulls).
  Fighting them is the space-combat build's leg — NOT REACHED here, named.

## Pencils (Hans's strike list — all labelled in code)
- Tender: mass 150 · jump charge 9 s · build 5 h · cost 1400 supplies / 28 race mat /
  3 alloys · troops 400 · hold 10,000 · firepower 20 · hull soak 180 · mount Mend Array
  (system; damage 0 / shield 30 / armor 20).
- Racial bends (~10–15%): see game/race-hulls.ts RACE_HULL_BENDS — every multiplier
  is a pencil in one table.
- Chorus hulls (anchored to the player hull of the same weight): Verse ≈ scout ·
  Chant ≈ frigate · Requiem ≈ vanguard/bulwark · Cantor above all (see
  game/chorus-ships.ts). Pocket defense composition counts are pencils there too.

## Art debt (Art First law — named, never passed off as finished)
- Tender portraits: 6 playable races × 1 = 6 pieces owed (grays/nephilim/draconians/
  annunaki/ashtar/watchers). Unbound tender = Step Three.
- Grays hull line: 6 pieces owed (scout/frigate/bulwark/vanguard/fatcat/herald).
- Nephilim hull line: 6 pieces owed.
- Unbound hull line: 7 pieces — Step Three (gates), not this wave's debt to pay.
- Mend Array turret skin: 1 piece owed (/art/turrets/mend-array.webp).
- Chorus hull art: 4 pieces owed (Verse/Chant/Requiem/Cantor) — no art hooks wired;
  their scan contacts read by name + class line until art lands.
TOTAL owed now (playable scope): 18 ship portraits + 1 turret skin + 4 Chorus = 23 pieces.

## Status — ALL BUILD WORK COMPLETE (Nov 22 2026, tip cd85adc + drive commit)
- [x] spine: tender through every ShipClass table + api zod list + art guard
- [x] race-hulls.ts: bends table + raceHullOf read + tests
- [x] bends wired: ship-loadout-read (mass/hold/speed/hull) + shipyard surface lines
- [x] chorus-ships.ts: hulls + pocket defense bodies + wreck snapshot + tests
- [x] pocket face: chorus scan contacts (sector-scan + GroundView mirror/marker/read)
- [x] recovery read names the answering hull; wormhole.ts gap comment retired
- [x] i18n ×5 for new player-facing strings
- [x] gates: typecheck GUARD OK, 78 exact · suite ZERO new fail names vs fails-9c2866a.txt
- [x] glass proof (720×1640, dials 0.3, Classic) — see below; pocket leg NOT REACHED

## Glass proof (ships-seed.mjs + ships-drive.mjs, bind 127.0.0.172 / CDP 9802)
Seeded Annunaki veteran; her command ship IS a Tender ("Golden Mercy").
Final drive tally: 15/17 checks PASS, 0 JS exceptions. Proven on glass:
- Ship Guide (personal yard, via the Cradle's own Shipyard door): Tender article
  reads "Golden Mercy — She keeps the fleet flying. Logistics — field refuel and
  repair, recovery, supply runs. Her bend: Capacity and balance — deep holds, no
  weak face." with the bent hold 11,500 in her stat strip; Frigate article reads
  "Gilded Claw" with bent hold 5,750. (Chips are labelled by hull NAME — the
  drive taps them by name and reads the selected <article> only.)
- Loadout window from the seat: "Class Golden Mercy (Tender)", "Bend Capacity
  and balance — deep holds, no weak face.", ledger "Mass — hull 150",
  "Hold 11500 units", "Salvage hold 0 / 11500 aboard", engineer seated.
- Seat Recovery window: "The Golden Mercy answers — a Tender: recovery is her
  designed work."
- Flight: board (never fuel-gated) → takeoff → climb to orbit (400 m) → scan
  opens in orbit → belt rim contact stands → FLY THERE → belt 0 frame live.
NOT REACHED, honestly:
- Wormhole mouth in the belt read → pocket → Chorus guard on glass. The mouth
  never stood in belt 0's live read (probe dump: frame=belt, range=1900,
  classes=["anomaly"], n=5) although every layer underneath verifies clean at
  the module level (world file open/Heavy/belt-0 after settle + read;
  gravimetricLevel = 3; engineer mechLevelOf = 3). Suspected stitch-era
  (01de61a) regression in the scan composition — the wormhole crew's W3 proof
  predates the stitch. FIELD-LOGGED Nov 22 ~09:05 with evidence + suggested
  change; NOT fixed (out of wave-1 scope). The Chorus pocket composition
  stands unit-pinned (chorus-ships.test.ts: 12 contacts, Cantor innermost).
- Alliance yard order surface: the seeded account holds no alliance; the
  alliance section renders the same ShipGuide + build rows — unit-pinned.
- Chorus combat: no live space ship-to-ship combat exists yet — the guard
  is read, not fought (standing gap, shared with salvage's kill leg).
- Tender staging-post deploy verb: no such verb exists in the game yet —
  her deployer role is named in her guide prose only, not wired to a verb.
Probe defects found + fixed in the drive itself (product innocent each
time, per the standing doctrine): yard stands behind the Cradle's Shipyard
building door (not the landing screen); the guide carries no testid (read
the article); guide chips are name-labelled; the loadout ledger prints
11500 without a comma; the Machines panel window stood over the rail and
ate the scan gateway tap (close it by its own door first); FLY THERE must
aim at belt 0 specifically, not the first rim contact in DOM order.
Shots: site/flow-check/shots-ships-program/ (guide-tender, loadout,
recovery frames + results.json).

## Field-logged by this crew (~/workspace/field-log.md)
- ~07:26 — scanFlyThere has NO arm for cls "wreck": a wreck contact's FLY
  THERE is a silent dead button (code-evident; salvage's drive claim
  conflicts — needs a glass check to convict the leg).
- ~09:05 — wormhole mouth missing from the belt scan read on the current
  build (above): module layers all green, live mirror carries rocks only;
  suspected post-stitch regression; re-prove W3/W4 before the next
  scan-touching pour.

## Commits (branch ships-program, off wave-line 710983d)
4e32a6c checkpoint skeleton · 5c0f5cc Tender spine · 789d38c race hulls ·
c7a481d Chorus bodies + recovery naming + loadout name/bend · 902c2ad
22 pins · 4b36daa gate fixes · cd85adc turret pin to the ruled shape ·
(final commit: glass drives + this checkpoint)
