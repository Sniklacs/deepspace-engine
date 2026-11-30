# Battle Voice Command — speak-or-type orders (owner rulings, Oct 21 2026)

> Status: **RULED — not built.** Ruled by Hans across ~05:23–06:26 EDT,
> Oct 21 2026 ("I know what the battle zone is missing"). Entered the
> same day. Related: `design/battle-view-final-form.md` (the declutter
> this system makes possible), `design/cockpit-command-layer.md` (the
> tap-command layer voice joins — tap remains a full door).

---

## The system

- **Speak-or-type commands** behind the battle zone: the commander
  speaks orders instead of hunting, scrolling, and clicking mid-fight.
  Voice is an **input door onto the existing orders** (move / advance /
  hold / fallback / commit reserves) — not a second command system.
- **Push-to-talk, keyed by a beep.** Never an always-open mic.
- **Grammar: NAME + DIRECTION/VERB + DISTANCE.** The owner's own
  examples, verbatim:
  - "Delta squad, hold fast and cover Alpha squad" — inter-squad COVER
    order.
  - "Dictator squad — set siege distance maximum, fire at will" —
    siege-distance setting + fire-at-will.
  - Earlier sketches: "Frank, left"; "North, 10 paces" — units
    addressed by name, movement by compass direction and paces.
  The grammar is richer than unit+verb+target: cover orders between
  squads and stance/distance settings are in.
- **The system talks back.** Squads/heroes **acknowledge orders out
  loud** (spoken receipts / voice call-backs), so the commander's eyes
  stay on the Wide Picture — hear the order land, don't read it.
  Direction/distance read in the mix (Sound-Is-Animation doctrine).
  The voices are the owner's own recordings — he voices the game's
  characters ("seven different voices in some areas").
- **Guards from the owner's own laws:** a visible **receipt** on every
  heard order (the Click Law applied to voice — a misheard order must
  never silently move troops); **tap always works** (redundancy by
  design: radar and fingers stay as the other lanes).
- **Teaching:** open in the original ruling — scripted tutorial vs.
  in-context. Assistant's recommendation, **unconfirmed**: teach
  inside a practice battle, one command at a time, with a hint line
  showing the words. (Compare the Spy Wars free-practice ruling,
  `design/spy-wars.md`.)
- **Retention ruling (owner):** "this is where the flow really starts
  to take effect and players get hooked" — voice is the flow layer,
  and it is what lets faster troops stay controllable ("with voice
  command they can take it" — see `design/troop-experience.md`, the
  speed envelope).
- **Declutter consequence:** because commands move to voice, buttons
  and panels that voice replaces come **off** the live battle screen —
  "the clutter was killing me" (owner). The field stands alone.

## Languages (owner question, Oct 22 2026 — requirement)

The owner asked: "Is it going to be able to translate on languages?"
**Ruled by the question: yes — voice command ships for every language
the game ships** (en, es, pt-BR, ru, fa). How it honestly works:

- **The grammar is tiny, so it localizes whole.** Squad names + a
  small verb/direction set + numbers — the per-language keyword sets
  ride the existing i18n catalogues, the same files the whole game
  speaks. A Spanish commander orders in Spanish; the parser is built
  language-aware from the first line, not bolted on.
- **The mic lane follows the device.** Speech recognition runs in the
  player's language via the device/browser recognizer — strong for
  es/pt-BR/ru; Persian recognition support is spottier across devices.
  That seam is the device's, and the design covers it:
- **The typed lane is the guarantee.** Speak-or-type was in the
  original ruling — typed commands run the same grammar in the
  player's language on any device, no recognizer needed.
- **Receipts are bilingual by law.** The Click Law already requires a
  visible receipt for every heard order — that receipt renders in the
  player's language on screen, always. Spoken call-backs in the
  owner's recorded voice are English; other languages get device TTS
  where available, never a silent gap.

---

## Additions (owner, Oct 22 2026) — built on top of v1

Status: **BUILT** (branch `vc-additions`, on top of voice v1 `d8fb194` /
`97657d8`). Two canonical squad orders and a second family — the HELM —
join the set. All are in the grammar of every shipped language, all ride
the existing order doors, all answer with a visible receipt.

### 1. "Advance within weapons range and open fire"

