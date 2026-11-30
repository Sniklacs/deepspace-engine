# ENGINE-FREEZE CREW — checkpoint (the Nov 20 phone freeze)

Worktree ~/workspace/engine-freeze-wt · branch `engine-freeze` off wave-line 681bc11 (the LIVE build)
Bind 127.0.0.150 · CDP 9780 · DOES NOT POUR.
A vehicles crew runs concurrently — stagger heavy steps, commit small.

## THE REPORT (Hans, Nov 20 ~17:48 EST)

Production theunboundgame.com, build 681bc11, moto g play 2026 (720×1640-class):
on the home ground — NO MOVEMENT. Footstep SFX play (he reads it as
"sound effects says I'm moving") but the hero does not move. "Strange froze."
The SwiftShader harness drives walked/drove fine on the same build.

## CODE FACTS ESTABLISHED (Nov 20, from the installed source + the view)

1. **Hypothesis 1 (WebGPU stall) is DEAD for this Pixi build.** pixi.js
   8.23.0's autoDetectRenderer tries renderers in the order
   ["webgl", "webgpu", "canvas"] (verified in BOTH the CJS and ESM
   builds in node_modules). `createGpuGround` passes NO preference, so
   Pixi picks WebGL wherever WebGL1+stencil inits — every moto-class
   device qualifies (`failIfMajorPerformanceCaveat` defaults false).
   The webgl2 probe in createGpuGround agrees. **Hans's phone runs the
   WebGL renderer**, the same renderer family the harness used — but on
   a real Mali-class driver instead of SwiftShader.
2. **Uniform writes are legal.** gpu-ground writes uniforms by replacing
   entries in `shader.resources.<group>.uniforms` — Pixi 8.23's
   UniformGroup stores raw values in exactly that map and the GL system
   re-reads them per render (documented pattern in the UniformGroup
   source). Not the freeze.
3. **Pointer stack is clean.** The Pixi canvas and the bufCanvas
   overlay both get `pointerEvents = "none"`; the display canvas keeps
   the touches. Not the input path at the canvas layer.
4. **Render throws self-heal.** beginFrame and endFrame are both
   wrapped in try/catch → latchGpu() → Classic next frame. A persistent
   freeze means the render is NOT throwing — it succeeds-but-doesn't-
   present, presents stale, or the frame cadence itself has collapsed.
5. **Footsteps are speed-judged.** stepVoice.update reads
   `speed = Math.hypot(body.vx, body.vz)` (the body's real velocity)
   and the StepGate advances on the frame's clamped dt. Audible steps
   at a gait ⇒ the rAF loop is alive at a non-trivial rate AND the
   body's velocity is at walk speed in state. (Caveat to verify: is
   body.vx achieved velocity or intent velocity under collision?)
6. **dt clamp = 0.05 s.** The frame loop clamps dt to 50 ms; at very
   low fps the sim runs in slow motion proportionally (at 2 fps the
   hero moves at 1/10 real speed — reads as frozen; steps land every
   ~3.7 s at 2 fps, every ~11 s at 1 fps).
7. Frame structure (one rAF): state → beginFrame (uniforms + height
   rebake if camera strayed >40 m) → wall-ray scaffold → figure/quad
   captures → overlay paints → endFrame (app.render()) → display
   canvas clear + weapon. State does NOT depend on the GPU render
   completing — it precedes it in the same callback.

## OPEN SUSPECTS (to discriminate by drive)

A. **Frame-rate collapse on the real GPU**: the floor fragment shader
   is integer-heavy (latticeHash int math) + multi-fetch, the sky does
   2× atan/px; at the moto's ~1.18M px buffer with MSAA on a Mali-G52
   class part, frames could run 300–1000 ms → dt-clamped crawl.
   SwiftShader hides this (CPU ints are cheap; its cost is per-pixel
   uniform, which is why Stage 2 saw "flat" costs).
B. **Picture frozen while state advances**: render succeeds, cadence
   fine, but the presented canvas never changes (compositing/context
   pathology on the real driver).
C. Touch-stick path on the real device (harness drove keyboard only —
   "CDP touch never steered the stick" per Stage 2 notes; the phone
   is touch-only). Footsteps argue intent registers; verify body.vx
   semantics + drive the stick by CDP touch in the rig.

## DRIVE RESULTS

