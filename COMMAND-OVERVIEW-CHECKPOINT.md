# COMMAND OVERVIEW — CHECKPOINT

Crew: build crew (single), branch `command-overview`, worktree `~/workspace/command-overview-wt`, from wave-line tip `db9de30`. Tip: `9d2c046` (+ this checkpoint commit). **NOT POURED** — coordinator verifies and pours with the owner's word.

The order (owner, live in his game, Nov 23 ~02:16 EST): the exploration screen showed nothing about what a returned team brought, the Cradle showed no work in progress, and no single place answered "what is happening in my colony right now" — *"I need a fucking overview in the command center. I need to see what the fuck's up."*

## SURVEY — what the colony home showed, and what feeds existed

- The colony home is the **Cradle screen** (tab "colony"). Its standing board was `CradleOverview.tsx` (owner 2026-09-30), a presentation-only timer board at the top of the business column (behind the Great Hall door): scientists studying/idle, research jobs, expeditions OUT, armory builds, the domain deploy — plus time-token speedup management and an alliance help section.
- What it never showed: **what a returned team brought home** (on resolution the expedition record is deleted; the only trace was one Chronicle line), **production bench jobs, ship builds (personal or alliance), building tier builds, raids/battles in flight, the unclaimed Ember balance**. The war side already had an Operations Board (`game/ops-board.ts`); the colony side had no equivalent. That asymmetry is the gap the order names.
- Feeds verified in code as REAL records on `GameState`, all shipping through `publicState`: `expeditions`, `studies`, `researchJobs`, `armoryBuilds`, `production.jobs`, `worldMap.shipyard.queue`, the alliance record's `shipyard.queue`, `buildingTiers.builds`, `programDeploy`, `unclaimedRewards`/`unclaimedRewardCount` (claim exists ONLY at the Trading Post, `marketClaimRewardsFn`), `worldMap.raids`, `battles`, `state.log`.
- The client polls `getState` every 4s and `advance()` settles due runs server-side on read — so a board reading the real records settles in view with no reload (the expedition-settle fix made that read un-poisonable).

## WHAT WAS BUILT (4 commits)

