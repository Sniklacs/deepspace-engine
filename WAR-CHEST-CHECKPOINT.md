# THE PLANET'S WAR CHEST + BEACHHEAD DEFENDER PAY — checkpoint

Branch `war-chest` off `compensation` (074bc1b6). **PARKED Nov 26
2026 ~15:15 EST** (box memory rule) — everything in flight is
committed; the resume list is the STATUS section at the bottom.
This build closes COMPENSATION-CHECKPOINT gap 1 (the beachhead
defender side had no honest pay channel: the assault verb bills a
snapshot in the caller's save, never the defender's real roster).

## THE DESIGN AS STRUCK (four strikes, Nov 26 2026)

1. **THE CHEST (~15:04 EST).** A beachhead war is a PLANET-WIDE
   raid. Defending is OPTIONAL — a colony that stays home risks
   nothing and draws nothing. Defenders who muster to the
   beachhead defense (rally book: `muster.kind === "beachhead"`
   in their own save) and lose REAL troops (Battle records in
   their own saves, judged by the compensation crew's segment
   pro-rata walk) are compensated FROM THE WORLD'S WAR CHEST —
   a shared pool held by the planet's colonies. Attackers draw
   NOTHING from the chest; the war door's attacker pay in
   beachhead assaults stays exactly as the compensation branch
   built it. No loss is paid twice: chest = defender's channel,
   war door = attacker's.
2. **THE FILL — THE TRUE MATCH (~15:06 EST).** Whatever a colony
   mines, the chest gains THE SAME AMOUNT ON TOP — the miner
   keeps his full haul; nothing is taken from anyone. No levy,
   no tithe. A manual contribute verb stands beside it (a colony
   may add by its own word).
3. **THE MATCH IS EVERYTHING (~15:07 EST).** The match widened
   past mining to EVERY gain a colony makes on the world —
   mined goods, extractor output, site yields, reward goods,
   codices, embers, relic dust + cores, deed/quest gains, finds
   — "whatever is gained through rewards gets thrown in the
   kitty." The chest holds the FULL goods set and mirrors the
   planet's total earnings.
4. **THE KITTY LAW (~15:11 EST, corrected ~15:15 EST).**
   - **THE KITTY TAKES EVERYTHING.** Purchases match too
     ("anything that's bought gets matched into the kitty...
     it's like taxes") — the purchase exclusion is OVERRULED.
     Two seams stay PENCILS, default OUT, Hans's word pending:
     player-to-player transfers, and compensation claims (a
     claim paying out of the kitty then matching back in would
     mint from the kitty itself).
   - **THE KITTY IS THE PRIZE.** When a beachhead FALLS, the
     defending planet's kitty pays out in strict order:
     (a) defenders' compensation OFF THE TOP (the defender
     judge — also the standing rule when the defense HOLDS:
     compensation draws from their own kitty);
     (b) PERSONAL cuts to raiding colonies BY CONTRIBUTION;
     (c) PLANET cuts to raiding planets by their colonies'
     total contribution — that planet's share spreads over
     all its colonies, fighters or not (keeps the planet
     growing). Split proportion (b vs c) is a PENCIL:
     `WAR_CHEST_PRIZE_RAIDER_SHARE = 0.6` personal / 0.4 planet.
   - **THE LOSER'S KITTY RESETS TO ZERO** after the capture.
   - **NO WINNING PLANET (the ~15:15 correction, superseding
     the race / winner-takes-all line).** The split is BY
     CONTRIBUTION ACROSS ALL RAIDING PLANETS. Two or five
     races can beat on one beachhead; a lone player from a
     third planet can jump in mid-raid, earn contribution,
     and draw both his personal cut and his planet's cut.
     Contribution is recorded as earned and pays at the fall
     — beaten off or not. (Per-planet standing survives only
     as a war-board information read.)

## THE FILL — SEAM (one honest choke point)

Gains are credited at ~100 scattered sites; there is no single
credit helper in the code. The one funnel every gain passes
through is the SAVE: `store.saveAccountSaves` (its own header:
"the one funnel every save write passes through"; it already
post-processes game state there — the ecology strip). The match
is a DIFF at that funnel (`diffWarChestGains`, built):

- Before persisting, read the previously persisted saves (raw
  read, no migration write-back — loadAccountSaves's migration
  save must not recurse) and diff each game's holdings:
  `resources` flat keys + `resources.mats[race]` + top-level
  `codices` + `relics.dust` + `relics.cores`.