**Leg gpu390 (Stage 2 conditions: 390×844, dpr 2.625, no throttle,
SwiftShader) — the harness baseline, WORKING:**
- GPU on; buffer 832×1681 = 1.40M px. Zero JS exceptions.
- Held W 14 s: **path 4.63 m**, displacement 4.63 m — state advances.
- Delivered cadence: view fps median **1**, rAF p50 **900 ms** —
  SwiftShader raster-bound (submitMs median **1 ms**: the CPU side
  is idle; the cost is per-pixel raster, exactly Stage 2's finding).
- dt clamp math at ~1.1 fps: hero's real speed 0.33 m/s ≈ 1/10 of
  walk speed; step gate would land a step every ~10 s.
- **Picture truth: idle diff = 0** (frozen-at-rest baseline is truly
  zero on the 24×24 quantized grid) and the walk grids moved
  (vsFirst 0.55 by 4.5 s) — in the harness the composited picture
  DOES track the state, just at ~1 fps.
- Rig lesson (run 1): a multi-MB base64 Image evaluate wedged the
  page's evaluate queue and silently nulled every probe — the
  picture grid now decodes via sharp in node. Probe errors are no
  longer swallowed (probeErr field).

**Leg gpu-moto, first run (360×820, dpr 2 → 720×1528 = 1.10M px,
CPU throttle 4×):** GPU on · path **6.4 m** / 14 s (0.46 m per real
second — state advances, dt-clamped slow motion) · view fps median
2 · rAF p50 633 ms · submitMs median 4.8 (CPU side still idle vs
the frame time — raster is the cost) · 0 exceptions. Picture grids:
vsFirst jumped to 0.141 by 4.7 s then SAT FLAT (0.141 → 0.142)
while the state walked another ~4.4 m — ambiguous between "coarse
grid saturated" and "picture froze after the first seconds".
**Instrument upgraded in response**: 48×48 grid + a two-phase hold
(forward 10 s, REVERSE 10 s back to the start framing) — a live
picture's diff falls back toward the idle floor on the way home; a
frozen one cannot. Re-runs + the 300k and Classic legs follow.

**Legs gpu-moto (re-run) + classic-moto (48×48 grid, two-phase hold):**
- gpu-moto: path W 1.91 m / S 2.33 m (state moves both phases);
  rAF p50 700 ms; submitMs 4.4. **Picture: vsFirst 0.189 → 0.193 →
  0.176 → 0.080 at the end of the reverse phase — the diff FELL
  BACK toward the idle floor (0.001) as the hero walked home. A
  frozen picture cannot do that: in-rig the presented frame is
  LIVE and tracks state.** Hypothesis 4 (state/render divergence)
  is dead in the harness, and hypothesis 2's canvas layer is dead
  by code (pointerEvents none ×2) — the touch leg still runs for
  completeness.
- classic-moto (control): buffer 376×798 = 300k (the Classic
  budget), rAF p50 1450 ms under throttle 4× on the shared box —
  the rig's CPU starvation makes Classic look WORSE here; it does
  not convict Classic on the phone (Hans played it fine for
  months; the rig cannot reproduce a phone CPU honestly, only the
  frame-cost SHAPE). pathS read 0 — a rig-geometry artifact (he
  backed into the command-center box at spawn and pinned).
- gpu-moto-300k, first attempt: **the cap never landed** (buffer
  stayed 1.10M) — the single setGpuCapPx evaluate lost its race
  with the throttled page (the leg's probeErr is a CDP evaluate
  timeout). Drive fixed to re-assert until the buffer confirms;
  re-running. (Stage 2's ladder legs set the cap the same way and
  it landed — a race, not a mechanism failure.)

**Where this leaves the cause:** in-rig, logic/input/state/paint
are all exonerated and ~99% of the frame is raster (submitMs ~5 ms
vs ~650 ms frames). The phone-only remainder is the REAL GPU's
cost for this shader stack (int-hash floor + 11-fetch floor +
2-atan sky, MSAA on) at 1.1–1.4M px, compounded by the triple
full-screen canvas stack — a cost SwiftShader's uniform per-pixel
CPU raster cannot price. At multi-hundred-ms frames the 50 ms dt
clamp throttles the sim to a crawl (at 3 fps the hero moves at
1/6 speed; at 1 fps, 1/20) while the gait law still fires steps
off his real velocity — "sound says I'm moving, I'm not moving."

**Leg gpu-moto-300k (cap setter fixed — see below): THE SCALING
PROOF.** Buffer confirmed 375×797 = 298,875 px. Same device-class
conditions, same content, same input: **path 15.06 m (vs 7.1 m at
1.10M), hero real speed 0.753 m/s (vs 0.355), rAF p50 383 ms (vs
700), frames over 500 ms: 7 of 90 (vs ~50 of 54)**, displacement 0
(out and exactly home). Cutting pixels 3.7× doubled the hero's
real speed with CPU submission unchanged (4.5 ms) — the frame is
raster-bound and pixel-scaling, full stop.
(Rig-bug confession: the first two 300k attempts never set the cap
— my probe helper stringified an arrow that closed over a Node
variable, which is a ReferenceError in the page. The buffer-
confirmation wait caught it both times; the setter now inlines
the number, Stage 2 style.)

**Leg gpu-moto-touch:** CDP touch on the stick moved the hero
**0.0 m** (picture at idle floor throughout) — Stage 2's known rig
limit re-confirmed on the current build: the harness cannot steer
the stick; the keyboard is the rig's input contract. On the real
phone the stick is exonerated by Hans's own evidence — the gait
law only sounds steps when the body's real speed passes 0.4 m/s,
and he heard them.

## VERDICT — THE ROOT CAUSE

**The GPU ground's frame cost is raster-bound and scales with
pixels; at Hans's 1.4M cap on a moto-class GPU the delivered
frame rate collapses far enough that the frame loop's 50 ms dt
clamp throttles the simulation itself to a fraction of real time
— the hero effectively does not move, while the game stays alive
and the gait law keeps firing footsteps off his (crawling) real
velocity. Sound says moving; the man isn't.** Every other suspect
was tested and cleared: WebGPU is never selected (Pixi 8.23 tries
WebGL first — source-verified); the uniform path is legal; the
canvas stack takes no touches; render throws self-latch to
Classic; state advances and the composited picture tracks it
(return-trip grid signature) whenever frames flow at all. In-rig
at the moto viewport: submit ~5 ms vs ~650 ms frames (99% raster);
pixels ÷3.7 → hero speed ×2.1. SwiftShader cannot quote the
Mali's per-pixel price for this shader stack (integer-hash floor,
11 fetches/px, 2-atan sky, MSAA on) — but the scaling law it
demonstrates is the phone's law too, and Hans's phone is the
final grade, as always.

