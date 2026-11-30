# TURRET SALE — CHECKPOINT (resume note)

Task: put turret packs ON SALE applying the ember bridge Hans struck Nov 25 2026 ~19:02 EST.
Worktree: ~/workspace/turret-sale-wt · Branch: `turret-sale` · Base: 94dca8d (wave3-merge-wt HEAD).
Setup done: node_modules symlinked to wave3-merge-wt hub; routeTree.gen.ts is tracked here.
**MEMORY GATE: box at ~450–570 MB available — NO typecheck / vite / test runs until >1.5 GB free. Code edits + commits only.**

## State — COMPLETE (code + tests committed; verification memory-gated, see bottom)
- 22946f5 checkpoint · dc65d13 code (store-offers.ts + 5 locale files) · c0c6d40 tests (store-offers.test.ts only).
- Featured test file untouched, per the decision below. Field-log entry added 2026-11-25 ~19:15 EST
  (featured-rotation re-entry follow-up).
- DEVIATION from the plan below, deliberate: bridge inputs are LITERALS in store-offers.ts pinned by test
  against ARMORY_CONFIG.plasmaRefineEmbers and FORGE_CONFIG's drop table — NOT live imports. Reason: forge.ts
  reaches war/battle-engine → engine.ts → store-offers, so a live import risks a module-init cycle; the
  literal-and-pin shape is this codebase's own standing pattern (RESOURCE tables vs CRAFT). Pins live in the
  new bridge test in store-offers.test.ts.
- All 14 new prices cross-verified by hand: Decimal simulation AND IEEE754 float simulation of the exact JS
  expression agree on every pack (see ledger below).

## Where things live (all in site/src/game/store-offers.ts unless noted)
- `TURRET_PACKS_ON_SALE = false` (~line 917) + `TURRET_PACKS_HELD_NOTE` — flip flag to true.
- `TURRET_PACK_VOTIVE_RATES` (~933): currently warplate/plasma = RESOURCE_UNIT_VOTIVES.alloys (60 V shelf).
  NOTE: rulings call the defect "15 V" — that was the pre-store-pass alloy rate; the store pass re-pegged
  alloys 15→60 and the derivation silently rode it (plasma-lance 600→2400, trebuchet 460→1360). Same defect, new number.
