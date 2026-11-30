# Store Readiness Audit — In-Game Storefront vs Xsolla Catalog

**Date:** 2026-10-15 · **Branch:** `xsolla-paystation` (HEAD `a1c816c`) · **Scope:** audit only — no code changed.
**Auditor's note on sources:** the Xsolla Publisher Account itself cannot be read from this repo. The catalog *as represented in the codebase* is the single source of truth below. Per its own header, the same SKU strings and USD prices are registered in Xsolla's Publisher catalog (project 316904), and the webhook's amount tripwire converts any Xsolla-side mis-price into a loud rejection rather than a wrong grant (`site/src/game/payments/xsolla-catalog.ts:1-13`).

## Sources of truth used

| What | Where |
|---|---|
| Xsolla catalog (SKUs, USD tripwire prices, sell switch) | `site/src/game/payments/xsolla-catalog.ts` — `XSOLLA_CATALOG`, rows at lines 48–70 |
| Game's own catalogue (names, pack prices, grants) | `site/src/game/monetization.ts` — `VOTIVE_PACKS` L270–275, `HEAD_START_PACKS` L303–355, `TIME_TOKEN_PACKS` L399–406 |
| Parity lock between the two | `payments-tests/payments-verify.ts:590-604` — asserts the catalog has exactly 13 rows, every row's `amountUsd` equals the game catalogue's `priceUsd`, and `xsollaSkuFor`/`skuForXsollaSku` round-trip |
| Storefront UI | `site/src/components/StorefrontOverlay.tsx` (mounted in `site/src/routes/play.tsx:922-927` with the signed-in `accountId` + session `token`) |
| Checkout mint (server) | `site/src/game/api.ts:2412-2469` (`xsollaCheckoutFn`) → `site/src/game/payments/xsolla-provider.ts:96-176` (`mintXsollaPaymentToken`) |
| Grant path | webhook verifier `site/src/game/payments/xsolla-webhook.ts:184+` → route `site/src/game/payments/webhook-route.ts:159` → `applyExternalPurchase` `site/src/game/monetization.ts:1063-1131` |

**Master switch:** `MONETIZATION_CONFIG.storefrontEnabled` is **`true`** (`site/src/game/monetization.ts:194`). The store is switched ON in code; buy controls additionally require a signed-in player and an enabled catalog row (see below).

## How a purchase is wired (verified end to end)

1. Card buy button is enabled only when `storeOpen && signedIn && isSellable(pack.id)` (`StorefrontOverlay.tsx:213` head-start packs, `:289` votive packs). Prices shown on the cards are rendered from `pack.priceUsd` in `monetization.ts` (same values the verify script pins to the catalog).
2. `buy(skuId)` (`StorefrontOverlay.tsx:799`) calls `xsollaCheckoutFn` with the session token + SKU. The server re-checks `storefrontEnabled` and `isSellable` (`api.ts:2418-2423`), reads `XSOLLA_PROJECT_ID` / `XSOLLA_API_KEY` from env (`api.ts:2424-2425`; absent → loud refusal "Checkout isn't wired yet — the till is still being connected."), and mints via `createPaymentProvider` — which always returns the real Xsolla provider (`monetization.ts:1219-1221`).
3. The Pay Station payload is `purchase: { items: [{ sku: xsollaSkuFor(skuId), quantity: 1 }] }`, currency USD, with the buyer's encoded account ref bound as the user id and in `custom_parameters` (`xsolla-provider.ts:118-146`). `xsollaSkuFor` returns the catalog row's own `skuId` — one string, both sides (`xsolla-catalog.ts:139-145`).
4. Nothing is granted at checkout or on return. The signature-verified webhook maps `items[0].sku` back through the catalog (`xsolla-webhook.ts`, `skuForXsollaSku` gate; unknown SKU → reject 500), refuses any order whose paid amount disagrees with the row's `amountUsd` to the cent (amount tripwire), then `applyExternalPurchase` grants by SKU branch (votives `monetization.ts:1078`, head-start packs `:1086`, time tokens `:1109`, season pass `:1119`, single cosmetics `:1125`), idempotent by transaction id.

## Catalog table — all 13 rows

