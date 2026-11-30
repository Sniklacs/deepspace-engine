# PRODUCTION LINE — WAVE 3 CHECKPOINT (crew: production-line, off wave-line b6ecdad)

## The ruled shape (Hans, Nov 21 2026 — spec: ~/workspace/design-paper-ships-weapons-production.md §4 + §5)
Hans's chain: GATHER → REFINE → COMPONENTS → BUILD → FIT.
1. GATHER: extractors ONLY, no mining drones. Victor-class rocks = landable claims
   (plant extractors, collect later, buildable turrets defend). Small rocks ship-mined
   via the MINING MODULE in the tool seat. Belts differentiate by lean. Plasma =
   Arkonor-class rare (thick in pockets, thin traces in deep belt / dangerous sites,
   yield follows danger). Warplate = bulk staple, drops BETTER. Five materials ONLY:
   warplate / plasma / embers / chipsets / dust. Dust keystone, earned-only.
2. REFINE + COMPONENTS per §4, honest NEED / HAVE / SHORT ledgers, one fact per line.
3. BUILD queues: hulls (wave-1 costs incl. race material), weapons + armor + modules
   (wave-2 bills verbatim), REMNANT REPAIR at 40% of build bill. Output = locker
   instances under salvage discipline.
4. Cater to the player's clock: long extraction (evening player) + the 20-minute
   mining-module door in every chain.
5. FIT = the existing loadout/fit surfaces. The line delivers pieces to the locker;
   NO second fitting system.
NOT this wave: expanded Trading Post (wave 4 — outputs shaped for RAW/PARTS/GOODS
shelves; no hulls/relics/still-fitted gear ever reach the Post). ICE stays a pencil.

## Survey verdicts (proven in code before building)
- Colony resources already carry embers / chipsets / supplies / alloys / plasma /
  warplate + per-race mats. DUST is NOT a resource — it lives at state.relics.dust
  (relics.ts). Bills that name dust debit there.
- Belt mining STANDS (space-belts.ts): deterministic rocks (24 mining + 3 Victor per
  belt × 3 belts), stepMining/stepVictorMining, hold = SHIP_LOOT_CAP × orbital mult.
  unloadHold credits resources.embers/alloys 1:1 floored (api beltUnloadFn).
  Rock kinds today: ONE hash coin-flip per rock (metal > 0.45) — NO belt lean exists.
  CUTTING IS NOT GATED on a fitted mining module today — the cutter runs module-free
  (GroundView belt loop). The spec's tool-seat law is this wave's to wire.
- Victor claims STAND (belt-ledger.ts WorldBeltsFile {claims, rockLives}, store
  singleton + transact; claim judge resolveVictorClaim; garrison cohorts; satellite-
  honest beltReadFor). MISSING: extractors ON claims (the long door). Site extractors
  exist only for site deposits (site-extractors.ts, battery/wear/hopper machinery).
- Extractor PACKS stand (EXTRACTOR_PACK_SPEC 120 supplies / 3 warplate / 0 plasma,
  6 min, Armory slots) — the pack is the plantable machine for BOTH site + claim use.
- Pack build pattern (turret-packs.ts): PackBuildJob {kind, readyAt} in colony state,
  PACK_BUILD_SLOTS = 2, resolve-on-read landing, startPackBuild gates with one-line
  refusals + NEED/HAVE/LEFT ledger (packLedger). Doors: api createServerFn +
  withColony; face: components/TurretPackBench.tsx inside ArmoryTab (play.tsx).
- Wave-2 bills are RAW five-material totals (weapons.ts WeaponDef.bill; armor.ts
  billPerTier). Verified: each spec §4 component composition EXPANDS to the wave-2
  raw bill exactly (chaingun mount+W1 = W4 C1 · plasma lance mount+cell+P2 =
  W3 E4 C2 P2 · graviton frame+coil+P4 = W8 E2 C2 P5 · thresher mount+W1+E2 =
  W4 E2 C1). The line can charge components + raw remainder with zero drift.
- Salvage locker = SalvageState.gear (instances, grantSalvageGear mints salv-<seq>).
  Unload discipline: whole gun → pack pool; remnant gun/armor → locker instance;
  tool → locker. fit-gear-gun / fit-gear-plating fit instances; fitGearPlating
  hardcodes kind "plate" (wave-2 pencil 9 — the salvage record names no kind).
- Shipyard: SHIP_COST (supplies + raceMat + alloys) + SHIP_BUILD_MS stand; personal
  roster holds any class (commandShipClassOf reads ships[0]); shipFromBuild lands
  a JumpShip. A standing refinePlasma verb exists (25 embers → 1 plasma, Lab,
  research-gated) — a different family; the line's refine is its own verb.
