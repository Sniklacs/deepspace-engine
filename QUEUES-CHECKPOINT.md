# QUEUES — checkpoint (branch `queues`, off 1b1119a)

Hans's strikes, Nov 26 2026 ~14:15–14:20 EST. Three player queues —
troop build, research, exploration — each holding at most a ROLLING
24 HOURS of work measured from when the player starts the queue (not
cut at the daily reset); as work burns off, room frees to top up.
Queues run server-side in the advance loop, offline included. A queued
item that can't run when its turn comes HOLDS the line and says why in
NEED / HAVE / SHORT words — never silently skipped or dropped. Queues
are conveniences, never fences: every hand verb keeps working exactly
as before.

## Design

- Record: `state.queues` (types.ts, optional like officerCourse),
  keeper in `game/queues.ts`: shape, sanitizer (`ensureQueues`),
  budget math, enqueue/drop/clear verbs, ledger views for the UI.
- Drivers live in engine.ts beside the officer-course driver (the
  begin/launch verbs are engine's own; queues.ts never imports engine):
  - research driver runs right BEFORE driveOfficerCourse — the
    player's own stack wins the bench over the officer's suggestion
    (the course header's own law: the player's appointments win).
  - exploration driver runs right after the expedition resolution
    loop; troops driver right after the muster tick.
  - One re-entrancy guard (beginResearch/launchExpedition call
    advance() themselves), settle isolation per driver, same as the
    course driver's scar discipline.
- Budget accounting (the 24 h clock): waiting items' durations +
  the remaining time of the queue-started item currently running.
  Research durations reckoned at catalog base (leader pace only
  shortens the real run — the clock is the player's planning number).
  Exploration durations at the zone's distance band (runTimerMs).
  Troop durations at musterDurationMs (the Barracks' timeMult is a
  pace gift, not charged against the clock — flagged below).
- Troop queue semantics: the waiting line feeds the EXISTING muster
  system. Per-type order is strict (an item starts only when every
  earlier item of its type has started); types run in parallel, the
  muster law as it already stands. Cost (supplies) is charged when an
  order STARTS, not when it's queued — that's what makes "can't
  afford when its turn comes → holds" real. A held item blocks only
  its own type's line; its reason stands on the queue ledger.
- Research queue semantics: a plain ordered stack of tech ids (any
  line beginResearch judges). Already-researched ids prune off the
  head as DONE (derived truth, like the course ledger — a satisfied
  step is not a dropped step). A refusal from beginResearch (codices
  short, gate unmet, no free Leader) is recorded verbatim as the
  waiting reason and the head holds.
- Exploration queue semantics: ordered {zoneId, scientists} runs.
  The head launches when a field slot is free
  (maxConcurrentExpeditionsState). A refusal from launchExpedition
  holds the head with its reason verbatim.

## Bunker-capacity research (Hans ~14:20 EST)

- Allowance starts at 10 per section; FIVE research steps grant +2
  each, divided equally up the tree; max 20.
- Built here: `BUNKER_TREE` in research.ts (ids bunker_1..bunker_5,
  Defense-line shape, sequential), full engine wiring (begin/resolve
  dispatch like every other line), officer-course charting (LADDERS),
  and `bunkerAllowanceBonus(techsResearched)` = 2 × completed steps,
  plus `BUNKER_BASE_ALLOWANCE = 10` and
  `sectionBunkerAllowanceFor(techsResearched)` in research.ts.
- PRICES ARE PENCILS: the Defense ladder verbatim — 4/8/15/25/40
  Codices at 40s/70s/120s/180s/300s. Hans's pen settles them.
- MERGE WIRING OWED (one line, resupply branch): base 1b1119a has no
  section-bunker allowance read at all; the resupply branch adds
  `BEACHHEAD_CONFIG.sectionBunkerAllowance: 10` in
  game/war/beachheads.ts. At merge, every read of that flat number
  becomes `sectionBunkerAllowanceFor(state.techsResearched)` (=
  10 + bonus) — beachheads.ts importing research.ts is the same
  direction as its existing research reads; no cycle expected. The
  research queue carries bunker nodes with no extra work: they are
  ordinary tech ids to beginResearch.

## Seams / flags for Hans's red pen

- Exploration queue launches through engine.launchExpedition WITHOUT
  the living-sites ecology object (the api launch door passes `eco`
  from the world-sites transaction). Queued runs therefore cover the
  static zone catalog; a queued run to a risen living site holds with
  launchExpedition's refusal as its reason. Merge seam: thread the
  eco through the driver when the world-sites transaction is in
  reach of advance().
- Troop queue budget ignores the Barracks timeMult / Swift Muster
  rite (both only shorten runs). If Hans wants the clock charged at
  the true pace, one-line change in queues.ts troopItemMs.
- Research queue and the Officer's Course can both be laid in; the
  player's queue takes the bench first, the course waits (its own
  waiting reason says a project is running). Neither record touches
  the other.

## Verification

- Targeted bun:test suites only (guard NOT run — no slot grant;
  the typecheck guard + vite build are OWED, note for the pour).
- queues.test.ts: 17/17 PASS (sanitizer scars, the 24h clock on all
  three queues, research driver order + codices hold + hand-research
  prune, troop driver parallel lines + charge-at-start + NEED/HAVE
  hold, exploration driver launch/next-launch + refusal hold, the
  Bunker Works line end to end through the queue).
- Neighbor suites re-run green after all edits: research.test.ts,
  officer-course.test.ts, advance-isolation.test.ts, troops-tab,
  war/troops, officer-scar-composition — 64+63 tests, 0 fail.
- esbuild parse/bundle clean for queues.ts, engine.ts, research.ts,
  officer-course.ts, api.ts; per-file transpile clean for
  ResearchViews, SiteLaunchPad, CircuitPage, BarracksRoom, play.tsx.
- Owed: typecheck guard (78 / zero-new bar), vite build, live drive.

## Merge notes (this wave pours to PRODUCTION; queues merges fifth,
after resupply + saved-loadouts, overland-pov, race-pick, server-info)