A compound standing order for any squad: advance toward the enemy until
within weapons range, then open fire. Weapons range is the battle sim's
own engagement radius — 0.45 world units (≈45 m), the distance at which
the firing loop already engages (`charge.ts` `WEAPONS_RANGE`). The order
dispatches onto the judged move door with the destination computed at
weapons range of the nearest enemy on the field, and the squad carries
`stopAtRange`: the sim halts each unit the moment an enemy stands inside
weapons range instead of walking it onto the enemy's position, with fire
discipline set free on the quick-pick's own setters. No parallel system.

### 2. "Charge the line" — and the equation that decides it

Receipt/display names the full intent, in every language: *"charge the
line and break through."* The squad charges at full close — no stopping
at weapons range, no steering around blockers, exempt from the movement
line-clamp while the charge is live.

**BREAK OR HOLD IS AN EQUATION, NOT A COIN FLIP** (owner: "it can't just
be throw it up in the air and see what happens"):

- **CHARGE WEIGHT** — over the charging squad: Σ (attack × current
  health × rank factor). A fresh full-health squad weighs full; wounds
  reduce weight.
- **LINE WEIGHT** — over the defenders on the charged stretch (line
  vectors within `CHARGE_LANE_HALF_WIDTH` of the squad's centroid):
  Σ (defense × current health × rank factor), Wardens counting per
  their soak role (highest defense in the per-kind table).
- **Rank factor** uses the troop XP ladder's own step
  (`design/troop-experience.md` §2): each Halo is +20% attack / defense /
  HP (`haloRankFactor`). Interim seam: the scene roster carries no troop
  rank yet (the ladder is ruled, not built), so the scene adapter feeds
  the sim's existing per-unit power factor (`tierPowerMult`, tech tier)
  into the same slot; when ranks land, the slot takes the ladder factor
  with no change to the equation.
- **THE LUCK FACTOR** — after the factored comparison, each side's
  weight is bent by ±20% (`LUCK_FACTOR`). In the world's naming it is
  **the grace of the Oracle — the Oracle's Standing**: luck in this
  world is her hand, and everything the air factor touches is named
  through her. Near-even weights can flip either way; weights far
  outside the band cannot. Exactly equal lucked weights HOLD.
- **The commander NEVER sees the weights** (owner rejected a readout).
  The charge is a judgment call read off the field; the numbers are
  resolution-internal, and no UI may render them.
- **BREAK**: the squad's stamped destination sits past the line
  (`BREAKTHROUGH_DEPTH`), so it ends the charge on the far side — a
  rear-flank position. The breach is recorded (`breachRef`): while a
  friendly unit holds the far side of the breach lane, follow-on forces
  moving inside the lane pass the line-clamp — the gap is real.
- **HOLD**: the squad stops at the line face in the kill range under
  the **CASUALTY BONUS** — the opponent deals **+50% damage**
  (`CASUALTY_BONUS_MULT` 1.5) to it for `CASUALTY_BONUS_S` sim-seconds.
  A fresh order ends the exposure early: the bonus lasts only while the
  squad remains in the exposed state. The mechanic teaches the tactic
  the owner named with it: charge with a FRESH squad built with Wardens
  — they are who survives the failure.
- Doctrine gates stand: a committed squad's charge is refused with the
  commitment reason (a charge is a fresh advance; relief first), and a
  plain move order still may never end behind the line — the charge is
  its own door (`issueChargeOrder` in BattleScene), not a loosened
  judge. The tap layer has no charge button in v1 — voice-only for now
  (the parser emits the same intent type a tap door would consume).

### 3. The HELM family — control commands

A second family, addressed to the battle's own helm — **no squad name**:
"enter auto mode", "exit auto", "POV", "enter map", "expand radar",
"minimize radar", in all five languages. Each drives the SAME state the
tap controls use: the manual flag (`setManual` — AUTO driving on/off),
the camera mode (`setCameraMode` — "command" is the command-ship POV,
"tactical" is the map), and the radar window's expanded state. That last
one required a small lift: the expanded-radar flag moved from BattleHud
-local state into the scene UI store (`radarBig` / `setRadarBig`) so the
⤢ button, the move-arm auto-open, and the voice helm all drive one
window (Window Law). Receipts name what the helm did: *"✓ Helm — AUTO
driving"*, *"✓ Helm — radar expanded"*. Grammar rules: longest phrase
wins inside overlaps ("exit auto mode" beats the "auto mode" inside
it); two different helm actions in one breath fail closed; a helm
command compounded with a squad order lands both (helm first); a helm
word riding a botched troop order fails closed whole — the helm actions
are reversible, troop movements are not, and the fail-closed law
protects the troops.

### 4. THE ESCORT — AUTO has a face (owner 2026-10-22)

His words: *"let's call them escorts — there's still a hero, but
they're escorts."* The appointed hero is an **Escort**, and AUTO mode
is that hero driving. The helm phrases rename the modes to make it
feel real:

- **"I'm taking the helm"** — the commander takes MANUAL back.
- **"Turning the helm over to you"** — spoken TO the Escort, who
  takes the helm and drives until the commander takes it back.

The plain auto/manual keywords keep working as alternates; the
phrases are the canonical names. The handover may address the Escort
**by name** ("turning the helm over to you, Vera") — the parser checks
the spoken name against the appointed Escort: a match hands over, a
mismatch fails closed to *not heard*, so the helm never passes to the
wrong hero on a mishearing. With NO Escort posted, the phrase is
heard but gated: the receipt answers honestly in one line (no Escort
— assign one) and the mode does not change. Receipts name the holder:
*"✓ Helm — you have the helm"* / *"✓ Helm — {name} has the helm"*,
and the battle's mode pill names the holder the same way.

**One system (owner 2026-10-22):** *"If that hero is assigned to that
field, that hero then becomes the Escort to that field."* Field
assignment and Escort are the same machinery (`game/escort.ts`): a
hero is posted to a FIELD — the **helm** is one field, **exploration**
the other live one — and the posted hero is that field's Escort,
titled "Escort of {field}". Assignments are managed at the desk on
the **Heroes/Loadout page** ("you have to go into the Heroes page —
the Loadout page — where you can assign heroes to tasks or fields");
the battle view only displays who holds the helm. Heroes are EARNED,
never bought — the Escort pool is exactly the earned roster, minus
the fallen. One hero holds at most one field.

**Sticky posts + the pop-up (his words):** *"In the very beginning of
the game, if we have a hero that is sitting there idle and has
nothing going on, when we tap [Exploration] it pops up: who do we
want to put — what hero do we want to assign? And underneath that
question is: 'When you assign this hero it will stay here unless you
manually change it.'"* First entry to a field with nobody posted
while an idle hero exists raises that pop-up (the sticky line rides
under the question, verbatim, in all five languages). Deferring is a
real exit — it assigns nobody, the deferral is remembered so the
pop-up never nags twice, and work done with nobody posted seasons
**no one**. An assigned hero stays until MANUALLY changed — the game
never rotates a post on its own. A change door lives on the field's
own surface and at the desk.

**The Escort grants bonuses (his words):** the Escort *"is the one
who is going to give you the best bonuses on what you are trying to
do"* and *"we dress our heroes to the best of their experiences."*
While the helm Escort holds the helm (AUTO), the bonuses that hero
already carries ride on the command side: their published skills,
deepened by the gear they WEAR (the same fold the battle snapshot
performs — no parallel bonus system), applied where their kind of
strength belongs in the scene sim — strength on damage dealt,
damage reduction on damage taken by our side, guard penalty opening
the enemy. The moment the commander takes the helm, the bonus stands
down: his hands replace her seasoning. The desk shows WHY a hero is
the right Escort — their leading lane and its effective percentage —
so appointing reads as a strategic choice.

**Escort experience — a separate, locked-in track (his words):**
*"These escort experiences are separate from, say, their battle or
anything like that — with weapons, with modifiers, with anything
that we dress. Escort experience is locked in."* Each hero carries
their own escort XP counter on their hero record: fed by the hero's
own growth (the hero-XP grants for deeds and battles funnel into it),
never derived from gear or modifiers, never decreasing, and never
erased by reappointment — dressing a hero or moving the post changes
what rides, never what they've earned. Unlock steps raise the share
of the hero's folded bonuses that ride at the helm (25% → 50% → 75%
→ 100% — TUNING, thresholds shown at the desk).

**Assignment-fed specialization (his example):** *"If I want to take
Vera and I constantly keep putting her into exploration, she's going
to gain experience from that and she gets bonuses from that."* Per
-activity lines ride on the escort track: exploration runs season the
posted hero's exploration line; battle XP seasons the battle line. A
repeat accrual into a hero's sole line earns the repeat-assignment
bonus (TUNING ×1.25). And the trade-off is in the math, in his words:
*"If I don't put her in a focused field then she grows slower,
because that experience is being split over several roles."* Each
accrual into a line is divided by the number of lines the hero
carries — breadth is paid for with speed, never free. The desk reads
it back in one line: *"Seasoned: Exploration — growing fast"* vs
*"Well-rounded — growing slower everywhere."*

**Teaching (his ruling):** *"That is something players have to
understand."* The doctrine is taught where heroes are posted, in
plain words, in all five languages: use a hero in one field only and
he levels fast in it; spread him across fields and the experience
splits, so each field takes more time and experience to level.

**v1 seams, stated plainly:** the helm bonus rides in the live scene
sim (where AUTO literally drives); server-resolved battles have no
helm and never see it. Exploration is the only field whose work
accrues a line by assignment today (expeditions snapshot the posted
hero at launch and season them at resolve); battle-line growth keys
off hero battle-XP grants rather than a battle "assignment", because
no standing battle-post mechanic exists yet. Naming a squad's hero
as a line source, and further fields (foraging and the like), land
when those assignment systems are real — never faked.

### 5. COMMS — the assigned heroes ARE the comms (owner 2026-10-22)

Status: **BUILT** (branch `vc-additions`, on top of the Escort packet).
The owner designed this live and drilled the exact exchange, confirming
*"Exactly, that's exactly what I want."* His rulings:

- **"Open comms"** — a voice phrase (helm family) that raises the comms
  channel itself; the 📻 comms button in the battle view does the same
  by tap. The channel stays **open 10 seconds** from the last exchange
  (his number): hail, answer and follow-up order fit in one window,
  every handled exchange refreshes it (a conversation in flow is never
  cut mid-sentence — stated choice), the button shows the countdown,
  and tapping the button again closes it immediately.
- **THE HAIL RULE:** hit comms, say a hero's name — *"Gadreel"* — and
  **"I better get an answer."** The posted Escort answers: name,
  station, ready, plus his field's standing. A hero who holds no post
  answers that he holds none (and names the desk where posts are set).
  A name not on the earned roster is never answered — it fails closed
  to "not heard". No call into the void, no invented hero.
- **Comms = the hero posted on a field.** You speak to a field's
  Escort; he answers **from his field's real state** — the drilled
  exchange: *"Vera, what level are we on weapons research?"* →
  *"Level 3. Do you want to advance?"* — the answer, plus the field's
  natural next action as an **offer** with its ledger. If the spoken
  thing is not a question or order his field knows, the player says
  what they want done; if he can't do it, **he explains why** — one
  line plus the way forward. Never silence, never a bare refusal.
  An unstaffed field still answers: the channel names the empty post.
- **THE GO PROTOCOL** (owner steers, 2026-10-22): an order is **read
  back** — the order, the ledger (hold / cost / remains), and for a
  rush its tier — and **nothing executes until the commander's Go
  word** lands inside the window. The Go set is tight and deliberate:
  **"go" / "spend it" / "spend them"** (localized equivalents ride
  `comms.kw.go`). An ambiguous affirmative — "yeah", "ok" — does NOT
  spend: the hero asks for the go word and the readback stands. A
  readback that never gets its Go before the window closes executes
  nothing and spends nothing. Accepting an offer only *states* the
  order; the readback and the Go still stand between it and the spend.
- **TIERED RUSHES** (owner steer, 2026-10-22): *"Do you want 25%
  rush, 50% rush, or the whole 100% rush?"* — fractions of the
  timer's **remaining** time. A tier stated in the order ("50%
  rush") gets **no ask-back**: *"Acknowledged, 50% rush"* + the
  ledger, then Go. Unstated, the hero asks back with **each tier
  priced on the ledger**. Consent is per-tier; only the chosen tier
  executes, on Go, through the real doors.
  **The honest mapping:** the field's real speed-up pricing is time
  tokens — fixed durations (the earned 1m/5m the Cradle's own
  speed-up door spends) under the timer floor (`MIN_TIMER_FRACTION`
  0.286 of base, time-tokens.ts). A token never cuts a percentage,
  so a tier is *planned* at the comms layer: the smallest held tokens
  that together reach the tier's share of the remaining time,
  clamped by the floor's headroom — and the readback states the cut
  the plan **actually** delivers. Held tokens short of a tier: the
  price line says so. The floor binding the 100% tier: the line says
  the floor keeps the last stretch. What executes is real token
  spends, one applyTimeToken call per token — no partial effect is
  faked, and expeditions are refused by name, as the engine rules
  (a run's time is its price).
- **Spoken answers are voice phase 2 arriving:** an Escort's answer is
  spoken — device TTS in the player's language (device-default voice,
  TUNING) until the owner's recorded lines land
  (`design/voice-casting-sheet.md`). The TEXT line always shows
  regardless, and a muted game never speaks (mute law: each channel
  complete alone).
- **Fields are a registry** (`game/comms.ts` `COMMS_FIELDS`): the
  helm (status answers; squad orders relayed to the battle lane
  untouched) and exploration (research standing, the advance, the
  rush) ship here. **The Barracks field plugs in at merge** — the
  Barracks hero lives on the squad-editing branch; its def (station
  "the Barracks", the training grammar behind the drilled *"Train
  100 units of Reavers"* exchange, a "train" action) joins the
  registry and `ESCORT_FIELDS` widens, with no shape change here.
  The guided tutorial battle mounts without a comms host: the
  channel runs on the empty snapshot — hails fail closed and field
  questions meet the honest empty-post answer.

Proof: `game/comms.test.ts` (27 tests — posted/unposted/unknown
hails against the real roster fixture, the level-3 Q&A with its
offer, stated/unstated/no-go rush paths, "spend them" executes vs
"yeah" prompts, the planner against tokens + floor, the window, an
es flow) and `flow-check/voice4-check.mjs` **8/8, 0 exceptions** —
button/countdown/tap-close, both phrases, the unearned hail failing
closed, and the exploration question's empty-post answer, driven live.

### 6. THE DAILY DEBRIEF — all comms check in (owner 2026-10-22)

Status: **BUILT** (branch `vc-additions`, on top of the comms packet).
Designed in the same sitting, right after the comms drill:

- **Her reading births the day.** *"The Oracle, she reads off every
  morning, and she gives it a planetary kind of like a checkup"* — and
  that reading *"is the benchmark, that is the day, that is the opening
  day, the new day is born."* The debrief therefore keys off **the
  game's own day**: the UTC day key the kitty's distribution clock
  (`todayKey` in war/alliances.ts — commented there as "the game's day
  boundary"), the daily devotion list (daily.ts) and the season clock
  (monetization `utcDayKey`) all roll on. Never a local-midnight
  guess: the record rolls inside `advance()` beside `reconcileDaily`,
  and the client learns the current day from the shipped
  `state.daily.dayKey`.
- **The window and its three doors.** *"When a player logs in they
  have a daily debrief. This daily debrief is a window pop up and it
  has button get debriefed or has another button that says later"* —
  and a third: *"No debrief, I'll walk the halls myself"* — *"this is
  for the micromanagers and there will be micromanagers for sure."*
  The window floats over the scene (Window Law), is always leavable
  (Exit Law — its close is a Later), and mounts at the play root: the
  day turns on every tab alike.
- **Later means later.** *"The only time that that debrief is going
  to pop up again is when you go inactive for 30 minutes."* The
  inactivity measure (game/debrief-store.ts, stated honestly):
  no pointer/key/touch interaction with the app for 30 minutes,
  stamped in localStorage — so time with the app CLOSED counts as the
  inactivity it is, while the app's own state polls never count as
  activity. Active play is never nagged. The same rule re-summons a
  review closed mid-review; a standing 📋 chip summons it by hand
  while the day's debrief stands incomplete (the named door).
- **The review is a working review.** *"If you click on debrief me
  then each comm comes up as a message doing what they did and what
  they didn't, and they check mark by each one so you can click it
  off done. If you hit the respond button it will open up comms to
  that escort and you can set new orders for the day."* Order of the
  review: (1) **the Oracle's planetary checkup** — her greeting in
  the world Oracle's name, the colonies standing on the world (read
  live from the contribution board's total; unread, the line is
  absent — the checkup says less, never invents), raids inbound on
  your ground, the Chorus's attention, and **her shield word**,
  derived from those two danger signals (any inbound raid, or
  attention ≥ `shieldHeat`). (2) **Each posted Escort's check-in:**
  battles resolved in the window by `result.endedAt` and still
  fighting (helm); expedition returns by `completedAt`, research and
  study finishes by the same derivation advance() resolves them with
  (`startedAt + durationMs − timeTokenMs`), and the still-out /
  still-running (exploration). (3) **Logistics — the Globe's report**
  (below). Check-offs persist server-side in the day's record
  (`debriefActFn`). Respond opens the shared comms channel addressed
  to that Escort — his hail lands on the channel rail, the strip's
  typed lane routes through the same comms router and real doors as
  the battle view. The strip is text-first on purpose: VoiceConsole
  owns the spoken lane in battle, and a second speaking surface
  would double-speak over it.
- **An unposted field sends no message.** No man, no report, no
  placeholder — the review simply has no card for that field.
- **Logistics (the Globe) — what it can honestly say.** Bunker
  control carries no timestamps, so the overnight **lost / claimed**
  diff against a **baseline**: the front's holder counts snapshotted
  by the day roll at the top of the day's first advance, before that
  advance's own ticks. The inaugural roll has watched no night
  (`baselineWatched` false) — that day the report gives the front's
  **standing** (counts by holder: yours / the Chorus / other
  colonies / empty — sector legibility) and its **present-tense
  fight**: your bunkers under enemy conversion (**losing**) and your
  conversions on theirs (**pressing**). The four facts the owner
  named are covered as: lost ✓ (baseline diff), claimed ✓ (baseline
  diff), losing ✓ (live conversions against you), winning — as the
  pressing conversions; there is no honest "fronts being won"
  aggregate beyond them, and none is faked. **Loud gaps:** armory
  completions leave no trace in state (a finished build's record is
  consumed), and muster completions belong to the **Barracks** field,
  which plugs into the digest at merge exactly as its comms grammar
  plugs into the registry — its Escort will speak that message then.
  When a logistics POST exists (comms-on-everything: the Arena's
  drill sergeant, the Globe's logistics hero), the desk message
  gains a speaker and a Respond button the same way.
- **Her Hall readout (owner addendum, later the same morning).**
  *"The Oracle also takes the hall readout — the whole readout...
  she is the one that announces where the games are in progress,
  who's ahead, who's doing what, who did major advancements, who
  did impressive progress the day before or overnight."* And his
  scope note, same sitting: the readout is **HEADLINE depth** —
  *"she only touches on the war... if you want details then you ask
  on comms, the globe, the logistics hero."* It closes her checkup
  message (it is HERS — no separate card), assembled in
  `hallReadoutLines` (game/debrief.ts) from the only signals that
  honestly exist, each with its window:
  · **The games** — the Hall's own founding record (game/
  competitions.ts: `THE_BOOK`, `PERSONAL_LADDER` — the very
  exports the Game Hall renders). The competitions engine cannot
  run games yet, so both stand **empty**: when they fill, she
  announces the Book's latest winner and the ladder's leader with
  no new wiring; until then her line is the quiet Hall — *"The
  Hall is quiet — no game has been played yet, and the Book holds
  no names."*
  · **Who's ahead** — the contribution board, read through the same
  client door as the population and passed through the digest
  options: the top row's name and score, what the lead is built on
  (the row's largest composition — deeds / codices / techs /
  expeditions, in aggregate), and the reader's own standing when
  they are not the leader. **Present tense**: no yesterday-board is
  kept anywhere, so she announces standings, never an overnight
  board delta.
  · **Impressive progress** — new colonies NAMED from the board
  rows' `foundedAt`, windowed to **[day start − 24h, now)** (the
  day before and overnight; the board shows only its top rows, so
  she can only name risings the board itself shows — the reader's
  own founding is never announced back to them); and the reader's
  own **hero grants** from the append-only deed ledger
  (`heroDeeds`, grant entries), windowed to the debrief's own
  **[day start, now)**.
  · **The war stays a touch.** If a raid is inbound she adds one
  pointer line — the details ride with logistics, on comms — and
  nothing more; the front's detail lives in the Logistics message
  below hers, exactly as the scope note routes it.
  · **Not sourced, never announced:** other colonies' overnight
  deeds or battles (the war ledger is per-colony v1 — no
  cross-colony event record reaches the client), and the season
  week (no state anywhere ties the calendar day to a season week;
  the Hall renders its calendar statically, so she names no week).
- **Proof:** `game/debrief.test.ts` 22/22 (roll, actions, the
  digest's honesty windows, the offer matrix, and the Hall readout:
  quiet Hall, a scripted played Book + led ladder, board leader +
  composition + own standing, windowed risings with the reader's
  own excluded, windowed hero grants, the logistics pointer) and
  `flow-check/debrief-check.mjs` **7/7, 0 exceptions** — first-arrival
  offer with the three doors at the 44px floor; the review rendering
  Cinder's checkup (population read live: "6 colonies stand on this
  world"), **her Hall readout's opener and the quiet-Hall line
  inside her message**, and the front standing, with the field
  messages' absence asserted; check-off persistence across close +
  chip re-summon; no nag during active play; the idle re-offer (the
  probe ages the localStorage activity stamp — the stamp IS the
  record the store reads — and touches nothing while it waits);
  dismissal persisted across a full reload. The readout's
  played-season and grant lines are pinned against scripted state
  only — a fresh probe account cannot have them (the founding
  record is empty; heroes are earned, never seeded). All three
  interim probe reds were probe-aim defects (per-page FIRST VISIT
  tutorial cards standing over the window; byTestId's 90-char text
  truncation), fixed in the probe on screenshot evidence — no
  product defect was found. Observed and NOT changed: those
  tutorial cards render above the day-1 offer; the window waits
  beneath, does not expire, and is fully usable once the intro card
  is dismissed.

### Provisional numbers — TUNING, the owner's pen

| Number | Value | Where |
|---|---|---|
| Luck Factor band | ±20% | RULED by the owner (not tuning) |
| Casualty bonus | +50% damage taken | RULED by the owner (not tuning) |
| `CASUALTY_BONUS_S` | 20 sim-seconds of exposure | `charge.ts` |
| `CHARGE_LANE_HALF_WIDTH` | 0.16 world units | `charge.ts` |
| `BREAKTHROUGH_DEPTH` | 0.14 world units past the line | `charge.ts` |
| Per-kind charge stats (attack/defense) | bulwark 1.0/1.3 · reaver 1.3/1.0 · longeye 0.8/0.8 · thunder 1.2/0.7 · warden 0.8/1.6 | `charge.ts` `KIND_CHARGE_STATS` |
| Charge contact distance | line Y + 0.045 world units | BattleScene charge resolution |
| Escort XP per hero-XP point (`xpFromHeroXp`) | 1 | `escort.ts` `ESCORT_CONFIG` |
| Exploration-line XP per completed run (`lineXpPerExpedition`) | 25 | `escort.ts` `ESCORT_CONFIG` |
| Repeat-assignment bonus (`repeatBonus`) | ×1.25 on repeat accruals into a sole line | `escort.ts` `ESCORT_CONFIG` |
| Escort unlock steps | 0 XP → 25% · 50 → 50% · 150 → 75% · 400 → 100% of folded bends | `escort.ts` `ESCORT_CONFIG.steps` |
| Comms window | 10 s from the last exchange | RULED by the owner (not tuning) — `comms.ts` `COMMS_CONFIG.windowMs` |
| Rush tiers | 25% · 50% · 100% of remaining time | RULED by the owner (not tuning) — planned over held time tokens + the timer floor (see §5) |
| Comms TTS voice | device-default voice for the player's language | `VoiceConsole.tsx` (until the owner's recorded hero lines land) |
| Debrief snooze (Later) | returns after 30 min of inactivity | RULED by the owner (not tuning) — `debrief-store.ts` `DEBRIEF_UI_CONFIG.idleMs` |
| Shield-word Chorus heat (`shieldHeat`) | attention ≥ 50 → "the shield stays up" | `debrief.ts` `DEBRIEF_CONFIG` |
| Hall readout named risings (`maxArrivalLines`) | 2 named + a count line for the rest | `debrief.ts` `DEBRIEF_CONFIG` |
| Hall readout hero grants (`maxHeroGrantLines`) | 3 per morning | `debrief.ts` `DEBRIEF_CONFIG` |