| # | Item (game name) | SKU | Catalog price (USD) | In store UI? | Price shown | SKU wired to Pay Station payload? | Verdict |
|---|---|---|---|---|---|---|---|
| 1 | Small Offering (550 Votives) | `Votive-small` | $4.99 (`xsolla-catalog.ts:48`) | Yes — Votives section, `VotiveCard` | $4.99 (`monetization.ts:271`) | Yes — enabled row; payload SKU = row id | **READY** |
| 2 | Steady Devotion (1200 + 80 Votives) | `votive-steady` | $9.99 (`:49`) | Yes — Votives section | $9.99 (`monetization.ts:272`) | Yes | **READY** |
| 3 | Grand Vow (3000 + 300 Votives) | `votive-grand` | $19.99 (`:50`) | Yes — Votives section | $19.99 (`monetization.ts:273`) | Yes | **READY** |
| 4 | The Complete Circuit (6500 + 800 Votives) | `votive-circuit` | $39.99 (`:51`) | Yes — Votives section | $39.99 (`monetization.ts:274`) | Yes | **READY** |
| 5 | Scavenger's Kit | `scavengers-kit` | $4.99 (`:53`) | Yes — Head-Start Packs, `PackCard`, grant lines rendered | $4.99 (`monetization.ts:307`) | Yes | **READY** |
| 6 | Exploration Kit | `expeditionary-kit` | $9.99 (`:54`) | Yes — Head-Start Packs, grant lines rendered | $9.99 (`monetization.ts:324`) | Yes | **READY** |
| 7 | Long-Haul Cart | `long-haul-cart` | $12.99 (`:55`) | Yes — Head-Start Packs, grant lines rendered | $12.99 (`monetization.ts:343`) | Yes | **READY** |
| 8 | Half-Hour Token | `time-token-30m` | $2.99 (`:65`) | **No — no surface renders it** | — (price exists only in `monetization.ts:400`) | Grant-side only: `enabled: false`, so checkout mint refuses; webhook *would* recognise + grant it (`monetization.ts:1109`) | **NOT READY — not offered** |
| 9 | One-Hour Token | `time-token-1h` | $3.99 (`:66`) | No | — (`monetization.ts:401`) | Same as above | **NOT READY — not offered** |
| 10 | Eight-Hour Token | `time-token-8h` | $7.99 (`:67`) | No | — (`monetization.ts:402`) | Same as above | **NOT READY — not offered** |
| 11 | Twelve-Hour Token | `time-token-12h` | $9.99 (`:68`) | No | — (`monetization.ts:403`) | Same as above | **NOT READY — not offered** |
| 12 | Day Token | `time-token-24h` | $14.99 (`:69`) | No | — (`monetization.ts:404`) | Same as above | **NOT READY — not offered** |
| 13 | Two-Day Token | `time-token-48h` | $24.99 (`:70`) | No | — (`monetization.ts:405`) | Same as above | **NOT READY — not offered** |

**Price check:** every one of the 13 rows' catalog `amountUsd` matches the game catalogue's `priceUsd` exactly (verified row by row above; also enforced by `payments-tests/payments-verify.ts:596-600`). Zero price mismatches.
**Phantom USD items:** none. Every USD-priced card the storefront renders is one of the 7 enabled catalog rows — the buy gate (`isSellable`) makes an unlisted USD item unrenderable as buyable.

## GAPS

