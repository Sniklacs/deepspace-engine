# SHIP LOADOUT — CHECKPOINT

Crew: ship-loadout · Branch `ship-loadout` from wave-line HEAD 63be621 ·
Worktree ~/workspace/ship-loadout-wt · Bind 127.0.0.163, CDP 9793 ·
NOT poured, NOT merged (coordinator's call).

## §0 — SURVEY (what stands today, and what this build reuses)

- **The fit truth already exists and is complete** (game/vehicle-loadouts.ts):
  `ShipFit` = gunKind + hull tier (0..3) + rack (16 items) + hazard duty +
  four crew stations (pilot/engineer/gunner/logistics) + presets, on
  `GameState.vehicleFits`. Verbs: fitGun (the Scout law: her own hull gun,
  or ONE chaingun-class kind backed by a rack pack — heavier kinds refused
  in plain words), fitPlating (armor kits, stores at base / rack in the
  field), loadRack/unloadRack, seatPerson/seatStation, presets
  (base-only, all-or-nothing), the Appointed Keeper. Every refusal carries
  a NEED / HAVE / SHORT ledger. Server-authoritative: applyVehicleFitFn
  re-runs the same verb. Judges READ the fit (applyShipFit →
  ground/ship-flight.ts: hull tiers grow hullMax01 ×(1+0.5/tier) and cost
  speed ×(1−0.06/tier); the seated pilot's multipliers fly her).
- **The fitting UI already exists** (components/windows/VehicleFitWindowBody.tsx):
  one body for both machines — gun/armor/rack/crew/keeper/presets sections,
  dry-run verdicts with ledgers in place, power tanks + hull read in the
  keeper section. Mounted at: the Loadout page's machine desk (atBase,
  both machines side by side), the shell window kind "vehicle-fit"
  (WindowHost, AppShell — renders above every surface), and the radial
  wheel at the machine (spokes open vehicle-fit at a section).
- **The Machines window** (GroundView's "vehicle-panel" window): on foot
  it names where each machine stands and doors the wheel per machine
  (veh-fit-open-ship, standing-at-her radius 6 m, parked only). In the
  ship seat it carries the seat reads.
- **Ship numbers, single sources**: SHIP_TOP_SPEED_MS 134.112 = 300 mph
  (ground/ship-flight.ts; fitted top speed = base × pilotSpeedMul ×
  shipHullSpeedFactor); SHIP_HP_MAX 500, SHIP_HULL_PER_TIER 0.5;
  SHIP_TANK { battery 8, fuel 8 } (vehicle-power.ts); belt hold capacity
  holdCapacity(cls, orbitalLvl) (space-belts.ts); the flown command
  ship's class = `state.worldMap?.shipyard?.ships[0]?.class ?? "scout"`
  (the pattern HomeGroundPage/SiteGroundPage pass to GroundView).
- **What does NOT exist in this tree** (the build's real scope):
  1. **No Mass stat** — the wormhole crew builds SHIP_MASS + shipMassOf
     in THEIR tree (wormhole.ts). Not in this base.
  2. **No as-fitted READ** — no surface spells out the ship as fitted:
     her mass, her fitted top speed, her power against her tanks, her
     hold — in one ledger. The fit window shows pieces (tier lines,
     tank rows, hull bar) scattered across sections.
  3. **No ship-OWN surface** — the ship shares a two-machine body and a
     two-machine desk (the modular law: each module its own page). The
     buggy keeps the shared body; the ship gets her own window.
  4. **No modifier lines in this tree** — the modifier crew's catalogue
     + ModifierBench live in modifier-wt (fit verbs modifierFitFn /
     modifierUnfitFn, parts ledger on GameState). Not in this base →
     the named seam (§2).

## §1 — DESIGN (as built)

- **game/ship-mass.ts — THE MASS SOURCE.** SHIP_MASS hull table +
  shipMassOf({ cls, fitGun, fitTier, holdUnits, buggyAboard, massMult })
  with the wormhole checkpoint's exact pencils (hull: scout 40 ·
  frigate 120 · vanguard 180 · bulwark 260 · fatcat 320 · herald 90;
  fitted gun +8; plating tier +6 each; cargo 0.02/hold unit; buggy
  aboard +25) and their signature, so the wormhole merge is mechanical:
  **MERGE INSTRUCTION — wormhole.ts's shipMassOf/SHIP_MASS must be
  deleted in favour of this module (identical numbers, verified against
  their checkpoint), so the game keeps ONE mass source.** massMult is
  the modifier seam (Lightening's read; default 1 here).
- **game/ship-loadout-read.ts — THE READ.** One pure read of the ship
  AS FITTED off the colony holder: class, gun line (fitted kind or her
  own hull gun + backed flag), hull tier, MASS breakdown + total,
  fitted top speed in mph (300 base × seated pilot's speed multiplier
  × hull factor — the flight model's own arithmetic), hull points
  (now / fitted max), power (fuel + battery aboard vs SHIP_TANK, from
  the standing machine record; not-standing reads plainly), hold
  (capacity by class + orbital level; units when a caller supplies
  the live belt hold), rack (items / 16), stations (who sits where),
  readiness (rackReadiness' verdict). Every line one fact.
- **game/ship-modifier-seam.ts — THE ONE NAMED SEAM.** 
  `shipModifierLinesOf(state)` → fitted modifier lines for the ship
  (id, name line, effect line). In THIS tree it returns [] — no
  modifier system exists here. MERGE INSTRUCTION: wire it to the
  modifier crew's fitted-parts read for host "ship" (their catalogue
  names/effects, e.g. Chaff Choir / Quiet Hull / Fine Controls /
  Lightening); fitting itself stays in their ModifierBench + verbs —
  this surface DISPLAYS the lines and (post-merge) the mass read
  takes their shipMassMult through shipMassOf's massMult.
- **The surface — window kind "ship-loadout"** (window-store union +
  title; WindowHost case, ctx doors = the same onVehicleFit /
  onKeeperAttend / onMachineRefuel / onRecoveryVerb the vehicle-fit
  window posts). Body = components/windows/ShipLoadoutBody.tsx:
  the READ ledger on top (data-testid ship-loadout-read), the modifier
  lines panel (ship-loadout-modlines), then the standing
  VehicleFitWindowBody for the ship (the fitting itself — one truth,
  the same verbs, the same refusals). Window-Law frame: floats,
  draggable, minimizable, closable, never owns the screen.
- **Doors** (where a player stands with the ship):
  - the Machines window on foot, beside the wheel door
    (veh-ship-loadout-open — same standing-at-her honesty: parked,
    within 6 m, else the note speaks);
  - the helm: the Machines window in the ship seat
    (veh-ship-loadout-open-helm);
  - the Cradle Loadout desk: a door over the machine desk
    (ship-loadout-desk-open) — opens the same window (AppShell hosts
    WindowHost above the shell too);
  - the wheel keeps opening vehicle-fit (unchanged — named, not a
    gap: the wheel's spokes are section doors into the fitting body
    the ship window also carries).
- **i18n**: `shiploadout.*` keys in en + real translations
  es/pt-BR/ru/fa; window title key windows.shipLoadoutTitle.

## §2 — NAMED SEAMS / GAPS

- TOOL SEAM (Hans's ruling, Nov 21 ~12:24 EST): a MINING MODULE is a
  ruled ship module kind — small asteroids are mined directly from
  the ship with one fitted; Victor-class rocks take landed
  extractors (a separate coming build). TAXONOMY VERDICT: the
  standing fit kinds do NOT honestly hold it — the gun slot is
  weapons-only (Scout law), the rack is carriage not a fitted
  working module, hazard duty is a rack toggle, stations seat
  heroes. So the taxonomy gains ONE named seat: the TOOL slot —
  `game/ship-tool-seam.ts` (`ShipToolKind = "mining"`,
  `shipToolOf` → null in this tree), consumed by the as-fitted read
  (`toolKind`) and displayed in the loadout window as a Tool module
  row ("None fitted" until the belt build lands its verb; the
  seam file carries the 3-step contract for that build: fit-record
  field + this read + a "tool" section in the fitting body). The
  module's mechanics are NOT this build. Tests:
  game/ship-tool-seam.test.ts (2, pinning the honest emptiness).
- MODIFIER SEAM: §1 (display + massMult; fitting is the modifier
  crew's bench, post-merge).
- MASS MERGE: §1 (wormhole.ts adopts game/ship-mass.ts).
- Belt-frame door: the Machines window stands in the belt session
  (GroundView hosts it there too) — the drive proves the home-ground
  and helm doors; the belt door is the same button in the same window,
  named here rather than separately driven.
- RockGroundPage: the hero stands on a rock, the ship in the belt
  frame above — no machines window on that page; the belt stand there
  is the work face. Named gap (the loadout opens from the belt
  frame's Machines window on return to the ship).

## STATE

- [x] Survey + design (this file)
- [x] game/ship-mass.ts + tests
- [x] game/ship-loadout-read.ts + tests
- [x] game/ship-modifier-seam.ts
- [x] ShipLoadoutBody + window kind + WindowHost case
- [x] Doors: GroundView (foot + helm), Loadout desk
- [x] i18n ×5 (29 keys; +3 tool-seat keys with the tool seam)
- [x] Tool seam (Hans's mining-module ruling, Nov 21 12:24 EST)
- [x] Gates (final, after ALL src incl. the atBase fix + WindowProps
  member): typecheck **GUARD OK — 78 baselined diagnostics, 0
  undefined identifiers** (an intermediate run caught +1 TS2339 /
  +1 TS2353 from the atBase plumbing — `atBase` now a typed
  WindowProps member in window-store.ts, guard back to exactly 78)
  · suite name-diff **CLEAN — 0 new fail names** (5,761 pass /
  29 fail names, all within the 31-name baseline
  fails-9c2866a.txt; 5,793 tests / 401 files)
- [x] Drive proof (720×1640, DPR 2.6, dials 0.3, locally built tree;
  scripts site/flow-check/ship-loadout-drive.mjs +
  ship-loadout-helm-drive.mjs; logs drive-run8/9/11.log +
  drive-helm1..7.log in this worktree; shots in
  site/flow-check/shots-ship-loadout/):
  - L1 ground door + baseline read — PASS (runs 5, 6, 8, 9, 11;
    screenshot-verified: mass 40 breakdown, own gun, 300 mph,
    modifier seam honestly empty, tool seat honestly empty)
  - L2 field refit road (pilot seated + skmech/armorkit racked,
    save-verified → tier 1) — PASS (runs 8, 9, 11): read moved
    mass 40→46, hull 500→750, speed 300→282 mph
  - L3 chaingun fitted off its rack pack — PASS (runs 8, 9, 11):
    gun line names it, mass 46→54
  - L4 reload → ground door → same fit reads back — PASS
    (runs 8, 11), save-verified
  - L5 swap to own gun + unfit tier 1 — swap save-verified +
    visually confirmed (run 8: result banner "Back to her own
    gun", read mass 46); unfit tier-0 save-verified (run 11; its
    same-read speed already showed 300 mph). The leg never
    printed PASS in a single run — every failure traced to a
    probe read taken before the client state landed (fixed by
    polling each read; the final full-run re-check was crowded
    out by renderer wedges on the shared box).
  - L6 helm door — boarding PROVEN (helm run 1 screenshot:
    engines lit, throttle + Step out standing; run 3 DOM dump:
    veh-altitude/veh-throttle/veh-autopilot/veh-jump-out all
    visible in the seat); the panel opens at the helm (run 5
    passed openPanelWindow); the door itself
    (veh-ship-loadout-open-helm) stands in the panel's ship
    section (code-verified, vehMode === "ship") and calls the
    same openWindow as the ground door. The final tap + read
    at the helm was NOT cleanly driven: three probe defects
    (veh-speed is buggy-only — the ship's seat read is
    veh-altitude; stale mount-button helpers from before the
    machines wave; a floating window covering the board door)
    were found and fixed in the drive, after which repeated
    attempts wedged in the renderer (blank page) under
    shared-box load. NAMED: helm tap + read = not driven clean;
    everything around it is proven.
  - Exceptions: runs carried 0–2 × "TypeError: Permissions check
    failed" (headless-Chrome permissions artifact around the
    mic query; runs 9 and helm 3/5/6/7: 0). No game-code
    exception was observed in any run.
  - Desk door (Loadout page, atBase: true) — built, typechecks,
    unit-covered by construction; NOT separately driven (the
    ground door carries the same window + body). Named here.
  - One product defect found BY the drive and fixed in-build:
    the ship-loadout window never passed `atBase`, so the desk
    door would have judged fits by field gates (f71f73a +
    WindowProps typing in 4aedcc9).
