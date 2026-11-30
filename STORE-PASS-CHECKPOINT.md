# STORE PASS — CHECKPOINT

Built Nov 22 2026, ~23:04–23:30 EST, on Hans's direct order: "make those changes right now in the store and roll it out."
Build sheet: `~/workspace/economy-rulings-2026-11-22.md` · Evidence: `~/workspace/pricing-audit-2026-11-22.md`
Branch: `store-pass` · Base: 98a0bc8 · **Built and gated. NOT poured — the coordinator verifies and pours.**

Setup note: branch `store-pass` + worktree `store-pass-wt` already existed from Nov 14 2026 at c9954c8 (an ancestor of 98a0bc8, fully merged) — fast-forwarded to 98a0bc8, nothing lost. wave3-merge-wt untouched. (Field-logged.)

## Commits (98a0bc8..HEAD)

- `0b3758d` — step 1+2: the peg + the floor (unit table, derivations, medpacks, Supply Surge removal)
- `d65a224` — steps 2–4: holds (turret packs, extraction, expedite price) + featured at earn
- `bc5785f` — step 5+6: packs topped to full value, Exploration copy fix, Long-Haul held, Quartermaster's Reserve, VOTIVE_PACKS guard
- `b88643f` — Xsolla rows: Long-Haul disabled, Reserve row added disabled
- `6a2e189` — storefront UI: held notes + shut buy doors (i18n ×5 locales)
- `3a8e68e` — step 7: tests re-pinned to the peg, holds, floor sweep, guards

## 1. Unit table re-pegged (RESOURCE_UNIT_VOTIVES, shelf prices in Votives)

Rule: earn = CRAFT supplies × 2 V · shelf = earn × 1.5 = CRAFT supplies × 3. Supplies stay 2 V (the numeraire).
store-offers.ts cannot import engine.ts (engine imports store-offers), so the table stays literal there and a test in store-offers.test.ts ties every row to CRAFT × 3 — the table cannot drift from craft again without a red test.

| Item | Old | New |
|---|---|---|
| Gas | 3 | **12** |
| Battery | 3 | **15** |
| Medkit | 25 | **15** |
| Mechkit | 25 | **18** |
| Armorkit | 30 | **21** |
| Hazmat suit | 30 | **24** |
| Shots | 20 | **18** |
| Skmech | 40 | **42** |
| Alloys | 15 | **60** (supplies component only — the 5 race materials stay unpriced in Votives; stated in a code comment) |
| Supplies | 2 | 2 (unchanged) |

## 2. Discount floors (asserted in assertStoreOffersFair + a 30-day board sweep test)

- Bundle price = max(round5(0.75 × pegged separate), round5(earn × 1.125)); special price = earn cost exactly. **No derived price below earn, for every offer kind.**
- War bundles: Skirmish 295/235 → **525 / special 466** (separate 579, earn 466) · Raid 775/620 → **1555 / 1380** (separate 1770, earn 1380) · War 1570/1255 → **3015 / 3012** (separate 4018, earn 3012).
- Goods daily specials now price AT earn: Fuel Reserve 120 → **480** · Field Medicine 105 → **78** · Armor Works 125 → **282** · Deep Kit 100 → **248** · Machine Shop 110 → **92**.
- **Supply Surge REMOVED from the daily pool** — supplies are the numeraire (earn == shelf), so a supplies special can never clear the floor. (Field-logged.)
- Medpacks re-derived by formula × the peg: standard 40 → **60 V**, strong 80 → **120 V**.

## 3. HELD from sale (doors refuse with a plain note; definitions + derivation kept intact)

- **Turret packs** — the plasma/warplate ember bridge is an ungraded PENCIL (rulings §8); no rate invented. In-store note: packs are being repriced and return at the owner's graded rate. Derivation at the new peg (for the bridge build, NOT on sale): chaingun 80 · plasma-lance 600 → 2400 · Three-Miler (trebuchet kind) 460 → 1360.
- **Extraction Contract** (450 V) — sells into the unbuilt recovery system.
- **Recovery Expedite** — held; stored price corrected 300 → **2,160 V** (the pegged 24-h anchor, rulings §9) so it is right the day recovery lands.
- **Field Surgeon Kit** — held because it carries a turret pack. Separate now 880 (60 + 120 + 700), derived price 660.
- **Long-Haul Cart** — Xsolla `enabled: false`; 69% of its tag is an unbuilt, unpriced vehicle (noted in code).