- Positive delta per key = gained (purchases included — the
  kitty takes everything). Match = delta − the state's
  unmatched-exclusions book, floored at 0. The two pencil seams
  (transfers, compensation claims) note their credits into
  `state.warChest.unmatched` via `noteWarChestUnmatched`,
  drained by the funnel on every save (the push-outbox pattern).
- No prior persisted game (new colony) = baseline: nothing
  matches (the starter grant is not a world gain).
- NAMED LIMIT: the diff NETS within one save write — a gain and
  a spend of the same good inside a single request match only
  the net. Requests are single actions here; flagged, not hidden.
- The ticker persists through the same funnel (transactColony →
  saveAccountSaves), so offline gains match too. ✓ by construction.

## THE CHEST RECORD (built, pure — game/war/war-chest.ts)

- `WarChestFile`: `balances` (full goods set, chest keys),
  `matched` + `contributed` lifetime totals, `obligations`
  (defender book), `wars` (the war ledger), `prizes` (outbound
  prize obligations), `lastCaptureAt`. `normalizeWarChestFile`
  sanitizes (finite, ≥ 0, floored counts).
- Persistence (OWED — slice 3): store plumbing in the world-file
  family — `world_war_chest` table / `world-war-chest.json`,
  `loadWarChest` / `saveWarChest` / `transactWarChest`, the
  transactWorldSites discipline mirrored.
- Public read (built): `warChestPublicView` (totals, lifetime
  matched, free supplies/codices, obligations answered/open).
  Api door `warChestFn` OWED (slice 4); the server information
  page may stand it later — the read is wired, not the page.

## THE DEFENDER JUDGE + ALLOCATION + CLAIM

- IN-SAVE JUDGE (OWED — slice 2, in compensation.ts's
  `settleBattleCompensation`): beachhead provenance (rally
  `muster.kind === "beachhead"` — the ONLY beachhead provenance;
  the foreign-segment read stays cross-server) with judged
  losses > 0 opens the CHEST channel instead of the mint:
  NEED = `compensationAwardFor(losses)` under the compensation
  book's daily caps (inherited pencils). Records a pending
  `WarChestClaim` in `state.warChest.claims` (book + sanitizer
  BUILT) and stamps the battle's public `compensation` line
  (`door: "war"`, `chest: true` — the `chest` flag on
  CompensationRecord is OWED with the slice, amounts = NEED,
  packageId = the deterministic id). No package, no mail yet.
  The same settle pass records RAIDER TALLY facts into
  `state.warChest.tallies` (BUILT type + sanitizer): per foreign
  attacker segment — colony, home serverId, committed weight,
  defender casualties inflicted (pro-rata), own casualties.
- ALLOCATION (OWED — slice 3, at the save funnel): pending
  claims register as chest obligations under
  `warKey = "beachhead:<rallyId>"` via
  `registerWarChestObligation` (BUILT): per resource, the war's
  UNISSUED unclaimed obligations split the free pool pro-rata
  by need; issued letters keep their grants; claimed ones are
  untouchable. Tallies drain into the war ledger via
  `applyWarChestTallies` (BUILT).
- THE LETTER + PACKAGE (OWED — slices 2/3): on issue, the
  defender's save gains the claimable compensation package
  (door "war", amounts = GRANTED, `chestObligationId` — field
  OWED on CompensationPackage) and the mail letter stating
  NEED / HAVE / SHORT plainly per resource. A bone-dry chest
  still sends the letter (HAVE 0, no claim door) — the chest
  running dry is information, not an error.
- CLAIM (OWED — slice 4, `claimCompensationFn` routes
  chest-backed packages): `claimWarChestObligation` (BUILT)
  runs in `transactWarChest` FIRST — mark claimed, debit
  balances by the granted amounts (the reservation release
  cancels, so free balance is unchanged by a claim);
  already-claimed by the same colony + fight = crash recovery
  (proceed to credit exactly once). Then `claimCompensation`
  credits the colony and notes the credit unmatched (the
  compensation-claims pencil seam — no recursion).

## THE CAPTURE SETTLEMENT (built, pure — settleBeachheadCapture)

