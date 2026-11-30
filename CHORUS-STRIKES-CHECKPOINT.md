# CHORUS STRIKES — CHECKPOINT (RESUMED + PROOF FINISHED Nov 24 2026)

Status: **BUILD COMPLETE, ALL PROOF LEGS RUN.** Stage 1 stands built,
unit-proven, gate-verified, and glass-driven end to end (watched
19/19, blind 8/8). Pour line place: LAST, unchanged (formation-load
→ forge → boarding all poured Nov 24; chorus strikes is next).
**POUR STILL HELD** — merge to wave-line only on the coordinator's
release.

Branch `chorus-strikes` off wave-line `94a48eb`, worktree
`~/workspace/chorus-strikes-wt`. Commits:
- `3fbfa3c` — Stage 1: trigger, filing adapter, touchdown, RESPOND rewire, settlement
- `6b0fd0e` — proof legs (16 unit tests) + identity-preserving strike-book sanitize
- `85f0bd4` — glass drive rig (seed / dump / fast-forward / drive, phone frame)
- `eb135f9` — checkpoint at park
- `97cece1` — house matcher form in proof legs (gate fix, resume)
- `23d53c2` — glass rig repairs: muster-feasible fuse, officer-card dismissal, Battles-window aim, record-based loot
- `47026f1` — rig: fast-forwards sized off the seed's landsAt; rally checks pinned to a solo war band's truth
- `b2de4f3` — rig: Battles via battles-fab testid; mailbox scroll/viewport discipline
- `1133629` — rig: tapTestid must not offsetParent-test fixed FABs

Working tree CLEAN at the finish. Note: `site/node_modules` in this
worktree is a symlink to portal-wt's — untracked, never commit it.
That symlink matters to the gate record below: it inflates raw
typecheck counts by +6 on ANY tree measured here (base included);
the gate verdict is therefore a controlled delta, not a raw count.

---

## PENCILS FIRST — every number below is Hans's strike, not a ruling

All constants live in ONE place: `site/src/game/chorus-strike.ts`.

1. **FORCE MODEL — the open choice.** Hans's doctrine grades are
   RATIOS (G3 = 1.0× the target — the fair fight). The game's coded
   Chorus ladder is ABSOLUTE (troops 25/50/100/200/400, strength
   21/100/186/345/1330). Stage 1 ships the ABSOLUTE ladder (the
   brief's recommendation: it is the only force that exists in code
   today). **Consequence, stated plain:** the defender at Stage 1 is
   garrison-only at fobStage 0, whose troop cap pins defender power
   at 100 × 0.4 = 40 — so against the absolute G3 force (186) a
   Stage-1 strike usually BREAKS THROUGH until Stage 2's home-defense
   profile (heroes/weapons/FOB/turrets) lands. If Hans wants the fair
   fight sooner, it is a one-line swap: CHORUS_STRIKE_GRADE, or the
   ratio force model in Stage 2.
2. `CHORUS_STRIKE_GRADE = 3` — fixed grade until doctrine movement
   (Stage 2). G3 Bulwark is the ruled default; WHICH grade strikes
   when is unruled.
3. `CHORUS_STRIKE_PRESSURE_MIN = 120` — pressure = chorusAttention +
   corruption + bleed bonus. Trigger frequency is unruled.
4. `CHORUS_STRIKE_BLEED_BONUS = 30`, `CHORUS_STRIKE_BLEED_WINDOW_MS =
   24h` — a battle lost inside the window raises pressure (the
   doctrine's "counterattacks when the player bleeds," sized by
   pencil).
5. `CHORUS_STRIKE_WARNING_MS = 30 min` — ONE warning time at every
   satellite stage; the stage changes the DETAIL, never the time.
   The real warning length is unruled.
6. `CHORUS_STRIKE_COOLDOWN_MS = 7 days` from the last touchdown.
   Filing does not spend or reset pressure — strikes recur while the
   weakness stands.
7. `CHORUS_STRIKE_LOOT_FRACTION = 0.25` — on a Chorus win, a quarter
   of each store field (supplies/embers/chipsets), never more than
   held, once. The home colony is never taken. Stakes are unruled.
8. `CHORUS_STRIKE_DUST_ON_DEFENSE_WIN = true`, amount =
   dustForChorusGrade(grade) (G3 = 7). Defense-win spoils are unruled.
9. `CHORUS_STRIKE_MIN_GARRISON_WEIGHT = 0` — no grace floor beyond
   the pressure gate (a strike is never fabricated against an empty
   roster: filing requires a standing garrison to answer it).

---

## WHAT IS BUILT (all committed)

