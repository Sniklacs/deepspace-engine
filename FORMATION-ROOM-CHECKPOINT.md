# FORMATION ROOM — RE-CARRY CHECKPOINT

Crew: formation-room re-carry · Branch `formation-room` off wave-line @ 782b64c
Worktree: ~/workspace/formation-room-wt · Tip: e71605d (3 commits)
POUR: HELD for the coordinator's release.

## What the room does now that it didn't

The shipped room (482 lines) could only re-arrange groups a doctrine
default or another surface had already placed, re-role them through 4
templates, and save. It could not make a formation, could not bring a
kind onto the field or send one back, had no ship, no rail, no life
read, and its radar zoomed the wrong way. The re-carry (1,400+ lines)
carries the Lab room whole:

- MAKE in the room: name stone + hero stone (free leaders only — a
  hero leading a standby formation is busy, the Formations tab's own
  rule) + type stone + CARVE NEW → the real createFormationFn
  (wired in play.tsx; the new formation is found in the returned
  state exactly as the tab's muster finds it). Empty formations door
  to the loading deck (Formations tab) — loading itself is NOT
  forked; the tab's verbs remain the one loading truth.
- THE RAIL (THE FIVE + Squad Six "BANNER NOT WON"): every kind
  stands with its true state read off the ONE kind source the load
  fix shipped (rosterByType / cohortType / cohortCount): READY n
  (loaded − arranged), ON FIELD, AT HOME n, NONE STANDING — and a
  green life bar per kind (life = 1 − wounded/total over roster
  cohorts + loaded bodies; derivation in the room header).
- THE QUICK FLICK FIELD: the colony's own ground (ROOM_SHARED_ART),
  no visible grid (the 6×4 cell math is under-finger only, ported
  from the shipped room which had ported it from the Lab). Rail tap
  takes a kind in hand; a flick scuttles it out (~175 ms flight,
  dust trail + landing puff, hand free at launch, flights run
  concurrently); a tap on bare ground places at the finger; brush
  drags 1:1 and settles snapped; a fast flick throws the figure to
  its projected landing; flick down (or release past the near edge)
  sends it back to the rail. Removing a group never strands troops —
  placedUnitsFromPlan doctrine-fills unclaimed bodies at deploy.
- RECORDED FORMATIONS at the far rim (up to 4 carvings, ember pits
  breathe): tap another formation's carving and the field stands on
  it; tap the standing formation's carving and the command ship
  calls its filed arrangement back (AS FILED stone does the same
  from the formwork). RECORD carves the draft into the formation
  record through saveFormationPlanFn — the ONE formation truth,
  unchanged.
- THE SIX SHAPES (THE LINE / WEDGE / ANVIL / WALL / HORNS /
  SKIRMISH) as rim-rock carvings at the Lab's points, delivered by
  THE DROP: the dropship leaves its left-edge station, flies the
  legs, figures drop staggered. QF1 codes: copy the field's code,
  BRING IN a code — kinds standing ready on the rail take the field
  at their cells; "--" sends a group back; unplaceable kinds are
  reported, never conjured.
- COMMS PLATE (tap a figure): squad name, count, cell + ground
  words, entry clock, LIFE %, the five real posture stones
  (PLAN_ROLES — saved with the plan on RECORD), LIFT / BACK TO THE
  RAIL / CLOSE, and the speaker — voiceEngine.cue through Azazel-3,
  the game's voice engine (the shipped room's raw speechSynthesis
  bypass is gone). Formation comms is JUST A SPEAKER.
