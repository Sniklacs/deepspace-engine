# Troop Experience — the 12-level ladder, Halos, and the instructor pipe (owner rulings, Oct 21 2026)

> Status: **RULED Oct 21 2026 — the ladder BUILT Oct 22 2026 (§8).**
> Ruled by Hans Oct 21 2026
> (~06:05–06:26 EDT), braided with the Spy Wars rulings the same hour
> (`design/spy-wars.md`). Entered the same day. Distinct from
> `design/leader-xp.md` (leaders/heroes) — this ladder is for **troops**.
> Season frame: `design/seasons.md` (troops are board — they wipe; see
> §4 for the one bend).

---

## 1. The ladder — 12 levels

Ranks climb to **LEVEL 12** (owner corrected 10 → 12). Named rungs:

**RUNT** (owner's word, spelled R-U-N-T — the smallest soldiers) →
**CADET** → **PRIVATE** → *(middle rungs TBD — the owner's to name)* →
**VETERAN** → **ELITE** → **one more above Elite, unnamed — his to
name**.

**Pacing:** the first levels go pretty quick for an active player; the
approach to Elite goes substantially slower but stays doable for a
fairly active player.

## 2. The Halo

- **Elite visual: a BLUE HALO over the head** — easy to see, slightly
  animated/wavy, "almost real," a deliberate pretty effect.
- **Per Halo: +20% hit points, +20% defense, +20 attack.**
- **Role-flavored aura:** a Halo on a **logistics** unit radiates
  **+20% shield** per Halo given off.
- **Halos feed REVERB**: Halo bonuses count into the loadout reverb
  rating — fielding more elites raises the force's reverb against a
  target's recommended reverb. The elite-count composition choice and
  the reverb check are the same decision read two ways.
- **Stacking toward ~200% is BY DESIGN**: Halo bonuses stack with count
  fielded — a deep elite force can reach ~200% bonuses on
  damage/defense/health ("these guys can get pretty powerful... so the
  battles do get more intense"). The season arcs from low-bonus early
  fights to halo-stacked endgame battles. Counterweights: the ladder is
  symmetric for all sides, and Elite is earned slowly. Elite deployment
  count is a deliberate composition choice, not an automatic max.
- **Speed is the tight stat.** Unlike HP/defense/attack, total lifetime
  speed gain across the whole ladder is only about **+50%** ("and
  that's plenty fast I think"). **CORRECTED by the owner (Oct 21
  2026): the gain accrues BY RANK — each rank-up carries its share of
  the +50% — not as a calendar drip over weeks.** The ~10 weeks is the
  expected time an active player's units take to climb, not the
  mechanism; the +50% is a hard cap at the top of the ladder.
  New-troop (base) speed is correct **as is**.
- **Attributes must TAKE HOLD (owner, Oct 21 2026):** when this ladder
  is built, every per-rank attribute (HP / defense / attack / speed /
  halo effects) must be verified as actually applying in the combat
  math — a displayed bonus that does not land in the fight is a bug,
  and the build's proof must show the numbers moving. Troop movement speed also goes **up overall** as a
  tuning direction (battle-view packet), and faster troops stay
  controllable because voice commands land at the speed of speech
  (`design/battle-voice-command.md`).

## 3. Instructors ⇄ Assassins — one pipe, two signs

- **Instructors add experience quicker** — an XP-rate accelerant. The
  owner floated **~50%** as the scale of the training boost. Assistant
  shaping, **for the owner's pen, not ruled**: the bonus speeds the
  CLIMB, not the ceiling; stacking runs to a hard cap; instructors are
  mortal and targetable.
- **Assassins take experience away** by killing instructors
  (`design/spy-wars.md`): the victim's troops progress slower and can
  be knocked backward in experience. Saboteur cuts production
  **quantity**; Assassin cuts training **quality**.

## 4. The season bend — Elites return as instructors (direction adopted, numbers unruled)

Troops do not carry across seasons (the board resets,
`design/seasons.md`). The bend adopted in conversation Oct 21:
**surviving Elites return next season as an INSTRUCTOR CORPS** — the
soul persists through the men who teach it. Formal ruling and numbers
(the instructor bonus figure, caps) await the owner's daylight pen;
nothing in §§1–3 depends on it.

> **Reading under the Barracks-hero revision (Oct 22 2026, §7):**
> this note stays as FUTURE DESIGN. The built instructor machinery
> was thrown out the same day it shipped (§6); what survives of this
> idea is its direction — the soul persists through the men who teach
> it. Read forward, the rollover feeds **heroes into the roster**: a
> returning Elite's soul persists as a hero, and a hero is exactly
> who can hold the Barracks (§7). No machinery is built on this note;
> it waits for the season-rollover build and the owner's pen.

## 5. DREAM SQUAD (owner-ruled addition, Oct 22 2026)

A squad built **entirely of Elite-status troops** — every member Elite
or above on this ladder, whatever rank above Elite they hold — becomes
a **DREAM SQUAD** and gains, **on top of all existing bonuses**:

- **+20% damage**
- **+20% defense**
- **+20% health**
- **+40% attrition rate counted against the opponent** (they kill
  faster — implemented in the battle scene as a ×1.4 factor at the
  scene's attrition choke point: every damage amount enters the
  attrition ledger through `dealDamage`, and Dream-sourced amounts
  accrue the extra 40% there)
- **+15% movement speed**

**The gate is all-or-nothing** (the owner's words): *"If you have any
Cadet or Private or Runt in that squad it kills the whole bonus."* One
member below Elite and the entire bonus is dead — no partial credit.

Detection reads the squad's real member ranks (battle/server state),
never a UI guess. Since the ladder build (§8), ranks are earned and
live: detection, the five bonuses at the scene sim's shared stat
points — damage choke point, damage-taken multiplier, normalized-hp
divisor, movement step — and the editing surface's badge + why-line
all read the roster's real cohort records. The war-layer B4 strength
formula (battle-engine.ts, ratified closed input list) is
deliberately untouched.

**Gate v2 (Oct 22 2026, §7):** the gate's second half — first ruled
as an Advanced Instructor posted to the squad (§6) — is now the
**Barracks hero's seasoning**: a hero must hold the Barracks with
training experience at or past the Dream bar. The ranks half is
unchanged.

## 6. Instructors by training — the second door (owner-ruled, Oct 22 2026) — SUPERSEDED the same day by §7

> **SUPERSEDED (owner, Oct 22 2026):** *"Take the instructors, throw
> them out, replace it with a hero."* The schoolhouse below was built
> in the morning and removed in the afternoon revision; §7 is the
> living system. This section remains as the record of what was ruled,
> built, and replaced — and of the pacing intent (a Dream Squad
> reachable on the road to week 6) that §7 inherits.

§4's season-rollover corps stays the first door. The owner ruled a
second door, open **this season**: *"Make them available through
training so we can get them installed — that way we can have a chance
to have Elite Dream Squads by 6 weeks into the season."* And
confirmed: **an instructor must be ADVANCED — trained himself — to put
a Dream Squad together.** The Dream gate (§5) therefore has two
halves: every member Elite+, **and** an Advanced Instructor posted to
the squad.

Built v1 on the muster pattern (`war/instructors.ts`): an instructor
is trained **from your own garrison** (one serving soldier leaves the
roster for the schoolhouse; supplies + a 3-day course), then an
**advancement course** (7 days) makes him Advanced. One course at a
time; posting is exclusive (one instructor per squad, one squad per
instructor). An assigned instructor speeds his squad's XP climb —
implemented as the `squadClimbMultiplier` seam at **+50%**, which is
the §3 figure the owner floated and the assistant framed **for his
pen, not ruled**; all course costs/clocks are likewise provisional
tuning, chosen so the instructor half of the Dream gate is reachable
by a focused player well inside week 6 (basic + advanced = 10 days
from a standing start) — the binding constraint on a week-6 Dream
Squad is the Elite climb itself, whose pacing belongs to the ladder
build. Spy Wars tie (design only): Assassins drain instructors (§3) —
a trained schoolhouse is now a target worth posting, and worth
defending.

## 7. THE BARRACKS HERO — the training arm is a hero (owner revision, Oct 22 2026)

The owner's words: *"Take the instructors, throw them out, replace
it with a hero. We assign a hero to the Barracks — that hero has
dominance over the formations and over the War Room. That hero is
basically the military training arm. In order to get the Dream
Squad, he has to have experience. He gains experience from building
troops, from making formations. So he is the one Escort that needs
to be in the Arena running practice formations when you run them —
the more you do, the more experience he is, and then he will be able
to put Dream Squads together."*

Built in `war/barracks-hero.ts` (the schoolhouse module, its API
verbs, state, tests, and copy keys are removed whole):

- **The slot.** One hero assignment on the Barracks — one of the
  player's own heroes (the founding prologue roster + deed-earned
  heroes, the same union the hero gear reads). Sticky: he holds the
  post until the player manually changes it. The Barracks panel shows
  him as the training arm; the War Room header names him in one
  authority line ("The formations and this room answer to ___").
  MERGE SEAM: the field-assignment system (sticky per-field Escorts,
  managed on the Heroes/Loadout pages) is being built by another
  packet on another branch; this slot is Barracks-local state in the
  same pattern and reconciles into that system at merge — it is not
  a second global assignment system.
- **His experience.** A training line of his own: per-hero,
  locked in, separate from battle XP, troop ranks, and gear. It
  accrues **only to the hero currently holding the post**, from the
  training arm's three kinds of work, wired to the real seams:
  - **Building troops** — muster completions, counted inside
    `advance()` off the orders the tick actually completed, per
    troop.
  - **Making formations** — formation saves: the War Room's save
    door, formation muster, and the Builder's plan save.
  - **Arena practice** — practice formations/battles launched in the
    Arena with him as the Escort. Practice launches are client-side
    scene builds with no other server event, so the packet created
    the seam: a practice-record verb the Arena fires on launch
    (squad-book deploys, standalone formation launches, the practice
    watch scene).
  A rotated-out hero keeps every point (locked in, like escort
  experience); he gains nothing while off the post.
- **Dream Gate v2.** `dreamGateForSquad`: every member Elite+ (the
  §5 ranks half, unchanged) **and** a Barracks hero posted whose
  training experience is at or past the Dream bar. The seasoning is
  a property of the hero, not a per-squad posting — he covers every
  squad the Barracks fields. `buildSquadBookScene` enforces the
  same gate; the editing surface shows it in one line with Go paths
  (to the Barracks hero; to Arena practice).
- **The climb seam, re-pointed.** `barracksClimbMultiplier` replaces
  the schoolhouse's `squadClimbMultiplier` at the same call shape:
  while a hero holds the post, the climb runs at ×(1 + 0.5). The
  +50% is still the §3 figure the owner **floated** and the assistant
  framed — **NOT owner-ruled**. The ladder build (§8) consumes it:
  every troop-XP accrual is multiplied by it.

### Tuning (all provisional, named constants in `war/barracks-hero.ts`)

| Constant | Value | Seam |
| --- | --- | --- |
| `BARRACKS_XP_PER_TROOP` | 1 XP | per troop whose muster completes |
| `BARRACKS_XP_PER_FORMATION` | 10 XP | per formation save |
| `BARRACKS_XP_PER_PRACTICE` | 5 XP | per Arena practice run recorded |
| `BARRACKS_DREAM_XP` | 200 XP | the Dream bar |
| `BARRACKS_CLIMB_BONUS` | +50% | climb multiplier while posted — NOT owner-ruled |

Pacing arithmetic for the bar: a working trainer's ordinary day —
~20 troops mustered, one formation made, two practice runs — earns
~40 XP, crossing 200 inside the first week; a light hand (~10 XP/day)
crosses around day 20. Either road lands the hero half of the Dream
gate well before week 6, so as under §6 the **Elite climb itself
remains the binding constraint** on a week-6 Dream Squad — its
pacing belongs to the ladder build.

## 8. THE LADDER BUILD — accrual, live (Oct 22 2026)

Built in `war/troop-xp.ts` on the squad-editing branch, on top of the
squad packet + §7. What the owner ordered proven is proven in
`troop-xp.test.ts`; the Barracks surfaces are driven in
`flow-check/squad-check.mjs` Journey 4.

### The persistence model — XP lives on the cohort

The live army is cohorts (`TroopCohort {type, tier, count}`), not
individual soldiers, so XP attaches where the bodies actually live:
**`TroopCohort.xp` is the experience of EACH member of the cohort** —
uniform across it, because a cohort musters together, fights
together, and ages together (troops.ts' own fiction). Every member's
level = `rankLevelForXp(cohort xp)`. The owner's two hard rules hold
by construction:

- **Casualties never reset the survivors.** Billing shrinks `count`
  only; nothing in any casualty path touches `xp`.
- **A fresh recruit never inherits Elite.** Muster completions and
  mercenary hires create NEW cohorts at xp 0, and no code path merges
  cohorts, so veterans are never diluted either.

Known seam (flagged): a deserting band does not carry its cohorts'
XP into the wild (`spawnBand`'s shape predates the ladder) — hired
deserters return as Runt cohorts. Band XP carriage is a future shape
change, not silently assumed here.

### Sources — battles only, at resolution, to the survivors

No idle or time-based accrual exists. XP lands at exactly the seams
where battles already resolve against the real roster:

- **`resolveRosterCasualties`** (roster-commit.ts): every local
  segment accrues BEFORE its casualties bill (or its lock releases,
  on the zero-casualty branch). Attribution mirrors the billing walk
  exactly — the war layer's fiction fields the NEWEST cohorts first
  and bills them first — so the members paid are precisely the
  members left alive. The dead earn nothing.
- **Arena bloodless bouts**: the whole span walks home and earns at
  the drill rate (×0.5) — drill teaches, less than war.
- **Foreign billings** (`applyBillForeignCasualties`): the sender's
  survivors earn when the casualty fx lands, at the neutral base
  rate — the fx carries no outcome, so no win/loss factor is
  invented for it.

Per-survivor XP = base × outcome (win ×1 · standoff ×0.8 · loss
×0.6 — a loss still teaches) × the Barracks climb multiplier (§7,
×1.5 while a hero holds the post) × the arena factor where it
applies.

### Thresholds and factors (ALL provisional tuning, one constants block)

Cumulative XP to reach each rung (`TROOP_XP_THRESHOLDS`): 25 · 60 ·
110 · 180 · 275 · 400 · 560 · 760 · 1010 · **1330 (Elite)** · 1750
(top rung — owner-named Oct 22 2026: the **Warmonger**, in
`RANK_NAMES` in troop-ranks.ts, so `rankName` reads it wherever
ranks are displayed).

Per-rank factors, all read off the ONE canonical mapping
`rankFactor(level) = 1 + 20% × halos` in troop-ranks.ts (Elite = 1
Halo → ×1.2; top rung = 2 Halos → ×1.4):

- **Attack** — `rankAttackMul` at the scene's fire exchange and on
  siege shells (`rankSrcMul` rides the shell like `dreamSrc`).
- **Defense** — `rankDefenseDivisor` inside `dmgTakenMul`.
- **Health** — `rankHealthScale` in the flush divisor (normalized-hp
  scene: pool size IS the divisor), stacking with the Dream scale.
- **Speed** — `rankSpeedMul`: ×(1.5)^(level/11) — the +50% lifetime
  cap, accrued BY RANK, reaching exactly ×1.5 at the top rung.
- **Warden shield (role flavor)** — `rankShieldMul`: each covering
  Warden's shield contribution sums its rank factor, so one Elite
  Warden's umbrella is 0.36 instead of 0.30 (the shared `SHIELD_MAX`
  0.75 cap still binds at full coverage — flagged tuning).
- **Reverb** — `forceReverb` weighs ranked items by `rankFactor`:
  Halos feed reverb (§2). Rankless forces (the Chorus) are unchanged.
- **Charge** — the voice branch's `haloRankFactor()` placeholder in
  war/charge.ts (vc-additions) was defined "until the XP ladder
  lands": at merge it delegates to `rankFactor` here, so a charging
  Elite weighs the same in every system.

The war-layer B4 strength formula (battle-engine.ts) remains
untouched — rank power reaches real fights through the scene sim and
through reverb, not through the ratified closed input list.

### The week-6 arithmetic (the owner's pacing target)

Base rate 25 XP per surviving member per battle. A focused player
fights ~13 battles a week (raids and site runs are the core loop —
roughly two a day). All wins, no Barracks hero: 13 × 25 = **325
XP/week** → 4 weeks = 1300 (Veteran, one rung short) → **Elite
crosses on the second battle of week 5**. With mixed outcomes (⅔
wins: ≈21.7 XP/battle average) the crossing lands inside **week 6**
(≈260 XP/week → 1330 in ~5.1 weeks). With a posted Barracks hero
(×1.5 climb) even the mixed road crosses in ~3.5 weeks. The honest
caveats: casualty-heavy roads slow the climb (replacements start at
Runt and the squad's Dream gate judges who actually fields), and
the Barracks-hero half of the gate (§7) crosses its 200 bar inside
week 1–3 on the same activity — the Elite climb is the binding
constraint, as designed. **A focused player has a real chance at an
Elite Dream Squad by week 6** — the target holds at these rates.

### Surfaces

- **TroopsTab** — a Seasoning strip reads the garrison's earned
  spread off the cohort records, rung by rung (Elite+ chips lit).
- **SquadsPanel** — the Dream gate is judged LIVE
  (`dreamGateForSquadLive`): the book's counts resolved against the
  roster's ranked cohorts from one joint pool, best first — the same
  draw `buildSquadBookScene` deploys with, so the why-line and the
  battlefield never disagree. Editor rows name the Elite-or-above
  count held per type×tier.
- **Deploys** — standing-squad scenes stamp each unit's real rank;
  the doctrine path stamps per-cohort ranks. The blue Halo visual
  itself (§2) is scene art and rides the rank the units now carry —
  rendering it is the art pass's, not this build's.

### Proof split (stated plainly)

- **Sim/resolution level (unit tests)** — the combat factors composed
  exactly as BattleScene composes them (hits-to-kill move 1.44×,
  a blow-for-blow duel flips, speed distance ×1.5, Warden shield
  +20%/Halo, Dream stacking); accrual through the real resolver;
  Dream end-to-end through the real scene builder. The scene
  component is canvas/React with no headless harness — the same
  split the Dream packet used.
- **Driven (probe)** — the Barracks surfaces render off real cohort
  state on a fresh account (all-Runt spread, honest-zero Elite
  line). No probe account can fight a roster-committed war battle,
  so accrual itself is never faked in the probe.

### Tuning table (all provisional — `war/troop-xp.ts`, `war/troop-ranks.ts`)

| Constant | Value | Meaning |
| --- | --- | --- |
| `TROOP_XP_PER_BATTLE` | 25 XP | per surviving member per battle |
| `TROOP_XP_WIN/STANDOFF/LOSS_FACTOR` | 1 / 0.8 / 0.6 | outcome factors |
| `TROOP_XP_ARENA_FACTOR` | 0.5 | bloodless Arena drill rate |
| `TROOP_XP_THRESHOLDS` | see above | cumulative XP per rung |
| `HALO_BONUS` | +20% | per Halo (attack/defense/health/reverb/charge) |
| `TROOP_SPEED_TOTAL_GAIN` | +50% | lifetime speed cap, by rank |

### The Warmonger Bonus — the Shield of Aegis (owner Oct 22 2026)

The top rung's name and its last bonus, both the owner's: *"call
them Warmongers… Warmongers have their own shield, the Shield of
Aegis… this is their last bonus… called warmonger bonus because
he is warmonger."* Completed the same sitting: the shield is sized
to the Warmonger's **current** hit points and **re-forms at that
size for each battle** — a Warmonger who ends a fight with shield
broken and HP halved, thrown into another battle without R&R,
fields his halved HP under a shield double that size; R&R restores
his HP and the shield follows it up. **Then the owner corrected
the size in numbers** (Oct 22 2026): the pool is **DOUBLE** the
troop's current hit points — not equal to them. *"If the troop
has 109 hit points the Aegis shield has 218… it needs 218 hits to
spend it out. Then armor starts getting hit for 109"* — only after
the full 218 is spent does his own 109 begin to bleed. Total soak
= **3× the bare troop**. (The first build carried pool = entry HP
— 109 shield / 218 total, half this ruling — and was corrected the
same day.)

**The rule as built** (`aegisEntryPool` / `aegisAbsorb` in
`war/troop-xp.ts`, `aegis01` on the scene unit):

- **Warmongers only** (level 12). Elite and below carry no pool.
- **Pool = 2 × the unit's entry health.** At battle entry (both
  BattleScene init seams) the pool is derived from the health the
  unit actually enters with — `aegis01 = 2 × entry hp01`. There is
  no stored shield state and **no regeneration** inside a battle
  (the owner stated none): what burns stays burned until the next
  entry re-derives it.
- **Takes damage first**, at the flush choke point — the scene's
  one HP-damage site. Interaction order, the simplest true reading
  of "stacks on top, takes damage first": the **Warden umbrella**
  absorbs first (it is an outside projection, and it regenerates
  while its Wardens live — letting it eat first costs the
  Warmonger nothing), then the **Aegis** (the troop's own shield,
  directly over his HP), then **HP**. The owner's words bind the
  Aegis against the troop's hit points, and there it is absolute:
  HP does not move until the pool is spent.
- **Units make the tripling exact.** The pool is kept in the
  scene's normalized-hp units, where hull damage is already
  divided by the health scales (rank × Dream): a pool of 2 × entry
  hp01 soaks precisely twice the fire of the health bar beneath
  it, under every composition. Proven in `troop-xp.test.ts`, in
  the owner's own numbers: hits-to-kill for a Warmonger is **327**
  — 218 hits spend the shield, then 109 more bleed the man —
  against **109** for the identical troop without the pool
  (exactly 3×); a Dream Squad of Warmongers keeps the tripling
  (471 vs 157 — the Dream factors compose on top); at 50% entry
  health the pool is 1.0 (a full bar, double his current health)
  and the total soak is 1.5 bars — 3× his current health — and
  back to 327 at full entry.
- **Reverb**: reverb reads survivability through health, so the
  Aegis counts at face — the factor is the total soak in units of
  the man himself: `aegisReverbFactor` ×3 (1 the troop + 2 his
  pool) composed into `forceReverb` on top of rankFactor (a
  Warmonger member weighs 1.4 × 3 against an Elite's 1.2).

**The honest gap (flagged, not papered over):** troop HP does not
persist across battles in the current model — scene builders field
every unit at hp01 1, and casualties are billed as cohort counts;
there is no wounded state and no troop R&R mechanic today (the
training scene's half-strength garrison proves sub-1 entries exist
in the model). So today every Warmonger enters at full health and
fields a full Aegis. The derivation is written against **entry
health**, so the day a wounded state lands, a half-health
Warmonger fields an Aegis sized to that half (double it: a full
bar) with no change here — the worked example's math is already
pinned in the tests. No persistence
layer was invented for this packet.

**Proof split:** the Aegis lives and dies inside one battle's
sim, so its claims are test-pinned at the composed choke points
(the same split as the ladder itself) — no probe account can field
a Warmonger, and none was faked. The squad flow-check is
unchanged. Rendering the Aegis (its own ring over the unit) is
scene art, like the blue Halo — the art pass's work; the flush
already fires the shield-hit shiver where the Aegis burns.