- i18n parity is TEST-ENFORCED exact (i18n-completeness.test.ts): every en key must
  exist in es/fa/pt-BR/ru with matching {tokens}, prose not byte-identical to en.

## DECISIONS (crew calls, named for Hans's strike — wave doctrine: no verified
## standing curve moves silently; the new layer is the join)
D1. refine.units (spec §5 item 24 pencil: 100 hold units → 1 material) is NOT
    adopted. The standing belt unload credits 1:1 and the whole standing economy
    (module recipes, site yields, haul) is priced on it. The line's REFINE verb is
    refine.alloys: 2 alloys → 1 warplate (spec §4, instant conversion, ledgered) —
    the one refine step with no standing verb. If Hans orders 100:1 it is one
    constant at the unload door, not a redesign.
D2. Production HULL builds land in the PERSONAL shipyard roster (shipFromBuild)
    for every class — the line is the colony's own floor. The alliance factory
    keeps its own door + stockpile economics untouched. Hull price on the line =
    §1 parts bill (components + raw warplate) + race material KEPT (SHIP_COST
    .raceMaterial); supplies/alloys are the yard's price, not the line's.
    Build clock = SHIP_BUILD_MS (standing).
D3. Weapon output routing: a kind in TURRET_PACK_KINDS lands in the PACK POOL
    (a whole gun IS a pack — salvage's unload law); every other weapon (ship-seat
    exotics: resonator / sunlance / kiln / shear / eclipse) lands as a LOCKER
    INSTANCE (fit-gear-gun fits it). hero-gun is NOT built on the line (the
    hero's gun is Armory/forge territory; its bill stands in the catalogue).
D4. Produced PLATING instances carry their KIND: SalvageItem gains an optional
    armorKind (produced pieces only); fitGearPlating reads it when present,
    defaulting to plate exactly as today (salvage pencil 9 untouched for
    salvaged pieces). A produced piece carries its kind's pool on fit via the
    standing armorPoolMax read.
D5. REPAIR desk scope = gear-locker instances (gun / armor / tool) at 40% of
    the item's build bill (raw expansion, ceil per material). At repair start
    the piece LEAVES the locker (it is on the bench); it returns whole when
    the job lands. Modifier PARTS are not repairable here — no build bill
    exists to take 40% of (lines are never built). Fitted remnants must be
    unfitted first (the desk speaks that gate).
D6. Belt leans ride the rock-kind derivation by belt index (thresholds below);
    positions/yields/names unchanged. Existing worlds' rock KINDS shift where
    the lean moves the coin — geography (the rocks themselves) is untouched.
D7. Victor claim extractors are self-contained plant: extractor pack → plant on
    a rock YOU hold → lazy tick into a hopper → collect credits stores at the
    standing 1:1 rate → uproot returns the pack. No battery/wear verbs in this
    wave (named seam; the site machines keep theirs).
D8. The production queue is its own: PRODUCTION_SLOTS = 2 (PENCIL, Armory
    parity), one queue across components / items / hulls / repairs.

## Architecture (planned)
- `game/production.ts` — the line's pure core: stores adapter (resources +
  relics.dust), refine verb, COMPONENT_DEFS (§4 verbatim), ITEM_RECIPES
  (components + raw remainder == wave-2 bill, test-pinned), armor/hull/module
  recipes, job queue (start / resolve-on-read / cancel? — no: jobs land or
  stand; cancellation is not in the spec), repair verbs, ledgers.
- `game/types.ts` — GameState.production?: ProductionState {parts, jobs, seq}.
- `game/api.ts` — doors: productionRefineFn, productionStartFn (one door,
  job spec in the payload), productionRepairFn, productionReadFn (resolve +
  read), victorExtractorPlantFn / CollectFn / UprootFn (belt file transact).
- `game/belt-ledger.ts` — WorldBeltsFile.extractors + settle + read extension.
- `game/space-belts.ts` — belt leans + deep-belt plasma traces; MiningHold
  gains plasma; unloadHold credits it; api beltUnloadFn accepts plasma.
- `game/salvage.ts` — SalvageItem.armorKind (optional) + saneSalvageItem keeps it.
- `game/vehicle-loadouts.ts` — fitGearPlating reads the instance's kind (D4).
- `components/GroundView.tsx` — the cutter gate: no mining module fitted →
  the toggle stands, speaks the gate, GO opens the loadout (Button Law).
- `components/ProductionBench.tsx` — the desk in ArmoryTab: Refine ·
  Components · Build · Repair sections, NEED/HAVE/SHORT ledgers, queue read.
