# ENGINE-HARDENING CHECKPOINT — 2026-11-21

Crew: engine-hardening (sole crew on the box). Branch `engine-hardening` from wave-line 70e8c4d.
Worktree: ~/workspace/engine-hardening-wt. Bind 127.0.0.165 / CDP 9795.
Mission: make the NEW (GPU/PixiJS) ground engine hold up IN MOTION on a weak phone
(moto g play 2026: 720×1640, DPR ~2.6, Settings dials 0.3). Classic stays DEFAULT —
this work earns Hans the right to flip back after he stamps the proof. NO MERGE, NO POUR.

## Status log
- [x] Worktree created @70e8c4d, node_modules symlinked to portal-wt.
- [x] Survey GPU ground path (renderer, bake, freeze-guard, context-loss latch).
- [x] Baseline drive + frame-rate ledger on unmodified tree (weak profile, in motion).
- [ ] Fixes (small, provable) — committed in pieces.

## Baseline evidence (build 7f910b0, rig: SwiftShader + 360×820@dpr2.625)
- RIG CAVEAT (load-bearing): the VM has 1.5 shared vCPUs; WebGL here is
  SwiftShader (software) and the 4× CPU throttle compounds it. ABSOLUTE
  fps on the rig is NOT phone fps — Classic reads even worse (fps 1,
  rAF mean 1458 ms, 300k px) than the GPU path (fps 1–5, mean 516 ms).
  All claims are BEFORE/AFTER on identical legs.
- GPU leg (throttled): GPU on, depthBits 24, buffer 613×1303 = 798,739 px
  (the 0.8M cap working), scene 46 boxes (5 bunker / 1 command / 40 rock),
  fire pad PRESENT at spawn and after, picture MOVES (drive diffs 0.10–0.18
  vs idle floor 0), zero page exceptions. Drive: 45 m in 84 s (sim is
  dt-clamped at ~2 fps), submitMs median 3.8.
- FREEZE GUARD VERIFIED LIVE: it walked 800k → 350k during entry/idle
  (fps < 20 from the first seconds) and the BUFFER FOLLOWED (349,566 px
  in the gpu-nt samples). Guard + buffer mechanics work as designed.
- gpu-nt (unthrottled): still 2–4 fps, rAF mean 348 ms, submitMs 0.9 —
  the wall is the software-GL raster itself on this box, not the
  throttle and not JS submit. → capscan leg added to test pixel scaling.
- Rebake unit cost measured in-page: 37,249 groundHeightAt = 18 ms
  throttled / 6 ms unthrottled (packing + upload on top) — a real
  1-frame-class hitch per 40 m on a phone; noise on this rig.
