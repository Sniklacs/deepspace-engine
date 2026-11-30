# CODEX REBALANCE — CHECKPOINT

**Order:** Hans, Nov 25 2026 ~21:24 EST — CUT CODEX COSTS IN HALF (rounding:
half rounded UP, ceil(cost/2), nothing becomes free) and REWARD CODICES MORE
(expedition clean-return payout DOUBLES). Third move added ~21:26 EST: THE
DAILIES PAY 10 CODICES A DAY. No partial measures.
**Worktree:** ~/workspace/codex-rebalance-wt · branch `codex-rebalance` ·
base wave3-merge-wt HEAD 94dca8d. **Nothing merged, nothing poured.**
**Map used:** ~/workspace/codex-audit-2026-11-25.md — every location verified
in code before editing; full-tree grep sweep run for anything it missed.

## Commits (on 94dca8d)

| Commit | Family |
|---|---|
| 11dd3a9 | Research — all 63 nodes halved |
| 988d38f | Building tiers — base table halved |
| 894de0d | Satellite stages + scout tech (+UI mirrors) + Sanctuary research |
| e16cd39 | Faucet — expedition payout doubled |
| ddfbd5a | Dailies — 10 codices/day on the daily claim |
| (this file) | Checkpoint |

## Before / after totals

### Research (site/src/game/research.ts) — 1,111 → 568
All 63 literal `codicesCost` values halved in place (ceil). Per line:
- Main tree (5 domains × 4): 260 → 135 (ladder 4/8/15/25 → 2/4/8/13)
- Armory (hub + 5 unlocks + Plasma Refinement): 76 → 38 (6→3, 12→6, 10→5)
- Muster tiers: 48 → 25 (8/15/25 → 4/8/13)
- Defense Systems I–V: 92 → 47 (ladder → 2/4/8/13/20)
- Extraction I–IV: 52 → 27
- Spy / Hacking: 152 → 77 (ladder → 2/4/8/13/20/30)
- Space Training: 152 → 77
- Orbital I–IV: 52 → 27
- Gravimetrics I–V: 92 → 47
- Revelation chain (rv1–rv3): 135 → 68 (30/45/60 → 15/23/30)
- `CODX_PER_INDEX` mirror [4,8,15,25] → [2,4,8,13] (exported, currently
  unused elsewhere — halved so it can't state a stale price later).
- Every charge site in engine.ts / ResearchViews.tsx / comms.ts reads
  `codicesCost` from these tables — no per-site chasing needed or done.

### Building tiers (site/src/game/building-tiers.ts) — ≈3,056 → 1,553
Halved at the SOURCE table per the brief: `BUILDING_BASE_COST.codices`,
ceil(base/2); `tierStepCost` derives every step as round(base × [1, 2.5, 6, 14]).
- Bases: cradle 8→4 · lab 20→10 · barracks 6→3 · forge 8→4 · armory 8→4 ·
  exploration 10→5 · logistics 8→4 · sanctuary 15→8 · arena 5→3 ·
  probes 12→6 · alliance-hall 20→10 · ship-factory 10→5.
- Cradle ladder: **8/20/48/112 → 4/10/24/56** (exactly the struck numbers).
- NOTE (by construction, not a deviation): for odd bases (Sanctuary 15→8,
  Arena 5→3, Barracks 6→3) the upper steps land slightly above a per-step
  ceil-halving (Sanctuary ladder 353 → 188 rather than 177). Halving the
  source table is what the brief prescribed; the Cradle matches exactly.

### Satellite stages (site/src/game/satellites.ts) — 27 → 14 per satellite
SAT_STAGE_COST codices 4/8/15 → 2/4/8. Charged via satelliteTechFor →
codicesCost passthrough (OperationsRoom reads it).

### Scout tech (site/src/game/worldmap.ts) — 10 → 5
`SCOUT_TECH_CODICES` 10 → 5; engine charges the constant. Its hard-coded UI
mirrors in components/ResearchViews.tsx updated to match (label "10 📜" → "5 📜",
CodicesLedgerLine cost={10} → {5}, afford check < 10 → < 5, "Needs 10 📜" string
→ 5) so the card states the charged price.

### Sanctuary research (site/src/game/war/sanctuary.ts) — 92 → 47 per track
`SANCTUARY_CONFIG.researchCodices` [4, 8, 15, 25, 40] → [2, 4, 8, 13, 20].

### The faucet (site/src/game/engine.ts + site-yields.ts) — DOUBLED
`gotCodex *= 2` after the risk/deep formula (engine.ts ~4016). Per site:
starter (Outer Ruins) 1 → **2**; mid sites 2 → 4; Shattered Academies 3 → 6;
deepest (Quantum Facility, Super-Collider, Dark-Matter Observatory) 4 → **8**.
site-yields.ts mirror doubled identically so the site card states the true
payout. Season event `codex_recovered` and leader `codicesEarned` read
gotCodex downstream — they follow automatically.
NOT touched, per brief: one-time awards (deeds +15 lifetime, prologue +1,
seeded market listing Codex ×1 / 45 embers). The breakthrough refund
(max(1, floor(cost/3)), engine.ts ~3501) is derived from the node cost, so
it shrinks with the halved costs on its own — no edit needed or made.

### Dailies (site/src/game/daily.ts + game/api.ts) — 0 → 10/day
Daily claim surfaces found: exactly ONE claim path — `claimDaily` in
game/daily.ts (TD3 "one claim button", exposed by the claimDailyRewardFn
endpoint in api.ts). The season pass / daily rite surfaces pay no claim of
their own. The 10 lands on claimDaily, in the module's own schedule shape:
- `DAILY_CONFIG.codicesPerItem: 2`, `bonusCodices: 2`, `maxCodicesPerDay: 10`
  (4 items × 2 + 2 completion bonus = exactly 10 on a cleared day).
- Paid inside claimItem/claimBonus on the SAME fresh-Scrip-grant gate as
  supplies — idempotent, banked days pay theirs exactly once, a retried
  claim never double-pays. Increments `state.codices` and
  `state.totalCodicesEarned` (earned codices, like the faucet's).
- `ClaimGrant.codices` added; the api.ts claim endpoint's inline granted
  type updated to carry it. No component reads granted fields by name, so
  no UI change was forced; the Devotion panel reads state.
- Mirror updated: `MIN_RESEARCH_CODICES` 4 → 2 (it mirrors "research.ts
  cheapest project (w1/a1)", which is now 2; it gates whether the
  research_complete daily item can appear).

## Ambiguities — listed, not guessed

1. **REVELATION_STAGE3_DEED_CODICES = 20 (engine.ts:2124)** — NOT a price
   and NOT a payout: a silent gate threshold (codicesEarnedByDeeds ≥ 20 for
   Revelation stage 3). Left untouched. WORSE: it appears UNREACHABLE —
   the counter is fed only by awardDeed and all codex deeds total 15.
   Field-logged (2026-11-25 ~21:35 EST entry). Hans's strike needed:
   lower the threshold or add codex deeds.
2. **Oracle donations (api.ts:3269, oracles.ts FAVOR_PER_CODEX = 2)** —
   exchange rate, not a price. Untouched, per brief.
3. **Daily codices split** — Hans said "10 codices a day"; the module's
   house pattern is per-item + bonus (Scrip 30/+80, supplies 250/+1000),
   so it landed 2/item + 2/bonus. A cleared day pays exactly 10 either
   way; if Hans wants all 10 on the completion bonus only, it's a
   two-number change in DAILY_CONFIG.

## Sweep for audit misses

Full-tree grep for codex/codices across site/src. Everything found is one
of: the tables above; passthrough reads of codicesCost (engine charge
sites, ResearchViews, CircuitPage, comms.ts nextCost, officer-course.ts);
affordability displays reading the same tables (BuildingTierCard,
SanctuaryTab, CommandOverview); the vault/market stack (transfer, no mint);
balance fields (codices: 0 inits, census/valuation/debrief reporting);
i18n strings (no hard-coded prices — the one numeric hit is a Circuit
score formula, not a price); test files. **No missed sink or faucet found.**
The only hard-coded price mirror anywhere was the scout-tech UI (fixed).

## UNVERIFIED — owed under the memory gate

Memory gate held all run (available ~380 MB–1,033 MB, host balloon): **no
typecheck, no tests, no build, no drive were run.** Owed when memory holds
above ~1.5 GB:
- Typecheck guard: must return exactly 78 / zero new. (api.ts inline grant
  type and ClaimGrant were kept in lockstep by hand — the guard proves it.)
- Test suites that pin old numbers and WILL need updating to the struck
  numbers: game/building-tiers.test.ts, game/daily.test.ts,
  game/defense-systems.test.ts, game/muster-tiers.test.ts,
  game/orbital-research.test.ts, game/relic-cores.test.ts,
  game/satellites-alarm.test.ts, game/site-yields.test.ts,
  game/spy-research.test.ts, game/supplies.test.ts,
  game/war/sanctuary.test.ts. Tests were NOT edited — the verification
  pass updates them against the new tables, never the reverse.
- A live drive: buy a research node at the new price, tier the Cradle
  8→4, run a clean starter expedition and see +2, claim a cleared daily
  and see +10 codices in the grant.

## Surfaces covered vs not

COVERED: research tree (all 10 lines), building tier curve (all 12
buildings, all 48 steps), satellite stages, scout tech (+ UI), Sanctuary
research, expedition faucet (+ site card), daily claim (+ API grant type).
NOT COVERED (deliberately): Oracle donation rate; one-time awards (deeds,
prologue, market listing); Revelation deed-codices gate (ambiguity #1);
test files (owed, above); translations of the one changed en string
("Needs 5 📜 Codices…" is the en fallback literal in ResearchViews.tsx —
other locales key off it as before).