Xsolla catalog: 17 rows / 13 sellable. **Turret packs have NO Xsolla rows** (they are Votive-only items) — there was nothing to disable there; their hold lives in store-offers + the storefront UI.

## 4. Head-start packs made honest (sellable goods only — never warplate/plasma/alloys/dust/Codices)

- **Scavenger's Kit** ($4.99): topped up (added battery 10, shots 4) → contents at pegged shelf = **1,014 V** vs 998 V tag value.
- **Exploration Kit** ($9.99): topped up (added battery 20, hazmat 4, shots 4) → contents = **2,022 V** vs 1,998 V tag value. The false "or Cradle Tier 2" playEquivalent struck; replaced with an honest line about what the kit actually does.
- **Long-Haul Cart** ($12.99): held (above).

## 5. NEW — The Quartermaster's Reserve (Hans approved Nov 22: "put it in")

- id `quartermasters-reserve` · **$19.99** · one-time per account (inherits applyPack's rule, like the other head-start packs).
- Contents (everyday goods deep, NO war materials, NO fitted piece in v1 — fitting pricing is its own pencil):
  supplies 500 · gas 80 · battery 60 · medkit 10 · mechkit 10 · armorkit 10 · hazmat 8 · shots 10 · skmech 8
- Contents at pegged shelf = **4,108 V** vs tag value 3,998 V ($19.99 × 200 V) — full value for the tag, at the peg.
- Xsolla row added `enabled: false` — **dashboard registration/amounts are set on Hans's login; this is code-side only.**

## 6. Guards (rulings §14)

- assertCatalogFair now loops VOTIVE_PACKS: bonus must be 0 and price == votives × $0.005 − $0.01 (the $0.01-under-flat anchor) — a bent Votive pack now fails the guard.
- Xsolla tripwire extended: every catalog row (incl. VOTIVE_PACKS + HEAD_START_PACKS) must carry a game price; counts pinned 17 rows / 13 sellable.
- Floor assertion: bundle, goods-special, and featured prices all asserted ≥ earn; plus a 30-day rotation sweep test.
- Existing guards stay green: time tokens exact, XP packs on the $500 road, medpack formula.

## 7. Featured rotation

- Featured price = the item's **EARN cost** (replaces 40%-of-shelf — that rule priced below earn under the old bent table).
- FEATURED_ELIGIBLE shrunk to medpack + the 3 war bundles; the fairness assert refuses held kinds in the rotation. (Field-logged as a floor consequence.)

## Gates

- **Typecheck: GUARD OK, baseline exactly 78.** (One phantom TS2345 from a stale gitignored `routeTree.gen.ts` in the reused worktree was isolated by diffing against pristine wave3-merge-wt and repaired by copying the current generated file — zero code changes; field-logged.)
- **Store test files: 82 pass / 0 fail** — store-offers (35), store-expansion, store-featured-special, xp-packs, xsolla-provider. i18n-completeness 18/18 (three new held-note keys × 5 locales, real translations).
- **Full suite: 6041 pass / 3 skip / 27 fail — ZERO NEW failing names** vs `~/workspace/tools/logs/fails-9c2866a.txt` (31 baseline names, prefixes/timings stripped, deduped, diffed). All 27 failures are baseline names. Four baseline names pass in this tree (War Room tab bar · owner recovery · slot loads · forgot-password expired link) — none store-related; same base-drift/flakiness family noted in earlier checkpoints.

## NOT done / not touched (named, per orders)

- **No pour.** Coordinator verifies and pours.
- Turret-pack Xsolla rows do not exist (Votive-only) — nothing to disable there; the hold is in game code + UI.
- Quartermaster's Reserve Xsolla dashboard registration is Hans's login step; code-side row ships disabled.
- Featured cadence is still a pencil — untouched.
- Premium pass 750 V vs its spec's $6.99–7.99 band — untouched (no ruling).
- Time-token bundles at 75% of flat remain `enabled: false` — awaiting Hans's ruling (flat vs flat-with-bundles).
- Post House Shelf ember magnitudes (plasma 0.55 embers etc.) — untouched; Hans's magnitudes to rule.
- The plasma/warplate ember bridge rate — ungraded pencil; it is the one number that returns turret packs to sale.
