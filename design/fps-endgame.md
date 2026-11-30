# THE FPS ENDGAME — battle's final form (owner's vision, Oct 24 2026)

**STATUS: VISION, dictated Oct 24 2026 ~12:53 EDT, in four bursts, while the
production pour was being staged.** Not a build order — "eventually." It is
recorded so every battle decision from now on can be checked against it:
does this choice still make sense when the commander is standing on the
ground with a weapon in his hands?

## The owner's words, in substance

- Battle scenes eventually go **first-person shooter** — while still
  controlling your troops **by voice command**.
- **You are the hero.** You pack your own gun. You do what needs doing on
  the ground, in the fight, while commanding your group. "Think Half-Life,
  or Doom, or Call of Duty."
- **The view pulls both ways.** Drop into first person and fight — or pull
  back out and run everything **from the Helm**.
- **Your assistants can hold the Helm for you:** your escorts run your
  troops through the formation from the Helm while you are on the ground
  in first person, free to move about and direct things where you stand.
- His verdict on the whole shape: **"Now this is starting to make sense."**

## Why it converges with what's already built (architect's note, pencil)

- **The judge doesn't care where the commander stands.** Battles already
  resolve on the deterministic command-judge; the FPS body is a view and a
  weapon, not a second engine. The arena already calibrates the judge on
  the same controls raids use.
- **Voice is already the spine.** Orders route by voice today (standing
  order sets, helm phrases, Call and Verify). In FPS the hands are busy —
  voice is the only command channel that survives holding a gun, which is
  why it was built first.
- **The Helm hand-off already exists in embryo.** Escorts hold appointed
  fields and run standing orders when the commander isn't driving (auto
  holds ground; the helm goes where attention is needed). The FPS endgame
  just makes the hand-off literal: the escort keeps the formation, the
  commander walks the line.
- **Modular pages become scenes.** When the game goes 3D, each module page
  becomes its scene (owner, Oct 4). The battle page's scene is this: the
  field, first person, your hero's boots in it.
- **Exit Anytime already covers the pull-back.** A commander can leave a
  view while the battle keeps working — the pull-out to the Helm is the
  same law at a bigger scale.

## The proof it can be done: 10Six / Project Visitor (owner's citation)

The owner pointed at the precedent himself, minutes later: **10Six**
(SegaSoft, Feb 2000) played *exactly this way* — first person on the
ground with troops you control, or back at the helm in your control
center; "very simple, very effective." Sega shut it down in June 2002;
the community relaunched it in 2003 as **Project Visitor** — a persistent
state world on the rogue planet Visitor: mining sites, built land,
battles and land changing hands *while you're offline*, protective
groups (MDNs) holding ground together. It ran on Pentium-era hardware
and dial-up. The design is not speculative; it shipped a quarter century
ago, and its parallels to The Unbound (sites, persistent land, alliances,
a world that moves without you) are the owner's design lineage, named by
him.

## The field itself (owner, same hour)

- **The battlefield is not small.** There is room to run around — and
  density is proven, not feared: in 10Six "you could have as many players
  as you wanted in that little space fighting, and hundreds of troops
  were in there at times — and it all worked."
- **Real terrain.** Ground that matters: elevation, cover, approach.
- **Line of sight is a weapon class rule.** Direct-fire weapons need to
  SEE their target — holding the sightlines is holding the field.
- **Siege answers line of sight.** Siege doesn't need the sightline the
  way direct fire does — so siege is how you punish what's dug in behind
  cover, and controlling siege ground (and spotting for it) is its own
  fight on the same field. (Standing Playbook law already rhymes: siege
  never flanks; it is a position weapon.)
- **Bunkers and emplacements on the field** — the beachhead bunker law
  (sized, depth-ranked, guns pass to the taker) is the seed of the same
  ground game.

## The beachhead is AUTHORED (owner, same hour)

> "We can have EMP turrets, all kinds of different supply or defense
> turrets on bunkers — we can actually lay out a fucking beachhead the
> way we want to. Put the turrets up, plan them out. That's all 10Six
> was: planning out and putting your defense up so somebody else could
> raid it."

- A beachhead is **player-designed ground**: the defender lays out the
  bunkers and chooses and places the turrets — EMP turrets, supply
  turrets, defense turrets (the taxonomy grows from those three seeds).
- **The raid is against a plan, not a template.** What the attacker walks
  into — first person, troops in hand — is the defender's own layout.
  This is the Playbook doctrine made architecture: you pre-program your
  defense, and someone else drives into it.