- BEACHHEAD ALLOWANCE WIRING (the one line, see above): resupply's
  `BEACHHEAD_CONFIG.sectionBunkerAllowance: 10` reads become
  `sectionBunkerAllowanceFor(state.techsResearched)` from
  game/research.ts (10 + 2 × Bunker Works steps). Until that line
  lands, the Bunker Works research completes and banks but the
  allowance stays 10 — the Lab card's NOW→NEXT reads the helper, so
  the merge must land the wiring in the same pour (it does — resupply
  merges first).
- specialtyAligns (engine.ts) was made TOTAL on this branch: it threw
  on every standalone-line tech id (getTech knows only the 5-domain
  tree). If another branch touched it, keep the total version. Field
  log entry filed Nov 26 ~14:40 EST.
- engine.ts advance() gained three driver calls (research queue
  before driveOfficerCourse; exploration queue after the expedition
  loop; troop queue after the home muster tick) and driveOfficerCourse
  gained a deferral while a queue drive is mid-call. Expect textual
  conflicts where other branches edited advance — the hooks are
  additive, one line each.
- The WorldGlobe site-sheet pad mount does not pass the queue props
  yet (prop-optional; the Circuit chain carries the door). One-line
  prop pass when wanted.

## Build log

- 3d14af9 checkpoint + design.
- 352f297 Bunker Works line (research.ts tree + bonus/allowance
  readers, engine begin/resolve wiring, officer-course LADDERS).
- ade45dd keeper (queues.ts) + GameState.queues + three advance
  drivers in engine.ts.
- e8b50ad queuesFn API door (add/drop/clear × 3, driver nudge on add).
- de4f318 tests 17/17 + specialtyAligns total fix.
- dc7dd1c UI doors: Lab (research-queue stack section + Bunker Works
  Now→Next section), Barracks Cave (line-up stone + build-queue
  ledger in the cave's carved idiom), SiteLaunchPad exploration
  queue block wired through CircuitPage from play.tsx.
