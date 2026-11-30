# BEACHHEAD ORDERS — troop orders for the beachhead fight (wave 2)

**STATUS: DESIGN ONLY — for the owner's red pen. No code.**
Owner's order (Oct 24 2026, ~14:22 EDT): keep designing the
beachhead — "now we're going to design troops to do follow
orders, advance orders, things like that," alongside the new
turrets (`design/turrets.md` wave 2).

This book writes NO new command system. It stands on, and cites:
- `design/battle-voice-command.md` — voice is a door onto the
  existing orders (move / advance / hold / fallback / commit
  reserves); the grammar (NAME + VERB + DIRECTION/DISTANCE);
  spoken receipts; the GO protocol (readback + Go word before
  anything executes); **"advance within weapons range and open
  fire"** and **"charge the line"** (both RULED, charge BUILT);
  the Escort who holds the helm; comms; the Daily Debrief.
- THE PLAYBOOK (`war/off-the-wall.ts`) — withdrawal requires
  relief; casualties = commitment; logistics runs on autopilot
  (jamming and target painting execute by doctrine); victory is
  thresholds, not snapshots; T+ clocks.
- `design/beachhead.md` — presence = control; the dedicated
  garrison; §4A conversion (~30 min, provisional); the Oct 19
  cleanup window; the built WITHDRAW verb (`b57628b`); ranked
  bunkers; breakthrough is the only victory.
- `design/turrets.md` — the Supply Law; the spotter rule (§2.3);
  wave 2: rockets, the targeting array, the radar tower.

---

## 0. OWNER RULING — THE ATTRITION LAW (Oct 24 2026, 14:26 EDT)

**A beachhead fight has no clock.** The owner's words: *"We don't
know how long they last — it's just a law of attrition and supply."*

- No timer. No score clock. No scheduled end.
- A beachhead fight ends when a side is **spent**: its troops ground
  down (attrition), or its supply gone (supply) — guns silent under
  the Supply Law, garrison unfed, nothing left to hold with.
- Relief, resupply, and reinforcement are therefore not pauses in
  the fight; they ARE the fight, arriving by distance, never by
  teleport (standing law).
- Scope: **beachhead fights only.** The arena and ordinary raids
  keep their own shapes and clocks; this law does not reach them.
- Victory thresholds (the Playbook) still judge who holds the
  ground — the Attrition Law rules *duration*, not the verdict.

---

## 1. THE ORDER AS AN OBJECT

An order is a thing a squad carries, not a button a player taps.

- **WHAT IT IS, in five parts:**
  · **WHO** — one named squad (custom names included; comms
    answers to chairs and names alike, standing law).
  · **VERB** — the order itself (§§2–3).
  · **GROUND** — where it happens: a pin on the layout the
    commander drew at the Helm (a bunker, a line, a bound, a
    patch of field). Orders pin to **ground, never to enemy
    tracks** (Open Question O-6).
  · **TRIGGER** — when it starts: now (the Go word), a named
    event (a bunker falls, a track crosses a line), or a state
    (strength %, supply state) the commander sets in advance.
  · **FALLBACK** — what the squad does when the order finishes
    or becomes impossible (§1.4). Every order carries one,
    even if the fallback is just "hold where you stand and
    report."
- **WHO ISSUES:**
  · **The commander, live** — by voice at the Helm, by voice on
    the ground in first person, or by tap (tap is a full door,
    redundancy by design). Spoken orders go through the standing
    **readback + Go** protocol and **Call and Verify**: the
    radio never guesses, asks back when unsure.
  · **The commander, in advance** — written into the playbook
    on the layout before the raid (defense plans, triggers,
    fall-back lines). A pre-programmed order is already Go'd at
    writing time; that is the whole point of the playbook, and
    it is how an away owner's beachhead fights his plan.
  · **An escort at a post executes; he does not author.**
    The Beachhead-post escort (§2.5) runs the written plan —
    fires its triggers, works its orders, reports. Writing NEW
    orders mid-raid is the commander's hand (Open Question O-3).
- **HOW IT IS WRITTEN ON THE LAYOUT:** the commander draws at
  the Helm over his own ground — the same surface where the
  turrets were placed (`design/fps-endgame.md`). An advance is
  an arrow to a bound. A fall-back line is a line. A trigger is
  a tripwire drawn across a lane. The plan a raider walks into
  is the turrets **and** these orders, together.
