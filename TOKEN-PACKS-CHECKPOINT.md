# TOKEN PACKS — CHECKPOINT

Branch `token-packs` off wave-line ee7911e (fleet build 88aa339).
Worktree ~/workspace/token-packs-wt. **POUR HELD** — build, prove, stand by;
the coordinator pairs the pour with the Xsolla dashboard update.

## Hans's rulings (Nov 24 2026)
1. TIME TOKEN MINIMUM BUY $2.99: tokens sell in packs, count = ceil($2.99 ÷ unit)
   at the standing ½¢/min unit prices (Nov 13 law), pack price $2.99; sizes
   already ≥ $2.99 sell singly at unit price.
2. RESERVE FLIP: quartermasters-reserve enabled — the item was created in the
   Xsolla catalog Nov 24 2026 (SKU quartermasters-reserve, $19.99, status
   Available, verified on its edit page).

## The ladder as built
| SKU | count | pack price | unit |
|---|---|---|---|
| time-token-30m | 20 | $2.99 | $0.15 |
| time-token-1h | 10 | $2.99 | $0.30 |
| time-token-2h | 5 | $2.99 | $0.60 |
| time-token-8h | 2 | $2.99 | $2.40 |
| time-token-12h | 1 | $3.60 | $3.60 |
| time-token-24h | 1 | $7.20 | $7.20 |
| time-token-48h | 1 | $14.40 | $14.40 |

## ⚠️ PARKED — MEMORY WATCHDOG (Nov 24, ~15:52 EST, Hans's standing order)
Parked by the coordinator: my back-to-back typecheck passes (guard peaked
2.86 GB; the follow-on direct tsc was killed climbing at 1.69 GB) drove
the box critical twice. **No heavy step of any kind until the coordinator
explicitly resumes this crew.** Resume state below.

### OPEN GATE FAILURE — typecheck is RED, not passed
- Guard verdict on this branch: **FAILED — 84 diagnostics, OVER the 78
  baseline.** TS2307: 2 (baseline allows 1) · TS2345: 14 (baseline allows
  9). Log: /tmp/tc-guard.log.
- Direct tsc on this tree (portal-install symlink): also 84; ZERO of the
  84 sit in files this branch touched (monetization.ts, xsolla-catalog.ts,
  StorefrontOverlay.tsx, en.ts, store-expansion.test.ts).
- UNRESOLVED: whether the +6 is this branch's doing or an artifact of the
  symlinked portal-wt install (the canonical 78 was measured in
  wave3-merge-wt's own install). The like-for-like control — pristine
  ee7911e + the same symlink (worktree ~/workspace/token-packs-base-wt,
  already created, node_modules linked) — was ABORTED mid-run by the
  park; /tmp/tsc-base.log is incomplete and proves nothing.
- RESUME STEP 1: settle it like-for-like (base control vs branch, same
  install, one tsc at a time, box checked first), fix whatever is truly
  this branch's, and bring the count to **EXACTLY 78 three ways** (guard
  + bun run typecheck + direct tsc). Nothing pours before that.

### Commits on `token-packs` (base ee7911e)
07d2b93 packs in monetization · 6287c5c catalog amounts + Reserve flip ·
b47bb8b storefront shelf + en blurbs · 7ae1bbb test re-pins ·
3d2ee1c matcher fix · (park commit follows this checkpoint update)

### Done before the park
- Targeted suites ALL PASS: store-expansion 14/14 · xsolla-provider +
  store-offers + store-featured-special + time-token-confirm +
  time-token-lock 77/77 · cosmetic-art + daily + oracle-rite + seasons +
  skin-show + xp-packs 84/84.
- Glass rig WRITTEN, NOT RUN: site/flow-check/token-packs-check.mjs.
- Full suite: NOT RUN. Glass: NOT RUN.

### Amendments received, NOT yet applied (resume work, in order)
1. MINUTE NAMING (Hans ~15:40): all tokens denominated/named in minutes —
   tokenName: 30/60/120/480/720/1440/2880-Minute Token; pack names
   "20 × 30-Minute Tokens" etc. Prices/counts unchanged. Apply to pack
   names, time-tokens.ts display names, storefront copy, stash labels,
   speed-up confirmation, i18n all languages. DECISION TO RECORD: keep
   sizeIds + Xsolla SKUs as internal ledger keys (holdings/ledger/webhook
   key on them; players never see them) — display-only rename, no
   migration, no held token stranded. Checkpoint must list the exact
   Xsolla dashboard names (seven minute names; time-token-2h created as
   "120-Minute Token").
