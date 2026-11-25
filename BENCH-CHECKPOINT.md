# SPRYTE BENCH — CHECKPOINT

Crew: spryte-bench (only crew running, per Hans Nov 24 ~22:52 EST)
Worktree: ~/workspace/spryte-bench-wt · Branch: spryte-bench · Base: ee7911e (wave-line fleet tip)
Started: Nov 24 2026, ~22:55 EST

## What spryte is
npm package `spryte` (debuff) — WebGL2 immediate-mode 2D sprite renderer,
Canvas 2D fallback, MIT, no deps, alpha (~0.13). `createRenderer(canvas)`,
`draw.sprite(image, x, y, opts)`, bulk `draw.sprites(...)`.
NOT present anywhere in the repo/memory before this bench — vendored fresh.

## Today's rendering (the "current" path)
components/BattleScene/BattleScene.tsx — Canvas 2D. Per frame: ground bake
blit, painter-sorted entities; per unit: shadow ellipse, sprite drawImage
(directional race art via game/war/unit-sprites.ts facing buckets, SIDE
mirrored), friend/foe ring ellipse, HP bars, warden shield dome (per-frame
radial gradient); turrets same treatment; then FX (beams, projectiles,
particles). Scene data: game/war/battle-scene-model.ts `buildDemoScene`
(seed 1337, deterministic).

## Bench design
- Field: the game's own buildDemoScene — 80 units (5 kinds × 2 sides) +
  4 turrets, doctrine timeline (approach → touchdown T+30 → contact T+75 →
  weapons free T+90). Deterministic fixed-step sim drives the same draw
  list to both renderers.
- Densities: BATTLE = demo scene as built (80 units + 4 turrets).
  SWARM = ×20 replication, seeded lane jitter (1,600 units + 80 turrets).
- Renderers: (A) Canvas 2D mirroring BattleScene's per-entity draw calls;
  (B) spryte WebGL2 drawing the identical list (shield dome via one cached
  dome sprite — the sane port; parity diff will show it, reported raw).
- Pixel parity: frozen frame at T=95s (weapons free, contact) rendered by
  both, screenshot diff: % pixels differing, max/mean channel delta.
- Perf: frame CPU ms (around the render call) + sustained rAF fps, 3
  interleaved rounds per config, median. Canvas 720×1604 (moto g play 2026
  fullscreen, DPR 2). Headless Chrome on this box + CDP CPU throttle runs;
  box-vs-phone caveat stated in the report.
- Sound: full inventory from the live field's own sound map —
  war/battle-sfx.ts SFX_FILES (5 booms) + VOICE_FILES (25 voices) +
  synth voices (fire/impact recipes, stingers, boots/emp/gravitron loops)
  + audio/engine-voice.ts motor pairs (public/audio/engines, 35 files).
  Motors at HALF volume (Hans Nov 21 2026 ruling, shipped fleet-wide).
  Bench verifies per sound: file exists + decodes, fires from its real
  event entry point, gain matches the shipped rule. Picks are never
  sliced/sped/bent — bench plays files only through the game's own code.

## Box rules in force
free -m before every heavy step; <1.2 GB available → checkpoint + stand
down. One heavy step at a time. Commit small. Typecheck baseline = 78.

