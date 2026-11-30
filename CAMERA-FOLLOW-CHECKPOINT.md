# CAMERA-FOLLOW CHECKPOINT — 2026-11-22

LAW (Hans, Nov 21 2026, "this is a serious one," graphics): on the SHIP, the
BUGGY, and the on-foot AVATAR in third person, when the player turns, THE
CAMERA TURNS WITH THEM — smooth, eased, continuous chase following the
stick/heading; the player always faces where they're going. No snapping,
no stepped angles. This law replaces any need for ship angle-skin
turntables — the camera does that work.

## Setup
- Branch `camera-follow` from wave-line 2ff87f5, worktree
  ~/workspace/camera-follow-wt. node_modules symlinked to portal-wt.
- Bind 127.0.0.166 / CDP 9796. Sole crew on the box.
- NOT IN SCOPE: the top-down battle board camera (Hans defended its
  two-finger movement Nov 19 — untouched). Ship MODEL heading already
  obeys her nose — the subject is the CAMERA.

## §0 SURVEY — surface enumeration (Surface Coverage Law)

### There is ONE camera channel
GroundView's `pose.yaw / pose.pitch` is the only camera heading in the
game. firstPersonCamera / thirdPersonCamera (game/ground/ground-model.ts)
both read the pose directly; the third-person boom stands rigidly behind
pose.yaw. BOTH engines consume the same per-frame `cam`: the Classic
raycaster in GroundView itself, and the GPU ground (gpu-ground.ts
beginFrame takes sinYaw/cosYaw off that same cam). The camera is view
state — a fix in the pose pipeline covers both engines identically.

### Surfaces (all GroundView, all covered by one build)
- HomeGroundPage (home ground) · BeachheadPage · SiteGroundPage ·
  RockGroundPage (Victor rock / wormhole pocket frame) ·
  SubColonySectionPage · ArrivalPage.
- The SHIP seat inside GroundView covers ground flight, the orbit climb
  (orbitSkyBlend), belt approach and the pocket — there is NO separate
  flight-frame camera. CockpitDash is a HUD read of the same steer
  channel, not a camera.
- NOT COVERED, by the brief: the top-down BATTLE BOARD camera
  (separate; Hans defended its two-finger movement Nov 19). Untouched.

### Per seat, today
- FOOT — pose.yaw IS the hero's facing (the figure's front/back is
  chosen by pose.yaw; movement is camera-relative via stepPosture).
  The look hand turns it through ground-look's eased spring
  (τ=30 ms, integral-preserving) or the arrow keys at 1.9 rad/s, and
  the camera is rigidly attached. There is no independent avatar
  heading for a chase to follow — turning is already continuous and
  eased. VERDICT: compliant by construction; PROOF-ONLY, no build.
- BUGGY — heading steps in vehicles.ts (steer × BUGGY_TURN_RATE 1.35
  × bite). pose.yaw is set to the heading ONCE at the seating edge,
  then never follows (Nov 8 free-look ruling). Steering does not move
  the camera at all.
- SHIP — same shape. Heading follows the bank in ship-flight.ts (jet
  stick: stick X = roll; bankTurn = sin(bank) × SHIP_JET_TURN_RATE 1.9;
  VTOL yaw SHIP_TURN_RATE 1.1). pose.yaw behaves exactly as the buggy's.

### The defect the law names (both seated seats)
The only re-centering today is the SNAPBACK (camera-boom.ts, Nov 9):
after 1 s of look-hand quiet it rides the look to the heading over
200 ms. In a sustained turn that is a STAIRCASE — sit 1 s, ride
200 ms, sit 1 s — and through the first second of every turn the
machine turns out from under the camera: buggy and ship are drawn by
their angle to pose.yaw (buggyViewBlend / rel = heading − pose.yaw),
so the player drives looking at his own machine SIDEWAYS. The Nov 21
law forbids exactly this: no stepped angles, the camera turns WITH
the turn, continuously.

### The composition (rulings kept whole)
- FREE LOOK (Nov 8) stands: the hand's offset from the heading is the
  player's; looking sideways never swerves the machine (separate
  channels already).
- SNAPBACK (Nov 9) stands: it owns the OFFSET — after 1 s quiet the
  offset eases home over 200 ms. Untouched machine, untouched numbers.
- FOLLOW (Nov 21) is the missing delivery: the heading's own motion,
  eased into pose.yaw every frame. With delivery running, the offset
  the snapback judges is purely the player's — today a machine turn
  manufactures a fake "offset" the snapback then chases in steps.
