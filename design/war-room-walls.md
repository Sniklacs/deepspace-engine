# War Room Walls — "Off The Wall"

Owner decision: Hans, Oct 12 2026. Drafted same day from his locked notes.
BUILT Oct 13 2026 on Hans's word ("Build the live wall"): the War Room's
"The Wall" tab — five boards (The War / Playbook / Field Marks / Off The
Wall / The Word) in `site/src/components/BattleScene/OffTheWall.tsx`, data
+ live feed in `site/src/game/war/off-the-wall.ts`. The War and Lesson
boards read the player's real battle ledger; the Word board speaks with
the player's race Oracle daily; the fresh-chalk rotation turns daily.
The two "Open for Hans" questions below remain open (v1 ships the whole
wall readable from day one; Oracle-seat additions land as new systems ship).

## Concept
The War Room is a BIG HALLWAY of chalkboards. The walls carry HANDWRITTEN game tips —
chalkboard style, not formal text blocks. The tips ARE the game's FAQ, written as riddles
the way the Oracle would say them: cryptic one-liners, no explanation, no questions —
just offhand comments scrawled on the wall, like someone wrote them and walked away.
Hans named them OFF THE WALL.

## Rules
- Tips are cryptic one-liners with NO explanation (e.g. "I hope you have that elite squad
  at home waiting, ready to roll if shit hits the fan and your ass needs carrying out of there").
  They click AFTER the player learns the hard way.
- This is WHY the war room exists: players discover the walls after getting burned,
  then start reading them.
- The battle doctrine maxims ("casualties = commitment," etc.) live on these walls too,
  alongside playbook diagrams and X's-and-O's — the chalkboard IS the War Room skin.
- Tips are SMALL on the wall — almost hard to read, part of the texture.
  Tap one → it magnifies, pulls up big so you can read it.
- Interactive wall: tips, plays, formations, doctrines — one overwhelming hallway.

## Content sources (already locked, ready to transcribe)
- The 24 battle doctrine maxims (Oct 4–5 2026, "THE PLAYBOOK").
- Battle doctrine additions (Oct 11 2026): rear entry, breach rule, siege falloff, shields, attrition governor.
- Fallen Hero Recovery lesson (Oct 12 2026): keep an elite extraction squad home at the Cradle.

## Open for Hans
- Who writes new tips over time — Oracle-seat additions as new systems ship, approved by Hans in batches?
- Any tips unlock/reveal progressively (e.g. after first battle, first loss), or is the whole wall readable from day one?

---

## Oct 21 2026 — the owner's sayings, the carved treatment, and where the room stands

Entered Oct 21 2026 on the owner's order ("put it on the wall," Oct 21
~05:16–05:20 EDT; entry ordered again the same morning).

### Where the War Room stands in the build — checked Oct 21 2026

- The War Room exists **functionally**: `site/src/components/BattleScene/
  WarRoom.tsx`, tabs **Deploy / Playbook / Formations / Builder / Wall /
  Learn**, reached from the Arena ("🛡️ War Room" in `ArenaPanel.tsx`).
  The Wall tab carries the five boards (this doc, Oct 13 build —
  `OffTheWall.tsx` + `site/src/game/war/off-the-wall.ts`).
- What was **never built**: the big-hall presentation — the room as a
  place you stand in (the overwhelming hallway of the Oct 12 doctrine
  above) — and the owner's sayings below. **Verified by search of
  `site/src`: none of the three sayings is in the build.**
  Status: wall content RULED (below), hall art **not built**.

### The owner's sayings — entered VERBATIM, do not polish

Per the owner's exact-words law (Oct 21 2026), these are carved exactly
as dictated. Do not paraphrase, punctuate differently, or clean the
dialect — the wording IS the meaning.

1. "The fact that you want to be a dumbass is not my problem."
2. "If Jack and Jill hadn't hit that swill then it would have never needed the pill."
3. "bal warts are for pussies"

Saying 3 keeps the **space in "bal warts" exactly as dictated**, per the
owner's ruling ("do it just the way you have it right now"). Standing
instruction: if the true phrase ever comes back to him, take the SPACE
out and change nothing else. (Dictation mangled the original; he
declined to reconstruct it.)

Also from the same night's flow, a hook line: "sell the cause and you
sell the cure, harvest the whole ride." And one further saying was
proposed for the wall by the assistant — "If validity had any fucking
flow to it then I would call it valid" — **not confirmed by the owner;
do not carve it on his say-so that doesn't exist.**

### Styling — carved, one word X-ed out

The sayings/maxims presentation treatment (owner, Oct 21 ~05:19 EDT):
**knife-carved into the wall** — not chalkboard, not printed — with
**one word X-ed / scratched out** so it stays "still PG-13" (you can
tell what it said; the scratch is the fig leaf).

> **Tension flagged, not resolved:** the Oct 12 doctrine in this same
> doc makes the War Room skin **chalkboard** — handwritten boards, X's
> and O's — and the built Wall tab follows it. The Oct 21 ruling gives
> the *sayings/maxims* a carved treatment instead. Whether carved
> supersedes chalkboard for the whole room, or the two treatments
> coexist (chalk boards + one carved wall), is **not ruled**. The
> sayings enter carved; the room's overall skin awaits the owner's word.

### RESOLVED (owner, Oct 21 2026) — the clock maxims vs. the engine

**Ruling: T+75 / T+90 stands.** The 45/60 maxims were the ORIGINAL
design; the battle was deliberately slowed down and attrition added.
The engine's numbers are the truth and the wall copy is stale — the
`clock-45` / `first-blood-60` maxim text is to be corrected to 75/90
in the war-room wall build. (The flag below is kept for history.)

The wall's clock maxims and the battle engine disagree, and the
disagreement is now on the record in both places:

- **The wall says** (`site/src/game/war/off-the-wall.ts`): maxim
  `clock-45` — "FIRST CONTACT at **T+45**" (30 seconds of approach plus
  15 to unload); maxim `first-blood-60` — "FIRST BLOOD AT **T+60**."
  This matches the Oct 4–5 PLAYBOOK maxims (24 maxims, Logistics Hall
  Wall).
- **The engine runs** (`site/src/components/BattleScene/BattleClock.tsx`,
  line 35): FIRST CONTACT at **75s**; the Chorus doctrine holds its
  counterstroke until `tS >= 90` (`site/src/game/war/chorus-doctrine.ts`)
  — i.e. weapons/escalation at **T+90**. The tutorial teaches the built
  truth (T+75 / T+90).

*(Resolved above — owner ruled Oct 21 2026: T+75 / T+90 stands; wall
copy to be corrected in the wall build.)*

---

## Nov 1 2026 — the owner's tactical-advance maxim joins the Playbook

Entered Nov 1 2026 on the owner's order ("Put that in the war room").
The line is the purpose he gave the beachhead tactical layer the same
night — the section-sized tactical map, the turret overlays, and
advance-and-plant: a bunker taken right, by craft, is earned.

It joins THE PLAYBOOK board (`site/src/game/war/off-the-wall.ts`,
`WALL_MAXIMS`) as the 25th maxim, id `tactical-advance`, as data like
its siblings — chalk small on the board, tap to magnify to the doctrine
body. The wall stays anonymous: no signature, like every scrawl on it.

Chalk, as formed from his words: "Put a true tactical advance into it —
take a bunker right, feel the guts and the glory."
