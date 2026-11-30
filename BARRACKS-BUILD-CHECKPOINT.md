# BARRACKS BUILD — CHECKPOINT (Nov 23 2026)

Hans's order (21:19 EST): "In the Barracks you're supposed to be able to
build troops there — can we have that. And I thought we were supposed to
be able to look at all 13 levels. Isn't that the whole point of it — and
then we can build them."

Branch: `barracks-build` off wave-line @ 2d71055. Worktree:
~/workspace/barracks-wt. Pour: HELD until the coordinator releases it.

## INSPECTION — what the Cave shows today (before this build)

- `src/components/rooms/BarracksRoom.tsx`, Cave face: the iron-ring dial
  turns the band of five kinds (warden/bulwark/longeye/reaver/thunder).
  The hologram is ONE cut per kind; touch-spin (horizontal drag) turns
  him; only the Warden has a true back cut.
- Stats carved on the wall are the KIND's roster summary only: at-home
  count, tier spread (T1–T4), range, supply weight, weapon OFF/DEF at
  the built tier. The Bulge pentagon is drawn from the kind's averages.
- NO level control exists anywhere in the room: no flip, no stage, no
  rank read. A troop's earned level is never shown in the Cave.
- NO build verb exists in the room: BarracksRoom receives no muster
  prop. Training lives only on the Troops tab.

## INSPECTION — the game's real troop verbs (ridden, unforked)

- THE muster system is whole and real (`src/game/war/troops.ts` +
  server `musterTroopsFn`, wired in play.tsx to the Troops tab):
  - cost: `musterCost(type, count, tier)` supplies — 4 per supply
    weight × tier cost mult (T1 ×1, T2 ×1.8, T3 ×3, T4 ×5), paid up front.
  - time: `musterDurationMs` — 30 s per troop × tier time mult,
    a real queue (`home.musterQueue`), ONE queue per type, types in
    parallel. On completion the cohort joins the real roster.
  - cap: `homeGarrisonCap(cradleTier(state))` — 200 → 2000 by Cradle tier.
  - tier gates: T1 always open; T2/T3/T4 chained on muster research
    (`tierUnlocked(techs, tier)`; gates muster_1/2/3 in the Lab).
  - The Barracks build below fires THIS verb through the same play.tsx
    `act()` plumbing the Troops tab uses. No new economy, no fork.

## INSPECTION — the level ladder (the 13 levels)

- The ladder is real and load-bearing: `src/game/war/troop-ranks.ts` +
  `troop-xp.ts`. A cohort's per-member XP (earned ONLY in battles its
  members fought and survived — no idle accrual, casualties never reset
  it, fresh musters start at XP 0) resolves through
  `rankLevelForXp(cohortXp)`; `rosterRankSpread` / `rankGroupsFor`
  read how many of yours stand on each rung.
- Per-stage numbers the fight actually reads (all real functions):
  attack ×`rankAttackMul`, defense divisor `rankDefenseDivisor`,
  health ×`rankHealthScale` (all = the Halo factor: ×1 below Elite,
  +20% per Halo at Elite and above), speed ×`rankSpeedMul` (×1 at
  Runt growing rung by rung to exactly ×1.5 at the top), Halos
  `halosAt` (Elite wears the first), and the top rung alone carries
  the Shield of Aegis (pool = 2× entry health, `aegisEntryPool`).
- GAP — LADDER COUNT: the game's coded ladder has TWELVE rungs
  (levels 0–11: Runt 0 · Cadet 1 · Private 2 · rungs 3–8 named only
  "Level N" by `rankName` — Hans has not ruled their names ·
  Veteran 9 · Elite 10 · Warmonger 11), with 12 XP thresholds
  (0 · 25 · 60 · 110 · 180 · 275 · 400 · 560 · 760 · 1010 · 1330 · 1750).
  Hans's doctrine says THIRTEEN levels with Elite at Level 12 and the
  Warmonger above 12. The flip below walks every rung the game
  actually has (12) and shows the game's own names/numbers — a 13th
  rung was NOT invented: a fake rung would fork the battle math every
  fight reads. THE COUNT IS HANS'S STRIKE: either the doctrine's
  count or the code's ladder gives.
- BUILDING AT A LEVEL: the game's hard rule (troop-xp.ts, by
  construction) is that levels are EARNED, never bought — a fresh
  cohort starts at Runt and no path lets a recruit inherit standing.
  So the Barracks build musters by KIND + TIER (the real verb) and
  the new troops join at Runt; the flip is how the commander LOOKS
  at all the levels and reads what each stage is worth. Named here
  so nobody mistakes the build stone for a level-shop.