- `turretPackStorePriceVotives(cost)` = round5(supplies×2 + wp×rate + pl×rate), floor 5. KEEP the formula (§14: formula assert stays; the RATE becomes the ruled constant).
- Pack costs come from turret-packs.ts → war/beachheads.ts TURRETS.build (array wins over EXTRA_COSTS). 14 kinds incl. beam-turret (30 sup / 25 wp / 20 pl).
- `FIELD_KIT_ON_SALE = false` is its OWN constant — flipping turrets does NOT unhold the kit. KEEP KIT HELD:
  Hans Nov 25 ~19:03 EST ruled Field Surgeon Kits stay held until designed. BUT its held NOTE ("returns when
  the packs do") becomes false → update note text + comment. Kit price auto-derives (75% of parts): separate
  becomes 112,315 V, price 84,235 V, earn floor 74,909 V — assert still passes (price < separate, ≥ half, ≥ earn implied).
- FEATURED_ELIGIBLE currently = medpack + 3 war bundles only. DECISION: do NOT re-enter turret packs into the
  featured rotation in this pass. Why: featured tests' richState = 100,000 V and several turret earns exceed it
  (plasma-lance earn 231,566) — rotation re-entry reshuffles fleet-wide weekly state and needs a verified test
  pass that the memory gate forbids. Field-log it as a named follow-up instead. Featured test file stays untouched.
- Storefront UI (components/StorefrontOverlay.tsx) keys off TURRET_PACKS_ON_SALE (held note + saleHeld on cards,
  lines ~2150/2165) — flips automatically. Card price and buy button both read item.priceVotives (single source —
  store-truth OK). Turret packs have NO Xsolla rows (Votive-only) — nothing to enable there.
- assertStoreOffersFair pins each shelf price to the derivation — derivation-driven prices pass by construction.

## THE BRIDGE (as struck: plasma = 25 embers refined; warplate off deep-drop rates 6/18/35%)
Inputs, all from code/sim record:
- Plasma: ARMORY_CONFIG.plasmaRefineEmbers = 25 (armory.ts:77). Import ARMORY_CONFIG — armory imports only
  types/i18n, no cycle. FORGE_CONFIG (forge.ts) likewise importable (no path back to store-offers).
- Drop table (FORGE_CONFIG): chance [0, .06, .18, .35], qty [[0,0],[1,1],[1,2],[2,3]] → expected plates/run
  by deep tier: T1 0.06 · T2 0.27 · T3 0.875. Mean = 0.401667.
- Ember yield per deep run (zones.ts nominal × 1.5 two-scientist factor, per supply-burn-sim §3/§8):
  T1 Shattered Academies 50→75 · T2 Quantum Facility 60→90 · T3 Dark-Matter Observatory 90→135. Mean = 100.
- WARPLATE_EMBERS = 100 / 0.401667 ≈ 248.96 embers per plate.
- JUDGMENT CALL 1 — ember→supplies exchange = 15 supplies/ember: deep-run net supplies ÷ embers from the sim
  ledgers (T1: (1,110 entry + 28 burns − 11 scrap) / 75 ≈ 15.0; T3: ~1,899 / 135 ≈ 14.1). Rounded to 15.
- JUDGMENT CALL 2 — warplate tier blend = equal weight over the three deep tiers (the ruling names all three
  rates; a single shelf price needs one expectation). Both calls are Hans-re-strikeable with one number each;
  they are written into the code comment at the rates so the audit trail lives with the constant.
- EARN rates (V): plasma = 25 × 15 × 2 = 750 · warplate = 248.96 × 15 × 2 ≈ 7,468.9. (×2 = supplies rate, numeraire.)
- SHELF rates = earn × STORE_PEG (1.5): plasma 1,125 V · warplate ≈ 11,203.3 V. Supplies stay 2 V.
- Implementation shape: TURRET_PACK_EARN_RATES + TURRET_PACK_VOTIVE_RATES derived from constants
  EMBER_SUPPLIES_VALUE=15, DEEP_RUN_EMBERS_BY_TIER=[75,90,135], expected-plates computed live from FORGE_CONFIG.
  Add turretPackEarnVotives(cost) export (featured/tests future use).

## PRICE LEDGER (Votives; old = current derivation at 60 V alloy rate; new = bridge; round5)
| pack | cost (sup/wp/pl) | old | earn | new |
|---|---|---|---|---|
| chaingun | 40/0/0 | 80 | 80 | 80 |
| longeye-post | 25/0/0 | 50 | 50 | 50 |
| flak-turret | 45/0/0 | 90 | 90 | 90 |
| aegis-interceptor | 40/0/0 | 80 | 80 | 80 |
| radar-tower | 35/0/0 | 70 | 70 | 70 |
| supply-turret | 50/10/0 | 700 | 74,789 | 112,135 |
| thunder-turret | 60/10/0 | 720 | 74,809 | 112,155 |
| rocket-turret | 70/10/0 | 740 | 74,829 | 112,175 |
| emp-turret | 20/0/25 | 1,540 | 18,790 | 28,165 |
| targeting-array | 30/15/0 | 960 | 112,093 | 168,110 |
| graviton-turret | 20/10/30 | 2,440 | 97,229 | 145,825 |
| trebuchet | 80/20/0 | 1,360 | 149,538 | 224,225 |
| beam-turret | 30/25/20 | 2,760 | 201,782 | 302,645 |
| plasma-lance | 0/30/10 | 2,400 | 231,566 | 347,350 |
(Computed with Decimal precision; JS float + Math.round in turretPackStorePriceVotives lands on the same round5 values — cross-checked by hand on plasma-lance/trebuchet/beam/supply.)

## TEST PINS TO MOVE (store-offers.test.ts only; featured file untouched)
- Line ~388-397 comment + pins: plasma-lance 2400 → 347350; trebuchet 1360 → 224225; chaingun 80 stays.
- Line ~406-418: "purchase refused while held" test → rewrite as purchase SUCCEEDS: ON_SALE true, spend = price,
  pack lands in state.turretPacks.packs, idempotent retry. (richState default = 100,000 V — chaingun at 80 V is the safe buy.)
- Line ~420-426: unknown pack + empty wallet still refused (broke state 10 V < 80 V chaingun) — keep, adjust comment.
- Line ~449-452: field kit separate 880 → 112315; price < separate and ≥ half still asserted; held refusal stays.
- Line ~551-556 ("holds are on"): TURRET_PACKS_ON_SALE → true; extraction + field kit still false; rotation
  exclusion list drops "turretpack" (rotation carries no held kind: extraction/expedite/fieldkit).
- Header rule list (lines ~325-355): update rules 8/11/14 wording to the Nov 25 strike.
- ADD pins: TURRET_PACK_EARN_RATES.plasma = 750; warplate ≈ 7,468.9 (toBeCloseTo); shelf = earn × 1.5;
  WARPLATE_EMBERS ≈ 248.96; plasma shelf rate 1,125; beam-turret price 302,645; purchase of a war-material
  pack (supply-turret) with richState(200000) spends exactly 112,135.

## FIELD LOG (append to ~/workspace/field-log.md)
- Featured-rotation re-entry for turret packs deferred (needs verified test pass; rotation is fleet-wide weekly
  state). Suggested change: re-enter the 9 war-material kinds into FEATURED_ELIGIBLE with earn from
  turretPackEarnVotives in a memory-clear window; supplies-only kinds stay out (featured = earn = shelf for them).

## VERIFICATION RUN — 2026-11-25 ~20:40 EST (verification crew)
- Setup confirmed: node_modules = hub symlink (wave3-merge-wt); routeTree.gen.ts was NOT present in this
  worktree (checkpoint said tracked — it is gitignored) → copied in from wave3-merge-wt, untracked, clean.
- NOTE: suite-out.txt / typecheck-out.txt in this worktree are TRACKED files inherited from base 94dca8d —
  their contents are a timer2-wt run, NOT turret-sale evidence. Ignore them.
- TESTS — ALL GREEN (bun test, one file at a time, memory checked before each):
  - store-offers.test.ts: 37 pass / 0 fail (678 expect calls)
  - store-featured-special.test.ts: 12 pass / 0 fail (81 expect calls)
  - store-expansion.test.ts: 11 pass / 0 fail (118 expect calls)
  - Total: 60 pass / 0 fail. No fixes needed; no test defects found.
- TYPECHECK GUARD — STILL OWED. Memory recovered to ~1.31–1.34 GB for the test runs, then drifted down
  through them (1,335 → 1,249 → 1,220 → 1,211 → 1,176 MB) and oscillated 1,213 → 1,134 MB on re-check —
  under the ~1.2 GB crew floor. The guard's tsc peaks ~1.8 GB RSS; running it here risks an OOM box reboot.
  STOPPED per the memory gate. Remaining single step when available memory holds >~1.5 GB:
  `cd site && bun run typecheck` → expect EXACTLY 78 diagnostics, zero new, "TYPECHECK-GUARD: OK".

## TYPECHECK GUARD — 2026-11-25 ~23:43 EST (typecheck crew, retry) — PASSED ✅
- Memory recovered after a daemon restart ~23:40 EST; pre-flight `free -m` read 1,633 MB available
  (above the ~1.5 GB line). Guard run immediately, nothing else alongside.
- `cd site && bun run typecheck` → typescript 5.9.3 · 77.3s · **78 diagnostics** — exactly the
  baseline, **zero new**, undefined identifiers 0.
- **TYPECHECK-GUARD: OK**
- VERDICT: **GO FOR POUR.** All verification now complete: store suites 60/60 green (see ~20:40 EST
  run above) + typecheck guard OK. Merge + pour are the parent's steps; nothing else owed on this branch.

## TYPECHECK ATTEMPT — 2026-11-25 ~21:50 EST (typecheck crew) — NOT RUN, memory gate
- Box had rebooted ~21:46 EST; first `free -m` read 1,519 MB available — right at the ~1.5 GB line.
- Rechecks over ~3 minutes, all falling: 1,519 → 1,436 → 1,354 → 973 MB available; swap use climbed
  10 → 27 → 105 → 145 MB in the same window. The recovery did NOT hold.
- STOPPED per the memory gate: the guard's tsc peaks ~1.8 GB RSS; starting it at <1 GB available and
  falling risks an OOM box reboot. Guard NOT run; no code verdict either way.
- STILL OWED (unchanged): `cd site && bun run typecheck` → expect EXACTLY 78 diagnostics, zero new,
  "TYPECHECK-GUARD: OK" — run only when available memory holds >~1.5 GB across rechecks, not a spike.

## REMAINING AFTER EDITS
- NO pour (parent pours). Verification still owed when memory clears (>1.5 GB free): typecheck guard
  (baseline exactly 78, zero new), store-offers.test.ts, store-featured-special.test.ts, store-expansion.test.ts.
  Watch-items for that run: (1) the featured "no two consecutive weeks alike" property is seed-dependent across
  cycle boundaries — untouched by this pass (eligible list unchanged), noted only for context; (2) i18n
  completeness over the reworded fieldKit.heldNote (same key, 5 locales — key count unchanged, should pass);
  (3) es/fa/pt/ru field-kit note texts are crew translations — flag for a native review when convenient.
