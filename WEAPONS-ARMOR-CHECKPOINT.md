# WEAPONS & ARMOR — WAVE 2 CHECKPOINT (crew: weapons-armor, off wave-line c292658)

## The ruled shape (Hans, Nov 21 2026 — spec: ~/workspace/design-paper-ships-weapons-production.md §2 + §3 + §5)
1. WEAPONS: families by role in SIZE CLASSES (LIGHT / MEDIUM / HEAVY / SUPPORT).
   Every weapon reads DAMAGE / RATE / RANGE / ARC / KIND on ONE catalogue.
   Kinds: KINETIC / BEAM / EXPLOSIVE / PULSE (+ exotic words sonic / energy / unspoken).
2. EXOTICS (licensed Nov 21): Resonator (counter: Hush line + Reactive weave) ·
   Sunlance (Ablative) · Kiln (Ablative + shielding) · Shear (mass/bracing) ·
   Eclipse (Signal line + hardened sensor cores). Top of the tree + the
   wormhole pocket's rarest drop tier (drop hooks only — wave 3 makes them).
3. ARMOR: KIND × TIER — Plate answers KINETIC, Ablative answers BEAM
   (burn-away POOL, tier × 150 pts), Reactive answers EXPLOSIVE (same pool
   shape). Shield = equipment, never a kind. Tier effects stand (hull
   ×(1+0.5/tier), speed ×(1−0.06/tier) ship; buggy its own curve).
4. Per-hull gun classes (spec §1 fit shape): scout LIGHT · herald L–M ·
   frigate L–M · vanguard L–H · bulwark L–H · fatcat LIGHT (PENCIL) ·
   tender LIGHT (addendum: light guns only). Scout chaingun law is the floor.
5. Race bends judged from game/race-hulls.ts's ONE table (Draconians
   kinetic ×1.15, Watchers range ×1.15) in the combat judges this wave touches.
6. Remnant law stands (salvage): weapons half RATE, armor half — fed through
   the EXISTING judges (remnantIntervalS, halved tier bonus, partEffect
   half-bend), never duplicated.
7. BILLS: every catalogue item carries a production bill in the five
   materials only (warplate / embers / chipsets / plasma / dust) — wave 3
   makes them; this wave records the bills (§4 component bills underneath).

## Survey verdicts (proven in code before building)
- THREE weapon number systems already stand and keep their standing
  derivations (verified curves): the beachhead array (war/beachheads.ts
  TURRETS power/prey/rangeM — the emplaced family + assault judge), the
  ground judges (shipGunProfileFor / mountProfileFor derive normalized
  damage off the array's power), the armory (per-race troop families,
  own value curve, own tests). The catalogue is the CARD source — class,
  kind, card stats, counter, bill — keyed by the SAME kind ids every
  system already uses, so nothing drifts and no verified curve moves.
- The command ship's class = shipyard ships[0] (commandShipClassOf,
  ship-loadout-read.ts; default scout). Fit verbs (vehicle-loadouts.ts)
  gate ship guns by the SCOUT law for every hull today (scoutGunAllowed);
  wave 1 recorded the per-hull table as spec data only — enforcement is
  this wave's, via FitContext.shipClass + applyShipFit's structural read.
- Plating today is TIER ONLY (VehicleFitCore.tier) — no kind anywhere.
  Buggy soak = fraction per tier (buggyPlatingSoak, remnant halves);
  ship armor = hull points per tier (applyShipFit hullMax01, remnant
  halves the bonus). Kind enters as an EFFECTIVENESS table read by both:
  the kind's answer e scales the protection the fit carries vs a word;
  plate-vs-kinetic e = 1.0 keeps every standing number exact.
- FightVehicle.armorMult (ground-fight strikeVehicle) is composed by
  GroundView from the Plate Weave line only; the live Buggy/Ship states
  ride into the fight — platingKind/platingRemnant fields on those
  states are the seam for kind-vs-kind in the ground fight.