- DIALS: lookSens / rotSens / fineAimSens / invertY price the look
  HAND at push time. The follow is heading-driven, touches none of
  them, and adds NO new setting — it is the default behavior.

### The build (one model, not three hacks)
New pure module game/ground/camera-follow.ts, integral-preserving
like ground-look: each frame it banks the heading's wrapped delta
into a residual and delivers an exp-eased share (τ pencil 100 ms,
frame-rate independent) into pose.yaw. Total delivered always equals
total turned — the camera ends exactly on heading + the player's
offset, with the turn's corners smoothed. Wired in GroundView
immediately BEFORE the snapback step (so the snapback judges a clean
offset), gated to seated buggy/ship, standing down (state cleared)
on foot. Pitch is not chased — the law names turning; pitch stays
the player's channel + the snapback, as ruled.

## §1 BUILD — DONE (commits a4ae7eb survey, 636e777 build)
- NEW pure module `site/src/game/ground/camera-follow.ts`:
  stepCameraFollow banks the heading's wrapped delta into a residual
  and delivers (1 − exp(−dt/τ)), τ = FOLLOW_TAU_MS 100 (PENCIL);
  settle epsilon 0.0005 rad hands the rest over whole; stands down +
  clears off the seats; first seated frame adopts the heading
  silently. Pins: camera-follow.test.ts 11/11 (integral-preserving,
  eased-not-snap, no plateaus in a sustained turn, frame-rate
  independent, wrap, reversal, settle, dt=0).
- WIRED in GroundView: state beside the snapback's; the step lands
  immediately BEFORE the snapback block, gated to buggy/ship with a
  live heading; dYaw adds into pose.yaw. Nothing else moved: the
  look drain, the dials, the snapback machine, both renderers.
- TYPECHECK: GUARD OK 78 (zero new diagnostics; pristine tree in
  this worktree also measured 78 once routeTree.gen.ts was copied
  in — see the field-log entry: the file is generated/untracked and
  a fresh worktree lacks it; the 84-diagnostic reading without it
  is a rig artifact, identical before and after this build).

## §2 PROOF (glass 720×1640 device px, dials 0.3)
Drive: site/flow-check/camera-follow-drive.mjs — a rAF recorder
samples the game's own probe (canvas.__ground.seat(): pose.yaw +
machine heading) through hard turns; the judge grades the
heading-error curve in TIME (ms / rad·s⁻¹), never frame counts.

- RUN 1 (dpr 2, 1440×3280 buffer): the rig crawled at 2.5 fps and
  the game's 50 ms step clamp dilated game time ~8×. Even so the
  SHIP leg showed the follow working: maxErr 0.11 rad through a
  banked turn, plateau 0, no snap. Its settle read (0.10) was the
  dilation, not the camera — the settle window held only ~2τ of
  game time. Judge rebuilt in time units; emulation rebuilt to
  the phone's true buffer.
- RUN 2 (dpr 1): BOX RESTART killed the run mid-GPU-pass; /tmp
  (the log) went with it. Surviving: all 7 Classic frames + the
  buggy verdict — BUGGY/CLASSIC PASS (maxErr 0.08, tailErr 0.000,
  plateau 0 ms, turned 0.38 rad @ 2.8 fps). The mid-turn frame
  shows the buggy from BEHIND under the reticle; the mid-bank
  frame shows the ship rolled in her turn, camera riding behind
  (alt 12 m · 251 km/h) — the law's picture, on glass.
- Foot leg re-judged honestly: at ~3 fps glass cannot resolve
  micro-smoothness (every frame is the clamp's own 0.095 rad
  step, on any build) — the leg now proves monotonic accrual at
  the model's rate with no step beyond the frame's budget.
- RUN 3 (Classic, full): foot PASS (accrual) · BUGGY PASS
  (maxErr 0.08 · tail 0.000 · plateau 0) · ship tracked clean
  (maxErr 0.09 · plateau 0 · peakRate 0.19) but its key-lift
  settle read 0.08 — the judge's premise, not the camera: a
  ship's turn ends when the BANK unwinds, not at key-lift.
  GPU boarding failed on the Classic-mangled account state.
- RUN 4 (GPU, fresh seed): foot PASS (24 fps — 4.97 rad,
  monotonic) · BUGGY PASS (turned 0.81 · maxErr 0.08 · settle
  0.010 · plateau 0). Ship leg: the GPU present pipeline FROZE
  mid-leg (frames 05–07 pixel-identical across 18 s while probe
  state advanced — a headless-compositor stall, not the game);
  its record starved to 10 samples.