## THE FIX (branch engine-freeze, commit 138ae37)

**The freeze guard** — an adaptive working cap for the GPU
ground (GroundView GPU section + pure ladder in
src/game/ground/gpu-cap.ts, unit-tested): while the new engine
runs, a delivered rate sustained under 20 fps (3 s startup grace,
2 s sustain) steps the working cap down 1.4M → 1.0M → 700k →
500k → 350k, session-local; a probe-set rung suspends it; a
scene restart re-proves from the top. Hans's 1.4M remains the
ceiling — hardware that holds the rate keeps every pixel; only
starved hardware trades pixels for motion, one rung at a time.

**Proof (leg gpu-moto-auto, build 138ae37, moto conditions):**
the guard stepped on its own — 1.0M at 5.2 s, 700k at 8.3 s,
500k at 11.4 s, floor 350k at 14.2 s, buffer following each rung
(998,816 → 699,132 → 499,550 → 349,566 px) — and the hold at the
earned cap walked **14.18 m at 0.709 m/s, exactly double the
unguarded leg's 0.355 m/s**, displacement 0.06, rAF p50 400 ms
(vs 700), **0 JS exceptions**. In-rig the rate never reaches
20 fps (SwiftShader's ceiling), so the guard rests at its floor
here; on a mid phone it stops at the rung the phone can hold.

**Gates:** typecheck GUARD OK (78 diagnostics = baseline, 0
undefined identifiers) · suite 5,705 tests (incl. 6 new gpu-cap
tests, all pass), 21 fail — **ZERO NEW** by name-diff vs
fails-9c2866a.txt (10 baseline names did not recur) · drives:
0 JS exceptions in every leg.

**Named seams:** the guard is session-local (a phone that was
merely hot re-proves next session — deliberate); it reads the
view's delivered-fps counter, so it also answers transient
starvation (a heavy fight scene) with a step it does not give
back mid-session; Classic is untouched; the Settings switch and
the player's stored pick are untouched.

## DRIVE PLAN

engine-freeze-drive.mjs (this worktree's flow-check): per config —
enter the home ground on the veteran account, wait for the engine to
settle, hold W ~12 s, sample every 500 ms: probe.pose(), probe.fps(),
probe.gpu() (state/submitMs), injected rAF-delta recorder, and a
compositor screenshot hash every ~2 s (picture truth: does the
presented frame change while pose advances?).
Configs: (1) gpu-default 390×844 (sanity, Stage 2 conditions);
(2) gpu-moto 360×820 @ dpr 2 + CPU throttle 4× (device-class);
(3) classic-moto (same device-class, Classic engine — the control);
(4) touch-stick variant of (2) if the keyboard leg leaves C open.
