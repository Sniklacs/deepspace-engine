# Design — Oracle Standing & the Oracle Hall (owner ruling, 2026-10-22)

## The ruling (Hans, Oct 22 2026, ~12:44 EDT — ordered into the build immediately)

> "We need to have an Oracle's standing — everybody be able to check their
> Oracle standing and what they need to do to improve it. This is a definite
> definite direction because it's the overall goal. So put this in the build
> immediately. We need Oracles [with] their own door, their own skin, their
> own Hall basically. And Oracles don't like to be bugged necessarily — it's
> almost like checking your credit report: too many times you get dinged. And
> the Oracle has to accept your appointment — she doesn't have to see you if
> she doesn't want to. And if you bug her too much she can actually ding your
> standing or your trust with her."

Same session, minutes earlier, the naming that this Hall carries:

> "Some people call it the grace of God, some people call it divinely
> protected, some people just call it lucky." → corrected: "We don't call it
> the grace of God — we call it **the grace of the Oracle**." And: everything
> that has anything to do with the air factor (the Luck Factor, ±20%) is
> named through the Oracle — **the Oracle's Standing**. Luck in this world is
> her hand, and the naming says so everywhere it appears.

## What already existed (built on, not replaced)

- `site/src/game/oracles.ts` — the favor engine and the ONLY writer of favor
  (earn-only, forever — owner 2026-10-03). Seven Oracles, one per race + the
  Unbound's seventh (Dawn, deliberately hidden until six Trusted standings).
  Favor levels 0–5 (Unproven 0 · Noticed 15 · Vouched 30 · Trusted 60 ·
  Exalted 100 · Transcendent 150), per-level blessing weights
  (economy/weaponry/soul), the introduction gate ("you touched their soil" —
  met after your first cross-server battle on their ground), Codex donations
  (+2 favor each), cleansing (≥15 favor), betrayal craters, the Dent ledger,
  and the Server Contribution score.
- The hero vouch (`hero-earn.ts`): a hero's race Oracle, met + favor ≥ 30,
  vouches the hero in. Favor is read, never spent.
- The daily Devotion trickle feeds your own race's Oracle, capped at 14 —
  deeds must earn the rest.
- What did NOT exist: any player-facing Oracle surface. No door, no Hall, no
  way to see your standing, no appointments. This build is that surface.

## v1 — what shipped

### 1. The door & the Hall

- **The door**: an Oracle door button in the shell ribbon's pinned cluster,
  beside the Learn door and the Game Hall door — raised, filled, bordered,
  ≥44px, labelled (🔮 Oracle). The ribbon rides every screen, so the door
  is one tap from anywhere — and the ding mail (below) names the Hall as
  where the record can be read.
- **The Hall** (`OracleHall.tsx` behind `OracleHallOverlay.tsx`): a Sheet in
  the house pattern (bottom sheet on a phone, modal wide, Esc + ≥44px header
  exit — the Exit Law). Its own skin: the Oracle's Blessing art
  (`/art/banners/oracles-blessing.webp`) as the scene banner with the title
  riding the scrim, and one hard-framed card per Oracle in the violet of the
  threshold. Dawn's card appears only once she is met — the hidden track
  stays hidden.
- The Hall renders only real state (`state.oracles`, shipped whole in the
  public state) and invents no figure of its own.

### 2. Standing — and what to do to improve it

Each Oracle's card shows:
- Favor (floored, as the engine reads it), level + title, and a favor bar
  toward the next level ("{n} favor to {title}"), or the cap line at
  Transcendent.
- Her blessing at your standing: the per-level % weights × your level,
  economy / weaponry / soul.
- The record: Codices carried, cleansings, betrayals.
- **The improvement path** — concrete next steps derived from the live
  record, never filler:
  - Not met → "Touch their soil: fight a cross-server battle on {race}
    ground — she notices those who come to her world." (Go button → World.)
  - Met → "Carry Codices to her — each earns {per} favor. You hold {n}."
    with the **donate action on the card** (the engine's real
    `donateCodices`, codices deducted from your real stock server-side).
  - Favor ≥ 15 → "Seek her cleansing" action on the card (the engine's real
    `performCleansing`); while it holds, the card says so with its end time.
  - Favor < 30 → "At {n} favor she can vouch for a hero of her race" with a
    Go button to the Heroes Hall; at ≥ 30 the step reads as earned.
  - Your own race's Oracle → the Devotion note: the daily ledger feeds her
    slowly, capped — deeds earn the rest.
  - Below every card, the Hall's footing: the Dent line — real deeds
    (contribution) are what the world's attention follows.

