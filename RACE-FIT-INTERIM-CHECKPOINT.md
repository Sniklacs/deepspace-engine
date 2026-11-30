# RACE-FIT INTERIM WIRING — CHECKPOINT

Branch `race-fit-interim` off wave-line 2341bd3 · worktree
~/workspace/race-fit-interim-wt · Nov 24 2026.
POUR: HELD for the coordinator's release. wave3-merge-wt never touched.

PATH DEVIATION, named: the task named worktree ~/workspace/race-fit-wt,
but that path is occupied by the stale Nov 22 alliance-halls effort
(branch `race-fit`, d900c4b). It was NOT evicted; this pass works in
~/workspace/race-fit-interim-wt and this checkpoint lives here.

## THE SEAM (one source, no forked lookup)

- `src/game/rooms-art.ts`: `troopPortraitUrl(kind, raceId)` +
  `TROOP_PORTRAITS_GENERIC` carry the TroopsTab/FormationBuilder
  convention as data: `/art/troops/{race}-{kind}.webp`, generic
  `/art/troops/{kind}.webp`. Null for Draconians / no-race (their
  Lab cuts stand — the true skin).
- `src/components/TroopFigure.tsx` (new): the ONE room figure
  component. Draconians → the Lab cut, byte-for-byte. Any other
  race → its own portrait; on error → the generic portrait.
  `draconianSrc` for cuts that aren't the shared set (Cave fronts,
  camp Barracks door); `srcOverride` for the Cave Warden's back.
- `ROOM_RACE_FALLBACK_DIR` extended: barracks→troops,
  radar→warroom, beachhead→cradle, buggy-cockpit→cradle,
  ship-cockpit→cradle (all were null). Each is the race's OWN
  family, named a holding skin on a plate in the room, in the
  Shipyard pattern — never a Draconian painting worn as its own.

## PER-SURFACE BEFORE / AFTER

- CAMP (CampStage): before — ZERO race references: shared
  (Draconian) colony ground, Draconian troop cuts at the
  Proving/Formation doors and the Cave warden at the Barracks
  door, on every world. After — ground resolves through the room
  seam's camp→cradle family (Draconians resolve to the shared
  colony ground, unchanged); the three troop doors wear the
  standing race's portraits via TroopFigure. ground-art.ts
  WORLD_ART NOT touched (draconians-only by design, c225dac).
