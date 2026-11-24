# ARENA CHECKPOINT — spacing + the holler + the reserve contract

Crew: arena-spacing · Branch: `arena-spacing` off wave-line 59a94c1 ·
Worktree: ~/workspace/arena-spacing-wt · Date: Nov 24 2026
**POUR HELD** — built, proven, checkpointed. Nothing poured.

Commits:
- dfa8bfb — Arena spacing: the separation law (construction)
- d9b73c2 — Response squads: the holler + the sim separation pass
- b810d05 — Arena tests: floor assertions in the repo's typed matcher shape
- 5d7c3cb — Arena tests: ceiling assertions in the typed matcher shape too

---

## ITEM 1 — TROOP SPACING (Hans: skins stack; you can't tell who's getting hit)

**Where the positioning math lives** (found, not guessed):
- `game/war/battle-scene-model.ts` `buildUnits` deals every figure's
  muster start (x/y) and fighting stand (tx/ty) from pure random draws
  inside lane spreads — the staging band is ±0.03 deep and the fighting
  jitter ±0.05, so figures of a 10-man kind routinely landed on the
  same ground. Nothing anywhere enforced a minimum distance.
- In the fight (BattleScene.tsx), orders preserve centroid-relative
  offsets (good), but hot drops stamp a whole squad ±0.025 around ONE
  point and cover-follow stamps the coverer onto the covered squad's
  centroid + 0.07 — the fight itself re-stacked what construction dealt.

**The fix — one law, two enforcements** (`game/war/unit-separation.ts`):
- `MIN_UNIT_SEPARATION = 0.06` world units = 6 m at the scene's own
  scale (100 m per world unit) = one body width: figures stand
  0.03–0.056 tall, so 0.06 is shoulder-to-shoulder at its tightest,
  never overlapped.
- `relaxSeparation` — a deterministic pairwise relaxation (fixed pair
  order; coincident pairs split on an index-derived bearing; NO
  Math.random, so per-seed scene stability and replays are untouched).
- Construction (buildUnits, before the scene ships): fighting stands
  relaxed per side — across squads too, so two squads' stands can't
  stack either — and muster starts relaxed per entry wave. The random
  layout stays; the stacks in it don't.
- The sim (BattleScene step, after unit movement + charge + cover +
  follow, before combat reads positions): `separateLiveUnits` relaxes
  every standing figure (advancing / holding / engaged / withdrawing)
  3 passes a tick. Staging figures keep the scatter law (they stand in
  the drop); descending figures are the scatter law's own business;
  the dead don't move. Orders, ranges, targeting, damage — untouched:
  the pass moves bodies, never minds.

