# BATTLE / LOSS COMPENSATION — checkpoint

Branch `compensation` off `reinforcement-bin` (ff538bd5). Hans struck the
build Nov 26 2026 ~14:46 EST; scope went through three strikes the same
hour and stands at THREE DOORS (below). Everything else from the original
brief stands: mail package, idempotent public ledger, claim door, offline
server judge, anti-farm.

## THE THREE DOORS (struck — separate named judges, separate ledger lines)

1. **MISMATCH door** — ANY fight (raid, rally, duel, Chorus, war — the
   ARENA is shut out entirely, see below). The losing side was crushed one-sidedly: winner's committed
   strength ≥ `COMPENSATION_MISMATCH_RATIO` × loser's, AND the loser was
   wiped (lost ≥ `COMPENSATION_WIPE_FRAC` of committed). Weak side only;
   the strong side is never paid under this door.
2. **WAR-THEATER door** — cross-server wars + beachhead wars. BOTH sides
   are compensated for their own real losses, fair fight or not, no
   mismatch required.
3. **COLONY-DEFENSE door** — a raid/rally ON a player's colony where the
   DEFENDER had everything at risk (committed ≥
   `COMPENSATION_DEFENSE_AT_RISK_FRAC` of his total strength) and was
   wiped (≥ `COMPENSATION_WIPE_FRAC` of the committed force lost).
   Defender only — a raid you LAUNCH is your own risk under this door
   (door 1 may still catch a weak attacker on its own terms).

One colony is paid at most ONCE per fight: doors are evaluated in the
order war → defense → mismatch and the first open door pays (award math
is identical across doors; the ledger line names the door that paid).
Design decision by the crew — flagged for Hans's strike.

## PENCILS (every number here is a pencil for Hans's red pen)

| Constant | Value | Basis |
|---|---|---|
| `COMPENSATION_MISMATCH_RATIO` | 2.0 | Hans's own candidate ("2× is the obvious candidate") |
| `COMPENSATION_WIPE_FRAC` | 0.5 | loser/defender lost ≥ half the committed force = a wipe, not a scratch |
| `COMPENSATION_DEFENSE_AT_RISK_FRAC` | 0.75 | "effectively his whole at-risk force" |
| Troop value | 4 supplies | the game's own muster cost (`TROOPS_CONFIG.musterCostPerWeight`, T1) — imported, not duplicated |
| `COMPENSATION_FRACTION` | 0.25 | award supplies = losses × 4 × 0.25 = 1 supply per lost troop |
| Codices | ⌊losses / 10⌋ | a 100-troop wipe pays 10 codices ≈ one day of the rebalanced daily faucet |
| `COMPENSATION_DAILY_SUPPLIES_CAP` | 200 / day | per colony, game day (`xpDayKey`) |
| `COMPENSATION_DAILY_CODICES_CAP` | 20 / day | per colony, game day |
| `COMPENSATION_MIN_LOSSES` | 5 troops | below this no package is mailed (a scratch, not a loss worth a letter) |

ANTI-FARM ARITHMETIC (pinned in tests): replacing N lost troops costs
4N supplies + muster time; a thrown fight returns N supplies +
⌊N/10⌋ codices — strictly less than replacement on the supply line, and
the daily caps bound the codices line. Throwing a fight against a
stronger friend is a net loss by construction.

## THE JUDGE'S READS (proven from the records, nothing invented)

- **Battle records** (`game/war/battle-engine.ts`): `createBattle` now
  stamps `battle.internal.startPower` / `startTroops` (the commit-time
  folded powers + headcounts) so the mismatch read is the fight-start
  truth, not the drifted live figures. Legacy battles without the stamp
  fall back to roster-segment committed weight (initial+rally,
  weight+tollsPaid — the bin judge's own read), then to current
  forcePower. Per-colony losses walk the segments pro-rata exactly like
  `advanceBinReinforcements`. Bloodless battles (arena non-stakes) bill
  no real losses and pay nothing, ever.
- **War-theater provenance on a Battle**: the rally record
  (`battle.internal.rallyId` → `state.rallies`) carries
  `muster.kind === "beachhead"` (beachhead war) and
  `muster.crossWorld` (cross-server war); any roster segment homed at
  `{kind:"base", serverId ≠ this world}` is cross-server footing.
- **Beachhead assaults** (`assaultBunker`) resolve synchronously in the
  caller's own save ("the beachhead lives in this state's save" —
  api.ts). The verb now returns structured fight facts; the api caller
  judges the ACTOR's own real losses under the war door in that state.
