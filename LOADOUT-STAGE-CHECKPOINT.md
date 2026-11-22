# LOADOUT STAGE — checkpoint (branch `loadout-stage` off wave-line df4a480)

Hans's orders (Nov 22 ~12:10 EST): the EVE fitting stage — spin the ship,
watch modules/weapons seat on her — and SHIELDS on everything ("we have
not discussed Shields at all"). Dev bind 127.0.0.180 / CDP 9810.

## HULL ART INVENTORY (surveyed Nov 22, on disk in site/public/art)

### The stage's cutouts — art/vehicles/ (transparent RGBA masters)
| role | side | front | frontside | backside | back |
|---|---|---|---|---|---|
| scout | ✓ generic | ✓ generic | ✓ generic | ✓ generic | ✓ generic |
| herald | ✓ generic | — | — | — | — |
| frigate | ✓ generic | — | — | — | — |
| vanguard | ✓ generic | — | — | — | — |
| bulwark | ✓ generic | — | — | — | — |
| fatcat | ✓ generic | — | — | — | — |
| tender | — NO ART AT ALL | | | | |

### Card art — art/ships/ (opaque portraits, shipArtUrl's source)
- annunaki / ashtar / watchers: all 6 standing roles ✓ (one view each)
- draconians: NO race cards — shipArtUrl falls back to the generic
  `*-v3.webp` set (all 6 roles ✓ generic)
- grays / nephilim / unbound: NO race cards, shipArtUrl returns null
  (the stage falls back to vehicles/ side cutouts, then generic v3)
- tender: null for EVERY race (ships wave-1 debt, stands)

### ART DEBT (named, never faked on the stage)
1. Tender: no art of any kind, any race (7th hull, wave-1 debt).
2. Grays + Nephilim full hull lines (wave-1 debt) + Unbound race cards.
3. ANGLES: only the scout owns front/frontside/backside/back views,
   and hers are the GENERIC skin, not per-race. Every other role turns
   on side + mirrored-side only. Per-race angle sets are owed for all
   7 roles × 6 races before a full 360° painted turntable exists.
4. The stage turns what exists: scout = 5 real angles (mirrored flank
   completes the circle, the buggy's standing trick); other roles =
   side/mirror; tender = card art where a race card exists, else a
   named no-art panel ("her portrait is owed").

## PART 1 — THE TURNTABLE STAGE (design)
- `game/ship-stage.ts` (pure): bearing math — bearing → the two
  neighbour angle arts + blend + mirror flags (the buggy's
  buggyViewBlend pattern), stage art resolution per race×role, mount
  anchor table per angle (gun / tool / shield / armor tint).
- `components/windows/ShipStage.tsx`: the stage at the head of
  ShipLoadoutBody. Drag to spin (pointer events); inertia + ease-out
  settle on release (rAF damping — smooth/eased law). Crossfade
  between neighbour angles. FITTED PIECES RIDE THE HULL: the fitted
  gun's own catalogue art (art/loadout/weapons/<kind>.webp) at the
  gun mount, the tool module's chip at the tool seat, the shield
  generator chip + bubble ring when a generator stands fitted, armor
  kind read as a hull tint band (plate none / ablative ember /
  reactive amber). All read off the SAME fit record the judges read.
- SEAT ANIMATION: the stage diffs the fit record across renders; a
  piece that newly stands drops onto its mount with an ease and a
  receipt line under the stage names it ("Chaingun seated — fore
  mount"); a piece removed lifts off. Unfit = gone from the silhouette.
- The standing ledger below the stage is untouched (one fact per line).

## PART 2 — SHIELDS (design — every number a labelled PENCIL)
Shield was only ever a pencil ("shield = equipment", spec §3) plus
pools in code (armor soak pools; the Aegis/war shield pools at battle
scale; the seated hero's hull-as-shield in the ground exchange). This
build makes the penciled truth real, in the standing seams:

- `game/shields.ts`: the generator catalogue + the judge arithmetic.
  - THREE generators, sized by the catalogue's class grammar:
    Veil (LIGHT) · Aegis Generator (MEDIUM) · Bastion (HEAVY).
    A generator is a locker INSTANCE (SalvageItem kind "shield",
    ref = generator id, tier 1..3) — fitted from the gear locker
    like a tool module, NOT a pack.
  - POOL: tier × poolPerTier (Veil 100 / Aegis 150 / Bastion 250 per
    tier — the 150 line is armor's standing soak scale; Veil/Bastion
    steps are PENCILS). A REMNANT generator raises HALF pool
    (standing remnant law: "remnants at half pool").
  - THE SEAT: a new fit seat on VehicleFitCore (both machines):
    `shieldInstance`. Ship class gate mirrors GUN_CLASSES_BY_HULL
    (PENCIL table SHIELD_CLASSES_BY_HULL); the buggy carries LIGHT
    only (PENCIL — she is a light machine).
  - SOAK ORDER: shield eats FIRST, before the armor soak pool and
    the hull, in buggyTakeHit / shipTakeHit / ground-fight
    strikeVehicle / the seated hero's rifle exchange.
  - KIND TAX (PENCIL — what taxes a shield hardest, read off the
    catalogue's own implications): pulse ×1.5 (the EMP's word —
    her effect already drains), beam ×1.25, energy ×1.25, kinetic
    ×1.0 (the standard), sonic ×1.0, explosive ×0.75 (shields shrug
    bursts best), unspoken (Shear) — only HALF her damage can be
    eaten at all (she tears structure; mass is her counter, not a
    bubble). Tax = pool points spent per damage point.
  - RECHARGE (PENCILS): out of combat (no hit for 10 s) the pool
    refills at max/60 per second (a full pool in a minute). A pool
    driven to ZERO is COLLAPSED: it soaks nothing until it has
    recharged back past 25% of max.
  - MASS (PENCIL): a fitted generator adds mass on the ship's one
    mass source (ship-mass.ts): 4 per generator tier.
- Judges wired: applyBuggyFit/applyShipFit stamp shieldMaxPts +
  shieldRemnant + fit key onto the live states; the live pool is
  session truth (the armor pool's standing seam — a refit or a
  piece change restores it whole; it does not ride the parked
  record). Regen ticks inside stepBuggy/stepShip.
- Ground fight: FightVehicle gains shieldPoolUnits; strikeVehicle
  and the seated exchange eat shield first; the spend rides the
  vehicle-hit verdict home (shieldAbsorbedUnits) exactly as the
  armor pool's does; GroundView stamps + applies.
- THE ONE READ: ship-loadout-read gains shield fields; the loadout
  ledger line is "Shield — have {live} of {max}" wherever a live
  read exists and "Shield — {max} pts (name)" as capacity at the
  desk; the fit window's Shield section speaks the same words. An
  unfitted machine shows NO shield line (no fake shield).
- PRODUCTION: SHIELD_RECIPES on the wave-3 line (components + raw,
  PENCIL bills), job kind "shield", landing = a locker instance;
  remnant repair prices off the recipe (buildBillForItem/repair
  minutes gain the shield case).
- SALVAGE: kind "shield" end to end — saneSalvageItem, item name
  ("Veil generator — Tier 2"), state line ("REMNANT — half pool"),
  the scuttle snapshot carries a fitted generator into the wreck
  manifest under the standing 40/40/20 fates (api.ts gathers it).

## PENCILS FOR HANS'S STRIKE (collected as built — see final report)
Pool per tier by class · kind tax table · Shear half-bypass ·
recharge delay 10 s · recharge rate max/60·s · collapse restart 25% ·
class gates (buggy LIGHT only) · generator mass 4/tier · recipes.

## STATUS
- [x] Worktree + branch, node_modules symlink, routeTree copied.
- [x] Survey: fit system, judges, salvage, production, art.
- [x] shields.ts + tests — 19 pins green (shields.test.ts).
- [x] Fit seat (vehicle-loadouts) + applyFit stamps.
- [x] Judges (vehicles / ship-flight / ground-fight / GroundView).
- [x] Salvage + production + api scuttle.
- [x] Reads + fit window Shield section + bench shield cards.
- [x] The stage (ship-stage.ts + ShipStage.tsx in ShipLoadoutBody).
- [x] Persistence: the pool rides the parked record (hull01's
  pattern — pool + max + collapse + fit key), so the loadout
  ledger's "have X of Y" is the pool as she was left, and a reload
  never heals a spent shield under an unchanged fit.
- [x] i18n ×5 (26 keys: vehicle.tab.shield, shield seat, shiploadout
  shield/mass, prod shields, shipstage.*).
- [x] Typecheck: **GUARD OK — 78 diagnostics, same multiset as baseline** (an earlier mid-build run showed +3; resolved by the later commits).
- [x] Suite: **6018 pass / 21 fail — ZERO new fail names** vs fails-9c2866a.txt (my 21 ⊂ the 31 baseline names; the 10 absent are the known flaky mail/password families). Targeted suites also green: shields (19 pins), production, salvage, vehicle-loadouts, turret-vs-vehicle, vehicle-hp, ship-mass, loadout, ship-loadout-read, vehicle-persistence, armor, crates, i18n-completeness.
- [x] Glass drive (flow-check/loadout-stage-drive.mjs; bind 127.0.0.180, CDP 9810, 720×1640, dials 0.3, Classic). **Run 5: 10/11 legs** — D2 (crew+rack), D3 (shield fit: ledger "Shield — have 200 of 200 — Veil Generator", bubble + generator chip on the stage, mass 48 = 40 + 8), D3b (gun seats on the warm window: piece on her fore mount, receipt "Double Chaingun Turret seated — fore mount", mass 56), D4 (reload: shield reads back off the record), D5 (unfit: line + bubble gone, save-verified). D6 (driven fight) NOT REACHED — no live Chorus fight stands on the seeded home-ground road; the soak order is unit-pinned across all four judges.
  - **The spin (D1): PROVEN by the instrumented probe** (flow-check/loadout-stage-probe.mjs, P1 PASS): one stage, no remount (marker alive), CDP drag swung her from bearing 35° "Fore quarter" [front@0.22, frontside@0.78] through [backside@0.10, back@0.90] to a settled "Stern-on" [backside@0.12, back@0.88]; the reverse drag turned her back. The D1 leg's own layer-0 signature with fixed sleeps failed five runs under box load (rendering lag — run 3's page wedged outright) and is graded a PROBE defect; the leg now carries the probe's polled all-layers read.
- [x] FINAL GATES on the final tree (a478a19 + fixture/type fixes): **typecheck GUARD OK — 78 diagnostics exact** (cold 311 s run; an earlier "OK" was a stale-cache artifact and is not the claim — this one is). **Suite: 6013 pass / 27 fail, ZERO new fail names** vs fails-9c2866a.txt (all 27 are baseline names; the baseline count itself flickers 21–27 run to run with the known flaky mail/password families). i18n completeness passes inside the suite.
  - Late fixes the gates caught: crates.test.ts preset fixture gained shieldInstance (the core grew a field); shields.test.ts type-level fixes (hull captures, matcher spellings) — no behavior changed.
  - **Run 1–2 CONVICTION (a real bug of this build, found by glass, fixed):** the shield fit showed success in the window and never persisted — `vehicleFitChangeSchema` in game/api.ts (the zod discriminated union the server validates fit changes against) had NO `fit-shield` variant, so the POST was rejected at the door while the client dry-run (no schema) showed the fitted line. Fixed (schema variant added + exported + parse pin in shields.test.ts, 20/20). In-process proof against the drive's own save: fit-gun and fit-shield both land clean — the verbs were always right; the wire was not.
  - Run 1 also produced a field-log entry: rack tiles reflow as loads land and a tap can toggle a loaded pack back off (save-verified); suggested change filed for Hans's grade.
  - D1's drag did not turn her in runs 1–2 by CDP mouse (rect-sized drag in run 2 as well); run 3 isolates it (frame-position read + in-page PointerEvent fallback) — verdict lands with run 3.
- [ ] Glass proof (720×1640, dials 0.3, Classic, bind .180/CDP 9810).

## NOTES FOR THE RECORD
- Turret fire into vehicles names no damage word on the direct-shot
  path (the standing convention — armor pools price the same way),
  so it taxes the shield at the kinetic standard; flak names
  "explosive" and pays the 0.75 tax. The tax table prices wherever
  a word is spoken.
- The stage's seat animation keys off fit-record diffs rendered in
  the loadout window: fit from the window below the stage and the
  piece seats above with its receipt line, one motion.