- **WHEN AN ORDER COMPLETES:** the squad reports (voice receipt
  live; a line in the film always), takes the completion ground
  as its new hold, and waits on its next order or its standing
  fallback. Completion is a report, never a silence.
- **WHEN AN ORDER BECOMES IMPOSSIBLE** (the ground is gone, the
  squad is below fighting strength, the target bunker changed
  hands first): **fallback is always allowed** — standing law.
  The squad executes its fallback, **reports that it did and
  why**, and the failure lands in the film and the Debrief.
  No squad freezes on a dead order. No squad silently invents
  a new one.

---

## 2. DEFENSE ORDERS — the garrison works the plan

The garrison is **dedicated** (`design/beachhead.md` §4): a
squad in a bunker leaves it only on an order below, on relief,
or on the withdraw verb. Presence is control; an order that
empties a bunker opens a door, and the plan knows it does.

- **2.1 HOLD POSITION.** Stay in the bunker; fight from it.
  The default state of every garrison squad. Fire discipline
  rides with it as a setting, not a second order: **fire at
  will** / **hold fire until fired on** / **pre-sighted fields
  only** (the Playbook's siege-distance grammar already carries
  stance settings; beachhead.md §8 Q4 stays open for the owner).
- **2.2 FALL-BACK LINE.** A line drawn behind the current one.
  On its trigger, the squad leaves its bunker **under orders**,
  falls back to the line, and holds there. A fall-back is not
  a rout and not a withdrawal: it is the plan spending ground
  to save the squad — and it **hands the empty bunker to
  whoever walks in**, which is why the line is drawn before
  it is needed, never improvised during.
- **2.3 COUNTERATTACK TRIGGER.** The commander sets the
  tripwire in advance: an enemy strength %, a named bunker
  lost, a radar track crossing a drawn line, a clock. When it
  fires, the named reserve squad attacks the named ground.
  **This is player-set on purpose.** The Chorus counterattacks
  when the attacker bleeds (~60%) — that is the *enemy's*
  doctrine, a pattern to read. Ours is whatever the commander
  wrote; the enemy has to learn it by dying to it.
- **2.4 RELIEF AND WITHDRAWAL.** Withdrawal requires relief —
  Playbook law, no exceptions written here. A garrison squad
  stands down when its relief is **in the bunker**, not when
  the relief is merely coming. The built withdraw verb
  (disband — troops march home) is the quiet-times door;
  under fire, withdrawal is an order, paired with the covering
  order that keeps the door from being a gift (§3.6).
- **2.5 THE ESCORT AT THE BEACHHEAD POST.** When the owner is
  away, the posted escort **is** the garrison's commander for
  everything already written: he works the defense orders,
  fires the triggers as they trip, spends the reserves the
  plan names, and holds the helm of the beachhead the way the
  helm escort holds a battle's. What he brings is his
  seasoning (his posted field's bonuses ride, per the escort
  doctrine) — and his limit is the plan: he executes it
  faithfully and reports honestly; he does not redraw it.
  The sleeping wipeout (`design/turrets.md` §0) is what a
  beachhead with **no** escort and **no** plan looks like.
- **2.6 FEED THE LINE.** A logistics order, not a combat one:
  a named squad or convoy keeps a named bunker's depot fed
  (the Supply Law — unfed guns are silent; the resurrection is
  this order arriving in time). Logistics runs on autopilot
  by doctrine; this order is how the commander tells the
  autopilot **which** bunker eats first when it can't feed all.

---

## 3. ATTACK ORDERS — the raider works the ground

- **3.1 ADVANCE.** Move to the named bound and hold there.
  The plain order the whole family is built from. Bounds are
  drawn on the layout; an advance ends at its bound, in the
  open or in cover as drawn — never wandering past it.
