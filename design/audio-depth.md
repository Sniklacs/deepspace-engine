# Audio Depth — the combat soundscape pass (2026-10-24)

Owner's verdict that commissioned this: *"our fucking sounds — audio
sucks, explosions and shit like that, it's not worthy; I need more depth
in my audio for sure."*

Doctrine already in force, not re-litigated here: the BATTLE SOUNDSCAPE
is layered raw battle noise (howling, chanting, war-drums — the bed,
unchanged by this pass); **SOUND IS ANIMATION — distance and direction
must read in the mix**; generative music is dead (owner supplies his
own tracks); the mute toggle kills SFX + voice (unchanged); every
surface transition keeps its generated SFX (unchanged).

## 1. Census — what the mix actually was

The whole game is WebAudio synthesis; there are no audio files.
`game/sound.ts` is the master (master gain → limiter; battle bus =
gain + compressor; a separate action bus serves the Click-Law sound
map; global mute persists as `unbound.muted.v1`). `game/war/battle-sfx.ts`
is the combat engine. A second, separate AudioContext serves the star
map's cathedral (`game/audio/audio-core.ts`) — deliberately not unified.

Measured against the doctrine, the combat mix was thin in five
convictable ways:

1. **Direction was absent entirely.** Not one StereoPanner/Panner node
   existed anywhere in `site/src`. A blast on your left sounded
   identical to one on your right — a flat violation of SOUND IS
   ANIMATION's direction clause.
2. **Every explosion was the same explosion.** All noise layers read
   one shared 2-second buffer from offset 0, at fixed filter/gain/
   duration constants. Repeat #50 was repeat #1; only debris timing
   and impact detune rolled dice.
3. **Weapon fire took distance as gain only.** Tracer filter
   frequencies were constants, so far fire was quieter but never
   duller — while explosions (correctly) muffled with distance.
4. **The battle bus was dry.** Compression, no space. The star map —
   a menu — owned a generated cathedral convolver; the battlefield,
   where things actually blow up, had none.
5. **Two call sites dropped the shooter's position** (siege fire,
   bunker turret fire), rendering at flat default gain with no
   distance at all. And `battleSfx.impact()` — a finished sound — had
   zero callers in the app (still true; wiring it to a game event is a
   design call, not an audio one).

Baseline measurement of the legacy explosion (recipe constants through
an analyzer, `site/scripts/audio-measure.ts`): small blast = 5 layers,
1.20 s, low-frequency energy share 0.375; big blast = 9 layers
(incl. debris), 1.80 s, low share 0.367; **pan 0 for every event;
core variation across repeats: 0**.

## 2. What was built

### 2.1 The spatial ear — `game/audio/spatial.ts` (new, pure)

One place computes position → mix:

- `ListenerPose { x, y, heading?, radius?, ground? }` — the ears.
  **Heading convention: radians in the world's own frame, i.e.
  `Math.atan2(dy, dx)` in world coordinates (x right, y down).**
  `radius` is the world distance that counts as "at the view edge"
  (dist01 = 1). `ground` marks being down in the dirt (distance reads
  ×0.7 nearer, gain harder — the standing ground-cam law); when
  omitted it is implied by the presence of a heading.
- Top-down (the Helm, no heading): pan = `clamp(dx / radius)` — left
  and right of the view read as left and right in the mix.
- Headed (the ground): pan = `sin(relative bearing)` — ahead center,
  flanks full pan, behind center again — **disambiguated by the
  pinna shadow**: `behindDull` multiplies a behind event's brightness
  by 0.7, so front and back never sound the same.
- `mulberry32` + `jit` — seeded variation. Every event rolls its voice
  from its own seed (a rolling counter in the engine), so repeats vary
  but any single event is reproducible — tests measure the recipe, not
  luck.

### 2.2 The recipes — pure functions in `battle-sfx.ts`

