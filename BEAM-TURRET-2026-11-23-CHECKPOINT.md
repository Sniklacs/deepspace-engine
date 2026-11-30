# BEAM TURRET 2026-11-23 — the kind written in (Hans's ruling, ~17:31 EST)

Hans: "put the beam turret in — we didn't draw it just to bank it —
write it in." The art pour (eab54d7) named the gap: the stamped Beam
Turret drawing existed but NO beam-turret kind existed anywhere in
src. This build closes the gap. (Pour note: the checkpoint's original
"rides the next batch" line was superseded the same evening by Hans's
pour-as-you-go order, 17:35 EST — this build poured solo as piece #1
of the Nov 23 night work; record at the foot of this file.)
Shield commits 8a607a6/874f8a1 and the art integration untouched.

## Commits (branch wave-line)

| Commit | Piece |
|---|---|
| 0082080 | Art: painting + sprite + wreck faces from the approved drawing |
| 8dd85a9 | Kind + roster spec + burn designations + assault-judge pricing |
| 3a235d0 | Registration sweep (art maps, unlock, packs, feed, weapons, production, info, EMP read) |
| 5feb3a5 | Ground mechanic: beamBurn + the lock/hold auto pass |
| 2e699f8 | Surfaces: GroundView ray, BattleScene hold ramp, TEX slots, satellite stand-in |
| dc8ae4d | Tests: beam suite + census pins 13→14 + feed sum 48→55 |
| 00d7173 | Typecheck fixes (fixture beamFired, test imports) |
| (this file) | checkpoint |

## The kind — registration seams

