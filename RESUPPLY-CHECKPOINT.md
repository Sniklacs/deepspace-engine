# RESUPPLY BUILD — CHECKPOINT

Branch: `resupply` · Worktree: ~/workspace/resupply-wt · Base: 1b1119a (vault, reachable)
Owner orders: Nov 25–26 2026 (Hans). Crew constraints: NO typecheck guard, NO vite build, NO full test suite, NO browser drives until cleared. Small targeted tests only. Commit small.

## The build (owner-struck)
1. Backpack = the player's hands: real carried inventory, EVERYTHING LOADABLE; FEED anything, USE anything where you stand.
2. FEED SUPPLIES (owner-named verb): backpack → turret (by hand, at the turret) and backpack → buggy (seed the buggy, gun stays fed). NEED / HAVE / SHORT at the door.
3. SUPPLY LINES: visible, placeable lines bunker → turret. Completion-Law prompt at turret build (pick the feeding bunker; "do not remind me again on this login" toggle, per-login only). Manage later from either end. Cut line starves the turret (wire to beachheads.ts depot law; join/starvation clocks = smallest-honest build).
4. THE FIELD IS THE ROOM: modules ride in the backpack; walk up to a squad in the field, place a module on it right there.
BOUNDARY: saved backpack PRESETS are NOT this crew's — snapshot seam only, noted below.

## SURVEY (done — before building)

**The pack today** — `game/ground/hero-pack.ts`: session-only, TWO numbers (a stores mirror + pack supplies). The hero's gun debits 1 supply/round. Created fresh per GroundView session from the host's `homeSupplies` prop; loads happen at the Ground Command panel (stores → pack). NO server settle exists for pack loads or gun rounds — the mirror delta-follows the host's supplies count and that is all. Supplies only; no goods, no items, nothing to snapshot (the loadouts crew's note was exact).

**Beachhead depot law** — `game/war/beachheads.ts`: `Bunker.depot`, cap by size (`depotCapBySize` outpost 48 / bastion 96 / fortress 192), refill 6/hr while held (garrison or conversion crew present), Supply Turret multipliers (own ×, linked neighbour × across `supplyLinkRange` 0.22). Turrets eat from their bunker's depot via the feed plan; depot 0 = silent guns (THE SUPPLY LAW). Verbs: `emplaceTurret`, `stockDepot` (home stores → depot — the remote workbench door), `dismantleEmplacedTurret`, `clearEmplacedWreck`, `stampKitWreck`. The supply LINE is implicit prose ("the line behind held ground simply holds"); slice 3 (placeable line, cut/starvation clocks) is SPEC ONLY — not built. API: `beachheadOrderFn` in `game/api.ts` (~line 7685), verb enum + one `withColony` handler; the handler stamps the actor from the caller's real state.

**Commit Supplies pattern** — site boxes state NEED / HAVE / SHORT; the shortage pop-up carries a per-login "don't remind me" toggle: `game/commit-reminder.ts` (sessionStorage, keyed by colony, dies with the session). The supply-line prompt's toggle mirrors this file exactly (new sibling: `game/supply-line-reminder.ts`).

**The rack** — `game/vehicle-loadouts.ts` at THIS base: `RACK_RESOURCE_IDS = [hazmat, mechkit, skmech, armorkit]` — the supplies-on-racks fix lives on the `saved-loadouts` branch, NOT in this base. Noted, not rebuilt (per brief). The EVERYTHING LOADABLE universe for the pack = `CRATE_RESOURCE_IDS` in `game/crates.ts` (embers, chipsets, supplies, hazmat, shots, alloys, medkit, mechkit, armorkit, skmech, gas, battery, plasma, warplate).