- **`explosionParams(big, dist01, ground, seed)`** — the explosion is
  now seven layers for a big blast: the supersonic **crack**
  (highpassed snap), the **slam** (NEW — a fast lowpassed thump ~150 Hz:
  the pressure wave arriving, the chest hit the legacy recipe fused
  into its tail), the midrange **body**, the long rumble **tail**, the
  **sub-bass** pressure wave, its phone-audible **harmonic**, and for
  big blasts a delayed **aftershock** (NEW — a second, lower thump as
  the ground answers) plus seeded **debris** crackle. Gain rides the
  pinned `blastGain`, muffle the pinned `blastCutoff` (both unchanged —
  the unit suite pins them). Crack/body/sub/harmonic/slam frequencies
  and durations jitter ±8–18% by seed; the noise layers start at a
  seeded offset into a now-4-second buffer, so no two blasts share a
  waveform. Tail and slam also feed the **battle space** (below) at a
  wet level that *grows* with distance — far blasts are more echo than
  crack, which is how distance actually sounds.
- **`fireDull(dist01)`** = 1 − 0.65·d — weapon fire now dulls with
  distance: every tracer recipe's filter frequencies scale by it
  (× the behind-dull when headed). Each shot's oscillator sweeps
  pitch-jitter ±5% by seed.
- **`impactParams(dist01, ground, seed)`** — the struck-plate partials,
  strike transient, and hull groan parameterized (seeded detune
  replacing `Math.random`), rendered through a distance lowpass so far
  metal loses its ring and keeps its groan.

### 2.3 The engine

