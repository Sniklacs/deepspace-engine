# THE SAMITRA SANCTUARY — the hospital (owner, Oct 22 2026)

The owner's ruling, in his words' shape: the game gets a HOSPITAL —
the **Samitra Sanctuary** — its own module, its own page, its own
door. It has a **capacity**. It has **its own research tree** with
four lines: (1) hero advancement — research advancing the Sanctuary's
hero, (2) healing speed, (3) healing cost — healing costs SUPPLIES and
the research brings the cost down, (4) capacity — capacity itself is
research. It has **its own hero** posted over it; as the keeper
advances and seasons, his bonuses bend the house numbers — healing
times shorten, stays shorten, capacity grows. **Heal time scales by
rank: Runts mend fast, Warmongers longest.**

Ruled in the same breath, the field half of the design: a **WARDEN**
who reaches Warmonger gains healing abilities in the field and in the
bunker — basically REGEN for troops around him. A **REAVER** has
SHIELD IGNORE: he doesn't hit shield, he hits armor — a troop can die
with his Aegis still unspent. A **THUNDER** at Warmonger gets RADIUS
INCINERATION: 100% damage within all of his blast radius. And the two
named after: **BULWARK — THE LIVING WALL**: doubled armor; fire aimed
at troops behind him is intercepted by him; and he carries a real
DAMAGE ABSORB — a soak that takes damage on the covered troops'
behalf. "He's a fucking tank, make him the tank." **LONGEYE — THE
ALL-SEEING EYE**: his sector limit dies at Warmonger — whole-field
sight, and enemy movements anywhere are reported live.

All five kinds now carry their Warmonger capstone. Code:
`site/src/game/war/sanctuary.ts`, `war/wounds.ts`, `war/capstones.ts`;
page: `site/src/components/SanctuaryTab.tsx`.

## The wounded — the gap this build closes

Troops used to return from battle whole. Now, after a resolved
battle, a share of a cohort's SURVIVORS come home **WOUNDED**
(`war/wounds.ts`). The derivation composes with the casualty billing
without touching it, using the war layer's own two attributions:

- **Deaths** are replayed from the billing itself
  (`resolveBattleCasualties` / `applyCommittedCasualties`: kill weight
  walks newest-first, whole troops, weight rounded up per cohort). A
  man the billing killed is never marked wounded.
- **Fought** follows the ladder's survivor attribution
  (`accrueBattleXpToRoster`: the committed span walks oldest-first).
  Survivors per cohort = fought − died, floored at 0.
- Per cohort: the already-wounded among the fought die in proportion;
  **newly wounded = round(whole survivors × casualty fraction ×
  SHARE_MULT)**, SHARE_MULT = 1 — a battle that killed half the men
  who fought wounds half of the whole men who lived through it.
- Planned on the pre-billing roster, applied after it, with an
  invariant sweep: **0 ≤ wounded ≤ count**, always.

Wired at both casualty paths: the local segment resolution
(`roster-commit.ts`) and foreign billing (`alliances.ts`, explicit
kill weight). A wounded member enters his next battle at
**entry health 0.5** — plumbed through `rankPoolFor`/`drawRanked`
(whole members draw first; the wounded fill the remainder and split
into their own pick group at `entryHp01` 0.5) and through doctrine
picks (`DeploymentPick.wounded`) into `stageUnits`. That entry health
is exactly what the Shield of Aegis derives from — the owner's worked
example composes: a wounded Warmonger enters at 0.5 and carries an
Aegis pool of 1.0. Unadmitted wounded stay wounded and may fight
hurt — the commander's choice, never forced. War Room formation
templates field no roster bodies, so they carry no wounds — the two
roster-faithful deploy paths (squad book, doctrine) do.

## The house

State (`SanctuaryState` on GameState, migration-safe sanitize):
keeper slot (`heroId`, sticky), per-hero locked-in `keeperXp`,
`research` levels per line, one running `researchJob`, `jobs`
(patients), `seq`.

**Admission** moves wounded men OUT of their cohort into a heal job
(they are not deployable while they heal) and charges supplies at
admission — the Ledger price is quoted from the same pure functions
the charge uses (`healCostPerTroop`). **Completion** (in `advance()`,
lazy and idempotent like every house clock) returns them WHOLE to
their cohort — or re-forms the cohort from the job's stored identity
(type/tier/xp/musteredAt) when the original was filtered out at
count 0 while they healed. The keeper holding the post at completion
gains **1 XP per healed troop**; a rotated-out keeper earns nothing
and loses nothing.

**Capacity** = 20 base + 10 per More Beds level + 2 per bend level.
Admission past the roof is refused with the one-line gate and the
way forward; refusals spend nothing and move nobody.

**Bends** (`bendLevel`): the Keeper's Craft research level + one per
100 of the current keeper's keeper XP. Bends shorten heal time
(×0.95 per bend, compounding) and grow capacity (+2 per bend).

**Research**: four levelled lines (0→5), one study at a time, Codices
costs and durations on the Lab's curve (4/8/15/25/40 Codices;
40s/70s/120s/180s/300s), resolved in `advance()` alongside the Lab's
jobs. The page shows per-line progress bars (Progress Bars law).