1. **The landing record** (`18714ea`) — `types.ts`: `ExpeditionLanding` + `GameState.expeditionLandings?`. `engine.ts`: `resolveExpedition` now writes a landing at the run's single resolution point, built from the resolver's own yield variables (embers, supplies scrap — captured into a variable first, amount paid unchanged — chipset, plasma, warplate incl. the finisher plate, relic dust, relic, relic core, codices, territory material race, mild salvage, scientists lost, outcome from the resolver's own branches). The lost-ground homecoming and `advance()`'s settle-isolation catch write through the same helper (`recordExpeditionLanding`/`lostGroundLanding`): exactly one landing per run, however it came home. Capped at the newest 10.
2. **The derivation** (`0fce5a8`) — `game/command-overview.ts`: pure `commandOverview(state, now)` composing the real reads into OUT / LANDED / WORKING / WAITING / MOVING rows (ids, the game's own stamped names, epoch times — the component words them). Every row carries its **door** (a tab, or a Cradle element id/testid to scroll to). Queues standing empty are returned as idle lines, never omitted. No re-judging, no second copy, no changed values (one nuance: `allianceOf` is an ensuring reader — the same call the old board makes every render).
3. **The board** (`00db999`, `db694c6`) — `components/CommandOverview.tsx`, mounted in `CradleScreen`'s business column **above** `CradleOverview` (which keeps its speedup-management job). Sections: header + glance counts; OUT (team, ground, scientists, live countdown); LANDED (outcome line, yields one per line, losses named); WORKING (study/research/armory/bench/both shipyards/tier builds/domain deploy, soonest first, token-adjusted finishes as the records keep them; idle queues as plain-word door rows); WAITING (balance + accrual count, door to the Post); MOVING (raids by phase with ETAs, active battles). Short lines, one fact per line, plain numbers. 58 `cmdov.*` keys with genuine translations in all five catalogues (the `cmd.*` prefix already belonged to voice commands — the collision and its guard catch are field-logged). The research label guards `techName`'s throw on unknown ids (field-logged).
4. **The proof rig** (`9d2c046`) — `flow-check/command-overview-seed.mjs` + `flow-check/command-overview-drive.mjs`, plus the header glance-line fix (counts moved off the PanelHeader's right slot, which truncated the board's title in the narrow column — drive run 6 screenshot).

## PROOF — driven on glass, final tree (run 8, build stamp 9d2c046)

Seed → local dist server (draconians world) → Chrome, desktop 1280×800, mouse. **15/15 checks PASS, 0 page exceptions.** Shots: `site/flow-check/shots-command-overview/01..04`.

- **(a) OUT**: "Dust Team" (6h) and "Homecoming Team" both listed with grounds and countdowns ("back in 40s" in shot 01).
- **(b) Settles in view**: the due team moved OUT → LANDED on the open page, no reload/navigation — LANDED row: *"Homecoming Team — Observatories of the Still Dark · Came home clean. +50 Embers +8 Supplies (scrap) +3 Relic Dust +2 Codices +1 The Grays material"* (run 7's rolls: +58/+9/+2). **Cross-check**: the landing record read back from the saved save matches the DOM row field for field (embers 58, scrap 9, dust 2, codices 2, materialRace grays, outcome clean); `ov-out` still out; claim zeroed the balance (0/0).
- **(c) Working + empty**: WORKING showed the armory build ("Armory: Quiet Ledger — Tier 2"), the ember study, the research ("Research: Chorus-Sig Jammers") with timers; the empty bench, shipyards and tier queues stood as idle lines in plain words.
- **(d) WAITING door**: board read the live balance (395 Embers / 5 at open — seeded 350/3, grown by the daily check-in into the same record); the door landed on the Trading Post with its waiting count **matching the board's at the same moment (8 = 8** — leg B's landing had paid its exploration reward into the same balance); the claim completed and the Post's count cleared.

Drive history, honestly: runs 1–4 failed on rig aim, not the product — the prologue cinematic eats all taps while the nav sits live underneath (warden fork's proven `skipIntro` adopted), the adjutant meet card covers both Cradle doors (elementFromPoint-proven; closed by its own ✕), a feedback banner and a notifications card queue behind it, one run hit a sibling crew's server squatting dist port 4874 (the build-stamp check caught it before any false proof; rig moved to 4891/9891/127.0.0.171). Run 5 exposed the timer-stamp trap in my own seed (field-logged). Runs 6–8: 14/15 → 15/15 → 15/15.

## GATES

- `bun run typecheck` from site/: **GUARD OK, exactly 78 diagnostics**, distribution identical to the pristine-branch baseline (verified before and after all changes).
- Full suite: **6067 pass / 21 fail — zero NEW failing names** vs `~/workspace/tools/logs/fails-9c2866a.txt` (all 21 are baseline names).
- Targeted tests: expedition-landings 4/4 · command-overview derivation 7/7 · wiring/render 4/4 · i18n completeness 18/18 · expedition-settle still 5/5.

## HONEST GAPS

- **MOVING on glass**: the fixture carried no raid or battle, so MOVING is proven by unit tests (raid phases/ETAs, done-raids excluded, active battles) and by its empty line standing on the board ("0 moving" in the glance counts, shot 01) — a live raid row was NOT driven. Alliance ship builds and the domain deploy rows are likewise derivation-proven, not glass-driven.
- **LANDED has no "seen" tracking**: landings stand until 10 newer ones push them out, read or unread. "Since he last looked" is approximated by the cap, not by a seen-marker. If the owner wants landings to clear once read, that's a small follow-up (a `landingsSeenAt` stamp), deliberately not invented here.
- **Pre-record saves** (every live colony) have no landings until the next team comes home — the record starts with this build; nothing is backfilled from the Chronicle (its prose was never a reliable source, which is the point of the record).
- **Board height**: with every section populated, the board runs past one viewport inside the Cradle's narrow column — the glance counts carry the at-a-glance read; the sections scroll with the column. It is one panel on one screen, not one viewport.
- The WAITING claim itself still happens at the Trading Post (the game's standing law — rewards claim only there); the board's line is the door, and the drive proved the door and the claim end to end.
- Field log: 4 entries appended Nov 23 (overlay queue over the Cradle; i18n duplicate-key hazard; seed timer-stamp trap; techName totality), each with a SUGGESTED CHANGE.