- Exotic counters name two modifier lines that DO NOT EXIST yet: Hush
  (Resonator) and Signal (Eclipse). Both are added to modifiers.ts's
  catalogue (the single source for lines) with live consumers in this
  wave's judges (weapons.ts exotic reads; Signal fills the reachMult
  field no def used). Shear's counter = mass/bracing (armor judge data).
- Troop weapons: the armory keeps its catalogue; weapons.ts records the
  family map (armory type → weapon family) as data (PENCIL), no judge
  rewiring — the armory's value curve is verified by its own tests.

## Architecture (planned)
- `game/weapons.ts` — THE catalogue: WeaponDef (id, family, cls, kind,
  damage, rate, range, arc, deadZone, seats, counter, bill, drop tier),
  GUN_CLASSES_BY_HULL + gunClassGate, pocket drop pool hook, exotic
  counter reads (Resonator vs Hush/Reactive, Shear vs mass/bracing,
  Eclipse vs Signal), troop family map.
- `game/armor.ts` — ARMOR_KINDS (soak table, mass/tier, pool/tier, bill),
  armorEffectiveness, armorKindTakenMult, pool math.
- Fit: VehicleFitCore.platingKind (+ sanitize, default plate) +
  armorPoolPts state; FitContext.shipClass; fitGun / fitGearGun class
  gate; fitPlating kind; apply*Fit writes kind + pool to live states.
- Judges: buggyTakeHit + shipTakeHit take the damage word (default
  kinetic — standing numbers preserved) and price kind + pool;
  ground-fight strikeVehicle prices FightVehicle.armorKind vs the
  firing weapon's word; shipGunProfile bends kinetic damage by the
  shooter's race (race in hand at GroundView + the loadout read).
- Faces: VehicleFitWindowBody (armor kind row, gun class badges),
  ShipLoadoutBody (gun class/kind/range + armor kind rows), api doors
  (shipClass into fit ctx, fit-plating kind, class-gated fit reads).
- i18n ×5 for new player-facing strings.