**Ground avatar interactions today** — `components/GroundView.tsx` (~16k lines):
- Ground Command panel: load pack (stores → pack), stock held bunkers from HOME stores (`onStockBunker` → API `stock`, fixed 50), base-ship loading.
- The BUILD DOOR: deploy turret packs onto held bunkers from the ground (`onDeployPack` → `turretPackDeployFn`).
- Ground turrets in a fight eat from their bunker's depot via the feed book (`game/ground/ground-turret-auto.ts`; staging posts can be extra feed stores). So hand-feeding a ground turret = feeding its bunker's depot, on foot, from the pack.
- The buggy: `BuggyState.feedSupplies` (`game/ground/vehicles.ts`) — gun eats 5/shot (`GUN_FEED_PER_SHOT`), cap/factory 250 (`GUN_FEED_CAP`), topped AT HOME by the keeper from colony stores (`keeperFeed`). Afield there is NO door: "afield she shoots what she carries." ← the backpack → buggy gap, verbatim in the code's own header.
- Medpacks: `state.medpacks` / `state.medpacksStrong`; `useMedpack` (troop cohort) + `useMedpackOnHero` in `game/medpacks.ts` — usable today from the Trading Post shelf, NOT from a carried pack in the field.
- Modules: `game/modules.ts` `ModuleItem` (identity objects, condition, location cradle/transit/field); worn by heroes/leaders in module1/module2 via `engine.equipModuleItem` (the gear-room door). NO squad-bearer module slot exists at this base — squads are troop cohorts; their module-bearing figure is the hero/leader standing with them. "Place a module on a squad in the field" therefore lands, smallest-honest, as: the module rides in the pack and is placed on the hero/leader standing there through the SAME equip verb the room uses — the field door, not a second system. A future squad slot plugs into the same seam.

**State** — `GameState` in `game/types.ts`: flat `resources` ledger, `medpacks` counts, `beachheads?: Beachhead[]`, `homeGround?: Beachhead`. Tolerant ensure-on-read is the house pattern for new records (`ensureCrates` in crates.ts, `turretPackStateOf`).

## DESIGN (as built below)
- **Pack of record**: `state.fieldPack` (new, ensure-on-read) — the persistent carried inventory the presets crew snapshots. Colony stores ⇄ pack load/unload are server-judged (no minting). The GroundView session hero-pack stays the gun's session ledger; it seeds from the pack of record (additive prop) — full session settle-back is OWED (named below).
- **Supply lines**: records on the Beachhead (`bh.supplyLines`), verbs in beachheads.ts, flow wired into `advanceBeachhead` (feeder depot → fed depot along uncut lines), cut/repair/remove, starving read. API verbs on `beachheadOrderFn`.
- **FEED SUPPLIES**: `feedDepotFromPack` (beachheads.ts, source = any `{supplies}` pack shape) + API verb `feed` (source = pack of record); `seedBuggyFromPack` (vehicles.ts, session pack → buggy feed aboard, persists via the existing vehicle record).
- **Field module place**: pack stow/draw + an API door that equips from the pack onto the standing hero through `equipModuleItem`.

## Snapshot seam for the presets crew
`state.fieldPack` (GameState, types.ts) IS the pack of record — a plain JSON record:
`{ supplies, goods: Partial<Record<PackGoodId, number>>, medpacks: {standard, strong}, modules: string[] }`.
- `snapshotFieldPack(pack)` → deep detached copy. `restoreFieldPack(raw)` / `sanitizeFieldPack(raw)` → tolerant sanitize (corrupt entries dropped, never resurrected).
- A backpack preset = a named snapshot of this record. Apply should restore through the ordinary load verbs (`packLoadSupplies` / `packLoadGood` / medpack load) against real stores so NEED / HAVE / SHORT is judged at the door — never assign a snapshot blind.
- Module entries are ModuleItem IDS; the items live in `state.modules` (stow sets location "field"; draw returns "cradle"; place equips and draws).