1. **Six of thirteen catalog items — all time tokens — cannot be bought.** Their rows carry `enabled: false` (`xsolla-catalog.ts:65-70`) and no player-facing surface renders them at all (no token section exists in `StorefrontOverlay.tsx`; token holdings shown in the Cradle are the *earned* sizes only). Everything downstream is built — Xsolla SKU filled via `xsollaSkuFor` (`monetization.ts:400-405`), webhook recognition and grant branch live (`monetization.ts:1109`) — so the missing pieces are exactly: flip `enabled` and build a token shop surface. This is deliberate in the code's own words (`xsolla-catalog.ts:57-64`), but if the launch intent is "everything in the Xsolla catalog is for sale," these six fail the present-in-store test today.
2. **Season Pass is displayed with a price but purchasable through NO path.** The overlay renders a "Premium Track · 750 Votives" button (`StorefrontOverlay.tsx:1160`) whose click only displays a hint that it "isn't available yet" — it starts no purchase. The engine's `purchasePremiumPass` (750 Votives, `monetization.ts:1003-1010`) has no server function in `api.ts` and no UI caller. The external-purchase grant branch for SKU `season-pass-<season0Id>` (`monetization.ts:1119`) is unreachable: that SKU has no `XSOLLA_CATALOG` row, so checkout minting refuses it (`api.ts` `isSellable` gate) and a paid order naming it would be rejected `unknown_sku` by the webhook.
3. **Purchasable cosmetics are displayed with prices but have no buy control in the storefront.** Nine cosmetics (`monetization.ts:237-245`, 300–850 Votives) render in the overlay's Cradle Cosmetics section with price chips but no purchase button — the card offers only a price or an OWNED chip. The server path exists (`purchaseWithVotives` `monetization.ts:1032`; `purchaseWithVotivesFn` `api.ts:2345`) but **no component calls it** — the cosmetics are Votives-only by design (not Xsolla items; `providerSkuId: ""`), yet even the in-game-currency door is UI-unwired.
4. **Store content with no Xsolla catalog row (Votives-denominated — by design, listed per the phantom-item check).** Daily Specials pool (`store-offers.ts:265-331`: 3 featured bundles + 6 goods specials at 100–560 Votives, 3 shown per day), War Bundles (`store-offers.ts:165-221`: Skirmish Crate 295, Raid Crate 775, War Crate 1570 Votives), Extraction Contract 450 Votives (`store-offers.ts:238-244`), Recovery Expedite 300 Votives (`store-offers.ts:247-253`). All are bought with already-owned Votives through `purchaseStoreOfferFn` (`api.ts:2368`), server-priced and eventId-idempotent. Correctly *not* real-money items — but they are store inventory the Xsolla catalog knows nothing about, which is expected only as long as Votives themselves are the sole cash door.
5. **Vestigial `providerSkuId: ""` fields invite a false "unwired" reading.** `VOTIVE_PACKS`, `HEAD_START_PACKS`, and all cosmetics carry `providerSkuId: ""` with the comment `"" until payments are wired` (`monetization.ts:268, 296, 237-245`). Nothing consumes those fields for Xsolla — the live payload takes the SKU from `xsolla-catalog.ts` — so the 7 sellable SKUs *are* wired. Not a functional gap; flagged because any audit (or future dev) reading these fields will conclude the opposite.
6. **Stale "store is shut" comments contradict the live switch.** `StorefrontOverlay.tsx:4-6` and `monetization.ts:~384` state `storefrontEnabled` is/stays false; the value is `true` (`monetization.ts:194`). Documentation drift only — behavior is ON — but it will mislead the next reader of either file.
7. **Runtime till configuration is not verifiable from code.** Project id, API key, webhook secret, and sandbox flag are env-only (`XSOLLA_PROJECT_ID`, `XSOLLA_API_KEY` — `api.ts:2424-2429`; `XSOLLA_WEBHOOK_SECRET` — `webhook-route.ts:43-55`; `XSOLLA_SANDBOX`). Which project the deployed env actually carries (catalog project 316904 vs the 940884 project) cannot be confirmed from the repo. Failure mode is loud and safe: missing env → checkout refuses before minting; missing webhook secret → webhook rejects 500, fail-closed (`xsolla-webhook.ts` `no_secret_key` branch).
8. **Case-sensitivity trap on one SKU.** `Votive-small` is capital-V (`xsolla-catalog.ts:48`, `monetization.ts:271`); all other SKUs are lowercase. The two code sides agree exactly (and the verify script pins it), so it works — but the Publisher Account entry must match the capital V byte-for-byte; a lowercase entry there would break both minting and webhook matching for this one pack. Worth a by-eye check in Publisher Account.

## Purchase-flow state: stubbed / mocked / test-only

- **Stub provider exists but is unreachable.** `createStubPaymentProvider` *simulates success* (`monetization.ts:1173-1201`) but no code path reaches it: `createPaymentProvider` unconditionally returns the real Xsolla provider (`monetization.ts:1219-1221`), and the Xsolla provider has no simulate fallback — unconfigured means refuse (`xsolla-provider.ts:105-110`).
- **Sandbox is a real mode, not a mock.** `XSOLLA_SANDBOX=true/1` switches the Pay Station URL to the sandbox host (`xsolla-provider.ts:40, 171`). Sandbox orders still **grant**, recorded as mode `"test"` (webhook sandbox detection) — deliberate, so owner test purchases exercise the real grant path; grants stay idempotent by transaction id.
- **Return panel grants nothing.** After Pay Station, the overlay's return panel only re-reads the server wallet (`StorefrontOverlay.tsx`, `PurchaseReturnPanel`); a forged return URL can at worst show "not confirmed yet."
- **Purchase intent is a client note only.** `savePurchaseIntent` (`site/src/game/payments/purchase-intent.ts`, called in `buy()`) records the pre-click wallet signature in localStorage so the return panel can distinguish "landed" from "not seen yet." It writes nothing server-side.
- **No test SKUs or mock prices** exist in the render path: every displayed USD price comes from `monetization.ts` pack defs, pinned to the catalog by `payments-tests/payments-verify.ts`.

## Verdict

- **7 of 13 catalog items fully READY** (code-side): present in the store, correctly priced, correctly wired SKU → Pay Station payload → verified-webhook grant.
- **6 of 13 NOT READY**: the time tokens are catalogued, priced, and grant-ready, but switched off and surfaceless.
- **Beyond the catalog:** the Season Pass (priced, displayed, unsellable through any path) and the 9 purchasable cosmetics (priced, displayed, no buy control) are the two storefront displays a launch customer cannot actually buy; the Votives-denominated offers (specials / bundles / extraction / expedite) are fully wired on the in-game-currency rail.