- Persistent-world corollary (10Six's shape, already The Unbound's law):
  the defense fights the plan **even when the defender is away** — the
  escorts/auto run the laid-out defense; the owner returns to the film.
- (Pencil: EMP's exact prey — vehicles, shields, electronics, comms — is
  unruled. The class is named; its numbers are not invented here.)

## The layout is drawn FROM THE CONTROL CENTER (owner, same hour)

The owner pointed at Project Visitor tutorial footage (Jun 2013, camp
building — Teleport Matrix, wells, claiming a camp, defenses, camp
aging): the player lays his camp out **from inside his control center,
looking down on the ground itself** — and the ground *looks real*.

- Our control center = **the Helm / the Wide Picture over your own
  beachhead**: you place bunkers and turrets on the actual field in that
  view — not in a menu, not on a schematic. The plan is drawn on the
  land it defends.
- Then you drop to the ground and fight inside the plan you drew.
- The view's bar is the standing **2D Plus** law: it has to read as a
  real place from the Helm, because the commander studies it like one.

## THE BUILD ORDER (owner, Oct 24 2026, ~14:33–14:35 EDT)

1. **Feet on the ground** (building): the ground view built for
   **BOTH cameras** (owner amendment, same hour: "build them up for
   my first person AND third person") — first person in the hero's
   eyes, third person behind him with his body on the ground, a
   clean switch between them. Draconian terrain, joystick movement.
   No combat.
2. **The first fight** (owner's next order, queued behind step 1):
   **a hero fighting a squad of Chorus, first person** — the Chorus
   get skins (visible bodies on the ground, 2D Plus, from their race
   art), the hero packs his weapon and fights them. This is where
   the relic's hero-hand reading (`design/relic-forge.md` §0A) first
   gets tested, and where the judge learns to host a hero on the
   ground among troops.
   **BUILT Oct 24 2026 (branch fps-fight):** five Chorus (2 bulwark /
   2 reaver / 1 longeye — their doctrine mix, T1) spawn outside the
   band and advance to standoff rings on the hero's own beachhead
   ground; the fight resolves on the judge's numbers only
   (`game/ground/ground-fight.ts`: the BattleScene rifle line per
   0.28 s exchange tick, ATTRITION_SCALE 0.6, the per-squad governor
   cap, WEAPONS_RANGE 45 m, tier ratios) with **line of sight as a
   weapon law** — bunker concrete breaks fire both ways. The Chorus
   are skinned as the machine constructs they are (angular gunmetal,
   one red optic); the hero's starter weapon is the armory's
   Assault-pattern piece (T1). Fire: hold the FIRE pad / Space /
   mouse; sound is the deepened spatial mix with the hero as
   listener. **THE FALL is playable**: zero health → the hero drops
   where he stands, the commander ejects to the wide view, and the
   down-report banners there ("his gear lies where he fell") with
   the drop-back-in door. Extraction and standby heroes remain
   later slices, as ruled. **Pencils awaiting the owner's red pen:**
   HERO_GUN_MULT 4 and HERO_ARMOR_DIVISOR 2 (the design's open
   question — what the hero's gun does to the balance math — is
   priced provisionally, not settled); squad size five; standoff
   rings per kind; the dropped gear is narrative this slice (no
   lootable entity on the ground yet).
3. **The battlefield** (owner, same hour): the test ground grows up
   into a real **battlefield — real terrain**: heights, ridges,
   reverse slopes, dead ground — the terrain every law in the turret
   book already assumes (sightlines for direct fire, arcs over
   cover, terrain shadow under the radar). **Placeable turrets stand
   on this ground**: the layout the commander draws at the Helm and
   the ground the hero walks become ONE place — you place a gun on
   a ridge, then you stand under it.

## WHAT THE HERO CARRIES — the systems converge on the ground (owner, Oct 24 2026, ~14:45 EDT)

The owner's chain, stated while the Graviton was being designed:
*"Now you see where the armor comes from. Now you see where we
have modifiers. We also have health packs now that we can be
carrying."*

- **Armor** — the protection the Graviton strips is not a new
  invention for the ground: it is the game's armor — hero gear,
  worn on the open rack, already in the world. On the ground it
  stops being a stat card and becomes the thing between the hero
  and the bullet — and the thing a Graviton tears off him.
- **Modifiers** — gear and relic attributes ARE the modifiers.
  On the ground they read through the hero-hand lens (relic-forge
  §0A): a modifier is what your carried steel does to your aim,
  your stride, your staying alive.
- **Health packs** — carried healing: the hero packs health packs
  into the fight and uses them on the ground — on himself, and
  (pencil) on the man beside him. A health pack is supplies in a
  shape a hand can use mid-battle — the Sanctuary's economics
  carried in a pocket: healing stops being only a building you go
  back to.
- (Pencils, unruled: pack weight/count a hero can carry; whether
  packs heal heroes only or any troop; pack cost against the
  supply ledger; whether a pack can be dropped for another man.)

## THE GROUND REACHES THE SITES (owner, Oct 24 2026, ~14:55 EDT — direction noted)

The same ground layer reaches exploration: **you go to a site and
you actually SEE the resource** — a resource mound standing on the
ground — and you work it in person, first person, instead of
reading a haul off a menu. The resource economy (embers, materials,
cores) becomes physical: mounds you find, stand over, and harvest.
(Direction only — how a mound depletes ties to Living Sites'
velocity/richness; nothing else ruled here.)

## THE FALL — death in first person (owner, Oct 24 2026, ~14:59 EDT — RULED)

The law still stands, and the owner has now spoken it whole.
His own word for the shape of it: **"It's basically Avatar"** —
the commander in the chair, the hero as the body he wears on the
ground; the body falls, the man wakes at the Helm.

- **You die in a hero, you DROP YOUR GEAR.** The relics, the armor,
  what the hero carried — it stays on the ground where he fell.
  (Stands on the standing law: gear riding on a hero you lose can
  change hands; relics never melt. What drops can be *taken* —
  that is the risk that gives the Fall its teeth.)
- **You eject INSTANTLY to the Helm.** The commander teleports out
  of the fallen hero back into a Helm stance — you are never dead;
  you are *unbodied*, watching your own fight from the chair,
  mid-battle, with the war still running.
- **The fallen hero must be EXTRACTED.** A body on the ground is a
  rescue owed — he does not walk home on his own. Extraction is
  an operation: men, orders, ground held long enough to carry him
  out (and the Sanctuary waits at the end of it).
- **Standby heroes, dressed and ready.** A commander keeps multiple
  heroes on standby — geared out with relics and armor — and when
  one falls he **drops into the next** and goes back in: to hold
  the fight, and to **reclaim the lost gear** off his own fallen
  hero before the enemy takes it.
- So death is never a loading screen. Death is a *mission change*:
  the fight you were winning becomes a recovery under fire, with
  your own steel as the prize.
- (Still open, unruled: if a fallen hero is never extracted, when
  is he dead for good? Who may loot dropped gear, and how fast?
  Does gear dropped in a lost battle enter the taker's world the
  way bunker guns do?)

## FORWARD BASES — ground you raise where you hold none (owner, Oct 24 2026, ~22:45 EDT)

The owner's words, in substance: "If we don't have our bases
here — because we're on our own planet [out where we hold
nothing] — we're going to have to have forward bases."
Home ground has your beachhead: bunkers, a command center, a
door. Operations away from it — deep in a planet you don't
hold, on foreign ground — cannot lean on bases that aren't
there. **You raise a FORWARD BASE: your foothold, built by
your own hands, that becomes your ground.**

- A forward base is a **command post you raise forward**: it
  is the DOOR for that ground (the Ground Door Law — you come
  out of it and you extract back to it), it anchors a radius
  of **held ground** (turrets place inside it, from the hero's
  hands or the bench — the both-chairs placement ruling), it
  carries a **depot** (the Supply Law runs from it), and
  troops stage from it (the beachhead doctrine already stages
  troops at the forward base on a foreign world — nothing
  teleports in; this is that base, walked).
- The family, kept straight: a **mini camp** is temporary —
  it lives and dies with a digger's timed run. A **forward
  base** STANDS — raised to stay, built up over time, lost
  only if it falls (starved under the Supply Law, or taken).
  A **beachhead** is war ground taken from an enemy; a forward
  base is a foothold raised where no enemy held it.
- Pencils (owner's red pen): the raising kit and its cost
  (supplies + materials, carried in like an expedition
  loadout), the raising time, the held-ground radius, whether
  a forward base can grow toward a full base in tiers, and
  how many a player may hold standing at once.

## THE MINI CAMP — armored diggers (owner, Oct 24 2026, ~15:01 EDT)

The owner's expedition, in his words: *"You go out, you find a
mound, you place an armored digger. It starts running and it starts
collecting… you can set up small defenses and do a mini camp,
depending on how many supplies and turrets you brought in, and of
course troops that you brought in with you — and you have command
of all of it."*

- **THE ARMORED DIGGER** — a placeable extraction machine. Plant it
  on a resource mound (the ground-reaches-the-sites note, above)
  and it runs: collecting, over time, while the world goes on.
  It is *armored* because it works where things can shoot at it.
- **THE EXPEDITION IS A LOADOUT.** Ships carry the supplies in.
  What you brought is what you have: supplies, turrets, troops —
  land heavy or land light, your choice, your risk. Nothing
  teleports in after.
- **THE MINI CAMP** — around the working digger you raise a small
  camp from what you brought: placeable turrets from the Array,
  troops under your command (the Orders book applies, whole).
  A mini camp is a baby beachhead: **the same laws at field
  scale** — turrets eat supply or stay silent (the Supply Law),
  the camp fights your plan while you are elsewhere, and a camp
  caught sleeping has a camp-sized version of the wipeout.
- **You command all of it** — from the ground in the hero, or from
  the Helm: same two chairs as everywhere else in the game.
- **THE CAMP RUNS WITHOUT YOU (owner, same hour).** A mini camp is
  a **timed operation**: the digger works for as long as the run's
  timer says — these are the DEEP sites, the ones that take hours
  (standing law: exploration times scale with distance, hardest
  capped at 3–5 hours). Nobody personally oversees a camp for
  hours: you **set it up and move on** — to the next camp, the
  next thing. It defends itself for exactly as long as its supplies
  and its troops hold.
- **WHEN IT GETS HAMMERED, THE CHOICE IS YOURS:** **jump back in**
  — drop into your hero on its ground and defend it with your own
  hands — **or pull out**: extract, get your stuff out of there,
  save what's savable and leave the mound. The klaxon that calls
  you is the same alarm law as the beachhead's; the camp is small,
  so the decision window is short. That pressure is the design.
- (Pencils, unruled: digger collection rate against a site's
  velocity/richness — the digger is extraction pressure on Living
  Sites' ecology, and a worked-out mound should thin like one;
  whether the take hauls out by ship automatically or rides home
  with the expedition; digger capacity per mound; whether an enemy
  can steal a working digger or only wreck it.)

## COMMS ON THE GROUND (owner, Oct 24 2026, ~15:06 EDT)

The radio does not stay at the Helm. **In the field, in first
person, you can still talk to home** — hail the Cradle, hail a
post by its chair, talk to your escorts — **and make things happen
while you are still in the hero**: order the garrison, feed a
camp, call relief, work the war — without ever leaving the dirt.

This stands on what's already law: the floating comms button works
from anywhere; the ear answers chairs as well as names; CALL AND
VERIFY governs every hail; and voice is the only command channel
that survives holding a gun. The ground adds the last piece: the
commander's *reach* is identical in both chairs — the Helm sees
farther, the ground feels closer, and the voice carries the same
authority from either.

## THE GROUND DOOR LAW (owner, Oct 24 2026, ~22:36 EDT — RULED, from playing the ground)

Taking to the ground, you come OUT OF a place — your beachhead's
**command center** — and **that door is the only way back out**.
The owner's words, in substance: "I don't know what I'm coming
out of… I should be coming out of some sort of command center,
and that command center is the only way I can get back out. I
can't be in trouble, getting flanked, and just ride out and get
out — I have to get back to wherever I came from, surviving
that ordeal."

- The hero's body has NO teleport exit. Extraction = reaching
  the door on your feet. Overextending has a price; the walk
  home under fire is the ordeal.
- The COMMANDER is not trapped: Exit Anytime still holds for
  his attention (pull back to the Helm) — but the hero stays
  on the ground on standing orders until he reaches the door,
  and if he falls out there, THE FALL governs (gear drops
  where he fell; extraction op; Sanctuary at the end).
- Pencils (owner's red pen): on your own beachhead the door
  is the command bunker (the holder's largest/HQ bunker); on
  attack, the landing anchor / first converted bunker; at a
  mini camp, the camp. The ground radar carries a door marker
  so home is always navigable.

## Open (nothing ruled; do not invent)

- What the hero's own weapon does to the balance math (a commander who can
  personally kill changes victory thresholds — the Playbook's "victory is
  thresholds, not snapshots" will have to price the hero's gun).
- ~~Death of the hero body in FPS~~ — RULED Oct 24 2026: THE FALL
  (above). The remaining sub-questions live there.
- Which comes first: 3D scenes for halls, or the FPS battle scene.