### Tuning table (ALL provisional — the owner's pen)

| Knob | Value |
|---|---|
| Base capacity | 20 beds |
| Capacity per More Beds level | +10 |
| Capacity per keeper bend | +2 |
| Heal time, rank 0 (Runt) | 10 min |
| Heal time per rung | +5 min (Warmonger: 65 min) |
| Swift Hands | ×0.9 heal time per level |
| Keeper bend (time) | ×0.95 per bend |
| Heal cost, rank 0 | 10 supplies/troop |
| Heal cost per rung | +4 (Warmonger: 54) |
| Lean Stores | ×0.9 cost per level |
| Keeper XP | 1 per troop healed |
| Bend step | 100 keeper XP (+ Craft research levels) |
| Wounded share | casualty fraction × 1 of whole survivors |
| Wounded entry health | 0.5 |

## The five capstones (all math pure in `war/capstones.ts`)

| Kind | Capstone | Seam in the scene | Tuning |
|---|---|---|---|
| Warden | Field regen | umbrella tick → `wardenRegenTick` | radius 0.2 (the umbrella's reach); +0.004 hp01/tick (≈0.016/s); caps at ENTRY health; never resurrects; he does not mend himself |
| Reaver | Shield ignore | rifle seam stamps kind+Warmonger on the ledger entry; flush skips `aegisAbsorb` | flag only — the Warden umbrella (a projection) still absorbs |
| Thunder | Radius incineration | shell stamped `srcWarmonger`; detonation reads `siegeFalloffFor` | falloff 1 out to SIEGE_BLAST_R_M (20 m), 0 beyond |
| Bulwark | The Living Wall | flush: `livingWallFor` retargets, `bulwarkArmorDivisor` divides, `applySoak` burns | armor ×2 divisor; soak = 1 × entry health; cover radius 0.12; soak burns BEFORE his Aegis, only for intercepted hits |
| Longeye | The All-Seeing Eye | report loop: `hasLongeyeCover(...) \|\| hasAllSeeingEye(...)` (scene-orders.ts) | flag only — sector rule unchanged below Warmonger |

Flush order for an intercepted hit: per-squad cap (charged to the
aimed squad — the shot was aimed there; the wall pays the body cost)
→ Warden umbrella → health-scale/armor conversion → **soak** →
Aegis → hull. The one cross-squad wrinkle: a wall covering another
squad's troop pays from his own pools while the cap was charged to
the aimed squad — accepted v1, recorded here.

## Merge fold-in notes — LANDED (Oct 22 2026, merge a7d53b2 + fold-ins 6e5309c / 56e3cfa / 89b9d44)

This branch forked from squad-editing (e76d362) and merged into
xsolla-paystation after the vc-additions/squad-editing merge. The
four fold-ins landed as follows:

1. **Field registry — LANDED.** The keeper post is the ONE assignment
   system's `sanctuary` field (`EscortFieldId`, `ESCORT_FIELDS`,
   `state.escortAssignments.sanctuary`) — no second assignment system
   survives. The house record keeps ONLY its own ledger: per-hero
   `keeperXp` (the field's locked-in track, accrued 1 per troop
   healed to the hero holding the post at completion — accrual
   semantics unchanged) and the lifetime `healedTotal`. A pre-merge
   record's sticky `heroId` folds into the assignment on first touch
   (`ensureSanctuary`, mirroring the Barracks migration); the unified
   record always wins. The Loadout escort desk renders the sanctuary
   card with the keeper's seasoning line.
2. **Comms — LANDED.** `sanctuaryField` in `COMMS_FIELDS`: the keeper
   answers hails from real state (holder + keeper XP, beds taken/
   free, wounded waiting, the study running); the admission order
   runs the Go Protocol (plan → ledger readback → go re-plans live →
   one `admitPatients` execution per cohort through the page's own
   admission door in comms-host). Honest blockers named with numbers.
3. **Debrief — LANDED.** `sanctuary` in `DEBRIEF_MESSAGE_IDS`; the
   day roll snapshots `sanctuaryBaseline` (holder, keeperXp,
   healedTotal, research); the check-in claims healed-overnight and
   seasoning only under the Barracks honesty rule (watched night;
   same keeper at the roll), studies finished from the research
   rise, and the ward's present standing; quiet line otherwise.
4. **Door/nav — LANDED.** The `sanctuary` nav slot + tab wiring came
   in with the merge, consistent with the merged tree's ribbon.

## Honest gaps

- **Banner art**: the page points at `/art/pages/sanctuary-banner.webp`
  + per-race `sanctuary` skins by the house convention; the art itself
  is owed by the art pass (the banner renders its scrim + title
  meanwhile).
- **Wounded at FOBs / beachhead garrisons**: the wound derivation
  rides the two roster-commit paths (home roster + foreign billing).
  Forward-base rosters resolve through the same segment machinery
  where they share it; any FOB-only resolution path that bypasses
  roster-commit does not wound yet — flagged, not hidden.
- The driven probe reaches the door/page/capacity/research/empty
  states honestly on a fresh account; intake, completion, and regen
  are test-pinned (a fresh account has no wounded to admit and no
  Warmonger Warden to stand beside).
