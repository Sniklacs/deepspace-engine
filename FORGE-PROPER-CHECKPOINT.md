# FORGE-PROPER CHECKPOINT — branch `forge-proper`, worktree ~/workspace/forge-wt

Hans's grades that open this pass:
- 21:28 EST — "The Forge needs looked at again — that's not dumb, not quite proper yet. Claims aren't right and you know."
- 21:30 EST — "The temperature is not here — it's not even close to what you had that I approved. It's pretty but it's not functional. I approved one that was completely different."
- 21:31 EST (refinement) — "I like the artwork on this one. Just put the fucking dials in and shit right so they work. That's all. Make warplate, plasma and chipsets a little bit easier to read."

So: THE ARTWORK STAYS. The spec for FUNCTION is the approved Lab Forge
(~/workspace/ts-spaces/the-lab-forge-room/index.html). The job is working
dials/temperature on the real production system + readable readouts.

## PART 1 — THE CLAIMS AUDIT (graded before any line changed)

The rooms-integration checkpoint claimed the Forge carries: needles on
painted gauges · five real store dials with NEED/SHORT · jobs firing real
production verbs · the deck-trapped RESTOCK brought in. Graded against
the shipped code (wave-line a2374c0, src/components/rooms/ForgeRoom.tsx)
and the Lab Forge Hans approved:

