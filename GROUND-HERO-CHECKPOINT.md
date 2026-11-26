# GROUND HERO APPOINTMENT + FIRST-FIGHT LADDER — checkpoint

Branch `ground-hero` off `overland-pov` (5ea13116). Hans's strikes, Nov 26 2026
~14:36–14:41 EST. Rides the production pour train after overland-pov.

## The strikes

1. **The ground hero is APPOINTED.** To go to the ground you jump INTO a hero;
   the player appoints which one. The appointment is a new escort field,
   `"ground"` — the ONE appointment system (game/escort.ts) every post uses.
2. **The first fight pays the jumped-in hero XP** through hero-xp.ts's
   grantHeroXpTo under the standing caps (per-hero 40/day + colony ledger).
3. **The First Fight button is a LADDER.** Clear it and the button offers the
   SECOND FIGHT, then third, fourth, … Ladder level persists per colony
   (server record — the session's fightIndex was client-only).
4. **The troops on the ground with you earn troop XP** toward their veteran
   levels from ladder fights.
5. **THE RESET IS THE COMEBACK** (addendum, "very important"): stuck on a
   fight you can't beat → reset to First Fight. COST: lose 90% of the XP
   GAINED THROUGH THE LADDER — hero and troops. `LADDER_RESET_KEEP = 0.10`
   (STRUCK, not a pencil). The door states the cost before it fires, in
   comeback framing — a road back for a player who lost his elites, not a
   punishment screen.
6. **XP payout order (struck):** PvP biggest · Arena middle · Ladder the
   floor (small fragments that grow as the ladder climbs).

## Design consequences (as built)

- **Ladder XP is its own ledger.** `state.groundLadder`:
  `{ highestCleared, heroLedger: Record<heroId, xp>, cohortLedger:
  Record<cohortId, xp> }`. Every ladder grant stamps the ledger beside the
  real XP pool. The reset takes 90% of exactly the ledger — deeds, marches,
  PvP and arena XP are never touched (they never enter the ledger).
- **The two troop banks fall out of the one pool:** cohort.xp (troop-xp.ts)
  is the whole bank; the ladder ledger is the reset-wagered slice of it.
  PvP (roster-commit.ts) and Arena (battleXpPerSurvivor, arena factor) were
  ALREADY wired through accrueBattleXpToRoster before this build — verified,
  not rebuilt. Ladder accrual is a sibling walk in the same module
  (accrueGroundFightXpToRoster) that also reports which cohorts it stamped,
  so the verb can ledger exactly those.
- **Hero level/points on reset:** hero level is read from total xp
  (heroLevel), so it recomputes by itself when xp drops. Points: attribute
  points already SPENT stay spent (the hero keeps what he learned in his
  body); unspentPoints clamps to the recomputed level's allowance and
  xpPointsGranted is rewritten spent+unspent, so no level can ever be
  paid twice (applyHeroLevelUps grants only the difference).
- **The award is judged server-side** (awardGroundFightFn, modeled on
  awardPilotXpFn): the claimed hero must currently hold a ground-family
  post (the "ground" appointment; or "helm" — the home ground's standing
  default; or "beachhead" — that ground's own appointee), and the claimed
  level must be exactly highestCleared + 1, the fight the ladder is
  offering. No replay farming: the ladder only points forward, and the
  only way back is the reset at 90%. Defeat pays nothing.
- **Appointment default = today's behavior:** HomeGroundPage stood in the
  HELM escort. New chain: ground appointment ?? helm ?? null (a null hero
  is the generic stand-in GroundView already had — nobody is stranded).
  One hero, one field (escort law): appointing your helm hero to the
  ground moves his post, like every appointment.
- **Composition (ground-fight.ts):** createFight gains `ladderLevel`
  (default 1 = today's fight, byte-identical). Level L fields the base
  CHORUS_SQUAD + (L−1) extra members; member tier = ladderTierFor(L).

## Pencils (Hans's pen — flagged, not struck)

- **Extra-member cycle:** [reaver, bulwark, longeye, thunder, warden],
  standoffs cycling 17/21/25/29/33 m. Count uncapped in words — a level-30
  fight fields 34 bodies; no cap invented here.
- **Strength curve:** member tier = 1 + floor((L−1)/4) — a tier every four
  levels (tier scales both their damage and their toughness in the judge).
- **Hero ladder XP:** 25 at L1 (= HERO_XP_SOURCES.heroDeedOrFirst, the
  table's firsts price) + 2 per level, nominal cap 40; grantHeroXpTo's
  40/day caps clamp regardless.
- **Troop ladder XP (per survivor, per fight):** 8 + (L−1), cap 15.
  Ratios vs the standing rates: PvP 25 (win) : Arena ≈13 : Ladder 8→15.
  The ladder crosses the arena rate at L8 — the deep-climb premium; if the
  order must hold at every level, cap the ladder at 12 instead.
- **Troop attribution:** the ground party is a session force (its dead
  don't bill the roster — standing ground truth), so "survivors" = party
  members alive at victory, credited to roster cohorts of the squad's
  kind, newest-cohort-first (troop-xp.ts's own field-force order), each
  credited cohort stamped uniformly like the war accrual stamps it.

## Premise corrections found en route (field-logged)

- "Troops carry no XP in code" is STALE: game/war/troop-xp.ts is a full
  accrual system (cohort xp, 12-rung ladder in troop-ranks.ts —
  RANK_LEVEL_COUNT = 12, the count Hans still has to strike: built
  against the 12 that exist, NOT resolved for him). The real gap was
  only that ground fights never fed it.
- HomeGroundPage borrowed the HELM escort as its ground hero — no
  dedicated ground appointment existed anywhere.

7. **THE LADDER PAYS CODICES** (addendum 3, "this is going to be the
   incentive" — struck, not pencils): every level won = 1 codex
   (`LADDER_CODEX_PER_WIN = 1`); every 10th level won = +10 codices bonus
   (`LADDER_TENTH_CODEX_BONUS = 10`) AND 10 warplates
   (`LADDER_TENTH_WARPLATE = 10`). Paid into the colony's real balances
   through the game's own award paths (the awardDeed pair in engine.ts:
   `codices`/`totalCodicesEarned`, and `resources.warplate`). KEPT EVEN IF
   THE LADDER IS RESET — the 90% reset takes ladder-banked XP only.
   Codices/warplates are NEVER in the ladder ledger (the ledger holds XP
   only); the record carries lifetime `codicesEarned` / `warplatesEarned`
   tallies for the Command Overview Ladder stone (information, his totals).

## Build order

1. escort.ts "ground" field + types.ts unions + i18n field label ×5.
2. game/ground/ground-ladder.ts (record, amounts, composition helpers,
   victory judge/apply, reset) + troop-xp.ts ground accrual.
3. ground-fight.ts ladder composition.
4. api.ts awardGroundFightFn + resetGroundLadderFn.
5. GroundView: ladder props, button label, victory award, reset door.
6. Mounts: HomeGroundPage hero chain + ladder props; BeachheadView ladder
   props; CradleScreen ground-door appointment pick.
7. CommandOverview Ladder stone.
8. Tests: ground-ladder.test.ts + run targeted suites.

---

## PARK STATE — Thu Nov 26 2026 ~14:52 EST (parked by parent order, box memory critical)

Parked, not cancelled. Commits on `ground-hero` at park:
f882962b (checkpoint) · d870eb2d (escort "ground" field + types unions) ·
93402de6 (ladder module + troop-xp ground accrual + types/i18n) ·
692c1f63 (ladder composition) · 43815df6 (ladder verbs) · e019ab6a
(redaction fix) · this park commit (GroundView mid-edit + checkpoint).

### Per-phase status

- **Appointment (strike 1): SERVER + DATA DONE, DOOR UI OWED.** The
  "ground" escort field is built (7th post, ESCORT_FIELDS; assignFieldHero
  validator accepts it; field label in all 5 i18n catalogues). Field lists
  render automatically in LoadoutTab / BarracksRoom / HeroesHallScreen /
  CommsWindowBody. NOT YET DONE: CradleScreen ground-door appointment
  pick (build-order 6) and HomeGroundPage's hero chain switch to
  ground ?? helm (mounts, build-order 6) — GroundView still receives
  whatever heroId the hosts pass today.
- **First-fight hero XP (strike 2): SERVER DONE, CLIENT REPORT HALF-WIRED.**
  applyLadderVictory pays the stood-in hero through grantHeroXpTo under
  the standing caps (L1 = 25 = heroDeedOrFirst); awardGroundFightFn judges
  and pays. The GroundView victory-report effect IS committed (see below).
  The repeat-fight discipline: there is no separate repeat faucet — the
  ladder only points forward, every win is the next rung at its scaled
  price; the only way back is the 90% reset. Named here as struck-by-design.
- **Ladder (strike 3): CORE DONE, BUTTON SURFACE OWED.** Record, level
  derivation (highestCleared + 1), composition (ladderSquadFor /
  ladderTierFor; createFight 6th param; L1 byte-identical — ground-fight
  suite 35/35 verified) all committed. NOT YET DONE in GroundView:
  startFight does not yet pass the offered level to createFight nor set
  foughtLadderRef, and the fight button label still reads "First fight"
  at every level (ordinal label wiring owed, build-order 5 remainder).
- **Troop XP (strike 4): DONE server-side.** accrueGroundFightXpToRoster
  in troop-xp.ts + per-cohort ledger stamping in applyLadderVictory.
  Rung count built against the existing 12 (RANK_LEVEL_COUNT) — Hans's
  13-vs-12 strike still HIS, flagged, not resolved.
- **Reset / the comeback (strike 5): SERVER DONE, DOOR UI OWED.**
  applyLadderReset + resetGroundLadderFn committed: per hero/cohort
  kept = floor(banked × LADDER_RESET_KEEP = 0.10), debits the real pools,
  highestCleared = 0, hero points invariant recomputed. NOT YET DONE:
  the GroundView reset door (two-step arm, plain cost copy from the
  ladderHeroLedgerXp / ladderTroopLedgerXp props, comeback framing,
  i18n keys ×5). `ladderResetArmed` state is declared in the committed
  GroundView but unused until the door lands — the typecheck guard may
  flag it as a new diagnostic over the 78 baseline; the door (or removing
  the declaration) resolves it.
- **XP sources (strike 6): WIRED AS DESIGNED.** PvP + Arena already ran
  through accrueBattleXpToRoster (verified, not rebuilt) into the
  permanent bank; ladder accrual is the sibling walk that also feeds the
  ledger. Ratios are pencils (see Pencils above).
- **Codices (strike 7): SERVER DONE, STONE OWED.** applyLadderVictory
  pays codices/warplates via the awardDeed pair, tallies on the record,
  kept out of the ledger, untouched by reset. NOT YET DONE: the
  CommandOverview Ladder stone (build-order 7).
- **Tests: OWED.** ground-ladder.test.ts not yet written; targeted suites
  not yet run (ground-fight 35/35 was run pre-park and passed; api.ts and
  ground-ladder.ts parse-clean via esbuild). Field-log entries for the
  two premise corrections above are planned but NOT yet written to
  ~/workspace/field-log.md.

### The GroundView.tsx park commit — MID-EDIT, named plainly

Committed in this park commit, **incomplete by design of the park**:
- api import gains awardGroundFightFn + resetGroundLadderFn;
  ground-ladder import gains LADDER_RESET_KEEP + ladderOrdinalWord
  (both currently unused — they serve the owed button label + reset door).
- Props interface gains ladderLevel / ladderHeroLedgerXp /
  ladderTroopLedgerXp (hosts don't pass them yet — absent = level 1,
  today's behavior).
- Ladder state block after heroIdRef: ladderUiLevel (syncs to null when
  the prop changes), offeredLadderLevel / offeredLadderRef,
  foughtLadderRef, ladderAwardSentRef, ladderResetArmed.
- The victory-report effect: on phase "won" (token + appointed hero +
  fought level ≥ 1, once per fight) it sends party survivors per kind to
  awardGroundFightFn and advances ladderUiLevel on ok.
- **What does NOT work yet:** foughtLadderRef is never set (startFight
  wiring owed), so the effect's `lvl < 1` guard means NO award fires
  from the client yet — the server path is complete and testable, the
  client trigger is one edit away. Button label and reset door absent.

### Resume list (in order)

1. GroundView startFight: pass offeredLadderRef.current as createFight's
   6th arg; set foughtLadderRef.current = offeredLadderRef.current;
   ladderAwardSentRef.current = false; setLadderResetArmed(false).
2. GroundView button label: L1 = ground.fight.start; 2–10 =
   ladderOrdinalWord + new key ground.fight.ladder; >10 = new key
   ground.fight.ladderDeep. Reset door at idle (offered > 1): two-step
   arm, cost copy from props, confirm → resetGroundLadderFn → on ok
   setLadderUiLevel(1). New i18n keys ×5 catalogues.
3. Mounts: HomeGroundPage (hero chain ground ?? helm + 3 ladder props);
   BeachheadView (3 ladder props); CradleScreen appointment pick beside
   both home-ground door buttons (escortCandidates + assignFieldHeroFn).
4. CommandOverview Ladder stone (standing + codicesEarned; door toward
   the ground if the component's navigation shape allows).
5. Tests: ground-ladder.test.ts per the plan in the crew brief; run
   ground-ladder, ground-fight, war/troop-xp, escort, hero-xp suites.
6. Field-log the two premise corrections; fold final results here.
7. NO typecheck guard, NO vite build without the parent's slot grant.