- **3.2 ADVANCE WITHIN WEAPONS RANGE AND OPEN FIRE.**
  **RULED, standing** (`design/battle-voice-command.md` §1):
  advance until an enemy stands inside weapons range
  (≈45 m — the sim's own engagement radius), halt there, open
  fire. On beachhead ground this is the order that takes a
  squad up to a bunker's face and starts the real argument.
- **3.3 FOLLOW.** The squad follows the named squad — or the
  hero's own body on the ground — keeping its station on them:
  their bound is the follower's bound, their halt is the
  follower's halt. In first person this is how the commander
  walks and the squad walks with him; at the Helm it is how a
  reserve shadows the spearhead without a second stream of
  orders. If the followed squad is destroyed or falls back,
  the follower takes its fallback (§1.4) and reports.
- **3.4 PROBE.** Advance to the bound, **draw fire, report,
  do not take ground.** The probe is the probe-and-creep (§0
  of the turret book) made an order: the squad's product is
  information — what shot at it, from where, what the radar
  and the wide picture could not see (the guns, never the
  garrison, until the garrison shoots). A probe that isn't
  shot at has also reported: that seam is quiet. Probe squads
  carry a fallback by default — drawn fire is the one order
  whose success looks like being attacked.
- **3.5 CHARGE THE LINE.** **RULED, standing** (voice-command
  book §2): full close, no stop at weapons range, break-or-
  hold decided by the charge equation with the Luck Factor —
  the grace of the Oracle — and the weights never shown. On
  the beachhead it is the breakthrough order: the only
  victory is through the line and out the other side
  (`design/beachhead.md`). Nothing here re-opens it.
- **3.6 ANCHOR AND HOLD.** On a taken bunker: the survivors
  become the conversion crew (§4A — clear the dead, haul out
  their shells, stock yours; ~30 min, provisional) and the
  order is **hold the converting bunker** through the Oct 19
  cleanup window, when the counter-push is coming and the
  reinforcement advantage has not flipped yet. Anchor is
  3.1's hold with the conversion clock inside it — the
  squad is working and fighting at once, and the plan prices
  both.
- **3.7 MOUNT YOUR OWN DEFENSES.** During conversion, the crew
  emplaces the attacker's own kit on the captured bunker —
  the Oct 21 emplaced-kit law (surviving kit changes hands;
  your kit goes up the same way), and the turret book's creep:
  the captured bunker becomes a strongpoint with **your**
  chaingun on its roof before the next bound. Building under
  fire is real work under real fire; whether it rides the
  same conversion clock or its own is Open Question O-5
  (beachhead.md §8 Q2 stands open behind it).
- **3.8 WITHDRAW UNDER RELIEF.** The attacker's version of
  §2.4: a squad on taken or open ground withdraws only under
  a covering order — a named squad holds the lane while it
  moves — or under relief arriving first. Rearguard doctrine
  (B10): retreat is never free and never instant, and the
  covering force stays in the fight while the main body
  disengages. A withdrawal order without a cover named is
  an incomplete order, and the radio says so (Call and
  Verify — it asks back rather than guessing).

---

## 4. ORDERS × TURRETS — the two books meet

- **TROOPS SPOT.** A squad with eyes on a target is a spotter
  under the Thunder's rule (§2.3): painted by troops, siege and
  rockets fire at **full effect** on movers and dug-in guns
  alike. The Longeye troop kind is the professional; any squad
  in sight of the target is the amateur who still counts.
  This is why the probe (3.4) and the siege guns are one plan:
  the probe's report is the Thunder's permission.
- **UNDER THE ARRAY'S UMBRELLA.** The targeting array serves
  **turrets** — emplacement fire-control. Troop fire does not
  ride it (Open Question O-7). What troops get from a friendly
  array is indirect: the guns covering them shoot truer, and
  hand-off means a squad falling back across two bunkers'
  fields is covered the whole way, by both, without a gap.
- **TROOPS ARE THE COUNTERS.** The counter web, walked:
  · Reavers rush the **Thunder** and the **rocket rack** —
    reach them and they're dead; speed is the answer to arcs.
  · Bulwarks soak the **chaingun**; swarm answers the **Lance**.
  · Kinetic troops walk through the **EMP** field — the
    dumbest gun on the field is a man with a rifle.
  · Boots go under the **Flak**; dispersion and movement thin
    the **rocket** blanket; saturation answers **Aegis**.
  · **Any** squad that reaches the **array**, the **radar**,
    or the **Supply Turret** has done the raid's first work —
    senses first, then the brain, then the feed, then the guns
    (the turret book's web, in one line).
- **ORDERS NAME THE COUNTER.** A well-written attack plan is
  the counter web with squad names on it: this squad kills
  the eyes, that one jams the brain, the third goes in while
  the guns are clumsy. The orders in §3 are how the web gets
  walked by people instead of described by a book.

---

## 5. ORDERS IN THE FILM AND THE DEBRIEF

- **Every battle is recorded** (Playbook law) — and the film
  records **orders**, not just movement: who issued, the five
  parts (§1), the trigger if it fired, completion, fallback,
  failure and its stated reason. The team film ritual reads
  the plan back against the ground truth: the orders are
  where the lessons live.
- **The Daily Debrief carries the night's orders.** Standing
  pattern (voice-command book §6): each posted escort checks
  in with **what they did and what they didn't** — on the
  beachhead that reads as orders executed, triggers fired,
  fall-backs taken, bunkers held / lost / converting, and the
  Respond door opens comms to set the **new day's orders**.
  An order that failed silently would break the Debrief's
  honesty law — so by §1.4, none can.
- **The klaxon tells the live half.** Radar and satellite
  trips (§2.11 of the turret book; the war-layer alarm) wake
  the world; the Debrief tells the morning-after half. An
  away owner's beachhead reports both ways, or it doesn't
  report honestly.

---

## 6. OPEN QUESTIONS (owner's red pen; pencil beside each)

- **O-1. Can advance orders chain waypoints** (bound → bound →
  bound in one order)? Pencil: **yes** — chained bounds, each
  bound a completion report; a chain is one order with
  several grounds, and its fallback hangs off the last bound
  reached. The probe-and-creep is a chained walk by nature.
- **O-2. How many orders may one squad carry?** Pencil: **one
  active order + its fallback + its triggers.** More is not
  depth, it is a squad with three masters; the queue lives in
  the playbook (the next order), not on the squad.
- **O-3. May the Beachhead escort author NEW orders when the
  owner is away** (beyond firing written triggers)? Pencil:
  **no** — he executes the plan and reports; authoring is the
  owner's hand. A plan too thin for the night is the owner's
  lesson at the Debrief, not the escort's improvisation.
- **O-4. Is HOLD FIRE a full order or a setting?** Pencil: a
  **setting** on hold/advance (fire discipline, §2.1) — except
  the ambush case: a squad ordered to hold fire *until a named
  trigger* is a real order with a real trigger, and the book
  should say so. (Stands behind beachhead.md §8 Q4.)
- **O-5. Mounting your own defenses under fire — the §4A
  conversion clock or its own?** Pencil: **the same clock** —
  the bunker goes solid with its new guns on it; a second
  timer is a second thing for a crew under fire to watch.
- **O-6. May an order pin to an enemy track** ("advance on
  that radar contact")? Pencil: **no** — orders pin to ground.
  Tracks move and lie by omission; ground is where troops
  answer for being. (The commander can re-pin live, by voice,
  in one breath.)
- **O-7. Does the targeting array sharpen TROOP fire?**
  Pencil: **no** — it is emplacement fire-control; troop aim
  is troops' business (and their XP ladder's). The umbrella
  covers troops by covering *for* them.
- **O-8. Who may countermand a defense order mid-raid** — the
  owner only, or an MDN ally holding the line beside him?
  Pencil: **the owner, and the Beachhead escort within the
  written plan's triggers** — allies reinforce and relieve;
  they do not rewrite another man's plan on his own ground.
- **O-9. Probe squads — volunteers priced differently?**
  A probe's job is drawing fire. Pencil: **no price change** —
  the order's honor is the report, and the film names probe
  squads first for a reason. (Flagged because the owner may
  feel otherwise about the squad that walks into guns on
  purpose.)

*Sources: the owner's beachhead/turret orders of Oct 24 2026;
`design/battle-voice-command.md`; `design/beachhead.md`;
`design/beachhead-build.md`; `design/turrets.md`;
`design/fps-endgame.md`; THE PLAYBOOK (`war/off-the-wall.ts`);
`design/war-layer-sectors-radar.md`; `design/satellites.md`.*
