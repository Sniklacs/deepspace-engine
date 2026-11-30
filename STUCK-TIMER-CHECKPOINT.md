# STUCK-TIMER CHECKPOINT — the Cradle overview row at 0 seconds

**Branch:** `stuck-timer` (from wave-line tip 8d424ed) · **Worktree:** `~/workspace/stuck-timer-wt`
**Status:** COMPLETE — gates green. **NOT POURED.** Coordinator verifies and pours with the owner's word.
**Commits:** daf8b27 (fix) · 103a032 (tests) · a8b13e9 (test typing) · 45e0da5 (seed + drive) (+ this checkpoint)

## The report

Hans, in his laptop browser on a REAL long-lived account (the correction
matters: NOT the stocked Commandermax test account — most likely
Sniklacs on production/Watchers or his Grays colony), saw a row on the
Cradle overview standing at **0 seconds**, never settling. He could not
name the row. The hunt therefore led with legacy/drifted record shapes
from real play — records written by older builds and carried through
many pours — over maxed-account shapes, and audited all five timer
families the board renders: studies, research, expeditions, armory
builds, domain deploys.

## How the hunt ran

A diagnostic battery (scratch, deleted after use — same pattern as the
advance-isolation probe): ~120 record shapes × both of Hans's races
(watchers + grays), each seeded on a stocked `newGame` state, JSON
round-tripped (the persisted shape), advanced 40 days twice, and
classified SETTLED / PARKED / THREW with the throwing stack. The battery
ran three times: on 8d424ed (conviction), on the advance-isolation
branch tip 39f92d2 with an added `publicState` phase (coverage), and on
this branch after the fix (proof).

## Per-family verdicts

### Studies
- Settle clean, no gate: healthy due · legacy kind string · missing kind · string burn · zero scientists left (studies are count-based; no record ties a study to an individual scientist, so "the scientist is gone" is not a gate in this family).
- **THROWS:** a null entry in `state.studies` dies at the loop head (`s.status`, engine.ts:2839 in 8d424ed) and kills the whole advance. → **Covered by advance-isolation** (loop guard; verified SETTLED + publicState-ok on their branch). Not re-fixed here.
- **PARKS:** missing/non-finite `durationMs` or `startedAt` — the due comparison is NaN-false forever. → **NOT covered** (their loop conditions are unchanged). **FIXED here.**

### Research
- Settle clean, no gate: healthy due jobs for **every catalog id** — all plain techs, armory, muster, defense, extraction, spy, space, orbital, gravimetric, revelation rv1, satellite (including an unknown node id), scout-probes — plus ghost leaderId, and a job for an already-researched (maxed) tech.
- **THROWS:** job with an unknown/renamed techId → `getTech` returns undefined and `resolveResearch` derefs `tech.name`. → **Covered by advance-isolation** (per-job catch, "collapsed" fallback; verified there).
- **THROWS:** appointed leader record missing its `history` field → `leader.history.push` dies inside `resolveResearch`. → **Covered by advance-isolation** (same catch; verified there). *Presentation note: this is the throw shape that fits Hans's report best — the board renders the row cleanly (label from the tech, sub-line from the leader) while the server dies behind it, so the frozen board shows a well-formed row ticking to a clean 0.*
- **THROWS:** null entry in `state.leaders` → dies earlier, in `ensureLeaderXp` via `ensureKnowledge`, before any timer loop. → **Covered by advance-isolation** (non-object leaders skipped; verified there).
- **THROWS:** null entry in `state.researchJobs` → dies at the research loop head. → **Covered by advance-isolation** (job guard; verified there).
- **PARKS:** missing/non-finite `durationMs` or `startedAt` (and, in-memory only, a non-finite `timeTokenMs`). → **NOT covered. FIXED here.**