## INSPECTION — level art inventory (per kind)

- Per-STAGE art: NONE EXISTS, for any kind. No runt cut, no warmonger
  cut, no growth stages — the endpoint-first art road Hans ruled
  (draw Runt + Warmonger in full, grow between) has not been drawn.
- What exists per kind: ONE front cut in the Cave
  (`/art/rooms/barracks/{kind}.webp`; Warden also a true back),
  one portrait per race in `/art/troops/{race}-{kind}.webp`, and the
  generic `/art/troops/{kind}.webp`.
- How the flip presents stages, honestly: the SAME man at every age —
  the kind's one true cut stands at every rung (never another kind's
  or another stage's invented art), his bearing grows a step with
  each rung, and the REAL marks of rank are drawn on him: the blue
  Halo rings at Elite and above (`halosAt`), the Aegis ring at the
  Warmonger. The wall says plainly that per-stage cuts are art owed.
  PER-STAGE ART IS OWED — Hans's call, endpoint-first as he ruled.

## THE BUILD (this branch — commits 12500b3, 75cb0f4, fb1af2e + gate fix)

All in `src/components/rooms/BarracksRoom.tsx` (Cave face) +
one wiring line in `src/routes/play.tsx` (now + onMuster, the same
`act(() => musterTroopsFn(...))` plumbing the Troops tab fires).

1. THE FLIP — a rail of 12 notch stones climbs the cave's left wall
   (Runt at the foot, Warmonger at the top; tap a stone to stand on
   that stage), and dragging the figure himself UP/DOWN climbs and
   descends (sideways still spins him — touch-spin untouched). The
   flip opens where most of the kind stand. At the stage, the wall
   carves: the stage's name in the game's own words (`rankName` —
   ruled names where Hans ruled them, "Level N" where he hasn't),
   its XP threshold, how many of YOUR kind stand there (all tiers,
   `rankGroupsFor`), and the factors the fight reads — attack,
   guard divisor, health, speed. The Bulge redraws at the stage
   (Power carries the stage's attack factor; Numbers counts your
   own standing on the rung; Speed and Rank climb the ladder).
   The figure is the kind's one true cut at every rung (per-stage
   art owed, above), his bearing grows a step per rung, and his
   real rank marks are drawn on him: blue Halo rings at Elite and
   above (`halosAt`), the Aegis ring at the Warmonger, whose carve
   names the Shield of Aegis.
2. BUILD TROOPS — THE MUSTER STONES stand bottom-right in the Cave:
   tier stones T1–T4 (locked tiers stay standing, show their lock,
   and tapping one carves the research that opens it — the game's
   real chain, `tierUnlocked`/`getMusterTech`), count stones
   5/10/25/50/100, and the ledger carved BEFORE the stone fires,
   one fact per line: NEED — cost supplies · HAVE — supplies ·
   SHORT — amount or none · ROOM — places open of the garrison
   cap · READY — training time, then they join as Runts. The
   MUSTER stone fires the real verb; a blocked tap is never dead —
   it carves its reason (locked tier / queue already training with
   its ready clock / supplies short by the exact count / garrison
   full). A training muster reads in the room with its progress
   ember and ready-in clock (the real `home.musterQueue`).

## THE BULGE FIX (Hans's defect report, 21:23 EST — same pass)

- READABILITY: the shipped pentagon drew radius 62–80 inside a
  100-unit viewBox — vertices and labels clipped off-frame (found
  in inspection, field-logged). New frame (-28 -16 156 132) holds
  shape + words; labels carry NAME AND VALUE in outlined amber
  type on a dark rock backing. The wall carve ledger rose to 14px.
- TAP HOLDS: the tap-to-cycle-size wiring (the "clicks forward"
  he felt) is GONE. The pentagon's tap opens THE BULGE DRILL — a
  basalt slab standing in the room: the pentagon large, the five
  axes and the stage facts in 15px carved lines, one fact per
  line. It closes ONLY by its own "Back to the wall" stone; the
  drive proves kind + stage are unchanged by the tap. Advance
  controls (dial, notch rail, claws) are separate from every
  reading surface.