- **Trigger** (`raiseChorusStrike`, called from engine advance):
  pressure (attention + corruption + bleed) at/over the line, colony
  not cleansed, no strike inbound or inside cooldown, garrison
  standing. A cleansed colony draws NO strike — cleansing is the
  doctrinal answer and it holds.
- **Filing**: a LOCAL NPC event. The strike projects an
  IncomingRaidAlert into `worldMap.incomingRaids` (attackerWorldId
  "chorus", no fabricated ship classes — ships 0/[]), so the EXISTING
  stage-gated satellite klaxon is the only warning. Blind node: the
  strike files and lands with NO alarm, ever. No mail, no log at
  filing (intel law). Force is snapshotted at filing from the pinned
  grade-3 site garrison (deterministic origin among the 3 grade-3
  sites).
- **Touchdown** (`landChorusStrike`): ONE real Battle on the real
  battle path. Defender = the home colony's real committed garrison
  (commitRosterWeight snapshot; muster queue and committed-away
  troops do not defend). Casualties bill the real roster exactly
  once through the standing resolveRosterCasualties.
- **RESPOND rewire**: defense rallies keyed to the strike become
  defender SEGMENTS of the one strike battle (initial + rally
  segments). `advanceRallies` is guarded: a strike-keyed defense
  rally NEVER auto-launches `launchRallyBattle` (the phantom second
  battle + wrong second report the audit convicted) and never
  resolves through the pooled path — it resolves defender-side in
  the strike settle (victory = defender_victory; pledge losses off
  the pledge book). Late still-open rallies are released, never
  launched.
- **Settlement** (`settleChorusStrikes`, after casualties, before
  after-action filing): settled stamped first (re-entrancy safe);
  loot on a Chorus win + one loot mail naming what was taken; relic
  dust on a defense win read off the STRIKE RECORD (grade), and
  `relics.ts paySpoils` explicitly refuses Chorus-attacker battles
  (the zone-pricing trap — a strike's zone is the home colony and
  would have paid grade-1 dust regardless). The battle's own
  after-action report files to the MAIL through the standing
  chorus-report-fixed path. Classification: `battleEarnFacts` now
  reads a Chorus ATTACKER as a chorus-raid (was "pvp").
- **While-away**: the strike waits for nobody and dodges nothing —
  it lands on schedule and resolves as a defended AUTO battle by the
  standing garrison through the ordinary advance (the same mechanism
  every battle uses). No death-dodge, no free pass, no silent theft:
  loot is capped, taken once, and mailed.
- **Scar safety**: `ensureChorusStrikes` normalizes the strike book
  in place (identity preserved — a rebuild broke the raise→land
  reference in testing; fixed); scarred records drop, never throw.

## PROOF — FINISHED (resume, Nov 24 2026)

- Unit legs `site/src/game/chorus-strike.test.ts`: **16/16 PASS**
  (re-run on resume after the matcher-form fix) —
  healthy colony draws nothing · threshold edge 119/120 · force
  snapshot = pinned G3 with the alert carrying its count · bleed
  bonus tips the line · cooldown after settle · stage 0 blind (files,
  no alarm, still lands) · stage 1 presence only · stage 2 identity
  no count · stage 3 full count · touchdown bills the real roster
  exactly once · classification chorus-raid/defender/grade 3 · loot
  25% once + one mail · dust by grade, no double-pay · RESPOND rewire
  (one battle ever, rally resolves defender-side) · solo colony
  defends alone · one long while-away pass = one battle, one
  settlement, one report, one mail · scarred records inert.
- Neighbor suites ALL PASS (run Nov 23 ~23:27–23:29 EST):
  chorus-report 5/5 · satellites-alarm 17/17 · battle-report-mail
  11/11 · rallies 17/17 · chorus-doctrine 15/15 · chorus-sites 7/7 ·
  chorus-intel + raid-resolution + mailbox + roster-commit 44/44 ·
  hero-earn + relics + relic-cores + raids + raids-engine 148 pass /
  0 fail.
- **Typecheck gate — VERIFIED, delta zero.** The parked build had
  never produced a number; the resume's first guard run read 89
  with 2 fatal-class TS2551 — all 5 branch-attributable diagnostics
  sat in the new test file (matchers the guard's surface does not
  carry: `toBeTruthy` ×3, `toBeGreaterThanOrEqual` ×2). Fixed in
  the house form (`97cece1`). Controlled proof: direct-tsc
  diagnostic sets for this branch and for a pristine `94a48eb`
  worktree, same node_modules, are IDENTICAL (84 = 84, both comm
  directions empty), and the guard prints the identical profile on
  both. The canonical 78 is the count in wave3-merge-wt's own
  install (verified there by the timer/formation crews); this
  worktree's portal-wt symlink inflates ANY tree by +6 (TS2307 ×1
  vitest resolution, TS2345 ×5 version skew) — measured on the
  unmodified base, not assumed. Branch-attributable type errors:
  ZERO, undefined identifiers ZERO.
