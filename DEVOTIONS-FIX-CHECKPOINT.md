# DEVOTIONS FIX — CHECKPOINT (Nov 24 2026)

Branch `devotions-fix` off wave-line **59a94c1** (both the strike-notifications
merge 2ba0760 and the server-ticker merge 59a94c1 were already on wave-line at
branch time), worktree ~/workspace/devotions-fix-wt.
Commits: **1dc2a80** (the fix) · **b1bd00b** (the tests). **POUR HELD** for the
coordinator's release.

## The owner's report

Hans, live on production, Nov 24 2026 ~11:58 EST: "my daily devotions are
resetting — what's up with that," corrected by his own follow-up: "**Are not
resetting**."

## The system (as found)

- State: `state.daily` (DailyState) — `dayKey`, `list`, `completed`, `claimed`,
  `bonusClaimed`, `events`, `rolledAt`, `lastStreakDay`, `banked` (TD3).
  Rewards: +30 Scrip / +1 Devotion / +250 supplies per item, +80/+3/+1000
  bonus, plus 1m+5m time tokens per claim — all through the idempotent
  currency ledger (event ids `daily:<dayKey>:<itemId>`), so no fix here could
  open a re-claim farm and none did.
- Day key: `utcDayKey(now)` in monetization.ts — the UTC calendar date,
  unpadded. ONE derivation shared by the devotions (daily.ts reconcileDaily),
  the debrief (debrief.ts rollDebriefDay), the oracle rite, the daily check-in
  (rewards.ts), the store day and the season day.
- Rollover: `reconcileDaily` at the top of `engine.advance()` (engine.ts:2916);
  every read path (getState, login, every verb) advances first. It banks
  unclaimed work, counts the streak exactly once, rolls the fresh list, and
  marks visit_cradle's free tick. The public view ships the block raw; the
  Cradle panel renders it raw. No client-side day logic anywhere.

## The conviction (both shapes reproduced through full advance, JSON round-trips)

- **Shape A as briefed (a yesterday-keyed completion never resets): DOES NOT
  REPRODUCE.** Seeded yesterday → next-day advance resets exactly once, banks
  unclaimed work, claim pays once. The rollover machine is sound.
- **The owner's shape — REPRODUCED, and it is the real bug.** The day was keyed
  to UTC midnight, which is **19:00 EST — mid-evening**. Seed → complete the
  list at 02:00 UTC (= Mon 21:00 EST, his play window) → load at 16:58 UTC
  (= Tue 11:58 EST, his report moment): the list stands **completed and
  un-reset**, because his local calendar turned and the game's day did not.
  The reset only arrived at 19:00 EST that evening. For an evening player the
  feature cannot present a fresh list in the morning — "not resetting" is the
  accurate description of what he saw.
- **Shape B (resets wrongly) — REPRODUCED for legacy day keys.** A stored key
  in legacy dress (zero-padded `2026-11-09`, or a full ISO stamp) names a real
  day but never STRING-matches the canonical key `utcDayKey` writes, so
  reconcile read it as a different day and re-rolled **mid-day**: the same real
  day's completions wiped to the free tick, and the streak bumped by a phantom
  boundary. (No current code writes keys in those dresses; the kitty's private
  `todayKey` in war/alliances.ts proves padded keys exist in the codebase's
  conventions, and the scar family has bitten this game repeatedly — healed
  defensively at the ensure, below.)

## The fix (the owning seams only)

1. **The day-key derivation** (monetization.ts): `GAME_DAY_RESET_UTC_HOUR = 10`.
   The game day now turns at **10:00 UTC = 05:00 EST / 06:00 EDT** — after the
   night's play, before the morning's first look. `utcDayKey` derives from the
   offset instant; new `gameDayStartMs(key)` is its parse-back companion.
   Every consumer of the one derivation (devotions, debrief, rite, check-in,
   store day, season day, and rewards.ts's `utcDayKey(now − 24h)` yesterday
   check, which stays exact under a uniform offset) turns together, as
   designed. The hour is a named pencil in one place.
2. **The debrief's window math** (debrief.ts): `debriefDayStartMs` delegates to
   `gameDayStartMs` — the digest's windows start at the reset hour, so the
   debrief's day stays the devotions' day instead of skewing 10h.
3. **The scar heal** (daily.ts `ensureDaily`): new `canonicalDayKey` rewrites
   any parseable stored `dayKey`/`lastStreakDay` in canonical form at the
   ensure. A healed key can never re-roll its own day; unparseable values are
   left to the existing guards, exactly as before.