**Named tactical honesty** (the brief: name it, don't hide it):
- A fighting stand can sit a few hundredths of a world unit from where
  the old pure-random layout put it — inside the ±0.05 jitter the
  random layout already carried. No weapon range, targeting rule, or
  damage number changed anywhere.
- A figure packed hard against the movement line-clamp face can be
  nudged ≤ ~0.03 past the line by a separation push (the charge
  tolerance is +0.045; the push is smaller than the tolerance the
  charge law already allows). Noted, not hidden.

**Proof:**
- Unit: unit-separation.test.ts — a 20-figure coincident blob relaxes
  to ≥ the law; determinism (same input → same field); clear points
  unmoved; world clamp respected; separateLiveUnits touches only
  standing states; construction tests on buildDemoScene +
  sceneFromBattle (per-side stands and per-wave musters ≥ the law,
  sceneFromBattle deterministic).
- Glass: PARKED mid-proof by the memory watchdog (Nov 24 ~15:44 EST)
  — see GLASS STATE below. The law stands proven by the unit +
  construction proof above; the live-fight sampling is scripted and
  ready, not yet run to a verdict.

## ITEM 2 — RESPONSE SQUADS: THE HOLLER (Hans)

**The judge** (`game/war/response-holler.ts`, pure, fully unit-tested):
- A squad's attrition = strength lost (Σ hp01, the dead count 0)
  against the strength it ENTERED with (Σ entryHp01, stamped at scene
  init — no new bookkeeping).
- It fires for an ATTACKER squad (the commander's own channel; the
  defender blob never hollers on it) only when ALL stand:
  attrition ≥ 0.30 (PENCIL) · attrition leads the mean of every other
  ENTERED squad on the field, both sides, by ≥ 0.15 (PENCIL — the
  RELATIVE law: an even pounding is no one squad's emergency) · the
  squad took direct fire within the last 10 sim-seconds (the scene's
  existing squadUnderFire stamp — present tense, not old wounds) ·
  ≥ 2 men still standing (a wiped squad has nobody on the radio).
- ONE voice at a time: 25 s global cooldown, 60 s per-squad cooldown
  (PENCILS). The worst qualifying squad speaks; ties break by squad
  id — deterministic.
- The need rotates by call count: cover → backup → reinforcements.
  The line names the squad and the need, plainly:
  "Squad 1 — Main — we're taking heavy losses! We need cover, now!"

**The voice** (BattleScene, after damage flushes, 0.5 s throttle;
guided drill exempt — no hustle comms, owner 2026-11-05):
- A critical comms bubble (new `holler` kind in battle-comms.ts)
  sourced by the squad's name, carrying the spoken line verbatim.
- `voiceEngine.cue(...)` — the game's own voice path: the squad
  leader's voice where a direction is defined for him
  (voiceDirectionFor on the leader's name slug), else the field
  voice (narrator direction).
- A 6-second highlight pulse on the calling squad's figures, so the
  commander sees WHO called, not just hears it.

**Boundary of the recency signal (named):** squadUnderFire is stamped
by the direct-fire exchange only — turret fire, siege shells and
splash deal damage without stamping (pre-existing; the RETURN FIRE
window reads the same stamp). A turret-only pin doesn't refresh the
gate. Field-logged with a suggested change (stamp at the damage
ledger, one write site).

**Proof:** response-holler.test.ts — fires once for the worst squad
past threshold + lead with fresh fire; silent on even attrition, on
sub-threshold hurt, on stale fire, on a wiped squad, for the defender,
for a squad still in staging; global + per-squad cooldown discipline;
need rotation; line names squad + need. Glass: PARKED (see GLASS STATE) — the staged pounding is
scripted in the drive (Squad 2 held through its real quick-pick
Hold stone; Squad 1 fights alone; the drive watches the comms
lines, the cooldown discipline, and the cover map) but was not run
to a verdict before the park.

## ITEM 3 — THE RESERVE RESPONSE: CONTRACT COMPLIANCE (follow-on)

**Precondition NOT met on this base — no private fork built** (the
brief's own rule). The reserve record does not exist on wave-line
59a94c1: formations.ts there carries no squad category or duties.
The Formation Room crew (branch click-truth) HAS since built the
record on their branch (read directly, Nov 24 2026):
- `FormationPlanGroup.category?: SquadCategoryId` with
  `SquadCategoryId = "reserve"` (v1's only ruled category);
  `SQUAD_CATEGORIES.reserve.defaults` = `hold-back` +
  `cover-worst-hit` ("Cover the worst-hit squad"); ONE reserve per
  formation (their sanitizer is the backstop); duties/custom lists
  ride the same group record. Their checkpoint
  (~/workspace/click-truth-wt/CLICK-TRUTH-CHECKPOINT.md) had not
  landed yet at this writing.

**The contract this build already satisfies, and the follow-on's
exact shape:**
- TRIGGER: Item 2's holler event IS the contract's trigger — the
  pickHoller call (worst-hit squad, relative attrition, cooldowns)
  is computed in the scene step every 0.5 s; the follow-on hooks the
  same call object (squadId + need).
- RECORD (when it lands on wave-line): the deployed battle's
  formation plan groups — the group whose `category === "reserve"`.
  No reserve group → no response, ever (this build's behavior today,
  structural: nothing in the scene designates or moves any squad in
  answer to a holler).
- EXECUTION SEAM (exists today): `ui.squadCover[reserveSquadId] =
  holleringSquadId` via setSquadCover (game/war/squad-command.ts) —
  the scene's cover block then moves the reserve onto the covered
  squad with the ordinary mechanics (order stamp + delay, offset
  toward its own edge, cover-follow re-stamps). The reserve's
  `hold-back` default is its pre-holler posture: it stands with the
  RESERVE wave and does not advance past its stand until the cover
  duty calls it.
- STRATEGY BOUNDARY (Hans, hard): the holler only reports need; the
  answer exists ONLY where a player designed a reserve into his
  formation. The system never auto-designates one. This build moves
  nothing in answer to a holler — on glass, with no designed reserve
  in the scene, no cover comes (the drive's no-cover watch is part
  of the parked glass phases — the structural truth stands on the
  code read: nothing in the scene answers a holler with movement).

## GATES

**Typecheck — ZERO NEW, proven by set-diff (three ways):**
- The guard's frozen baseline file says 78, but the PRISTINE BASE
  (59a94c1, dumped through the guard's own collectDiagnostics)
  totals **84**: TS2307 2 (file allows 1) and TS2345 14 (allows 9)
  are pre-existing wave-line debt that arrived with/before the
  server-ticker merge — the "exactly 78" verifications were run on
  pre-merge branch trees. The guard therefore fails identically on
  the untouched base; that is a wave-line condition for the
  coordinator, not this branch's making, and this crew did not
  re-snapshot the baseline (debt is paid down, not blessed — and
  paying another crew's six is outside an arena brief).
- THIS branch: 84 total, undefined identifiers 0, and the full
  diagnostic set (file + code + message) is IDENTICAL to the base's,
  ignoring line shifts. `bun run typecheck`, the guard script, and
  the direct collectDiagnostics dump agree.

**Targeted suites:** unit-separation (11) + response-holler (10) +
battle-comms + battle-scene-model — 80 pass / 0 fail. Full war +
BattleScene families: 1363 pass / 10 fail, and all 10 fails are
accounted for before my branch existed (baseline file: arrival
slice 2, assault crew overflow, capacity enforcement, battle
windows pinned, turret slice 1 ×4; known reproduced-on-base extras:
turret slice 2 ×2). Zero new.

**Full suite:** 6372 pass / 3 skip / 26 fail (6401 tests). Set-diff
of failing NAMES vs ~/workspace/tools/logs/fails-9c2866a.txt: the
only names failing here and absent from the baseline file are the
five known reproduced-on-base extras (small wires ×2, turret
slice 2 ×2, walkthrough ×1); ten baseline names passed this run
(the account/password flake family + War Room tab bar). ZERO NEW.

**Harness:** flow-check/arena-spacing-drive.mjs is committed with
the branch (the glass driver; house lib.mjs CDP pattern).

## GLASS STATE — parked by the memory watchdog, Nov 24 2026 ~15:44 EST

The drive (412×915, headless Chrome via flow-check/lib.mjs, local
serve-dist + tls-front on the Draconians world) ran five times;
every failure was a RIG failure, debugged and fixed in the script:
1. Browser wiring: launchChrome returns {proc, wsUrl} — the drive
   now connects CDP.connect(wsUrl) per the house pattern.
2. The BETA signup card stands over the star map's lower half with
   the Draconian world behind it. Real find, worth a player's note:
   the card is dismissible via its own stone (data-testid
   beta-signup-hide, label "Hide") — the drive folds it first.
3. The star map's planets never hold still for a two-read stable
   pick; the drive now taps the freshest point after four unstable
   reads (the house fallback).
VERIFIED ON GLASS before the park: the journey runs landing →
language → account → TAP TO ENTER → the Sealed System, with the
beta card folded and all six worlds standing (screenshots in
site/flow-check/shots-arena/).
NOT YET RUN TO A VERDICT (the park landed during run 5's journey,
before founding completed): the practice scene mount; phase A —
live min-pair sampling across a joined fight + contact/mid-fight
screenshots; phase B — the staged pounding (Squad 2 held, Squad 1
alone), the holler firing once inside its discipline, and the
no-cover watch. On resume: `cd site && bun
flow-check/arena-spacing-drive.mjs` (it builds the tree itself;
FLOW_SKIP_BUILD=1 reuses dist). The arena-spacing-drive,
serve-dist, tls-front and .flow-profile-arena Chrome processes
were all killed at the park; ports 4621/443 verified free.

## NAMED GAPS / PENCILS

- Holler constants are PENCILS (marked in response-holler.ts):
  30% floor · 15-point lead · 10 s recency · 25 s / 60 s cooldowns.
  Hans's strike tunes them; the structure (relative, one voice,
  cooldowns) is his law as ordered.
- Turret/siege/splash don't stamp "under fire" (above; field-logged).
- The holler voice uses the squad leader's defined voice or the
  field voice; squads carry no per-squad voice identity of their own
  (none is defined anywhere in the game today).
- Camera untouched, as ordered. The mild background warpage was not
  chased and its cause was not isolated in this pass.
