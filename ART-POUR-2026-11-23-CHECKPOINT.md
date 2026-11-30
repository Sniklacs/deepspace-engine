# ART POUR 2026-11-23 — stamped artwork roll-in (solo pour, Hans's explicit order)

Hans's order, Nov 23 2026 ~16:09 EST: after viewing the eight turret drawings
in full — "we're good on all the artwork — pour, man, just pour it."
Scope: ARTWORK ONLY. No gameplay code touched. The wave-line shield commits
(8a607a6, 874f8a1) are ancestors in this tree and ride along unmodified, as
they were already committed to this branch; this crew changed none of their
content. Poured build: THE COMMIT THAT ADDS THIS FILE (git HEAD at pour
time; stamps in the pour-record commit that follows).

## Commits

| Commit | Piece |
|---|---|
| 72868f5 | Reaver + Thunder troop fronts (bodies + portraits) |
| 4d8f56b | Seven turret drawings (paintings + sprites) |
| (this file) | checkpoint |

## Troops — Reaver FRONT v2 + Thunder FRONT v2 (fronts only; no backs drawn, none fabricated)

Pipeline mirrored from the Warden/Bulwark/Longeye roll-ins (flood/border-
connected background removal from the flat studio grey, tight crop to alpha
bbox, old files' heights kept; QA composites on bright sky + white eyeballed:
no eaten figure regions, no grey fringe; one enclosed background pocket
between the Reaver's arm and tail found in QA and removed by a true-pocket
rule — near-exact background colour, mean distance ≤ 6, area ≥ 2000).

| Surface | File | Result |
|---|---|---|
| Reaver field body FRONT | `site/public/art/troops/bodies/draconians/reaver-front.webp` | 492×733 RGBA (old height 733) |
| Thunder field body FRONT | `site/public/art/troops/bodies/draconians/thunder-front.webp` | 518×854 RGBA (old height 854) |
| Thunder portrait | `site/public/art/troops/draconians-thunder.webp` | 1280×1920 RGB, 2:3 crop of the rework front (horns-to-below-knees, the Warden recipe) |
| Reaver portrait | `site/public/art/troops/draconians-reaver.webp` | 1120×2240 RGB from the rework front — FILE CREATED: it never existed (no git history); draconians Reavers silently fell back to the generic portrait. Field-logged with a census-test suggestion |

Body surfaces served by these files (troop-skins.ts seam): GroundView ground
figures + BeachheadView figures, front facing. Backs unchanged (old design —
backs not yet drawn for Reaver/Thunder; same standing state as their fronts
were this morning). Portraits serve TroopsTab + FormationBuilder.
NOT touched, same as the morning patch: battle-board unit sprites
(`/art/battle/units/`) still wear pre-rework designs for ALL kinds — the
standing gap named in the morning checkpoint, unchanged by this pour.

## Turrets — seven of the eight stamped drawings

