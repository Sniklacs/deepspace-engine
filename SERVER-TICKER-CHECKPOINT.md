# SERVER TICKER — CHECKPOINT

**Branch:** `server-ticker`, tip `3721650`
**Worktree:** `~/workspace/server-ticker-wt`
**Base:** `strike-notifications` tip `212901a` (the notifications pipe)
**Built:** Nov 24 2026, on Hans's order — "Build the pipe now, ticker right behind it."
**Map followed:** `~/workspace/SERVER-TICKER-AUDIT.md` — its recommendations were taken as the build spec (P-T1 cadence 5 min as caller config · P-T2 strikes-only scope · P-T3 outbox drain as a requirement).
**POUR: HELD** for the coordinator's release — this pour follows the pipe's pour.

**Did the pipe branch move under this build? NO.** At the final gate,
`strike-notifications` is still `212901a` and is fully contained in
`server-ticker` (merge-base check: ancestor — nothing to merge). If a
suppression commit lands on the pipe branch after this checkpoint, it
merges cleanly ahead of the pour: the ticker touches none of the
pipe's files.

Commits:
- `a00e141` — the sweep + the fail-closed `/api/tick` route + both host wirings
- `9c78930` — the proof legs (20 tests across ticker + route)
- `02c178d` — typecheck hygiene back to exactly 78
- `3721650` — the HTTP rig drive (the record of the live-surface proof)

---

## 1. THE ROUTE — one more intercepted path, the raid shape exactly

- `POST /api/tick` (`TICK_PATH` in `src/game/tick-route.ts`), intercepted
  in `vercel-entry.ts` and `serve.ts` beside the raid-hit block, POST
  only (405 otherwise), JSON summary out.
- **Fail-closed, the `RAID_SHARED_SECRET` pattern verbatim:** no
  `TICK_SECRET` configured → **503 `secret_not_configured`**; mismatch →
  **403 `invalid_secret`**. On either failure the sweep NEVER runs —
  proven against a real store holding a due colony: zero writes, no
  strike filed.
- **Caller-agnostic:** anything presenting the secret may tick. The
  secret is accepted in the JSON body (`{secret}`, the raid endpoints'
  convention) or as an `Authorization: Bearer` header (a header-only
  cron's shape). Both proven.
- **Cadence-free:** the route holds no schedule. The 5-minute beat
  (audit P-T1) lives with the caller; the coordinator stands up the
  cron after the pour — not part of this deliverable.
- A dark world answers **503 with `dark: true`**; a sweep failure
  answers 500. Never a hollow 200.

## 2. THE SECRET — per world, deployment env only

- `TICK_SECRET` installed via the Vercel API (the pipe crew's VAPID
  pattern: surrogate credential, team scope, POST `/v10/projects/{id}/env`,
  type `encrypted`, target `production`) into all six projects:
  `the-unbound` · `the-unbound-draconians` · `the-unbound-grays` ·
  `the-unbound-nephilim` · `the-unbound-anunnaki` · `the-unbound-ashtar`.
- **A distinct secret per world**, generated in-process at install
  time. Values were never printed, logged, committed, or written to
  any file. Presence **verified BY NAME** in all six projects after
  install (GET env list). Like the VAPID vars, each takes effect on
  that world's NEXT deployment — which is this build's pour.
- The rig used a throwaway secret held in-process only (no file);
  `site/.gitignore` covers `.env.local` regardless.

## 3. THE SWEEP — scan, pure-read screen, advance only the due

`runServerTick` (`src/game/ticker.ts`):

1. **Scan** — one `loadAllSaves()` (the census precedent).
2. **Screen** — `strikeDueReasons(state, now)`, a pure read over the
   persisted state (it runs `ensureChorusStrikes`, a normalizing
   backfill, over the scanned copy only — nothing the screen touches
   is written back):
   - **filing** — `strikeFilingDue`, a read-only replica of
     `raiseChorusStrike`'s five gates, in the engine's own order and
     over the engine's own helpers: race + `gameId` set · no standing
     strike · 7-day cooldown from the last strike's `landsAt` ·
     `!isCleansed(state, now)` · `strikePressure(state) ≥ 120`, with
     the garrison term in its exact conditional shape (today
     `MIN_GARRISON_WEIGHT` is 0, so the term is inert — the replica
     carries it anyway, so the day it stops being 0 the screen and
     the engine still agree). The audit's construction holds because
     Hook A runs before the accrual block and pressure rises only
     inside resolvers: the persisted state the screen reads is the
     state the advance's Hook A will see.
   - **touchdown** — a standing strike `inbound` with `now ≥ landsAt`.
   - **settlement** — a standing strike `landed` whose battle is
     resolved, **or active with its fixed wall-clock end reached**
     (`battleEndAt` = `startedAt + durationMs` ≤ now): `advanceBattles`
     runs earlier in the same advance than the settlement hook, so an
     end-reached battle resolves and settles inside the one advance
     the tick is about to run. (First cut of the screen read only the
     resolved case and the touchdown legs caught it — a landed strike
     would never have screened due. Fixed before the gate.)
3. **Advance** — due saves only, each through the full
   `transactColony` seam (full `advance`, never a partial engine),
   bounded at **N=25 per invocation** (`TICK_MAX_ADVANCES`). A batch
   that hits the bound reports `incomplete: true`; due-ness is a pure
   function of persisted state, so the next tick re-finds the
   remainder — a tick that dies mid-batch self-heals the same way.
4. **Summary** — scanned / due / advanced / skipped-recent /
   skipped-busy / failed / pushes drained / incomplete, logged and
   returned. One colony's failure never stops the sweep (`failed`
   counts it; the rest proceed).