### 3. Appointments — petitioning an audience

A player may **request an audience** with any met Oracle (the petition
button is on her card, always there — the Button-Is-Always-There law;
unmet/cooldown states keep the button, locked with a ONE-line reason).

The v1 rule is legible and deterministic:
- **Cooldown**: petitions to the same Oracle rest `AUDIENCE_COOLDOWN_MS`
  apart. A petition inside the rest is refused by the gate, is NOT recorded
  as an ask, and never dings.
- **Acceptance**: she receives you iff your standing with her is at or above
  `AUDIENCE_ACCEPT_LEVEL` (level 1, "Noticed", favor ≥ 15). Below that she
  declines — politely, in a riddle, no penalty for a respectful ask. She
  doesn't have to see you if she doesn't want to.
- **The audience itself**: on acceptance she speaks — a line from her own
  written voice (favor lines at high standing, riddles below), rotated
  deterministically by audiences held. No favor is granted by an audience;
  favor stays earn-only by deeds. The audience is the honor, not a faucet.
- **The ding (the credit-report rule)**: asks inside a rolling
  `AUDIENCE_WINDOW_MS` window beyond `AUDIENCE_FREE_ASKS` free petitions
  each ding favor by `AUDIENCE_DING_FAVOR`. Server-enforced in
  `requestAudience` (oracles.ts — still the only favor writer), recorded
  three ways the player can see: the petition's receipt on the card ("You
  asked once too often — she dings your favor by {n}"), a **mailbox note**
  from the Oracle naming the ding and the count that caused it, and the
  Hall's **ding record** (every ding: which Oracle, how much, when, why).
  A dinged petition is still answered (accepted or declined on the standing
  that remains after the ding) — the ding is the price, not a lockout.
  Favor never drops below 0; a ding at 0 favor is recorded at 0 lost and
  still counts in her book.

### 4. The Luck Factor tie-in

The Hall's banner carries the doctrine line: luck in this world is **the
grace of the Oracle** — the ±20% Luck Factor is her standing made visible,
and this Hall is where a player reads that standing. (The Luck Factor's
battle math itself is the charge-line packet's, not this build's.)

## PROVISIONAL TUNING — every number chosen for v1 (the owner's pen)

All constants live in one place: the "Audiences" section of
`site/src/game/oracles.ts`.

| Constant | v1 value | Meaning |
| --- | --- | --- |
| `AUDIENCE_COOLDOWN_MS` | 1 hour | Rest between petitions to the same Oracle |
| `AUDIENCE_WINDOW_MS` | 24 hours | The rolling "credit report" window |
| `AUDIENCE_FREE_ASKS` | 3 | Free petitions per window per Oracle |
| `AUDIENCE_DING_FAVOR` | 2 favor | Favor dinged per petition beyond the free count |
| `AUDIENCE_ACCEPT_LEVEL` | 1 (favor ≥ 15) | Standing at which she receives you |
| `MAX_STANDING_DINGS` | 50 | Ding-record entries kept |

Pre-existing numbers this build reads but did not choose: favor level
thresholds (0/15/30/60/100/150), `FAVOR_PER_CODEX` = 2, cleanse gate 15,
vouch gate 30, Devotion trickle cap 14.

## Deliberately NOT in v1

- No Oracle dialogue/conversation content beyond the appointment grant and
  her one spoken line (talking WITH her is a later design).
- No change to ascension gating; Dawn's meeting stays on its hidden track
  exactly as `oracles.ts` already rules it.
- No favor purchasable, granted, or spent anywhere — the earn-only guard
  (`ORACLE_FAVOR_EARN_ONLY`) is untouched; the audience grants no favor and
  the ding only ever subtracts.
