# ADVANCE-ISOLATION CHECKPOINT — the advance() scar sweep

**Branch:** `advance-isolation` (from wave-line tip 8d424ed) · **Worktree:** `~/workspace/advance-isolation-wt`
**Status:** COMPLETE — gates green. **NOT POURED.** Coordinator verifies and pours with the owner's word.
**Commits:** 690be4b · b9c1b76 · cf5baea · e4665e3 · 1d4eb93 · 5077f55 · fd4e3c3 · b934a80 · 4c7597e (+ this checkpoint)

## The conviction

One shape, three times in one night: a per-record resolver THROWS on a scarred
(malformed) record and takes down a whole read. The expedition fix isolated
expedition settling; the chat fix made `covenantFor` total — and the chat crew
reproduced the sibling case headlessly: `allianceOf` (war/alliances.ts) walked
alliance records unguarded (`.members.some(...)`), it is called from
`resolveShipBuilds` inside `engine.advance()`, and `getState` advances
unguarded — so one scarred alliance in the ACTIVE game killed the player's
ENTIRE state load (client fell back to the founding screen).

The discipline applied everywhere below: **a scarred record is skipped,
repaired, or settled to its honest fallback; the advance completes; healthy
records resolve exactly as before; nothing pays or settles twice.**

## Proof

- **Scar probe (scratch harness, deleted after use):** 61 scar shapes in two
  waves (41 + 20), each applied to a stocked `newGame` state, JSON round-trip,
  advanced 40 days. Wave 1: **21/41 threw** on unfixed code → **0/41** after.
  Wave 2 (written against partially hardened code): 4/20 threw → **0/20** after.
  Final branch: **61/61 shapes settle.**
- **Regression suite:** `site/src/game/advance-isolation.test.ts` —
  **36/36 pass**: allianceOf/memberRole totality (6 scar shapes + healthy
  behavior unchanged), a 26-shape scar battery (advance completes, twice — a
  scar that re-throws on the next read is the original bug), healthy-beside-scar
  exactly-once checks (ship build, research), and the chat crew's full-stack
  repro (scarred alliance in the active game through save → load → advance →
  `publicState`, twice).
- **Typecheck:** `bun run typecheck` — **GUARD OK, exactly 78 diagnostics**,
  all baselined (6 new diagnostics introduced mid-work were found and fixed).
- **Full suite:** 6088 pass / 3 skip / 21 fail — **zero NEW failing names** vs
  `~/workspace/tools/logs/fails-9c2866a.txt` (31 baseline names). 10 baseline
  names did not fail in this run (mail/auth tests sensitive to environment
  config, + 2 UI tests); none of the 21 failing names is new.

## Hardened — every resolver audited, by name

**war/alliances.ts** (690be4b)
- `ensureAlliances` — skips non-object records; **member-entry REPAIR**: members
  filtered to object entries. This is the one repair point every alliance read
  passes through; it closes the whole `.members.some/.find/.map` family,
  including the rallies' sync maps.
- `allianceOf` — total: skips non-object records and records whose members are
  not an array; member test is `m?.colonyId`. Healthy records resolve as before.
- `memberRole` — same guards; honest answer is `null`.
- `resolveAllianceTierBuilds` loop guard; `guestsAt` filter guard;
  `shrinkGuestMirrors` find guard + troopsByType normalize.

**Rallies** (b9c1b76)
- rallies.ts: `ensureRallies` skips non-objects; `advanceRallies` loop guard +
  per-rally try/catch.
- rally-muster.ts: `musterRallies` filter guard; `advanceMusterRallies` loop
  guard + per-rally try/catch (its fx are keyed/idempotent, so retry is safe).

**Oracle / daily / yards / raids census** (cf5baea)
- oracle-rite.ts `riteSignals` — alliance walk now requires an array members +
  object member entries; battle/expedition entry guards.
- daily.ts — the research-availability `.some()` check guards non-object jobs.
- shipyard.ts `buildReady` — **total**: a scarred build is never ready, never
  throws (it was the personal-yard null-entry throw site).
- raids.ts — `raidTroopCount` total; `raidTroopCapacity`/`raidLootCapacity`
  array guards.
- satellites.ts `sweepRaidAlarms` — entry guards.

**Sub-colonies** (e4665e3)
- subcolonies.ts — scar guard after all six `Object.values(wm.known)` loop
  heads; muster-order filter guards in `resolveSubColonyMusters` (non-record
  orders never complete; dropped from the queue when a sibling completes).
- subcolony-defense.ts `ensureSubColonySections` guard.

**Troops / roster / arena / duels** (1d4eb93, b934a80)
- troops.ts `backfillTiers` entry guards; roster counters
  (`rosterCount`/`rosterWeight`/`rosterPower`/`bandCount`/`bandWeight`) count a
  scarred cohort as nothing; cohort prune filters drop scarred entries instead
  of throwing; `advanceTroopHome` muster-completion filters guard entries.
- roster-commit.ts — skips non-object battles and battles whose internal block
  is unreadable (they carry no commit).
- arena.ts — `expireArenaChallenges` guard; `resolveArenaBattles` head guards
  (non-object battle; attacker/defender must be objects) + heroSquad walks
  guarded; `arenaChallengeById` guard.
- duels.ts — the same family: expire guard, `duelChallengeById` guard,
  `resolveDuelBattles` head guards + heroSquad guards.

