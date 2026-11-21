# MODIFIER CREW — CHECKPOINT

Branch `modifiers` from wave-line 63be621 · worktree ~/workspace/modifier-wt
Brief: Hans blessed the modifier plan Sat Nov 21 2026 (~11:14 EST); ANTI family
added ~11:18; ANTI host scoping ~11:19; catalogue brainstorm ~11:21.

## §0 SURVEY — what already exists (build on it, never parallel it)

- **Extractor modifier line — BUILT already (site-extractors.ts).** Each planted
  extractor carries ONE fitted part id (`SiteExtractor.modifier`);
  `EXTRACTOR_MODIFIERS` is the exact Nov 7 seed catalogue (Ember Sifter,
  Deep Bore Head, Long-Life Cell Rack, Dust Seal Kit); `fitExtractorModifier`
  is the fit verb (a configuration, free, standing at the machine);
  `tickExtractors` consumes pullMult / cellMult / wearMult / emberYieldMult —
  the numbers really move. Its header carries the open door this build walks
  through: *"parts are not inventory in v1; whether they become lootable
  items is Hans's later call."* This build IS that call: parts become items.
- **Hero gear "modifiers" (hero-gear.ts) — a DIFFERENT system, untouched.**
  Signature identity items forged per hero (1 armor + 1 modifier per hero).
  Not the modifier-line system; Hans's law (lines on things, never heroes)
  stands and this build adds no hero-worn anything.
- **Turret mount combat modifiers (turrets.ts)** — damage/shield/armor
  numbers on turret mounts feeding raids.ts resolution. Pre-existing,
  different host family; untouched.
- **Vehicle loadouts (vehicle-loadouts.ts)** — the EVE fit pattern in the
  game: BuggyFit / ShipFit, racks (buggy 8 / ship 16), stations, fit verbs.
  The fitting home for the two ground machines.
- **Speed law constants (single source):** `SHIP_TOP_SPEED_MS = 134.112`
  (300 mph, ground/ship-flight.ts, consumed via pilot.speed × hull factor);
  `BUGGY_TOP_SPEED_MS = 35.7632` (80 mph, ground/vehicles.ts, consumed via
  plating factor × seatSpeedMul). A speed line multiplies at these reads —
  never a second constant.
- **Target lock (ground/target-lock.ts)** — the one lock judge: pure
  `stepVehicleLock`, breaks cover / range / down / lost, consumed every
  frame by GroundView for the driven seats' guns. NO enemy system holds a
  lock on the player anywhere in v1 (Chorus turrets auto-fire, they do not
  lock) — the scrambler's consumer is this judge itself, and cross-side
  delivery is the named v1 gap, exactly the shape ew.ts shipped with
  (jam read transform live, cross-colony writer named as its gap).
- **Radar / contacts:** ground-radar.ts computes tower-fed contacts from
  the fight's real member set (Chorus bodies — not hulls). Hull contacts
  live in ground/sector-scan.ts `berthedShipContacts` — v1's record is the
  reader's OWN hulls; its header already names the future foreign-hull
  record. EW (ew.ts) is the precedent for a read transform on contacts.
  A cloak is a read transform on the hull-contact computation: a cloaked
  hull drops out for any viewer who is not its owner. The owner always
  sees his own hull.
- **Loot law (raids.ts:145-147, locked):** "Cargo-only per the locked
  rule: equipped modules [are NOT lootable]…" RaidLoot is a resource
  bundle drawn from stores; fitted = equipped = never moves; loose in
  cargo = cargo. The modifier verbs honor the same split: a fitted part
  is not in the loose list; a loose part is cargo.
- **Salvage paths:** Chorus sites pay through expedition completion in
  engine.ts (embers/chipsets/plasma/warplate grants); belt rocks pay
  through the belt work/cross verb against space-belts.ts yields
  (alloys/embers, world-shared lives). The thin modifier drops hook the
  same grant points.
- **Ships:** shipyard.ts keeps individual `JumpShip` records (the fleet);
  the command ship's fit lives in vehicle-loadouts (`vehicleFits.ship`).
  No Mass stat exists in this tree — the wormhole crew builds it in
  theirs; this build does not touch wormhole-wt.
- **Comms:** no standing reach/range number found in comms.ts.

## §1 CATALOGUE PROPOSAL (Hans grades; every number a PENCIL)