2. BUNDLE MATH — ALREADY BUILT THIS WAY before the amendment landed:
   timeTokenBundleSeparateUsd sums UNIT prices (minutes × $0.005):
   Field $3.45 → $2.59 (75.1%) · Vault $28.80 → $21.60 (75.0%); pinned
   green in store-expansion.test.ts.
3. BUNDLES LIVE (Hans ~15:43, "Put them live"): flip both bundle rows
   enabled:true in xsolla-catalog.ts, DRAFT/pencil comments → live truth,
   sellable count 14 → 16 (only the Long-Haul Cart stays held), test
   re-pin (isSellable(bundles) true), storefront offers them (the card
   already gates on isSellable), glass extended to both bundles at
   $2.59/$21.60 with the flat-rate separate sums shown. Dashboard list
   gains: create both bundle items (SKUs unchanged, minute contents in
   descriptions).
4. GILT CHRONICLE CTA (Hans ~15:45, verbatim): the premium unlock button
   reads exactly "Unlock the Chronicle now for 750 Votives" — replace
   store.gilt.buy copy on every surface offering purchasePremiumPass;
   honest translations in the other five language files. (Check
   PREMIUM_PASS_PRICE_VOTIVES = 750 when applying.)

## Status
- [x] monetization.ts: count/tokenName on TimeTokenPackDef, ladder, unit helper,
      bundle separate-sum at unit value, grant loop, assertCatalogFair re-pin
      (commit 07d2b93)
- [x] xsolla-catalog.ts: amounts + Reserve flip + comments (commit 6287c5c)
- [x] StorefrontOverlay.tsx: bundle contents use tokenName; pack blurbs honest
      (commit b47bb8b, with en.ts blurbs)
- [x] en.ts blurbs
- [x] store-expansion.test.ts re-pins + pack grant tests (commit 7ae1bbb)
- [ ] typecheck 78 three ways — **FAILED at 84 (see PARKED section above);
      resume step 1. PARKED: no heavy steps until the coordinator resumes.**
- [x] targeted suites: store-expansion 14/14 · xsolla-provider + store-offers +
      store-featured-special + time-token-confirm + time-token-lock 77/77 ·
      cosmetic-art + daily + oracle-rite + seasons + skin-show + xp-packs 84/84
- [ ] full suite zero-new set-diff
- [ ] glass proof (token shelf packs + Reserve on sale) — rig written:
      site/flow-check/token-packs-check.mjs (adapted from store-pass-check;
      412×915, own bind IP 127.0.0.125 / CDP 9761 / port 4531, 443-fuser
      removed so it cannot kill another crew's TLS front)

## Grant-path proof
BEFORE: applyExternalPurchase §2b granted exactly ONE token per token-SKU
purchase (single grantSoldTimeToken call under the purchase eventId).
AFTER: count ≤ 1 keeps that exact call (12h/24h/48h unchanged); count > 1
loops grantSoldTimeToken once per token under derived eventIds
`<eventId>:<size>:<i>` — the bundle pattern (§2c) — so webhook replays and
mid-pack retries land nothing twice (the purchase-level consumed check at
the top of applyExternalPurchase is the outer gate either way).
PINNED by store-expansion.test.ts: 30m purchase → 20 held (replay → still
20, idempotent), 2h → 5 (replay → 5), every pack SKU grants exactly its
count, 12h → 1. All passing.
Also fixed en route: timeTokenBundleSeparateUsd valued bundle contents at
the pack SHELF price — under the minimum-buy law that reads $11.96 for the
field set and breaks the bundle-rate guard (price must sit at ≥ ½ the
separate sum). It now values contents at UNIT price (timeTokenUnitUsd);
the bundles' struck sums ($3.45 / $28.80) and prices are unchanged.

## Gates
(pending)

## Glass
(pending)

## Surfaces checked for the token shelf
(pending)