Untouched: reconcileDaily's rollover logic itself (it was sound), the claim
path and its ledger, the generator, the UI.

**One-time transition, named honestly:** on the first advance after this pour,
a save whose stored key was written under the old boundary can roll once more
than the calendar suggests (e.g. a key of "2026-11-24" written at 02:00 UTC is,
under the new day, still Nov 23's day). Unclaimed work banks, the ledger
refuses any double-pay, and from that roll on the save lives on the new day.
No migration can do better — the old keys never recorded where their day
actually turned.

**Named non-goals:** two private day derivations still turn at UTC midnight
and were NOT moved — leader-xp's `xpDayKey` (XP daily caps) and the alliance
kitty's `todayKey` (daily distribution due-check). Neither is the devotions;
both are one-line changes at their own seams if the owner wants one game day
everywhere. Field-logged as a suggestion for his strike.

## Proof (rig, through the real advance unless noted)

New suite `src/game/daily.test.ts` — **9/9 pass** (the module had NO tests
before this build; no suite referenced reconcileDaily):
- Boundary pins: the key turns at 10:00 UTC, not 00:00; an Atlanta evening
  (21:00 EST) shares a game day with that morning and not with the next;
  `gameDayStartMs`/`debriefDayStartMs` agree and bracket every sampled instant.
- Shape A: next-day advance → fresh list, `completed=[visit_cradle]`, claim
  state cleared, streak 1, second same-day load byte-identical; unclaimed day
  banks and the next claim pays it in full exactly once (230 scrip / 8
  devotion / 2250 supplies / 6+6 tokens incl. the new day's free tick), second
  claim zero.
- **The owner's shape: a list completed at 21:00 EST stands RESET at 11:58 EST
  the next day** (and stood completed through that same night).
- Shape B: today's completion survives reloads (JSON round-trips) and same-day
  advances incl. the evening; claim pays 200/7 once, then zero.
- Scars: padded key for TODAY → key healed to canonical, completions survive,
  streak untouched, next day rolls once; ISO key for YESTERDAY → rolls exactly
  once, then stable.

Targeted families: debrief **42/42** (fixtures moved inside the game day —
expectations only, assertions unchanged in strength) · oracle-rite +
store-offers + devotion-doors + milestones + timer-rehunt + timer-zero +
advance-isolation **135/135** · rewards + daily **21/21**.

## Gates

- Typecheck **EXACTLY 78 three ways**: guard `TYPECHECK-GUARD: OK` (78
  diagnostics, 0 undefined identifiers, every code at baseline) · `bun run
  typecheck` OK · direct `tsc -p tsconfig.typecheck.json` count = 78. The only
  diagnostics in touched files are daily.ts's four pre-existing baselined ones
  (281/282 TS2345, 600/604 TS18048 — lines this build did not write); zero in
  monetization.ts, debrief.ts, daily.test.ts, debrief.test.ts. (First guard
  run read 80: +1 TS2339/+1 TS2769, both in the new test file — a matcher the
  project's ambient types don't carry and an Object.keys on the optional
  banked map; both fixed in the test, none in product code.)
- Full suite: **6360 pass / 26 fail** — set-diff vs
  ~/workspace/tools/logs/fails-9c2866a.txt: the only failing names outside the
  baseline file are the 5 known reproduced-on-base extras (small-wires ×2,
  turret-slice-2 ×2, walkthrough ×1). **Zero new.**

## Gaps — named unprompted

- The reset hour (10:00 UTC) is my pencil, set for the owner's Atlanta day;
  a player far from that meridian still gets a boundary somewhere in their
  day — a single server day cannot be local for everyone. A per-player local
  day would need the client to supply its day and the ticker (which has no
  client) to agree — a doctrine change, not this fix.
- The glass was not driven: the proof is at the engine seam the panel renders
  raw (verified by reading DevotionSection — it ships `state.daily` as
  publicState builds it, no transform between the rollover and the pixels).
  The coordinator's pour-gate drive can confirm on the served build; the
  field log proposes a permanent day-rollover leg for the flow checklist so
  the glass gains this witness.
- TEST remains dark (Neon) — irrelevant to this fix, which was proven on the
  rig against the production code path (daily.ts/monetization.ts are
  byte-identical across the fleet's current builds).

## Field log

One entry filed (2026-11-24 ~12:55 EST): the bug, the padded-key scar, the
missing-test gate gap, and the suggested flow-checklist day-rollover leg +
the two unmoved private day derivations for the owner's strike.
