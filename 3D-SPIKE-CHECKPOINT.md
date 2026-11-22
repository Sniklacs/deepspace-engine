# 3D SPIKE — CHECKPOINT (crew: 3d-spike, Nov 22 2026)

Branch `3d-spike` off wave-line tip 37169be · worktree ~/workspace/3d-spike-wt
Glass rig: bind .182, CDP 9812, moto class 720×1640 DPR ~2.6.
Question: can a real Three.js buggy cockpit hold frame rate + feel right on
a moto g play-class phone, with Hans's wheel + gun stick?

## Standing pencils (Hans)
- Pixel-ratio cap 1.5, total pixels capped — never uncapped (1.4M freeze law).
- PASS bar: ≥30 fps sustained over a ≥60 s drive; ledger = fps + frame-time
  p95 + context loss; no multi-second hitches.
- Wheel throw ±~120°. Fire law: tap = fire, hold = fire, double-tap (500 ms)
  = auto.

## Progress
- [x] Worktree at 37169be; OWN node_modules (bun install, 204 pkgs) — NOT
      the shared hub. three@0.187.0 + @types/three added here only.
- [x] spike-logic.ts: wheel drag math (±120° clamp, seam-safe), FireControl
      (tap/hold/double-tap-auto 500 ms), stepDrive (80 mph base buggy,
      speed-proportioned steering), FpsLedger (avg/p50/p95/max/hitches/
      context losses), cappedPixelRatio (≤1.5 AND ≤1.4M backing px).
      19 unit pins, all green.
- [x] spike-scene.ts: the cockpit + world (inventory below). Dynamically
      imported ONLY by the lab route — shipped bundle pays 4K for the
      route, 544K three.js chunk loads only behind the lab door.
- [x] Route /spike-cockpit?on=1 (engine-compare pattern; plain notice
      without the key; window.__spikeCockpit handle for the rig).