## Pencils (Hans's strike list — all retunable, none re-gated)
1. ALL catalogue card numbers (spec §5 item 7 — §2's own table): damage /
   rate / range / arc / dead zone per weapon, as written in weapons.ts.
2. Exotic SHELF CLASSES (the spec prices the tree, not the seats):
   resonator MEDIUM · sunlance HEAVY · kiln MEDIUM · shear HEAVY ·
   eclipse SUPPORT.
3. Item bills beyond spec §4's four worked ones (chaingun W4 C1 ·
   thresher W4 E2 C1 · plasma lance W3 E4 C2 P2 · graviton W8 E2 C2 P5 —
   those four are the spec's own): every other bill in weapons.ts is
   composed from §4's component bills by the same arithmetic. Dust
   appears only on Kiln (1) and Eclipse (1) — the keystone stays dear.
4. ARMOR_KIND_SWING = 0.5 (armor.ts): a kind's full answer prices the
   standing number (taken ×1.0); the bare line (e = 0.5) prices ×1.25
   taken on points-priced hulls; a perfect leak (e = 0) ×1.5. On the
   buggy the same e scales the soak fraction instead (her own shape).
5. RESONATOR_RATE_MULT = 0.6 (a sung-at gun keeps 60% of its rate);
   Reactive's damping weave restores half the loss (→ 0.8); the Hush
   line answers whole (→ 1.0).
6. SHEAR curve: landed fraction = max(0.25, 1 − (tier × 0.15 +
   min(0.3, mass / 800))) — a braced Bulwark (tier 3, mass ≥ 240)
   takes a quarter; a bare Scout takes ~19/20.
7. TARGETING_ARRAY_RANGE_MULT = 1.2 (spec §2's +20%, recorded in
   weapons.ts for its consumers).
8. Armor KIND changes are YARD work (at base only) and cost NO extra
   kits beyond the tier's standing armorkit price — the kind is how
   the tier's kits are laid; wave 3's line prices the kinds' own
   bills (armor.ts billPerTier: plate W4 · ablative W3 E2 · reactive
   W4 E1 per tier, §4's numbers).
9. A salvaged plating piece wears PLATE (the salvage record names no
   armor kind; the scuttle's kind roll is the salvage module's own
   pencil, not this wave's) — so instance plating carries no pool.
10. Pool persistence: the pool is SESSION truth on the live machine
    states (like the fire-control pack spend) — a refit (kind/tier
    change through applyFit) restores it; a reload restores it too
    (the state rebuilds kind-different once). It does NOT ride the
    parked-machine record. Named seam, wave 3 / persistence's call.
11. The rifle exchange's seated shield pool (stepFight) prices troop
    fire through the HERO's armor divisor, not the machine's kind —
    troop-scale kind pricing is a battle-wave pencil, not this wave's.
    Kind IS priced where machine fire lands on machines: turret
    direct + splash + flak in the ground fight, and the machines'
    own points doors. The God's Eye names no catalogue word and
    prices unkinded (standing).

## Surface coverage (Surface Coverage Law — enumerated + proven or named)
- Loadout desk / Loadout page (LoadoutTab → VehicleFitWindowBody +
  ShipLoadoutBody): gun card + gate lines + kind rows + ledger rows —
  PROVEN on glass (weapons-drive).
- The fit window at the machine (EVE window, same body): same
  component, same verbs — proven by the same drive's seat road.
- Shipyard / Ship Guide reads: the guide reads hulls, not fittings —
  no wave-2 surface there (the catalogue's card stands in the fit
  window + the loadout ledger). NAMED, not a gap: nothing to prove.
- Battle paths: ground-fight turret direct/splash/flak price kind
  (unit-pinned end-to-end via flakFire); the machines' points doors
  price kind + pool (unit-pinned); the rifle exchange seam is
  pencil 11 above. A LIVE ground fight on glass with a fitted
  ablative machine under fire: NOT REACHED (the drive's glass legs
  cover fitting + reads; staging a live Chorus turret volley on the
  seeded frigate was beyond the rig's reach this run).
- Helm: the loadout door from the pilot's seat (veh-ship-loadout-
  open-helm) is the same ShipLoadoutBody — the drive opens the
  Machines door from the seat; the helm twin door is the same body
  by construction. NAMED.
- Battle board (top-down): FightVehicle kind pricing rides the same
  ground-fight judge the board composes; no board-specific seam
  was touched. NAMED.

## Status
- [x] weapons.ts catalogue + tests (92b5c33 — 28 pins with armor)
- [x] armor.ts kinds + judges + tests
- [x] modifiers: Hush + Signal lines (carrierHushed / shipSignalLined reads)
- [x] fit wiring (core, gates, doors, window, loadout read) (0db4db6, 561fe30)
- [x] combat judges (buggy/ship hits, ground fight, race bend) (0db4db6)
- [x] gates: typecheck 78 exact (guard OK, twice incl. the final build) · suite zero new fail names (21 failing, all baseline)
- [x] glass proof (720×1640, dials 0.3, Classic, bind .173 / CDP 9803):
  weapons-drive 14/14 PASS, 0 exceptions (shots: site/flow-check/
  shots-weapons-armor/). Proven on glass: login → Loadout desk →
  her window → Frigate read (Ashen Claw, bend line, Hull 500/500) →
  gun rows carry the card (Light · Kinetic / Medium · Explosive) →
  the HEAVY row speaks its gate line before any tap → MEDIUM fits
  ("Rocket Turret — The Thresher fitted.") → HEAVY refused in plain
  words → Tier 2 + Ablative ("Tier 2 ablative on. Soak pool full:
  300.") → the ledger reads back Ablative · Tier 2, pool 300 pts,
  the rocket's card (Medium · Explosive · 900 m · 0.060) → the
  chaingun's card carrying the Draconian kinetic bend (0.052).
  Run 2 (the seat road) also proved: boarding, the read from the
  pilot's seat, and both field gates refusing as ruled ("Not at
  speed", "Armor kind is yard work") — the seat window's moving
  flag on a parked ship is field-logged (2026-11-22 ~10:40 EST).
  Three probe defects were audited and fixed in the probe, not
  the product: the first-visit card stalling the walk, the desk
  grid's twin-body testid collision, and one expectation string.
