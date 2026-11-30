# ENGINE CREW — checkpoint (Stage 2: the home-ground swap — IN PROGRESS)

## STAGE 2 — THE WORD (Hans, Nov 20 2026)

Stage 1 graded by Hans's own eyes: "Yeah definitely looks cleaner."
Stage 2 authorized on that word, with three rulings on top:

1. **THE SWITCH IS A HEADLINE PLAYER FEATURE**: players who hit
   graphics trouble FIND it in Settings (among the graphics
   controls, no hunting) and pick the engine that runs best on
   their phone. Player-plain wording: **New engine / Classic
   engine**, one short line under it (if the picture stutters or
   looks wrong, try the other one). Remembered per device.
2. **THE NEW ENGINE IS THE DEFAULT** (correction, ~08:53 EST —
   supersedes the earlier default-OFF note): players never flip a
   switch to GET the better graphics; the better graphics are
   simply the game. Default = New on every device that has never
   chosen. Classic stays selectable as the player's own override.
   The AUTOMATIC FALLBACK matters more, not less: WebGL absent or
   GPU init/scene failure → Classic by itself, first frame, never
   a broken or black ground. Hans's post-pour grade needs no
   flipping: he opens his ground and the new engine is simply ON.
3. **RESOLUTION CAP FOR THE NEW ENGINE: 1.4M pixels** (~08:54 EST):
   the GPU canvas's working cap (resolution scaling clamps to it).
   The 0.30M budget was the software renderer's tourniquet — it
   still governs Classic surfaces, untouched. Half-res behaviour
   keeps working beneath the cap for weak devices. MEASUREMENT
   ORDER: also run the full-scene frame-cost pass at **5M pixels**
   and report what performance does there (a measurement, not a
   setting — whether 5M ever becomes one is Hans's later word).

## STAGE 2 — ARCHITECTURE (read out of GroundView.tsx, 12,846 lines)

The frame (one rAF loop in the view's big effect) computes ALL
state on CPU (logic, fight, vehicles, camera) — untouched. Only
the PAINT changes, and only on the HOME ground (the `homeBanner`
prop is passed by HomeGroundPage alone — that is the gate; battle/
beachhead/site/arrival grounds keep the classic renderer, Stage 3).

Paint stack in GPU mode (bottom → top), all at the SAME buffer
resolution (device px clamped to the 1.4M cap):
1. **Pixi/WebGL canvas** — sky, floor, walls, figures, shadows:
   one custom projection shader implementing projectPt exactly
   (dp/lat/hAbs math + a real depth buffer), so occlusion is
   per-pixel true instead of per-column span tests.
   - Sky: fullscreen fragment quad sampling the same sky/space
     band bakes (azimuth/elevation math copied from the column
     fill; spaceMix blend). NO ridge silhouette — the shipped
     frame has none (Stage 1 finding, field-logged); match it.
   - Floor: world-space LOD mesh (camera-space near wedge +
     static far disc), displaced from a height texture baked off
     `groundHeightAt` (the sampler's own source truth, 2.5 m
     cells, window follows the camera). Fragment shader = the
     column fill's floor math verbatim in GLSL: floorMap weights
     × the three material tiles at world scale, scorch ember
     breathe (time uniform), near detail tile, path lerp, debris
     speckle (latticeHash port), hillshade + 2 m contour + altitude
     lift from the height texture, distance shade, fog, spaceMix
     darkening. THIS closes Stage 1's plain-floor gap.
   - Walls: every non-turret scene box as textured side quads
     (+ a top quad so high flight shows a roof, not a hole — the
     raycaster shows a curtain; named divergence, Stage 3 may
     refine) with the wall pass's own shading (face shade 0.78/1,
     ground-line AO, fog) and the door inset as its own quad
     (command door 3.2 m × 3.3 m cap, bunker door 2.7 × 2.9,
     −z face only, same doorTexFor mapping).
   - Figures: drawFigure is the single seam — in GPU mode it
     computes its projections/hiddenFrac exactly as today, then
     records a billboard job (same skin canvas, world-meter width
     = heightM × aspect, bottom cropped by hiddenFrac via UV)
     instead of stripe-drawing. Its return value (plates/markers
     read it) is unchanged. Turret figures, the ship (attitude
     roll/squash as screen-quad corners), the flagpole + waving
     flags, and the buggy/ship trim dress are captured as GPU
     jobs/screen quads at the same seams.
2. **The classic buffer canvas, transparent, as an overlay** —
   every post-raycast canvas section that is NOT a figure (tracers,
   bursts, flashes, fields, optics, beams, ripples, shells,
   weather, nameplates, waypoint/door markers) draws BYTE-
   IDENTICAL code into bufCtx; in GPU mode bufCanvas sits in the
   DOM above the Pixi canvas instead of offscreen, cleared per
   frame where putImageData stood. Their per-column gate reads
   (`depth[col] < dp − 0.4`) keep working because…
3. **…the wall-ray scaffolding still runs on CPU** in GPU mode
   (slab test per column → depth[] + wallSpanTop/Bot). Only the
   per-row pixel fills + putImageData + figure stripe draws are
   skipped. depth[] also feeds groundPointAt (pointer picking)
   and the optics' one-frame-lag read — both stay truthful.
   Ordering nuance, named: overlay effects now paint over ALL
   figures (the classic pass interleaves some effects between
   figure flushes); the effects are additive combat light.
4. **The display canvas** — no blit in GPU mode (it would double-
   paint the overlay); cleared per frame, and the first-person
   weapon draws on it exactly as today, topmost of the canvases.
   Squad markers (z-20) and HUD stay above everything, untouched.

**Buffer sizing in GPU mode**: W/H = CSS × dpr (dpr ≤ 2.625, the
device-truth ceiling), scaled down so W×H ≤ 1,400,000 px (the
cap), 2560 per-dimension bound kept. Classic mode sizing is
byte-identical to today (renderScale + the 300k budget).

**Fallback (the law, strengthened by the default ruling)**: the
device record's `groundEngine` resolves "new" unless the player
chose "classic". GroundView (home ground only) starts the classic
path immediately and brings the GPU scene up async; while init is
pending the classic renderer paints (never black). Any failure —
no WebGL2, Pixi init throw, GPU render throw — latches the view
to Classic for the session and the overlay canvases come back
off the stack. The settings switch flips live via the device
record's own emit (subscribeDevice).

**Settings switch** (device.ts `groundEngine: "new" | "classic"`,
default "new"; SettingsSheet, inside the Graphics section under
the ladder): SegmentedControl [New engine | Classic engine],
data-testid settings-engine, sub-line: "The New engine draws the
ground with your phone's graphics chip — sharper skins, smoother
play. If the picture stutters or looks wrong on your phone, try
Classic. The game remembers your pick on this device."

## STAGE 2 — STATUS

- [x] Recon: full scene contract (Stage 1) + frame seams, device
      record, settings sheet, probe seam, box/texture bakes.
- [x] Commit 1 (1c273dd): device field `groundEngine` (default
  "new") + setter + Settings → Graphics switch (testid
  settings-engine, "New engine / Classic engine" + the plain sub-
  line). Typecheck GUARD OK.
- [x] Commit 2 (2eecee7): gpu-ground.ts — sky shader quad, floor
  mesh + GLSL floor (the column math ported verbatim; height
  window 193×193 @ 2.5 m from groundHeightAt, RG16 height + baked
  hillshade byte, manual bilinear over decoded values), wall
  prisms (base = terrain at box center, the raycaster's rule) +
  door quads, texture-keyed figure/quad pools (zIndex = −dp),
  WebGL2 probe → null on any failure. Zero new type diags.
- [x] Commit 3 (2c7a1fa): GroundView integration — home gate
  (showcaseRef.home), async init with Classic painting until
  ready, session latch on ANY failure (init null / beginFrame /
  endFrame throw), live flips via subscribeDevice, wall-ray
  scaffold (slab test only) keeping depth[]/wallSpan truthful,
  bufCanvas as transparent DOM overlay (post-figure paints run
  byte-identical classic code), GPU capture branches in
  drawFigure / drawTurretFigure / drawFlagpole / drawWavingFlag /
  drawWhipFlag / dressBuggy / ship (shadow + paintShipGpu with
  attitude corners) / hero; sizing: GPU mode = device px clamped
  to the 1.4M cap (probe-overridable for the ladder), Classic
  sizing untouched; probe gains gpu() + setGpuCapPx(). Zero new
  type diags (78 = baseline).
- [x] Commit 4: the drives (below) + gates. HEAD for the proof
      build: 4e1b2e4 (17d63bb = the GPU axis-bound fix, 4096;
      5a6f8f0 / 71d8c2b / 4e1b2e4 = drive-only commits).

## STAGE 2 — RESULTS (Nov 20 2026, all driven on the real game)

**The swap stands.** On a fresh device record the home ground
comes up on the NEW engine by itself (probe state "on",
depthBits 24), buffer 832×1681 = exactly the 1.40M cap at 390,
797×1754 = 1.40M at 720. Zero JS exceptions in every completed
drive (D5/F4/G1 ledgers).

**Coverage — verified present on the GPU ground, by class:**
sky (band + space blend) · floor (full GLSL port: floorMap
materials, scorch ember breathe, near detail, path, debris,
hillshade + contour + altitude lift, fog — the Stage-1 plain
floor is CLOSED; the pairs show vein-for-vein parity with
Classic, and the one vertical floor seam in both frames is the
game's own floorMap edge, present identically in Classic) ·
walls (46 boxes on the seed ground: command center, bunkers,
rocks — textured prisms + door quads) · hero (front/back skins,
fallen squash, shadow) · troops/squads (figures + plates) ·
buggy (parked, dress/trim/lamps/whip flag, DRIVEN 3.8–4.1 m
under power) · command ship (parked with trim/lamps, attitude
draw; FLOWN — throttle spooled by R, mode "flying", 55 km/h at
91% throttle in the shot, 3.4 m travelled) · contact shadows ·
ground effects (the post-figure bufCtx family — bursts, fields,
optics, tracers, weather, plates — runs byte-identical classic
code on the transparent overlay) · HUD/markers/radar (DOM,
untouched).
**NOT COVERED / not driven, named:** turret FIGURES — the code
path is integrated (drawTurretFigure GPU branch) but the seed
home ground plants no turrets (census: 0 turret boxes), so no
drive exercised a planted turret's figure; flagpole/flag — the
seed colony flies no banner (branch integrated, not driven);
battle/beachhead/site/arrival grounds — Stage 3 by the brief.
**Named divergences (from the architecture section):** wall
roofs vs the raycaster's curtain (visible only from high
flight) · overlay effects paint over all figures (additive
combat light) · no ridge silhouette (deliberate — matches the
shipped frame; field-logged in Stage 1) · floor tile sampling
always LINEAR (Classic goes NEAREST past 24 m — invisible) ·
scorch vein mask via smoothstep (Classic tests the texel) ·
GPU shadows depth-tested (more correct than Classic's
paint-over).

**Journeys (GPU path):** enter + census complete · walk 3.3–
4.0 m · buggy seat/drive/dismount · ship seat/fly/land/step-out
· low dials 0.3/0.3: GPU on, walked 1.3 m. Movement arbitration:
the harness (SwiftShader) delivers ~1.2–1.6 fps at 1.4M and the
game's dt-clamped motion runs in slow motion — Classic walked
1.3 m vs GPU 1.4 m under identical input in the same harness,
so the pace is the harness, not the engine; driven legs ran at
a 300k raster (same engine path) with hold-until-moved polling.
Classic spot-drive (seat-first order): seated from 6.4 m,
dismounted, walked 2.3 m — Classic plays exactly as before;
the classic column loop is byte-untouched (`if (!gpuOn)`).

**The switch (headline feature) — PROVEN through the real UI:**
Settings → GRAPHICS, directly under the quality ladder:
"Ground engine" · [New engine | Classic engine] · "The New
engine draws the ground with your phone's graphics chip —
sharper skins, smoother play. If the picture stutters or looks
wrong on your phone, try Classic. The game remembers your pick
on this device." (photographed: shots-engine-stage2/
settings-engine-row.png). Flips land LIVE under the open sheet
both ways (Classic → gpu off; New → gpu on, no reload, no
re-entry), and BOTH picks survive a full reload (drives E + F).
The player's road on the ground: rail 🎛 Controls gateway →
⚙ Settings tab → sheet over the ground.
**FINDING (field-logged 2026-11-20 ~11:10):** the ribbon's
labeled Settings door is FULLY COVERED by the SceneHeader
sub-caption on the home ground at 390×844 — 15/15 probe points
hit the caption, none the button (pre-existing, not Stage 2's
code). The switch is reachable via the rail, but the visible
door is dead on this surface; suggested fix logged (caption →
pointer-events-none and/or raise the door's layer).

**Fallback — PROVEN:** with WebGL2 refused at the browser
level, the ground latches to Classic by itself, first frame,
and plays (walked 2.0 m, classic buffer 385×779). Session latch
also covers init-null and render-throw paths by construction.

**Frame-cost ladder (full standing scene; submission ms is the
transferable figure — the harness rasterizes WebGL on CPU via
SwiftShader, so delivered fps here is pixel-bound and says
nothing about a phone GPU):**
- 1.4M (the shipped cap): submit 0.4 ms (390) · 0.9–1.1 ms
  (720). Delivered in-harness 617–817 ms (1.2–1.6 fps).
- 3.8M (run-1 rung, axis-clamped): submit 1.0 ms.
- 5.0M (Hans's probe point): the buffer STANDS at the rung
  (1483×3378 ≈ 5.01M, cap-bound to 5.00M — needs the GPU axis
  bound at 4096, commit 17d63bb); submission NOT measurable in
  this harness (multi-second SwiftShader frames starve the
  probe reads).
- native/full 4.72M (dpr 2): NOT REACHED in harness (the
  emulation change wedged the SwiftShader page, twice).
Reading for Hans: submission is flat ~1 ms from 0.3M-class
scenes to 3.8M — the CPU-side cost of the new engine does not
grow with pixels; what grows is raster fill, which is the
phone GPU's hardware job. Classic's full frame at 0.30M cost
~300 ms of CPU by comparison (Stage 1).

**Pairs:** engine-shots/pair2-390.png + pair2-720.png (CLASSIC
| NEW, same spawn framing (0, 122.6), same camera): the scene
matches element-for-element; vehicles read crisper on GPU;
floor detail at parity. Hans's phone in motion is the closing
grade, as Stage 1's was.

**Gates:** `bun run typecheck` → TYPECHECK-GUARD: OK (78
diagnostics = baseline, 0 undefined identifiers). Suite:
5,699 tests, 5,672 pass / 27 fail — name-diff vs
fails-9c2866a.txt: ZERO NEW (all 27 are baseline names; 4
baseline names did not recur).

**Drive-defect ledger (probe audits, for the next crew):**
CDP touch never steered the stick (keyboard is the game's own
contract; the ship flies on R/F throttle + stick pitch/roll —
W alone can never fly her) · two wait predicates read a `.px`
field the buffer probe never carried · the S3.1 seat failure
was walk-first ordering (the hero walks out of the 9 m mount
gate; seat-first passes) · re-entry rounds after navigation
are slow at harness frame rates (minutes, they land) · the
device store's cached snapshot ignores direct localStorage
writes (by design; cross-tab staleness field-logged).

---

# ENGINE CREW — checkpoint (Stage 1: the GPU proof slice)

Branch `engine-gpu` off wave-line 1ca81ed · worktree ~/workspace/engine-wt
Bind 127.0.0.148 · CDP 9778 · DOES NOT POUR.

## THE RULING (Hans, Nov 19 2026)

The buggy + command-ship skins "have gotten really bad again — they're
just nasty"; the engine question is answered: "look into the engines —
rendering engines — we have to drop something else in there that just
does a better fucking job." Prior verdict (Nov 13–14 drag hunt): the
ART is not the convict — KEEP the art. The convict is the ground
renderer: a CPU per-pixel software pass, architectural cause of both
the mangled skins and the phone crashes. The 0.30M pixel budget was a
tourniquet, not a cure.

## STEP 1 — THE SCENE CONTRACT (what the current renderer draws)

Read from `site/src/components/GroundView.tsx` (12,846 lines) and the
game modules it imports. This is the contract the GPU slice must match.

**The renderer.** A software raycaster on a 2D canvas. Each rAF it
fills a CPU pixel buffer (`Uint32Array` over `ImageData`) per pixel —
sky, floor, walls — capped by `RENDER_PIXEL_BUDGET = 300_000` px
(`src/game/graphics-quality.ts`: `renderScale = min(2.625, dpr,
sqrt(budget / cssArea))`), then `putImageData` + figure draws into the
same buffer canvas, then one blit to the display canvas (itself
budget-scaled, so the browser upscales again to device pixels).

- At 390×844 CSS: budgetScale ≈ 0.955 → buffer ≈ 372×806.
- At 720×1640 CSS: budgetScale ≈ 0.504 → buffer ≈ 363×827 — HALF CSS
  width, then upscaled ~2× to CSS and again to device pixels.
- Every painted master (buggy/ship art, painted at high resolution)
  is `drawImage`d INTO that budget buffer and triple-resampled. That
  resampling chain — not the art — is the "nasty."

**Projection.** `proj = (W/2) / tan(FOV/2)`; FOV from
`viewFov(VIEW_SCALE_DEFAULT)` (`src/game/ground/view-projection.ts`):
BASE_FOV 1.25 rad, view scale 0.5 (Hans's POV pull-back) → FOV ≈
1.926 rad ≈ 110.4°. `projectPt(wx, wz, h)`: yaw-relative depth `dp`,
lateral `lat`, `x = cx + lat*proj/dp`, `y = horizon − (hAbs −
cam.height)*proj/dp`, with `hAbs = h + terrain.at(wx, wz)`.

**Cameras.** FIRST = hero's eyes. THIRD = boom camera
(`thirdPersonCamera(pose, boxes, shipBoom, boomZoom)`, fresh sessions
open on the boom) — the hero stands visible in frame. The slice uses
THIRD, the standing-at-his-vehicles view Hans grades.

**Frame order (layers).**
1. Sky: baked panorama band (`bakeSkyBand`, ground-art.ts) sampled
   per column — a FIXED dusk grade: violet-black zenith → rust →
   ember horizon, shore-glow sector, cloud decks. A space band
   cross-fades in only with altitude (orbit) — not in a standing
   ground frame. **The ground scene has ONE standing grade; there is
   no day/night cycle on the ground itself.** (Stage 1 therefore has
   one grade to match, not two.)
2. Ridge ring: silhouette at eye level (`bakeRidgeLine`), body
   rgb(23,18,14), ember rim rgb(107,74,48).
3. Floor cast: per-pixel from `bakeFloorMap(FIELD_W, FIELD_D, boxes)`
   material weights (basalt/scorch/path/debris), three painterly
   material tiles at world-meter scale, bilinear near / nearest far,
   ember veins on a wind phase.
4. Wall pass: scene boxes (bunkers, turrets, rocks, the command
   center) raycast as textured solids → per-column `depth[]` +
   `wallSpanTop/Bot`.
5. Figure jobs, sorted far→near, drawn into the buffer with
   per-column wall-span occlusion slicing + terrain hidden-fraction
   cropping. Contact shadows: ellipse rgba(0,0,0,0.42).
6. Effects: tracers, muzzle flashes, puffs, scorch decals.
7. DOM above the canvas: HUD, plates/markers layer, radar
   (GroundRadarDisc — its own component), windows.

**The figures in the slice.**
- HERO: `figureSkinCanvas()` — procedural canvas 256×384 (Ashen Host:
  basalt plate, ember trim, horned helm, emerald race-light),
  texturized (`texturizeFigure`, seed 501, grime 0.75, fleck ember).
  Drawn height FIGURE_HEIGHT = 1.92 m; width = figH × aspect (2/3).
- DOOM BUGGY: painted masters, five bearings (back / backside / side
  / frontside / front), per-race sets — TEST world is draconians:
  `/art/vehicles/buggy-draconians-<angle>.webp`. Bearing chosen by
  `buggyViewBlend(heading, cameraYaw)` (vehicles.ts) with crossfade
  inside the blend band + flank flip. Drawn height 2.6 m.
- COMMAND SHIP (starter = Scout class): five view masters
  `/art/vehicles/ship-scout-<angle>.webp`, same blend math. Drawn
  height 7 m (projectPt(altitude) → projectPt(altitude+7)); shadow
  ellipse radius ≈ 5 m, rgba(0,0,0,0.42) (red when landing).
- Door parks (dead-glass fix, standing on this branch): buggy at
  spawn+(5,−4) ≈ 6.4 m from the entry pose, ship at spawn+(−3,−6)
  ≈ 6.7 m.

**Test seam for exact replication:** the ground canvas carries
`canvas.__ground.seat()` → `{ mode, pose {x,z,yaw,pitch}, buggy
{x,z,heading}, ship {x,z,heading,mode,altitudeM} }` — the OLD drive
reads the live pose/vehicle state at screenshot time and hands the
same numbers to the GPU page, so both frames share one camera truth.

## STEP 2 — THE SLICE DESIGN

- `pixi.js` added to site deps (WebGL). PixiJS v8 API.
- DEV-ONLY route `src/routes/engine-compare.tsx` (routeTree.gen.ts is
  gitignored + regenerated by the TanStack Start plugin; the route is
  unlinked from every player surface and renders a notice unless
  `?on=1`). The default player path (/, /play, …) is untouched.
- The page draws the SAME slice twice from the SAME art:
  - OLD panel: not re-implemented — the drive screenshots the REAL
    game (this build, veteran account, home ground, third person)
    for the old side. Ground truth, zero argument.
  - NEW panel (Pixi, full device resolution, antialiased): sky band
    canvas as backdrop + ridge polygon from the same bakes; ground
    plane (perspective mesh) textured with an RGB bake of the same
    floor-map weights through the game's own palette
    (`terrainRGB`, the ground-model bake precedent) — the production
    floor's 3-material tile blend is named a Stage-2 shader item;
    hero/buggy/ship as textured sprites at the contract sizes
    (1.92 / 2.6 / 7 m), bearing masters chosen by the real
    `buggyViewBlend`, contact shadows, painter sort far→near,
    projection by the real `viewFov(0.5)` math.
- Frame cost: delivered-fps + long-frame share sampled in-page on
  both sides (rAF deltas, standing scene, same box/browser), plus
  the Pixi loop's own measured render ms shown on the page. Labeled
  honestly: headless-box relative numbers; the A17 verdict is
  Hans's device.
- Deliverable: stitched side-by-side pairs (OLD | NEW) at 390×844
  and 720×1640, labeled, in `engine-shots/` in this worktree.

## STATUS

- [x] Scene contract read + written (above).
- [x] pixi.js installed — pixi.js@8.23.0 (site/package.json + bun.lock).
- [x] Compare route + scene module built (code): src/routes/engine-compare.tsx
  (notice unless ?on=1; scene module dynamically imported in-effect, so
  the shipped bundle/player path carries none of it) +
  src/game/ground/engine-compare.ts (the Pixi scene) +
  site/flow-check/engine-compare-drive.mjs (the drive).
  FIDELITY UPGRADE over the slice sketch above: the ground is NOT the
  terrainRGB shortcut — it bakes the production floor pass itself
  (bakeFloorMap weights × bakeMaterialTiles' three painterly tiles at
  their world-meter scales + path lerp + debris speckle + distance
  shade/fog from the slice's fixed camera), and the sky/ridge ride
  projected meshes from bakeSkyBand/bakeRidgeLine so the painted
  horizon lands on the frame's own horizon line. The hero is a
  VERBATIM copy of figureSkinCanvas (renamed; the shipped file is
  untouched) run through the real texturizeFigure at the hero's seam
  values (seed 501, grime 0.75, fleck [216,110,40]). Vehicles load
  their RAW masters via the game's own artCanvas/buggySkinFor and
  pick bearings by the real buggyViewBlend. Projection = the game's
  projectPt math + viewFov(0.5); the camera is the game's own frame
  construction — thirdPersonCamera(pose, boxes, 1, boomZoom) with the
  command-center box (x ±9.19, z 123.8–136.2 — at the door parks the
  boom rides SHORT, ~1.2 m; proven against the old frame by the
  ship's span: 16.6% of frame height short-boom vs 9.6% full-boom),
  boomZoom read from the veteran's device record, height made
  absolute with the terrain at the hero's feet. Terrain heights at
  each subject are the game's own sampler values, read by the drive
  through the probe's terrain() door (hero −0.34 m on the apron).
  Named simplifications (Stage-2 shader work, NOT skin-bearing): the
  ground mesh rides the hero's terrain height (no per-vertex
  heightfield displacement, no hillshade/contour light), no
  near-field detail-tile grain, ember breathe baked at phase 1.0, no
  vehicle dress/trim overlays, no troops/turrets/effects/HUD (the
  HUD is DOM and stays DOM in the real swap).
- [x] OLD drive (real game) screenshots + frame sample.
- [x] NEW screenshots + frame sample; stitched pairs.
- [x] Gates: typecheck GUARD OK; suite ZERO NEW.
- [x] Migration shape + Stage-1 non-coverage (final section, below).
- [x] Default player path untouched: the compare surface is a
  DEV-ONLY route that renders a notice unless ?on=1 and loads the
  scene module dynamically inside an effect — the shipped ground
  entry is byte-identical to the wave-line's (no GroundView edits
  on this branch at all), and the drives entered the real game
  through the normal door on every pass.

## MIGRATION SHAPE — the full swap, staged

What moves: ONLY the ground view's canvas. GroundView.tsx's frame
loop (the per-pixel raycast: sky/floor/wall passes + the figure pass
that slices sprites against the wall spans) is replaced by a Pixi
scene graph that consumes the SAME per-frame state the loop already
computes (pose, camera, party, vehicles, fight, weather) and the
SAME art (bakes + painted masters, loaded through the same seams).
Game logic, saves, server, the React shell, and every DOM surface
(HUD, radar disc, plates/markers layer, windows) stay exactly as
they are — the radar is its own component/canvas and is untouched;
nameplates are DOM/canvas overlays and stay.

Piece by piece:
1. **Sky + ridge + space band** — cylinder/ring meshes from
   bakeSkyBand/bakeSpaceBand/bakeRidgeLine (proven in the slice);
   the altitude cross-fade (spaceMix) becomes a shader/alpha blend.
2. **Floor** — the floor-map + material tiles become a GPU texture
   (baked once per beachhead, as now) on a terrain-displaced mesh:
   the heightfield (createRoamHeightSampler) displaces vertices,
   and the per-pixel shading the raycaster does today (hillshade,
   contour, detail grain, ember breathe, distance fog) becomes a
   fragment shader over the same inputs. This is the biggest single
   piece — it is also where the old renderer's per-frame CPU cost
   concentrates.
3. **Walls/boxes** — scene boxes become textured quad meshes
   (bakePlatingTexture/bakeDoorTexture/scaffold, as now) placed in
   the same projection; the wall-span depth slicing the figure pass
   does by hand is replaced by a real depth buffer — figures gain
   TRUE occlusion instead of per-column span tests.
4. **Figures** — hero/troops/Chorus/vehicles as textured sprites
   (the slice proves hero + both vehicles): same figure canvases,
   same texturizeFigure, same buggyViewBlend bearing masters, same
   contact shadows; per-figure fog/shade tint as a sprite tint.
   Animations that today repaint canvas regions (muzzle flashes,
   hit flashes, puffs, tracers, decals) become GPU sprites/blends.
5. **Effects + weather** — tracers, flashes, dust, embers: Pixi
   sprites/particles fed by the same state.
6. **Flight/space** — the ship's climb (altitude sky thinning,
   orbit read) rides the same scene; the beachhead and exploration
   site grounds are the same GroundView with different scenes, so
   they inherit the swap (their vehicle absence is a separate
   standing ruling question, not an engine gap).

Staged order (each stage pours only on Hans's grade of the last):
- Stage 1 (THIS slice): proof on the home-ground door scene.
- Stage 2: the swap behind a device flag on the home ground —
  full figure set (troops, Chorus), walls, effects; the software
  renderer remains the fallback path.
- Stage 3: battle ground + beachhead + site grounds; flight.
- Stage 4: the software raycaster is retired; the pixel budget and
  its tourniquet go with it.

Risks, named plainly:
- **WebGL availability**: a device/browser with no WebGL2 falls
  back to the software renderer (kept through Stage 3) — never to
  a black screen.
- **Texture memory**: the painted masters at full resolution plus
  floor bakes are a few hundred MB of GPU texture on paper; the
  slice loads only its scene's set, and the full swap must page
  masters by scene exactly as the current loader does.
- **The headless harness rasterizes WebGL on CPU (SwiftShader)** —
  delivered-fps numbers from this box UNDERSTATE a real GPU phone;
  render-submission cost is the transferable figure (see Results).
- **Behavior drift**: the raycaster's quirks (span occlusion,
  seam reads) are load-bearing in places the tests pin; the swap
  must re-prove the driven journeys, not just screenshots.

## STAGE 1 DOES NOT COVER (Surface Coverage Law)

- Troops/squads and Chorus figures (the OLD frame has them; the
  slice draws hero + buggy + ship only).
- Turrets, bunkers, the command-center building itself, and every
  other scene box (walls) — the slice's ground is open apron.
- Battle ground, beachhead, exploration-site grounds, flight/orbit.
- Effects: tracers, muzzle flashes, hit flashes, dust/embers,
  decals; the ember breathe animation (baked static).
- Day/night: the ground scene has ONE standing dusk grade (there
  is no day grade on the ground to compare) — sky state covered is
  the standing dusk only; the altitude space-band blend is out.
- HUD/radar/plates/markers — DOM today, DOM after the swap; not
  part of the renderer question.
- First-person camera (the slice proves the standing third-person
  boom the game opens with).

## RESULTS (Nov 20 2026, drives ec-drive5 + ec-drive720b)

Scene truth (identical both passes, off the game's own seam):
hero (0, 122.6) yaw π pitch 0 · buggy (5, 118.6) · ship (−3, 116.6),
parked · terrain hero −0.34 m / buggy −0.352 m / ship −0.155 m ·
boomZoom 6.5 (device record) · ground canvas 390×788 (buffer
385×779) at 390, 720×1584 (buffer 369×812) at 720.

**The pairs** (OLD | NEW, cropped to the ground canvas's own box):
- `engine-shots/pair-390.png` — 390×844 @ dpr 2.625
- `engine-shots/pair-720.png` — 720×1640 @ dpr 2
Full frames: site/flow-check/shots-engine-compare/{old,new}-{390,720}.png.
Verified by the crew's own eyes: same scene, same camera (ship span
≈16% of frame height on both sides — the short door boom, matched);
the NEW side's ship and buggy carry their painted detail cleanly at
full device resolution where the OLD side is chunk — at 720 the old
ship is a pixel blob, the new one is tack-sharp. The OLD frames
carry the game's HUD/squads/buildings (DOM + Stage-2 scope, named
below); the NEW frames are the renderer slice only.

**Frame cost** (standing scene, same box/browser; delivered fps in
this harness is bounded by headless Chrome's CPU rasterizer —
SwiftShader — for BOTH engines' presentation, so the transferable
figure is the NEW engine's render-submission cost, and the scaling
probe proves the delivered gap is pixels, not engine):

| pass | OLD (software) | NEW render() | NEW delivered | NEW half-res render / delivered |
|---|---|---|---|---|
| 390×844 (1024×2216) | median 316.6 ms · 3.2 fps · >25 ms 95.7% | **4.32 ms** | 216.7 ms · 4.6 fps | 2.59 ms / 99.9 ms |
| 720×1640 (1440×3280) | median 300 ms · 3.3 fps · >25 ms 95.7% | **13.39 ms** | 516.7 ms · 1.9 fps | 2.42 ms / 116.7 ms |

Read: the old renderer burns ~300 ms of CPU per frame at BOTH
sizes (the 300k budget caps its buffer, so its cost is pinned —
and its output is the mush in the pairs). The GPU scene's own work
is 4–13 ms of submission; everything above that in the harness is
SwiftShader rasterizing millions of pixels on CPU — the exact term
a real phone GPU removes. Halving resolution cut delivered cost
~2–4×, confirming the bottleneck is pixel rasterization, not the
engine. On Hans's moto/A17 the GPU does this work in hardware; the
device grade is his, as always.

**Gates**: typecheck GUARD OK · suite 5,675 pass / 21 fail, ZERO
NEW by name-diff vs fails-9c2866a.txt (27 unique failing names, all
in the 31-name baseline) · JS exceptions in all drives: **0** ·
stamp step green on the final runs (serverBuild == HEAD fa1f04f).

**Found on the way** (field-logged): the shipped sky has NO ridge
silhouette though the frame's fill carries the branch — see the
field log entry of Nov 20 2026 ~00:40 EST. The slice matches the
shipped frame.