One slot per host. One line per part; a two-line piece is one part
carrying two lines (tier 3). Effects are multipliers on numbers the
game already keeps — no new systems (Muse's governing rule, ~11:21).

### Built in this wave (hooked to real numbers)
| Line | Host | Effect (pencil) | Tier | Real hook |
|---|---|---|---|---|
| Ember Sifter | extractor | ember yield ×1.25 | 1 | site-extractors tick (EXISTS) |
| Deep Bore Head | extractor | pull ×1.20, wear ×1.25 | 1 | site-extractors tick (EXISTS) |
| Long-Life Cell Rack | extractor | cell span ×1.33 | 1 | site-extractors tick (EXISTS) |
| Dust Seal Kit | extractor | wear ×0.70 | 1 | site-extractors tick (EXISTS) |
| Hot Load | gun | damage ×1.25 | 1 | hero gun shot damage |
| Hair Trigger | gun | rate of fire ×1.30 | 1 | hero gun shot interval |
| Forge Load | gun | damage ×1.40 | 2 | hero gun shot damage |
| Overdrive Governor | vehicle | top speed ×1.12 | 1 | SHIP/BUGGY top-speed reads |
| Plate Weave | vehicle | damage taken ×0.85 | 1 | vehicle-hp damage path |
| Lean Burn | vehicle | fuel/battery burn ×0.75 | 1 | vehicle-power burn |
| Deep Racks | vehicle | rack capacity +4 | 1 | vehicle-loadouts rack cap |
| March Order | squad | squad speed ×1.15 | 1 | BattleScene sim advance speed |
| Heavy Bolts | squad | squad damage ×1.20 | 1 | BattleScene sim troop fire |
| Field Dressing Line | squad | standing regen 0.008/min of full health | 2 | BattleScene sim per-unit tick |
| Knitter Rig | vehicle | self-repair 0.01/min of hull | 2 | GroundView repair trickle (buggy + ship) |
| Fine Controls | ship | handling ×1.20 | 1 | GroundView ship seat handling |
| Lightening | ship | mass ×0.80 | 2 | `shipMassMult` read exported — consumer is the wormhole Mass stat (their tree); NOT in any drop table until the consumer lands |
| Prospector Rig | ship | salvage quality shift (tier weights) | 2 | the modifier drop roller itself |
| Long Glass | gun | range ×1.20 | 1 | hero gun shot range |
| **Chaff Choir (SCRAMBLER)** | **ship** | **enemy locks on the carrier break / fail to hold** | 2 | target-lock judge: `acquireLockOn` refuses, `stepVehicleLock` breaks "scrambled" |
| **Quiet Hull (CLOAK)** | **ship** | **carrier absent from enemy hull contacts** | 2 | sector-scan `berthedShipContacts` read transform (owner always sees his own) |

ANTI host scoping (Hans ~11:19, his pencil): cloak/anti-radar = SHIP
ONLY — built ship-only. Scrambler = ship primary — built ship-only.
PROPOSAL (not built): if Hans wants a second scrambler host, the
buggy is the only other driven seat whose guns live under the same
lock judge — squads are ordered, not driven, and troops carry no
lock to negate. Flagged here, not built.

### Named UNHOOKED (survey found no real number — nothing invented)
- **Air** (ship air minutes) — `ShipState.airMinutes` is a flown-time
  accumulator feeding pilot XP (pilot-skills.ts), NOT a breathable-air
  budget. No air number exists to bend. UNHOOKED.
- **Signal** (comms reach) — no reach/range number exists in comms.ts,
  and Hans's comms law is reach-everywhere. UNHOOKED.
- **Turret Tracking** — ship mount modifiers are hull-fixed by Hans's
  2026-10-04 doctrine ("part of the hull, not inventory"); ground
  turrets are per-fight kit with no persistent fitted record. Balance
  flagged: faster tracking makes emplaced guns strictly stronger
  against movers. UNHOOKED (doctrine + no record).
- **Sipper, personal-gun form** (supplies per round) — fire control
  eats an integer 1 supply/round; a fractional bend has no honest
  integer hook. Vehicle form built as Lean Burn. UNHOOKED (gun form).
- **Accuracy / grip** — the personal gun's hit IS the crosshair (no
  spread number exists on that path). `accuracyMult` stays in the
  effect vocabulary for a future honest hook; no def ships it.
  Steady Grip was REMOVED from the catalogue for exactly this reason.
- **Squad lines in server-resolved battles** — battle-engine
  forcePower prices whole forces per side; there is no per-squad
  number to bend. The BattleScene sim (the driven fight) is the
  squad consumer, same v1 shape as the escort bends.

### Drop-rate pencils (as built)
- Chorus-site salvage (expedition completion): 6% a part drops.
- Belt rock worked out (crossing to spent): 3%, once per rock.
- Tier roll: 80% tier 1 / 18% tier 2 / 2% two-line piece.
  Reasoning: a player should be glad, not flooded — at expedition
  cadence that's a part every ~2 days of steady play, strong lines
  monthly, two-line pieces rare enough to brag about.