Mapping (kind names from beachheads.ts TURRETS; the Thresher's drawing
carries its name on the hull: "THE THRESHER — SALVO ROCKET TURRET";
the Three-Miler is the Trebuchet kind under Hans's Nov 22 rename):

| Drawing | Kind | Painting | Sprite |
|---|---|---|---|
| Thresher | rocket-turret | `turrets/rocket-turret.webp` | `turrets/sprites/rocket-turret.webp` 961×768 |
| Flak | flak-turret | `turrets/flak-turret.webp` | `turrets/sprites/flak-turret.webp` 898×768 |
| Thunder | thunder-turret | `turrets/thunder-turret.webp` | `turrets/sprites/thunder-turret.webp` 1256×768 |
| Longeye Post | longeye-post | `turrets/longeye-post.webp` | `turrets/sprites/longeye-post.webp` 1226×768 |
| Chaingun | chaingun | `turrets/chaingun.webp` | `turrets/sprites/chaingun.webp` 914×768 |
| Aegis | aegis-interceptor | `turrets/aegis-interceptor.webp` | `turrets/sprites/aegis-interceptor.webp` 1088×768 |
| Three-Miler | trebuchet | `turrets/trebuchet.webp` | `turrets/sprites/trebuchet.webp` 1196×768 |

Paintings: the max-detail drawings at 1024×683 (old paintings were 1024²;
every consumer renders object-cover in square frames — TurretPackBench,
TurretCard, BeachheadView build/info panels, StorefrontOverlay pack cards).
Sprites: u2net mattes derived from the same drawings (BRIA-RMBG OOM'd on
this box; u2net at 1200px working width), largest-mass component kept,
tight crop at the house sprite height 768. Sprite surfaces: GroundView
emplaced turrets (turret-skins seam), BeachheadView wide view + placement
ghost, BattleScene battle board, beachhead-satellite map. QA: contact
sheet eyeballed — all seven machines complete; the Thunder matte had
dragged a background wreckage pile in behind the muzzle (painted smoke
bridged them) — removed by a measured alpha-line cut and re-verified.

## GAPS (named, not papered over — all three field-logged)

1. **Beam turret drawing has NO game slot.** No beam-turret kind exists in
   Defense Systems (13 kinds grepped; no "Beam Turret" anywhere in src),
   though the casting sheet already calls a voice "the game's beam-turret
   voice". The stamped drawing (coils + glowing lens, "CLASS-III BEAM
   TURRET") stays banked in imagine_media until Hans rules the kind into
   existence or rules the drawing onto an existing kind. NOT wired.
2. **Wreck faces lag the new paintings.** Wreck paintings + wreck sprites
   for the seven kinds still derive from the superseded Oct 27 paintings —
   a turret that dies dies as the old design. Needs one wreck-derivation
   pass per kind from the new paintings.
3. **Battle-board unit sprites** (`/art/battle/units/`) unchanged for all
   troop kinds (pre-existing gap from the morning patch, restated).

## Gates

- Typecheck: `bun run typecheck` → GUARD OK, exactly 78 diagnostics.
- Art suites: turret-art + troop-skins + turret-skins tests → 21 pass / 0 fail.
- Diff is 18 binary art files + this checkpoint. Zero code files.

## Pour

TEST first (proj.py neutralize → build draconians-world → deploy
the-unbound-draconians → restore → GET-verify), /api/health serverBuild
verified == this checkpoint's commit, then the fleet (watchers-beta,
grays-world, nephilim-world, anunnaki-world, ashtar-world), every world
stamp-verified. Stamps recorded in the pour-record commit that follows.

### POUR RECORD — DONE Mon Nov 23 2026 (22:22:49 UTC)

- TEST: STAMP OK eab54d7 (deploy dpl_HcsW2q76DrtUW4s74ZW8DZ4JwF8v; missing-files
  check ran, 44 of 754 uploaded; proj.py restore GET-verified: rootDirectory
  "site", buildCommand restored, outputDirectory ".vercel/output"). Live byte
  sizes of the new Reaver portrait, Thunder front body, Thresher sprite and
  Three-Miler painting on TEST match the tree files exactly.
- Fleet (each: build-vercel.sh with pipefail → vercel-deploy.py with its
  missing-files check, 25 of 754 uploaded per world):
  - the-unbound (watchers-beta) — STAMP OK eab54d7 (dpl_3umgmSJZcB57b5aZFRzb5fPAeVTS)
  - the-unbound-grays — STAMP OK eab54d7 (dpl_3iqjbw8PWaUyrQiN6zKHXFNivopj)
  - the-unbound-nephilim — STAMP OK eab54d7 (dpl_F6cnL5urKd9K5mBzghw8s2BUpW4Z)
  - the-unbound-anunnaki — STAMP OK eab54d7 (dpl_DQTZbPSYFeGidoptzxiMKx4AbxRF)
  - the-unbound-ashtar — STAMP OK eab54d7 (dpl_2n9enJyZxgs7iWmPZfCDo4KQArxt)
- FLEET DONE line: fail=0. Independent post-pour sweep of all six /api/health
  hosts returned "serverBuild":"eab54d7" on every one.
- Logs: ~/workspace/tools/pour-eab54d7-test.log · pour-eab54d7-fleet.log ·
  per-world build logs in ~/workspace/tools/logs/.
- Incident note: a VM/runtime restart hit mid-afternoon (~16:32 EST) during the
  sprite-matte step; committed work and the venv survived on the home disk,
  nothing in the tree was lost.