## 4. THE GUARDS — as built (audit §3)

- **(a) Skip-if-recently-touched.** A game whose `lastTick` is inside
  the guard window is never tick-advanced — active players poll every
  15 s and self-advance. Default **5 minutes**, deployment config
  (`TICK_GUARD_MS`), not a code constant. The skip is proven by BYTES:
  the stored record is identical after the tick, no strike filed.
- **(b) All writes through `transactColony`.** The tick never calls
  raw load/save. A colony whose account lock is held (a live request
  mid-advance) makes the frame wait `TICK_LOCK_TIMEOUT_MS` (default
  1500 ms) then defer as `skippedBusy` — unharmed, re-found next tick.
  Proven: lock held → deferred with zero writes; lock released → the
  next tick advances it.
- **(c) The residue, named honestly.** Saves are whole-blob
  last-write-wins with **no version column** (`saveAccountSaves`), and
  the colony lock is an in-process promise chain, blind across
  serverless instances. The guards above close the same-instance and
  the idle-player cases; the CROSS-INSTANCE case — a tick on one
  instance racing a live request on another against the same save —
  remains possible, exactly as it already is between two of today's
  request writers. Only a store change (the field-logged
  `transactSaves` seam: row version / `SELECT … FOR UPDATE` on saves)
  closes it. **Not attempted in this build**, per the brief. Field log:
  the ticker audit's concurrency entry already stands; this build adds
  one entry for the store seam's dark/empty blindness (§6 below).

## 5. THE DRAIN — P-T3, a requirement, met

Every save the tick persists gets its `pendingPushes` outbox drained
by the pipe's own sender discipline, in the pipe's own order: the
outbox is flushed INSIDE the `transactColony` frame (atomically with
the advance that queued the entries — the exact seam `withColony`
uses) and sent AFTER the save lands, outside the lock
(`sendDrainedPushes`: 404/410 prunes the subscription, the sender
never throws, a past-due warning is dropped unsent, a settlement
always sends). A tick that persisted without draining would file a
fully-away player's warning into a drawer no phone ever sees — the
away-warning leg asserts the persisted outbox is EMPTY and the sender
seam saw the entry.

## 6. DARK-WORLD GRACE