- Per-event **stereo chain**: positioned explosions, tracers, and
  impacts render through a `StereoPannerNode` at their computed pan
  (created per event, disconnected when the event ends; graceful
  pass-through where `createStereoPanner` doesn't exist).
- The **battle space**: a generated-impulse convolver (1.6 s decaying
  noise, darkening into the tail — no audio files) built on the battle
  bus. Explosion tail + slam send into it per the recipe's wet level.
  The bed crackle (`boomAtDist`) also gained a random bearing per
  boom — somebody else's war happens in a direction.
- Siege and turret call sites now pass the shooter's coordinates.
- **The paper trail**: the engine logs the last 64 spatialized events
  as rendered — `{ kind, x, y, dist01, gain, cutoff, pan }` — exposed
  as `battleSfx.spatialEvents()` and surfaced on the battle probe as
  `probe.sfx()` (with `battleSfx.debugListener()`). This is how the
  drive below proves the mix without ears.

### 2.4 The ground seam — for fps-ground and everything after

The first-person battlefield mixes from the hero's ears by
registering a pose getter on the same engine:

```ts
import { battleSfx } from "./war/battle-sfx";

// On entering the ground (hero drops in):
battleSfx.setListenerPose(() => ({
  x: hero.x,
  y: hero.y,
  heading: hero.headingRad, // atan2(dy, dx) world convention
  radius: 0.45,             // world units that count as "far"
  ground: true,
}));

// On exit back to the Helm:
battleSfx.setListenerPose(null); // the scene camera drives again
```

While a pose is registered it replaces the camera for ALL position
math (distance, pan, behind-dull) in explosion/tracer/impact; the bed,
stingers, and UI voices are unaffected. No other call changes: the
scene keeps firing `battleSfx.explosion(x, y, big)` etc. with world
coordinates, exactly as today.

## 3. Measurement — before / after

From `site/scripts/audio-measure.ts` (recipe-level analyzer: layer
count, total duration, low-frequency energy share = gain²-weighted
fraction of the log-frequency span below 120 Hz):

| | before | after |
|---|---|---|
| explosion (small) layers | 5 | 6 |
| explosion (big) layers | 9 | 10 |
| low-freq share, small @ d=0.05 | 0.375 | 0.449 |
| low-freq share, big @ d=0.25 | 0.367 | 0.463 |
| repeat variation (core params) | 0 | sub ±8%, body ±17%, tail ±10%, crack ±16%, noise offset 0.02–1.29 s across seeds |
| pan | 0, always | per-event bearing (top-down and headed) |
| tracer distance | gain only | gain + filter dulling (`fireDull`) + pitch jitter |
| battle space | dry | convolver send, wet 0.17 near → 0.35 far |

Distance endpoints (seed 7): near (d=0.05) gain 0.790 / cutoff
7,566 Hz → far (d=0.95) gain 0.076 / cutoff 333 Hz.

## 4. Proof by drive

`site/flow-check/audio-depth-check.mjs` drives the real arena practice
battle at phone size (412×915) through real taps and asserts against
the probe's paper trail: events fired in live combat; every rendered
event's gain/cutoff equals the pinned curves recomputed from its own
dist01; farther events are quieter and duller across quartiles;
strongly-panned events agree with their side of the listener; the
Controls-window mute flips `aria-pressed`, the spatial log freezes
byte-identical for 25 s while the battle visibly keeps fighting, and
unmutes clean; zero JS exceptions throughout.

Results (2026-10-24, against this branch's build, phone profile;
tracked run, exit 0): **8 pass, 0 fail, 0 skip.**

- `found-account` — the drive logged in with a founded house account
  (login-first road; see the harness note below).
- `enter-battle` — demo battle mounted at phone size, probe live;
  the cockpit pace cycled slow → realtime by the drive (the demo
  opens at 0.5× sim, which pushes weapons-free past a naive polling
  budget — measured tS ≈ 10 per 20 real seconds at slow).
- `events-fire` — 1 explosion and 7 positioned tracers rendered and
  logged in live combat (thresholds met early; 16 events total were
  collected across the run, including the mute window).
- `mix-consistency` — **16 rendered events checked: worst gain Δ
  0.0000, worst cutoff Δ 0 Hz** against the pinned curves recomputed
  from each event's own dist01.
- `distance-reads` — dist01 spread 0.45: nearest quartile mean gain
  0.827 / cutoff 5,669 Hz vs farthest 0.477 / 2,783 Hz.
- `direction-reads` — side agreement 2/2 among the strongly-panned
  events far enough off-center to judge against the render-time
  listener pose.
- `mute-silences` — `aria-pressed` flipped true; the spatial log stayed
  byte-identical across 25 s while the battle kept fighting (deaths
  1 → 11, hp moving); unmuted clean afterwards.
- `no-exceptions` — 0 JS exceptions across the whole drive.

Harness note: the road in cost most of the effort, none of it audio.
This build's shell is testid-based (`bottom-nav`, `nav-arena`,
`walk-exit` for the first-visit walkthrough, `battle-controls-toggle`
for the Controls window) — the harness's first versions probed a
legacy element id and read a healthy Cradle as "no surface" for whole
runs. The drive now detects the real surfaces, dismisses the
walkthrough and the Daily Debrief by their own controls, and prefers
logging in with a founded house account over founding a fresh colony
in the lab (the claim transition on a loaded, software-rendered box
was its own saga; it is not what this drive exists to prove).

Gates: typecheck guard 137 diagnostics / TS2339×74 / 0 new; suite
2864 pass / 3 skip / 11 fail — the failing set is exactly the known 11
(baseline was 2846 pass; +18 new tests from this pass, all green).

## 5. Honest limits

- **Nobody on this crew can hear.** Every claim above is measurement:
  layers, spectrum share, parameter spreads, rendered pan/gain/cutoff
  per event. Whether the slam *feels* like a chest hit and the space
  reads as a battlefield rather than a bathroom is the owner's ears'
  call — the mix is built so those knobs (slam level, wet curve,
  jitter spreads) are one-line recipe changes.
- `impact()` still has no in-app caller — it is deepened and proven at
  the recipe level only. Wiring it (rams, debris strikes, turret
  deaths) is a scene-design decision.
- The star map's separate AudioContext/cathedral is untouched, as are
  transitions, UI voices, and the mute law's behavior.
