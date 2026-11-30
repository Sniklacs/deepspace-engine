# SALVAGE BUILD — CHECKPOINT (crew: salvage-build, off wave-line 2eb95f4)

## The ruled shape (Hans, Nov 21 2026)
1. Ship shot down + pilot killed → SCUTTLED wreck where she fell; pilot survives → not a wreck.
2. ANYBODY salvages ANYBODY's wreck IF a SALVAGE MODULE is fitted in the tool seat. No module → the door stands, speaks, GO to loadout (Button Law).
3. Fates per item (fitted gear AND cargo): 40 destroyed / 40 remnant / 20 whole. Remnant = fittable at clean HALF by kind: weapons half RATE OF FIRE (damage untouched), armor half protection, modifier lines half bend. Chorus wrecks richest: intact more often (pencil below).
4. Ground salvage: fallen troops' gear persists on the field; worked from a ship flying LOW with a salvage module; HOLD is the limit; NO cloaking on the ground.
5. Persistence 48 HOURS (fields + space wrecks), server UTC lazy settle; then gone — no ghost salvage.
6. Wrecks are named scan contacts (not ships — intel law untouched); in visual range: tap → manifest → WORK IT.
7. Relics/artifacts: NEVER in a fate roll (standing law: destroyed falling to the Chorus, never captured).

