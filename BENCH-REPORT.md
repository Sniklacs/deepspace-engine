# SPRYTE BENCH — REPORT

Crew: spryte-bench · Worktree: ~/workspace/spryte-bench-wt · Branch: spryte-bench
Ran: Nov 24–25 2026 (recon Nov 24; harness + runs Nov 25, on Hans's
direct order to run at ~450 MB available memory)
Question: the game's own battle field, drawn by today's Canvas 2D
BattleScene path vs spryte 0.17.0 (WebGL2) — same field or it doesn't
count — plus the full battle soundscape verified end to end.

Raw records: `bench-results/` in this worktree (parity.json,
parity-at260.json, perf.json, sound.json, four PNG frames).

---

## 1. PIXEL PARITY — same field, confirmed

One deterministic sim (the game's own `buildDemoScene`, seed 1337)
builds ONE screen-space draw list; both renderers paint that identical
list over an identical baked background. Frozen frames:

| Frame | Entities | Domes | Pixels differing (any channel Δ>8) | Mean channel Δ | Max Δ |
|---|---|---|---|---|---|
| T=95s (weapons free, contact) | 56 | 0 | 31,053 / 1,154,880 = **2.69%** | 0.65 | 209 |
| T=260s (REAR on field, warden cover up) | 29 | 4 | 28,388 / 1,154,880 = **2.46%** | 0.59 | 183 |

Read: the frames are the same field — same units in the same places
wearing the same art, same rings, bars, tracers, turret. I compared
the PNGs side by side with my own eyes as well as by the numbers.
The differing pixels are edge antialiasing and filtering (spryte's
smooth sprite filtering, polyline rings vs true ellipse strokes) and,
at T=260, the one structural port: the warden dome, which Canvas 2D
draws as a per-frame radial gradient and spryte draws as one cached
gradient sprite. Nothing is missing, misplaced, or the wrong shape.
Mean channel delta under 0.65 out of 255 says the two rasters agree
almost everywhere, almost exactly.

Coverage note: the checkpoint's T=95 frame contains no warden domes
(the demo's REAR enters at T+240/300), so a second frozen frame at
T=260 was run to exercise the dome port — it lands in the same band.
Both frames are in `bench-results/`.

## 2. PERFORMANCE — frame CPU + delivered frames

Method: rAF loop over the sim window T=75→87s, 12 s per config
(first 2 s discarded), 3 interleaved rounds per config, median of
rounds reported. Canvas 720×1604 backing (moto g play 2026 class,
DPR 2). CDP CPU throttle 4× during measurement. "Frame CPU" is JS
time around the render call only; "delivered fps" is frames actually
presented ÷ the 10 s measured window (corrected — see the rig defect
note below).

| Config | Frame CPU median | Delivered fps |
|---|---|---|
| BATTLE (~80 entities) — current Canvas 2D | 2.0 ms | ~3.7 |
| BATTLE — spryte WebGL2 | 4.3 ms | **~15.6** |
| SWARM (1,671 entities) — current Canvas 2D | 29.8 ms | ~0.5 |
| SWARM — spryte WebGL2 | 53.5 ms | ~0.7 |

Per-round numbers are in perf.json (battle CPU rounds: current
3.7/2.0/1.2 ms, spryte 4.4/4.3/4.3 ms; p95 spikes 44–97 ms across all
configs — GC and texture-upload hiccups on a squeezed box).

What this actually says, plainly:

- **Spryte's per-frame JS submission costs MORE than Canvas 2D's on
  this rig** (an options record per sprite vs one drawImage call) —
  and still **delivers ~4.2× the frames at battle density**, because
  Canvas 2D's real cost lands in software raster/compositing outside
  the timed call, while spryte batches.
- **At swarm density both renderers collapse below 1 delivered fps.**
  The frame there is eaten by sim + draw-list construction in
  throttled JS (identical for both renderers — it is not a renderer
  cost) and by software-rasterizing a 720×1604 surface 1,671 sprites
  deep. That is the rig's wall, not a verdict on either renderer.
- Perf fields are same-density, same-window, not frame-identical
  (real-time loops diverge as they run at different rates); the
  parity frames in §1 are the frame-identical comparison.

**Box-vs-phone caveat (the honest limit of this bench):** this rig is
headless Chrome on a 1.5-CPU balloon-squeezed VM. BOTH backends render
through SwiftShader — software GL — and the "GPU" work is really this
box's CPU. A moto g play 2026 has a hardware GPU and unthrottled JS.
The portable signal is the relative one at battle density (spryte
delivers ~4× the frames of the current renderer under identical
load, at near-identical pixels). The absolute fps numbers are rig
numbers, not phone numbers, and this bench does not crown a phone
winner at swarm density — that call needs the same bench on the real
device class, and the 56-skin pressure cooker remains the gate for
the separate 3D question (spryte is a 2D sprite renderer; it says
nothing about 3D).

**Rig defect found and corrected:** the first fps formula summed
rAF deltas clamped to 0.1 s, manufacturing a 10.00 fps floor. The
recorded frame counts were honest; delivered fps above is recomputed
as frames ÷ window. Field-logged with a suggested change.

## 3. SOUND — full inventory, verified through the game's own code

**Verdict: PASS. Zero failures.** A missing or wrong sound would have
failed the bench like a wrong pixel; none was missing or wrong.

Files — 63/63 fetch and decode to real audio:
- battle-sfx produced set: 28/28 (5 booms + 23 voices), also decoded
  by the game's own loader on attach.
- engine files: 35/35 on disk decode. Of those, 14 are reachable
  (ALL_ENGINE_FILES); the other 21 are retired ship cuts + source
  .mp3s — unreachable by the player by design (engine-voice.ts keeps
  them as the record of what Hans's ear replaced).

Events — every entry point fired at near (d≈0.1) and far (d≈0.9)
against a camera at field center, gains read from wrapped
playFile/startLoopSource calls and the engine's own spatialEvents()
log:
- explosion(): correct takes at both distances, big-near alternates
  boom-big-near / boom-big-near-b by variant, gains exactly
  blastGain × (1.35 for big).
- shot() × all 7 voices (turret, bulwark, reaver, longeye, plasma,
  trebuchet, bank): correct near/far files (bank walks its real
  close/mid/far ladder), gains exactly blastGain × VOICE_TUNING,
  near louder than far every time.
- Plasma presence floor at max distance d=1.2: gain 0.1472 — exactly
  PLASMA_FLOOR 0.16 × tuning. The far bolt stays identifiable, as
  ruled.
- streakStart/Stop: close take, overlap-pool take, far take — all
  correct files.
- Loops (setEmitter emp / gravitron, setBoots): all three start on
  their ruled files at their ruled gains (emp is the quietest seat,
  as specced).
- Synth voices: phase stingers (touchdown / contact / weapons-free),
  tracer crack/snipe/turret, impact metal/soft, dropship, flankCrash,
  orderAccepted, orderRejected, ping, blip, uiClick, victor win/lose
  — 17 entry points, every one starts real oscillator/noise nodes.
- **Picks never bent: 20 file plays recorded, every one at rate 1**
  (or unset). No slicing, no speeding, no pitch bending anywhere.

Motors — the half-volume law at the command seam:
- 128 engineVoiceCommand checks (every race × battery/fuel ×
  buggy/ship × idle/full × earshot 1 and 0.5): **gain ===
  pair.gain × earshot × MOTOR_VOLUME exactly**, MOTOR_VOLUME = 0.5
  (engine-voice.ts:401, Hans Nov 21 2026).
- All 7 pairs reachable, all 14 loop files produced by some command.
- Designed silences are silent: engine off, earshot 0, and the
  Unbound's blank fuel seat (the owner's word — a blank, not a bug).

Named gaps (inventory entries, NOT bench failures):
- Seeker tone, hard-lock tone, overheat alarm have **no cast
  recording** — those cues are visual-only in the game today.
- voice-step-a.m4a / voice-step-b.m4a live in the sfx folder but
  belong to step-voice.ts (footsteps), outside the battle map.

## 3b. PC LADDER — the Lenovo run (prepared Nov 25 2026)

Same page (https://spryte-bench.vercel.app/), second staircase.
Hans's order: after the phone cap test, run the same test on his
Lenovo IdeaPad in the browser, ladder pushed to 1,000 units.

Design — deliberately identical to the phone run except the steps:
- **PHONE CAP** (unchanged): 100 → 200 → 300 → 400 → 600.
  Phone result already in: **cap ≈ 600** (moto g play 2026, WebGL2;
  100→88.2 · 200→88.2 · 300→60.1 · 400→88.1 · 600→35.4 fps).
- **PC LADDER** (new): 100 → 200 → 300 → 400 → 600 → 800 → 1000.
  The shared steps (100–600) make the two devices directly
  comparable; 800 and 1000 probe past the phone's cap.
- Same field, same seed, same chunked build + priming (build/prime
  stay outside every window), ~10 s measured per step, cap = the
  largest step holding ≥30 fps delivered. Delivered fps is frames ÷
  real wall time — the clamped-delta formula that faked a 10 fps
  floor is NOT in this page and was not reintroduced.
- The JSON Hans pastes back carries `mode: "pc-ladder"`,
  `bench: "spryte-pc"`, `capApprox`, and the full steps array
  (entities, drawnMedian, deliveredFps, frames, measuredSeconds,
  frame-CPU median/p95) — it lands in this section when it arrives.

**PC LADDER RESULTS: _pending — awaiting Hans's Lenovo run._**

## 4. Bottom line

- Same field: **yes** — 97.3–97.5% of pixels within Δ8, mean Δ < 0.65,
  verified by eye as well as by count, domes included.
- Speed: on this rig spryte **never loses** to the current renderer —
  ~4.2× the delivered frames at battle density; swarm density is
  beyond this rig for both. The deciding run for phone numbers is
  this same bench on real moto-class hardware.
- Sound: **the whole battle soundscape checks out** — every file
  present and decoding, every event on the right sound at the ruled
  volume, motors at half, picks unbent.
- No Vercel pour (bench only, per orders). Harness lives at
  site/bench/spryte/ (field.ts, renderers.ts, soundcheck.ts,
  main.ts, serve.ts, drive.mjs); re-runnable with
  `node drive.mjs [parity|sound|perf]`.

## 3c. Reconciliation note (2026-11-25, ~07:23 UTC)

A parallel PC-ladder implementation landed in this tree on top of the
verified build and has been fenced off so it cannot silently stand in
for the verified one:

- **Parallel line preserved, nothing deleted:** branch
  `spryte-bench-pc-alt` holds commits `91875ae` (PC steps with a 500
  step, 12 s windows, stop-under-30, JSON mode `"pc"`) and `3f7cd2b`
  (its rebuilt bundle, phone.js 159,465 B).
- **This branch (`spryte-bench`) is back at the verified state:**
  `072b4ea`. Working tree clean. The deploy staging (`phone-site/`,
  git-excluded) was re-staged from this tree — its phone.js and
  index.html are the verified bytes, not the parallel ones (the
  parallel staged bytes were hash-identical to the alt branch's
  committed bundle before being replaced, so nothing was lost).
- **Rebuild proof:** `bun build phone.ts --target browser` from this
  tree reproduces the committed phone.js **byte-identically** —
  159,319 B, sha256
  `0398838ae149a8b389259b1a669d947ca1dfc00488129d202c509c2267ee4227`.
- **⚠️ LIVE-SITE FINDING:** fetching https://spryte-bench.vercel.app/
  at ~07:23 UTC showed the site currently serves the **parallel**
  build, not the verified one: the page copy lists the 500 step and
  the stop-under-30 rule, and the served bundle's `PC_STEPS` is
  `[100, 200, 300, 400, 500, 600, 800, 1000]` with no `"pc-ladder"`
  mode string. A parallel deploy replaced the verified deployment
  (`spryte-bench-62su68mye`) after it was verified. No redeploy was
  performed by the reconciliation (per its orders); the verified
  build is staged in `phone-site/` and ready to redeploy to restore
  the verified ladder before Hans's run.
