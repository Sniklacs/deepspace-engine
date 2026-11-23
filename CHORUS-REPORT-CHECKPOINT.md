# CHORUS-REPORT CHECKPOINT — "Just finished the battle with the Chorus, I didn't get a report"

Branch `chorus-report` off wave-line 8d424ed · worktree `~/workspace/chorus-report-wt` · NO POUR (coordinator merges).

## What Hans saw, and what was actually true

The report **was filed** — for the standard Chorus fight the filing itself works
(proven headless through the real advance() and by server ground truth on glass:
both the battle report and the rally report land in `afterActionReports`, stamps
consumed, log lines written). What Hans got was **no report he could see, and the
reports that existed lied**. Four convicted gates, one headline:

### Gate A — PRESENTATION (the headline: "no report")
Nothing presents a finished battle's report at the battle's end. The JOIN door
raises the fullscreen BattleScene; when the server resolves the battle,
`ActiveBattles` early-returns its empty state (`active.length === 0`), which
unmounts the scene — the player lands on a bare Battles tab. The scene's own
report window keys off scene-local `resolvedSide` (demo break / scene clock),
never the server's verdict. Pre-fix glass proof: scene stood at join
("Chorus Site · BATTLE CLOCK 0:02"), at battle end the tab stood bare; the
drive check "standing in the battle at its end presents the report" FAILED.

### Gate B — RALLY LOSSES ALWAYS ZERO
`resolveRally` computed per-colony losses from the battle's roster segments —
but `engine.advance()` runs `resolveRosterCasualties` (line 2988) BEFORE
`advanceRallies` (line 3006), and billing **zeroes every segment's weight**
(roster-commit.ts). So `outcome.losses` ≡ 0 forever, and the after-action rally
report built on it could never print "Your losses". Empirical: segment weight
590 → 0 after one advance; outcome losses {col-a: 0} against 130 real attacker
casualties. (The roster billing itself is correct — only the outcome's
attribution read a corpse.)

### Gate C — VERDICT FLATTENED, CHORUS FACTS DROPPED
`battleReport` set `outcome: "resolved"` for every battle and the shelf renders
non-wins as "Lost" — so a **standoff** filed as "You attacked — Lost" while the
game's own log said both sides broke off (glass-proven pre-fix). The report also
carried NO chorus grade (battleEarnFacts computes it; the report dropped it),
NO loot, NO relic dust.

### Gate D — RELIC DUST NEVER PAID ON THE ONLY CHORUS PATH (two locks)
1. `settleRelicBattles` paid Chorus dust only when `result.winnerColonyId ===
   state.gameId`; a rally-pooled win's winner is `rally:<id>` → never paid.
2. Deeper: the whole settle only reaches battles carrying `internal.relicFold`,
   and `stampBattleRelicFolds` stamps nothing when NEITHER side fields a relic.
   A Chorus rally (scratch garrison, bare-handed heroes) is exactly that fight —
   the dust branch was unreachable even for a direct win.

Also established: the only production path to a Chorus battle is the **legacy
rally** (AlliancePanel → createRally targetKind "chorus-site" → launchRallyBattle,
defender colonyId "chorus-site", scratch garrison = pool × 0.8, fobStage 0).
`chorusGarrison()` (real sites) has no production caller; muster rallies never
create pooled battles; there is no direct battle-board assault on a chorus zone.
Suspects cleared: gameId === colonyId in real saves; publicState ships
afterActionReports; rally mirrors are full copies (pledger-side filing safe);
battleEarnFacts' pooled-caller lookup works.

## The fix (5 commits)

1. **war/rallies.ts** — resolveRally reads per-colony losses off the rally's own
   **pledge book** (never billed, never zeroed) with the segments' surviving
   `tollsPaid` keyed by colony. Same intended math, living inputs.
2. **relics.ts** — spoils extracted to `paySpoils`: pooled winner resolved to
   the rally's caller (battleEarnFacts' rule). The foreign-soil pull stays
   direct-wins-only, as it always was.
3. **relics.ts** — a fold-less spoils pass: resolved battles with no fold stamps
   settle their spoils under the same `relicSettled` exactly-once stamp
   (resolved battles never gain folds later — folds stamp only while active —
   so this can never double-pay; the pass stays out of the ripening count).