- Fight leg v1 NOT REACHED: no fight exists until the ground's
  ground-fight-start door is tapped (fps-fight-check's door). v2 taps
  it at spawn with coverage checks + retries, then drives, then fights.
- CAPSCAN (throttled, turning in place): 800k → rAF 1.39 fps · 500k →
  0.8 · 350k → 0.8 · 150k → 5.8. No clean pixel scaling between 800k
  and 350k on this rig (SwiftShader puts vertex, fill and JS on the
  same starved vCPUs); only the 150k extreme jumps. The rig cannot
  isolate fill vs vertex vs CPU — fixes therefore stand on code-level
  proof + identical-leg before/after, and the MSAA change (F4) ships
  only if its A/B leg shows a real ledger gain AND the side-by-side
  frames hold Hans's "cleaner" grade at phone size.
- [x] After drive + ledger, side-by-side frames Classic vs New.
- [x] Gates: typecheck GUARD OK 78; suite name-diff vs fails-9c2866a.txt, ZERO new names.
- [x] Final report.

## Fixes shipped on this branch
- 7b34619 — F1+F2+F3 (gpu-ground.ts): height-window persistent canvas
  (stale-texture correctness fix) + sliced rebake (3 ms/frame budget,
  two-phase row machine; standing window serves until commit) +
  zero-allocation uniform writes (applyView/figure/quad mutate the
  standing arrays; Pixi syncs current values per draw).
- fb5f9aa — F4: MSAA off (antialias:false). A/B on identical legs:
  rAF mean delta 447.7 → 377.9 ms and p50 400 → 266.6 ms vs the F123
  build; spawn frames show no visible edge loss at phone size (the
  buffer is already ~1.9× supersampled). Kept on that evidence.
- Drive tooling: site/flow-check/engine-hardening-drive.mjs; evidence
  (JSON ledgers + frames) in site/flow-check/hardening-evidence/.

## Final ledger (throttled GPU leg, identical profile, in motion)
| build | drive dist | view fps med | rAF mean Δ | rAF p50 | submit med/max |
|---|---|---|---|---|---|
| 7f910b0 baseline | 45.0 m | 3 | 515.6 ms | 416.7 ms | 3.8 / 46.1 ms |
| 7b34619 F123 | 44.1 m | 3 | 447.7 ms | 400.0 ms | 3.8 / 5.8 ms |
| fb5f9aa F1234 | 56.2 m | 4 | 377.9 ms | 266.6 ms | 3.7 / 26.5 ms |
Fight (fb5f9aa): door started the fight, 5 Chorus live, steering
closed 61.5 → 21.6 m, fight fps median 4 (= drive), fire pad standing
before and after, zero page exceptions across every leg.
Freeze guard: observed live in every GPU leg — walked to the 350k
floor rung under rig starvation and the buffer followed (349,566 px).
HELD OPTIONS (deliberately not shipped): distance-gating the floor
shader's 4-sample height bilinear (visual risk, unneeded on the
evidence); freeze-guard sustain 2000 → 1500 ms (the guard proved
timely on the rig; its timers were not the phone's problem).

## Honest grades
- Sustained drive in motion, GPU engine, weak profile: PASS (rig-
  comparative — picture moves, no freeze beyond the rig's own crawl,
  no exceptions; distance +25% after fixes on identical input).
- Real fight in motion: PASS for the fight itself (live 5-Chorus
  fight, closing, fps held at drive level, full combat rendering —
  nameplates, reticle, laser, fight HUD all standing in-frame).
- Hero's own trigger: NOT REACHED — the seeded hero's pack reads 0
  on the home ground and the Nov 20 fire-control gate (empty pack =
  no shots) blocks the pull; loading is a Command-panel flow. The
  pad visibly stands with its 0 counter in every frame. Hero fire
  is proven in this codebase by fps-fight-check's beachhead flow.
- Side-by-side frames: DELIVERED (same build fb5f9aa, same spawn
  framing): hardening-evidence/gpu-fb5f9aa-spawn.png vs
  classic-fb5f9aa-spawn.png; fight frame gpu-fb5f9aa-fight-end.png.
- Context-loss latch: VERIFIED standing in code (not rebuilt); a
  forced-loss drive leg was NOT run — NOT REACHED on glass.
- Absolute fps on a real moto g: NOT MEASURED by this rig
  (SwiftShader on 1.5 shared vCPUs is not a Mali). The default stays
  Classic until Hans walks it — as ordered.

## Survey findings (2026-11-21, pre-fix)
- Context-loss latch VERIFIED standing: gpu-ground.ts handleContextLost →
  GroundView latchGpu() → session Classic (the 4b43424 fix). Not rebuilt.
- "Frozen troops" NOT chased (convicted: follow deadband + PARTY_SPEED).
- F1 CORRECTNESS BUG: bakeHeightWindow returns a NEW canvas per rebake, but
  beginFrame only binds the texture to the FIRST canvas; later rebakes call
  src.update() on the old source → uHeight samples window #1 forever while the
  uHWin origin uniform follows the camera. Hillshade/contour/altitude shading
  lies after the first 40 m of travel and never heals. Fix: ONE persistent
  canvas for the height window; bakes draw into it; update() then tells truth.
- F2 IN-MOTION HITCH: a rebake is 37,249 groundHeightAt calls + ~150k packing
  ops + full geometry refill in ONE frame, every 40 m of travel (dead-zone).
  Rhythmic 1–2 dropped frames while driving/riding. Fix: chunk the bake over
  several frames (old window keeps serving; swap on completion) + F1's canvas.
- F3 GC CHURN: applyView allocates 4 arrays × every registered view group per
  frame (groups grow with pooled meshes); figure() 4 arrays, quad() 6 arrays
  per job per frame. Pixi syncs uniforms by reading current values per draw
  (uniform*fv), so persistent arrays mutated in place are safe. Fix: mutate.
- F4 MSAA: app.init antialias:true — 4×MSAA resolve at 0.8M px on a tile GPU
  is a prime raster suspect; buffer is already ~1.9× CSS (supersampled).
  A/B it in the drive; ship only with side-by-side evidence.
- F5 FREEZE GUARD: fps is a 500 ms window; worst case grace 3 s + 2×(2 s
  sustain + window lag) ≈ 8–9 s under 20 fps before the floor rung. Observe
  in the drive; tune sustain only on evidence.
- Floor fragment: ~9–10 texture fetches/px (2 floormap, 3 tiles, 4 height,
  detail gated <18 m). Distance-gating the 4-sample height bilinear is a
  held option — only if the ledger still needs it after F1–F4.
- GPU-mode wall-ray scaffold (depth[] side effects) runs W columns × boxes
  on CPU per frame — measured via submit/frame budget; not touched pre-data.

## Standing facts (from brief)
- Failure history: (1) 1.4M cap → freeze in motion; (2) 0.5M → emptied ground =
  dropped WebGL context; fix (4b43424) latches session to Classic on contextlost —
  VERIFY it stands, don't rebuild; (3) 0.8M → fire pad missing (fixed, stands in
  every phase); "frozen troops" CONVICTED not an engine defect (follow deadband
  3.5 m + PARTY_SPEED < hero run) — do not chase as render bug.
- Budget: GPU cap 0.8M (Hans's ceiling — DO NOT RAISE); freeze-guard ladder
  [800k, 500k, 350k] steps WORKING cap down under 20 fps, session-local.
  Classic budget 0.30M.
