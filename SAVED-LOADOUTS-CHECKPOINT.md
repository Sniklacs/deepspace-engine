# SAVED LOADOUTS + RACKS — CHECKPOINT

Branch `saved-loadouts`, base 1b1119a. Hans's order (Nov 26 2026): like
recorded formations, ship loadouts and rack configurations are SAVED
presets — named, stored, pickable easily and quickly — and offered at
the ship-completion prompt ("load the rack / set the loadout?").

## FINDINGS (Nov 26, before building)

The preset system ALREADY EXISTS end to end (built Nov 6 2026 with the
fitting build) — this task is completing it, not inventing a parallel:

- Engine: `site/src/game/vehicle-loadouts.ts` — `savePreset` /
  `applyPreset` / `deletePreset`, per vehicle (buggy + ship) on the fit
  record (`fit.presets: Record<string, VehicleFitCore>`; a preset is the
  whole fit: gun kind, tier, rack, hazard duty, armor kind/pool — crew
  never rides, "people are not cargo"). Apply is AT BASE ONLY and
  ALL-OR-NOTHING: short stores → refusal + NEED/HAVE/SHORT ledger
  (`LedgerLine`), nothing swapped. Guards: sealed crate aboard refuses;
  salvaged locker instances can't be recorded in a preset.
- Persistence: account-level, inside `vehicleFits` on the game state,
  sanitized by `sanitizePresets` in `ensureVehicleFits` (same
  get-or-create + tolerant-sanitize discipline as the war room's
  `ensureWarRoom`).
- API: `applyVehicleFitFn` (api.ts ~3460) — one change door,
  discriminated union incl. save-preset / apply-preset / delete-preset.
- UI: `VehicleFitWindowBody` "presets" section — name input + save,
  one-tap apply, delete; refusals render their ledger in place.
  `ShipLoadoutBody` embeds that body for the ship, so the picker
  already stands on the ship's own loadout surface.
- Tests: `vehicle-loadouts.test.ts` describe("presets") covers
  save/apply/field-refusal/whole-swap/short-ledger/seat-exclusion.

## GAPS THIS BUILD CLOSES

1. **No rename.** Formations can be re-saved under a name; presets had
   save/delete only. → `rename-preset` verb (engine + union + dispatch
   + API zod + UI inline rename).
2. **No name/count discipline.** Formation law: name ≤ 40 chars, book
   capped at 25. Preset names were unbounded (`z.string()`, no engine
   cap) and the book uncapped. → `PRESET_NAME_MAX = 40`,
   `PRESET_CAP = 25` enforced in engine save/rename, zod `.max(40)`,
   and the sanitizer (over-long names dropped, book trimmed to 25).
3. **Picker rows were bare names.** → each row shows a one-line fit
   summary (gun · tier · rack count) so picking is informed at a glance.

## THE SHIP-COMPLETION SEAM — NAMED, NOT FORCED

There is no completion door to hang the prompt on today: ship builds
resolve silently inside `advance()` — `engine.resolveShipBuilds`
(engine.ts ~7552, alliance + personal yards) and the production hull
case (production.ts ~833) push the finished ship and drop a log line
("🚀 Your X is ready"). No claim click, no consume-once "just built"
signal reaches the client. Wiring Hans's prompt properly needs:
a `justBuilt` stamp recorded at resolve time on state, surfaced via
`publicState`, consumed once by a ShipyardRoom banner whose button
opens `ShipLoadoutBody` on its presets section (initialSection
"presets" already exists). That crosses engine + api + room UI and
wants a drive to prove — left for the follow-up crew, on the record
here rather than forced into this pass.

## NEXT SLICE — BUNKER PRESETS (owner addition Nov 26: "And bunkers.")