4. **after-action.ts** — `AfterActionOutcome` gains `"standoff"`; battleReport
   files the battle's true outcome; legacy rallyReport reads the linked battle's
   result for standoff (the outcome record stores only a victory boolean).
   Battle reports now carry `chorusGrade` (facts.grade), `lootSupplies` (my
   share of the rally outcome's split) and `relicDust` (won Chorus fight →
   `dustForChorusGrade(grade)` — the same function the payment uses, so report
   and Vault can never disagree).
5. **AfterActionShelf.tsx + BattlesTab.tsx + i18n ×5** — the shelf speaks
   standoff and prints grade / loot / dust lines. BattlesTab: a watch effect
   catches the stood-in battle flipping to resolved, closes the fullscreen
   scene, and presents the filed report as a card (`battle-resolved-report`)
   on the tab — in BOTH returns, including the empty state the player lands
   on — with its own Close (Exit Law). New keys (aar.outcomeStandoff,
   aar.chorusGradeLine, aar.relicDustLine, battles.reportFiledNote) in all
   five catalogs with genuine translations; parity gate green.

## Proof

- **Regression tests** `site/src/game/chorus-report.test.ts` (5 tests, real
  player path: createRally → pledge → launch → advance). Pre-fix failures were
  exactly the convictions: battle outcome "resolved" ≠ "standoff"; rally losses
  0 ≠ 130; dust 0 ≠ 2. Post-fix: 5/5 green. Controls (loss ≠ standoff;
  exactly-once filing across a second advance) passed pre- and post-fix.
- **Typecheck**: GUARD OK at exactly 78.
- **Full suite**: 6057 pass / 21 fail — **zero NEW failing names** vs
  `~/workspace/tools/logs/fails-9c2866a.txt` (10 baseline names pass in this
  tree; environment/flake movement, not claimed as fixes).
- **Glass, standoff** (drive2, seed = troops-only pledge): 10/10 PASS.
  "Standing in the battle at its end presents the report" — PASS (pre-fix FAIL).
  Shelf battle body: *"You attacked — Standoff — both sides broke off /
  Losses — yours 110 · theirs 88 / Chorus grade 1"*. Server dump: rally outcome
  losses {chorusvet: 110} = the battle's attacker toll; rally report outcome
  "standoff", myLosses 110; dust 0 (correct — no win, no dust).
- **Glass, win** (drive3, CHORUS_WIN=1 hero pledge): 10/10 PASS, battle-end
  presentation included. Shelf battle body: *"You attacked — Won / Losses —
  yours 30 · theirs 256 / Chorus grade 1 / Loot home: 250 units / Relic dust:
  2"*. Server dump: winner is the pool (`rally:<id>`), rally outcome losses
  {chorusvet: 30} = the attacker toll, shares 250 — and **relic dust in the
  Vault: 2**, paid on the pooled win. Report and Vault agree to the unit.

## Honest gaps

- Hans's own fight is on a real account (per his correction — Sniklacs/production
  or Grays), whose save I cannot inspect; the diagnosis is code-side and the
  fixtures were weighted to real-play record shapes (legacy rally, scratch
  garrison, records carried across builds). His next finished Chorus fight is
  the closing grade: report presented at the end, true verdict, grade, losses,
  and — on a win — loot + dust.
- The Battles WINDOW (BattlesWindowBody) still drops its row silently at
  resolution — same family as Gate A, left by scope; field-logged with a
  suggested change (reuse the same card).
- The card presents for the battle the player is standing in (scene or
  selection). A battle that resolves while the player is elsewhere files to
  the shelf as before — no new herald was built for that case.
- Muster rallies and real chorus-site garrisons (chorusGarrison) still have no
  production caller — pre-existing, untouched.
- The rally report's body probe in the glass drive returned null (its finder
  wants a visible body matching /Rally/i after the tap); the rally report's
  contents are proven by the server dump + headless tests instead.

## Field log
Four entries appended 2026-11-23 (Battles-window vanishing row; rally outcome's
boolean can't say standoff; troop-only force power flat 40/40 — capped troop
term makes mass meaningless and standoffs guaranteed; spoils gated on the relic
fold — a pattern warning), each with a suggested change.