### Expeditions
- Settle clean, no gate: healthy due · unknown zoneId with or without a snapshot (the Nov 23 lost-ground homecoming holds) · ghost escort heroId · missing zoneId.
- **THROWS — the deepest conviction:** a null entry in `state.expeditions` dies at THREE successive sites: `riteSignals`' filter (oracle-rite.ts) first, then the resolve loop's head, then `resolveExpedition`'s own removal filter (with the settle-isolation catch's twin filter behind it). Advance-isolation guarded the first two walks — and the shape **still threw on their branch**, at the removal filter (engine.ts:2929 in their tree), verified empirically. `publicState` (api.ts) derefs entries the same way, so skip-guards alone could never close it. → **NOT covered. FIXED here** (strike-once hygiene, below).
- **PARKS:** missing/non-finite `durationMs` or `startedAt`. → **NOT covered. FIXED here.**

### Armory builds — NO PARK GATE EXISTS in this family
Every shape settles on 8d424ed, confirming and extending the
advance-isolation "already safe" verdict: the family's discipline lives
in `ensureArmory`, not the resolver. Healthy due · unknown family
(settles by granting a tier to a nonexistent family — an over-credit
oddity, field-logged, not a park) · null build value and missing
doneAt/startedAt (consumed by ensureArmory's shape check — silently,
a paid build vanishing without a word; field-logged) · targetTier ≤
current tier · `state.armory` missing entirely (rebuilt) · queued next
tier. **No fix needed and none made.**

### Domain deploys
- Settle clean, no gate: healthy due · unknown/renamed domain (settles with a junk level, a junk deployable program, and "undefined" printed in the Chronicle line — field-logged oddity) · missing startedAt/durationMs (resolves eagerly: the NaN due comparison falls through to resolve) · string-scar programDeploy.
- **THROWS:** `deployablePrograms` stored as a MAP instead of a list (container drift) → `resolveProgramDeploy`'s `push` dies (engine.ts:690) and kills the whole advance. Advance-isolation's probe scarred the deploy RECORD, not its containers — verified still throwing on their branch. → **NOT covered. FIXED here.**

### The amplifier (why the visible row is not necessarily the poison)
One throwing record parks every family behind it in advance order —
proven headlessly (an unknown-tech job froze a healthy study,
expedition, armory build, and deploy in the same save). Because
`loadActiveState` advances unguarded and a throw means the mutated
state is never returned or persisted, the client keeps the last good
state and its countdowns tick to 0 and park. **Hans's 0-second row is
the first timer whose finish passed after the freeze began; it need
not be the poisoned record itself.**

### The display case (family c), settled
`fmtDuration(NaN)` renders the literal text "NaN" (probed directly) —
so a clockless record's OWN row would read "NaN seconds", not
"0 seconds". A clean "0 seconds" is a well-formed finish ≤ now. The
battery found **no well-formed silent skip in any family** — every
well-formed due record settles. Verdict on Hans's row: it was a
frozen-state row (the throw family). The leader-without-`history`
shape fits the presentation best; the expedition-null and
deploy-container shapes fixed here are live candidates on real saves
too. His exact record cannot be inspected from here (no live-save
access) — stated plainly, not guessed.

## The fix (daf8b27 — all in site/src/game/engine.ts)

1. **Unreadable clocks are due.** `clockUnreadable(startedAt, durationMs)`
   (either field missing or non-finite) extends the due condition in the
   studies, research, and expedition loops — the research condition also
   treats a non-finite `timeTokenMs` as unreadable. The record settles
   through its family's own resolution, exactly once (status flip /
   record removal is each resolver's first move), with its normal
   Chronicle line. Healthy records' timing arithmetic is untouched
   (pinned by not-due control tests).