- **Full suite vs baseline — ZERO NEW.** 6256 pass / 26 fail
  (6285 tests). Against `fails-9c2866a.txt` (31): 10 baseline fails
  pass in this environment (account/email/recovery family + War
  Room tab bar + slot loads) and 5 fails appear that the file does
  not list — small-wires story veto ×2, turret-slice-2 EMP/shield
  ×2, walkthrough Exit-Law pins ×1 — each reproduced BYTE-IDENTICAL
  on the unmodified base tree in this environment (control run,
  resume crew; the formation crew's field-log entry records the
  same five). None touches a file this branch modified.
- **Glass drive, WATCHED (stage 3) — 19/19 PASS** (final run at
  head `1133629`, phone 412×915, screenshots read by the crew):
  login → klaxon sounds → stage-3 full intel (attacker named, 100
  troops) → RALLY THE DEFENSE → klaxon clears → one defense rally
  called, keyed to the strike → no phantom battle → touchdown →
  exactly one battle, Chorus at this colony's gates, garrison as
  its initial segment → Battles window via the shell FAB → JOIN
  opens the battle scene (frame read: battle clock running, US
  40/40, radar live) → settled exactly once → loot off the strike
  record (supplies 125,324 in the 2% accrual band of the quarter;
  embers exactly 1,250) → the empty solo-band rally closed
  (cancelled) without ever launching a battle of its own → AAR
  filed → battle report + loot mail in the box → mailbox opened on
  glass showing both.
- **Glass drive, BLIND (stage 0) — 8/8 PASS**: login → NO klaxon
  ever → the strike landed and settled while away → one battle
  fought on AUTO → no alarm record stands → casualties billed the
  real roster (1300 → 451, the same deterministic fight the watched
  run fought) → report + loot mail filed while away → mailbox on
  glass shows the report standing in the list.
- **Negative leg** (healthy, cleansed, strong colony draws NO
  strike): proven at unit level (the trigger's own legs — healthy
  draws nothing, threshold edge, cleansed files nothing). The glass
  rig carries no third seed mode; a glass negative is NOT RUN and
  is recorded as such, not as a pass.
- **Rig defects found and fixed en route** (all in this branch's
  harness, none in product code): the 270 s seed fuse made RESPOND
  impossible by the game's own 15-minute muster-lead rule (rallies.ts
  minLeadMs) — the product REFUSED the rally, correctly, in run 1;
  fixed jumps sized off real time raced the session clock (run 2
  stall); text hunts tapped hidden "Battles" namesakes instead of
  the shell's `battles-fab`; the mailbox button rides a scrolling
  Ribbon (off-viewport taps); `offsetParent` is null for fixed FABs
  in Chrome. Every red was audited against the real control before
  any fix — the Oct 22 rule — and the product was convicted zero
  times.
- **Field log — 5 entries filed** (Nov 24, chorus-strikes crews):
  presence.ts naming trap · defense-rally auto-launch on the
  general pooled path · parked proof legs' latent gate diagnostics
  (park only with a recorded gate number) · typecheck counts are
  environment-relative (node_modules provenance) · klaxon headline
  reads "UNIDENTIFIED SIGNATURE" even at full-intel stage 3.

## WHAT REMAINS

1. **The pour** — held for the coordinator's release; last in line,
   and the line ahead of it has fully poured (fleet on boarding's
   6d7ec26 at the resume's end). On release: merge `chorus-strikes`
   to wave-line, re-gate on the merged tree in wave3-merge-wt's own
   install (the canonical 78 environment), pour per the standing
   recipe.
2. Hans's strikes on the pencils above — unchanged, still first.

## SURFACES (Surface Coverage Law)

- Camp alarm face: the standing raid klaxon (stage-gated) — covered.
- Operations: RESPOND stands through the standing respond path
  (Operations / WorldMap / klaxon all call the same verb) — covered
  by the rewire; no second door built.
- Mail: after-action report + loot mail — covered.
- Battle board: the strike battle is an ordinary Battle — JOIN
  through the standing entry door — covered, glass-proven (Battles
  window via the shell FAB, JOIN into the live scene).
- Beachhead defense: NOT touched — Stage 1 defense is the garrison
  snapshot; heroes/weapons/FOB/turrets as Battle inputs are Stage 2
  by the brief, named here as the gap, not faked.

## STAGES BEYOND THIS BUILD (named, not built)

Stage 2: full home-defense profile + grade movement + counterattack
strikes. Stage 3: site/sub-colony targets, alarm generalized to the
target node, G5 hunting cadence. Stage 4: CHORUS STAMPEDE (Hans's
pencil — no open week in the ratified competition calendar).