- BARRACKS: backdrop was null (bare stage on non-Draconian
  worlds) → troops family + holding plate ("the {Race} troops
  banner stands in for the barracks until her own cave painting
  is drawn"). Figures: Cave centre band, Cave GHOST figures
  (prev/next band — a second render the first inspection missed,
  caught by drive run 1 and fixed), and the Quarters field-slate
  figures all resolve per race.
- FORMATION: field figures, comms pop-up figure, the five rail
  figures, and the flight figure resolve per race. (The kind-less
  distance mark on the locked Squad Six stand is not a race's
  figure and stands by design.)
- RADAR: backdrop was null and the room papered over it with the
  shared colony ground across its own watch field → the field
  resolves through the seam (warroom family; Draconians keep the
  colony ground) + holding plate. The non-tower post figure is
  the race's Longeye portrait; tower posts keep turret art
  (race-neutral by design).
- BEACHHEAD: backdrop was null → the resolution served the shared
  colony ground → cradle family + holding plate (plate sits at
  13%: at the shell's 1.5% it collided with the room's own
  front-status lines — drive frames 08 vs 15). Garrison flag,
  column figure, and apron figures resolve per race.
- OPERATIONS: site figures resolve per race. The tear grounds
  (colonyGroundDark, planetOrbit slabs) NOT touched — Hans
  stamped that room; only its figures were another race's.
- COCKPITS (both): backdrop was null (bare stage) → cradle
  family + holding plates. The Lab furniture cuts keep their
  painted seats as interim furniture over the holding skin.
- SHIPYARD: untouched (control — its cradle holding skin was
  built and poured by the Shipyard pass; the drive re-proved it).

## THE MISSING PAIR — nephilim-reaver

nephilim-reaver.webp is the one portrait of 30 not on disk.
Treatment mirrors TroopsTab EXACTLY, from the one seam: the
portrait URL is attempted; the img's onError swaps to the generic
portrait /art/troops/reaver.webp. Never another race's figure,
never the Draconian cut. Proven on glass in Formation (rail +
field), Beachhead (apron), and Operations (sites): no
nephilim-reaver src ever stands; the generic reaver stands in
its place — visibly a different painting from the Nephilim
family, which is the honest interim state until the piece is
drawn (art owed).

## THE CAVE BACK — a decision this crew made, flagged

The Warden's true back cut exists only in the Lab (Draconian)
set. Swapping fronts to portraits while keeping the back swap
would have turned a Nephilim Warden into a Draconian from
behind — worse than the disease. Ruling applied: the back swap
now stands only where the Lab cut set stands (Draconians). On
portrait worlds the Warden's front is carried around like the
other four kinds, and the wall says so in the portrait set's
own words: "no back was drawn for his race's portrait set; his
front is carried around (named on the wall)". The Draconian
wall sentence is verbatim where Draconians stand. Proven on
glass: spun past the back arc, the Nephilim Warden's front
carries around; no Draconian back ever appears.

## COPY

- CampStage Operations tour line: "clawed open the Draconian
  way" now renders race-true — "the {Race} way" for the standing
  race (explicit adjective map + id-derived fallback), same
  sentence shape. On Draconian ground it reads exactly as before.
- CampStage Shipyard door line: "Ships are born and healed
  under that beam" → "Ships are born under that beam" — the word
  the Shipyard pass struck, struck here too.
- Sweep disposition: the twin sentence in
  tutorial/walkthroughs.ts ("clawed open the Draconian way" in
  the Operations room purpose) was LEFT, deliberately: the
  walkthrough places are static authored tutorial data with no
  race in their render path (consumers carry no state.race), and
  there the sentence narrates the room's DESIGN manner — Hans's
  own doctrine phrase for the Operations look — true on every
  world. The camp line is the officer addressing this commander
  in his own camp, so it went race-true. Plumbing race through
  the tutorial system for one sentence is wider surgery than
  this pass; named here for the coordinator's call.
- Acquitted on the sweep: oracles.ts Cinder greeting (Cinder IS
  the Draconians' own Oracle — race-true for her people);
  i18n landing/races text (names all races, marketing); the
  prologue film line "The Draconians — first, and oldest of all"
  (lore narration about all races); LandingCollage all-races
  alt text.

## DELIBERATELY NOT TOUCHED

- OFFICER CUTS at the camp doors and in the rooms (Azazel-3,
  Vesper, Semira, Enki, the standing officer): named
  post-holders, the same people on every world. Whether the
  posts wear race faces is HANS'S OPEN RULING — no honest
  per-race replacement exists on disk. Untouched by design;
  the drive asserts their srcs are unchanged.
- Per-race room paintings, per-race troop CUT sets, Grays/
  Nephilim ship sets, Tender art, troop body sets: the ≈130
  pieces are ART OWED, drawn one race at a time on Hans's call.
  The portraits that stand in the rooms meanwhile are PAINTINGS,
  not cut-outs — they stand as portrait figures in the rooms'
  figure frames. Heaviest at Operations' ~30 sites, where they
  tile over the tear (frame 09; field-logged with the
  suggestion that site cuts lead the art road).
- Operations tear grounds (above). Turret art (one universal
  family, race-neutral by design). The four older race-family
  rooms (Command Center / Forge / Formation / Operations) wear
  their families WITHOUT holding plates — a pre-existing
  inconsistency with the Shipyard pattern, named here, not
  retrofitted (out of scope).
- Formation's Squad Six distance mark (kind-less; above).

## PROOF — drive at 412×915, frames read by the crew's own eyes

Rig: dev harness (committed 5806c78, STRIPPED in 7001a72 —
recoverable there) mounting the real CampStage + 8 rooms on a
fabricated state fielding all five kinds at home; drive script
site/flow-check/race-fit-interim-drive.mjs; frames in
site/flow-check/shots-race-fit/.

- Run 1: 35/56 — failures audited one by one: 4 probe defects
  (officer filenames, tour-walk direction, distance-mark match,
  HMR websocket noise), 1 REAL miss (Cave ghost figures — fixed),
  the rest vite module-load stalls + the harness state's missing
  expeditions slice (OperationsRoom reads it unguarded —
  field-logged; rig state now matches real ensured states).
- Run 2: 54/55 PASS. Every functional check green on Nephilim
  (camp ground + doors + tour lines; barracks plate + cave +
  spin + slate; formation rail incl. the generic-Reaver
  treatment; radar plate + field ground + post; beachhead plate
  + apron + column; operations sites; shipyard control; both
  cockpit plates) and on the Draconian control (shared ground,
  Lab cuts, NO plates anywhere). The one lost check is the
  drive's own final aggregate error-read, eaten by a wedged
  page (CDP Page.navigate timeout in teardown) after every
  substantive check had passed; a follow-up probe confirmed
  the cockpit surface loads with zero app errors (HMR noise
  only). Recorded as a rig loss, not a product verdict.
- Plate-collision fix verified by a targeted re-drive
  (frame 15): beachhead plate readable below the status lines.

## GATES

- Typecheck EXACTLY 78, three ways, on the final tree: guard
  (`bun run typecheck`) OK · direct `tsc -p
  tsconfig.typecheck.json` count = 78 · guard re-run after the
  last code change = 78.
- Targeted suites (beachhead scars, formation ×3, troops-tab,
  barracks-hero, beachhead-figures, troop-skins): 127 pass / 0.
- Full suite: 6274 pass / 26 fail. The 26 = 21 names from the
  baseline file (~/workspace/tools/logs/fails-9c2866a.txt) + the
  5 known extras (small-wires ×2, turret-slice-2 ×2,
  walkthrough ×1) — and those 5 were re-proven on a pristine
  control worktree at the fork point 2341bd3 (same 3 files,
  same 5 fails). ZERO new failures. (10 baseline names passed
  this run — the account/password flake family and friends.)

## COMMITS

- 2434c25 the seam (portrait resolution + fallback dirs)
- 57b264b Formation + Barracks figures
- 382857a Radar/Beachhead/Operations figures + grounds, cockpit
  plates, CampStage race + copy
- 5806c78 drive rig (harness + drive script)
- 70fb4f8 Cave ghost figures (drive-found) + probe fixes
- 78457af beachhead plate position (drive-frame fix)
- 7001a72 harness stripped

## GAPS NAMED UNPROMPTED

1. Camp-door entry into the rooms was not driven end-to-end
   (harness mounts each surface directly — the sibling rooms'
   same standing limit).
2. Only Nephilim was driven as the non-Draconian headline (the
   witnessed world); the seam is race-generic and the other
   races' portraits/skins were verified on disk, but Grays /
   Watchers / Anunnaki / Ashtar were not glass-driven.
3. The walkthrough twin sentence (above) — coordinator's call.
4. Portraits-as-paintings is the interim's visible cost,
   worst at Operations sites (field-logged).
5. Heard speech / voice legs: not in this pass's scope; no
   voice wiring was touched.
