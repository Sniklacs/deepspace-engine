# TIMER RE-HUNT CHECKPOINT — the times still stuck at zero on Hans's own save

**Branch:** `timer-rehunt` (from wave-line tip 2cd8665) · **Worktree:** `~/workspace/timer2-wt`
**Status:** FIXED + FULLY GATED — pour pending coordinator release.
**Commits:** 0fa848a (fix) · 3117510 (tests) (+ this checkpoint)
**Fixed HEAD:** 3117510

## The report

Hans, live on production (Nephilim world), build c225dac — which
CONTAINS the first hunt's clock-skew fix (9bc0ab1) — at 21:44 EST,
Nov 23 2026: "the times did not get fucking fixed — they're still
stuck at zeros." At 21:50 he made it a direct order: "Please fix the
times — get the times down at least."

## Why the first proof missed it (the honest core of this hunt)

The first hunt's repro shape was a **healthy save with a poisoned
tick**: sound records, `lastTick` a week ahead. Its fix ungated
settlement for that shape, and its battery proved that shape heals.
Hans's save carries a different poison — **in the records, not the
tick** — so the gate fix never gets a chance to matter on his reads:

- `getState` calls `engine.advance(...)` **bare** and returns
  `publicState(active)` **bare** (api.ts). The four post-advance
  sweeps beside them are all try/catch-guarded; advance and the view
  are the only unguarded throw points on the read path.
- One throw anywhere on that path kills the read. The client's
  standing refresh **keeps its last good state** (the discipline is
  named in advance's own settle-isolation comment), so the player
  goes on rendering and navigating a state in which every long-due
  countdown honestly reads **0 seconds** — forever, because every
  reload re-runs the same poisoned advance. The game looks alive;
  the timers can never settle. That is his exact symptom, including
  "any of it": the throw sits in advance's PREAMBLE (or in the view
  behind it), before any family's resolver runs.

## The reproduced save shape

A long-lived save carrying **scarred records** — a null where an
older build's write went wrong (the proven production scar family:
expedition hygiene, the deployablePrograms map-drift, the alliance
scars were all this family) — inside containers the read path walked
unguarded. Reproduced by three systematic sweeps over a stocked
Nephilim save (112 top-level fields × scar set; per-entry scars among
healthy records; nested scars inside composite records), then pinned
in `site/src/game/timer-rehunt.test.ts`: **13 tests, 0 pass pre-fix,
13 pass post-fix.**

The convicted walks (each independently fatal to the read):

| Scar | Throw site | Path position |
|---|---|---|
| `beachheads` entry null/string | `ensureBeachheads` (engine.ts) reads `bh.bunkers` | preamble |
| `beachheads[0].bunkers` entry null/string | `ensureBeachheads` size-stamp loop | preamble |
| `beachheads[0].columns` entry null | `advanceBeachhead` filter (`c.arriveAt`), war/beachheads.ts | resolver section |
| `earnedHeroes` entry null | `ensureHeroGear` hero-id map | preamble |
| `prologue.heroes` entry null | `ensureHeroGear` hero-id map | preamble |
| `heroDeeds` entry null | `recordDeedId` via `deedCompleted` (hero-earn.ts) | preamble path |
| `battles` entry null | `battlePublicView` via `publicState` (api.ts) | the view itself |
| `worldMap.known` null/missing | `resolveSubColonies` `Object.values` (subcolonies.ts) — `ensureWorldMap` repaired every sibling field but never `known` | resolver section |
| `deployedDomains` null | `energyCapacity` via `ensureReTime` — the legacy backfill read it before any coercion | preamble |
| `studies` container drifted to a map | advance's study loop "not iterable" — `ensureKnowledge` coerced `researchJobs` but never `studies` | resolver section |
| `mailbox` container drifted off-array | `sendMail` `box.unshift` via the Daily Rite's day-turn delivery — `ensureMailbox` only checked falsy | reconcile section |

