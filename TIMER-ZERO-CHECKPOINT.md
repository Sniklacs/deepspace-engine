# TIMER-ZERO CHECKPOINT — every countdown standing at 0 seconds

**Branch:** `timer-zero-fix` (from wave-line tip 50d24c2) · **Worktree:** `~/workspace/timer-wt`
**Status:** COMPLETE — gates green. **NOT POURED.** Coordinator routes the pour.
**Commits:** dfc2d4b (fix) · 8c4e72d (tests) (+ this checkpoint)
**Fixed HEAD:** 8c4e72d

## The report

Hans, live on the Nephilim world from the PC app (build 1d41ded,
Nov 23 2026, 19:18 EST): countdowns on explorations and research —
"or any of it" — all read **0 seconds**, standing there while the rest
of the game renders and plays. This is the second timer freeze reported
today; the morning patch (5619d38) carried the stuck-timer +
advance-isolation fixes, so the hunt led with what those sweeps did
NOT cover.

## What was ruled out first (with evidence)

- **Creation is healthy.** An all-race battery (fresh stocked states,
  all six races, timers started through the REAL paths —
  launchExpedition, beginResearch, deployProgram, hand-built study)
  ran 66 checks clean on this tree: jobs are born with real durations
  (expeditions ~11 min, deploys 4 h, research per catalog), count down
  mid-run through the client's own math (researchProgress /
  startedAt + durationMs − now), and settle past due. The lead
  suspicion — a shared creation path writing durationMs = 0 — is
  FALSE on this tree.
- **The display math is honest.** Every countdown surface
  (ResearchViews leader card + ResearchProgress, the expedition cards
  in play.tsx, CradleOverview TimerRow, Lab StudyProgress /
  DeployProgress) renders `max(0, startedAt + durationMs − now)` from
  the record's own stamps; publicState ships those stamps whole. A
  standing "0 seconds" therefore means the record is DUE and
  UNSETTLED in the state the client holds — a settlement failure, not
  a rendering one.
- **The morning patch's families stay fixed.** stuck-timer +
  advance-isolation suites green on this tree (below); their shapes
  were not re-convicted.

## Root cause (one paragraph)

`advance()` carried a clock-skew gate: when the save's `lastTick`
stands at or ahead of the server's `now`, advance snapped the tick,
ran the two once-only timer migrations, and **returned — before every
timer resolver in its body**. Studies, research projects, the
officer's course, sanctuary stays, building-tier builds, expeditions,
program deploys, weapon builds, ship builds, raids, sub-colony
timers: on a skewed save NONE of them could ever settle, while
everything above the gate (the ensures and reconciles) ran normally —
so the colony looked alive and every countdown that came due parked
at exactly 0. The amplifier is the read path: getState advances a
fresh copy of the persisted save and (outside one adjutant case)
never persists the result, so the gate's snap never landed in the
save — the poisoned tick met every read fresh and the board could
never heal itself. Any write that leaves a save's tick ahead of the
serving instance's clock arms the trap: the fleet is six separate
deployments, saves are advanced by whichever instance serves the
request, and a tick written by a clock ahead of the next serving
instance's is all it takes.

## The repro (before the fix)

`site/src/game/timer-zero.test.ts`, seeded shape: a stocked Nephilim
state carrying one healthy in-flight timer per family (expedition,
research job, study, program deploy — 1 h durations), with
`lastTick` set 7 days ahead of the advance's `now`.

- Pre-fix: **2 of 6 tests fail** — the skewed advance settles NOTHING
  (expedition still "out", job still "researching", study still
  "studying", deploy still standing; every client surface reads
  remaining = 0). A standalone gate probe showed the same split:
  control tick settles all, skewed tick settles none.
- Post-fix: **6/6 pass** (below).

## The fix (dfc2d4b — engine.ts, the gate only)

Settlement is bookkeeping, not accrual — the gate conflated them.

1. **Strict skew (`lastTick > now`) no longer returns.** The advance
   runs its full body with the accrual span clamped to zero
   (`elapsedMs = 0`): due timers settle exactly once, mid-flight
   timers keep counting, and no passive income/decay is paid for time
   that never passed on this clock. (The body's elapsed-linear
   consumers are exactly three — supply gain, corruption clear,
   attention decay — all no-ops at 0; regenEnergy already clamps its
   own span; the RE-TIME migrations keep their standing place AFTER
   the resolvers at the end of advance, never before them, so a due
   run settles instead of being re-based.)