2. **Expedition hygiene.** `ensureExpeditions(state)` runs in advance()'s
   ensure block, before the Daily Rite, the timer migrations, the
   resolve loop, and every other walk: non-object entries are struck
   once, with a counted Chronicle line ("🧹 The Cradle's books struck N
   unreadable expedition record(s)…"). An entry that is not an object
   is not a run and carries nothing readable to lose. This closes all
   three throw sites plus the migrations and publicState at one point —
   the ensureAlliances member-repair precedent.
3. **Deploy container repair.** `resolveProgramDeploy` now repairs its
   landing containers before writing: a non-array `deployablePrograms`
   is rebuilt from its readable string values (or emptied), and a
   non-object `deployedDomains` is reset to the newGame zero shape.
   The deploy lands, exactly once.

**Merge note for the coordinator:** edits 1's loop-condition lines are
the same lines advance-isolation wrapped (research try/catch, studies /
expedition head guards). The changes are orthogonal — this branch
changes WHEN a record is due; theirs changes WHAT HAPPENS when a
resolution throws — and compose in either merge order. Expect a small
textual conflict at the research-loop condition; keep both halves.

## Proof

- **Battery:** convictions above, each with its throwing stack on
  8d424ed; coverage verified shape-by-shape on the advance-isolation
  branch (including the two shapes that still threw there); post-fix
  re-run — every targeted shape SETTLES, and the only remaining throws
  are the five advance-isolation-covered shapes, as designed on this base.
- **Regression:** `site/src/game/stuck-timer.test.ts` — **18/18 pass**
  post-fix; against pristine 8d424ed engine.ts, **12 fail / 6 pass**
  (the 6 passes are the healthy + not-due controls, green on both).
  Exactly-once is asserted (insight, tech lands, completion counts,
  domain levels) across a second advance.
- **Typecheck:** `bun run typecheck` — **GUARD OK, exactly 78 diagnostics**, all baselined.
- **Full suite:** 6070 pass / 3 skip / 21 fail — **zero NEW failing
  names** vs `~/workspace/tools/logs/fails-9c2866a.txt` (the 21 are a
  strict subset of the 31 baseline names; the same 10
  environment-sensitive baseline names sat out as in the
  advance-isolation run). Output kept at `suite-out.txt` in this worktree.
- **Glass:** `site/flow-check/stuck-timer-drive.mjs` + `stuck-timer-seed.mjs`
  — **17/17 checks, 0 page exceptions**, build stamp verified against
  HEAD (45e0da5). The seeded save carries every convicted shape at
  once: on the unfixed build the login dies in advance(); here the
  colony loads, and the Cradle overview stands with exactly one row —
  the healthy chipset study counting down ("Study a Chipset · 4h 59m").
  Readback over the persisted save, after a second full advance:
  clockless study complete (insight paid once), clockless job complete
  (w1 landed once), expedition list scar-free with exactly 1
  completion, drifted deploy landed once (industry 1), healthy armory
  control landed its tier, healthy study untouched, publicState clean.
  Screenshot: `site/flow-check/shots-stuck-timer/01-overview-settled.png`
  (drive log at `drive-out.txt` in this worktree).

## Honest gaps

- **Hans's exact poisoned record is unproven** — no live-save access.
  The conviction is by shape family, every shape reproduced headlessly
  and two of the three uncovered gates also proven on glass. His
  re-grade on the merged build is the closing proof.
- **Neither branch alone closes every convicted gate.** The five throw
  shapes advance-isolation covers still throw on THIS branch (its base
  predates their work); the three gates fixed here still park/throw on
  THEIRS. The merged line needs both.
- The deployablePrograms repair keeps a map-drift's readable string
  values; entries stored in any other shape are dropped (the deploy
  still lands; programs are re-earnable).
- Studies/researchJobs arrays get no strike-once hygiene here (their
  null-entry throws are advance-isolation-covered at the advance
  layer). The residual `pruneCompleted` action-path landmine is
  field-logged with a suggested change, not fixed.
- The glass proof ran the draconians TEST rig (the harness's world),
  not production/Watchers or Grays; the engine paths are
  world-identical and the battery ran both races' fixtures headlessly.

## Field log

Five entries appended 2026-11-23 ~04:14 EDT, each with a SUGGESTED
CHANGE: ghost-tier armory grants · junk-domain deploy landings +
"undefined" in the Chronicle · ensureArmory's silent deletion of
malformed builds · the pruneCompleted action-path landmine · fmtDuration
printing "NaN" (defensive clamp proposed, deliberately not done here —
fmtDuration is game-wide).

## Worktree notes

- Scratch battery (`stuck-timer-scratch.ts`) deleted after use, never
  committed (the copy briefly placed in advance-isolation-wt for the
  coverage run was likewise deleted).
- `site/node_modules` is a symlink into wave3-merge-wt's (gitignored);
  `routeTree.gen.ts` was copied in per the fresh-worktree rule.
- wave3-merge-wt was never touched. **DO NOT POUR from this branch.**