**Battles** (5077f55, b934a80)
- battle-engine.ts `advanceBattles` — entry guard + per-battle try/catch
  (resolution is idempotent: reports append once, memorials dedupe). A scarred
  battle holds its state and retries next tick; it never pays twice.
- battle-engine.ts `ensureBattles` — the `buildReport` rebuild is isolated per
  battle (a scarred resolved battle gets no rebuilt report — a ledger
  convenience, never a payout); aid callerName backfill uses optional chaining.
- relics.ts `ensureBattleRelicFolds` — entry guard + per-battle catch (its
  stamping is idempotent).
- hero-earn.ts + battle-rewards.ts — per-battle try/catch; the processed/paid
  stamp latches BEFORE processing, so exactly-once survives the catch.
- after-action.ts — `build()` thunk isolated at the raid/rally/battle call
  sites (`file()` stamps first, so a failed build files nothing, never retries).

**engine.ts** (fd4e3c3, b934a80, 4c7597e)
- `ensureForwardBases` skips non-object bases; `ensureLeaderXp` skips
  non-object leaders; `applyLevelUps` loop guard; deed `leaders.some` guard;
  leader walks in the economy multipliers / mentor check / adjutant seed guard
  non-object entries; `heroEarn` leaderGrants `leaders.find` null-safe.
- **Research loop** — non-object job guard + try/catch around `resolveResearch`
  with an honest fallback log line ("collapsed — the Cradle's books couldn't
  reckon it"). Exactly-once is airtight on both paths: `resolveResearch` flips
  the job's status as its first statement, and the ember reward is paid only
  when the status reads "complete" after the try — verified empirically
  (scarred job lands "complete", second advance pays 40 → 40, no growth).
- `resolveResearch`'s own `leaders.find` made null-safe.
- **Studies loop** — non-object guard; the yield is wrapped (status flip
  consumes first; a scarred kind pays no insight).
- **Expedition loop** — non-object entry guard added at the head; the Nov 23
  settle isolation inside was verified standing, untouched.
- `resolveShipBuilds` — per-build isolation in BOTH yards: a build that cannot
  be reckoned (including a classless due build, which would otherwise mint a
  garbage ship) is consumed exactly once by the existing queue-cleanup filter,
  no ship granted, healthy builds beside it complete. Personal yard queue/ships
  arrays normalized before use.
- `advanceRaids` — non-object entries skipped; per-raid try/catch; leaf guards
  on the touchdown branch's `memberNames` spread/join and `shipIds.length`.
- Forward-base loop in advance() — non-object bases skipped; per-base
  try/catch around `advanceForwardBase`.
- Muster-due before/after filters in the troop tick guard non-object orders.

## Already safe — audited, empirically clean on the probe

`resolveExpedition` (the Nov 23 isolation — verified standing) ·
`resolveArmoryBuilds` (null + due-scarred builds) · `resolveForgeTransit`
(null item, scarred transit) · `resolveSanctuaryInAdvance` (ensureSanctuary
sanitizes) · `settleSoloFlight` (bogus record) · `resolveProgramDeploy`
(scarred record) · alliance tier builds (scarred job) · reinforcements null
entry · arena null bout · rally empty record · known-colony empty entry ·
forward-base empty record · study empty entry · `settleRelicBattles` head
(already `!b` + `internal?.` guarded) · `shipName` (worldmap.ts, total by
construction).

## Honest gaps

- **Duel escrow deep-body shapes** are head-guarded only, NOT body-wrapped: a
  resolved duel battle with a scarred attacker deep in the escrow walk can
  still throw. Deliberate — a caught throw mid-escrow could strand escrowed
  stakes silently; for shapes beyond the probed family the loud throw stands
  until the escrow walk itself is made total.
- **Muster-rally deep pledge walks** rely on the per-rally catch (fx are
  keyed/idempotent, so a retry settles cleanly).
- **Raid warning duplicate (narrow):** a throw after the `raidWarnings` push
  but before the status flip could duplicate one warning on the next tick.
  Leaf guards cover the probed family (rosters, ship lists, troop tallies).
- **Permanently scarred battles** (unreadable internals) stay "active" and
  retry each advance: they never resolve, never pay, and log one error line
  per state load until the record is repaired by hand. Same for relic-fold
  stamps on unreadable battles.
- **Action-path walkers are out of scope:** `.members.*` walks in api.ts /
  alliance-transact.ts / chat-server.ts (beyond the chat crew's covenantFor)
  throw per-ACTION, not per-state-load. Field-logged with a SUGGESTED CHANGE
  for a follow-up sweep.
- **riteSignals still duplicates allianceOf's walk** in oracle-rite.ts (now
  independently guarded). Field-logged: share one walker so the next scar
  shape is fixed in exactly one place.

## Worktree notes

- Scratch probes (`scar-probe.ts`, `scar-probe2.ts`) were deleted, never
  committed. Full suite output kept at `~/workspace/advance-isolation-wt/suite-out.txt`.
- `site/node_modules` in this worktree is a **symlink** into
  wave3-merge-wt's node_modules (read-only use; gitignored, not committed).
  Remove it before merging if it confuses tooling.
- `routeTree.gen.ts` was copied into site/src per the fresh-worktree rule.
- **DO NOT POUR from this branch.** Coordinator verifies and pours with the
  owner's word.