- **Raids** are tactical battles (`game/war/tactical-combat.ts`), not
  Battle records. The attacker judges door 1 at raid resolution in
  engine.ts (deployment heads vs the grounding card's garrisonCount —
  committed headcount both sides; the tactical record carries no power
  stamp, flagged below). The defender judges doors 1 + 3 inside
  `applyRaidResultToDefender` from the APPLIED losses; the verdict
  payload gains two optional fields (`attackerCommitted`,
  `defenderCommitted` — heads at fight start) so the defender's
  mismatch read is the fight's own judged numbers, never a claim.
- **Colony-defense at-risk read**: the defender card commits the whole
  home roster (`buildDefenderCard`: garrisonCount = rosterCount), so
  committed = pre-bleed roster count; total strength = roster + own
  weights committed in active battles + bin staged/gathered weights.

## DELIVERY

- Judge runs in the battle's own advance/resolve path (pure state
  advance, offline — same discipline as the bin judge). Idempotent:
  `battle.compensation` public ledger lines (binFills style) + the
  state ledger's package records keyed by fight id.
- A qualifying loss creates a **claimable package in the mail**
  (category "battle"): the message states the battle, what was lost,
  what the compensation is, and carries the claim door. Claim credits
  `state.resources.supplies` / `state.resources.codices` through the
  package record — once, stamped `claimedAt`.

## NAMED GAPS / QUESTIONS FOR HANS

1. **Beachhead defender side**: in a beachhead assault, the target force
   in the caller's save is a snapshot — its losses are not billed to the
   defender's real roster from that verb, so no honest package can be
   judged for the defender there. The war door pays the actor (whose
   roster really paid) in beachhead assaults; the defender's beachhead
   compensation has no honest channel in this build. FLAGGED.
2. **Tactical-battle mismatch reads headcount**, not power (the
   TacticalBattle record carries no committed-power stamp). A future
   stamp in `startTacticalBattle` would sharpen it.
3. **Sub-colony raid defense** is NOT under door 3 in this build: the
   place's garrison is a detachment, not the colony's whole at-risk
   force. FLAGGED as a question.
4. **Arena stakes bouts** — CLOSED (Hans struck Nov 26 2026 ~15:02 EST:
   "the arena is shut out — compensation never pays there"). The judge
   gates on the battle record's `battle.arena` marker at the entry of
   `settleBattleCompensation`, before any door is read, so no arena
   bout (stakes or not) produces a package through any door. Pinned in
   compensation.test.ts: a one-sided arena stakes bout pays ZERO; the
   identical one-sided wipe outside the arena still pays door 1.
5. Door precedence (war → defense → mismatch, one package per colony
   per fight) is the crew's design decision, above.

## STATUS — BUILT (Nov 26 2026, crew complete)

- [x] Slice 1: `game/war/compensation.ts` (three named judges, award,
      state ledger + daily caps, mail package, claim) + war-types
      (`CompensationDoor`, `CompensationRecord`, `Battle.compensation`,
      `internal.startPower/startTroops`) + createBattle stamp +
      advanceBattles settle hook. (d712fdd2)
- [x] Slice 2: hooks — raid attacker door 1 at resolution (engine.ts);
      raid defender doors 3+1 at verdict application
      (raid-resolution.ts) + `attackerCommitted`/`defenderCommitted`
      payload stamps (raid-protocol.ts + api delivery builder);
      beachhead assault fight facts (beachheads.ts) + api caller judge.
      (96441841)
- [x] Slice 3: claim door — `claimCompensationFn` (api.ts) + the
      mail-face claim button reading the package book from publicState
      (Mailbox.tsx; two new t() keys on the mailbox fallback pattern).
      (bf649fc9)
- [x] Arena shut-out (Nov 26 2026, Hans's strike ~15:02 EST): judge-entry
      gate on `battle.arena` in compensation.ts + 2 pin tests —
      compensation.test.ts now 26/26, arena.test.ts neighbor 16/16.
- [x] Slice 4: `compensation.test.ts` — 24/24: every door open and
      shut (one-sided raid ✓, fair loss zero ✓, one-sided 1v1 ✓,
      beachhead + cross-server fair-fight war pay ✓, winner paid under
      war door ✓, strong side unpaid under door 1 ✓, bloodless zero ✓,
      detachment zero ✓, scratched defender zero under door 3 ✓,
      offensive-raid attacker without mismatch zero ✓), anti-farm
      arithmetic (award strictly < replacement cost), daily caps,
      idempotency, claim credits once, createBattle stamp.

Neighbor regression: full war/ + raid + mailbox sweep — the only reds
are the pre-existing beachhead-family failures, verified IDENTICAL
with the branch's changes stashed (same tests fail on the untouched
base). Door-3 refinement found by the tests and fixed in-build: the
battle-path defense read requires the force to stand from the HOME
garrison (a forward-base defense is not a colony defense), and the
at-risk denominator adds back the battle's own billed losses.

- Guard (typecheck 78/zero-new) + vite + live drive owed — heavy-step
  slot not granted. Merges after reinforcement-bin (its parent).