STATUS (second resume, Nov 26): BUILT — engine + door at 1c2e55d,
bench UI in the commit that carries this note. Built exactly on the
assessment below, with three calls made at the seam:
- **The swap is judged whole in ONE new file** — game/war/
  bunker-presets.ts — not split across beachheads.ts + the handler:
  apply pre-flights and lands in the model and returns the
  dismantled kinds as `packsBack`; the beachhead order handler
  credits them into turret packs (the dismantle split — the model
  already returns its one kind the same way). beachheads.ts only
  gained two exports (holdsForWork, SIZE_RANK) rather than a
  duplicated gate. Verbs on beachheadOrderFn: presetSave /
  presetApply / presetDelete / presetRename (+ presetName /
  presetNameTo payloads).
- **A wreck on the target REFUSES the swap** (named, pointing at
  CLEAR WRECK): a ruin leaves on its own order, never as a swap's
  side effect. Save is ungated (the emplaced list is satellite-
  visible paper); apply keeps holdsForWork.
- **The bench UI stands in BeachheadView's bunker panel** (the
  assessed "bunker sheet"): an empty held bunker leads with "This
  bunker stands empty — stamp a saved setup?"; Stamp is dry-run
  through applyBunkerPresetChange on cloned records, verdict +
  NEED/HAVE/SHORT ledger in place, only a passed proof posts;
  save/rename/strike ride along. Tests: bunker-presets 13/13.
The original assessment, kept for the record:

ASSESSED, NOT BUILT HERE — the seam is real but crosses three layers,
and forcing it would mean a second, half-judged system. The exact
seam, for the crew that takes it:

- **Snapshot target:** `Bunker.emplaced: EmplacedKit[]` (kind + name +
  hp01) in `site/src/game/war/beachheads.ts`. A bunker preset is an
  ORDERED kind list (mount order feeds the feed-plan alignment).
  Caps: `BEACHHEAD_CONFIG.mountsBySize` { outpost: 1, bastion: 2,
  fortress: 3 }; per-kind size gates at `TURRETS[kind].minSize`;
  `turretMountState(size, emplaced)` already reads used/max.
- **Write path today:** `emplaceTurret(bh, bunkerId, actor, kind,
  stores, now)` — ONE mount per call, debits `spec.build` from home
  stores, `shortList()` names shorts in the refusal.
  `dismantleEmplacedTurret` clears a mount but credits NO pack — the
  pack credit lives in the API handler (the beachhead order fn,
  api.ts ~7680-7870; verb enum "emplace"/"dismantle"/"stock"/…).
  So an all-or-nothing preset swap (clear mounts → credit packs →
  emplace the set against summed build costs) must be judged across
  beachheads.ts AND that handler together; it cannot live in the
  engine file alone without moving the pack-credit law.
- **Book home — NOT the beachhead.** `state.beachheads` is contested
  war state: a bunker and its kit PASS TO THE TAKER at conversion
  (`Bunker.controller` / `conversion`). An account's preset book
  stored there would change hands with the ground. It needs a new
  account-level record on GameState on the `vehicleFits` pattern
  (e.g. `bunkerPresets` + an ensure/sanitize pair), reached through
  the beachhead order fn as new verbs (save / apply / delete /
  rename), reusing PRESET_NAME_MAX / PRESET_CAP unchanged.
- **Apply judging:** pre-flight the whole set against the TARGET
  bunker before any mount moves: every kind's minSize ≤ the bunker's
  size, count ≤ mountsBySize, summed `spec.build` vs stores with
  every short named (NEED / HAVE / SHORT). Any failure = nothing
  moves, same law as vehicle presets.
- **Completion-prompt point:** there is NO player bunker-build verb —
  bunkers arrive by layout generation (`ensureBeachheads` /
  `relayoutBeachhead`, engine.ts ~1675). The honest prompt point is
  the bunker sheet at the first emplace on an empty held bunker:
  "This bunker stands empty — stamp a saved setup?" If a raise-bunker
  verb ever lands, the prompt moves to that build's completion.

## NEXT SLICE — BACKPACK KITS (owner addition Nov 26: "Backpack.")