- Victor extractor face: RockGroundPage / belt claim read (plant/collect/uproot).
- i18n ×5 for new keys. Tests: production.test.ts + belt pins.

## Pencils (Hans's strike list — all labelled in code)
- Belt lean thresholds (metal share by belt): near 30% / mid 65% / deep 50%.
- Deep-belt plasma trace: 1 rock in 12 (spec §5 item 23's own pencil).
- PRODUCTION_SLOTS = 2. Component/item build minutes per §4 (verbatim where
  the spec gives them; composed where it doesn't — table in production.ts).
- Hull parts bills for classes beyond the frigate's worked example: composed
  by the frigate's arithmetic scaled to class (table in production.ts).
- Armor build minutes: 3 per tier. Repair minutes: half the item's build
  minutes (min 1). Repair bill: ceil(40%) per material.
- Victor extractor: pull 25 units/hr · hopper 600 · max 3 per rock.
- Extractor pack RESTATED on the line: frame 1 + cell 1 + warplate 1
  (spec §4) — the Armory keeps its standing supplies price (two doors,
  two prices, both standing: the Armory's is the quick door, the line's
  is the chain door — named, Hans's strike).

## Surface coverage (Surface Coverage Law — enumerated; prove or name)
- Production desk (ArmoryTab → ProductionBench): refine / components /
  build / repair / queue — glass.
- Belt mining from the helm (GroundView cutter gate + plasma hold read) — glass.
- Victor claim surfaces (RockGroundPage: plant/collect/uproot + hopper read) — glass or named.
- Locker / loadout reads (built pieces land; fit a built tool + a built gun) — glass.
- Repair desk (remnant in → whole out) — glass.
- Shipyard / Ship Guide hull read (a line-built hull stands in the roster) — named or glass.

## Status (updated Nov 22, mid-build)
- [x] survey + checkpoint (this file)
- [x] production.ts core + tests — commit 36740e3 (22/22 pins: bill invariant,
      frigate example, refine, queue lifecycle, slots, routing, dust debit,
      hull landing + race-mat debit, repair 40% + locker leave/return, ledgers)
- [x] belt leans + plasma hold + cutter gate — commit 797ac62 (thresholds
      [0.7/0.35/0.5], deep trace 1/12, MiningHold.plasma, cutter refuses
      without a fitted mining module + GO door to the tool seat; ONE standing
      pin updated deliberately: belt unload receipt now carries plasma: 0)
- [x] Victor claim extractors (ledger + doors + face) — commits c39c23d
      (belt-ledger settle/plant/collect/uproot, 15/15 pins) + cae78cc
      (RockGroundPage face); pack law = consumeCarriedExtractorPack (site law)
- [x] ProductionBench UI + i18n ×5 — commits cae78cc + a7a5cc8 (41 keys ×5,
      i18n-completeness 18/18); api doors in c39c23d (sync/refine/start/repair)
- [~] gates — TYPECHECK: **GUARD OK, 78 diagnostics exact, 0 undefined**
      (Nov 22, commit e91fe8b tree). Road there: run 1 OOM-killed by the box
      (another crew's typecheck + drive stacked — environment kill, no
      verdict); run 2 found 8 new diagnostics, all mine (production.test
      expect() message args ×3 TS2554 · toMatchObject ×2 + toBeLessThanOrEqual
      ×1 TS2339 — this repo's bun:test type surface lacks those matchers ·
      GroundView shipToolOf holder shape ×2); two further runs died in
      runtime restarts (no verdict); the holder fix took two tries — the
      GroundView prop `vehicleFits` IS a VehicleFitHolder (nullable), so the
      call passes it straight through, null-guarded (e91fe8b).
- [x] suite — **5995 pass / 21 fail, ZERO new fail names** vs
      fails-9c2866a.txt (the 21 are a strict subset of the 31 baseline;
      the 10 absent baseline names are the known flaky mail/password
      families). Both gates green on the e91fe8b tree.
- [~] glass proof (bind 127.0.0.175 · CDP 9805 · 720×1640 · dials 0.3 ·
      Classic; production-seed.mjs + production-drive.mjs):
      Run 1: bench never stood — the SEED lacked armory_hub research
      (the Armory's standing gate; product correct, rig defect).
      Run 2: coordinate tap missed the scrolled bottom-nav slot
      (probe defect); seat-probe null crashed the run (probe defect).
      Run 3: BENCH STANDS — hull ledger read on glass (frigate: 4 hull
      frame · 3 power cell · 1 sensor core · 1 drive coil · 10 warplate
      · 20 race material), component job landed (power cell ×1),
      component start + repair 40% ledger read; two probe regexes
      written from memory missed the product's real strings.
      Run 4: refine receipt PASS ("Refined 10 alloys into 5 warplate."),
      repair START refused — audited to the save file: the seeded
      mining-module job (readyAt +45s) was still working alongside the
      drive-coil, so the slots law (2) refused the repair CORRECTLY;
      the product was right, the seed's timing collided with the
      skip-build pace. Run 5 (drain-then-repair order + reload-to-
      default ground entry) in flight.

## GLASS (720×1640 · dials 0.3 · Classic · prodvet seed) — FINAL

Drive: production-seed.mjs + production-drive.mjs (site/flow-check/), 12 runs.
Dist built once from the gated tree and reused (product code unchanged since).

PROVEN ON GLASS:
- Run 5 (full mode) 11/12 — EVERY BENCH LEG PASS: bench stands in the
  Armory (behind the standing armory_hub research gate, seeded); frigate
  hull ledger reads whole (NEED 4 hull frame · 3 power cell · 1 sensor
  core · 1 drive coil · 10 warplate · 20 race material); refine receipt
  ("Refined 10 alloys into 5 warplate."); seeded jobs land on the sync
  visit (Mining module read standing in the parts row); queue drains to
  "Build slots: 0 of 2"; remnant repair ledger at exactly 40% (chaingun:
  warplate 2 / embers 4 / chipsets 1); repair STARTS ("Repair —
  Chaingun" in the queue); a component job starts after. Warplate
  arithmetic consistent to the unit across the run (45 − 2 − 2 = 41).
- Runs 7/10/12: login → ground entry → ship stands at her seeded berth
  → board (prompt + E) → takeoff → sector scan opens (parked, run 10).
- Run 4's audit is part of the proof: the one bench "refusal" seen was
  the slots law (2) correctly refusing a third job, read back from the
  post-run save file.

EVERY RED ACROSS 12 RUNS WAS A RIG DEFECT (probe regexes written from
memory, scrolled-nav coordinate taps, a seed missing armory_hub, the
adjutant Settings card covering the ground door, tab persistence after
a bench session, probe races under box load) — zero page exceptions in
every run, and no product defect found. Two standing product behaviours
the rig met and the product won: the Armory research gate and the
2-slot queue law.

NOT REACHED ON GLASS (never graded failed):
- Belt arrival → cutter gate → GO-door fit → cutting/plasma read: the
  remaining rig joint is the touch-stick climb to orbit (a pointer
  drag; keyboard R flies her straight, altitude never moves — CLIMB
  seat lines, run 12). The belt arrival road itself is the
  scan-flight crew's proven pavement (their Run 9: 13/15 incl. rock
  arrival). This wave's belt pieces are unit-pinned instead:
  space-belts.test.ts (leans, plasma trace share, unload receipt) and
  the cutter gate is a GroundView read of the standing shipToolOf
  seam (the same read the loadout surface writes).
- Claim extractor cycle on the rock face: unit-pinned in
  belt-ledger.test.ts (15/15: plant/holder/cap/settle/collect/uproot)
  + doors ride the standing withColony pattern; the face renders the
  caller's own settled rows only.
- Hull-build landing (frigate clock 4 h) and repair landing (6 min):
  both pinned in production.test.ts (roster landing + race-material
  debit; remnant returns whole to the locker, same id).

FIELD-LOGGED (one entry, 2026-11-22): the hero's walk-to-point stalls
9–13 m short of the parked ship on most bearings — outside prompt
range; suggested change filed (stop her inside prompt range).

## SURFACE COVERAGE — FINAL

- Production bench (Armory, researched branch): PROVEN on glass (run 5).
- Refine desk (same bench section): PROVEN on glass (receipt + ledger).
- Repair desk (same bench): ledger + start PROVEN on glass; landing
  unit-pinned.
- Hull desk (same bench): ledger PROVEN on glass; landing unit-pinned.
- Belt leans / plasma traces / unload receipt: unit-pinned; the glass
  belt leg NOT REACHED (above).
- Cutter gate + GO door (helm belt HUD): code + unit seams; glass NOT
  REACHED (above).
- Victor claim extractor face (rock ground page): unit-pinned; glass
  NOT REACHED (above).
- FIT (vehicle loadout tool seat + gear locker): untouched standing
  surfaces — the line delivers INTO them (locker reads proven on glass
  via the repair desk's locker read; the module job's locker landing
  is unit-pinned through grantSalvageGear's standing path).
- Trading Post shelves: no UI this wave (wave 4); outputs are shaped
  (parts = production parts; goods = locker instances; raw = stores).