## Surfaces touched / verbs carried
- `game/ground/field-pack.ts` (NEW) — the pack of record: sanitize/ensure/snapshot/restore; load/unload supplies + goods (EVERYTHING LOADABLE = CRATE_RESOURCE_IDS family); feed quote (NEED/HAVE/SHORT) + debit; medpack stow/take; `usePackMedpack` (heal judged by medpacks.ts, refusal refunds the pack); module stow/draw/carries; `seedBuggyFromPack` (pack → buggy gun feed, GUN_FEED_CAP, wreck refuses).
- `game/ground/hero-pack.ts` — UNCHANGED (session gun ledger; the GroundView session adapts it to the field-pack shape for the buggy seed call).
- `game/war/beachheads.ts` — §1F SUPPLY LINES: `SupplyLine` record on the Beachhead (+ `lineSeq`), `supplyLineFlowPerHour: 12` (crew pencil); verbs `placeSupplyLine` / `cutSupplyLine` / `repairSupplyLine` / `removeSupplyLine`; reads `supplyLinesOf/Into/OutOf`, `supplyLineCandidates` (the prompt picker), `bunkerStarving` (guns standing + depot dry + every line in cut); `advanceBeachhead` hauls along standing lines whose layer still holds both ends. Plus `feedDepotFromPack` (FEED SUPPLIES by hand; NEED/HAVE/SHORT at the door). Stale "slice 3 spec only" comments amended.
- `game/api.ts` — `beachheadOrderFn` gains verbs `feed`, `linePlace`, `lineCut`, `lineRepair`, `lineRemove` (+ `lineId` field); NEW `fieldPackFn` (exported): load/unload (any flat resource), loadMedpack/unloadMedpack, useMedpack (from the pack), stowModule/drawModule/placeModule (place = equip from the pack through the room's judge).
- `game/engine.ts` — `equipModuleItem` gains `opts.carriedInPack`: a pack-carried module (location "field") may be worn where the bearer stands; every other rule is the same judge. Default behavior unchanged.
- `game/supply-line-reminder.ts` (NEW) — the Completion-Law prompt's per-login "don't remind me" flag (commit-reminder.ts' exact shape).
- `game/types.ts` — `GameState.fieldPack?: FieldPack`.
- `components/BeachheadView.tsx` — bunker sheet: FEED SUPPLIES button beside STOCK (same amount field; pack HAVE line); SUPPLY LINES section (lines in/out with repair/cut/remove, STARVING verdict, the Completion-Law prompt with candidate picker + per-login toggle, lay-a-line picker when the prompt is off); supply lines DRAWN on the ground canvas (amber standing, rose dashed cut, pip at the fed end); GroundView wired with onFeedBunker + pack-of-record load/unload.
- `components/GroundView.tsx` — Command panel: per-bunker 🎒 Feed 50 beside Stock 50 (pack-of-record HAVE line); pack section gains the buggy block (feed aboard read + 🎒 Seed the buggy (50), pad receipt spoken) and the pack-of-record strip (count + Load 50 / Put back 50).

## Commits (branch `resupply`, base 1b1119a)
- f6ed0d0 checkpoint + survey
- 639e6f2 slice 1: the field pack
- f00748f slice 2: supply lines (§1F) + feed verbs
- cdf114c slice 3: API doors + reminder + equip field door
- 905d87b TS2352 fix (guard finding)
- d3994ef slice 4: BeachheadView line panel + prompt + ground drawing + FEED button
- a022bc6 slice 5: GroundView feed/seed doors + record strip
- f90f6f3 pack-medpack test

## Tests
- `bun test src/game/ground/field-pack.test.ts` — 12/12 pass (loadable-family drift pin vs CRATE_RESOURCE_IDS, sanitize, load/unload, quote, debit, medpacks, modules, snapshot seam, buggy seed, use-from-pack heal/refund).
- `bun test src/game/war/beachheads-supply-lines.test.ts` — 11/11 pass within the combined 22-test run (place discipline, candidates, advance haul, cut/repair/remove, starving, feed door NEED/HAVE/SHORT).
- TYPECHECK GUARD — ran once (serialized slot): **79 diagnostics vs baseline 78; the one new was TS2352 in api.ts (my resources cast) — FIXED at 905d87b with the house double-cast.** Guard RE-RUN still owed (needs the main session's heavy-step slot) to confirm 78/zero-new over the full build incl. UI slices 4–5, which landed after the guard run.
- GUARD RE-RUN ATTEMPT (Nov 26 ~13:55 EST, finisher crew): guard re-run attempted Nov 26 ~13:55 EST, killed by main session at 2.29 GB RSS for box memory; re-run still owed, slot re-grant pending. (A first attempt was also SIGTERM'd mid-run ~82 s in — same box-memory cause. No diagnostics were produced by either attempt; the branch is fully committed, nothing lost.)
- GUARD — EXTENSION ROUND (Nov 26 ~14:00 EST): the main session granted the slot, then REVOKED it before the run (guards ballooning to 2.3–2.5 GB box-wide; all heavy steps suspended). The extension slices below were built with TARGETED tests only, per the revised order. The guard re-run over the WHOLE branch (original build + extensions) is STILL OWED and now also covers: beachheads.ts §1F-ext/§1G, api.ts bunkerMove/bunkerPlace verbs + zod fields, BeachheadView Position panel. esbuild parse checks pass on all three touched files; no typecheck has seen them.

## Owed / not built (named, with seams)
1. **Guard re-run + live drive** — heavy steps, await the main session's slot. UI slices are unverified by eye; i18n keys use the house t(key, English default) pattern so untranslated locales render English until translated.
2. **Session settle-back** — the GroundView hero-pack (session gun ledger) and the pack of record are two views of one pool; loads/feeds at the colony level are server-judged, but session gun rounds still settle only through the pre-existing mirror design. Unifying them (session seeds from fieldPack.supplies on entry, settles back on exit) is the next slice — it needs a drive to prove.
3. **Module + medpack UI in the rooms** — the API doors are built (fieldPackFn stow/draw/place, load/unload goods + medpacks, use-from-pack); the gear-room (HeroGearPanel) stow/place buttons and a Trading Post pack shelf are the surface slice that remains. The ground Command panel carries the supplies load strip only.
4. **ArrivalPage (home ground)** — renders GroundView without onFeedBunker/onFieldPackLoad: the feed/load doors stand disabled there. Wire it like BeachheadView when the home-ground chair gets its pass (its bunkers are state.homeGround's).
5. **Line cutting from the ground fight** — cutSupplyLine is judged at the API/model layer (never your own side); a ground-fight surface that reaches an enemy line (raid/bombardment presence) is the caller this verb waits for.
6. **supplyLineFlowPerHour = 12** is a crew pencil — the owner's red pen is pending, like every beachhead calibration.

## EXTENSION — §1F-ext + §1G (Nov 26 2026, second crew round)

Owner orders executed this round: (a) capture cuts the line + desertion countdown; (b) the struck 100 m line reach; (c) movable bunkers (base design); (d) BUILD ANYWHERE + the struck section allowance (10+). Guard NOT re-run (slot revoked — see Tests above); targeted tests only.

### Commits (on top of 72d0fd4)
- 0199a4b §1F-ext model: capture-cut + desertion + 100 m reach (beachheads.ts)
- 609c8a6 §1F-ext view: desertion countdown on the starving surface; capture-cut named on line rows; candidate buttons show meters
- aabee7b §1F-ext tests (supply-lines suite 22/22)
- 6d4fa8e §1G model: moveBunker/moveBunkerQuote, placeBunker, sectionPlacements (+ movable suite 8/8)
- 24eadce §1G api: `bunkerMove` / `bunkerPlace` verbs on beachheadOrderFn (+ toX/toY/takeDownLines/bunkerSize zod fields)
- e2f341e placeBunkerQuote — one judge for the verb and the sheet's preview
- 76bba4b §1G view: the Position panel on the bunker sheet + placing banner + pickBunker routing

### The 100 m reconciliation (how the struck number maps onto supplyLinkRange 0.22)
- Ground truth is now `BEACHHEAD_CONFIG.supplyLineReachM = 100`, measured with the existing `bunkerDistanceM` (sectors × 1609.34 m across, 1609.34 m deep). `placeSupplyLine` refuses beyond it in NEED/HAVE/SHORT words; `supplyLineCandidates` offers only bunkers inside it and returns `dist` in METERS (was grid units — the view only sorted by it and now also prints it).
- The old 0.22 was a normalized-grid value worth a different distance on every beachhead (≈354 m per sector of span, more on multi-sector fronts) — it never was a reach. It SURVIVES only where it always also lived: the Supply Turret's neighbour-refill link (turrets.md §2.7, depotRefillMult) — a different mechanism, not the placed line; the owner's number was struck for the line, so the turret link was left as it stands (flagged here for his red pen if he wants it in meters too).
- Enforcement is AT THE DOOR (place, candidates, move re-derive). Pre-law lines already standing beyond 100 m still haul until moved/removed — no silent retroactive cut (flagged judgment).

### Capture cuts the line (§1F-ext)
- `captureCutsSupplyLines(bh, captured, capturer, now)`: every standing line laid by anyone but the capturer whose path crosses the captured bunker is cut in the act (`cutCause: "capture"`; the cut verb now stamps `"severed"`). Called where control passes: assaultBunker garrison-win + crew-retake (note appended), resolveColumnArrival occupy (a "line-severed" event rides the advance log). Repair clears the cause with the cut.
- Geometry `bunkerOnLinePath`: the captured bunker's center projects strictly between the line's ends and its off-line distance is within its own half-width (`bunkerWidthMBySize[bunkerSize]/2` — derived from the book's footprints, not a new number). ENDPOINT takes are NOT this law: the holds-both-ends rule already stops that haul and the record stands for a re-take (named non-case). A withdraw/abandonment handing ground back is likewise not a "take" and cuts nothing (named non-case).

### Desertion countdown (§1F-ext) — PENCILS FLAGGED
- `BEACHHEAD_CONFIG.desertionGraceHours = 2` and `desertionPerHour = 1` are CREW PENCILS — the owner struck the law (countdown runs, losses real + permanent), not these rates. Red pen pending, same status as supplyLineFlowPerHour.
- The advance sweep runs on the INHERITED (pre-refill) state, right after column resolution: the verdict judges the window as lived (the refill that lands this tick doesn't un-dry the window). Episode opens on first observation of `bunkerStarving`, credited with the elapsed window — the same uniformity the refill/haul keep. Collection is cumulative (`desertedThisEpisode`) so no tick double-charges; deserters are removed from the garrison via splitForceAt (end-of-parts trimming, the house convention) and are NEVER returned to a roster. A "desertion" BeachheadEvent logs each collection.
- The clock resets when the bunker changes hands (assault win/retake, occupy, conversion-solid) — a fresh force starts clean. It SURVIVES relief and reinforcement (same holder, same cut-off ground) — FLAGGED judgment for the red pen: relieving a starving garrison does not restart the grace.
- `starvationClock(bh, b, now)` is the sheet's read (no mutation): verdict, hours cut off, grace left, deserted so far, next-desertion ETA, standing count. Rendered under the STARVING verdict on the bunker sheet (data-testid beachhead-desertion-clock). Note the toll lands at advances; between ticks the read shows the clock, not yet the bodies.

### Movable bunkers + build anywhere (§1G)
- `moveBunker` / `moveBunkerQuote`: own ground only (`holdsGround` — garrison owner, conversion taker, or bare claim; wider than holdsForWork so a just-built claim can be repositioned). Depot/mounts/garrison/placedBy ride; sector + depth re-derive (sectorForX bands; depthForY uses the generator's 0.3/0.85 thresholds read on y — a reading, flagged); size never changes. Refusals (physical only): not yours, mid-conversion, off-field, footprint overlap (bunkerWidthMBySize half-widths may not meet).
- Lines re-derive on a move: lines touching the bunker are re-measured; any past 100 m (standing OR cut — a repaired line past reach would haul illegally) is named by the quote with its new length. `moveBunker` refuses until `opts.takeDownLines` confirms; a confirmed move REMOVES those lines (not a cut — no war blame; the sheet's line candidates offer the fix in the same panel family). Never silent: the refusal, the confirm, and the note all name them.
- `placeBunker` / `placeBunkerQuote` / `sectionPlacements`: anywhere in a sector where the actor holds ground, no fixed plots. New bunker = his claim (controller set, no garrison, depot 0), `placedBy` stamped, id from `bh.bunkerSeq`, sector's bunkerIds maintained. Size: named or derived (deriveBunkerSize, like the generator's own).
- ALLOWANCE SURVEY (owner: "if any existing cap reads lower, the owner's number replaces it; flag what you find"): NO placement allowance existed — there was no build-a-bunker door at all before this slice. `sectorSize: 25` is the world generator's per-sector layout count, not a player allowance (and already reads above 10). The struck floor stands as `sectionBunkerAllowance: 10` ("10+" = at least 10; the constant sits at the floor until he raises it). The count is per player per sector over his STANDING placed bunkers (placedBy == actor && controller == actor); captured/generated bunkers don't consume it (he didn't place them) — flagged reading.
- "Own section" for PLACE is enforced as: the actor holds ≥1 bunker (holdsGround) in the target sector. MOVE destinations are NOT sector-fenced (the bunker carries his ground with it) — flagged asymmetry, red pen welcome. Both readings follow the standing principle (laws must not inhibit strategies): no cooldown, no cost, no other fence.
- BUILD COST: none struck, none existed. The door is FREE until the owner prices it — flagged as an open number, deliberately not penciled.
- API: verbs ride beachheadOrderFn; for `bunkerPlace` the payload bunkerId is the anchor bunker whose sheet issued the order (documented in the zod comment; the judge works from toX/toY). Ground build / POV build surfaces call the same verbs — wiring those two surfaces is the merge-time application (GroundView is another crew's active surface; not half-built blind here). The law itself (allowance + anywhere) lives in the verbs, so every door that calls them honors both numbers by construction.
- View: Position panel (data-testid beachhead-place) on the bunker sheet at both render sites, gated on the viewer's own ground (mirrors holdsGround). Arm → banner over the map (beachhead-placing-banner) → ground tap routes through pickBunker (placing state checked first; its own Cancel; a stray tap never disarms) → quote renders on the sheet (rose refusal / amber break-warning with explicit confirm / emerald set-down) → order issues. NO canvas ghost marks the tapped spot yet — the sheet's quote readout is the confirmation (polish seam, owed).

### Tests this round
- beachheads-supply-lines.test.ts — 22/22 (11 prior + 11 new: range refusal words, candidates in meters, path geometry, capture-cut direct + via assault, severed-vs-capture, desertion grace/rate/cumulative/stop-on-repair/stop-on-feed, clock read). Fixtures re-surveyed to the struck reach (0.05 grid ≈ 80 m in one sector).
- beachheads-movable.test.ts — 8/8 (move keeps depot/mounts/garrison; refusals; sector/depth re-derive; warn-first over-reach + confirm; place claim/stamp; section refusals; allowance 10 with the 11th refused; placed bunker movable pre-garrison).
- Regression check across the beachhead family (11 suites, 203 tests): 194 pass / 9 fail — and the SAME 9 names fail at the pre-extension base 72d0fd4 (control worktree: 92 pass / 9 fail over the 4 affected suites; name sets identical modulo timings). PRE-EXISTING reds, not from these slices: 6 turret-judge/EMP tests (already field-logged by the saved-loadouts crew) + 3 conversion-crew tests (slice-1 capacity/reinforce, slice-1 assault overflow, slice-2 arrival crew merge) — follow-up appended to the field log for one audit over the whole family.

### Still owed (whole branch)
1. TYPECHECK GUARD over everything (original build + extensions) — heavy step, awaits the main session's slot grant when the box can hold it alone (78/zero-new is the pass bar).
2. Live drive of all new surfaces (feed doors, lines, desertion clock, Position panel) — unverified by eye.
3. Owner's red pen: desertion pencils (2 h / 1 per h), the relief-keeps-the-clock judgment, endpoint/abandonment non-cases, legacy over-reach lines hauling, the turret-link 0.22 (meters?), move-destination sector reading, build cost (open number), allowance count reading.
4. The pre-existing items 2–6 from the list above (session settle-back, room UI for pack doors, ArrivalPage wiring, ground-fight line cutting caller, flow pencil) — unchanged.