- SHARED? NO — three pentagon copies exist (Cave · BattleReportMail
  · FormationRoom BulgeCarve). This fix lands in the Cave's copy.
  GAP NAMED: the mail face's pentagon (own SVG, 8.5-unit labels)
  and the Formation carve (own SVG, 104px) do NOT inherit it;
  field-logged with the suggested change (one shared Bulge
  component, three mouths). Not silently left — named here, in
  the log, and in the crew report.
- LAYOUT, proven by drive shots: the enlarged carve collided with
  the Bulge, the quarters door, and the muster stones in the right
  column. Final geography: carve top-right (short labels, no
  wraps), Bulge on the open wall over the figure's shoulder,
  muster stones bottom-right, Sleeping Quarters door on the left
  wall above the radar.

## PROOF — driven at phone size (412×915, headless Chrome)

Drive: `site/flow-check/barracks-drive.mjs` (committed) standing
the REAL BarracksRoom in a dev harness (fabricated state; the
harness plays the server's settle on the game's own queue shape —
order in, cohort out at xp 0; queue clock compressed to 5 s for
the drive, every number the room shows is the game's own).
Harness scaffold (src/harness/ + public/barracks-harness.html)
was dev-only and is removed from the tree after the drive.
17/17 checks, run clean three times. Shots in
`site/flow-check/shots-barracks/`:
- 01-cave-warden-runt.png — Warden at Runt: carve ×1.00 across,
  40 yours here, notch rail standing, ledger carved.
- 02-cave-warden-warmonger.png — SAME troop at Warmonger:
  attack/guard/health ×1.40, speed ×1.50, 12 yours here, Aegis
  line, two Halo rings over his head. (The flip pair.)
- 03-cave-bulwark-elite.png — band turned: Bulwark opens at Elite.
- 04-cave-bulge-wall.png — the wall pentagon, words standing.
- 05-bulge-drill-standing.png — AFTER the pentagon tap: the drill
  stands, pentagon large, words plain, information kept.
- 06-muster-training.png — muster fired from the room: the verb
  recorded (warden, 25, T1), queue training in the room.
- 07-muster-landed.png — the roster count moved 52 → 77.

## GATES

- Typecheck EXACTLY 78, three ways: guard script OK (78, all
  baselined) · `bun run typecheck` OK (78) · direct
  `tsc -p tsconfig.typecheck.json` count = 78. (One new TS6133
  from an unused helper was caught by the guard and removed.)
- Suites: troops.test + troop-xp.test + troops-tab.test +
  barracks-hero.test — 101 pass, 0 fail. No test references the
  room's testids. Baseline file fails-9c2866a.txt untouched by
  this branch (no game-logic files changed).

## GAPS NAMED, NOT FAKED

- Ladder count: doctrine 13 vs code 12 — Hans's strike (above).
- Per-stage art: none exists — art owed, endpoint-first (above).
- Reports/Formation pentagons: own copies, fix not inherited
  (above, field-logged).
- Middle rung names 3–8 unruled: the wall shows the game's own
  "Level N" fallback; naming them is Hans's pen.
- POUR: HELD — this branch does not pour until the coordinator
  releases it. Merge to wave-line in wave3-merge-wt, then the
  standing recipe, when released.

## POUR RECORD (Nov 24 2026)

- Released by the coordinator after the timer pour's DONE line.
- Merged `barracks-build` @ 372624b into wave-line: merge commit
  **f06d853** (clean, no conflicts; BarracksRoom.tsx, play.tsx,
  this checkpoint, the drive script).
- Re-gate on the MERGED tree: typecheck EXACTLY 78 three ways
  (guard OK · `bun run typecheck` OK · direct tsc count 78);
  barracks suites 101 pass / 0 fail; full suite 6232 pass / 34 fail
  — zero NEW failures: 29 stand in the 9c2866a baseline, the other
  5 (small-wires ×2, turret-slice-2 ×2, walkthrough pins ×1) proven
  to fail identically on the pre-merge tree be935d2, and 2 baseline
  failures (War Room tab bar, slot-loads name) now pass.
- Fleet poured from f06d853, missing-files check every leg,
  every world's /api/health serverBuild verified = f06d853:
  TEST (stamp landed; health still down/database — the known
  Neon-side outage, not the pour; proj.py settings neutralized
  and restored, verified by GET) · production up · grays up ·
  nephilim up · anunnaki up · ashtar up.
- One runtime restart killed the first ashtar build mid-write and
  one retry was OOM-killed under crew contention; the leg was
  rebuilt from the verified tree and deployed only from that
  verified output.
- DONE 2026-11-24T06:06:08Z — fleet uniform on f06d853, fail=0.
