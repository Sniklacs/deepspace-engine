# FORMATION-LOAD FIX — CHECKPOINT

Branch `formation-load-fix` off wave-line 94a48eb · worktree ~/workspace/formation-fix-wt
Commits: 6149a69 (one kind source) · 4e117f4 (de-forked pickers) · a5d0853 (ensure strike) · 3a3ca48 (drive rig)
NOT POURED — reported to the coordinator for sequencing.

## The convicted cause (plain words)

Hans, live on production Nov 23 2026, 23:31 EST: "I can only load
Reavers for some reason on my ship — I don't have a choice for any
others."

The pickers were never hardcoded to Reavers. Every surface that counts
a player's troops kept its OWN loop over the raw cohort records and
trusted each record's kind string verbatim. A cohort an older build
wrote in a scarred shape — a legacy `kind` field instead of `type`, a
capitalized type ("Warden"), a padded type, a count stored as a
string — counted toward NO kind at all:

- On the filtered surfaces (World Map raid panel, SiteGroundPage
  dropship, BattleScene formation builder) the kind's row was only
  rendered when its count read > 0 — so the scarred kinds VANISHED.
- On the FormationsTab loader all five kinds always stood in the
  dropdown, but scarred kinds read "(0 home…)" with the Stage verb
  dead — no choice in effect.
- A null cohort entry (the scar family the timer re-hunt proved lives
  in long-lived production saves) THREW in rosterByTier and in comms'
  own forked barracks loop — the scarred-save drive crashed the shell
  at login before any picker could render.

