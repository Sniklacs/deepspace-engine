# CROSSHAIR CREW — CHECKPOINT

Branch `crosshair` from wave-line HEAD `0026ab5`. Worktree `~/workspace/crosshair-wt`.
Bind 127.0.0.155 · CDP 9785. NOT poured, NOT merged.

Hans's ruling (Nov 20 2026): crosshairs on EVERYTHING are way too small to see.
Fix = bigger + a HOLOGRAPHIC SCOPE look WITH A LASER. Not plain crosshairs.

## Setup notes
- Fresh worktree had no `site/node_modules` (symlinked to portal-wt) and no
  `site/src/routeTree.gen.ts` (copied from wave3-merge-wt; 13 "engine-compare"
  hits verified). routeTree absence field-logged.

## PHASE 1 — SURFACE ENUMERATION (before building)

### A. GroundView centre crosshair — THE main surface (COVERS 5 grounds × 4 seats)
- `components/GroundView.tsx` ~13951: a DOM div holding a literal `+` glyph,
  `text-xl font-light`, color white/80, reddens (`#f87171`) when the frame
  loop's aim read holds a body (crosshairRef, ~8121). Stands when
  `phase === "fighting"` OR seated in a vehicle (`vehMode !== "foot"`).
- Current size: 20 px font box; the visible `+` glyph ≈ 12 × 12 px, 1–2 px
  strokes. NOT scaled by the HUD dials. This is the "way too small" Hans means.
- Grounds that embed GroundView (all inherit this one reticle): HomeGroundPage,
  SiteGroundPage, SubColonySectionPage, RockGroundPage, BeachheadView.
- Seats/weapons that aim through it:
  1. Hero's personal gun on foot (fighting phase; aim = frameAim read).
  2. Buggy cockpit gun (owner, Nov 9 2026: "crosshairs and a fire button for
     my weapon on my buggy").
  3. Command-ship helm guns (frame loop ~8314: "aims the ship's guns — the
     crosshair is free to roam"; target lock when seated).
  4. Turret seats via the OPTICS goggle (designation hand; the same centre
     crosshair is the aim read — the goggle changes what taps do, not the
     reticle). Ground turrets also auto-fire (ground-turret-auto) — no manual
     reticle of their own.
- The RANGEFINDER word (Nov 12 2026) stands under the glyph on the same
  condition — every seat above carries it. It stays; it moves with the reticle.
- Render layers: the reticle is a DOM overlay (z-20) ABOVE both ground
  engines (Classic canvas + GPU/Pixi home ground). Shot bolts/tracers draw
  into the classic buffer (bufCtx), which on the GPU path becomes the
  post-figure overlay buffer — so a laser drawn into bufCtx after the bolts
  pass shows on BOTH engines.

### B. BattleScene gunner cam (turret gunner view) — COVERED (reticle only)
- `components/BattleScene/BattleScene.tsx` ~7331: DOM overlay — a cyan ring
  46% of viewport width (≈330 px across at 720 CSS px) with a lock word and
  the rangefinder number at centre. There is NO centre crosshair glyph at
  all (centre mark = 0 px): you centre the ring / click an enemy to engage
  (gunTarget lock). Aim = the ring's centre.
- Fix: the shared holo reticle at the ring's centre (cyan; red when a target
  is locked — the ground law's "reddens on a body").
- Laser: NOT applied here — named with reason: top-down command view; the
  gunner designates a target (no bore line to draw); its shots already render
  as bolts on the field canvas; a standing beam across the tactical map would
  paint over the command read.

### C. Named non-reticles (enumerated, deliberately unchanged)
- BattleScene FOCUS TARGET marker (~4961): an amber ring + ticks drawn ON the
  commander's picked target unit. A target marker, not an aim reticle — you
  don't aim with it. Size scales with the unit radius. Unchanged.
- BattleScene gunner turret ring (~5161): dashed cyan ring ON the turret
  you're manning. A "you are here" marker, not a reticle. Unchanged.
- BattleScene / BattleRadar canvas `cursor-crosshair`: a mouse-pointer CSS
  style, not a drawn reticle. Unchanged.
- WorldGlobe (~2882): expanding ring + crosshair drawn for a map designation
  ping (typed coords / GO THERE mark). A map marker, not a weapon aim.
  Unchanged.
- ground-art.ts (~1197): a "reticle eye" glyph inside building art
  (fire-control iconography). Decoration in a painting, not a live reticle.
  Unchanged.
- TacticalBattleView, tutorial DoorBattle, CockpitDash, CockpitFrame,
  ArenaPanel, BattleReplayViewer: no crosshair/reticle drawn (grep-verified).
  Battle targeting is tap-to-select; the replay is a recording.

## THE BUILD (planned)
1. `components/HoloReticle.tsx` — ONE shared SVG reticle: outer ring with
   4 gaps + cardinal ticks, inner ring, centre dot; every stroke drawn twice
   (dark contrast under-stroke, currentColor on top) so it reads over bright
   lava/day and dark night with NO filter. Parent sets `style.color`
   (cyan = bearing, red = on a body) — the existing crosshairRef contract.
2. GroundView: the `+` div becomes the HoloReticle at 88 px (≥64 px floor),
   z raised 20 → 45 so windows/cards can never cover it while aiming
   (pointer-events-none; modal sheets sit higher). Rangefinder keeps its
   place under it, offset grown to clear the bigger ring.
3. THE LASER (GroundView, bufCtx, after the bolts pass — both engines):
   beam from the shooter's muzzle to the aim point, computed in the
   rangefinder's own frame read (locked body → body under crosshair →
   terrain strike → far point on the ray). Muzzle conventions match the
   existing shot tracers (foot h≈1.45; buggy h=1.7; ship h=max(1.5, alt)).
   Two strokes (wide translucent halo + thin bright core) + a small dot at
   the aim end; holo-cyan, turning warm red when the crosshair is hot.
   Stands exactly when the reticle stands. Two projectPt calls + two
   strokes per frame; endpoints kept in a persistent object (no per-frame
   allocation).
4. BattleScene gunner overlay: HoloReticle at the ring centre.

## Before / after sizes (phone 720×1640 CSS, dials 0.3)
| Surface | Before | After |
|---|---|---|
| GroundView (foot/buggy/ship/turret-optics) | `+` glyph ≈12 px, 1–2 px strokes | holo ring 88 px across |
| BattleScene gunner cam centre | no glyph (0 px) inside a ≈330 px ring | holo ring 76 px at centre |

## Build commits
- 5aa8607 — phase 1 enumeration checkpoint.
- a0c2366 — the build: HoloReticle.tsx (shared), GroundView reticle swap
  (88 px, z-45, cold color → holo cyan), rangefinder offset 54 px, laser
  endpoints in the rangefinder's frame read + beam painted after the
  bolts pass (both engines), BattleScene gunner-cam centre reticle (76 px).

## Gates
- Typecheck: **GUARD OK — 78 diagnostics, exactly baseline, 0 undefined.**
- Suite: **ZERO NEW fails** by name-diff vs fails-9c2866a.txt — 27 unique
  failing names in this run, every one inside the baseline's 31 (5,767
  tests). (Method note: bun prints each fail more than once — dedupe
  both sides before the comm or duplicates masquerade as new fails.)