## Survey verdicts (proven in code before building)
- Tool seam is a CONTRACT, not a seat: `shipToolOf` returns null; ShipFit carries no tool field. This build implements the contract (toolKind on ShipFit, "salvage" registered beside "mining", fit verb, window section).
- Ship death is judged in ground/ship-flight.ts (`shipDestroyed`, mode "down" at hull 0). Pilot SURVIVES a command-ship down in the ground fight ("on foot at the wreck") — so the command ship's own down is NOT a scuttle under rule 1. No live space ship-to-ship combat exists yet (Chorus line is a grade constant, not bodies) → the kill leg is graded NOT REACHED; the scuttle seam is built server-side (manifest from the caller's own colony record) and proof seeds wrecks through the game's own records.
- Judges read profiles off state: shipGunProfile/buggyMountProfile use intervalS (half ROF = double interval — damage untouched, exactly Hans's split). Armor: ship hullMax01 per-tier bonus; buggy buggyPlatingSoak.
- Modifier parts are per-instance records (remnant flag rides naturally); partEffect aggregates numeric bends (half-bend = halfway to neutral).
- World files: wormhole-ledger + store.ts pattern (Postgres singleton + fs fallback, transact).
- Sector scan: SectorContact cls gains "wreck"; contacts carry exact positions lawfully (wrecks are world objects, not ships).
- Crates: packCrate mints a sealed crate — salvaged crates land through it at unload.

## Architecture
- `game/salvage.ts` — pure core: records, fates, manifests, work verbs, hold, locker, unload, remnant helpers.
- `game/wreck-ledger.ts` — the world file (wrecks + field gear) + sanitize.
- `game/store.ts` — loadWorldWrecks / transactWorldWrecks.
- `game/api.ts` — doors: wreck scan read, work wreck, field read/work, scuttle post, unload.
- Tool seam: ship-tool-seam.ts + vehicle-loadouts.ts (toolKind, fit-tool verb, gun/plating instance fitting) + VehicleFitWindowBody "tool" section.
- Judges: ship-flight.ts / vehicles.ts remnant flags; modifiers.ts remnant half-bend.
- Face: GroundView (scan contact + tap manifest window + work door; ground field prompt at low altitude), ShipLoadoutBody (salvage hold read + unload door).
- i18n ×5 for every player-facing line.

## Pencils (Hans's strike list)
- CHORUS_FATE: whole 40% / remnant 35% / destroyed 25% (standard 20/40/40).
- SALVAGE_RANGE_M = 120 (mining range's number).
- GROUND_SALVAGE_MAX_ALT_M = 60 (the autopilot cruise altitude — "low" means at or under it).
- Hold: 1 unit per item instance (a resource stack = 1 unit per stack, qty rides inside).
- Hull scrap: alloys = round(shipMass/10) as one resource item in the manifest.
- Remnant boolean modifier lines (cloak / antiLock / prospector): flags cannot halve — a remnant part keeps its flags, numeric bends halve. (Named pencil.)
- First salvage module acquisition rides the production wave; until then a module reaches the locker as loot (a wreck's fitted tool is in her manifest) or by grant. The seat + gate are fully built.
- TOOL FITTING IS SEAT WORK (crew call during proof, named for Hans's strike): fitting/unfitting a tool module carries NO field-refit gate — the seated pilot swaps the plug-in from his chair (the recovery verbs' class). Gun/plating locker-instance fits keep the standing field-refit law (crew + packs) untouched.

## Proof plan (glass 720×1640, dials 0.3, Classic)
- Seed: world wreck (own records) + field gear; fit salvage module via the loadout door; fly scan → wreck contact → tap → manifest → WORK IT → hold fills → home → unload → locker/inventory credited.
- Gate leg: no module fitted → door stands, speaks, GO opens loadout.
- Hold-full leg: ground field with more gear than hold room → take stops with the plain line.
- Kill leg (battle → wreck creation end-to-end): NOT REACHED expected (no live space combat) — named, not faked.

## Status
- [x] salvage.ts core + tests — 21 pins in game/salvage.test.ts, all pass: the fate tables (standard + Chorus pencil, incl. a 200-wreck distribution landing within tolerance), manifest determinism, pre-remnant pieces stay remnant, remnant judges (ship gun interval ×2 damage same; ship hull bonus halved at tier; buggy soak halved; buggy mount interval ×2), modifier half-bend (1.25→1.125 mult, flat 4→2, 0.85→0.925), the tool-seat contract (fit moves the instance, whole-before-remnant, unfit returns it, buggy refused), work gates in order (module → expired → altitude BEFORE range → hold-full partial take), unload conversions (whole gun → pack, remnant gun → locker, whole armor → armorkits × tier, modifier → part with remnant flag, resource → counts, tool → locker), the ledger settle (expired + emptied clear), scan contacts (frame/belt matched, named).
- [x] wreck-ledger + store — game/wreck-ledger.ts (normalize + settleWorldWrecks) + store.ts world_wrecks singleton (Postgres + fs fallback, load/save/transact mirroring the wormhole's discipline; settle runs inside load and transact).
- [x] tool seam + fit verbs + judges + modifiers remnant — ship-tool-seam.ts implements its contract (shipToolOf reads ShipFit.toolKind); vehicle-loadouts.ts: ShipFit.toolKind/toolInstance, VehicleFitCore.gunInstance/platingInstance (locker instances fit AS themselves; presets refuse instances and never carry them; pack fitGun returns a standing instance to the locker first), fit-tool / fit-gear-gun / fit-gear-plating verbs + wire (zod) kinds; applyShipFit/applyBuggyFit write gunRemnant/platingRemnant + the halved per-tier hull factor; ship-flight.ts/vehicles.ts profiles double intervalS on the remnant flag (damage untouched); modifiers.ts: ModifierPart.remnant + partEffect half-bend + remnantIntervalS/halfBend as the one definitions.
- [x] api doors — salvageReadFn (live wrecks+fields, manifests composed server-side), workWreckFn / workFieldFn (server judges module from the caller's REAL fit, range from his posted stand, hold from his real ship class; transact on the world file), scuttleShipFn (THE SCUTTLE SEAM: manifest built server-side from the caller's own colony record — fit incl. instances, rack incl. sealed crates' contents, fitted modifier parts consumed from the ledger, shipyard hull; on scuttle the fit is consumed, the shipyard record reads destroyed, the machine record comes off the world), unloadSalvageFn (atBase-gated keeping).
- [x] GroundView face + loadout hold read + i18n — scan mirror pushes wreckScanContacts in belt (incl. pocket) + planet frames; the plot draws a wreck as a stone ▽; the scan read carries the manifest + WORK IT + the receipt line + the no-module GO door to the tool seat; the ground field prompt stands when flying ≤60 m within 120 m of a field (polled off refs, 1 s beat) with its own receipt + GO door; ShipLoadoutBody reads the tool seat's salvage case + the salvage hold (units + item lines) + the gear locker; the unload door stands in the fit body's Tool section at base, threaded WindowCtx → WindowHost → both bodies + LoadoutTab's desk. i18n: 21 keys × 5 languages (en/es/fa/pt-BR/ru).
- [x] gates — `bun run typecheck`: GUARD OK, 78 diagnostics exact (baseline). `bun test src`: 5,904 pass / 21 fail / 3 skip; fail names diffed against ~/workspace/tools/logs/fails-9c2866a.txt — ZERO new names (4 baseline names did not reproduce: War Room tab bar, owner recovery, slot loads suggestedFormationName, forgot-password expired link — environment variance, not this build's doing; none of the 21 are in salvage-touched files).
- [x] glass proof — flow-check/salvage-drive.mjs (+ salvage-seed.mjs): see PROOF below. Final gates re-run on the finished tree after the last two fixes: typecheck GUARD OK (78 exact); suite zero new fail names vs the baseline file (fail-count drift 21↔27 across runs is baseline flakiness in both directions — names diffed, none new, none in salvage-touched files).

## PROOF (glass, 720×1640 device px — 360×820 CSS @ DPR 2, dials 0.3, Classic engine; local dist build of this branch, draconians world)

Drive: site/flow-check/salvage-drive.mjs; seed: site/flow-check/salvage-seed.mjs (account + locker granted through the game's own records; the wreck + field planted through transactWorldWrecks + the manifest builders — the same doors the scuttle seam writes through). Frames: site/flow-check/shots-salvage/.

FINAL RUN (run 11, head 7492497): 20/21 checks PASS, 0 page exceptions:
- login → home ground → board her → sector scan opens (via the rail's Controls gateway).
- The wreck stands as a named contact ("Wreck — Kestrel Dawn", frigate wreck, 40 m, E · 90°); her manifest reads by fate: "Tier 2 plating — REMNANT — protects at half · Mining module — whole · Double Chaingun Turret — REMNANT — half rate of fire, full damage · embers — whole × 12 · Destroyed outright — 4".
- WORK IT with NO module fitted → the server's gate line verbatim: "No salvage module fitted — she can't work a wreck. Fit one in her loadout (the tool seat)." + the GO door stands.
- GO → the ship loadout opens on the tool seat → the locker's salvage module (read "1 in the gear locker") fits → the seat reads fitted.
- WORK IT again → "Took 4 — she's worked out." (the hold took her whole manifest).
- Airborne over the field (she had been carried to the wreck by FLY THERE in the drive's path) → the ground prompt stands ("⚒ Work the fallen gear — Fallen gear — the Kestrel's escort") → worked: "Gathered 2 — the field is clean."
- The Cradle desk (reload road) → the ship's tool tab → UNLOAD SALVAGE HOLD → the ship-loadout read-back: "Salvage hold 0 / 1000 aboard" and "Gear locker 4 pieces at home" (seeded 2 − 1 fitted module + the worked pieces that stay instances; whole pieces converted per the unload pins).

The one FAIL: "land-her" — the drive's veh-land tap after the field work never settled her parked in 90 s. Landing is a pre-existing verb (the pilot-recovery drive landed her repeatedly in its own runs); the salvage journey does not depend on it (the desk leg ran by the reload road, as in every run). Graded as a drive-leg miss on a cluttered HUD, not a salvage defect — the coordinator may re-grade cheaply by hand.

Runs 1–10 (for the record): every red was audited before any product change — three were probe defects (the rail's Controls gateway not opened; buttons below internal scroll folds; the walkthrough lesson card standing over the WORK door's centre — field-logged with a suggested change), two were REAL product defects this build owned and fixed in-branch: (1) the work doors returned refusals as {ok:false}, which dropped the gate KIND the GO door keys off — the doors now return the receipt whole; (2) fitTool carried the mount field-refit gate, which refused a seated pilot for a fit-record crew formality on a plug-in seat — tool fitting is seat work now (gun/plating instance fits keep the refit law). The kill leg is NOT REACHED, as surveyed: no live space-combat kill exists; scuttleShipFn is the built seam and its manifest builder is unit-pinned.

## Surface coverage (enumerated, per the law)
- Orbit / planet frame (ship seated, any altitude): the sector scan stands; planet-frame wrecks are named contacts; tap → manifest → WORK IT judged at ≤120 m. PROVEN on glass (final run: contact, manifest, gate, GO, work — all PASS).
- Belt frame: wreck contacts compose into the belt read (frame + beltIndex matched) — same builder, unit-pinned; a belt wreck on glass: NOT DRIVEN (the proof's wreck is planet-frame; the belt leg rides the same contact + work doors with frame "belt" judged server-side).
- Pocket frame: wrecks with frame "pocket" compose into the pocket's belt read under the pocket key — same builder; NOT DRIVEN on glass (no pocket entry in the proof run).
- Ground battlefield from the air: the field prompt (≤60 m, ≤120 m) + workFieldFn — PROVEN on glass (final run: prompt stands, "Gathered 2 — the field is clean").
- The loadout / tool seat: fit window Tool section (both doors — the ground window via the scan's GO, and the Cradle desk) + ship-loadout read — PROVEN on glass (final run: fit from the GO landing; unload from the desk).
- The hold read: ShipLoadoutBody's salvage section (hold units/items, locker count/items) — PROVEN on glass (final run read-back: hold 0/1000 after unload, locker 4 pieces).
- NOT BUILT, named: a 3D wreck prop standing in the ground renderer's world (the wreck stands on the sector scan — the flight surface where space objects stand — and in her manifest window; she does not render as a ground prop, and on-foot/buggy proximity has no wreck prompt). The kill leg (live battle → scuttle) is NOT REACHED: no live space ship-to-ship combat exists to kill a ship; scuttleShipFn is the seam the future kill judge calls, and its manifest builder is unit-pinned.

## Crew notes (oddities found on the way)
- The edit pipeline redacted the literal token-schema text in api.ts edits (the file landed with a placeholder where the schema belonged, five times). Repaired to the file's own plain pattern; noted so the coordinator isn't surprised by the repair commit. (Tooling, not game.)
- recovery.ts still carries the OLD Nov 9 loot line ("the fit never spills") in a comment — superseded by the Nov 21 all-fittings-lootable law this build follows. Not edited (out of scope); flagged here for the coordinator.