2. **The same-tick case (`lastTick === now`) keeps its fast return,
   deliberately.** That state was already advanced at this very tick,
   so nothing can be due that the advancing pass did not settle — and
   the broad form of this fix (run the body at same tick too) was
   tried first and CONVICTED by the suite: building-tier resolution
   landing inside a launch's internal advance repriced the launch's
   demand (+1,800 supplies on the bill test's grown colony), breaking
   expedition-bill ×2 and launch-pad ×1. Advance-then-act at one tick
   must keep its pre-advance prices; those three tests are the pin,
   and they are green again on the narrowed fix.

## Surfaces covered (Surface Coverage Law)

Every resolver that sat behind the gate — all settle on a skewed
advance now: **studies · research projects (+ officer's course
progression) · sanctuary stays/research · building-tier builds
(colony + alliance) · expeditions · program deploys · armory weapon
builds · ship builds · raids (in_transit → landed → returning →
done) · sub-colony setups, kitty upkeep, defections** — and every
post-gate section after them in advance's body. The client surfaces
that render these (Cradle overview rows, expedition cards, Lab
research/study/deploy bars, leader cards, Circuit raid ETAs) all read
the same records, so the fix reaches each of them; no display code
changed. Families that resolve in the pre-gate ensure block (turret
packs, armory tier builds via ensureArmory) were never gated and are
unchanged. **Named gap:** none among timed families — the gate was
the single choke point and every post-gate resolver is downstream of
the one-line clamp.

## Gates

- **Regression:** timer-zero.test.ts 6/6 post-fix (2 fail pre-fix).
  Timer-family set on the final tree (timer-zero, stuck-timer,
  advance-isolation, expedition-bill, launch-pad, expedition-settle,
  expedition-landings, lab-progress, lab-ledger, command-overview,
  time-token-confirm): **164 pass / 0 fail**.
- **Full suite:** 6203 pass / 3 skip / 32 fail — every failing name is
  either in the known baseline `~/workspace/tools/logs/fails-9c2866a.txt`
  (27; the environment-sensitive subset varies run to run, as the
  stuck-timer run also recorded) or one of 5 stale source pins
  (small-wires ×2, turret-slice-2 ×2, walkthroughs ×1) proven
  **byte-identical on the pristine 50d24c2 tree** (same 5 files run
  with the fix stashed: same 5 names). **Zero new failures.**
  Output kept at `suite-out2.txt` in this worktree.
- **Typecheck, exactly 78, three ways:** (1) `bun run typecheck` —
  TYPECHECK-GUARD: OK, 78 baselined diagnostics, 0 undefined
  identifiers, exit 0 (`typecheck-out.txt`); (2) direct
  `./node_modules/.bin/tsc -p tsconfig.typecheck.json --noEmit` — 78
  `error TS` lines; (3) the guard's per-code profile
  (TS2339×30 TS2345×9 TS2769×3 TS2322×9 TS6133×9 TS2741×5 TS2739×3
  TS18048×2 TS2367×2 TS7053×2 TS2307×1 TS2353×1 TS2820×1 TS7006×1)
  is identical to the standing baseline profile, and the direct-tsc
  undefined-family count (TS2304/2552/2551) is 0. One trap met and
  fixed en route: the first guard run failed on THIS branch's test
  file (`toBeGreaterThanOrEqual` is not on the guard's Matchers
  surface — the same trap the sweep crew hit); rewritten in the house
  matcher form before the passing runs above.

## Honest gaps

- **Hans's exact save is unproven — no live-save access.** The
  conviction is by shape: the skewed-tick shape reproduces his exact
  presentation (every family at 0, game otherwise alive, persistent
  across reads) and no other shape on this tree does — healthy
  creation counts down (66-check battery), the morning patch's
  throw/park shapes settle (their suites), and the display math is
  honest. The write that put his tick ahead is not identifiable from
  here; candidates are any cross-instance clock skew between the six
  world deployments or a restored/skewed write. His re-grade on the
  poured build is the closing proof: on a skewed save the board now
  heals on the first read — due timers settle on sight.
- The fix heals at the advance layer; it does not persist on read.
  A skewed save re-runs the (now harmless) skewed path per read until
  any persisting action lands — correct results every read, at the
  cost of the full advance body per read, which is what a normal
  read already pays. Field-logged as a suggested change (persist when
  a read settles something), not built here.

## Worktree notes

- `site/node_modules` is a symlink into wave3-merge-wt's (gitignored);
  `routeTree.gen.ts` was copied in per the fresh-worktree rule.
  wave3-merge-wt was never touched. **DO NOT POUR from this branch** —
  coordinator routes it (the rooms-integration pour sequencing owns
  wave-line merges).
- Scratch batteries/probes were deleted after use, never committed;
  the evidence they produced is summarized above and pinned in
  timer-zero.test.ts.
- One typecheck run was lost to a runtime restart mid-gate (no
  result); the gate was re-run from scratch and passed — the lost run
  is not counted in the evidence above.