- routeTree.gen.ts: **13 "engine-compare" hits** ✓.

## Proof — CLOSED (run 8, clean sheet)
- flow-check/crosshair-drive.mjs @ 720×1640, dials 0.3, bind 127.0.0.155 /
  CDP 9785 / dist port 4795, serverBuild=a0c2366 (health-stamp read).
  **Run 8: 6 PASS · 0 FAIL · 1 NOT REACHED · exit 0 · 0 page exceptions.**
  - C2 buggy seat — reticle 88×88, colour rgb(103,232,249), z=45; ring
    band 958 cyan hits; beam core (bright-core sampler, field below the
    disc) peace 0 → fight 5.
  - C1 ground gun, on foot (seat probe asserted foot first) — fight
    phase=fighting; reticle 88×88 z=45; ring 958; beam core pre-aim 4,
    aimed 4 (peace floor 0).
  - C3 ship helm — reticle 88×88; ring 958; beam core fight 6 (peace
    floor 0, calibrated on run 4's helm peace frame).
  - Shots: site/flow-check/shots-crosshair/{c2-buggy,c1-ground-fight,
    c3-ship}.png (+ -peace pair for C2). The beam reads as a short
    bright segment under the reticle in these frames — the aim strike
    is 4–5 m out and the muzzle projects beside the reticle in the
    follow cam; at battle range the segment stretches to the body.
  - Both engines carry the beam: the diagnostic pass (laser-diag,
    removed after use) flipped the device record GPU→Classic live —
    GPU state "on" (submitMs 0.8) and Classic both show the beam on
    foot, eye-verified in diag-gpu.png / diag-classic.png.
- **G1 gunner cam — NOT REACHED (all 8 runs)**: the guided battle never
  stood on the glass after founding (battle probe never registered in
  90 s), so the overlay was never entered. The gunner reticle is the
  same shared component, DOM-audited in code review only. Hans's own
  guided-battle walk is the closer for this surface.
- Sampler honesty record (why runs 4–7 are not the proof): the first
  beam sampler (cyan-dominant sweep) has a constant floor of 71 hits
  on the GPU path and passed two legs on peace frames; run 4's C1
  also graded the ship helm under the ground-gun leg after a refused
  step-out. Both caught by reading the screenshots, both field-logged.
  The shipped drive differences peace vs fight on a bright-core
  sampler (peace 0 everywhere; fights 4–52) and asserts the seat
  before grading a surface.
- Boarding seam (rig-side, product-adjacent): the two machines park a
  few metres apart and the nearer one's board prompt wins; the drive
  now names the prompt before tapping and circles to the far side.
  The standing product follow-on ("nearer machine wins" prompt fix)
  is already on the parent's list.
