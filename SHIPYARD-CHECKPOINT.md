# SHIPYARD — UN-BLACK CHECKPOINT

Branch `shipyard-fix` · worktree ~/workspace/shipyard-wt
Build commits: f5fc656 (the fix) · 4697a97 (drive harness + glass drive)
Wrap-up verified Nov 24 2026 by the wrap-up crew (the build crew's
final report never landed; everything below was re-verified from
disk — diffs read, all 7 drive frames read with the verifier's own
eyes, gates re-run in this worktree).
POUR: HELD for the coordinator's release.

## THE BLACK — ROOT CAUSE, WITH FILE EVIDENCE

Hans's Nov 23 walk, standing on Nephilim: "completely broken —
black, blacked out, nothing to be seen."

- `site/src/game/rooms-art.ts`, ROOM_RACE_FALLBACK_DIR, held
  `"shipyard": null` — the room's skin seam carried NO fallback
  family for the shipyard.
- So `roomSkinResolution("shipyard", race)` resolved a NULL
  backdrop on every non-Draconian world, and OperationsRoomShell
  painted nothing: the room stood on the shell's bare #070910
  while its furniture (build board, dials, hull wheel) is drawn
  to ride on the Lab painting. On Grays/Nephilim the hulls are
  dark too — shipArtUrl returns null for those races' sets.
- The Draconian Lab painting was never broken: it stands on disk
  at `site/public/art/rooms/shipyard/shipyard-skin.webp`,
  818,534 bytes (verified at wrap-up).
- Same defect family the race-fit audit named Nov 23 (five rooms
  with no backdrop on non-Draconian worlds). The cockpits carry
  the identical null entry — field-logged by the build crew,
  NOT fixed here (not this pass's scope).

## THE FIX (f5fc656)

- rooms-art.ts: `"shipyard": "cradle"` — the seam now resolves
  the race's OWN cradle family as the shipyard's holding skin.
  Never the Draconian painting worn as another race's own.
- ShipyardRoom.tsx names it in the open: wherever the holding
  skin stands in, a plate at the top of the room reads "Holding
  skin — the {Race} cradle stands in for the yard until her own
  shipyard painting is drawn." (data-testid shipyard-holding-skin,
  rendered only when the skin source is race-family.)
- OHYA stands at his post (staffing board, Nov 23): his cut at
  the gantry's foot, bottom-right. Tap him — his line is read off
  the real cradle (the build on the frame, or the wheel's hull
  when the cradle is empty), carved on the glass, and spoken
  through the game's voice engine (voiceEngine.cue, speaker
  "ohya") — never raw speechSynthesis.
- The room's sub no longer promises a verb the game doesn't
  have: "Ships are born under the gantry" (was "born and
  healed" — there is NO ship repair verb anywhere in the game;
  see GAPS).

## WHAT THE ROOM DOES NOW