Which single scar is on Hans's actual save cannot be known from
here (no live-save access — same honest limit as the first hunt).
It does not need to be: every candidate produces his exact symptom,
his save is months old and heavily played (beachhead standing,
heroes earned in live play Nov 23, battles fought, a world map with
history), and the fix closes the whole family at once. Ruled out on
evidence: healthy creation (first hunt's 66-check battery), the
tick-skew shape (fixed, re-proven below), jobs stamped in the future
under a skewed clock (their remaining reads LARGE, not 0, and they
settle when real time catches up), unknown-tech research jobs and
unknown-zone expeditions (both settle through settle isolation —
verified in the composite sweep), satellite climbs (resolveResearch
flips status first and routes sat techs explicitly), and the
getState post-advance sweeps (all four are catch-guarded).

## The fix (0fa848a — at the owning ensures, the scar-sweep discipline)

A scarred record is struck, skipped, or repaired to its honest
fallback **at the ensure that owns its container** — never at the
reader, so every path (read, action, census) inherits the repair:

- **engine.ts `ensureBeachheads`**: non-object list entries struck
  with a Cradle log line (the ensureExpeditions pattern); bunker and
  column entries filtered to objects before their walks.
- **engine.ts `ensureHeroGear`**: both hero-id maps read through
  object filters over array-checked ledgers.
- **hero-earn.ts `ensureHeroEarn`**: non-object entries struck from
  `heroDeeds` and `earnedHeroes` (readable records untouched — the
  ledgers stay append-only for everything that is a record).
- **mailbox.ts `ensureMailbox`**: a non-array box is unreadable as a
  box and starts empty (was: falsy check only).
- **worldmap.ts `ensureWorldMap`**: `known` repaired to `{}` when
  missing/null/not a plain object — the one sibling field the ensure
  never repaired.
- **engine.ts `ensureReTime`**: `deployedDomains` coerced before
  `energyCapacity` reads it (resolveProgramDeploy's own fallback);
  `energyCapacity` also reads it optionally, for every other caller.
- **engine.ts `ensureKnowledge`**: `studies` coerced to `[]` when
  not an array, beside the `researchJobs` coercion that was already
  there.
- **api.ts `publicState`**: non-object battle entries filtered
  before `battlePublicView`.

## Regression evidence

- **timer-rehunt.test.ts: 13/13 post-fix, 0/13 pre-fix** — his whole
  shape at once (all scars + a skewed tick: settles every family,
  exactly once, scars struck), one test per scar family, and the
  economy guard: scars + skew pays **no passive income** for time
  that never passed.
- **Timer-family set: 184 pass / 0 fail** (timer-zero, timer-rehunt,
  stuck-timer, advance-isolation, expedition-bill, expedition-settle,
  expedition-landings, lab-progress, lab-ledger, command-overview,
  time-token-confirm, time-token-lock, run-time) — the first hunt's
  164 do not regress.
- **Sweeps re-run post-fix: 0 throw sites** across the per-entry,
  composite, and nested batteries (were 6 + 4 convicted sites).
- **Full suite: 6240 pass / 3 skip / 26 fail.** Against
  `fails-9c2866a.txt`: every failure is either in the baseline or one
  of the 5 stale source pins the first hunt identified (small-wires
  ×2, turret-slice-2 ×2, walkthroughs ×1) — and those 5 were re-proven
  **byte-identical on the pristine 2cd8665 tree** (same 3 files, same
  5 names, fix absent). **Zero new failures.** Output kept at
  `suite-out.txt` in this worktree.
- **Typecheck, exactly 78, three ways:** (1) `bun run typecheck` —
  TYPECHECK-GUARD: OK, 78 baselined diagnostics, 0 undefined
  identifiers, exit 0 (`typecheck-out.txt`); (2) direct
  `./node_modules/.bin/tsc -p tsconfig.typecheck.json --noEmit` —
  exactly 78 `error TS` lines (`tsc-direct.txt`); (3) the per-code
  profile (TS2339×30 TS2345×9 TS2769×3 TS2322×9 TS6133×9 TS2741×5
  TS2739×3 TS18048×2 TS2367×2 TS7053×2 TS2307×1 TS2353×1 TS2820×1
  TS7006×1) is identical to the standing baseline profile, and the
  undefined family (TS2304/2552/2551) counts 0 both ways.

## Honest gaps

- **Hans's exact scar is unproven — no live-save access.** The
  conviction is by shape and by family: his symptom is reproduced
  exactly, by eleven independent shapes his save plausibly carries,
  and by no shape outside this family. His first read on the poured
  build is the closing proof: the advance completes, due timers
  settle on sight, and the struck scars are announced in his colony
  log (the beachhead strike logs; the ledger strikes ride the next
  persisting touch into the save itself).
- **Whole-field primitive replacement remains fatal** (e.g.
  `resources` itself holding a string): the remaining whole-field
  sweep sites are all of that one kind. A save blob is written only
  by this server's own writers, which always write those fields as
  objects — that shape is wholesale corruption, not the scar family,
  and hardening every ensure against it is a separate, larger sweep.
  Named, not hidden.
- **The failure was silent for a day.** When advance or publicState
  throws, getState dies and the client quietly keeps its last good
  state — nothing on either side names the wound. Field-logged with
  a suggested change (a loud, named server log on read-path throw:
  account + first frame), not built here — this fix removes the
  known causes; the alarm is a separate decision for Hans to grade.

## Worktree notes

- `site/node_modules` is a symlink into wave3-merge-wt's (gitignored);
  `routeTree.gen.ts` was copied in per the fresh-worktree rule.
  wave3-merge-wt was never touched. Scratch sweep probes were deleted
  after use, never committed; their evidence is summarized above and
  the convicted shapes are pinned in timer-rehunt.test.ts.
- **POUR: HELD for the coordinator's release** (first among the held
  pours; pours never collide). On release: merge to wave-line, the
  standing recipe, stamps verified per world, DONE line.

## POUR RECORD — RELEASED + POURED (Nov 24 2026)

- **Merged:** `timer-rehunt` → wave-line as **94a48eb** (clean ort
  merge, no conflicts at the seam; fix files engine.ts / api.ts /
  hero-earn.ts / mailbox.ts / worldmap.ts + timer-rehunt.test.ts).
- **Re-gate on the merged tree:** typecheck EXACTLY 78 three ways
  (guard OK, 0 undefined · direct tsc 78 `error TS` lines · per-code
  profile identical to baseline, undefined family 0). Timer-rehunt
  regression **13/13**; timer families **184 pass / 0 fail**. Full
  suite 6232 pass / 3 skip / 34 fail — every fail inside the union of
  `fails-9c2866a.txt` and the branch's proven 26 (the +8 are standing
  baseline fails on the moved wave-line tip, incl. the Operations
  fold's own tree) — **zero new failures from the merge**.
- **Fleet uniform on 94a48eb, fail=0.** Per-world /api/health
  serverBuild stamps, verified leg by leg before the next build:
  TEST (draconians) 94a48eb — status down/database, the known
  Neon-side fault, stamp landed as ordered; settings neutralized
  and restored, GET-verified · Production (watchers) 94a48eb, up ·
  Grays 94a48eb, up · Nephilim 94a48eb, up · Annunaki 94a48eb, up ·
  Ashtar 94a48eb, up.
- **DONE 2026-11-24T04:39:16Z.** Hans's closing proof stands as the
  checkpoint names it: his first read on this build — the advance
  completes, due timers settle on sight, struck scars announced in
  the colony log.
- Process note: two runtime restarts interrupted background
  verifications mid-pour (a direct-tsc count and the first Grays
  build). Both were recovered from evidence before proceeding — the
  tsc count re-run to a file (78), and the Grays build proven not to
  have taken effect (.vercel/output still carried the production
  build's timestamps) before being re-run clean; no leg was ever
  deployed from an unverified output.