Runs on the DEFENDING planet's chest when the fall is judged:
(a) this war's unclaimed defender obligations top up toward
full NEED from the balances (pro-rata on the shortfall) —
OFF THE TOP; (b) personal cuts: 60% (pencil) of the remaining
pool to every raiding colony by contribution (casualties
inflicted; committed weight as the fallback measure when a war
records no inflicted — contribution formula is a PENCIL);
(c) planet cuts: 40% to every raiding planet by its total,
one outbound prize line per planet; flooring dust rides the
largest planet's cut so the pool leaves whole. Then balances
reset to exactly the unclaimed-obligations reserve (answered
letters stay payable — paid off the top means paid) and
`capturedAt` stamps the war. Returns null when the ledger
records no raider contribution (a fall with no recorded
raiders is the fall judge's anomaly, not a settlement).

## NAMED SEAMS / GAPS (owed, in resume order)

1. **THE FALL JUDGE.** No planet-wide "the beachhead fell"
   event exists as a record today — beachhead bunkers fall one
   by one through `assaultBunker` in attacker saves. The
   settlement is built and callable; what calls it (the war's
   closing battle? a bunker-count threshold? the ticker?) is
   the seam to build next, on real records.
2. **CROSS-WORLD PRIZE DELIVERY.** Prizes are recorded as
   outbound obligations in the loser's chest ledger. Moving
   them to the winning worlds' saves rides the portal /
   raid-verdict HTTP family (the only cross-deployment channel
   the game has); the winning world then credits its raiders
   and spreads each planet cut over ALL its colonies (its own
   saves — its half of the settlement). Not built.
3. **TRANSFER SEAM (pencil, default OUT).** Market settlement
   credits (`settleMarket`) and any direct transfer verbs must
   call `noteWarChestUnmatched` when wired; raid spoils are
   classified as transfers (judgment call, Hans's red pen).
4. **STORE PLUMBING + FUNNEL (slice 3)** and **API DOORS
   (slice 4)**: contribute verb (debit real balances, refuse
   short), claim routing, `warChestFn` read.
5. **No top-up after issue:** an obligation issued at
   HAVE < NEED is not revisited when the chest fattens (the
   capture top-up is the only revisit, and only for its own
   war's defenders).
6. **Dilution stops at issue** (late defenders re-split only
   unissued obligations of their war).

## PENCILS (all flagged for Hans's red pen)
- Award math + daily caps: inherited (COMPENSATION-CHECKPOINT).
- Prize split: personal 0.6 / planet 0.4.
- Contribution measure: casualties inflicted, committed as
  fallback.
- Transfers OUT, compensation claims OUT (kitty-law seams).
- Netting inside one save write.

## STATUS — PARKED (resume from here)
- [x] Slice 1: `game/war/war-chest.ts` — the pure module
      complete: goods set + holdings read + match diff; the
      per-state book (claims, unmatched, tallies) + sanitizer;
      the chest file + normalize; match/contribute posting;
      free-balance read; obligation register + pro-rata split;
      issue mark; claim draw (+ crash recovery); the war
      ledger (tally drain, per-planet standing read); the
      capture settlement (top-up → personal cuts → planet
      cuts → reset). NOT YET WIRED to anything — no caller
      exists yet; parse check + tests owed (park cut them).
- [ ] Slice 2: compensation.ts — chest branch in
      settleBattleCompensation (+ tally recording),
      CompensationRecord.chest, CompensationPackage
      .chestObligationId, issueWarChestPackages (package +
      NEED/HAVE/SHORT letter), claimCompensation unmatched
      note. types.ts — GameState.warChest declaration.
- [ ] Slice 3: store.ts — world_war_chest table/path,
      load/save/transactWarChest, raw prior read, the funnel
      in saveAccountSaves (match diff + unmatched drain +
      claim registration/allocation + tally drain + package
      issue into the in-memory saves before the write).
- [ ] Slice 4: api.ts — claimCompensationFn chest routing,
      contributeWarChestFn, warChestFn + exports; settleMarket
      unmatched note (transfer pencil seam).
- [ ] Slice 5: war-chest.test.ts (diff/baseline/exclusions,
      split pro-rata + short chest, claim idempotency +
      recovery, tallies → ledger, capture settlement incl.
      multi-planet split + lone third-planet raider + reset)
      + compensation.test.ts neighbor run.
- Guard (typecheck 78/zero-new) + vite + live drive owed —
  heavy-step slot not granted (same as parent branch).