`loadAllSaves` swallows database errors and returns `[]`, so an empty
scan alone cannot tell a dark world from an empty one. The sweep
therefore probes: on an empty scan with a `DATABASE_URL` configured,
one `select 1` through the same Neon seam (`probeStoreDark`). Probe
dead → the summary reports `ok: false, dark: true`, the route answers
503, and the invocation ENDS — no retry storm inside it; the caller's
next beat is the retry. Probe alive → a genuinely empty world, tick
clean. Filesystem worlds (no `DATABASE_URL`) never probe: empty is
empty. Both legs unit-proven. The blindness itself is field-logged
with a suggested change (one honest `storeHealth()` surface in the
store, so the next sweeper doesn't re-derive it).

## 7. PROOF — the legs, with evidence

Unit/integration legs — `bun test src/game/ticker.test.ts
src/game/tick-route.test.ts` → **20 pass, 0 fail** (real seams
throughout: an in-memory ColonyStore that deep-clones per load, the
real `transactColony` + full engine advance, a recording sender at
the drain seam; time travel via the persisted records' own fields —
`lastTick`, `landsAt`, battle `startedAt`):

1. **AWAY WARNING** — a due save, owner absent, untouched 10 min:
   ONE tick files the strike, exactly ONE `strike-warning` reaches
   the sender (stage 3: node + ETA composed from the gated alarm
   data), the persisted outbox is empty, and the warning window is
   intact (`landsAt − filedAt` = exactly 30 min).
2. **TOUCHDOWN + SETTLEMENT, exactly once** — file → land → settle
   across ticks: one warning, one settlement push, the strike record
   settled with stakes run once; repeated ticks (including an idle
   one) advance 0 and send nothing twice.
3. **RECENTLY-TOUCHED** — a due save touched 30 s ago: skipped,
   counted, and byte-identical afterwards.
4. **NOT-DUE** — a quiet save: never advanced, never written.
5. **BOUND** — 27 due saves at bound 25: exactly 25 advance,
   `incomplete: true`; the next tick takes the remaining 2.
6. **AUTH** — unconfigured → 503 with the sweep never invoked; wrong
   secret → 403 with the sweep never invoked, AND against a real
   store with a due colony: zero writes, no strike. Right secret
   (body or Bearer) → the sweep runs. Dark summary → 503 `dark: true`.
   A throwing sweep → 500.
7. **BLIND CONSCIENCE** — a stage-0 colony through filing, touchdown,
   and settlement, all by ticks: **ZERO warning pushes at every
   step**; exactly ONE settlement push. The gate holds under the
   ticker too.
8. **DARK** — probe-dead + empty scan → dark reported, zero advances;
   probe-live + empty scan → clean empty tick.
9. **THE SCREEN READS FILING EXACTLY** — pressure 119 does not file,
   120 does; a standing strike blocks filing; a settled strike inside
   its 7-day cooldown blocks it; past the cooldown it files again.

HTTP rig — `site/flow-check/tick-rig-drive.mjs`, real requests
through `serve.ts`'s own `appFetch` against a real on-disk fs store:
**ALL PASS** — 503 unconfigured with the save file byte-identical;
403 wrong secret, byte-identical; 200 with the right secret (strike
filed inbound, outbox drained in the persisted save, 30-minute window
intact, full-intel alarm on the save); second tick via Bearer →
advanced 0; GET → 405. (The sender stands down in the rig — no VAPID
keys — so the rig proves the drain discipline; delivery is §8.)

Targeted families — ticker + tick-route + chorus (strike/intel/
report) + satellites-alarm + push (outbox/send/hooks) +
account-deletion + alliance-transact + store-expansion:
**126 pass, 0 fail.**

## 8. GAPS — named unprompted

- **Real delivery to a real phone is still NOT PROVEN** — it is the
  pipe's closing proof (Hans's phone: real subscription, game closed,
  buzz arrives) and the ticker inherits it unchanged. The tick drains
  to the same sender; nothing about delivery changes here.
- **TEST's live tick cannot be proven while TEST is dark** (the Neon
  fault, Hans's console step). The dark shape is unit-proven and the
  route answers it honestly; the day TEST's database returns, its
  first tick is provable end-to-end.
- **The mid-window satellite climb is not screened** (audit §4, named
  there, still true): if a node's stage climbs mid-window, the
  warning fires on the player's next touch, not the tick's — the
  screen reads filing/touchdown/settlement, not alarm re-checks for
  standing strikes. The 5-minute cadence bounds the main case (the
  window starts at filing); the climb case is the caller's and
  Hans's to weigh, exactly as the audit left it.