Which precise scar sits in Hans's own save cannot be read from here
(no live-save access — the same honest limit the timer hunt hit). It
does not need to be: his Reavers are the kind every default and
fallback in the game writes clean (the loader's default kind, the
sanctuary's fallback kind), so a save whose other kinds carry older
writes shows exactly his symptom. The fix closes the whole family.

Ruled out on evidence: a hardcoded/defaulted kind in any picker
(every surface enumerates all five TROOP_TYPES); the engine load verb
and the API validators (type-generic, proven by the healthy drive);
the muster completion path (addCohort writes canonical records).

## The fix

ONE SOURCE OF KINDS (no forked derivations remain on the loading path):

- `war/troops.ts` — `normalizeTroopType` / `cohortType` / `cohortCount`
  are the single kind/count read (type → legacy kind field,
  case-folded; numeric-string counts read as numbers).
  `rosterByType` and `rosterByTier` are hardened through them (no
  throw, no vanishing kind). `countsByType`/`totalHeads`
  (site-dropship) read through the same source.
- REPAIR AT THE OWNING ENSURE (the timer fix's scar-sweep discipline):
  `backfillTiers`, called by `ensureTroops` on every read, now
  (a) strikes non-record cohort/order entries — they carry no troops
  and no information; (b) `repairCohortKinds` rewrites recoverable
  kinds to canonical form (and drops the legacy `kind` field) and
  coerces string counts back to numbers. A record naming no known
  kind is left standing, never silently folded into another kind.
  `ensureTroops` also rebuilds a missing/drifted home roster
  container. A scarred save heals on its next read.
- DE-FORKED SURFACES: FormationsTab's and WorldMapView's private
  `homeTroopsByType` loops and comms' barracks loop now all read
  `rosterByType`.
- NEVER SILENTLY ABSENT (render-only; healthy-save behavior unchanged
  beyond visibility):
  - World Map raid panel: rows for ALL five kinds; a kind with none
    at home reads 0, dimmed, input + Load button disabled.
  - SiteGroundPage dropship: send rows for all five kinds; zero rows
    read "home holds 0" with dead buttons. (The garrison RECALL rows
    still list only kinds actually standing on the site — that side
    is a display of who is there, not a loading source.)
  - BattleScene FormationBuilder steppers: a kind with none owned
    stands as "None standing — muster … first" instead of vanishing.
  - FormationsTab TroopLoader already listed all five kinds; it now
    reads the shared derivation, so scarred kinds show real counts.
  - BeachheadView / BeachheadRoom / TroopsTab / BarracksRoom already
    rendered all kinds off rosterByType — they inherit the hardening
    with no edit.

## Surfaces enumerated (every place troops are loaded)

1. FormationsTab TroopLoader (formation ship loading) — DRIVEN.
2. World Map raid panel (load troops onto raid ships) — render fixed;
   derivation unit-pinned (not glass-driven; the panel needs a formed
   raid party + assigned ships to stand — noted honestly).
3. SiteGroundPage dropship send rows (load home troops onto a site) —
   render fixed; derivation unit-pinned (not glass-driven).
4. BattleScene FormationBuilder (fielding kinds into battle slots) —
   render fixed; rosterByTier unit-pinned (not glass-driven).
5. BeachheadView bunker orders + BeachheadRoom apron — already
   all-kinds; inherit the hardened rosterByType.
6. CradleSubColonies muster + TroopsTab muster — muster INTO the home
   roster (writes, not loads); derivations inherit the hardening.
   Barracks muster untouched per scope.
7. components/FormationBuilder (arranges a formation's already-loaded
   troops) — not a loading source; out of scope, unchanged.

## Proof legs (phone frame 412×915, glass drives on this tree)

- HEALTHY SAVE (pre-fix tree, 94a48eb): 15/15 — picker healthy for a
  clean save; the defect is save-shape, not picker code.
- SCARRED SAVE (fixed tree, head a5d0853): 15/15 — the same roster
  written scarred (bulwark via legacy kind field, "Warden"
  capitalized, thunder count as string "6", longeye padded, plus a
  null cohort entry): login lands (pre-fix this save crashed the
  shell), the picker offers ALL FIVE kinds at the TRUE counts
  (bulwark 40 / reaver 52 / longeye 12 / thunder 6 / warden 25),
  10 WARDEN loaded onto the ship (save: ship holds warden 10, home
  warden 25 → 15), the load SURVIVES A RELOAD, and the control load
  (5 reaver) stands beside them in the save. Screenshot read by this
  crew's own eyes: ship card "10 / 200 troops — 10 warden", loader
  "190 seats free · 15 warden at home".
- HEALTHY SAVE (fixed tree): 15/15 — no regression.
- UNIT PINS: formation-load.test.ts (12 tests) + troops.test.ts —
  56 pass / 0 fail. Derivations over every scar shape, the repair,
  the strike, countsByType agreement.
- Server-side repro: the scarred stored save was found already
  healed (canonical types, numeric counts) after one login read;
  the null entry is struck on advance after a5d0853.

## Gates

- Typecheck EXACTLY 78, three ways: guard script direct (78, OK) ·
  `bun run typecheck` from site/ (78, OK) · direct
  `tsc --noEmit -p tsconfig.typecheck.json` (78; every diagnostic
  baselined pre-existing debt per the guard).
- Full suite: 6252 pass / 26 fail. Diffed against
  ~/workspace/tools/logs/fails-9c2866a.txt: the 5 lines not in that
  file (small-wires story veto ×2, turret-slice-2 EMP/shield ×2,
  walkthrough Exit-Law pins ×1) were proven to fail IDENTICALLY on
  the unmodified 94a48eb base in this environment (scratch worktree,
  same 3 files, 5 fails, byte-identical lines) — ZERO new failures
  from this change. (10 baseline lines pass here — the baseline file
  has drifted from this environment in both directions; field-logged.)

## Field log (~/workspace/field-log.md, this crew)

- launchChrome without { worldHost } silently drives PRODUCTION —
  the harness trap that ate three drive runs; suggested: require the
  mapping + pre-flight locality assertion (this drive has one).
- Remaining unguarded client cohort walks (CommandCenterRoom:96,
  medpacks, playbook, troop-xp) — covered today by the ensure strike;
  suggested: route through cohortType/cohortCount.
- drawCohorts still matches raw `c.type` — covered by ensure repair;
  suggested: match through cohortType like its own file's derivations.
- The suite baseline file has drifted; suggested: re-capture per
  release from the base tree, stamped with tree + date.

## Named gaps / honest limits

- Hans's exact scar is unproven (no live-save access). The closing
  proof on production is his next load attempt after the pour: every
  kind he has standing should stand as a choice.
- Surfaces 2–4 above were render-fixed and derivation-pinned but not
  glass-driven end-to-end (each needs a longer journey to stand:
  formed raid + ships, site entry, a live battle). The FormationsTab
  loader — the surface Hans named ("load … on my ship") — is driven
  whole, healthy and scarred.
- drawCohorts and the walks listed in the field log remain
  raw-record readers by design of this scope; they are safe on any
  state that has passed one server read, which is every state the
  client can hold today.

## Pour record (Nov 24 2026)

- Merged into wave-line as 6e3bbbb (clean merge, no conflicts) on
  top of the Barracks pour record 030bc5e.
- Re-gate on the merged tree: typecheck EXACTLY 78 three ways
  (guard OK · `bun run typecheck` OK · direct tsc count 78);
  formation-load 12/0; troops family 109/0; full suite 6244 pass /
  34 fail — zero NEW vs the 9c2866a baseline union this branch's
  proven set (the 5 lines beyond the baseline file are the ones
  this checkpoint already proved fail identically on the pristine
  base; 2 baseline lines now pass).
- Fleet uniform on 6e3bbbb, fail=0, DONE 2026-11-24T06:41:09Z.
  Per-world /api/health serverBuild stamps, all 6e3bbbb:
  TEST (stamp landed; status down/database — the known Neon-side
  outage, not the pour) · production UP · grays UP · nephilim UP ·
  anunnaki UP · ashtar UP.
- TEST leg ran the proj.py neutralize/restore cycle, verified by
  GET after restore. Missing-files check ran on every deploy leg.
- The closing proof is Hans's next load attempt: every kind he has
  standing should stand as a choice in the loader.