- `war/beachheads.ts`: TurretKind + TURRET_KINDS (14th kind) +
  TURRETS spec. DERIVED numbers (named in code as derived; Hans
  strikes finals): build {supplies 30, warplate 25, plasma 20} —
  the dearest bill in dear materials; feedPerFight 6; power 9 (the
  Plasma Lance's base — the ramp is its multiplier); prey bulwark 1
  / thunder 1 / warden 0.8 / longeye 0.5 / reaver 0.4; bastion+;
  DIRECT; rangeM 1609 (the Lance's mile line); cycleS 0
  (continuous); buildMinutes 10 (ladder top).
- `defense-systems.ts`: unlocks at L5 beside the Trebuchet (the
  exotic tier — DERIVED placement).
- `turret-packs.ts`: TURRET_BUILD_MINUTES beam-turret 10 → the pack
  exists (cost reads the roster build, the family's one seam).
- `supply-runs.ts`: TURRET_FEED_PER_SHOT beam-turret 7 — forced by
  the owner's factoring rule (power 9 → round(9 × 3/4)); cadence
  prices 0 like the other continuous pieces (cycleS 0), so its
  appetite lives in the per-fight/per-lock grain; site fights price
  it 1 volley = 7 (EXPECTED_SHOTS derives from weapon=true).
- `weapons.ts`: catalogue seat id "beam-turret" — heavy, CONTINUOUS,
  kind "beam", emplaced only, counter ablative. This is what makes
  damageKindOf("beam-turret") === "beam" everywhere its fire lands.
- `production.ts`: WEAPON_RECIPES beam-turret = the Sunlance's
  composition (weapon-mount + power-cell, plasma 4, 10 min); its
  expansion equals the catalogue bill exactly (test-pinned join).
- `war/turret-info.ts`: blurb + optimum + a BURNS row read from the
  living designation constants (never re-typed).
- `war/field-effects.ts`: turretWeaponKindFor beam → "energy" (EMP
  slows it, like the Lance).
- `war/tracking.ts`: deliberately NO entry — a beam has no round
  for the ladder to price; it holds or it doesn't.

## The mechanic — a continuous ray, three judges, one curve

Standing law (Nov 22 beam family): continuous ray, coils + glowing
lens, no projectiles; burns deeper the longer it holds on ONE
target; breaking off resets; ablative armor is the counter.

Designations (beachheads.ts, all DERIVED pencils):
BEAM_BURN_PER_SEC 0.12 (just under the Lance's ≈0.18/s) ·
BEAM_RAMP_MAX ×4 · BEAM_RAMP_FULL_S 8 s · beamRampFactor(holdS)
the one curve · BEAM_HOLD_FACTOR 2 (the judge's fight-average).

- GROUND (the true mechanic): ground-fight.ts `beamBurn` deals one
  tick — gates re-priced every tick (phase, wrecked-self, range
  band, dead zone, concrete LOS, terrain crest), burn × ramp × dt,
  prey-priced vs troops, full burn vs machines with the word
  "beam" into strikeVehicle (an ablative pool eats it first, the
  kind multiplier prices the rest — test-pinned). No tracking roll:
  a held ray does not miss a mover. ground-turret-auto.ts fields
  beam guns in their own pass: LOCK (painted target first, then the
  closest-thing picker) → the Supply Law debits ONCE per lock →
  burn every step at the hold's age → the hold breaks on death,
  band exit, or a refused tick, and the next lock starts cold. A
  dry depot leaves the lens dark, told once. GroundView renders
  each tick as a refreshed tracer (continuous light, lens voice at
  lock start only).
- ASSAULT JUDGE (beachheads resolveTurretFire): a fed beam
  contributes power × prey × BEAM_HOLD_FACTOR; TurretFireResult
  gains beamFired; the assault note gains its sentence ("The Beam
  Turret's ray held on the strike and burned deeper the longer it
  held."). Unfed = named silence, like every gun.
- BATTLE SCENE: scene turrets already fire sustained beams; a
  beam-turret's packet now scales by beamRampFactor of its hold on
  the SAME target (per-turret hold book in BattleScene.tsx; a new
  or lost target starts cold), in a whiter light, voiced by the
  beam family's seated plasma take, EMP-priced as energy.

## The art (pour pipeline, mirrored exactly)

From `imagine_media/…beam-turret-max-detail…webp` (1920×1280):
painting 1024×683 → `art/turrets/beam-turret.webp`; u2net matte
(1200 px working width, largest mass kept) tight-cropped at the
house 768 height → `art/turrets/sprites/beam-turret.webp`
(1677×768), with an alpha-crush pass that took the drawing's
painted smoke haze off the matte (eyeballed on bright backing:
machine whole, coils + lens true). Wreck faces scorch-derived
from the new art (interim standard — joins the pour's wreck gap;
field-logged). turret-art.ts carries all four maps.

## Surfaces (Surface Coverage Law)

LANDED: TurretPackBench (maps TURRET_PACK_KINDS) · TurretCard
(painting + info, generic seam) · BeachheadView build/info panels
(TURRET_KINDS enumeration + turretPaintingUrl) · BeachheadView
wide view + placement ghost (turretSpriteUrl / wreck seam) ·
StorefrontOverlay pack card (TURRET_PACK_STORE_ITEMS derives from
the pack spec; packs stand HELD from sale, the standing state) ·
GroundView emplaced (turret-skins sprite seam + TEX 42 machinery
stand-in + wreck seed) · BattleScene battle board (kind sprite
seam + the hold ramp above) · beachhead-satellite map (sprite seam
+ a coils-and-lens procedural stand-in under the cutout).
NAMED NON-SEAMS: the optics rail seats no beam (the rail's own
ruling — line-of-sight guns take no seat; the Plasma Lance
precedent; field-logged with the paint-seam suggestion) · hive
templates are chosen loadouts, not a registry (untouched).

## Gates

- Typecheck: GUARD OK — exactly 78 diagnostics, zero new.
- Art suites: turret-art + troop-skins + turret-skins tests pass.
- Test sweep (post-build): beam-turret (11) + ground-turret-auto +
  feed-factoring + turret-art + turret-info + field-effects +
  store-offers + production + weapons + weapons-armor-wave +
  site-sections + battle-turret-kinds + turret-vs-vehicle +
  ground-fight + turret-build-fight + turret-death-ground +
  hive-templates + armor + battle-scene-ui-store + ground-optics +
  ground-model + presentation suites — all pass except the
  PRE-EXISTING baseline failures, verified identical on the
  pristine tree (stash-compared) and listed in
  ~/workspace/tools/logs/fails-9c2866a.txt: ground-art "bakes the
  full TEX set in order" (expects 20, set is 25 — predates this
  build), beachheads-turrets slice-1 ×4 (Chaingun assault
  outcomes), beachheads-turrets2 slice-2 ×2 (EMP shield),
  ground-model command-pair TEX ×1.
- Driven in the sandbox: the mechanic end-to-end in the test rig
  (lock → burn → ramp deepens → per-lock feed → hold breaks →
  ablative pool drinks the burn). NOT driven: the live game UI
  (build not poured; the kind rides the next batch) — Hans's eyes
  on real ground remain the closing grade, including the beam
  sprite's wide stance (1677×768 vs its scene box; field-logged).

## Pour — POUR-AS-YOU-GO piece #1 (Hans's standing order, Nov 23 17:35 EST)

Poured build: 1d41ded (this checkpoint's commit). Recipe identical to
the art pour: pipefail on every leg, missing-files check on every leg,
TEST first with proj.py neutralize → build → deploy → restore →
GET-verify, then the fleet. vdeploy.py never touched.

### POUR RECORD — DONE Mon Nov 23 2026 (23:52 UTC)

- TEST: STAMP OK 1d41ded (deploy dpl_956d4pdq4zscqRdZpF2gYcHtUDjJ;
  missing-files check ran, 30 of 758 uploaded; proj.py restore
  GET-verified: rootDirectory "site", buildCommand restored,
  outputDirectory ".vercel/output"). TEST health still reports
  status down / reason "database" — the standing Neon fault on the
  account-holder side, NOT a pour failure; the stamp is the proof.
- Fleet (each: build-vercel.sh with pipefail → vercel-deploy.py with
  its missing-files check, 25 of 758 uploaded per world):
  - the-unbound (watchers-beta) — STAMP OK 1d41ded (dpl_8UZYbeGYEV8jfsMFqNVUc3vnj4TN)
  - the-unbound-grays — STAMP OK 1d41ded (dpl_BwWSxQsFnAJLBeNDphMJXAM3TPZh)
  - the-unbound-nephilim — STAMP OK 1d41ded (dpl_2UpPXHWERr2rUgeML8mEtMqKHt3y)
  - the-unbound-anunnaki (ONE n) — STAMP OK 1d41ded (dpl_CosD8um4zJtB7sVhYdGDXLjRSmcY)
  - the-unbound-ashtar — STAMP OK 1d41ded (dpl_Hna6fRT6o6TTcSxNktsWsG1a3Bxu)
- FLEET DONE line: `=== FLEET 1d41ded DONE fail=0 Mon Nov 23 23:52:05 UTC 2026 ===`
  Independent post-pour sweep of all six /api/health hosts returned
  "serverBuild":"1d41ded" on every one (23:52 UTC).
- Logs: ~/workspace/tools/pour-1d41ded-test.log ·
  pour-1d41ded-{prod,grays,nephilim,annunaki,ashtar}.log ·
  per-world build logs in ~/workspace/tools/logs/.
- Incident note: the VM/runtime restarted TWICE mid-pour (~23:15 and
  ~23:24 UTC), SIGTERM-killing the detached fleet script during the
  production leg both times. Stamps proved no fleet world had shipped
  (all still eab54d7); the pour finished leg-by-leg, each leg
  stamp-verified before the next began. Field-logged with a suggested
  change (a self-resuming pour checkpoint file).