- **Alliance-fx target colonies** advanced inside a tick's frame
  (nested `transactColony`) persist through `commitOutbox`, which
  drains alliance fx but not the target's `pendingPushes` — the same
  behavior as today's request path. A target's strike pushes drain on
  its own next persisting touch (its own tick, when due, included).
  Named, not changed: widening `commitOutbox` is the pipe's seam to
  change, not the ticker's.
- **`TICK_SECRET` values exist only in Vercel env** — the coordinator
  reads them from each project when standing up the caller cron; if
  one is ever lost, rotate by installing a fresh value (the install
  script's shape) and updating the caller in the same breath, since
  the route fails closed on mismatch.

## 9. GATES

- **Typecheck EXACTLY 78, three ways:** the guard (`bun run
  typecheck`) OK at 78 · direct `tsc --noEmit -p
  tsconfig.typecheck.json` count = 78 · the guard's per-code table
  matches the baseline exactly (TS2339×30, TS6133×9, no TS2783). The
  first pass read 83 — all five extras were mine (3× TS2783 in the
  route's body literals, 1× TS6133 unused import, 1× TS2339 matcher
  form in a test) and were fixed in `02c178d`; zero diagnostics at any
  ticker file.
- **Full suite: 6348 pass / 26 fail / 3 skip** (6377 tests; the +20
  over the pipe branch's 6357 are this build's legs). Fail set =
  baseline `fails-9c2866a.txt` ∪ the brief's known reproduced-on-base
  extras (small-wires ×2, turret-slice-2 ×2, walkthrough ×1), minus
  four baseline entries that passed here (the account/password family
  + War Room tab + slot-loads flakes). **Zero new fails; none in the
  ticker, chorus, push, or store families.**
- Field log: one entry added (the store seam's dark/empty blindness,
  §6). No other oddities met.

---

## 10. MERGE NOTE — the touchdown warning rides forward (Nov 24 2026)

`strike-notifications` advanced past this branch's base: Hans
struck (~11:14 EST) for TWO warnings — when the klaxon goes off
AND when they hit — to everybody, with NO active-session
suppression. The pipe gained the LANDING warning
(`strikeLandedPush` + the hook at landChorusStrike's
inbound → landed flip; no satellite gate — the landing is an
event on the colony's own ground, not intel; full record in
STRIKE-NOTIFICATIONS-CHECKPOINT.md's addendum).

- **Merge:** `strike-notifications` tip `50182f5` merged into
  `server-ticker` as `ed838ce` — CLEAN, no conflicts. Pre-verified
  file-disjoint: between the old pipe tip (212901a) and this
  branch's tip (2dde795), the ticker crew had made NO edits to
  chorus-strike.ts / push-outbox.ts / push-send.ts or the push
  test files; the merge touched exactly the six pipe files.
- **Ticker legs updated to the new ruled truth** (ticker.test.ts,
  this commit): the TOUCHDOWN + SETTLEMENT journey now expects
  one push of EACH kind (warning + landing + settlement, total 3,
  then silence), and the BLIND leg now expects ZERO warning
  pushes with exactly ONE landing at touchdown and ONE settlement
  (total 2) — the gate assertion (a blind colony never hears the
  approach) is unchanged in strength; the hit now sounds, per the
  strike. No ticker production code changed.
- **Re-gate after the merge:** targeted families (push-outbox,
  push-send, push-strike-hooks, chorus-strike, satellites-alarm,
  ticker, tick-route) **75/75 pass**. Typecheck EXACTLY 78 three
  ways: guard OK · direct `tsc --noEmit -p tsconfig.typecheck.json`
  = 78 · the guard's per-code table identical to baseline. Full
  suite run twice (6380 tests): every failing name verified by
  set-diff to sit inside baseline `fails-9c2866a.txt` ∪ the known
  extras (small-wires ×2, turret-slice-2 ×2, walkthrough ×1) —
  **zero new fails**; the raw fail COUNT wobbles run to run
  (26 → 32 → 34) because baseline names flake both directions, as
  §9 already recorded.
- **POUR STILL HELD** for the coordinator's release, sequenced
  behind the pipe's pour as before. NOT PROVEN (unchanged): real
  delivery to a real phone — Hans's phone after the pours.
