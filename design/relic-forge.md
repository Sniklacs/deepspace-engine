# THE RELIC FORGE — how a relic is picked out of the big barrel

_Design only, Oct 22 2026. Owner's rulings are law here; numbers marked TUNING are the builder's first pass for his pen._

## What a relic is (the owner's word)

A relic is a **tipping point**. Everybody climbs the ladder the same way — what tips a
fight is what a man is *packing*, and nobody can scan it, scout it, or see it before the
fight. A relic is known only when it is **seen in a fight**, and what it did is read
afterward in the battle report as a **tribute**: the relic named, the lever named, the
amount measured.

Relics are **randomly made — a pick out of a fucking big barrel.** They ride season after
season, so the barrel can never run dry. A relic carries **up to three attributes** —
and it may carry just one, with the whole purse behind it. **The only limit is the
number of tributes a relic can hold: three.**

This doc is the machine that fills the barrel: three wheels, one purse, and a name
built from the draw.

---

## 0A. THE FIRST-PERSON RELIC (owner, Oct 24 2026, ~14:30 EDT)

The owner's angle, given while the FPS endgame was being designed:
**relics must be able to affect the hero himself — because the
player will BE that hero, first person, packing that weapon.**

- A relic is not only a squad effect riding in a loadout. When its
  hero takes the ground in first person, **the relic is in the
  player's own hands** — its attributes must have an expression
  there: what the weapon does when HE fires it, what the relic does
  for the body carrying it.
- Consequence for the barrel (§1): every attribute drawn needs a
  **hero-hand reading** alongside any squad reading — what it means
  for the man himself. An attribute that can only ever buff troops
  leaves the carrier untouched; that cannot be a relic's whole story.
- The name-vow (the Naming Law: the name read whole is a vow the
  relic grows toward) grows toward the hero's hands too — seasons of
  nurturing shape what the weapon becomes in first person.
  _(Struck by the owner-redo, Nov 3 2026 — §8: a name no longer leans
  on anything. The hero-hand requirement above it stands.)_
- (Pencil, unruled: which attributes are hero-only, squad-only, or
  both; how a hero-hand effect prices into the purse; hero death in
  FPS — already open in `design/fps-endgame.md` — decides what a
  relic risks when its carrier falls.)

---

## 1. THE WHEELS

Every attribute on a relic is three spins:

- **Wheel 1 — the LEVER.** What it touches. (20 levers, table below.)
- **Wheel 2 — the SCOPE.** Who it rides on: the whole army, one troop kind (Bulwark /
  Reaver / Longeye / Thunder / Warden), one squad, the bearer hero, an aura around one
  kind, the enemy army, the struck enemy squad, the bearer's flank.
- **Wheel 3 — the TRIGGER.** How it speaks: **always-on** · **on-hit chance** (proc
  ladder 10 / 20 / 30%) · **threshold-fired** (fires when the army or bearer falls below
  50% / 30%) · **once-per-battle** · **counter-reactive**.

A lever only takes the scopes and triggers that make sense for it — a flank can't be
denied "on-hit," a mark can't ride "once-per-battle." Every count below is already
after those nonsense pairs are struck out.

### The lever table

Magnitude rungs are read left to right, cheapest to dearest. Variants = rungs × scopes
× triggers (× rider outcomes, for Counter).

| Lever | Family | Magnitude rungs | Variants |
|---|---|---|---|
| Damage | Offense | +2 / +3 / +5 / +7 / +10% outgoing | 40 |
| Damage Boost | Offense | on-hit burst +2 / +3 / +5 / +7 / +10% of the hit | 96 |
| Attrition | Offense | +2 / +3 / +5 / +7 / +10% casualties inflicted | 28 |
| Range | Offense | +2 / +3 / +5 / +7 / +10% range | 21 |
| Target-Painting | Offense | marked enemy takes +2 / +3 / +5 / +7 / +10% from everyone | 112 |
| Defense | Defense | −2 / −3 / −5 / −7 / −10% damage taken | 40 |
| Health | Defense | +2 / +3 / +5 / +7 / +10% hit points | 40 |
| Block | Defense | 10 / 15 / 20 / 25% of hits negated clean | 48 |
| Regen | Defense | mends hit points — **HP only, never shield** | 48 |
| Aegis Cluster | Defense | regens **shields** — its own attribute, never "regen" | 48 |
| Flank-Denial | **Control** | one vector / one flank closed while the bearer stands | 4 |
| Regen-Denial | **Control** | enemy HP regen suppressed 50 / 75 / 100% | 18 |
| Aegis-Denial | **Control** | enemy shield regen suppressed 50 / 75 / 100% | 18 |
| Stun — Firing | **Control** | the struck squad loses a full **firing** sequence | 18 |
| Stun — Movement | **Control** | the struck squad loses a full **movement** | 18 |
| Displacement | **Control** | 25 / 50 / 100% of a squad scattered out of position | 9 |
| Counter | **Counter** | unmake one attribute of an enemy relic / unmake the whole relic | 14 |
| Reincarnation | **Event** | 20 / 28 / 35% of the dead rise at 50% health | 6 |
| Aegis Surge | **Event** | shields refill at once when the line breaks low | 42 |
| Last Stand | **Event** | the army's damage surges when it falls below the line | 42 |