Stands lit on all six worlds. The hull wheel turns through the
real catalogue on the game's real verbs: orderShip (BUILD lever),
contributeShip (join a build's crew), applyVehicleFit (the
loadout bench's locker pieces). The hull on the cradle is
touch-spun — drag her and she carries around past edge-on, the
standing inspection gesture, no FRONT/BACK button. The yard
plate reads the real cradle/queue state. Side doors stand:
Forge (left arch), Command Center (right arch), and the shell's
leave door back to Camp.

## SURFACES — ENUMERATED, WITH THE DRIVE VERDICT PER SURFACE

The drive (site/flow-check/shipyard-drive.mjs, 412×915) mounts
the REAL ShipyardRoom through a dev harness with fabricated
state; server verbs are recorded and their answers applied by
hand the way the server would. Verdicts say exactly that much.

1. THE ROOM, Nephilim face — DRIVEN, PASS. Mounts lit on the
   labelled Nephilim cradle holding skin (skin source
   race-family, backdrop /art/cradle/nephilim-skin.webp — not
   black). Plate reads the build on the cradle. Frame:
   shots-shipyard/01-nephilim-entry.png.
2. OHYA — DRIVEN, PASS. He stands at his post; tap carves his
   line on the glass (moved clear of the queue column in
   4697a97) and the harness records the cue reaching the voice
   engine as speaker "ohya". Heard speech is NOT proven — the
   rig's headless Chrome carries zero speech voices, so the
   engine lawfully speaks nothing there (field-logged).
   Frame: 02-ohya-line.png.
3. THE HULL WHEEL + OWED PLATES — DRIVEN, PASS. Tender and
   Nephilim Frigate stand on the cradle by their honest owed
   plate ("her portrait is still owed at the yard (no art
   stands in for her)") — no stand-in art. The selected line
   follows the wheel. Frame: 03-nephilim-frigate-owed.png.
4. CREW + BENCH — DRIVEN, PASS (verb level). JOIN CREW fires
   contributeShip through the room's action plumbing and the
   book reads you on her crew; tapping the locker gun fires
   the real vehicleFit change (fit-gear-gun).
5. BUILD — DRIVEN, PASS (verb level). Book cleared → cradle
   reads empty → BUILD lever fires orderShip → the ordered
   Scout stands in the book at 0%. Frame: 04-scout-building.png.
6. THE ROOM, Grays face — DRIVEN, PASS. Lit on the Grays cradle
   skin, labelled, Grays hull names throughout.
   Frame: 05-grays-entry.png.
7. THE ROOM, Draconian face — DRIVEN, PASS. The true Lab
   painting stands (skin source lab-painting, NO holding
   plate); the Frigate's real frigate-v3 art stands on the
   cradle. Frames: 06-draconian-frigate.png.
8. TOUCH-SPIN — DRIVEN, PASS. Dragging the hull flips her
   transform past edge-on (scaleX(-…)); frame 07 shows the
   Ashen Claw mirrored against frame 06 — bow carried from
   left to right. Frame: 07-draconian-frigate-turned.png.
9. DOORS — DRIVEN, PASS (verb level). Forge arch records
   navigate room-forge; the leave door records the Camp exit.
   No page exceptions across the whole journey.
   TOTAL: 25/25 checks — the commit's claim HOLDS on the glass.
10. THE CAMP DOOR (CampStage → tab room-shipyard → play.tsx
    mount) — NOT DRIVEN. Code-verified only: the door stands
    in CampStage.tsx (tab "room-shipyard"), play.tsx:2153
    mounts this room for it. The drive entered through the
    harness, not through the camp. Named, not faked.
11. THE BOARDING SEAM the yard feeds (a finished build joins
    the fleet; GET IN seats the commander — boarding pour
    6d7ec26) — NOT DRIVEN end-to-end. In the drive, orderShip
    was a recorded verb and its answer applied by hand; the
    live server round-trip from yard book to boardable ship
    was not exercised. Exactly where proof stops.

## GATES — RECORDED EXACTLY (this worktree, at wrap-up)

- routeTree.gen.ts stands in src/ (present — no phantom +6).
- Guard: `bun run typecheck` → TYPECHECK-GUARD: OK ·
  78 diagnostics · undefined identifiers 0 · the baselined
  debt profile unchanged.
- Direct tsc: `tsc --noEmit -p tsconfig.typecheck.json` →
  78 error lines. EXACTLY 78, both ways (the package's
  typecheck script IS the guard; the three readings are the
  guard, its OK line, and raw tsc — all 78).
- Targeted suites (shipyard, ships-program, ship
  loadout/jump/mass/positions/tool-seam, chorus-ships,
  site-dropship, CradleScene, AllianceHallScene):
  123 pass / 0 fail.
- Full suite: 6265 pass / 26 fail / 3 skip (6294 tests,
  440 files). Failing set: 32 unique names — a SUBSET of the
  base tree's roll the same morning (formation-room-wt control
  run: 34 unique; the 2 extra are password-reset legs that
  also fail/pass roll-to-roll in isolation — 16 pass / 1 fail
  on BOTH trees when the file runs alone). No failing name
  exists on this tree that the base doesn't produce.
  ZERO NEW failures attributable to this branch.

## GAPS — NAMED, NOT FAKED

- FULL PER-RACE SHIP SETS ARE ART OWED. Grays and Nephilim
  hull sets DO NOT EXIST (shipArtUrl null); their hulls read
  by the honest owed plate. Tender art is owed for every race.
  The per-race shipyard PAINTINGS are likewise owed — the
  cradle holding skin is labelled, interim, and NOT a finish.
- NO SHIP REPAIR VERB exists in the game (no repairShipFn;
  JumpShip carries no damage field). The room's sub no longer
  promises healing — but the CAMP door's tour line still does
  (CampStage.tsx:57, "born and healed under that beam") —
  field-logged at wrap-up; one word to strike when CampStage
  is next touched.
- NO CANCEL/REFUND verb for a queued ship build exists; the
  Lab's build switch implied one. No lever is faked.
- The Lab's live three.js assembling-hull cradle (procedural
  hulls, welding animation) is NOT re-implemented; the window
  carries the hull herself, touch-spun.
- Ohya has no direction of his own in the voice cast table
  (voice-direction.ts) — the engine lends him the narrator's
  direction until the casting pass gives him his own.
  Field-logged.
- Holding-skin composition: the room's furniture was composed
  for the Lab painting; on the cradle vista the cradle caption
  crowds the vertical Forge door label at the left edge.
  Cosmetic, field-logged; the fix belongs to the per-race
  painting pass, not a holding-skin nudge build.
- BOTH COCKPITS carry the identical null-backdrop defect on
  non-Draconian worlds (their verbs were fixed by the boarding
  pour; their walls are still missing). Field-logged by the
  build crew; closes with the cockpit/race-fit item, same
  pattern as this fix.

## MUST STRIP BEFORE ANY POUR

The dev drive harness still stands on this branch:
`site/public/shipyard-harness.html` + `site/src/harness/
shipyard-harness.tsx` (committed in 4697a97 as the drive rig).
The formation crew stripped its scaffold before its pour; this
one must be stripped the same way — the drive script
(site/flow-check/shipyard-drive.mjs) and its frames stay as
the record. Do not pour the harness page.

## FIELD LOG — ACCOUNTING

Filed by the build crew (2026-11-24 ~03:50 EST): the cockpit
null-backdrop family · holding-skin furniture crowding · the
rig's zero-voices voice-leg limit · Ohya's missing voice
direction · the "healed" copy-vs-verb gap.
Filed at wrap-up: the black-room root cause itself (the entry
the build crew never filed) · the camp tour line still
promising "healed".