## Status
- [x] Recon: spryte identified, current renderer mapped, sound map mapped
- [x] Vendor spryte into site/bench/spryte/ (commit c40d20c, spryte 0.17.0)
- [x] Bench harness written (Nov 25 ~00:20 EST, resumed on Hans's direct
      order at ~450 MB available — his call overrides the 1.5 GB rule):
      field.ts (demo-scene sim, grid neighbours, shared draw list, bg
      bake), renderers.ts (Canvas 2D as BattleScene + spryte WebGL2),
      soundcheck.ts (full inventory via the game's own code),
      main.ts (parity/perf/sound modes), index.html, serve.ts, drive.mjs
- [x] bun build the bench bundle (240 KB, clean at ~455 MB available)
- [x] Chrome drive runs — parity T=95 + T=260, sound, perf (12 configs)
- [x] BENCH-REPORT.md in the worktree root + committed

## DONE — Nov 25 2026, ~00:50 EST
All three passes ran. Parity: same field (2.69% px >8 at T=95, 2.46%
at T=260 with domes, mean Δ < 0.65). Perf: spryte ~4.2× delivered
frames at battle density on this rig; swarm collapses for both (rig
wall — SwiftShader + throttled JS, stated in the report). Sound: PASS,
zero failures — 63/63 files decode, every event on the right file at
the ruled gain, motors exactly half, no rate-bent plays. Two bench-rig
findings field-logged (fps clamp defect; T=95 dome coverage hole,
closed with the T=260 frame). No pour. Crew standing down.

## PHONE BENCH — Nov 25 2026, ~01:20 EST
Hans asked to run the bench on his own phone (moto g play 2026). Built
phone.html + phone.ts in this dir from the same harness: same field
(buildField/buildDemoScene), spryte renderer only, full-screen
720×1604 canvas. Self-driving — one big RECORD button runs BATTLE 30 s
then SWARM 30 s (2.5 s warm-up each), delivered fps = frames ÷ real
wall time (performance.now at window edges; the clamped-delta fps
defect is NOT in this page), frame-CPU median/p95 per density. Results
screen in big text + COPY RESULTS button (full JSON to clipboard) +
the JSON printed on-screen as a screenshot fallback. No sound phase
(sound already passed on the desktop bench). Screen wake-lock
requested during the run; screen-sleep interruptions counted in the
JSON.

Bundle: bun build phone.ts --target browser → phone.js (157 KB),
commit 0d3ea26. Deploy staging: ~/workspace/spryte-bench-wt/phone-site/
(.vercel/output: static index.html + phone.js + ONLY the manifest art,
3.7 MB total, + a minimal render.func fallback the deploy script
requires; staging dir is git-excluded, rebuildable from sources).
Deployed as its OWN new Vercel project `spryte-bench` (no fleet
project touched, no game-site build). LIVE:
https://spryte-bench.vercel.app/ (deployment URL:
https://spryte-bench-2prbd0qeh-the-unbound.vercel.app). Verified live:
page 200, phone.js 200 at exact build size, unit + turret art 200.
Smoke-tested locally in headless Chrome: page boots, images load,
renderer reports webgl2, RECORD enables, battle countdown ticks true
to the wall clock (30→9 s across 21 s of samples). Full 60 s cycle
not run locally — that's Hans's phone run.

## PHONE BENCH — CHUNKED BUILD + CAP TEST — Nov 25 2026, ~01:55 EST
Hans ran the phone bench on his moto g play 2026: BATTLE 86.5 fps,
SWARM 0.9 fps (real WebGL2). But the swarm sat on "Building the
swarm…" with no sign of life for a long stretch first. Root cause,
measured (bun probe, /tmp/time-build.ts): entity construction is
NOT the cost — buildField(swarm) = 2 ms, snapshot 13 ms. The freeze
is the stepTo(75) pre-roll: 4,500 fixed sim steps over 1,600 units,
run one-shot synchronously = 135,162 ms on this VM. All of it sat
behind the one static chip.

Fix (commits 1d757ff sources, 3006b3e bundle):
- field.ts: construction refactored onto chunk builders — one demo
  copy per chunk; buildField() drains them synchronously (field
  hashes byte-identical pre/post: battle 5d2cb21a…, swarm
  5e847d9f…). New exports: buildFieldChunked(density, onProgress),
  buildCountChunked(unitCap, onProgress) — swarm-family copies
  truncated to an exact unit count (cap test), progress in entities
  (units for cap builds). NOTE: true swarm total is 1,680 entities
  (1,600 units + 80 turrets) — the "1671" in the finisher brief was
  off; the counter uses the real total.
- phone.ts: setup is a chunked pipeline — BUILDING <label> — n /
  total counter during construction, then rollTo() primes to T=75
  in 0.25 s sim slices across frames with a PRIMING % chip (same
  fixed steps, same order — the T=75 field is identical). Build and
  prime stay OUTSIDE the measurement window; measure() unchanged in
  its math (delivered fps = frames ÷ wall time), now takes a window
  length. Results rendering factored into showResults().
- FIND THE CAP (Hans approved, same deploy): second big button.
  Steps 100 → 200 → 300 → 400 → 600 units, chunked build + counter
  between steps, primed to T=75 like the battle, ~10 s measured per
  step, ONE spryte renderer for the staircase (background is
  density-independent; per-step renderers would burn GL contexts).
  Results: CAP ≈ N headline (largest step ≥30 fps delivered), one
  line per step (units → fps), COPY RESULTS JSON carries
  mode:"cap-test", capApprox, and the full steps array (entities,
  fps, frames, measuredSeconds, frame-CPU median/p95, drawnMedian).

Deploy: staging restaged (index.html + phone.js only; art and
render.func untouched), vercel-deploy.py uploaded just the 2 changed
files of 40. LIVE at https://spryte-bench.vercel.app/ (deployment
https://spryte-bench-gitcxpg2e-the-unbound.vercel.app). Verified:
page 200 with capBtn/FIND THE CAP, phone.js 200 at exactly the new
160,705 B with the counter strings in it.

Smoke (headless Chrome, SwiftShader): the live document stalls
through the flow harness's egress forwarder (0 resources at 30 s —
rig defect, field-logged; curl + Hans's phone both load it fine),
so the drive ran against the local server serving the byte-identical
page/bundle. Cap test: step 100 built, PRIMING 100 ticked, measure
countdown ran, BUILDING 200 began — advanced through steps 1→2 as
required. RECORD: BUILDING SWARM — 1008 / 1680 caught mid-build,
PRIMING SWARM ticked 1%→100% (69 updates, ~116 s on this VM) where
the old page sat frozen, then SWARM — 29s countdown: build complete,
measuring. (Two summary flags read false only because 250–400 ms
polling missed the final counter frame before the next phase
replaced it; the flow demonstrably passed through those states.)
Hans's phone run is still the first full cap staircase.

## PHONE BENCH — CAP TEST IS THE RUN — Nov 25 2026, ~01:55 EST
Hans re-ran the phone page, tapped the big red RECORD button (the
obvious main action), and got ambushed by the full swarm — ~1,522
drawn of the 1,680 field — when the cap staircase was the run he
asked for. His words: "Why did we run 1522 on the swarm? We're only
supposed to run 600."

Fix (commit 260d308 sources + bundle):
- phone.html: RECORD button and its text REMOVED. One button on the
  start panel: FIND THE CAP, now the big red primary. Panel text
  describes only the staircase (100 → 200 → 300 → 400 → 600, names
  the biggest step holding 30 fps).
- phone.ts: recordBtn wiring, the battle+swarm click handler, and
  prepareDensity() deleted; buildFieldChunked import dropped. The
  ~1,680 swarm can no longer be reached from the phone page at all.
  Desktop harness (main.ts) keeps its swarm phase untouched, per the
  brief. Measurement rules unchanged: delivered fps = frames ÷ wall
  time; build counter + priming % stay outside every window.
- Bundle rebuilt the established way (bun build phone.ts --target
  browser): phone.js 158,955 B, ZERO "RECORD" strings in the bundle.

Deploy: staging restaged (index.html + phone.js only), vercel-deploy.py
uploaded just the 2 changed files of 40 to project `spryte-bench`.
LIVE at https://spryte-bench.vercel.app/ (deployment
https://spryte-bench-8l4f0x55y-the-unbound.vercel.app). Verified live:
page 200 — recordBtn count 0, RECORD count 0, FIND THE CAP present;
phone.js 200 at exactly 158,955 B — RECORD count 0, BUILDING counter
+ "CAP ≈" strings present.

Smoke (headless Chrome, local server, byte-identical page/bundle —
same egress caveat as before): noRecordButton = true (no recordBtn in
DOM, no RECORD text anywhere on the page). Cap staircase advanced:
step 100 measured (countdown 10s → 1s), step 200 primed 2% → 100%
and its measure countdown opened. RESULT all true. Hans's phone run
of the fixed page is the first full staircase on the new build.

## PC LADDER — Nov 25 2026, ~02:20 EST (Hans: "let me know when the PC bench test is ready")
Same page, second staircase (commits 8aed2ed sources + bundle):
- phone.html: two big buttons, plain labels — PHONE CAP — to 600
  (red) and PC LADDER — to 1000 (green); panel text names which run
  is for which device. Phone run untouched in behavior.
- phone.ts: the staircase handler generalized to runStaircase(steps,
  mode, bench). PC steps [100,200,300,400,600,800,1000] — shared
  100–600 steps keep phone/PC comparable; 800/1000 probe past the
  phone's 600 cap. JSON: mode "pc-ladder", bench "spryte-pc",
  capApprox by the same ≥30 fps rule. Measurement math unchanged
  (frames ÷ wall time; no clamped-delta fps anywhere).
- Bundle: bun build phone.ts --target browser → phone.js 159,319 B,
  RECORD count 0.
Deploy: staging restaged (index.html + phone.js), vercel-deploy.py
missing-files check ran (2 of 40 uploaded) to project `spryte-bench`
ONLY. LIVE: https://spryte-bench.vercel.app/ (deployment
https://spryte-bench-62su68mye-the-unbound.vercel.app). Verified by
direct fetch: page 200 at 3,049 B with pcBtn + both run names;
phone.js 200 at exactly 159,319 B with both button labels, both
mode strings, RECORD 0. BENCH-REPORT.md §3b holds the design and
the empty results home for Hans's pasted Lenovo JSON.

## Resume notes (Nov 25)
- battleSfx is the exported singleton (class not exported); playFile /
  startLoopSource wrapped at runtime for the sound paper trail, plus
  the engine's own spatialEvents() log for loop gains.
- ALL_ENGINE_PAIRS = 7 (electric + 6 fuel) → ALL_ENGINE_FILES = 14.
  The 35 files on disk include 14 retired ship cuts + 7 source .mp3s,
  unreachable by the player (engine-voice.ts comment) — the sound pass
  decodes all 35 anyway and the report names the split.
- SFX dir holds 30 files: battle-sfx loads 28 (5 booms + 23 voices);
  voice-step-a/b belong to step-voice.ts, outside the battle map.
- drive.mjs launches its own Chrome (SwiftShader WebGL on, autoplay
  allowed) on CDP 9671; perf measured at CPU throttle 4×, pre-roll 1×.

## STOPPED HERE — Nov 24 2026, ~23:06 EST (PARKED, box rule)
Memory slid 1,070 → 1,011 → 928 → 765 MB available (balloon re-inflating);
checkpoint rule (<1.2 GB → checkpoint + stand down) triggered. Commits
d050bd5 (design) + c40d20c (vendored spryte) are safe. NO heavy step was
started: no build, no Chrome drive. Resume when available memory is
above ~1.5 GB. Resume order: (1) write harness files (light), (2) free -m,
(3) bun build the bench bundle (heavy — gate on memory), (4) free -m,
(5) Chrome drive runs (heavy — gate again), (6) report.

## Harness design — FINALIZED during recon, ready to write on resume
Files to write under site/bench/spryte/:
- field.ts — imports buildDemoScene + mulberry32 from
  src/game/war/battle-scene-model.ts, projectPoint/groundEllipse/
  createPovCamera/POV_MAX_DEPTH from src/game/war/pov-projection.ts,
  facingFor/resolveSprite/spritePath/sharedSpritePath from
  src/game/war/unit-sprites.ts, turretSpriteUrl from src/game/turret-art.ts.
  Camera: createPovCamera(0.75, 1.64), heading 0, pitch 0.3 (POV_DEFAULTS).
  View: 360×802 CSS px, backing 720×1604, dpr 2 (moto g play 2026 class).
  Races: attacker = draconians, defender = chorus (both have full/partial
  directional art on disk; resolveSprite fallback chain settles the rest).
  Sim (deterministic, fixed dt=1/60, pure function of t): unit enters at
  its enterAtS, moves to (tx,ty) at kind speed (bulwark .028, reaver .04,
  longeye .03, thunder .016, warden .03 world/s); enemy within 0.5 →
  engaged; fire intervals by kind (bulwark .5s, reaver .35s, longeye 1.4s,
  thunder 2.2s, warden .6s) seeded per unit; tracer life .09s, projectile
  flight .12s, target hp −0.01..0.05 seeded; hp<=0 → dead (not drawn, as
  in BattleScene pushUnit). Living warden covers same-side units within
  0.2 world: shieldMax 0.5, shield01 oscillates (dome drawn, frac passed).
  Turrets: fire nearest enemy in 0.9 range every 1.6s.
  SWARM: ×20 copies of the demo field, seeded lane jitter (±0.3 x,
  ±0.06 y), enterAtS staggered +(k%5)*2s → 1,600 units + 80 turrets.
  Background: sky gradient + horizon glow + procedural ground bake,
  rendered ONCE per camera into a bg canvas (the game bakes its ground
  the same way); both renderers blit it identically, then draw the
  entity+FX list per frame. Stated plainly in the report.
- renderers.ts — ONE shared draw list per frame (scorches → entities
  painter-sorted far→near: shadow ellipse, sprite w/ facing+flip, shield
  dome, friend/foe ring, HP bars with BattleScene's exact bar math →
  additive FX: tracer lines, projectile dots, muzzle flashes).
  (A) current: Canvas 2D calls as BattleScene makes them (per-frame
  radial gradient for domes). (B) spryte: draw.sprite w/ origin [0.5,1],
  flipX, alpha; shadow = cached ellipse sprite; ring = polyline ellipse
  (spryte ring() is circular only); staging dashed ring = 4 arc polylines;
  dome = cached radial-gradient sprite w/ alpha (the sane port — parity
  diff will show it, reported raw). Spryte API: createRenderer(canvas,
  {smooth:true}); begin(clear, logicalW, logicalH, backingScale);
  sprite/sprites/rect/circle/line/blend; shapes: polygon/polyline/ring.
- main.ts — modes via ?mode=parity|perf|sound; results on window.__bench.
  Parity: frozen frame T=95s rendered by both, pixel diff (% pixels with
  any channel |Δ|>8, mean |Δ|, max |Δ|), PNGs POSTed to the server.
  Perf: rAF loop over sim window T=75→135s looping, 12s per config,
  frame CPU = performance.now() around the render call, sustained fps
  from rAF deltas (skip first 2s), configs {current, spryte} × {battle,
  swarm} × 3 interleaved rounds, median + p95 reported.
- soundcheck.ts — imports SFX_FILES, VOICE_FILES, BattleSfx (attach(),
  setCamera at (0.5,0.5) r=0.6), explosionFile, voiceFile, VOICE_TUNING,
  blastGain, plasmaGain, PLASMA_FLOOR from src/game/war/battle-sfx.ts;
  MOTOR_VOLUME, engineVoiceCommand, ALL_ENGINE_PAIRS, ALL_ENGINE_FILES
  from src/game/audio/engine-voice.ts. Event entry points to fire:
  phase(), explosion(x,y,big), shot(voice,x,y) ×7 voices, streakStart/
  Stop, setEmitter(emp|gravitron), setBoots, tracer(crack|snipe|turret),
  impact(x,y,metal), dropship(), flankCrash(), orderAccepted(),
  orderRejected(), ping(), blip(), uiClick(), victor(bool).
  Instrumentation: wrap the instance's playFile to record (file, gain);
  count AudioBufferSourceNode starts for synth voices. Assert per file
  event: expected file at near (d≈0.1) and far (d≈0.9) coords, gain
  ordering near>far, plasma gain ≥ PLASMA_FLOOR×tuning at d=1.2.
  Motors: for every pair × state, engineVoiceCommand(running, earshot 1)
  gain MUST equal pair.gain × 0.5 (MOTOR_VOLUME, engine-voice.ts:401,
  Hans Nov 21 2026). Files: all 5 booms + 25 voices verified present on
  disk during recon; ALL_ENGINE_FILES = 35 under public/audio/engines/.
  Every file also decodeAudioData-checked in-page (duration > 0).
  KNOWN GAP to name in the report if still true: seeker tone, hard-lock
  tone, overheat alarm have NO cast recording (visual-only in game) —
  inventory entries, not bench failures of the renderer.
- serve.ts — bun static server: bench dir + site/public (art/audio).
- drive.mjs — CDP driver patterned on site/flow-check/lib.mjs
  (launchChrome at ~/.cache/puppeteer/chrome/.../chrome, FLOW ports);
  runs parity + perf + sound modes, saves JSON + PNGs into the worktree.

## Typecheck note
Bench files live under site/bench/ — check tsconfig include scope before
assuming the guard covers them; baseline stays 78 either way, verify
three ways if a typecheck is run at all.

## STAND-DOWN / TREE PINNED TO LIVE — Nov 25 2026, ~02:24 EST
Two PC LADDER builds raced and both deployed to project `spryte-bench`.
Ground truth = what the alias serves NOW (re-fetched at stand-down):
live phone.js 159,465 B md5 544b0c80d5582b50a7771ff2f75410d5, live
index.html md5 bc4a8db579cb1c5f404e8e80e6ba537e — the 91875ae source +
3f7cd2b bundle build (PC steps 100-200-300-400-500-600-800-1000, 12 s
windows, stop under 30 fps, mode:"pc"). Branch spryte-bench was reset
to that lineage; the rival 159,319 B variant (072b4ea) is preserved on
side branch `pc-ladder-variant-159319-not-live`, NOT in the tree.
Working tree + staging (phone-site/.vercel/output/static) both hash-
match live byte for byte. No further deploys. Crew standing down.