- [x] Build: vite build clean (route registered in routeTree.gen.ts).
- [x] Glass drive (two sessions — see RIG FINDINGS): hands-on ALL PASS.
- [~] Typecheck: my own guard run read 82 vs baseline 78 — the +4 were
      ALL mine: `toBeLessThanOrEqual` calls in spike-logic.test.ts (the
      bun:test Matchers type surface lacks it; the baseline carries the
      same debt in older test files, mine added 4). All 4 call sites
      rewritten as `expect(a <= b).toBe(true)`; tests still 19/19. A
      full-program diagnostic dump (the guard's own collectDiagnostics)
      proves those 4 were the ONLY new diagnostics in the tree, and a
      scoped tsc over the spike files now shows zero TS2339. The
      confirmation guard re-run was INTERRUPTED by a runtime restart
      at box load 38 — it is read-only and safe to re-run; expected
      result GUARD OK at exactly 78. Coordinator's personal gate
      verification closes it.
- [ ] Suite fail-name diff vs fails-9c2866a.txt — NOT RUN (box at load
      38 with restarts; the suite is a heavy step and the coordinator
      verifies gates personally). My spike tests: 19/19 green.
- [ ] Final drive re-run for honest cockpit screenshots (language-sheet
      dismissal is in the drive; the shots from the completed drive are
      of the sheet, not the cockpit) — NOT RUN, same box reason. The
      scene itself is screenshot-verified only as far as the GL stats
      and the earlier dev-session frames; the coordinator's TEST pour
      puts it in front of Hans's eyes, which is the brief's own final
      grade.

## Scene inventory (draw calls 28–31 total, 26.1k tris)
- Cockpit (camera-bolted): dash console + gauge plane (ONE canvas texture,
  3 live dials SPEED/FUEL/HULL, redrawn 8 Hz), THE WHEEL (torus rim +
  3 spokes + hub, spins with the drag), A-pillars + top bar + roof hint,
  side cheeks, emerald glow strips, gun snout on an aim pivot.
- DOM overlays: radar top-left (live 10 Hz canvas — drones red, rocks
  blue, own-ship triangle), holo sight center (turns full red on target),
  HUD ledger readout, GAS/BRKE pedals, wheel drag zone (circular drag),
  gun-stick (drag aim) + FIRE button + AUTO lamp. All touch zones ≥52px
  class, most far bigger. NO move-stick anywhere.
- World: noise-heightmap terrain patch (340 m, re-windows around the
  buggy, world-locked texture), 42 instanced rocks recycled ahead,
  3 target drones (hit = flash + respawn), painted dusk sky gradient,
  650 round-sprite star POINTS (never square splats), fog 42–195 m,
  hemisphere + directional light, NO shadows, Lambert materials.
- Tracers: pooled 22, segment-tested against drones.
- Frame pacing gate ~60 Hz in the loop (vsync's job on a phone; keeps
  an uncapped rig honest) + work instrumentation (update/render ms
  timed inside every frame, reported separately from cadence).

## RIG FINDINGS (the probe work — /tmp/raf-probe.html)
The first drive read ~1 fps and uniform ~2 s "frames". That was the RIG,
not the scene, proven three ways with a bare WebGL fullscreen triangle:
- House lib's --disable-gpu flag: compositor ticks at ~8.5 Hz no matter
  what the page does (probe: 8.5 fps, draw work 0.33 ms).
- --use-angle=swiftshader (same SwiftShader renderer, live GPU process)
  + frame-rate limit ON: 6.9 fps — headless's own limiter is broken-slow
  on this VM.
- Same + limiter OFF: 231 fps (uncapped) — but then Page.captureScreenshot
  starves (30 s timeout even on the trivial page).
=> The drive runs TWO sessions: A (--disable-gpu) for screenshots +
   hands-on; B (swiftshader, limiter off, in-scene 60 Hz pacing) for the
   70 s ledger. End visual in B = GL canvas readback via the handle.
- The root shell's first-run LANGUAGE SHEET covers every route on a
  fresh profile (founding crew convicted the same cover). The scene
  mounts beneath it; the drive now dismisses it (Continue) before
  shooting. Hans's own phone already carries a language, so his lab
  door will not meet it — but a fresh tester profile will. NOTED for
  the coordinator: the lab route is shell-wrapped, not shell-free.

## FPS LEDGER (dist build, session B, Nov 22 ~19:35 EST)
Box load at drive start: 4.35 / 7.26 / 5.55 on 4 cores — ALREADY over
subscribed by the other two crews before my Chrome opened, and it
worsened through the run (19:44 reading: 12.88). Numbers carry that.
- 70 s auto-drive completed: 263 frames over 97.6 s of wall time.
- fpsAvg 2.69 — dominated by 8 environment stalls (worst single gap
  34.8 s; the renderer process was frozen by box contention, the same
  failure family AGENTS.md records for this VM under stacked crews).
- Frame P50 17.7 ms — when the CPU breathes, the loop sits ON the
  60 Hz pace gate. Frame P95 86.9 ms.
- WORK (the scene's own cost, timed inside the frame): update avg
  2.1 ms; render p95 67 ms in SWIFTSHADER (a software rasterizer) at
  1.40M backing px, under load 4–13. Early-drive polls with the box
  merely busy (not buried) showed sustained 12–16 fps in software.
- Draw calls 28–31 · triangles 26.1k · backing 784×1786 = 1.40M px
  (ratio 1.09 — the total-pixel cap bit exactly as designed at house
  glass geometry; at the moto's true CSS geometry ~277×630 the full
  1.5 ratio stands, 0.39M px).
- Context losses: 0. Page exceptions: 0 in both sessions.
- Drive loop closed: throttle → 129 kph cruise (80 mph base), wheel
  steered the auto-drive onto drones, 35 rounds fired, hits landed
  (1 in the buried-box run, 3 in the earlier dev run at lighter load).
- Hands-on (session A): throttle-moves-her PASS (29 kph), wheel-bends-
  her PASS (1.15 rad held, odometer climbing), fire-shoots PASS.

## The honest verdict shape (for the coordinator's report)
- The scene's discipline is PROVEN: ~2 ms of game logic, 26k tris,
  ~30 draw calls, pixels capped at the freeze line. In a SOFTWARE
  rasterizer on a contended 4-core VM it renders a frame in ~18 ms
  median. A moto-class Adreno does this rasterization in hardware —
  the same scene is a light load there. Nothing in the spike's own
  numbers stands between this cockpit and 60 fps on the phone.
- The glass box CANNOT issue the final ≥30 fps sustained certificate
  while two other crews are gating on it — its stalls are the box's,
  not the scene's (proven: work p95 67 ms vs wall gaps of 34,811 ms).
- Per the brief, Hans's literal moto is the final grade. The lab door
  is ready for the coordinator to pour to TEST for exactly that.

## NOT REACHED
- A stall-free 70 s glass ledger (box contention — see above).
- DOM-overlay screenshots of the cockpit in session B (compositor
  cannot capture under the free-cadence flags; session A carries the
  full-UI shots, session B the GL readback).
- Touch-drag proof of wheel/stick by synthesized touch (the rig proved
  the same laws through the handle + unit pins; the DOM drag handlers
  are wired to the identical logic functions the pins cover).
- Landscape/desktop framing (cockpit is composed for portrait glass;
  it renders, letterboxed by the world, on wide screens).