- Prospector fitted: quality shifts to 56% / 36% / 8% — quantity
  never moves.
- Pocket tier: HOOK ONLY — `POCKET_MODIFIER_TABLE` (25% chance,
  weights 40% / 45% / 15%, pool null) exported from modifiers.ts in
  the same table shape; the wormhole build plugs its numbers in.
  No pocket content built here.

## §2 BUILD LOG

Commits on `modifiers` (from 63be621):
- fa67a1f — checkpoint §0 survey + §1 catalogue proposal.
- 15cbbda — game/modifiers.ts core: catalogue (single source),
  ModifierPart ledger on GameState, fit/unfit/swap verbs, card reads,
  drop tables + roller, ANTI reads; target-lock judge gains the
  scrambled verdict + acquireLockOn; sector-scan cloak transform.
- b2bbad5 — unit pins (game/modifiers.test.ts).
- cdcfd40 — API verbs (modifierFitFn / modifierUnfitFn, extractor
  door re-point) + drop hooks at expedition completion (engine.ts)
  and belt-rock spend (api.ts beltLivesSyncFn).
- 232ca63 — ModifierBench UI (Loadout tab) + extractor bench
  salvage gate + GroundView composition (gun damage/range/rate,
  vehicle armor/speed/burn/regen, ship handling).
- 12afce1 — squad lines priced in the BattleScene sim (damage dealt
  ×, advance speed ×, standing regen tick) via squadModifierTable,
  passed at every BattleScene mount beside the escort view.
- 3e036a1 — catalogue single-source flip: site-extractors DERIVES
  EXTRACTOR_MODIFIERS from MODIFIER_CATALOGUE and hosts
  fitExtractorFromHold (kills the import cycle, numbers live once);
  Deep Racks bends the real rack capacity (loadRack room, crates
  haul, rack panel read all go through rackCapacityForHolder).
- b6f8235 — Deep Racks capacity pin (rack room 8 → 12 fitted).
- fc0fa39 — i18n: modbench.* (13 keys) + site.extractor.modFromSalvage
  in all five catalogues (en/es/fa/pt-BR/ru), real translations.

## §3 PROOF — finisher crew, Sat Nov 21 2026 (~13:20–14:05 EST)

The original crew was killed by the ~13:18 daemon restart with §3
empty. This section was gathered by the finisher crew on branch tip
7d93b4f + one finisher fix (below). Rig: bind 127.0.0.161, CDP 9791,
serve 4761, own profiles; heavy steps staggered against the merge /
keyboard / ship-loadout crews sharing the box.

### Gates

- **Typecheck — first run FAILED, fixed, re-run GREEN.** First run
  on the untouched tip: 79 diagnostics, GUARD FAILED — one NEW
  TS18047 over baseline. Located with the guard's own
  `collectDiagnostics`: `src/game/modifiers.test.ts:158:31` —
  `'part' is possibly 'null'` in the Deep Racks pin (the
  `grantModifierPart(...)` result used unguarded; the sibling test
  at :146 already carried the `!`). Fix (d98c0d0): the same non-null
  assertion, one character, test file only. Re-run:
  **TYPECHECK-GUARD: OK — 78 diagnostics = baseline, 0 undefined
  identifiers.**
- **Suite — GREEN.** `bun test`: **5,781 pass / 21 fail / 3 skip,
  5,805 tests.** Name-diff vs ~/workspace/tools/logs/fails-9c2866a.txt
  (prefixes + timing suffixes normalized): **ZERO new fail names** —
  all 21 failing names sit inside the 31-name baseline (4 baseline
  names do not fail on this branch).
- **Modifier pins — 27 pass / 0 fail** (src/game/modifiers.test.ts;
  §2 said 26 — the Deep Racks capacity pin b6f8235 is the 27th).
  The ANTI pins prove on the real judges: a lock CANNOT be acquired
  on a scrambled carrier; a standing lock breaks "scrambled" the
  moment it steps; the same lock holds on an unscrambled control;
  the cloak drops the carrier from a foreign contact read while the
  owner still sees her.

### Proof drive — flow-check/modifier-drive.mjs (720×1640, DPR 2.6, dials 0.3)

Seed, said out loud: after a real sign-up + founding, the save was
seeded in place with THREE loose parts in the grantModifierPart
ledger shape — Deep Racks, Overdrive Governor, Chaff Choir
(modpart-1/2/3, seq 4). Nothing else seeded. Every fit below went
through the real bench UI and the real API verbs, verified on the
save after each step. **0 JS exceptions across the whole run.**