- RUN 5 (GPU ship only, compositor keep-alive): record judged —
  maxErr 0.07 · plateau 0 · tail 0.06 and closing; the settle
  window never opened inside the record (0.8 fps in flight
  dilates the unwind past it). Landing choreography timed out
  under the same dilation (ship left flying; rig-only).
- RUN 6 (Classic ship only): **tailErr 0.000** — maxErr 0.09 ·
  plateau 0 · peakRate 0.23 · turned 0.46 rad · 27 samples.
  The ship's settle is PROVEN on the default engine.
- RUNS 7–8 (BEFORE — base GroundView, same drive, same turns):
  BUGGY: turned 0.38 rad and the camera NEVER MOVED (peakRate
  0.00) — plateau 3,409 ms, end error 0.43 rad (~25° of sideways
  buggy). SHIP: plateau 6,730 ms, error ballooned to 0.92 rad
  mid-record, then the snapback whipped home at 1.71 rad/s.
  That staircase is what the follow replaces.

### §2 verdicts (seat × engine)

| leg | Classic | GPU |
|---|---|---|
| FOOT | PASS — compliant by construction (pose IS facing; look spring); glass: monotonic accrual, no step past the frame budget | PASS — same, at 24 fps (4.97 rad full turn) |
| BUGGY | **PASS** — maxErr 0.08, settle 0.000–0.02, plateau 0 ms | **PASS** — maxErr 0.08, settle 0.010, plateau 0 ms |
| SHIP | **PASS** — maxErr 0.09, tail 0.000, plateau 0 ms | **PASS with a named caveat** — maxErr 0.07, plateau 0, tail 0.06 closing; the formal settle window never opened in-record (rig runs GPU flight at 0.8 fps; the identical code path settles to 0.000–0.010 in the other three seated records) |

BEFORE (both seated seats, Classic): the staircase, measured —
plateaus 3.4 s / 6.7 s, a camera that never moved at all in the
buggy turn, a 1.71 rad/s snapback whip in the ship turn.

Frames for the owner's eyes (site/flow-check/shots-camera-follow/):
after-02-buggy-midturn-classic (buggy from behind, mid-turn) ·
after-06-ship-midbank-classic (ship rolled in her bank, camera
riding behind, alt 12 m · 251 km/h) · before-02-buggy-midturn-
classic (camera left behind at the boarding view) ·
rows-buggy-/rows-ship-<engine>.json carry the raw records.

RIG NOTES (for the next crew): this box's SwiftShader ground runs
2.7–4.8 fps (Classic) and 0.8–24 fps (GPU, flight is the worst);
the game's 50 ms step clamp dilates game time up to ~25×, so all
judging is in ms and rad/s, never frames; a headless GPU surface
can freeze while state advances — keep-alive captures every 12 s
during long legs; /tmp dies with every box restart — drive logs
live in the worktree.

## §3 GATES — BOTH GREEN (re-verified on the final tip 9f7b97a)

- Typecheck: TYPECHECK-GUARD: OK — 78 diagnostics, zero new.
  (A fresh worktree reads 84 until src/routeTree.gen.ts — a
  GENERATED, UNTRACKED file — is copied in; field-logged
  2026-11-22 with the suggested fix.)
- Suite: bun test — 5,851 pass / 21 fail / 3 skip; name-diff vs
  fails-9c2866a.txt = ZERO new fail names (all 21 are baseline;
  10 baseline names passed here — environment-dependent server
  tests). Follow module tests: 11/11.
- One process accident, owned: the BEFORE phase's checkout of
  the base GroundView rode into commit e009ded's index; caught
  by a restore-time grep, repaired in 9f7b97a (the staged diff
  was exactly the 38-line wiring block), gates re-run on the
  repaired tip. The build itself never changed.

## §4 WHAT THE COORDINATOR GETS

Branch `camera-follow`, tip 9f7b97a. The build is ONE module
(game/ground/camera-follow.ts, τ = 100 ms PENCIL — the one knob
if the owner wants the chase tighter or lazier) + 38 lines of
GroundView wiring ahead of the snapback. No merge, no pour —
both are the coordinator's, per the brief. The owner's walk on
his phone closes the grade, as always; the GPU-ship settle
caveat in §2 is the one line to carry into that walk.