| # | Claim | Verdict | Evidence |
|---|-------|---------|----------|
| 1 | Needles move on painted gauges | **PARTIAL** | Needles exist on the painted centres (ForgeRoom.tsx `Needle`, TEMP 44.3%/58.7%, PRESS 67%/62%). But TEMP is driven by a formula invented in the room — `heat = job ? 0.5+0.45×jobPct : pumping ? 0.45 : 0.2` — a read of job progress wearing a temperature's clothes. No temperature exists anywhere in game state; nothing the player does to the gauges changes production. PRESS flutters only while the decorative PUMP is held. Moving needles: yes. Gauges of a working temperature: no. |
| 2 | Five real store dials with NEED/SHORT | **PARTIAL** | The dials read REAL stores (`materialCount`) and the NEED tick + SHORT flag come from the real `productionLedger` — for COMPONENTS and TEMPER faces. Three holes: (a) REFINE, the default face, is wired an EMPTY bill (`cost = { bill: {}, parts: {}, raceMat: 0 }`), so no dial ever shows NEED or SHORT for it — its real cost is alloys, and alloys has NO dial; its SHORT lives only inside a 12px run-on sentence. (b) There is no spelled NEED / HAVE / SHORT ledger anywhere in the room — the ledger law's block exists in ProductionBench.tsx and never crossed into the room. (c) Readability: counts and need lines render at 10px — Hans, from the floor: warplate, plasma and chipsets are not readable. |
| 3 | Jobs fire real production verbs | **REAL** | `start()` → onProdRefine / onProdStart / onRefinePlasma → productionRefineFn / productionStartFn / refinePlasmaFn (src/game/api.ts) → game/production.ts + engine — bills paid from real stores, jobs land via resolveProductionJobs. Roll / melt / repair likewise real (forgeRollFn / forgeMeltFn / productionRepairFn). Caveat named: only COMPONENTS rides the timed line; REFINE and TEMPER are instant conversions by standing law (production.ts: "the refinery is a conversion, not a queue"), so the room's BURNING word and % progress only ever describe component jobs — and the % is computed off `jobs[0]` whatever kind or origin that job is. |
| 4 | RESTOCK brought in | **REAL** | The crate button → onProdSync → productionSyncFn → resolveProductionJobs lands finished work into stores. Same verb the bench uses; resolve-on-read means most reads land jobs anyway. Honest. |
| 5 | THE TEMPERATURE (the Lab design Hans approved) | **NOT THERE** | The Lab Forge's temperature is a mechanic, not a needle: heat 60–1000, starting at 170; the player RAISES it — STOKE +70 a tap, PUMP press-and-hold +46/sec — and it DECAYS continuously (drain 4 + (heat−150)×0.006 /sec, +5.5 while a job burns). A working band, 540–860: a job in the band runs at full pace (×1.0), above it ×1.12, below it the job CRAWLS at ×0.35 — "Heat below the band — job crawling. STOKE or PUMP." The gauge reads degrees (90 + heat×1.15, so ~285° cold to ~1240° full); the state plate reads BANKED / STOKED / BURNING with the degrees and IN THE BAND / BELOW THE BAND; starting a burn cold auto-primes +120. The shipped room has NONE of it: no heat state, no STOKE control at all, and PUMP is — in the shipped file's own header words — "presentation only, spent on nothing." Hans's verdict is exact: pretty, not functional. |
| 6 | (Named by the integration itself) STOP/cancel | **NOT THERE — still** | The Lab had STOP (job comes out unfinished, drawn stock stays drawn, nothing lands). The game has no stop verb for a production job anywhere. Named here again as a gap; NOT built in this pass (outside the narrowed brief — Hans's strike if he wants it). |

### What the approved Lab temperature was, in one paragraph
Temperature was the Forge's tending game: the furnace is always cooling,
the player works the heat up by hand (stoke the coals, pump the bellows),
and a job only burns at full pace while the heat is held in the teal
band. Let it fall and the work crawls; the needle, the degrees, the
state word and the fire all read the same one heat. That loop — work
the heat, production answers — is what "functional" meant, and it is
what this pass restores, on the game's real production state.

## PART 2 — THE FIX (commits 863bb6b · 75fe5cc · 423059d · 0ce3c21)

### The temperature, restored on the real production system
The hook the game was missing is built honestly on the one production
truth (src/game/production.ts — no fork, no room-local state):

- `ProductionState.heat = { level, at }` rides the colony's real
  production record, tolerantly backfilled for every existing save
  (fresh heat = the Lab's start, 170; a backfilled record's first
  settle only stamps the clock — nobody's furnace is retroactively
  cooled or heated).
- The Lab's numbers are the game's numbers: heat 60–1000, STOKE +70,
  PUMP +46 a pulse, cold-prime +120, band 540–860, pace ×0.35 below
  the band / ×1.0 in it / ×1.12 above, degrees = 90 + heat×1.15.
- ONE PENCIL, named: FORGE_DRAIN_SCALE = 8. The Lab's drain is slowed
  ×8 because Lab burns ran 18–36 seconds and line burns run 3–10
  minutes — same shape, playable tempo (an unattended burn leaves the
  band in ~3 min; a stoke buys ~1 min of band). Hans's strike to tune.
- Settling: every production read settles the heat (cooling by the
  Lab's closed-form decay) and shifts the readyAt of running
  **forge burns** by the elapsed time × (1 − pace). Heat is worked
  through one server verb — forgeTendFn (stoke / pump / prime) — the
  same door the room's buttons call.
- SCOPE LINE, named: heat paces only jobs fired from the Forge room
  (stamped `forgeBurn` at start via productionStartFn's forge flag).
  The Production Bench desk's jobs run unpaced, as they always have —
  production.test.ts pins exact landing clocks for the desk, and
  silently slowing every existing player's line was not this brief.
  One queue, one stores, one landing either way. Widening the heat to
  desk jobs is Hans's strike.
- Repair keeps standard pace (bench work, not a burn) — named here,
  and in the room's header comment.

### The room (ForgeRoom.tsx rewritten; the artwork untouched)
- TEMP is the real heat now: needle + a teal band arc drawn on the
  painted gauge + bezel/hub so the needle seats, a degree readout
  (degrees · IN THE BAND / BELOW THE BAND / rising… / low embers),
  a heat bar under the state plate with the band segment marked, the
  state word BANKED / STOKED / BURNING read off the same heat, and
  the fire's intensity driven by it. PRESS reads heat + the pumping
  hand — the Lab's bellows read.
- STOKE stands in the room (there was none). PUMP is wired: press
  fires a pulse, holding keeps pulsing (1/sec). Both call the server
  verb; the display carries an optimistic tend-boost that clears when
  the settled record lands, so the needle answers the hand instantly
  and the truth catches up within one state poll.
- Firing a burn from below the band primes first (+120, server
  enforces prime only below the band) — the Lab's courtesy, kept.
- THE LEDGER stands on the bench for the picked job, the house format
  from ProductionBench, one fact per line: NEED — … / HAVE — … /
  LEFT — … or SHORT — …. REFINE finally shows its real bill: a
  spelled alloys line (it had no dial and no ledger before).
- READABILITY (Hans's named ask): dial counts at 15px bold, labels
  and need lines at 10–11px bold with shadow, SHORT flagged in red.
  Warplate, plasma, chipsets — and embers and dust with them — read
  plainly at 412px (see the drive frames).
- Layout de-collided at phone size: the stock bank raised and
  widened clear of the bench; STOKE / PUMP / RESTOCK moved inboard
  off the Barracks/Shipyard door strips; PRESS lifted so its label
  clears the bench; chip/ingot rows scroll instead of stacking.
  (First repair layout had a dial column sitting ON the PUMP button —
  touches landed on the dial and the bellows never fired. Proven by
  an elementFromPoint probe, now a permanent drive check.)
- Keeper Mend stands quiet; the per-race backdrop seam is untouched.

## PART 3 — DRIVE PROOF (phone size 412×915, dpr 2.6, seeded veteran)

Rig: site/flow-check/forge-seed.mjs + forge-drive.mjs (FORGE_MODE).
Frames: site/flow-check/shots-forge-before/ and shots-forge-after/.

BEFORE (unmodified HEAD a2374c0): 10/10 — the shipped room stands and
its real verbs fire (TEMPER moved plasma 0→1; the seeded job landed),
confirming audit #3/#4 REAL; the frames show the pile-up and the
decorative needle the audit graded down.

AFTER (final build of forge-proper): **20/20 checks, twice** (plus one
earlier 18/19 run whose only failure was the dial-over-PUMP overlap,
fixed and re-proven; two further runs lost the page mid-drive to a
rig/renderer wedge — field-logged, unproven against the game, and the
rig now logs screenshot failures and crash events instead of grading
empty dumps). The temperature legs, from the run transcript:
- Degrees read cold: 266–285° (heat ~170, the Lab's cold start).
- STOKE worked by hand, tap by tap: 345° → 424° → 503° → 582° → 661°
  (each tap +70 heat, server-settled, DOM probed after every tap).
- Burn fired at heat: state word BURNING, pace line standing —
  "Power Cell — 2% · heat in the band — full pace · ready in 3 min".
- PUMP held by touch 2.4s: 789° → 940° — the bellows answer.
- The ledger plate stands naming chipsets and embers
  (NEED — 4 embers · 1 chipsets / HAVE — 5,000 · 500 / LEFT — …),
  and on REFINE the alloys bill (NEED — 10 alloys / HAVE — 1,000 /
  LEFT — 990).
- TEMPER fired from the room: plasma dial 0 → 1. The seeded line job
  landed into held stores (0 → 1 held through the room's own sync on
  the instrumented run; on later runs it landed via the mount read —
  both are the same resolveProductionJobs truth).
- No page exceptions.

Unit proof: src/game/production-forge-heat.test.ts (10 tests — Lab
numbers, tending, a cold burn's readyAt stretches and it cannot land
early, an in-band burn lands on its clock, a desk job is never paced)
+ production.test.ts + forge-ledger.test.ts: 35 pass / 0 fail.

GATES:
- Typecheck EXACTLY 78, three ways: guard (TYPECHECK-GUARD: OK, 78
  diagnostics, 0 fatal) · direct tsc count = 78 · baseline at HEAD
  was 78 by the same paths. (The guard caught one real defect on the
  way — a bun matcher spelling in my own heat test; fixed at source.)
- Full suite: 6,229–6,235 pass. Seven failures appear against the
  9c2866a baseline file (small-wires ×2, destination index, turret
  slice 2 ×2, tutorial catalogue, walkthrough pins) — the CONTROL run
  at the pristine branch point a2374c0 fails the identical seven, so
  they pre-date this branch (they regressed between 9c2866a and
  a2374c0, not here). Zero new failures from this pass.

## PART 4 — GAPS NAMED, NOT FAKED

- STOP/cancel for a running job: no verb exists in the game (audit
  #6). The Lab had it. Not built — outside the narrowed brief;
  Hans's strike.
- Heat paces Forge-room burns only; Production Bench desk jobs are
  unpaced (Part 2 scope line). One production truth, but the heat's
  jurisdiction is the furnace door — widening is Hans's strike.
- FORGE_DRAIN_SCALE = 8 is a pencil (Part 2), tuned for line-length
  burns; Hans's strike.
- Repair jobs run at standard pace — they are bench work, not burns.
- PRESS is a read (heat + the pumping hand), not a control — the
  same as the Lab's; it is not decoration, it reports the bellows.
- act() in play.tsx silently drops a verb call while another is in
  flight; rapid tend pulses can be eaten on a slow connection (the
  room never disables its tend buttons, and the server applies what
  lands). Field-logged with a suggested coalescing lane.
- POUR: HELD. Two pours land ahead of this one; nothing in this
  checkpoint is live until the coordinator releases the merge +
  fleet pour by the standing recipe.

## ADDENDUM — THE DISSIPATION, STRUCK AND RESTORED (Nov 23 2026, 23:02 EST)

Hans struck the Part 2 pencil the night it was named: "Just leave it
alone burning in the room. The dissipation — what you had there in the
original was just fine." The drain is restored to the Lab original's
rate, verbatim, and FORGE_DRAIN_SCALE no longer exists.

- THE LAB'S OWN LINE (the-lab-forge-room/index.html, its tick):
  `drain = 4 + (heat − 150) × 0.006 + (job ? 5.5 : 0)` per second.
  production.ts's closed form now carries exactly those constants
  (k = 0.006, c = 4 − 150×0.006 + 5.5 while burning) with no divisor.
- SPOT-PROOF (test trace, closed form vs the Lab tick simulated at
  20 fps): stoked to 800 with a burn running and left alone —
  786.6 at 1 s · 669.9 at 10 s · 124.8 at 60 s (Lab tick: 124.3).
  Idle at 800 for 60 s: 401.9 (Lab: 401.6). At the struck ×8 the same
  minute read ~702 — still in the band, untended. At the original
  rate an unattended burning furnace falls out of the band in ~20 s:
  tending is the game again, as approved.
- TESTS: production-forge-heat.test.ts — the cooling test now pins
  the Lab rate (1 s ≈ 786.6; 60 s in (100, 200), convicting the ×8's
  ~702); "a burn held in the band" now earns its name — the test
  tends the furnace in 5-second steps (stoke under 780) and the burn
  still lands on its clock. Heat + production + ledger suites:
  86 pass / 0 fail.
- GATE: typecheck exactly 78, three ways — TYPECHECK-GUARD: OK
  (78 diagnostics, 0 undefined identifiers, per-code profile equal
  to baseline) · `bun run typecheck` (the same guard) OK · direct
  tsc count 78.
- SCOPE UNCHANGED: the heat still paces Forge-room burns only. The
  jurisdiction line in Part 4 stands; only the drain pencil is struck
  through — the Part 4 bullet naming FORGE_DRAIN_SCALE is superseded
  by this addendum.
- POUR: still HELD, third in line (timer, barracks, forge), on the
  coordinator's release.

## POUR RECORD (Nov 24 2026)

- Released by the coordinator on the formation-load fix pour's DONE
  line (fleet uniform 6e3bbbb, record c93f2b6, freeze lifted).
- Merged `forge-proper` @ 54030b6 into wave-line: merge commit
  **09722cc** (clean, no conflicts; ForgeRoom.tsx, production.ts,
  api.ts, play.tsx, the heat test, the drive rig, this checkpoint).
- Re-gate on the MERGED tree: typecheck EXACTLY 78 three ways
  (guard OK · `bun run typecheck` OK · direct tsc count 78);
  forge/production suites green (heat + production 32/0, forge +
  lab-ledger 42/0); full suite 6254 pass / 34 fail — zero NEW
  failures: 29 stand in the 9c2866a baseline, the other 5
  (small-wires ×2, turret-slice-2 ×2, walkthrough pins ×1) are the
  lines the barracks and formation-load checkpoints already proved
  fail identically on the pristine base, and 2 baseline failures
  (War Room tab bar, slot-loads name) now pass.
- Fleet poured from 09722cc, missing-files check every leg,
  every world's /api/health serverBuild verified = 09722cc:
  TEST (stamp landed; health still down/database — the known
  Neon-side outage, not the pour; proj.py settings neutralized
  and restored, verified by GET) · production up · grays up ·
  nephilim up · anunnaki up · ashtar up.
- DONE 2026-11-24T07:16:41Z. On this DONE line the coordinator
  releases the Boarding pour (line now: boarding → chorus strikes).