- LONG-HOLD POP-UP (450 ms): big figure, name, kind job line,
  count, LIFE / SUPPLY / POWER / GUARD / SPEED / REACH, standing
  order, and the Bulge pentagon — with the Barracks fix's geometry
  lesson applied locally (labels carry name AND value, outlined
  amber). The panel is clamped inside the field in px (drive-proven:
  margins 82px / 10px at the field's edge).
- DASHBOARD GEOGRAPHY (Lab order — field / dashboard / rail /
  bench, no text strips over the field): Azazel-3 at the controller
  post with the officer line + speaker grille; the radar instrument
  (sweep, tap cycles the Lab's steps 400 m ×1 → 200 ×2 → 100 ×4,
  reading the REAL tower verdict — radarTowerHeld over the state's
  beachheads; dark reads "no tower"); the formwork tile (MAKE /
  RECORD-or-AS-FILED / codes, "KEPT IN THE ROCK · n"); Enki's
  logistics bench (per-squad supply/embark rows, collapsible).
- Figure faces carry NAME + green life bar only. Cell code and
  entry clock live in the comms plate and pop-up, where the Lab
  put them.

## Defects found in my own build and fixed during the drive

1. Figures rendered ~27px left / ~111px above their filed anchors:
   Tailwind v4 translate classes emit the CSS `translate` property,
   which COMPOSES with the inline transform instead of replacing
   it — every figure stood double-shifted, and a tap on the
   warden's body hit the rim carving behind him. Classes dropped;
   anchors measured exact after (offsetTop vs rect probe).
2. Rim carvings (z-20) swallowed field gestures: a figure standing
   at the far line could not be grabbed (its centre sat under a
   carving button). Carvings now stand UNDER the figures (z-8);
   they take taps only where no figure covers them.
3. The long-hold pop-up overflowed the field's right edge (its
   Bulge pentagon clipped off-screen) for figures standing right
   of centre. Panel now px-clamped inside the field.

## Journey — driven at 412×915, screenshots read with my own eyes

Drive: site/flow-check/formation-room-drive.mjs (31/31 legs PASS,
final run). Harness: the REAL room on fabricated state with recorded
server verbs (removed at the tip; recoverable at commit 19ef291).
Frames: site/flow-check/shots-formation-room/ (14 frames).

- enter → room mounts; filed warden stands at its anchor; rail
  reads true (Thunder AT HOME 7 at zero loaded); both rim carvings
  + six shapes stand; warden life 83% off the wounded roster. PASS
- zero kind → thunder tap speaks the true next step (loading deck
  puts them aboard), never a dead tap. PASS
- flick each ready kind (longeye by true flick — mid-flight frame
  caught; bulwark / reaver) → 4 groups stand. PASS
- brush the reaver → moves 69px under the finger, settles. PASS
- comms → plate rises with cell + T+ clock + LIFE 83%; re-role to
  FLANK_RIGHT; speaker fires; plate closes. PASS
- long-hold → pop-up with Bulge pentagon, whole panel inside the
  field. PASS
- THE WEDGE → ship delivers, 4 groups stand at wedge cells. PASS
- RECORD → one savePlan call, 4 groups, into the formation record.
  PASS
- clear → every figure flicked back to the rail (0 groups, rail
  READY counts restored 10/4/6/8). PASS
- CALL BACK → rim carving tap; ship calls the filed arrangement
  back; figures stand at the filed positions (measured). PASS
- radar → dark without a tower; held tower lights 400 m; taps step
  200 ×2 → 100 ×4. PASS (both verdicts driven via harness state)
- MAKE → CARVE NEW fires createFormation (name + free leader
  Mahaway); Third Fang stands selected, empty, with the loading
  deck door on its face; its carving joins the rim (KEPT · 3).
  PASS
- battle seam → the recorded plan, fed through the game's own
  formation-entry.placedUnitsFromPlan (the deploy-loadout seam),
  stages all 28 bodies under the recorded roles (warden ×10
  FLANK_RIGHT as re-roled at the comms plate, longeye REAR,
  bulwark MAIN, reaver FLANK_LEFT). PASS — engine-level proof.
  The full chain above it is the game's existing, already-proven
  wiring: engine.ts copies formation.plan onto the raid at deploy
  (raid.formationPlan), deploy-loadout stages from it.
- LEAVE → door fires to camp. PASS
- page exceptions: none (only the vite dev HMR websocket
  rejection, filtered as infra noise in the drive).

## Surfaces enumerated (Surface Coverage Law)

- Camp door IN: CampStage's Formation door (tab room-formation) —
  unchanged, already live; the room mounts at play.tsx room-formation
  with the new onCreateFormation + onOpenLoadout props.