ASSESSED, NOT BUILT HERE — there is nothing yet for a kit to
snapshot. The exact seam, for the crew that takes it:

- **Today's pack:** `site/src/game/ground/hero-pack.ts` — `HeroPack
  { stores, pack }`, ONE number (supplies on the hero's back, feeding
  his personal gun), created fresh per ground session
  (`createHeroPack`), loaded through a door inside GroundView.
  Session truth only: nothing persisted, nothing itemized.
- **The loop the kit serves isn't built either.** Hans's hand-feed
  ruling (Nov 26): clean the backpack → load it → go out → feed a
  turret BY HAND. Turrets today eat only from the bunker's depot
  (`bunkerDepot` / `turretFeedPlanFor`, beachheads.ts); a pack→turret
  feed verb does not exist — it rides the fix wave with the ground
  ammo resupply work (Commit Supplies pattern, NEED/HAVE/SHORT).
- **Named slice:** when the hand-feed build gives the pack a
  persisted, itemized record on GameState (the ground session then
  mirrors it, the way it mirrors stores today), add `packKits` on
  that record, mirroring this build's pattern exactly: save the
  standing pack contents under a name; one-tap load at the pack door
  draws every item from colony stores, refuses whole with the
  NEED / HAVE / SHORT ledger when short; PRESET_NAME_MAX /
  PRESET_CAP unchanged. Building the book before the record exists
  would invent an inventory — a parallel system, refused on the same
  grounds as the bunker book.

## SQUAD PRESETS — BUILT Nov 26 (265381e); UI BUILT on the second resume (1bc1c28); GUARD STILL OWED

The slice below was assessed at the first park and BUILT on the
resume, exactly as assessed. In and tested (squad-presets 11/11;
squads + modifiers suites 43/43):

- **Module:** `site/src/game/war/squad-presets.ts` — the book lives
  at `state.squadPresets` (types.ts), beside state.squads, on the
  ensure/sanitize pattern. Save snapshots the standing squad's
  picks + its fitted part's LINES and remnant flag (never the part
  id — the instance law). Apply is pre-flighted whole: (1) the
  composition judged jointly vs the real roster (validateBook with
  the preset stamped on the target vector); (2) a LOOSE part
  carrying the recorded lines must exist, remnant-strict (a
  remnant's paper refuses a whole part — it bends at half), every
  line squad-fitting. Refusal carries the NEED / HAVE / SHORT
  ledger and NOTHING moves. A bare preset (no module recorded)
  stamps the squad bare — the standing part returns to cargo.
  Delete/rename ride along; PRESET_NAME_MAX / PRESET_CAP imported
  from vehicle-loadouts.ts (the convergence law kept).
- **Doors:** one change door — `engine.squadPreset(state, change)`
  (engine.ts, beside setSquadComposition) and `squadPresetFn` in
  api.ts (save/apply/delete/rename union, registered in the fn
  list), following the standing squad doors' withColony posture.
- **UI — BUILT (second resume, 1bc1c28):** SquadsPanel carries a
  per-squad presets section at the editor's completion — a built
  squad offers "Save this squad — with its module — as a preset?"
  (the fitted module named, or "saves the squad bare"); an empty
  squad gets the picker. Apply is dry-run against a structuredClone
  of the touched records through applySquadPresetChange (the
  fitting window's law): verdict + NEED/HAVE/SHORT ledger in place,
  only a passed proof posts via TroopsTab's onSquadPreset →
  play.tsx act() → squadPresetFn. Rows: one-line summary (troops ·
  module), Stamp, inline Rename, Strike; en squadPresets.* keys.
- **STILL OWED on this slice:** (a) The typecheck guard for the
  whole branch. (b) A live drive. NOTE: game/squad-library.ts
  (Nov 24) is a DIFFERENT book (Formation Room single-type saved
  squads) — not this slice, untouched.

## NEXT SLICE — SQUADS WITH MODULES (owner addition Nov 26) — THE ORIGINAL ASSESSMENT (kept for the record; built above)

A squad today is two records in two books:

- **Composition:** `StandingSquad { vector, name, picks }` in the
  SquadBook (`site/src/game/war/squads.ts`), five standing squads by
  vector; persisted at `state.squads` (types.ts:954), sanitized by
  `sanitizeSquadBook`, ensured by `engine.ensureSquads` (engine.ts
  :6222); doors: `renameSquadFn` (api.ts:7187) + the composition
  rebuild fn beside it.
- **Module:** ONE modifier part fitted to host
  `{ kind: "squad", ref: <vector> }` (`site/src/game/modifiers.ts` —
  `ModifierPart` is a unique INSTANCE: id + lines[] + remnant?;
  `fitModifierPart` / `unfitModifierPart` / `partFittedOn`).

**The instance law decides the shape** (same law as vehicle presets):
a preset is a PAPER fit — it cannot hold the physical part. A squad
preset therefore records the module's LINES (def ids + remnant flag),
never the part id. Save = snapshot one standing squad: its picks +
its fitted part's lines. Apply to a chosen vector, pre-flighted
whole: (1) picks clamp/validate against the real roster
(`validateLoads` / `clampLoadsToRoster`, playbook.ts — the standing
verbs already judge this way); (2) a LOOSE part in cargo carrying the
recorded lines must exist, else the ledger names it — NEED a part
carrying <lines>, HAVE none loose — and nothing moves; (3) then the
composition lands through the standing squad door and the part fits
through `fitModifierPart` (which itself swaps the host's standing
part back to cargo). Book home: a new account record beside
`state.squads` on the ensure/sanitize pattern, reached through the
squad door; PRESET_NAME_MAX / PRESET_CAP unchanged. Prompt point:
the Barracks squad editor's completion — a rebuilt squad offers
"Save this squad — with its module — as a preset?" and an empty
squad offers the picker.

## CONVERGENCE — ONE LAW, NOT ONE RECORD (noted for the parent)

The family (formations / vehicle loadouts / bunker / backpack /
squad) is converging in SHAPE: a named entry in an account book; a
paper payload (kinds, lines, counts — never unique instances); an
apply pre-flighted whole against what the player holds, refusing
with NEED / HAVE / SHORT; one discipline (name ≤ 40, book ≤ 25,
rename, sanitizer). It should NOT converge into one physical record:
each payload and judge genuinely differs, and each book already
lives inside its own system (warRoom, vehicleFits, beachheads,
hero-pack, squads + modifiers) — merging them means migrating four
standing saves, deep-refactor risk for no player-visible gain. The
convergence to enforce as slices land: every new book imports
PRESET_NAME_MAX / PRESET_CAP and the rename/sanitize pattern from
vehicle-loadouts.ts, so the law is written once even though the
records stay home. If a single physical store is ever ordered, the
path is a new `presetBooks` record on GameState keyed by kind, its
sanitizers reading the legacy homes as fallback — named, not built.

## EVERYTHING LOADABLE — STATUS (owner law Nov 26, racks widened)

- Supplies-only fix: IN at d93e3cb (superseded by the widening).
- Widened list + labels: IN at 175c2e0 — RACK_RESOURCE_IDS is the
  full flat set (14 goods), labels from the game's own name table
  (components/MaterialSheet.tsx MATERIAL_NAMES; gas reads "Fuel").
- RESUME LIST — DONE Nov 26 (86382cb):
  1. ✅ `VehicleFitHolder.resources` typing widened with the nine
     new optional keys (embers/chipsets/shots/alloys/medkit/gas/
     battery/plasma/warplate) — the full 14-good set.
  2. ✅ Drift pin landed in saved-loadouts.test.ts: RACK_RESOURCE_IDS
     asserted equal to CRATE_RESOURCE_IDS as sets, plus a ride proof
     (embers/fuel/warplate load, debit, unload whole).
  3. ✅ Re-runs after the widening: saved-loadouts 9/9,
     vehicle-loadouts + crates green — 68 pass across the 3 files.
- STILL OPEN on this slice:
  4. CAPACITY SEMANTICS — noted, NOT silently capped: rack capacity
     counts items (rackItems sums qty; buggy 8 / ship 16). Bulk
     goods (supplies, gas, embers…) held in the hundreds will fill a
     rack's count with a handful of taps. That is the standing
     capacity law applied to new goods — flagged here for Hans's
     grade rather than quietly re-priced in this build.
  5. The keeper's draw list and rackReadiness run generically over
     RACK_RESOURCE_IDS — verify on the resume drive that readiness
     lines for the new goods read sensibly (they iterate the list,
     so they widen automatically; nobody has SEEN them yet).

## BUGGY GUNNER — BUILT Nov 26 (5b342fc)

Owner order Nov 26 (a REPEAT order from days ago — the fit file's
own comment said "the buggy runs a driver + gunner" while
applyVehicleFit refused the seat and crew-stations.test.ts pinned
the refusal). Built in this family:

- **Record:** `BuggyFit.gunnerId` + sanitizer (pre-gunner saves
  read null — nobody seated by the upgrade). Presets never carry
  him (people are not cargo, like every seat).
- **Door:** `seat-gunner` change (engine union + applyVehicleFit +
  api.ts zod). The ship refuses it in plain words; `seat-station`
  still refuses on the buggy — her crew rides her own doors
  ("seat" = driver, "seat-gunner" = gunner), the ship's stations
  keep theirs.
- **Law:** any standing hero may sit it (FREEDOM — no role-lock;
  the roster is the only fence). One hero, one seat aboard the
  buggy: seatPerson and seatBuggyGunner stand a hero down from the
  other seat when he takes one.
- **Stays posted (record level):** the driver standing down
  (seat → null) or a new driver taking the wheel NEVER unseats the
  gunner — proven in crew-stations.test.ts. Only seat-gunner → null
  empties the seat.
- **Crew window:** crew-seats.ts — the buggy's seats are now
  ["driver", "gunner"]; savedCrewAssignment reads gunnerId;
  crewChangesFor posts seat-gunner for the buggy gunner;
  CrewSeatsPanel is generic over crewSeatsFor and already carries
  the Gunner name/job keys, so the card stands with no UI change.
- **Kill share:** gunner-skills.ts gains the `buggyKill` source
  (8 — the doubled pool's half, the ship's price) and
  `applyBuggyGunnerKillShare(holder, { driverId, gunnerId },
  awards)` — applyGunnerKillShare's law one deck down (both seats
  manned by different heroes or nothing; same per-call cap).
  Tests: crew-lines.test.ts.
- **The refusal pin is REPLACED** — crew-stations.test.ts's old
  "the buggy refuses stations in plain words" test now proves the
  door split, with the change named in the test; a new describe
  proves seating whole. 80 pass across crew-stations / crew-lines /
  crew-seats / vehicle-loadouts / saved-loadouts.

NAMED SEAMS the ground layer still owes (NOT this file family):
- **360° traverse:** already TRUE in the ground judge —
  ground/vehicles.ts buggyGunTarget bears on the nearest figure in
  any direction ("The pintle traverses the full circle — the
  gunner is not the driver"), and buggyGunFire takes a caller-
  resolved target with no facing gate. The traverse needs no new
  work; what it lacked was the gunner himself, now seated.
- **Stays posted, IN PLAY:** GroundView only fires vehicle guns
  while the player sits in the machine (`veh.mode !== "foot"` gate,
  ~line 9740) — with the driver on foot the manned gun is silent,
  and a buggy-gun down is credited to "the hero driving". The
  ground crew's slice: while mode is "foot" and the buggy fit
  seats a gunner, the mount keeps bearing (buggyGunTarget /
  buggyGunFire on the fight tick) and downs credit the GUNNER.
  Field-logged Nov 26.
- **Kill-share caller:** no ground-kill award flush exists yet —
  buggy gun kills today pay only through down-accrual to the
  driver. When a buggy-kill award door lands (the pilot door's
  shape), it calls applyBuggyGunnerKillShare with the seats read
  off the server's fit record, exactly as awardPilotXpFn calls
  the ship judge. The judge stands ready and pinned.

## BACKPACK KITS — DEPENDENCY RECORDED (Nov 26 resume)

Per the parent's order: backpack presets are NOT built here. They
depend on the resupply crew's pack build (running in parallel in
~/workspace/resupply-wt) — the persisted, itemized pack record the
kit book snapshots. The slice stays named in NEXT SLICE — BACKPACK
KITS above; it unblocks when that record lands.

DEPENDENCY UPDATE (Nov 26, parent): the resupply build is COMPLETE
on branch `resupply` — the persisted pack of record exists
(game/ground/field-pack.ts, GameState.fieldPack) WITH the preset
seam this slice needs: **snapshotFieldPack / restoreFieldPack /
sanitizeFieldPack**. CAVEAT: that code lives on the `resupply`
branch, not this base — the backpack preset slice builds only
AFTER the branches merge (the main session sequences merges).
Post-merge slice, cold-free start: a `packKits` book on the account
record mirroring this family's pattern (save = snapshotFieldPack
under a name; apply = pre-flight the kit's items vs colony stores
with the NEED/HAVE/SHORT ledger, then restoreFieldPack; PRESET_
NAME_MAX / PRESET_CAP imported; rename/strike/sanitizer), reached
through the resupply crew's fieldPackFn door family.

## PARK NOTE — STOPPED HERE (Nov 26, ~13:20 EST, memory-critical)

Parked on the parent's order. Branch `saved-loadouts` is committed
through 175c2e0 + this checkpoint commit; working tree clean at
park. RESUMED Nov 26 (parent's order, "start code on everything we
discussed today"): the EVERYTHING LOADABLE resume list is DONE
(86382cb), the BUGGY GUNNER is BUILT (5b342fc — section above),
backpack dependency recorded. Remaining in this pass: the preset
slices (squads-with-modules, then bunkers), the owed field-log
entries, then the typecheck guard (cleared by the parent Nov 26 —
baseline exactly 78, zero new). Live drive + pour stay the
parent's call.

## CONSTRAINTS IN FORCE

Memory-critical box: NO typecheck guard, NO vite build, NO full test
suite, NO browser drive this pass. One light test file may run.

## STATUS

- [x] Survey + findings (this file)
- [x] Engine: rename + name/cap discipline + sanitizer caps (41040cb)
- [x] API zod: rename-preset + name max (1a9ca5b)
- [x] UI: inline rename + row summaries + en keys (09f06a9)
- [x] Tests: game/saved-loadouts.test.ts — 6/6 pass on a single light
      run; vehicle-loadouts.test.ts still 34/34 (5bf2f78)
- [x] Bunker presets: assessed, recorded above as the named next slice
- [x] Backpack kits: assessed, recorded above as the named next slice
- [x] Squads-with-modules: assessed, recorded above as a named slice
- [x] Defect fix: supplies on racks (d93e3cb), widened to EVERYTHING
      LOADABLE (175c2e0) — resume list stands above
- [x] RESUMED Nov 26: EVERYTHING LOADABLE resume list done (86382cb)
- [x] Buggy gunner built (5b342fc) — seams named above
- [x] Backpack dependency recorded (resupply crew, ~/workspace/resupply-wt)
- [x] Squad presets built (265381e) — engine + doors + tests
- [x] RESUMED #2 Nov 26: squad preset UI built (1bc1c28) —
      SquadsPanel prompt/picker, dry-run + ledger, en keys
- [x] Bunker presets built — engine + door (1c2e55d, tests 13/13)
      + BeachheadView bench section (empty-bunker stamp prompt,
      dry-run Stamp, save/rename/strike, en keys)
- [ ] Backpack presets: BLOCKED ON MERGE — resupply branch carries
      the pack of record + snapshot/restore/sanitize seam (named
      above); build after the main session merges the branches
- [x] Field-log entries filed Nov 26 (completion prompt / bunker
      piecemeal / pack session-only / buggy gun silent on foot)
- [ ] Typecheck guard — STILL OWED. NOT RUN on the second resume:
      the main session SUSPENDED heavy steps box-wide (~14:07 EST,
      Nov 26 — guards ballooned to 2.3–2.7 GB, two killed in
      fifteen minutes, free memory yo-yoing ~1.3–3 GB on host
      pressure). An empty `ps` check does NOT clear a run; the slot
      is granted per-step by the main session and was explicitly
      NOT granted. Rules when it is: serialized, one at a time,
      memory steady above 3 GB. Baseline: exactly 78 diagnostics,
      zero new. Targeted tests only this pass: bunker-presets
      13/13; turrets{,2,3} + turret-death + squad-presets 87 pass
      with 6 PRE-EXISTING judge reds (proven against 0a00f8e,
      field-logged Nov 26 ~14:10 EST).
- [ ] Final: drive + pour remain for the parent crew
- PARKED AGAIN Nov 26 ~13:39 EST (memory-critical, parent's
  order) — branch committed through 265381e + the checkpoint
  commit that carries this note; tree clean at park. Resume:
  squad-presets UI, then bunkers, then the guard.
- SECOND RESUME Nov 26 (~13:54 EST): squad UI (1bc1c28) → bunker
  presets engine+door (1c2e55d) → bunker bench UI + this
  checkpoint. Remaining: the guard (serialized slot), the drive,
  backpack presets post-merge.
- FINISHER Nov 26 (~14:29–14:33 EST): the main session granted the
  heavy-step slot for the guard, but the run was NOT started — the
  pre-run memory check failed. Nine `free -m` samples over ~4 min
  read available 2,931 → 2,777 → 2,730 → 2,616 → 2,556 → 2,396 →
  2,228 → 2,066 → 2,064 MB: never at the ~3 GB line and falling
  ~900 MB across the window with nothing heavy running locally
  (host-side pressure, the day's balloon pattern). A guard that
  balloons to 2.3–2.7 GB RSS cannot fit in ~2.1 GB available.
  The `ps` half of the check passed (no other guard / vite build).
  Guard STILL OWED, unchanged: baseline exactly 78, zero new,
  run only on a fresh slot grant with memory steady above 3 GB.
  Branch untouched by this pass except this note; tree clean.
- GUARD RUNNER Nov 26 (~14:32–15:12 EST): second attempt on a
  fresh slot grant — the run was again NOT started; the qualifying
  window never opened. Twenty-one `free -m` samples at ~2 min
  intervals read available: 1,705 → 2,014 → 2,563 → 2,026 → 2,486 →
  2,239 → 1,715 → 1,305 → 1,147 → 2,202 → 1,751 → 1,387 → 1,499 →
  1,214 → 895 → 1,164 → 867 → 2,211 → 1,903 → 1,477 → 1,140.
  Peak 2,563 MB, trough 867 MB — never once at the
  3,200 MB start line (three consecutive, non-falling), let alone
  holding it. `ps` stayed clear of every other guard / vite /
  heavy step for the whole window (checked per sample). The
  virtio-balloon yo-yo is still in charge: swings of ±1 GB between
  adjacent samples with nothing heavy running locally. A guard
  ballooning to 2.3–2.7 GB RSS cannot fit in any of these
  readings. Worktree plumbing restored for the next attempt (both
  gitignored, tree clean): site/node_modules symlink →
  wave3-merge-wt hub, src/routeTree.gen.ts copied in — without
  them the guard would fail-open to SKIPPED, which is not a pass.
  Guard STILL OWED, unchanged: `bun run typecheck` in site/
  (scripts/typecheck-guard.ts), baseline exactly 78, zero new,
  zero undefined identifiers. Branch untouched except this note.