**Totals: 20 levers, 710 distinct attributes in the barrel.**

**The band, and what it doesn't bind.** Every *percentage-bend* lever climbs the same
ladder — **+2 / +3 / +5 / +7 / +10** — and the purse caps which rung a pull may buy
(§2): a common purse tops out at +5, a deep purse at +7, and +10 lives behind a Vault
purse or a concentrated fist. That is **THE PERCENTAGE BAND** (§5), and it binds
percentage bends only. It also binds **per season**: the band is the law of a pull at
birth *and* the law of each season of Vault growth — a relic's lifetime percentages can
stand higher only by seasons of nurture, each season's growth ≤10%, each paid in a
season's majority of materials (vault doc §5). Levers whose effect is not a percentage bend keep their own
honest scales: **shares** (Reincarnation's 20–35% of the dead, Displacement's share
of a squad, the Denials' 50 / 75 / 100% suppression of an enemy flow), **chances**
(Block's share of hits negated, the proc ladder), **rates** (Regen and the Aegis
Cluster mend by points over time, never by percent), and **counts and durations**.
A share of the dead is not a bend in a number — the band never pretended to price it.

Notes on the honest ones:

- **Regen means hit points.** Shield-mending is the **Aegis Cluster** and nothing else.
  A word never does double duty.
- **Stun comes in two shapes and the roll says which:** eat a **firing** sequence or eat
  a **movement**. A stunned squad is alive and unhurt — it just loses its turn at the
  thing that was eaten.
- **Displacement doesn't wound.** The scattered men are alive, unhurt, and useless until
  they're moved back into the fight.
- **Counter carries a rider pool:** no rider, or a small one of its own — +shield,
  +regen, +damage, +block, +health, +range. (The owner's example: a Divine Scepter
  that unmakes the other man's relic and still bumps his own shields +10%.)
- **Reincarnation is written as the owner spoke it:** the dead rise at **50% health,
  never full** — and if Wardens stand near, the returned take their shields back.
- **Control, Counter, and Event are the top shelf:** dear purses, thin weights. Most
  pulls never smell them. (Weights in §2.)

---

## 2. THE PURSE

A pull doesn't just spin the wheels — it comes with a **purse of power**, and the purse
is what the attributes are bought with.

| Purse | Weight | Points (TUNING) | Percentage ceiling |
|---|---|---|---|
| Common purse | 60 of 100 pulls | 100 | +5% (rung 3) |
| Deep purse | 30 of 100 pulls | 160 | +7% (rung 4) |
| Vault purse | 10 of 100 pulls | 240 | +10% (rung 5) |

**The ceiling is a property of the purse, not the lever.** The same Damage wheel
sells +5 to a common pull and +10 to a Vault pull, because rarity is what the deep
numbers are made of. No purse, however fat, buys a percentage bend past +10 **at
birth** — the band is the band (§5). Past +10 in a relic's life is reached another
way entirely: seasons of Vault nurture, each season adding at most 10%, each paid
for with a season's majority of materials (vault doc §5). The Forge itself never
deals past the band.

**Rung costs (TUNING):** rung 1 = 20 · rung 2 = 35 · rung 3 = 55 · rung 4 = 80 ·
rung 5 = 110. Top-shelf families (Control, Counter, Event) cost **×1.5**, rounded.
Proc steps and threshold steps are bought the same way — the trigger is part of the
attribute's price.

**The split.** The wheels decide how many attributes the relic carries — 1, 2, or 3 —
and the purse splits by a fixed share: **two attributes split 60 / 40; three split
50 / 30 / 20.** The draw picks which attribute takes the fat share.

**The concentration rule — the heart of it.** One attribute spends the *whole purse*.
A common purse spread three ways buys three rung-1-to-2 bends. The same purse in one
attribute buys the top rung its ceiling allows — the whole purse poured into reaching
the top of the band on its lever. On a percentage lever the band is a hard ceiling
**at birth**: purse past the top legal rung has nowhere to deepen, so it widens the
trigger where the lever has one (a proc step, a threshold step), and what still
remains is shavings. That is why a one-tribute relic should scare people: +10% — the
deepest number a pull can be **born** with — stands only behind a Vault purse in one
fist, and the purse is the same purse, it's just all in one fist. (Its *life* can
carry it higher — one Vault season of nurture at a time, vault doc §5.)

**The balancing rule, plain:** a purse point is a purse point in any lever. The rung
ladders are priced so the same points buy the same fight-value on any wheel — top-rung
Damage and top-rung Regen swing a standard fight by about the same weight, one in
casualties dealt, the other in casualties refused. No lever is the cheap road to power.

**The dust.** Points too few to buy the next half-rung fall away. The Forge keeps the
shavings.

---

## 3. THE ENDLESS MATH

Attributes in the barrel: **710**. A relic is 1, 2, or 3 attributes, never the same
lever twice (guardrail, §6):

- One attribute: **710**
- Two attributes: **232,125**
- Three attributes: **46,511,720**
- **Total distinct relics: 46,744,555**

**The percentage band (§5) changes none of this.** It re-prices magnitudes inside
the levers — it removes no lever, no scope, no trigger, and no combination. The
total stands: **46,744,555**.

Before names. Before riders deepen. Before one new row is ever added to the database.

**The lifetime test:** 10,000 players pulling 5 relics a season for 40 seasons is
2,000,000 pulls — against 46.7 million bodies, that's **23 different relics standing
behind every single pull ever made**. The barrel does not run dry. It does not come
close to running dry.

**Growth is multiplication, not addition.** Add ONE mid-sized lever row to the table
(48 variants) and the barrel goes from 46,744,555 to **57,920,683 — ×1.24** — because
every new attribute can pair and triple with everything already in the barrel. Fill
the database with rows and the combinations multiply. That is the spinning wheel the
owner pictured: the wheel doesn't get a longer rim, it gets *more wheels' worth* of
sky.

---

## 4. NAMES FROM THE DRAW

The name is **composed from what was drawn**, so the name carries the tribute — a man
hearing a relic's name in a report learns what it is.

**Grammar:** `[Epithet from the lead lever] + [Form] + (optional) "of the" + [Scope or Omen word]`

- **Epithet pool** — ~6 per lever, 120 across the table (Devouring, Scattering,
  Silencing, Starving, Green, Far-Shot…) — drawn from the attribute that holds the fat
  share of the purse.
- **Form pool** — 60 core nouns: Scepter, Bell, Crown, Hand, Word, Eye, Hearth, Choir,
  Door, Sky, Sigil, Chain, Lens, Oath…
- **Scope / omen word pool** — 24 scope words (the Line, the West, the Wardens, the
  Deep…) plus 40 omen words — 41 suffix outcomes counting "no suffix."

**Name space: 120 × 60 × 24 scope-words = 172,800 plain names; × 41 omen outcomes =
7,084,800 composed names.** Two relics rarely share a name — and when they do, they
don't share a draw, and the draw is the relic. The name is how it makes its name; the
attributes are what it *is*.

(There is one reserved name-shape: a counter-relic's epithet pool runs to the holy and
the unmaking — that is how a pull like the owner's Divine Scepter gets a name like
*the Scepter of the Unmaking*: the epithet says what it does to the other man's
relic before it says anything about its own.)

**And then the keeper speaks. (Owner ruling, Oct 22 2026: PLAYERS name their
relics.)** Everything above composes the relic's **birth name** — the name the
barrel gives it, and the name it carries until its keeper says otherwise. A
player may **rename his relic at will**, and from that moment the relic answers
to the name *he* spoke — and **that is the name its tributes carry**: every
battle report, every counter line, every entry in its tribute-history names the
relic by its **current** name; a report written after a rename never speaks a
name the relic has left behind. The old names are not erased: every naming is
recorded in the relic's history ({from, to, when}), and the names it has
outgrown live there permanently — the record remembers what it used to be
called. The composed name-space above still matters: it prices how a relic is
*born*. What it is *called* across its life is its keeper's word.

**The naming, final rules. (Owner ruling, Oct 22 2026 — these supersede
"rename at will" above.)** The keeper names his relic **once**: the naming is
permanent, and no later act — not a second naming, not a growth, not a season —
changes the name he spoke. A name has a shape: **at most three words** (first,
middle, last), and **no suffixes or titles** anywhere in it — no Jr, no Sr, no
Mr, no Dr, no II, no Esq, nothing of the kind. Before he speaks, the naming
puts the warning in front of him, plain: *"Your words matter. Think about it,
and research your name before you name your relic — it is not changeable, and
it has weight to its attributes."* He names it once, with his eyes open, and
the relic carries his word for the rest of its life.

> **STRUCK IN PART (owner-redo, Nov 3 2026 — see §8).** The warning's last
> clause and every mechanic that gave a name weight are dead: the name-vow
> tuning (the naming re-resolving a relic's attribute kinds from the name)
> and the name's lean (on draws, on nurture, on the fold). A name is
> identity now, full stop — §8 is the law. The naming itself (once,
> permanent, three words, no titles) stands exactly as ruled here.


---

## 5. TRIBUTES AND GUARDRAILS

**The tribute.** When a relic's effect lands in a fight, the battle report writes
its tribute: **the relic named, the lever named, the amount measured.** Counters
write theirs too — *"the Scepter of the Unmaking unmade the Gilded Lens"* — and
events write the biggest lines of all, because an event is a moment, not a number.
A relic nobody has seen is a rumor; a relic with tributes is a name.

**The guardrails — the laws the Forge refuses to break:**

- **THE PERCENTAGE BAND: 2% very common → 10% very rare, per tribute, no
  exceptions on percentage bends — at birth, and again per season of growth.**
  Every percentage-bend attribute is *born* inside the band. The ladder is
  +2 / +3 / +5 / +7 / +10; the purse sets the ceiling (common +5, deep +7,
  Vault +10); concentration reaches the top of the band and never past it in a
  single pull. **The band is per season:** a relic's lifetime percentage on a
  tribute may stand higher than 10% only through the War Room Vault's nurture —
  each season's growth itself inside the band (2% for a light feed, 10% for a
  season's full commitment), compounding season over season, each step paid in a
  season's majority (vault doc §5). What is *not* a percentage bend — shares of
  the dead or of a squad, suppression shares, chances, rates, counts, durations
  — runs on its own honest scale (§1) and is not smuggled into the band or out
  of it.
- **No lever twice on one relic.** Three attributes means three different wheels'
  worth of nature.
- **Typed honesty.** Regen mends hit points, never shields; shield-mending is the
  Aegis Cluster and nothing else. A word never does double duty.
- **Counters roll only where they make sense** — a counter-relic is a defense-class
  pull; the barrel never deals an unmaking to a man with nothing to unmake it
  *against* in the fight it's read in.
- **Event attributes fire once per battle, hard cap.** Reincarnation does not
  loop. The dead rise once.
- **The NO-NERF LAW binds the Forge too** (ruled the same day): the ladders in this
  doc are a floor for what's already in players' hands, never a ceiling to be
  lowered onto them later. New power answers old power; nothing held ever shrinks.

---

## 6. WORKED PULLS — THE PROOF

Twelve pulls, composed by the tables above — purse, split, rungs, and the tribute
each one writes. Read the percentages against the band: nothing here is *born*
bending past +10, and the one monster in the barrel earns its number honestly.

1. **The Devouring Crown** — Vault purse (240), ONE attribute. Damage rung 5
   (110) on the whole purse: **+10% outgoing damage, army-wide, always-on** — the
   top of the band, the deepest number a relic can be born with. The other 130 points
   have nowhere legal to deepen and fall as shavings; that waste *is* the price of
   standing at the ceiling. Tribute: *"The Devouring Crown: the army dealt +10%
   outgoing damage across 412 hits — 1,782 damage the Crown's share."*
2. **The Green Hearth** — Deep purse (160), two attributes (96 / 64). Aegis
   Cluster rung 2 (35) as an aura over the Bulwarks; Health rung 1 (20), +2% hit
   points. Tribute: *"The Green Hearth: the Cluster re-knit 318 shield points over
   the Bulwark line; the line stood under +2% hit points."*
3. **The Scepter of the Unmaking** — Deep purse (160). Counter, top draw: unmake
   the whole enemy relic (80 × 1.5 top-shelf = 120), with the rider from the
   owner's own example — **his shields +10%**, the band's top, from the rider
   pool. Tribute: *"The Scepter of the Unmaking unmade the Gilded Lens — the
   bearer takes +7% from no man's Longeyes this fight; the Scepter's bearer stood
   +10% shielded for it."*
4. **The Bell of Second Breath** — Vault purse (240), ONE attribute.
   Reincarnation, top rung (110 × 1.5 = 165): **35% of the dead rise at 50%
   health** — a share of the dead, on its own scale, never a bend. Tribute:
   *"The Bell of Second Breath rang once: of 63 dead, 22 rose at half health,
   and took their shields back where the Wardens stood."*
5. **The Far-Shot Choir** — Deep purse (160), two attributes (96 / 64). Range
   rung 3 (55), +5% range, riding the Thunders; Attrition rung 2 (35), +3%
   casualties inflicted. Tribute: *"The Far-Shot Choir: Thunder guns reached +5%
   long; attrition ran +3% on every Thunder casualty."*
6. **The Threefold Cord** — Common purse (100), three attributes (50 / 30 / 20).
   Regen rung 2 (35, a rate — hit points over time); Range rung 1 (20), +2%;
   Health rung 1 (20), +2% hit points. The humble spread, honestly priced.
   Tribute: *"The Threefold Cord: Regen closed 214 hit points across the line;
   the guns ran +2% long; the line stood +2% thick."*
7. **The Scattering Hand** — Vault purse (240), ONE attribute. Displacement,
   top-shelf (110 × 1.5 = 165): **65% of the struck squad scattered** — a share
   of men, not a bend. Tribute: *"The Scattering Hand fell once, and fell hard —
   the enemy's 3rd squad was scattered to the field's edge, 9 men alive and
   useless where they stood."*
8. **The Silencing Word** — Deep purse (160), two attributes (96 / 64).
   Stun — Firing (55 × 1.5 = 83): the struck squad loses a full firing sequence;
   Health rung 2 (35), +3% hit points. Tribute: *"The Silencing Word: the enemy's
   2nd squad stood silent through its firing turn; the line stood +3% thick."*
9. **The Shut Door** — Deep purse (160), two attributes (96 / 64). Flank-Denial
   (83, top-shelf): the bearer's flank closed while he stands; Defense rung 2
   (35), −3% damage taken. Tribute: *"The Shut Door: the west flank stayed shut —
   no vector entered it while the bearer stood; the line took −3% for it."*
10. **The Starving Sky** — Deep purse (160), two attributes (96 / 64).
    Aegis-Denial at 75% suppression (83) and Regen-Denial at 50% (53) — shares
    of the enemy's mending, starved on their own scale. Tribute: *"The Starving
    Sky: enemy shields re-knit at a quarter pace, enemy wounds at half — the sky
    gave back nothing."*
11. **The Painter's Eye** — Vault purse (240), three attributes (120 / 72 / 48).
    Target-Painting rung 5 (110): marked enemies take **+10% from everyone**;
    Damage Boost rung 3 (55): bursts on painted targets land +5% of the hit;
    Range rung 1 (20), +2%, riding the Longeyes. Tribute: *"The Painter's Eye:
    marked 6 enemy squads; the army dealt +10% into the marks across 88 hits —
    640 damage the Eye's share; painted bursts added 212."*
12. **The Oath of the Plain Guard** — Common purse (100), three attributes
    (50 / 30 / 20). Block rung 1 (20) — a chance, its own scale; Health rung 1
    (20), +2% hit points; Defense rung 1 (20), −2% damage taken. The honest
    common pull: most of the barrel is this, and it still writes its name.
    Tribute: *"The Oath of the Plain Guard: 11 hits turned clean aside; the line
    stood +2% thick and took −2% for it."*

---

## 7. OPEN QUESTIONS — FOR HIS PEN

Listed, not decided:

1. **Pull sources.** Raiding other races' planets is ruled for relics generally —
   are there other doors (the Hall, exploration, the market), and does one ruling
   cover relic *materials* too? (The Vault doc's question as well.)
2. **Pull cost.** What a pull costs, and in what currency, if anything.
3. **Purse weights and the top-shelf ×1.5** — the builder's first pass, priced to
   be argued with.
4. **Trading.** Relics on the player market — and the covert-handoff doctrine's
   edge: a relic racked on a hero lost on purpose changes hands with him.
5. **How many relics a hero can carry** — the rack size that keeps tributes
   readable in a report.
6. **Duplicate names.** The name space is 7,084,800 deep; when two relics share
   a name anyway, the draw still tells them apart — but whether the game should
   *say* so (a mark, a numbering) is his call.

**Heirs — where this doc hands off to the Vault.** What the barrel deals is a
beginning, not a life: a pull is grown in the War Room Vault (vault doc), and a
relic grown old and fat there can be laid down as an **elder** — consumed in the
dead week, its whole fortune (purse weight, a lifetime of feeding, its
experience) passing into a fresh pull drawn in the same ceremony, amplified
where the heir's draw lands on the elder's own stacked lever — resonance, the
bloodline mechanic (vault doc §9, Inheritance). The Forge's part is only this:
**the heir is a true pull.** It is drawn honestly off these wheels, with its
own purse and its own name; the fortune lands *on* the draw and never bends it.
The barrel does not deal in dynasties — it deals in beginnings, and what
seasons of Vaults make of them is the other book's story.

_End of design. The Forge fills the barrel; the band keeps the barrel honest; and
what a man pulls out of it is his until the reports make it legend._
---

## 8. THE REDO — KIND AND TIER (owner-redo, Nov 3 2026)

> **SUPERSEDED THE SAME DAY (Nov 3 2026).** This section was built from
> the parent agent's framing, and the owner struck it in terms: *"I
> didn't say a name wasn't going to roll a dice."* There is no kind
> table, and no "a name never rolls the dice" law. **§9 is the law
> now.** This section stays as the record of the struck build — do
> not build from it.

The owner's word, Nov 3 2026: **"We're going to redo the relics. I don't
like the way it's naming."** His evidence, in his own shape: he named a
relic and the system handed it an effect that had nothing to do with the
relic — an effect with *no reason*. The audit found the reasonlessness in
three places: a relic carried **no kind**, so nothing explained its
effects; the birth name was composed from flat pools unrelated to the
draw; and above all the **name-vow** — a keeper's spoken name re-resolved
the relic's attribute kinds from a hash of the name, so the NAME rolled
the dice. This section supersedes those mechanics wherever they conflict
with §§1–4 and the Vault doc. The band (§5), the ladders, typed honesty,
the fold, the economies, and the no-nerf law are untouched.

**THE PRINCIPLE. A relic's effect and power follow from what the relic
IS — its kind and its tier — by the table below. A name never rolls the
dice. Renaming a relic never changes what it does.**

### The kind

A relic is born with a **kind** — one of the five families — and keeps it
for life. The kind is drawn first at birth, at the standing family
weights (the top shelf stays thin). **Every attribute the relic ever
carries is drawn from its kind's levers only** — at birth, in a Vault
reroll, in Vault growth, and in an inheritance (the heir is a fresh draw,
so the heir takes a fresh kind; the elder's fortune still lands on the
draw and never bends it, §7). Counter's rider pool stays part of
Counter's own definition (§1): a rider is the counter's bend, not a
second kind.

| Kind | Weight (of 86) | Its levers |
|---|---|---|
| Offense | 30 | Damage, Damage Boost, Attrition, Range, Target-Painting |
| Defense | 30 | Defense, Health, Block, Regen, Aegis Cluster |
| Control | 12 | Flank-Denial, Regen-Denial, Aegis-Denial, Stun — Firing, Stun — Movement, Displacement |
| Counter | 6 | Counter (with its rider pool) |
| Event | 8 | Reincarnation, Aegis Surge, Last Stand |

_(PENCIL: the kind odds reuse the standing family weights — the owner's
pen may re-price the kinds themselves.)_

### The tier — the power table

The purse is the tier, and the tier IS the power, stated:

| Tier | Points | Percentage ceiling | Attribute counts (weights) | Splits |
|---|---|---|---|---|
| Common | 100 | +5% (rung 3) | 1 (30) / 2 (45) / 3 (25) | 1 · 60/40 · 50/30/20 |
| Deep | 160 | +7% (rung 4) | same | same |
| Vault | 240 | +10% (rung 5) | same | same |

An attribute's power is the rung its share buys on its own lever's ladder
(rung costs and the top-shelf ×1.5 as in §2 — Control, Counter and Event
are dear *inside* their kind too). A relic's power is its tier's points.
No other source of power exists at birth; past the band in a relic's life
is still seasons of nurture only (§5). These numbers are the standing
TUNING carried over unchanged — the redo states them as the table and
puts them on the relic's card, where a player can read *why*:

> **Offense kind · Deep tier — 160 points by the table.**

### Names from the kind

The birth name is composed **only from what the relic is**:

**Grammar:** `The` + [Epithet of the lead attribute's lever] + [Form from
the KIND's pool] + `of` + [Lore word from the KIND's pool]

- **Epithet** — as §4: from the attribute holding the fat share (in-kind
  by construction now).
- **Kind forms** (builder's first pass, PENCIL) — Offense: Blade, Fang,
  Maul, Horn, Ember, Brand · Defense: Wall, Hearth, Oath, Anvil, Root,
  Bell · Control: Chain, Door, Word, Hand, Veil, Key · Counter: Scepter,
  Mirror, Sigil, Answer, Thorn, Scale · Event: Bell, Choir, Phoenix,
  Cradle, Star, Cup.
- **Kind lore** (builder's first pass, PENCIL) — the Shatterlands
  speaking: Offense: the Ashes, the Broken Line, the Chorus's Fall, the
  Red Field, the First Wound, the Long War · Defense: the Plain Guard,
  the Kept Gate, the Deep Earth, the Standing Stone, the Home Line, the
  Long Watch · Control: the Shut Road, the West Flank, the Silenced
  Field, the Held Breath, the Closed Sky, the Narrow Pass · Counter: the
  Unmaking, the Answered Prayer, the Broken Oath, the Turned Blade, the
  Last Word, the Reckoning · Event: Second Breath, the Rising, the Last
  Light, the Kept Promise, the Far Shore, the Returning.

Every part of the name is true of the relic: the epithet says what its
lead attribute does, the form and the lore say what kind of thing it is.
Nothing in a name is drawn from a pool the relic doesn't belong to.

### The name is identity, full stop

**Struck, not damped:** the name-vow tuning (`applyNameVow` /
`nameVowKinds` — the naming re-resolving kinds from the spoken name) and
the name's lean in all three of its hands (draw weight, nurture tilt,
fold magnitude). `renameRelic` now sets the name and **nothing else** —
same attributes, same magnitudes, same fold, before and after, for every
name a keeper can legally speak. The naming warning is reworded to say
so: the name is permanent and worth choosing with care, and it changes
nothing the relic does. (The Oct 22/27 vow rulings are superseded by the
owner's Nov 3 redo order; the Oct 27 keeper's test — two relics named
alike — now reads the other way on purpose: two relics named alike are
alike **in name only**, and each keeps the nature its own birth dealt.)

### Migration — relics earned under the old law

An existing relic keeps its identity: **name, keeper's name, purse, feed,
experience and history are untouched.** Its effect and power are
re-derived by this table, once, deterministically, at first read:

1. Its kind is the family of its **lead attribute** (fattest share).
2. An attribute outside the kind is **re-homed** to a lever inside the
   kind, its magnitude carried at its exact band position on the new
   ladder; scope and trigger ride where the new lever allows them. A
   rider whose host re-homes off Counter is struck — the table holds
   riders only on counters, and the strike is stated here, not silent.
3. Percentage magnitudes **clamp to the relic's own tier ceiling**, with
   growth past the recorded rung preserved as overshoot (no-nerf).

A relic whose attributes already stand inside one family and its tier's
band is already a legal relic of the new law and is touched only by the
kind stamp. No relic silently keeps an arbitrary roll: anything the old
dice or the old vow dealt outside the table is exactly what moves.

_(PENCIL: the lead-attribute rule for a migrated kind — the owner's pen
may rule majority-of-attributes instead.)_

---

## 9. RAW AND COOKED — THE RELIC LAW (owner rulings, Nov 3 2026)

The owner's design, stated across one sitting and recorded here as it
was ruled. Where a number is the builder's, it is marked PENCIL for
his grade. Everything in §§1–7 and the Vault doc stands except where
this section names a strike (the birth name, and the name-vow/lean —
both dead under any reading).

### The pair

- A relic is born **RAW**: drawn from a barrel, **unnamed**, carrying
  **no attributes** — its tribute is *unfixed randomness* until it is
  named. A raw relic is **nobody's**: it can be sold, it cannot be
  read, nothing about its attributes is knowable by anyone.
- **Naming is COOKING.** The day the owner gives a raw relic its
  three-word name, it becomes a **COOKED relic**: its attributes
  attach at that moment, it becomes *his* — and from that day it can
  never be sold, traded, gifted, or wagered. The only way a cooked
  relic ever changes owners is **theft in war**: he is attacked, and
  it is stolen from him. Worn against the Chorus and the hero falls,
  it is **destroyed**, never captured (the standing loss rule).

### The barrels

A barrel is not a neutral pool: **a barrel carries attributes attached
to it**, and those attached attributes are the inheritance of every
relic drawn from it. (Before this law, code had ONE global pool and
no barrel objects at all — the audit states it plainly.) The roster
(PENCIL — the sets are the builder's first pass):

| Barrel | Where its relics are found | Attached attributes (levers) |
|---|---|---|
| **The Vault Barrel** | the barrel pull (the Forge's draw verb) | the whole table — all 20 levers |
| **Chorus Salvage** | relics found in won battles' wreckage | Stun (both), Displacement, Flank-Denial, Regen-Denial, Aegis-Denial, Counter, Reincarnation, Attrition, Damage |
| **Deep Spoils** | the rare find on expeditions / deep foreign sites | Defense, Health, Block, Regen, Aegis Cluster, Aegis Surge, Last Stand, Range, Target-Painting, Damage Boost |

A draw rolls the purse as it always has (common 100 / deep 160 /
vault 240, weights 60/30/10) and stamps the barrel it came from. The
draw is **sealed**: barrel and purse are descriptors a keeper can see
(the gamble's shape); the attributes do not exist yet.

### Cooking — the three attributes

At the naming, the relic gets **three attributes** (the split is
RULED — 1 + 2, "cause we got three words in a name"):

1. **ONE from the barrel** — drawn from its barrel's attached
   attributes, bought under the purse's standing discipline (the
   barrel attribute is bought at half the purse, PENCIL; the purse's
   percentage ceiling binds it as at any honest draw).
2. **TWO from the name** — derived from the MEANINGS of the name's
   words, by the meanings law below. One of them is the **power
   attribute**: the strongest boon the fired senses carry, substantial
   ("right off the name"). The second is the law's pick among what
   else the words fired — another boon, or a **bane**. Bane or fame:
   the owner does not choose, and cannot predict.

Shares (bookkeeping — counter weight, nurture dealing): barrel 50,
power 30, second 20 (PENCIL). Name attributes carry no riders. A
cooked relic's attributes are its own from that day; incubation,
nurture and the rest of the Vault engine then work on them as they
always have (growth draws from the relic's own barrel; a raw relic
cannot be incubated — there is nothing settled in it to work on).

### The meanings law

Name attributes follow what the words MEAN — **primary and secondary
senses both** (the owner's readings: *goosebumps* — you get them when
you're **cold** or when you're **scared**; *frugal* — **miserly** or
**slim**; body words read as body/nature words). The law is a table of
word meanings with sense layers. Each sense resolves to a component
(a lever, a magnitude, boon or bane). **Which sense of a word fires
is the law's pick** — seeded by the relic and the name, so it is
fixed forever once cooked, and no keeper can foresee or engineer it.
One exception reads plainly: **a sense doubled in the name fires
with certainty** — carried by two or more of its words, the name
insists on it (ice + cold is emphatically cold).
There is **no preview and no recipe**: the naming asks for a name,
full stop; discovery happens only at the Oracle's reading.

**The law is TOTAL — it has to give something for every word.** A
word the table doesn't know is dug: its forms and parts are read
(goose-bumps, steel-heart), and if it still won't read, the law's
last layer casts its shadow — the word resolves, faintly and fixed
by the word itself, to the weakest rung of some lever (PENCIL
mechanism; the FACT that something always comes is ruled). An odd
name brings an odd, faint gift — never nothing.

The starter table (every magnitude PENCIL — his grade strikes them;
senses marked B are banes):

| Word(s) | Senses → component |
|---|---|
| ice, cold, frost, snow, winter | **slow** → Stun—Movement 1 (their feet freeze) · B: **deep chill** → Damage −4 (the bearer's hands numb) |
| steel, iron | **hard** → Defense +8 · B: **brittle** → Defense −30 (armor reads at a discount — his "half strength" is the feel) |
| glass | **clear sight** → Target-Painting +7 · B: **brittle** → Defense −30 (glass breaks) |
| stone, rock | **sturdy** → Health +8 · B: **heavy** → Range −4 |
| fire, flame, ember, ash | **burning** → Damage +6 · B: **scorched bearer** → Health −6 (it burns both ways) |
| storm, thunder, lightning | **the strike** → Damage Boost +7 · B: **unsheltered** → Block −8 |
| blood | **it drinks** → Attrition +6 · B: **it drinks its bearer** → Health −5 |
| bone | **the frame** → Block +8 · B: **bone breaks** → Defense −15 |
| thorn | **it pricks back** → Counter 1 · B: **it pricks its bearer** → Health −4 |
| night, dark, shadow | **unseen marks** → Target-Painting +6 · B: **thin in the light** → Block −6 |
| dawn, sun, gold | **renewal** → Regen +10 (boon only — the fame side of the law) |
| wolf | **pack hunger** → Damage +5 |
| serpent | **venom** → Attrition +5 |
| bear | **the great frame** → Health +7 |
| goosebumps | **cold** → Stun—Movement 1 · **scared** → Stun—Firing 1 (their hands shake) |
| frugal | **miserly** → B: Damage −4 (it gives grudgingly) · **slim** → Range +4 (light, quick) |
| oath | **sworn** → Aegis Cluster +10 · B: **bound** → Range −4 |
| grave, tomb | **the last word** → Last Stand +8 · B: **the dead do not mend** → Regen −8 |
| king, queen | **command** → Damage Boost +6 · B: **proud** → Defense −6 |
| fool | **the fool's luck** → Counter 1 · B: **a fool's weapon** → Damage −5 |
| beggar | **nothing to lose** → Block +5 · B: **ill-fed** → Health −4 |
| mirror | **the answer** → Counter 1 · B: **thin** → Defense −20 (a mirror is thin) |

### The Oracle's law

- A cooked relic's three attributes are **unknown to its owner until
  an Oracle reads the relic** (the standing reading verb, favor-priced
  as it always was). The reading reveals them, permanently, to that
  holder. The relic fights at full truth the whole time — the veil is
  on the owner's eyes, never on the sim.
- **A RAW RELIC CANNOT BE READ.** The Oracle reads names; it has no
  name. The verb refuses, in plain words: *"She cannot read what has
  no name. Name it first."* This is law, not a missing feature.

### The hidden fourth

Beyond the three, every cooked relic carries **one hidden attribute**
— never listed on its card, its effect applied silently through the
carrier pairing, and **whether it is ever revealed is the owner's
open question** (no reveal is built). It **leans toward the hero who
carries it**: the first hero to rack the cooked relic fixes its lever
(seeded by the pairing, PENCIL) at its ladder's first rung, and it
**grows with the experience the relic shares with that hero**
(the relic's tribute experience with that carrier, 1:1, PENCIL; one
rung step per 25 shared XP, capped at the ladder's top, PENCIL).
Unracked, it waits. **Racked to a different hero, the leaning starts
over** — new hero, new lever, no growth carried: the attunement was
to a hero, not to the relic (builder's stated choice, his to strike).
The pairing record lives inside the relic's record: destroy the
relic — Chorus-fall, the arena's edge, recycling — and it dies with
it, as the law requires.

### The Vault keeps

A cooked relic does not have to be fielded to matter. **Kept in the
Vault, its name still gathers** — the name's record ripens while it
sits (distinct from the hidden attribute's fielded growth). The
mechanism is the builder's PENCIL proposal: the name ripens on
witnessed deeds — every battle the account settles adds a breath of
name-experience to each vaulted cooked relic, and an Oracle's reading
adds more; at every 10 name-experience (PENCIL) the Vault deepens one
of the name's own two attributes by a growth point, rotating, under
the standing no-nerf bookkeeping. A vaulted relic keeps its name and
its read attributes, and stays under the never-sold law — keeping is
not a market door.

### The market split

The standing law — *artifacts/relics never sold, traded, or wagered* —
is hereby read exactly as the owner scopes it: **it covers COOKED
relics** (a player's own, named, personal). **Raw relics are the
exception class**: nobody's, sealed, listable on the Trading Post at
player-set prices — and they run high, because the buyer buys the
gamble (bane or fame). Soul artifacts remain refused under any kind,
as they always were. Relic hunters are the players who work the
acquisition seams — the barrel pull, won-battle wreckage (Chorus
Salvage), expedition finds (Deep Spoils) — and sell what they draw,
sealed. (No hunter profession system is built; the seams are the
existing earn doors, now named.)

### Migration — records earned under the old law

Old-law records all wear system-given names, and the keeper's mark
(`keeperName`) is exactly the distinguisher between a name the system
dealt and a name an owner spoke — the data CAN tell them apart.

- **Owner-named (keeperName set) → COOKED.** Name and attributes
  kept whole. Their owner has always seen the attributes, so they
  stand revealed. Barrel stamped as the Vault Barrel (their draws
  were the general pool).
- **System-named (no keeperName) → RAW.** The dealt name is struck
  from the name line and kept in the relic's name history as what the
  system once called it; **its dealt attributes are struck with it**
  — unsettled, back to potential (its purse, feed, and experience
  stay: the physical relic's history is real). When its owner cooks
  it, its attributes attach fresh: one from its barrel, two from
  its name.
- No record keeps a system-given name. Nothing else about any record
  moves.

### Pencils left for the owner's grade (§9)

The barrel roster and attached sets · the barrel attribute's purse
share (½) · the attribute shares (50/30/20) · every magnitude in the
meanings table · the law's last-layer mechanism for unreadable words
· the hidden attribute's curve (25 XP/rung, top cap) and the
carrier-change reset · the vault-ripening cadence (per settled
battle; 10 name-XP per growth point) · whether a stolen cooked
relic's hidden leaning survives the theft (the pairing is the old
carrier's — the builder reads it as starting over with the thief's
hero, unstated until he rules) · **OWNER PENCIL: RELIC THEFT
EXPOSURE** — stealable only when carried/fielded, or also from the
Vault in a colony sack? (The loot law today takes cargo only; the
builder's proposal: carried/fielded only — a vaulted relic is behind
the colony's walls, and the sack takes cargo — but it is his strike.)