- The room itself: driven whole (above).
- The battle door: the recorded plan rides via the existing deploy
  seam — proven at the seam (above). NOT glass-driven through a
  full live raid deploy: TEST is down (Neon fault, Hans's console
  step) and this crew's pour is held; the seam proof + the seam's
  own suite (formation-entry.test, green) is where proof stops,
  named plainly.
- Sibling editors of the same record (FormationsTab builder,
  WarRoom BattleScene, Barracks FieldSlate): untouched, still
  reading/writing the same formation.plan — one truth, no fork.
  The game's 4 re-roling templates stay on those Builder surfaces;
  the room carries the Lab's six positional shapes instead
  (named trade, in the room header).

## Lab-vs-shipped accounting (every control Hans graded in the Lab)

Present: rail of five + locked sixth · flick/scuttle with dust ·
brush 1:1, snap on settle · flick-down returns to rail · tap =
comms plate · long-hold = pop-up with Bulge · six shapes as rim
carvings · THE DROP ship delivery · recordings at the far rim,
tap = recall · RECORD + BRING IN on the formwork tile, KEPT IN
THE ROCK count · QF1 codes (extended: codes can now also place
rail-ready kinds, named in the header) · officer at the post,
ONE SPEAKER (no mic — the Lab file's mic was dead CSS; the final
Lab body is speaker-only, honoured) · Enki bench · radar with the
Lab's inward steps · sector tags · parked buggies ×2 · squad
labels name-only + life mark · LEAVE door-plate (formation stands
as left).
Named missing / traded:
- ENKI PAINTS (the paint squirter): NOT built. The plan record
  carries no target mark and game orders are vectors;
  paintTargetFn is the seated ship's verb, a different surface.
  The bench names the gap in one line rather than faking a mark
  nothing downstream reads. (The shipped room named the same gap.)
- The Lab's Tester Deck (COPY MY RESULTS / RESET): Lab-only
  furniture, not game surface — not carried, by design.
- Sixth-squad stand: the rail carries the locked Squad Six
  carving ("BANNER NOT WON"); the five-vector squad book has no
  sixth vector to stand — the line is pre-planned, per the spec.

## Gaps named unprompted

- Far-line crowding: the shell's field is shorter than the Lab's;
  far-row figures' heads clip at the field's top edge and labels
  can cross a carving's name. Field-logged with a suggested change
  (bench default-closed on short screens returns ~90px to the
  field). Not restructured here — the dashboard geography is the
  Lab's order and Hans grades proportions.
- Sector tags run under the rim carvings at both ends.
  Field-logged, cosmetic.
- Clustered figures' labels can overlap mid-field. Field-logged.
- The pop-up's Bulge is the room's own copy (third copy of the
  pentagon: Cave · BattleReportMail · Formation) — the shared
  component remains owed (already field-logged by earlier crews);
  this copy at least inherits the readability fix.
- Full live raid deploy not glass-driven (see battle door above).

## Gates

- Typecheck EXACTLY 78, three ways, at the branch tip: guard
  script OK · `bun run typecheck` OK · direct tsc count 78.
  (Note: a fresh worktree lacks the generated routeTree.gen.ts —
  without it the count reads 84 with 6 phantom router errors.
  Copied from the merge tree for the checks; the file is
  gitignored and not part of this branch.)
- Formation suites: formation-plan + formations + formation-entry
  61 pass / 0 fail.
- Full suite: 6265 pass / 26 fail instances (32 unique names) —
  the failing set is IDENTICAL to pristine wave-line's current
  set (verified by running the delta files on the untouched
  tree): zero new failures from this branch. The old baseline
  file (fails-9c2866a.txt) predates the boarding/forge/timer
  merges; wave-line itself drifted +5/−4 against it.
- Drive: 31/31 (see Journey). Box discipline held: heavy steps
  staggered, no stacking with the Chorus crew's drives.

## Commits

- b807309 — the re-carry (FormationRoom rewrite + play.tsx wiring)
- 19ef291 — drive fixes (double-translate, carving z-order,
  pop-up clamp) + harness + drive script
- e71605d — harness scaffold removed (recoverable at 19ef291)