| Leg | Verdict | Evidence |
|---|---|---|
| 0.1 road in (sign up → found → in game) | PASS | account ModifierCrew441618, serverBuild=d98c0d0 |
| 0.5 settle (battle left ×2 around a reload, walkthrough, adjutant appointed) | PASS | |
| S seed (3 loose parts land; session survives) | PASS | save re-read |
| M1 bench stands on the Loadout page; cargo lists all 3 parts; every host row bare | PASS | shots-modifier/01-bench-cargo.png |
| M2 baseline number: buggy rack reads "0 / 8 items aboard" at the desk | PASS | 02-rack-baseline.png |
| M3 fit Deep Racks at the bench → rack reads "0 / 12 items aboard" on glass; save fittedTo vehicle/buggy | PASS | 03-deep-racks-fitted.png — the number moved 8 → 12 |
| M4 swap: unfit Deep Racks (part back in cargo), fit Overdrive Governor → row carries the new line; rack back to "0 / 8"; save agrees | PASS | 04-swapped-overdrive.png |
| M5 fit Chaff Choir on the command hull → row reads Chaff Choir + its SCRAMBLER line; save fittedTo ship/command | PASS | 05-chaff-choir-fitted.png |
| M5b a lock attempted on the scrambled carrier, on glass | **NOT REACHED** | No enemy system holds a lock on the player anywhere in v1 (§0: Chorus turrets auto-fire, they do not lock), so there is no glass path to attempt the lock — nothing to drive honestly. The judge is proven by the unit pins above (acquire refused, standing lock breaks "scrambled", control holds). Cross-side lock delivery remains the named v1 gap from §0. |
| M6 unfit the buggy → Overdrive Governor loose in cargo again, glass + save | PASS | 06-unfitted.png |
| M7 reload → fitted state persisted | PASS — via follow-up probe (see below) | The in-drive attempt FAILED on the probe's own re-stand: after Page.reload the session did not re-stand inside the leg's 90 s window while three sibling crews hammered the box (a Bun.serve 10 s request timeout was observed in the same window). The property itself is proven twice over: (1) the save file on disk still carries modpart-3 fittedTo ship/command after the whole run; (2) flow-check/modifier-persist-probe.mjs — a FRESH profile + real log-in form + reload — read the fit back on the bench on glass (P3 PASS, shots-modifier-persist/02-persisted-after-reload.png). Probe defect (session timing under load), not a product defect. |

Drive tally: **9/10 reached legs PASS, 1 NOT REACHED (M5b, by
design), M7 closed by the persistence probe. 0 JS exceptions in
both drives.**

### Persistence probe — flow-check/modifier-persist-probe.mjs

Fresh browser profile, the fitted account logged in through the
real form, bench read on glass, then an in-session reload.
P1 log-in PASS (run 1 tapped the auth card's TAB — tab and submit
share the exact label "Log In"; the probe now picks the in-form
submit; field-logged). P2 (bench read straight after log-in) was
blocked in individual runs by session furniture the probe had to
learn to clear — the every-login prologue (skip races) and the
adjutant appointment card standing over the nav — probe-path
obstructions, cleared in the P3 path. **P3 PASS: after reload the
shell re-stood and the hull still carries Chaff Choir on the
bench.** 0 JS exceptions.

### Named gaps (everything §1 promised that this proof could not show)

- **M5b / cross-side ANTI delivery** — as §0 named: the scrambler
  and cloak are proven on their real judges and at the bench, but
  no enemy lock-holder or foreign hull record exists in v1 to
  carry the effect to another player's glass. NOT REACHED, above.
- **Glass proof is Deep Racks only.** The fit → number-moves →
  swap → unfit → persist chain is proven end-to-end on ONE line
  (capacity, the cleanest glass read). The other hooked lines
  (gun damage/rate/range, vehicle speed/burn/armor/regen, ship
  handling, squad lines in the BattleScene sim, extractor lines)
  are proven at their unit pins and code paths, NOT individually
  driven on glass in this pass.
- **Drops were not driven.** The expedition-completion and
  belt-rock drop hooks (6% / 3% pencils) are code + pins; no drive
  leg rolled a live drop (they are chance rolls — a drive cannot
  honestly force one without seeding the outcome, which would
  prove nothing).
- **Pocket table** remains the exported hook exactly as §1 left
  it — no pocket content built or proven here.
- **Extractor bench** (fit standing at the machine, from the hold)
  was not driven on glass in this pass; its tick consumption
  pre-dates this build and its door is pinned in modifiers.test.ts.

### Finisher commits

- d98c0d0 — the TS18047 non-null fix (test file, one character).
- (this commit) — §3 + the two drive scripts.

